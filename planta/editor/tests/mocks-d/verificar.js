#!/usr/bin/env node
/* Autoverificação de js/dados.js (agente D).   Uso: node tests/mocks-d/verificar.js
   1. formato do contrato, NaN, ids únicos, polígonos, regra de ouro (toda coordenada dentro de `pts`);
   2. aberturas sobre alguma parede, rótulo de cada região dentro do polígono, móveis dentro de alguma região;
   3. confere cômodos/aberturas/deck/piscina com os JSON de ref/ (gerados pelos scripts);
   4. redesenha cada andar como os scripts fazem e compara PRIMITIVA POR PRIMITIVA com ref/*.svg:
      só podem sobrar as diferenças combinadas (nomes, medidas, dúvidas, título, legenda, escala e as extensões anotadas em notas/d.md).
   Grava tests/mocks-d/saida/{base.json,a1.svg,a2.svg}. Sai com código 1 se houver erro. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { desenharAndar, moldura, REF, S, MT } = require('./desenhar.js');

const RAIZ = path.resolve(__dirname, '..', '..');
const SAIDA = path.join(__dirname, 'saida');
const erros = [], avisos = [];
const erro = (m) => erros.push(m);
const aviso = (m) => avisos.push(m);
const ok = (m) => console.log('  ok  ' + m);

/* ---------- carga: como no Node (require) e como no navegador (window) ---------- */
const ARQ_DADOS = process.env.DADOS ? path.resolve(process.env.DADOS) : path.join(RAIZ, 'js', 'dados.js');   // DADOS=outro.js só para testar o próprio verificador
const BASE = require(ARQ_DADOS);
{
  const fonte = fs.readFileSync(ARQ_DADOS, 'utf8');
  const janela = {};
  vm.runInNewContext(fonte, { window: janela });
  if (!janela.Planta || !janela.Planta.BASE) erro('no navegador, window.Planta.BASE não foi definido');
  else if (JSON.stringify(janela.Planta.BASE) !== JSON.stringify(BASE)) erro('dados diferentes entre Node e navegador');
  else ok('carrega igual no Node (module.exports) e no navegador (window.Planta.BASE)');
  if (!/window\.Planta = window\.Planta \|\| \{\};/.test(fonte)) erro('falta a linha window.Planta = window.Planta || {};');
  if (/<\/script/i.test(fonte)) erro('dados.js contém </script');
}

/* ---------- geometria ---------- */
const EPS = 1e-9;
const areaAssinada = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
function dentro(p, x, y) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function distSeg(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  let t = L2 ? ((px - a[0]) * dx + (py - a[1]) * dy) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
}
const distBorda = (p, x, y) => Math.min(...p.map((a, i) => distSeg(x, y, a, p[(i + 1) % p.length])));
function cruzam(a, b, c, d) {          // segmentos se cruzam em ponto interior
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
function simples(p) {
  const n = p.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue;
    if (cruzam(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) return false;
  }
  return true;
}
const ehPonto = (v) => Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number';
const fmt = (p) => '(' + p[0] + '; ' + p[1] + ')';

/* ---------- 1. formato ---------- */
console.log('\n1. Formato do contrato');
if (BASE.versao !== 1) erro('versao deve ser 1');
if (BASE.T !== 0.15) erro('T deve ser 0.15');
if (!ehPonto(BASE.ancora) || BASE.ancora[0] !== -1.1 || BASE.ancora[1] !== -0.25) erro('ancora deve ser [-1.1, -0.25]');
if (!Array.isArray(BASE.andares) || BASE.andares.length !== 2) erro('andares deve ter 2 itens');
if (BASE.andares[0].id !== 'a1' || BASE.andares[1].id !== 'a2') erro('ids dos andares devem ser a1 e a2');
if (BASE.andares[0].nome !== '1º andar' || BASE.andares[1].nome !== '2º andar') erro('nomes dos andares');

const LISTAS = ['comodos', 'areas', 'aberturas', 'guardas', 'escadas', 'moveis', 'rotulos'];
const TIPOS = {
  areas: ['varanda', 'terraco'], aberturas: ['porta', 'correr', 'janela'], guardas: ['mureta', 'vidro', 'pedra', 'parede'],
  moveis: ['caixa', 'vaso', 'pia', 'boxe', 'deck', 'piscina', 'painel', 'pilar']
};
const CORES = ['tinta', 'apagado', 'azul', 'ocre', 'pedra'];
const ESTILOS = ['branco', 'tracejado', 'escuro', 'base', 'papel', 'espelho', 'torneira'];     // extensão opcional (notas/d.md)
const NUM_FORA_DE_PTS = new Set(['versao', 'T', 'piso', 'lado', 'ang', 'tam', 'peso', 'rot']);    // números que não são coordenada

/* regra de ouro + NaN + arredondamento + nenhum ponto compartilhado */
{
  const vistos = new Set();
  let nPontos = 0;
  (function anda(v, caminho, emPts) {
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) erro('número inválido em ' + caminho + ': ' + v);
      const chave = caminho.replace(/\[\d+\]$/, '').split('.').pop();
      if (!emPts && !NUM_FORA_DE_PTS.has(chave) && !/^ancora/.test(caminho)) erro('número fora de pts em ' + caminho);
      if (emPts && Math.abs(v * 1000 - Math.round(v * 1000)) > 1e-6) erro('coordenada não arredondada a 0,001 em ' + caminho + ': ' + v);
      return;
    }
    if (Array.isArray(v)) {
      const chave = caminho.split('.').pop();
      const aquiPts = chave === 'pts';
      if (aquiPts) {
        if (!v.length) erro('pts vazio em ' + caminho);
        v.forEach((p, i) => {
          if (!ehPonto(p)) erro('ponto inválido em ' + caminho + '[' + i + ']: ' + JSON.stringify(p));
          if (vistos.has(p)) erro('ponto compartilhado entre dois pts (mesmo array) em ' + caminho + '[' + i + ']');
          vistos.add(p); nPontos++;
        });
      }
      v.forEach((x, i) => anda(x, caminho + '[' + i + ']', emPts || aquiPts));
      return;
    }
    if (v && typeof v === 'object') { for (const k of Object.keys(v)) anda(v[k], caminho ? caminho + '.' + k : k, emPts); return; }
    if (v === undefined) erro('undefined em ' + caminho);
  })(BASE, '', false);
  ok('regra de ouro: ' + nPontos + ' pontos, todos dentro de um pts, finitos, arredondados a 0,001 e sem arrays compartilhados');
}

const idsGlobais = new Map();
const contagem = {};
for (const andar of BASE.andares) {
  const A = andar.id;
  contagem[A] = {};
  for (const l of LISTAS) {
    if (!Array.isArray(andar[l])) { erro(A + ': falta a lista ' + l); andar[l] = []; }
    contagem[A][l] = andar[l].length;
  }
  const ids = new Set();
  for (const l of LISTAS) for (const e of andar[l]) {
    if (typeof e.id !== 'string' || !/^[a-z][a-z0-9_]*$/.test(e.id)) erro(A + '.' + l + ': id inválido ' + JSON.stringify(e.id));
    if (ids.has(e.id)) erro(A + ': id repetido ' + e.id);
    ids.add(e.id);
    if (idsGlobais.has(e.id)) erro('id repetido entre andares: ' + e.id + ' (' + idsGlobais.get(e.id) + ' e ' + A + ')');
    idsGlobais.set(e.id, A);
    if (TIPOS[l] && !TIPOS[l].includes(e.tipo)) erro(A + '.' + l + '.' + e.id + ': tipo fora do contrato: ' + e.tipo);
  }

  /* regiões */
  const regioes = andar.comodos.concat(andar.areas);
  for (const r of regioes) {
    const onde = A + ':' + r.id;
    if (typeof r.nome !== 'string' || !r.nome) erro(onde + ': sem nome');
    if (!Array.isArray(r.pts) || r.pts.length < 3) { erro(onde + ': polígono com menos de 3 pontos'); continue; }
    const s = areaAssinada(r.pts);
    if (!(Math.abs(s) > 0.01)) erro(onde + ': área nula');
    if (s > 0) erro(onde + ': polígono em sentido anti-horário (todos os outros são horários, como nos scripts)');
    if (!simples(r.pts)) erro(onde + ': polígono se cruza');
    const [p0, pn] = [r.pts[0], r.pts[r.pts.length - 1]];
    if (p0[0] === pn[0] && p0[1] === pn[1]) erro(onde + ': repete o 1º ponto no fim');
    r.pts.forEach((p, i) => { const q = r.pts[(i + 1) % r.pts.length]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.3) erro(onde + ': lado ' + i + ' menor que 0,30 m'); });
    if (!r.rotulo || !Array.isArray(r.rotulo.pts) || r.rotulo.pts.length !== 1) erro(onde + ': rotulo.pts deve ter 1 ponto');
    else {
      const [x, y] = r.rotulo.pts[0];
      if (!dentro(r.pts, x, y)) erro(onde + ': rótulo fora do polígono ' + fmt([x, y]));
      else if (distBorda(r.pts, x, y) < 0.1) aviso(onde + ': rótulo a menos de 10 cm da borda');
    }
  }
  for (const c of andar.comodos) if (![40, 30, 0].includes(c.piso)) erro(A + ':' + c.id + ': piso deve ser 40, 30 ou 0');
  /* cômodos não se sobrepõem (menos os internos, que ficam dentro de outro) */
  for (const c of andar.comodos) {
    const [x, y] = c.rotulo.pts[0];
    const outros = andar.comodos.filter((o) => o !== c && dentro(o.pts, x, y));
    if (c.interno) { if (outros.length !== 1) erro(A + ':' + c.id + ': marcado interno mas não está dentro de exatamente um cômodo'); }
    else if (outros.filter((o) => !o.interno).length) erro(A + ':' + c.id + ': está dentro de ' + outros.map((o) => o.id) + ' e não tem interno:true');
  }
  for (const c of andar.comodos) if (c.interno && andar.comodos.indexOf(c) < andar.comodos.findIndex((o) => !o.interno && dentro(o.pts, c.rotulo.pts[0][0], c.rotulo.pts[0][1]))) erro(A + ':' + c.id + ': cômodo interno deve vir depois do cômodo que o contém');

  /* aberturas */
  const T = BASE.T;
  for (const ab of andar.aberturas) {
    const onde = A + ':' + ab.id;
    if (!Array.isArray(ab.pts) || ab.pts.length !== 2) { erro(onde + ': pts deve ter 2 pontos'); continue; }
    const [a, b] = ab.pts, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.2) erro(onde + ': abertura menor que 20 cm');
    if (typeof ab.nome !== 'string' || !ab.nome) erro(onde + ': sem nome');
    if (ab.tipo === 'porta') {
      if (!['a', 'b'].includes(ab.dob)) erro(onde + ': dob deve ser a ou b');
      if (![1, -1].includes(ab.lado)) erro(onde + ': lado deve ser 1 ou -1');
      const horiz = Math.abs(b[1] - a[1]) < 1e-6, vert = Math.abs(b[0] - a[0]) < 1e-6;
      if (!horiz && !vert) erro(onde + ': porta em parede inclinada (a convenção de lado não cobre)');
      const h = ab.dob === 'a' ? a : b;
      const ponta = horiz ? [h[0], h[1] + ab.lado * L] : [h[0] + ab.lado * L, h[1]];
      if (!regioes.some((r) => dentro(r.pts, ponta[0], ponta[1]) || distBorda(r.pts, ponta[0], ponta[1]) < 0.02)) aviso(onde + ': a folha aberta termina fora de qualquer cômodo ' + fmt(ponta));
    } else if (ab.dob !== null || ab.lado !== null) erro(onde + ': dob/lado só valem para porta (use null)');
    /* sobre alguma parede: as duas pontas a T/2 (± 1,2 cm) de um mesmo lado de cômodo, dentro da extensão do lado */
    const achou = [];
    for (const c of andar.comodos) c.pts.forEach((p, i) => {
      const q = c.pts[(i + 1) % c.pts.length];
      const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy);
      const perp = (pt) => Math.abs((pt[0] - p[0]) * dy - (pt[1] - p[1]) * dx) / len;
      const ao = (pt) => ((pt[0] - p[0]) * dx + (pt[1] - p[1]) * dy) / len;
      if ([a, b].every((pt) => Math.abs(perp(pt) - T / 2) < 0.012 && ao(pt) > -0.01 && ao(pt) < len + 0.01)) {
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (!dentro(c.pts, m[0], m[1])) achou.push(c.id + ':' + i);      // do lado de fora do polígono = dentro da parede
      }
    });
    if (!achou.length) erro(onde + ': não está sobre nenhuma parede');
    ab._parede = achou;
  }

  /* guardas */
  for (const g of andar.guardas) {
    if (!Array.isArray(g.pts) || g.pts.length < 2) erro(A + ':' + g.id + ': guarda com menos de 2 pontos');
    for (const p of g.pts) if (!andar.areas.some((r) => distBorda(r.pts, p[0], p[1]) < 0.06)) aviso(A + ':' + g.id + ': ponto ' + fmt(p) + ' longe da borda da área externa');
  }
  /* escadas */
  for (const e of andar.escadas) {
    const onde = A + ':' + e.id;
    if (!Array.isArray(e.caixas) || !e.caixas.length) erro(onde + ': sem caixas');
    for (const c of e.caixas || []) { if (c.pts.length !== 2 || !(c.pts[0][0] < c.pts[1][0] && c.pts[0][1] < c.pts[1][1])) erro(onde + ': caixa deve ser [[x0,y0],[x1,y1]] com x0<x1, y0<y1'); }
    for (const l of e.linhas || []) { if (l.pts.length !== 2 || typeof l.trac !== 'boolean') erro(onde + ': linha deve ter 2 pontos e trac booleano'); }
    if (!e.seta || !Array.isArray(e.seta.pts) || e.seta.pts.length < 2) erro(onde + ': seta precisa de 2+ pontos');
    if (e.corrimao !== null && !(e.corrimao && Array.isArray(e.corrimao.pts) && e.corrimao.pts.length >= 2)) erro(onde + ': corrimao deve ser {pts} ou null');
    const todos = [].concat(...e.caixas.map((c) => c.pts), ...e.linhas.map((l) => l.pts), e.seta.pts, e.corrimao ? e.corrimao.pts : []);
    for (const p of todos) if (!andar.comodos.some((c) => dentro(c.pts, p[0], p[1]) || distBorda(c.pts, p[0], p[1]) < 0.03)) erro(onde + ': ponto ' + fmt(p) + ' fora de qualquer cômodo');
  }
  /* móveis */
  const FORA_DE_PROPOSITO = new Set(['m_telhadinho']);       // telhadinho do vizinho/da divisa: fica fora do apartamento
  for (const m of andar.moveis) {
    const onde = A + ':' + m.id;
    let centro;
    if (m.tipo === 'vaso') {
      if (m.pts.length !== 1 || typeof m.ang !== 'number') erro(onde + ': vaso = pts com 1 ponto + ang');
      centro = m.pts[0];
    } else if (m.pts.length === 2) {
      const [a, b] = m.pts;
      if (m.tipo === 'boxe') { if (a[0] === b[0] || a[1] === b[1]) erro(onde + ': boxe degenerado'); }
      else if (!(a[0] < b[0] && a[1] < b[1])) erro(onde + ': cantos devem ser [[x0,y0],[x1,y1]] com x0<x1, y0<y1');
      centro = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    } else if (m.pts.length >= 3) {
      if (m.tipo !== 'boxe') erro(onde + ': só o boxe pode ser polígono (extensão)');
      if (!(Math.abs(areaAssinada(m.pts)) > 0.01)) erro(onde + ': polígono de área nula');
      centro = [m.pts.reduce((s, p) => s + p[0], 0) / m.pts.length, m.pts.reduce((s, p) => s + p[1], 0) / m.pts.length];
    } else { erro(onde + ': pts inválido'); continue; }
    if (m.ang !== undefined && m.tipo !== 'vaso') erro(onde + ': ang só vale para vaso');
    if (m.estilo !== undefined && (m.tipo !== 'caixa' || !ESTILOS.includes(m.estilo))) erro(onde + ': estilo desconhecido ' + m.estilo);
    const em = regioes.filter((r) => dentro(r.pts, centro[0], centro[1])).map((r) => r.id);
    if (!em.length && !FORA_DE_PROPOSITO.has(m.id)) erro(onde + ': fora de qualquer cômodo ou área');
    if (em.length && FORA_DE_PROPOSITO.has(m.id)) erro(onde + ': deveria estar fora do apartamento');
    m._em = em;
  }
  /* rótulos */
  for (const r of andar.rotulos) {
    const onde = A + ':' + r.id;
    if (!Array.isArray(r.pts) || r.pts.length !== 1) erro(onde + ': pts deve ter 1 ponto');
    if (typeof r.texto !== 'string' || !r.texto.trim()) erro(onde + ': sem texto');
    if (!(r.tam >= 8 && r.tam <= 30)) erro(onde + ': tam estranho ' + r.tam);
    if (![400, 500, 600, 700].includes(r.peso)) erro(onde + ': peso estranho ' + r.peso);
    if (typeof r.rot !== 'number') erro(onde + ': rot deve ser número');
    if (!CORES.includes(r.cor)) erro(onde + ': cor fora do contrato: ' + r.cor);
    if (r.de !== undefined && !regioes.some((x) => x.id === r.de)) erro(onde + ': de: aponta para região inexistente');
  }
  /* nenhum rótulo repete o nome de um cômodo na posição do nome (os nomes o desenho gera) */
  for (const r of andar.rotulos) for (const g of regioes) {
    if (r.texto.replace(/\s+/g, ' ').toLowerCase() === g.nome.toLowerCase() && !r.de) erro(A + ':' + r.id + ': rótulo repete o nome de ' + g.id + ' sem marcar de:');
  }
  ok(A + ': ' + LISTAS.map((l) => contagem[A][l] + ' ' + l).join(', '));
  ok(A + ': ' + regioes.length + ' polígonos simples, horários, com área > 0 e rótulo dentro; ' + andar.aberturas.length + ' aberturas sobre parede');
}
/* a escada coincide nos dois andares (canto em leque) */
{
  const c1 = JSON.stringify(BASE.andares[0].escadas[0].caixas[1].pts), c2 = JSON.stringify(BASE.andares[1].escadas[0].caixas[1].pts);
  if (c1 !== c2) erro('o canto em leque da escada não coincide entre os andares'); else ok('o canto em leque da escada coincide nos dois andares ' + c1);
}

/* ---------- 3. JSON de ref/ ---------- */
console.log('\n3. Comparação com os JSON de ref/');
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const N = (v) => JSON.parse(JSON.stringify(v));
for (const andar of BASE.andares) {
  const arq = path.join(RAIZ, 'ref', REF[andar.id] + '.json');
  const ref = JSON.parse(fs.readFileSync(arq, 'utf8'));
  const idsRef = Object.keys(ref.comodos);
  if (!igual(idsRef, andar.comodos.map((c) => c.id))) erro(andar.id + ': cômodos diferentes do JSON: ' + idsRef + ' x ' + andar.comodos.map((c) => c.id));
  for (const c of andar.comodos) {
    const r = ref.comodos[c.id]; if (!r) continue;
    if (!igual(N(r.contorno), c.pts)) erro(andar.id + ':' + c.id + ': contorno diferente do JSON');
    if ((r.lajota_cm || 0) !== c.piso) erro(andar.id + ':' + c.id + ': piso diferente do JSON');
    if (r.nome.toLowerCase() !== c.nome.toLowerCase()) erro(andar.id + ':' + c.id + ': nome diferente do JSON (' + r.nome + ' x ' + c.nome + ')');
  }
  const ext = ref.varanda || ref.terraco;
  if (!igual(N(ext), andar.areas[0].pts)) erro(andar.id + ': área externa diferente do JSON');
  if (ref.aberturas.length !== andar.aberturas.length) erro(andar.id + ': número de aberturas diferente do JSON');
  ref.aberturas.forEach((r, i) => {
    const ab = andar.aberturas[i]; if (!ab) return;
    if (r.tipo !== ab.tipo || !igual(N([r.de, r.ate]), ab.pts) || r.nome !== ab.nome) erro(andar.id + ':' + ab.id + ': diferente do JSON (' + r.nome + ')');
  });
  const caixaDe = (ids) => { const p = [].concat(...ids.map((id) => andar.moveis.find((m) => m.id === id).pts)); return [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]; };
  if (ref.deck && !igual(ref.deck, caixaDe(['m_deck']))) erro(andar.id + ': deck diferente do JSON');
  if (ref.piscina && !igual(ref.piscina, caixaDe(['m_piscina']))) erro(andar.id + ': piscina diferente do JSON');
  if (ref.degraus && !igual(ref.degraus, caixaDe(['m_degrau_deck_1', 'm_degrau_deck_2', 'm_degrau_deck_3']))) erro(andar.id + ': degraus diferentes do JSON');
  ok(andar.id + ': ' + andar.comodos.length + ' contornos, área externa, ' + andar.aberturas.length + ' aberturas' + (ref.deck ? ', deck, piscina e degraus' : '') + ' iguais a ref/' + REF[andar.id] + '.json');
}

/* ---------- 4. primitiva por primitiva com ref/*.svg ---------- */
console.log('\n4. Comparação primitiva por primitiva com os SVG de ref/');
const n1 = (v) => { const x = Math.round(parseFloat(v) * 10) / 10; return (Object.is(x, -0) ? 0 : x).toFixed(1); };
const nums = (s) => s.replace(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g, (m) => n1(m));
function primitivas(svg) {
  svg = svg.replace(/<defs>[\s\S]*?<\/defs>/, '');
  const at = (t, n) => { const m = new RegExp('\\b' + n + '="([^"]*)"').exec(t); return m ? m[1] : null; };
  const out = [];
  const re = /<text\b([^>]*)>([\s\S]*?)<\/text>|<g\b([^>]*)>[\s\S]*?<\/g>|<(rect|line|polyline|polygon|path|circle|ellipse)\b([^>]*?)\/?>/g;
  let m;
  while ((m = re.exec(svg))) {
    if (m[1] !== undefined) {
      const t = m[1], rot = /rotate\((-?[\d.]+)/.exec(at(t, 'transform') || '');
      const txt = m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<');
      out.push({ tag: 'text', y: parseFloat(at(t, 'y')), x: parseFloat(at(t, 'x')), tam: +at(t, 'font-size'), txt,
        sig: ['text', n1(at(t, 'x')), n1(at(t, 'y')), at(t, 'font-size'), at(t, 'font-weight') || '400', at(t, 'text-anchor') || 'start', rot ? n1(rot[1]) : '0.0', txt].join('|') });
    } else if (m[3] !== undefined) {
      const tr = at(m[3], 'transform') || '';
      const y = /translate\(\S+ (\S+)\)/.exec(tr);
      out.push({ tag: 'g', y: y ? parseFloat(y[1]) : 0, sig: 'g|' + nums(tr) });
    } else {
      const tag = m[4], t = m[5];
      let sig, y = 0;
      if (tag === 'rect') { if (at(t, 'x') === null) continue; y = parseFloat(at(t, 'y')); sig = ['rect', n1(at(t, 'x')), n1(at(t, 'y')), n1(at(t, 'width')), n1(at(t, 'height'))].join('|'); }
      else if (tag === 'line') { y = Math.min(parseFloat(at(t, 'y1')), parseFloat(at(t, 'y2'))); sig = ['line', n1(at(t, 'x1')), n1(at(t, 'y1')), n1(at(t, 'x2')), n1(at(t, 'y2'))].join('|'); }
      else if (tag === 'polyline' || tag === 'polygon') { sig = tag + '|' + nums(at(t, 'points')) + (tag === 'polygon' ? '|' + (at(t, 'stroke') && at(t, 'fill') === 'none' ? 'contorno' : 'cheio') : ''); }
      else if (tag === 'path') sig = 'path|' + nums(at(t, 'd'));
      else if (tag === 'circle') { y = parseFloat(at(t, 'cy')); sig = ['circle', n1(at(t, 'cx')), n1(at(t, 'cy')), n1(at(t, 'r'))].join('|'); }
      else if (tag === 'ellipse') { y = parseFloat(at(t, 'cy')); sig = ['ellipse', n1(at(t, 'cx')), n1(at(t, 'cy')), n1(at(t, 'rx')), n1(at(t, 'ry'))].join('|'); }
      out.push({ tag, y, sig, r: tag === 'circle' ? +at(t, 'r') : 0, h: tag === 'rect' ? +at(t, 'height') : 0 });
    }
  }
  return out;
}
/* diferenças combinadas: o que o croqui tem e os dados NÃO levam (regras) + trocas anotadas em notas/d.md (listas exatas) */
function combinadas(andarId) {
  const { X, Y } = moldura(andarId);
  const T = (x, y, tam, peso, txt, anc, rot) => ['text', n1(X(x)), n1(Y(y)), tam, peso, anc || 'middle', n1(rot || 0), txt].join('|');
  const nomes = {       // nome(x, y, a, b, size) e txt(...) de nomes/medidas nos scripts
    a1: [T(1.2, 4.0, 20, 700, 'SALA'), T(1.2, 3.74, 13, 500, '≈ 7,4 m de comprimento'), T(1.2, 3.52, 12, 500, '4,1 m no fundo · 3,0 m na frente'),
      T(4.5, 5.6, 19, 700, 'SUÍTE'), T(4.5, 5.34, 13, 500, '≈ 2,8 × 3,4 m'), T(6.75, 4.78, 10, 700, 'BANHO SUÍTE'),
      T(6.3, 2.35, 19, 700, 'QUARTO 2'), T(6.3, 2.09, 13, 500, '≈ 3,4 × 2,8 m'), T(3.87, 2.12, 10, 700, 'BANHO SOCIAL'),
      T(-1.95, 3.1, 15, 700, 'COZINHA'), T(-1.95, 2.84, 13, 500, '≈ 2,0 × 3,7 m'),
      T(-1.35, 6.2, 12, 700, 'QUARTO DE'), ['text', n1(X(-1.35)), n1(Y(6.2) + 14.4), 12, 700, 'middle', '0.0', 'SERVIÇO'].join('|'), T(-1.35, 5.7, 13, 500, '≈ 1,8 × 2,5 m'),
      T(0.45, -0.1, 9, 700, 'LAVABO'), T(1.5, 7.92, 14, 700, 'VARANDA')],
    a2: [T(1.45, 2.95, 17, 700, 'SALA DE CIMA'), T(1.45, 2.69, 13, 500, '≈ 3,6 × 3,35 m + vão da escada'),
      T(-2.1, 3.1, 14, 700, 'QUARTO'), ['text', n1(X(-2.1)), n1(Y(3.1) + 16.8), 14, 700, 'middle', '0.0', 'DE CIMA'].join('|'), T(-2.1, 2.6, 13, 500, '≈ 2,6 × 2,75 m'),
      T(-2.75, 0.75, 9, 700, 'BANHEIRO'), T(-1.15, 0.62, 10, 700, 'HALL'), T(1.6, 5.9, 20, 700, 'TERRAÇO')]
  };
  const L = (x0, y0, x1, y1) => ['line', n1(X(x0)), n1(Y(y0)), n1(X(x1)), n1(Y(y1))].join('|');
  const R = (x0, y0, x1, y1) => ['rect', n1(X(x0)), n1(Y(y1)), n1((x1 - x0) * S), n1((y1 - y0) * S)].join('|');
  const trocas = {
    a1: { soRef: [[L(-2.0, 0.22, -1.32, 0.22), 'seta da entrada (linha) -> virou rótulo "→"']],
      soMeu: [[T(-1.66, 0.15, 22, 700, '→'), 'rótulo "→" no lugar da seta da entrada']] },
    a2: { soRef: [[R(6.65, 2.35, 7.45, 3.15), 'degraus do deck (1 caixa) -> 3 tábuas'], [L(6.65, 2.62, 7.45, 2.62), 'linha de degrau do deck'], [L(6.65, 2.88, 7.45, 2.88), 'linha de degrau do deck'],
        [T(1.6, 5.64, 13, 500, 'piso de pedra · descoberto'), 'legenda do terraço desceu uma linha'], [T(-2.05, 4.75, 10, 500, 'parede alta', 'start'), '"parede alta" alinhado à esquerda -> ponto no meio']],
      soMeu: [[R(6.65, 2.35, 7.45, 2.62), 'tábua 1'], [R(6.65, 2.62, 7.45, 2.88), 'tábua 2'], [R(6.65, 2.88, 7.45, 3.15), 'tábua 3'],
        [T(1.6, 5.38, 13, 500, 'piso de pedra · descoberto'), 'legenda do terraço desceu uma linha'], [T(-1.78, 4.75, 10, 500, 'parede alta'), '"parede alta" com o ponto no meio']] }
  };
  return { nomes: nomes[andarId], trocas: trocas[andarId] };
}
fs.mkdirSync(SAIDA, { recursive: true });
fs.writeFileSync(path.join(SAIDA, 'base.json'), JSON.stringify(BASE, (k, v) => (k[0] === '_' ? undefined : v), 1));
for (const andar of BASE.andares) {
  const m = moldura(andar.id);
  const meuSvg = desenharAndar(BASE, andar, {});
  fs.writeFileSync(path.join(SAIDA, andar.id + '.svg'), desenharAndar(BASE, andar, { nomes: true, titulo: 'Conferência dos dados · ' + andar.nome + ' (js/dados.js)' }));
  const ref = primitivas(fs.readFileSync(path.join(RAIZ, 'ref', REF[andar.id] + '.svg'), 'utf8'));
  const meu = primitivas(meuSvg);
  const saco = new Map();
  for (const p of meu) saco.set(p.sig, (saco.get(p.sig) || 0) + 1);
  const soRef = [];
  let iguais = 0;
  for (const p of ref) { const n = saco.get(p.sig) || 0; if (n) { saco.set(p.sig, n - 1); iguais++; } else soRef.push(p); }
  const soMeu = []; for (const [sig, n] of saco) for (let i = 0; i < n; i++) soMeu.push(sig);

  const { nomes, trocas } = combinadas(andar.id);
  const usado = new Set();
  const consome = (lista, sig) => { const i = lista.findIndex((e, k) => !usado.has(lista) && false); return i; };
  const pend = { nomes: nomes.slice(), soRef: trocas.soRef.map((e) => e[0]), soMeu: trocas.soMeu.map((e) => e[0]) };
  const tira = (lista, sig) => { const i = lista.indexOf(sig); if (i < 0) return false; lista.splice(i, 1); return true; };
  const cont = { titulo: 0, legenda: 0, escala: 0, duvida: 0, nomes: 0, trocas: 0 };
  const yLegenda = MT + m.PLAN_H + 5;
  const inesperadas = [];
  for (const p of soRef) {
    if (p.tag === 'text' && p.x === 40 && (p.y === 46 || p.y === 78)) cont.titulo++;
    else if (p.y >= yLegenda) cont.legenda++;
    else if ((p.tag === 'rect' && p.h === 10) || (p.tag === 'text' && /^(0|[123] m|escala aproximada)$/.test(p.txt))) cont.escala++;
    else if ((p.tag === 'circle' && p.r === 15) || (p.tag === 'text' && p.tam === 17 && /^[123]$/.test(p.txt))) cont.duvida++;
    else if (tira(pend.nomes, p.sig)) cont.nomes++;
    else if (tira(pend.soRef, p.sig)) cont.trocas++;
    else inesperadas.push('só no croqui: ' + p.sig);
  }
  for (const sig of soMeu) { if (!tira(pend.soMeu, sig)) inesperadas.push('só nos dados: ' + sig); }
  for (const s of pend.nomes) inesperadas.push('esperava este nome/medida só no croqui e não achei: ' + s);
  for (const s of pend.soRef) inesperadas.push('esperava esta diferença só no croqui e não achei: ' + s);
  for (const s of pend.soMeu) inesperadas.push('esperava esta diferença só nos dados e não achei: ' + s);
  console.log('  ' + andar.id + ' x ref/' + REF[andar.id] + '.svg: ' + ref.length + ' primitivas no croqui, ' + meu.length + ' nos dados, ' + iguais + ' idênticas');
  console.log('     de fora por combinação: título ' + cont.titulo + ', legenda ' + cont.legenda + ', escala ' + cont.escala + ', dúvidas ' + cont.duvida + ', nomes e medidas ' + cont.nomes + ', trocas anotadas ' + cont.trocas + ' (croqui) / ' + trocas.soMeu.length + ' (dados)');
  for (const t of trocas.soRef) console.log('       · ' + t[1]);
  if (inesperadas.length) { for (const i of inesperadas) erro(andar.id + ': ' + i); }
  else ok(andar.id + ': nenhuma diferença inesperada');
}

/* ---------- resumo ---------- */
console.log('\nAberturas e a parede em que cada uma está (cômodo:lado):');
for (const andar of BASE.andares) for (const ab of andar.aberturas) console.log('  ' + andar.id + ' ' + ab.id.padEnd(20) + ab.tipo.padEnd(7) + (ab._parede || []).join(' | '));
console.log('\nContagem por andar:');
for (const a of Object.keys(contagem)) console.log('  ' + a + ': ' + JSON.stringify(contagem[a]));
if (avisos.length) { console.log('\nAvisos (' + avisos.length + '):'); avisos.forEach((a) => console.log('  ! ' + a)); }
if (erros.length) { console.log('\nERROS (' + erros.length + '):'); erros.forEach((e) => console.log('  x ' + e)); process.exit(1); }
console.log('\nTUDO CERTO: 0 erros, ' + avisos.length + ' avisos.');

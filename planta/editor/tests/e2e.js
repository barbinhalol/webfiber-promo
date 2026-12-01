#!/usr/bin/env node
/* Teste de ponta a ponta do editor da planta (agente D).

     node tests/e2e.js                     # index.html (celular + PC) e, se existir, planta-editor.html (passada curta)
     node tests/e2e.js --alvo index        # só a página de desenvolvimento
     node tests/e2e.js --alvo artifact     # só o planta-editor.html gerado pelo build.py
     node tests/e2e.js --so celular|pc     # só uma das passadas
     node tests/e2e.js --sem-3d            # pula a aba Croqui 3D
     node tests/e2e.js --pagina /tests/mocks-d/site/index.html   # outra página do mesmo servidor (imitações)
     PORTA=8765 node tests/e2e.js          # usa o servidor que já estiver nessa porta (bash tests/servir.sh), ou sobe um nela

   Sem PORTA, sobe o seu próprio servidor (bash tests/servir.sh) numa porta livre qualquer e o derruba no fim: assim o
   teste não depende de (nem atrapalha) outro servidor que alguém tenha deixado na 8765.
   Celular: viewport 400 × 820 com toque (dedo de verdade pelo protocolo do Chromium). PC: 1280 × 800 com mouse.
   O que confere: os dois andares desenham no lugar certo; toque num cômodo abre a folha; toque numa medida salva um valor;
   dedo parado 600 ms abre as observações e cria uma; modo Paredes com os botões de cm, desfazer/refazer e arraste da alça;
   recarrega e continua tudo salvo (localStorage); aba Croqui 3D cria o <canvas>; duplo clique no PC; nenhum erro de
   console e nenhum pedido a endereço externo (fora Google Fonts e o three.js da CDN, que são atendidos aqui mesmo, sem rede).
   Capturas de tela em tests/mocks-d/saida/e2e-*.png. Sai com código 1 se algo falhar.
   Os ids usados estão em notas/d.md. */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const EDITOR = path.resolve(__dirname, '..');
const SAIDA = path.join(__dirname, 'mocks-d', 'saida');
const THREE_LOCAL = path.join(__dirname, 'mocks-d', 'vendor', 'three.min.js');
let PORTA = +(process.env.PORTA || 0);
let ORIGEM = 'http://127.0.0.1:' + PORTA;
const ARGS_GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];   // 3D sem placa de vídeo

function opcao(nome, padrao) { const i = process.argv.indexOf('--' + nome); return i < 0 ? padrao : (process.argv[i + 1] || true); }
const tem = (nome) => process.argv.includes('--' + nome);
const ALVO = opcao('alvo', fs.existsSync(path.join(EDITOR, 'planta-editor.html')) ? 'ambos' : 'index');
const SO = opcao('so', '');
const SEM_3D = tem('sem-3d');
const PAGINA = opcao('pagina', '/index.html');

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const r3 = (v) => Math.round(v * 1000) / 1000;

/* ------------------------------------------------------------------ relatório ------------------------------------------------------------------ */
const resultado = { ok: 0, falhou: 0, avisos: 0, linhas: [] };
function linha(t) { resultado.linhas.push(t); console.log(t); }
class Passada {
  constructor(nome) { this.nome = nome; this.morta = false; this.erros = []; this.externos = []; linha('\n== ' + nome + ' =='); }
  async passo(nome, fn, opc) {
    opc = opc || {};
    if (this.morta) { linha('  pulou   ' + nome + ' (a página não abriu)'); return null; }
    const t0 = Date.now();
    try {
      const det = await fn();
      resultado.ok++;
      linha('  ok      ' + nome + (det ? ' — ' + det : '') + '  (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
      return true;
    } catch (e) {
      const msg = String((e && e.message) || e).split('\n').slice(0, 6).join('\n            ');
      if (opc.brando) { resultado.avisos++; linha('  aviso   ' + nome + ' — ' + msg); }
      else { resultado.falhou++; linha('  FALHOU  ' + nome + ' — ' + msg); }
      if (opc.fatal) this.morta = true;
      return false;
    }
  }
  aviso(t) { resultado.avisos++; linha('  aviso   ' + t); }
}
function exige(cond, msg) { if (!cond) throw new Error(msg); }

/* ------------------------------------------------------------------ servidor ------------------------------------------------------------------ */
function responde(url) {
  return new Promise((ok) => {
    const req = http.get(url, (res) => { res.resume(); ok(res.statusCode); });
    req.on('error', () => ok(0));
    req.setTimeout(1500, () => { req.destroy(); ok(0); });
  });
}
function portaLivre() {
  return new Promise((ok, falha) => { const s = require('net').createServer(); s.on('error', falha); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
}
async function subirServidor() {
  if (!PORTA) PORTA = await portaLivre();
  ORIGEM = 'http://127.0.0.1:' + PORTA;
  if (await responde(ORIGEM + '/CONTRATO.md')) return null;                      // PORTA dada e já tem um rodando nela (servir.sh)
  const filho = spawn('bash', [path.join(__dirname, 'servir.sh')], { env: Object.assign({}, process.env, { PORTA: String(PORTA) }), stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await responde(ORIGEM + '/CONTRATO.md')) return filho; await espera(150); }
  filho.kill();
  throw new Error('o servidor não subiu na porta ' + PORTA);
}

/* ------------------------------------------------------------------ funções que rodam DENTRO da página ------------------------------------------------------------------ */
/* estado salvo no aparelho: procura em todo o localStorage um objeto com `andares` (geometria) e outro com `medidas` + `obs` (anotações) */
function naPaginaSalvo() {
  const out = { geometria: null, anotacoes: null, chaves: [] };
  let n = 0;
  try { n = localStorage.length; } catch (e) { return out; }
  for (let i = 0; i < n; i++) {
    const k = localStorage.key(i);
    let v;
    try { v = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
    out.chaves.push(k);
    (function anda(o, prof) {
      if (!o || typeof o !== 'object' || prof > 4) return;
      if (!out.geometria && Array.isArray(o.andares) && o.andares[0] && Array.isArray(o.andares[0].comodos)) { out.geometria = o; return; }
      if (!out.anotacoes && o.medidas && typeof o.medidas === 'object' && o.obs && typeof o.obs === 'object') { out.anotacoes = o; return; }
      for (const kk of Object.keys(o)) anda(o[kk], prof + 1);
    })(v, 0);
  }
  return out;
}
/* onde cada região está NA TELA: lê os polígonos do SVG e ajusta a transformação metros -> pixels (não depende de como o desenho é feito) */
function naPaginaMedir(regioes) {
  const svg = document.querySelector('#planta');
  if (!svg) return { erro: 'sem #planta' };
  function tela(el) {
    const m = el.getScreenCTM();
    if (!m) return null;
    let loc = [];
    const tag = el.tagName.toLowerCase();
    if (tag === 'polygon') { for (let i = 0; i < el.points.numberOfItems; i++) { const p = el.points.getItem(i); loc.push([p.x, p.y]); } }
    else if (tag === 'path') {
      const d = el.getAttribute('d') || '';
      if (/[^MLHVZmlhvz0-9eE.,\s+-]/.test(d)) return null;
      let x = 0, y = 0;
      const re = /([MLHVZmlhvz])([^MLHVZmlhvz]*)/g;
      let mm;
      while ((mm = re.exec(d))) {
        const c = mm[1], ns = (mm[2].match(/-?\d*\.?\d+(?:e-?\d+)?/gi) || []).map(Number);
        if (c === 'Z' || c === 'z') continue;
        if (c === 'H') { for (const v of ns) { x = v; loc.push([x, y]); } }
        else if (c === 'h') { for (const v of ns) { x += v; loc.push([x, y]); } }
        else if (c === 'V') { for (const v of ns) { y = v; loc.push([x, y]); } }
        else if (c === 'v') { for (const v of ns) { y += v; loc.push([x, y]); } }
        else for (let i = 0; i + 1 < ns.length; i += 2) { if (c === 'M' || c === 'L') { x = ns[i]; y = ns[i + 1]; } else { x += ns[i]; y += ns[i + 1]; } loc.push([x, y]); }
      }
    } else return null;
    if (loc.length > 3) { const a = loc[0], b = loc[loc.length - 1]; if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) loc.pop(); }
    return loc.map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  }
  function resolver3(M, v) {             // sistema 3×3 por Cramer
    const det = (a) => a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
    const D = det(M);
    if (Math.abs(D) < 1e-12) return null;
    return [0, 1, 2].map((c) => det(M.map((l, i) => l.map((x, j) => (j === c ? v[i] : x)))) / D);
  }
  function afim(P, S) {                   // mínimos quadrados: S ≈ A·[P;1]
    const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], vx = [0, 0, 0], vy = [0, 0, 0];
    P.forEach((p, i) => { const q = [p[0], p[1], 1]; for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) M[a][b] += q[a] * q[b]; vx[a] += q[a] * S[i][0]; vy[a] += q[a] * S[i][1]; } });
    const X = resolver3(M, vx), Y = resolver3(M, vy);
    return X && Y ? [X[0], X[1], X[2], Y[0], Y[1], Y[2]] : null;
  }
  const aplica = (A, p) => [A[0] * p[0] + A[1] * p[1] + A[2], A[3] * p[0] + A[4] * p[1] + A[5]];
  const rms = (A, P, S) => Math.sqrt(P.reduce((s, p, i) => { const q = aplica(A, p); return s + (q[0] - S[i][0]) ** 2 + (q[1] - S[i][1]) ** 2; }, 0) / P.length);
  function alinhamentos(S) {              // todas as rotações e os dois sentidos
    const n = S.length, out = [];
    for (let k = 0; k < n; k++) { out.push(S.map((_, i) => S[(i + k) % n])); out.push(S.map((_, i) => S[(k - i + n) % n])); }
    return out;
  }
  const todos = Array.from(svg.querySelectorAll('polygon, path')).map((el) => ({ el, S: tela(el) })).filter((c) => c.S && c.S.length >= 3);
  const candidatos = (r) => {
    const marcados = todos.filter((c) => c.el.getAttribute('data-regiao') === r.id && c.S.length === r.pts.length);
    return marcados.length ? marcados : todos.filter((c) => c.S.length === r.pts.length);
  };
  /* a transformação sai da região com mais vértices */
  const grande = regioes.slice().sort((a, b) => b.pts.length - a.pts.length)[0];
  let melhor = null;
  for (const c of candidatos(grande)) for (const S of alinhamentos(c.S)) {
    const A = afim(grande.pts, S);
    if (!A) continue;
    const e = rms(A, grande.pts, S);
    if (!melhor || e < melhor.e) melhor = { A, e };
  }
  if (!melhor || melhor.e > 2) return { erro: 'não achei o polígono de ' + grande.id + ' (' + grande.pts.length + ' pontos) no SVG' + (melhor ? '; melhor erro ' + melhor.e.toFixed(1) + ' px' : '') };
  const A = melhor.A, residuos = {};
  for (const r of regioes) {
    let e = null;
    for (const c of candidatos(r)) for (const S of alinhamentos(c.S)) { const x = rms(A, r.pts, S); if (e === null || x < e) e = x; }
    residuos[r.id] = e;
  }
  const b = svg.getBoundingClientRect();
  return { A, escala: Math.hypot(A[0], A[3]), residuos, svg: { x: b.left, y: b.top, w: b.width, h: b.height } };
}
/* textos escritos no desenho (para conferir nomes e etiquetas) */
function naPaginaTextos() {
  const svg = document.querySelector('#planta');
  return svg ? Array.from(svg.querySelectorAll('text')).map((t) => (t.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean) : [];
}
/* etiqueta de medida de um lado: primeiro pelos atributos data-regiao/data-lado; senão, pelo texto mais perto do meio do lado */
function naPaginaEtiqueta(arg) {
  const visivel = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 2 && b.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
  const livre = (x, y) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest && e.closest('#planta')); };
  let el = document.querySelector('#planta [data-regiao="' + arg.regiaoId + '"][data-lado="' + arg.i + '"][class*="etq"]');
  let via = 'data-regiao/data-lado';
  if (el && !visivel(el)) return null;                 // o desenho marca as etiquetas e esta está escondida (sobreposição): não serve
  if (!el && document.querySelector('#planta [data-lado][class*="etq"]')) return null;
  if (!el) {                                           // desenho sem marcação: procura pelo texto mais perto do meio do lado
    via = 'texto';
    let dmin = 90;
    for (const t of document.querySelectorAll('#planta text')) {
      const s = (t.textContent || '').replace(/\s+/g, ' ');
      if (s.indexOf(arg.numero) < 0 || !visivel(t)) continue;
      const b = t.getBoundingClientRect();
      const d = Math.hypot(b.left + b.width / 2 - arg.meio[0], b.top + b.height / 2 - arg.meio[1]);
      if (d < dmin) { dmin = d; el = t; }
    }
  }
  if (!el) return null;
  const b = el.getBoundingClientRect();
  const x = b.left + b.width / 2, y = b.top + b.height / 2;
  return { x, y, w: b.width, h: b.height, via, livre: livre(x, y), texto: (el.textContent || '').replace(/\s+/g, ' ').trim(), classe: String(el.getAttribute('class') || '') };
}
function naPaginaLivre(p) { const e = document.elementFromPoint(p[0], p[1]); return !!(e && e.closest && e.closest('#planta')); }
function naPaginaVisivel(sel) {
  const el = document.querySelector(sel);
  if (!el) return false;
  const cs = getComputedStyle(el), b = el.getBoundingClientRect();
  return !el.hidden && cs.display !== 'none' && cs.visibility !== 'hidden' && b.width > 0 && b.height > 0;
}

/* ------------------------------------------------------------------ uma passada ------------------------------------------------------------------ */
async function passada(nav, cfg) {
  const P = new Passada(cfg.nome);
  const contexto = await nav.newContext({ viewport: cfg.viewport, hasTouch: !!cfg.toque, deviceScaleFactor: cfg.toque ? 2 : 1, locale: 'pt-BR' });
  contexto.setDefaultTimeout(8000);
  /* gravador dos eventos do Planta.tresd: só escuta o que o app já escuta, sem registrar ouvinte próprio */
  await contexto.addInitScript(() => {
    const reg = (window.__d_tresd = []);
    const P0 = {};
    let t;
    const embrulhar = (o) => {
      try {
        if (!o || typeof o.aoEvento !== 'function' || o.aoEvento.__d) return;
        const orig = o.aoEvento;
        const novo = function (fn) {
          return orig.call(this, typeof fn === 'function' ? function (e) { try { reg.push(e && e.tipo); } catch (_) { /* nada */ } return fn.apply(this, arguments); } : fn);
        };
        novo.__d = true;
        o.aoEvento = novo;
      } catch (_) { /* objeto congelado: fica sem gravador */ }
    };
    Object.defineProperty(P0, 'tresd', { configurable: true, enumerable: true, get() { embrulhar(t); return t; }, set(v) { t = v; embrulhar(t); } });
    window.Planta = P0;
  });
  /* rede: nada sai desta máquina. Google Fonts -> CSS vazio; three.js da CDN -> cópia local; o resto é barrado e anotado */
  let fragmento = null;
  await contexto.route(/^https?:\/\//, async (rota) => {
    const u = rota.request().url();
    if (u.startsWith(ORIGEM + '/__artifact__')) {
      return rota.fulfill({ status: 200, contentType: 'text/html; charset=utf-8',
        body: '<!doctype html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n</head>\n<body>\n' + fragmento + '</body>\n</html>\n' });
    }
    if (u.startsWith(ORIGEM + '/')) return rota.continue();
    if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) return rota.fulfill({ status: 200, contentType: 'text/css', body: '/* fontes: sem rede no teste */' });
    if (/^https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.147\.0\/build\/three\.min\.js$/.test(u) && fs.existsSync(THREE_LOCAL)) {
      return rota.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(THREE_LOCAL) });
    }
    P.externos.push(u);
    return rota.abort();
  });
  const page = await contexto.newPage();
  let etapa = 'abrir';
  page.on('console', (m) => { if (m.type() === 'error') P.erros.push('[' + etapa + '] console.error: ' + m.text().slice(0, 300)); });
  page.on('pageerror', (e) => P.erros.push('[' + etapa + '] exceção: ' + String(e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e).slice(0, 400)));
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(ORIGEM)) P.erros.push('[' + etapa + '] HTTP ' + r.status() + ' em ' + r.url().replace(ORIGEM, '')); });
  const cdp = cfg.toque ? await contexto.newCDPSession(page) : null;

  /* ---------- gestos ---------- */
  const dedo = (tipo, pts) => cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: pts.map((p) => ({ x: Math.round(p[0] * 10) / 10, y: Math.round(p[1] * 10) / 10, id: 1 })) });
  /* Clique fantasma: depois de um toque, o navegador ainda manda um "click" para o que estiver sob o dedo NAQUELE instante.
     Se o toque na planta abriu um diálogo ou uma folha, esse click cai num botão ou caixinha lá de dentro. O gravador anota
     todo click que chega fora de #planta; cada toque do teste na planta confere se veio algum. */
  const fantasmas = [];
  const instalarGravador = () => page.evaluate(() => {
    if (window.__d_cliques) return;
    window.__d_cliques = [];
    document.addEventListener('click', (e) => {
      const el = e.target;
      if (el && el.closest && el.closest('#planta')) return;
      const rotulo = el && el.closest && el.closest('label, button');
      const controle = !!(el.closest && el.closest('input, button, label, a, select, textarea, [role="button"], [role="tab"]'));
      window.__d_cliques.push((controle ? 'CONTROLE ' : '') + (el.id ? '#' + el.id : el.tagName.toLowerCase()) + (rotulo ? ' ("' + rotulo.textContent.replace(/\s+/g, ' ').trim().slice(0, 40) + '")' : ''));
    }, true);
  });
  const cobertos = [];
  async function livrar(p, oQue) {                // o aviso passageiro ("Desfeito." etc.) cobre o ponto? anota e fecha
    const txt = await page.evaluate((q) => { const e = document.elementFromPoint(q[0], q[1]); const a = e && e.closest && e.closest('#aviso'); return a ? (a.textContent || '').replace(/\s+/g, ' ').trim() : null; }, p);
    if (txt === null) return;
    cobertos.push('o aviso "' + txt + '" cobria ' + (oQue || 'a planta') + ' em (' + Math.round(p[0]) + ', ' + Math.round(p[1]) + ')');
    if (await visivel('#btn-aviso-fechar')) { await acionar('#btn-aviso-fechar'); await espera(250); }
    else await page.waitForFunction((q) => { const e = document.elementFromPoint(q[0], q[1]); return !(e && e.closest && e.closest('#aviso')); }, p, { timeout: 8000 });
  }
  async function tocar(p, oQue) {                 // toque curto na planta
    await livrar(p, oQue);
    await page.evaluate(() => { if (window.__d_cliques) window.__d_cliques.length = 0; });
    if (cfg.toque) { await dedo('touchStart', [p]); await espera(70); await dedo('touchEnd', []); }
    else { await page.mouse.move(p[0], p[1]); await page.mouse.down(); await espera(50); await page.mouse.up(); }
    await espera(350);
    const cliques = await page.evaluate(() => (window.__d_cliques || []).slice());
    if (cfg.toque && cliques.length) fantasmas.push((oQue || 'toque na planta') + ' em (' + Math.round(p[0]) + ', ' + Math.round(p[1]) + ') -> click em ' + cliques.join(', '));
    return cliques;
  }
  async function segurar(p, ms) { await livrar(p, 'o cômodo'); await dedo('touchStart', [p]); await espera(ms); await dedo('touchEnd', []); await espera(250); }
  async function arrastar(a, b) {
    const n = 8;
    if (cfg.toque) {
      await dedo('touchStart', [a]); await espera(120);
      for (let i = 1; i <= n; i++) { await dedo('touchMove', [[a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]]); await espera(30); }
      await espera(120); await dedo('touchEnd', []);
    } else {
      await page.mouse.move(a[0], a[1]); await page.mouse.down(); await espera(80);
      for (let i = 1; i <= n; i++) { await page.mouse.move(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); await espera(30); }
      await espera(80); await page.mouse.up();
    }
    await espera(300);
  }
  const acionar = async (sel) => { const l = page.locator(sel); if (cfg.toque) await l.tap(); else await l.click(); await espera(150); };
  const visivel = (sel) => page.evaluate(naPaginaVisivel, sel);
  const foto = async (nome) => { try { await page.screenshot({ path: path.join(SAIDA, 'e2e-' + cfg.sigla + '-' + nome + '.png') }); } catch (e) { /* sem foto */ } };
  async function arrumar() {                      // fecha dica, aviso, diálogo e folhas que tenham ficado abertos
    for (const sel of ['#btn-dica-fechar', '#btn-medida-cancelar', '#btn-obs-fechar', '#btn-lista-fechar', '#btn-comodo-fechar', '#btn-parede-fechar', '#btn-aviso-fechar']) {
      if (await visivel(sel)) { try { await acionar(sel); } catch (e) { /* segue */ } }
    }
  }
  async function modo(m) { await arrumar(); await acionar('#modo-' + m); await espera(250); }

  /* ---------- estado e medidas ---------- */
  const salvo = () => page.evaluate(naPaginaSalvo);
  async function esperarSalvo(pred, oQue) {
    let s = null;
    for (let i = 0; i < 40; i++) { s = await salvo(); let ok = false; try { ok = pred(s); } catch (e) { ok = false; } if (ok) return s; await espera(150); }
    const tela = await page.evaluate(() => {
      const t = (sel) => { const e = document.querySelector(sel); if (!e) return ''; const cs = getComputedStyle(e); return (!e.hidden && cs.display !== 'none') ? (e.textContent || '').replace(/\s+/g, ' ').trim() : ''; };
      const es = document.querySelector('#estado-salvamento');
      return { erroParede: t('#parede-erro'), erroMedida: t('#medida-erro'), aviso: t('#aviso-texto'), leitura: t('#faixa-leitura'), salvamento: es ? (es.getAttribute('data-estado') || '') + ' / ' + (es.textContent || '').replace(/\s+/g, ' ').trim() : '' };
    });
    const visto = Object.keys(tela).filter((k) => tela[k]).map((k) => k + ': "' + tela[k] + '"').join('; ');
    await foto('falha-' + Date.now() % 100000);
    throw new Error('em 6 s o localStorage não mostrou ' + oQue + '. Na tela — ' + (visto || 'nenhuma mensagem') + ' (chaves: ' + JSON.stringify(s && s.chaves) + ')');
  }
  let BASE = null;
  async function andarAtual(andarId) {            // geometria em vigor: a salva no aparelho ou, se ainda não há, a base
    const s = await salvo();
    const g = s.geometria || BASE;
    return g.andares.find((a) => a.id === andarId);
  }
  const regioesDe = (andar) => andar.comodos.concat(andar.areas).map((r) => ({ id: r.id, nome: r.nome, pts: r.pts }));
  const regiaoDe = (andar, id) => regioesDe(andar).find((r) => r.id === id);
  const ladoDe = (r, i) => { const a = r.pts[i], b = r.pts[(i + 1) % r.pts.length]; return { a, b, comp: Math.hypot(b[0] - a[0], b[1] - a[1]), meio: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; };
  function normalFora(r, i) {
    let s = 0;
    for (let k = 0; k < r.pts.length; k++) { const a = r.pts[k], b = r.pts[(k + 1) % r.pts.length]; s += a[0] * b[1] - b[0] * a[1]; }
    const L = ladoDe(r, i), dx = (L.b[0] - L.a[0]) / L.comp, dy = (L.b[1] - L.a[1]) / L.comp;
    return s < 0 ? [-dy, dx] : [dy, -dx];         // polígono horário (y para cima): fora = à esquerda do sentido do lado
  }
  const fmt = (m) => (Math.round(m * 100) / 100).toFixed(2).replace('.', ',');
  async function medir(andarId) {
    const andar = await andarAtual(andarId);
    const m = await page.evaluate(naPaginaMedir, regioesDe(andar));
    exige(!m.erro, m.erro);
    m.andar = andar;
    m.tela = (x, y) => [m.A[0] * x + m.A[1] * y + m.A[2], m.A[3] * x + m.A[4] * y + m.A[5]];
    return m;
  }
  async function confereAndar(andarId, nomeAndar) {
    const m = await medir(andarId);
    const regs = regioesDe(m.andar);
    const ruins = regs.filter((r) => m.residuos[r.id] === null || m.residuos[r.id] > 1.5);
    exige(!ruins.length, 'regiões fora do lugar ou não desenhadas: ' + ruins.map((r) => r.id + (m.residuos[r.id] === null ? ' (sem polígono)' : ' (' + m.residuos[r.id].toFixed(1) + ' px)')).join(', '));
    const pior = Math.max(...regs.map((r) => m.residuos[r.id]));
    const dentro = regs.every((r) => r.pts.every((p) => { const t = m.tela(p[0], p[1]); return t[0] >= m.svg.x - 1 && t[0] <= m.svg.x + m.svg.w + 1 && t[1] >= m.svg.y - 1 && t[1] <= m.svg.y + m.svg.h + 1; }));
    exige(dentro, 'o andar não cabe inteiro na área da planta depois de enquadrar');
    const textos = (await page.evaluate(naPaginaTextos)).join(' | ').toLowerCase().replace(/\s+/g, '');
    const semNome = regs.filter((r) => textos.indexOf(r.nome.toLowerCase().replace(/\s+/g, '')) < 0 && !r.nome.toLowerCase().split(' ').every((w) => textos.indexOf(w) >= 0));
    exige(semNome.length <= Math.floor(regs.length * 0.3), 'nomes que não aparecem no desenho: ' + semNome.map((r) => r.nome).join(', '));
    if (semNome.length) P.aviso(nomeAndar + ': nome não escrito no desenho: ' + semNome.map((r) => r.nome).join(', '));
    const n = await page.evaluate(() => document.querySelectorAll('#planta *').length);
    return regs.length + ' regiões no lugar (erro máx. ' + pior.toFixed(2) + ' px, ' + m.escala.toFixed(1) + ' px/m), ' + (regs.length - semNome.length) + '/' + regs.length + ' nomes, ' + n + ' elementos no SVG';
  }
  async function esperarPronta() {
    await page.waitForFunction(() => {
      const svg = document.querySelector('#planta');
      if (!svg || !window.Planta || !window.Planta.BASE) return false;
      const veu = document.querySelector('#carregando');
      let coberto = false;
      if (veu) { const cs = getComputedStyle(veu); coberto = !veu.hidden && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05; }
      return svg.querySelectorAll('polygon, path, rect, line').length >= 20 && !coberto;
    }, null, { timeout: 15000 });
    await espera(400);
  }

  /* =============================== abrir =============================== */
  await P.passo('abre a página', async () => {
    if (cfg.artifact) {
      fragmento = fs.readFileSync(path.join(EDITOR, 'planta-editor.html'), 'utf8');
      exige(fragmento.startsWith('<title>'), 'planta-editor.html não começa por <title>');
      exige(!/<!doctype|<html[\s>]|<head[\s>]|<body[\s>]/i.test(fragmento.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')), 'planta-editor.html tem doctype/html/head/body');
    }
    const pag = cfg.artifact ? '/__artifact__.html' : PAGINA;
    const r = await page.goto(ORIGEM + pag + (pag.indexOf('?') < 0 ? '?' : '&') + 'aba=croqui', { waitUntil: 'load' });   // a página abre no 3D; este roteiro parte do croqui
    exige(r && r.status() === 200, 'HTTP ' + (r && r.status()));
    await esperarPronta();
    BASE = await page.evaluate(() => JSON.parse(JSON.stringify(window.Planta.BASE)));
    await instalarGravador();
    exige(await visivel('#app') && await visivel('#planta'), '#app ou #planta invisível');
    exige(!(await visivel('#falha')), 'a página mostra a mensagem de falha (#falha)');
    const titulo = await page.title();
    exige(titulo === 'Planta do apartamento', 'título da página: "' + titulo + '"');
    const s = await salvo();
    await foto('1-abriu');
    return 'título certo; ' + (s.geometria || s.anotacoes ? 'já havia dados no aparelho' : 'nada salvo ainda (abre com a base)');
  }, { fatal: true });
  if (P.morta) { await foto('0-nao-abriu'); await finalizar(); return P; }

  await P.passo('dica da primeira visita aparece e some ao dispensar', async () => {
    exige(await visivel('#dica'), '#dica não apareceu na primeira visita');
    await acionar('#btn-dica-fechar');
    exige(!(await visivel('#dica')), '#dica continuou na tela');
  }, { brando: true });
  await arrumar();

  /* =============================== os dois andares =============================== */
  etapa = 'andares';
  await P.passo('1º andar desenha', () => confereAndar('a1', '1º andar'));
  await P.passo('2º andar desenha (aba 2º andar)', async () => {
    await acionar('#aba-a2'); await espera(500);
    const det = await confereAndar('a2', '2º andar');
    await foto('2-andar2');
    return det;
  });
  await P.passo('volta para o 1º andar', async () => { await acionar('#aba-a1'); await espera(500); await medir('a1'); });
  if (cfg.toque) {
    await P.passo('sem rolagem horizontal a 400 px e a 380 px', async () => {
      const larguras = [];
      for (const w of [400, 380]) {
        await page.setViewportSize({ width: w, height: cfg.viewport.height }); await espera(300);
        const d = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, corpo: document.body.scrollWidth, janela: window.innerWidth }));
        exige(d.doc <= d.janela + 1 && d.corpo <= d.janela + 1, 'a ' + w + ' px a página fica com ' + Math.max(d.doc, d.corpo) + ' px de largura');
        larguras.push(w);
      }
      await page.setViewportSize(cfg.viewport); await espera(300);
      return larguras.join(' e ') + ' px';
    });
  }
  if (cfg.fumaca) { await tresD(); await finalizar(); return P; }

  /* =============================== toque num cômodo =============================== */
  etapa = 'toque';
  const LIVRE = { quarto2: [5.5, 0.9], sala: [1.2, 5.5], suite: [4.2, 3.9], cozinha: [-1.5, 1.9] };     // pontos de piso livre na base 3 (sem móvel, nome nem rótulo)
  async function pontoLivre(m, ids) {
    for (const id of ids) {
      const r = regiaoDe(m.andar, id), base = regiaoDe(BASE.andares[0], id);
      if (!r || !LIVRE[id]) continue;
      /* o ponto anda junto se a planta foi esticada: mesmo deslocamento do 1º vértice */
      const p = [LIVRE[id][0] + (r.pts[0][0] - base.pts[0][0]), LIVRE[id][1] + (r.pts[0][1] - base.pts[0][1])];
      const t = m.tela(p[0], p[1]);
      if (await page.evaluate(naPaginaLivre, t)) return { id, nome: r.nome, t };
    }
    throw new Error('nenhum cômodo com piso livre à vista (' + ids.join(', ') + ')');
  }
  await P.passo('toque num cômodo abre a folha com nome e lados (sem metros quadrados)', async () => {
    await modo('ver');
    const alvo = await pontoLivre(await medir('a1'), ['quarto2', 'suite', 'sala']);
    await tocar(alvo.t, 'toque no cômodo ' + alvo.nome);
    await page.waitForFunction(naPaginaVisivel, '#folha-comodo', { timeout: 4000 });
    const d = await page.evaluate(() => ({ nome: document.querySelector('#comodo-nome').textContent.trim(), area: document.querySelector('#comodo-area').textContent.trim(), lados: document.querySelectorAll('#comodo-lados > *').length, obs: document.querySelector('#btn-comodo-obs').textContent.replace(/\s+/g, ' ').trim() }));
    exige(d.nome.toLowerCase() === alvo.nome.toLowerCase(), 'folha de "' + d.nome + '", toquei em "' + alvo.nome + '"');
    exige(await page.evaluate(() => { const a = document.querySelector('#comodo-area'); return !a || a.hidden || !a.textContent.trim(); }), 'a folha ainda mostra metros quadrados: "' + d.area + '"');
    exige(!(await page.evaluate(() => Array.from(document.querySelectorAll('#planta .pl-area')).some((t) => t.style.display !== 'none' && t.getBoundingClientRect().width > 0))), 'a planta ainda mostra metros quadrados');
    exige(d.lados >= 3, 'lista de lados com ' + d.lados + ' itens');
    exige(/Observações \(0\)/.test(d.obs), 'botão de observações: "' + d.obs + '"');
    await foto('3-folha-comodo');
    await acionar('#btn-comodo-fechar');
    return d.nome + ', ' + d.area + ', ' + d.lados + ' lados';
  });

  /* =============================== medida =============================== */
  etapa = 'medida';
  let medida = null;       // { chave, regiaoId, i, novo }
  await P.passo('toque numa medida, digita o valor e salva', async () => {
    await modo('medidas');
    await espera(300);
    const m = await medir('a1');
    /* paredes compridas e retas da base 3: norte e sul do quarto Letícia, oeste da suíte, sul da sala (debaixo da escada),
       oeste da cozinha, oeste da sala, norte do quarto de serviço, oeste do quarto Letícia */
    const candidatos = [['quarto2', 1], ['quarto2', 3], ['suite', 0], ['sala', 7], ['cozinha', 2], ['sala', 0], ['quarto_servico', 3], ['quarto2', 0]];
    let achou = null;
    for (const [id, i] of candidatos) {
      const r = regiaoDe(m.andar, id), L = ladoDe(r, i);
      const e = await page.evaluate(naPaginaEtiqueta, { regiaoId: id, i, numero: fmt(L.comp), meio: m.tela(L.meio[0], L.meio[1]) });
      if (e && e.livre) { achou = { id, i, L, e, nome: r.nome }; break; }
    }
    exige(achou, 'nenhuma etiqueta de medida visível para ' + candidatos.map((c) => c.join(':')).join(', '));
    exige(achou.e.texto.indexOf(fmt(achou.L.comp)) >= 0, 'a etiqueta de ' + achou.id + ':' + achou.i + ' mostra "' + achou.e.texto + '", esperava ' + fmt(achou.L.comp) + ' m');
    exige(/≈/.test(achou.e.texto), 'medida ainda não confirmada deveria vir com ≈: "' + achou.e.texto + '"');
    if (cfg.toque) exige(Math.max(achou.e.w, achou.e.h) >= 39.5 && Math.min(achou.e.w, achou.e.h) >= 27.5, 'área de toque da etiqueta com ' + achou.e.w.toFixed(0) + ' × ' + achou.e.h.toFixed(0) + ' px (mínimo 40 × 28)');
    const cliques = await tocar([achou.e.x, achou.e.y], 'toque na etiqueta de medida ' + achou.id + ':' + achou.i);
    await page.waitForSelector('#dialogo-medida[open]', { timeout: 4000 });
    const novo = r3(achou.L.comp + 0.1);
    const padroes = await page.evaluate(() => ({ empurrar: document.querySelector('#medida-modo-empurrar').checked, ambos: document.querySelector('#medida-ambos').checked, modoTeclado: document.querySelector('#medida-valor').getAttribute('inputmode') }));
    if (cliques.length) {
      /* o mesmo toque clicou em algo do diálogo (cobrado no passo "clique fantasma"); repõe os padrões e segue com o teste */
      if (!padroes.empurrar) await page.locator('#medida-modo-empurrar').setChecked(true);
      if (!padroes.ambos) await page.locator('#medida-ambos').setChecked(true);
      if (await page.evaluate(() => { const a = document.querySelector('#medida-ponta-auto'); return !!a && !a.checked; })) await page.locator('#medida-ponta-auto').setChecked(true);
    } else exige(padroes.empurrar && padroes.ambos, 'padrões do diálogo: "A planta toda acompanha" e "Aplicar nos dois andares" deveriam vir ligados');
    exige(padroes.modoTeclado === 'decimal', 'campo sem inputmode="decimal"');
    exige(await page.evaluate(() => !document.querySelector('#medida-ajustar').checked && document.querySelector('#medida-opcoes').hidden), 'por padrão a medida só fica anotada ("Mudar também o desenho" desligado)');
    await page.locator('#medida-ajustar').setChecked(true, { force: true });      // este passo confere o ajuste do desenho
    await page.fill('#medida-valor', fmt(novo));
    await foto('4-dialogo-medida');
    await acionar('#btn-medida-salvar');
    await espera(300);
    if (await page.evaluate(() => !!document.querySelector('#dialogo-medida[open]'))) {
      const err = await page.evaluate(() => { const e = document.querySelector('#medida-erro'); return e && !e.hidden ? e.textContent.trim() : ''; });
      throw new Error('o diálogo não fechou ao salvar' + (err ? '; erro mostrado: "' + err + '"' : ''));
    }
    const chave = 'a1:' + achou.id + ':' + achou.i;
    const s = await esperarSalvo((x) => x.anotacoes && x.anotacoes.medidas[chave] && x.anotacoes.medidas[chave].confirmada === true && x.geometria, 'a medida ' + chave + ' confirmada');
    const val = s.anotacoes.medidas[chave].valor;
    exige(Math.abs(val - novo) < 0.0015, 'valor salvo ' + val + ', digitei ' + novo);
    const comp = ladoDe(regiaoDe(s.geometria.andares.find((a) => a.id === 'a1'), achou.id), achou.i).comp;
    exige(Math.abs(comp - novo) < 0.0015, 'o lado ficou com ' + r3(comp) + ' m na geometria salva, esperava ' + novo);
    const m2 = await medir('a1');
    const e2 = await page.evaluate(naPaginaEtiqueta, { regiaoId: achou.id, i: achou.i, numero: fmt(novo), meio: m2.tela(...ladoDe(regiaoDe(m2.andar, achou.id), achou.i).meio) });
    exige(e2 && e2.texto.indexOf(fmt(novo)) >= 0 && !/≈/.test(e2.texto), 'a etiqueta deveria mostrar ' + fmt(novo) + ' m sem ≈; mostra "' + (e2 && e2.texto) + '"');
    medida = { chave, regiaoId: achou.id, i: achou.i, novo };
    await foto('5-medida-salva');
    return achou.nome + ', lado ' + achou.i + ': ' + fmt(achou.L.comp) + ' -> ' + fmt(novo) + ' m (etiqueta achada por ' + achou.e.via + ', ' + achou.e.w.toFixed(0) + ' × ' + achou.e.h.toFixed(0) + ' px)';
  });

  if (cfg.toque) {
    await P.passo('abrir o diálogo de medida pelo toque não mexe nos controles de dentro (sonda em todas as etiquetas à vista)', async () => {
      await modo('medidas'); await espera(300);
      const etqs = await page.evaluate(() => Array.from(document.querySelectorAll('#planta [data-lado][class*="etq"]')).map((g) => { const b = g.getBoundingClientRect(); const x = b.left + b.width / 2, y = b.top + b.height / 2; const e = document.elementFromPoint(x, y); return { id: g.getAttribute('data-regiao') + ':' + g.getAttribute('data-lado'), x, y, ok: b.width > 2 && getComputedStyle(g).display !== 'none' && !!(e && e.closest('#planta')) }; }).filter((e) => e.ok).slice(0, 10));
      exige(etqs.length, 'nenhuma etiqueta marcada com data-regiao/data-lado à vista (sonda não se aplica)');
      const ruins = [], m = await medir('a1');
      for (const e of etqs) {
        /* o padrão de "O que acompanha" depende da parede: a planta toda, menos em parede pequena (menos de 60 cm: dente de
           pilar, coluna) e em cômodo interno, onde o padrão é "Só esta parede". A base 3 tem pilares nos cômodos. */
        const reg = regiaoDe(m.andar, e.id.split(':')[0]), L = reg ? ladoDe(reg, +e.id.split(':')[1]) : null;
        exige(L, 'etiqueta de um lado que não existe: ' + e.id);
        const pequena = !!reg.interno || L.comp < 0.6;
        const cliques = await tocar([e.x, e.y], 'toque na etiqueta ' + e.id);
        if (!(await page.evaluate(() => !!document.querySelector('#dialogo-medida[open]')))) { ruins.push(e.id + ': o diálogo não ficou aberto' + (cliques.length ? ' (o mesmo toque clicou em ' + cliques.join(', ') + ')' : '')); await arrumar(); continue; }
        const st = await page.evaluate(() => { const q = (s) => document.querySelector(s); return { empurrar: q('#medida-modo-empurrar').checked, ambos: q('#medida-ambos').checked, auto: !q('#medida-ponta-auto') || q('#medida-ponta-auto').checked || q('#medida-ponta').hidden || q('#medida-opcoes').hidden }; });
        const mudou = [];
        if (st.empurrar === pequena) mudou.push(pequena ? '"O que acompanha" saiu de "Só esta parede" (padrão de parede com ' + fmt(L.comp) + ' m)' : '"O que acompanha" saiu de "A planta toda acompanha"');
        if (!st.ambos) mudou.push('desmarcou "Aplicar nos dois andares"');
        if (!st.auto) mudou.push('"Para que lado cresce" saiu de "Automático"');
        if (mudou.length) ruins.push(e.id + ' em (' + Math.round(e.x) + ', ' + Math.round(e.y) + '): ' + mudou.join('; ') + ' [click em ' + cliques.join(', ') + ']');
        await acionar('#btn-medida-cancelar'); await espera(200);
      }
      exige(!ruins.length, ruins.length + ' de ' + etqs.length + ' etiquetas:\n            ' + ruins.join('\n            '));
      return etqs.length + ' etiquetas tocadas, o diálogo sempre abriu com os padrões (' + etqs.filter((e) => ladoDe(regiaoDe(m.andar, e.id.split(':')[0]), +e.id.split(':')[1]).comp < 0.6).length + ' delas em parede pequena)';
    });
  }

  /* =============================== observação =============================== */
  etapa = 'observação';
  const NOTA = 'Teste e2e ' + cfg.sigla + ': tomada atrás da porta';
  let obsEm = null;
  await P.passo(cfg.toque ? 'dedo parado 600 ms num cômodo abre as observações e cria uma' : 'duplo clique num cômodo abre as observações e cria uma', async () => {
    await modo('ver');
    const m0 = await medir('a1');
    const alvo = await pontoLivre(m0, cfg.toque ? ['quarto2', 'suite', 'sala'] : ['sala', 'quarto2', 'suite']);
    if (cfg.toque) await segurar(alvo.t, 600);
    else { await page.mouse.dblclick(alvo.t[0], alvo.t[1]); await espera(300); }
    await page.waitForFunction(naPaginaVisivel, '#folha-obs', { timeout: 4000 });
    const tit = (await page.textContent('#obs-titulo')).trim();
    if (tit.toLowerCase() !== alvo.nome.toLowerCase()) {
      /* diagnóstico: a planta mudou de lugar entre o 1º e o 2º clique? */
      let causa = '';
      try { const m1 = await medir('a1'); const dx = m1.A[2] - m0.A[2], dy = m1.A[5] - m0.A[5]; if (Math.abs(dx) + Math.abs(dy) > 3) causa = ' — a planta deslizou ' + dx.toFixed(0) + ' × ' + dy.toFixed(0) + ' px depois do 1º clique (a folha do cômodo abre e reenquadra), então o 2º clique caiu em outro cômodo'; } catch (e) { /* sem diagnóstico */ }
      await acionar('#btn-obs-fechar');
      throw new Error((cfg.toque ? 'segurei' : 'dei dois cliques') + ' em "' + alvo.nome + '" e abriram as observações de "' + tit + '"' + causa);
    }
    exige(!(await visivel('#folha-comodo')), 'a folha do cômodo ficou aberta junto');
    await page.fill('#obs-nova-texto', NOTA);
    await acionar('#btn-obs-adicionar');
    await page.waitForFunction((t) => (document.querySelector('#obs-lista').textContent || '').indexOf(t) >= 0, NOTA, { timeout: 4000 });
    const ch = 'a1:' + alvo.id;
    await esperarSalvo((x) => x.anotacoes && Array.isArray(x.anotacoes.obs[ch]) && x.anotacoes.obs[ch].some((n) => n.texto === NOTA), 'a observação em ' + ch);
    obsEm = alvo;
    await foto('6-observacao');
    await acionar('#btn-obs-fechar');
    const selo = await page.evaluate((id) => { const g = document.querySelector('#planta [data-regiao="' + id + '"] [data-obs], #planta [data-obs][data-regiao="' + id + '"]'); return g ? g.getAttribute('data-obs') : null; }, alvo.id);
    if (selo !== '1') P.aviso('não achei o selo com "1" junto do nome de ' + alvo.nome + ' (procurei [data-obs] dentro de [data-regiao])');
    return alvo.nome + ': nota criada, na lista e salva';
  });
  if (cfg.toque) {
    await P.passo('toque curto não abre as observações; arrastar o dedo move a planta', async () => {
      await modo('ver');
      const m = await medir('a1');
      const alvo = await pontoLivre(m, ['quarto2', 'suite', 'sala']);
      await arrastar(alvo.t, [alvo.t[0] - 60, alvo.t[1] - 45]);
      exige(!(await visivel('#folha-obs')) && !(await visivel('#folha-comodo')), 'arrastar abriu uma folha');
      const m2 = await medir('a1');
      const dx = m2.A[2] - m.A[2], dy = m2.A[5] - m.A[5];
      /* o desenho só começa a andar depois da folga de 10 px do dedo: aceita de 40% a 110% do caminho */
      exige(dx <= -24 && dx >= -66 && dy <= -18 && dy >= -50, 'a planta andou ' + dx.toFixed(0) + ' × ' + dy.toFixed(0) + ' px, o dedo andou -60 × -45');
      await acionar('#btn-enquadrar'); await espera(400);
      const m3 = await medir('a1');
      exige(Math.abs(m3.A[2] - m.A[2]) < 3 && Math.abs(m3.A[5] - m.A[5]) < 3, 'Enquadrar não voltou a planta para o lugar');
      return 'moveu ' + dx.toFixed(0) + ' × ' + dy.toFixed(0) + ' px e Enquadrar voltou';
    });
  }

  if (!cfg.toque) {
    await P.passo('roda do mouse aproxima, botões + e − mudam o zoom, Enquadrar volta', async () => {
      await modo('ver');
      const m = await medir('a1');
      const c = [m.svg.x + m.svg.w / 2, m.svg.y + m.svg.h / 2];
      await page.mouse.move(c[0], c[1]); await page.mouse.wheel(0, -240); await espera(400);
      const m2 = await medir('a1');
      exige(m2.escala > m.escala * 1.05, 'a roda não aproximou (' + m.escala.toFixed(1) + ' -> ' + m2.escala.toFixed(1) + ' px/m)');
      await acionar('#btn-zoom-menos'); await espera(400);
      const m3 = await medir('a1');
      exige(m3.escala < m2.escala * 0.97, 'o botão − não afastou');
      await acionar('#btn-zoom-mais'); await espera(400);
      const m4 = await medir('a1');
      exige(m4.escala > m3.escala * 1.03, 'o botão + não aproximou');
      await acionar('#btn-enquadrar'); await espera(500);
      const m5 = await medir('a1');
      exige(Math.abs(m5.escala - m.escala) < m.escala * 0.02, 'Enquadrar não voltou ao zoom inicial (' + m.escala.toFixed(1) + ' -> ' + m5.escala.toFixed(1) + ' px/m)');
      return m.escala.toFixed(1) + ' -> ' + m2.escala.toFixed(1) + ' px/m com a roda; Enquadrar voltou a ' + m5.escala.toFixed(1);
    });
  }

  /* =============================== paredes =============================== */
  etapa = 'paredes';
  let parede = null;       // { id, i, n (normal), antes: [a,b] }
  const coordLado = async (id, i) => { const L = ladoDe(regiaoDe(await andarAtual('a1'), id), i); return [L.a.slice(), L.b.slice()]; };
  const deslocou = (antes, depois, n) => { const d = [(depois[0][0] - antes[0][0]) * n[0] + (depois[0][1] - antes[0][1]) * n[1], (depois[1][0] - antes[1][0]) * n[0] + (depois[1][1] - antes[1][1]) * n[1]]; return Math.abs(d[0] - d[1]) < 0.002 ? r3(d[0]) : NaN; };
  await P.passo('modo Paredes: toque num lado e +5 cm', async () => {
    await modo('paredes');
    await espera(300);
    const m = await medir('a1');
    let candidatos = [['quarto2', 2], ['suite', 1], ['sala', 3], ['quarto_servico', 3], ['cozinha', 2], ['sala', 0], ['quarto2', 1]];     // na base 3: norte do quarto de serviço = lado 3; oeste da cozinha = lado 2
    if (medida) {
      const Lm = ladoDe(regiaoDe(m.andar, medida.regiaoId), medida.i), horiz = Math.abs(Lm.b[1] - Lm.a[1]) < 1e-6;
      const paralelo = (c) => { const L = ladoDe(regiaoDe(m.andar, c[0]), c[1]); return (Math.abs(L.b[1] - L.a[1]) < 1e-6) === horiz; };
      candidatos = candidatos.filter((c) => paralelo(c) && !(c[0] === medida.regiaoId && c[1] === medida.i));
    }
    let alvo = null;
    for (const [id, i] of candidatos) {
      const r = regiaoDe(m.andar, id), L = ladoDe(r, i), n = normalFora(r, i);
      const t = m.tela(L.meio[0] - n[0] * 0.1, L.meio[1] - n[1] * 0.1);                 // 10 cm para dentro do cômodo, no meio do lado
      if (await page.evaluate(naPaginaLivre, t)) { alvo = { id, i, n, t, nome: r.nome, comp: L.comp }; break; }
    }
    exige(alvo, 'nenhum lado tocável à vista (a folha de paredes cobre a planta?)');
    await tocar(alvo.t, 'toque no lado ' + alvo.id + ':' + alvo.i + ' (modo Paredes)');
    await page.waitForFunction(naPaginaVisivel, '#parede-controles', { timeout: 4000 });
    const antes = await coordLado(alvo.id, alvo.i);
    await acionar('#btn-parede-mais5');
    const s = await esperarSalvo((x) => { if (!x.geometria) return false; const L = ladoDe(regiaoDe(x.geometria.andares.find((a) => a.id === 'a1'), alvo.id), alvo.i); return Math.abs(deslocou(antes, [L.a, L.b], alvo.n) - 0.05) < 0.0015; }, 'o lado ' + alvo.id + ':' + alvo.i + ' 5 cm para fora');
    exige(s, 'sem estado salvo');
    const err = await page.evaluate(() => { const e = document.querySelector('#parede-erro'); return e && !e.hidden ? e.textContent.trim() : ''; });
    exige(!err, 'erro mostrado: "' + err + '"');
    parede = { id: alvo.id, i: alvo.i, n: alvo.n, antes, nome: alvo.nome };
    await foto('7-parede-mais5');
    return alvo.nome + ', lado ' + alvo.i + ' (' + fmt(alvo.comp) + ' m): andou 5 cm para fora';
  });
  await P.passo('Desfazer volta a parede; Refazer leva de novo', async () => {
    exige(parede, 'depende do passo anterior');
    exige(await page.evaluate(() => !document.querySelector('#btn-desfazer').disabled), 'botão Desfazer desligado depois de mexer na parede');
    await acionar('#btn-desfazer');
    await esperarSalvo((x) => { const L = ladoDe(regiaoDe(x.geometria.andares.find((a) => a.id === 'a1'), parede.id), parede.i); return Math.abs(deslocou(parede.antes, [L.a, L.b], parede.n)) < 0.0015; }, 'a parede de volta ao lugar');
    if (medida) { const s = await salvo(); exige(s.anotacoes.medidas[medida.chave] && s.anotacoes.medidas[medida.chave].confirmada, 'desfazer a parede apagou a medida confirmada antes'); }
    exige(await page.evaluate(() => !document.querySelector('#btn-refazer').disabled), 'botão Refazer desligado depois de desfazer');
    await acionar('#btn-refazer');
    await esperarSalvo((x) => { const L = ladoDe(regiaoDe(x.geometria.andares.find((a) => a.id === 'a1'), parede.id), parede.i); return Math.abs(deslocou(parede.antes, [L.a, L.b], parede.n) - 0.05) < 0.0015; }, 'a parede 5 cm para fora de novo');
    return 'voltou a 0 e foi de novo a +5 cm';
  });
  let geometriaFinal = null;
  await P.passo('arrasta a alça da parede', async () => {
    exige(parede, 'depende do passo de paredes');
    if (!(await visivel('#parede-controles'))) {      // desfazer/refazer pode ter tirado a seleção: toca de novo
      const m0 = await medir('a1'), r0 = regiaoDe(m0.andar, parede.id), L0 = ladoDe(r0, parede.i);
      await tocar(m0.tela(L0.meio[0] - parede.n[0] * 0.1, L0.meio[1] - parede.n[1] * 0.1));
    }
    let m = await medir('a1');
    const L = ladoDe(regiaoDe(m.andar, parede.id), parede.i);
    const acharAlca = () => page.evaluate((a) => {
      const el = document.querySelector('#planta [class*="alca"][data-regiao="' + a.id + '"][data-lado="' + a.i + '"]') || document.querySelector('#planta [class~="pl-alca"]');
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return b.width > 0 ? [b.left + b.width / 2, b.top + b.height / 2, b.width, b.height] : null;
    }, parede);
    let alca = await acharAlca();
    let de = alca ? [alca[0], alca[1]] : m.tela(L.meio[0], L.meio[1]);
    let moveuPlanta = '';
    await livrar(de, 'a alça da parede');
    if (!(await page.evaluate(naPaginaLivre, de))) {
      /* a folha de baixo cobre a alça (o app não reenquadrou): sobe a planta com o dedo, como a pessoa faria */
      const livreAte = await page.evaluate((p) => { for (let y = p[1]; y > 0; y -= 4) { const e = document.elementFromPoint(p[0], y); if (e && e.closest && e.closest('#planta')) return y; } return -1; }, de);
      const topo = m.svg.y + 150;                                                    // abaixo das barras que flutuam sobre a planta
      exige(livreAte - 40 > topo + 40, 'a alça está coberta em ' + de.map((v) => v.toFixed(0)).join(', ') + ' e não há planta livre acima dela');
      const sobe = (topo + livreAte - 40) / 2 - de[1];
      const pega = [m.svg.x + m.svg.w / 2, topo + 10];
      exige(await page.evaluate(naPaginaLivre, pega), 'sem lugar livre para arrastar a planta');
      await arrastar([pega[0], pega[1] - sobe + 14], [pega[0], pega[1]]);            // +14: a folga do dedo antes de a planta andar
      m = await medir('a1');
      alca = await acharAlca();
      de = alca ? [alca[0], alca[1]] : m.tela(L.meio[0], L.meio[1]);
      exige(await page.evaluate(naPaginaLivre, de), 'a alça continua coberta depois de subir a planta (' + de.map((v) => v.toFixed(0)).join(', ') + ')');
      moveuPlanta = '; a folha cobria a alça, subi a planta ' + Math.round(-sobe) + ' px com o dedo';
    }
    const nt = [m.A[0] * parede.n[0] + m.A[1] * parede.n[1], m.A[3] * parede.n[0] + m.A[4] * parede.n[1]];      // normal de fora, na tela
    const px = 30, k = px / Math.hypot(nt[0], nt[1]);
    const antes = await coordLado(parede.id, parede.i);
    await arrastar(de, [de[0] + nt[0] * k, de[1] + nt[1] * k]);
    const esperado = px / m.escala;
    const s = await esperarSalvo((x) => { const LL = ladoDe(regiaoDe(x.geometria.andares.find((a) => a.id === 'a1'), parede.id), parede.i); const d = deslocou(antes, [LL.a, LL.b], parede.n); return d > 0.005; }, 'a parede deslocada pelo arraste (esperava cerca de ' + r3(esperado) + ' m para fora' + (alca ? '' : '; não achei a alça pelo atributo, arrastei do meio do lado') + ')');
    const LL = ladoDe(regiaoDe(s.geometria.andares.find((a) => a.id === 'a1'), parede.id), parede.i);
    const d = deslocou(antes, [LL.a, LL.b], parede.n);
    exige(Math.abs(d * 100 - Math.round(d * 100)) < 0.01, 'o arraste deveria andar de 1 em 1 cm; andou ' + d + ' m');
    exige(d >= esperado * 0.3 - 0.02 && d <= esperado * 1.3 + 0.02, 'arrastei ' + px + ' px (' + r3(esperado) + ' m) e a parede andou ' + d + ' m');
    await espera(1300);
    geometriaFinal = (await salvo()).geometria;
    await foto('8-parede-arrastada');
    if (moveuPlanta) { await acionar('#btn-enquadrar'); await espera(400); }
    return px + ' px = ' + r3(esperado) + ' m; a parede andou ' + d + ' m' + (alca ? ' (alça de ' + alca[2].toFixed(0) + ' × ' + alca[3].toFixed(0) + ' px)' : ' (sem alça marcada: arrastei do meio do lado)') + moveuPlanta;
  });
  await P.passo('parede inclinada não se move (aviso em vez de controles)', async () => {
    await modo('paredes'); await espera(300);
    const m = await medir('a1');
    const r = regiaoDe(m.andar, 'suite'), L = ladoDe(r, 2), n = normalFora(r, 2);        // (5,04; 6,93) -> (5,82; 6,12): a parede inclinada da suíte
    const t = m.tela(L.meio[0] - n[0] * 0.1, L.meio[1] - n[1] * 0.1);
    exige(await page.evaluate(naPaginaLivre, t), 'o lado inclinado da suíte está coberto');
    const antes = JSON.stringify((await salvo()).geometria);
    await tocar(t, 'toque no lado inclinado da suíte (modo Paredes)');
    await page.waitForFunction(naPaginaVisivel, '#parede-inclinada', { timeout: 4000 });
    exige(!(await visivel('#parede-controles')), 'os botões de cm apareceram para uma parede inclinada');
    exige(JSON.stringify((await salvo()).geometria) === antes, 'a geometria mudou');
  }, { brando: true });

  /* =============================== recarregar =============================== */
  etapa = 'recarregar';
  await P.passo('recarrega e continua tudo salvo', async () => {
    await arrumar();
    await modo('ver');
    await acionar('#btn-enquadrar');
    await espera(1500);                                              // deixa a última gravação sair (rajadas de 1 s)
    const antes = await salvo();
    exige(antes.geometria && antes.anotacoes, 'nada no localStorage antes de recarregar (chaves: ' + JSON.stringify(antes.chaves) + ')');
    await page.reload({ waitUntil: 'load' });
    await esperarPronta();
    await instalarGravador();
    await espera(1500);
    const depois = await salvo();
    exige(JSON.stringify(depois.geometria.andares) === JSON.stringify(antes.geometria.andares), 'a geometria salva mudou só de recarregar');
    exige(JSON.stringify(depois.anotacoes.obs) === JSON.stringify(antes.anotacoes.obs) && JSON.stringify(depois.anotacoes.medidas) === JSON.stringify(antes.anotacoes.medidas), 'as anotações salvas mudaram só de recarregar');
    exige(!(await visivel('#dica')), 'a dica da primeira visita voltou depois de dispensada');
    const partes = [];
    if (await page.evaluate(() => { const a = document.querySelector('#aba-a1'); return a && a.getAttribute('aria-selected') === 'false'; })) { await acionar('#aba-a1'); await espera(500); }
    /* o desenho bate com a geometria salva (e não com a base) */
    const m = await medir('a1');
    const pior = Math.max(...regioesDe(m.andar).map((r) => m.residuos[r.id] === null ? 99 : m.residuos[r.id]));
    exige(pior < 1.5, 'depois de recarregar o desenho não bate com a geometria salva (erro ' + pior.toFixed(1) + ' px)');
    partes.push('desenho igual ao salvo');
    if (medida) {
      await modo('medidas'); await espera(300);
      const mm = await medir('a1');
      const e = await page.evaluate(naPaginaEtiqueta, { regiaoId: medida.regiaoId, i: medida.i, numero: fmt(medida.novo), meio: mm.tela(...ladoDe(regiaoDe(mm.andar, medida.regiaoId), medida.i).meio) });
      exige(e && e.texto.indexOf(fmt(medida.novo)) >= 0 && !/≈/.test(e.texto), 'a medida ' + medida.chave + ' deveria continuar ' + fmt(medida.novo) + ' m confirmada; etiqueta: "' + (e && e.texto) + '"');
      partes.push('medida ' + fmt(medida.novo) + ' m confirmada');
    }
    if (obsEm) {
      await arrumar();
      await acionar('#btn-observacoes');
      await page.waitForFunction(naPaginaVisivel, '#folha-lista', { timeout: 4000 });
      const txt = await page.textContent('#lista-obs');
      exige(txt.indexOf(NOTA) >= 0, 'a lista de observações não traz a nota criada');
      exige(txt.toLowerCase().indexOf(obsEm.nome.toLowerCase()) >= 0, 'a lista não diz de que cômodo é a nota (' + obsEm.nome + ')');
      const total = await page.evaluate(() => { const e = document.querySelector('#obs-total'); return e && !e.hidden ? e.textContent.trim() : ''; });
      exige(total === '1', 'contador de observações na barra: "' + total + '"');
      await foto('9-lista-depois-de-recarregar');
      await acionar('#btn-lista-fechar');
      partes.push('observação na lista');
    }
    if (parede && geometriaFinal) {
      exige(JSON.stringify(depois.geometria.andares) === JSON.stringify(geometriaFinal.andares), 'a parede arrastada não ficou como estava antes de recarregar');
      partes.push('parede no lugar novo');
    }
    return partes.join(', ') + ' (chaves do localStorage: ' + depois.chaves.join(', ') + ')';
  });
  await P.passo('o 2º andar acompanhou ("Aplicar nos dois andares") e segue desenhando', async () => {
    await arrumar(); await modo('ver');
    await acionar('#aba-a2'); await espera(500);
    const det = await confereAndar('a2', '2º andar');
    const a2 = await andarAtual('a2'), b2 = BASE.andares[1];
    const mudou = JSON.stringify(regioesDe(a2).map((r) => r.pts)) !== JSON.stringify(regioesDe(b2).map((r) => r.pts));
    await foto('10-andar2-no-fim');
    await acionar('#aba-a1'); await espera(400);
    if (!mudou) P.aviso('nenhum ponto do 2º andar mudou depois de esticar e mover paredes no 1º com "Aplicar nos dois andares" ligado (pode ser certo, se o corte passou ao largo)');
    return det + (mudou ? '; pontos do 2º andar deslocados junto' : '');
  });

  await tresD();
  await finalizar();
  return P;

  /* =============================== aba Croqui 3D =============================== */
  async function tresD() {
    if (SEM_3D) return;
    etapa = '3D';
    await P.passo('aba Croqui 3D abre, cria o <canvas> e volta para o Croqui', async () => {
      await arrumar();
      exige(await page.evaluate(() => !!document.querySelector('#aba-3d') && !!document.querySelector('#vista3d')), 'faltam #aba-3d ou #vista3d');
      const nErros = P.erros.length;
      await acionar('#aba-3d');
      const t0 = Date.now();
      let como = null, tCanvas = 0, estado = null;
      while (Date.now() - t0 < 20000) {
        estado = await page.evaluate(() => {
          const c = document.querySelector('#vista3d canvas');
          const b = c ? c.getBoundingClientRect() : null;
          return { eventos: (window.__d_tresd || []).slice(), canvas: !!c && b.width > 10 && b.height > 10, tam: b ? Math.round(b.width) + ' × ' + Math.round(b.height) : '', three: typeof window.THREE, tresd: !!(window.Planta && window.Planta.tresd), abrir: !!(window.Planta && window.Planta.tresd && typeof window.Planta.tresd.abrir === 'function'), texto: (document.querySelector('#vista3d').innerText || '').replace(/\s+/g, ' ').slice(0, 200) };
        });
        if (estado.eventos.indexOf('erro') >= 0) throw new Error('o Planta.tresd avisou { tipo: "erro" }; texto na tela: "' + estado.texto + '"');
        if (estado.eventos.indexOf('pronto') >= 0 && estado.canvas) { como = 'evento "pronto"'; break; }
        if (estado.canvas) { if (!tCanvas) tCanvas = Date.now(); if (Date.now() - tCanvas > 3000) { como = 'canvas presente e estável por 3 s (sem evento "pronto" visível)'; break; } }
        if (!estado.tresd || !estado.abrir) break;                    // sem Planta.tresd.abrir não adianta esperar
        await espera(250);
      }
      if (!como) { await foto('11-croqui-3d-falhou'); try { await acionar('#aba-croqui'); } catch (e) { /* segue */ } }
      exige(estado.tresd, 'Planta.tresd não existe (js/tresd.js não carregou)');
      exige(estado.abrir, 'Planta.tresd.abrir ainda não existe (js/tresd.js incompleto); a página mostra: "' + estado.texto + '"');
      exige(estado.three === 'object', 'THREE não carregou (typeof THREE = ' + estado.three + ')');
      exige(como, 'em 20 s não apareceu <canvas> dentro de #vista3d; texto na tela: "' + estado.texto + '"; eventos: ' + JSON.stringify(estado.eventos));
      exige(await visivel('#vista3d') && !(await visivel('#painel-croqui')), '#vista3d deveria estar à vista e #painel-croqui escondido');
      await espera(1200);
      await foto('11-croqui-3d');
      /* o canvas tem imagem (não é uma tela de uma cor só)? */
      const b64 = (await page.locator('#vista3d').screenshot()).toString('base64');
      const cores = await page.evaluate(async (dados) => {
        const im = new Image(); im.src = 'data:image/png;base64,' + dados; await im.decode();
        const c = document.createElement('canvas'); c.width = 64; c.height = 64;
        const g = c.getContext('2d'); g.drawImage(im, 0, 0, 64, 64);
        const d = g.getImageData(0, 0, 64, 64).data, vistos = new Set();
        for (let i = 0; i < d.length; i += 4) vistos.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4));
        return vistos.size;
      }, b64);
      if (cores < 6) P.aviso('a imagem do 3D tem só ' + cores + ' tons (tela quase lisa): veja tests/mocks-d/saida/e2e-' + cfg.sigla + '-11-croqui-3d.png');
      const novos = P.erros.slice(nErros);
      exige(!novos.length, 'erros de console ao abrir o 3D: ' + novos.join(' || '));
      const tempo = ((Date.now() - t0) / 1000).toFixed(1);
      await acionar('#aba-croqui'); await espera(400);
      exige(await visivel('#painel-croqui') && await visivel('#planta') && !(await visivel('#vista3d')), 'ao voltar, #painel-croqui deveria aparecer e #vista3d sumir');
      await medir('a1');
      return 'pronto por ' + como + ' em ' + tempo + ' s; canvas ' + estado.tam + ' px, ' + cores + ' tons na imagem; voltou ao Croqui';
    });
  }
  async function finalizar() {
    etapa = 'fim';
    await espera(300);
    if (cobertos.length) P.aviso('aviso passageiro por cima do ponto que eu ia tocar (fechei no ✕ para seguir): ' + Array.from(new Set(cobertos)).join(' | '));
    if (cfg.toque && !cfg.fumaca) {
      const emControle = fantasmas.filter((f) => /CONTROLE /.test(f)), neutros = fantasmas.filter((f) => !/CONTROLE /.test(f));
      await P.passo('um toque na planta não aciona botão nem caixinha da folha/diálogo que ele mesmo abriu (clique fantasma)', async () => {
        exige(!emControle.length, emControle.length + ' toque(s) na planta também clicaram num controle:\n            ' + emControle.join('\n            '));
        return fantasmas.length ? 'nenhum controle atingido' : 'nenhum click chegou fora da planta';
      });
      if (neutros.length) P.aviso(neutros.length + ' toque(s) na planta mandaram um click para dentro da folha/diálogo recém-aberto, em área sem botão (em outra posição da tela cairia num botão): ' + neutros.slice(0, 4).join(' | '));
    }
    await P.passo('nenhum erro de console', async () => { exige(!P.erros.length, P.erros.length + ' erro(s):\n            ' + P.erros.slice(0, 12).join('\n            ')); });
    await P.passo('nenhum pedido a endereço externo', async () => { exige(!P.externos.length, 'pedidos barrados: ' + Array.from(new Set(P.externos)).slice(0, 8).join(', ')); });
    await contexto.close();
  }
}

/* ------------------------------------------------------------------ principal ------------------------------------------------------------------ */
(async () => {
  fs.mkdirSync(SAIDA, { recursive: true });
  for (const f of fs.readdirSync(SAIDA)) if (/^e2e-.*\.png$/.test(f)) fs.unlinkSync(path.join(SAIDA, f));
  const faltam = ['index.html', 'style.css', 'js/dados.js', 'js/modelo.js', 'js/desenho.js', 'js/armazenamento.js', 'js/app.js', 'js/tresd.js'].filter((f) => !fs.existsSync(path.join(EDITOR, f)));
  if (faltam.length) console.log('ATENÇÃO: ainda não existem: ' + faltam.join(', '));
  if (PAGINA !== '/index.html') console.log('Página testada: ' + PAGINA);
  if (!fs.existsSync(THREE_LOCAL)) console.log('ATENÇÃO: sem cópia local do three.js em tests/mocks-d/vendor/three.min.js: o teste do 3D vai depender da rede.');
  const servidor = await subirServidor();
  const nav = await chromium.launch({ args: ARGS_GL });
  try {
    const passadas = [];
    if (ALVO === 'index' || ALVO === 'ambos') {
      if (SO !== 'pc') passadas.push({ nome: 'index.html · celular 400 × 820 (toque)', sigla: 'cel', viewport: { width: 400, height: 820 }, toque: true });
      if (SO !== 'celular') passadas.push({ nome: 'index.html · PC 1280 × 800 (mouse)', sigla: 'pc', viewport: { width: 1280, height: 800 }, toque: false });
    }
    if (ALVO === 'artifact' || ALVO === 'ambos') {
      if (!fs.existsSync(path.join(EDITOR, 'planta-editor.html'))) { resultado.falhou++; linha('\nFALHOU  planta-editor.html não existe: rode python3 build.py'); }
      else if (SO !== 'pc') passadas.push({ nome: 'planta-editor.html (Artifact embrulhado numa página) · celular 400 × 820' + (ALVO === 'artifact' ? '' : ' · passada curta'), sigla: 'art', viewport: { width: 400, height: 820 }, toque: true, artifact: true, fumaca: ALVO !== 'artifact' });
    }
    for (const cfg of passadas) await passada(nav, cfg);
  } finally {
    await nav.close();
    if (servidor) servidor.kill();
  }
  linha('\nRESULTADO: ' + resultado.ok + ' passaram, ' + resultado.falhou + ' falharam, ' + resultado.avisos + ' avisos');
  process.exit(resultado.falhou ? 1 : 0);
})().catch((e) => { console.error('e2e: erro fora dos passos:', e); process.exit(2); });

#!/usr/bin/env node
/* Teste de ponta a ponta da PAREDE LIVRE (medida útil para encostar móvel), no croqui:
     node tests/livres.e2e.js            # celular 400 × 820 (toque), PC 1280 × 800 (mouse) e celular deitado 844 × 390
     node tests/livres.e2e.js --so cel|pc|deitado
   Confere, escolhendo a suíte: os trechos livres certos (números conferidos à mão em tests/livres.test.js); as etiquetas
   "livre 2,51" à vista ficam dentro do cômodo, sobre o trecho delas, sem cobrir medida, nome nem outra etiqueta, e não
   recebem toque; a frase "Livre: …" de cada lado na folha e no diálogo de medida; medida anotada diferente do desenho
   -> "Livre pelo desenho"; modos Ver (continua), Paredes (some) e tela cheia; quarto Letícia (folha de porta encostada)
   e 2º andar; vão sem porta desenhado sem folha; nenhuma rolagem de lado (também a 360 px); nenhum erro de console.
   Capturas em tests/saida-f/livres-*.png. Sem rede: tudo que não é desta página é barrado (o 3D nem chega a abrir). */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const EDITOR = path.resolve(__dirname, '..'), SAIDA = path.join(__dirname, 'saida-f');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((rq, rs) => { const f = path.join(EDITOR, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(EDITOR) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
const SO = (() => { const i = process.argv.indexOf('--so'); return i < 0 ? '' : process.argv[i + 1]; })();
let passou = 0, falhou = 0, conferidas = 0;
function exige(c, m) { conferidas++; if (!c) throw new Error(m); }
function igual(a, b, m) { exige(JSON.stringify(a) === JSON.stringify(b), (m ? m + ': ' : '') + 'veio ' + JSON.stringify(a) + ', esperava ' + JSON.stringify(b)); }
async function passo(nome, fn) { try { const d = await fn(); passou++; console.log('  ok      ' + nome + (d ? ' — ' + d : '')); } catch (e) { falhou++; console.log('  FALHOU  ' + nome + ' — ' + String(e.message).split('\n')[0]); } }

/* o que tem de aparecer (conferido à mão pelo js/dados.js; as contas estão em tests/livres.test.js) */
const SUITE = {            // lado -> etiquetas da planta e frase da folha
  0: { etqs: ['livre 3,32'], frase: 'Livre: 3,32 m · a porta da suíte abre encostada aqui (0,66 m)' },      // parede oeste: a folha da porta da suíte
  1: { etqs: ['livre 0,37'], frase: 'Livre: 0,37 m · porta de correr (1,52 m)' },                            // parede norte: porta de correr da varanda
  2: { etqs: [], frase: null },                                                                              // parede inclinada: nada tira parede
  3: { etqs: ['livre 2,51'], frase: 'Livre: 2,51 m · porta do banho suíte (0,67 m)' },                       // parede leste: porta do banho
  4: { etqs: ['livre 2,04'], frase: 'Livre: 2,04 m · porta da suíte (0,66 m)' }                              // parede sul: porta da suíte
};
const QUARTO2 = {
  0: { etqs: ['livre 1,82'], frase: 'Livre: 1,82 m · porta do quarto Letícia (0,80 m)' },
  1: { etqs: ['livre 2,31'], frase: 'Livre: 2,31 m · a porta do quarto Letícia abre encostada aqui (0,80 m)' },
  2: { etqs: ['livre 0,92'], frase: 'Livre: 0,92 m · porta de correr (1,70 m) · janela (0,47 m)' },      // a porta de correr vai até o canto
  3: { etqs: [], frase: null }
};
const QUARTO_SUP = {
  0: { etqs: [], frase: null }, 1: { etqs: [], frase: null }, 2: { etqs: [], frase: null },                  // pilar do canto e parede oeste (2,96 m): livres
  3: { etqs: ['livre 1,22'], frase: 'Livre: 1,22 m · porta de correr (1,50 m)' },
  4: { etqs: ['livre 2,49'], frase: 'Livre: 2,49 m · a porta do quarto Pai e Mãe abre encostada aqui (0,77 m)' },
  5: { etqs: ['livre 1,74'], frase: 'Livre: 1,74 m · porta do quarto Pai e Mãe (0,77 m)' }
};
/* etiquetas que TÊM de caber à vista em cada tela com a suíte escolhida (as outras podem ficar só com o fio verde) */
const A_VISTA = { cel: ['livre 2,04', 'livre 2,51', 'livre 3,32'], pc: ['livre 0,37', 'livre 2,04', 'livre 2,51', 'livre 3,32'], deitado: ['livre 2,51', 'livre 3,32'] };

/* ---- funções que rodam dentro da página ---- */
function naPaginaLivres(regiaoId) {       // tudo sobre os trechos livres do cômodo escolhido, em px de tela
  const M = window.Planta.modelo, app = window.Planta.app, sit = app.situacao(), vista = app.vista();
  const reg = M.regiao(M.andar(app.estado(), sit.andarId), regiaoId), lados = M.lados(reg);
  const tela = (p) => { const t = vista.paraTela(p[0], p[1]); return [t.x, t.y]; };
  const pol = reg.pts.map(tela), s = vista.escala();
  const dentro = (x, y) => { let c = false; for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) { const a = pol[i], b = pol[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const ret = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
  const aVista = (el) => { for (let e = el; e && e.id !== 'planta'; e = e.parentNode) if (e.style && e.style.display === 'none') return false; const b = el.getBoundingClientRect(); return b.width > 1 && b.height > 1; };
  const camada = document.querySelector('#planta .pl-livres');
  const grupos = [...document.querySelectorAll('#planta .pl-livre')].map((g) => {
    const i = +g.getAttribute('data-lado'), L = lados[i], de = +g.getAttribute('data-de'), tam = +g.getAttribute('data-tam');
    const formas = [...g.querySelectorAll('.pl-livre-etq')].filter(aVista);
    const o = { regiao: g.getAttribute('data-regiao'), lado: i, texto: g.getAttribute('data-texto'), fio: aVista(g.querySelector('.pl-livre-fio')), formas: formas.length, px: tam * s };
    if (formas.length) {
      const f = formas[0], r = ret(f.querySelector('rect')), cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
      const a = tela(L.a), b = tela(L.b), comp = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / comp, ty = (b[1] - a[1]) / comp;
      const ao = ((cx - a[0]) * tx + (cy - a[1]) * ty) / s, fora = Math.abs((cx - a[0]) * ty - (cy - a[1]) * tx);
      const alvo = document.elementFromPoint(cx, cy);
      Object.assign(o, { ret: r, escrito: [...f.querySelectorAll('text')].map((t) => t.textContent).join(' '), dentro: dentro(cx, cy), noTrecho: ao >= de - 0.02 && ao <= de + tam + 0.02, daParede: fora,
        fonte: parseFloat(getComputedStyle(f.querySelector('text')).fontSize), recebeToque: !!(alvo && alvo.closest && alvo.closest('.pl-livres')) });
    }
    return o;
  });
  /* as pílulas de medida (o retângulo visível, não a área de toque) e o nome do cômodo */
  const medidas = [...document.querySelectorAll('#planta .pl-etq')].filter(aVista).map((g) => { const rs = [...g.querySelectorAll('rect')].filter((r) => !r.classList.contains('pl-etq-toque')); return { id: g.getAttribute('data-regiao') + ':' + g.getAttribute('data-lado'), ret: ret(rs[rs.length - 1]) }; });
  const nome = [...document.querySelectorAll('#planta .pl-nome[data-regiao="' + regiaoId + '"] text')].filter(aVista).map(ret);
  return { escala: s, camadaToque: camada ? getComputedStyle(camada).pointerEvents : null, grupos, medidas, nome,
    medidaFonte: (() => { const t = document.querySelector('#planta .pl-etq text'); return t ? parseFloat(getComputedStyle(t).fontSize) : 0; })() };
}
function naPaginaFolha() {                // a lista de lados da folha do cômodo
  return [...document.querySelectorAll('#comodo-lados .lado')].map((b) => { const l = b.querySelector('.lado-livre'), r = b.getBoundingClientRect(); return { i: +b.dataset.i, livre: l ? l.textContent.replace(/\s+/g, ' ').trim() : null, forte: l && l.querySelector('strong') ? l.querySelector('strong').textContent : null, alt: r.height, larg: r.width, estoura: b.scrollWidth > b.clientWidth + 1 }; });
}
function naPaginaRolagem() { const d = document.documentElement; return { sw: Math.max(d.scrollWidth, document.body.scrollWidth), cw: d.clientWidth }; }

async function rodar(cfg) {
  console.log('\n== ' + cfg.nome + ' ==');
  const ctx = await cfg.nav.newContext({ viewport: cfg.viewport, hasTouch: cfg.toque, isMobile: cfg.toque, deviceScaleFactor: cfg.toque ? 2 : 1 });
  await ctx.route('**/*', (r) => (r.request().url().startsWith('http://127.0.0.1') ? r.continue() : r.abort()));
  const p = await ctx.newPage(); const erros = [];
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) erros.push('console: ' + m.text().slice(0, 200)); });
  const sit = () => p.evaluate(() => window.Planta.app.situacao());
  const espera = (ms) => p.waitForTimeout(ms);
  const tocar = (x, y) => (cfg.toque ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
  const acionar = (q) => (cfg.toque ? p.tap(q) : p.click(q));
  const foto = async (nome) => { fs.mkdirSync(SAIDA, { recursive: true }); await p.screenshot({ path: path.join(SAIDA, 'livres-' + cfg.sigla + '-' + nome + '.png') }); };
  const semRolagem = async (onde) => { const r = await p.evaluate(naPaginaRolagem); exige(r.sw <= r.cw, 'rolagem de lado ' + onde + ': conteúdo com ' + r.sw + ' px numa janela de ' + r.cw); };
  /* escolhe um cômodo tocando num ponto do piso dele que esteja à vista e sem etiqueta por cima */
  async function escolher(id) {
    const pt = await p.evaluate((id) => {
      const M = window.Planta.modelo, app = window.Planta.app, reg = M.regiao(M.andar(app.estado(), app.situacao().andarId), id), vista = app.vista();
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; reg.pts.forEach((q) => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
      const c = M.centro(reg), cand = [[c[0], c[1] - 0.45], [c[0], c[1] + 0.45], [c[0] - 0.4, c[1]], [c[0] + 0.4, c[1]]];
      for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) cand.push([x0 + (x1 - x0) * i / 6, y0 + (y1 - y0) * j / 6]);
      for (const q of cand) {
        if (!M.contem(reg, q[0], q[1])) continue;
        const t = vista.paraTela(q[0], q[1]), el = document.elementFromPoint(t.x, t.y);
        if (el && el.closest('#planta') && !el.closest('.pl-etiquetas') && !el.closest('.pl-alcas')) return [t.x, t.y];
      }
      return null;
    }, id);
    exige(pt, 'nenhum ponto de piso livre e à vista em ' + id);
    await tocar(pt[0], pt[1]);
    await p.waitForFunction((id) => { const s = window.Planta.app.situacao(); return s.folha === 'comodo' && s.selecionado && s.selecionado.regiaoId === id; }, id, { timeout: 4000 });
    await espera(1000);                    // a planta chega perto do cômodo (com o mouse, depois do tempo de um duplo clique)
  }
  /* confere os grupos de trecho livre do cômodo contra a tabela, e a geometria das etiquetas à vista */
  async function conferirPlanta(id, tabela, obrigatorias) {
    const r = await p.evaluate(naPaginaLivres, id);
    const esperado = [], veio = r.grupos.map((g) => g.lado + ' ' + g.texto).sort();
    Object.keys(tabela).forEach((i) => tabela[i].etqs.forEach((t) => esperado.push(i + ' ' + t)));
    igual(veio, esperado.sort(), 'trechos livres de ' + id);
    exige(r.grupos.every((g) => g.regiao === id), 'trecho livre de outro cômodo');
    igual(r.camadaToque, 'none', 'a camada dos trechos livres não pode receber toque');
    const vis = r.grupos.filter((g) => g.formas);
    for (const g of r.grupos) {
      exige(g.formas <= 1, g.texto + ': duas formas da etiqueta à vista ao mesmo tempo');
      exige(g.fio === (g.px >= 7), g.texto + ': fio ' + (g.fio ? 'à vista' : 'escondido') + ' num trecho de ' + g.px.toFixed(0) + ' px');
      if (!g.formas) continue;
      exige(g.escrito === g.texto, 'a etiqueta mostra "' + g.escrito + '", esperava "' + g.texto + '"');
      exige(/^livre \d+,\d\d$/.test(g.escrito), 'formato da etiqueta: "' + g.escrito + '" (como as medidas, sem unidade)');
      exige(g.dentro, g.texto + ': etiqueta fora do cômodo'); exige(g.noTrecho, g.texto + ': etiqueta fora do trecho dela');
      exige(g.daParede <= 48, g.texto + ': a ' + g.daParede.toFixed(0) + ' px da parede');
      exige(g.fonte < r.medidaFonte, g.texto + ': letra de ' + g.fonte + ' px, tem de ser menor que a das medidas (' + r.medidaFonte + ' px)');
      exige(!g.recebeToque, g.texto + ': a etiqueta recebe o toque');
      const cruza = (a, b) => a[0] < b[2] - 0.5 && a[2] > b[0] + 0.5 && a[1] < b[3] - 0.5 && a[3] > b[1] + 0.5;
      for (const m of r.medidas) exige(!cruza(g.ret, m.ret), g.texto + ' cobre a medida ' + m.id);
      /* nome do cômodo: as caixas são as do texto inteiro (com a folga da linha), por isso até 1,5 px de caixa sobre caixa
         não é letra sobre letra; a medida do quanto entrou vai na mensagem */
      for (const n of r.nome) {
        const ex = Math.min(g.ret[2], n[2]) - Math.max(g.ret[0], n[0]), ey = Math.min(g.ret[3], n[3]) - Math.max(g.ret[1], n[1]);
        exige(!(ex > 1.5 && ey > 1.5), g.texto + ' cobre o nome do cômodo (' + ex.toFixed(1) + ' × ' + ey.toFixed(1) + ' px)');
      }
      for (const o of vis) if (o !== g) exige(!cruza(g.ret, o.ret), g.texto + ' cobre ' + o.texto);
    }
    for (const t of obrigatorias || []) exige(vis.some((g) => g.texto === t), 'a etiqueta "' + t + '" devia caber à vista (à vista: ' + (vis.map((g) => g.texto).join(', ') || 'nenhuma') + '; ' + r.escala.toFixed(0) + ' px/m)');
    return vis.map((g) => g.texto).sort().join(', ') + ' à vista de ' + r.grupos.length + ' trechos (' + r.escala.toFixed(0) + ' px/m)';
  }
  async function conferirFolha(tabela) {
    const linhas = await p.evaluate(naPaginaFolha), por = {};
    linhas.forEach((l) => { por[l.i] = l; });
    igual(linhas.map((l) => l.i), Object.keys(tabela).map(Number), 'lados na folha');
    for (const i of Object.keys(tabela)) {
      igual(por[i].livre, tabela[i].frase, 'frase do lado ' + i);
      if (tabela[i].frase) exige(tabela[i].frase.indexOf(por[i].forte) === 0, 'o destaque "' + por[i].forte + '" não é o começo da frase');
      exige(por[i].alt >= 44, 'linha do lado ' + i + ' com ' + por[i].alt.toFixed(0) + ' px de altura (mínimo 44)'); exige(!por[i].estoura, 'a linha do lado ' + i + ' estoura para o lado');
    }
  }

  await p.goto(cfg.url, { waitUntil: 'load' });
  await p.waitForFunction(() => window.Planta && window.Planta.app && window.Planta.app.situacao().pronto);
  await espera(600);
  if (await p.isVisible('#dica')) { await acionar('#btn-dica-fechar'); await espera(300); }

  await passo('abre no croqui, modo Medidas; sem cômodo escolhido não há trecho livre marcado', async () => {
    const s = await sit(); igual([s.aba, s.modo, s.selecionado], ['croqui', 'medidas', null]);
    igual(await p.evaluate(() => document.querySelectorAll('#planta .pl-livre').length), 0, 'trechos livres');
    await semRolagem('ao abrir');
  });
  await passo('vão sem porta (sala → circulação): tracinhos nas ombreiras, sem folha nem arco', async () => {
    const r = await p.evaluate(() => ({ vaos: [...document.querySelectorAll('#planta .pl-vao')].map((g) => ({ id: g.getAttribute('data-id'), ombreiras: g.querySelectorAll('.pl-vao-ombreira').length })), folhas: document.querySelectorAll('#planta .pl-porta-folha').length,
      portas: window.Planta.modelo.andar(window.Planta.app.estado(), 'a1').aberturas.filter((a) => a.tipo === 'porta' && !a.vao).length }));
    igual(r.vaos, [{ id: 'v_circulacao', ombreiras: 2 }]); igual(r.folhas, r.portas, 'folhas de porta desenhadas (uma por porta com folha; o vão não tem)');
  });
  await passo('suíte escolhida: os trechos livres certos, as etiquetas "livre" dentro do cômodo e sem cobrir nada', async () => {
    await escolher('suite');
    const d = await conferirPlanta('suite', SUITE, A_VISTA[cfg.sigla]);
    await semRolagem('com a suíte escolhida'); await foto('1-suite');
    return d;
  });
  await passo('folha da suíte: a frase "Livre: …" em cada lado que perde parede, e nada no lado inclinado', async () => {
    await conferirFolha(SUITE);
    if (cfg.sigla !== 'pc') { await p.evaluate(() => { const c = document.querySelector('#folha-comodo .folha-corpo'); c.scrollTop = c.scrollHeight; }); await espera(200); await foto('2-suite-folha'); await p.evaluate(() => { document.querySelector('#folha-comodo .folha-corpo').scrollTop = 0; }); }
  });
  await passo('a etiqueta "livre" não atrapalha o toque: tocar na medida da parede leste abre a medida dela, com a mesma frase', async () => {
    const alvo = await p.evaluate(() => { const g = [...document.querySelectorAll('#planta .pl-etq[data-regiao="suite"][data-lado="3"], #planta .pl-etq-ponto[data-regiao="suite"][data-lado="3"]')].find((e) => e.style.display !== 'none'); if (!g) return null; const b = g.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    exige(alvo, 'a medida da parede leste da suíte não está à vista');
    await tocar(alvo[0], alvo[1]);
    await p.waitForSelector('#dialogo-medida[open]', { timeout: 4000 }); await espera(300);
    igual((await p.textContent('#medida-titulo')).trim(), 'Parede da direita');
    exige(await p.isVisible('#medida-livre'), 'o diálogo não mostra a parede livre');
    igual((await p.textContent('#medida-livre')).replace(/\s+/g, ' ').trim(), SUITE[3].frase);
    await semRolagem('com o diálogo de medida aberto'); await foto('3-dialogo');
  });
  await passo('medida anotada diferente do desenho: o livre continua pelo desenho, e a frase diz isso', async () => {
    await p.fill('#medida-valor', '3,30'); await acionar('#btn-medida-salvar');
    await p.waitForFunction(() => !document.querySelector('#dialogo-medida[open]'), null, { timeout: 4000 }); await espera(400);
    const m = await p.evaluate(() => window.Planta.app.estado().medidas['a1:suite:3']);
    exige(m && m.valor === 3.3 && m.so === true, 'medida anotada: ' + JSON.stringify(m));
    const esperado = JSON.parse(JSON.stringify(SUITE)); esperado[3].frase = 'Livre pelo desenho: 2,51 m · porta do banho suíte (0,67 m)';
    await conferirFolha(esperado);
    await conferirPlanta('suite', SUITE, ['livre 2,51']);                    // a etiqueta da planta continua a do desenho
    await acionar('#lado-3'); await p.waitForSelector('#dialogo-medida[open]', { timeout: 4000 }); await espera(200);
    igual((await p.textContent('#medida-livre')).replace(/\s+/g, ' ').trim(), esperado[3].frase);
    await acionar('#btn-medida-apagar');                                     // volta ao que era
    await p.waitForFunction(() => !document.querySelector('#dialogo-medida[open]'), null, { timeout: 4000 }); await espera(400);
    await conferirFolha(SUITE);
  });
  await passo('modo Ver: continua como as medidas do cômodo escolhido; modo Paredes: some; de volta a Medidas: aparece', async () => {
    await acionar('#modo-ver'); await espera(500);
    exige(await p.evaluate(() => [...document.querySelectorAll('#planta .pl-etq[data-regiao="suite"]')].some((g) => g.style.display !== 'none')), 'no modo Ver as medidas do cômodo escolhido deviam aparecer');
    const d = await conferirPlanta('suite', SUITE, ['livre 2,51']);
    await acionar('#modo-paredes'); await espera(500);
    igual(await p.evaluate(() => document.querySelectorAll('#planta .pl-livre').length), 0, 'trechos livres no modo Paredes');
    await acionar('#modo-medidas'); await espera(500);
    if ((await sit()).folha !== 'comodo') await escolher('suite');
    await conferirPlanta('suite', SUITE, ['livre 2,51']);
    return 'no Ver: ' + d;
  });
  await passo('tela cheia com a suíte escolhida: os trechos continuam marcados e nada se sobrepõe; ao sair, tudo volta', async () => {
    await p.evaluate(() => window.Planta.app.telaCheia(true)); await espera(700);
    exige((await sit()).telaCheia, 'não entrou em tela cheia');
    const d = await conferirPlanta('suite', SUITE, []);
    await semRolagem('em tela cheia'); await foto('4-tela-cheia');
    await p.evaluate(() => window.Planta.app.telaCheia(false)); await espera(700);
    igual([(await sit()).telaCheia, (await sit()).folha], [false, 'comodo'], 'ao sair da tela cheia a folha do cômodo volta');
    await conferirPlanta('suite', SUITE, []);
    return d;
  });
  await passo('fechar a folha tira as marcas de trecho livre', async () => {
    await acionar('#btn-comodo-fechar'); await espera(500);
    igual((await sit()).selecionado, null, 'cômodo escolhido depois de fechar a folha');
    igual(await p.evaluate(() => document.querySelectorAll('#planta .pl-livre').length), 0, 'trechos livres sem cômodo escolhido');
  });
  if (cfg.sigla !== 'deitado') {
    await passo('quarto Letícia: a porta do quarto abre encostada na parede de cima (perde 0,80 m, sobram 2,31 m)', async () => {
      await p.evaluate(() => window.Planta.app.vista().enquadrar()); await espera(400);
      await escolher('quarto2');
      const d = await conferirPlanta('quarto2', QUARTO2, ['livre 2,31']);
      await conferirFolha(QUARTO2); await semRolagem('com o quarto Letícia escolhido'); await foto('5-quarto-leticia');
      await acionar('#btn-comodo-fechar'); await espera(400);
      return d;
    });
    await passo('2º andar, quarto Pai e Mãe: parede oeste (2,96 m) toda livre, sem frase; a porta abre encostada na parede leste', async () => {
      await acionar('#abas-andar [data-andar="a2"]'); await espera(800);
      await escolher('quarto_sup');
      const d = await conferirPlanta('quarto_sup', QUARTO_SUP, ['livre 2,49']);
      await conferirFolha(QUARTO_SUP); await foto('6-quarto-de-cima');
      await acionar('#btn-comodo-fechar'); await espera(400);
      /* lado só com janela: a janelinha alta da sala de cima não tira parede; a folha só avisa que ela existe */
      await p.evaluate(() => window.Planta.app.vista().enquadrar()); await espera(400);
      await escolher('sala_sup');
      const l = await p.evaluate(naPaginaFolha);
      igual(l.map((x) => x.livre), ['Livre: 4,12 m · passagem sem porta (0,75 m)', 'Tem janela (0,50 m)', 'Livre: 1,68 m e 0,79 m · porta de correr (1,50 m) · a escada encosta aqui (0,88 m)', null], 'frases da sala de cima');   // o vão da escada encosta na parede leste; sobra o corredor de 79 cm atrás dele
      igual((await p.evaluate(naPaginaLivres, 'sala_sup')).grupos.map((g) => g.lado + ' ' + g.texto).sort(), ['0 livre 4,12', '2 livre 0,79', '2 livre 1,68']);
      await acionar('#btn-comodo-fechar'); await espera(300);
      await acionar('#abas-andar [data-andar="a1"]'); await espera(800);
      return d;
    });
  }
  if (cfg.sigla === 'cel') {
    await passo('a 360 px de largura a frase quebra a linha e nada rola para o lado', async () => {
      await p.setViewportSize({ width: 360, height: 640 }); await espera(500);
      await escolher('suite');
      await conferirFolha(SUITE); await semRolagem('a 360 px com a folha aberta');
      await acionar('#lado-0'); await p.waitForSelector('#dialogo-medida[open]', { timeout: 4000 }); await espera(300);
      igual((await p.textContent('#medida-livre')).replace(/\s+/g, ' ').trim(), SUITE[0].frase);
      await semRolagem('a 360 px com o diálogo aberto'); await foto('7-360px');
      await acionar('#btn-medida-cancelar'); await espera(300);
      await p.setViewportSize(cfg.viewport); await espera(400);
    });
  }
  await passo('nenhum erro de console', async () => { exige(!erros.length, erros.slice(0, 3).join(' | ')); });
  await ctx.close();
}

(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html?aba=croqui';
  const nav = await chromium.launch();
  const telas = [
    { sigla: 'cel', nome: 'celular 400 × 820 (toque)', viewport: { width: 400, height: 820 }, toque: true },
    { sigla: 'pc', nome: 'PC 1280 × 800 (mouse)', viewport: { width: 1280, height: 800 }, toque: false },
    { sigla: 'deitado', nome: 'celular deitado 844 × 390 (toque)', viewport: { width: 844, height: 390 }, toque: true }
  ].filter((t) => !SO || t.sigla === SO);
  for (const t of telas) { try { await rodar(Object.assign({ nav, url }, t)); } catch (e) { falhou++; console.log('  FALHOU  (a passada parou) — ' + String(e.message).split('\n')[0]); } }
  await nav.close(); srv.close();
  console.log('\nRESULTADO: ' + passou + ' passaram, ' + falhou + ' falharam (' + conferidas + ' verificações) · capturas em ' + path.relative(process.cwd(), SAIDA) + '/');
  process.exit(falhou ? 1 : 0);
})();

#!/usr/bin/env node
/* Teste de ponta a ponta da tela cheia e do celular deitado:
     node tests/tela-cheia.e2e.js
   Confere: o botão "Tela cheia" esconde topo, barras e folhas e a planta ocupa a janela; "Mostrar botões" volta tudo;
   no 3D sobra a imagem e o controle de andar; deitar o celular (giro simulado) liga sozinho e ficar de pé desliga;
   Esc sai; deitado sem tela cheia a barra de baixo fica numa linha e o painel de ajuda some; o botão novo não cria
   rolagem de lado a 360 px; nenhum erro de console. Usa a cópia local do three.js de tests/mocks-d/vendor. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const EDITOR = path.resolve(__dirname, '..');
const THREE = path.join(__dirname, 'mocks-d', 'vendor', 'three.min.js');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((rq, rs) => { const f = path.join(EDITOR, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(EDITOR) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
let passou = 0, falhou = 0;
function exige(c, m) { if (!c) throw new Error(m); }
async function passo(nome, fn) { try { const d = await fn(); passou++; console.log('  ok      ' + nome + (d ? ' — ' + d : '')); } catch (e) { falhou++; console.log('  FALHOU  ' + nome + ' — ' + String(e.message).split('\n')[0]); } }
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html?aba=croqui';   // a página abre no 3D; este teste parte do croqui
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const erros = [];
  async function abrir(w, h) {
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    await ctx.route('**/*', (r) => { const u = r.request().url(); if (u.includes('three.min.js') && fs.existsSync(THREE)) return r.fulfill({ body: fs.readFileSync(THREE), contentType: 'text/javascript' }); if (u.startsWith('http://127.0.0.1')) return r.continue(); return r.abort(); });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => erros.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) erros.push('console: ' + m.text().slice(0, 200)); });
    await p.goto(url, { waitUntil: 'load' }); await p.waitForFunction(() => window.Planta && window.Planta.app && window.Planta.app.situacao().pronto); await p.waitForTimeout(500);
    const d = await p.$('#btn-dica-fechar'); if (d && await d.isVisible()) { await d.tap(); await p.waitForTimeout(300); }
    return { p, ctx };
  }
  const sit = (p) => p.evaluate(() => window.Planta.app.situacao());
  const visivel = (p, q) => p.evaluate((q) => { const e = document.querySelector(q); if (!e || e.hidden) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; }, q);
  // o aparelho gira: a janela troca de formato e a tela avisa a orientação nova
  const girar = async (p, tipo, w, h) => { await p.setViewportSize({ width: w, height: h }); await p.evaluate((tipo) => { const o = screen.orientation; Object.defineProperty(o, 'type', { configurable: true, get: () => tipo }); o.dispatchEvent(new Event('change')); }, tipo); await p.waitForTimeout(900); };

  console.log('== celular em pé 400 × 820 ==');
  let { p, ctx } = await abrir(400, 820);
  await passo('o botão "Tela cheia" esconde topo, barras e folhas e a planta ocupa a janela', async () => {
    exige(await visivel(p, '#btn-tela-cheia'), 'botão não aparece');
    await p.tap('#btn-tela-cheia'); await p.waitForTimeout(600);
    const s = await sit(p); exige(s.telaCheia && !s.telaCheiaAuto, JSON.stringify(s));
    for (const q of ['#barra-topo', '#barra-baixo', '#barra-andar']) exige(!(await visivel(p, q)), q + ' continua à vista');
    exige(await visivel(p, '#btn-foco-sair'), 'sem botão de sair');
    const t = await p.evaluate(() => { const s = document.querySelector('#planta'); return [s.clientWidth, s.clientHeight]; });
    exige(t[0] === 400 && t[1] === 820, 'planta ' + t.join(' × '));
    const pressionado = await p.getAttribute('#btn-tela-cheia', 'aria-pressed'); exige(pressionado === 'true', 'aria-pressed ' + pressionado);
    const real = await p.evaluate(() => !!document.fullscreenElement);
    return 'planta ' + t.join(' × ') + ' px' + (real ? '; o navegador entrou em tela cheia de verdade' : '; o navegador não deu a tela cheia de verdade (fica a da página)');
  });
  await passo('o rótulo "Mostrar botões" encolhe para só o ícone depois de uns segundos', async () => {
    const antes = await p.evaluate(() => document.querySelector('#btn-foco-sair').getBoundingClientRect().width);
    await p.waitForTimeout(3700);
    const depois = await p.evaluate(() => document.querySelector('#btn-foco-sair').getBoundingClientRect().width);
    exige(antes > 90 && depois <= 50, antes + ' -> ' + depois); return Math.round(antes) + ' -> ' + Math.round(depois) + ' px';
  });
  await passo('"Mostrar botões" volta tudo (e sai da tela cheia do navegador)', async () => {
    await p.tap('#btn-foco-sair'); await p.waitForTimeout(500);
    const s = await sit(p); exige(!s.telaCheia, 'continua em tela cheia');
    exige(!(await p.evaluate(() => !!document.fullscreenElement)), 'o navegador continuou em tela cheia');
    for (const q of ['#barra-topo', '#barra-baixo', '#barra-andar']) exige(await visivel(p, q), q + ' não voltou');
    exige(!(await visivel(p, '#btn-foco-sair')), 'botão de sair ficou');
  });
  await passo('sair da tela cheia pelo navegador (voltar do Android, Esc) sai da nossa também', async () => {
    await p.tap('#btn-tela-cheia'); await p.waitForTimeout(500);
    const real = await p.evaluate(() => !!document.fullscreenElement);
    if (!real) { await p.tap('#btn-foco-sair'); await p.waitForTimeout(300); return 'este navegador não deu tela cheia de verdade: nada a conferir'; }
    await p.evaluate(() => document.exitFullscreen()); await p.waitForTimeout(600);
    exige(!(await sit(p)).telaCheia, 'continuou em tela cheia');
    exige(await visivel(p, '#barra-topo'), 'topo não voltou');
  });
  // daqui em diante, sem tela cheia de verdade: a janela de teste precisa mudar de tamanho para simular o giro
  await p.evaluate(() => { const nao = () => Promise.reject(new Error('sem tela cheia no teste')); document.documentElement.requestFullscreen = nao; });
  await passo('com um cômodo escolhido, a tela cheia esconde a folha e mostra a planta inteira', async () => {
    const pt = await p.evaluate(() => { const M = window.Planta.modelo, a = M.andar(window.Planta.app.estado(), 'a1'), c = M.centro(M.regiao(a, 'quarto2')); const svg = document.querySelector('#planta'); const g = svg.querySelector('.pl-etq[data-regiao="quarto2"]'); const m = g.parentNode.getScreenCTM(); const q = svg.createSVGPoint(); q.x = c[0]; q.y = -c[1]; const r = q.matrixTransform(m); return [r.x, r.y]; });
    for (const d of [[0, 0], [-14, 0], [14, 0], [0, -10]]) {
      await p.touchscreen.tap(pt[0] + d[0], pt[1] + d[1]); await p.waitForTimeout(800);
      if (await p.isVisible('#dialogo-medida')) { await p.tap('#btn-medida-fechar'); await p.waitForTimeout(300); continue; }
      if ((await sit(p)).folha === 'comodo') break;
    }
    exige((await sit(p)).folha === 'comodo', 'a folha do cômodo não abriu');
    await p.tap('#btn-tela-cheia'); await p.waitForTimeout(600);
    exige(!(await visivel(p, '#folha-comodo')), 'a folha continua à vista');
    const caixa = await p.evaluate(() => { const r = document.querySelector('#planta .pl-etq').parentNode.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); });
    exige(caixa[0] >= -2 && caixa[2] <= 402 && caixa[2] - caixa[0] > 300, 'planta fora da tela: ' + caixa.join(','));
    await p.tap('#btn-foco-sair'); await p.waitForTimeout(500);
    exige(await visivel(p, '#folha-comodo'), 'a folha não voltou');
    return 'planta de ' + (caixa[2] - caixa[0]) + ' px de largura';
  });
  await passo('no 3D, a tela cheia deixa só a imagem e o controle de andar', async () => {
    await p.tap('#aba-3d');
    await p.waitForFunction(() => { const t = window.Planta.tresd; if (!t) return true; const e = t.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 180000 });
    await p.waitForTimeout(800);
    exige(await visivel(p, '.p3d-lado'), 'botões do 3D sumiram antes da hora');
    await p.tap('#btn-tela-cheia'); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => { const c = document.querySelector('.p3d-tela'); return [c.clientWidth, c.clientHeight]; });
    exige(r[0] === 400 && r[1] === 820, 'imagem ' + r.join(' × '));
    exige(!(await visivel(p, '.p3d-lado')) && !(await visivel(p, '.p3d-topo')), 'botões do 3D à vista');
    exige(await visivel(p, '.p3d-manche'), 'o controle de andar sumiu');
    exige(!(await visivel(p, '#barra-topo')), 'topo à vista');
    await p.tap('#btn-foco-sair'); await p.waitForTimeout(800);
    exige(await visivel(p, '.p3d-lado') && await visivel(p, '#barra-topo'), 'não voltou');
    return 'imagem ' + r.join(' × ') + ' px';
  });
  await passo('deitar o celular liga a tela cheia sozinho e ficar de pé desliga (no 3D)', async () => {
    await girar(p, 'landscape-primary', 820, 400);
    let s = await sit(p); exige(s.telaCheia && s.telaCheiaAuto, 'deitado: ' + JSON.stringify({ t: s.telaCheia, a: s.telaCheiaAuto }));
    const r = await p.evaluate(() => { const c = document.querySelector('.p3d-tela'); return [c.clientWidth, c.clientHeight]; });
    exige(r[0] === 820 && r[1] === 400, 'imagem ' + r.join(' × '));
    await girar(p, 'portrait-primary', 400, 820);
    s = await sit(p); exige(!s.telaCheia, 'de pé continuou em tela cheia');
    return 'deitado: imagem ' + r.join(' × ') + ' px';
  });
  await passo('ligada pelo botão, a tela cheia não desliga ao ficar de pé', async () => {
    await p.tap('#aba-croqui'); await p.waitForTimeout(600);
    await p.tap('#btn-tela-cheia'); await p.waitForTimeout(400);
    await girar(p, 'landscape-primary', 820, 400); await girar(p, 'portrait-primary', 400, 820);
    const s = await sit(p); exige(s.telaCheia, 'desligou sozinha');
  });
  await passo('Esc sai da tela cheia', async () => {
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    exige(!(await sit(p)).telaCheia, 'continua');
  });
  await ctx.close();

  console.log('== celular deitado 844 × 390 ==');
  ({ p, ctx } = await abrir(844, 390));
  await passo('barra de baixo numa linha, sem o painel de ajuda e com a planta grande', async () => {
    const tops = await p.evaluate(() => [...document.querySelectorAll('#barra-baixo .ferr, #barra-baixo .modo')].map((b) => Math.round(b.getBoundingClientRect().top + b.getBoundingClientRect().height / 2)));
    exige(Math.max(...tops) - Math.min(...tops) <= 4, 'em mais de uma linha: ' + tops.join(','));
    exige(!(await visivel(p, '#painel-vazio')), 'painel de ajuda à vista');
    const g = await p.evaluate(() => { const r = document.querySelector('#planta .pl-etq').parentNode.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
    const palco = await p.evaluate(() => document.querySelector('#palco').clientHeight);
    exige(g[1] > palco * 0.6, 'planta pequena: ' + g.join(' × ') + ' num palco de ' + palco);
    const rol = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); exige(rol <= 0, 'rolagem de lado ' + rol);
    return 'planta ' + g.join(' × ') + ' px num palco de ' + palco + ' px de altura';
  });
  await passo('tela cheia deitado: a planta usa a altura toda', async () => {
    await p.tap('#btn-tela-cheia'); await p.waitForTimeout(600);
    const t = await p.evaluate(() => { const s = document.querySelector('#planta'); return [s.clientWidth, s.clientHeight]; });
    exige(t[0] === 844 && t[1] === 390, 'planta ' + t.join(' × '));
    await p.tap('#btn-foco-sair'); await p.waitForTimeout(400);
  });
  await ctx.close();

  console.log('== celular estreito 360 × 640 ==');
  ({ p, ctx } = await abrir(360, 640));
  await passo('o botão de tela cheia cabe no topo sem rolagem de lado nem cobrir as abas', async () => {
    const r = await p.evaluate(() => { const b = document.querySelector('#btn-tela-cheia').getBoundingClientRect(), a = document.querySelector('#aba-3d').getBoundingClientRect(); return { rol: document.documentElement.scrollWidth - innerWidth, bEsq: Math.round(b.left), bDir: Math.round(b.right), aDir: Math.round(a.right) }; });
    exige(r.rol <= 0, 'rolagem ' + r.rol); exige(r.bDir <= 360 && r.bEsq >= r.aDir, JSON.stringify(r));
    return 'aba 3D termina em ' + r.aDir + ' px, botão de ' + r.bEsq + ' a ' + r.bDir;
  });
  await ctx.close();

  await passo('nenhum erro de console', async () => { exige(erros.length === 0, erros.slice(0, 3).join(' | ')); });
  console.log('\nRESULTADO: ' + passou + ' passaram, ' + falhou + ' falharam');
  await nav.close(); srv.close();
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

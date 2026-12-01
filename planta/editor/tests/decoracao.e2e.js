#!/usr/bin/env node
/* Teste de ponta a ponta da decoração do 3D dentro do editor (celular 400 × 820, toque):
     node tests/decoracao.e2e.js
   Confere: no passeio, Pintar + toque numa parede + cor chega ao app (estado.deco) e é salvo; pôr um móvel pelo
   catálogo também; recarregar a página traz a cor e o móvel de volta; a tela cheia do app no meio do modo Pintar
   esconde a paleta e "Mostrar botões" devolve os botões; coluna nova no croqui e Desfazer não apagam a decoração;
   abajur em cima do criado-mudo e quadro na parede (deco v: 2) voltam iguais ao recarregar; a cor escolhida para uma
   peça (campo c) é salva e volta;
   nenhum erro de console. Usa a cópia local do three.js de tests/mocks-d/vendor. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const EDITOR = path.resolve(__dirname, '..');
const THREE = path.join(__dirname, 'mocks-d', 'vendor', 'three.min.js');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((rq, rs) => { const f = path.join(EDITOR, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(EDITOR) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
let passou = 0, falhou = 0;
function exige(c, m) { if (!c) throw new Error(m); }
/* o mesmo conteúdo com os campos em ordem fixa: o 3D devolve cada móvel com os campos na ordem em que os preencheu
   (a cor do tecido, `c`, pode vir antes ou depois do `id`), e isso não é diferença */
function igualado(v) { return JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.keys(x).sort().reduce((o, kk) => { o[kk] = x[kk]; return o; }, {}) : x); }
async function passo(nome, fn) { try { const d = await fn(); passou++; console.log('  ok      ' + nome + (d ? ' — ' + d : '')); } catch (e) { falhou++; console.log('  FALHOU  ' + nome + ' — ' + String(e.message).split('\n')[0]); } }
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html?aba=croqui';   // a página abre no 3D; este teste parte do croqui
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await nav.newContext({ viewport: { width: 400, height: 820 }, hasTouch: true, isMobile: true });
  await ctx.route('**/*', (r) => { const u = r.request().url(); if (u.includes('three.min.js') && fs.existsSync(THREE)) return r.fulfill({ body: fs.readFileSync(THREE), contentType: 'text/javascript' }); if (u.startsWith('http://127.0.0.1')) return r.continue(); return r.abort(); });
  const p = await ctx.newPage(); const erros = [];
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) erros.push('console: ' + m.text().slice(0, 200)); });
  const dep = (nome, ...a) => p.evaluate(([nome, a]) => window.Planta.tresd.depurar[nome](...a), [nome, a]);
  const deco = () => p.evaluate(() => { const d = window.Planta.app.estado().deco; return d ? JSON.parse(JSON.stringify(d)) : null; });
  const salvo = () => p.evaluate(() => { try { const t = localStorage.getItem('planta-editor:v1:anotacoes'); const o = t ? JSON.parse(t) : null; const a = o && o.dados; return a && a.deco ? a.deco : null; } catch (e) { return 'erro: ' + e.message; } });
  const visivel = (q) => p.evaluate((q) => { const e = document.querySelector(q); if (!e || e.hidden) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; }, q);
  async function abrir3d() {
    await p.waitForFunction(() => window.Planta && window.Planta.app && window.Planta.app.situacao().pronto); await p.waitForTimeout(400);
    const d = await p.$('#btn-dica-fechar'); if (d && await d.isVisible()) { await d.tap(); await p.waitForTimeout(200); }
    await p.tap('#aba-3d');
    await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 180000 });
    await p.waitForTimeout(800);
  }
  // toca com o dedo no ponto (x, y, z) da casa, em metros
  const tocar = async (x, y, z) => { const q = await dep('paraTela', x, y, z); exige(q.frente, 'ponto atrás da câmera'); await p.touchscreen.tap(q.x, q.y); await p.waitForTimeout(500); return q; };

  await p.goto(url, { waitUntil: 'load' });
  await abrir3d();

  await passo('Pintar com o dedo: a cor chega ao app e é salva', async () => {
    exige(!(await deco()), 'já começou com decoração');
    await p.tap('#p3d-pintar'); await p.waitForTimeout(400);
    await dep('colocar', 0, 1.3, 2.8, 180, 6); await p.waitForTimeout(300);   // meio da sala, olhando para a parede oeste (x = -0,52)
    await tocar(-0.52, 2.8, 1.7);
    exige(await p.evaluate(() => document.querySelectorAll('.p3d-cor').length) === 24, 'a paleta não abriu');
    await p.tap('.p3d-cor[data-cor="grafite"]'); await p.waitForTimeout(1500);
    const d = await deco(); exige(d && d.v === 1 && d.cores && d.cores.some((c) => c.c === 'grafite'), 'deco no app: ' + JSON.stringify(d));
    const s = await salvo(); exige(s && s.cores && s.cores.some((c) => c.c === 'grafite'), 'não salvou: ' + JSON.stringify(s));
    const g = (await dep('paredes')).filter((x) => x.cor === 'grafite'); exige(g.length === 1 && g[0].reg === 'sala', 'paredes grafite: ' + JSON.stringify(g));
    return JSON.stringify(d).length + ' caracteres no deco; parede da sala de ' + g[0].L + ' m';
  });
  await passo('tela cheia no meio do modo Pintar esconde a paleta e "Mostrar botões" devolve os botões', async () => {
    exige(await visivel('#p3d-folha'), 'a paleta devia estar aberta');
    await p.evaluate(() => { document.documentElement.requestFullscreen = () => Promise.reject(new Error('sem tela cheia no teste')); });
    await p.tap('#btn-tela-cheia'); await p.waitForTimeout(700);
    for (const q of ['#p3d-folha', '#p3d-pintar', '#p3d-mapa', '#barra-topo']) exige(!(await visivel(q)), q + ' continua à vista');
    exige(await visivel('#p3d-manche') && await visivel('#btn-foco-sair'), 'sem manche ou sem botão de sair');
    const n = JSON.stringify(await deco());
    await p.touchscreen.tap(200, 300); await p.waitForTimeout(500);
    exige(JSON.stringify(await deco()) === n && !(await visivel('#p3d-folha')), 'um toque em tela cheia pintou ou abriu a paleta');
    await p.tap('#btn-foco-sair'); await p.waitForTimeout(700);
    exige(await visivel('#p3d-pintar') && await visivel('#barra-topo'), 'os botões não voltaram');
  });
  await passo('pôr um móvel pelo catálogo chega ao app e é salvo', async () => {
    await p.tap('#p3d-moveis'); await p.waitForTimeout(500);
    const peca = await p.evaluate(() => { const b = [...document.querySelectorAll('[data-peca]')].find((x) => /poltrona/i.test(x.getAttribute('data-peca') + ' ' + x.textContent)); return b ? b.getAttribute('data-peca') : null; });
    exige(peca, 'sem poltrona no catálogo');
    await dep('colocar', 0, 1.6, 4.6, 90, 0); await p.waitForTimeout(300);
    await p.tap('[data-peca="' + peca + '"]'); await p.waitForTimeout(1500);
    const d = await deco(); exige(d && Array.isArray(d.moveis) && d.moveis.some((m) => m.k === peca), 'móveis no deco: ' + JSON.stringify(d && d.moveis));
    const s = await salvo(); exige(s && Array.isArray(s.moveis) && s.moveis.some((m) => m.k === peca), 'não salvou o móvel');
    const pronto = await p.$('#p3d-folha-fechar'); if (pronto) { await pronto.tap(); await p.waitForTimeout(400); }
    return d.moveis.length + ' móveis na lista; ' + d.moveis.filter((m) => m.k === peca).length + ' ' + peca;
  });
  let antes = null;
  await passo('recarregar a página traz a cor e o móvel de volta', async () => {
    antes = await deco();
    await p.reload({ waitUntil: 'load' });
    await abrir3d();
    const d = await deco(); exige(JSON.stringify(d) === JSON.stringify(antes), 'deco mudou ao recarregar');
    const g = (await dep('paredes')).filter((x) => x.cor === 'grafite'); exige(g.length === 1 && g[0].rgb[0] < 0.2, 'parede grafite não voltou: ' + JSON.stringify(g));
    const dd = await dep('deco'); exige(igualado(dd.moveis) === igualado(antes.moveis), 'móveis diferentes no 3D');
  });
  await passo('coluna nova no croqui (a planta muda) e Desfazer: a decoração continua no 3D', async () => {
    await p.tap('#aba-croqui'); await p.waitForTimeout(800);
    const q0 = await p.evaluate(() => { const M = window.Planta.modelo; return M.regiao(M.andar(window.Planta.app.estado(), 'a1'), 'quarto2').pts.length; });
    const pt = await p.evaluate(() => { const M = window.Planta.modelo, a = M.andar(window.Planta.app.estado(), 'a1'), c = M.centro(M.regiao(a, 'quarto2')); const svg = document.querySelector('#planta'); const g = svg.querySelector('.pl-etq[data-regiao="quarto2"]'); const m = g.parentNode.getScreenCTM(); const q = svg.createSVGPoint(); q.x = c[0]; q.y = -c[1]; const t = q.matrixTransform(m); return [t.x, t.y]; });
    for (const d of [[0, 0], [-14, 0], [14, 0], [0, -10]]) {
      await p.touchscreen.tap(pt[0] + d[0], pt[1] + d[1]); await p.waitForTimeout(800);
      if (await p.isVisible('#dialogo-medida')) { await p.tap('#btn-medida-fechar'); await p.waitForTimeout(300); continue; }
      if ((await p.evaluate(() => window.Planta.app.situacao().folha)) === 'comodo') break;
    }
    await p.tap('#lado-1'); await p.waitForTimeout(500);
    await p.tap('#btn-medida-coluna'); await p.waitForTimeout(500);
    await p.fill('#coluna-larg', '40'); await p.fill('#coluna-prof', '25'); await p.fill('#coluna-dist', '120');
    await p.tap('#btn-coluna-salvar'); await p.waitForTimeout(800);
    const q1 = await p.evaluate(() => { const M = window.Planta.modelo; return M.regiao(M.andar(window.Planta.app.estado(), 'a1'), 'quarto2').pts.length; });
    exige(q1 === q0 + 4, 'a coluna não entrou: ' + q0 + ' -> ' + q1);
    exige(JSON.stringify(await deco()) === JSON.stringify(antes), 'a coluna mexeu no deco');
    await p.tap('#aba-3d'); await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 180000 }); await p.waitForTimeout(800);
    let g = (await dep('paredes')).filter((x) => x.cor === 'grafite'); exige(g.length === 1 && g[0].rgb[0] < 0.2, 'com a coluna, a parede grafite sumiu: ' + JSON.stringify(g));
    let dd = await dep('deco'); exige(igualado(dd.moveis) === igualado(antes.moveis), 'móveis mudaram com a coluna');
    await p.tap('#aba-croqui'); await p.waitForTimeout(600);
    await p.tap('#btn-desfazer'); await p.waitForTimeout(600);
    const q2 = await p.evaluate(() => { const M = window.Planta.modelo; return M.regiao(M.andar(window.Planta.app.estado(), 'a1'), 'quarto2').pts.length; });
    exige(q2 === q0, 'Desfazer não tirou a coluna');
    exige(JSON.stringify(await deco()) === JSON.stringify(antes), 'Desfazer mexeu no deco');
    await p.tap('#aba-3d'); await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 180000 }); await p.waitForTimeout(800);
    g = (await dep('paredes')).filter((x) => x.cor === 'grafite'); exige(g.length === 1, 'depois do Desfazer, a parede grafite sumiu');
    return 'quarto com ' + q0 + ' -> ' + q1 + ' -> ' + q2 + ' pontos; cor e móveis no lugar';
  });
  await passo('abajur em cima do criado-mudo e quadro na parede: salvo (deco v: 2) e de volta ao recarregar', async () => {
    const tem = await p.evaluate(() => { const D = window.Planta.tresd.depurar; return typeof D.acao === 'function' && typeof D.moverSel === 'function'; });
    if (!tem) return 'este 3D ainda não tem peças em cima de outras nem de parede: nada a conferir';
    const mv = async () => (await dep('estado')).moveis, um = async (k) => (await mv()).filter((i) => i.k === k).pop();
    const poe = (k) => p.evaluate((k) => { const Dp = window.Planta.tresd.depurar; if (Dp.estado().modo !== 'moveis') Dp.acao('modo', 'moveis'); Dp.acao('movel-por', k); }, k);
    await dep('colocar', 0, 0.9, 2.2, 90, -25); await poe('criado_mudo'); const cm = await um('criado_mudo'); await p.evaluate(() => window.Planta.tresd.depurar.acao('movel-soltar'));
    await poe('abajur'); const r = await dep('moverSel', cm.x, cm.y); let ab = await um('abajur');
    exige(r.ok && ab.em === cm.id && ab.z > 0.4, 'o abajur não subiu no criado-mudo: ' + JSON.stringify([r, ab]));
    await p.evaluate(() => window.Planta.tresd.depurar.acao('movel-soltar'));
    await dep('colocar', 0, 1.6, 3.0, 0, 0); await poe('quadro'); const qd = await um('quadro');
    exige(qd && qd.pa, 'o quadro não foi para a parede: ' + JSON.stringify(qd));
    await p.evaluate(() => window.Planta.tresd.depurar.acao('movel-soltar')); await p.waitForTimeout(1500);
    const d = await deco(), sv = await salvo();
    exige(d && d.v === 2 && sv && sv.v === 2, 'deco no app ' + (d && d.v) + ', salvo ' + (sv && sv.v));
    const antesM = JSON.stringify((await mv()).map((i) => [i.k, i.r, i.x, i.y, i.z, i.em, i.pa, i.g]));
    await p.reload({ waitUntil: 'load' }); await abrir3d();
    const depoisM = JSON.stringify((await mv()).map((i) => [i.k, i.r, i.x, i.y, i.z, i.em, i.pa, i.g]));
    exige(antesM === depoisM, 'os móveis mudaram ao recarregar');
    ab = await um('abajur'); const cm2 = await um('criado_mudo'); exige(ab.em === cm2.id && ab.z > 0.4, 'o abajur desceu do criado-mudo');
    return JSON.stringify(d).length + ' caracteres no deco v: 2';
  });
  await passo('cor da peça: pufe com outro tecido fica salvo e volta igual ao recarregar', async () => {
    const tem = await p.evaluate(() => { const D = window.Planta.tresd.depurar; return typeof D.acao === 'function' && typeof D.pegar === 'function'; });
    if (!tem) return 'este 3D ainda não tem cor da peça: nada a conferir';
    const mv = async () => (await dep('estado')).moveis, um = async (k) => (await mv()).filter((i) => i.k === k).pop();
    await dep('colocar', 0, 1.6, 4.6, 90, 0); await p.waitForTimeout(300);
    await p.evaluate(() => { const Dp = window.Planta.tresd.depurar; if (Dp.estado().modo !== 'moveis') Dp.acao('modo', 'moveis'); Dp.acao('movel-por', 'pufe'); });
    await p.waitForTimeout(700);
    exige(await um('pufe'), 'o pufe não entrou no cômodo');
    const cores = await p.evaluate(() => [...document.querySelectorAll('[data-corpeca]')].map((b) => b.getAttribute('data-corpeca')));
    exige(cores.length >= 3, 'sem amostras de cor na folha do pufe: ' + JSON.stringify(cores));
    const alvo = cores[cores.length - 1];
    const lado = await p.evaluate((c) => { const r = document.querySelector('[data-corpeca="' + c + '"]').getBoundingClientRect(); return Math.round(Math.min(r.width, r.height)); }, alvo);
    exige(lado >= 40, 'amostra pequena demais para o dedo: ' + lado + ' px');
    await p.tap('[data-corpeca="' + alvo + '"]'); await p.waitForTimeout(1500);
    let pf = await um('pufe'); exige(pf && pf.c === alvo, 'a cor não chegou ao pufe: ' + JSON.stringify(pf));
    exige(await p.evaluate((c) => document.querySelector('[data-corpeca="' + c + '"]').getAttribute('aria-pressed') === 'true', alvo), 'a amostra escolhida não ficou marcada');
    const d = await deco(), sv = await salvo();
    exige(d && d.moveis && d.moveis.some((m) => m.k === 'pufe' && m.c === alvo), 'cor fora do deco do app');
    exige(sv && sv.moveis && sv.moveis.some((m) => m.k === 'pufe' && m.c === alvo), 'cor não foi salva');
    await p.evaluate(() => window.Planta.tresd.depurar.acao('movel-soltar')); await p.waitForTimeout(600);
    const antesD = JSON.stringify(await deco());
    await p.reload({ waitUntil: 'load' }); await abrir3d();
    exige(JSON.stringify(await deco()) === antesD, 'o deco mudou ao recarregar');
    pf = await um('pufe'); exige(pf && pf.c === alvo, 'o pufe voltou sem a cor: ' + JSON.stringify(pf));
    return cores.length + ' amostras de ' + lado + ' px; cor "' + alvo + '" salva e de volta';
  });
  await passo('nenhum erro de console', async () => { exige(erros.length === 0, erros.slice(0, 3).join(' | ')); });
  console.log('\nRESULTADO: ' + passou + ' passaram, ' + falhou + ' falharam');
  await nav.close(); srv.close();
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

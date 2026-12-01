#!/usr/bin/env node
/* Teste de ponta a ponta das novidades do editor (celular 400 × 820, toque):
     node tests/novidades.e2e.js
   Confere: abre no modo Medidas; todo lado de um cômodo aberto tem etiqueta ou ponto de toque; tocar no ponto abre a
   medida daquele lado; parede pequena lê "15" como 15 cm e ajusta só ela; coluna pelo diálogo (prévia, recusa em cima
   de porta, criação, Desfazer); Reiniciar (confirma, volta ao desenho original, mantém observações, Desfazer devolve);
   recarregar mantém a coluna; nenhum erro de console. Usa a cópia local do three.js de tests/mocks-d/vendor. */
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
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await nav.newContext({ viewport: { width: 400, height: 820 }, hasTouch: true, isMobile: true });
  await ctx.route('**/*', (r) => { const u = r.request().url(); if (u.includes('three.min.js') && fs.existsSync(THREE)) return r.fulfill({ body: fs.readFileSync(THREE), contentType: 'text/javascript' }); if (u.startsWith('http://127.0.0.1')) return r.continue(); return r.abort(); });
  const p = await ctx.newPage(); const erros = [];
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) erros.push('console: ' + m.text().slice(0, 200)); });
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html?aba=croqui';   // a página abre no 3D; este teste parte do croqui
  const est = () => p.evaluate(() => { const e = window.Planta.app.estado(), M = window.Planta.modelo; return { q2: M.regiao(M.andar(e, 'a1'), 'quarto2').pts.length, geo: JSON.stringify(e.andares), obs: Object.keys(e.obs || {}).length, medidas: Object.keys(e.medidas || {}).length }; });
  const sit = () => p.evaluate(() => window.Planta.app.situacao());
  const centro = (id) => p.evaluate((id) => { const pol = document.querySelector('#planta [data-regiao="' + id + '"], #planta [data-id="' + id + '"]'); const M = window.Planta.modelo, e = window.Planta.app.estado(); const r = M.regiao(M.andar(e, window.Planta.app.situacao().andarId), id), c = M.centro(r); return c; }, id);
  const base = await (async () => { await p.goto(url, { waitUntil: 'load' }); await p.waitForFunction(() => window.Planta && window.Planta.app && window.Planta.app.situacao().pronto); await p.waitForTimeout(600); return est(); })();

  await passo('abre no modo Medidas, com a dica da primeira visita', async () => {
    const s = await sit(); exige(s.modo === 'medidas', 'modo ' + s.modo);
    exige(await p.isVisible('#dica'), 'sem dica'); await p.tap('#btn-dica-fechar'); await p.waitForTimeout(300);
    const n = await p.evaluate(() => ({ etq: [...document.querySelectorAll('#planta .pl-etq')].filter((g) => g.style.display !== 'none').length, pontos: [...document.querySelectorAll('#planta .pl-etq-ponto')].filter((g) => g.style.display !== 'none').length }));
    exige(n.etq >= 12 && n.pontos >= 5, JSON.stringify(n)); return n.etq + ' etiquetas e ' + n.pontos + ' pontos de toque à vista';
  });
  // toca no meio de um cômodo: a coordenada de tela vem do ponto de toque/etiqueta da própria região
  async function tocarRegiao(id) {
    const pt = await p.evaluate((id) => { const M = window.Planta.modelo, a = M.andar(window.Planta.app.estado(), window.Planta.app.situacao().andarId), r = M.regiao(a, id), c = M.centro(r); const svg = document.querySelector('#planta'); const g = svg.querySelector('.pl-etq[data-regiao="' + id + '"]'); const ctm = (g.parentNode).getScreenCTM(); const q = svg.createSVGPoint(); q.x = c[0]; q.y = -c[1]; const t = q.matrixTransform(ctm); return [t.x, t.y]; }, id);
    // o centro do cômodo é onde fica o nome; se uma etiqueta de medida estiver por cima, fecha a medida e tenta um pouco ao lado
    for (const d of [[0, 0], [-14, 0], [14, 0], [0, -10]]) {
      await p.touchscreen.tap(pt[0] + d[0], pt[1] + d[1]); await p.waitForTimeout(900);
      if (await p.isVisible('#dialogo-medida')) { await p.tap('#btn-medida-fechar'); await p.waitForTimeout(300); continue; }
      if ((await sit()).folha === 'comodo') return;
    }
  }
  await passo('tocar num cômodo aproxima a planta e todo lado dele ganha etiqueta ou ponto', async () => {
    const s0 = await p.evaluate(() => document.querySelector('#planta .pl-etq').getAttribute('transform'));
    await tocarRegiao('quarto2');
    const s = await sit(); exige(s.folha === 'comodo' && s.selecionado && s.selecionado.regiaoId === 'quarto2', JSON.stringify(s));
    const r = await p.evaluate(() => { const M = window.Planta.modelo, reg = M.regiao(M.andar(window.Planta.app.estado(), 'a1'), 'quarto2'); const vis = (sel) => [...document.querySelectorAll(sel)].filter((g) => g.style.display !== 'none').map((g) => +g.getAttribute('data-lado')); const a = vis('#planta .pl-etq[data-regiao="quarto2"]'), b = vis('#planta .pl-etq-ponto[data-regiao="quarto2"]'); return { lados: M.lados(reg).length, etq: a.length, pontos: b.length, faltam: M.lados(reg).map((l) => l.i).filter((i) => a.indexOf(i) < 0 && b.indexOf(i) < 0) }; });
    exige(r.faltam.length === 0, 'lados sem etiqueta nem ponto: ' + r.faltam.join(',')); return r.lados + ' lados: ' + r.etq + ' etiquetas, ' + r.pontos + ' pontos';
  });
  await passo('coluna pelo diálogo: prévia, recusa em cima de porta, criação e Desfazer', async () => {
    /* base 3: #lado-1 do quarto Letícia = parede norte (3,11 m). No canto dela (dist 0) fica a porta do quarto, na parede
       ao lado: a coluna é recusada; a 1,20 m do canto ela cabe (fica depois da folha da porta, que toma 0,80 m). */
    await p.tap('#lado-1'); await p.waitForTimeout(500); exige(await p.isVisible('#dialogo-medida'), 'diálogo de medida não abriu');
    await p.tap('#btn-medida-coluna'); await p.waitForTimeout(500); exige(await p.isVisible('#dialogo-coluna') && !(await p.isVisible('#dialogo-medida')), 'diálogo de coluna');
    await p.fill('#coluna-larg', '40'); await p.fill('#coluna-prof', '25'); await p.fill('#coluna-dist', '0');
    await p.tap('#btn-coluna-salvar'); await p.waitForTimeout(400);
    exige(await p.isVisible('#coluna-erro') && /porta ou janela/.test(await p.textContent('#coluna-erro')), 'devia recusar o canto da porta'); exige((await est()).q2 === 4, 'mexeu numa recusa');
    await p.fill('#coluna-dist', '120'); await p.waitForTimeout(300);
    const leitura = await p.textContent('#coluna-leitura'); exige(/0,40 m de largura, saindo 0,25 m/.test(leitura), 'prévia: ' + leitura);
    await p.tap('#btn-coluna-salvar'); await p.waitForTimeout(700);
    exige(!(await p.isVisible('#dialogo-coluna')), 'diálogo ficou aberto'); const e1 = await est(); exige(e1.q2 === 8, 'pontos do quarto: ' + e1.q2);
    await p.tap('#btn-desfazer'); await p.waitForTimeout(500); exige((await est()).q2 === 4, 'Desfazer não tirou a coluna');
    await p.tap('#btn-refazer'); await p.waitForTimeout(500); exige((await est()).q2 === 8, 'Refazer não devolveu a coluna');
    return 'coluna de 40 × 25 cm a 1,20 m do canto; ' + leitura.trim();
  });
  await passo('ponto de toque numa face da coluna abre a medida dela; "30" vale 30 cm e só essa parede anda', async () => {
    const alvo = await p.evaluate(() => { const g = [...document.querySelectorAll('#planta .pl-etq-ponto[data-regiao="quarto2"], #planta .pl-etq[data-regiao="quarto2"]')].filter((x) => x.style.display !== 'none'); const M = window.Planta.modelo, reg = M.regiao(M.andar(window.Planta.app.estado(), 'a1'), 'quarto2'), ls = M.lados(reg); const face = g.find((x) => Math.abs(ls[+x.getAttribute('data-lado')].comp - 0.4) < 1e-6); if (!face) return null; const b = face.getBoundingClientRect(); return { i: +face.getAttribute('data-lado'), x: b.x + b.width / 2, y: b.y + b.height / 2, ponto: face.classList.contains('pl-etq-ponto') }; });
    exige(alvo, 'não achei etiqueta nem ponto da face de 0,40 m');
    await p.touchscreen.tap(alvo.x, alvo.y); await p.waitForTimeout(700);
    exige(await p.isVisible('#dialogo-medida'), 'a medida não abriu'); exige((await sit()).selecionado.i === alvo.i, 'abriu outro lado');
    exige(await p.isChecked('#medida-modo-so-parede'), 'parede pequena devia vir em "Só esta parede"');
    await p.locator('#medida-ajustar').setChecked(true, { force: true });          // aqui o desenho deve mudar
    await p.fill('#medida-valor', '30'); await p.waitForTimeout(200);
    const lei = await p.textContent('#medida-leitura'); exige(/0,30 m/.test(lei), 'leitura: ' + lei);
    await p.tap('#btn-medida-salvar'); await p.waitForTimeout(700); exige(!(await p.isVisible('#dialogo-medida')), 'não salvou: ' + (await p.textContent('#medida-erro')));
    const c = await p.evaluate((i) => { const M = window.Planta.modelo, e = window.Planta.app.estado(), reg = M.regiao(M.andar(e, 'a1'), 'quarto2'); return { comp: M.lados(reg)[i].comp, outros: JSON.stringify(e.andares[0].comodos.filter((x) => x.id !== 'quarto2').map((x) => x.pts)) }; }, alvo.i);
    exige(Math.abs(c.comp - 0.3) < 1e-6, 'a face ficou com ' + c.comp); exige(c.outros === JSON.stringify(JSON.parse(base.geo)[0].comodos.filter((x) => x.id !== 'quarto2').map((x) => x.pts)), 'os outros cômodos se mexeram');
    return (alvo.ponto ? 'ponto' : 'etiqueta') + ' do lado ' + alvo.i + '; ' + lei.trim();
  });
  await passo('medida anotada: o desenho não muda, a etiqueta mostra o que foi digitado, a anotação aparece na lista e dá para apagar', async () => {
    const antes = (await est()).geo;
    await p.tap('#lado-0'); await p.waitForTimeout(500); exige(await p.isVisible('#dialogo-medida'), 'a medida não abriu');
    exige(!(await p.isChecked('#medida-ajustar')) && !(await p.isVisible('#medida-opcoes')), '"Mudar também o desenho" devia vir desligado');
    await p.fill('#medida-valor', '2,10'); await p.fill('#medida-nota', 'com a porta aberta perde 80 cm'); await p.waitForTimeout(200);
    exige(/Fica anotado 2,10 m\. O desenho não muda/.test(await p.textContent('#medida-leitura')), 'leitura: ' + (await p.textContent('#medida-leitura')));
    await p.tap('#btn-medida-salvar'); await p.waitForTimeout(700); exige(!(await p.isVisible('#dialogo-medida')), 'não salvou: ' + (await p.textContent('#medida-erro')));
    exige((await est()).geo === antes, 'a planta mudou ao anotar a medida');
    const m = await p.evaluate(() => window.Planta.app.estado().medidas['a1:quarto2:0']); exige(m && m.valor === 2.1 && m.so === true && m.confirmada === true && m.nota === 'com a porta aberta perde 80 cm', JSON.stringify(m));
    const etq = await p.evaluate(() => { const g = document.querySelector('#planta .pl-etq[data-regiao="quarto2"][data-lado="0"]'); return g ? { txt: g.textContent.replace(/\s+/g, ''), ok: g.classList.contains('pl-etq-ok'), nota: !!g.querySelector('.pl-etq-nota'), vis: g.style.display !== 'none' } : null; });
    exige(etq && etq.txt.indexOf('2,10') >= 0 && etq.ok && etq.nota, 'etiqueta: ' + JSON.stringify(etq));
    const linha = await p.textContent('#lado-0'); exige(/sua medida/.test(linha) && /com a porta aberta perde 80 cm/.test(linha) && /2,10/.test(linha), 'linha da lista: ' + linha.replace(/\s+/g, ' '));
    exige(!(await p.evaluate(() => { const a = document.querySelector('#comodo-area'); return a && !a.hidden && a.textContent.trim(); })), 'a folha mostra metros quadrados');
    await p.tap('#lado-0'); await p.waitForTimeout(500); exige((await p.inputValue('#medida-nota')) === 'com a porta aberta perde 80 cm', 'a anotação não voltou no diálogo');
    exige(await p.isVisible('#btn-medida-apagar'), 'sem botão de apagar'); await p.tap('#btn-medida-apagar'); await p.waitForTimeout(600);
    exige(!(await p.evaluate(() => window.Planta.app.estado().medidas['a1:quarto2:0'])), 'a medida não foi apagada');
    await p.tap('#btn-desfazer'); await p.waitForTimeout(500); exige(!!(await p.evaluate(() => window.Planta.app.estado().medidas['a1:quarto2:0'])), 'Desfazer não devolveu a medida');
    return 'anotada 2,10 m com texto; planta igual';
  });
  await passo('recarregar mantém a coluna (geometria com mais pontos)', async () => {
    await p.waitForTimeout(1500); await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => window.Planta && window.Planta.app && window.Planta.app.situacao().pronto); await p.waitForTimeout(600);
    exige((await est()).q2 === 8, 'a coluna sumiu ao recarregar'); exige(!(await p.isVisible('#dica')), 'a dica voltou');
  });
  await passo('Reiniciar: pede confirmação, volta ao desenho original, mantém observações e o Desfazer devolve', async () => {
    await p.evaluate(() => window.Planta.app.estado());           // observação criada pela interface, segurando o dedo
    await tocarRegiao('quarto2'); await p.tap('#btn-comodo-obs'); await p.waitForTimeout(500); await p.fill('#obs-nova-texto', 'nota de teste'); await p.tap('#btn-obs-adicionar'); await p.waitForTimeout(500);
    exige((await est()).obs === 1, 'observação não criada'); await p.tap('#btn-obs-fechar'); await p.waitForTimeout(400);
    await p.tap('#btn-reiniciar'); await p.waitForTimeout(400); exige(await p.isVisible('#dialogo-reiniciar'), 'sem confirmação');
    await p.tap('#btn-reiniciar-nao'); await p.waitForTimeout(300); exige((await est()).q2 === 8, 'Cancelar mexeu na planta');
    await p.tap('#btn-reiniciar'); await p.waitForTimeout(300); await p.tap('#btn-reiniciar-sim'); await p.waitForTimeout(800);
    const e2 = await est(); exige(e2.geo === base.geo, 'a geometria não voltou ao original'); exige(e2.medidas === 0, 'sobraram medidas'); exige(e2.obs === 1, 'a observação sumiu');
    await p.tap('#btn-desfazer'); await p.waitForTimeout(500); exige((await est()).q2 === 8, 'Desfazer não devolveu');
    await p.tap('#btn-reiniciar'); await p.waitForTimeout(300); await p.tap('#btn-reiniciar-sim'); await p.waitForTimeout(600);
    await p.tap('#btn-reiniciar'); await p.waitForTimeout(300); await p.tap('#btn-reiniciar-sim'); await p.waitForTimeout(600);
    exige(/já está no desenho original/.test(await p.textContent('#aviso')), 'aviso de planta já original');
  });
  await passo('decoração do 3D: o evento "deco" é guardado, sobrevive ao Desfazer das paredes e volta ao recarregar', async () => {
    await p.evaluate(() => { const T = window.Planta.tresd, orig = T.aoEvento; T.aoEvento = function (fn) { window.__ouvinte3d = fn; return orig.call(T, fn); }; });
    await p.tap('#aba-3d'); await p.waitForTimeout(1200); await p.tap('#aba-croqui'); await p.waitForTimeout(600);
    exige(await p.evaluate(() => typeof window.__ouvinte3d === 'function'), 'o app não registrou ouvinte no Planta.tresd');
    const deco = { v: 1, cores: { 'a1:sala:3': '#aabbcc' }, moveis: [{ id: 'm1', peca: 'sofa3', andar: 'a1', x: 1.2, y: 3.4, giro: 90 }] };
    await p.evaluate((d) => window.__ouvinte3d({ tipo: 'deco', deco: d }), deco); await p.waitForTimeout(300);
    exige(JSON.stringify(await p.evaluate(() => window.Planta.app.estado().deco)) === JSON.stringify(deco), 'o estado não guardou a decoração');
    await p.evaluate(() => window.__ouvinte3d({ tipo: 'deco', deco: [1, 2, 3] })); await p.evaluate(() => window.__ouvinte3d({ tipo: 'deco', deco: { x: 'a'.repeat(200000) } }));
    exige(JSON.stringify(await p.evaluate(() => window.Planta.app.estado().deco)) === JSON.stringify(deco), 'aceitou decoração inválida');
    // muda uma parede, pinta de novo "no 3D" e desfaz a parede: a pintura nova fica
    await tocarRegiao('quarto2'); await p.tap('#lado-1'); await p.waitForTimeout(400); await p.fill('#medida-valor', '3,50'); await p.tap('#btn-medida-salvar'); await p.waitForTimeout(700);
    const deco2 = { v: 1, cores: { 'a1:sala:3': '#112233' }, moveis: [] };
    await p.evaluate((d) => window.__ouvinte3d({ tipo: 'deco', deco: d }), deco2); await p.waitForTimeout(200);
    await p.tap('#btn-desfazer'); await p.waitForTimeout(500);
    exige(JSON.stringify(await p.evaluate(() => window.Planta.app.estado().deco)) === JSON.stringify(deco2), 'o Desfazer levou a decoração junto');
    await p.waitForTimeout(1600); await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => window.Planta && window.Planta.app && window.Planta.app.situacao().pronto); await p.waitForTimeout(500);
    exige(JSON.stringify(await p.evaluate(() => window.Planta.app.estado().deco)) === JSON.stringify(deco2), 'a decoração não voltou ao recarregar');
  });
  await passo('nenhum erro de console (fora o registro esperado da decoração inválida)', async () => { const ruins = erros.filter((e) => !/decoração do 3D recusada/.test(e)); exige(!ruins.length, ruins.slice(0, 4).join(' || ')); exige(erros.length - ruins.length === 2, 'esperava 2 registros de decoração recusada, vieram ' + (erros.length - ruins.length)); });
  console.log('\nRESULTADO: ' + passou + ' passaram, ' + falhou + ' falharam');
  await nav.close(); srv.close(); process.exit(falhou ? 1 : 0);
})();

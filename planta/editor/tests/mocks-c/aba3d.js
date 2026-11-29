/* Aba "Croqui 3D": confere as chamadas da casca ao Planta.tresd (com uma imitação do módulo) — agente C. */
const { chromium, servidor, pagina, centroDe, tocar, ok, SAIDA, AQUI } = require('./comum');
const path = require('path');
const chamadas = (page) => page.evaluate(() => (window.__tresd || []).map((c) => c.fn + (c.andarId ? ':' + c.andarId : '')));
(async () => {
  const srv = await servidor();
  const browser = await chromium.launch();
  try {
    const rota = async (page) => { await page.route('**/js/tresd.js', (r) => r.fulfill({ path: path.join(AQUI, 'tresd.js'), contentType: 'text/javascript' })); };
    const ctx = await browser.newContext({ viewport: { width: 400, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'pt-BR' });
    await ctx.route('**/js/tresd.js', (r) => r.fulfill({ path: path.join(AQUI, 'tresd.js'), contentType: 'text/javascript' }));
    await ctx.route('**/three.min.js', (r) => r.fulfill({ body: '', contentType: 'text/javascript' }));
    const a = await pagina(browser, { contexto: ctx, db: {}, arm: { juntarMs: 150 } });
    const page = a.page;
    await page.click('#btn-dica-fechar');
    ok((await chamadas(page)).length === 0, 'nada do 3D é chamado antes de entrar na aba');
    await page.click('#aba-3d');
    await page.waitForTimeout(300);
    ok(JSON.stringify(await chamadas(page)) === JSON.stringify(['aoEvento', 'abrir:a1']), 'entrar: registra o ouvinte e chama abrir com o andar atual', JSON.stringify(await chamadas(page)));
    const geo = await page.evaluate(() => { const v = document.getElementById('vista3d').getBoundingClientRect(), t = document.getElementById('barra-topo').getBoundingClientRect(); return { topo: Math.round(v.top - t.bottom), base: Math.round(window.innerHeight - v.bottom), larg: Math.round(v.width), croqui: document.getElementById('painel-croqui').hidden, baixo: document.getElementById('barra-baixo').getBoundingClientRect().height }; });
    ok(geo.croqui && geo.baixo === 0 && Math.abs(geo.topo) <= 1 && geo.base === 0 && geo.larg === 400, '#vista3d ocupa toda a área abaixo das abas; croqui e barra de modos escondidos', JSON.stringify(geo));
    ok(await page.getAttribute('#aba-3d', 'aria-selected') === 'true' && await page.getAttribute('#aba-croqui', 'aria-selected') === 'false', 'aba 3D marcada como selecionada');
    await page.screenshot({ path: path.join(SAIDA, 't-3d-imitacao.png') });
    await page.click('#aba-croqui');
    ok((await chamadas(page)).slice(-1)[0] === 'fechar' && await page.isVisible('#barra-baixo'), 'sair: chama fechar e o croqui volta');
    // mudança com a aba fechada: marca e atualiza ao voltar
    await tocar(page, await centroDe(page, 'quarto2'), true);
    await page.click('#btn-comodo-obs');
    await page.fill('#obs-nova-texto', 'nota feita com o 3D fechado');
    await page.click('#btn-obs-adicionar');
    const n1 = (await chamadas(page)).length;
    await page.click('#aba-3d');
    await page.waitForTimeout(100);
    ok(JSON.stringify((await chamadas(page)).slice(n1)) === JSON.stringify(['abrir:a1', 'atualizar']), 'voltar depois de mudar a planta: abrir e depois atualizar', JSON.stringify((await chamadas(page)).slice(n1)));
    await page.click('#aba-croqui'); await page.click('#aba-3d');
    ok(JSON.stringify((await chamadas(page)).slice(-2)) === JSON.stringify(['fechar', 'abrir:a1']), 'voltar sem mudança: só abrir (sem atualizar)', JSON.stringify((await chamadas(page)).slice(-3)));
    // mudança vinda de outro aparelho com a aba 3D aberta
    const b = await pagina(browser, { contexto: ctx, db: {}, arm: { juntarMs: 150 } });
    await b.page.evaluate(() => { const d = document.getElementById('dica'); if (!d.hidden) document.getElementById('btn-dica-fechar').click(); });
    await tocar(b.page, await centroDe(b.page, 'suite'), true);
    await b.page.click('#btn-comodo-obs');
    await b.page.fill('#obs-nova-texto', 'nota de outro aparelho');
    await b.page.click('#btn-obs-adicionar');
    await page.waitForFunction(() => (window.__tresd || []).slice(-1)[0].fn === 'atualizar', null, { timeout: 8000 });
    ok(true, 'mudança de outro aparelho com a aba 3D aberta: chama atualizar na hora');
    // o passeio avisa o andar; ao voltar, o croqui abre nele
    await page.evaluate(() => window.Planta.tresd._emitir({ tipo: 'andar', andarId: 'a2' }));
    await page.click('#aba-croqui');
    ok(await page.evaluate(() => window.Planta.app.situacao().andarId) === 'a2' && await page.getAttribute('#aba-a2', 'aria-selected') === 'true', 'evento { tipo: "andar", andarId: "a2" }: ao voltar o croqui mostra o 2º andar');
    ok(a.erros.concat(b.erros).length === 0, 'sem erros no console', a.erros.concat(b.erros).join(' | '));
    await ctx.close();
  } finally { await browser.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

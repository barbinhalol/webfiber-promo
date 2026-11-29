/* Capturas da página (agente C). Uso: node tests/mocks-c/capturas.js [real|mock] [prefixo]
   Gera PNGs em tests/mocks-c/saida/ nos temas claro e escuro, em 400×820 (toque) e 1280×800. */
const { chromium, servidor, pagina, centroDe, tocar, ok, SAIDA } = require('./comum');
const path = require('path');
const mock = process.argv[2] === 'mock', prefixo = process.argv[3] || (mock ? 'm' : 'r');
const pausa = (page, ms) => page.waitForTimeout(ms || 380);
(async () => {
  const srv = await servidor();
  const browser = await chromium.launch();
  try {
    for (const celular of [true, false]) for (const tema of ['light', 'dark']) {
      const nome = (s) => path.join(SAIDA, [prefixo, celular ? 'cel' : 'pc', tema === 'dark' ? 'escuro' : 'claro', s].join('-') + '.png');
      const { page, erros } = await pagina(browser, { mock, celular, tema, sem3d: process.argv.includes('--sem3d') });
      const ids = await page.evaluate(() => { const P = window.Planta, e = P.app.estado(), a = P.modelo.andar(e, 'a1'); return P.modelo.regioes(a).map((r) => r.id); });
      const sala = ids.includes('sala') ? 'sala' : ids[0];
      await pausa(page, 700);
      await page.screenshot({ path: nome('1-inicio') });
      await page.click('#btn-dica-fechar'); await pausa(page);
      await tocar(page, await centroDe(page, sala), celular); await pausa(page);
      await page.screenshot({ path: nome('2-comodo') });
      await page.click('#lado-0'); await pausa(page);
      await page.fill('#medida-valor', '342'); await pausa(page, 150);
      await page.screenshot({ path: nome('3-medida') });
      await page.click('#btn-medida-cancelar'); await pausa(page, 150);
      await page.click('#btn-comodo-obs'); await pausa(page);
      await page.fill('#obs-nova-texto', 'Tomada atrás do sofá: conferir a altura antes de comprar o rack.');
      await page.click('#btn-obs-adicionar');
      await page.fill('#obs-nova-texto', 'Pintar esta parede de cinza claro');
      await page.click('#btn-obs-adicionar'); await pausa(page, 200);
      await page.locator('#obs-lista .nota-apagar').first().click(); await pausa(page, 200);
      await page.screenshot({ path: nome('4-obs') });
      await page.locator('#obs-lista .nota-manter').first().click();
      await page.click('#btn-obs-fechar'); await pausa(page, 200);
      await page.click('#modo-medidas'); await pausa(page, 500);
      await page.screenshot({ path: nome('5-medidas') });
      await page.click('#modo-paredes'); await pausa(page);
      await tocar(page, await centroDe(page, sala), celular); await pausa(page);
      if (await page.isVisible('#parede-escolha')) { await page.locator('#parede-lados .ficha').first().click(); await pausa(page, 200); }
      if (await page.isVisible('#btn-parede-mais5')) { await page.click('#btn-parede-mais5'); await pausa(page, 250); }
      await page.screenshot({ path: nome('6-parede') });
      await page.click('#btn-observacoes'); await pausa(page);
      await page.screenshot({ path: nome('7-lista') });
      await page.click('#btn-lista-fechar');
      await page.click('#aba-3d'); await pausa(page, 1500);
      await page.screenshot({ path: nome('8-3d') });
      const larg = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      ok(larg <= 0, (celular ? 'celular' : 'pc') + ' ' + tema + ': sem rolagem horizontal', 'sobra=' + larg);
      ok(erros.length === 0, (celular ? 'celular' : 'pc') + ' ' + tema + ': sem erros no console', erros.slice(0, 4).join(' | '));
      await page.context().close();
    }
  } finally { await browser.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

/* Captura da folha do cômodo com medida confirmada, desatualizada e lado inclinado — agente C. */
const { chromium, servidor, pagina, centroDe, tocar, SAIDA } = require('./comum');
const path = require('path');
(async () => {
  const srv = await servidor();
  const browser = await chromium.launch();
  try {
    for (const tema of ['light', 'dark']) {
      const { page, erros } = await pagina(browser, { tema, celular: true, sem3d: true });
      await page.click('#btn-dica-fechar');
      await tocar(page, await centroDe(page, 'quarto2'), true);
      await page.waitForTimeout(300);
      await page.click('#lado-1'); await page.fill('#medida-valor', '3,46'); await page.click('#btn-medida-salvar');
      await page.waitForTimeout(200);
      await page.click('#lado-0'); await page.fill('#medida-valor', '2,80'); await page.click('#btn-medida-salvar');
      await page.waitForTimeout(200);
      // mexe numa parede para desmentir uma medida confirmada
      await page.click('#modo-paredes'); await page.waitForTimeout(300);
      if (await page.isVisible('#parede-escolha')) await page.click('#parede-lado-2');
      await page.waitForTimeout(200);
      if (await page.isVisible('#btn-parede-mais5')) await page.click('#btn-parede-mais5');
      await page.waitForTimeout(2600);
      await page.click('#modo-ver'); await page.waitForTimeout(400);
      const cab = await page.locator('#folha-comodo .folha-cab').boundingBox();
      await page.screenshot({ path: path.join(SAIDA, 'conf-cel-' + tema + '.png') });
      await page.click('#btn-observacoes'); await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SAIDA, 'lista-vazia-cel-' + tema + '.png') });
      console.log(tema, 'erros:', erros.length, erros.slice(0, 2).join(' | '));
      await page.context().close();
    }
  } finally { await browser.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

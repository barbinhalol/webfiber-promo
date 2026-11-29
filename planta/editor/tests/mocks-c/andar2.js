/* Capturas do 2º andar (cores de madeira, água, pedra) e do modo somente leitura — agente C. */
const { chromium, servidor, pagina, centroDe, tocar, SAIDA } = require('./comum');
const path = require('path');
(async () => {
  const srv = await servidor();
  const browser = await chromium.launch();
  try {
    for (const tema of ['light', 'dark']) {
      const { page } = await pagina(browser, { tema, sem3d: true });
      await page.click('#btn-dica-fechar');
      await page.click('#aba-a2');
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(SAIDA, 'a2-pc-' + tema + '.png') });
      await page.context().close();
      const m = await pagina(browser, { tema, celular: true, sem3d: true, db: { podeEscrever: false } });
      await m.page.click('#btn-dica-fechar');
      await tocar(m.page, await centroDe(m.page, 'sala'), true);
      await m.page.waitForTimeout(400);
      await m.page.click('#btn-comodo-obs');
      await m.page.waitForTimeout(400);
      await m.page.screenshot({ path: path.join(SAIDA, 'leitura-cel-' + tema + '.png') });
      await m.page.context().close();
    }
  } finally { await browser.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

const { chromium, servidor, pagina, SAIDA } = require('./comum');
const path = require('path');
(async () => {
  const srv = await servidor();
  const browser = await chromium.launch();
  try {
    const { page, erros } = await pagina(browser, { celular: false });
    await page.click('#btn-dica-fechar');
    await page.click('#aba-3d');
    const t0 = Date.now();
    for (let k = 0; k < 6; k++) {
      const a = Date.now();
      const q = await page.evaluate(() => new Promise((ok) => { const t = performance.now(); requestAnimationFrame(() => requestAnimationFrame(() => ok(Math.round(performance.now() - t)))); }));
      console.log('t=' + ((Date.now() - t0) / 1000).toFixed(1) + 's: 2 quadros em', q, 'ms; ida e volta', Date.now() - a, 'ms');
      await page.waitForTimeout(1500);
    }
    const a = Date.now();
    await page.click('#aba-croqui', { timeout: 120000 });
    console.log('clique em Croqui levou', Date.now() - a, 'ms; croqui visível:', await page.isVisible('#barra-baixo'), '| erros:', erros.length, erros.slice(0, 2).join(' | '));
  } finally { await browser.close(); srv.kill(); }
})().catch((e) => { console.error(String(e).slice(0, 400)); process.exit(1); });

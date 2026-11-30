// investiga a espera do clique em "Croqui" durante a montagem do 3D na página de verdade (mesmo roteiro do tests/mocks-c/tresd-pc.js, que só é lido)
const { chromium, servidor, pagina } = require('../mocks-c/comum');
(async () => {
  const srv = await servidor(); const browser = await chromium.launch();
  try {
    const { page, erros } = await pagina(browser, { celular: false });
    await page.click('#btn-dica-fechar');
    await page.evaluate(() => { window.__esp = []; let t = performance.now(); setInterval(() => { const n = performance.now(); if (n - t > 120) window.__esp.push([Math.round(n - t), (() => { try { const e = window.Planta.tresd.depurar.estado(); return window.Planta.tresd.depurar.interno.S3.fase + ' pronto=' + e.pronto + ' t=' + Math.round(n); } catch (x) { return '?'; } })()]); t = n; }, 10); });
    const t0 = Date.now(); await page.click('#aba-3d');
    await page.waitForTimeout(+process.argv[2] || 9000);
    const a = Date.now(); await page.click('#aba-croqui', { timeout: 120000 });
    console.log('clique em Croqui levou', Date.now() - a, 'ms, aos', ((a - t0) / 1000).toFixed(1), 's');
    console.log('esperas > 120 ms:', JSON.stringify(await page.evaluate(() => window.__esp)));
    console.log('estado:', JSON.stringify(await page.evaluate(() => { const e = window.Planta.tresd.depurar.estado(); return { pronto: e.pronto, erro: e.erro, fatias: e.fatias, calibre: e.calibre }; })), 'erros', erros.length);
  } finally { await browser.close(); srv.kill(); }
})().catch(e => { console.error(String(e.stack || e).slice(0, 500)); process.exit(1); });

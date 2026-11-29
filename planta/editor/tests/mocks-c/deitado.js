/* Celular deitado (820×400 e 667×375): layout de painel ao lado, sem transbordar — agente C. */
const { chromium, servidor, pagina, centroDe, tocar, ok, SAIDA } = require('./comum');
const path = require('path');
(async () => {
  const srv = await servidor();
  const browser = await chromium.launch();
  try {
    for (const [w, h] of [[820, 400], [667, 375]]) {
      const { page, erros } = await pagina(browser, { celular: true, largura: w, altura: h, sem3d: true });
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SAIDA, 'deitado-' + w + '-1.png') });
      await page.click('#btn-dica-fechar');
      await tocar(page, await centroDe(page, 'sala'), true);
      await page.waitForTimeout(400);
      const m = await page.evaluate(() => {
        const de = document.documentElement, fora = [], pequenos = [];
        document.querySelectorAll('#barra-topo *, #barra-baixo *, #barra-andar *, #folha-comodo').forEach((el) => { const r = el.getBoundingClientRect(); if (r.width && (r.right > de.clientWidth + 0.5 || r.left < -0.5 || r.bottom > de.clientHeight + 0.5)) fora.push(el.id || String(el.className.baseVal || el.className) || el.tagName); });
        document.querySelectorAll('#app button').forEach((b) => { const r = b.getBoundingClientRect(); if (r.width && (r.width < 43.5 || r.height < 43.5)) pequenos.push((b.id || b.className) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
        const f = document.getElementById('folha-comodo').getBoundingClientRect(), p = document.getElementById('palco').getBoundingClientRect();
        return { sobra: de.scrollWidth - de.clientWidth, sobraV: de.scrollHeight - de.clientHeight, fora, pequenos, folhaAoLado: f.left > p.width * 0.4 && f.top < p.top + 20, palco: Math.round(p.height) };
      });
      ok(m.sobra <= 0 && m.sobraV <= 0 && m.fora.length === 0, w + '×' + h + ': nada transborda', JSON.stringify(m.fora.slice(0, 6)) + ' sobra=' + m.sobra + '/' + m.sobraV);
      ok(m.pequenos.length === 0, w + '×' + h + ': botões com pelo menos 44 px', m.pequenos.join(', '));
      ok(m.folhaAoLado, w + '×' + h + ': a folha vira painel ao lado (palco com ' + m.palco + ' px de altura)');
      await page.screenshot({ path: path.join(SAIDA, 'deitado-' + w + '-2.png') });
      await page.click('#lado-0');
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(SAIDA, 'deitado-' + w + '-3.png') });
      ok(erros.length === 0, w + '×' + h + ': sem erros', erros.join(' | '));
      await page.context().close();
    }
  } finally { await browser.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

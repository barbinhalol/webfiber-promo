/* Aba 3D com o js/tresd.js de verdade (se o navegador tiver WebGL) — agente C. */
const { chromium, servidor, pagina, ok, SAIDA } = require('./comum');
const path = require('path');
(async () => {
  const srv = await servidor();
  const browser = await chromium.launch();
  try {
    for (const celular of [true, false]) {
      const { page, erros } = await pagina(browser, { celular });
      await page.click('#btn-dica-fechar');
      const tem = await page.evaluate(() => ({ three: typeof window.THREE, tresd: !!(window.Planta.tresd && window.Planta.tresd.abrir) }));
      await page.click('#aba-3d');
      await page.waitForTimeout(6000);
      const st = await page.evaluate(() => { const v = document.getElementById('vista3d'), c = v.querySelector('canvas'); return { canvas: !!c, filhos: v.children.length, texto: (v.innerText || '').replace(/\s+/g, ' ').slice(0, 160), croqui: document.getElementById('painel-croqui').hidden, alt: Math.round(v.getBoundingClientRect().height) }; });
      console.log((celular ? 'celular' : 'pc'), JSON.stringify(tem), JSON.stringify(st));
      await page.screenshot({ path: path.join(SAIDA, '3d-real-' + (celular ? 'cel' : 'pc') + '.png') });
      await page.click('#aba-croqui');
      await page.waitForTimeout(400);
      ok(await page.isVisible('#planta') && await page.isVisible('#barra-baixo'), (celular ? 'celular' : 'pc') + ': volta ao croqui depois do 3D');
      const larg = await page.evaluate(() => document.querySelector('#planta polygon[data-regiao]') ? document.querySelector('#planta polygon[data-regiao]').getBoundingClientRect().width : 0);
      ok(larg > 10, 'a planta continua desenhada ao voltar', 'largura de um cômodo: ' + Math.round(larg) + ' px');
      await page.screenshot({ path: path.join(SAIDA, '3d-real-volta-' + (celular ? 'cel' : 'pc') + '.png') });
      ok(erros.length === 0, 'sem erros no console', erros.slice(0, 3).join(' | '));
      await page.context().close();
    }
  } finally { await browser.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

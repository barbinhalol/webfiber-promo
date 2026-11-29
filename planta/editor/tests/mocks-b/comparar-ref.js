/* Confere a GEOMETRIA contra os croquis de ref/: desenha cada andar na mesma escala e posição do PNG de referência
   (100 px por metro) e salva em saida/cmp-<andar>.png; o comparar-ref.py mede a coincidência das paredes.
   Uso: node comparar-ref.js [mock|real] */
const { chromium } = require('playwright');
const path = require('path');
const fonte = process.argv[2] || 'real';
const refs = [
  { andar: 'a1', XMIN: -3.9, XMAX: 10.2, YMIN: -1.3, YMAX: 9.25 },
  { andar: 'a2', XMIN: -4.75, XMAX: 9.7, YMIN: -1.5, YMAX: 8.2 }
];
(async () => {
  const b = await chromium.launch();
  for (const r of refs) {
    const W = Math.floor((r.XMAX - r.XMIN) * 100 + 80), H = 110 + Math.floor((r.YMAX - r.YMIN) * 100) + 400;
    const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await p.goto('file://' + path.join(__dirname, 'teste.html') + `?dados=${fonte}&modelo=${fonte}&barra=0&andar=${r.andar}`);
    await p.waitForFunction('window.PRONTO === true');
    await p.evaluate(([x, y]) => { vista.centrar(x, y, 100); }, [r.XMIN + (W / 2 - 40) / 100, r.YMAX - (H / 2 - 110) / 100]);
    await p.waitForTimeout(100);
    await p.screenshot({ path: path.join(__dirname, 'saida', `cmp-${r.andar}.png`) });
    console.log(r.andar, W, H, await p.evaluate(() => vista.escala()));
    await p.close();
  }
  await b.close();
})();

// node svg2png.js entrada.svg saida.png  (usa o Chromium do Playwright)
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const svg = fs.readFileSync(process.argv[2], 'utf8'); const m = svg.match(/width="([\d.]+)" height="([\d.]+)"/);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: Math.ceil(+m[1]), height: Math.ceil(+m[2]) }, deviceScaleFactor: 1 });
  await p.setContent('<body style="margin:0">' + svg + '</body>'); await p.screenshot({ path: process.argv[3] }); await b.close();
})();

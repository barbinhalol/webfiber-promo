// mostra a luz do dia em planta (campo) de cada andar como imagem e alguns valores. uso: node campo.js
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 400, height: 300 } });
  p.on('pageerror', e => console.log('PAGEERROR', String(e.stack || e).slice(0, 600)));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html', { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  const r = await p.evaluate(() => {
    const S = window.Planta.tresd.depurar.interno.S3, c = S.casa.campo, W = c.W, H = c.H, cv = document.createElement('canvas'); cv.width = W * 2; cv.height = H * 2; const g = cv.getContext('2d'), im = g.createImageData(W * 2, H * 2);
    for (let q = 0; q < 2; q++) for (let k = 0; k < W * 2 * H; k++) { const o = k * 4, d = (k + q * W * 2 * H) * 4; const v = q ? [c.dados[o + 1], c.dados[o + 1], c.dados[o + 1]] : [c.dados[o], c.dados[o], c.dados[o]]; im.data[d] = v[0]; im.data[d + 1] = v[1]; im.data[d + 2] = v[2]; im.data[d + 3] = 255; }
    g.putImageData(im, 0, 0);
    const pts = { sala_porta: [0, 2.2, 6.6], sala_meio: [0, 1.2, 4.0], sala_fundo: [0, 1.0, 1.6], hall: [0, -0.6, 0.3], cozinha: [0, -1.9, 2.5], servico: [0, -2.6, 6.0], banho_social: [0, 3.9, 1.6], lavabo: [0, 0.6, 0.2], suite: [0, 4.5, 5.6], quarto2: [0, 6.3, 2.3], sala_sup: [1, 1.4, 2.9], hall_sup: [1, -1.15, 0.6], banho_sup: [1, -2.7, 0.7], quarto_sup: [1, -2.1, 3.0], terraco: [1, 4, 5] }, out = {};
    Object.keys(pts).forEach(k => { const a = c.amostra(pts[k][0], pts[k][1], pts[k][2]); out[k] = a.dia.toFixed(2) + '/' + a.noite.toFixed(2); });
    out.LUZDIA = S.casa.an.map(A => A.comodos.map(c => c.id + '=' + c.luzDia.toFixed(2) + (c.luzDia < 0.3 ? '*' : '')).join(' ')).join(' | ');
    return { url: cv.toDataURL('image/png'), out, W, H };
  });
  fs.writeFileSync(path.join(__dirname, 'saida', 'campo.png'), Buffer.from(r.url.split(',')[1], 'base64'));
  console.log('dia/noite por ponto:', JSON.stringify(r.out)); console.log('campo', r.W, 'x', r.H, '-> saida/campo.png (em cima: luz do dia dos 2 andares; embaixo: luz rebatida das luminárias)');
  await b.close(); srv.close();
})();

// sonda: lista que malhas (materiais) têm triângulos dentro de uma caixa em coordenadas de planta
// uso: node sonda.js x0 y0 z0 x1 y1 z1
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const cx = process.argv.slice(2, 8).map(Number);
const raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 300, height: 200 } });
  p.on('pageerror', e => console.log('PAGEERROR', String(e.stack || e).slice(0, 800)));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?' + (process.argv[8] || ''), { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  const r = await p.evaluate(c => {
    const S = window.Planta.tresd.depurar.interno.S3, out = {};
    S.casa.grupo.children.forEach(m => {
      const P = m.geometry.attributes.position, I = m.geometry.index; let n = 0, bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (let i = 0; i < I.count; i += 3) {
        let dentro = true; const tri = [];
        for (let k = 0; k < 3; k++) { const j = I.getX(i + k), x = P.getX(j), z = P.getY(j), y = -P.getZ(j); tri.push([x, y, z]); if (x < c[0] || x > c[3] || y < c[1] || y > c[4] || z < c[2] || z > c[5]) dentro = false; }
        if (dentro) { n++; tri.forEach(t => { for (let q = 0; q < 3; q++) { bb[q] = Math.min(bb[q], t[q]); bb[q + 3] = Math.max(bb[q + 3], t[q]); } }); }
      }
      if (n) out[m.name] = { tri: n, caixa: bb.map(v => +v.toFixed(2)) };
    });
    return out;
  }, cx);
  console.log(JSON.stringify(r, null, 1));
  await b.close(); srv.close();
})();

// raio: de um ponto de planta (x y z) na direção de outro ponto; mostra os primeiros objetos atingidos
// uso: node raio.js "x,y,z>x,y,z" ["x,y,z>x,y,z" ...] [-- parametros]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const raios = process.argv.slice(2).filter(a => a.includes('>')).map(a => a.split('>').map(s => s.split(',').map(Number)));
const raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 300, height: 200 } });
  p.on('pageerror', e => console.log('PAGEERROR', String(e.stack || e).slice(0, 800)));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html', { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  const r = await p.evaluate(raios => {
    const S = window.Planta.tresd.depurar.interno.S3, T = window.THREE, rc = new T.Raycaster();
    return raios.map(r => {
      const o = new T.Vector3(r[0][0], r[0][2], -r[0][1]), d = new T.Vector3(r[1][0], r[1][2], -r[1][1]).sub(o).normalize(); rc.set(o, d); rc.layers.enableAll();
      return rc.intersectObjects(S.casa.grupo.children, false).slice(0, 4).map(h => h.object.name + ' d=' + h.distance.toFixed(2) + ' em (' + h.point.x.toFixed(2) + ',' + (-h.point.z).toFixed(2) + ',' + h.point.y.toFixed(2) + ') n=(' + h.face.normal.x.toFixed(1) + ',' + (-h.face.normal.z).toFixed(1) + ',' + h.face.normal.y.toFixed(1) + ')').join(' | ');
    });
  }, raios);
  r.forEach((l, i) => console.log(process.argv.slice(2).filter(a => a.includes('>'))[i], '->', l));
  await b.close(); srv.close();
})();

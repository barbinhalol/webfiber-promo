// ver: imprime dados do estado montado (itens, luminárias, hall da escada). uso: node ver.js [parametros da URL]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 300, height: 200 } });
  p.on('pageerror', e => console.log('PAGEERROR', String(e.stack || e).slice(0, 800)));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 300)); });
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?' + (process.argv[2] || ''), { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  const r = await p.evaluate(() => {
    const S = window.Planta.tresd.depurar.interno.S3, c = S.casa, e = c.esc;
    return { itens: c.itens.map(i => [i.k, i.r, i.x, i.y, i.g, i.w, i.d].join(' ')), lampadas: c.lampadas.length, lamp: c.lampadas.map(l => l.tipo + (l.spot ? '*' : '') + '@' + l.reg + ' ' + l.x.toFixed(2) + ';' + l.y.toFixed(2) + ';' + l.z.toFixed(2)),
      hall: e && e.hall ? { s0: e.hall.s0, s1: e.hall.s1, D: e.hall.D, z: e.hall.z, centro: e.hall.centro } : null, baixo: e && e.baixo, mobilia: c.mobilia.filter(m => !m.posto).map(m => m.item + '@' + m.regiao) };
  });
  console.log(JSON.stringify(r, null, 1));
  await b.close(); srv.close();
})();

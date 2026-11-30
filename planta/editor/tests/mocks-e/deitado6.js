// celular deitado (844 × 390): a folha do móvel com as amostras de cor continua alcançável (rola) e não cobre a tela. uso: node deitado6.js
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true }); const erros = [];
  p.on('pageerror', e => erros.push(String(e.stack || e).slice(0, 400))); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') erros.push(m.text().slice(0, 200)); });
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?fechado=1'); await p.evaluate(() => { try { sessionStorage.removeItem('decoTeste'); } catch (e) {} });
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html', { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  await p.evaluate(() => { const D = window.Planta.tresd.depurar; D.qualidade('media', true); D.colocar(0, 1.6, 3.6, 62, -14); const s = D.estado().moveis.find(i => i.k === 'sofa3'); D.pegar(s.id); });
  await p.click('[data-corpeca="verde"]'); await p.waitForTimeout(2500);
  const m = await p.evaluate(() => { const f = document.getElementById('p3d-folha'), r = f.getBoundingClientRect(), a = [...document.querySelectorAll('[data-corpeca]')].map(e => { const q = e.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height), q.top >= r.top - 1 && q.bottom <= r.bottom + 1]; }); return { folha: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], rola: f.scrollHeight > f.clientHeight + 2, amostras: a, cor: window.Planta.tresd.depurar.estado().moveis.find(i => i.k === 'sofa3').c }; });
  console.log(JSON.stringify(m)); console.log('erros:', erros.join(' | ') || 'nenhum');
  await p.screenshot({ path: path.join(__dirname, 'saida', 'e6-deitado-folha-cor-844.png'), timeout: 300000 });
  await b.close(); srv.close();
})().catch(e => { console.error('ERRO', String(e.stack || e).slice(0, 800)); process.exit(1); });

// teste de fumaça: abre a página de teste sem GPU, espera ficar pronto, mostra erros e tira uma captura
// uso: node fumaca.js [largura altura] [parametros da URL]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const W = +process.argv[2] || 1280, H = +process.argv[3] || 800, extra = process.argv[4] || '';
const raiz = path.resolve(__dirname, '..', '..');
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const porta = srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: W < 600 });
  const logs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 700)); });
  p.on('pageerror', e => logs.push('PAGEERROR: ' + String(e.stack || e).slice(0, 1200)));
  const t0 = Date.now();
  await p.goto('http://127.0.0.1:' + porta + '/tests/mocks-e/teste.html?' + extra, { waitUntil: 'load' });
  try { await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 180000 }); } catch (e) { logs.push('ESPERA: ' + e.message.split('\n')[0]); }
  console.log('pronto em', Date.now() - t0, 'ms');
  try { await p.evaluate(() => window.Planta.tresd.depurar.qualidade(new URLSearchParams(location.search).get('q') || 'media', true)); await p.waitForFunction(() => window.Planta.tresd.depurar.estado().refinado, null, { timeout: 400000, polling: 500 }); } catch (e) { logs.push('REFINO: ' + e.message.split('\n')[0]); }
  console.log(JSON.stringify(await p.evaluate(() => { const e = window.Planta.tresd.depurar.estado(); delete e.lampadas; return e; })));
  await p.screenshot({ path: path.join(__dirname, 'saida', 'fumaca.png'), timeout: 240000 });
  console.log('erros:', [...new Set(logs)].slice(0, 25).join('\n') || 'nenhum');
  await b.close(); srv.close();
})();

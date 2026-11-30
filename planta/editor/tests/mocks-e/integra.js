// integração: abre o index.html de verdade (com os arquivos dos outros agentes), entra na aba Croqui 3D, anda, volta ao Croqui.
// three.js da CDN e Google Fonts são atendidos aqui mesmo (nada sai para a rede). uso: node integra.js [largura altura]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const W = +process.argv[2] || 400, H = +process.argv[3] || 820;
const raiz = path.resolve(__dirname, '..', '..');
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((rq, rs) => { let u = decodeURIComponent(rq.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(raiz, u); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: W < 600 });
  const erros = [], fora = [];
  p.on('console', m => { if (m.type() === 'error') erros.push(m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('PAGEERROR ' + String(e.stack || e).slice(0, 500)));
  await p.route('**/*', rota => { const u = rota.request().url();
    if (u.startsWith('http://127.0.0.1')) return rota.continue();
    if (/cdn\.jsdelivr\.net\/npm\/three@0\.147\.0\/build\/three\.min\.js/.test(u)) return rota.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, 'vendor', 'three.min.js')) });
    if (/fonts\.(googleapis|gstatic)\.com/.test(u)) return rota.fulfill({ status: 200, contentType: 'text/css', body: '' });
    fora.push(u); return rota.abort(); });
  await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html?aba=croqui', { waitUntil: 'load' });
  await p.waitForTimeout(1500);
  const dica = await p.$('#btn-dica-fechar'); if (dica && await dica.isVisible()) await dica.click();
  const t0 = Date.now(); await p.click('#aba-3d');
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  const e = await p.evaluate(() => { const e = window.Planta.tresd.depurar.estado(), c = document.getElementById('vista3d').getBoundingClientRect(), t = document.getElementById('p3d-tela').getBoundingClientRect(); return { pronto: e.pronto, erro: e.erro, pos: e.pos, grau: e.grau, cont: [c.left, c.top, c.width, c.height].map(Math.round), tela: [t.width, t.height].map(Math.round), fora: ['p3d-subir', 'p3d-comodos', 'p3d-dia', 'p3d-qualidade', 'p3d-manche', 'p3d-mapa'].filter(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.left < c.left || r.top < c.top || r.right > c.right || r.bottom > c.bottom; }) }; });
  console.log('aba 3D pronta em', Date.now() - t0, 'ms', JSON.stringify(e));
  await p.evaluate(() => window.Planta.tresd.depurar.qualidade('alta', true));
  await p.waitForFunction(() => window.Planta.tresd.depurar.estado().refinado, null, { timeout: 600000, polling: 500 });
  await p.screenshot({ path: path.join(__dirname, 'saida', 'integra-3d-' + W + '.png'), timeout: 300000 });
  await p.evaluate(() => window.Planta.tresd.depurar.qualidade('auto', false));
  const a = Date.now(); await p.click('#aba-croqui', { timeout: 120000 }); const tv = Date.now() - a;
  const v = await p.evaluate(() => ({ ativo: window.Planta.tresd.depurar.estado().ativo, croqui: !document.getElementById('painel-croqui').hidden, tresd: document.getElementById('vista3d').hidden }));
  console.log('voltar ao Croqui levou', tv, 'ms', JSON.stringify(v));
  await p.click('#aba-3d'); await p.waitForTimeout(1200);
  const r = await p.evaluate(() => { const e = window.Planta.tresd.depurar.estado(); return { ativo: e.ativo, pronto: e.pronto, pos: e.pos && e.pos.regiao }; });
  console.log('de novo no 3D:', JSON.stringify(r));
  console.log('pedidos para fora barrados:', fora.join(', ') || 'nenhum'); console.log('erros:', erros.join('\n') || 'nenhum');
  await b.close(); srv.close();
})();

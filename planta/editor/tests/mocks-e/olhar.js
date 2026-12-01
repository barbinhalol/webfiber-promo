// olhadas rápidas (sem esperar o refino). uso: node olhar.js "andar,x,y,rumo,incl;andar,x,y,rumo,incl;…" [larg alt] [nome] [noite]; "c,x,y,z,alvoX,alvoY,alvoZ" = câmera solta
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const raiz = path.resolve(__dirname, '..', '..'), V = (process.argv[2] || '0,1.5,3,90,-10').split(';').map(s => s.split(',').map(v => v === 'c' ? 'c' : Number(v))), W = +process.argv[3] || 640, H = +process.argv[4] || 480;
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, hasTouch: true }); p.on('pageerror', e => console.log('PAGEERROR', String(e.stack || e).slice(0, 500)));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html', { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  await p.evaluate(n => { window.Planta.tresd.depurar.qualidade('media', true); const d = document.querySelector('.p3d-dica'); if (d) d.hidden = true; if (n) window.Planta.tresd.depurar.noite(true); }, process.argv[6] === 'noite'); const NOME = process.argv[5] || 'olhar';
  for (let k = 0; k < V.length; k++) { await p.evaluate(v => v[0] === 'c' ? window.Planta.tresd.depurar.camera(v[1], v[2], v[3], v[4], v[5], v[6]) : window.Planta.tresd.depurar.colocar(v[0], v[1], v[2], v[3], v[4]), V[k]); await p.waitForTimeout(2600); await p.screenshot({ path: path.join(__dirname, 'saida', NOME + '-' + k + '.png'), timeout: 120000 }); }
  console.log(JSON.stringify(await p.evaluate(() => { const e = window.Planta.tresd.depurar.estado(); return { erro: e.erro, lamp: window.Planta.tresd.depurar.interno.S3.casa.lampadas.length, mob: window.Planta.tresd.depurar.interno.S3.casa.mobilia.filter(m => !m.posto).map(m => m.item + '@' + m.regiao) }; })));
  await b.close(); srv.close();
})().catch(e => { console.error('ERRO', String(e.stack || e).slice(0, 800)); process.exit(1); });

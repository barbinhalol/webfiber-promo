// mede se a página continua respondendo com o 3D aberto num aparelho fraco (Chromium sem GPU):
// tempo de clique num botão de fora do 3D, tempo de volta do fechar(), custo de quadro. uso: node resposta.js [largura altura] [arquivo tresd alternativo]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const W = +process.argv[2] || 1280, H = +process.argv[3] || 800, ALT = process.argv[4];
const raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { let u = decodeURIComponent(rq.url.split('?')[0]); if (ALT && u === '/js/tresd.js') u = '/tests/mocks-e/' + ALT; const f = path.join(raiz, u); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: W < 600 });
  const erros = []; p.on('pageerror', e => erros.push(String(e.stack || e).slice(0, 600)));
  const t0 = Date.now();
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html', { waitUntil: 'load' });
  // enquanto monta: a página responde?
  const lat = () => p.evaluate(() => new Promise(r => { const t = performance.now(); setTimeout(() => r(Math.round(performance.now() - t)), 0); }));
  const montando = []; let pronto = false;
  while (!pronto && Date.now() - t0 < 240000) { const a = Date.now(); const l = await lat(); montando.push(Math.max(l, Date.now() - a)); pronto = await p.evaluate(() => { const e = window.Planta.tresd.depurar.estado(); return !!(e.pronto || e.erro); }); }
  console.log('montagem:', Date.now() - t0, 'ms; pior espera da página durante a montagem:', Math.max(...montando), 'ms;', montando.length, 'medidas');
  await p.waitForTimeout(1500);
  const cl = [];
  for (let i = 0; i < 5; i++) { const a = Date.now(); await p.click('#bt-fora', { timeout: 120000 }); cl.push(Date.now() - a); await p.waitForTimeout(300); }
  console.log('clique fora do 3D (parado, refinando):', cl.join(', '), 'ms');
  // andando (tecla W segurada)
  await p.evaluate(() => window.Planta.tresd.depurar.colocar(0, 1.0, 3.0, 90));
  await p.click('#p3d-tela', { position: { x: W / 2, y: H / 2 }, timeout: 120000 }); await p.keyboard.down('KeyW');
  const cm = []; for (let i = 0; i < 5; i++) { const a = Date.now(); await p.click('#bt-fora', { timeout: 120000 }); cm.push(Date.now() - a); await p.waitForTimeout(200); }
  const e1 = await p.evaluate(() => window.Planta.tresd.depurar.estado());
  await p.keyboard.up('KeyW');
  console.log('clique fora do 3D (andando):', cm.join(', '), 'ms');
  console.log('quadro:', JSON.stringify({ nivel: e1.nivel, grau: e1.grau, ms: e1.ms && +e1.ms.toFixed(0), custo: e1.custo, tela: e1.tela, quadros: e1.quadros, fatias: e1.fatias, calibre: e1.calibre, pos: e1.pos && [+e1.pos.x.toFixed(2), +e1.pos.y.toFixed(2)] }));
  const a = Date.now(); await p.evaluate(() => window.Planta.tresd.fechar()); const tf = Date.now() - a; const l2 = await lat();
  console.log('fechar(): voltou em', tf, 'ms; página respondeu em', l2, 'ms depois');
  const a2 = Date.now(); await p.click('#bt-fora', { timeout: 120000 }); console.log('clique depois de fechar:', Date.now() - a2, 'ms');
  console.log('erros:', erros.join('\n') || 'nenhum');
  await b.close(); srv.close();
})();

// perfil sem GPU: custo de um quadro (ms, medido pela cerca de sincronismo) em várias configurações. uso: node perfil.js [largura altura]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const W = +process.argv[2] || 1280, H = +process.argv[3] || 800;
const raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('PAGEERROR', String(e.stack || e).slice(0, 600)));
  const t0 = Date.now();
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html', { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  const e0 = await p.evaluate(() => window.Planta.tresd.depurar.estado());
  console.log('montagem', Date.now() - t0, 'ms', JSON.stringify(e0.fatias), 'calibre', e0.calibre, 'grau', e0.grau);
  const mede = async (nome, prep) => {
    await p.evaluate(prep);
    const r = await p.evaluate(() => new Promise(res => { const S = window.Planta.tresd.depurar.interno.S3, M = S.motor, c = []; let q = M.quadros; const id = setInterval(() => { M.sujar(); if (M.quadros !== q) { q = M.quadros; if (M.custo) c.push(Math.round(M.custo)); } if (c.length >= 7) { clearInterval(id); res(c.slice(2)); } }, 10); }));
    console.log(nome.padEnd(34), r.join(' '), ' média', Math.round(r.reduce((a, b) => a + b, 0) / r.length));
  };
  const S = 'window.Planta.tresd.depurar.interno.S3';
  await p.evaluate(() => { const S = window.Planta.tresd.depurar.interno.S3; S.motor.teto = S.motor.grau; window.Planta.tresd.depurar.colocar(0, 1.2, 3.0, 90); });
  await mede('sala, grau do aparelho', () => {});
  await mede('sem entorno', () => { window.Planta.tresd.depurar.interno.S3.motor.entorno.grupo.visible = false; });
  await mede('sem entorno, sem casa (só céu)', () => { window.Planta.tresd.depurar.interno.S3.casa.grupo.visible = false; });
  await mede('casa sem sombra', () => { const S = window.Planta.tresd.depurar.interno.S3; S.casa.grupo.visible = true; S.motor.sol.castShadow = false; });
  await mede('casa sem luminárias', () => { const S = window.Planta.tresd.depurar.interno.S3; S.motor.sol.castShadow = true; });
  await mede('tudo, terraço', () => { const S = window.Planta.tresd.depurar.interno.S3; S.motor.entorno.grupo.visible = true; window.Planta.tresd.depurar.colocar(1, 4.1, 5.2, -52); });
  await b.close(); srv.close();
})();

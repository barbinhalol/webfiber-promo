// repete o esforço do teste de vazamento várias vezes: se as contagens estabilizam, é envio tardio para a placa, não vazamento. uso: node vaza.js [larg alt]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const raiz = path.resolve(__dirname, '..', '..'); const W = +process.argv[2] || 400, H = +process.argv[3] || 820;
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, hasTouch: true });
  p.on('pageerror', e => console.log('PAGEERROR', String(e.stack || e).slice(0, 400)));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?real=1', { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  await p.evaluate(() => window.Planta.tresd.depurar.qualidade('baixa', true));
  const assenta = () => p.waitForFunction(() => window.Planta.tresd.depurar.estado().refinado, null, { timeout: 180000, polling: 300 });
  const conta = async () => { await p.evaluate(() => window.Planta.tresd.depurar.colocar(0, 1.0, 3.0, 90, -20)); await assenta(); return p.evaluate(() => { const D = window.Planta.tresd.depurar, S = D.interno.S3, m = D.subirTudo(), nomes = {}; S.motor.renderer.info.memory; return [m.geometries, m.textures, S.itens.length, S.casa.grupo.children.length, Object.keys(S.motor.extras).filter(k => S.motor.extras[k]).length]; }); };
  const esforco = () => p.evaluate(() => { const T = window.Planta.tresd, Dp = T.depurar, S = Dp.interno.S3; let k; Dp.colocar(0, 1.0, 3.0, 90, -20);
    for (k = 0; k < 30; k++) { Dp.acao('modo', 'pintar'); S.pint = { g: k % S.casa.grupos.length, todo: k % 5 === 0 }; Dp.acao('pintar-cor', ['grafite', 'azul', 'areia', ''][k % 4]); Dp.acao('modo', null); }
    for (k = 0; k < 20; k++) { Dp.acao('modo', 'moveis'); Dp.acao('movel-por', ['mesa_centro', 'poltrona', 'estante', 'cadeira'][k % 4]); Dp.acao('movel-girar'); Dp.acao('movel-modelo'); if (k % 2) Dp.acao('movel-remover'); Dp.acao('modo', null); }
    Dp.acao('modo', 'moveis'); Dp.acao('movel-originais'); Dp.acao('modo', null); window.estado.deco = null; T.atualizar(window.estado); });
  console.log('início', JSON.stringify(await conta()));
  for (let k = 1; k <= 4; k++) { await esforco(); console.log('depois de', k, JSON.stringify(await conta())); }
  await b.close(); srv.close();
})();

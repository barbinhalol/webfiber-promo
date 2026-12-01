// capturas da etapa 4, parte 1 (base 3: plantas oficiais). uso: node capturas7.js <larg> <alt> <qualidade> [só: lista de números]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const [W, H, Q] = [+process.argv[2] || 400, +process.argv[3] || 820, process.argv[4] || 'alta'], SO = process.argv[5] ? process.argv[5].split(',') : null, raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
/* [nome, andar, x, y, rumo, inclinação]  ou  [nome, 'c', x, y, z, alvoX, alvoY, alvoZ, [andar, x, y] = onde a pessoa fica, para o nome do cômodo sair certo] (câmera solta). No celular (tela em pé) algumas vistas recuam um pouco. */
const cel = W < 600;
const CENAS = [
  ['01-sala-para-a-escada', 0, 1.55, cel ? 4.6 : 4.1, 264, cel ? -2 : -4],
  ['02-recanto-da-entrada', 0, -0.03, cel ? 2.9 : 2.6, 270, cel ? 6 : 4],
  ['02b-porta-do-lavabo', 0, -0.3, 0.1, 0, cel ? 2 : 0],
  ['03a-lavabo-para-a-escada', 0, 1.36, -0.03, 118, cel ? 10 : 6],
  ['03b-banheiro-para-a-escada', 0, 3.55, 0.05, 152, cel ? 6 : 2],
  ['04a-circulacao-para-o-norte', 0, 3.44, 1.25, 90, 0],
  ['04b-circulacao-para-o-sul', 0, 3.44, 2.65, 262, 0],
  ['05-no-meio-do-2o-lance', 'c', 1.5, 0.98, 3.38, 0.0, 0.98, 3.75, [1, 1.0, 0.98]],
  ['06-chegada-ao-2o-andar', 'c', 1.05, 0.98, 4.22, -0.73, cel ? 2.0 : 2.5, 4.05, [1, 0.0, 0.98]],
  ['07-do-sofa-para-o-vao', 1, 2.35, 3.35, 232, cel ? -6 : -10],
  ['08-da-escada-para-o-sofa', 1, 2.7, 0.08, 127, cel ? -6 : -9],
  ['09-corredor-do-2o-andar', 1, 0.2, 0.14, 180, 0],
  ['10-terraco-deck-piscina', 1, 4.1, 4.7, 300, -8],
  ['11a-fachada-oeste', 'c', -8.5, 2.2, 3.4, -3, 2.4, 3.0, [1, 5.0, 5.0]],
  ['11b-fachada-nordeste', 'c', 14, 10.5, 5, 5, 3, 2.6, [1, 5.0, 5.0]],
  ['11c-fachada-sudoeste', 'c', -9, -5, 5.5, -2, 1, 2.6, [1, 5.0, 5.0]],
  ['12a-cozinha', 0, -1.45, 1.45, 96, cel ? -6 : -10],
  ['12b-area-de-servico', 0, -2.0, 4.3, 92, cel ? -4 : -8],
  ['13a-quarto-vovo-e-vovo', 0, 3.45, 3.3, 58, cel ? -2 : -5],
  ['13b-quarto-leticia', 0, 4.2, 0.6, 32, cel ? -2 : -5],
  ['13c-quarto-pai-e-mae', 1, -1.15, 1.75, 125, cel ? -2 : -5],
  ['13d-quarto-de-servico', 0, -0.95, 4.25, 78, cel ? -2 : -5]
];
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true }); const logs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 300)); }); p.on('pageerror', e => logs.push('PAGEERROR ' + String(e.stack || e).slice(0, 600)));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?fechado=1'); await p.evaluate(() => { try { sessionStorage.removeItem('decoTeste'); } catch (e) {} });
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?real=1', { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  await p.evaluate(q => { window.Planta.tresd.depurar.qualidade(q, true); const d = document.querySelector('.p3d-dica'); if (d) d.hidden = true; }, Q);
  for (const c of CENAS) {
    if (SO && SO.indexOf(c[0].split('-')[0]) < 0 && SO.indexOf(String(parseInt(c[0], 10))) < 0) continue;
    await p.evaluate(c => { const D = window.Planta.tresd.depurar; if (c[1] === 'c') { if (c[8]) D.colocar(c[8][0], c[8][1], c[8][2]); D.camera(c[2], c[3], c[4], c[5], c[6], c[7]); } else D.colocar(c[1], c[2], c[3], c[4], c[5]); }, c);
    await p.waitForTimeout(500);
    try { await p.waitForFunction(() => window.Planta.tresd.depurar.estado().refinado, null, { timeout: 600000, polling: 400 }); } catch (e) { logs.push(c[0] + ' sem refino'); }
    await p.screenshot({ path: path.join(__dirname, 'saida', 'e7-' + (cel ? 'cel-' : 'pc-') + c[0] + '-' + W + '.png'), timeout: 300000 }); console.log(c[0]);
  }
  console.log('erros:', [...new Set(logs)].slice(0, 12).join('\n') || 'nenhum');
  await b.close(); srv.close();
})().catch(e => { console.error('ERRO', String(e.stack || e).slice(0, 800)); process.exit(1); });

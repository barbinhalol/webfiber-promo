// capturas da etapa 4, parte 2 (quartos decorados, split, parede preta da escada). uso: node capturas8.js <larg> <alt> <qualidade> <dia|noite> [só: lista de números]
// três vistas por quarto, nos mesmos pontos de vista das imagens de referência, mais a sala de cima, a escada e o corredor. Saída: saida/e8-<cel|pc|deitado>-<nome>-<dia|noite>-<larg>.png
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const [W, H, Q, QUANDO] = [+process.argv[2] || 400, +process.argv[3] || 820, process.argv[4] || 'alta', process.argv[5] === 'noite' ? 'noite' : 'dia'], SO = process.argv[6] ? process.argv[6].split(',') : null, raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
/* [nome, andar, x, y, rumo, inclinação]  ou  [nome, 'c', x, y, z, alvoX, alvoY, alvoZ, [andar, x, y]] (câmera solta; o último diz onde a pessoa fica, para o nome do cômodo sair certo) */
const cel = W < 600, tipo = W > H && H < 500 ? 'deitado' : cel ? 'cel' : 'pc';
const CENAS = [
  ['01a-vovos-da-porta-de-correr', 0, 3.5, 6.55, -78, cel ? -6 : -9],
  ['01b-vovos-parede-da-tv', 'c', 5.45, 4.95, 1.45, 3.1, 4.95, 1.22, [0, 3.45, 5.0]],
  ['01c-vovos-da-porta', 0, 3.42, 3.25, 72, cel ? -4 : -7],
  ['02a-pais-da-porta-de-correr', 1, -1.25, 4.38, -101, cel ? -6 : -9],
  ['02b-pais-parede-da-tv', 'c', -2.95, 3.45, 4.2, -0.83, 3.45, 3.95, [1, -1.22, 3.4]],
  ['02c-pais-da-porta', 1, -1.22, 1.8, 118, cel ? -4 : -7],
  ['03a-leticia-da-porta-de-correr', 0, 6.7, 1.7, 180, cel ? -4 : -7],
  ['03b-leticia-da-porta', 0, 4.25, 2.35, -22, cel ? -8 : -11],
  ['03c-leticia-comoda-e-tv', 'c', 5.5, 0.72, 1.5, 5.45, 2.85, 1.15, [0, 5.5, 1.7]],
  ['04-sala-de-cima-sofa-e-split', 1, 2.55, 2.35, 152, cel ? -5 : -8],
  ['05-escada-parede-preta', 0, 1.6, 3.55, -90, cel ? 10 : 7],
  ['06-corredor-espelho-e-quadro-de-luz', 1, -0.15, 0.2, 180, 0],
  ['07-terraco-unidades-de-fora-dos-splits', 1, 0.2, 6.9, -78, cel ? -8 : -12],
  ['08-sala-mesinha-e-vao-da-circulacao', 0, 1.25, 3.5, -12, cel ? -8 : -12]
];
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true }); const logs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 300)); }); p.on('pageerror', e => logs.push('PAGEERROR ' + String(e.stack || e).slice(0, 600)));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?fechado=1'); await p.evaluate(() => { try { sessionStorage.removeItem('decoTeste'); } catch (e) {} });
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?real=1', { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  await p.evaluate(([q, n]) => { const D = window.Planta.tresd.depurar; D.qualidade(q, true); if (n) D.noite(true); const d = document.querySelector('.p3d-dica'); if (d) d.hidden = true; }, [Q, QUANDO === 'noite']);
  for (const c of CENAS) {
    if (SO && SO.indexOf(c[0].split('-')[0]) < 0 && SO.indexOf(String(parseInt(c[0], 10))) < 0) continue;
    await p.evaluate(c => { const D = window.Planta.tresd.depurar; if (c[1] === 'c') { if (c[8]) D.colocar(c[8][0], c[8][1], c[8][2]); D.camera(c[2], c[3], c[4], c[5], c[6], c[7]); } else D.colocar(c[1], c[2], c[3], c[4], c[5]); }, c);
    await p.waitForTimeout(500);
    try { await p.waitForFunction(() => window.Planta.tresd.depurar.estado().refinado, null, { timeout: 600000, polling: 400 }); } catch (e) { logs.push(c[0] + ' sem refino'); }
    await p.screenshot({ path: path.join(__dirname, 'saida', 'e8-' + tipo + '-' + c[0] + '-' + QUANDO + '-' + W + '.png'), timeout: 300000 }); console.log(c[0]);
  }
  console.log('erros:', [...new Set(logs)].slice(0, 12).join('\n') || 'nenhum');
  await b.close(); srv.close();
})().catch(e => { console.error('ERRO', String(e.stack || e).slice(0, 800)); process.exit(1); });

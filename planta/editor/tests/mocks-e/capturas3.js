// capturas do celular deitado e da tela cheia (Planta.tresd.foco). uso: node capturas3.js [qualidade]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const Q = process.argv[2] || 'media', raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }); const logs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 300)); }); p.on('pageerror', e => logs.push('PAGEERROR ' + String(e.stack || e).slice(0, 600)));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html', { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  await p.evaluate(q => window.Planta.tresd.depurar.qualidade(q, true), Q);
  const dep = (nome, ...a) => p.evaluate(([n, a]) => window.Planta.tresd.depurar[n](...a), [nome, a]);
  const foto = async nome => { await p.waitForTimeout(500); try { await p.waitForFunction(() => window.Planta.tresd.depurar.estado().refinado, null, { timeout: 600000, polling: 400 }); } catch (e) { logs.push(nome + ' sem refino'); } await p.screenshot({ path: path.join(__dirname, 'saida', 'e3-' + nome + '.png'), timeout: 300000 }); console.log(nome); };
  for (const [W, H] of [[844, 390], [640, 320]]) {
    await p.setViewportSize({ width: W, height: H }); await p.waitForTimeout(400);
    await dep('colocar', 0, 1.6, 4.9, -108, 2);
    await p.evaluate(() => window.Planta.tresd.depurar.interno.S3.ui.aviso('Arraste a tela para olhar · use o controle redondo para andar')); await foto('deitado-' + W + 'x' + H);
    await p.tap('#p3d-pintar'); const q = await dep('paraTela', 2.9, -0.25, 2.0); await p.touchscreen.tap(Math.min(q.x, 170), q.y); await p.tap('.p3d-cor[data-cor="grafite"]'); await foto('deitado-pintar-' + W + 'x' + H);
    await p.tap('#p3d-moveis'); await foto('deitado-moveis-' + W + 'x' + H);
    await p.evaluate(() => window.Planta.tresd.foco(true)); await foto('deitado-tela-cheia-' + W + 'x' + H);
    await p.evaluate(() => { window.Planta.tresd.foco(false); window.estado.deco = null; window.Planta.tresd.atualizar(window.estado); });
  }
  await p.setViewportSize({ width: 400, height: 820 }); await p.waitForTimeout(400); await dep('colocar', 0, 2.0, 5.2, -100, -2);
  await p.evaluate(() => window.Planta.tresd.foco(true)); await foto('em-pe-tela-cheia-400x820');
  await p.evaluate(() => window.Planta.tresd.foco(false)); await foto('em-pe-400x820');
  console.log('erros:', [...new Set(logs)].slice(0, 10).join('\n') || 'nenhum');
  await b.close(); srv.close();
})().catch(e => { console.error('ERRO', String(e.stack || e).slice(0, 800)); process.exit(1); });

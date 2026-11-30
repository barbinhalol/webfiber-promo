// capturas da etapa 3, parte A: arrastar com a marca e o rótulo, giro pela régua, Desfazer. uso: node capturas4.js <larg> <alt> <qualidade>
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const [W, H, Q] = [+process.argv[2] || 400, +process.argv[3] || 820, process.argv[4] || 'alta'], raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true }); const logs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 300)); }); p.on('pageerror', e => logs.push('PAGEERROR ' + String(e.stack || e).slice(0, 600)));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?fechado=1'); await p.evaluate(() => { try { sessionStorage.removeItem('decoTeste'); } catch (e) {} });
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html', { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  await p.evaluate(q => { window.Planta.tresd.depurar.qualidade(q, true); const d = document.querySelector('.p3d-dica'); if (d) d.hidden = true; }, Q);
  const dep = (nome, ...a) => p.evaluate(([n, a]) => window.Planta.tresd.depurar[n](...a), [nome, a]);
  const foto = async nome => { await p.waitForTimeout(500); try { await p.waitForFunction(() => window.Planta.tresd.depurar.estado().refinado, null, { timeout: 600000, polling: 400 }); } catch (e) { logs.push(nome + ' sem refino'); } await p.screenshot({ path: path.join(__dirname, 'saida', 'e4-' + (W < 600 ? 'cel-' : 'pc-') + nome + '-' + W + '.png'), timeout: 300000 }); console.log(nome); };
  await dep('colocar', 0, 0.9, 2.2, 90, W < 600 ? -30 : -24); await p.click('#p3d-moveis'); await p.click('[data-peca="poltrona"]');
  await p.evaluate(() => { const r = document.getElementById('p3d-giro'); r.value = '-130'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await foto('2-giro-pela-regua');
  let s = (await dep('estado')).moveis.find(i => i.sel), q = await dep('paraTela', s.x, s.y, 0.5), a = await dep('paraTela', s.x + 0.35, s.y + 0.3, 0.5);
  await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.move((q.x + a.x) / 2, (q.y + a.y) / 2, { steps: 3 }); await p.mouse.move(a.x, a.y, { steps: 3 });
  await foto('1-arrastando-com-marca'); await p.mouse.up();
  await p.click('#p3d-desfazer'); await foto('3-desfazer');
  await p.evaluate(() => { const D = window.Planta.tresd.depurar, S = D.interno.S3; S.sel = S.itens.find(i => i.k === 'poltrona'); D.acao('movel-levar'); }); await p.waitForTimeout(200);
  await p.evaluate(() => { const D = window.Planta.tresd.depurar, S = D.interno.S3; if (!S.sel) { D.acao('modo', 'moveis'); S.sel = S.itens.find(i => i.k === 'poltrona'); D.acao('movel-levar'); } });
  await foto('4-levar-para');
  console.log('erros:', [...new Set(logs)].slice(0, 10).join('\n') || 'nenhum');
  await b.close(); srv.close();
})().catch(e => { console.error('ERRO', String(e.stack || e).slice(0, 800)); process.exit(1); });

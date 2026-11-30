// capturas da etapa 2 (pintar, catálogo, móvel selecionado, reabrir do deco). uso: node capturas2.js <largura> <altura> <qualidade> [prefixo]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const [W, H, Q, PREF] = [+process.argv[2] || 400, +process.argv[3] || 820, process.argv[4] || 'alta', process.argv[5] || 'e2-'];
const raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: W < 600, isMobile: W < 600 }); const logs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 300)); }); p.on('pageerror', e => logs.push('PAGEERROR ' + String(e.stack || e).slice(0, 600)));
  const abre = async () => { await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html', { waitUntil: 'load' }); await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 }); await p.evaluate(q => { window.Planta.tresd.depurar.qualidade(q, true); const d = document.querySelector('.p3d-dica'); if (d) d.hidden = true; }, Q); };
  const dep = (nome, ...a) => p.evaluate(([n, a]) => window.Planta.tresd.depurar[n](...a), [nome, a]);
  const toque = async (x, y, z) => { const q = await dep('paraTela', x, y, z); if (W < 600) await p.touchscreen.tap(q.x, q.y); else await p.mouse.click(q.x, q.y); };
  const clique = s => W < 600 ? p.tap(s) : p.click(s);
  const foto = async nome => { const t0 = Date.now(); await p.waitForTimeout(500); try { await p.waitForFunction(() => window.Planta.tresd.depurar.estado().refinado, null, { timeout: 600000, polling: 400 }); } catch (e) { logs.push(nome + ' sem refino'); } await p.screenshot({ path: path.join(__dirname, 'saida', PREF + nome + '-' + W + '.png'), timeout: 300000 }); console.log(nome, ((Date.now() - t0) / 1000).toFixed(0) + 's'); };
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?fechado=1'); await p.evaluate(() => { try { sessionStorage.removeItem('decoTeste'); } catch (e) {} });
  await abre();
  /* 1. modo Pintar com a folha de cores: parede do fundo da escada e a do lado dela, grafite */
  await dep('colocar', 0, 2.0, 5.2, -100, W < 600 ? 14 : 4);
  await clique('#p3d-pintar'); await toque(1.9, -0.25, 2.35); await clique('.p3d-cor[data-cor="grafite"]');
  await toque(3.0, 1.9, 2.3); await clique('.p3d-cor[data-cor="grafite"]');
  await foto('1-pintar-paleta');
  await p.evaluate(() => window.Planta.tresd.depurar.acao('modo', null));
  await dep('colocar', 0, 2.0, 5.2, -100, -2); await foto('2-escada-grafite');
  /* 2. Quarto Letícia colorido e mobiliado */
  await dep('colocar', 0, 6.4, 2.2, 180, 12); await clique('#p3d-pintar'); await toque(4.6, 1.6, 2.25); await clique('#p3d-comodo-todo'); await clique('.p3d-cor[data-cor="ceu"]');
  await clique('#p3d-so-parede'); await clique('.p3d-cor[data-cor="azul"]'); await p.evaluate(() => window.Planta.tresd.depurar.acao('modo', null));
  await dep('colocar', 0, 7.2, 3.0, -160, -30); await p.evaluate(() => { const D = window.Planta.tresd.depurar; D.acao('modo', 'moveis'); D.acao('movel-por', 'cama_solteiro'); D.acao('modo', null); });
  await dep('colocar', 0, 5.6, 2.6, 135, -30); await p.evaluate(() => { const D = window.Planta.tresd.depurar; D.acao('modo', 'moveis'); D.acao('movel-por', 'guarda_roupa'); D.acao('modo', null); });
  await dep('colocar', 0, 7.5, 3.3, -168, -8); await foto('3-quarto-pintado');
  /* 3. catálogo aberto e móvel selecionado, na sala */
  await dep('colocar', 0, 0.9, 2.6, 80, W < 600 ? -8 : -16); await clique('#p3d-moveis'); await foto('4-catalogo');
  await clique('[data-peca="poltrona"]'); await foto('5-movel-selecionado');
  await clique('#p3d-pronto'); await p.evaluate(() => window.Planta.tresd.depurar.acao('modo', null));
  /* 4. terraço: espreguiçadeira e ombrelone; sala: mesa de jantar perto do hall */
  await dep('colocar', 1, 4.3, 5.9, -75, -25); await p.evaluate(() => { const D = window.Planta.tresd.depurar; D.acao('modo', 'moveis'); D.acao('movel-por', 'espreguicadeira'); D.acao('modo', null); });
  await dep('colocar', 1, 6.2, 4.6, 200, -25); await p.evaluate(() => { const D = window.Planta.tresd.depurar; D.acao('modo', 'moveis'); D.acao('movel-por', 'ombrelone'); D.acao('modo', null); });
  await dep('colocar', 1, 3.7, 6.5, -48, -12); await foto('6-terraco-moveis');
  await dep('colocar', 0, 1.6, 2.3, 180, -25); await p.evaluate(() => { const D = window.Planta.tresd.depurar; D.acao('modo', 'moveis'); D.acao('movel-por', 'mesa_jantar'); D.acao('modo', null); });
  await dep('colocar', 0, 2.4, 3.3, 205, -14); await foto('6b-sala-jantar');
  /* 5. reabrir a partir do deco salvo */
  const txt = await p.evaluate(() => { const t = JSON.stringify(window.estado.deco); sessionStorage.setItem('decoTeste', t); return t; });
  console.log('deco salvo:', txt.length, 'caracteres');
  await abre(); await dep('colocar', 0, 2.0, 5.2, -100, -2); await foto('7-reaberto-escada');
  await dep('colocar', 0, 7.5, 3.3, -168, -8); await foto('8-reaberto-quarto');
  console.log('erros:', [...new Set(logs)].slice(0, 10).join('\n') || 'nenhum');
  await b.close(); srv.close();
})().catch(e => { console.error('ERRO', String(e.stack || e).slice(0, 800)); process.exit(1); });

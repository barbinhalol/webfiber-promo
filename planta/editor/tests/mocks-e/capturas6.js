// capturas da etapa 3, parte B (2ª leva): peças novas (escritório, sala, enfeites, neon) e cor da peça. uso: node capturas6.js <larg> <alt> <qualidade> [só: lista de nomes]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const [W, H, Q] = [+process.argv[2] || 400, +process.argv[3] || 820, process.argv[4] || 'alta'], SO = process.argv[5] ? process.argv[5].split(',') : null, raiz = path.resolve(__dirname, '..', '..');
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
  const ac = (n, d) => p.evaluate(([n, d]) => window.Planta.tresd.depurar.acao(n, d), [n, d]);
  const poe = async (k, x, y, g) => { await p.evaluate(k => { const Dp = window.Planta.tresd.depurar; if (Dp.estado().modo !== 'moveis') Dp.acao('modo', 'moveis'); Dp.acao('movel-por', k); }, k); let r = null; if (g !== undefined) { await ac('movel-giro', g); await ac('movel-giro-fim'); } if (x !== undefined) r = await dep('moverSel', x, y); const e = (await dep('estado')).moveis.filter(i => i.k === k).pop(); if (!e || (r && !r.ok)) logs.push('NAO POS ' + k + ' ' + JSON.stringify(r)); return e; };
  const solta = () => ac('movel-soltar');
  const foto = async nome => { if (SO && SO.indexOf(nome.split('-')[0]) < 0) return; await p.waitForTimeout(500); try { await p.waitForFunction(() => window.Planta.tresd.depurar.estado().refinado, null, { timeout: 600000, polling: 400 }); } catch (e) { logs.push(nome + ' sem refino'); } await p.screenshot({ path: path.join(__dirname, 'saida', 'e6-' + (W < 600 ? 'cel-' : 'pc-') + nome + '-' + W + '.png'), timeout: 300000 }); console.log(nome); };
  const cel = W < 600;
  const sel = async (k, r) => { const it = (await dep('estado')).moveis.filter(i => i.k === k && (!r || i.r === r) && !i.oculto)[0]; await solta(); return it ? dep('pegar', it.id) : false; };
  // 0) as peças novas de perto, no meio da sala (depois saem)
  await dep('colocar', 0, 1.4, 2.4, 90, -16); const perto = [];
  for (const q of [['cadeira_gamer', 0.55, 3.95, 285], ['pufe', 1.2, 3.9, 270], ['espada', 1.75, 4.1, 270], ['caixa_som', 2.1, 3.8, 270], ['lanterna_decor', 2.4, 3.7, 270], ['luminaria_globo', 2.4, 4.15, 270], ['console_jogo', 1.7, 3.5, 270], ['colecao_livros', 1.15, 3.35, 270]]) { const e = await poe(q[0], q[1], q[2], q[3]); if (q[0] === 'pufe') await ac('movel-cor', 'azul'); await solta(); if (e) perto.push(e.id); }
  await ac('modo', null); await dep('colocar', 0, 1.45, 2.35, 90, cel ? -24 : -20); await foto('0-pecas-de-perto');
  for (const id of perto) { await dep('pegar', id); await ac('movel-remover'); } await solta();
  // 0b) madeira clara, média e escura, e laca preta (saem depois)
  if (!SO || SO.indexOf('10') >= 0) {
    const mad = []; await dep('colocar', 0, 1.4, 2.4, 90, -16);
    for (const q of [['mesa_centro', 0.62, 3.9, 'clara'], ['mesa_centro', 1.57, 3.9, 'media'], ['mesa_centro', 2.5, 3.85, 'escura'], ['criado_mudo', 1.0, 3.2, 'clara'], ['criado_mudo', 2.1, 3.2, 'preta']]) { const e = await poe(q[0], q[1], q[2], 270); if (q[3] === 'preta') await ac('movel-modelo'); await ac('movel-cor', q[3]); await solta(); if (e) mad.push(e.id); }
    console.log('madeiras:', (await dep('estado')).moveis.filter(i => mad.indexOf(i.id) >= 0).map(i => i.k + ' ' + i.x + ',' + i.y + ' m' + i.m + ' ' + i.c).join(' | '));
    await ac('modo', null); await dep('colocar', 0, 1.5, 2.1, 90, cel ? -26 : -22); await foto('10-madeiras-e-laca');
    for (const id of mad) { await dep('pegar', id); await ac('movel-remover'); } await solta();
  }
  // 1) quarto como escritório: escrivaninha com o computador, cadeira gamer, neon na parede, estante iluminada, pufe, tapete redondo e caixa de som
  await dep('colocar', 0, 6.2, 2.9, 270, -10);
  const mesa = await poe('escrivaninha', 6.0, 1.2, 90); await solta();
  await poe('pc_mesa', mesa.x, mesa.y); await solta();
  await poe('tapete_redondo', 6.2, 2.35); await solta();
  await poe('cadeira_gamer', 6.05, 1.95, 250); await ac('movel-cor', 'azul'); await solta();
  await poe('estante_iluminada', 7.25, 1.08, 90); await solta();
  await poe('pufe', 7.35, 2.5); await ac('movel-cor', 'terracota'); await solta();
  await poe('caixa_som', 5.2, 1.1, 90); await solta();
  await dep('colocar', 0, mesa.x, 2.7, 270, 10); await poe('neon_parede'); await ac('movel-cor', 'rosa'); await solta();
  console.log('quarto:', (await dep('estado')).moveis.filter(i => i.r === 'quarto2').map(i => i.k + ' ' + i.x + ',' + i.y + ',' + i.z + ' g' + i.g + (i.c ? ' ' + i.c : '') + (i.em ? ' em ' + i.em : '')).join(' | '));
  await ac('modo', null); await dep('colocar', 0, 5.0, 3.25, cel ? 300 : 312, cel ? -10 : -8); await foto('1-escritorio-dia');
  await dep('noite', true); await foto('2-escritorio-noite'); await dep('noite', false);
  { const n = (await dep('estado')).moveis.filter(i => i.k === 'neon_parede')[0]; if (n) { await dep('pegar', n.id); for (let k = 0; k < 5; k++) await ac('movel-modelo'); await ac('movel-cor', 'azul'); await solta(); await ac('modo', null); await dep('colocar', 0, 6.0, 2.9, 270, cel ? 14 : 8); await foto('9-neon-texto-azul'); } }
  // 2) sala: sofá azul, pufe, tapete redondo, espada-de-são-jorge, e enfeites em cima dos móveis
  await sel('sofa3', 'sala'); await ac('movel-cor', 'azul'); await solta();
  await sel('sofa2', 'sala'); await ac('movel-cor', 'verde'); await solta();
  const mc = await poe('mesa_centro', 1.4, 5.4); await ac('movel-cor', 'clara'); await solta();
  await poe('luminaria_globo', mc.x - 0.2, mc.y); await solta(); await poe('colecao_livros', mc.x + 0.2, mc.y); await solta();
  await poe('espada', 2.75, 6.9); await solta(); await poe('pufe', 1.9, 4.3); await ac('movel-cor', 'bege'); await solta();
  const pt = (await dep('estado')).moveis.filter(i => i.k === 'painel_tv')[0];
  await poe('console_jogo', pt.x, pt.y - 0.45); await solta(); await poe('lanterna_decor', pt.x, pt.y + 0.55); await solta();
  await poe('caixa_som', 0.35, 4.2); await solta();
  console.log('sala:', (await dep('estado')).moveis.filter(i => i.r === 'sala').map(i => i.k + ' ' + i.x + ',' + i.y + ',' + i.z + ' g' + i.g + (i.c ? ' ' + i.c : '') + (i.em ? ' em ' + i.em : '')).join(' | '));
  await ac('modo', null); await dep('colocar', 0, 1.3, 2.9, 78, cel ? -14 : -12); await foto('3-sala-cores');
  // 3) a folha com as amostras de cor
  await dep('colocar', 0, 1.6, 3.6, 62, cel ? -22 : -14); await sel('sofa3', 'sala'); await ac('movel-cor', 'terracota'); await foto('4-folha-cor-do-sofa');
  await solta(); await ac('modo', null);
  // 4) jiboia na prateleira de parede (os ramos pendem)
  await dep('colocar', 0, 1.6, 4.5, 0, 14); await poe('prateleira_parede'); const pr = (await dep('estado')).moveis.filter(i => i.k === 'prateleira_parede').pop(); await solta();
  if (pr) { await poe('jiboia', pr.x, pr.y - 0.2); await solta(); await poe('porta_retrato', pr.x, pr.y + 0.2); await solta(); }
  console.log('prateleira:', JSON.stringify(pr), JSON.stringify((await dep('estado')).moveis.filter(i => i.k === 'jiboia')));
  await ac('modo', null); await dep('colocar', 0, 1.5, 4.1, 16, cel ? -2 : -4); await foto('5-jiboia-na-prateleira');
  await p.click('#p3d-moveis'); await p.evaluate(() => window.Planta.tresd.depurar.acao('movel-cat', 'enfeite'));
  await p.waitForFunction(() => { const S = window.Planta.tresd.depurar.interno.S3; return !S.bomba && Object.keys(S.minis).length >= 44; }, null, { timeout: 240000, polling: 300 }).catch(() => logs.push('miniaturas incompletas'));
  await foto('6-catalogo-enfeites'); await p.evaluate(() => window.Planta.tresd.depurar.acao('movel-cat', 'quarto')); await p.waitForTimeout(300); await foto('7-catalogo-quarto');
  await p.evaluate(() => window.Planta.tresd.depurar.acao('movel-cat', 'sala')); await p.waitForTimeout(300); await foto('11-catalogo-sala'); await p.evaluate(() => window.Planta.tresd.depurar.acao('movel-cat', 'parede')); await p.waitForTimeout(300); await foto('12-catalogo-parede');
  console.log('erros:', [...new Set(logs)].slice(0, 12).join('\n') || 'nenhum');
  await b.close(); srv.close();
})().catch(e => { console.error('ERRO', String(e.stack || e).slice(0, 800)); process.exit(1); });

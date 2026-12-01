// etapa 3, parte A: pegar com toque longo, marca e rótulo, giro livre, 1 cm, duplicar, desfazer, levar para outro cômodo, toque duplo. uso: node mover.test.js [larg alt]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const raiz = path.resolve(__dirname, '..', '..'); const W = +process.argv[2] || 400, H = +process.argv[3] || 820;
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
let falhas = 0; const ok = (c, n, x) => { if (!c) falhas++; console.log((c ? '  ok   ' : '  FALHA') + ' ' + n + (x !== undefined ? '  ' + JSON.stringify(x).slice(0, 380) : '')); };
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, hasTouch: true }); const erros = [];
  p.on('pageerror', e => erros.push(String(e.stack || e).slice(0, 600))); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?real=1', { waitUntil: 'load' });
  await p.evaluate(() => { try { sessionStorage.removeItem('decoTeste'); } catch (e) {} });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  const D = (fn, a) => p.evaluate(fn, a);
  const dep = (nome, ...a) => p.evaluate(([n, a]) => window.Planta.tresd.depurar[n](...a), [nome, a]);
  const mv = async () => (await dep('estado')).moveis, sel = async () => (await mv()).find(i => i.sel);
  const nDeco = () => D(() => window.eventos.filter(e => e.tipo === 'deco').length);
  const rot = () => D(() => { const r = document.querySelector('.p3d-rotulo'); return r && !r.hidden ? r.textContent : null; });
  const pitch = H < 700 ? -32 : -20;

  console.log('— toque duplo no chão');
  let q, e; await dep('colocar', 0, 1.4, 2.0, 90, pitch); q = await dep('paraTela', 1.4, 3.3, 0.02);   // base 3: chão livre da sala entre o aparador (sul) e o painel de TV (norte)
  await p.mouse.click(q.x, q.y, { delay: 30 }); await p.waitForTimeout(90); await p.mouse.click(q.x, q.y, { delay: 30 });
  e = await dep('estado'); if (!e.destino) console.log('    (depuração)', JSON.stringify(await D(q => { const S = window.Planta.tresd.depurar.interno.S3, r = S.ui.tela.getBoundingClientRect(); return [S.modo, !!S.sel, S.ui.gesto.duplo((q.x - r.left) / r.width * 2 - 1, -((q.y - r.top) / r.height * 2 - 1)), S.passeio.destino]; }, q))); ok(e.destino && Math.abs(e.destino[0] - 1.4) < 0.2 && Math.abs(e.destino[1] - 3.3) < 0.25 && e.modo === null, 'toque duplo no chão marca o destino', e.destino);
  const anda = () => D(() => { const P = window.Planta.tresd.depurar.interno.S3.passeio; for (let k = 0; k < 400 && P.destino; k++) P.quadro(1 / 30); return [+P.x.toFixed(2), +P.y.toFixed(2), !P.destino]; });
  let fim = await anda(); ok(fim[2] && Math.hypot(fim[0] - 1.4, fim[1] - 3.3) < 0.3, 'a pessoa anda até lá e para', fim);
  await D(() => { const P = window.Planta.tresd.depurar.interno.S3.passeio; P.destino = { x: 3.8, y: 4.6, parado: 0 }; }); fim = await anda();
  ok(fim[2] && fim[0] < 2.85, 'com parede no caminho, para na parede (não atravessa)', fim);
  await dep('colocar', 0, 1.4, 2.0, 90, pitch); await p.click('#p3d-pintar'); await p.mouse.click(q.x, q.y, { delay: 30 }); await p.waitForTimeout(90); await p.mouse.click(q.x, q.y, { delay: 30 });
  ok(!(await dep('estado')).destino, 'no modo Pintar o toque duplo não faz a pessoa andar'); await D(() => window.Planta.tresd.depurar.acao('modo', null));
  await dep('colocar', 0, 1.4, 2.0, 90, pitch); await D(q => { const Dp = window.Planta.tresd.depurar, S = Dp.interno.S3, r = S.ui.tela.getBoundingClientRect(); Dp.acao('modo', 'moveis'); S.sel = S.itens[0]; S.ui.gesto.duplo((q.x - r.left) / r.width * 2 - 1, -((q.y - r.top) / r.height * 2 - 1)); }, q);   // direto no gesto: com a folha aberta, o 2º toque cairia em cima do catálogo
  ok(!(await dep('estado')).destino, 'com móvel selecionado também não'); await D(() => window.Planta.tresd.depurar.acao('modo', null));
  console.log('— pegar com toque longo (' + W + ' × ' + H + ')');
  let sofa = (await mv()).find(i => i.k === 'sofa2' && i.r === 'sala'); const casaDoSofa = [sofa.x, sofa.y];
  await dep('pegar', sofa.id); await dep('moverSel', 1.3, 3.2); await D(() => window.Planta.tresd.depurar.acao('modo', null)); sofa = (await mv()).find(i => i.k === 'sofa2' && i.r === 'sala');   // base 3: encostado na parede da varanda ele não tem para onde ser arrastado
  await dep('colocar', 0, 1.4, 1.95, 93, -42);
  q = await dep('paraTela', sofa.x, sofa.y, 0.45); let y0 = (await dep('estado')).pos.yaw, n0 = await nDeco();
  await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.move(q.x + 70, q.y, { steps: 3 }); await p.mouse.up();
  e = await dep('estado'); let s2 = (await mv()).find(i => i.k === 'sofa2' && i.r === 'sala');
  ok(e.modo === null && s2.x === sofa.x && s2.y === sofa.y && Math.abs(e.pos.yaw - y0) > 0.05 && await nDeco() === n0, 'deslize rápido em cima de um móvel continua sendo olhar em volta (não pega)');
  await dep('colocar', 0, 1.4, 1.95, 93, -42); q = await dep('paraTela', sofa.x, sofa.y, 0.02);   // aperta e solta em pontos do chão: o móvel tem de andar o mesmo que o dedo
  await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.waitForTimeout(340);
  e = await dep('estado'); ok(e.modo === 'moveis' && ((await sel()) || {}).k === 'sofa2', 'toque longo (240 ms) pega o móvel: entra no modo Móveis com ele selecionado', e.modo);
  let alvo = await dep('paraTela', sofa.x - 0.5, sofa.y - 0.15, 0.02); await p.mouse.move((q.x + alvo.x) / 2, (q.y + alvo.y) / 2, { steps: 3 }); await p.mouse.move(alvo.x, alvo.y, { steps: 3 });
  const r1 = await rot(), meio = await nDeco(); await p.mouse.up(); s2 = await sel();
  ok(r1 === 'Sala' && meio === n0 && await nDeco() === n0 + 1 && Math.hypot(s2.x - sofa.x, s2.y - sofa.y) > 0.3 && await rot() === null, 'arrastando, o rótulo diz onde ele está ("Sala"); ao soltar, avisa o app uma vez e o rótulo some', { r1, de: [sofa.x, sofa.y], para: [s2.x, s2.y] });
  ok(Math.abs((s2.x - sofa.x) + 0.5) < 0.2 && Math.abs((s2.y - sofa.y) + 0.15) < 0.25, 'o móvel não pula para baixo do dedo: andou o mesmo que o dedo', [s2.x - sofa.x, s2.y - sofa.y]);
  await dep('colocar', 0, 2.3, 2.1, 148, -31); q = await dep('paraTela', s2.x, s2.y, 0.45);   // olhando mais para baixo: no celular o sofá, a 1,8 m, cairia atrás da folha
  await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.move(Math.max(4, q.x - (W > 600 ? 640 : 190)), q.y, { steps: 6 });
  const r2 = await rot(); await p.mouse.up();
  ok(/Encostou|porta|escada/.test(r2 || ''), 'móvel já selecionado: arrastar pega na hora; contra a parede o rótulo avisa', r2);

  console.log('— giro livre');
  await dep('moverSel', 1.3, 2.6); let g0 = (await sel()).g; n0 = await nDeco();
  await p.click('#p3d-girar'); if ((await sel()).g === g0) console.log('    (depuração)', JSON.stringify(await D(() => { const Dp = window.Planta.tresd.depurar, S = Dp.interno.S3, d = document.querySelector('.p3d-dica'); return [S.motivo, d.hidden ? '' : d.textContent, S.sel && [S.sel.k, S.sel.x, S.sel.y, S.sel.z, S.sel.pa], Dp.estado().moveis.filter(m => m.a === 0 && m.r === 'sala').map(m => [m.k, m.x, m.y, m.z])]; })).slice(0, 600));
  ok((await sel()).g === (g0 + 345) % 360 && await nDeco() === n0 + 1, 'botão ↻ gira 15°', [(await sel()).g, g0]);
  await p.click('#p3d-girar-e'); await p.click('#p3d-girar-e'); ok((await sel()).g === (g0 + 15) % 360, 'botão ↺ gira 15° para o outro lado');
  n0 = await nDeco(); await D(() => { const r = document.getElementById('p3d-giro'); r.value = '90'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  const rg = await D(() => { const r = document.getElementById('p3d-giro'); return [r.min, r.max, r.step, r.value, Math.round(r.getBoundingClientRect().height)]; });
  ok((await sel()).g === 90 && await nDeco() === n0 + 1 && rg[0] === '-180' && rg[1] === '180' && rg[2] === '5' && rg[4] >= 44, 'régua de -180° a 180°, de 5 em 5: põe em 90° e avisa o app ao soltar', rg);
  await dep('moverSel', casaDoSofa[0], casaDoSofa[1]); const gp = (await sel()).g, pp = [(await sel()).x, (await sel()).y];
  await D(() => window.Planta.tresd.depurar.acao('movel-giro', 135)); const dica = await D(() => { const d = document.querySelector('.p3d-dica'); return d.hidden ? '' : d.textContent; });
  ok((await sel()).g === gp && /espaço/.test(dica), 'sem espaço para girar (encostado no canto): aviso curto e o móvel não gira', { g: (await sel()).g, dica, pp });

  console.log('— ajuste fino de 1 cm');
  await dep('moverSel', 1.3, 2.6); await dep('colocar', 0, 1.5, 4.5, -90, pitch); let a0 = await sel(); n0 = await nDeco();
  await p.click('#p3d-seta-f'); let a1 = await sel(); ok(Math.abs(a1.y - a0.y + 0.01) < 0.0011 && Math.abs(a1.x - a0.x) < 0.0011 && await nDeco() === n0 + 1, '"Afastar" leva 1 cm para longe de quem olha (olhando para o sul: y diminui)', [a1.x - a0.x, a1.y - a0.y]);
  await p.click('#p3d-seta-d'); await p.click('#p3d-seta-t'); let a2 = await sel(); ok(Math.abs(a2.x - a0.x + 0.01) < 0.0011 && Math.abs(a2.y - a0.y) < 0.0011, '"Direita" (de quem olha para o sul: oeste) e "Aproximar": 1 cm cada', [a2.x - a0.x, a2.y - a0.y]);
  const set = await D(() => ['p3d-seta-e', 'p3d-seta-f', 'p3d-seta-t', 'p3d-seta-d', 'p3d-girar', 'p3d-girar-e', 'p3d-duplicar', 'p3d-levar', 'p3d-desfazer', 'p3d-refazer'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return [id, Math.round(r.width), Math.round(r.height), !!document.getElementById(id).getAttribute('aria-label') || document.getElementById(id).textContent.length > 2]; }));
  ok(set.every(s => s[1] >= 44 && s[2] >= 44 && s[3]), 'setas, giro, duplicar, levar e desfazer: alvos de 44 px com rótulo', set.filter(s => !(s[1] >= 44 && s[2] >= 44)));
  await dep('colocar', 0, 1.5, 5.3, 90, pitch); await dep('moverSel', casaDoSofa[0], casaDoSofa[1]); a0 = await sel();
  for (let k = 0; k < 3; k++) await p.click('#p3d-seta-f'); a1 = await sel();
  ok(Math.abs(a1.y - a0.y) < 0.0001, 'encostado na parede, "Afastar" não atravessa', [a0.y, a1.y]);

  console.log('— duplicar, desfazer e refazer');
  await dep('moverSel', 1.45, 2.4); let c0 = (await mv()).length; n0 = await nDeco();
  await p.click('#p3d-duplicar'); let lista = await mv(), cab = await dep('cabem');
  ok(lista.length === c0 + 1 && lista.filter(i => i.k === 'sofa2' && i.r === 'sala').length === 2 && (await sel()).k === 'sofa2' && cab.every(c => c[3]) && await nDeco() === n0 + 1, 'Duplicar põe outro igual ao lado, onde cabe, já selecionado', lista.filter(i => i.k === 'sofa2').map(i => [i.x, i.y]));
  let h = (await dep('estado')).desfaz; await p.click('#p3d-desfazer');
  ok((await mv()).length === c0 && await nDeco() === n0 + 2 && (await dep('estado')).desfaz[1] === 1 && h[0] > 0, 'Desfazer volta um passo (o duplicado some) e também avisa o app', (await dep('estado')).desfaz);
  await p.click('#p3d-refazer'); ok((await mv()).length === c0 + 1 && await nDeco() === n0 + 3, 'Refazer traz de volta');
  await D(() => { const Dp = window.Planta.tresd.depurar, S = Dp.interno.S3; Dp.acao('modo', 'pintar'); S.pint = { g: S.casa.grupos.findIndex(g => g.reg === 'sala' && g.andar === 0), todo: false }; Dp.acao('pintar-cor', 'azul'); });
  const pint = (await dep('paredes')).filter(g => g.cor === 'azul').length; await p.click('#p3d-desfazer');
  ok(pint === 1 && (await dep('paredes')).filter(g => g.cor).length === 0, 'Desfazer também desfaz pintura (botão na folha Pintar)');
  await D(() => { const Dp = window.Planta.tresd.depurar; for (let k = 0; k < 46; k++) Dp.acao('sofa'); Dp.acao('modo', null); });
  ok((await dep('estado')).desfaz[0] === 40, 'a pilha guarda até 40 estados', (await dep('estado')).desfaz);
  const antes = await D(() => JSON.stringify(window.estado.deco)); await D(() => window.Planta.tresd.atualizar(window.estado));
  ok((await dep('estado')).desfaz[0] === 40 && await D(a => JSON.stringify(window.estado.deco) === a, antes), 'atualizar com o mesmo deco não mexe na pilha');

  console.log('— levar para outro cômodo e atravessar a porta');
  await dep('colocar', 0, 1.0, 3.0, 90, pitch); await p.click('#p3d-moveis'); await p.click('[data-cat="quarto"]'); await p.click('[data-peca="cadeira"]');
  await p.click('#p3d-levar'); const lev = await D(() => [...document.querySelectorAll('[data-levar]')].map(b => b.getAttribute('data-levar')));
  ok(lev.includes('suite') && lev.includes('cozinha') && !lev.includes('sala'), '"Levar para…" lista os outros cômodos do andar', lev);
  await p.click('[data-levar="suite"]'); let cad = await sel(); e = await dep('estado');
  ok(cad && cad.k === 'cadeira' && cad.r === 'suite' && e.pos.regiao === 'suite' && (await dep('deco')).moveis.some(m => m.k === 'cadeira' && m.r === 'suite'), 'a cadeira foi para a suíte, a pessoa foi junto, e o deco guarda o cômodo novo', [cad && cad.r, e.pos.regiao]);
  await D(() => window.Planta.tresd.depurar.acao('movel-levar', 'sala')); await dep('moverSel', -0.1, 1.25); let r = await dep('moverSel', -1.25, 1.25);   // base 3: a porta da cozinha fica em x = -0,57, y de 0,78 a 1,68
  ok(r.ok && r.r === 'cozinha', 'arrastada pela porta da cozinha (80 cm), a cadeira muda de cômodo', r);
  await D(() => { const S = window.Planta.tresd.depurar.interno.S3; S.sel = S.itens.find(i => i.k === 'sofa3'); });
  r = await dep('moverSel', -1.25, 1.25); ok(!r.ok && r.motivo === 'passa', 'o sofá de 3 lugares não passa pela porta da cozinha: fica onde está', r);
  await D(() => window.Planta.tresd.depurar.acao('modo', null));

  await D(() => { const Dp = window.Planta.tresd.depurar; Dp.acao('modo', 'moveis'); Dp.acao('movel-originais'); Dp.acao('modo', null); });   // a cadeira ficou de propósito na entrada da cozinha: tira antes de conferir o caminho
  const alc = await dep('alcance'); ok(alc.every(a => a.falta.length === 0 && a.escada !== false), 'o caminho continua livre (cômodos, portas e escada)', alc.map(a => [a.andar, a.falta]));
  ok(erros.length === 0, 'nenhum erro nem aviso no console', erros.slice(0, 4));
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO CERTO');
  await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error('ERRO DO TESTE', String(e.stack || e).slice(0, 900)); process.exit(1); });

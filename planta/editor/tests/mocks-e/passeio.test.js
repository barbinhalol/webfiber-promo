// teste do passeio por script (Playwright, sem GPU): anda da entrada até a sala, sobe a escada, sai ao terraço,
// tenta atravessar paredes e guardas, sobe no deck, usa Subir/Descer, teclado, manche de toque, fechar/abrir e atualizar.
// uso: node passeio.test.js [real]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const REAL = process.argv[2] === 'real';
const raiz = path.resolve(__dirname, '..', '..');
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
let falhas = 0;
function ok(cond, nome, extra) { if (!cond) falhas++; console.log((cond ? '  ok   ' : '  FALHA') + ' ' + nome + (extra ? '  ' + JSON.stringify(extra) : '')); }
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 400, height: 820 }, deviceScaleFactor: 1, hasTouch: true });
  const logs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 500)); });
  p.on('pageerror', e => logs.push('PAGEERROR: ' + String(e.stack || e).slice(0, 1000)));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?' + (REAL ? 'real=1' : ''), { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  const D = (fn, arg) => p.evaluate(fn, arg);
  const ir = (x, y, s) => D(a => window.Planta.tresd.depurar.andarAte(a[0], a[1], a[2]), [x, y, s || 20]);
  let r, e = await D(() => window.Planta.tresd.depurar.estado());
  console.log('início', JSON.stringify(e.pos));
  ok(e.pos.andar === 0 && e.pos.regiao === 'sala' && e.pos.x > -0.52 && e.pos.x < 0.46 && e.pos.y < 1.45, 'começa no hall (base 3: o recanto da entrada, x de -0,52 a 0,45), a uns passos da porta de entrada', e.pos);
  const ev = await D(() => window.eventos.map(x => x.tipo)); ok(ev.includes('pronto') && ev.includes('comodo'), 'eventos pronto e comodo', ev.slice(0, 6));

  console.log('— da entrada até a sala');
  r = await ir(-0.1, 1.9); ok(r.chegou && !r.naParede, 'hall -> norte', r);
  r = await ir(1.4, 2.8); ok(r.chegou && r.regiao === 'sala' && !r.naParede, 'chega ao meio da sala', r);
  console.log('— parede não se atravessa');
  r = await ir(4.5, 5.6, 8); ok(!r.chegou && r.x < 2.86 && r.regiao === 'sala' && !r.naParede, 'sala -> suíte em linha reta: barra (no sofá, e atrás dele a parede)', r);
  r = await ir(1.4, 2.8);
  r = await ir(-2.2, 3.0, 8); ok(!r.chegou && r.x > -0.4 && !r.naParede, 'sala -> cozinha em linha reta: barra na parede (x = -0,52)', r);
  console.log('— portas: cozinha, suíte, quarto 2, lavabo, varanda');
  r = await ir(1.4, 2.8); r = await ir(-0.1, 1.25); r = await ir(-1.4, 1.25); ok(r.chegou && r.regiao === 'cozinha', 'entra na cozinha pela porta', r);
  r = await ir(-0.1, 1.25); r = await ir(1.4, 2.5); r = await ir(2.4, 2.4); r = await ir(3.44, 2.4); ok(r.chegou && r.regiao === 'circulacao', 'passa pelo vão sem folha para a circulação', r);
  r = await ir(3.44, 3.7); ok(r.chegou && r.regiao === 'suite', 'entra na suíte pela porta', r);
  r = await ir(3.44, 2.45); r = await ir(4.7, 2.45); ok(r.chegou && r.regiao === 'quarto2', 'entra no quarto 2 pela porta', r);
  r = await ir(6.3, 2.38); r = await ir(7.8, 2.38); ok(r.chegou && r.regiao === 'varanda', 'sai do quarto 2 para a varanda pela metade aberta da porta de correr', r);
  r = await ir(12, 2.38, 6); ok(!r.chegou && r.x < 8.85, 'guarda-corpo da varanda barra (x = 8,95)', r);
  r = await ir(7.8, 2.38); r = await ir(6.3, 2.38); r = await ir(6.3, 1.5); r = await ir(7.8, 1.5, 6); ok(!r.chegou && r.regiao === 'quarto2', 'a metade com vidro da porta de correr barra', r);
  await D(() => window.Planta.tresd.depurar.colocar(0, -0.1, 0.1));
  r = await ir(1.0, 0.1, 6); ok(r.chegou && r.regiao === 'lavabo', 'entra no lavabo pela porta do recanto da entrada', r);
  const sob = await D(() => { const E = window.Planta.tresd.depurar.interno.S3.casa.esc; return { lance: E.sob.lance.map(o => [o.reg.id, +o.kc0.toFixed(2), +o.kc1.toFixed(2), +o.kcAlto.toFixed(2), +E.forro(o.kcAlto).toFixed(2)]), leque: E.sob.leque && E.sob.leque.reg.id, cm: E.cm && E.cm.id }; });
  ok(sob.cm === 'sala' && sob.leque === 'banho_social' && sob.lance.length === 2 && sob.lance[0][0] === 'banho_social' && sob.lance[1][0] === 'lavabo' && sob.lance[1][3] > sob.lance[1][1] + 0.2 && sob.lance[1][3] < sob.lance[1][2] - 0.2 && sob.lance[1][4] >= 1.79,
    'a escada é da sala e passa por cima do banheiro (leque e começo do lance) e do lavabo; no lavabo só o trecho com menos de 1,8 m de altura é fechado', sob);
  r = await ir(1.35, 0.25, 5); r = await ir(1.45, 0.75, 5); ok(!r.chegou && r.y < 0.4 && !r.escada && r.z === 0, 'no lavabo não se entra debaixo do trecho baixo do lance', r);
  await D(() => window.Planta.tresd.depurar.colocar(0, 3.4, 0.3));
  r = await ir(2.6, 0.3, 5); r = await ir(2.6, 0.8, 5); ok(!r.chegou && r.y < 0.4 && r.regiao === 'banho_social' && !r.escada && r.z === 0, 'no banheiro, a parte debaixo do leque e do lance é fechada (não se entra na escada por baixo)', r);
  console.log('— escada: sobe andando');
  await D(() => window.Planta.tresd.depurar.colocar(0, 1.4, 2.8));
  r = await ir(2.6, 2.45); ok(r.chegou && r.z === 0 && !r.escada, 'pé da escada (o 1º degrau começa em y = 2,02)', r);
  r = await ir(2.6, 2.2); ok(r.chegou && r.z === 0 && !r.escada, 'chega até o 1º degrau', r);
  r = await ir(2.6, 1.6); ok(r.chegou && r.escada && r.z > 0.15 && r.z < 0.4 && r.salto < 1, 'no 1º lance (2 degraus), já subindo', r);
  r = await ir(2.6, 0.95); ok(r.chegou && r.escada && r.z > 0.5 && r.z < 1.11, 'no canto em leque (4 degraus)', r);
  r = await ir(1.0, 0.98); ok(r.chegou && r.escada && r.z > 1.8, 'no 2º lance (8 degraus), por cima do banheiro e do lavabo', r);
  r = await ir(-0.2, 0.98); ok(r.chegou && !r.escada && r.andar === 1 && Math.abs(r.z - 2.75) < 0.01 && r.salto < 1, 'chega ao 2º andar', r);
  r = await ir(1.2, 0.98, 5); ok(r.x < 0.6 || r.escada, 'do 2º andar só se entra no vão pela saída da escada', r);
  await D(() => window.Planta.tresd.depurar.colocar(1, 1.5, 0.15));
  r = await ir(1.5, 0.98, 5); ok(!r.chegou && r.y < 0.4 && r.andar === 1 && !r.escada, 'guarda-corpo do vão barra pelo corredor de trás', r);
  r = await ir(-0.3, 0.15); ok(r.chegou && r.regiao === 'sala_sup', 'o corredor de 79 cm atrás do vão é parte da sala e dá passagem', r);
  r = await ir(-1.2, 0.15); ok(r.chegou && r.regiao === 'hall_sup', 'e o vão sem folha leva ao corredor dos quartos', r);
  await D(() => window.Planta.tresd.depurar.colocar(1, 1.2, 2.2));
  r = await ir(1.2, 0.98, 5); ok(!r.chegou && r.y > 1.55 && r.andar === 1 && !r.escada, 'guarda-corpo do vão barra pelo lado da sala', r);
  console.log('— 2º andar: sala de cima -> terraço -> deck');
  const porta = await D(() => { const v = window.Planta.tresd.depurar.interno.S3.casa.an[1].vaos.find(v => v.id === 'c_sala_sup'); return { x: v.mx, y0: v.a[1] + (v.b[1] - v.a[1]) * (v.q0 + v.q1) / 2 / v.larg }; });
  r = await ir(1.5, porta.y0); r = await ir(2.5, porta.y0); r = await ir(4.0, porta.y0); ok(r.chegou && r.regiao === 'terraco' && !r.naParede, 'sai ao terraço pela porta de correr', r);
  r = await ir(12, porta.y0 + 2.5, 8); ok(!r.chegou && r.x < 8.75, 'mureta do terraço barra (borda leste em x = 8,85)', r);
  r = await ir(5.6, 3.6); r = await ir(5.6, 2.0, 5); ok(!r.chegou && r.h === 0, 'lateral do deck (0,90 m) não se sobe direto', r);
  r = await ir(7.4, 3.6); r = await ir(7.4, 2.08); ok(r.chegou && Math.abs(r.h - 0.9) < 0.01, 'sobe no deck pelos degraus', r);
  r = await ir(6.1, 1.0, 5); ok(!r.chegou && r.y > 1.8, 'a piscina barra', r);
  r = await ir(7.4, 3.6); ok(r.chegou && r.h === 0, 'desce do deck', r);
  console.log('— escada: desce andando e botões Subir/Descer');
  await D(() => window.Planta.tresd.depurar.colocar(1, -0.2, 0.98));
  r = await ir(1.0, 0.98); r = await ir(2.6, 0.95); r = await ir(2.6, 1.7); r = await ir(2.4, 3.3, 6);
  ok(r.andar === 0 && r.z === 0 && !r.escada && r.y > 2.4, 'desce andando pelo meio da escada e segue em frente: a mesinha desvia a pessoa, não trava', r);
  await D(() => window.Planta.tresd.depurar.colocar(0, 1.6, 1.75)); r = await ir(2.6, 1.75, 5); ok(!r.chegou && !r.escada && r.z === 0 && r.x < 2.08, 'de lado não se entra na escada (corrimão em x = 2,23)', r);
  const sobe = await D(() => { const S = window.Planta.tresd.depurar.interno.S3; window.Planta.tresd.depurar.acao('andar'); for (let i = 0; i < 400 && S.passeio.auto; i++) S.passeio.quadro(1 / 30); const P = S.passeio; return { andar: P.andar, z: P.z, escada: P.escada, x: P.x, y: P.y, livre: P.livreEm(P.andar, P.x, P.y) }; });
  ok(sobe.andar === 1 && sobe.z === 2.75 && !sobe.escada && sobe.livre, 'botão Subir leva ao 2º andar', sobe);
  const desce = await D(() => { const S = window.Planta.tresd.depurar.interno.S3; window.Planta.tresd.depurar.acao('andar'); for (let i = 0; i < 400 && S.passeio.auto; i++) S.passeio.quadro(1 / 30); const P = S.passeio; return { andar: P.andar, z: P.z, escada: P.escada, x: P.x, y: P.y, livre: P.livreEm(P.andar, P.x, P.y) }; });
  ok(desce.andar === 0 && desce.z === 0 && !desce.escada && desce.livre, 'botão Descer leva ao 1º andar', desce);
  console.log('— móveis e sofás: caminho livre');
  for (const modelo of [1, 2, 3, 0]) {
    await D(m => window.Planta.tresd.depurar.sofa(m), modelo);
    const al = await D(() => window.Planta.tresd.depurar.alcance());
    ok(al.every(a => !a.falta.length && a.escada !== false && !a.portas.length), 'sofá modelo ' + modelo + ': da entrada chega-se a todos os cômodos, à varanda, à escada e por todas as portas', al.map(a => ({ andar: a.andar, falta: a.falta, escada: a.escada, portas: a.portas })));
  }
  await D(() => window.Planta.tresd.depurar.sofa(1));
  const its = await D(() => window.Planta.tresd.depurar.estado().itens.map(i => i.k + '@' + i.r));
  ok(['sofa3@sala', 'sofa2@sala', 'painel_tv@sala', 'tapete@sala', 'mesinha@sala', 'aparador_cafe@sala', 'geladeira@cozinha', 'maquina@cozinha', 'sofa_fibra@varanda', 'sofa_chaise@sala_sup', 'tapete@sala_sup'].every(k => its.includes(k)), 'os móveis das fotos estão na lista de itens', its);
  await D(() => window.Planta.tresd.depurar.colocar(0, 1.5, 4.6, 0)); r = await ir(2.6, 4.6, 5); ok(!r.chegou && r.x < 1.95, 'o sofá barra a passagem', r);
  await D(() => window.Planta.tresd.depurar.sofa(0)); await D(() => window.Planta.tresd.depurar.colocar(0, 1.5, 4.6, 0)); r = await ir(2.6, 4.6, 5); ok(r.chegou, 'sem sofá, passa', r);
  /* a contagem é feita sempre no mesmo degrau de qualidade: o orçamento de quadro cria e solta alvos de desenho conforme o degrau, e isso
     fazia a contagem de texturas variar de 2 ou 3 de uma execução para outra (era a falha intermitente da etapa 1) */
  const conta = async () => D(() => { const Dp = window.Planta.tresd.depurar, S = Dp.interno.S3, ped = S.pedido, fo = S.forcar; Dp.qualidade('baixa', true); const m = Dp.subirTudo(), r = { geometrias: m.geometries, texturas: m.textures }; Dp.qualidade(ped, fo); return r; });
  for (let k = 1; k < 4; k++) { await D(m => window.Planta.tresd.depurar.sofa(m), k); await conta(); }       // aquece: cada modelo sobe os seus materiais uma vez
  await D(() => window.Planta.tresd.depurar.sofa(1)); const g0 = await conta();
  for (let k = 0; k < 24; k++) await D(m => window.Planta.tresd.depurar.sofa(m), k % 4);
  await D(() => window.Planta.tresd.depurar.sofa(1)); const g1 = await conta();
  ok(g1.geometrias === g0.geometrias && g1.texturas === g0.texturas, 'trocar de sofá 25 vezes não acumula geometria nem textura', { antes: g0, depois: g1 });
  await p.click('#p3d-moveis'); await p.click('#p3d-sofas'); let es = await D(() => ({ s: window.Planta.tresd.depurar.estado().sofa, t: document.getElementById('p3d-sofas').textContent, g: (() => { try { return localStorage.getItem('planta.tresd.sofa'); } catch (e) { return 'sem'; } })() }));
  ok(es.s === 2 && /bege/.test(es.t) && (es.g === '2' || es.g === 'sem'), 'botão Sofás (agora dentro da folha Móveis) troca o modelo (cinza → bege) e guarda a escolha no aparelho', es);
  await D(() => window.Planta.tresd.depurar.acao('modo', null));
  console.log('— lista de cômodos');
  const lista = await D(() => { const S = window.Planta.tresd.depurar.interno.S3, out = []; S.casa.an.forEach((A, i) => A.regioes.forEach(r => { const okk = S.passeio.irPara(i, r.id); out.push([r.id, okk && S.passeio.regiao === r.id && S.passeio.livreEm(i, S.passeio.x, S.passeio.y)]); })); return out; });
  ok(lista.every(x => x[1]), 'ir direto a cada cômodo e área cai dentro dele, em lugar livre', lista.filter(x => !x[1]));
  console.log('— entradas de verdade (teclado e manche)');
  await D(() => window.Planta.tresd.depurar.colocar(0, 1.5, 2.5, 90));
  await p.click('#p3d-tela', { position: { x: 200, y: 400 } });
  await p.keyboard.down('KeyW'); await p.waitForFunction(() => window.Planta.tresd.depurar.estado().pos.y > 2.7, null, { timeout: 120000 }).catch(() => {}); await p.keyboard.up('KeyW');
  e = await D(() => window.Planta.tresd.depurar.estado()); ok(e.pos.y > 2.7, 'tecla W anda para a frente', e.pos);
  await D(() => window.Planta.tresd.depurar.colocar(0, 1.5, 2.5, 90));
  const mb = await p.locator('#p3d-manche').boundingBox();
  ok(mb && mb.width >= 44 && mb.height >= 44 && mb.x >= 0 && mb.y + mb.height <= 820, 'manche dentro da tela, com 44 px ou mais', mb);
  await p.dispatchEvent('#p3d-manche', 'pointerdown', { pointerId: 7, pointerType: 'touch', clientX: mb.x + mb.width / 2, clientY: mb.y + mb.height / 2, bubbles: true });
  await p.dispatchEvent('#p3d-manche', 'pointermove', { pointerId: 7, pointerType: 'touch', clientX: mb.x + mb.width / 2, clientY: mb.y + 8, bubbles: true });
  await p.waitForFunction(() => window.Planta.tresd.depurar.estado().pos.y > 2.7, null, { timeout: 120000 }).catch(() => {});
  await p.dispatchEvent('#p3d-manche', 'pointerup', { pointerId: 7, pointerType: 'touch', clientX: mb.x + mb.width / 2, clientY: mb.y + 8, bubbles: true });
  e = await D(() => window.Planta.tresd.depurar.estado()); ok(e.pos.y > 2.7, 'manche anda para a frente', e.pos);
  const y0 = e.pos.yaw;
  await p.dispatchEvent('#p3d-tela', 'pointerdown', { pointerId: 9, pointerType: 'touch', clientX: 200, clientY: 300, bubbles: true });
  await p.dispatchEvent('#p3d-tela', 'pointermove', { pointerId: 9, pointerType: 'touch', clientX: 260, clientY: 300, bubbles: true });
  await p.dispatchEvent('#p3d-tela', 'pointerup', { pointerId: 9, pointerType: 'touch', clientX: 260, clientY: 300, bubbles: true });
  await p.waitForFunction(y => Math.abs(window.Planta.tresd.depurar.estado().pos.yaw - y) > 0.1, y0, { timeout: 120000 }).catch(() => {});
  e = await D(() => window.Planta.tresd.depurar.estado()); ok(Math.abs(e.pos.yaw - y0) > 0.1, 'arrastar a tela gira o olhar', { antes: y0, depois: e.pos.yaw });
  const bts = await D(() => ['p3d-subir', 'p3d-comodos', 'p3d-dia', 'p3d-pintar', 'p3d-moveis', 'p3d-qualidade'].map(id => { const r = document.getElementById(id).getBoundingClientRect(), c = document.getElementById('vista3d').getBoundingClientRect(); return { id, w: r.width, h: r.height, dentro: r.left >= c.left && r.right <= c.right && r.top >= c.top && r.bottom <= c.bottom }; }));
  ok(bts.every(x => x.w >= 44 && x.h >= 44 && x.dentro), 'botões com 44 px ou mais, dentro do contêiner', bts);
  await p.click('#p3d-comodos'); ok(await p.isVisible('#p3d-lista'), 'lista de cômodos abre');
  await p.click('#p3d-lista .p3d-item[data-id="suite"]'); e = await D(() => window.Planta.tresd.depurar.estado()); ok(e.pos.regiao === 'suite' && !(await p.isVisible('#p3d-lista')), 'toque na lista leva à suíte e fecha a lista', e.pos);
  await p.click('#p3d-dia'); e = await D(() => window.Planta.tresd.depurar.estado()); ok(e.noite === true, 'botão Noite');
  await p.click('#p3d-dia'); await p.click('#p3d-qualidade'); e = await D(() => window.Planta.tresd.depurar.estado()); ok(e.noite === false && e.pedido === 'alta', 'botão Dia e botão de qualidade', { pedido: e.pedido, nivel: e.nivel });
  console.log('— fechar / abrir repetidos e atualizar');
  for (let i = 0; i < 4; i++) {
    await D(() => window.Planta.tresd.fechar()); e = await D(() => window.Planta.tresd.depurar.estado()); if (e.ativo) ok(false, 'fechar pausa o desenho');
    await D(() => window.Planta.tresd.abrir(document.getElementById('vista3d'), window.estado, { andarId: 'a1' })); e = await D(() => window.Planta.tresd.depurar.estado()); if (!e.ativo) ok(false, 'abrir retoma');
  }
  ok(e.ativo && e.pronto && e.pos.regiao === 'suite', 'depois de 4 × fechar/abrir continua no mesmo lugar e desenhando', e.pos);
  const q1 = await D(() => { const n = window.Planta.tresd.depurar.estado().quadros; window.Planta.tresd.fechar(); return n; });
  await p.waitForTimeout(2500); const q2 = await D(() => window.Planta.tresd.depurar.estado().quadros); ok(q2 === q1, 'fechado, não desenha nenhum quadro', { q1, q2 });
  await D(() => window.Planta.tresd.abrir(document.getElementById('vista3d'), window.estado, { andarId: 'a2' })); e = await D(() => window.Planta.tresd.depurar.estado()); ok(e.pos.andar === 1, 'abrir pedindo o 2º andar leva para lá', e.pos);
  await D(() => window.Planta.tresd.depurar.colocar(0, 1.0, 3.5, 0));
  const estica = k => REAL ? D(k => {      // com o modelo de verdade: estica a parede da frente da sala (lado 3) de 3,00 para 3,50 m e volta, nos dois andares
    const M = window.Planta.modelo, est = window.estado, r = M.esticar(est, 'a1', 'sala', 3, k % 2 ? 2.22 : 2.72, { modo: 'empurrar', ambos: true });
    if (!r || !r.ok) throw new Error('modelo.esticar recusou: ' + JSON.stringify(r));
    window.Planta.tresd.atualizar(est);
  }, k).then(() => p.waitForFunction(() => !window.Planta.tresd.depurar.estado().atualizando, null, { timeout: 120000 })) : D(k => { const est = window.estado, d = k % 2 ? -0.5 : 0.5; est.andares.forEach(a => { const vis = new Set(); (function anda(o) { if (!o || typeof o !== 'object') return; if (Array.isArray(o.pts)) o.pts.forEach(q => { if (!vis.has(q) && q[0] >= 2.86 - (k % 2 ? -0.5 : 0)) { q[0] = Math.round((q[0] + d) * 1000) / 1000; vis.add(q); } }); Object.keys(o).forEach(c => { if (c !== 'pts') anda(o[c]); }); })(a); }); window.Planta.tresd.atualizar(est); }, k).then(() => p.waitForFunction(() => !window.Planta.tresd.depurar.estado().atualizando, null, { timeout: 120000 }));
  const memoria = conta;
  const assenta = () => p.waitForFunction(() => window.Planta.tresd.depurar.estado().refinado, null, { timeout: 240000, polling: 400 }).catch(() => {});   // imagem assentada: as texturas e os alvos que sobem só no 1º uso já subiram
  await estica(0); await estica(1); await estica(2); await assenta();
  const m0 = await memoria();
  for (let i = 3; i < 9; i++) await estica(i);
  await assenta(); e = await D(() => window.Planta.tresd.depurar.estado()); const m1 = await memoria();
  ok(e.pronto && !e.erro, 'atualizar 9 × com a parede 0,5 m mais longe / de volta, sem erro', { antes: m0, depois: m1 });
  ok(m1.geometrias <= m0.geometrias + 1 && m1.texturas <= m0.texturas, 'sem vazamento: 6 atualizações a mais não aumentam geometrias nem texturas', { antes: m0, depois: m1 });
  await D(() => window.Planta.tresd.depurar.sofa(0)); await D(() => window.Planta.tresd.depurar.colocar(0, 1.5, 4.6, 0));
  r = await ir(5.0, 4.6, 8); ok(!r.chegou && r.x > 3.2 && r.x < 3.4, 'a parede esticada está 0,5 m mais longe (barra em x ≈ 3,30)', r);
  const it2 = await D(() => window.Planta.tresd.depurar.estado().itens.filter(i => i.r === 'sala').map(i => [i.k, i.x, i.y]));
  ok(it2.some(i => i[0] === 'sofa3' && i[1] > 2.9), 'com a parede 0,5 m mais longe, o sofá de 3 lugares foi junto (encostado nela)', it2);
  await p.screenshot({ path: path.join(__dirname, 'saida', 'passeio-esticado.png'), timeout: 300000 }).catch(() => {});
  console.log('erros da página:', [...new Set(logs)].slice(0, 20).join('\n') || 'nenhum');
  ok(!logs.some(l => /PAGEERROR|error:/.test(l)), 'nenhum erro no console');
  console.log(falhas ? '\n' + falhas + ' FALHA(S)' : '\nTUDO CERTO');
  await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})();

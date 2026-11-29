/* Teste automatizado dos gestos e eventos de Planta.desenho.  Uso: node gestos.test.js [mock|real] [nenhum]
   (2º argumento "nenhum" = sem Planta.modelo: exercita a geometria de reserva do próprio desenho)
   Celular: 400×820 com toque (eventos de toque via CDP); mouse: duplo clique, roda. */
const { chromium } = require('playwright');
const path = require('path');
const fonte = process.argv[2] || 'mock';
const modelo = process.argv[3] || fonte;
const url = 'file://' + path.join(__dirname, 'teste.html') + `?dados=${fonte}&modelo=${modelo}&barra=0&andar=a1`;
let falhas = 0, feitos = 0;
function ok(cond, nome, extra) {
  feitos++;
  if (cond) { console.log('  ok   ' + nome); } else { falhas++; console.log('  FALHA ' + nome + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); }
}
const espera = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  p.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
  await p.goto(url);
  await p.waitForFunction('window.PRONTO === true');
  const cdp = await ctx.newCDPSession(p);
  const toque = (tipo, pontos) => cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: pontos.map((q, i) => ({ x: q[0], y: q[1], id: q[2] === undefined ? i : q[2], radiusX: 6, radiusY: 6, force: 0.5 })) });
  const tela = (x, y) => p.evaluate(([x, y]) => { const t = vista.paraTela(x, y); return [t.x, t.y]; }, [x, y]);
  const limpar = () => p.evaluate(() => { eventos.length = 0; });
  const evs = () => p.evaluate(() => eventos.map(e => ({ ev: e.ev, d: e.d })));
  const quadro = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const tocar = async (x, y, ms = 60) => { await toque('touchStart', [[x, y]]); await espera(ms); await toque('touchEnd', []); await quadro(); };
  const reset = async () => { await p.evaluate(() => { vista.modo('ver'); vista.selecionar(null); vista.selecionarLado(null); vista.enquadrar(); }); await limpar(); };

  console.log(`\n== ${fonte} / modelo ${modelo} ==`);
  console.log('preparo');
  ok(await p.evaluate(() => getComputedStyle(document.getElementById('planta')).touchAction) === 'none', 'touch-action: none no SVG');
  ok(await p.evaluate(() => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.querySelector('#planta .pl-mundo').dispatchEvent(e); return e.defaultPrevented; }), 'menu de contexto bloqueado');
  ok(await p.evaluate(() => !!(Planta.modelo ? true : true) && typeof vista.zoom === 'function' && typeof vista.destruir === 'function' && typeof vista.previa === 'function'), 'API: zoom, destruir, previa existem');
  const s0 = await p.evaluate(() => vista.escala());

  console.log('toque curto');
  let [x, y] = await tela(1.2, 5.5);                       // meio da sala
  await limpar(); await tocar(x, y);
  let e = await evs();
  ok(e.length === 1 && e[0].ev === 'toque' && e[0].d.regiaoId === 'sala' && e[0].d.i === null, 'toque no meio da sala -> {sala, i:null}', e);
  [x, y] = await tela(6.3, 3.65 - 0.1);                    // a 10 cm do lado de cima do quarto 2 (lado 1)
  await limpar(); await tocar(x, y);
  e = await evs();
  ok(e.length === 1 && e[0].ev === 'toque' && e[0].d.regiaoId === 'quarto2' && e[0].d.i === 1, 'toque a 10 cm de um lado -> i do lado', e);
  [x, y] = await tela(0.6, 0.2);                           // lavabo fica DENTRO do polígono da sala
  await limpar(); await tocar(x, y);
  e = await evs();
  ok(e.length === 1 && e[0].d.regiaoId === 'lavabo', 'cômodo interno (lavabo dentro da sala) ganha o toque', e);
  [x, y] = await tela(3.0, 7.9);
  await limpar(); await tocar(x, y);
  e = await evs();
  ok(e.length === 1 && e[0].d.regiaoId === 'varanda', 'toque em área externa (varanda)', e);
  await limpar(); await tocar(200, 60);
  e = await evs();
  ok(e.length === 1 && e[0].ev === 'toque' && e[0].d.regiaoId === null && e[0].d.i === null, 'toque fora da planta -> {null, null}', e);

  console.log('arraste com um dedo');
  [x, y] = await tela(1.2, 5.5);
  const antes = await tela(0, 0);
  await limpar();
  await toque('touchStart', [[x, y]]);
  for (let k = 1; k <= 8; k++) { await toque('touchMove', [[x + k * 10, y + k * 5]]); await espera(16); }
  await espera(700);                                        // parado no fim do arraste: não pode virar 'segurar'
  await toque('touchEnd', []); await quadro();
  const depois = await tela(0, 0);
  e = await evs();
  ok(e.length === 0, 'arraste não emite toque nem segurar', e);
  ok(depois[0] - antes[0] > 45 && depois[0] - antes[0] <= 80 && depois[1] - antes[1] > 20, 'a planta acompanhou o dedo', [depois[0] - antes[0], depois[1] - antes[1]]);
  ok(await p.evaluate(() => vista.escala()) === s0, 'arraste não muda o zoom');

  console.log('segurar');
  await reset();
  [x, y] = await tela(4.3, 5.5);                            // suíte
  await toque('touchStart', [[x, y]]);
  await espera(300);
  const anel = await p.evaluate(() => { const a = document.querySelector('#planta .pl-anel'); if (!a) return null; const r = a.getBoundingClientRect(); return { vis: a.style.display !== 'none', cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width }; });
  ok(anel && anel.vis && Math.abs(anel.cx - x) < 3 && Math.abs(anel.cy - y) < 3 && anel.w >= 60, 'anel de progresso visível sob o dedo aos 300 ms', anel);
  e = await evs();
  ok(e.length === 0, 'aos 300 ms ainda não disparou');
  await espera(300);
  e = await evs();
  ok(e.length === 1 && e[0].ev === 'segurar' && e[0].d.regiaoId === 'suite' && Math.abs(e[0].d.x - 4.3) < 0.05 && Math.abs(e[0].d.y - 5.5) < 0.05 && Math.abs(e[0].d.clientX - x) < 1 && Math.abs(e[0].d.clientY - y) < 1,
    'segurar 600 ms -> {suite, x, y, clientX, clientY}', e);
  const a1 = await tela(0, 0);
  for (let k = 1; k <= 6; k++) { await toque('touchMove', [[x + k * 12, y]]); await espera(16); }
  await toque('touchEnd', []); await quadro();
  const a2 = await tela(0, 0);
  e = await evs();
  ok(e.length === 1, 'depois de segurar: soltar não emite toque', e);
  ok(Math.abs(a2[0] - a1[0]) < 0.5 && Math.abs(a2[1] - a1[1]) < 0.5, 'depois de segurar: mexer o dedo não arrasta a planta', [a1, a2]);

  await limpar();
  await toque('touchStart', [[x, y]]); await espera(200);
  await toque('touchMove', [[x + 6, y + 5]]);               // 7,8 px: dentro da tolerância de 10 px
  await espera(420);
  e = await evs();
  ok(e.length === 1 && e[0].ev === 'segurar', 'tremor de 8 px (tolerância 10 px) ainda vira segurar', e);
  await toque('touchEnd', []); await quadro();

  await limpar();
  await toque('touchStart', [[x, y]]); await espera(200);
  await toque('touchMove', [[x + 14, y + 9]]); await espera(500);
  await toque('touchEnd', []); await quadro();
  e = await evs();
  ok(e.length === 0, 'mexeu 17 px antes dos 500 ms: nem segurar nem toque', e);
  ok(await p.evaluate(() => !document.querySelector('#planta .pl-anel') || document.querySelector('#planta .pl-anel').style.opacity === '0'), 'anel some quando o gesto é cancelado');

  await reset();
  await toque('touchStart', [[200, 60]]); await espera(650); await toque('touchEnd', []); await quadro();
  e = await evs();
  ok(e.filter(q => q.ev === 'segurar').length === 0, 'segurar fora de qualquer cômodo não emite segurar', e);

  console.log('pinça');
  await reset();
  const cen = [200, 400];
  const mundoCentro = await p.evaluate(([cx, cy]) => vista.paraMundo(cx, cy), cen);
  await toque('touchStart', [[150, 400, 0]]);
  await toque('touchStart', [[150, 400, 0], [250, 400, 1]]);
  for (let k = 1; k <= 10; k++) { await toque('touchMove', [[150 - k * 5, 400, 0], [250 + k * 5, 400, 1]]); await espera(16); }
  await quadro();
  const s1 = await p.evaluate(() => vista.escala());
  const c1 = await tela(mundoCentro.x, mundoCentro.y);
  ok(Math.abs(s1 / s0 - 2) < 0.03, 'pinça de 100 px para 200 px dobra o zoom', s1 / s0);
  ok(Math.abs(c1[0] - cen[0]) < 1.5 && Math.abs(c1[1] - cen[1]) < 1.5, 'o ponto entre os dedos fica no lugar', c1);
  await toque('touchEnd', [[300, 400, 1]]);                 // levanta um dedo (no CDP, touchEnd lista os pontos que saem): o outro continua como arraste
  for (let k = 1; k <= 4; k++) { await toque('touchMove', [[100 + k * 10, 400, 0]]); await espera(16); }
  await toque('touchEnd', []); await quadro();
  e = await evs();
  ok(e.length === 0, 'pinça (e o dedo que sobra) não emite toque', e);
  const c2 = await tela(mundoCentro.x, mundoCentro.y);
  ok(c2[0] - c1[0] > 20, 'depois da pinça, o dedo que sobrou arrasta', c2[0] - c1[0]);

  console.log('zoom e arraste só mexem no transform');
  await reset();
  await p.evaluate(() => {
    window.MUT = { filhos: 0, attrs: {}, alvos: new Set() };
    window.OBS = new MutationObserver(l => l.forEach(m => { if (m.type === 'childList') { if (!(m.target.closest && m.target.closest('.pl-sobre'))) MUT.filhos++; } else { MUT.attrs[m.attributeName] = (MUT.attrs[m.attributeName] || 0) + 1; MUT.alvos.add(m.target); } }));
    OBS.observe(document.querySelector('#planta .pl-mundo'), { subtree: true, childList: true, attributes: true });
  });
  [x, y] = await tela(1.2, 5.5);
  await toque('touchStart', [[x, y]]);
  for (let k = 1; k <= 8; k++) { await toque('touchMove', [[x + k * 10, y]]); await espera(16); }
  await toque('touchEnd', []); await quadro();
  let mut = await p.evaluate(() => { OBS.takeRecords(); return { filhos: MUT.filhos, attrs: MUT.attrs, n: MUT.alvos.size, soMundo: [...MUT.alvos].every(a => a.classList.contains('pl-mundo')) }; });
  ok(mut.filhos === 0 && mut.soMundo && Object.keys(mut.attrs).join() === 'transform', 'arraste: só o transform do grupo "mundo" muda', mut);
  await p.evaluate(() => { MUT.filhos = 0; MUT.attrs = {}; MUT.alvos = new Set(); });
  await p.mouse.move(200, 400); await p.mouse.wheel(0, -240); await quadro();
  mut = await p.evaluate(() => { OBS.takeRecords(); const r = { filhos: MUT.filhos, attrs: Object.keys(MUT.attrs).sort() }; OBS.disconnect(); return r; });
  ok(mut.filhos === 0, 'zoom: nenhum elemento é criado nem removido', mut);
  ok(mut.attrs.every(a => ['transform', 'stroke-width', 'stroke-dasharray', 'stroke-opacity', 'style', 'y', 'x1', 'y1', 'x2', 'y2'].includes(a)), 'zoom: só transform/espessuras mudam', mut.attrs);

  console.log('mouse: roda, duplo clique, segurar');
  await reset();
  const mw = await p.evaluate(() => vista.paraMundo(260, 500));
  await p.mouse.move(260, 500); await p.mouse.wheel(0, -300); await quadro();
  const s2 = await p.evaluate(() => vista.escala());
  const cw = await tela(mw.x, mw.y);
  ok(s2 > s0 * 1.3, 'roda para cima aproxima', s2 / s0);
  ok(Math.abs(cw[0] - 260) < 1.5 && Math.abs(cw[1] - 500) < 1.5, 'zoom da roda fica no ponto do cursor', cw);
  await p.mouse.wheel(0, 300); await quadro();
  ok(Math.abs(await p.evaluate(() => vista.escala()) - s0) < 0.01 * s0, 'roda para baixo afasta de volta');
  await reset();
  [x, y] = await tela(6.3, 2.0);                            // quarto 2
  await p.mouse.dblclick(x, y); await quadro();
  e = await evs();
  ok(e.filter(q => q.ev === 'segurar').length === 1 && e.filter(q => q.ev === 'segurar')[0].d.regiaoId === 'quarto2', 'duplo clique -> um segurar no quarto 2', e);
  ok(e.filter(q => q.ev === 'toque').length === 1, 'duplo clique: só o 1º clique vira toque', e);
  await espera(450); await limpar();
  await p.mouse.move(x, y); await p.mouse.down(); await espera(620); await p.mouse.up(); await quadro();
  e = await evs();
  ok(e.length === 1 && e[0].ev === 'segurar', 'mouse parado 600 ms também vira segurar (sem toque ao soltar)', e);
  await espera(450); await limpar();
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 60, y + 20, { steps: 5 }); await p.mouse.up(); await quadro();
  e = await evs();
  ok(e.length === 0, 'arraste com o mouse não vira toque', e);

  console.log('modo medidas');
  await reset();
  await p.evaluate(() => { estado.medidas['a1:quarto2:1'] = { valor: 3.4, confirmada: true }; redefinir(); vista.modo('medidas'); });
  const etqs = () => p.evaluate(() => [...document.querySelectorAll('#planta .pl-etq')].filter(g => g.style.display !== 'none').map(g => {
    const t = g.querySelector('.pl-etq-toque').getBoundingClientRect(), c = g.querySelectorAll('rect')[2].getBoundingClientRect();
    return { r: g.dataset.regiao, i: +g.dataset.lado, txt: g.querySelector('text').textContent, ok: g.classList.contains('pl-etq-ok'), visto: !!g.querySelector('.pl-etq-visto'),
      tw: Math.max(t.width, t.height), th: Math.min(t.width, t.height), cx: c.left + c.width / 2, cy: c.top + c.height / 2, x0: c.left, y0: c.top, x1: c.right, y1: c.bottom };
  }));
  const total = await p.evaluate(() => document.querySelectorAll('#planta .pl-etq').length);
  const esperado = await p.evaluate(() => { const M = Planta.modelo, a = estado.andares[0]; let n = 0; a.comodos.concat(a.areas).forEach(r => { r.pts.forEach((q, i) => { const b = r.pts[(i + 1) % r.pts.length]; if (Math.hypot(b[0] - q[0], b[1] - q[1]) >= 0.35) n++; }); }); return n; });
  ok(total === esperado, `uma etiqueta para cada lado >= 0,35 m de cada cômodo e área (${total})`, { total, esperado });
  let l0 = await etqs();
  const sobrepostas = l => { let n = 0; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (l[i].x0 < l[j].x1 - 0.5 && l[i].x1 > l[j].x0 + 0.5 && l[i].y0 < l[j].y1 - 0.5 && l[i].y1 > l[j].y0 + 0.5) n++; return n; };
  ok(l0.length >= 4 && l0.length < total, `zoom pequeno: mostra parte das etiquetas (${l0.length} de ${total})`);
  ok(sobrepostas(l0) === 0, 'zoom pequeno: nenhuma etiqueta visível encosta em outra', sobrepostas(l0));
  ok(l0.every(q => q.tw >= 40 - 0.01 && q.th >= 28 - 0.01), 'área de toque >= 40×28 px', l0.map(q => [q.tw, q.th])[0]);
  const conf = l0.find(q => q.r === 'quarto2' && q.i === 1);
  ok(conf && conf.ok && conf.visto && conf.txt.indexOf('≈') < 0 && /3,40\s*m/.test(conf.txt), 'confirmada: sem ≈, com ✓ e destaque', conf);
  const est = l0.find(q => !q.ok);
  ok(est && est.txt[0] === '≈' && !est.visto, 'estimada: começa com ≈', est && est.txt);
  await limpar(); await tocar(conf.cx, conf.cy);
  e = await evs();
  ok(e.length === 1 && e[0].ev === 'medida' && e[0].d.regiaoId === 'quarto2' && e[0].d.i === 1, 'toque na etiqueta -> medida {quarto2, 1} (e nenhum toque)', e);
  await limpar(); await tocar(est.cx + (est.tw > est.th ? 0 : 0), est.cy);
  e = await evs();
  ok(e.length === 1 && e[0].ev === 'medida' && e[0].d.regiaoId === est.r && e[0].d.i === est.i, 'toque em etiqueta estimada -> medida do lado certo', e);
  const dim0 = [conf.tw, conf.th, conf.x1 - conf.x0];
  await p.evaluate(() => vista.zoom(2.2));
  let l1 = await etqs();
  const conf1 = l1.find(q => q.r === 'quarto2' && q.i === 1);
  ok(conf1 && Math.abs(conf1.tw - dim0[0]) < 0.6 && Math.abs(conf1.th - dim0[1]) < 0.6 && Math.abs((conf1.x1 - conf1.x0) - dim0[2]) < 0.6, 'etiqueta tem o mesmo tamanho na tela depois do zoom', [dim0, conf1 && [conf1.tw, conf1.th]]);
  const vis1 = await p.evaluate(() => [...document.querySelectorAll('#planta .pl-etq')].filter(g => g.style.display !== 'none').length);
  ok(vis1 > l0.length, `ao aproximar aparecem mais etiquetas (${l0.length} -> ${vis1})`);
  ok(sobrepostas(l1) === 0, 'depois do zoom: nenhuma sobreposição', sobrepostas(l1));
  await p.evaluate(() => vista.zoom(3));
  const vis2 = await p.evaluate(() => [...document.querySelectorAll('#planta .pl-etq')].filter(g => g.style.display !== 'none').length);
  ok(vis2 >= total - 3, `bem de perto quase todas aparecem (${vis2} de ${total})`);
  ok(sobrepostas(await etqs()) === 0, 'de perto: nenhuma sobreposição');
  await p.evaluate(() => vista.enquadrar());
  [x, y] = await tela(6.3, 2.0);
  await limpar(); await toque('touchStart', [[conf.cx, conf.cy]]); await espera(620); await toque('touchEnd', []); await quadro();
  e = await evs();
  ok(e.length === 1 && e[0].ev === 'segurar' && e[0].d.regiaoId === 'quarto2', 'segurar em cima de uma etiqueta abre as observações do cômodo (não a medida)', e);

  console.log('nomes, área e selo');
  const nomes = await p.evaluate(() => {
    estado.obs['a1:suite'] = [{ id: 'n1', texto: 'a', criada: '2026-01-01T00:00:00Z', editada: null }, { id: 'n2', texto: 'b', criada: '2026-01-01T00:00:00Z', editada: null }, { id: 'n3', texto: 'c', criada: '2026-01-01T00:00:00Z', editada: null }];
    redefinir(); vista.modo('ver');
    const g = document.querySelector('#planta .pl-nome[data-regiao="suite"]'), r = g.getBoundingClientRect(), t = vista.paraTela(4.5, 5.6);
    return { txt: [...g.querySelectorAll('text')].filter(q => q.parentNode.style.display !== 'none' && q.style.display !== 'none').map(q => q.textContent), selo: g.querySelector('.pl-selo') && g.querySelector('.pl-selo text').textContent,
      dx: r.left + r.width / 2 - t.x, dy: r.top + r.height / 2 - t.y, semSelo: !document.querySelector('#planta .pl-nome[data-regiao="quarto2"] .pl-selo') };
  });
  ok(nomes.txt.join('|').indexOf('SUÍTE') >= 0 && nomes.txt.some(q => /^9,1 m²$/.test(q)), 'nome + área (9,1 m²) da suíte', nomes.txt);
  ok(nomes.selo === '3' && nomes.semSelo, 'selo com o número de observações só onde há observações', nomes);
  ok(Math.abs(nomes.dx) < 30 && Math.abs(nomes.dy) < 14, 'nome fica no centro() do cômodo', [nomes.dx, nomes.dy]);
  const xss = await p.evaluate(() => {
    const c = estado.andares[0].comodos.find(q => q.id === 'quarto2'), antes = c.nome;
    c.nome = '<img src=x onerror="window.XSS=1">'; estado.andares[0].rotulos.push({ id: 'r_x', pts: [[6, 2]], texto: '<script>window.XSS=2<\/script><b>oi</b>', tam: 11, peso: 400, rot: 0, cor: 'tinta' });
    redefinir();
    const r = { img: document.querySelectorAll('#planta img, #planta script, #planta b').length, txt: document.querySelector('#planta .pl-nome[data-regiao="quarto2"]').textContent };
    c.nome = antes; estado.andares[0].rotulos.pop(); redefinir();
    return r;
  });
  await espera(50);
  ok(xss.img === 0 && xss.txt.indexOf('<IMG') >= 0 && !(await p.evaluate(() => window.XSS)), 'textos do estado entram como texto (nada de HTML)', xss);

  console.log('seleção');
  const sel = await p.evaluate(() => { vista.selecionar('suite'); const a = !!document.querySelector('#planta .pl-sel-contorno'); vista.selecionar(null); return [a, !!document.querySelector('#planta .pl-sel-contorno')]; });
  ok(sel[0] && !sel[1], 'selecionar(id) mostra o contorno; selecionar(null) tira');

  console.log('modo paredes e alça');
  await reset();
  await p.evaluate(() => { vista.modo('paredes'); });
  [x, y] = await tela(6.3, 3.65 + 0.07);                    // em cima da parede de cima do quarto 2 (fora do polígono)
  await limpar(); await tocar(x, y);
  e = await evs();
  ok(e.length === 1 && e[0].ev === 'toque' && e[0].d.i !== null && e[0].d.regiaoId !== null, 'modo paredes: toque em cima da parede escolhe um lado', e);
  await p.evaluate(() => { vista.selecionar('quarto2'); vista.selecionarLado('quarto2', 1); });
  const al = await p.evaluate(() => { const g = document.querySelector('#planta .pl-alca'); if (!g) return null; const r = g.querySelectorAll('circle')[1].getBoundingClientRect(), t = vista.paraTela(6.3, 3.65); return { w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2, tx: t.x, ty: t.y, lado: !!document.querySelector('#planta .pl-lado-sel') }; });
  ok(al && al.w >= 44 && al.h >= 44, 'alça com pelo menos 44 px', al && [al.w, al.h]);
  ok(al && Math.abs(al.cx - al.tx) < 1 && Math.abs(al.cy - al.ty) < 1 && al.lado, 'alça no meio do lado selecionado, com o lado em destaque');
  await limpar(); await tocar(al.cx, al.cy);
  e = await evs();
  ok(e.length === 0, 'toque na alça sem arrastar não emite nada', e);
  const sc = await p.evaluate(() => vista.escala());
  const dAntes = await p.evaluate(() => document.querySelector('#planta .pl-parede').getAttribute('d'));
  await limpar();
  await toque('touchStart', [[al.cx, al.cy]]);
  let dMeio = null, chip = null;
  for (let k = 1; k <= 12; k++) {
    await toque('touchMove', [[al.cx + 3, al.cy - k * 4]]); await espera(20);
    if (k === 9) { await quadro(); dMeio = await p.evaluate(() => document.querySelector('#planta .pl-parede').getAttribute('d')); chip = await p.evaluate(() => { const c = document.querySelector('#planta .pl-alca-delta'); return c && c.style.display !== 'none' ? c.textContent : null; }); }
  }
  await quadro();
  const alFim = await p.evaluate(() => { const r = document.querySelector('#planta .pl-alca').querySelectorAll('circle')[1].getBoundingClientRect(); return r.top + r.height / 2; });
  await toque('touchEnd', []); await quadro();
  e = await evs();
  const arr = e.filter(q => q.ev === 'arrastar');
  ok(arr.length >= 3 && e.length === arr.length, `arraste da alça emite só 'arrastar' (${arr.length} eventos)`, e.filter(q => q.ev !== 'arrastar'));
  ok(arr.every(q => q.d.regiaoId === 'quarto2' && q.d.i === 1), 'arrastar leva {regiaoId, i}');
  ok(arr.slice(0, -1).every(q => q.d.fim === false) && arr[arr.length - 1].d.fim === true, 'fim:false durante e um único fim:true ao soltar', arr.map(q => q.d.fim));
  ok(arr.every(q => Math.abs(q.d.delta * 100 - Math.round(q.d.delta * 100)) < 1e-9), 'delta arredondado a 0,01 m', arr.map(q => q.d.delta));
  const dFinal = arr[arr.length - 1].d.delta, dEsp = (48 - 8) / sc;      // 12 passos de 4 px; o arraste começa a contar no 2º passo (tolerância de 6 px)
  ok(dFinal > 0 && Math.abs(dFinal - dEsp) < 6 / sc + 0.011, `delta em metros ao longo da normal de fora (${dFinal} m para ~${dEsp.toFixed(2)} m)`, [dFinal, dEsp]);
  ok(arr.every((q, k) => k === 0 || q.d.delta >= arr[k - 1].d.delta), 'delta cresce junto com o dedo', arr.map(q => q.d.delta));
  ok(Math.abs(alFim - (al.cy - 40)) < 2, 'a alça acompanha o dedo (48 px de dedo menos os 8 px até o arraste começar)', [alFim, al.cy - 40]);
  ok(chip && /^\+\d+ cm$/.test(chip), 'plaquinha com o deslocamento durante o arraste', chip);
  const temModelo = modelo !== 'nenhum';                    // sem Planta.modelo a página de teste não tem moverParede para a prévia
  if (temModelo) ok(dMeio && dMeio !== dAntes, 'previa(andar) redesenha a parede durante o arraste');
  const depoisArr = await p.evaluate(() => ({ y: estado.andares[0].comodos.find(q => q.id === 'quarto2').pts[1][1], d: document.querySelector('#planta .pl-parede').getAttribute('d'), chip: (() => { const c = document.querySelector('#planta .pl-alca-delta'); return c ? c.style.display : 'none'; })() }));
  if (temModelo) ok(Math.abs(depoisArr.y - (3.65 + dFinal)) < 0.002, 'depois do fim, o estado ficou com a parede no lugar novo', depoisArr.y);
  ok((!temModelo || depoisArr.d !== dAntes) && depoisArr.chip === 'none', 'desenho final atualizado e plaquinha escondida');
  await p.evaluate(() => { vista.selecionarLado('suite', 2); });        // lado inclinado
  ok(await p.evaluate(() => !document.querySelector('#planta .pl-alca') && !!document.querySelector('#planta .pl-lado-sel')), 'lado inclinado: destaque sem alça');
  await p.evaluate(() => { vista.selecionarLado(null); vista.modo('ver'); });
  ok(await p.evaluate(() => !document.querySelector('#planta .pl-alca') && !document.querySelector('#planta .pl-lado-sel')), 'selecionarLado(null) tira a alça e o destaque');

  console.log('prévia que o app não limpa, zoom(), enquadrar(), destruir()');
  await p.evaluate(() => { window.SEM_PREVIA = false; const c = JSON.parse(JSON.stringify(estado.andares[0])); c.comodos[0].pts[1][1] += 0.5; c.comodos[0].pts[2][1] += 0.5; vista.previa(c); });
  await quadro();
  const pv = await p.evaluate(() => { const a = document.querySelector('#planta .pl-parede').getAttribute('d'); vista.previa(null); return a; });
  await quadro();
  ok(pv !== await p.evaluate(() => document.querySelector('#planta .pl-parede').getAttribute('d')), 'previa(andar) desenha o provisório e previa(null) volta ao estado');
  const z = await p.evaluate(() => { vista.enquadrar(); const a = vista.escala(), c0 = vista.paraMundo(200, 410); vista.zoom(2); const b = vista.escala(), c1 = vista.paraMundo(200, 410); vista.enquadrar(); return [a, b, vista.escala(), c0, c1]; });
  ok(Math.abs(z[1] / z[0] - 2) < 1e-6 && Math.abs(z[2] - z[0]) < 1e-9, 'zoom(2) dobra a escala; enquadrar() volta');
  ok(Math.abs(z[3].x - z[4].x) < 0.01 && Math.abs(z[3].y - z[4].y) < 0.01, 'zoom(fator) mantém o centro da tela');
  const caixa = await p.evaluate(() => { const r = document.querySelector('#planta .pl-base').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
  ok(caixa[0] >= -1 && caixa[2] <= 401 && caixa[1] >= -1 && caixa[3] <= 821, 'enquadrar() mostra o andar inteiro', caixa);
  await p.evaluate(() => trocarAndar('a2'));
  ok(await p.evaluate(() => !!document.querySelector('#planta .pl-nome[data-regiao="terraco"]') && !document.querySelector('#planta .pl-nome[data-regiao="sala"]')) && Math.abs(await p.evaluate(() => vista.escala()) - z[0]) < 1e-9, 'definir(estado, "a2") troca o andar e mantém o zoom');
  await p.evaluate(() => { vista.destruir(); });
  await limpar(); await tocar(200, 500);
  e = await evs();
  ok(e.length === 0 && await p.evaluate(() => document.querySelectorAll('#planta *').length) === 0, 'destruir(): svg vazio e nenhum evento depois', e);

  ok(erros.length === 0, 'nenhum erro no console da página', erros);
  await b.close();
  console.log(`\n${feitos - falhas} de ${feitos} verificações passaram` + (falhas ? `  (${falhas} FALHAS)` : ''));
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

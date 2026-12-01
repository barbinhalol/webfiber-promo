// etapa 2: pintar paredes, catálogo de móveis e ida e volta do estado.deco (Playwright, sem GPU). uso: node deco.test.js [largura altura]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const raiz = path.resolve(__dirname, '..', '..'); const W = +process.argv[2] || 400, H = +process.argv[3] || 820;
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
let falhas = 0; const ok = (c, n, x) => { if (!c) falhas++; console.log((c ? '  ok   ' : '  FALHA') + ' ' + n + (x !== undefined ? '  ' + JSON.stringify(x).slice(0, 420) : '')); };
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, hasTouch: true }); const erros = [];
  p.on('pageerror', e => erros.push(String(e.stack || e).slice(0, 600))); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' || /\[tresd\]/.test(m.text())) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  const url = 'http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?real=1';
  const abre = async () => { await p.goto(url, { waitUntil: 'load' }); await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 }); };
  const D = (fn, a) => p.evaluate(fn, a);
  const dep = (nome, ...a) => p.evaluate(([n, a]) => window.Planta.tresd.depurar[n](...a), [nome, a]);
  const atualiza = () => D(() => window.Planta.tresd.atualizar(window.estado)).then(() => p.waitForFunction(() => !window.Planta.tresd.depurar.estado().atualizando, null, { timeout: 120000 }));
  const nDeco = () => D(() => window.eventos.filter(e => e.tipo === 'deco').length);
  const tocar = async (x, y, z) => { const q = await dep('paraTela', x, y, z); await p.mouse.click(q.x, q.y); return q; };
  const parede = async (reg, nx, ny) => (await dep('paredes')).filter(g => g.reg === reg && Math.abs(g.n[0] - nx) + Math.abs(g.n[1] - ny) < 0.1);
  await p.evaluate(() => { try { sessionStorage.removeItem('decoTeste'); } catch (e) {} });
  await abre();

  console.log('— botões e tela (' + W + ' × ' + H + ')');
  const bts = await D(() => ['p3d-subir', 'p3d-comodos', 'p3d-dia', 'p3d-pintar', 'p3d-moveis', 'p3d-qualidade', 'p3d-mapa', 'p3d-manche'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return { id, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; }));
  const caixa = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  ok(bts.slice(0, 6).every(r => r.w >= 44 && r.h >= 44 && r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H), 'os 6 botões têm 44 px ou mais e cabem na tela', bts.slice(0, 6).map(r => [r.id, r.x, r.y, r.w, r.h]));
  ok(!bts.slice(0, 7).some(r => caixa(r, bts[7])), 'a coluna de botões e o mapa não encostam no manche');
  const colAte = bts.slice(0, 7).reduce((m, r) => Math.max(m, r.y + r.h), 0), larg = W - bts.slice(0, 7).reduce((m, r) => Math.min(m, r.x), W);
  ok(W > 520 || (larg <= 120 && colAte <= H * 0.5), 'em tela estreita a coluna é compacta (só ícones): largura e altura ocupadas', { larg, ate: colAte });

  console.log('— pintar: só no modo Pintar');
  await dep('colocar', 0, 2.3, 3.0, -90, 8);
  let n0 = await nDeco();
  await tocar(1.9, 0.54, 2.45);   // base 3: a parede atrás do lance fica em y = 0,54
  ok(await nDeco() === n0 && await D(() => document.getElementById('p3d-folha').hidden), 'fora do modo Pintar, tocar numa parede não faz nada');
  await p.click('#p3d-pintar');
  ok(await D(() => !document.getElementById('p3d-folha').hidden && !document.querySelector('.p3d-cor')), 'botão Pintar liga o modo e pede para tocar numa parede');
  await p.mouse.move(W / 2, H * 0.3); await p.mouse.down(); await p.mouse.move(W / 2 + 60, H * 0.3, { steps: 4 }); await p.mouse.up();
  ok(await D(() => !document.querySelector('.p3d-cor')) && await nDeco() === n0, 'arrastar no modo Pintar continua sendo olhar (não escolhe parede)');
  await dep('colocar', 0, 2.3, 3.0, -90, 8);
  await tocar(1.9, 0.54, 2.45);
  const cores = await D(() => [...document.querySelectorAll('.p3d-cor')].map(c => { const r = c.getBoundingClientRect(); return [c.getAttribute('data-cor'), Math.round(r.width), Math.round(r.height), c.getAttribute('aria-label')]; }));
  ok(cores.length === 24 && cores.every(c => c[1] >= 44 && c[2] >= 44 && c[3]) && cores.some(c => c[0] === 'grafite') && cores.some(c => c[0] === 'preto'), 'toque na parede abre a paleta: 24 cores com nome, 44 px ou mais, com grafite e preto', cores.length);
  await p.click('.p3d-cor[data-cor="grafite"]');
  let fundo = await parede('sala', 0, 1), d1 = await dep('deco');
  ok(await nDeco() === n0 + 1 && d1.cores.length === 1 && d1.cores[0].c === 'grafite' && !d1.cores[0].t, 'escolher a cor avisa o app com um evento deco (uma entrada, por parede)', d1.cores);
  const gF = fundo.find(g => g.cor === 'grafite');
  ok(gF && gF.faces >= 1 && Math.abs(gF.p[1] - 0.54) < 0.02 && gF.L > 2.4 && gF.rgb[0] < 0.2 && fundo.filter(g => g.cor).length === 1, 'a parede atrás do lance (base 3: um plano só, de 2,54 m, em y = 0,54) ficou grafite; as outras paredes do mesmo lado não', fundo.map(g => [g.p, g.L, g.cor, g.faces]));
  ok((await dep('paredes')).filter(g => g.cor).length === 1, 'só essa parede mudou');
  const casaAntes = await D(() => { window.casa0 = window.Planta.tresd.depurar.interno.S3.casa; return true; });
  await p.click('#p3d-comodo-todo'); await p.click('.p3d-cor[data-cor="areia"]');
  let sala = (await dep('paredes')).filter(g => g.reg === 'sala' && g.andar === 0);
  ok(sala.length > 4 && sala.every(g => g.cor === 'areia') && (await dep('paredes')).filter(g => g.reg !== 'sala' && g.cor).length === 0, '"o cômodo todo" pinta todas as paredes da sala e nenhuma de outro cômodo', sala.length);
  await p.click('#p3d-so-parede'); await p.click('.p3d-cor[data-cor="grafite"]');
  sala = (await dep('paredes')).filter(g => g.reg === 'sala' && g.andar === 0);
  ok(sala.filter(g => g.cor === 'grafite').length === 1 && sala.filter(g => g.cor === 'areia').length === sala.length - 1, 'depois, "só esta parede" troca só a do fundo');
  ok(await D(() => window.casa0 === window.Planta.tresd.depurar.interno.S3.casa), 'pintar não remonta a casa');
  /* fachada */
  await dep('colocar', 0, 0.6, 7.42, -90, 20); await tocar(0.6, 7.03, 1.9);   // base 3: trecho cego da fachada, entre a janelinha da sala e as do quarto de serviço
  ok(await D(() => /Fachada/.test(document.querySelector('.p3d-tit span').textContent) && /fachada toda/.test(document.getElementById('p3d-comodo-todo').textContent)), 'da varanda, a parede de fora também é pintável ("Fachada")', await D(() => document.querySelector('.p3d-tit span').textContent));
  await p.click('.p3d-cor[data-cor="salvia"]');
  ok((await dep('paredes')).filter(g => g.reg === '#fora' && g.cor === 'salvia').length === 1, 'pintou só essa parede da fachada');
  /* azulejo */
  await dep('colocar', 0, -1.6, 2.0, 180, 15); await tocar(-2.7, 2.0, 2.35);
  ok(await D(() => document.getElementById('p3d-folha').hidden || !document.querySelector('.p3d-cor')), 'azulejo da cozinha não abre paleta');
  await D(() => window.Planta.tresd.depurar.acao('modo', null));

  console.log('— ida e volta do deco: cores');
  const salvo = await D(() => JSON.stringify(window.estado.deco));
  ok(salvo.length < 150000 && JSON.parse(salvo).v === 1, 'o deco é JSON pequeno, com versão (v: 1 enquanto não há peça em cima de outra nem de parede)', salvo.length);
  const antesCores = (await dep('paredes')).map(g => [g.reg, g.andar, g.p, g.cor]);
  await D(s => sessionStorage.setItem('decoTeste', s), salvo); await abre();
  ok(JSON.stringify((await dep('paredes')).map(g => [g.reg, g.andar, g.p, g.cor])) === JSON.stringify(antesCores), 'reabrindo com o deco salvo, as mesmas paredes voltam com as mesmas cores');
  ok(await nDeco() === 0, 'abrir com deco não emite evento');
  await D(() => { window.casa0 = window.Planta.tresd.depurar.interno.S3.casa; }); await atualiza();
  ok(await D(() => window.casa0 === window.Planta.tresd.depurar.interno.S3.casa) && await nDeco() === 0, 'atualizar com a mesma planta e o mesmo deco não remonta nem emite nada');
  await D(() => { const e = window.estado; e.deco = JSON.parse(JSON.stringify(e.deco)); e.deco.cores.push({ a: 'a1', r: 'suite', t: 1, c: 'ceu' }); window.Planta.tresd.atualizar(e); });
  ok(await D(() => window.casa0 === window.Planta.tresd.depurar.interno.S3.casa) && (await dep('paredes')).filter(g => g.reg === 'suite' && g.cor === 'ceu').length > 3, 'atualizar com deco diferente (outro aparelho) aplica as cores sem remontar a casa');

  console.log('— a planta muda com o deco presente');
  await D(() => window.Planta.tresd.depurar.acao('modo', 'pintar')); await dep('colocar', 0, 5.6, 1.4, 180, 12); await tocar(3.88, 1.2, 2.2); await p.click('.p3d-cor[data-cor="azul"]');
  await D(() => window.Planta.tresd.depurar.acao('modo', null));
  let q2 = (await dep('paredes')).filter(g => g.reg === 'quarto2');
  ok(q2.filter(g => g.cor === 'azul').length === 1 && q2.find(g => g.cor === 'azul').n[0] > 0.9, 'parede oeste do Quarto Letícia (o lado 0, onde vai entrar a coluna) pintada de azul', q2.map(g => [g.n, g.L, g.cor, g.faces]));
  const col = await D(() => window.Planta.modelo.inserirColuna(window.estado, 'a1', 'quarto2', 0, { dist: 1, larg: 0.3, prof: 0.2 }));
  await atualiza(); q2 = (await dep('paredes')).filter(g => g.reg === 'quarto2');
  const az = q2.filter(g => g.cor === 'azul');
  ok(col.ok && az.length === 1 && az[0].n[0] > 0.9 && az[0].faces >= 5 && q2.filter(g => g.cor && g.cor !== 'azul').length === 0, 'com a coluna nova no mesmo lado: a cor continua na mesma parede (agora com as faces da coluna) e as outras não trocam', q2.map(g => [g.n, g.L, g.cor, g.faces]));
  const est = await D(() => window.Planta.modelo.esticar(window.estado, 'a1', 'sala', 3, 2.3, { modo: 'so-parede', ponta: 'a' }));
  await atualiza();
  ok((await dep('paredes')).filter(g => g.reg === 'sala' && g.andar === 0 && g.cor === 'grafite').length === 1, 'parede esticada: o fundo da escada continua grafite', est && est.ok);
  await D(() => { const M = window.Planta.modelo; if (M.reiniciar) M.reiniciar(window.estado, window.Planta.BASE); }); await atualiza();
  const dps = (await dep('paredes'));
  ok(dps.filter(g => g.reg === 'sala' && g.andar === 0 && g.cor === 'grafite').length === 1 && dps.filter(g => g.reg === 'quarto2' && g.cor === 'azul').length === 1, 'depois de Reiniciar a planta, as cores continuam nas mesmas paredes');

  console.log('— móveis: catálogo, pôr, selecionar, arrastar, girar, modelo, remover');
  const mv = async () => (await dep('estado')).moveis;
  const baixa = H < 700;                                             // tela baixa: olha mais para o chão, para o móvel aparecer acima da folha
  await dep('colocar', 0, 1.5, 1.95, 90, baixa ? -38 : -20);
  let m0 = await mv(); n0 = await nDeco();
  await p.click('#p3d-moveis');
  const cat = await D(() => ({ cats: [...document.querySelectorAll('[data-cat]')].map(c => c.textContent), pecas: [...document.querySelectorAll('[data-peca]')].map(c => { const r = c.getBoundingClientRect(); return [c.getAttribute('data-peca'), Math.round(r.height)]; }), h: document.getElementById('p3d-folha').getBoundingClientRect().height }));
  ok(cat.cats.length >= 5 && cat.pecas.length >= 8 && cat.pecas.every(q => q[1] >= 44) && cat.h <= H * 0.54, 'botão Móveis abre o catálogo por categoria, com alvos de 44 px e sem tomar mais que metade da tela', cat);
  ok((await dep('deco')).moveis === null, 'enquanto ninguém mexe, valem os móveis originais (moveis: null)');
  await p.click('[data-peca="mesa_centro"]');
  let m1 = await mv(), novo = m1.find(i => i.k === 'mesa_centro'), d2 = await dep('deco');
  ok(m1.length === m0.length + 1 && novo && novo.sel && novo.r === 'sala' && novo.y > 3.0 && await nDeco() === n0 + 1 && d2.moveis.length === m1.length, 'tocar numa peça a põe no cômodo, à frente da pessoa, já selecionada, e avisa o app', novo);
  ok(await D(() => !!document.getElementById('p3d-girar') && !!document.getElementById('p3d-remover') && !!document.getElementById('p3d-pronto')), 'o móvel selecionado mostra girar, remover e pronto');
  /* arrastar pelo chão */
  let q = await dep('paraTela', novo.x, novo.y, 0.38), alvo = await dep('paraTela', novo.x + 0.5, novo.y + 0.3, 0.02);
  await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.move((q.x + alvo.x) / 2, (q.y + alvo.y) / 2, { steps: 3 }); await p.mouse.move(alvo.x, alvo.y, { steps: 3 });
  const meio = await nDeco(); await p.mouse.up();
  let m2 = (await mv()).find(i => i.k === 'mesa_centro');
  ok(Math.hypot(m2.x - novo.x, m2.y - novo.y) > 0.15 && meio === n0 + 1 && await nDeco() === n0 + 2, 'arrastar o móvel selecionado muda o lugar dele e só avisa o app ao soltar', [novo.x, novo.y, m2.x, m2.y]);
  /* contra a parede: não atravessa */
  q = await dep('paraTela', m2.x, m2.y, 0.38); alvo = await dep('paraTela', m2.x + 6, m2.y, 0.02);
  await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.move(Math.min(W - 3, alvo.x), q.y, { steps: 8 }); await p.mouse.up();
  let m3 = (await mv()).find(i => i.k === 'mesa_centro');
  const dentro = await D(m => { const S = window.Planta.tresd.depurar.interno.S3, A = S.casa.an[0]; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(c => { const x = m.x + c[0] * (m.w / 2 - 0.02), y = m.y + c[1] * (m.d / 2 - 0.02), r = A.regiaoEm(x, y); return r && r.id === 'sala' && !A.solido(x, y); }); }, m3);
  ok(dentro && m3.x < 3.0, 'arrastado contra a parede, o móvel para nela (não atravessa nem sai do cômodo)', [m3.x, m3.y]);
  await dep('moverSel', 1.5, 3.0); m3 = (await mv()).find(i => i.k === 'mesa_centro');
  await p.click('#p3d-girar'); let m4 = (await mv()).find(i => i.k === 'mesa_centro');
  ok(m4.g === (m3.g + 345) % 360, 'girar vira 15° (etapa 3: giro livre)', [m3.g, m4.g]);
  await p.click('#p3d-modelo'); ok((await mv()).find(i => i.k === 'mesa_centro').m === 2, 'trocar modelo (madeira → branca)');
  await p.click('#p3d-pronto');
  ok(await D(() => !!document.querySelector('[data-peca]')) && !(await mv()).some(i => i.sel), '"Pronto" solta o móvel e volta ao catálogo');
  /* móvel original: selecionar pelo toque e remover */
  const sofa = (await mv()).find(i => i.k === 'sofa2' && i.r === 'sala');
  await dep('colocar', 0, 1.6, 4.4, 97, baixa ? -32 : -20); q = await dep('paraTela', sofa.x, sofa.y, 0.45); await p.mouse.click(q.x, q.y);
  ok(((await mv()).find(i => i.sel) || {}).k === 'sofa2', 'tocar num móvel da casa (o sofá de 2 lugares) seleciona', (await mv()).filter(i => i.sel));
  const antesRem = (await mv()).length; await p.click('#p3d-remover');
  ok((await mv()).length === antesRem - 1 && !(await mv()).some(i => i.k === 'sofa2' && i.r === 'sala'), 'remover tira o móvel original também');
  const alc = await dep('alcance');
  ok(alc.every(a => a.falta.length === 0 && a.escada !== false), 'com os móveis mexidos o caminho continua livre (cômodos e escada)', alc.map(a => [a.andar, a.falta, a.escada]));

  console.log('— ida e volta do deco: móveis');
  const lista = (await mv()).map(i => [i.k, i.r, i.x, i.y, i.g, i.m, i.oculto]);
  await D(() => sessionStorage.setItem('decoTeste', JSON.stringify(window.estado.deco))); await abre();
  ok(JSON.stringify((await mv()).map(i => [i.k, i.r, i.x, i.y, i.g, i.m, i.oculto])) === JSON.stringify(lista), 'reabrindo com o deco salvo, os móveis voltam iguais (lugar, giro, modelo; o removido continua fora)', lista.length);
  ok((await dep('paredes')).filter(g => g.cor).length >= 3, 'e as cores também');
  /* planta muda com móveis no deco */
  await D(() => window.Planta.modelo.inserirColuna(window.estado, 'a1', 'sala', 0, { dist: 1.2, larg: 0.3, prof: 0.2 })); await atualiza();
  await D(() => window.Planta.modelo.esticar(window.estado, 'a1', 'sala', 3, 2.3, { modo: 'so-parede', ponta: 'a' })); await atualiza();
  const aper = await mv();
  const ruins = await D(L => { const S = window.Planta.tresd.depurar.interno.S3; return L.filter(m => !m.oculto).filter(m => { const A = S.casa.an[m.a], g = m.g * Math.PI / 180, f = [Math.cos(g), Math.sin(g)], l = [f[1], -f[0]]; return ![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(c => { const hd = Math.max(0, m.d / 2 - 0.03) /* etapa 4, parte 2: peça de parede com menos de 6 cm (pôster, tijolinho): confere-se pelo meio dela, não 3 cm para trás, que já é a parede */, x = m.x + l[0] * c[0] * (m.w / 2 - 0.03) + f[0] * c[1] * hd, y = m.y + l[1] * c[0] * (m.w / 2 - 0.03) + f[1] * c[1] * hd; return A.regiaoEm(x, y) && !A.solido(x, y); }); }).map(m => m.k + '@' + m.r); }, aper);
  ok(ruins.length === 0 && aper.length === lista.length, 'com coluna nova e parede apertada, nenhum móvel visível fica dentro de parede (quem não cabe é empurrado ou some, mas continua na lista)', { ocultos: aper.filter(m => m.oculto).map(m => m.k), ruins });
  await D(() => { const M = window.Planta.modelo; if (M.reiniciar) M.reiniciar(window.estado, window.Planta.BASE); }); await atualiza();
  ok(JSON.stringify((await mv()).map(i => [i.k, i.r, i.x, i.y, i.g, i.m, i.oculto])) === JSON.stringify(lista), 'depois de Reiniciar a planta, os móveis voltam aos lugares guardados');
  await p.click('#p3d-moveis'); await p.click('#p3d-sofas');
  ok((await dep('deco')).sofa === 2 && (await dep('estado')).sofa === 2, 'o modelo dos sofás vai no deco');
  await p.click('#p3d-moveis-originais');
  ok((await dep('deco')).moveis === null && (await mv()).length === m0.length && (await mv()).some(i => i.k === 'sofa2' && i.r === 'sala'), '"Voltar aos móveis originais" desfaz a arrumação');
  await p.keyboard.press('Escape'); ok(await D(() => document.getElementById('p3d-folha').hidden), 'Esc (ou o X) fecha a folha');

  console.log('— deco inválido');
  const lixo = ['lixo', 42, [], { v: 2, cores: [] }, { v: 1, cores: 'x', moveis: 7 }, { v: 1, cores: [null, { a: 'a1' }, { a: 'a1', r: 'sala', n: ['x', 0], p: [0, 0], L: 1, c: 'grafite' }, { a: 'zz', r: 'nada', t: 1, c: 'azul' }, { a: 'a1', r: 'sala', t: 1, c: 'cor-que-nao-existe' }], moveis: [null, { k: 'nao_existe', a: 'a1', r: 'sala', x: 1, y: 1, g: 0 }, { k: 'toString', a: 'a1', r: 'sala', x: 1, y: 1, g: 0 }, { k: 'sofa2', a: 'a9', r: 'sala', x: 1, y: 1, g: 0 }, { k: 'sofa2', a: 'a1', r: 'sala', x: 1e9, y: NaN, g: 0 }] }, { v: 1, cores: new Array(5000).fill({ a: 'a1', r: 'sala', t: 1, c: 'azul' }) }];
  for (const d of lixo) { await D(d => { window.estado.deco = d; window.Planta.tresd.atualizar(window.estado); }, d); }
  await p.waitForTimeout(300);
  const e9 = await dep('estado');
  ok(e9.pronto && !e9.erro && e9.moveis.filter(m => !m.oculto).every(m => m.k), 'lixo, versão desconhecida, peça ou cômodo que não existe e lista gigante: ignorados sem travar', { moveis: e9.moveis.length });
  await D(() => { window.estado.deco = null; window.Planta.tresd.atualizar(window.estado); });
  ok((await dep('paredes')).every(g => !g.cor) && (await mv()).length === m0.length, 'deco nulo volta ao padrão (sem cor, móveis originais)');

  console.log('— nada vaza');
  await dep('qualidade', 'baixa', true);                                // degrau fixo: a contagem de texturas não pode depender do orçamento de quadro
  const esforco = () => D(() => {
    const T = window.Planta.tresd, Dp = T.depurar, S = Dp.interno.S3; let k;
    Dp.colocar(0, 1.0, 3.0, 90, -20);
    for (k = 0; k < 30; k++) { Dp.acao('modo', 'pintar'); S.pint = { g: k % S.casa.grupos.length, todo: k % 5 === 0 }; Dp.acao('pintar-cor', ['grafite', 'azul', 'areia', ''][k % 4]); Dp.acao('modo', null); }
    for (k = 0; k < 20; k++) { Dp.acao('modo', 'moveis'); Dp.acao('movel-por', ['mesa_centro', 'poltrona', 'estante', 'cadeira'][k % 4]); Dp.acao('movel-girar'); Dp.acao('movel-modelo'); if (k % 2) Dp.acao('movel-remover'); Dp.acao('modo', null); }
    Dp.acao('modo', 'moveis'); Dp.acao('movel-originais'); Dp.acao('modo', null); window.estado.deco = null; T.atualizar(window.estado);
  });
  await esforco();                                                     // 1ª volta: aquece (o que só sobe para a placa na 1ª vez em que é desenhado sobe aqui); a contagem compara a 2ª volta
  const assenta = () => p.waitForFunction(() => window.Planta.tresd.depurar.estado().refinado, null, { timeout: 180000, polling: 300 });   // os alvos de desenho só são criados quando um quadro os usa: conta com a imagem já parada
  await assenta(); await dep('subirTudo'); const mem0 = (await dep('estado')).memoria;
  await esforco();
  await D(() => window.Planta.tresd.depurar.colocar(0, 1.0, 3.0, 90, -20)); await assenta(); await dep('subirTudo'); const mem1 = (await dep('estado')).memoria;
  ok(mem1.geometrias <= mem0.geometrias && mem1.texturas <= mem0.texturas, '30 pinturas e 20 móveis postos, girados, trocados e removidos: geometrias e texturas não aumentam', { antes: [mem0.geometrias, mem0.texturas], depois: [mem1.geometrias, mem1.texturas] });
  ok(erros.length === 0, 'nenhum erro nem aviso no console', erros.slice(0, 4));
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO CERTO');
  await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error('ERRO DO TESTE', String(e.stack || e).slice(0, 900)); process.exit(1); });

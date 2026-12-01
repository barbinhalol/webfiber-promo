// etapa 3, parte B (1ª leva): peças em cima de outras, peças de parede, miniaturas, deco v:2 lendo v:1. uso: node apoio.test.js [larg alt]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const raiz = path.resolve(__dirname, '..', '..'); const W = +process.argv[2] || 400, H = +process.argv[3] || 820;
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
let falhas = 0; const ok = (c, n, x) => { if (!c) falhas++; console.log((c ? '  ok   ' : '  FALHA') + ' ' + n + (x !== undefined ? '  ' + JSON.stringify(x).slice(0, 380) : '')); };
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, hasTouch: true }); const erros = [];
  p.on('pageerror', e => erros.push(String(e.stack || e).slice(0, 600))); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  const url = 'http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?real=1';
  const abre = async () => { await p.goto(url, { waitUntil: 'load' }); await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 }); };
  const D = (fn, a) => p.evaluate(fn, a);
  const dep = (nome, ...a) => p.evaluate(([n, a]) => window.Planta.tresd.depurar[n](...a), [nome, a]);
  const mv = async () => (await dep('estado')).moveis, um = async k => (await mv()).filter(i => i.k === k).pop();
  const nDeco = () => D(() => window.eventos.filter(e => e.tipo === 'deco').length);
  const atualiza = () => D(() => window.Planta.tresd.atualizar(window.estado)).then(() => p.waitForFunction(() => !window.Planta.tresd.depurar.estado().atualizando, null, { timeout: 120000 }));
  const poe = k => D(k => { const Dp = window.Planta.tresd.depurar; if (Dp.estado().modo !== 'moveis') Dp.acao('modo', 'moveis'); Dp.acao('movel-por', k); }, k);
  await p.goto(url + '&fechado=1'); await D(() => { try { sessionStorage.removeItem('decoTeste'); } catch (e) {} }); await abre();

  console.log('— em cima de outras peças (' + W + ' × ' + H + ')');
  await dep('colocar', 0, 0.9, 2.2, 90, -25); await poe('criado_mudo'); let cm = await um('criado_mudo'); await D(() => window.Planta.tresd.depurar.acao('movel-soltar'));
  await poe('abajur'); let ab = await um('abajur');
  ok(cm && ab && ab.sel, 'criado-mudo e abajur postos', [cm && [cm.x, cm.y], ab && [ab.x, ab.y, ab.z]]);
  let r = await dep('moverSel', cm.x, cm.y); ab = await um('abajur');
  ok(r.ok && Math.abs(ab.z - 0.525) < 0.01 && ab.em === cm.id, 'arrastado para cima do criado-mudo, o abajur encaixa no tampo (z = 52,5 cm) e fica preso a ele', [ab.z, ab.em, cm.id]);
  await D(() => window.Planta.tresd.depurar.acao('movel-soltar')); await poe('livros'); r = await dep('moverSel', cm.x, cm.y);
  ok(!r.ok && r.motivo === 'movel', 'outra peça não entra no mesmo lugar do tampo', r);
  await D(id => { const S = window.Planta.tresd.depurar.interno.S3; window.Planta.tresd.depurar.acao('movel-remover'); S.sel = S.itens.find(i => i.id === id); }, cm.id);
  r = await dep('moverSel', cm.x + 0.5, cm.y + 0.4); ab = await um('abajur'); let c2 = await um('criado_mudo');
  ok(r.ok && Math.abs((ab.x - c2.x) - 0) < 0.01 && Math.abs(ab.y - c2.y) < 0.01 && Math.abs(ab.z - 0.525) < 0.01, 'mover o criado-mudo leva o abajur junto', [[c2.x, c2.y], [ab.x, ab.y, ab.z]]);
  await D(() => window.Planta.tresd.depurar.acao('movel-girar', 15)); ab = await um('abajur'); ok(Math.abs(ab.x - c2.x) < 0.01 && ab.em === c2.id, 'girar o apoio também');
  const salvo = await D(() => JSON.stringify(window.estado.deco)), antes = (await mv()).map(i => [i.k, i.x, i.y, i.z, i.em, i.pa]);
  await D(() => window.Planta.tresd.depurar.acao('movel-remover')); ab = await um('abajur');
  ok(ab && ab.z === 0 && ab.em === '' && !ab.oculto && !(await um('criado_mudo')), 'remover o apoio põe o que estava em cima no chão, ali perto', [ab.x, ab.y, ab.z]);
  await D(() => window.Planta.tresd.depurar.acao('deco-desfazer')); ab = await um('abajur'); ok(ab.z > 0.5 && !!(await um('criado_mudo')), 'Desfazer traz o apoio e o abajur de volta para cima dele', [ab.z]);
  await dep('colocar', 0, -1.6, 2.0, 180, -20); await D(() => { const Dp = window.Planta.tresd.depurar; Dp.acao('modo', null); }); await poe('livros'); r = await dep('moverSel', -2.4, 2.0);   // base 3: a bancada vai de x = -2,70 a -2,10 e de y = 1,40 a 3,75
  let lv = await um('livros');
  ok(r.ok && lv.z > 0.8 && lv.em === '', 'peça pequena também assenta na bancada da cozinha', [lv.x, lv.y, lv.z]);

  console.log('— peças de parede');
  await D(() => window.Planta.tresd.depurar.acao('modo', null)); await dep('colocar', 0, 1.6, 4.6, 0, 6); await poe('quadro'); let qd = await um('quadro');
  ok(qd && qd.pa === 1 && Math.abs(qd.x - (3.0 - 0.0175 - 0.003)) < 0.02 && Math.abs(qd.z + 0.25 - 1.5) < 0.02 && qd.g === 180, 'o quadro nasce na parede para onde a pessoa olha (leste da sala), com o centro a 1,5 m', qd && [qd.x, qd.y, qd.z, qd.g]);
  const h = await D(() => ['p3d-girar', 'p3d-giro', 'p3d-duplicar', 'p3d-levar'].map(id => !!document.getElementById(id)).concat([document.getElementById('p3d-seta-f').getAttribute('aria-label')]));
  ok(!h[0] && !h[1] && h[2] && !h[3] && /Subir/.test(h[4]), 'peça de parede: sem giro nem levar; as setas ↑ ↓ sobem e descem; Duplicar existe (etapa 4, parte 2: toda peça nova duplica, inclusive as de parede)', h);
  let n0 = await nDeco(); await p.click('#p3d-seta-f'); await p.click('#p3d-seta-d'); let q2 = await um('quadro');
  ok(Math.abs(q2.z - qd.z - 0.01) < 0.0011 && Math.abs(Math.abs(q2.y - qd.y) - 0.01) < 0.0011 && Math.abs(q2.x - qd.x) < 0.001 && await nDeco() === n0 + 2, '↑ sobe 1 cm e → anda 1 cm ao longo da parede', [q2.y - qd.y, q2.z - qd.z]);
  let q = await dep('paraTela', q2.x, q2.y, q2.z + 0.25), a = await dep('paraTela', q2.x, q2.y + 0.8, q2.z + 0.25);
  await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.move((q.x + a.x) / 2, (q.y + a.y) / 2, { steps: 3 }); await p.mouse.move(a.x, a.y, { steps: 3 }); await p.mouse.up(); let q3 = await um('quadro');
  ok(Math.abs(q3.y - q2.y - 0.8) < 0.12 && Math.abs(q3.x - q2.x) < 0.001 && Math.abs(q3.z - q2.z) < 0.001, 'arrastar leva o quadro ao longo da parede, na mesma altura', [q3.y - q2.y]);
  await dep('colocar', 0, 1.6, q3.y, 0, 6); a = await dep('paraTela', q3.x, q3.y + 4, q3.z + 0.25); q = await dep('paraTela', q3.x, q3.y, q3.z + 0.25);
  await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.move(Math.max(4, Math.min(W - 4, a.x)), a.y, { steps: 8 }); await p.mouse.up(); let q4 = await um('quadro');
  ok(q4.y <= 6.31 - 0.35 - 0.015 && q4.y > q3.y, 'no fim da parede (base 3: o pilar em y = 6,31) ele para no canto', [q4.y]);
  await D(() => window.Planta.tresd.depurar.acao('movel-soltar')); /* etapa 4, parte 2: os quartos já nascem com TV de parede; o que se confere é que não entrou MAIS uma */
  const nTv = (await mv()).filter(i => i.k === 'tv_parede').length; await dep('colocar', 0, 2.0, 6.2, 90, 0); await poe('tv_parede'); let tv = (await mv()).filter(i => i.k === 'tv_parede').length > nTv ? await um('tv_parede') : null;
  ok(!tv && /parede/.test(await D(() => document.querySelector('.p3d-dica').textContent)), 'na parede da porta de correr e da janelinha não sobra 1,10 m livre: a TV não é posta em cima do vão (aviso)', tv || null);
  await dep('colocar', 0, 1.0, 2.8, 180, 6); await poe('tv_parede'); tv = await um('tv_parede');   // base 3: a parede oeste da sala, entre a porta da cozinha e o canto
  ok(tv && tv.pa === 1 && tv.r === 'sala', 'numa parede livre a TV de parede entra', tv && [tv.x, tv.y, tv.z]);
  const alc = await dep('alcance'); ok(alc.every(x => x.falta.length === 0), 'peças de parede e em cima de móveis não barram o caminho', alc.map(x => x.falta));

  console.log('— guardar e reabrir (v: 2), planta mudando, v: 1 antigo');
  const s2 = await D(() => JSON.stringify(window.estado.deco)), l2 = (await mv()).map(i => [i.k, i.r, i.x, i.y, i.z, i.em, i.pa, i.g]);
  ok(JSON.parse(s2).v === 2 && JSON.parse(s2).moveis.every(m => /^m\d+$/.test(m.id)), 'o deco emitido é v: 2, com id em cada móvel', s2.length);
  await D(s => sessionStorage.setItem('decoTeste', s), s2); await abre();
  ok(JSON.stringify((await mv()).map(i => [i.k, i.r, i.x, i.y, i.z, i.em, i.pa, i.g])) === JSON.stringify(l2), 'reabrindo, tudo volta igual: o abajur em cima do criado-mudo, os livros na bancada, o quadro e a TV na parede');
  await D(() => window.Planta.modelo.esticar(window.estado, 'a1', 'sala', 3, 2.3, { modo: 'so-parede', ponta: 'a' })); await atualiza();
  await D(() => window.Planta.modelo.inserirColuna(window.estado, 'a1', 'sala', 0, { dist: 1.2, larg: 0.3, prof: 0.2 })); await atualiza();
  let e = await dep('estado'); qd = await um('quadro'); ab = await um('abajur'); cm = await um('criado_mudo');
  ok(e.pronto && !e.erro && qd && (qd.oculto || Math.abs(qd.x - 2.98) < 0.03) && ab && (cm.oculto || (Math.abs(ab.x - cm.x) < 0.3 && ab.z > 0.5)), 'parede esticada e coluna nova: o quadro continua na parede dele e o abajur em cima do criado-mudo', [qd && [qd.x, qd.y, qd.oculto], ab && [ab.x, ab.y, ab.z]]);
  await D(() => { window.Planta.modelo.reiniciar(window.estado, window.Planta.BASE); }); await atualiza();
  ok(JSON.stringify((await mv()).map(i => [i.k, i.r, i.x, i.y, i.z, i.em, i.pa, i.g])) === JSON.stringify(l2), 'depois de Reiniciar a planta, tudo no lugar guardado');
  const v1 = { v: 1, sofa: 2, cores: [{ a: 'a1', r: 'sala', n: [0, 1], p: [0.485, 0], L: 0.97, c: 'grafite' }], moveis: [{ k: 'sofa2', a: 'a1', r: 'sala', x: 2.0, y: 3.2, g: 270 }, { k: 'mesa_centro', a: 'a1', r: 'sala', x: 2.0, y: 4.6, g: 0, m: 2 }] };
  await D(d => { window.estado.deco = d; window.Planta.tresd.atualizar(window.estado); }, v1); let l1 = await mv();
  ok(l1.length === 2 && l1[0].k === 'sofa2' && Math.abs(l1[0].x - 1.48) < 0.01 && l1[1].m === 2 && (await dep('estado')).sofa === 2 && (await dep('paredes')).filter(g => g.cor === 'grafite').length === 1, 'um deco v: 1 salvo antes continua sendo lido (móveis, modelo, sofás e cor)', l1.map(i => [i.k, i.x, i.y, i.id]));
  const grande = { v: 2, sofa: 1, cores: [], moveis: [] }; for (let k = 0; k < 150; k++) grande.moveis.push({ k: 'porta_retrato', a: 'a1', r: 'quarto_servico', x: 0.123 + (k % 10) * 0.151, y: 0.456 + Math.floor(k / 10) * 0.137, g: 345, id: 'm' + (k + 1), z: 0.525, em: 'm999999', w: 0.191, d: 0.071, m: 3 });
  for (let k = 0; k < 300; k++) grande.cores.push({ a: 'a1', r: 'quarto_servico', n: [-0.71, 0.71], p: [123.45, 123.45], L: 123.45, c: 'cinza_claro' });
  await D(d => { window.estado.deco = d; window.Planta.tresd.atualizar(window.estado); }, grande); await D(() => { const Dp = window.Planta.tresd.depurar; Dp.acao('sofa'); });
  const tam = await D(() => JSON.stringify(window.estado.deco).length), max = await D(() => window.Planta.modelo.MAX_DECO);
  ok(tam > 30000 && tam < max && (await dep('estado')).pronto, 'o maior deco possível (150 móveis e 300 cores, campos cheios) cabe em MAX_DECO', { tam, max });
  await D(() => { window.estado.deco = null; window.Planta.tresd.atualizar(window.estado); });

  console.log('— miniaturas do catálogo e etiqueta');
  await dep('colocar', 0, 1.0, 3.0, 90, -20); await D(() => window.Planta.tresd.depurar.acao('modo', 'moveis'));
  await p.waitForFunction(() => { const c = [...document.querySelectorAll('[data-peca] img')]; return c.length >= 8 && c.every(i => /^data:image\/png/.test(i.src) && i.naturalWidth > 60); }, null, { timeout: 180000, polling: 250 }).catch(() => {});   // a categoria aberta inteira (a sala tem 15 peças desde a 2ª leva)
  const mi = await D(() => [...document.querySelectorAll('[data-peca]')].map(c => { const i = c.querySelector('img'), r = c.getBoundingClientRect(); return [c.getAttribute('data-peca'), !!i && /^data:image\/png/.test(i.src) && i.naturalWidth > 60, Math.round(r.width), Math.round(r.height), c.textContent.length > 3]; }));
  ok(mi.length >= 8 && mi.every(m => m[1] && m[2] >= 44 && m[3] >= 44 && m[4]), 'cada peça do catálogo tem miniatura (desenho próprio) e nome, em alvo de 44 px ou mais', mi.filter(m => !m[1]).map(m => m[0]));
  await p.waitForFunction(() => { const S = window.Planta.tresd.depurar.interno.S3; return !S.bomba && Object.keys(S.minis).length >= 30; }, null, { timeout: 180000, polling: 300 });
  const tot = await D(() => { const S = window.Planta.tresd.depurar.interno.S3; return [Object.keys(S.minis).length, Object.keys(S.minis).filter(k => !S.minis[k])]; });
  ok(tot[1].length === 0 && tot[0] >= 34, 'todas as peças ganharam miniatura, aos poucos, guardadas em memória', tot);
  const fo = await D(() => { const f = document.getElementById('p3d-folha').getBoundingClientRect(), g = document.querySelector('.p3d-folha .p3d-grade'); return [Math.round(f.height), g.scrollWidth > g.clientWidth + 4 || g.scrollHeight > g.clientHeight + 4, Math.round(g.clientHeight)]; });
  ok(fo[0] <= H * 0.5 && (W > 520 || fo[1]), 'tela estreita: a fileira de miniaturas rola de lado e a folha não passa de metade da tela', fo);
  await D(() => { const Dp = window.Planta.tresd.depurar, S = Dp.interno.S3; S.sel = S.itens.find(i => i.k === 'sofa3'); S.pego = { dx: 0, dy: 0, x0: 0, y0: 0 }; S.ui.rotulo('Sala', innerWidth - 20, 150); });
  const rt = await D(() => { const r = document.querySelector('.p3d-rotulo').getBoundingClientRect(), l = document.querySelector('.p3d-lado').getBoundingClientRect(); return [Math.round(r.right), Math.round(l.left)]; });
  ok(rt[0] <= rt[1], 'a etiqueta do arraste não cai em cima da coluna de botões', rt);
  await D(() => { const S = window.Planta.tresd.depurar.interno.S3; S.pego = null; S.ui.rotulo(null); window.Planta.tresd.depurar.acao('modo', null); });
  ok(erros.length === 0, 'nenhum erro nem aviso no console', erros.slice(0, 4));
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO CERTO');
  await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error('ERRO DO TESTE', String(e.stack || e).slice(0, 900)); process.exit(1); });

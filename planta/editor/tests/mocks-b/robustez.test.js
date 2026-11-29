/* Casos de borda de Planta.desenho: svg escondido ao criar, dados mínimos ou estragados, duas vistas na mesma página,
   chamadas fora de ordem. Sem Planta.modelo (usa a geometria de reserva).  Uso: node robustez.test.js */
const { chromium } = require('playwright');
const path = require('path');
let falhas = 0, feitos = 0;
const ok = (c, nome, extra) => { feitos++; if (!c) falhas++; console.log((c ? '  ok   ' : '  FALHA ') + nome + (!c && extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 800, height: 600 } });
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  p.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
  await p.goto('file://' + path.join(__dirname, 'robustez.html'));
  const quadro = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

  let r = await p.evaluate(() => {
    const ret = (x0, y0, x1, y1) => [[x0, y0], [x0, y1], [x1, y1], [x1, y0]];
    window.E = { versaoBase: 1, medidas: {}, obs: {}, andares: [
      { id: 'm', nome: 'mínimo', comodos: [{ id: 'unico', nome: 'Único', piso: 40, pts: ret(0, 0, 4, 3) }] },
      { id: 'x', nome: 'estragado',
        comodos: [{ id: 'bom', nome: 'Bom', piso: 60, pts: ret(0, 0, 4, 3), rotulo: { pts: [[2, 1.5]] } }, { id: 'ruim', nome: 'Ruim', piso: 40, pts: [[0, 0], [NaN, 1], [2, 2]] }, { id: 'curto', nome: 'Curto', piso: 0, pts: [[0, 0], [1, 1]] }, null],
        areas: [{ id: 'fora', nome: null, tipo: 'outra', pts: ret(5, 0, 7, 3) }],
        aberturas: [{ id: 'p1', tipo: 'porta', pts: [[1, 3.075]] }, { id: 'p2', tipo: 'porta', pts: [[1, 3.075], [1.8, 3.075]], dob: 'a', lado: 1 }, { id: 'p3', tipo: 'misterio', pts: [[4.075, 1], [4.075, 2]] }, { id: 'p4', tipo: 'porta', pts: [[9, 9], [9, 9]] }],
        guardas: [{ id: 'g1', tipo: 'inventado', pts: [[5, 0], [7, 0]] }, { id: 'g2', tipo: 'vidro', pts: [[5, 3]] }],
        escadas: [{ id: 'e1' }, { id: 'e2', caixas: [{ pts: [[1, 1], [2, 2]] }, {}], linhas: [{ pts: [[1, 1.5], [2, 1.5]] }, { pts: [] }], seta: { pts: [[1.5, 1.1]] }, corrimao: null }, null],
        moveis: [{ id: 'm1', tipo: 'nave-espacial', pts: [[0.2, 0.2], [0.8, 0.6]], texto: 'treco' }, { id: 'm2', tipo: 'vaso', pts: [[3, 1]] }, { id: 'm3', tipo: 'pia', pts: [[3, 2]] }, { id: 'm4', tipo: 'piscina', pts: [[5.2, 0.5], [6.8, 2.5]] }, { id: 'm5' }, { id: 'm6', tipo: 'boxe', pts: [[0, 2], [0, 3], [1, 3]] }],
        rotulos: [{ id: 'r1', pts: [[2, 2.5]], texto: 'ok' }, { id: 'r2', pts: [[2, 2]] }, { id: 'r3', pts: [], texto: 'sem ponto' }, { id: 'r4', pts: [[1, 1]], texto: 123, tam: -5, rot: 'x', cor: 'rosa' }] }
    ] };
    const svg = document.getElementById('a');
    window.V = Planta.desenho.criar(svg, { T: 0.15 });
    const out = { viewBox: svg.getAttribute('viewBox') };
    V.previa({ id: 'p', nome: 'p', comodos: [] });                     // prévia antes de definir
    V.selecionar('nao-existe'); V.selecionarLado('unico', 99); V.modo('paredes'); V.modo('bobagem'); V.zoom(NaN); V.zoom(-1); V.enquadrar();
    V.definir(null, 'm'); V.definir(E, 'nao-existe');
    out.vazio = svg.querySelectorAll('.pl-base *').length;
    V.definir(E, 'm');
    out.minimo = svg.querySelectorAll('.pl-base polygon').length;
    out.modo = V.modo();
    return out;
  });
  ok(r.viewBox === null, 'viewBox do svg é retirado (a vista trabalha em px do elemento)', r.viewBox);
  ok(r.vazio === 0, 'definir(null) / andar inexistente: nada desenhado, sem erro', r.vazio);
  ok(r.minimo >= 3 && r.modo === 'paredes', 'andar mínimo (só um cômodo, sem as outras listas) desenha; modo inválido é ignorado', r);
  ok(erros.length === 0, 'chamadas fora de ordem não geram erro', erros);

  r = await p.evaluate(() => { const e0 = V.escala(); document.getElementById('caixa').style.display = 'block'; return new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => { const g = document.querySelector('#a .pl-pisos').getBoundingClientRect(), c = document.getElementById('caixa').getBoundingClientRect(); res({ e0, e1: V.escala(), dentro: g.left >= c.left && g.right <= c.right && g.top >= c.top && g.bottom <= c.bottom, larg: g.width }); }))); });
  ok(r.dentro && r.larg > 150 && r.e1 !== r.e0, 'svg escondido ao criar: enquadra sozinho quando aparece', r);

  erros.length = 0;
  r = await p.evaluate(() => {
    V.modo('medidas'); V.definir(E, 'x');
    const s = document.getElementById('a');
    return { pisos: s.querySelectorAll('.pl-pisos polygon[data-regiao]').length, nomes: [...s.querySelectorAll('.pl-nome')].map(g => g.dataset.regiao), etq: s.querySelectorAll('.pl-etq').length,
      vaso: s.querySelectorAll('.pl-vaso').length, piscina: s.querySelectorAll('.pl-piscina').length, caixa: s.querySelectorAll('.pl-caixa').length, folha: s.querySelectorAll('.pl-folha').length,
      p60: !!s.querySelector('pattern[id$="g60"]'), txt: [...s.querySelectorAll('.pl-rotulos text, .pl-rotulos-moveis text')].map(t => t.textContent) };
  });
  ok(r.pisos === 1 && r.nomes.join() === 'bom,fora', 'dados estragados: o que é válido desenha, o resto é pulado', r);
  ok(r.etq === 8 && r.vaso === 1 && r.piscina === 1 && r.caixa === 1 && r.p60, 'etiquetas, vaso, piscina, móvel de tipo desconhecido (vira caixa) e piso de 60 cm', r);
  ok(r.txt.indexOf('ok') >= 0 && r.txt.indexOf('123') >= 0 && r.txt.indexOf('treco') >= 0 && r.txt.indexOf('sem ponto') < 0, 'rótulos: texto numérico vira texto; sem ponto é pulado; texto de móvel aparece', r.txt);
  ok(erros.length === 0, 'dados estragados não geram erro no console', erros);

  r = await p.evaluate(() => {
    const V2 = Planta.desenho.criar(document.getElementById('s2'));
    V2.definir(E, 'm');
    const ids = sel => [...document.querySelectorAll(sel + ' pattern')].map(q => q.id);
    const a = ids('#a'), c = ids('#s2'), u = document.querySelector('#s2 .pl-pisos polygon[fill^="url("]').getAttribute('fill');
    const dup = a.filter(q => c.indexOf(q) >= 0).length, existe = !!document.getElementById(u.slice(5, -1)) && document.getElementById(u.slice(5, -1)).closest('svg').id === 's2';
    const n = []; V2.on('toque', d => n.push(d)).on('toque', d => n.push(d)); const fn = () => n.push('x'); V2.on('toque', fn); V2.off('toque', fn);
    const t = V2.paraTela(2, 1.5), svg = document.getElementById('s2'), ev = (tipo) => svg.dispatchEvent(new PointerEvent(tipo, { pointerId: 5, pointerType: 'touch', clientX: t.x, clientY: t.y, bubbles: true }));
    ev('pointerdown'); ev('pointerup');
    const w = V2.paraMundo(t.x, t.y);
    V2.centrar(0, 0, 50); const o = V2.paraTela(0, 0), b = svg.getBoundingClientRect();
    V2.destruir(); V2.destruir();
    return { dup, existe, n, w, centro: [o.x - b.left - b.width / 2, o.y - b.top - b.height / 2], resto: svg.children.length, estilo: svg.getAttribute('style') || '', outro: document.querySelectorAll('#a .pl-base *').length };
  });
  ok(r.dup === 0 && r.existe, 'duas vistas na mesma página: ids dos padrões não se misturam', r);
  ok(r.n.length === 2 && r.n[0].regiaoId === 'unico' && r.n.indexOf('x') < 0, 'on() encadeável, dois ouvintes recebem, off() tira', r.n);
  ok(Math.abs(r.w.x - 2) < 1e-6 && Math.abs(r.w.y - 1.5) < 1e-6 && Math.abs(r.centro[0]) < 0.6 && Math.abs(r.centro[1]) < 0.6, 'paraTela/paraMundo são inversas; centrar() põe o ponto no meio', r);
  ok(r.resto === 0 && r.estilo.indexOf('touch-action') < 0 && r.outro > 10, 'destruir() (duas vezes) limpa só a sua vista', r);

  r = await p.evaluate(() => {
    const logs = []; const orig = console.error; console.error = (...a) => logs.push(String(a[0]));
    let chegou = 0; V.on('toque', () => { throw new Error('ouvinte quebrado'); }); V.on('toque', () => { chegou++; });
    const svg = document.getElementById('a'), t = V.paraTela(2, 1.5), ev = (tipo) => svg.dispatchEvent(new PointerEvent(tipo, { pointerId: 6, pointerType: 'touch', clientX: t.x, clientY: t.y, bubbles: true }));
    ev('pointerdown'); ev('pointerup'); ev('pointerdown'); ev('pointerup');
    console.error = orig;
    return { chegou, logs: logs.length };
  });
  ok(r.chegou === 2 && r.logs === 2, 'ouvinte que lança erro não derruba os outros nem os gestos seguintes', r);

  await b.close();
  console.log(`\n${feitos - falhas} de ${feitos} verificações passaram` + (falhas ? `  (${falhas} FALHAS)` : ''));
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

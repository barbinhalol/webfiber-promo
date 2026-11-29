/* Leitura dos textos: nomes dentro do cômodo (sem cruzar parede nem outro texto) em vários zooms, fontes, repetições
   de nome de área, enquadramento pela caixa da planta, e os três estados da etiqueta (estimada, confirmada,
   desatualizada) com o valor anotado em lado inclinado.   Uso: node nomes.test.js [mock|real] [css]
   (com "css" usa as variáveis e as fontes do style.css de verdade) */
const { chromium } = require('playwright');
const path = require('path');
const fonte = process.argv[2] || 'real', css = process.argv[3] === 'css';
let falhas = 0, feitos = 0;
const ok = (c, nome, extra) => { feitos++; if (!c) falhas++; console.log((c ? '  ok   ' : '  FALHA ') + nome + (!c && extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };

/* roda na página: caixa de cada texto visível e se ela cruza alguma borda de cômodo/área */
function medirTextos() {
  const svg = document.getElementById('planta'), M = Planta.modelo, andar = estado.andares.find(a => document.querySelector('#planta .pl-nome[data-regiao="' + (a.comodos[0] || {}).id + '"]'));
  const regs = andar.comodos.concat(andar.areas);
  const tela = p => { const t = vista.paraTela(p[0], p[1]); return [t.x, t.y]; };
  const pol = regs.map(r => ({ id: r.id, P: r.pts.map(tela) }));
  const dentro = (P, x, y) => { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) d = !d; } return d; };
  const segRet = (a, b, r) => { let t0 = 0, t1 = 1; const d = [b[0] - a[0], b[1] - a[1]], lo = [r.x0, r.y0], hi = [r.x1, r.y1]; for (let k = 0; k < 2; k++) { if (d[k] === 0) { if (a[k] < lo[k] || a[k] > hi[k]) return false; } else { let u = (lo[k] - a[k]) / d[k], w = (hi[k] - a[k]) / d[k]; if (u > w) [u, w] = [w, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, w); if (t0 > t1) return false; } } return true; };
  const visivel = el => { for (let e = el; e && e !== svg; e = e.parentNode) { if (e.style && e.style.display === 'none') return false; } return true; };
  const caixaDe = els => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; els.forEach(t => { const b = t.getBoundingClientRect(); x0 = Math.min(x0, b.left); y0 = Math.min(y0, b.top); x1 = Math.max(x1, b.right); y1 = Math.max(y1, b.bottom); }); return { x0, y0, x1, y1 }; };
  const nomes = [], cruzam = [], escondidos = [];
  document.querySelectorAll('#planta .pl-nome').forEach(g => {
    const id = g.dataset.regiao, ts = [...g.querySelectorAll('text')].filter(visivel), selo = g.querySelector('.pl-selo');
    if (!visivel(g) || (!ts.length && !selo)) { escondidos.push(id); return; }
    const partes = ts.slice(); if (selo) partes.push(selo);
    const c = caixaDe(partes), nome = ts.filter(t => !t.classList.contains('pl-area') && !t.closest('.pl-selo'));
    /* a caixa do DOM inclui a altura inteira da linha e o contorno claro das letras: desconta 3 px de cada lado */
    const r = { x0: c.x0 + 3, y0: c.y0 + 3, x1: c.x1 - 3, y1: c.y1 - 3 }, P = pol.find(q => q.id === id).P;
    let cruza = !dentro(P, (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2);
    pol.forEach(q => { for (let i = 0; i < q.P.length && !cruza; i++) { if (segRet(q.P[i], q.P[(i + 1) % q.P.length], r)) cruza = true; } });
    const fs = nome.length ? parseFloat(getComputedStyle(nome[0]).fontSize) * (nome[0].getBoundingClientRect().height / nome[0].getBBox().height) : 0;
    nomes.push({ id, txt: nome.map(t => t.textContent).join(' '), linhas: nome.length, area: ts.some(t => t.classList.contains('pl-area')), sigla: nome.some(t => t.closest('.pl-sigla')), px: +fs.toFixed(1), caixa: r });
    if (cruza) cruzam.push(id);
  });
  const rot = [...document.querySelectorAll('#planta .pl-rotulos > g, #planta .pl-rotulos-moveis > g')].filter(visivel).map(g => { const b = g.getBoundingClientRect(); return { txt: g.textContent, de: g.dataset.de || null, giro: /rotate/.test(g.getAttribute('transform') || ''), caixa: { x0: b.left + 3, y0: b.top + 3, x1: b.right - 3, y1: b.bottom - 3 }, cx: b.left + b.width / 2, cy: b.top + b.height / 2 }; });
  const sobre = [];
  const todos = nomes.map(n => ({ t: n.txt || n.id, c: n.caixa })).concat(rot.filter(r => !r.giro).map(r => ({ t: r.txt, c: r.caixa })));
  for (let i = 0; i < todos.length; i++) for (let j = i + 1; j < todos.length; j++) { const a = todos[i].c, b = todos[j].c; if (a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0) sobre.push(todos[i].t + ' × ' + todos[j].t); }
  return { nomes, cruzam, escondidos, sobre, rot: rot.map(r => ({ txt: r.txt, de: r.de, cx: r.cx, cy: r.cy })), escala: vista.escala() };
}

(async () => {
  const b = await chromium.launch();
  for (const tela of [{ nome: 'celular 400×820', v: { width: 400, height: 820 }, toque: true }, { nome: 'PC 1280×800', v: { width: 1280, height: 800 } }]) {
    const ctx = await b.newContext({ viewport: tela.v, hasTouch: !!tela.toque, isMobile: !!tela.toque, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    const erros = [];
    p.on('pageerror', e => erros.push(e.message));
    for (const andar of ['a1', 'a2']) {
      await p.goto('file://' + path.join(__dirname, 'teste.html') + `?dados=${fonte}&modelo=${fonte}&barra=0&andar=${andar}&demo=1${css ? '&css=real' : ''}`);
      await p.waitForFunction('window.PRONTO === true');
      await p.waitForTimeout(css ? 900 : 100);
      console.log(`\n== ${tela.nome} · ${andar} · ${fonte}${css ? ' · tema e fontes do style.css' : ''} ==`);
      for (const z of [1, 1.5, 2.4, 4]) {
        await p.evaluate(z => { vista.enquadrar(); if (z !== 1) vista.zoom(z); }, z);
        for (const modo of ['ver', 'medidas']) {
          await p.evaluate(m => vista.modo(m), modo);
          const r = await p.evaluate(medirTextos);
          if (process.env.VER && z === 1 && modo === 'ver') console.log('     ', r.nomes.map(n => n.txt + (n.area ? '+área' : '') + ' ' + n.px + 'px').join(' · '), '| escondidos:', r.escondidos.join(','), '| rótulos:', r.rot.map(q => q.txt).join(' · '));
          const pequenos = r.nomes.filter(n => n.px && n.px < 8.8);
          ok(r.cruzam.length === 0, `zoom ×${z} ${modo}: nenhum nome cruza parede (${r.nomes.length} à vista, ${r.escondidos.length} escondidos, ${r.nomes.filter(n => n.sigla).length} em sigla)`, r.cruzam);
          ok(r.sobre.length === 0, `zoom ×${z} ${modo}: nenhum texto em cima de outro`, r.sobre);
          ok(pequenos.length === 0, `zoom ×${z} ${modo}: nenhum nome abaixo de 9 px`, pequenos.map(n => [n.id, n.px]));
          if (modo === 'ver') {
            const porArea = {};
            r.rot.filter(q => q.de).forEach(q => { (porArea[q.de] = porArea[q.de] || []).push(q); });
            let perto = 0;
            Object.keys(porArea).forEach(id => { const n = r.nomes.find(q => q.id === id), pts = porArea[id].map(q => [q.cx, q.cy]); if (n) pts.push([(n.caixa.x0 + n.caixa.x1) / 2, (n.caixa.y0 + n.caixa.y1) / 2]); for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) < 160) perto++; });
            ok(perto === 0, `zoom ×${z}: nome de área não se repete a menos de 170 px (${r.rot.filter(q => q.de).length} repetições à vista)`, perto);
          }
          if (z === 4 && modo === 'ver') ok(r.escondidos.length === 0 && r.nomes.every(n => !n.sigla), 'de perto todos os nomes aparecem por inteiro', [r.escondidos, r.nomes.filter(n => n.sigla).map(n => n.id)]);
        }
      }
      /* enquadramento: a caixa da planta encosta nas margens (≈ 12 px); a folha pode sangrar */
      const e = await p.evaluate(() => { vista.modo('ver'); vista.enquadrar(); const M = Planta.modelo, a = estado.andares.find(q => document.querySelector('#planta .pl-nome[data-regiao="' + q.comodos[0].id + '"]')), c = M.caixa(a), T = 0.21, p0 = vista.paraTela(c.x0 - T, c.y1 + T), p1 = vista.paraTela(c.x1 + T, c.y0 - T), f = document.querySelector('#planta .pl-folha').getBoundingClientRect(); return { esq: p0.x, topo: p0.y, dir: innerWidth - p1.x, base: innerHeight - p1.y, folha: [f.left, innerWidth - f.right, f.top, innerHeight - f.bottom], s: vista.escala() }; });
      const menor = Math.min(e.esq, e.dir, e.topo, e.base), justo = Math.min(Math.max(e.esq, e.dir), Math.max(e.topo, e.base));
      ok(Math.abs(menor - 12) < 1.5 && justo < 13.5, `enquadrar(): planta inteira com 12 px de margem na direção que aperta (${e.s.toFixed(1)} px/m)`, e);
      ok(Math.min.apply(null, e.folha) < 0, 'a folha de papel sangra para fora da tela (não entra na conta)', e.folha);
      if (andar === 'a1' && css) {
        const f = await p.evaluate(() => { const n = document.querySelector('#planta .pl-nome[data-regiao="sala"]'), t = [...n.querySelectorAll('text')].find(q => q.parentNode.style.display !== 'none' && !q.classList.contains('pl-area') && !q.closest('.pl-selo')), a = n.querySelector('.pl-area'), cs = getComputedStyle(document.documentElement), q = s => s.replace(/["'\s]/g, ''); return { nome: q(getComputedStyle(t).fontFamily) === q(cs.getPropertyValue('--pl-fonte')), peso: getComputedStyle(t).fontWeight, esp: parseFloat(getComputedStyle(t).letterSpacing), area: q(getComputedStyle(a).fontFamily) === q(cs.getPropertyValue('--pl-fonte-num')), caixaAlta: t.textContent === t.textContent.toUpperCase() }; });
        ok(f.nome && +f.peso >= 600 && +f.peso <= 700 && f.esp > 0 && f.caixaAlta, 'nome do cômodo em --pl-fonte, peso 600–700, caixa alta com leve espaçamento', f);
        ok(f.area, 'a área (m²) usa --pl-fonte-num');
      }
      if (andar === 'a1') {
        const m = await p.evaluate(() => {
          estado.medidas = { 'a1:suite:2': { valor: 1.4, confirmada: true }, 'a1:quarto2:1': { valor: 3.4, confirmada: true }, 'a1:quarto2:3': { valor: 3.52, confirmada: false, desatualizada: true } };
          redefinir(); vista.modo('medidas'); vista.centrar(5.8, 4.2, 150);
          const le = (r, i) => { const g = document.querySelector('#planta .pl-etq[data-regiao="' + r + '"][data-lado="' + i + '"]'); return g ? { txt: g.textContent, cls: g.getAttribute('class'), vis: g.style.display !== 'none', visto: !!g.querySelector('.pl-etq-visto'), aviso: !!g.querySelector('.pl-etq-aviso'), corAviso: g.querySelector('.pl-etq-aviso') ? g.querySelector('circle').style.fill : '' } : null; };
          return { inclinado: le('suite', 2), conf: le('quarto2', 1), desat: le('quarto2', 3), est: le('quarto2', 0) };
        });
        ok(m.inclinado && m.inclinado.vis && /1,40\s*m/.test(m.inclinado.txt) && m.inclinado.txt.indexOf('≈') < 0 && m.inclinado.visto, 'lado inclinado com medida anotada mostra o valor anotado (1,40 m ✓; o desenho tem 1,34)', m.inclinado);
        ok(m.conf && /pl-etq-ok/.test(m.conf.cls) && m.conf.visto && !m.conf.aviso, 'confirmada: ✓', m.conf);
        ok(m.desat && /pl-etq-desat/.test(m.desat.cls) && m.desat.aviso && !m.desat.visto && /^≈3,40/.test(m.desat.txt) && /--pl-alerta/.test(m.desat.corAviso), 'desatualizada: sinal próprio ("!" em --pl-alerta) e o comprimento do desenho com ≈', m.desat);
        ok(m.est && /pl-etq-est/.test(m.est.cls) && !m.est.aviso && !m.est.visto, 'estimada: sem sinal', m.est);
        /* cômodo com observações (selo junto do nome) e medida confirmada: no enquadramento o nome não tira o lugar da etiqueta */
        const q = await p.evaluate(() => {
          estado.obs['a1:quarto2'] = [{ id: 'n9', texto: 'x', criada: '2026-01-01T00:00:00Z', editada: null }];
          estado.medidas = { 'a1:quarto2:1': { valor: 3.4, confirmada: true } };
          redefinir(); vista.modo('medidas'); vista.enquadrar();
          const g = document.querySelector('#planta .pl-etq[data-regiao="quarto2"][data-lado="1"]'), n = document.querySelector('#planta .pl-nome[data-regiao="quarto2"]');
          return { etq: g && g.style.display !== 'none', nome: n.style.display !== 'none', selo: !!n.querySelector('.pl-selo') };
        });
        ok(q.etq && q.nome && q.selo, 'modo medidas: nome com selo e etiqueta confirmada convivem no mesmo cômodo', q);
      }
    }
    ok(erros.length === 0, 'nenhum erro de página', erros);
    await ctx.close();
  }
  await b.close();
  console.log(`\n${feitos - falhas} de ${feitos} verificações passaram` + (falhas ? `  (${falhas} FALHAS)` : ''));
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

// colunas (dentes no polígono do cômodo) sem buraco nem face solta: teste em Node da leitura da planta, com o modelo de verdade.
// uso: node coluna.test.js
globalThis.window = globalThis;
require('../../js/dados.js'); const M = require('../../js/modelo.js'); require('../../js/tresd.js');
const P = globalThis.Planta, I = P.tresd._interno, T = P.BASE.T;
let falhas = 0; const ok = (c, n, x) => { if (!c) falhas++; console.log((c ? '  ok   ' : '  FALHA') + ' ' + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function distSeg(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy; let t = l2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); }
function conferir(A, nome) {
  const soltas = [], curtas = A.faces.filter(f => f.comp < 0.003).length, descobertos = [];
  /* ponta solta = ponta de face sem outra face que comece ali (3 mm) NEM passe ali (12 mm). A 2ª condição entrou com a base 3: a parede
     inclinada da suíte e a do banho da suíte têm 1° de diferença, e as faces de fora das duas se encontram com um degrau de 5 a 10 mm (não é fresta) */
  const dSeg = (g, p) => { const dx = g.b[0] - g.a[0], dy = g.b[1] - g.a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p[0] - g.a[0]) * dx + (p[1] - g.a[1]) * dy) / l2)) : 0; return Math.hypot(p[0] - g.a[0] - dx * t, p[1] - g.a[1] - dy * t); };
  A.faces.forEach((f, i) => [f.a, f.b].forEach(p => { if (!A.faces.some((g, j) => j !== i && (dist(g.a, p) < 0.003 || dist(g.b, p) < 0.003 || dSeg(g, p) < 0.012))) soltas.push([+p[0].toFixed(3), +p[1].toFixed(3), f.frente ? f.frente.id : 'fora']); }));
  A.comodos.forEach(c => c.pts.forEach((a, k) => { const b = c.pts[(k + 1) % c.pts.length]; [0.2, 0.5, 0.8].forEach(t => { const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (!A.faces.some(f => (f.frente === c || (f.frente && f.frente.interno)) && distSeg(p, f.a, f.b) < 0.002)) descobertos.push([c.id, k, t]); /* o lavabo fica dentro da sala: ali a face é dele */ }); }));
  ok(!soltas.length && !curtas && !descobertos.length, nome + ': faces fechadas (sem ponta solta), sem face minúscula, toda parede do cômodo coberta', soltas.length || curtas || descobertos.length ? { soltas: soltas.slice(0, 6), curtas, descobertos: descobertos.slice(0, 6) } : undefined);
  return A.faces.filter(f => !f.frente).length;
}
const base = M.novoEstado(P.BASE), A0 = I.analisarAndar(base.andares[0], T), fora0 = conferir(A0, 'planta sem coluna (1º andar)'), fora1 = conferir(I.analisarAndar(base.andares[1], T), 'planta sem coluna (2º andar)');
const casos = [
  ['a1', 'quarto2', 0, { dist: 1, larg: 0.3, prof: 0.2 }, 'coluna do pedido (30 × 20 cm, parede com o banho social)'],
  ['a1', 'quarto2', 0, { dist: 1, larg: 0.05, prof: 0.05 }, 'coluna mínima 5 × 5 cm'],
  ['a1', 'quarto2', 0, { dist: 0.6, larg: 0.6, prof: 0.6 }, 'coluna 60 × 60 cm'],
  ['a1', 'quarto2', 0, { dist: 0, larg: 0.25, prof: 0.4 }, 'coluna no canto (encostada)'],
  ['a1', 'quarto2', 1, { dist: 1.2, larg: 0.12, prof: 0.5 }, 'coluna fina e funda (12 × 50 cm) na parede do papel'],
  ['a1', 'suite', 0, { dist: 1.5, larg: 0.4, prof: 0.1 }, 'coluna rasa (40 × 10 cm) na suíte, parede com a sala'],
  ['a1', 'sala', 3, { dist: 0.02, larg: 0.12, prof: 0.3 }, 'coluna na parede de fora da sala (fachada norte; base 3: só há 16 cm de parede cega antes da janelinha)'],
  ['a1', 'cozinha', 2, { dist: 3.0, larg: 0.5, prof: 0.14 }, 'coluna na parede de fora da cozinha (fachada oeste; base 3: é o lado 2, o lado 0 é o pilar do canto)'],
  ['a2', 'sala_sup', 1, { dist: 1.0, larg: 0.3, prof: 0.3 }, 'coluna na sala de cima'],
  ['a2', 'quarto_sup', 0, { dist: 0, larg: 0.14, prof: 0.45 }, 'coluna de canto no quarto de cima']
];
casos.forEach(c => {
  const est = M.novoEstado(P.BASE), r = M.inserirColuna(est, c[0], c[1], c[2], c[3]);
  if (!r || !r.ok) { console.log('  (pulado: o modelo recusou) ' + c[4] + ' ' + JSON.stringify(r && (r.texto || r.motivo))); return; }
  const k = c[0] === 'a1' ? 0 : 1, A = I.analisarAndar(est.andares[k], T), nf = conferir(A, c[4]), reg = A.comodos.find(q => q.id === c[1]), ori = (k ? base.andares[1] : base.andares[0]).comodos.find(q => q.id === c[1]);
  ok(nf === (k ? fora1 : fora0), '   a fachada não ganhou nem perdeu faces (a coluna não vira nicho por fora)', { antes: k ? fora1 : fora0, depois: nf });
  // o miolo da coluna é parede: pontos que estavam no cômodo antes e não estão mais têm de ser sólidos
  let ocos = 0, n = 0; const cx = A.caixa;
  for (let x = cx.x0; x < cx.x1; x += 0.02) for (let y = cx.y0; y < cx.y1; y += 0.02) { if (A0 && k === 0 ? A0.comodoEm(x, y) && A0.comodoEm(x, y).id === c[1] && !A.comodoEm(x, y) : false) { n++; if (!A.solido(x, y)) ocos++; } }
  if (k === 0) ok(n > 0 && ocos === 0, '   o miolo da coluna é maciço', { pontos: n, ocos });
  const esc = I.analisarEscada(est.andares[0], est.andares[1], I.analisarAndar(est.andares[0], T), I.analisarAndar(est.andares[1], T));
  ok(!!esc && esc.n1 === 2 && esc.nw === 4 && esc.n2 === 8, '   a escada continua 2 + 4 + 8 degraus');
});
const e = I.analisarEscada(base.andares[0], base.andares[1], A0, I.analisarAndar(base.andares[1], T));
console.log('escada: 1º lance de y = ' + e.B1.y1 + ' a ' + e.B1.y0 + ' (' + e.n1 + ' degraus de ' + (e.len1 / e.n1 * 100).toFixed(1) + ' cm), leque ' + e.nw + ', 2º lance ' + e.n2 + ' de ' + (e.len2 / e.n2 * 100).toFixed(1) + ' cm; espelho ' + (e.h * 100).toFixed(1) + ' cm; forro sobre o lavabo: ' + [1.3, 0.62, 0.3].map(x => 'x=' + x + ' → ' + e.forro(2.1 - x).toFixed(2) + ' m').join(', '));
console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO CERTO'); process.exit(falhas ? 1 : 0);

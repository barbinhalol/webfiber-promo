// teste em Node da leitura da planta (sem WebGL): node tests/mocks-e/analise.test.js [real]
const path = require('path'), fs = require('fs');
globalThis.window = globalThis;
const real = process.argv[2] === 'real';
require(real ? '../../js/dados.js' : './dados-mock.js');
require('../../js/tresd.js');
const P = globalThis.Planta, I = P.tresd._interno, B = P.BASE;
const an = B.andares.map(a => I.analisarAndar(a, B.T));
const esc = I.analisarEscada(B.andares[0], B.andares[1], an[0], an[1]);
let svg = [];
an.forEach((A, k) => {
  const c = A.caixa, S = 70, W = (c.x1 - c.x0 + 2) * S, H = (c.y1 - c.y0 + 2) * S, X = x => ((x - c.x0 + 1) * S).toFixed(1), Y = y => ((c.y1 + 1 - y) * S).toFixed(1);
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#fff"/>`];
  A.areas.forEach(r => o.push(`<polygon points="${r.pts.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}" fill="#f6eed8"/>`));
  A.comodos.forEach(r => o.push(`<polygon points="${r.pts.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}" fill="${r.interno ? '#dde8f5' : '#f1f1f1'}"/>`));
  A.faces.forEach(f => {
    o.push(`<line x1="${X(f.a[0])}" y1="${Y(f.a[1])}" x2="${X(f.b[0])}" y2="${Y(f.b[1])}" stroke="${f.frente ? '#222' : '#c22'}" stroke-width="2"/>`);
    const mx = (f.a[0] + f.b[0]) / 2, my = (f.a[1] + f.b[1]) / 2;
    o.push(`<line x1="${X(mx)}" y1="${Y(my)}" x2="${X(mx + f.nx * 0.08)}" y2="${Y(my + f.ny * 0.08)}" stroke="#090" stroke-width="1.5"/>`);
  });
  A.colisao.forEach(s => o.push(`<line x1="${X(s[0])}" y1="${Y(s[1])}" x2="${X(s[2])}" y2="${Y(s[3])}" stroke="#06c" stroke-width="5" stroke-opacity=".35"/>`));
  A.vaos.forEach(v => o.push(`<line x1="${X(v.a[0])}" y1="${Y(v.a[1])}" x2="${X(v.b[0])}" y2="${Y(v.b[1])}" stroke="${v.tipo === 'porta' ? (v.trancada ? '#000' : '#e80') : v.tipo === 'correr' ? '#0aa' : '#a0f'}" stroke-width="3"/>`));
  if (esc) {
    o.push(`<polygon points="${esc.poli.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}" fill="rgba(255,120,0,.18)" stroke="#f70"/>`);
    (k ? esc.barra2 : esc.barra1).forEach(s => o.push(`<line x1="${X(s[0])}" y1="${Y(s[1])}" x2="${X(s[2])}" y2="${Y(s[3])}" stroke="#f0f" stroke-width="3" stroke-dasharray="4 3"/>`));
    o.push(`<polyline points="${esc.caminho.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}" fill="none" stroke="#070" stroke-dasharray="2 3"/>`);
  }
  o.push('</svg>');
  fs.writeFileSync(path.join(__dirname, 'saida', 'analise-' + A.id + '.svg'), o.join('\n'));
  console.log(A.id, 'faces', A.faces.length, 'vaos', A.vaos.length, 'colisao', A.colisao.length, 'luz', A.luz.length);
  A.vaos.forEach(v => console.log('  ', v.id, v.tipo, 'faces', v.faces.length, 'd', v.d0.toFixed(3), v.d1.toFixed(3), 'P', v.ladoP && v.ladoP.id, 'N', v.ladoN && v.ladoN.id, v.trancada ? 'TRANCADA' : '', v.externa ? 'ext' : ''));
});
if (esc) console.log('escada', JSON.stringify({ B1: esc.B1, C: esc.C, B2: esc.B2, d1: esc.d1, d2: esc.d2, piv: esc.piv, n1: esc.n1, nw: esc.nw, n2: esc.n2, h: +esc.h.toFixed(4), leq: esc.leq.map(a => +(a * 180 / Math.PI).toFixed(1)), W1: esc.W1, W2: esc.W2, len1: esc.len1, len2: esc.len2, baixo: esc.baixo, cima: esc.cima }));
else console.log('SEM ESCADA');

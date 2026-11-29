/* Desenho de conferência (agente D): transforma um Andar de Planta.BASE num SVG, repetindo passo a passo o que
   ref/planta_1andar.py e ref/planta_2andar_v3.py fazem (mesma escala, mesmas margens, mesmas primitivas).
   Serve para (1) comparar primitiva por primitiva com ref/*.svg e (2) gerar um PNG para comparar no olho com ref/*.png.
   NÃO é o desenho do editor (esse é o js/desenho.js, do agente B). */
'use strict';

const S = 100;
const MX = 40, MT = 110;
/* cada croqui tem a sua moldura (XMIN, XMAX, YMIN, YMAX dos scripts) */
const LIMITES = {
  a1: { XMIN: -3.9, XMAX: 10.2, YMIN: -1.3, YMAX: 9.25 },      // ref/planta_1andar.py
  a2: { XMIN: -4.75, XMAX: 9.7, YMIN: -1.5, YMAX: 8.2 }        // ref/planta_2andar_v3.py
};
const REF = { a1: 'planta_1andar', a2: 'planta_2andar_v3' };
const WALL = '#2c2c34', INK = '#1d1d22', MUTED = '#6b6b78', BLUE = '#3a8fc9', OCHRE = '#c9a24a', STONE = '#8a6a48', ST = '#8b8b95';
const COR = { tinta: INK, apagado: MUTED, azul: BLUE, ocre: '#8a6d1f', pedra: STONE };

const r1 = (v) => Math.round(v * 10) / 10;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

function moldura(andarId) {
  const L = LIMITES[andarId];
  const W = Math.trunc((L.XMAX - L.XMIN) * S + 2 * MX);
  const PLAN_H = Math.trunc((L.YMAX - L.YMIN) * S);
  return { W, PLAN_H, H: MT + PLAN_H, HREF: MT + PLAN_H + 400,
           X: (x) => r1((x - L.XMIN) * S + MX), Y: (y) => r1((L.YMAX - y) * S + MT) };
}

function desenharAndar(base, andar, opts) {
  opts = opts || {};
  const T = base.T;
  const { W, H, X, Y } = moldura(andar.id);
  const pts = (p) => p.map(([a, b]) => X(a) + ',' + Y(b)).join(' ');
  const o = [];
  const A = (s) => o.push(s);
  const segundo = andar.id === 'a2';

  A(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Inter, Segoe UI, Helvetica, Arial, sans-serif">`);
  A('<defs>');
  for (const [n, sz] of [['g40', 0.4], ['g30', 0.3]]) {
    const p = sz * S;
    A(`<pattern id="${n}" width="${p}" height="${p}" patternUnits="userSpaceOnUse" x="${X(0)}" y="${Y(0.9)}"><path d="M ${p} 0 L 0 0 0 ${p}" fill="none" stroke="#c9c9d2" stroke-width="1"/></pattern>`);
  }
  A('<pattern id="gv" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M 30 0 L 0 0 0 30" fill="none" stroke="#dccfa8" stroke-width="1"/></pattern>');
  A(`<pattern id="gt" width="40" height="40" patternUnits="userSpaceOnUse" x="${X(3.15)}" y="${Y(-0.25)}"><path d="M 40 0 L 0 0 0 40" fill="none" stroke="#d3c9a8" stroke-width="1"/></pattern>`);
  A('<pattern id="dk" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="#6f5846"/><line x1="0" y1="0" x2="0" y2="14" stroke="#4d3c2f" stroke-width="2"/></pattern>');
  A(`<marker id="seta" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="${INK}"/></marker>`);
  A('</defs>');
  A(`<rect width="${W}" height="${H}" fill="#fbfaf7"/>`);
  if (opts.titulo) A(`<text x="${MX}" y="46" font-size="30" font-weight="700" fill="${INK}">${esc(opts.titulo)}</text>`);

  /* áreas externas */
  for (const a of andar.areas) {
    A(`<polygon points="${pts(a.pts)}" fill="${a.tipo === 'terraco' ? '#f1ead8' : '#f4ecd6'}"/>`);
    A(`<polygon points="${pts(a.pts)}" fill="url(#${a.tipo === 'terraco' ? 'gt' : 'gv'})"/>`);
  }
  /* paredes por fora de cada cômodo, depois o piso por cima; cômodos internos por último */
  const parede = (r) => A(`<polygon points="${pts(r.pts)}" fill="none" stroke="${WALL}" stroke-width="${2 * T * S}" stroke-linejoin="miter"/>`);
  const piso = (r) => {
    A(`<polygon points="${pts(r.pts)}" fill="#ffffff"/>`);
    A(`<polygon points="${pts(r.pts)}" fill="${r.piso ? 'url(#g' + r.piso + ')' : '#eef1f3'}"/>`);
  };
  const fora = andar.comodos.filter((r) => !r.interno), dentro = andar.comodos.filter((r) => r.interno);
  fora.forEach(parede); fora.forEach(piso);
  dentro.forEach((r) => { parede(r); piso(r); });

  const linha = (p, cor, w, dash) => A(`<polyline points="${pts(p)}" fill="none" stroke="${cor}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`);
  /* guarda-corpos e muros */
  const GUARDA = { mureta: [OCHRE, 9], vidro: [BLUE, 4], pedra: [STONE, 13], parede: [WALL, 14] };
  for (const g of andar.guardas) linha(g.pts, GUARDA[g.tipo][0], GUARDA[g.tipo][1]);

  /* aberturas */
  for (const ab of andar.aberturas) {
    const [[x0, y0], [x1, y1]] = ab.pts;
    const horiz = Math.abs(y1 - y0) < 1e-6, half = 0.1;
    if (!horiz && Math.abs(x1 - x0) > 1e-6) {          // parede inclinada
      A(`<line x1="${X(x0)}" y1="${Y(y0)}" x2="${X(x1)}" y2="${Y(y1)}" stroke="#ffffff" stroke-width="${2 * half * S}"/>`);
      A(`<line x1="${X(x0)}" y1="${Y(y0)}" x2="${X(x1)}" y2="${Y(y1)}" stroke="${BLUE}" stroke-width="5"/>`);
      continue;
    }
    if (horiz) A(`<rect x="${X(x0)}" y="${Y(y0 + half)}" width="${(x1 - x0) * S}" height="${2 * half * S}" fill="#ffffff"/>`);
    else A(`<rect x="${X(x0 - half)}" y="${Y(y1)}" width="${2 * half * S}" height="${(y1 - y0) * S}" fill="#ffffff"/>`);
    if (ab.tipo === 'porta') {
      const [hx, hy] = ab.dob === 'a' ? [x0, y0] : [x1, y1];
      const [ex, ey] = ab.dob === 'a' ? [x1, y1] : [x0, y0];
      const L = Math.hypot(x1 - x0, y1 - y0);
      const [lx, ly] = horiz ? [hx, hy + ab.lado * L] : [hx + ab.lado * L, hy];
      A(`<line x1="${X(hx)}" y1="${Y(hy)}" x2="${X(lx)}" y2="${Y(ly)}" stroke="${INK}" stroke-width="3"/>`);
      const cross = (ex - hx) * (ly - hy) - (ey - hy) * (lx - hx);
      A(`<path d="M ${X(ex)} ${Y(ey)} A ${L * S} ${L * S} 0 0 ${cross > 0 ? 1 : 0} ${X(lx)} ${Y(ly)}" fill="none" stroke="${MUTED}" stroke-width="1.3" stroke-dasharray="4 4"/>`);
    } else {
      A(`<line x1="${X(x0)}" y1="${Y(y0)}" x2="${X(x1)}" y2="${Y(y1)}" stroke="${BLUE}" stroke-width="${ab.tipo === 'correr' ? 7 : 5}"/>`);
      if (ab.tipo === 'correr') {
        if (horiz) A(`<line x1="${X(x0)}" y1="${Y(y0)}" x2="${X((x0 + x1) / 2)}" y2="${Y(y0)}" stroke="#ffffff" stroke-width="2"/>`);
        else A(`<line x1="${X(x0)}" y1="${Y(y0)}" x2="${X(x0)}" y2="${Y((y0 + y1) / 2)}" stroke="#ffffff" stroke-width="2"/>`);
      }
    }
  }

  const box = (x0, y0, x1, y1, fill = '#e4e2dc', stroke = ST, dash = null, rx = 3, sw = 1.5) =>
    A(`<rect x="${X(x0)}" y="${Y(y1)}" width="${(x1 - x0) * S}" height="${(y1 - y0) * S}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`);
  const txt = (x, y, s, size = 13, cor = MUTED, weight = 400, rot = 0) => {
    s.split('\n').forEach((line, k) => {
      A(`<text x="${X(x)}" y="${r1(Y(y) + k * size * 1.2)}" font-size="${size}" font-weight="${weight}" fill="${cor}" text-anchor="middle" paint-order="stroke" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"${rot ? ` transform="rotate(${rot} ${X(x)} ${Y(y)})"` : ''}>${esc(line)}</text>`);
    });
  };
  const seg = (x0, y0, x1, y1, dash = null, op = 1.0, w = 1.3, cor = ST) =>
    A(`<line x1="${X(x0)}" y1="${Y(y0)}" x2="${X(x1)}" y2="${Y(y1)}" stroke="${cor}" stroke-width="${w}" stroke-opacity="${op}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`);

  /* móveis: no 1º andar o croqui desenha os móveis antes da escada; no 2º, a escada antes dos móveis */
  const moveis = () => {
    for (const m of andar.moveis) {
      if (m.tipo === 'vaso') {
        const [[x, y]] = m.pts;
        A(`<g transform="translate(${X(x)} ${Y(y)}) rotate(${m.ang || 0})"><rect x="-17" y="-30" width="34" height="14" rx="3" fill="#fff" stroke="#8b8b95" stroke-width="1.5"/><ellipse cx="0" cy="2" rx="15" ry="20" fill="#fff" stroke="#8b8b95" stroke-width="1.5"/></g>`);
        continue;
      }
      if (m.pts.length >= 3) {                           // polígono (boxe triangular)
        A(`<polygon points="${pts(m.pts)}" fill="#dfe9ee" stroke="${BLUE}" stroke-width="1.5" stroke-dasharray="5 4"/>`);
        continue;
      }
      const [[x0, y0], [x1, y1]] = m.pts;
      if (m.tipo === 'pia') {
        box(x0, y0, x1, y1, '#fff');
        A(`<ellipse cx="${X((x0 + x1) / 2)}" cy="${Y((y0 + y1) / 2)}" rx="${(x1 - x0) * S * 0.3}" ry="${(y1 - y0) * S * 0.3}" fill="#eef1f3" stroke="#8b8b95" stroke-width="1.2"/>`);
      } else if (m.tipo === 'boxe') {
        box(x0, y0, x1, y1, '#dfe9ee', BLUE, '5 4', 0);
        seg(x0, y0, x1, y1, null, 1, 1, BLUE);
      } else if (m.tipo === 'deck') {
        A(`<rect x="${X(x0)}" y="${Y(y1)}" width="${(x1 - x0) * S}" height="${(y1 - y0) * S}" fill="url(#dk)" stroke="#4d3c2f" stroke-width="2"/>`);
      } else if (m.tipo === 'piscina') {
        A(`<rect x="${X(x0)}" y="${Y(y1)}" width="${(x1 - x0) * S}" height="${(y1 - y0) * S}" rx="14" fill="#8fd0c0" stroke="#2f9fd0" stroke-width="7"/>`);
      } else if (m.tipo === 'painel') {
        box(x0, y0, x1, y1, '#b08a5a', '#8a6a48', null, 0);
      } else if (m.tipo === 'pilar') {
        box(x0, y0, x1, y1, WALL, WALL, null, 0);
      } else if (m.estilo === 'papel') {                 // faixa fina -> linha tracejada no eixo
        linha([[x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]], '#8e44ad', 3, '2 5');
      } else if (m.estilo === 'espelho') {               // faixa fina -> linha no eixo
        linha([[(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1]], '#9aa7b1', 5);
      } else if (m.estilo === 'torneira') {
        A(`<circle cx="${X((x0 + x1) / 2)}" cy="${Y((y0 + y1) / 2)}" r="${(x1 - x0) * S / 2}" fill="${BLUE}"/>`);
      } else if (m.estilo === 'branco') box(x0, y0, x1, y1, '#fff');
      else if (m.estilo === 'tracejado') A(`<rect x="${X(x0)}" y="${Y(y1)}" width="${(x1 - x0) * S}" height="${(y1 - y0) * S}" fill="#efe9dc" stroke="#b9a98a" stroke-width="1.5" stroke-dasharray="6 5"/>`);
      else if (m.estilo === 'escuro') box(x0, y0, x1, y1, '#3a3531', '#1d1d22', null, 2);
      else if (m.estilo === 'base') box(x0, y0, x1, y1, '#cfcac0', ST, null, 2);
      else box(x0, y0, x1, y1);
    }
  };
  const escadas = () => {
    for (const e of andar.escadas) {
      /* os scripts intercalam caixas e linhas; a ordem não muda a geometria */
      e.caixas.forEach((c, k) => box(c.pts[0][0], c.pts[0][1], c.pts[1][0], c.pts[1][1], segundo && k === 2 ? '#e9e7e0' : '#f1efe9', ST, null, 0));
      for (const l of e.linhas) {
        const [[x0, y0], [x1, y1]] = l.pts;
        if (!l.trac) seg(x0, y0, x1, y1);
        else if (Math.abs(y1 - y0) < 1e-6) seg(x0, y0, x1, y1, '6 5', 0.8, 1.4);
        else seg(x0, y0, x1, y1, '4 5', 0.6, 1.1);
      }
      if (e.corrimao) linha(e.corrimao.pts, '#5d6d7e', 4);
      if (e.seta) A(`<path d="${e.seta.pts.map(([x, y], k) => (k ? 'L ' : 'M ') + X(x) + ' ' + Y(y)).join(' ')}" fill="none" stroke="${INK}" stroke-width="2" marker-end="url(#seta)"/>`);
    }
  };
  if (segundo) { escadas(); moveis(); } else { moveis(); escadas(); }

  /* rótulos soltos */
  for (const r of andar.rotulos) txt(r.pts[0][0], r.pts[0][1], r.texto, r.tam, COR[r.cor], r.peso, r.rot);

  /* nomes (o editor gera; aqui só para a comparação visual) */
  if (opts.nomes) {
    for (const r of andar.comodos.concat(andar.areas)) {
      const [x, y] = r.rotulo.pts[0];
      const peq = polyArea(r.pts) < 3;
      txt(x, y, r.nome.toUpperCase(), peq ? 10 : 15, INK, 700);
    }
  }
  A('</svg>');
  return o.join('\n');
}

function polyArea(p) {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return Math.abs(s) / 2;
}

module.exports = { desenharAndar, moldura, LIMITES, REF, S, MT, MX };

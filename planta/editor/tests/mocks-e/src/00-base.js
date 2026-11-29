/* Planta.tresd — aba "Croqui 3D": passeio em primeira pessoa pelo apartamento inteiro (dois andares e terraço),
   gerado do MESMO estado do croqui. Um arquivo só; depende apenas do three.js r147 (global THREE).
   Partes: 1 geometria 2D · 2 leitura da planta (paredes, vãos, escada, luz em planta) · 3 malhas, texturas e materiais ·
   4 casa · 5 céu e entorno · 6 motor gráfico · 7 passeio · 8 interface · 9 API.
   Coordenadas: planta (x leste, y norte, z para cima) -> three.js (x, z, -y). */
(function (window) {
'use strict';
window.Planta = window.Planta || {};
var Planta = window.Planta;
var doc = window.document;
var T3 = null;                       // THREE, preenchido no primeiro abrir()

/* ---------- alturas do ADENDO 1 (metros) ---------- */
var ALT = {
  pe: 2.60, laje: 0.15, andar: 2.75, porta: 2.10, janela0: 1.10, janela1: 2.10, janelinha0: 1.60, janelinhaLarg: 0.70,
  mureta: 1.10, vidro: 1.10, pedra: 2.40, parede: 2.40, deck: 0.90, agua: 0.10, olhos: 1.60, corrimao: 1.00
};
var RAIO = 0.20;                     // raio do corpo de quem passeia
var SOLO = -9.0;                     // altura da rua em relação ao piso do 1º andar (o apartamento fica no alto do prédio)

/* =====================================================================================================
   1. GEOMETRIA 2D (pura, sem DOM)
   ===================================================================================================== */
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }
function mix(a, b, t) { return a + (b - a) * t; }
function suave(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function rng(seed) {
  var a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function halton(i, b) { var f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
function sinalArea(p) {              // > 0: anti-horário (com y para cima)
  var s = 0, n = p.length, i, a, b;
  for (i = 0; i < n; i++) { a = p[i]; b = p[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
  return s / 2;
}
function pontoEmPoli(p, x, y) {
  var c = false, i, j, n = p.length, xi, yi, xj, yj;
  for (i = 0, j = n - 1; i < n; j = i++) {
    xi = p[i][0]; yi = p[i][1]; xj = p[j][0]; yj = p[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function distSeg(px, py, ax, ay, bx, by) {
  var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 > 1e-12 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return hyp(px - ax - dx * t, py - ay - dy * t);
}
function distPoli(p, x, y) {
  var d = 1e9, n = p.length, i, a, b;
  for (i = 0; i < n; i++) { a = p[i]; b = p[(i + 1) % n]; d = Math.min(d, distSeg(x, y, a[0], a[1], b[0], b[1])); }
  return d;
}
function caixaDe(pts) {
  var c = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }, i;
  for (i = 0; i < pts.length; i++) { c.x0 = Math.min(c.x0, pts[i][0]); c.y0 = Math.min(c.y0, pts[i][1]); c.x1 = Math.max(c.x1, pts[i][0]); c.y1 = Math.max(c.y1, pts[i][1]); }
  return c;
}
function ret2(pts) {                 // dois cantos -> {x0,y0,x1,y1} ordenado
  return { x0: Math.min(pts[0][0], pts[1][0]), y0: Math.min(pts[0][1], pts[1][1]), x1: Math.max(pts[0][0], pts[1][0]), y1: Math.max(pts[0][1], pts[1][1]) };
}
function retPts(r) { return [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]]; }   // anti-horário
function noRet(r, x, y, m) { m = m || 0; return x >= r.x0 - m && x <= r.x1 + m && y >= r.y0 - m && y <= r.y1 + m; }

/* contorno deslocado para FORA em d (cantos vivos, como o stroke-linejoin="miter" do croqui; chanfra só em cantos muito agudos) */
function deslocar(pts, d) {
  var n = pts.length, s = sinalArea(pts) >= 0 ? 1 : -1, out = [], i, a, b, c, e1x, e1y, l1, e2x, e2y, l2, n1x, n1y, n2x, n2y, cr, dt, t, lim = 3.9 * Math.abs(d);
  for (i = 0; i < n; i++) {
    a = pts[(i + n - 1) % n]; b = pts[i]; c = pts[(i + 1) % n];
    e1x = b[0] - a[0]; e1y = b[1] - a[1]; l1 = hyp(e1x, e1y) || 1; e2x = c[0] - b[0]; e2y = c[1] - b[1]; l2 = hyp(e2x, e2y) || 1;
    e1x /= l1; e1y /= l1; e2x /= l2; e2y /= l2;
    n1x = s * e1y; n1y = -s * e1x; n2x = s * e2y; n2y = -s * e2x;
    cr = e1x * e2y - e1y * e2x; dt = e1x * e2x + e1y * e2y;
    if (Math.abs(cr) < 1e-6) { out.push([b[0] + n1x * d, b[1] + n1y * d]); continue; }
    t = d * s * (1 - dt) / cr;
    if (t > lim) { out.push([b[0] + n1x * d + e1x * lim, b[1] + n1y * d + e1y * lim]); out.push([b[0] + n2x * d - e2x * lim, b[1] + n2y * d - e2y * lim]); }
    else out.push([b[0] + n1x * d + e1x * t, b[1] + n1y * d + e1y * t]);
  }
  return out;
}
/* recorte por meio-plano (Sutherland–Hodgman): fica com nx*x + ny*y <= c */
function cortarMeioPlano(poly, nx, ny, c) {
  var out = [], n = poly.length, i, a, b, da, db, t;
  for (i = 0; i < n; i++) {
    a = poly[i]; b = poly[(i + 1) % n]; da = nx * a[0] + ny * a[1] - c; db = nx * b[0] + ny * b[1] - c;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
function limparPoli(p) {             // tira pontos repetidos e colineares degenerados
  var out = [], i, a, b;
  for (i = 0; i < p.length; i++) { a = p[i]; b = out[out.length - 1]; if (!b || hyp(a[0] - b[0], a[1] - b[1]) > 1e-5) out.push(a); }
  while (out.length > 1 && hyp(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 1e-5) out.pop();
  return out;
}
/* polígonos menos um retângulo -> lista de polígonos (4 recortes por peça) */
function menosRet(polys, r) {
  var out = [];
  polys.forEach(function (p) {
    var c = caixaDe(p);
    if (c.x1 <= r.x0 || c.x0 >= r.x1 || c.y1 <= r.y0 || c.y0 >= r.y1) { out.push(p); return; }
    var meio = cortarMeioPlano(cortarMeioPlano(p, -1, 0, -r.x0), 1, 0, r.x1);
    [cortarMeioPlano(p, 1, 0, r.x0), cortarMeioPlano(p, -1, 0, -r.x1), cortarMeioPlano(meio, 0, 1, r.y0), cortarMeioPlano(meio, 0, -1, -r.y1)].forEach(function (q) {
      q = limparPoli(q);
      if (q.length >= 3 && Math.abs(sinalArea(q)) > 1e-4) out.push(q);
    });
  });
  return out;
}
/* polígono de visibilidade em planta: de (ox,oy), até o raio R, com os segmentos [ax,ay,bx,by] barrando a luz */
function poligonoVisivel(ox, oy, segs, R) {
  var S = [], ang = [], i, s, a, k, out = [], dx, dy, best, ex, ey, den, t, u, wx, wy;
  for (i = 0; i < segs.length; i++) { s = segs[i]; if (distSeg(ox, oy, s[0], s[1], s[2], s[3]) < R) S.push(s); }
  S.push([ox - R, oy - R, ox + R, oy - R], [ox + R, oy - R, ox + R, oy + R], [ox + R, oy + R, ox - R, oy + R], [ox - R, oy + R, ox - R, oy - R]);
  for (i = 0; i < S.length; i++) {
    s = S[i];
    a = Math.atan2(s[1] - oy, s[0] - ox); ang.push(a - 2e-4, a, a + 2e-4);
    a = Math.atan2(s[3] - oy, s[2] - ox); ang.push(a - 2e-4, a, a + 2e-4);
  }
  ang.sort(function (p, q) { return p - q; });
  for (k = 0; k < ang.length; k++) {
    if (k && ang[k] - ang[k - 1] < 1e-6) continue;
    dx = Math.cos(ang[k]); dy = Math.sin(ang[k]); best = 1e9;
    for (i = 0; i < S.length; i++) {
      s = S[i]; ex = s[2] - s[0]; ey = s[3] - s[1]; den = dx * ey - dy * ex;
      if (den > -1e-12 && den < 1e-12) continue;
      wx = s[0] - ox; wy = s[1] - oy; t = (wx * ey - wy * ex) / den; u = (wx * dy - wy * dx) / den;
      if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9 && t < best) best = t;
    }
    if (best < 1e8) out.push([ox + dx * best, oy + dy * best]);
  }
  return out;
}
/* primeiro obstáculo de um raio (para escolher para onde olhar) */
function raioLivre(ox, oy, dx, dy, segs, max) {
  var best = max, i, s, ex, ey, den, t, u, wx, wy;
  for (i = 0; i < segs.length; i++) {
    s = segs[i]; ex = s[2] - s[0]; ey = s[3] - s[1]; den = dx * ey - dy * ex;
    if (den > -1e-12 && den < 1e-12) continue;
    wx = s[0] - ox; wy = s[1] - oy; t = (wx * ey - wy * ex) / den; u = (wx * dy - wy * dx) / den;
    if (t > 1e-6 && u >= 0 && u <= 1 && t < best) best = t;
  }
  return best;
}
/* ponto bem para dentro do polígono (maior folga), por amostragem */
function poloInterno(pts, passo) {
  var c = caixaDe(pts), best = null, bd = -1, x, y, d;
  passo = passo || 0.2;
  for (x = c.x0 + passo / 2; x < c.x1; x += passo) for (y = c.y0 + passo / 2; y < c.y1; y += passo) {
    if (!pontoEmPoli(pts, x, y)) continue;
    d = distPoli(pts, x, y);
    if (d > bd) { bd = d; best = [x, y]; }
  }
  return best ? { p: best, folga: bd } : { p: [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2], folga: 0 };
}

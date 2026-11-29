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

/* =====================================================================================================
   2. LEITURA DA PLANTA: de um Andar do estado -> faces de parede, vãos, colisão, barreiras de luz
   Parede = faixa de espessura T por FORA do polígono de cada cômodo (igual ao croqui 2D).
   ===================================================================================================== */
function analisarAndar(andar, T) {
  var comodos = [], areas = [], arestas = [];
  (andar.comodos || []).forEach(function (c) {
    if (!c || !c.pts || c.pts.length < 3) return;
    comodos.push({ id: c.id, nome: c.nome || c.id, piso: c.piso, pts: c.pts, interno: !!c.interno, comodo: true, tipo: 'comodo',
      fora: deslocar(c.pts, T), cx: caixaDe(c.pts), rotulo: c.rotulo && c.rotulo.pts && c.rotulo.pts[0] });
  });
  (andar.areas || []).forEach(function (a) {
    if (!a || !a.pts || a.pts.length < 3) return;
    areas.push({ id: a.id, nome: a.nome || a.id, pts: a.pts, comodo: false, tipo: a.tipo || 'varanda', cx: caixaDe(a.pts), rotulo: a.rotulo && a.rotulo.pts && a.rotulo.pts[0] });
  });
  var internos = comodos.filter(function (c) { return c.interno; }), normais = comodos.filter(function (c) { return !c.interno; });
  comodos.forEach(function (c) {
    [c.pts, c.fora].forEach(function (p) { for (var i = 0; i < p.length; i++) arestas.push([p[i][0], p[i][1], p[(i + 1) % p.length][0], p[(i + 1) % p.length][1]]); });
    c.fcx = caixaDe(c.fora);
  });
  function comodoEm(x, y) {
    var i, c, banda = false;
    for (i = 0; i < internos.length; i++) { c = internos[i]; if (noRet(c.fcx, x, y) && pontoEmPoli(c.pts, x, y)) return c; }
    for (i = 0; i < internos.length; i++) { c = internos[i]; if (noRet(c.fcx, x, y) && pontoEmPoli(c.fora, x, y)) { banda = true; break; } }
    for (i = 0; i < normais.length; i++) { c = normais[i]; if (noRet(c.cx, x, y) && pontoEmPoli(c.pts, x, y)) return banda ? null : c; }
    return null;
  }
  function solido(x, y) {
    if (comodoEm(x, y)) return false;
    for (var i = 0; i < comodos.length; i++) if (noRet(comodos[i].fcx, x, y) && pontoEmPoli(comodos[i].fora, x, y)) return true;
    return false;
  }
  function areaEm(x, y) { for (var i = 0; i < areas.length; i++) if (noRet(areas[i].cx, x, y) && pontoEmPoli(areas[i].pts, x, y)) return areas[i]; return null; }
  function regiaoEm(x, y) { return comodoEm(x, y) || (solido(x, y) ? null : areaEm(x, y)); }

  /* --- faces candidatas: a aresta de dentro de cada cômodo e a aresta de fora (deslocada em T) --- */
  var cand = [];
  comodos.forEach(function (c) {
    [[c.pts, true], [c.fora, false]].forEach(function (par) {
      var p = par[0], s = sinalArea(p) >= 0 ? 1 : -1, n = p.length, i, a, b, ex, ey, l, sg = par[1] ? -1 : 1;
      for (i = 0; i < n; i++) {
        a = p[i]; b = p[(i + 1) % n]; ex = b[0] - a[0]; ey = b[1] - a[1]; l = hyp(ex, ey);
        if (l < 1e-4) continue;
        cand.push({ a: a, b: b, nx: sg * s * ey / l, ny: -sg * s * ex / l, dono: c, dentro: par[1] });
      }
    });
  });
  var grupos = {}, e = 0.012;
  cand.forEach(function (f) {
    var ax = f.a[0], ay = f.a[1], dx = f.b[0] - ax, dy = f.b[1] - ay, L = hyp(dx, dy), tx = dx / L, ty = dy / L, ts = [0, 1], i, k;
    for (i = 0; i < arestas.length; i++) {
      var q = arestas[i], ux = q[2] - q[0], uy = q[3] - q[1], ul = hyp(ux, uy), cr = dx * uy - dy * ux, wx = q[0] - ax, wy = q[1] - ay;
      if (ul < 1e-6) continue;
      if (Math.abs(cr) > 1e-4 * L * ul) {
        var t = (wx * uy - wy * ux) / cr, u = (wx * dy - wy * dx) / cr, tol = 0.02 / ul;
        if (u >= -tol && u <= 1 + tol && t > 0 && t < 1) ts.push(t);
      } else if (Math.abs(wx * ty - wy * tx) < 0.05) {
        ts.push((wx * tx + wy * ty) / L, ((q[2] - ax) * tx + (q[3] - ay) * ty) / L);
      }
    }
    ts = ts.filter(function (v) { return v >= 0 && v <= 1; }).sort(function (p, q2) { return p - q2; });
    for (k = 0; k + 1 < ts.length; k++) {
      if ((ts[k + 1] - ts[k]) * L < 0.003) continue;
      var tm = (ts[k] + ts[k + 1]) / 2, mx = ax + dx * tm, my = ay + dy * tm;
      if (!solido(mx - f.nx * e, my - f.ny * e) || solido(mx + f.nx * e, my + f.ny * e)) continue;
      var rf = comodoEm(mx + f.nx * e, my + f.ny * e);
      if (!f.dentro && rf && distPoli(rf.pts, mx, my) < 0.02) continue;      // a face de dentro desse cômodo já cobre
      var nxr = Math.round(f.nx * 1000) / 1000, nyr = Math.round(f.ny * 1000) / 1000, cc = Math.round((ax * f.nx + ay * f.ny) * 500);
      var ch = nxr + '|' + nyr + '|' + cc + '|' + (rf ? rf.id : '');
      var g = grupos[ch] || (grupos[ch] = { nx: f.nx, ny: f.ny, c: ax * f.nx + ay * f.ny, frente: rf, ints: [] });
      var s0 = -f.ny * (ax + dx * ts[k]) + f.nx * (ay + dy * ts[k]), s1 = -f.ny * (ax + dx * ts[k + 1]) + f.nx * (ay + dy * ts[k + 1]);
      g.ints.push(s0 < s1 ? [s0, s1] : [s1, s0]);
    }
  });
  var faces = [];
  Object.keys(grupos).forEach(function (ch) {
    var g = grupos[ch], cur = null;
    g.ints.sort(function (p, q) { return p[0] - q[0]; });
    function fecha() {
      if (!cur || cur[1] - cur[0] < 0.004) return;
      var tx = -g.ny, ty = g.nx;
      faces.push({ a: [g.nx * g.c + tx * cur[0], g.ny * g.c + ty * cur[0]], b: [g.nx * g.c + tx * cur[1], g.ny * g.c + ty * cur[1]],
        nx: g.nx, ny: g.ny, tx: tx, ty: ty, comp: cur[1] - cur[0], frente: g.frente, vaos: [] });
    }
    g.ints.forEach(function (it) { if (cur && it[0] <= cur[1] + 0.002) cur[1] = Math.max(cur[1], it[1]); else { fecha(); cur = [it[0], it[1]]; } });
    fecha();
  });

  /* --- vãos (aberturas) e em quais faces cada um recorta --- */
  var vaos = [];
  (andar.aberturas || []).forEach(function (ab) {
    if (!ab || !ab.pts || ab.pts.length < 2) return;
    var a = ab.pts[0], b = ab.pts[1], dx = b[0] - a[0], dy = b[1] - a[1], L = hyp(dx, dy);
    if (L < 0.05) return;
    var v = { ab: ab, id: ab.id, tipo: ab.tipo, nome: ab.nome || '', a: a, b: b, tx: dx / L, ty: dy / L, nx: -dy / L, ny: dx / L, larg: L,
      mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, z0: 0, z1: ALT.porta, d0: -T / 2, d1: T / 2, faces: [] };
    if (ab.tipo === 'janela') { v.z0 = L < ALT.janelinhaLarg ? ALT.janelinha0 : ALT.janela0; v.z1 = ALT.janela1; }
    vaos.push(v);
  });
  faces.forEach(function (f) {
    vaos.forEach(function (v) {
      if (Math.abs(f.tx * v.ty - f.ty * v.tx) > 0.03) return;
      var d = (v.mx - f.a[0]) * f.nx + (v.my - f.a[1]) * f.ny;                 // eixo do vão em relação à face (negativo = dentro da parede)
      if (d > 0.04 || d < -(T + 0.06)) return;
      var s0 = (v.a[0] - f.a[0]) * f.tx + (v.a[1] - f.a[1]) * f.ty, s1 = (v.b[0] - f.a[0]) * f.tx + (v.b[1] - f.a[1]) * f.ty, inv = s0 > s1, t;
      if (inv) { t = s0; s0 = s1; s1 = t; }
      var c0 = Math.max(0, s0), c1 = Math.min(f.comp, s1);
      if (c1 - c0 < 0.05) return;
      f.vaos.push({ v: v, s0: c0, s1: c1, sa: inv ? s1 : s0, sinal: inv ? -1 : 1 });
      v.faces.push({ f: f, d: (f.a[0] - v.mx) * v.nx + (f.a[1] - v.my) * v.ny });
    });
    f.vaos.sort(function (p, q) { return p.s0 - q.s0; });
  });
  vaos.forEach(function (v) {
    var mn = 0, mx = 0;
    v.faces.forEach(function (o) { mn = Math.min(mn, o.d); mx = Math.max(mx, o.d); });
    if (mn < -0.01 && mx > 0.01) { v.d0 = mn; v.d1 = mx; } else if (mx > 0.01) { v.d1 = mx; v.d0 = -mx; } else if (mn < -0.01) { v.d0 = mn; v.d1 = -mn; }
    v.ladoP = regiaoEm(v.mx + v.nx * (v.d1 + 0.12), v.my + v.ny * (v.d1 + 0.12));
    v.ladoN = regiaoEm(v.mx + v.nx * (v.d0 - 0.12), v.my + v.ny * (v.d0 - 0.12));
    v.externa = !(v.ladoP && v.ladoP.comodo && v.ladoN && v.ladoN.comodo);       // dá para fora (varanda, terraço ou rua)
    v.trancada = v.tipo === 'porta' && (!v.ladoP || !v.ladoN);                    // porta para fora do apartamento (entrada): fica fechada
    v.passa = (v.tipo === 'porta' && !v.trancada) || v.tipo === 'correr';
    /* porta de correr: duas folhas; a metade do lado "b" fica aberta (passagem), a do lado "a" guarda as duas folhas */
    v.q0 = 0; v.q1 = v.larg;
    if (v.tipo === 'correr') { v.q0 = v.larg / 2 + 0.02; v.q1 = v.larg - 0.04; }
  });

  /* --- segmentos de colisão (faces menos os vãos por onde se passa) e barreiras de luz (faces menos todo vão) --- */
  var colisao = [], luz = [];
  function fatiar(f, cortes, dest) {
    var s = 0;
    cortes.sort(function (p, q) { return p[0] - q[0]; }).forEach(function (c) {
      if (c[0] - s > 0.004) dest.push([f.a[0] + f.tx * s, f.a[1] + f.ty * s, f.a[0] + f.tx * c[0], f.a[1] + f.ty * c[0]]);
      s = Math.max(s, c[1]);
    });
    if (f.comp - s > 0.004) dest.push([f.a[0] + f.tx * s, f.a[1] + f.ty * s, f.b[0], f.b[1]]);
  }
  faces.forEach(function (f) {
    var cc = [], cl = [];
    f.vaos.forEach(function (o) {
      if (!o.v.trancada) cl.push([o.s0, o.s1]);                                  // porta de entrada fechada não deixa passar luz
      if (!o.v.passa) return;
      var p0 = o.sa + o.sinal * o.v.q0, p1 = o.sa + o.sinal * o.v.q1, t;
      if (p0 > p1) { t = p0; p0 = p1; p1 = t; }
      p0 = Math.max(p0, o.s0); p1 = Math.min(p1, o.s1);
      if (p1 - p0 > 0.05) cc.push([p0, p1]);
    });
    fatiar(f, cc, colisao); fatiar(f, cl, luz);
  });
  vaos.forEach(function (v) {
    function atravessa(q) { return [v.a[0] + v.tx * q + v.nx * v.d0, v.a[1] + v.ty * q + v.ny * v.d0, v.a[0] + v.tx * q + v.nx * v.d1, v.a[1] + v.ty * q + v.ny * v.d1]; }
    if (!v.trancada) luz.push(atravessa(0), atravessa(v.larg));
    if (v.passa) colisao.push(atravessa(v.q0), atravessa(v.q1));
  });

  var cx = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
  function soma(pts) { (pts || []).forEach(function (p) { cx.x0 = Math.min(cx.x0, p[0]); cx.y0 = Math.min(cx.y0, p[1]); cx.x1 = Math.max(cx.x1, p[0]); cx.y1 = Math.max(cx.y1, p[1]); }); }
  comodos.forEach(function (c) { soma(c.fora); }); areas.forEach(function (a) { soma(a.pts); });
  (andar.guardas || []).forEach(function (g) { soma(g.pts); }); (andar.moveis || []).forEach(function (m) { soma(m.pts); });
  if (cx.x0 > cx.x1) cx = { x0: -1, y0: -1, x1: 1, y1: 1 };
  return { andar: andar, id: andar.id, nome: andar.nome || andar.id, T: T, comodos: comodos, areas: areas, regioes: comodos.concat(areas), faces: faces, vaos: vaos,
    colisao: colisao, luz: luz, comodoEm: comodoEm, solido: solido, areaEm: areaEm, regiaoEm: regiaoEm, caixa: cx };
}

/* ---------- escada em L: 1º lance (do 1º andar), canto em leque e 2º lance (até a borda do vão do 2º andar) ----------
   Referencial: pivô = canto de dentro do L; u1 = do pivô ao longo da entrada do canto (largura do 1º lance);
   u2 = d1 = sentido de subida do 1º lance (largura do 2º lance); d2 = -u1 = sentido de subida do 2º lance.
   O lado do pivô é o lado aberto: no 1º lance leva um guarda-corpo inclinado; no 2º, uma parede (a do lavabo, que sobe). */
function analisarEscada(a1, a2, an1, an2) {
  var e1 = a1 && a1.escadas && a1.escadas[0], e2 = a2 && a2.escadas && a2.escadas[0];
  if (!e1 || !e2 || !e1.caixas || e1.caixas.length < 2 || !e2.caixas || !e2.caixas.length) return null;
  var xs = [], ys = [], r0 = ret2(e1.caixas[1].pts), T2 = an1.T;
  [an1, an2].forEach(function (an) {
    var c = an && an.comodoEm((r0.x0 + r0.x1) / 2, (r0.y0 + r0.y1) / 2);
    if (c) c.pts.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); });
  });
  function gruda(v, lista) { var b = v, bd = 0.045, i; for (i = 0; i < lista.length; i++) if (Math.abs(lista[i] - v) < bd) { bd = Math.abs(lista[i] - v); b = lista[i]; } return b; }
  function cx(c) { var r = ret2(c.pts); return { x0: gruda(r.x0, xs), y0: gruda(r.y0, ys), x1: gruda(r.x1, xs), y1: gruda(r.y1, ys) }; }
  var B1 = cx(e1.caixas[0]), C = cx(e1.caixas[1]), B2 = cx(e2.caixas[0]), vao = e2.caixas.map(cx), d1, d2, piv = [0, 0];
  function perto(a, b) { return Math.abs(a - b) < 0.08; }
  if (perto(B1.y0, C.y1)) { d1 = [0, -1]; piv[1] = C.y1; } else if (perto(B1.y1, C.y0)) { d1 = [0, 1]; piv[1] = C.y0; }
  else if (perto(B1.x0, C.x1)) { d1 = [-1, 0]; piv[0] = C.x1; } else if (perto(B1.x1, C.x0)) { d1 = [1, 0]; piv[0] = C.x0; } else return null;
  if (d1[1] && perto(B2.x1, C.x0)) { d2 = [-1, 0]; piv[0] = C.x0; } else if (d1[1] && perto(B2.x0, C.x1)) { d2 = [1, 0]; piv[0] = C.x1; }
  else if (d1[0] && perto(B2.y1, C.y0)) { d2 = [0, -1]; piv[1] = C.y0; } else if (d1[0] && perto(B2.y0, C.y1)) { d2 = [0, 1]; piv[1] = C.y1; } else return null;
  var u1 = [-d2[0], -d2[1]], u2 = [d1[0], d1[1]];
  var len1 = d1[0] ? B1.x1 - B1.x0 : B1.y1 - B1.y0, len2 = d2[0] ? B2.x1 - B2.x0 : B2.y1 - B2.y0;
  var W1 = d1[0] ? C.y1 - C.y0 : C.x1 - C.x0, W2 = d2[0] ? C.y1 - C.y0 : C.x1 - C.x0;
  if (len1 < 0.5 || len2 < 0.5 || W1 < 0.5 || W2 < 0.5) return null;
  function conta(linhas, cxa, d) {                                                // linhas de degrau dentro da caixa, atravessando o lance
    var n = 0;
    (linhas || []).forEach(function (l) {
      if (!l || !l.pts || l.pts.length < 2) return;
      var a = l.pts[0], b = l.pts[1], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, ao = Math.abs((b[0] - a[0]) * d[0] + (b[1] - a[1]) * d[1]);
      if (ao < 0.05 && mx > cxa.x0 + 0.03 && mx < cxa.x1 - 0.03 && my > cxa.y0 + 0.03 && my < cxa.y1 - 0.03) n++;
    });
    return n;
  }
  var n1 = conta(e1.linhas, B1, d1) + 1, n2 = conta(e2.linhas, B2, d2) + 1, leq = [];
  if (n1 < 2) n1 = Math.max(2, Math.round(len1 / 0.3));
  if (n2 < 2) n2 = Math.max(2, Math.round(len2 / 0.3));
  (e1.linhas || []).concat(e2.linhas || []).forEach(function (l) {                // diagonais do leque que saem do pivô
    if (!l || !l.pts || l.pts.length < 2) return;
    var a = l.pts[0], b = l.pts[1], o = null;
    if (hyp(a[0] - piv[0], a[1] - piv[1]) < 0.08) o = b; else if (hyp(b[0] - piv[0], b[1] - piv[1]) < 0.08) o = a;
    if (!o) return;
    var vx = o[0] - piv[0], vy = o[1] - piv[1], ang = Math.atan2(vx * u2[0] + vy * u2[1], vx * u1[0] + vy * u1[1]);
    if (ang > 0.12 && ang < Math.PI / 2 - 0.12 && !leq.some(function (q) { return Math.abs(q - ang) < 0.08; })) leq.push(ang);
  });
  leq.sort(function (p, q) { return p - q; });
  if (!leq.length) leq = [Math.PI / 6, Math.PI / 3];
  var nw = leq.length + 1, h = ALT.andar / (n1 + nw + n2 + 1), g1 = 0.10;
  function P(ka, kb, kc) { return [piv[0] + u1[0] * ka + u2[0] * kb + d2[0] * (kc || 0), piv[1] + u1[1] * ka + u2[1] * kb + d2[1] * (kc || 0)]; }
  function sg(a, b) { return [a[0], a[1], b[0], b[1]]; }
  var e = { B1: B1, C: C, B2: B2, vao: vao, d1: d1, d2: d2, u1: u1, u2: u2, piv: piv, len1: len1, len2: len2, W1: W1, W2: W2, n1: n1, nw: nw, n2: n2, h: h, leq: leq,
    g1: g1, T2: T2, P: P, corrimao: e2.corrimao && e2.corrimao.pts && e2.corrimao.pts.length > 1 ? e2.corrimao.pts : null };
  e.s1 = function (x, y) { return len1 + (x - piv[0]) * d1[0] + (y - piv[1]) * d1[1]; };      // andado no 1º lance (0 na entrada)
  e.s2 = function (x, y) { return (x - piv[0]) * d2[0] + (y - piv[1]) * d2[1]; };             // andado no 2º lance (0 no canto)
  e.zona = function (x, y) { return noRet(B1, x, y) ? 1 : noRet(C, x, y) ? 2 : noRet(B2, x, y) ? 3 : 0; };
  e.altura = function (x, y) {                                                    // rampa que acompanha os degraus
    var z = e.zona(x, y), vx, vy, a;
    if (z === 1) return clamp(e.s1(x, y) / len1, 0, 1) * n1 * h;
    if (z === 2) { vx = x - piv[0]; vy = y - piv[1]; a = Math.atan2(vx * u2[0] + vy * u2[1], vx * u1[0] + vy * u1[1]); return (n1 + clamp(a / (Math.PI / 2), 0, 1) * nw) * h; }
    if (z === 3) return (n1 + nw) * h + clamp(e.s2(x, y) / len2, 0, 1) * (n2 + 1) * h;
    return null;
  };
  e.forro = function (s2) { return (n1 + nw) * h + (s2 / (len2 / n2)) * h - 0.14; };          // lado de baixo do 2º lance
  /* corredor de quem está na escada: tudo fechado, menos a entrada (embaixo) e a saída (em cima) */
  var eA = P(g1, -len1), eB = P(W1, -len1), jA = P(g1, 0), inB = P(0, T2), inT = P(0, T2, len2), exT = P(0, W2, len2), exJ = P(0, W2), cF = P(W1, W2), topo0 = P(0, 0, len2);
  e.pt = { eA: eA, eB: eB, jA: jA, inB: inB, inT: inT, exT: exT, exJ: exJ, cF: cF, topo0: topo0, gA: P(0, -len1) };
  e.poli = [eA, jA, piv, inB, inT, exT, exJ, cF, eB];
  e.corredor = [sg(eA, jA), sg(jA, piv), sg(piv, inB), sg(inB, inT), sg(exT, exJ), sg(exJ, cF), sg(cF, eB)];
  e.dentro = function (x, y) { return pontoEmPoli(e.poli, x, y); };
  e.barra1 = [sg(e.pt.gA, piv), sg(e.pt.gA, eA), sg(piv, topo0)];                  // 1º andar: guarda-corpo do 1º lance e parede sob o 2º
  e.barra2 = [];                                                                  // 2º andar: borda do vão, menos a saída da escada
  vao.forEach(function (r, k) {
    retPts(r).forEach(function (p, i, arr) {
      var b = arr[(i + 1) % 4], mx = (p[0] + b[0]) / 2, my = (p[1] + b[1]) / 2, nx = b[1] - p[1], ny = -(b[0] - p[0]), nl = hyp(nx, ny) || 1, outra = false;
      vao.forEach(function (o, j) { if (j !== k && noRet(o, mx + nx / nl * 0.03, my + ny / nl * 0.03)) outra = true; });
      if (outra) return;
      if (distSeg(mx, my, exT[0], exT[1], topo0[0], topo0[1]) < 0.05 && Math.abs((b[0] - p[0]) * d2[0] + (b[1] - p[1]) * d2[1]) < 0.05) { e.barra2.push(sg(inT, topo0)); return; }
      e.barra2.push(sg(p, b));
    });
  });
  /* caminho pelo meio (patamar de baixo -> patamar de cima), para subir e descer sozinho */
  var c1 = (g1 + W1) / 2, c2 = (T2 + W2) / 2;
  e.baixo = P(c1, -len1 - 0.7); e.cima = P(0, c2, len2 + 0.45);
  e.caminho = [e.baixo, P(c1, -len1), P(c1, -0.15), P(W1 * 0.55, W2 * 0.55), P(0, c2, 0.15), P(0, c2, len2), e.cima];
  return e;
}

/* =====================================================================================================
   3. MALHAS, TEXTURAS E MATERIAIS
   ===================================================================================================== */
/* ---------- montador de malha: tudo em coordenadas de PLANTA (x, y, z para cima); converte ao gravar ---------- */
function Malha() { this.pos = []; this.nor = []; this.uv = []; this.idx = []; this.n = 0; this.tr = null; }
Malha.prototype.v = function (x, y, z, nx, ny, nz, u, v) {
  var t = this.tr, X, Y;
  if (t) { X = t.ox + x * t.c - y * t.s; Y = t.oy + x * t.s + y * t.c; x = X; y = Y; z += t.oz; X = nx * t.c - ny * t.s; ny = nx * t.s + ny * t.c; nx = X; }
  this.pos.push(x, z, -y); this.nor.push(nx, nz, -ny);
  if (this.gira) this.uv.push(v, u); else this.uv.push(u, v);
  return this.n++;
};
/* peça do three.js posicionada no referencial local atual (ver em()): lx, ly, lz em coordenadas locais de planta */
Malha.prototype.pecaLoc = function (g, lx, ly, lz, sx, sy, sz, giro) {
  var t = this.tr || { ox: 0, oy: 0, oz: 0, c: 1, s: 0 };
  this.peca(g, t.ox + lx * t.c - ly * t.s, t.oy + lx * t.s + ly * t.c, t.oz + lz, Math.atan2(t.s, t.c) * 180 / Math.PI + (giro || 0), sx, sy, sz);
};
Malha.prototype.em = function (ox, oy, oz, graus) {            // referencial local (para móveis girados); em() sem argumentos volta ao global
  if (ox === undefined) { this.tr = null; return this; }
  var a = (graus || 0) * Math.PI / 180;
  this.tr = { ox: ox, oy: oy, oz: oz || 0, c: Math.cos(a), s: Math.sin(a) };
  return this;
};
/* quadrilátero p0..p3 (em volta), normal n; uv por vértice [[u,v]x4] */
Malha.prototype.quad = function (p0, p1, p2, p3, n, uv) {
  var ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2], bx = p3[0] - p0[0], by = p3[1] - p0[1], bz = p3[2] - p0[2];
  var gx = ay * bz - az * by, gy = az * bx - ax * bz, gz = ax * by - ay * bx, inv = gx * n[0] + gy * n[1] + gz * n[2] < 0;
  var P = inv ? [p0, p3, p2, p1] : [p0, p1, p2, p3], U = inv ? [uv[0], uv[3], uv[2], uv[1]] : uv, i, k = [];
  for (i = 0; i < 4; i++) k.push(this.v(P[i][0], P[i][1], P[i][2], n[0], n[1], n[2], U[i][0], U[i][1]));
  this.idx.push(k[0], k[1], k[2], k[0], k[2], k[3]);
};
Malha.prototype.tri = function (p0, p1, p2, n, uv) {
  var ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2], bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
  var inv = (ay * bz - az * by) * n[0] + (az * bx - ax * bz) * n[1] + (ax * by - ay * bx) * n[2] < 0, P = inv ? [p0, p2, p1] : [p0, p1, p2], U = inv ? [uv[0], uv[2], uv[1]] : uv, i, k = [];
  for (i = 0; i < 3; i++) k.push(this.v(P[i][0], P[i][1], P[i][2], n[0], n[1], n[2], U[i][0], U[i][1]));
  this.idx.push(k[0], k[1], k[2]);
};
/* trecho vertical de parede de a até b (planta), alturas [z0,z1] em cada ponta; u = distância ao longo (u0 em a) */
Malha.prototype.pano = function (ax, ay, bx, by, z0a, z1a, z0b, z1b, nx, ny, e, u0, v0) {
  var L = hyp(bx - ax, by - ay); e = e || 1; u0 = u0 || 0; v0 = v0 || 0;
  if (L < 1e-4 || (z1a - z0a < 1e-4 && z1b - z0b < 1e-4)) return;
  this.quad([ax, ay, z0a], [bx, by, z0b], [bx, by, z1b], [ax, ay, z1a], [nx, ny, 0],
    [[u0 * e, (z0a - v0) * e], [(u0 + L) * e, (z0b - v0) * e], [(u0 + L) * e, (z1b - v0) * e], [u0 * e, (z1a - v0) * e]]);
};
/* polígono horizontal na altura z, virado para cima ou para baixo; uv = fn(x,y) */
Malha.prototype.chapa = function (pts, z, cima, fuv) {
  var i, V = [], tri, base = this.n, a, b, c, p, s, u;
  if (pts.length < 3) return;
  for (i = 0; i < pts.length; i++) V.push(new T3.Vector2(pts[i][0], pts[i][1]));
  tri = T3.ShapeUtils.triangulateShape(V, []);
  for (i = 0; i < pts.length; i++) { p = pts[i]; u = fuv ? fuv(p[0], p[1]) : [p[0], p[1]]; this.v(p[0], p[1], z, 0, 0, cima ? 1 : -1, u[0], u[1]); }
  for (i = 0; i < tri.length; i++) {
    a = tri[i][0]; b = tri[i][1]; c = tri[i][2];
    s = (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
    if (Math.abs(s) < 1e-9) continue;
    if ((s > 0) === !!cima) this.idx.push(base + a, base + b, base + c); else this.idx.push(base + a, base + c, base + b);
  }
};
/* caixa reta; faces: máscara de bits (1 -x, 2 +x, 4 -y, 8 +y, 16 -z, 32 +z); e = escala do uv (repetições por metro) */
Malha.prototype.caixa = function (x0, y0, z0, x1, y1, z1, e, faces) {
  e = e || 1; faces = faces === undefined ? 63 : faces;
  var q = this;
  function f(a, b, c, d, n, u) { q.quad(a, b, c, d, n, u); }
  if (faces & 1) f([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [-1, 0, 0], [[y0 * e, z0 * e], [y1 * e, z0 * e], [y1 * e, z1 * e], [y0 * e, z1 * e]]);
  if (faces & 2) f([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0], [[y0 * e, z0 * e], [y1 * e, z0 * e], [y1 * e, z1 * e], [y0 * e, z1 * e]]);
  if (faces & 4) f([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [[x0 * e, z0 * e], [x1 * e, z0 * e], [x1 * e, z1 * e], [x0 * e, z1 * e]]);
  if (faces & 8) f([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], [[x0 * e, z0 * e], [x1 * e, z0 * e], [x1 * e, z1 * e], [x0 * e, z1 * e]]);
  if (faces & 16) f([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], [[x0 * e, y0 * e], [x1 * e, y0 * e], [x1 * e, y1 * e], [x0 * e, y1 * e]]);
  if (faces & 32) f([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [[x0 * e, y0 * e], [x1 * e, y0 * e], [x1 * e, y1 * e], [x0 * e, y1 * e]]);
};
/* caixa com as arestas chanfradas em r (pega brilho na borda, como móvel de verdade); sem a face de baixo se semBase */
Malha.prototype.bloco = function (x0, y0, z0, x1, y1, z1, r, e, semBase) {
  e = e || 1; r = Math.min(r === undefined ? 0.006 : r, (x1 - x0) / 2.2, (y1 - y0) / 2.2, (z1 - z0) / 2.2);
  if (r < 0.0015) { this.caixa(x0, y0, z0, x1, y1, z1, e, semBase ? 47 : 63); return; }
  var lo = [x0, y0, z0], hi = [x1, y1, z1], q = this, a, b, c, sa, sb, sc, n, k = Math.SQRT1_2, k3 = 1 / Math.sqrt(3);
  function pt(ax, s, bx, t, cx, w) { var p = [0, 0, 0]; p[ax] = s; p[bx] = t; p[cx] = w; return p; }
  function fim(ax, s) { return s > 0 ? hi[ax] : lo[ax]; }
  function uvDe(p, ax) { var u = (ax + 1) % 3, w = (ax + 2) % 3; if (ax === 2) { u = 0; w = 1; } else if (ax === 0) { u = 1; w = 2; } else { u = 0; w = 2; } return [p[u] * e, p[w] * e]; }
  for (a = 0; a < 3; a++) {
    b = (a + 1) % 3; c = (a + 2) % 3;
    for (sa = -1; sa <= 1; sa += 2) {
      if (semBase && a === 2 && sa < 0) continue;
      var P = [pt(a, fim(a, sa), b, lo[b] + r, c, lo[c] + r), pt(a, fim(a, sa), b, hi[b] - r, c, lo[c] + r), pt(a, fim(a, sa), b, hi[b] - r, c, hi[c] - r), pt(a, fim(a, sa), b, lo[b] + r, c, hi[c] - r)];
      n = [0, 0, 0]; n[a] = sa;
      q.quad(P[0], P[1], P[2], P[3], n, P.map(function (p) { return uvDe(p, a); }));
    }
    /* arestas ao longo de c, entre as faces a e b */
    for (sa = -1; sa <= 1; sa += 2) for (sb = -1; sb <= 1; sb += 2) {
      if (semBase && ((a === 2 && sa < 0) || (b === 2 && sb < 0))) continue;
      var A0 = pt(a, fim(a, sa), b, fim(b, sb) - sb * r, c, lo[c] + r), A1 = pt(a, fim(a, sa), b, fim(b, sb) - sb * r, c, hi[c] - r);
      var B0 = pt(a, fim(a, sa) - sa * r, b, fim(b, sb), c, lo[c] + r), B1 = pt(a, fim(a, sa) - sa * r, b, fim(b, sb), c, hi[c] - r);
      n = [0, 0, 0]; n[a] = sa * k; n[b] = sb * k;
      q.quad(A0, A1, B1, B0, n, [uvDe(A0, a), uvDe(A1, a), uvDe(B1, a), uvDe(B0, a)]);
    }
  }
  for (sa = -1; sa <= 1; sa += 2) for (sb = -1; sb <= 1; sb += 2) for (sc = -1; sc <= 1; sc += 2) {
    if (semBase && sc < 0) continue;
    var c0 = [fim(0, sa), fim(1, sb) - sb * r, fim(2, sc) - sc * r], c1 = [fim(0, sa) - sa * r, fim(1, sb), fim(2, sc) - sc * r], c2 = [fim(0, sa) - sa * r, fim(1, sb) - sb * r, fim(2, sc)];
    q.tri(c0, c1, c2, [sa * k3, sb * k3, sc * k3], [uvDe(c0, 2), uvDe(c1, 2), uvDe(c2, 2)]);
  }
};
/* face plana qualquer (4 pontos): a normal sai da geometria, virada para o lado de "dica"; uv automático em metros */
Malha.prototype.face = function (p0, p1, p2, p3, dica, e) {
  var ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2], bx = p3[0] - p0[0], by = p3[1] - p0[1], bz = p3[2] - p0[2];
  var nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, hl, tx, ty;
  nx /= l; ny /= l; nz /= l; e = e || 1;
  if (nx * dica[0] + ny * dica[1] + nz * dica[2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
  hl = hyp(nx, ny);
  function uv(p) { if (hl < 0.5) return [p[0] * e, p[1] * e]; tx = -ny / hl; ty = nx / hl; return [(p[0] * tx + p[1] * ty) * e, p[2] * e]; }
  this.quad(p0, p1, p2, p3, [nx, ny, nz], [uv(p0), uv(p1), uv(p2), uv(p3)]);
};
/* acrescenta uma geometria do three.js (já em coordenadas do three), com matriz opcional */
Malha.prototype.geo = function (g, m) {
  var p = g.attributes.position, nn = g.attributes.normal, uu = g.attributes.uv, ix = g.index, base = this.n, i, v = new T3.Vector3(), nm = m ? new T3.Matrix3().getNormalMatrix(m) : null;
  for (i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); this.pos.push(v.x, v.y, v.z);
    v.fromBufferAttribute(nn, i); if (nm) v.applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
    this.uv.push(uu ? uu.getX(i) : 0, uu ? uu.getY(i) : 0);
  }
  this.n += p.count;
  if (ix) for (i = 0; i < ix.count; i++) this.idx.push(base + ix.getX(i)); else for (i = 0; i < p.count; i++) this.idx.push(base + i);
  g.dispose();
};
/* idem, posicionando em coordenadas de planta: centro (x,y,z), giro em graus em torno do eixo vertical, escala */
Malha.prototype.peca = function (g, x, y, z, graus, sx, sy, sz) {
  var m = new T3.Matrix4().compose(new T3.Vector3(x, z, -y), new T3.Quaternion().setFromAxisAngle(new T3.Vector3(0, 1, 0), (graus || 0) * Math.PI / 180), new T3.Vector3(sx || 1, sy || sx || 1, sz || sx || 1));
  this.geo(g, m);
};
Malha.prototype.pronta = function () {
  if (!this.n) return null;
  var g = new T3.BufferGeometry();
  g.setAttribute('position', new T3.BufferAttribute(new Float32Array(this.pos), 3));
  g.setAttribute('normal', new T3.BufferAttribute(new Float32Array(this.nor), 3));
  g.setAttribute('uv', new T3.BufferAttribute(new Float32Array(this.uv), 2));
  g.setIndex(new T3.BufferAttribute(this.n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
};
function Obra() { this.m = {}; }
Obra.prototype.de = function (ch) { return this.m[ch] || (this.m[ch] = new Malha()); };

/* ---------- ruído e telas ---------- */
function reticula(seed, px, py) {                             // ruído de valor 2D periódico (px × py células)
  var r = rng(seed), g = new Float32Array(px * py), i;
  for (i = 0; i < g.length; i++) g[i] = r();
  return function (x, y) {
    var xf = Math.floor(x), yf = Math.floor(y), fx = x - xf, fy = y - yf;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var x0 = ((xf % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yf % py) + py) % py, y1 = (y0 + 1) % py;
    var a = g[y0 * px + x0], b = g[y0 * px + x1], c = g[y1 * px + x0], d = g[y1 * px + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
function hash2(a, b, s) { var h = Math.imul(a * 374761393 + b * 668265263 + (s || 0) * 362437, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function tela(w, h) { var c = doc.createElement('canvas'); c.width = w; c.height = h; return c; }
var MAX_ANISO = 4;
function texDe(c, srgb, semRep) {
  var t = new T3.CanvasTexture(c);
  if (!semRep) t.wrapS = t.wrapT = T3.RepeatWrapping;
  if (srgb) t.encoding = T3.sRGBEncoding;
  t.anisotropy = MAX_ANISO;
  return t;
}
/* trabalho em fatias: as rotinas longas são geradores que cedem a vez quando o prazo da fatia acaba (ver rodar()) */
var PRAZO = Infinity;
function agoraMs() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }
function cedeu() { return agoraMs() > PRAZO; }
/* pinta uma textura ponto a ponto: fn(u, v, o) preenche o.r o.g o.b (0..255 sRGB), o.ro (aspereza 0..1) e o.h (altura, para o relevo) */
function* pintar(S, fn, quer) {
  quer = quer || {};
  var c = tela(S, S), cx = c.getContext('2d'), im = cx.createImageData(S, S), d = im.data, o = { r: 0, g: 0, b: 0, ro: 0.5, h: 0 };
  var R = quer.ro ? new Uint8ClampedArray(S * S * 4) : null, H = quer.rel ? new Float32Array(S * S) : null, x, y, i, k;
  for (y = 0; y < S; y++) {
    for (x = 0; x < S; x++) {
      fn((x + 0.5) / S, (y + 0.5) / S, o); i = (y * S + x) * 4;
      d[i] = o.r; d[i + 1] = o.g; d[i + 2] = o.b; d[i + 3] = 255;
      if (R) { k = o.ro * 255; R[i] = k; R[i + 1] = k; R[i + 2] = k; R[i + 3] = 255; }
      if (H) H[y * S + x] = o.h;
    }
    if (!(y & 3) && cedeu()) yield;
  }
  cx.putImageData(im, 0, 0);
  var out = { map: texDe(c, true) };
  if (R) { var c2 = tela(S, S), x2 = c2.getContext('2d'), i2 = x2.createImageData(S, S); i2.data.set(R); x2.putImageData(i2, 0, 0); out.ro = texDe(c2, false); }
  if (H) { yield; out.rel = yield* relevo(H, S, quer.rel); }
  return out;
}
function* relevo(H, S, forca) {                               // mapa de normais a partir da altura (com emenda nas bordas)
  var c = tela(S, S), cx = c.getContext('2d'), im = cx.createImageData(S, S), d = im.data, x, y, i, dx, dy, l;
  for (y = 0; y < S; y++) {
    for (x = 0; x < S; x++) {
      dx = (H[y * S + (x + 1) % S] - H[y * S + (x + S - 1) % S]) * forca; dy = (H[((y + 1) % S) * S + x] - H[((y + S - 1) % S) * S + x]) * forca;
      l = Math.sqrt(dx * dx + dy * dy + 1); i = (y * S + x) * 4;
      d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    if (!(y & 15) && cedeu()) yield;
  }
  cx.putImageData(im, 0, 0);
  return texDe(c, false);
}

/* ---------- texturas procedurais (nenhuma imagem baixada) ---------- */
/* lajotas: n peças por lado; junta, leve variação de tom entre peças, nuvens e veios; aspereza maior na junta */
function* texLajota(S, n, cor, seed, o) {
  o = o || {};
  var n1 = reticula(seed, 6, 6), n2 = reticula(seed + 1, 28, 28), n3 = reticula(seed + 2, 160, 160), n4 = reticula(seed + 3, 9, 40), px = S / n;
  var jw = o.junta || 1.6, bw = 2.2, jc = o.corJunta || [150, 145, 136], vr = o.variacao === undefined ? 0.05 : o.variacao, ro0 = o.ro === undefined ? 0.2 : o.ro, veio = o.veio === undefined ? 1 : o.veio;
  return yield* pintar(S, function (u, v, q) {
    var tu = u * n, tv = v * n, ix = Math.floor(tu), iy = Math.floor(tv), fu = tu - ix, fv = tv - iy, e = Math.min(fu, 1 - fu, fv, 1 - fv) * px;
    var hx = hash2(ix, iy, seed), hy = hash2(ix, iy, seed + 9), uu = u + hx * 3.7, vv = v + hy * 5.3, tl = 1 + (hx - 0.5) * vr;
    var m = (n1(uu * 6, vv * 6) - 0.5) * 0.06 + (n2(uu * 28, vv * 28) - 0.5) * 0.035 + (n3(u * 160, v * 160) - 0.5) * 0.022, ve = Math.abs(n4(uu * 9, vv * 40) - 0.5);
    if (ve < 0.02) m -= (0.02 - ve) * 0.9 * veio;
    var r = cor[0] * tl * (1 + m), g = cor[1] * tl * (1 + m), b = cor[2] * tl * (1 + m * 1.15) * (1 + (hy - 0.5) * vr * 0.5);
    var ro = ro0 + (n2(uu * 28, vv * 28) - 0.5) * 0.07 + (n3(u * 160, v * 160) - 0.5) * 0.05, h = 1, k;
    if (e < jw + bw) {
      if (e < jw) { k = 1; h = 0; } else { k = 0; h = (e - jw) / bw; h = h * h * (3 - 2 * h); }
      if (k) { var jn = 0.9 + (n3(u * 160, v * 160) - 0.5) * 0.25; r = jc[0] * jn; g = jc[1] * jn; b = jc[2] * jn; ro = 0.92; }
    }
    q.r = r; q.g = g; q.b = b; q.ro = ro; q.h = h;
  }, { ro: true, rel: o.rel === undefined ? 1.1 : o.rel });
}
/* piso liso de banheiro: sem junta, só nuvens bem leves */
function* texLiso(S, cor, seed) {
  var n1 = reticula(seed, 5, 5), n2 = reticula(seed + 1, 22, 22), n3 = reticula(seed + 2, 128, 128);
  return yield* pintar(S, function (u, v, q) {
    var m = (n1(u * 5, v * 5) - 0.5) * 0.07 + (n2(u * 22, v * 22) - 0.5) * 0.04 + (n3(u * 128, v * 128) - 0.5) * 0.03;
    q.r = cor[0] * (1 + m); q.g = cor[1] * (1 + m); q.b = cor[2] * (1 + m); q.ro = 0.3 + (n2(u * 22, v * 22) - 0.5) * 0.12;
  }, { ro: true });
}
/* pedra em placas (terraço): fiadas com placas de comprimentos variados, tons de pedra, superfície lascada */
function* texPedraPiso(S, seed) {
  var r = rng(seed), fi = 6, fiadas = [], i, x, pal = [[214, 196, 160], [223, 207, 172], [200, 181, 150], [216, 192, 152], [206, 184, 164], [190, 184, 168], [226, 212, 184]];
  for (i = 0; i < fi; i++) { var b = [], off = r(); x = 0; while (x < 5.5) { x += r() < 0.45 ? 1 : (r() < 0.6 ? 1.5 : 2); b.push(Math.min(x, 6)); } if (b[b.length - 1] < 6) b.push(6); fiadas.push({ b: b, off: off * 0.8, c: b.map(function () { return Math.floor(r() * pal.length); }), t: b.map(function () { return 0.92 + r() * 0.16; }) }); }
  var n1 = reticula(seed + 1, 12, 12), n2 = reticula(seed + 2, 48, 48), n3 = reticula(seed + 3, 200, 200), n4 = reticula(seed + 4, 5, 5), px = S / fi;
  return yield* pintar(S, function (u, v, q) {
    var tv = v * fi, iy = Math.floor(tv), fv = tv - iy, F = fiadas[iy % fi], tu = ((u * 6 + F.off) % 6 + 6) % 6, k = 0, a = 0;
    while (k < F.b.length - 1 && tu > F.b[k]) k++;
    a = k ? F.b[k - 1] : 0;
    var e = Math.min((tu - a) * px, (F.b[k] - tu) * px, fv * px, (1 - fv) * px), c = pal[F.c[k]], t = F.t[k];
    var uu = u + k * 0.37 + iy * 0.19, lasca = n1(uu * 12, v * 12) * 0.55 + n2(uu * 48, v * 48) * 0.3 + n3(u * 200, v * 200) * 0.15, m = (lasca - 0.5) * 0.22 + (n4(u * 5, v * 5) - 0.5) * 0.08;
    var rr = c[0] * t * (1 + m), g = c[1] * t * (1 + m), bb = c[2] * t * (1 + m * 1.2), h = 0.55 + lasca * 0.45, ro = 0.82 + (lasca - 0.5) * 0.2, jw = 3.2;
    if (e < jw + 3) { var kk = e < jw ? 1 : 1 - (e - jw) / 3; kk = kk * kk; rr += (128 - rr) * kk; g += (120 - g) * kk; bb += (106 - bb) * kk; h *= 1 - kk; ro += (0.95 - ro) * kk; }
    q.r = rr; q.g = g; q.b = bb; q.ro = ro; q.h = h;
  }, { ro: true, rel: 2.6 });
}
/* parede de pedra em filetes (canjiquinha): fiadas finas de alturas diferentes, pedras de tons terrosos, junta funda */
function* texPedraParede(S, seed) {
  var r = rng(seed), fiadas = [], y = 0, pal = [[184, 156, 118], [198, 172, 134], [168, 140, 106], [208, 186, 150], [156, 134, 110], [190, 160, 120], [176, 150, 122], [214, 196, 164], [170, 126, 90], [146, 118, 92]];
  while (y < 1) { var hh = 0.02 + r() * 0.028; if (1 - y - hh < 0.02) hh = 1 - y; var b = [], x = 0; while (x < 1) { x += 0.05 + r() * r() * 0.3; if (1 - x < 0.05) x = 1; b.push(Math.min(x, 1)); }
    var tomF = 0.9 + r() * 0.2;
    fiadas.push({ y0: y, y1: y + hh, b: b, off: r(), c: b.map(function () { var q = r(); return Math.floor((q < 0.86 ? q / 0.86 * 8 : 8 + (q - 0.86) / 0.14 * 2)); }), t: b.map(function () { return tomF * (0.88 + r() * 0.24); }), p: b.map(function () { return 0.3 + r() * 0.7; }) }); y += hh; }
  var n1 = reticula(seed + 1, 20, 20), n2 = reticula(seed + 2, 90, 90), n3 = reticula(seed + 3, 256, 256), n4 = reticula(seed + 4, 3, 3);
  return yield* pintar(S, function (u, v, q) {
    var k = 0, F, tu, j = 0, a;
    while (k < fiadas.length - 1 && v > fiadas[k].y1) k++;
    F = fiadas[k]; tu = ((u + F.off) % 1 + 1) % 1;
    while (j < F.b.length - 1 && tu > F.b[j]) j++;
    a = j ? F.b[j - 1] : 0;
    var e = Math.min((tu - a), (F.b[j] - tu), (v - F.y0), (F.y1 - v)) * S, c = pal[F.c[j]], t = F.t[j] * (0.93 + 0.14 * n4(u * 3, v * 3));
    var uu = u + j * 0.31 + k * 0.13, sup = n1(uu * 20, v * 20) * 0.5 + n2(uu * 90, v * 90) * 0.32 + n3(u * 256, v * 256) * 0.18, m = (sup - 0.5) * 0.4;
    var rr = c[0] * t * (1 + m), g = c[1] * t * (1 + m), bb = c[2] * t * (1 + m * 1.1), borda = Math.min(1, e / (S / 200)), h = F.p[j] * (0.4 + 0.6 * borda * (2 - borda)) + sup * 0.3, jw = S / 640;
    if (e < jw + S / 400) { var kk = e < jw ? 1 : 1 - (e - jw) / (S / 400); rr *= 1 - 0.7 * kk; g *= 1 - 0.7 * kk; bb *= 1 - 0.7 * kk; h *= 1 - kk; }
    q.r = rr; q.g = g; q.b = bb; q.ro = 0.9; q.h = h;
  }, { rel: 6 });
}
/* madeira: veio corrido ao longo de u (lâmina) ou tábuas de deck (empilhadas em v) com juntas */
function* texMadeira(S, seed, pal, tabuas) {
  var nR = reticula(seed, 3, 14), nW = reticula(seed + 1, 4, 4), nF = reticula(seed + 2, 14, 420), nF2 = reticula(seed + 3, 40, 512), nP = reticula(seed + 4, 64, 1024), nC = reticula(seed + 5, 5, 5), nB = reticula(seed + 6, 2, 40);
  var dk = pal[0], md = pal[1], lt = pal[2], r = rng(seed + 7), tb = [], i;
  for (i = 0; i < (tabuas || 0); i++) tb.push({ off: r(), tom: 0.84 + r() * 0.3, topo: r() });
  return yield* pintar(S, function (u, v, q) {
    var tom = 1, h, ro = tabuas ? 0.7 : 0.42, uu = u, vv = v, e = 99, et = 99;
    if (tabuas) {
      var tv = v * tabuas, fl = Math.floor(tv), T = tb[fl % tabuas];
      e = Math.min(tv - fl, 1 - (tv - fl)) * (S / tabuas); et = Math.abs(((u + T.topo) % 1) - 0.5) * S;
      uu = u + T.off; vv = v + Math.floor(T.off * 14) / 14; tom = T.tom;
    }
    var w = vv + (nW(uu * 4, vv * 4) - 0.5) * 0.016, rib = nR(uu * 3, w * 14); rib = rib * rib * (3 - 2 * rib);
    var band = nB(uu * 2, w * 40) - 0.5, fine = nF(uu * 14, w * 420) - 0.5, fine2 = nF2(uu * 40, w * 512) - 0.5, pore = nP(uu * 64, w * 1024), cloud = nC(u * 5, v * 5) - 0.5;
    var t = 0.5 + (rib - 0.5) * 0.3 + band * 0.12 + fine * 0.26 + fine2 * 0.2 + cloud * 0.14;
    if (pore > 0.8) t -= (pore - 0.8) * 1.4;
    t = clamp(t, 0, 1);
    var k = t < 0.5 ? t * 2 : (t - 0.5) * 2, A = t < 0.5 ? dk : md, B = t < 0.5 ? md : lt, rr = (A[0] + (B[0] - A[0]) * k) * tom, g = (A[1] + (B[1] - A[1]) * k) * tom, b = (A[2] + (B[2] - A[2]) * k) * tom;
    h = 0.8 + fine * 0.25 + fine2 * 0.15;
    if (tabuas) {
      var jw = S / 512 * 2.4;
      if (e < jw + 3) { var kk = e < jw ? 1 : 1 - (e - jw) / 3; rr *= 1 - 0.85 * kk; g *= 1 - 0.85 * kk; b *= 1 - 0.85 * kk; h *= 1 - kk; ro = 0.9; }
      else if (et < 1.6) { rr *= 0.45; g *= 0.45; b *= 0.45; h *= 0.3; }
    }
    q.r = rr; q.g = g; q.b = b; q.ro = clamp(ro + fine * 0.1, 0.05, 1); q.h = h;
  }, { ro: true, rel: tabuas ? 2.4 : 0.7 });
}
/* azulejo retificado branco (colunas × linhas), esmalte levemente ondulado */
function* texAzulejo(S, seed) {
  var nx = 4, ny = 2, n1 = reticula(seed, 9, 9), n2 = reticula(seed + 1, 40, 40), n3 = reticula(seed + 2, 150, 150);
  return yield* pintar(S, function (u, v, q) {
    var tu = u * nx, tv = v * ny, ix = Math.floor(tu), iy = Math.floor(tv), e = Math.min((tu - ix) * S / nx, (1 - tu + ix) * S / nx, (tv - iy) * S / ny, (1 - tv + iy) * S / ny);
    var tl = 1 + (hash2(ix, iy, seed) - 0.5) * 0.018, m = (n2(u * 40, v * 40) - 0.5) * 0.012, r = 240 * tl * (1 + m), g = 240 * tl * (1 + m), b = 236 * tl * (1 + m), ro = 0.11 + (n2(u * 40, v * 40) - 0.5) * 0.04, h = 1 + (n1(u * 9 + ix * 1.7, v * 9 + iy * 2.3) - 0.5) * 0.5;
    if (e < 3.4) { if (e < 1.3) { var j = 0.94 + (n3(u * 150, v * 150) - 0.5) * 0.2; r = 186 * j; g = 186 * j; b = 182 * j; ro = 0.9; h = 0; } else h *= (e - 1.3) / 2.1; }
    q.r = r; q.g = g; q.b = b; q.ro = ro; q.h = h;
  }, { ro: true, rel: 1.3 });
}
function* texPastilha(S, seed) {
  var n = 16, pal = [[36, 126, 176], [56, 152, 194], [26, 104, 162], [84, 172, 204], [44, 138, 186]], n1 = reticula(seed, 64, 64);
  return yield* pintar(S, function (u, v, q) {
    var tu = u * n, tv = v * n, ix = Math.floor(tu), iy = Math.floor(tv), e = Math.min(tu - ix, 1 - tu + ix, tv - iy, 1 - tv + iy) * S / n, c = pal[Math.floor(hash2(ix, iy, seed) * pal.length)], t = 0.92 + hash2(ix, iy, seed + 3) * 0.16 + (n1(u * 64, v * 64) - 0.5) * 0.06;
    if (e < 1.5) { q.r = 214; q.g = 226; q.b = 230; } else { q.r = c[0] * t; q.g = c[1] * t; q.b = c[2] * t; }
  });
}
/* granito / pedra polida salpicada */
function* texGranito(S, seed, base, salp) {
  var n1 = reticula(seed, 90, 90), n2 = reticula(seed + 1, 230, 230), n3 = reticula(seed + 2, 12, 12);
  return yield* pintar(S, function (u, v, q) {
    var a = n1(u * 90, v * 90), b = n2(u * 230, v * 230), c = n3(u * 12, v * 12), m = 1 + (c - 0.5) * 0.12, k = 0;
    if (a > 0.66) k = (a - 0.66) * 2.6 * salp; else if (a < 0.3) k = -(0.3 - a) * 1.6;
    if (b > 0.78) k += (b - 0.78) * 3 * salp;
    q.r = base[0] * m + k * 150; q.g = base[1] * m + k * 150; q.b = base[2] * m + k * 146; q.ro = 0.16 + b * 0.08;
  }, { ro: true });
}
/* pintura: variação de tom quase invisível + relevo de rolo (fino) ou de grafiato (riscado, para fora) */
function* texPintura(S, seed, grafiato) {
  var n1 = reticula(seed, 4, 4), n2 = reticula(seed + 1, 17, 17), n3 = reticula(seed + 2, 110, 110), n4 = reticula(seed + 3, 256, 256), n5 = reticula(seed + 4, 180, 14);
  return yield* pintar(S, function (u, v, q) {
    var m = (n1(u * 4, v * 4) - 0.5) * (grafiato ? 0.06 : 0.022) + (n2(u * 17, v * 17) - 0.5) * (grafiato ? 0.04 : 0.012), c = 247 * (1 + m);
    q.r = c; q.g = c; q.b = c;
    q.h = grafiato ? n5(u * 180, v * 14) * 0.7 + n3(u * 110, v * 110) * 0.3 : n3(u * 110, v * 110) * 0.6 + n4(u * 256, v * 256) * 0.4;
  }, { rel: grafiato ? 2.4 : 1.5 });
}
function* texConcreto(S, seed) {
  var n1 = reticula(seed, 5, 5), n2 = reticula(seed + 1, 30, 30), n3 = reticula(seed + 2, 190, 190);
  return yield* pintar(S, function (u, v, q) {
    var m = (n1(u * 5, v * 5) - 0.5) * 0.2 + (n2(u * 30, v * 30) - 0.5) * 0.12 + (n3(u * 190, v * 190) - 0.5) * 0.1, c = 168 * (1 + m);
    q.r = c; q.g = c * 0.99; q.b = c * 0.96; q.h = n2(u * 30, v * 30) * 0.4 + n3(u * 190, v * 190) * 0.6;
  }, { rel: 1.6 });
}
/* papel de parede: linho com listras finas em dois tons */
function* texPapel(S, seed) {
  var n1 = reticula(seed, 256, 6), n2 = reticula(seed + 1, 6, 256), n3 = reticula(seed + 2, 7, 7);
  return yield* pintar(S, function (u, v, q) {
    var lin = (n1(u * 256, v * 6) - 0.5) * 0.09 + (n2(u * 6, v * 256) - 0.5) * 0.09, lis = Math.floor(u * 12) % 2, sub = Math.abs((u * 12) % 1 - 0.5) < 0.04 ? 0.93 : 1, m = (1 + lin + (n3(u * 7, v * 7) - 0.5) * 0.04) * sub;
    var c = lis ? [176, 186, 180] : [196, 203, 196];
    q.r = c[0] * m; q.g = c[1] * m; q.b = c[2] * m; q.h = 0.5 + lin * 3;
  }, { rel: 0.9 });
}
function* texTelha(S) {
  var n1 = reticula(71, 30, 30), n2 = reticula(72, 120, 120);
  return yield* pintar(S, function (u, v, q) {
    var tu = u * 10, c = Math.abs((tu % 1) - 0.5) * 2, tv = (v * 6 + Math.floor(tu) * 0.5) % 1, sh = 0.62 + 0.38 * Math.sqrt(1 - c * c * 0.92), bo = tv < 0.06 ? 0.6 : 1, t = hash2(Math.floor(tu), Math.floor(v * 6 + Math.floor(tu) * 0.5), 5);
    var m = sh * bo * (0.84 + t * 0.3) * (1 + (n1(u * 30, v * 30) - 0.5) * 0.2 + (n2(u * 120, v * 120) - 0.5) * 0.12);
    q.r = 176 * m; q.g = 96 * m; q.b = 62 * m; q.h = Math.sqrt(1 - c * c * 0.92) * bo;
  }, { rel: 3 });
}
/* fachada de prédio vizinho: faixas de laje, janelas de tamanhos variados, sacadas; devolve também as janelas acesas (noite) */
function texFachada(seed, cor) {
  var W = 256, H = 512, c = tela(W, H), x = c.getContext('2d'), e = tela(W, H), y = e.getContext('2d'), r = rng(seed), i, j, cols = 4, rows = 8, cw = W / cols, rh = H / rows;
  x.fillStyle = 'rgb(' + cor.join(',') + ')'; x.fillRect(0, 0, W, H); y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
  for (i = 0; i < 1400; i++) { x.fillStyle = 'rgba(' + (r() < 0.5 ? '0,0,0,' : '255,255,255,') + (r() * 0.04) + ')'; x.fillRect(r() * W, r() * H, 2 + r() * 40, 1 + r() * 3); }
  var tipoCol = []; for (i = 0; i < cols; i++) tipoCol.push(r() < 0.35 ? 1 : 0);                  // 1 = coluna de sacadas
  for (j = 0; j < rows; j++) {
    x.fillStyle = 'rgba(0,0,0,0.2)'; x.fillRect(0, j * rh + rh - 5, W, 3); x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(0, j * rh + rh - 8, W, 3);
    for (i = 0; i < cols; i++) {
      var sac = tipoCol[i], ww = cw * (sac ? 0.74 : 0.5 + r() * 0.12), wh = rh * (sac ? 0.66 : 0.44), wx = i * cw + (cw - ww) / 2, wy = j * rh + rh * (sac ? 0.14 : 0.24), g = 26 + r() * 22;
      x.fillStyle = 'rgb(' + (g * 0.75 | 0) + ',' + (g * 0.92 | 0) + ',' + (g * 1.15 | 0) + ')'; x.fillRect(wx, wy, ww, wh);
      var gr = x.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, 'rgba(170,200,230,' + (0.22 + r() * 0.2) + ')'); gr.addColorStop(0.6, 'rgba(120,150,180,0.05)'); x.fillStyle = gr; x.fillRect(wx, wy, ww, wh);
      if (r() < 0.45) { x.fillStyle = 'rgba(232,226,212,' + (0.5 + r() * 0.35) + ')'; x.fillRect(wx + (r() < 0.5 ? 0 : ww * 0.5), wy, ww * 0.5, wh); }   // cortina fechada em meia janela
      x.strokeStyle = 'rgba(240,240,238,0.95)'; x.lineWidth = 2; x.strokeRect(wx, wy, ww, wh); x.beginPath(); x.moveTo(wx + ww / 2, wy); x.lineTo(wx + ww / 2, wy + wh); x.stroke();
      if (sac) { x.fillStyle = 'rgba(' + cor.map(function (v) { return Math.round(v * 0.86); }).join(',') + ',1)'; x.fillRect(wx - 5, wy + wh * 0.62, ww + 10, wh * 0.4); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(wx - 5, wy + wh * 1.02, ww + 10, 3); }
      else if (r() < 0.3) { x.fillStyle = 'rgba(226,226,222,1)'; x.fillRect(wx + ww * 0.1, wy + wh + 5, ww * 0.42, rh * 0.12); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(wx + ww * 0.1, wy + wh + 5 + rh * 0.12, ww * 0.42, 2); }
      if (r() < 0.42) { y.fillStyle = r() < 0.75 ? 'rgb(255,' + (190 + r() * 40 | 0) + ',' + (120 + r() * 50 | 0) + ')' : 'rgb(190,215,255)'; y.globalAlpha = 0.45 + r() * 0.55; y.fillRect(wx + 2, wy + 2, ww - 4, (sac ? 0.6 : 1) * wh - 4); y.globalAlpha = 1; }
    }
  }
  return { map: texDe(c, true), emi: texDe(e, true) };
}
function* texMata(S, seed) {
  var n1 = reticula(seed, 7, 7), n2 = reticula(seed + 1, 26, 26), n3 = reticula(seed + 2, 90, 90);
  return yield* pintar(S, function (u, v, q) {
    var a = n1(u * 7, v * 7) * 0.4 + n2(u * 26, v * 26) * 0.38 + n3(u * 90, v * 90) * 0.22, t = clamp((a - 0.3) * 2.2, 0, 1);
    q.r = 30 + t * 62; q.g = 56 + t * 78; q.b = 24 + t * 30; q.h = a;
  }, { rel: 3 });
}
function* texAsfalto(S, seed) {
  var n1 = reticula(seed, 6, 6), n2 = reticula(seed + 1, 200, 200);
  return yield* pintar(S, function (u, v, q) { var c = 74 * (1 + (n1(u * 6, v * 6) - 0.5) * 0.16 + (n2(u * 200, v * 200) - 0.5) * 0.3); q.r = c; q.g = c; q.b = c * 1.04; });
}
/* ondas da piscina (DataTexture): RG = inclinação, B = cáustica, A = altura; periódica */
function* texOndas(S) {
  var r = rng(404), comp = [], i, x, y, H = new Float32Array(S * S), d = new Uint8Array(S * S * 4), mn = 1e9, mx = -1e9;
  for (i = 0; i < 14; i++) { var kx = Math.round((r() - 0.5) * 14), ky = Math.round((r() - 0.5) * 14); if (!kx && !ky) kx = 2; comp.push([kx, ky, r() * 6.283, 1 / Math.pow(hyp(kx, ky), 1.15)]); }
  for (y = 0; y < S; y++) { for (x = 0; x < S; x++) { var h = 0; for (i = 0; i < comp.length; i++) h += comp[i][3] * Math.sin(6.2831853 * (comp[i][0] * x + comp[i][1] * y) / S + comp[i][2]); H[y * S + x] = h; mn = Math.min(mn, h); mx = Math.max(mx, h); } if (!(y & 7) && cedeu()) yield; }
  for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
    var c = H[y * S + x], l = H[y * S + (x + S - 1) % S], rr = H[y * S + (x + 1) % S], u = H[((y + S - 1) % S) * S + x], dn = H[((y + 1) % S) * S + x], k = S / 256 * 6;
    var dx = (rr - l) * k, dy = (dn - u) * k, lap = (l + rr + u + dn - 4 * c) * k * k * 2.2, ca = clamp(0.32 - lap, 0, 1); i = (y * S + x) * 4;
    d[i] = clamp(0.5 + dx * 0.5, 0, 1) * 255; d[i + 1] = clamp(0.5 + dy * 0.5, 0, 1) * 255; d[i + 2] = ca * ca * 255; d[i + 3] = (c - mn) / (mx - mn) * 255;
  }
  var t = new T3.DataTexture(d, S, S, T3.RGBAFormat); t.wrapS = t.wrapT = T3.RepeatWrapping; t.minFilter = T3.LinearMipmapLinearFilter; t.magFilter = T3.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/* ---------- uniformes compartilhados e remendo dos materiais padrão do three.js ----------
   Luz em planta: uma textura por andar (lado a lado num atlas) guarda, para cada ponto da planta,
   R = quanto de luz do dia chega ali (1 = céu aberto), G = luz rebatida das luminárias, BA = de onde vem a luz do dia.
   Cada luminária tem um "mapa de visibilidade" em planta (o que ela enxerga por cima das paredes e através dos vãos),
   então a luz atravessa as portas e não vaza pelas paredes, sem custar mapas de sombra. */
var UNI = null, N_LAMP = 24;
function criarUniformes() {
  var i, P = [], C = [], A = [];
  for (i = 0; i < N_LAMP; i++) { P.push(new T3.Vector4()); C.push(new T3.Vector4()); A.push(new T3.Vector3()); }
  UNI = {
    uPlCampo: { value: null }, uPlOrg: { value: new T3.Vector4(0, 0, 1, 1) }, uPlNiv: { value: ALT.andar - ALT.laje / 2 },
    uPlEsc: { value: new T3.Vector4(1, 1, -1, -1) }, uPlEscP: { value: new T3.Vector4(0, 1, 0, 0) },
    uPlCeu: { value: new T3.Vector3(1, 1, 1) }, uPlLamp: { value: new T3.Vector4(1, 0.8, 0.6, 0) }, uPlK: { value: new T3.Vector4(0.5, 0.22, 0.5, 1) },
    uPlPos: { value: P }, uPlCor: { value: C }, uPlAlt: { value: A }, uPlN: { value: 0 }, uPlVis: { value: null },
    uReflTex: { value: null }, uReflMat: { value: new T3.Matrix4() }, uReflK: { value: new T3.Vector2(0, 0) },
    uEspTex: { value: null }, uEspMat: { value: new T3.Matrix4() }, uEspK: { value: 0 },
    uTempo: { value: 0 }, uOndas: { value: null }, uPast: { value: null }, uPisc0: { value: new T3.Vector3() }, uPisc1: { value: new T3.Vector3(1, 1, 1) },
    uAguaLuz: { value: new T3.Vector3(1, 1, 1) }, uAguaK: { value: new T3.Vector4(0.16, 1.4, 0, 0) }
  };
}
var GLSL_DECL = [
  'uniform sampler2D uPlCampo; uniform vec4 uPlOrg; uniform float uPlNiv; uniform vec3 uPlCeu; uniform vec4 uPlLamp; uniform vec4 uPlK; uniform vec4 uPlEsc; uniform vec4 uPlEscP;',
  'uniform vec4 uPlPos[ ' + N_LAMP + ' ]; uniform vec4 uPlCor[ ' + N_LAMP + ' ]; uniform vec3 uPlAlt[ ' + N_LAMP + ' ]; uniform int uPlN; uniform sampler2D uPlVis;',
  'uniform sampler2D uReflTex; uniform mat4 uReflMat; uniform vec2 uReflK; uniform sampler2D uEspTex; uniform mat4 uEspMat; uniform float uEspK;',
  'uniform float uTempo; uniform sampler2D uOndas; uniform sampler2D uPast; uniform vec3 uPisc0; uniform vec3 uPisc1; uniform vec3 uAguaLuz; uniform vec4 uAguaK;', ''].join('\n');
function glslLuz(modo) {
  return [
    '{',
    '  vec3 pWP = ( vec4( geometry.position, 0.0 ) * viewMatrix ).xyz + cameraPosition;',
    '  vec3 pWN = inverseTransformDirection( geometry.normal, viewMatrix );',
    '  vec2 pUv = ( pWP.xz + pWN.xz * 0.12 - uPlOrg.xy ) * uPlOrg.zw;',
    '  float pY = pWP.y;',                         // o 2º lance da escada passa por cima do lavabo: ali, acima do forro, vale a luz do andar de cima
    '  if ( pWP.x > uPlEsc.x && pWP.x < uPlEsc.z && pWP.z > uPlEsc.y && pWP.z < uPlEsc.w && dot( uPlEscP.xyz, pWP ) + uPlEscP.w > 0.012 ) pY = max( pY, uPlNiv + 0.06 );',
    '  pUv = clamp( pUv, 0.003, 0.997 ); pUv.x = ( pUv.x + step( uPlNiv, pY ) ) * 0.5;',
    '  vec4 pF = texture2D( uPlCampo, pUv );',
    '  float pDentro = 1.0 - smoothstep( 0.86, 0.97, pF.r );',
    '  vec2 pDir = pF.ba * 2.0 - 1.0;',
    '  float pLado = ( 1.0 + uPlK.x * dot( pWN.xz, pDir ) ) * ( 0.93 + 0.07 * pWN.y );',
    '  #if defined( USE_ENVMAP ) && defined( RE_IndirectDiffuse )',
    '  float pLum = dot( iblIrradiance, vec3( 0.3, 0.59, 0.11 ) );',                       // fora: a luz do céu chega menos azul (o entorno claro também rebate)
    '  iblIrradiance = mix( mix( iblIrradiance, vec3( pLum ) * vec3( 1.05, 1.0, 0.93 ), uPlK.z ) * uPlK.w, uPlCeu * ( pF.r * pLado ), pDentro );',
    '  #endif',
    '  #if defined( RE_IndirectDiffuse )',
    '  irradiance += uPlLamp.rgb * ( pF.g * uPlLamp.a * ( 0.8 + 0.2 * pWN.y ) );',
    '  #endif',
    '  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )',
    '  radiance = mix( radiance, radiance * ( uPlK.y * pF.r ) + uPlCeu * ( 0.27 * pF.r ), pDentro ) + uPlLamp.rgb * ( pF.g * uPlLamp.a * 0.22 );',
    '  #endif',
    modo === 1 ? [
      '  if ( uReflK.x > 0.0 && abs( pWP.y - uReflK.y ) < 0.03 && pWN.y > 0.5 ) {',
      '    vec4 rC = uReflMat * vec4( pWP, 1.0 ); vec2 rUv = rC.xy / rC.w + ( geometry.normal.xy - ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xy ) * 0.06;',
      '    radiance = mix( radiance, texture2DLodEXT( uReflTex, rUv, 0.3 + material.roughness * 7.0 ).rgb, uReflK.x );',
      '  }'].join('\n') : '',
    modo === 3 ? [                                // espelho de parede: reflexo planar de verdade quando está à vista; senão, o ambiente
      '  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )',
      '  if ( uEspK > 0.0 ) { vec4 eC = uEspMat * vec4( pWP, 1.0 ); radiance = texture2D( uEspTex, eC.xy / eC.w ).rgb; } else radiance = uPlCeu * ( 0.3 * pF.r ) + uPlLamp.rgb * ( pF.g * uPlLamp.a * 0.3 );',
      '  #endif'].join('\n') : '',
    modo === 2 ? [
      '  if ( uReflK.x > 0.0 && abs( pWP.y - uReflK.y ) < 0.05 ) {',
      '    vec4 rC = uReflMat * vec4( pWP, 1.0 ); vec2 rUv = rC.xy / rC.w + pWN.xz * 0.045;',
      '    radiance = mix( radiance, texture2DLodEXT( uReflTex, rUv, 0.6 ).rgb, uReflK.x );',
      '  }',
      '  {',                                   // o que se vê através da água: raio refratado até o fundo/paredes do tanque
      '    vec3 aV = normalize( pWP - cameraPosition ); vec3 aR = refract( aV, pWN, 0.752 ); aR += vec3( 1e-5 );',
      '    vec3 tA = ( uPisc0 - pWP ) / aR; vec3 tB = ( uPisc1 - pWP ) / aR; vec3 tM = max( tA, tB );',
      '    float aT = min( tM.x, min( tA.y, tM.z ) ); if ( aT < 0.0 ) aT = tA.y;',
      '    vec3 aH = pWP + aR * aT; vec2 aUv = aT == tA.y ? aH.xz : ( aT == tM.x ? aH.zy : aH.xy );',
      '    vec3 aCor = texture2DLodEXT( uPast, aUv * 1.25, clamp( log2( 1.0 + length( pWP - cameraPosition ) * 0.7 ), 0.0, 4.0 ) ).rgb;',
      '    float aCa = min( texture2D( uOndas, aH.xz * 0.9 + uTempo * vec2( 0.031, 0.017 ) ).b, texture2D( uOndas, aH.zx * 0.71 - uTempo * vec2( 0.023, -0.014 ) ).b );',
      '    aCor *= uAguaLuz * ( 0.62 + uAguaK.y * aCa * ( aT == tA.y ? 1.0 : 0.5 ) );',
      '    vec3 aAbs = exp( - aT * vec3( 0.85, 0.2, 0.14 ) );',
      '    aCor = aCor * aAbs + uAguaLuz * vec3( 0.02, 0.2, 0.24 ) * ( 1.0 - aAbs.r );',
      '    float aF = 0.02 + 0.98 * pow( 1.0 - saturate( dot( - aV, pWN ) ), 5.0 );',
      '    totalEmissiveRadiance += aCor * ( 1.0 - aF );',
      '  }'].join('\n') : '',
    '  for ( int i = 0; i < ' + N_LAMP + '; i ++ ) {',
    '    if ( i >= uPlN ) break;',
    '    vec3 lA = uPlAlt[ i ]; if ( pY < lA.x || pY > lA.y ) continue;',
    '    vec4 lP = uPlPos[ i ]; vec3 lV = lP.xyz - pWP; float d2 = dot( lV, lV ); if ( d2 > lP.w * lP.w ) continue;',
    '    vec4 lC = uPlCor[ i ];',
    '    vec2 lQ = ( pWP.xz + pWN.xz * 0.07 - lP.xz ) / ( 2.0 * lA.z ) + 0.5;',
    '    vec2 lT = ( vec2( mod( lC.a, 8.0 ), floor( lC.a / 8.0 ) ) + clamp( lQ, 0.01, 0.99 ) ) * vec2( 0.125, 0.25 );',
    '    float lVis = texture2D( uPlVis, lT ).r; if ( lVis < 0.004 ) continue;',
    '    float lD = sqrt( d2 ); vec3 lL = lV / lD; float lW = 1.0 - pow2( pow2( lD / lP.w ) ); lW *= lW;',
    '    IncidentLight pl; pl.color = lC.rgb * ( lVis * lW * ( 0.2 + 0.8 * smoothstep( - 0.12, 0.5, lL.y ) ) / ( d2 + 0.08 ) );',
    '    pl.direction = normalize( ( viewMatrix * vec4( lL, 0.0 ) ).xyz ); pl.visible = true;',
    '    RE_Direct( pl, geometry, material, reflectedLight );',
    '  }',
    '}', ''].join('\n');
}
var GLSL_AGUA_NORMAL = [
  '{',
  '  vec3 aWP = ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz + cameraPosition;',
  '  vec4 a1 = texture2D( uOndas, aWP.xz * 0.62 + uTempo * vec2( 0.024, 0.014 ) );',
  '  vec4 a2 = texture2D( uOndas, aWP.zx * 0.27 - uTempo * vec2( 0.017, - 0.012 ) );',
  '  vec2 aN = ( a1.rg + a2.rg - 1.0 ) * uAguaK.x;',
  '  normal = normalize( ( viewMatrix * vec4( normalize( vec3( aN.x, 1.0, aN.y ) ), 0.0 ) ).xyz );',
  '}', ''].join('\n');
function remendo(modo) {
  var luz = glslLuz(modo);
  return function (sh) {
    for (var k in UNI) sh.uniforms[k] = UNI[k];
    var f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_DECL).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + luz);
    if (modo === 2) f = f.replace('#include <normal_fragment_maps>', GLSL_AGUA_NORMAL);
    sh.fragmentShader = f;
  };
}
var REMENDOS = null;
function remendar(mat, modo) {
  modo = modo || 0;
  if (!REMENDOS) REMENDOS = [remendo(0), remendo(1), remendo(2), remendo(3)];
  mat.onBeforeCompile = REMENDOS[modo];
  mat.customProgramCacheKey = function () { return 'pl' + modo; };
  return mat;
}

/* ---------- materiais (criados uma vez; a casa pode ser refeita sem refazê-los) ---------- */
var MAT = null, TEX = null;
/* escala do uv de cada textura: repetições por metro */
var ESC = { p40: 1 / 2.0, p30: 1 / 1.5, pvar: 1 / 1.5, liso: 1 / 2.4, ppedra: 1 / 2.4, pint: 1 / 1.6, pext: 1 / 1.6, azul: 1 / 1.2, pedra: 1 / 1.25, deck: 1 / 1.5, mad: 1 / 1.4, gran: 1 / 0.9, conc: 1 / 2.2, papel: 1 / 0.9, telha: 1 / 2.0 };
function hex(c) { return new T3.Color(c); }                   // cor sRGB -> linear (ColorManagement moderno)
function* fazerMateriais(S, prog) {
  /* gerador: cada textura é pintada em fatias; prog(fração) faz a tela de espera andar. S = lado das texturas grandes */
  var s2 = Math.max(256, S >> 1), t, M = {}, X = {}, k = 0, N = 14;
  function std(o) { return remendar(new T3.MeshStandardMaterial(o), 0); }
  function fis(o) { return remendar(new T3.MeshPhysicalMaterial(o), 0); }
  function comRel(m, tx, f) { if (tx.rel) { m.normalMap = tx.rel; m.normalScale.set(f, f); } return m; }
  function ok() { k++; if (prog) prog(k / N); }
  t = X.p40 = yield* texLajota(S, 5, [226, 218, 204], 11, { junta: 1.5 * S / 1024, variacao: 0.05, ro: 0.17, corJunta: [158, 152, 142] });
  M.p40 = remendar(comRel(new T3.MeshStandardMaterial({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.5), 1); ok(); yield;
  t = X.p30 = yield* texLajota(S, 5, [229, 229, 225], 21, { junta: 2 * S / 1024, variacao: 0.035, ro: 0.24, corJunta: [152, 152, 150], veio: 0.3 });
  M.p30 = remendar(comRel(new T3.MeshStandardMaterial({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.5), 1); ok(); yield;
  t = X.pvar = yield* texLajota(s2, 5, [208, 192, 162], 31, { junta: 2.2 * s2 / 512, variacao: 0.1, ro: 0.55, corJunta: [130, 122, 108], veio: 0.2, rel: 1.8 });
  M.pvar = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.8); ok(); yield;
  t = X.liso = yield* texLiso(s2, [204, 208, 210], 41); M.liso = remendar(new T3.MeshStandardMaterial({ map: t.map, roughnessMap: t.ro, roughness: 1 }), 1); ok(); yield;
  t = X.ppedra = yield* texPedraPiso(S, 51); M.ppedra = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 1.0); ok(); yield;
  t = X.pedra = yield* texPedraParede(S, 61); M.pedra = comRel(std({ map: t.map, roughness: 0.92 }), t, 1.3); ok(); yield;
  t = X.pint = yield* texPintura(s2, 71, false);
  M.pint = comRel(std({ map: t.map, color: hex('#f3efe6'), roughness: 0.9 }), t, 0.13);
  M.teto = comRel(std({ map: t.map, color: hex('#f8f7f3'), roughness: 0.95 }), t, 0.06);
  M.guarda = comRel(std({ map: t.map, color: hex('#f4f2ed'), roughness: 0.8 }), t, 0.12); ok(); yield;
  t = X.pext = yield* texPintura(s2, 81, true);
  M.pext = comRel(std({ map: t.map, color: hex('#ebe5d9'), roughness: 0.94 }), t, 0.55);
  M.mureta = comRel(std({ map: t.map, color: hex('#e6dfd0'), roughness: 0.94 }), t, 0.55); ok(); yield;
  t = X.azul = yield* texAzulejo(s2, 91); M.azul = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.35); ok(); yield;
  t = X.deck = yield* texMadeira(S, 101, [[58, 40, 28], [102, 74, 52], [142, 108, 78]], 10); M.deck = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 1.0); ok(); yield;
  t = X.mad = yield* texMadeira(S, 111, [[112, 76, 46], [164, 120, 78], [198, 158, 112]], 0);
  M.mad = comRel(fis({ map: t.map, roughnessMap: t.ro, roughness: 1, clearcoat: 0.35, clearcoatRoughness: 0.22 }), t, 0.35); ok(); yield;
  t = X.gran = yield* texGranito(s2, 121, [156, 154, 150], 0.5); M.soleira = std({ map: t.map, roughnessMap: t.ro, roughness: 1 });
  t = X.granP = yield* texGranito(s2, 131, [26, 26, 29], 0.22); M.granito = fis({ map: t.map, roughnessMap: t.ro, roughness: 1, clearcoat: 0.6, clearcoatRoughness: 0.08 }); ok(); yield;
  t = X.conc = yield* texConcreto(s2, 141); M.conc = comRel(std({ map: t.map, color: hex('#d2cec5'), roughness: 0.95 }), t, 0.6);
  t = X.papel = yield* texPapel(s2, 151); M.papel = comRel(std({ map: t.map, roughness: 0.88 }), t, 0.3);
  t = X.telha = yield* texTelha(256); M.telha = comRel(std({ map: t.map, roughness: 0.85 }), t, 1.0); ok(); yield;
  X.past = (yield* texPastilha(s2, 161)).map; X.ondas = yield* texOndas(256); UNI.uOndas.value = X.ondas; UNI.uPast.value = X.past;
  M.agua = remendar(new T3.MeshStandardMaterial({ color: 0x000000, roughness: 0.045, metalness: 0 }), 2);
  M.pastilha = std({ map: X.past, roughness: 0.25 });
  M.rodape = fis({ color: hex('#f5f3ef'), roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.3 });
  M.laca = fis({ color: hex('#f3f1eb'), roughness: 0.36, clearcoat: 0.4, clearcoatRoughness: 0.18 });
  M.louca = fis({ color: hex('#f6f6f3'), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04 });
  M.preto = fis({ color: hex('#161618'), roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.2 });
  M.armario = fis({ color: hex('#ece9e2'), roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.2 });
  M.alu = std({ color: hex('#1d1d1f'), metalness: 0.75, roughness: 0.38 });
  M.inox = std({ color: hex('#c9ccd0'), metalness: 1, roughness: 0.28 });
  M.cromo = std({ color: hex('#dfe2e6'), metalness: 1, roughness: 0.12 });
  M.espelho = remendar(new T3.MeshStandardMaterial({ color: hex('#f1f4f5'), metalness: 1, roughness: 0.02 }), 3);
  M.tela = fis({ color: hex('#050506'), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 });
  M.plastico = std({ color: hex('#eeede9'), roughness: 0.5 });
  M.borracha = std({ color: hex('#2a2b2d'), roughness: 0.8 });
  function vd(op, cor) { return remendar(new T3.MeshPhysicalMaterial({ color: cor || 0x000000, roughness: 0.03, metalness: 0, transparent: true, opacity: op, depthWrite: false, side: T3.DoubleSide,
    blending: T3.CustomBlending, blendSrc: T3.OneFactor, blendDst: T3.OneMinusSrcAlphaFactor, blendEquation: T3.AddEquation }), 0); }
  M.vidro = vd(0.06); M.vidroVerde = vd(0.1, 0x020403);
  M.luzOn = new T3.MeshBasicMaterial({ color: new T3.Color(7.5, 6.0, 4.1), fog: false });
  M.luzOff = std({ color: hex('#f4f3ee'), roughness: 0.35 });
  M.luzAuto = M.luzOn;
  MAT = M; TEX = X; ok();
}
/* como cada material vira malha: lança sombra? recebe? camada 1 = vidro (fica fora do passe de oclusão) */
var REGRA = { vidro: { sombra: false, camada: 1, ordem: 5 }, vidroVerde: { sombra: false, camada: 1, ordem: 5 }, agua: { sombra: false, camada: 1 } };

/* =====================================================================================================
   4. A CASA: do estado para as malhas (paredes com vãos, pisos, tetos, esquadrias, escada, guardas, móveis)
   ===================================================================================================== */
function graus(tx, ty) { return Math.atan2(ty, tx) * 180 / Math.PI; }
function construirCasa(estado) {
  var base = Planta.BASE || {}, T = base.T || 0.15, andares = ((estado && estado.andares) || []).slice(0, 2), O = new Obra(), an = [], k;
  for (k = 0; k < andares.length; k++) an.push(analisarAndar(andares[k] || {}, T));
  var esc = an.length > 1 ? analisarEscada(andares[0], andares[1], an[0], an[1]) : null;
  var casa = { an: an, esc: esc, T: T, obra: O, lampadas: [], colisao: [], luz: [], blocos: [], decks: [], espelhos: [], piscina: null, cobertura: null };
  an.forEach(function (A, i) { casa.colisao[i] = A.colisao.slice(); casa.luz[i] = A.luz.slice(); casa.decks[i] = []; casa.blocos[i] = []; });
  function zDe(i) { return i * ALT.andar; }
  function retSeg(r, dest) { dest.push([r.x0, r.y0, r.x1, r.y0], [r.x1, r.y0, r.x1, r.y1], [r.x1, r.y1, r.x0, r.y1], [r.x0, r.y1, r.x0, r.y0]); }
  function ocupado(i, x, y, folga) {                                // parede ou móvel alto neste ponto?
    if (an[i].solido(x, y)) return true;
    for (var j = 0; j < casa.blocos[i].length; j++) if (noRet(casa.blocos[i][j], x, y, -(folga || 0))) return true;
    return false;
  }

  /* ---------- pisos, tetos e cobertura ---------- */
  function uvPiso(ch, ox, oy) {
    var e = ESC[ch], q = Math.SQRT1_2;
    if (ch === 'pvar') return function (x, y) { return [(x + y) * q * e, (y - x) * q * e]; };
    return function (x, y) { return [(x - ox) * e, (y - oy) * e]; };
  }
  function pisos(A, i) {
    var zb = zDe(i), temCima = i + 1 < an.length;
    A.comodos.forEach(function (c) {
      var ch = c.piso === 30 ? 'p30' : c.piso === 0 ? 'liso' : 'p40', chao = [c.pts], teto = [c.pts], topo = [c.fora];
      if (!c.interno) A.comodos.forEach(function (o) { if (o.interno) { chao = menosRet(chao, o.fcx); teto = menosRet(teto, o.fcx); } });
      if (esc && i === 1) esc.vao.forEach(function (r) { chao = menosRet(chao, r); });
      if (esc && i === 0) { esc.vao.forEach(function (r) { teto = menosRet(teto, r); }); teto = menosRet(teto, esc.B2); }   // sob o 2º lance o teto é o forro da escada
      chao.forEach(function (p) { O.de(ch).chapa(p, zb, true, uvPiso(ch, 0, 0.9)); });
      teto.forEach(function (p) { O.de('teto').chapa(p, zb + ALT.pe, false, uvPiso('pint', 0, 0)); });
      if (temCima) an[i + 1].comodos.forEach(function (o) { topo = menosRet(topo, o.fcx); });
      topo.forEach(function (p) { O.de('conc').chapa(p, zb + ALT.andar - (temCima ? 0.03 : 0), true, uvPiso('conc', 0, 0)); });
    });
    A.areas.forEach(function (a) {
      var ch = a.tipo === 'terraco' ? 'ppedra' : 'pvar';
      O.de(ch).chapa(a.pts, zb, true, uvPiso(ch, a.cx.x0, a.cx.y0));
      O.de('conc').chapa(a.pts, zb - ALT.laje + 0.02 - (i ? 0 : 0.15), false, uvPiso('conc', 0, 0));          // lado de baixo da laje
    });
    if (!temCima && A.comodos.length) {                              // beiral da cobertura
      var cx = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
      A.comodos.forEach(function (c) { cx.x0 = Math.min(cx.x0, c.fcx.x0); cx.y0 = Math.min(cx.y0, c.fcx.y0); cx.x1 = Math.max(cx.x1, c.fcx.x1); cx.y1 = Math.max(cx.y1, c.fcx.y1); });
      casa.cobertura = { x0: cx.x0 - 0.25, y0: cx.y0 - 0.02, x1: cx.x1 + 0.25, y1: cx.y1 + 0.25, z0: zb + ALT.andar, z1: zb + ALT.andar + 0.13 };
      O.de('guarda').caixa(casa.cobertura.x0, casa.cobertura.y0, casa.cobertura.z0, casa.cobertura.x1, casa.cobertura.y1, casa.cobertura.z1, ESC.pint);
    }
  }

  /* ---------- paredes: cada face vira panos verticais, recortados nos vãos ---------- */
  function topoFace(f, s, zT, i) {                                   // debaixo do 2º lance a parede para no forro da escada
    if (i !== 0 || !esc || !f.frente) return zT;
    var x = f.a[0] + f.tx * s, y = f.a[1] + f.ty * s;
    if (noRet(esc.B2, x - f.nx * T / 2, y - f.ny * T / 2) && noRet(esc.B2, x + f.nx * 0.05, y + f.ny * 0.05, -0.001)) return Math.max(0.3, Math.min(zT, esc.forro(esc.s2(x, y))));
    return zT;
  }
  function paredes(A, i) {
    var zb = zDe(i);
    A.faces.forEach(function (f) {
      var ext = !f.frente, ch = ext ? 'pext' : (f.frente.piso === 0 || f.frente.piso === 30) ? 'azul' : 'pint', m = O.de(ch), e = ESC[ch];
      var zA = ext ? (i === 0 ? -0.3 : zb) : zb - (i ? ALT.laje : 0), zT = ext ? zb + ALT.andar : zb + ALT.pe;
      var u0 = f.a[0] * f.tx + f.a[1] * f.ty, cortes = [0, f.comp], j, n, s0, s1, sm, o, t0, t1, ax, ay, bx, by;
      f.vaos.forEach(function (q) { cortes.push(q.s0, q.s1); });
      if (i === 0 && esc && !ext) [[esc.B2.x0, 0], [esc.B2.x1, 0], [esc.B2.y0, 1], [esc.B2.y1, 1]].forEach(function (Lr) {
        var tt = Lr[1] ? f.ty : f.tx, s; if (Math.abs(tt) < 1e-6) return; s = (Lr[0] - f.a[Lr[1]]) / tt; if (s > 0.002 && s < f.comp - 0.002) cortes.push(s);
      });
      cortes.sort(function (p, q) { return p - q; });
      for (j = 0; j + 1 < cortes.length; j++) {
        s0 = cortes[j]; s1 = cortes[j + 1]; if (s1 - s0 < 0.002) continue;
        sm = (s0 + s1) / 2; o = null;
        for (n = 0; n < f.vaos.length; n++) if (sm > f.vaos[n].s0 && sm < f.vaos[n].s1) o = f.vaos[n];
        t0 = topoFace(f, s0 + 0.001, zT, i); t1 = topoFace(f, s1 - 0.001, zT, i);
        ax = f.a[0] + f.tx * s0; ay = f.a[1] + f.ty * s0; bx = f.a[0] + f.tx * s1; by = f.a[1] + f.ty * s1;
        if (!o) m.pano(ax, ay, bx, by, zA, t0, zA, t1, f.nx, f.ny, e, u0 + s0, zb);
        else {
          if (zb + o.v.z0 > zA + 0.002) m.pano(ax, ay, bx, by, zA, zb + o.v.z0, zA, zb + o.v.z0, f.nx, f.ny, e, u0 + s0, zb);
          if (zb + o.v.z1 < Math.min(t0, t1) - 0.002) m.pano(ax, ay, bx, by, zb + o.v.z1, t0, zb + o.v.z1, t1, f.nx, f.ny, e, u0 + s0, zb);
        }
      }
      /* rodapé nos cômodos de piso 40 (banheiros e cozinha têm azulejo até o chão) */
      if (!ext && f.frente.piso !== 0 && f.frente.piso !== 30) {
        var livre = [], s = 0, r = O.de('rodape');
        f.vaos.forEach(function (q) { if (q.v.tipo === 'janela') return; var g = q.v.tipo === 'porta' ? 0.06 : 0; if (q.s0 - g - s > 0.03) livre.push([s, q.s0 - g]); s = Math.max(s, q.s1 + g); });
        if (f.comp - s > 0.03) livre.push([s, f.comp]);
        r.em(f.a[0], f.a[1], zb, graus(f.tx, f.ty));
        livre.forEach(function (q) { if (topoFace(f, (q[0] + q[1]) / 2, 9, i) > 0.5) r.caixa(q[0], 0, 0, q[1], 0.013, 0.075, 1, 1 | 2 | 8 | 32); });
        r.em();
      }
      /* roda-teto de gesso (meia-cana chanfrada) no encontro da parede com o teto */
      if (!ext && topoFace(f, 0.001, zT, i) >= zT && topoFace(f, f.comp - 0.001, zT, i) >= zT && topoFace(f, f.comp / 2, zT, i) >= zT) {
        var gs = O.de('teto'), h0 = ALT.pe - 0.055, h1 = ALT.pe - 0.012, d1 = 0.012, d2 = 0.05;
        gs.em(f.a[0], f.a[1], zb, graus(f.tx, f.ty));
        gs.face([0, d1, h0], [f.comp, d1, h0], [f.comp, d1, h0 - 0.02], [0, d1, h0 - 0.02], [0, 1, 0], ESC.pint);
        gs.face([0, d1, h0], [f.comp, d1, h0], [f.comp, d2, h1], [0, d2, h1], [0, 1, -1], ESC.pint);
        gs.face([0, d2, h1], [f.comp, d2, h1], [f.comp, d2, ALT.pe], [0, d2, ALT.pe], [0, 1, 0], ESC.pint);
        gs.face([0, 0, h0 - 0.02], [f.comp, 0, h0 - 0.02], [f.comp, d1, h0 - 0.02], [0, d1, h0 - 0.02], [0, 0, -1], ESC.pint);
        gs.em();
      }
    });
  }

  /* ---------- vãos: requadro, soleira/peitoril e esquadria ---------- */
  function puxador(m, x, y0, esp) {                                  // maçaneta de alavanca nas duas faces da folha (x ao longo da folha, y a espessura)
    [[y0 + esp, 1], [y0, -1]].forEach(function (q) {
      var y = q[0], s = q[1];
      m.caixa(x - 0.024, Math.min(y, y + s * 0.007), 0.972, x + 0.024, Math.max(y, y + s * 0.007), 1.028, 1);
      m.caixa(x - 0.008, Math.min(y, y + s * 0.05), 0.992, x + 0.008, Math.max(y, y + s * 0.05), 1.008, 1);
      m.caixa(x - 0.12, Math.min(y + s * 0.036, y + s * 0.05), 0.992, x + 0.008, Math.max(y + s * 0.036, y + s * 0.05), 1.008, 1);
    });
  }
  function porta(v, i, loc) {
    var zb = zDe(i), L = v.larg, d0 = v.d0, d1 = v.d1, z1 = v.z1, e = 0.022, f = 0.012, ab = v.ab, chF = v.trancada ? 'mad' : 'laca', em = v.trancada ? ESC.mad : 1, A = loc(O.de(chF));
    /* marco (forra o requadro) e guarnição nas duas faces */
    A.bloco(0, d0 - f, 0, e, d1 + f, z1, 0.003, em, true); A.bloco(L - e, d0 - f, 0, L, d1 + f, z1, 0.003, em, true); A.bloco(e, d0 - f, z1 - e, L - e, d1 + f, z1, 0.003, em);
    [d1, d0 - f].forEach(function (y) {
      A.bloco(-0.055, y, 0, -0.001, y + f, z1 + 0.055, 0.003, em, true); A.bloco(L + 0.001, y, 0, L + 0.055, y + f, z1 + 0.055, 0.003, em, true); A.bloco(-0.001, y, z1 + 0.001, L + 0.001, y + f, z1 + 0.055, 0.003, em);
    });
    A.em();
    /* folha: gira na ponta `dob` e abre para o lado `lado` (mesma regra do croqui: parede horizontal -> y + lado; vertical -> x + lado) */
    var dobB = ab.dob === 'b', hx = dobB ? L - e - 0.003 : e + 0.003, Lf = L - 2 * e - 0.006, esp = 0.036, hz = z1 - e - 0.006;
    var horiz = Math.abs(v.ty) < 0.02, vert = Math.abs(v.tx) < 0.02, lado = ab.lado === -1 ? -1 : 1;
    var D = horiz ? [0, lado] : vert ? [lado, 0] : [v.nx * lado, v.ny * lado], sl = D[0] * v.nx + D[1] * v.ny >= 0 ? 1 : -1, ys = sl > 0 ? d1 : d0;
    var H = [v.a[0] + v.tx * hx + v.nx * ys, v.a[1] + v.ty * hx + v.ny * ys], tc = dobB ? [-v.tx, -v.ty] : [v.tx, v.ty], Dn = [v.nx * sl, v.ny * sl];
    var cz = tc[0] * Dn[1] - tc[1] * Dn[0] >= 0 ? 1 : -1, a0 = graus(tc[0], tc[1]), abre = 0;      // cz > 0: abre girando no sentido anti-horário
    if (v.trancada) casa.colisao[i].push([v.a[0], v.a[1], v.b[0], v.b[1]]);                         // porta de entrada: fechada
    else {
      /* 88° como no croqui; se a folha cair em cima de um móvel ou ficar solta no meio da passagem, tenta encostada na parede (172°), 135° e 60° */
      var cand = [88, 172, 135, 60, 45], melhor = null, c, q, a, dx, dy, bate, solta, px, py;
      for (c = 0; c < cand.length && melhor === null; c++) {
        a = (a0 + cz * cand[c]) * Math.PI / 180; dx = Math.cos(a); dy = Math.sin(a); bate = false;
        for (q = 0.22; q <= 1.001; q += 0.13) if (ocupado(i, H[0] + dx * Lf * q, H[1] + dy * Lf * q, 0.05)) bate = true;
        if (bate) continue;
        solta = true;
        [[1.12, 0], [1.25, 0], [1.42, 0], [0.9, 0.16], [0.9, -0.16], [0.9, 0.3], [0.9, -0.3]].forEach(function (o) {
          px = H[0] + dx * Lf * o[0] - dy * o[1]; py = H[1] + dy * Lf * o[0] + dx * o[1]; if (ocupado(i, px, py, 0)) solta = false;
        });
        if (cand[c] === 88 && solta) continue;
        melhor = cand[c];
      }
      abre = melhor === null ? 88 : melhor;
    }
    var F = O.de(chF).em(H[0], H[1], zb, a0 + cz * abre), M = O.de('inox').em(H[0], H[1], zb, a0 + cz * abre), y0 = cz > 0 ? -esp : 0;
    F.bloco(0, y0, 0.008, Lf, y0 + esp, hz, 0.003, em); puxador(M, Lf - 0.065, y0, esp);
    F.em(); M.em();
  }
  function folhaVidro(al, vd, x0, x1, y, zA, zB, mont, esp) {        // folha de alumínio com vidro, no referencial do vão
    al.caixa(x0, y - esp / 2, zA, x0 + mont, y + esp / 2, zB, 1); al.caixa(x1 - mont, y - esp / 2, zA, x1, y + esp / 2, zB, 1);
    al.caixa(x0 + mont, y - esp / 2, zA, x1 - mont, y + esp / 2, zA + mont, 1); al.caixa(x0 + mont, y - esp / 2, zB - mont, x1 - mont, y + esp / 2, zB, 1);
    vd.quad([x0 + mont, y, zA + mont], [x1 - mont, y, zA + mont], [x1 - mont, y, zB - mont], [x0 + mont, y, zB - mont], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  function correr(v, i, loc) {
    var L = v.larg, z1 = v.z1, al = loc(O.de('alu')), vd = loc(O.de('vidro')), p = 0.045, pr = 0.055, w = (L - 2 * p) / 2 + 0.03;
    al.caixa(0, -pr, 0, p, pr, z1, 1); al.caixa(L - p, -pr, 0, L, pr, z1, 1); al.caixa(p, -pr, z1 - p, L - p, pr, z1, 1); al.caixa(p, -pr, 0, L - p, pr, 0.02, 1);
    folhaVidro(al, vd, p, p + w, -0.026, 0.02, z1 - p, 0.045, 0.028);                    // folha fixa
    folhaVidro(al, vd, p + 0.05, p + 0.05 + w, 0.026, 0.02, z1 - p, 0.045, 0.028);       // a outra folha correu para cima da fixa: metade do vão fica aberta
    al.caixa(p + 0.05 + w - 0.032, 0.04, 0.95, p + 0.05 + w - 0.012, 0.062, 1.2, 1);
    al.em(); vd.em();
    casa.colisao[i].push([v.a[0], v.a[1], v.a[0] + v.tx * v.q0, v.a[1] + v.ty * v.q0]);    // a metade com vidro barra a passagem
  }
  function janela(v, i, loc) {
    var L = v.larg, z0 = v.z0, z1 = v.z1, al = loc(O.de('alu')), vd = loc(O.de('vidro')), p = 0.035, pr = 0.045, m;
    al.caixa(0, -pr, z0, p, pr, z1, 1); al.caixa(L - p, -pr, z0, L, pr, z1, 1); al.caixa(p, -pr, z1 - p, L - p, pr, z1, 1); al.caixa(p, -pr, z0, L - p, pr, z0 + p, 1);
    if (L >= ALT.janelinhaLarg) { m = L / 2; folhaVidro(al, vd, p, m + 0.02, -0.02, z0 + p, z1 - p, 0.035, 0.024); folhaVidro(al, vd, m - 0.02, L - p, 0.02, z0 + p, z1 - p, 0.035, 0.024); }
    else folhaVidro(al, vd, p, L - p, 0, z0 + p, z1 - p, 0.03, 0.024);
    al.em(); vd.em();
  }
  function vaosDe(A, i) {
    var zb = zDe(i);
    A.vaos.forEach(function (v) {
      var L = v.larg, d0 = v.d0, d1 = v.d1, z0 = v.z0, z1 = v.z1, ang = graus(v.tx, v.ty), P = O.de('pint'), ep = ESC.pint, es = ESC.gran;
      function loc(m) { return m.em(v.a[0], v.a[1], zb, ang); }
      loc(P);
      P.quad([0, d0, z0], [0, d1, z0], [0, d1, z1], [0, d0, z1], [1, 0, 0], [[d0 * ep, z0 * ep], [d1 * ep, z0 * ep], [d1 * ep, z1 * ep], [d0 * ep, z1 * ep]]);
      P.quad([L, d0, z0], [L, d1, z0], [L, d1, z1], [L, d0, z1], [-1, 0, 0], [[d0 * ep, z0 * ep], [d1 * ep, z0 * ep], [d1 * ep, z1 * ep], [d0 * ep, z1 * ep]]);
      P.quad([0, d0, z1], [L, d0, z1], [L, d1, z1], [0, d1, z1], [0, 0, -1], [[0, d0 * ep], [L * ep, d0 * ep], [L * ep, d1 * ep], [0, d1 * ep]]);
      P.em();
      var S = loc(O.de('soleira'));
      if (v.tipo === 'janela') S.bloco(-0.015, d0 - 0.025, z0 - 0.03, L + 0.015, d1 + 0.025, z0, 0.005, es);
      else S.quad([0, d0, 0.004], [L, d0, 0.004], [L, d1, 0.004], [0, d1, 0.004], [0, 0, 1], [[0, d0 * es], [L * es, d0 * es], [L * es, d1 * es], [0, d1 * es]]);
      S.em();
      if (v.tipo === 'porta') porta(v, i, loc); else if (v.tipo === 'correr') correr(v, i, loc); else janela(v, i, loc);
    });
  }

  /* ---------- guardas: mureta, vidro, parede de pedra, parede alta (polilinhas com cantos em meia-esquadria) ---------- */
  function faixa(pts, esp) {                                         // contornos esquerdo e direito de uma polilinha
    var n = pts.length, L = [], R = [], i, a, b, c, d1x, d1y, d2x, d2y, l, mx, my, k;
    for (i = 0; i < n; i++) {
      a = pts[Math.max(0, i - 1)]; b = pts[i]; c = pts[Math.min(n - 1, i + 1)];
      d1x = b[0] - a[0]; d1y = b[1] - a[1]; l = hyp(d1x, d1y); if (l < 1e-6) { d1x = c[0] - b[0]; d1y = c[1] - b[1]; l = hyp(d1x, d1y) || 1; } d1x /= l; d1y /= l;
      d2x = c[0] - b[0]; d2y = c[1] - b[1]; l = hyp(d2x, d2y); if (l < 1e-6) { d2x = d1x; d2y = d1y; l = 1; } d2x /= l; d2y /= l;
      mx = -(d1y + d2y); my = d1x + d2x; l = hyp(mx, my) || 1; mx /= l; my /= l;
      k = (esp / 2) / Math.max(0.35, mx * -d1y + my * d1x);
      L.push([b[0] + mx * k, b[1] + my * k]); R.push([b[0] - mx * k, b[1] - my * k]);
    }
    return { L: L, R: R };
  }
  function muro(pts, zA, zB, esp, ch, chCapa, capaAlt, capaSobra) {
    var F = faixa(pts, esp), m = O.de(ch), e = ESC[ch] || 1, u = 0, i, l, n = pts.length, C, ec;
    for (i = 0; i + 1 < n; i++) {
      l = hyp(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      m.pano(F.L[i][0], F.L[i][1], F.L[i + 1][0], F.L[i + 1][1], zA, zB, zA, zB, -(pts[i + 1][1] - pts[i][1]) / l, (pts[i + 1][0] - pts[i][0]) / l, e, u, zA);
      m.pano(F.R[i][0], F.R[i][1], F.R[i + 1][0], F.R[i + 1][1], zA, zB, zA, zB, (pts[i + 1][1] - pts[i][1]) / l, -(pts[i + 1][0] - pts[i][0]) / l, e, u, zA);
      u += l;
    }
    m.face([F.L[0][0], F.L[0][1], zA], [F.R[0][0], F.R[0][1], zA], [F.R[0][0], F.R[0][1], zB], [F.L[0][0], F.L[0][1], zB], [pts[0][0] - pts[1][0], pts[0][1] - pts[1][1], 0], e);
    m.face([F.L[n - 1][0], F.L[n - 1][1], zA], [F.R[n - 1][0], F.R[n - 1][1], zA], [F.R[n - 1][0], F.R[n - 1][1], zB], [F.L[n - 1][0], F.L[n - 1][1], zB], [pts[n - 1][0] - pts[n - 2][0], pts[n - 1][1] - pts[n - 2][1], 0], e);
    if (!chCapa) { for (i = 0; i + 1 < n; i++) m.face([F.L[i][0], F.L[i][1], zB], [F.L[i + 1][0], F.L[i + 1][1], zB], [F.R[i + 1][0], F.R[i + 1][1], zB], [F.R[i][0], F.R[i][1], zB], [0, 0, 1], e); return; }
    C = faixa(pts, esp + 2 * capaSobra); m = O.de(chCapa); ec = ESC[chCapa] || 1;
    for (i = 0; i + 1 < n; i++) {
      var a = [C.L[i][0], C.L[i][1]], b = [C.L[i + 1][0], C.L[i + 1][1]], c = [C.R[i + 1][0], C.R[i + 1][1]], d = [C.R[i][0], C.R[i][1]], z2 = zB + capaAlt;
      m.face([a[0], a[1], z2], [b[0], b[1], z2], [c[0], c[1], z2], [d[0], d[1], z2], [0, 0, 1], ec);
      m.face([a[0], a[1], zB], [b[0], b[1], zB], [c[0], c[1], zB], [d[0], d[1], zB], [0, 0, -1], ec);
      m.face([a[0], a[1], zB], [b[0], b[1], zB], [b[0], b[1], z2], [a[0], a[1], z2], [a[0] - d[0], a[1] - d[1], 0], ec);
      m.face([d[0], d[1], zB], [c[0], c[1], zB], [c[0], c[1], z2], [d[0], d[1], z2], [d[0] - a[0], d[1] - a[1], 0], ec);
      if (i === 0) m.face([a[0], a[1], zB], [d[0], d[1], zB], [d[0], d[1], z2], [a[0], a[1], z2], [pts[0][0] - pts[1][0], pts[0][1] - pts[1][1], 0], ec);
      if (i === n - 2) m.face([b[0], b[1], zB], [c[0], c[1], zB], [c[0], c[1], z2], [b[0], b[1], z2], [pts[n - 1][0] - pts[n - 2][0], pts[n - 1][1] - pts[n - 2][1], 0], ec);
    }
  }
  function guardaVidro(pts, zb) {
    var vd = O.de('vidroVerde'), ix = O.de('inox'), i, a, b, l, tx, ty, n, j, s0, s1, ang;
    muro(pts, zb - (zb > 0 ? ALT.laje : 0.3), zb + 0.07, 0.12, 'mureta', 'soleira', 0.02, 0.012);
    for (i = 0; i + 1 < pts.length; i++) {
      a = pts[i]; b = pts[i + 1]; l = hyp(b[0] - a[0], b[1] - a[1]); if (l < 0.05) continue; tx = (b[0] - a[0]) / l; ty = (b[1] - a[1]) / l; ang = graus(tx, ty);
      n = Math.max(1, Math.round(l / 1.25)); vd.em(a[0], a[1], zb, ang); ix.em(a[0], a[1], zb, ang);
      for (j = 0; j < n; j++) {
        s0 = l * j / n + 0.035; s1 = l * (j + 1) / n - 0.035;
        vd.quad([s0, 0, 0.13], [s1, 0, 0.13], [s1, 0, ALT.vidro - 0.045], [s0, 0, ALT.vidro - 0.045], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
      for (j = 0; j <= n; j++) ix.caixa(l * j / n - 0.02, -0.02, 0.09, l * j / n + 0.02, 0.02, ALT.vidro - 0.03, 1);
      ix.caixa(-0.02, -0.03, ALT.vidro - 0.03, l + 0.02, 0.03, ALT.vidro, 1);
      vd.em(); ix.em();
    }
  }
  function guardas(A, i) {
    var zb = zDe(i), saia = zb - (i ? ALT.laje : 0.3);                 // a guarda desce para cobrir a borda da laje (sem invadir o cômodo de baixo)
    (A.andar.guardas || []).forEach(function (g) {
      if (!g || !g.pts || g.pts.length < 2) return;
      if (g.tipo === 'vidro') guardaVidro(g.pts, zb);
      else if (g.tipo === 'pedra') muro(g.pts, saia, zb + ALT.pedra, 0.2, 'pedra', 'soleira', 0.04, 0.02);
      else if (g.tipo === 'parede') muro(g.pts, saia, zb + ALT.parede, 0.15, 'pext', 'conc', 0.04, 0.015);
      else muro(g.pts, saia, zb + ALT.mureta - 0.03, 0.12, 'mureta', 'soleira', 0.03, 0.022);
      for (var j = 0; j + 1 < g.pts.length; j++) {
        casa.colisao[i].push([g.pts[j][0], g.pts[j][1], g.pts[j + 1][0], g.pts[j + 1][1]]);
        if (g.tipo === 'pedra' || g.tipo === 'parede') casa.luz[i].push([g.pts[j][0], g.pts[j][1], g.pts[j + 1][0], g.pts[j + 1][1]]);
      }
    });
  }

  /* ---------- escada ---------- */
  function escada() {
    var e = esc, P = e.P, h = e.h, n1 = e.n1, nw = e.nw, n2 = e.n2, g1 = e.g1, T2 = e.T2, W1 = e.W1, W2 = e.W2, r1 = e.len1 / n1, r2 = e.len2 / n2;
    var md = O.de('mad'), lc = O.de('laca'), gd = O.de('guarda'), tt = O.de('teto'), em = ESC.mad, ep = ESC.pint, i, j, z, kb0, kb1, a, b, pe = 0.035;
    function cx(a0, b0, c0, a1, b1, c1) { var p = P(a0, b0, c0), q = P(a1, b1, c1); return { x0: Math.min(p[0], q[0]), y0: Math.min(p[1], q[1]), x1: Math.max(p[0], q[0]), y1: Math.max(p[1], q[1]) }; }
    function p3(ka, kb, kc, zz) { var p = P(ka, kb, kc); return [p[0], p[1], zz]; }
    var nU1 = [e.u1[0], e.u1[1], 0], nU2 = [e.u2[0], e.u2[1], 0], nD2 = [e.d2[0], e.d2[1], 0];
    function neg(v) { return [-v[0], -v[1], -v[2]]; }
    /* 1º lance */
    for (i = 1; i <= n1; i++) {
      z = i * h; kb0 = -e.len1 + (i - 1) * r1; kb1 = -e.len1 + i * r1;
      lc.face(p3(g1, kb0, 0, z - h), p3(W1, kb0, 0, z - h), p3(W1, kb0, 0, z - pe), p3(g1, kb0, 0, z - pe), neg(nU2), 1);
      a = cx(g1, kb0 - 0.022, 0, W1, kb1, 0); md.caixa(a.x0, a.y0, z - pe, a.x1, a.y1, z, em);
    }
    /* leque do canto */
    var angs = [0].concat(e.leq).concat([Math.PI / 2]), ac = Math.atan2(W2, W1);
    function borda(an2) { var t = Math.tan(an2); return an2 >= Math.PI / 2 - 1e-6 ? [0, W2] : t * W1 <= W2 ? [W1, W1 * t] : [W2 / t, W2]; }
    for (j = 1; j <= nw; j++) {
      z = (n1 + j) * h; a = borda(angs[j - 1]); b = borda(angs[j]);
      var poly = [P(0, 0), P(a[0], a[1])]; if (angs[j - 1] < ac - 1e-6 && angs[j] > ac + 1e-6) poly.push(P(W1, W2)); poly.push(P(b[0], b[1]));
      md.chapa(poly, z, true, function (x, y) { return [x * em, y * em]; });
      var ca = Math.cos(angs[j - 1]), sa = Math.sin(angs[j - 1]), nr = [e.u1[0] * sa - e.u2[0] * ca, e.u1[1] * sa - e.u2[1] * ca, 0];
      lc.face(p3(0, 0, 0, z - h), p3(a[0], a[1], 0, z - h), p3(a[0], a[1], 0, z), p3(0, 0, 0, z), nr, 1);
    }
    /* 2º lance, último espelho, forro inclinado e a viga na chegada */
    for (i = 1; i <= n2; i++) {
      z = (n1 + nw + i) * h; kb0 = (i - 1) * r2; kb1 = i * r2;
      lc.face(p3(0, T2, kb0, z - h), p3(0, W2, kb0, z - h), p3(0, W2, kb0, z - pe), p3(0, T2, kb0, z - pe), neg(nD2), 1);
      a = cx(0, T2, kb0 - 0.022, 0, W2, kb1); md.caixa(a.x0, a.y0, z - pe, a.x1, a.y1, z, em);
    }
    z = (n1 + nw + n2) * h;
    lc.face(p3(0, T2, e.len2, z), p3(0, W2, e.len2, z), p3(0, W2, e.len2, ALT.andar), p3(0, T2, e.len2, ALT.andar), neg(nD2), 1);
    var f0 = e.forro(0), f1 = e.forro(e.len2);
    tt.face(p3(0, 0, 0, f0), p3(0, W2, 0, f0), p3(0, W2, e.len2, f1), p3(0, 0, e.len2, f1), [0, 0, -1], ep);
    tt.face(p3(0, 0, e.len2, f1), p3(0, W2, e.len2, f1), p3(0, W2, e.len2, ALT.pe), p3(0, 0, e.len2, ALT.pe), nD2, ep);
    /* guarda-corpo inclinado do 1º lance (parede baixa branca com capa de madeira) */
    var zt0 = 0.92, zt1 = n1 * h + 0.92;
    gd.face(p3(0, -e.len1, 0, 0), p3(0, 0, 0, 0), p3(0, 0, 0, zt1), p3(0, -e.len1, 0, zt0), neg(nU1), ep);
    gd.face(p3(g1, -e.len1, 0, 0), p3(g1, 0, 0, 0), p3(g1, 0, 0, zt1), p3(g1, -e.len1, 0, zt0), nU1, ep);
    gd.face(p3(0, -e.len1, 0, 0), p3(g1, -e.len1, 0, 0), p3(g1, -e.len1, 0, zt0), p3(0, -e.len1, 0, zt0), neg(nU2), ep);
    var c0 = -0.014, c1 = g1 + 0.014, ce = 0.035, k0 = -e.len1 - 0.014;
    md.face(p3(c0, k0, 0, zt0 + ce), p3(c1, k0, 0, zt0 + ce), p3(c1, 0, 0, zt1 + ce), p3(c0, 0, 0, zt1 + ce), [0, 0, 1], em);
    md.face(p3(c0, k0, 0, zt0), p3(c1, k0, 0, zt0), p3(c1, 0, 0, zt1), p3(c0, 0, 0, zt1), [0, 0, -1], em);
    md.face(p3(c0, k0, 0, zt0), p3(c0, 0, 0, zt1), p3(c0, 0, 0, zt1 + ce), p3(c0, k0, 0, zt0 + ce), neg(nU1), em);
    md.face(p3(c1, k0, 0, zt0), p3(c1, 0, 0, zt1), p3(c1, 0, 0, zt1 + ce), p3(c1, k0, 0, zt0 + ce), nU1, em);
    md.face(p3(c0, k0, 0, zt0), p3(c1, k0, 0, zt0), p3(c1, k0, 0, zt0 + ce), p3(c0, k0, 0, zt0 + ce), neg(nU2), em);
    /* parede do lado aberto do 2º lance: de onde não há parede de cômodo até o canto; sobe até o piso de cima */
    var trechos = [], ini = null, s, passo = 0.05, pm;
    for (s = 0; s <= e.len2 + 1e-6; s += passo) {
      pm = P(0, T2 / 2, Math.min(s + passo / 2, e.len2 - 0.01));
      if (!an[0].solido(pm[0], pm[1]) && s < e.len2 - 1e-6) { if (ini === null) ini = s; } else if (ini !== null) { trechos.push([ini, Math.min(s, e.len2)]); ini = null; }
    }
    if (ini !== null) trechos.push([ini, e.len2]);
    trechos.forEach(function (t) {
      var A0 = P(0, 0, t[0]), A1 = P(0, 0, t[1]);
      O.de('pint').pano(A0[0], A0[1], A1[0], A1[1], 0, ALT.pe, 0, ALT.pe, -e.u2[0], -e.u2[1], ep, 0, 0);
      O.de('rodape').face([A0[0] - e.u2[0] * 0.013, A0[1] - e.u2[1] * 0.013, 0], [A1[0] - e.u2[0] * 0.013, A1[1] - e.u2[1] * 0.013, 0], [A1[0] - e.u2[0] * 0.013, A1[1] - e.u2[1] * 0.013, 0.075], [A0[0] - e.u2[0] * 0.013, A0[1] - e.u2[1] * 0.013, 0.075], neg(nU2), 1);
      O.de('rodape').face([A0[0], A0[1], 0.075], [A1[0], A1[1], 0.075], [A1[0] - e.u2[0] * 0.013, A1[1] - e.u2[1] * 0.013, 0.075], [A0[0] - e.u2[0] * 0.013, A0[1] - e.u2[1] * 0.013, 0.075], [0, 0, 1], 1);
    });
    var zc0 = (n1 + nw) * h, zc1 = (n1 + nw + n2) * h;
    gd.face(p3(0, T2, 0, zc0), p3(0, T2, e.len2, zc1), p3(0, T2, e.len2, ALT.andar), p3(0, T2, 0, ALT.andar), nU2, ep);       // face de quem sobe
    gd.face(p3(0, 0, 0, n1 * h), p3(0, T2, 0, n1 * h), p3(0, T2, 0, ALT.andar), p3(0, 0, 0, ALT.andar), neg(nD2), ep);        // topo da parede, virado para o canto
    gd.face(p3(0, 0, 0, ALT.andar), p3(0, T2, 0, ALT.andar), p3(0, T2, e.len2, ALT.andar), p3(0, 0, e.len2, ALT.andar), [0, 0, 1], ep);
    /* bordas da laje em volta do vão (onde não há parede nem a própria escada) */
    e.vao.forEach(function (r, kk) {
      retPts(r).forEach(function (p, ii, arr) {
        var q = arr[(ii + 1) % 4], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, nx = q[1] - p[1], ny = -(q[0] - p[0]), nl = hyp(nx, ny) || 1, outra = false;
        nx /= nl; ny /= nl;
        e.vao.forEach(function (o, jj) { if (jj !== kk && noRet(o, mx + nx * 0.03, my + ny * 0.03)) outra = true; });
        if (outra || an[1].solido(mx + nx * 0.06, my + ny * 0.06) || !an[1].comodoEm(mx + nx * 0.06, my + ny * 0.06)) return;
        if (distSeg(mx, my, e.piv[0], e.piv[1], e.pt.topo0[0], e.pt.topo0[1]) < 0.05 || distSeg(mx, my, e.pt.topo0[0], e.pt.topo0[1], e.pt.exT[0], e.pt.exT[1]) < 0.05) return;
        gd.pano(p[0], p[1], q[0], q[1], ALT.pe, ALT.andar, ALT.pe, ALT.andar, -nx, -ny, ep, 0, 0);
      });
    });
    /* guarda-corpo do vão no 2º andar (polilinha do croqui): parede baixa branca com capa de madeira */
    if (e.corrimao) {
      muro(e.corrimao, ALT.andar, ALT.andar + ALT.corrimao - 0.035, 0.08, 'guarda', 'mad', 0.035, 0.014);
      for (i = 0; i + 1 < e.corrimao.length; i++) casa.colisao[1].push([e.corrimao[i][0], e.corrimao[i][1], e.corrimao[i + 1][0], e.corrimao[i + 1][1]]);
    }
    e.barra1.forEach(function (sg) { casa.colisao[0].push(sg); });
    e.barra2.forEach(function (sg) { casa.colisao[1].push(sg); });
    casa.luz[0].push([e.piv[0], e.piv[1], e.pt.topo0[0], e.pt.topo0[1]]);
  }

  casa._ = { pisos: pisos, paredes: paredes, vaosDe: vaosDe, guardas: guardas, escada: escada, ocupado: ocupado, zDe: zDe, retSeg: retSeg, muro: muro };
  return casa;
}

/* ---------- móveis fixos, louças, deck e piscina (a partir de `moveis`), ar-condicionado (a partir dos rótulos) ---------- */
function mobiliar(casa) {
  var O = casa.obra, an = casa.an, oc = casa._.ocupado;
  function ladoLivre(i, r) {                                          // de que lado o móvel dá para o cômodo: 'x0' | 'x1' | 'y0' | 'y1'
    var cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, w = r.x1 - r.x0, d = r.y1 - r.y0, A = an[i], S = {}, best = null, bs = -1;
    [['y0', cx, r.y0 - 0.17, w, 'y1'], ['y1', cx, r.y1 + 0.17, w, 'y0'], ['x0', r.x0 - 0.17, cy, d, 'x1'], ['x1', r.x1 + 0.17, cy, d, 'x0']].forEach(function (c) {
      S[c[0]] = { parede: A.solido(c[1], c[2]) || !A.regiaoEm(c[1], c[2]), comp: c[3], oposto: c[4] };
    });
    ['y0', 'y1', 'x0', 'x1'].forEach(function (k) {                   // melhor: lado livre cujo lado oposto encosta em parede; desempate pelo mais comprido
      if (S[k].parede) return;
      var s = S[k].comp + (S[S[k].oposto].parede ? 100 : 0);
      if (s > bs) { bs = s; best = k; }
    });
    return best || (w >= d ? 'y0' : 'x1');
  }
  function angFrente(lado) { return lado === 'y1' ? 0 : lado === 'y0' ? 180 : lado === 'x1' ? -90 : 90; }   // giro que aponta +y local para a frente
  function torno(pf, seg) {                                           // sólido de revolução com as faces garantidamente para fora
    var g = new T3.LatheGeometry(pf.map(function (p) { return new T3.Vector2(p[0], p[1]); }), seg || 28), P = g.attributes.position, N = g.attributes.normal, I = g.index, k, t;
    var dx = pf[1][0] - pf[0][0], dy = pf[1][1] - pf[0][1], ex = dy, ey = -dx;                  // normal esperada do 1º trecho do perfil (para fora de quem sobe)
    if (N.getZ(0) * ex + N.getY(0) * ey < 0) {                        // no ângulo 0 o raio do torno aponta para +z
      for (k = 0; k < N.count; k++) N.setXYZ(k, -N.getX(k), -N.getY(k), -N.getZ(k));
      for (k = 0; k < I.count; k += 3) { t = I.getX(k + 1); I.setX(k + 1, I.getX(k + 2)); I.setX(k + 2, t); }
    }
    return g;
  }
  /* referencial com x ao longo da frente do móvel e y para dentro dele (a frente fica em y = 0) */
  function frenteLoc(m, r, lado, zb) {
    if (lado === 'y0') { m.em(r.x0, r.y0, zb, 0); return { L: r.x1 - r.x0, D: r.y1 - r.y0 }; }
    if (lado === 'y1') { m.em(r.x1, r.y1, zb, 180); return { L: r.x1 - r.x0, D: r.y1 - r.y0 }; }
    if (lado === 'x1') { m.em(r.x1, r.y0, zb, 90); return { L: r.y1 - r.y0, D: r.x1 - r.x0 }; }
    m.em(r.x0, r.y1, zb, -90); return { L: r.y1 - r.y0, D: r.x1 - r.x0 };
  }
  function ptLoc(r, lado, x, y) {                                     // ponto do referencial acima -> planta
    if (lado === 'y0') return [r.x0 + x, r.y0 + y]; if (lado === 'y1') return [r.x1 - x, r.y1 - y];
    if (lado === 'x1') return [r.x1 - y, r.y0 + x]; return [r.x0 + y, r.y1 - x];
  }
  function encostar(i, r) {                                           // estica uma peça fina até a parede que está logo atrás
    var cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, A = an[i], d;
    r = { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 };
    if (r.x1 - r.x0 < r.y1 - r.y0) {
      for (d = 0.005; d < 0.13; d += 0.005) { if (A.solido(r.x0 - d, cy)) { r.x0 -= d - 0.004; r.frente = 'x1'; break; } if (A.solido(r.x1 + d, cy)) { r.x1 += d - 0.004; r.frente = 'x0'; break; } }
    } else {
      for (d = 0.005; d < 0.13; d += 0.005) { if (A.solido(cx, r.y0 - d)) { r.y0 -= d - 0.004; r.frente = 'y1'; break; } if (A.solido(cx, r.y1 + d)) { r.y1 += d - 0.004; r.frente = 'y0'; break; } }
    }
    return r;
  }
  function portas(i, r, zb, z0, z1, modulo, chCorpo, chPorta) {       // armário com portas (frisos escuros entre elas) e puxadores
    var lado = ladoLivre(i, r), C = O.de(chCorpo || 'borracha'), Pm = O.de(chPorta || 'armario'), X = O.de('inox'), q = frenteLoc(C, r, lado, zb), n = Math.max(1, Math.round(q.L / modulo)), w = q.L / n, j;
    C.caixa(0.003, 0.016, z0, q.L - 0.003, q.D, z1 - 0.003, 1); C.em();
    frenteLoc(Pm, r, lado, zb); frenteLoc(X, r, lado, zb);
    for (j = 0; j < n; j++) {
      Pm.bloco(j * w + 0.002, 0, z0, (j + 1) * w - 0.002, 0.019, z1, 0.0025, 1);
      var px = j % 2 ? j * w + 0.045 : (j + 1) * w - 0.045, pz = z1 - z0 > 1.5 ? 1.05 : z1 - 0.09;
      if (z1 - z0 > 1.5) X.caixa(px - 0.006, -0.028, pz - 0.09, px + 0.006, 0, pz + 0.09, 1); else X.caixa(px - 0.07 * (j % 2 ? -1 : 1) - 0.06, -0.026, pz - 0.006, px - 0.07 * (j % 2 ? -1 : 1) + 0.06, 0, pz + 0.006, 1);
    }
    Pm.em(); X.em();
    return lado;
  }
  function torneira(m, ang, x, y, z, alt, alc) {                      // bica de metal: haste que sobe e avança (referencial: +y é a frente)
    m.em(x, y, z, ang);
    m.pecaLoc(new T3.CylinderGeometry(0.022, 0.026, 0.03, 16), 0, 0, 0.015);
    m.pecaLoc(new T3.CylinderGeometry(0.013, 0.013, alt, 14), 0, 0, alt / 2);
    m.caixa(-0.011, 0, alt - 0.022, 0.011, alc, alt, 1);
    m.caixa(-0.011, alc - 0.022, alt - 0.05, 0.011, alc, alt - 0.02, 1);
    m.caixa(0.02, -0.008, alt * 0.55, 0.06, 0.008, alt * 0.55 + 0.014, 1);
    m.em();
  }
  an.forEach(function (A, i) {
    var zb = i * ALT.andar, mv = (A.andar.moveis || []).filter(function (m) { return m && m.pts && m.pts.length; });
    var pias = mv.filter(function (m) { return m.tipo === 'pia' && m.pts.length > 1; }), pisc = mv.filter(function (m) { return m.tipo === 'piscina' && m.pts.length > 1; })[0];
    var decks = mv.filter(function (m) { return m.tipo === 'deck' && m.pts.length > 1; }).map(function (m) { return ret2(m.pts); });
    function bloquear(r) { casa.blocos[i].push(r); casa._.retSeg(r, casa.colisao[i]); }

    /* ---- deck e piscina ---- */
    if (decks.length) {
      var pr = pisc ? ret2(pisc.pts) : null, pcx = pr ? (pr.x0 + pr.x1) / 2 : 0, pcy = pr ? (pr.y0 + pr.y1) / 2 : 0, principal = null, D = O.de('deck'), ed = ESC.deck;
      decks.forEach(function (d) { d.area = (d.x1 - d.x0) * (d.y1 - d.y0); if (pr ? noRet(d, pcx, pcy) : (!principal || d.area > principal.area)) principal = d; });
      if (!principal) principal = decks[0];
      var degraus = decks.filter(function (d) { return d !== principal; });
      degraus.forEach(function (d) { d.dist = Math.max(0, d.x0 - principal.x1, principal.x0 - d.x1, d.y0 - principal.y1, principal.y0 - d.y1); });
      degraus.sort(function (a, b) { return a.dist - b.dist; });
      principal.h = ALT.deck;
      degraus.forEach(function (d, j) { d.h = ALT.deck * (degraus.length - j) / (degraus.length + 1); });
      decks.forEach(function (d) {
        var tampo = [retPts(d)], ao = d.x1 - d.x0 >= d.y1 - d.y0;
        if (d === principal && pr) tampo = menosRet(tampo, pr);
        D.gira = !ao;
        tampo.forEach(function (p) { D.chapa(p, zb + d.h, true, function (x, y) { return [x * ed, y * ed]; }); });
        D.gira = false;
        D.caixa(d.x0, d.y0, zb, d.x1, d.y1, zb + d.h, ed, 15);
        casa.decks[i].push({ x0: d.x0, y0: d.y0, x1: d.x1, y1: d.y1, h: d.h });
      });
      if (pr) {
        var zA = zb + ALT.deck - ALT.agua, Pz = O.de('pastilha'), B = O.de('laca'), bw = 0.07;
        Pz.pano(pr.x0, pr.y0, pr.x1, pr.y0, zA - 0.05, zb + ALT.deck, zA - 0.05, zb + ALT.deck, 0, 1, 1.25, 0, 0); Pz.pano(pr.x0, pr.y1, pr.x1, pr.y1, zA - 0.05, zb + ALT.deck, zA - 0.05, zb + ALT.deck, 0, -1, 1.25, 0, 0);
        Pz.pano(pr.x0, pr.y0, pr.x0, pr.y1, zA - 0.05, zb + ALT.deck, zA - 0.05, zb + ALT.deck, 1, 0, 1.25, 0, 0); Pz.pano(pr.x1, pr.y0, pr.x1, pr.y1, zA - 0.05, zb + ALT.deck, zA - 0.05, zb + ALT.deck, -1, 0, 1.25, 0, 0);
        B.bloco(pr.x0 - bw, pr.y0 - bw, zb + ALT.deck - 0.01, pr.x1 + bw, pr.y0, zb + ALT.deck + 0.018, 0.006, 1); B.bloco(pr.x0 - bw, pr.y1, zb + ALT.deck - 0.01, pr.x1 + bw, pr.y1 + bw, zb + ALT.deck + 0.018, 0.006, 1);
        B.bloco(pr.x0 - bw, pr.y0, zb + ALT.deck - 0.01, pr.x0, pr.y1, zb + ALT.deck + 0.018, 0.006, 1); B.bloco(pr.x1, pr.y0, zb + ALT.deck - 0.01, pr.x1 + bw, pr.y1, zb + ALT.deck + 0.018, 0.006, 1);
        O.de('agua').chapa(retPts(pr), zA, true, function (x, y) { return [x, y]; });
        casa.piscina = { r: pr, andar: i, zAgua: zA, zFundo: zb + 0.07 };
        casa._.retSeg({ x0: pr.x0 - 0.04, y0: pr.y0 - 0.04, x1: pr.x1 + 0.04, y1: pr.y1 + 0.04 }, casa.colisao[i]);
      }
    }

    mv.forEach(function (m) {
      var r, cx, cy, w, d, lado, q, M, id = String(m.id || ''), est = m.estilo || '';
      if (m.tipo === 'deck' || m.tipo === 'piscina') return;
      if (m.tipo === 'vaso') {                                        // bacia com caixa acoplada; ang 0 = caixa para o norte, positivo = horário
        var L = O.de('louca'), g = -(m.ang || 0), a = g * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), x = m.pts[0][0], y = m.pts[0][1], k;
        L.em(x, y, zb, g);
        L.pecaLoc(torno([[0.1, 0], [0.112, 0.04], [0.118, 0.2], [0.165, 0.33], [0.186, 0.385], [0.18, 0.4]]), 0, -0.03, 0, 0.82, 1, 1.12);
        L.pecaLoc(new T3.CylinderGeometry(0.19, 0.19, 0.022, 28), 0, -0.03, 0.411, 0.82, 1, 1.12);
        L.bloco(-0.185, 0.155, 0.36, 0.185, 0.3, 0.77, 0.014, 1); L.bloco(-0.192, 0.148, 0.77, 0.192, 0.307, 0.795, 0.008, 1);
        L.em();
        O.de('cromo').em(x, y, zb, g).pecaLoc(new T3.CylinderGeometry(0.022, 0.022, 0.008, 16), 0, 0.228, 0.799); O.de('cromo').em();
        k = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
        [[-0.2, -0.26], [0.2, -0.26], [0.2, 0.31], [-0.2, 0.31]].forEach(function (p) { var X = x + p[0] * c - p[1] * s, Y = y + p[0] * s + p[1] * c; k.x0 = Math.min(k.x0, X); k.y0 = Math.min(k.y0, Y); k.x1 = Math.max(k.x1, X); k.y1 = Math.max(k.y1, Y); });
        bloquear(k); return;
      }
      if (m.tipo === 'boxe') {                                        // box de vidro: fecha os lados que não são parede, deixando a entrada
        var pts = m.pts.length === 2 ? retPts(ret2(m.pts)) : m.pts, sg = sinalArea(pts) >= 0 ? 1 : -1, vd = O.de('vidro'), al = O.de('inox'), livres = [], maior = null;
        pts.forEach(function (p, j) {
          var b = pts[(j + 1) % pts.length], l = hyp(b[0] - p[0], b[1] - p[1]), nx = sg * (b[1] - p[1]) / l, ny = -sg * (b[0] - p[0]) / l;
          if (l < 0.1 || A.solido((p[0] + b[0]) / 2 + nx * 0.09, (p[1] + b[1]) / 2 + ny * 0.09)) return;
          livres.push({ a: p, b: b, l: l }); if (!maior || l > maior.l) maior = livres[livres.length - 1];
        });
        livres.forEach(function (e) {
          var fim = e === maior ? Math.max(0.25, e.l - Math.min(0.62, e.l * 0.5)) : e.l, an2 = graus(e.b[0] - e.a[0], e.b[1] - e.a[1]);
          vd.em(e.a[0], e.a[1], zb, an2); al.em(e.a[0], e.a[1], zb, an2);
          vd.quad([0.01, 0, 0.03], [fim, 0, 0.03], [fim, 0, 1.9], [0.01, 0, 1.9], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
          al.caixa(0, -0.012, 1.9, e.l, 0.012, 1.925, 1); al.caixa(0, -0.012, 0, fim, 0.012, 0.03, 1); al.caixa(fim - 0.012, -0.012, 0.03, fim + 0.006, 0.012, 1.9, 1);
          vd.em(); al.em();
          casa.colisao[i].push([e.a[0], e.a[1], e.a[0] + (e.b[0] - e.a[0]) * fim / e.l, e.a[1] + (e.b[1] - e.a[1]) * fim / e.l]);
        });
        return;
      }
      if (m.pts.length < 2) return;
      r = ret2(m.pts); cx = (r.x0 + r.x1) / 2; cy = (r.y0 + r.y1) / 2; w = r.x1 - r.x0; d = r.y1 - r.y0;
      if (m.tipo === 'pilar') { O.de('pint').caixa(r.x0, r.y0, zb, r.x1, r.y1, zb + ALT.pe, ESC.pint, 15); bloquear(r); return; }
      if (m.tipo === 'painel') {                                      // painel de madeira do chão ao teto, com a TV
        r = encostar(i, r); lado = r.frente || ladoLivre(i, r); M = O.de('mad'); M.gira = true; q = frenteLoc(M, r, lado, zb);
        M.bloco(0, 0, 0, q.L, q.D, ALT.pe - 0.002, 0.004, ESC.mad, true); M.gira = false; M.em();
        if (q.L >= 1.5) { M = O.de('tela'); frenteLoc(M, r, lado, zb); var tw = Math.min(1.46, q.L * 0.6); M.bloco(q.L / 2 - tw / 2, -0.05, 1.0, q.L / 2 + tw / 2, -0.012, 1.0 + tw * 0.575, 0.006, 1); M.em();
          M = O.de('borracha'); frenteLoc(M, r, lado, zb); M.caixa(q.L / 2 - 0.2, -0.014, 1.2, q.L / 2 + 0.2, 0, 1.55, 1); M.em(); }
        return;
      }
      if (m.tipo === 'pia') {
        if (mv.some(function (o) { return o.tipo === 'caixa' && /bancada/i.test(String(o.id)) && noRet(ret2(o.pts), cx, cy); })) return;   // pia de cozinha: sai junto com a bancada
        lado = ladoLivre(i, r); M = O.de('mad'); M.gira = true; q = frenteLoc(M, r, lado, zb);
        M.bloco(0, 0.02, 0.52, q.L, q.D, 0.8, 0.004, ESC.mad); M.gira = false; M.em();
        M = O.de('soleira'); frenteLoc(M, r, lado, zb); M.bloco(-0.01, -0.01, 0.8, q.L + 0.01, q.D, 0.83, 0.004, ESC.gran); M.em();
        var rb = Math.min(q.L, q.D) * 0.4, lz = O.de('louca');
        frenteLoc(lz, r, lado, zb); lz.pecaLoc(torno([[0.05, 0], [rb * 0.55, 0.012], [rb * 0.9, 0.06], [rb, 0.12], [rb - 0.012, 0.12], [rb * 0.86, 0.066], [rb * 0.5, 0.026], [0.012, 0.02]]), q.L / 2, q.D * 0.46, 0.83); lz.em();
        var tp = ptLoc(r, lado, q.L / 2, q.D - 0.045); torneira(O.de('cromo'), angFrente(lado), tp[0], tp[1], zb + 0.83, 0.2, 0.11);
        bloquear(r); return;
      }
      /* ---- caixas ---- */
      if (est === 'papel') { r = encostar(i, r); M = O.de('papel'); M.caixa(r.x0, r.y0, zb + 0.076, r.x1, r.y1, zb + ALT.pe - 0.001, ESC.papel, 15); return; }
      if (est === 'espelho') {
        r = encostar(i, r); lado = r.frente || ladoLivre(i, r); M = O.de('alu'); q = frenteLoc(M, r, lado, zb); M.caixa(0, 0, 0.3, q.L, q.D, 2.05, 1); M.em();
        M = O.de('espelho'); frenteLoc(M, r, lado, zb); M.quad([0.02, -0.002, 0.32], [q.L - 0.02, -0.002, 0.32], [q.L - 0.02, -0.002, 2.03], [0.02, -0.002, 2.03], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); M.em();
        var en = lado === 'x0' ? [-1, 0] : lado === 'x1' ? [1, 0] : lado === 'y0' ? [0, -1] : [0, 1], ec = ptLoc(r, lado, q.L / 2, -0.002);
        casa.espelhos.push({ x: ec[0], y: ec[1], z: zb + 1.175, nx: en[0], ny: en[1], larg: q.L, alt: 1.71, andar: i }); return;
      }
      if (est === 'torneira') {
        var av = [[0, 1], [0, -1], [1, 0], [-1, 0]], vv = null; av.forEach(function (n) { if (!vv && A.solido(cx - n[0] * 0.14, cy - n[1] * 0.14)) vv = n; });
        vv = vv || [1, 0]; M = O.de('cromo'); M.em(cx, cy, zb, graus(vv[0], vv[1]) - 90);
        M.caixa(-0.03, -0.09, 0.56, 0.03, -0.07, 0.62, 1); M.caixa(-0.012, -0.08, 0.578, 0.012, 0.03, 0.602, 1); M.caixa(-0.012, 0.01, 0.54, 0.012, 0.03, 0.59, 1); M.caixa(-0.035, -0.02, 0.602, 0.035, -0.005, 0.615, 1); M.em(); return;
      }
      if (est === 'tracejado') {                                       // telhadinho vizinho, um pouco abaixo do terraço
        M = O.de('telha'); var et = ESC.telha, alto = cx < (A.caixa.x0 + A.caixa.x1) / 2 ? r.x1 : r.x0, baixo = alto === r.x1 ? r.x0 : r.x1;
        M.gira = true; M.face([alto, r.y0, zb + 0.5], [alto, r.y1, zb + 0.5], [baixo, r.y1, zb + 0.1], [baixo, r.y0, zb + 0.1], [0, 0, 1], et); M.gira = false;
        M = O.de('conc'); M.face([baixo, r.y0, zb + 0.1], [baixo, r.y1, zb + 0.1], [baixo, r.y1, zb - 0.04], [baixo, r.y0, zb - 0.04], [baixo - alto, 0, 0], ESC.conc);
        [r.y0, r.y1].forEach(function (yy, j) { M.face([alto, yy, zb + 0.5], [baixo, yy, zb + 0.1], [baixo, yy, zb - 0.04], [alto, yy, zb - 0.04], [0, j ? 1 : -1, 0], ESC.conc); });
        return;
      }
      if (est === 'branco') {                                          // tanque de louça
        M = O.de('louca'); lado = ladoLivre(i, r); q = frenteLoc(M, r, lado, zb); var pt = 0.025;
        M.bloco(0, 0, 0.56, q.L, pt, 0.86, 0.006, 1); M.bloco(0, q.D - pt, 0.56, q.L, q.D, 0.9, 0.006, 1); M.bloco(0, pt, 0.56, pt, q.D - pt, 0.86, 0.006, 1); M.bloco(q.L - pt, pt, 0.56, q.L, q.D - pt, 0.86, 0.006, 1);
        M.caixa(pt, pt, 0.56, q.L - pt, q.D - pt, 0.6, 1); M.bloco(q.L / 2 - 0.09, q.D * 0.3, 0, q.L / 2 + 0.09, q.D - 0.02, 0.56, 0.01, 1, true); M.em();
        var tq = ptLoc(r, lado, q.L / 2, q.D + 0.0); torneira(O.de('cromo'), angFrente(lado), tq[0], tq[1], zb + 1.02, 0.03, 0.14);
        bloquear(r); return;
      }
      if (est === 'escuro') { M = O.de('preto'); M.bloco(r.x0, r.y0, zb + 0.1, r.x1, r.y1, zb + 0.52, 0.006, 1); O.de('borracha').caixa(r.x0 + 0.04, r.y0 + 0.04, zb, r.x1 - 0.04, r.y1 - 0.04, zb + 0.1, 1, 15); bloquear(r); return; }
      if (/bancada/i.test(id)) {                                       // bancada de cozinha com tampo de granito e cuba de inox
        lado = portas(i, r, zb, 0.1, 0.86, 0.5); M = O.de('borracha'); q = frenteLoc(M, r, lado, zb); M.caixa(0, 0.06, 0, q.L, q.D, 0.1, 1, 15); M.em();
        var G = O.de('granito'), eg = ESC.gran, cuba = null, tampo;
        pias.forEach(function (p) { var pc = ret2(p.pts); if (noRet(r, (pc.x0 + pc.x1) / 2, (pc.y0 + pc.y1) / 2)) cuba = { x0: Math.max(pc.x0, r.x0 + 0.05), y0: Math.max(pc.y0, r.y0 + 0.05), x1: Math.min(pc.x1, r.x1 - 0.05), y1: Math.min(pc.y1, r.y1 - 0.05) }; });
        var rt = { x0: r.x0 - (lado === 'x0' ? 0.02 : 0), y0: r.y0 - (lado === 'y0' ? 0.02 : 0), x1: r.x1 + (lado === 'x1' ? 0.02 : 0), y1: r.y1 + (lado === 'y1' ? 0.02 : 0) };
        tampo = cuba ? menosRet([retPts(rt)], cuba) : [retPts(rt)];
        tampo.forEach(function (p) { G.chapa(p, zb + 0.9, true, function (x, y) { return [x * eg, y * eg]; }); });
        G.caixa(rt.x0, rt.y0, zb + 0.86, rt.x1, rt.y1, zb + 0.9, eg, 15);
        var fr = encostar(i, lado === 'x0' || lado === 'x1' ? { x0: lado === 'x1' ? r.x0 : r.x1 - 0.02, y0: r.y0, x1: lado === 'x1' ? r.x0 + 0.02 : r.x1, y1: r.y1 } : { x0: r.x0, y0: lado === 'y1' ? r.y0 : r.y1 - 0.02, x1: r.x1, y1: lado === 'y1' ? r.y0 + 0.02 : r.y1 });
        G.caixa(fr.x0, fr.y0, zb + 0.9, fr.x1, fr.y1, zb + 0.98, eg, 15 | 32);     // rodabanca
        if (cuba) {
          var I = O.de('inox'), zf = zb + 0.72;
          I.pano(cuba.x0, cuba.y0, cuba.x1, cuba.y0, zf, zb + 0.9, zf, zb + 0.9, 0, 1, 1, 0, 0); I.pano(cuba.x0, cuba.y1, cuba.x1, cuba.y1, zf, zb + 0.9, zf, zb + 0.9, 0, -1, 1, 0, 0);
          I.pano(cuba.x0, cuba.y0, cuba.x0, cuba.y1, zf, zb + 0.9, zf, zb + 0.9, 1, 0, 1, 0, 0); I.pano(cuba.x1, cuba.y0, cuba.x1, cuba.y1, zf, zb + 0.9, zf, zb + 0.9, -1, 0, 1, 0, 0);
          I.chapa(retPts(cuba), zf, true);
          var ct = lado === 'x1' ? [cuba.x0 - 0.06, (cuba.y0 + cuba.y1) / 2, -90] : lado === 'x0' ? [cuba.x1 + 0.06, (cuba.y0 + cuba.y1) / 2, 90] : lado === 'y1' ? [(cuba.x0 + cuba.x1) / 2, cuba.y0 - 0.06, 0] : [(cuba.x0 + cuba.x1) / 2, cuba.y1 + 0.06, 180];
          torneira(O.de('cromo'), ct[2], ct[0], ct[1], zb + 0.9, 0.3, 0.17);
        }
        bloquear(r); return;
      }
      if (/console/i.test(id)) {
        M = O.de('mad'); lado = ladoLivre(i, r); q = frenteLoc(M, r, lado, zb);
        M.bloco(0, 0, 0.76, q.L, q.D, 0.8, 0.004, ESC.mad); M.bloco(0.02, 0.02, 0, 0.06, q.D - 0.02, 0.76, 0.004, ESC.mad, true); M.bloco(q.L - 0.06, 0.02, 0, q.L - 0.02, q.D - 0.02, 0.76, 0.004, ESC.mad, true); M.em();
        bloquear(r); return;
      }
      if (Math.min(w, d) < 0.09) { O.de('armario').caixa(r.x0, r.y0, zb, r.x1, r.y1, zb + 1.0, 1, 47); return; }
      if (/arm/i.test(id)) { portas(i, r, zb, 0.08, Math.max(w, d) > 1.8 ? 2.42 : 2.2, 0.48); O.de('borracha').caixa(r.x0 + 0.03, r.y0 + 0.03, zb, r.x1 - 0.03, r.y1 - 0.03, zb + 0.08, 1, 15); bloquear(r); return; }
      portas(i, r, zb, 0.08, 0.9, 0.5); bloquear(r);
    });

    /* ---- ar-condicionado onde o croqui anota "ar-cond." ---- */
    (A.andar.rotulos || []).forEach(function (ro) {
      if (!ro || !ro.pts || !ro.pts[0] || !/ar-cond/i.test(String(ro.texto || ''))) return;
      var x = ro.pts[0][0], y = ro.pts[0][1], best = null, bd = 0.75;
      A.faces.forEach(function (f) {
        if (!f.frente || f.comp < 1.0) return;
        var s = clamp((x - f.a[0]) * f.tx + (y - f.a[1]) * f.ty, 0.5, f.comp - 0.5), dd = hyp(f.a[0] + f.tx * s - x, f.a[1] + f.ty * s - y);
        if (dd < bd && (x - f.a[0]) * f.nx + (y - f.a[1]) * f.ny > -0.05) { bd = dd; best = { f: f, s: s }; }
      });
      if (!best) return;
      var f = best.f, s0 = best.s, livre = true;
      f.vaos.forEach(function (o) { if (s0 + 0.45 > o.s0 && s0 - 0.45 < o.s1 && o.v.z1 > 2.05) livre = false; });
      if (!livre) return;
      var Pm = O.de('plastico').em(f.a[0], f.a[1], zb, graus(f.tx, f.ty)), B = O.de('borracha').em(f.a[0], f.a[1], zb, graus(f.tx, f.ty));
      Pm.bloco(s0 - 0.41, 0, 2.16, s0 + 0.41, 0.2, 2.45, 0.02, 1); B.caixa(s0 - 0.37, 0.05, 2.152, s0 + 0.37, 0.19, 2.161, 1); Pm.em(); B.em();
    });
  });
}

/* ---------- luminárias: onde ficam (por cômodo e por área) ---------- */
var SOL = (function () { var az = 38 * Math.PI / 180, el = 41 * Math.PI / 180; return { x: Math.cos(el) * Math.sin(az), y: Math.cos(el) * Math.cos(az), z: Math.sin(el), el: el }; })();   // direção PARA o sol (planta): nordeste, meia altura
function iluminar(casa) {
  var an = casa.an, L = casa.lampadas = [], esc = casa.esc, quente = [1.0, 0.79, 0.56];
  an.forEach(function (A, i) {
    var zb = i * ALT.andar;
    A.comodos.forEach(function (c) {
      var area = Math.abs(sinalArea(c.pts)), n = clamp(Math.max(Math.round(area / 13), Math.max(c.cx.x1 - c.cx.x0, c.cx.y1 - c.cx.y0) > 5 ? 2 : 1), 1, 3), cand = [], x, y, d, esc2 = [], j, best, bs;
      for (x = c.cx.x0 + 0.1; x < c.cx.x1; x += 0.2) for (y = c.cx.y0 + 0.1; y < c.cx.y1; y += 0.2) {
        if (A.comodoEm(x, y) !== c) continue;
        var zt = zb + ALT.pe;
        if (esc && i === 0) {                                         // perto da escada: sem teto no vão; debaixo do 2º lance o teto é o forro inclinado
          if (noRet(esc.B1, x, y, 0.15) || noRet(esc.C, x, y, 0.15)) continue;
          if (noRet(esc.B2, x, y)) { zt = esc.forro(esc.s2(x, y)); if (zt < 2.0 || !c.interno) continue; }
          else if (!c.interno && esc.vao.some(function (r) { return noRet(r, x, y, 0.3); })) continue;
        }
        d = distPoli(c.pts, x, y);
        A.comodos.forEach(function (o) { if (o.interno && o !== c) d = Math.min(d, distPoli(o.fora, x, y)); });
        cand.push([x, y, d, zt]);
      }
      if (!cand.length) return;
      for (j = 0; j < n; j++) {
        best = null; bs = -1;
        cand.forEach(function (p) {
          var dm = 9; esc2.forEach(function (q) { dm = Math.min(dm, hyp(p[0] - q[0], p[1] - q[1])); });
          var s = j ? (dm < 2.2 || p[2] < 0.5 ? -1 : Math.min(dm, 3.6) + Math.min(p[2], 1) * 0.6) : p[2];
          if (s > bs) { bs = s; best = p; }
        });
        if (!best || bs < 0) break;
        esc2.push(best);
        L.push({ x: best[0], y: best[1], z: best[3] - 0.13, cor: quente, pot: 16 * clamp(Math.sqrt(area / n / 9), 0.55, 1.15), alc: 5.6, andar: i, reg: c.id, tipo: 'plafon', sempre: false });
      }
    });
    /* arandelas na parede de fora, ao lado de cada porta de correr que dá para a varanda ou o terraço */
    A.vaos.forEach(function (v) {
      if (v.tipo !== 'correr') return;
      var sn = v.ladoP && !v.ladoP.comodo ? 1 : v.ladoN && !v.ladoN.comodo ? -1 : 0, ar = sn > 0 ? v.ladoP : v.ladoN, df = sn > 0 ? v.d1 : -v.d0, q, px, py;
      if (!sn) return;
      [-0.34, v.larg + 0.34].some(function (s) {
        q = [v.a[0] + v.tx * s, v.a[1] + v.ty * s];
        if (!A.solido(q[0], q[1]) || A.vaos.some(function (o) { return o !== v && distSeg(q[0], q[1], o.a[0], o.a[1], o.b[0], o.b[1]) < 0.3; })) return false;
        px = q[0] + v.nx * sn * (df + 0.11); py = q[1] + v.ny * sn * (df + 0.11);
        L.push({ x: px, y: py, z: zb + 2.02, cor: quente, pot: 8.5, alc: 6.2, andar: i, reg: ar.id, tipo: 'arandela', sempre: false, fx: q[0] + v.nx * sn * df, fy: q[1] + v.ny * sn * df, nx: v.nx * sn, ny: v.ny * sn, tx: v.tx, ty: v.ty });
        return true;
      });
    });
  });
  if (casa.piscina) { var r = casa.piscina.r; L.push({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, z: casa.piscina.zAgua + 0.3, cor: [0.2, 0.72, 1.0], pot: 9, alc: 4.6, andar: casa.piscina.andar, reg: 'piscina', tipo: 'piscina', sempre: false }); }
  if (L.length > N_LAMP) L.length = N_LAMP;
  L.forEach(function (l, k) { l.k = k; });
}

/* ---------- luz em planta: de onde vem a luz do dia em cada ponto, e a luz rebatida das luminárias (gerador: cede a vez) ---------- */
function* calcularCampos(casa) {
  var an = casa.an, cx = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }, res = 0.075, i, andar;
  an.forEach(function (A) { cx.x0 = Math.min(cx.x0, A.caixa.x0); cx.y0 = Math.min(cx.y0, A.caixa.y0); cx.x1 = Math.max(cx.x1, A.caixa.x1); cx.y1 = Math.max(cx.y1, A.caixa.y1); });
  cx.x0 -= 1.5; cx.y0 -= 1.5; cx.x1 += 1.5; cx.y1 += 1.5;
  var W = Math.ceil((cx.x1 - cx.x0) / res), H = Math.ceil((cx.y1 - cx.y0) / res);
  if (W > 420 || H > 420) { res = Math.max(cx.x1 - cx.x0, cx.y1 - cx.y0) / 420; W = Math.ceil((cx.x1 - cx.x0) / res); H = Math.ceil((cx.y1 - cx.y0) / res); }
  var dados = new Uint8Array(W * 2 * H * 4), cv = tela(W, H), g = cv.getContext('2d', { willReadFrequently: true }), campo = { W: W, H: H, res: res, x0: cx.x0, y1: cx.y1, dia: [], noite: [], reg: [], escuros: {} };
  function X(x) { return (x - cx.x0) / res; } function Y(y) { return (cx.y1 - y) / res; }
  var hl = hyp(SOL.x, SOL.y) || 1, hx = SOL.x / hl, hy = SOL.y / hl;
  for (andar = 0; andar < an.length; andar++) {
    var A = an[andar], n = W * H, tipo = new Uint8Array(n), reg = new Int16Array(n), E = new Float32Array(n), E2 = new Float32Array(n), Dx = new Float32Array(n), Dy = new Float32Array(n), EL = new Float32Array(n), c, r, x, y, k, luzSeg = casa.luz[andar], fontes = [], j, co, M, ML;
    for (r = 0; r < H; r++) {
      for (c = 0; c < W; c++) {
        x = cx.x0 + (c + 0.5) * res; y = cx.y1 - (r + 0.5) * res; k = r * W + c; reg[k] = -1;
        if (!noRet(A.caixa, x, y, 0.3)) continue;
        co = A.comodoEm(x, y);
        if (co) { tipo[k] = 1; reg[k] = A.comodos.indexOf(co); } else if (A.solido(x, y)) tipo[k] = 2;
      }
      if (!(r & 7) && cedeu()) yield;
    }
    /* uma fonte: pinta o que ela enxerga (por cima das paredes, através dos vãos) com queda pela distância e soma */
    var fonte = function (px, py, forca, d0, R, ox, oy, dest, comDir) {
      var pol = poligonoVisivel(px, py, luzSeg, R), q, gx = X(px + ox), gy = Y(py + oy), gr, t, v, im, bx0, by0, bw, bh, cc, rr, kk, dx, dy, dl;
      if (pol.length < 3) return;
      g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      gr = g.createRadialGradient(gx, gy, 0, gx, gy, R / res);
      for (q = 0; q <= 12; q++) { t = q / 12; v = Math.round(255 * Math.sqrt(1 / (1 + (t * R / d0) * (t * R / d0)) * (1 - t * t * t * t))); gr.addColorStop(t, 'rgb(' + v + ',' + v + ',' + v + ')'); }
      g.fillStyle = gr; g.beginPath(); g.moveTo(X(pol[0][0]), Y(pol[0][1])); for (q = 1; q < pol.length; q++) g.lineTo(X(pol[q][0]), Y(pol[q][1])); g.closePath(); g.fill();
      bx0 = Math.max(0, Math.floor(X(px - R)) - 1); by0 = Math.max(0, Math.floor(Y(py + R)) - 1); bw = Math.min(W, Math.ceil(X(px + R)) + 1) - bx0; bh = Math.min(H, Math.ceil(Y(py - R)) + 1) - by0;
      if (bw < 1 || bh < 1) return;
      im = g.getImageData(bx0, by0, bw, bh).data;
      for (rr = 0; rr < bh; rr++) for (cc = 0; cc < bw; cc++) {
        v = im[(rr * bw + cc) * 4]; if (!v) continue;
        v = v / 255; v = v * v * forca; kk = (by0 + rr) * W + bx0 + cc; dest[kk] += v;
        if (comDir) { dx = px - (cx.x0 + (bx0 + cc + 0.5) * res); dy = py - (cx.y1 - (by0 + rr + 0.5) * res); dl = hyp(dx, dy) + 0.15; Dx[kk] += v * dx / dl; Dy[kk] += v * dy / dl; }
      }
    };
    var medias = function (src) { var sm = [], qt = [], m = [], kk; for (kk = 0; kk < n; kk++) if (tipo[kk] === 1 && reg[kk] >= 0) { sm[reg[kk]] = (sm[reg[kk]] || 0) + src[kk]; qt[reg[kk]] = (qt[reg[kk]] || 0) + 1; } A.comodos.forEach(function (o, q) { m[q] = qt[q] ? sm[q] / qt[q] : 0; }); return m; };
    /* luz do dia: cada vão que dá para fora é uma fonte; onde o sol entra, o piso iluminado rebate mais luz */
    A.vaos.forEach(function (v) {
      var sn = v.ladoP && v.ladoP.comodo ? 1 : v.ladoN && v.ladoN.comodo ? -1 : 0;
      if (!v.externa || v.trancada || !sn) return;
      var inx = v.nx * sn, iny = v.ny * sn, alt = (v.z1 - v.z0) / 2.1, ns = Math.max(1, Math.round(v.larg / 0.3)), dR = (sn > 0 ? v.d1 : -v.d0) + 0.03, sol = Math.max(0, -(hx * inx + hy * iny)), q, w, px, py, f, dist, cmd;
      for (q = 0; q < ns; q++) { w = v.larg * (q + 0.5) / ns; fontes.push([v.a[0] + v.tx * w + inx * dR, v.a[1] + v.ty * w + iny * dR, alt * (v.larg / ns) * 0.75 * (1 + 0.35 * sol), 1.3, 7.5, inx * 0.35, iny * 0.35, E, true]); }
      if (sol > 0.12) {
        dist = ((v.z0 + v.z1) / 2) / Math.tan(SOL.el); cmd = sn > 0 ? v.ladoP : v.ladoN;
        for (f = 1; f > 0.3; f -= 0.25) { px = v.mx - hx * dist * f + inx * 0.1; py = v.my - hy * dist * f + iny * 0.1; if (A.comodoEm(px, py) === cmd) { fontes.push([px, py, 0.26 * v.larg * (v.z1 - v.z0) * sol, 1.5, 6.5, 0, 0, E, true]); break; } }
      }
    });
    for (j = 0; j < fontes.length; j++) { fonte.apply(null, fontes[j]); if (cedeu()) yield; }
    M = medias(E); fontes = [];
    /* segunda passada: cada porta interna leva um pouco da luz do cômodo vizinho */
    A.vaos.forEach(function (v) {
      if (v.tipo !== 'porta' || v.trancada || !v.ladoP || !v.ladoN || !v.ladoP.comodo || !v.ladoN.comodo) return;
      [[1, v.ladoN, v.d1], [-1, v.ladoP, -v.d0]].forEach(function (o) {
        var f = 0.2 * M[A.comodos.indexOf(o[1])] * v.larg;
        if (f > 0.003) fontes.push([v.mx + v.nx * o[0] * (o[2] + 0.04), v.my + v.ny * o[0] * (o[2] + 0.04), f, 0.8, 5, v.nx * o[0] * 0.25, v.ny * o[0] * 0.25, E2, true]);
      });
    });
    /* luminárias (para a luz rebatida da noite) */
    casa.lampadas.forEach(function (l) { if (l.andar === andar) fontes.push([l.x, l.y, l.pot / 16, 1.7, l.alc + 0.8, 0, 0, EL, false]); });
    for (j = 0; j < fontes.length; j++) { fonte.apply(null, fontes[j]); if (cedeu()) yield; }
    for (k = 0; k < n; k++) E[k] += E2[k];
    M = medias(E); ML = medias(EL);
    var df = new Float32Array(n), gn = new Float32Array(n);
    A.comodos.forEach(function (o, q) { o.luzDia = 1 - Math.exp(-(M[q] * 1.45) * 1.3); if (o.luzDia < 0.3) campo.escuros[andar + ':' + o.id] = true; });
    casa.lampadas.forEach(function (l) { if (l.andar === andar && l.tipo === 'plafon' && campo.escuros[andar + ':' + l.reg]) l.sempre = true; });
    for (k = 0; k < n; k++) {
      if (tipo[k] === 1) {
        j = reg[k]; var e = E[k] + 0.45 * M[j];
        df[k] = clamp(1 - Math.exp(-e * 1.3), 0.05, 0.84); if (campo.escuros[andar + ':' + A.comodos[j].id]) df[k] = Math.min(0.84, df[k] + 0.085);
        gn[k] = 0.55 * ML[j] + 0.22 * EL[k];
      } else if (tipo[k] === 0) { df[k] = 1; gn[k] = 0.3 * EL[k]; Dx[k] = 0; Dy[k] = 0; E[k] = 1; }
    }
    yield;
    /* as células de parede copiam o cômodo ao lado (assim a amostra bilinear junto à parede não escurece) */
    for (var passo = 0; passo < 3; passo++) {
      var novo = [];
      for (r = 1; r < H - 1; r++) for (c = 1; c < W - 1; c++) {
        k = r * W + c; if (tipo[k] !== 2) continue;
        var bd = -1, bg = 0, bx = 0, by = 0, be = 1, viz = [k - 1, k + 1, k - W, k + W, k - W - 1, k - W + 1, k + W - 1, k + W + 1], q;
        for (q = 0; q < 8; q++) if (tipo[viz[q]] === 1 && df[viz[q]] > bd) { bd = df[viz[q]]; bg = gn[viz[q]]; bx = Dx[viz[q]]; by = Dy[viz[q]]; be = E[viz[q]]; }
        if (bd >= 0) novo.push([k, bd, bg, bx, by, be]);
      }
      novo.forEach(function (o) { tipo[o[0]] = 1; reg[o[0]] = -2; df[o[0]] = o[1]; gn[o[0]] = o[2]; Dx[o[0]] = o[3]; Dy[o[0]] = o[4]; E[o[0]] = o[5]; });
      if (cedeu()) yield;
    }
    for (k = 0; k < n; k++) if (tipo[k] === 2) { df[k] = 1; }
    for (r = 0; r < H; r++) for (c = 0; c < W; c++) {
      k = r * W + c; var o = (r * W * 2 + c + andar * W) * 4, el = Math.max(E[k], 1e-4), ddx = clamp(Dx[k] / el, -1, 1), ddy = clamp(Dy[k] / el, -1, 1);
      dados[o] = Math.round(df[k] * 255); dados[o + 1] = Math.round(clamp(gn[k] / 1.5, 0, 1) * 255); dados[o + 2] = Math.round(127.5 + 127.5 * ddx); dados[o + 3] = Math.round(127.5 - 127.5 * ddy);
    }
    campo.dia[andar] = df; campo.noite[andar] = gn; campo.reg[andar] = reg;
    yield;
  }
  /* no vão da escada os dois andares são um espaço só: ali a luz dos dois campos se iguala (senão a parede muda de tom na altura da laje) */
  if (casa.esc && an.length > 1) {
    var vr = [casa.esc.B1, casa.esc.C].concat(casa.esc.vao.slice(2)), rr2, cc2, kk2, dd, w, mm, o0, o1, rg;
    for (rr2 = 0; rr2 < H; rr2++) for (cc2 = 0; cc2 < W; cc2++) {
      var px2 = cx.x0 + (cc2 + 0.5) * res, py2 = cx.y1 - (rr2 + 0.5) * res; dd = 9;
      for (i = 0; i < vr.length; i++) dd = Math.min(dd, hyp(Math.max(vr[i].x0 - px2, 0, px2 - vr[i].x1), Math.max(vr[i].y0 - py2, 0, py2 - vr[i].y1)));
      if (dd > 1.3) continue;
      kk2 = rr2 * W + cc2; if (campo.dia[0][kk2] > 0.97 || campo.dia[1][kk2] > 0.97) continue;
      rg = campo.reg[0][kk2]; if (rg >= 0 && an[0].comodos[rg].interno) continue;        // o lavabo fica debaixo da escada, mas é outro espaço
      if (noRet(casa.esc.B2, px2, py2)) continue;
      w = 1 - suave(0.1, 1.3, dd); o0 = (rr2 * W * 2 + cc2) * 4; o1 = o0 + W * 4;
      mm = (campo.dia[0][kk2] + campo.dia[1][kk2]) / 2; campo.dia[0][kk2] = mix(campo.dia[0][kk2], mm, w); campo.dia[1][kk2] = mix(campo.dia[1][kk2], mm, w);
      dados[o0] = Math.round(campo.dia[0][kk2] * 255); dados[o1] = Math.round(campo.dia[1][kk2] * 255);
      mm = (campo.noite[0][kk2] + campo.noite[1][kk2]) / 2; campo.noite[0][kk2] = mix(campo.noite[0][kk2], mm, w); campo.noite[1][kk2] = mix(campo.noite[1][kk2], mm, w);
      dados[o0 + 1] = Math.round(clamp(campo.noite[0][kk2] / 1.5, 0, 1) * 255); dados[o1 + 1] = Math.round(clamp(campo.noite[1][kk2] / 1.5, 0, 1) * 255);
    }
  }
  if (an.length < 2) for (i = 0; i < W * H; i++) { var o2 = (Math.floor(i / W) * W * 2 + (i % W) + W) * 4; dados[o2] = 255; dados[o2 + 2] = 128; dados[o2 + 3] = 128; }
  campo.dados = dados;
  campo.org = [cx.x0, -cx.y1, 1 / (W * res), 1 / (H * res)];
  campo.amostra = function (andar, x, y) {                            // { dia, noite } num ponto da planta (para a exposição automática)
    var c = clamp(Math.floor((x - cx.x0) / res), 0, W - 1), r = clamp(Math.floor((cx.y1 - y) / res), 0, H - 1), a = clamp(andar, 0, campo.dia.length - 1);
    return { dia: campo.dia[a][r * W + c], noite: campo.noite[a][r * W + c] };
  };
  return campo;
}
/* mapa de visibilidade de cada luminária (um ladrilho de 256 px por luminária; a penumbra vem de várias posições no disco da luz) */
function* atlasLuminarias(casa) {
  var cv = tela(2048, 1024), g = cv.getContext('2d'), TS = 256, k;
  g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 1024);
  for (k = 0; k < casa.lampadas.length; k++) {
    var l = casa.lampadas[k], ox = (k % 8) * TS, oy = Math.floor(k / 8) * TS, e = TS / (2 * l.alc), n = 6, j, raio = l.tipo === 'plafon' ? 0.11 : 0.035, segs = casa.luz[l.andar] || [];
    g.save(); g.beginPath(); g.rect(ox, oy, TS, TS); g.clip(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
    for (j = 0; j < n; j++) {
      var a = halton(j + 1, 2) * 6.2832, rr = Math.sqrt(halton(j + 1, 3)) * raio, px = l.x + Math.cos(a) * rr, py = l.y + Math.sin(a) * rr, pol = poligonoVisivel(px, py, segs, l.alc * 1.45), q, c = Math.round(255 / n) + (j < 255 % n ? 1 : 0);
      if (pol.length < 3) continue;
      g.fillStyle = g.strokeStyle = 'rgb(' + c + ',' + c + ',' + c + ')'; g.lineWidth = 3; g.beginPath();
      for (q = 0; q < pol.length; q++) { var X = ox + TS / 2 + (pol[q][0] - l.x) * e, Y = oy + TS / 2 + (l.y - pol[q][1]) * e; if (q) g.lineTo(X, Y); else g.moveTo(X, Y); }
      g.closePath(); g.fill(); g.stroke();
    }
    g.restore();
    if (cedeu()) yield;
  }
  return cv;
}
/* luminárias como objetos: plafons no teto, arandelas na parede de fora */
function luminarias(casa) {
  var O = casa.obra;
  casa.lampadas.forEach(function (l) {
    if (l.tipo === 'plafon') {
      var m = O.de(l.sempre ? 'luzAuto' : 'luzTeto'), zt = l.z + 0.13;
      m.peca(new T3.CylinderGeometry(0.15, 0.15, 0.03, 32), l.x, l.y, zt - 0.027);
      O.de('alu').peca(new T3.CylinderGeometry(0.165, 0.165, 0.012, 32, 1, true), l.x, l.y, zt - 0.006);
    } else if (l.tipo === 'arandela') {
      var a = O.de('alu').em(l.fx, l.fy, 0, graus(l.tx, l.ty) + (l.nx * -l.ty + l.ny * l.tx >= 0 ? 0 : 180)), e = O.de('luzFora').em(l.fx, l.fy, 0, graus(l.tx, l.ty) + (l.nx * -l.ty + l.ny * l.tx >= 0 ? 0 : 180));
      a.caixa(-0.05, 0, l.z - 0.1, 0.05, 0.07, l.z + 0.1, 1, 1 | 2 | 8); a.caixa(-0.05, 0, l.z - 0.012, 0.05, 0.07, l.z + 0.012, 1);
      e.quad([-0.045, 0.005, l.z + 0.099], [0.045, 0.005, l.z + 0.099], [0.045, 0.065, l.z + 0.099], [-0.045, 0.065, l.z + 0.099], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      e.quad([-0.045, 0.005, l.z - 0.099], [0.045, 0.005, l.z - 0.099], [0.045, 0.065, l.z - 0.099], [-0.045, 0.065, l.z - 0.099], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      a.em(); e.em();
    }
  });
}
/* tudo pronto: uma malha por material */
function montarCasa(casa) {
  var G = new T3.Group(), O = casa.obra, cx = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
  Object.keys(O.m).forEach(function (ch) {
    var geo = O.m[ch].pronta(), mat = MAT[ch] || (ch === 'luzTeto' || ch === 'luzFora' ? MAT.luzOff : MAT.conc), r = REGRA[ch] || {}, mesh;
    if (!geo) return;
    mesh = new T3.Mesh(geo, mat); mesh.name = ch; mesh.userData.chave = ch;
    mesh.castShadow = r.sombra !== false && ch.indexOf('luz') !== 0; mesh.receiveShadow = ch.indexOf('luz') !== 0;
    if (r.camada) mesh.layers.set(r.camada);
    if (r.ordem) mesh.renderOrder = r.ordem;
    mesh.matrixAutoUpdate = false; mesh.frustumCulled = true;
    G.add(mesh);
  });
  casa.an.forEach(function (A) { cx.x0 = Math.min(cx.x0, A.caixa.x0); cx.y0 = Math.min(cx.y0, A.caixa.y0); cx.x1 = Math.max(cx.x1, A.caixa.x1); cx.y1 = Math.max(cx.y1, A.caixa.y1); });
  casa.caixa = cx; casa.altura = casa.an.length * ALT.andar + 0.2;
  casa.grupo = G; casa.obra = null;
  return G;
}
/* estado -> casa completa (gerador: cede a vez entre as etapas; as texturas de luz vêm depois) */
function* levantarCasa(estado) {
  var casa = construirCasa(estado), q = casa._, i;
  yield;
  for (i = 0; i < casa.an.length; i++) { q.pisos(casa.an[i], i); yield; q.paredes(casa.an[i], i); yield; }
  mobiliar(casa); yield;
  for (i = 0; i < casa.an.length; i++) { q.vaosDe(casa.an[i], i); yield; q.guardas(casa.an[i], i); yield; }
  if (casa.esc) { q.escada(); yield; }
  iluminar(casa);
  return casa;
}

/* =====================================================================================================
   5. CÉU E ENTORNO (para a vista das janelas e do terraço não cair no vazio)
   ===================================================================================================== */
var CEU_VS = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4( ( viewMatrix * vec4( position, 0.0 ) ).xyz, 1.0 ); gl_Position = p.xyww; }';   // sempre centrado na câmera, no fundo
var CEU_FS = [
  'uniform vec3 uSol; uniform vec3 uLua; uniform float uNoite; uniform float uDisco; uniform float uTempo; varying vec3 vDir;',
  'float h21( vec2 p ){ p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }',
  'float rd( vec2 p ){ vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1.0, 0.0 ) ), f.x ), mix( h21( i + vec2( 0.0, 1.0 ) ), h21( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }',
  'float fbm( vec2 p ){ float a = 0.5; float s = 0.0; for ( int i = 0; i < 5; i ++ ) { s += a * rd( p ); p = p * 2.03 + vec2( 17.1, 9.2 ); a *= 0.5; } return s; }',
  'void main(){',
  '  vec3 d = normalize( vDir ); float h = d.y; float mu = max( dot( d, uSol ), 0.0 );',
  '  float t = pow( 1.0 - max( h, 0.0 ), 3.4 );',
  '  vec3 dia = mix( vec3( 0.14, 0.31, 0.68 ), vec3( 0.58, 0.73, 0.90 ), t );',
  '  dia += vec3( 1.0, 0.78, 0.5 ) * ( pow( mu, 6.0 ) * 0.16 + pow( mu, 60.0 ) * 0.5 + pow( mu, 900.0 ) * 4.0 );',
  '  if ( h > 0.0 ) {',
  '    vec2 p = d.xz / ( h + 0.14 ) * 0.85 + vec2( uTempo * 0.004, 0.0 );',
  '    float c = smoothstep( 0.5, 0.82, fbm( p ) ) * smoothstep( 0.0, 0.16, h ) * 0.72;',
  '    float c2 = smoothstep( 0.55, 0.9, fbm( p * 2.6 + 31.0 ) ) * smoothstep( 0.0, 0.3, h ) * 0.3;',
  '    dia = mix( dia, vec3( 1.0, 0.985, 0.96 ) * ( 0.82 + 0.5 * pow( mu, 3.0 ) ), max( c, c2 ) );',
  '  }',
  '  dia += uDisco * vec3( 1.0, 0.93, 0.82 ) * 70.0 * smoothstep( 0.99985, 0.99993, dot( d, uSol ) );',
  '  dia = mix( dia, mix( vec3( 0.5, 0.63, 0.76 ), vec3( 0.26, 0.28, 0.27 ), smoothstep( 0.0, - 0.3, h ) ), smoothstep( 0.015, - 0.02, h ) ) * 1.2;',
  '  vec3 noite = mix( vec3( 0.0035, 0.007, 0.02 ), vec3( 0.022, 0.028, 0.055 ), t ) + vec3( 0.16, 0.1, 0.05 ) * pow( 1.0 - abs( h ), 14.0 );',
  '  if ( h > 0.0 ) {',
  '    vec2 g = d.xz / ( h + 0.35 ) * 90.0; vec2 gi = floor( g ); float e = h21( gi ); vec2 o = vec2( h21( gi + 3.1 ), h21( gi + 7.7 ) ) - 0.5;',
  '    float s = smoothstep( 0.09, 0.0, length( fract( g ) - 0.5 - o * 0.6 ) ) * step( 0.93, e );',
  '    noite += vec3( 0.9, 0.95, 1.0 ) * s * ( 0.25 + 1.2 * h21( gi + 1.3 ) ) * smoothstep( 0.0, 0.25, h );',
  '    float ml = dot( d, uLua ); noite += vec3( 0.85, 0.9, 1.0 ) * ( smoothstep( 0.9996, 0.99975, ml ) * 2.2 * uDisco + pow( max( ml, 0.0 ), 180.0 ) * 0.1 );',
  '  }',
  '  noite = mix( noite, vec3( 0.012, 0.012, 0.016 ), smoothstep( 0.01, - 0.03, h ) );',
  '  gl_FragColor = vec4( mix( dia, noite, uNoite ), 1.0 );',
  '}'].join('\n');
function criarCeu() {
  var u = { uSol: { value: new T3.Vector3(SOL.x, SOL.z, -SOL.y) }, uLua: { value: new T3.Vector3(-0.42, 0.62, -0.66).normalize() }, uNoite: { value: 0 }, uDisco: { value: 1 }, uTempo: { value: 0 } };
  var m = new T3.ShaderMaterial({ vertexShader: CEU_VS, fragmentShader: CEU_FS, uniforms: u, side: T3.BackSide, depthWrite: false, depthTest: true, fog: false });
  var malha = new T3.Mesh(new T3.SphereGeometry(50, 32, 16), m);
  malha.frustumCulled = false; malha.renderOrder = -10; malha.layers.set(1); malha.name = 'ceu';
  return { malha: malha, u: u };
}
function envoltoria(pts) {                                             // casca convexa (anti-horária)
  var p = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }), lo = [], up = [], i;
  function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
  for (i = 0; i < p.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p[i]) <= 0) lo.pop(); lo.push(p[i]); }
  for (i = p.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop(); up.push(p[i]); }
  lo.pop(); up.pop(); return lo.concat(up);
}
function* criarEntorno(casa, S) {
  var G = new T3.Group(), r = rng(907), mats = [], texs = [], i;
  function std(o) { var m = new T3.MeshStandardMaterial(o); mats.push(m); return m; }
  function malha(mh, mat) { var g = mh.pronta(), m; if (!g) return null; m = new T3.Mesh(g, mat); m.matrixAutoUpdate = false; m.castShadow = false; m.receiveShadow = false; G.add(m); return m; }
  var tMata = yield* texMata(256, 801), tAsf = yield* texAsfalto(256, 811), tChao = yield* texConcreto(256, 821); texs.push(tMata.map, tMata.rel, tAsf.map, tChao.map, tChao.rel);
  yield;
  /* chão da cidade, avenida a leste e calçadas */
  var chao = new Malha(), asf = new Malha(), calc = new Malha(), faixa = new Malha();
  chao.caixa(-420, -420, SOLO - 1, 420, 40, SOLO, 1 / 14, 32);
  asf.caixa(19, -400, SOLO, 31, 400, SOLO + 0.03, 1 / 6, 32); asf.caixa(-400, -34, SOLO, 19, -26, SOLO + 0.03, 1 / 6, 32);
  calc.caixa(16.6, -400, SOLO, 19, 400, SOLO + 0.16, 1 / 3, 32 | 2 | 1); calc.caixa(31, -400, SOLO, 33.6, 400, SOLO + 0.16, 1 / 3, 32 | 1 | 2);
  for (i = -40; i < 40; i++) faixa.caixa(24.92, i * 9, SOLO + 0.035, 25.08, i * 9 + 4, SOLO + 0.04, 1, 32);
  malha(chao, std({ map: tChao.map, color: hex('#8f9a84'), roughness: 1 })); malha(asf, std({ map: tAsf.map, roughness: 0.92 }));
  malha(calc, std({ map: tChao.map, color: hex('#b9b6ad'), roughness: 0.95 })); malha(faixa, std({ color: hex('#e8e4d2'), roughness: 0.8 }));
  yield;
  /* morro com mata ao norte: a malha já tem o relevo das copas (ondas de 10 a 20 m), mais densa perto */
  var n1 = reticula(831, 9, 9), n2 = reticula(832, 31, 31), n3 = reticula(833, 64, 64), W = 780, D = 420, nx = 120, nz = 56, mo = new Malha(), x, z, hm = [], q;
  function alt(px, py) { var d = py - 70, s = suave(0, 400, d), e = 1 - suave(250, 380, Math.abs(px - 10)) * 0.5; return SOLO + s * (17 + 15 * n1((px + 400) / 90, (py + 50) / 90) + 4 * n2((px + 400) / 26, (py + 50) / 26)) * e; }
  function copas(px, py) { var d = suave(62, 95, py); return d * (n3((px + 400) / 13, (py + 60) / 13) * 3.2 + n2((px + 400) / 5.5, (py + 60) / 5.5) * 1.3); }
  for (z = 0; z <= nz; z++) for (x = 0; x <= nx; x++) { var px = -W / 2 + 10 + W * x / nx, py = 60 + D * Math.pow(z / nz, 1.7); hm.push([px, py, alt(px, py) + copas(px, py)]); }
  for (z = 0; z < nz; z++) {
    for (x = 0; x < nx; x++) {
      q = [hm[z * (nx + 1) + x], hm[z * (nx + 1) + x + 1], hm[(z + 1) * (nx + 1) + x + 1], hm[(z + 1) * (nx + 1) + x]];
      mo.face(q[0], q[1], q[2], q[3], [0, 0, 1], 1 / 17);
    }
    if (cedeu()) yield;
  }
  yield;
  var gm = mo.pronta(), gp = gm.attributes.position, gn = gm.attributes.normal, gi, v3n = new T3.Vector3();
  yield;
  /* normais suaves: a malha foi feita face a face; soma as normais dos vértices que coincidem */
  (function () { var mapa = {}, ch; gm.computeVertexNormals(); for (gi = 0; gi < gp.count; gi++) { ch = Math.round(gp.getX(gi) * 20) + '|' + Math.round(gp.getZ(gi) * 20); (mapa[ch] = mapa[ch] || [0, 0, 0]); mapa[ch][0] += gn.getX(gi); mapa[ch][1] += gn.getY(gi); mapa[ch][2] += gn.getZ(gi); }
    for (gi = 0; gi < gp.count; gi++) { ch = mapa[Math.round(gp.getX(gi) * 20) + '|' + Math.round(gp.getZ(gi) * 20)]; v3n.set(ch[0], ch[1], ch[2]).normalize(); gn.setXYZ(gi, v3n.x, v3n.y, v3n.z); } })();
  var mm = new T3.Mesh(gm, std({ map: tMata.map, normalMap: tMata.rel, color: new T3.Color(0.82, 0.9, 0.78), roughness: 1 })); mm.material.normalScale.set(1.8, 1.8); mm.matrixAutoUpdate = false; G.add(mm);
  yield;
  /* árvores (instâncias): cada árvore é um cacho de três copas; no pé do morro, em volta da casa antiga e ao longo da avenida */
  var copa = new T3.IcosahedronGeometry(1, 1), cp = copa.attributes.position, v3 = new T3.Vector3(), k, j;
  for (k = 0; k < cp.count; k++) { v3.fromBufferAttribute(cp, k); var hh = 0.84 + 0.2 * n2(v3.x * 2.3 + 7 + v3.y * 1.7, v3.z * 2.3 + 3 - v3.y) + 0.1 * hash2(Math.round(v3.x * 40), Math.round(v3.y * 40 + v3.z * 17), 3); cp.setXYZ(k, v3.x * hh, v3.y * hh * 0.82, v3.z * hh); }
  copa.computeVertexNormals();
  var cc = new Float32Array(cp.count * 3);                              // mais escura por baixo e por dentro: dá volume à copa sem custar sombra
  for (k = 0; k < cp.count; k++) { var sb2 = 0.42 + 0.58 * suave(-0.75, 0.75, cp.getY(k)); cc[k * 3] = sb2; cc[k * 3 + 1] = sb2; cc[k * 3 + 2] = sb2 * 0.96; }
  copa.setAttribute('color', new T3.BufferAttribute(cc, 3));
  var NC = 4, nArv = S >= 1024 ? 240 : 150, arv = new T3.InstancedMesh(copa, std({ map: tMata.map, normalMap: tMata.rel, roughness: 1, vertexColors: true }), nArv * NC), tron = new T3.InstancedMesh(new T3.CylinderGeometry(0.14, 0.22, 1, 7), std({ color: hex('#4a3a2b'), roughness: 1 }), nArv), M4 = new T3.Matrix4(), cor = new T3.Color(), qz = new T3.Quaternion(), e3 = new T3.Euler();
  arv.material.normalScale.set(1.6, 1.6);
  for (k = 0; k < nArv; k++) {
    var ax, ay, sc = 2.6 + r() * 2.4, zc, base, tom = 0.75 + r() * 0.45;
    if (k < nArv * 0.66) { ax = -95 + r() * 215; ay = 24 + Math.pow(r(), 1.4) * 104; if (Math.abs(ax - 3) < 8.5 && ay > 23 && ay < 37) ay += 17; if (ax > 15.5 && ax < 34.5) ax += (ax < 25 ? -14 : 14) * (0.6 + r()); }
    else if (k < nArv * 0.8) { ax = (r() < 0.5 ? 17.6 : 32.4) + (r() - 0.5) * 0.5; ay = -140 + r() * 150; sc *= 0.7; }
    else { ax = -70 + r() * 62; ay = -70 + r() * 80; if (ax > -34 && ay > -42) ax -= 38; sc *= 0.8; }
    base = ay > 60 ? alt(ax, ay) : SOLO; zc = base + 3.2 + r() * 5.5;                // altura do tronco: as copas chegam à altura do apartamento
    for (j = 0; j < NC; j++) {
      var oa = j * 2.1 + r() * 1.2, od = j ? sc * (0.5 + r() * 0.35) : 0, ss = sc * (j ? 0.55 + r() * 0.25 : 0.9);
      e3.set(r() * 0.5, r() * 6.28, r() * 0.5); qz.setFromEuler(e3);
      M4.compose(v3.set(ax + Math.cos(oa) * od, zc + sc * 0.5 + (j ? (r() - 0.6) * sc * 0.5 : 0), -(ay + Math.sin(oa) * od)), qz, new T3.Vector3(ss * (0.95 + r() * 0.2), ss * (0.85 + r() * 0.3), ss * (0.95 + r() * 0.2))); arv.setMatrixAt(k * NC + j, M4);
      cor.setRGB(tom * (0.8 + r() * 0.3), tom * (0.92 + r() * 0.3), tom * (0.7 + r() * 0.25)); arv.setColorAt(k * NC + j, cor);
    }
    qz.identity(); M4.compose(v3.set(ax, (zc + base) / 2, -ay), qz, new T3.Vector3(1, zc - base + 0.4, 1)); tron.setMatrixAt(k, M4);
    if (!(k & 31) && cedeu()) yield;
  }
  arv.frustumCulled = false; tron.frustumCulled = false; G.add(arv); G.add(tron);
  yield;
  /* a casa antiga, ao norte */
  var ca = new Malha(), te = new Malha(), jn = new Malha(), cxo = 3, cyo = 30, hw = 5.2, hd = 3.9, hz = 3.3, ov = 0.55, zt = SOLO + hz, cum = zt + 2.3;
  ca.caixa(cxo - hw, cyo - hd, SOLO, cxo + hw, cyo + hd, zt, 1 / 3, 15);
  te.gira = true;
  te.face([cxo - hw - ov, cyo - hd - ov, zt], [cxo + hw + ov, cyo - hd - ov, zt], [cxo + hw - 2.6, cyo, cum], [cxo - hw + 2.6, cyo, cum], [0, -1, 1], 1 / 2);
  te.face([cxo + hw + ov, cyo + hd + ov, zt], [cxo - hw - ov, cyo + hd + ov, zt], [cxo - hw + 2.6, cyo, cum], [cxo + hw - 2.6, cyo, cum], [0, 1, 1], 1 / 2);
  te.gira = false;
  te.tri([cxo - hw - ov, cyo + hd + ov, zt], [cxo - hw - ov, cyo - hd - ov, zt], [cxo - hw + 2.6, cyo, cum], [-0.6, 0, 0.8], [[0, 0], [4, 0], [2, 2]]);
  te.tri([cxo + hw + ov, cyo - hd - ov, zt], [cxo + hw + ov, cyo + hd + ov, zt], [cxo + hw - 2.6, cyo, cum], [0.6, 0, 0.8], [[0, 0], [4, 0], [2, 2]]);
  [-3.2, -1.1, 1.1, 3.2].forEach(function (o) { jn.caixa(cxo + o - 0.45, cyo - hd - 0.02, SOLO + 1.0, cxo + o + 0.45, cyo - hd + 0.02, SOLO + 2.3, 1, 4); });
  malha(ca, std({ map: tChao.map, color: hex('#e3d6b4'), roughness: 0.95 })); malha(te, std({ map: MAT.telha.map, normalMap: MAT.telha.normalMap, roughness: 0.9 })); malha(jn, std({ color: hex('#2d3b45'), roughness: 0.3 }));
  yield;
  /* prédios: o nosso (andares de baixo), vizinhos colados e a outra margem da avenida */
  var fach = [texFachada(841, [226, 221, 208]), texFachada(842, [196, 202, 208]), texFachada(843, [214, 196, 172])], fm = fach.map(function (f) { texs.push(f.map, f.emi); return std({ map: f.map, emissiveMap: f.emi, emissive: new T3.Color(0, 0, 0), roughness: 0.85 }); });
  var pred = [new Malha(), new Malha(), new Malha()], topo = new Malha();
  function predio(x0, y0, x1, y1, z0, z1, qual) { var e = 1 / 12; pred[qual].caixa(x0, y0, z0, x1, y1, z1, e, 15); topo.caixa(x0, y0, z1 - 0.2, x1, y1, z1, 1 / 4, 32); }
  var cxa = casa.caixa, corpo = null;
  function nosso(c) {                                                   // os andares de baixo do nosso prédio seguem o contorno do apartamento
    var q = []; c.an[0].comodos.forEach(function (o) { o.fora.forEach(function (p) { q.push(p); }); }); c.an[0].areas.forEach(function (a) { a.pts.forEach(function (p) { q.push(p); }); });
    if (corpo) { G.remove(corpo); corpo.geometry.dispose(); corpo = null; }
    if (q.length < 3) return;
    var casco = envoltoria(q), nb = new Malha(), u0 = 0;
    casco.forEach(function (p, j) { var b = casco[(j + 1) % casco.length], l = hyp(b[0] - p[0], b[1] - p[1]); if (l < 0.01) return; nb.pano(p[0], p[1], b[0], b[1], SOLO, -0.3, SOLO, -0.3, (b[1] - p[1]) / l, -(b[0] - p[0]) / l, 1 / 12, u0, SOLO); u0 += l; });
    nb.chapa(casco.slice().reverse(), -0.31, false);
    corpo = malha(nb, fm[0]); if (corpo) { corpo.layers.set(2); corpo.updateMatrix(); }
  }
  nosso(casa);
  predio(cxa.x0 - 13, cxa.y0 - 19, cxa.x1 - 3, cxa.y0 - 0.9, SOLO, -3.4, 2); predio(cxa.x0 - 17, cxa.y0 - 1.5, cxa.x0 - 1.4, cxa.y0 + 12, SOLO, -4.6, 1);
  [[40, -92, 56, -70, 21, 1], [42, -58, 58, -38, 12, 2], [66, -30, 84, -6, 27, 0], [64, 10, 80, 30, 18, 1], [38, 46, 54, 64, 9, 2], [70, 50, 90, 76, 30, 0], [-62, -66, -42, -46, 15, 0], [-98, -30, -76, -4, 24, 1], [-60, -26, -40, -8, 9, 2], [100, -84, 126, -52, 36, 1], [-30, -112, -4, -84, 21, 2], [12, -98, 32, -74, 15, 0], [104, 0, 130, 36, 24, 2], [56, -62, 64, -44, 6, 1], [86, 6, 98, 22, 9, 0]]
    .forEach(function (b) { predio(b[0], b[1], b[2], b[3], SOLO, SOLO + b[4], b[5]); });
  pred.forEach(function (p, j) { malha(p, fm[j]); }); malha(topo, std({ map: tChao.map, color: hex('#a9a39a'), roughness: 1 }));
  yield;
  /* posto de combustível do outro lado da avenida */
  var po = new Malha(), pv = new Malha(), pb = new Malha(), px0 = 36, py0 = -6;
  po.caixa(px0, py0, SOLO + 5.2, px0 + 16, py0 + 11, SOLO + 5.9, 1, 63); [[1, 1], [15, 1], [1, 10], [15, 10]].forEach(function (c) { pb.caixa(px0 + c[0] - 0.2, py0 + c[1] - 0.2, SOLO, px0 + c[0] + 0.2, py0 + c[1] + 0.2, SOLO + 5.2, 1, 15); });
  pv.caixa(px0 - 0.03, py0 - 0.03, SOLO + 5.3, px0 + 16.03, py0 + 11.03, SOLO + 5.62, 1, 15);
  [[4, 3.5], [4, 7.5], [11, 3.5], [11, 7.5]].forEach(function (c) { pb.caixa(px0 + c[0] - 0.3, py0 + c[1] - 0.5, SOLO, px0 + c[0] + 0.3, py0 + c[1] + 0.5, SOLO + 1.7, 1, 47); });
  po.caixa(px0 + 18, py0 - 2, SOLO, px0 + 27, py0 + 12, SOLO + 3.6, 1 / 3, 47);
  malha(po, std({ color: hex('#f1f1ee'), roughness: 0.6 })); malha(pv, std({ color: hex('#c8281e'), roughness: 0.5 })); malha(pb, std({ color: hex('#d9dadc'), roughness: 0.5, metalness: 0.3 }));
  /* luzes da rua (só acendem à noite) */
  var post = new Malha(), lz = new Malha();
  for (i = -6; i <= 6; i++) [18.2, 31.8].forEach(function (xx, j) { var yy = i * 22 + j * 11; post.caixa(xx - 0.07, yy - 0.07, SOLO, xx + 0.07, yy + 0.07, SOLO + 7, 1, 15); post.caixa(xx + (j ? -1.6 : 0), yy - 0.06, SOLO + 6.9, xx + (j ? 0 : 1.6), yy + 0.06, SOLO + 7, 1, 63); lz.caixa(xx + (j ? -1.7 : 1.2), yy - 0.14, SOLO + 6.82, xx + (j ? -1.2 : 1.7), yy + 0.14, SOLO + 6.9, 1, 63); });
  [[px0 + 4, py0 + 3], [px0 + 12, py0 + 3], [px0 + 4, py0 + 8], [px0 + 12, py0 + 8]].forEach(function (c) { lz.caixa(c[0] - 0.6, c[1] - 0.6, SOLO + 5.16, c[0] + 0.6, c[1] + 0.6, SOLO + 5.2, 1, 16); });
  malha(post, std({ color: hex('#55585c'), roughness: 0.6, metalness: 0.5 }));
  var mLuz = new T3.MeshBasicMaterial({ color: 0x000000, fog: false }), ml = malha(lz, mLuz); mats.push(mLuz);
  G.traverse(function (o) { if (o.isMesh) o.updateMatrix(); });
  return {
    grupo: G, predio: nosso, detalhe: function (sim) { arv.visible = tron.visible = !!sim; },
    noite: function (sim) {
      fm.forEach(function (m) { m.emissive.setRGB(sim ? 1.6 : 0, sim ? 1.6 : 0, sim ? 1.6 : 0); });
      mLuz.color.setRGB(sim ? 9 : 0.25, sim ? 7.5 : 0.25, sim ? 4.8 : 0.25);
    },
    descartar: function () { G.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); mats.forEach(function (m) { m.dispose(); }); texs.forEach(function (t) { if (t) t.dispose(); }); }
  };
}

/* =====================================================================================================
   6. MOTOR GRÁFICO: HDR com MSAA, sol com sombra, oclusão de ambiente, reflexo planar (piso ou piscina),
      bloom, ACES e refinamento progressivo quando a câmera para (antisserrilhado, sombra suave, oclusão limpa)
   ===================================================================================================== */
/* Degraus de carga, do mais leve ao mais completo. O passeio começa baixo e sobe enquanto o quadro couber no orçamento;
   se um quadro estoura (~95 ms), desce já no seguinte. pix = pontos desenhados andando; par = parado (refino completo).
   cheio = o refino parado usa oclusão, reflexo e sol com tamanho; senão o refino só acumula quadros (antisserrilhado). */
var DEGRAUS = [
  { pix: 0.10e6, par: 0.10e6, msaa: 0, ao: 0, aoMov: false, refl: false, reflMov: false, bloom: false, sombra: 1024, amostras: 6, cheio: false },
  { pix: 0.20e6, par: 0.20e6, msaa: 0, ao: 0, aoMov: false, refl: false, reflMov: false, bloom: false, sombra: 1024, amostras: 8, cheio: false },
  { pix: 0.38e6, par: 0.38e6, msaa: 0, ao: 0, aoMov: false, refl: false, reflMov: false, bloom: true, sombra: 1024, amostras: 10, cheio: false },
  { pix: 0.60e6, par: 0.85e6, msaa: 0, ao: 0.5, aoMov: false, refl: true, reflMov: false, bloom: true, sombra: 1024, amostras: 10, cheio: true },
  { pix: 0.85e6, par: 1.35e6, msaa: 4, ao: 0.5, aoMov: true, refl: true, reflMov: false, bloom: true, sombra: 2048, amostras: 20, cheio: true },
  { pix: 1.50e6, par: 2.30e6, msaa: 4, ao: 1, aoMov: true, refl: true, reflMov: true, bloom: true, sombra: 2048, amostras: 36, cheio: true }
];
var TETO_NIVEL = { auto: 5, baixa: 3, media: 4, alta: 5 }, NOME_GRAU = ['baixa', 'baixa', 'baixa', 'baixa', 'media', 'alta'];
var ORCA = { estouro: 95, lento: 62, folga: 36 };                       // ms por quadro: acima de `estouro` desce já; média acima de `lento` desce; até `folga` pode subir
var PASSE_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
function criarMotor(canvas) {
  var renderer = new T3.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
  if (!renderer.capabilities.isWebGL2) { renderer.dispose(); throw new Error('webgl2'); }
  renderer.physicallyCorrectLights = true; renderer.outputEncoding = T3.LinearEncoding; renderer.toneMapping = T3.NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T3.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.setClearColor(0x000000, 1); renderer.info.autoReset = false;
  MAX_ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  var gl = renderer.getContext();
  function rtOK(o) { var rt = new T3.WebGLRenderTarget(8, 8, o), ok; renderer.setRenderTarget(rt); renderer.clear(); ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; renderer.setRenderTarget(null); rt.dispose(); return ok; }
  var hdr = T3.HalfFloatType, msaaMax = 4;
  if (!rtOK({ type: hdr, samples: 4 })) { msaaMax = 0; if (!rtOK({ type: hdr })) hdr = T3.UnsignedByteType; }

  var cena = new T3.Scene(), camera = new T3.PerspectiveCamera(70, 1, 0.06, 900);
  camera.layers.enable(1); camera.layers.enable(2); camera.rotation.order = 'YXZ';
  var ceu = criarCeu(); cena.add(ceu.malha);
  var cenaCeu = new T3.Scene(), ceuEnv = new T3.Mesh(ceu.malha.geometry, ceu.malha.material); ceuEnv.frustumCulled = false; cenaCeu.add(ceuEnv);
  var sol = new T3.DirectionalLight(0xffffff, 8); sol.castShadow = true; sol.shadow.bias = -0.0005; sol.shadow.normalBias = 0.028; cena.add(sol); cena.add(sol.target);
  cena.fog = new T3.FogExp2(0x9fbbe0, 0.0021);
  var pmrem = new T3.PMREMGenerator(renderer), envs = { dia: null, noite: null };

  /* ---------- alvos de render ---------- */
  function mk(o) { return new T3.WebGLRenderTarget(4, 4, o); }
  var cenaRT = null, gRT = mk({ minFilter: T3.NearestFilter, magFilter: T3.NearestFilter });
  gRT.depthTexture = new T3.DepthTexture(4, 4); gRT.depthTexture.minFilter = gRT.depthTexture.magFilter = T3.NearestFilter;
  var aoRT = mk({ minFilter: T3.LinearFilter, magFilter: T3.LinearFilter, depthBuffer: false }), aoRT2 = mk({ minFilter: T3.LinearFilter, magFilter: T3.LinearFilter, depthBuffer: false });
  var corRT = mk({ type: hdr, depthBuffer: false }), ldrRT = mk({ depthBuffer: false }), accA = mk({ type: hdr, depthBuffer: false }), accB = mk({ type: hdr, depthBuffer: false });
  var reflRT = mk({ type: hdr, generateMipmaps: true, minFilter: T3.LinearMipmapLinearFilter, magFilter: T3.LinearFilter });
  var bDes = [], bSob = [], NB = 5, i;
  for (i = 0; i < NB; i++) { bDes.push(mk({ type: hdr, depthBuffer: false })); if (i < NB - 1) bSob.push(mk({ type: hdr, depthBuffer: false })); }
  var texVazia = new T3.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, T3.RGBAFormat); texVazia.needsUpdate = true;
  var espRT = mk({ type: hdr, minFilter: T3.LinearFilter, magFilter: T3.LinearFilter });
  UNI.uReflTex.value = reflRT.texture; UNI.uEspTex.value = espRT.texture;

  /* ---------- passes de tela cheia ---------- */
  var quadCena = new T3.Scene(), quadCam = new T3.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T3.Mesh(new T3.PlaneGeometry(2, 2), null);
  quad.frustumCulled = false; quadCena.add(quad);
  function SM(fs, u) { return new T3.ShaderMaterial({ vertexShader: PASSE_VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false }); }
  function passe(mat, rt) { quad.material = mat; renderer.setRenderTarget(rt); renderer.render(quadCena, quadCam); }
  var nucleo = (function () {
    var k = [], r = rng(5), v, j, s;
    for (j = 0; j < 16; j++) { do { v = new T3.Vector3(r() * 2 - 1, r() * 2 - 1, r()); } while (v.lengthSq() > 1 || v.z < 0.1); v.normalize(); s = j / 16; k.push(v.multiplyScalar((0.1 + 0.9 * s * s) * (0.4 + 0.6 * r()))); }
    return k;
  })();
  var aoMat = SM([
    'uniform sampler2D tDepth; uniform sampler2D tNormal; uniform mat4 uProj; uniform mat4 uProjInv; uniform vec3 uKernel[16]; uniform float uRadius; uniform float uSeed; varying vec2 vUv;',
    'vec3 vpos( vec2 uv ){ float d = texture2D( tDepth, uv ).x; vec4 c = uProjInv * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); return c.xyz / c.w; }',
    'float ign( vec2 p ){ return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }',
    'void main(){',
    '  float d = texture2D( tDepth, vUv ).x; if ( d > 0.99999 ) { gl_FragColor = vec4( 1.0 ); return; }',
    '  vec3 P = vpos( vUv ); vec3 N = normalize( texture2D( tNormal, vUv ).xyz * 2.0 - 1.0 );',
    '  float a = ign( gl_FragCoord.xy + uSeed * vec2( 31.7, 17.3 ) ) * 6.2831853; vec3 rv = vec3( cos( a ), sin( a ), 0.0 );',
    '  vec3 Tn = normalize( rv - N * dot( rv, N ) ); vec3 Bn = cross( N, Tn ); mat3 TBN = mat3( Tn, Bn, N );',
    '  float rad = min( uRadius, - P.z * 0.35 ); float occ = 0.0;',
    '  for ( int i = 0; i < 16; i ++ ) {',
    '    vec3 sp = P + TBN * uKernel[ i ] * rad; vec4 o = uProj * vec4( sp, 1.0 ); vec2 suv = o.xy / o.w * 0.5 + 0.5;',
    '    float sz = vpos( suv ).z; float rc = smoothstep( 0.0, 1.0, rad / abs( P.z - sz ) );',
    '    occ += step( sp.z + 0.012 + 0.004 * abs( P.z ), sz ) * rc;',
    '  }',
    '  gl_FragColor = vec4( vec3( 1.0 - occ / 16.0 ), 1.0 );',
    '}'].join('\n'), { tDepth: { value: null }, tNormal: { value: null }, uProj: { value: new T3.Matrix4() }, uProjInv: { value: new T3.Matrix4() }, uKernel: { value: nucleo }, uRadius: { value: 0.34 }, uSeed: { value: 0 } });
  var blurMat = SM([
    'uniform sampler2D tAO; uniform sampler2D tDepth; uniform vec2 uTexel; uniform float uNear; uniform float uFar; varying vec2 vUv;',
    'float lin( float d ){ return uNear * uFar / ( uFar - d * ( uFar - uNear ) ); }',
    'void main(){ float dc = lin( texture2D( tDepth, vUv ).x ); float s = 0.0; float w = 0.0;',
    '  for ( int x = -2; x < 2; x ++ ) for ( int y = -2; y < 2; y ++ ) { vec2 o = ( vec2( float( x ), float( y ) ) + 0.5 ) * uTexel; float a = texture2D( tAO, vUv + o ).x;',
    '    float dd = lin( texture2D( tDepth, vUv + o ).x ); float k = max( 0.0, 1.0 - abs( dd - dc ) / ( 0.03 * dc + 0.015 ) ); s += a * k; w += k; }',
    '  gl_FragColor = vec4( vec3( s / max( w, 1e-4 ) ), 1.0 ); }'].join('\n'), { tAO: { value: null }, tDepth: { value: null }, uTexel: { value: new T3.Vector2() }, uNear: { value: 0.06 }, uFar: { value: 900 } });
  var compMat = SM([
    'uniform sampler2D tColor; uniform sampler2D tAO; uniform float uAO; varying vec2 vUv;',
    'void main(){ vec3 c = texture2D( tColor, vUv ).rgb; float ao = pow( texture2D( tAO, vUv ).x, 1.4 ); float l = max( c.r, max( c.g, c.b ) );',
    '  float k = mix( 1.0, ao, uAO ); k = mix( k, 1.0, smoothstep( 4.0, 14.0, l ) ); gl_FragColor = vec4( min( c * k, vec3( 200.0 ) ), 1.0 ); }'].join('\n'), { tColor: { value: null }, tAO: { value: null }, uAO: { value: 1 } });
  var claroMat = SM([
    'uniform sampler2D tColor; uniform float uExp; uniform float uLim; varying vec2 vUv;',
    'void main(){ vec3 c = min( texture2D( tColor, vUv ).rgb * uExp, vec3( 40.0 ) ); float l = max( c.r, max( c.g, c.b ) ); gl_FragColor = vec4( c * smoothstep( uLim, uLim + 1.6, l ), 1.0 ); }'].join('\n'), { tColor: { value: null }, uExp: { value: 1 }, uLim: { value: 1.25 } });
  var desceMat = SM([
    'uniform sampler2D tTex; uniform vec2 uH; varying vec2 vUv;',
    'void main(){ vec3 s = texture2D( tTex, vUv ).rgb * 4.0 + texture2D( tTex, vUv + uH ).rgb + texture2D( tTex, vUv - uH ).rgb + texture2D( tTex, vUv + vec2( uH.x, - uH.y ) ).rgb + texture2D( tTex, vUv + vec2( - uH.x, uH.y ) ).rgb; gl_FragColor = vec4( s * 0.125, 1.0 ); }'].join('\n'), { tTex: { value: null }, uH: { value: new T3.Vector2() } });
  var sobeMat = SM([
    'uniform sampler2D tTex; uniform sampler2D tSoma; uniform vec2 uH; varying vec2 vUv;',
    'void main(){ vec3 s = texture2D( tTex, vUv + vec2( - uH.x * 2.0, 0.0 ) ).rgb + texture2D( tTex, vUv + vec2( uH.x * 2.0, 0.0 ) ).rgb + texture2D( tTex, vUv + vec2( 0.0, uH.y * 2.0 ) ).rgb + texture2D( tTex, vUv + vec2( 0.0, - uH.y * 2.0 ) ).rgb;',
    '  s += ( texture2D( tTex, vUv + uH ).rgb + texture2D( tTex, vUv - uH ).rgb + texture2D( tTex, vUv + vec2( uH.x, - uH.y ) ).rgb + texture2D( tTex, vUv + vec2( - uH.x, uH.y ) ).rgb ) * 2.0;',
    '  gl_FragColor = vec4( s / 12.0 + texture2D( tSoma, vUv ).rgb, 1.0 ); }'].join('\n'), { tTex: { value: null }, tSoma: { value: null }, uH: { value: new T3.Vector2() } });
  var finalMat = SM([
    'uniform sampler2D tColor; uniform sampler2D tBloom; uniform float uExp; uniform float uBloom; uniform float uVig; uniform float uSeed; varying vec2 vUv;',
    'vec3 fit( vec3 v ){ vec3 a = v * ( v + 0.0245786 ) - 0.000090537; vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081; return a / b; }',
    'vec3 aces( vec3 c ){ const mat3 mi = mat3( vec3( 0.59719, 0.07600, 0.02840 ), vec3( 0.35458, 0.90834, 0.13383 ), vec3( 0.04823, 0.01566, 0.83777 ) );',
    '  const mat3 mo = mat3( vec3( 1.60475, - 0.10208, - 0.00327 ), vec3( - 0.53108, 1.10813, - 0.07276 ), vec3( - 0.07367, - 0.00605, 1.07602 ) );',
    '  c *= 1.0 / 0.6; c = mi * c; c = fit( c ); c = mo * c; return clamp( c, 0.0, 1.0 ); }',
    'vec3 srgb( vec3 c ){ return mix( c * 12.92, 1.055 * pow( max( c, vec3( 0.0 ) ), vec3( 1.0 / 2.4 ) ) - 0.055, step( vec3( 0.0031308 ), c ) ); }',
    'float ign( vec2 p ){ return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }',
    'void main(){ vec3 c = max( texture2D( tColor, vUv ).rgb, vec3( 0.0 ) ) * uExp + texture2D( tBloom, vUv ).rgb * uBloom;',
    '  c = srgb( aces( c ) ); vec2 q = vUv - 0.5; c *= 1.0 - uVig * dot( q, q ); c += ( ign( gl_FragCoord.xy + uSeed ) - 0.5 ) / 255.0 * step( 0.5, uSeed );',
    '  gl_FragColor = vec4( c, 1.0 ); }'].join('\n'), { tColor: { value: null }, tBloom: { value: null }, uExp: { value: 1 }, uBloom: { value: 0.3 }, uVig: { value: 0.26 }, uSeed: { value: 0 } });
  var accMat = SM('uniform sampler2D tPrev; uniform sampler2D tNew; uniform float uW; varying vec2 vUv; void main(){ gl_FragColor = mix( texture2D( tPrev, vUv ), texture2D( tNew, vUv ), uW ); }', { tPrev: { value: null }, tNew: { value: null }, uW: { value: 1 } });
  var blitMat = SM([
    'uniform sampler2D tTex; uniform float uSeed; varying vec2 vUv;',
    'float ign( vec2 p ){ return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }',
    'void main(){ vec3 c = texture2D( tTex, vUv ).rgb; c += ( ign( gl_FragCoord.xy + uSeed ) - 0.5 ) / 255.0; gl_FragColor = vec4( c, 1.0 ); }'].join('\n'), { tTex: { value: null }, uSeed: { value: 0 } });
  var normalMat = new T3.MeshNormalMaterial();

  /* ---------- estado ---------- */
  var E = { renderer: renderer, cena: cena, camera: camera, sol: sol, casa: null, entorno: null, noite: false, exposicao: 1, exposicaoAlvo: 1, sujo: true, sombraSuja: true, amostra: 0, quadros: 0,
    nivel: 'baixa', grau: 2, pedido: 'auto', teto: 5, forcar: false, custo: 0, aoQuadro: null, aoProgresso: null, aoNivel: null, planoRefl: 0, reflLigado: true, aguaVista: false, emaMs: 30, contexto: true };
  var Q = DEGRAUS[2], cssW = 2, cssH = 2, iw = 2, ih = 2, parAlocado = false, tremido = false, seq = 0, ultimoSujo = 0, semente = 0, raf = 0, ativo = false, tAnt = 0, tRender = 0, msaaAtual = -1;
  var rapidos = 0, tTroca = 0, bloqueio = [], refinoLeve = 0, cerca = null, tEnvio = 0, tipoEnvio = '', proximo = 0;
  var solBase = new T3.Vector3(), solDir = new T3.Vector3(SOL.x, SOL.z, -SOL.y), eixoA = new T3.Vector3(), eixoB = new T3.Vector3();
  eixoA.crossVectors(solDir, new T3.Vector3(0, 1, 0)).normalize(); eixoB.crossVectors(solDir, eixoA).normalize();

  /* a tela (canvas) tem o tamanho do que se desenha; o CSS a estica até o contêiner (aparelho fraco desenha menos pontos) */
  function alocar(parado) {
    var pix = parado ? Q.par : Q.pix, k = Math.min(Math.min(window.devicePixelRatio || 1, 2), Math.sqrt(pix / (cssW * cssH))), w = Math.max(2, Math.round(cssW * k)), h = Math.max(2, Math.round(cssH * k)), m = Math.min(Q.msaa, msaaMax), j;
    parAlocado = !!parado;
    if (!cenaRT || msaaAtual !== m) { if (cenaRT) cenaRT.dispose(); cenaRT = new T3.WebGLRenderTarget(w, h, { type: hdr, samples: m }); msaaAtual = m; }
    else if (w === iw && h === ih) return;
    iw = w; ih = h;
    renderer.setPixelRatio(1); renderer.setSize(iw, ih, false);
    [cenaRT, corRT, ldrRT, accA, accB].forEach(function (rt) { rt.setSize(iw, ih); });
    var aw = Math.max(2, Math.round(iw * (Q.ao || 0.5))), ah = Math.max(2, Math.round(ih * (Q.ao || 0.5)));
    if (!Q.ao) { aw = ah = 2; }
    [gRT, aoRT, aoRT2].forEach(function (rt) { rt.setSize(aw, ah); });
    blurMat.uniforms.uTexel.value.set(1 / aw, 1 / ah);
    if (Q.refl) { reflRT.setSize(Math.max(2, iw >> 1), Math.max(2, ih >> 1)); espRT.setSize(Math.max(2, Math.round(iw * 0.6)), Math.max(2, Math.round(ih * 0.6))); } else { reflRT.setSize(2, 2); espRT.setSize(2, 2); }
    w = iw; h = ih;
    for (j = 0; j < NB; j++) { w = Q.bloom ? Math.max(2, w >> 1) : 2; h = Q.bloom ? Math.max(2, h >> 1) : 2; bDes[j].setSize(w, h); if (j < NB - 1) bSob[j].setSize(w, h); }
  }
  function ajustarFov() {
    var a = camera.aspect, g = 180 / Math.PI;
    camera.fov = Math.min(92, Math.max(62, 2 * Math.atan(0.92 / a) * g)); camera.updateProjectionMatrix();
  }
  E.tamanho = function (w, h) {
    if (Math.abs(w - cssW) < 1 && Math.abs(h - cssH) < 1 && cenaRT) return;
    cssW = Math.max(2, w); cssH = Math.max(2, h);
    camera.aspect = cssW / cssH; ajustarFov(); iw = ih = 0; alocar(false); E.sujo = true;
  };
  function aplicarGrau(g) {
    E.grau = g; Q = DEGRAUS[g]; E.nivel = NOME_GRAU[g];
    if (sol.shadow.mapSize.x !== Q.sombra) { sol.shadow.mapSize.set(Q.sombra, Q.sombra); if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; } E.sombraSuja = true; }
    iw = ih = 0; alocar(false); rapidos = 0; refinoLeve = 0; tTroca = agoraMs(); E.emaMs = 30; E.sujo = true;
    if (E.entorno) E.entorno.detalhe(g > 0);                              // no degrau de emergência as árvores somem (são um terço do custo)
    if (E.aoNivel) E.aoNivel(E.pedido, E.nivel, g < 3);
  }
  /* 'auto' | 'baixa' | 'media' | 'alta'. Escolha manual vai direto ao degrau pedido, mas o orçamento continua valendo (a não ser em teste, com forcar) */
  E.qualidade = function (pedido, forcar) {
    E.pedido = pedido; E.teto = TETO_NIVEL[pedido] === undefined ? 5 : TETO_NIVEL[pedido]; E.forcar = !!forcar; bloqueio = [];
    if (E.forcar && cerca) { gl.deleteSync(cerca); cerca = null; }
    aplicarGrau(pedido === 'auto' && !forcar ? Math.min(E.grau, E.teto) : E.teto);
  };

  /* ---------- céu, sol e ambiente (dia / noite) ---------- */
  function ambiente(noite) {
    var ch = noite ? 'noite' : 'dia';
    if (!envs[ch]) { ceu.u.uNoite.value = noite ? 1 : 0; ceu.u.uDisco.value = 0; envs[ch] = pmrem.fromScene(cenaCeu, 0, 0.1, 100); ceu.u.uDisco.value = 1; }
    return envs[ch].texture;
  }
  E.definirNoite = function (noite) {
    E.noite = !!noite; cena.environment = ambiente(E.noite); ceu.u.uNoite.value = E.noite ? 1 : 0;
    if (E.noite) { sol.color.setRGB(0.55, 0.68, 1.0); sol.intensity = 0.1; cena.fog.color.setRGB(0.02, 0.025, 0.045); UNI.uPlCeu.value.set(0.03, 0.04, 0.075); UNI.uPlLamp.value.set(1.0, 0.78, 0.55, 5.2); UNI.uAguaLuz.value.set(0.3, 1.0, 1.45); UNI.uPlK.value.w = 1; }
    else { sol.color.setRGB(1.0, 0.93, 0.82); sol.intensity = 8.5; cena.fog.color.setRGB(0.6, 0.76, 0.95); UNI.uPlCeu.value.set(3.85, 3.72, 3.45); UNI.uPlLamp.value.set(1.0, 0.78, 0.55, 0); UNI.uAguaLuz.value.set(1.5, 1.5, 1.45); UNI.uPlK.value.w = 1.9; }   // w: à sombra, fora, chega também a luz rebatida do entorno ensolarado
    if (E.entorno) E.entorno.noite(E.noite);
    if (E.casa) E.casa.grupo.children.forEach(function (m) { if (m.userData.chave === 'luzTeto' || m.userData.chave === 'luzFora') m.material = E.noite ? MAT.luzOn : MAT.luzOff; });
    lampadas(); E.sujo = true; E.sombraSuja = true;
  };
  function lampadas() {                                                // quais luminárias valem agora (de noite, todas; de dia, só as dos cômodos sem janela)
    var n = 0, L = E.casa ? E.casa.lampadas : [];
    L.forEach(function (l) {
      if (n >= N_LAMP || !(E.noite || l.sempre)) return;
      var fora = l.tipo !== 'plafon', z0 = l.andar * ALT.andar;
      UNI.uPlPos.value[n].set(l.x, l.z, -l.y, l.alc);
      UNI.uPlCor.value[n].set(l.cor[0] * l.pot, l.cor[1] * l.pot, l.cor[2] * l.pot, l.k);
      UNI.uPlAlt.value[n].set(z0 - (l.andar ? 0.16 : 0.5), z0 + (fora ? 4.5 : ALT.andar - 0.075), l.alc);
      n++;
    });
    UNI.uPlN.value = n;
  }
  function enquadrarSol() {                                            // câmera de sombra do sol justa na casa
    var c = E.casa.caixa, zt = E.casa.altura + 0.6, cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2, D = 46, cam = sol.shadow.camera, v = new T3.Vector3(), mn = new T3.Vector3(1e9, 1e9, 1e9), mx = new T3.Vector3(-1e9, -1e9, -1e9), j;
    sol.target.position.set(cx, zt / 2, -cy); sol.target.updateMatrixWorld();
    solBase.copy(sol.target.position).addScaledVector(solDir, D); sol.position.copy(solBase); sol.updateMatrixWorld();
    cam.position.copy(sol.position); cam.lookAt(sol.target.position); cam.updateMatrixWorld();
    for (j = 0; j < 8; j++) { v.set(j & 1 ? c.x1 + 0.6 : c.x0 - 0.6, j & 2 ? zt : -0.6, -(j & 4 ? c.y1 + 0.6 : c.y0 - 0.6)).applyMatrix4(cam.matrixWorldInverse); mn.min(v); mx.max(v); }
    cam.left = mn.x; cam.right = mx.x; cam.bottom = mn.y; cam.top = mx.y; cam.near = Math.max(0.5, -mx.z - 1); cam.far = -mn.z + 1; cam.updateProjectionMatrix();
  }
  E.definirCasa = function (casa, texCampo, texVis) {
    E.casa = casa; cena.add(casa.grupo);
    UNI.uPlCampo.value = texCampo; UNI.uPlVis.value = texVis; UNI.uPlOrg.value.fromArray(casa.campo.org);
    var e = casa.esc;
    if (e) {
      var k = e.h / (e.len2 / e.n2), a0 = (e.n1 + e.nw) * e.h - 0.14;
      var c1 = e.P(0, 0.012, -0.02), c2 = e.P(0, e.W2 + 0.02, e.len2 + 0.02);     // a face da parede virada para a sala fica de fora
      UNI.uPlEsc.value.set(Math.min(c1[0], c2[0]), Math.min(-c1[1], -c2[1]), Math.max(c1[0], c2[0]), Math.max(-c1[1], -c2[1]));
      UNI.uPlEscP.value.set(-k * e.d2[0], 1, k * e.d2[1], -a0 + k * (e.piv[0] * e.d2[0] + e.piv[1] * e.d2[1]));
    } else UNI.uPlEsc.value.set(1, 1, -1, -1);
    if (casa.piscina) { var r = casa.piscina.r; UNI.uPisc0.value.set(r.x0, casa.piscina.zFundo, -r.y1); UNI.uPisc1.value.set(r.x1, casa.piscina.zAgua, -r.y0); }
    enquadrarSol(); E.definirNoite(E.noite);
  };
  E.retirarCasa = function () {
    if (!E.casa) return;
    cena.remove(E.casa.grupo); E.casa.grupo.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
    if (UNI.uPlCampo.value) UNI.uPlCampo.value.dispose(); if (UNI.uPlVis.value) UNI.uPlVis.value.dispose();
    UNI.uPlCampo.value = null; UNI.uPlVis.value = null; E.casa = null;
  };
  E.definirEntorno = function (ent) { if (E.entorno) { cena.remove(E.entorno.grupo); E.entorno.descartar(); } E.entorno = ent; if (ent) { ent.grupo.traverse(function (o) { o.layers.set(2); }); cena.add(ent.grupo); ent.noite(E.noite); ent.detalhe(E.grau > 0); } };

  /* ---------- reflexo planar: câmera espelhada num plano (piso, água ou espelho de parede), com corte oblíquo ---------- */
  var vcam = new T3.PerspectiveCamera(), _p = new T3.Vector3(), _l = new T3.Vector3(), _u = new T3.Vector3(), _n = new T3.Vector3(), _o = new T3.Vector3(), _rot = new T3.Matrix4(), _pl = new T3.Plane(), _cp = new T3.Vector4(), _q = new T3.Vector4();
  var _bias = new T3.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  vcam.layers.enable(1); vcam.layers.enable(2);
  function espelhar(rt, ox, oy, oz, nx, ny, nz, matriz) {                // plano que passa por (ox,oy,oz) com normal (nx,ny,nz), em coordenadas do three.js
    var d, e;
    _n.set(nx, ny, nz); _o.set(ox, oy, oz);
    _p.setFromMatrixPosition(camera.matrixWorld); _rot.extractRotation(camera.matrixWorld);
    _l.set(0, 0, -1).applyMatrix4(_rot).add(_p); _u.set(0, 1, 0).applyMatrix4(_rot);
    d = _p.clone().sub(_o).dot(_n); vcam.position.copy(_p).addScaledVector(_n, -2 * d);
    d = _l.clone().sub(_o).dot(_n); _l.addScaledVector(_n, -2 * d);
    _u.addScaledVector(_n, -2 * _u.dot(_n)); vcam.up.copy(_u); vcam.lookAt(_l);
    vcam.near = camera.near; vcam.far = camera.far; vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(camera.projectionMatrix); vcam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    matriz.copy(_bias).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    _pl.setFromNormalAndCoplanarPoint(_n, _o); _pl.applyMatrix4(vcam.matrixWorldInverse);
    _cp.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
    e = vcam.projectionMatrix.elements;
    _q.x = (Math.sign(_cp.x) + e[8]) / e[0]; _q.y = (Math.sign(_cp.y) + e[9]) / e[5]; _q.z = -1; _q.w = (1 + e[10]) / e[14];
    _cp.multiplyScalar(2 / _cp.dot(_q));
    e[2] = _cp.x; e[6] = _cp.y; e[10] = _cp.z + 1 - 0.003; e[14] = _cp.w;
    var k = UNI.uReflK.value.x, ke = UNI.uEspK.value; UNI.uReflK.value.x = 0; UNI.uEspK.value = 0; UNI.uReflTex.value = texVazia; UNI.uEspTex.value = texVazia;   // não se pode ler a textura em que se está desenhando
    renderer.setRenderTarget(rt); renderer.render(cena, vcam);
    UNI.uReflK.value.x = k; UNI.uEspK.value = ke; UNI.uReflTex.value = reflRT.texture; UNI.uEspTex.value = espRT.texture;
  }
  function renderReflexo(h) { espelhar(reflRT, 0, h, 0, 0, 1, 0, UNI.uReflMat.value); }
  /* há um espelho de parede à vista, de frente e perto? (só um por quadro: o mais próximo) */
  var frE = new T3.Frustum(), mtE = new T3.Matrix4(), cxE = new T3.Box3();
  function espelhoVisto() {
    var L = E.casa ? E.casa.espelhos : null, best = null, bd = 7.5, j, m, d, cp = camera.position;
    if (!L || !L.length) return null;
    mtE.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frE.setFromProjectionMatrix(mtE);
    for (j = 0; j < L.length; j++) {
      m = L[j]; d = (cp.x - m.x) * m.nx + (-cp.z - m.y) * m.ny;
      if (d < 0.05 || d > bd || Math.abs(cp.y - m.z) > 2.2) continue;
      cxE.min.set(m.x - m.larg / 2 - 0.02, m.z - m.alt / 2, -m.y - m.larg / 2 - 0.02); cxE.max.set(m.x + m.larg / 2 + 0.02, m.z + m.alt / 2, -m.y + m.larg / 2 + 0.02);
      if (frE.intersectsBox(cxE)) { best = m; bd = d; }
    }
    return best;
  }

  /* um quadro. s = número da amostra (0 = sem tremor); parado = acumula; cheio = com tudo (oclusão, reflexo, sol com tamanho) */
  function renderizar(s, parado, animado, cheio) {
    renderer.info.reset();
    var js = animado && s > 0 ? 1 + (s % 16) : s, comAO = Q.ao > 0 && (cheio || Q.aoMov), comRefl = E.reflLigado && Q.refl && (cheio || Q.reflMov), j, u, cor, de;
    if (s > 0) camera.setViewOffset(iw, ih, halton(js, 2) - 0.5, halton(js, 3) - 0.5, iw, ih); else if (camera.view) camera.clearViewOffset();
    if (s > 0 && cheio && !animado) {                                   // sol com tamanho: sombra nítida perto de quem a lança, suave longe
      var a = halton(s, 5) * 6.2832, r = Math.sqrt(halton(s, 7)) * 0.62;
      sol.position.copy(solBase).addScaledVector(eixoA, Math.cos(a) * r).addScaledVector(eixoB, Math.sin(a) * r); sol.updateMatrixWorld();
      renderer.shadowMap.needsUpdate = true; tremido = true;
    } else {
      if (tremido) { sol.position.copy(solBase); sol.updateMatrixWorld(); }
      if (tremido || E.sombraSuja) renderer.shadowMap.needsUpdate = true;
      tremido = false; E.sombraSuja = false;
    }
    var esp = Q.refl && (cheio || Q.reflMov) ? espelhoVisto() : null;
    UNI.uEspK.value = esp ? 1 : 0;
    if (esp) espelhar(espRT, esp.x, esp.z, -esp.y, esp.nx, 0, -esp.ny, UNI.uEspMat.value);
    UNI.uReflK.value.set(comRefl ? 1 : 0, E.planoRefl);
    if (comRefl) renderReflexo(E.planoRefl);
    renderer.setRenderTarget(cenaRT); renderer.render(cena, camera);
    cor = cenaRT.texture;
    if (comAO) {
      var fg = cena.fog; cena.overrideMaterial = normalMat; cena.fog = null; camera.layers.set(0);
      renderer.setRenderTarget(gRT); renderer.render(cena, camera);
      cena.overrideMaterial = null; cena.fog = fg; camera.layers.enable(1); camera.layers.enable(2);
      u = aoMat.uniforms; u.tDepth.value = gRT.depthTexture; u.tNormal.value = gRT.texture; u.uProj.value.copy(camera.projectionMatrix); u.uProjInv.value.copy(camera.projectionMatrixInverse); u.uSeed.value = s;
      passe(aoMat, aoRT);
      blurMat.uniforms.tAO.value = aoRT.texture; blurMat.uniforms.tDepth.value = gRT.depthTexture; blurMat.uniforms.uNear.value = camera.near; blurMat.uniforms.uFar.value = camera.far;
      passe(blurMat, aoRT2);
      compMat.uniforms.tColor.value = cenaRT.texture; compMat.uniforms.tAO.value = aoRT2.texture; compMat.uniforms.uAO.value = 1;
      passe(compMat, corRT); cor = corRT.texture;
    }
    u = finalMat.uniforms; u.tColor.value = cor; u.uExp.value = E.exposicao;
    if (Q.bloom) {                                                      // bloom: só o que passa do branco, espalhado em 5 oitavas
      claroMat.uniforms.tColor.value = cor; claroMat.uniforms.uExp.value = E.exposicao; passe(claroMat, bDes[0]);
      for (j = 1; j < NB; j++) { desceMat.uniforms.tTex.value = bDes[j - 1].texture; desceMat.uniforms.uH.value.set(0.5 / bDes[j - 1].width, 0.5 / bDes[j - 1].height); passe(desceMat, bDes[j]); }
      de = bDes[NB - 1];
      for (j = NB - 2; j >= 0; j--) { sobeMat.uniforms.tTex.value = de.texture; sobeMat.uniforms.tSoma.value = bDes[j].texture; sobeMat.uniforms.uH.value.set(0.5 / de.width, 0.5 / de.height); passe(sobeMat, bSob[j]); de = bSob[j]; }
      u.tBloom.value = bSob[0].texture; u.uBloom.value = E.noite ? 0.34 : 0.2;
    } else { u.tBloom.value = texVazia; u.uBloom.value = 0; }
    semente = (semente + 7.31) % 64;
    if (!parado) { u.uSeed.value = semente + 1; passe(finalMat, null); }
    else {
      u.uSeed.value = 0; passe(finalMat, ldrRT);
      accMat.uniforms.tPrev.value = accA.texture; accMat.uniforms.tNew.value = ldrRT.texture; accMat.uniforms.uW.value = animado ? Math.max(1 / (s + 1), 0.16) : 1 / (s + 1);
      passe(accMat, accB); var t = accA; accA = accB; accB = t;
      blitMat.uniforms.tTex.value = accA.texture; blitMat.uniforms.uSeed.value = semente; passe(blitMat, null);
    }
    if (camera.view) camera.clearViewOffset();
    E.quadros++; tRender = agoraMs();
  }

  /* ---------- orçamento de quadro ----------
     Só um quadro "em voo" por vez: depois de mandar um quadro, espera a placa terminar (cerca de sincronismo, sem travar a página)
     antes de mandar o próximo. O tempo medido decide se desce ou sobe de degrau. */
  function emVoo() {
    if (!cerca) return false;
    var st = gl.clientWaitSync(cerca, 0, 0), agora = agoraMs();
    if (st === gl.TIMEOUT_EXPIRED && agora - tEnvio < 9000) return true;
    gl.deleteSync(cerca); cerca = null;
    E.custo = agora - tEnvio; medir(E.custo, tipoEnvio, agora);
    proximo = agora + (E.custo > 45 ? Math.min(E.custo * 0.25, 60) : 0);   // quadro caro: deixa a página respirar antes do próximo
    return false;
  }
  function descer(n, agora) { var g = Math.max(0, E.grau - n); if (g === E.grau) return; bloqueio[E.grau] = agora + 25000; aplicarGrau(g); }
  function medir(custo, tipo, agora) {
    E.emaMs = E.emaMs * 0.7 + custo * 0.3;
    if (E.forcar) return;
    if (tipo === 'cheio') { if (custo > 170) refinoLeve = agora + 30000; return; }   // refino completo caro demais: fica só no acúmulo
    if (custo > ORCA.estouro) descer(custo > 450 ? 3 : custo > 220 ? 2 : 1, agora);
    else if (E.emaMs > ORCA.lento) descer(1, agora);
    else if (custo <= ORCA.folga) { rapidos++; if (rapidos >= 8 && agora - tTroca > 600 && E.grau < E.teto && !((bloqueio[E.grau + 1] || 0) > agora)) aplicarGrau(E.grau + 1); }
    else rapidos = Math.max(0, rapidos - 2);
  }
  function quadro(agora) {
    raf = ativo ? requestAnimationFrame(quadro) : 0;
    if (!ativo || !E.casa || cssW < 4 || !E.contexto) return;
    var dt = Math.min(100, agora - tAnt), desenhou = '', anim, cheio; tAnt = agora;
    if (E.aoQuadro) E.aoQuadro(dt / 1000, agora);
    var dex = E.exposicaoAlvo - E.exposicao;
    if (Math.abs(dex) > E.exposicao * 0.012) { E.exposicao += dex * (1 - Math.exp(-dt / 420)); E.sujo = true; } else if (dex !== 0) { E.exposicao = E.exposicaoAlvo; }
    if (!E.forcar) { if (emVoo()) return; if (agoraMs() < proximo) return; }
    cheio = Q.cheio && !(refinoLeve > agoraMs()); anim = E.aguaVista && cheio;
    if (E.sujo || anim) { UNI.uTempo.value += Math.min(0.25, (agoraMs() - tRender) / 1000); ceu.u.uTempo.value = UNI.uTempo.value; }
    if (E.sujo) {
      E.sujo = false; seq++; ultimoSujo = agora;
      if (parAlocado && seq >= 3) alocar(false);
      renderizar(0, false, false, false); E.amostra = 0; desenhou = 'mov';
      if (E.aoProgresso) E.aoProgresso(0);
    } else {
      seq = 0;
      if (cheio && !parAlocado && Q.par !== Q.pix) { if (agora - ultimoSujo > 170) { alocar(true); renderizar(0, true, anim, true); E.amostra = 1; desenhou = 'cheio'; } }
      else if (anim) { if (agora - ultimoSujo > 60) { renderizar(E.amostra, true, true, true); E.amostra = Math.min(E.amostra + 1, 100000); desenhou = 'cheio'; if (E.aoProgresso) E.aoProgresso(1); } }
      else if (E.amostra < Q.amostras && agora - ultimoSujo > 60) { renderizar(E.amostra, true, false, cheio); E.amostra++; desenhou = cheio ? 'cheio' : 'mov'; if (E.aoProgresso) E.aoProgresso(E.amostra / Q.amostras); }
    }
    if (desenhou && !E.forcar) { cerca = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); tEnvio = agoraMs(); tipoEnvio = desenhou; }
  }
  E.iniciar = function () { if (ativo) return; ativo = true; tAnt = agoraMs(); E.sujo = true; raf = requestAnimationFrame(quadro); };
  E.parar = function () { ativo = false; if (raf) cancelAnimationFrame(raf); raf = 0; };     // para na hora: nenhum quadro novo é mandado
  E.ativo = function () { return ativo; };
  E.sujar = function (sombra) { E.sujo = true; if (sombra) E.sombraSuja = true; };
  E.tela = function () { return [iw, ih]; };
  E.pronto = function () { return !E.sujo && !cerca && E.amostra >= Q.amostras && (parAlocado || !Q.cheio || Q.par === Q.pix || refinoLeve > agoraMs()); };
  /* aquecimento em fatias, com a tela de espera na frente: sobe as texturas e compila cada material num passo separado,
     esperando a placa terminar entre um e outro; no fim mede um quadro em cada degrau e começa no mais alto que couber no orçamento */
  function* esperarPlaca() {
    var f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 = agoraMs(); gl.flush();
    if (!f) return 0;
    yield 'espera';
    while (gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED && agoraMs() - t0 < 6000) yield 'espera';
    gl.deleteSync(f); return agoraMs() - t0;
  }
  E.aquecer = function* (prog) {
    var todos = cena.children, lista = [], j, mats = [aoMat, blurMat, compMat, claroMat, desceMat, sobeMat, finalMat, accMat, blitMat], mini = mk({}), n, vistos = [], c;
    ambiente(E.noite); yield* esperarPlaca();
    if (E.casa) E.casa.grupo.children.forEach(function (m) { lista.push(m); });
    if (E.entorno) E.entorno.grupo.children.forEach(function (m) { lista.push(m); });
    lista.push(ceu.malha); n = lista.length + mats.length + 4;
    try {
      for (j = 0; j < lista.length; j++) {                               // cada malha desenhada sozinha num alvo minúsculo: sobe geometria e texturas e compila o material dela
        var o = lista[j], fc = o.frustumCulled, mt = o.material;
        ['map', 'roughnessMap', 'normalMap', 'emissiveMap'].forEach(function (k) { var tx = mt && mt[k]; if (tx && vistos.indexOf(tx) < 0) { vistos.push(tx); try { renderer.initTexture(tx); } catch (e) { /* sobe no primeiro uso */ } } });
        cena.children = [sol, sol.target, o]; o.frustumCulled = false;
        try { renderer.setRenderTarget(mini); renderer.render(cena, camera); } catch (e) { /* segue: prepara no primeiro uso */ }
        o.frustumCulled = fc;
        if (prog) prog((j + 1) / n);
        yield* esperarPlaca();
      }
    } finally { cena.children = todos; }
    [UNI.uPlCampo.value, UNI.uPlVis.value, UNI.uOndas.value, UNI.uPast.value].forEach(function (tx) { if (tx) { try { renderer.initTexture(tx); } catch (e) { /* ok */ } } });
    yield* esperarPlaca();
    for (j = 0; j < mats.length; j++) { passe(mats[j], mini); if (prog) prog((lista.length + j + 1) / n); yield* esperarPlaca(); }
    renderer.setRenderTarget(null); mini.dispose();
    renderer.shadowMap.needsUpdate = true; E.sombraSuja = false;        // a sombra do sol, uma vez
    renderizar(0, false, false, false); yield* esperarPlaca();
    if (!E.forcar) {                                                    // calibração: do degrau mais leve para cima, até onde o quadro couber
      var graus = [0, 2, 4, 5], melhor = 0;
      for (j = 0; j < graus.length && graus[j] <= E.teto; j++) {
        aplicarGrau(graus[j]); renderizar(0, false, false, false); yield* esperarPlaca();
        renderizar(0, false, false, false); c = yield* esperarPlaca();
        E.calibre = (E.calibre || '') + graus[j] + ':' + Math.round(c) + ' ';
        if (c > ORCA.folga + 6) break;
        melhor = graus[j];
        if (prog) prog((lista.length + mats.length + j + 1) / n);
      }
      if (E.grau !== melhor) aplicarGrau(melhor);
      proximo = 0; E.emaMs = 30;
    }
    E.sujo = true;
  };
  E.descartar = function () {
    E.parar(); E.retirarCasa(); E.definirEntorno(null);
    if (cerca) { try { gl.deleteSync(cerca); } catch (e) { /* ok */ } cerca = null; }
    [cenaRT, gRT, aoRT, aoRT2, corRT, ldrRT, accA, accB, reflRT, espRT].concat(bDes, bSob).forEach(function (rt) { if (rt) rt.dispose(); });
    if (envs.dia) envs.dia.dispose(); if (envs.noite) envs.noite.dispose(); pmrem.dispose(); texVazia.dispose();
    ceu.malha.geometry.dispose(); ceu.malha.material.dispose(); renderer.dispose();
  };
  return E;
}

/* =====================================================================================================
   7. PASSEIO: quem anda (colisão com paredes e guardas, escada, deck), para onde olha, exposição
   ===================================================================================================== */
function criarPasseio(E, avisar) {
  var P = { x: 0, y: 0, z: 0, zs: 0, h: 0, andar: 0, escada: false, yaw: Math.PI / 2, pitch: 0, vx: 0, vy: 0, auto: null, regiao: null, casa: null };
  var ent = { frente: 0, lado: 0, giro: 0, correr: false, jx: 0, jy: 0, olharX: 0, olharY: 0, teclas: {} };
  P.entrada = ent;
  function segs() { return P.escada ? P.casa.esc.corredor : P.casa.colisao[P.andar] || []; }
  function altDeck(andar, x, y) { var d = P.casa.decks[andar] || [], h = 0, j; for (j = 0; j < d.length; j++) if (noRet(d[j], x, y)) h = Math.max(h, d[j].h); return h; }
  function cruza(ax, ay, bx, by, S) {                                   // o passo de a até b atravessa algum segmento?
    var j, s, dx = bx - ax, dy = by - ay, ex, ey, den, t, u;
    for (j = 0; j < S.length; j++) {
      s = S[j]; ex = s[2] - s[0]; ey = s[3] - s[1]; den = dx * ey - dy * ex; if (den > -1e-12 && den < 1e-12) continue;
      t = ((s[0] - ax) * ey - (s[1] - ay) * ex) / den; u = ((s[0] - ax) * dy - (s[1] - ay) * dx) / den;
      if (t > 0 && t < 1 && u > 0 && u < 1) return true;
    }
    return false;
  }
  function empurrar(p, S) {                                            // tira o círculo de dentro dos segmentos (desliza ao longo da parede)
    var it, j, s, dx, dy, l2, t, cx, cy, d, livre;
    for (it = 0; it < 4; it++) {
      livre = true;
      for (j = 0; j < S.length; j++) {
        s = S[j]; dx = s[2] - s[0]; dy = s[3] - s[1]; l2 = dx * dx + dy * dy; t = l2 > 1e-12 ? clamp(((p[0] - s[0]) * dx + (p[1] - s[1]) * dy) / l2, 0, 1) : 0;
        cx = s[0] + dx * t; cy = s[1] + dy * t; d = hyp(p[0] - cx, p[1] - cy);
        if (d < RAIO - 1e-4) { livre = false; if (d > 1e-6) { p[0] = cx + (p[0] - cx) / d * RAIO; p[1] = cy + (p[1] - cy) / d * RAIO; } else { var l = Math.sqrt(l2) || 1; p[0] = cx - dy / l * RAIO; p[1] = cy + dx / l * RAIO; } }
      }
      if (livre) break;
    }
    return livre;
  }
  function passo(dx, dy) {
    var S = segs(), p = [P.x + dx, P.y + dy], ok, h1;
    ok = empurrar(p, S);
    if (!ok || cruza(P.x, P.y, p[0], p[1], S)) return false;
    if (!P.escada) {
      h1 = altDeck(P.andar, p[0], p[1]);
      if (h1 - P.h > 0.32) return false;                               // degrau alto demais (lateral do deck)
      if (!noRet(P.casa.an[P.andar].caixa, p[0], p[1], 0.3)) return false;      // fora da planta (não deveria acontecer: paredes e guardas fecham tudo)
      P.h = h1;
    }
    P.x = p[0]; P.y = p[1];
    return true;
  }
  function mover(dx, dy) {
    var n = Math.max(1, Math.ceil(hyp(dx, dy) / 0.05)), j, sx = dx / n, sy = dy / n;
    for (j = 0; j < n; j++) { if (!passo(sx, sy)) { if (!passo(sx, 0)) passo(0, sy); } transicao(); }
  }
  function transicao() {                                               // entra e sai da escada andando
    var e = P.casa.esc, zr;
    if (!e) return;
    if (!P.escada) {
      if (e.dentro(P.x, P.y)) { zr = e.altura(P.x, P.y); if (zr !== null && Math.abs(zr - P.andar * ALT.andar) < 0.7) { P.escada = true; P.h = 0; } }
    } else if (!e.dentro(P.x, P.y)) {
      P.escada = false; definirAndar(P.z > ALT.andar / 2 ? 1 : 0); P.z = P.andar * ALT.andar; P.h = altDeck(P.andar, P.x, P.y);
    }
    if (P.escada) { zr = e.altura(P.x, P.y); if (zr !== null) P.z = zr; definirAndar(P.z > ALT.andar * 0.55 ? 1 : 0); }
  }
  function definirAndar(a) { if (a === P.andar) return; P.andar = a; avisar({ tipo: 'andar', andarId: P.casa.an[a].id, nome: P.casa.an[a].nome }); }
  function regiaoAtual() {
    var A = P.casa.an[P.andar], r = P.escada ? null : A.regiaoEm(P.x, P.y), id = r ? r.id : P.escada ? '(escada)' : null;
    if (!id || id === P.regiao) return;                                // no meio de uma porta continua valendo o último cômodo
    P.regiao = id; avisar({ tipo: 'comodo', andarId: A.id, regiaoId: r ? r.id : null, nome: r ? r.nome : 'Escada' });
  }
  /* para onde olhar ao chegar: a linha de visão mais comprida (costuma dar no vão que mostra a vista) */
  P.melhorOlhar = function (andar, x, y) {
    var S = P.casa.luz[andar] || [], best = 0, ba = 0, j, a, d, soma;
    for (j = 0; j < 36; j++) {
      a = j / 36 * Math.PI * 2; soma = 0;
      [-0.14, 0, 0.14].forEach(function (o) { soma += Math.min(14, raioLivre(x, y, Math.cos(a + o), Math.sin(a + o), S, 14)); });
      d = soma / 3; if (d > best) { best = d; ba = a; }
    }
    return ba;
  };
  function livreEm(andar, x, y) {
    var S = P.casa.colisao[andar] || [], j, s;
    if (!P.casa.an[andar].regiaoEm(x, y)) return false;
    for (j = 0; j < S.length; j++) { s = S[j]; if (distSeg(x, y, s[0], s[1], s[2], s[3]) < RAIO + 0.06) return false; }
    return true;
  }
  P.livreEm = livreEm;
  P.colocar = function (andar, x, y, yaw, pitch) {
    P.auto = null; P.escada = false; P.x = x; P.y = y; definirAndar(andar); P.andar = andar; P.h = altDeck(andar, x, y); P.z = andar * ALT.andar; P.zs = P.z + P.h;
    P.yaw = yaw === undefined || yaw === null ? P.melhorOlhar(andar, x, y) : yaw; P.pitch = pitch || 0; P.vx = P.vy = 0;
    if (P.casa.esc && P.casa.esc.dentro(x, y)) transicao();
    regiaoAtual(); E.sujar();
  };
  P.irPara = function (andar, regiaoId) {                              // vai direto a um cômodo ou área
    var A = P.casa.an[andar], r = null, p, q, best = null, bd = -1, x, y, d, S;
    if (!A) return false;
    A.regioes.forEach(function (o) { if (o.id === regiaoId) r = o; });
    if (!r) return false;
    p = r.rotulo;
    if (!p || A.regiaoEm(p[0], p[1]) !== r || !livreEm(andar, p[0], p[1])) {
      S = P.casa.colisao[andar];
      for (x = r.cx.x0 + 0.1; x < r.cx.x1; x += 0.2) for (y = r.cx.y0 + 0.1; y < r.cx.y1; y += 0.2) {
        if (A.regiaoEm(x, y) !== r || altDeck(andar, x, y) > 0) continue;
        d = 9; for (q = 0; q < S.length; q++) d = Math.min(d, distSeg(x, y, S[q][0], S[q][1], S[q][2], S[q][3]));
        if (d > bd) { bd = d; best = [x, y]; }
      }
      p = best || p || [(r.cx.x0 + r.cx.x1) / 2, (r.cx.y0 + r.cx.y1) / 2];
    }
    P.colocar(andar, p[0], p[1]);
    return true;
  };
  P.inicio = function (andar) {                                        // perto da entrada (1º andar) ou do alto da escada (2º)
    var c = P.casa, A = c.an[andar] || c.an[0], v = null, p = null, sn, k;
    andar = c.an[andar] ? andar : 0;
    if (andar > 0 && c.esc && livreEm(andar, c.esc.cima[0], c.esc.cima[1])) { P.colocar(andar, c.esc.cima[0], c.esc.cima[1]); return; }
    A.vaos.forEach(function (o) { if (o.trancada && !v) v = o; });
    if (v) {
      sn = v.ladoP ? 1 : -1;
      var S = c.colisao[andar], bf = -1, f, j, qx, qy;                 // logo depois da porta, onde houver mais folga (o meio do hall)
      for (k = 0.45; k < 0.96; k += 0.1) {
        qx = v.mx + v.nx * sn * k; qy = v.my + v.ny * sn * k; if (!livreEm(andar, qx, qy)) continue;
        f = 9; for (j = 0; j < S.length; j++) f = Math.min(f, distSeg(qx, qy, S[j][0], S[j][1], S[j][2], S[j][3]));
        if (f > bf + 0.01) { bf = f; p = [qx, qy]; }
      }
    }
    if (p) {                                                           // dá uns passos para dentro, na direção em que a casa se abre (a primeira vista não fica colada na porta)
      var ya = P.melhorOlhar(andar, p[0], p[1]), d, q = p;
      for (d = 0.2; d <= 1.21; d += 0.2) { if (!livreEm(andar, p[0] + Math.cos(ya) * d, p[1] + Math.sin(ya) * d)) break; q = [p[0] + Math.cos(ya) * d, p[1] + Math.sin(ya) * d]; }
      P.colocar(andar, q[0], q[1]); return;
    }
    if (!A.regioes.length || !P.irPara(andar, (A.comodos[0] || A.regioes[0]).id)) P.colocar(andar, (A.caixa.x0 + A.caixa.x1) / 2, (A.caixa.y0 + A.caixa.y1) / 2, 0);
  };
  P.valido = function () { return !!(P.casa && (P.escada ? P.casa.esc && P.casa.esc.dentro(P.x, P.y) : livreEm(P.andar, P.x, P.y))); };
  /* subir / descer sozinho pela escada */
  P.trocarAndar = function () {
    var e = P.casa.esc, sobe = P.andar === 0 && !(P.escada && P.z > 1.4), cam, j, d, bd = 1e9, bi = 0;
    if (!e) { if (P.casa.an.length > 1) P.inicio(P.andar ? 0 : 1); return; }
    cam = sobe ? e.caminho.slice() : e.caminho.slice().reverse();
    if (P.escada) { for (j = 0; j < cam.length; j++) { d = hyp(cam[j][0] - P.x, cam[j][1] - P.y); if (d < bd) { bd = d; bi = j; } } cam = cam.slice(Math.min(bi + 1, cam.length - 1)); }
    else if (hyp(cam[0][0] - P.x, cam[0][1] - P.y) > 1.6 || P.andar !== (sobe ? 0 : 1)) P.colocar(sobe ? 0 : 1, cam[0][0], cam[0][1], Math.atan2(cam[1][1] - cam[0][1], cam[1][0] - cam[0][0]));
    P.auto = { cam: cam, i: 0, sobe: sobe };
  };
  function andarSozinho(dt) {
    var a = P.auto, alvo = a.cam[a.i], dx = alvo[0] - P.x, dy = alvo[1] - P.y, d = hyp(dx, dy), v = 1.9 * dt, e = P.casa.esc, ya, dy2, zr;
    if (d <= v) { P.x = alvo[0]; P.y = alvo[1]; a.i++; if (a.i >= a.cam.length) { P.auto = null; } } else { P.x += dx / d * v; P.y += dy / d * v; }
    if (e.dentro(P.x, P.y)) { P.escada = true; P.h = 0; zr = e.altura(P.x, P.y); if (zr !== null) P.z = zr; definirAndar(P.z > ALT.andar * 0.55 ? 1 : 0); }
    else if (P.escada) { P.escada = false; definirAndar(P.z > ALT.andar / 2 ? 1 : 0); P.z = P.andar * ALT.andar; }
    if (d > 0.05) { ya = Math.atan2(dy, dx); dy2 = Math.atan2(Math.sin(ya - P.yaw), Math.cos(ya - P.yaw)); P.yaw += dy2 * Math.min(1, dt * 5); }
    P.pitch += ((a.sobe ? 0.1 : -0.28) * (P.escada ? 1 : 0) - P.pitch) * Math.min(1, dt * 3);
    if (!P.auto) { P.vx = P.vy = 0; if (!P.escada && !livreEm(P.andar, P.x, P.y)) { var p = [P.x, P.y]; empurrar(p, P.casa.colisao[P.andar]); P.x = p[0]; P.y = p[1]; } }
  }
  var ultimo = { x: 1e9, y: 0, z: 0, yaw: 0, pitch: 0 }, tComodo = 0;
  P.quadro = function (dt) {
    if (!P.casa) return;
    var f = ent.frente + ent.jy, l = ent.lado + ent.jx, n = hyp(f, l), vel = ent.correr ? 3.3 : 1.95, ax, ay, k, cam = E.camera, c, s;
    if (ent.giro) ent.olharX -= ent.giro * 1.9 * dt;
    if (ent.olharX || ent.olharY) { P.yaw -= ent.olharX; P.pitch = clamp(P.pitch - ent.olharY, -1.35, 1.35); ent.olharX = ent.olharY = 0; if (P.auto && !P.escada) P.auto = null; }
    if (n > 1) { f /= n; l /= n; }
    if (P.auto) { if (n > 0.3 && !P.escada) P.auto = null; else andarSozinho(dt); }
    if (!P.auto) {
      c = Math.cos(P.yaw); s = Math.sin(P.yaw); ax = (c * f + s * l) * vel; ay = (s * f - c * l) * vel; k = 1 - Math.exp(-dt * 11);
      P.vx += (ax - P.vx) * k; P.vy += (ay - P.vy) * k;
      if (Math.abs(P.vx) + Math.abs(P.vy) > 0.004) mover(P.vx * dt, P.vy * dt); else P.vx = P.vy = 0;
    }
    P.zs += (P.z + P.h - P.zs) * (1 - Math.exp(-dt * 13)); if (Math.abs(P.z + P.h - P.zs) < 0.002) P.zs = P.z + P.h;
    cam.position.set(P.x, P.zs + ALT.olhos, -P.y); cam.rotation.set(P.pitch, P.yaw - Math.PI / 2, 0);
    if (Math.abs(P.x - ultimo.x) + Math.abs(P.y - ultimo.y) + Math.abs(P.zs - ultimo.z) > 1e-5 || Math.abs(P.yaw - ultimo.yaw) + Math.abs(P.pitch - ultimo.pitch) > 1e-6) {
      ultimo.x = P.x; ultimo.y = P.y; ultimo.z = P.zs; ultimo.yaw = P.yaw; ultimo.pitch = P.pitch; cam.updateMatrixWorld(); E.sujar();
      tComodo += dt; if (tComodo > 0.12) { tComodo = 0; regiaoAtual(); }
      ambiente();
    }
  };
  /* exposição, plano do reflexo e água à vista, conforme onde a pessoa está */
  var fr = new T3.Frustum(), mt = new T3.Matrix4(), cxAgua = new T3.Box3();
  function ambiente() {
    var c = P.casa, cam = E.camera, a = P.zs > ALT.andar * 0.55 ? Math.min(1, c.an.length - 1) : 0, cy = Math.cos(P.yaw), sy = Math.sin(P.yaw), v0 = c.campo.amostra(a, P.x, P.y), v1 = c.campo.amostra(a, P.x + cy * 1.5, P.y + sy * 1.5), v2 = c.campo.amostra(a, P.x + cy * 3.2, P.y + sy * 3.2), dia, noi;
    dia = v0.dia * 0.5 + v1.dia * 0.3 + v2.dia * 0.2; noi = v0.noite * 0.5 + v1.noite * 0.3 + v2.noite * 0.2;
    E.exposicaoAlvo = E.noite ? clamp(0.9 * Math.pow(0.34 / Math.max(noi, 0.03), 0.62), 0.6, 3.2) : clamp(0.62 * Math.pow(1 / Math.max(dia, 0.1), 0.62), 0.6, 2.3);
    var reg = c.an[a].regiaoEm(P.x, P.y), noTerraco = c.piscina && c.piscina.andar === a && (!reg || !reg.comodo || P.h > 0);
    E.planoRefl = noTerraco ? c.piscina.zAgua : a * ALT.andar;
    E.reflLigado = noTerraco || !reg || reg.comodo || P.escada;
    E.aguaVista = false;
    if (c.piscina && cam.position.y > c.piscina.zAgua + 0.3) {
      var r = c.piscina.r; cxAgua.min.set(r.x0, c.piscina.zAgua - 0.1, -r.y1); cxAgua.max.set(r.x1, c.piscina.zAgua + 0.05, -r.y0);
      mt.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(mt);
      E.aguaVista = fr.intersectsBox(cxAgua) && cam.position.distanceTo(cxAgua.min) < 30;
    }
  }
  P.ambiente = ambiente;
  P.definirCasa = function (casa) { P.casa = casa; P.regiao = undefined; ultimo.x = 1e9; };
  return P;
}

/* =====================================================================================================
   8. INTERFACE do passeio (tudo dentro do contêiner): controle de andar, botões, lista de cômodos, minimapa
   ===================================================================================================== */
var CSS_3D = [
  '.p3d{position:absolute;inset:0;overflow:hidden;background:#0d1622;color:var(--pl-chip-fg,#131b26);font-family:var(--pl-fonte,"Segoe UI",Roboto,Arial,sans-serif);font-size:14px;line-height:1.25;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;touch-action:none}',
  '.p3d *{box-sizing:border-box}',
  '.p3d-tela{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}',
  '.p3d-chip,.p3d-bt{background:var(--pl-chip-bg,#fff);color:var(--pl-chip-fg,#131b26);border:1px solid var(--pl-chip-borda,#7b8996);border-radius:var(--pl-raio,8px);box-shadow:var(--pl-ui-sombra-1,0 1px 3px rgba(0,0,0,.25))}',
  '.p3d-topo{position:absolute;top:max(10px,env(safe-area-inset-top,0px));left:max(12px,env(safe-area-inset-left,0px));max-width:calc(100% - 150px);padding:7px 11px;display:flex;flex-direction:column;gap:1px;pointer-events:none}',
  '.p3d-topo b{font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.p3d-topo span{font-size:12px;color:var(--pl-apagado,#515d6b);font-family:var(--pl-fonte-num,ui-monospace,Menlo,Consolas,monospace)}',
  '.p3d-lado{position:absolute;top:max(10px,env(safe-area-inset-top,0px));right:max(12px,env(safe-area-inset-right,0px));display:flex;flex-direction:column;align-items:flex-end;gap:8px}',
  '.p3d-mapa{width:108px;height:108px;display:block;border-radius:var(--pl-raio,8px);border:1px solid var(--pl-chip-borda,#7b8996);background:var(--pl-papel,#fbfcfd);box-shadow:var(--pl-ui-sombra-1,0 1px 3px rgba(0,0,0,.25))}',
  '.p3d-bt{min-width:108px;min-height:44px;padding:0 12px 0 10px;display:flex;align-items:center;gap:8px;font:inherit;font-weight:600;cursor:pointer;text-align:left}',
  '.p3d-bt svg{width:20px;height:20px;flex:none}',
  '.p3d-bt:active{background:var(--pl-papel-2,#edf1f4)}',
  '.p3d-bt:focus-visible,.p3d-item:focus-visible{outline:3px solid var(--pl-foco,#0b5bd3);outline-offset:2px}',
  '.p3d-bt[disabled]{opacity:.5;cursor:default}',
  '.p3d-manche{position:absolute;left:max(18px,env(safe-area-inset-left,0px));bottom:calc(22px + env(safe-area-inset-bottom,0px));width:124px;height:124px;border-radius:50%;background:rgba(255,255,255,.2);border:2px solid rgba(255,255,255,.72);box-shadow:0 2px 12px rgba(0,0,0,.35),inset 0 0 0 1px rgba(0,0,0,.25);touch-action:none;cursor:grab}',
  '.p3d-pino{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:var(--pl-chip-bg,#fff);border:1px solid var(--pl-chip-borda,#7b8996);box-shadow:0 2px 6px rgba(0,0,0,.4);pointer-events:none}',
  '.p3d-pino::after{content:"";position:absolute;inset:17px;border-radius:50%;background:var(--pl-sel,#d4460c)}',
  '.p3d-dica{position:absolute;left:50%;bottom:calc(164px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);max-width:min(88%,360px);padding:9px 14px;text-align:center;font-size:13.5px;pointer-events:none;transition:opacity .4s}',
  '.p3d-refino{position:absolute;left:0;bottom:0;height:3px;width:0;background:var(--pl-sel,#d4460c);opacity:.85;transition:opacity .5s;pointer-events:none}',
  '.p3d-lista{position:absolute;left:max(8px,env(safe-area-inset-left,0px));right:max(8px,env(safe-area-inset-right,0px));bottom:calc(8px + env(safe-area-inset-bottom,0px));max-height:min(70%,460px);overflow:auto;padding:12px;background:var(--pl-papel,#fbfcfd);color:var(--pl-tinta,#131b26);border:1px solid var(--pl-linha,#d5dbe1);border-radius:12px;box-shadow:var(--pl-ui-sombra-3,0 12px 32px rgba(0,0,0,.3));touch-action:pan-y}',
  '.p3d-lista h3{margin:10px 2px 6px;font-size:12.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--pl-apagado,#515d6b)}',
  '.p3d-lista h3:first-of-type{margin-top:0}',
  '.p3d-cab{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}.p3d-cab b{font-size:16px}',
  '.p3d-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:8px}',
  '.p3d-item{min-height:44px;padding:6px 10px;border:1px solid var(--pl-borda,#7b8996);border-radius:var(--pl-raio,8px);background:var(--pl-papel-3,#fff);color:inherit;font:inherit;font-weight:500;text-align:left;cursor:pointer}',
  '.p3d-item[aria-current="true"]{border-color:var(--pl-sel,#d4460c);box-shadow:inset 0 0 0 1px var(--pl-sel,#d4460c);font-weight:700}',
  '.p3d-espera{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;background:var(--pl-mesa,#e3e8ed);color:var(--pl-tinta,#131b26)}',
  '.p3d-espera b{font-size:18px}.p3d-espera span{font-size:14px;color:var(--pl-apagado,#515d6b);max-width:30em}',
  '.p3d-barra{width:min(260px,70%);height:6px;border-radius:3px;background:var(--pl-linha,#d5dbe1);overflow:hidden}.p3d-barra i{display:block;height:100%;width:0;background:var(--pl-sel,#d4460c);transition:width .2s}',
  '.p3d [hidden]{display:none!important}',
  '@media (min-width:760px){.p3d-lista{left:auto;width:380px;top:max(10px,env(safe-area-inset-top,0px));bottom:auto;right:max(132px,env(safe-area-inset-right,0px))}.p3d-manche{opacity:.75}}',
  '@media (max-width:520px){.p3d-bt{min-width:0;padding:0 11px 0 9px;gap:7px}.p3d-mapa{width:96px;height:96px}.p3d-manche{width:116px;height:116px}}',
  '@media (max-height:430px){.p3d-lado{flex-direction:row;flex-wrap:wrap;justify-content:flex-end;max-width:70%}.p3d-mapa{width:84px;height:84px}}'
].join('\n');
var ICO = {
  subir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4v-4h4v-4h4V8h4"/><path d="M5 10l4-4m0 0v3.5M9 6H5.5"/></svg>',
  descer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h4v4h4v4h4v4h4"/><path d="M15 5l4 4m0 0h-3.5M19 9V5.5"/></svg>',
  lista: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 5h7v6H4zM13 5h7v9h-7zM4 13h7v6H4zM13 16h7v3h-7z"/></svg>',
  noite: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  dia: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>',
  nivel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 19v-4M10 19V11M15 19V8M20 19V4"/></svg>'
};
var NOME_NIVEL = { auto: 'Auto', alta: 'Alta', media: 'Média', baixa: 'Leve' };
function criarInterface(cont, acao) {
  function el(tag, cls, pai, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; if (pai) pai.appendChild(e); return e; }
  var raiz = el('div', 'p3d', cont); raiz.setAttribute('data-p3d', '1');
  el('style', '', raiz).textContent = CSS_3D;
  var tela = el('canvas', 'p3d-tela', raiz); tela.id = 'p3d-tela'; tela.tabIndex = 0; tela.setAttribute('aria-label', 'Passeio 3D pelo apartamento');
  var topo = el('div', 'p3d-topo p3d-chip', raiz), tNome = el('b', '', topo), tAndar = el('span', '', topo); topo.hidden = true;
  var lado = el('div', 'p3d-lado', raiz), mapa = el('canvas', 'p3d-mapa', lado); mapa.id = 'p3d-mapa'; mapa.setAttribute('aria-label', 'Mapa do andar com a sua posição');
  function botao(id, ico, txt, fn) { var b = el('button', 'p3d-bt', lado, ICO[ico] + '<span></span>'); b.type = 'button'; b.id = id; b.lastChild.textContent = txt; b.addEventListener('click', function (e) { e.stopPropagation(); fn(); }); return b; }
  var bSubir = botao('p3d-subir', 'subir', 'Subir', function () { acao('andar'); }), bLista = botao('p3d-comodos', 'lista', 'Cômodos', function () { abrirLista(lista.hidden); });
  var bDia = botao('p3d-dia', 'noite', 'Noite', function () { acao('dia'); }), bNivel = botao('p3d-qualidade', 'nivel', 'Qualidade', function () { acao('nivel'); });
  var manche = el('div', 'p3d-manche', raiz), pino = el('div', 'p3d-pino', manche); manche.id = 'p3d-manche'; manche.setAttribute('role', 'application'); manche.setAttribute('aria-label', 'Controle de andar: arraste para andar');
  var dica = el('div', 'p3d-dica p3d-chip', raiz); dica.textContent = 'Arraste a tela para olhar · use o controle redondo para andar'; dica.hidden = true;
  var refino = el('div', 'p3d-refino', raiz);
  var lista = el('div', 'p3d-lista', raiz); lista.id = 'p3d-lista'; lista.hidden = true; lista.setAttribute('role', 'dialog'); lista.setAttribute('aria-label', 'Ir para um cômodo');
  var espera = el('div', 'p3d-espera', raiz), eTit = el('b', '', espera), eTxt = el('span', '', espera), eBarra = el('div', 'p3d-barra', espera), eFill = el('i', '', eBarra), eBt = el('button', 'p3d-bt', espera, '<span></span>'); eBt.type = 'button'; eBt.hidden = true; eBt.style.minWidth = '0';
  var ui = { raiz: raiz, tela: tela, entrada: null, casa: null, P: null };
  [lado, manche, lista].forEach(function (e) { e.hidden = true; });

  ui.espera = function (titulo, texto, fr) { espera.hidden = false; eTit.textContent = titulo; eTxt.textContent = texto || ''; eBarra.hidden = fr === undefined || fr === null; if (!eBarra.hidden) eFill.style.width = Math.round(clamp(fr, 0, 1) * 100) + '%'; eBt.hidden = true; };
  ui.erro = function (titulo, texto, rotulo, fn) {
    ui.espera(titulo, texto, null); [lado, manche, lista, topo, dica].forEach(function (e) { e.hidden = true; });
    if (rotulo) { eBt.hidden = false; eBt.firstChild.textContent = rotulo; eBt.onclick = fn; }
  };
  ui.pronto = function (primeira) { espera.hidden = true; lado.hidden = false; manche.hidden = false; topo.hidden = false; if (primeira) { dica.hidden = false; dica.style.opacity = '1'; setTimeout(sumirDica, 9000); } };
  function sumirDica() { if (dica.hidden) return; dica.style.opacity = '0'; setTimeout(function () { dica.hidden = true; }, 450); }
  ui.comodo = function (nome, andarNome) { if (nome !== undefined) tNome.textContent = nome || 'Passagem'; tAndar.textContent = andarNome || ''; marcarAtual(); };
  ui.andar = function (indice, total) { var desce = indice > 0; bSubir.firstChild.outerHTML = ICO[desce ? 'descer' : 'subir']; bSubir.lastChild.textContent = desce ? 'Descer' : 'Subir'; bSubir.hidden = total < 2; bSubir.setAttribute('aria-label', desce ? 'Descer para o 1º andar pela escada' : 'Subir para o 2º andar pela escada'); desenharMapa(true); };
  ui.noite = function (noite) { bDia.firstChild.outerHTML = ICO[noite ? 'dia' : 'noite']; bDia.lastChild.textContent = noite ? 'Dia' : 'Noite'; bDia.setAttribute('aria-label', noite ? 'Mudar para o dia' : 'Mudar para a noite'); };
  ui.nivel = function (pedido, efetivo, reduzida) {                     // reduzida: o aparelho não deu conta e o passeio baixou a carga sozinho
    var t = pedido === 'auto' ? 'Auto · ' + NOME_NIVEL[efetivo] + (reduzida ? ' −' : '') : NOME_NIVEL[pedido] + (efetivo !== pedido || (reduzida && pedido !== 'baixa') ? ' ↓' : '');
    bNivel.lastChild.textContent = t; bNivel.setAttribute('aria-label', 'Qualidade da imagem: ' + NOME_NIVEL[pedido] + (reduzida ? ' (reduzida para este aparelho)' : '') + '. Toque para mudar');
  };
  ui.progresso = function (f) { if (f >= 1) { refino.style.opacity = '0'; refino.style.width = '100%'; } else { refino.style.opacity = f > 0.02 ? '.85' : '0'; refino.style.width = Math.round(f * 100) + '%'; } };

  /* ---- lista de cômodos ---- */
  function marcarAtual() { var its = lista.querySelectorAll('.p3d-item'), j, P = ui.P; for (j = 0; j < its.length; j++) its[j].setAttribute('aria-current', P && its[j].getAttribute('data-andar') === String(P.andar) && its[j].getAttribute('data-id') === P.regiao ? 'true' : 'false'); }
  function abrirLista(sim) { lista.hidden = !sim; bLista.setAttribute('aria-expanded', sim ? 'true' : 'false'); if (sim) { marcarAtual(); var p = lista.querySelector('.p3d-item'); if (p && p.focus) try { p.focus({ preventScroll: true }); } catch (e) { /* ok */ } } }
  ui.definirCasa = function (casa, P) {
    ui.casa = casa; ui.P = P; ui.entrada = P.entrada; lista.textContent = '';
    var cab = el('div', 'p3d-cab', lista), fe; el('b', '', cab).textContent = 'Ir para…'; fe = el('button', 'p3d-bt', cab, '<span>Fechar</span>'); fe.type = 'button'; fe.id = 'p3d-lista-fechar'; fe.style.minWidth = '0'; fe.addEventListener('click', function () { abrirLista(false); });
    casa.an.forEach(function (A, i) {
      el('h3', '', lista).textContent = A.nome; var g = el('div', 'p3d-grade', lista);
      A.regioes.forEach(function (r) { var b = el('button', 'p3d-item', g); b.type = 'button'; b.textContent = r.nome; b.setAttribute('data-andar', String(i)); b.setAttribute('data-id', r.id); b.addEventListener('click', function () { abrirLista(false); acao('ir', { andar: i, id: r.id }); }); });
    });
    desenharMapa(true);
  };

  /* ---- minimapa ---- */
  var mUlt = { x: 1e9, y: 0, yaw: 0, andar: -1 }, mFundo = null, mT = 0;
  function cor(nome, reserva) { var v = ''; try { v = getComputedStyle(raiz).getPropertyValue(nome); } catch (e) { /* ok */ } return (v && v.trim()) || reserva; }
  function desenharMapa(forcar) {
    var P = ui.P, casa = ui.casa; if (!P || !casa || lado.hidden && !forcar) return;
    var A = casa.an[P.andar], agora = Date.now(); if (!A) return;
    if (!forcar && (agora - mT < 90 || (Math.abs(P.x - mUlt.x) + Math.abs(P.y - mUlt.y) < 0.04 && Math.abs(P.yaw - mUlt.yaw) < 0.03 && P.andar === mUlt.andar))) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1), cw = mapa.clientWidth || 108, W = Math.round(cw * dpr), g, c = A.caixa, e = (W - 12 * dpr) / Math.max(c.x1 - c.x0, c.y1 - c.y0), ox = (W - (c.x1 - c.x0) * e) / 2, oy = (W - (c.y1 - c.y0) * e) / 2;
    function X(x) { return ox + (x - c.x0) * e; } function Y(y) { return oy + (c.y1 - y) * e; }
    if (mapa.width !== W) { mapa.width = W; mapa.height = W; mFundo = null; }
    if (!mFundo || mUlt.andar !== P.andar || forcar) {
      mFundo = doc.createElement('canvas'); mFundo.width = W; mFundo.height = W; g = mFundo.getContext('2d');
      g.fillStyle = cor('--pl-papel', '#fbfcfd'); g.fillRect(0, 0, W, W);
      function poli(p) { g.beginPath(); p.forEach(function (q, j) { if (j) g.lineTo(X(q[0]), Y(q[1])); else g.moveTo(X(q[0]), Y(q[1])); }); g.closePath(); }
      A.areas.forEach(function (r) { poli(r.pts); g.fillStyle = cor('--pl-ext', '#ece5cf'); g.fill(); });
      g.lineJoin = 'miter'; g.strokeStyle = cor('--pl-parede', '#1e2734'); g.lineWidth = Math.max(1.5, 2 * casa.T * e);
      A.comodos.forEach(function (r) { if (!r.interno) { poli(r.pts); g.stroke(); } });
      A.comodos.forEach(function (r) { if (!r.interno) { poli(r.pts); g.fillStyle = r.piso === 0 ? cor('--pl-banho', '#e0ebf2') : cor('--pl-piso', '#fff'); g.fill(); } });
      A.comodos.forEach(function (r) { if (r.interno) { poli(r.pts); g.stroke(); g.fillStyle = cor('--pl-banho', '#e0ebf2'); g.fill(); } });
      g.strokeStyle = cor('--pl-piso', '#fff'); g.lineWidth = Math.max(2, 2 * casa.T * e + 1);
      A.vaos.forEach(function (v) { if (v.tipo === 'janela') return; g.beginPath(); g.moveTo(X(v.a[0]), Y(v.a[1])); g.lineTo(X(v.b[0]), Y(v.b[1])); g.stroke(); });
      if (casa.esc) { g.fillStyle = cor('--pl-grade', '#c6ced6'); (P.andar ? casa.esc.vao : [casa.esc.B1, casa.esc.C, casa.esc.B2]).forEach(function (r) { g.fillRect(X(r.x0), Y(r.y1), (r.x1 - r.x0) * e, (r.y1 - r.y0) * e); }); }
      if (casa.piscina && casa.piscina.andar === P.andar) { var r = casa.piscina.r; g.fillStyle = cor('--pl-agua', '#9fd0e8'); g.fillRect(X(r.x0), Y(r.y1), (r.x1 - r.x0) * e, (r.y1 - r.y0) * e); }
    }
    g = mapa.getContext('2d'); g.drawImage(mFundo, 0, 0);
    var px = X(P.x), py = Y(P.y), a = -P.yaw, rr = 5 * dpr;
    g.fillStyle = cor('--pl-sel', '#d4460c'); g.globalAlpha = 0.22; g.beginPath(); g.moveTo(px, py); g.arc(px, py, 22 * dpr, a - 0.6, a + 0.6); g.closePath(); g.fill(); g.globalAlpha = 1;
    g.beginPath(); g.arc(px, py, rr, 0, 6.3); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5 * dpr; g.stroke();
    mUlt.x = P.x; mUlt.y = P.y; mUlt.yaw = P.yaw; mUlt.andar = P.andar; mT = agora;
  }
  ui.mapa = desenharMapa;

  /* ---- entrada: manche (toque), arrastar para olhar, teclado ---- */
  var mId = null, olhar = {}, ligado = false;
  function manchePos(e) {
    var r = manche.getBoundingClientRect(), R = r.width / 2, dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R), d = hyp(dx, dy), lim = R - 16, k = d > lim ? lim / d : 1, nx, ny, m;
    dx *= k; dy *= k; pino.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    nx = dx / lim; ny = -dy / lim; m = hyp(nx, ny);
    if (m < 0.14) { nx = ny = 0; } else { k = (m - 0.14) / 0.86 / m; nx *= k; ny *= k; }
    if (ui.entrada) { ui.entrada.jx = nx; ui.entrada.jy = ny; }
  }
  function mancheSolta() { mId = null; pino.style.transform = ''; if (ui.entrada) { ui.entrada.jx = 0; ui.entrada.jy = 0; } }
  manche.addEventListener('pointerdown', function (e) { if (mId !== null) return; mId = e.pointerId; try { manche.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } manchePos(e); sumirDica(); e.preventDefault(); e.stopPropagation(); });
  manche.addEventListener('pointermove', function (e) { if (e.pointerId === mId) { manchePos(e); e.preventDefault(); } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { manche.addEventListener(t, function (e) { if (e.pointerId === mId) mancheSolta(); }); });
  tela.addEventListener('pointerdown', function (e) { olhar[e.pointerId] = [e.clientX, e.clientY]; try { tela.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } if (!lista.hidden) abrirLista(false); sumirDica(); if (e.pointerType === 'mouse') { try { tela.focus({ preventScroll: true }); } catch (x2) { /* ok */ } } e.preventDefault(); });
  tela.addEventListener('pointermove', function (e) {
    var o = olhar[e.pointerId]; if (!o || !ui.entrada) return;
    var k = e.pointerType === 'mouse' ? 0.0042 : 0.0052; ui.entrada.olharX += (e.clientX - o[0]) * k; ui.entrada.olharY += (e.clientY - o[1]) * k; o[0] = e.clientX; o[1] = e.clientY; e.preventDefault();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { tela.addEventListener(t, function (e) { delete olhar[e.pointerId]; }); });
  tela.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  raiz.addEventListener('wheel', function (e) { if (lista.hidden || !lista.contains(e.target)) e.preventDefault(); }, { passive: false });
  var MAPA_TECLA = { KeyW: 'f', ArrowUp: 'f', KeyS: 't', ArrowDown: 't', KeyA: 'e', KeyD: 'd', ArrowLeft: 'ge', ArrowRight: 'gd', ShiftLeft: 'c', ShiftRight: 'c' };
  function tecla(e, baixo) {
    var k = MAPA_TECLA[e.code], t = e.target, en = ui.entrada;
    if (!k || !en || !ligado || e.ctrlKey || e.metaKey || e.altKey) return;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return;
    if (t && t.tagName === 'BUTTON' && k !== 'c' && !raiz.contains(t)) return;
    en.teclas[k] = baixo; en.frente = (en.teclas.f ? 1 : 0) - (en.teclas.t ? 1 : 0); en.lado = (en.teclas.d ? 1 : 0) - (en.teclas.e ? 1 : 0); en.giro = (en.teclas.ge ? 1 : 0) - (en.teclas.gd ? 1 : 0); en.correr = !!en.teclas.c;
    if (k !== 'c') { e.preventDefault(); sumirDica(); }
  }
  function tBaixo(e) { if (e.code === 'Escape' && !lista.hidden) { abrirLista(false); return; } tecla(e, true); }
  function tCima(e) { tecla(e, false); }
  function soltarTudo() { var en = ui.entrada; olhar = {}; mancheSolta(); if (en) { en.teclas = {}; en.frente = en.lado = en.giro = 0; en.correr = false; en.olharX = en.olharY = 0; } }
  ui.ligar = function (sim) {
    if (sim === ligado) return; ligado = sim;
    if (sim) { window.addEventListener('keydown', tBaixo); window.addEventListener('keyup', tCima); window.addEventListener('blur', soltarTudo); }
    else { window.removeEventListener('keydown', tBaixo); window.removeEventListener('keyup', tCima); window.removeEventListener('blur', soltarTudo); soltarTudo(); abrirLista(false); if (doc.pointerLockElement === tela && doc.exitPointerLock) doc.exitPointerLock(); }
  };
  ui.destruir = function () { ui.ligar(false); if (raiz.parentNode) raiz.parentNode.removeChild(raiz); };
  return ui;
}

/* =====================================================================================================
   9. API pública: Planta.tresd.abrir / atualizar / fechar / aoEvento
   ===================================================================================================== */
var S3 = { cont: null, ui: null, motor: null, passeio: null, casa: null, estado: null, pendente: null, aberto: false, carregando: false, pronto: false, erro: null,
  ouvintes: [], noite: false, pedido: 'auto', forcar: false, andarPedido: 0, primeira: true, obs: null, fraco: false, tarefa: null, refazendo: null, fase: '', fatias: { pior: 0, onde: '' } };
function emitir(ev) {
  var ui = S3.ui, c = S3.casa;
  if (ui && c && S3.passeio) {
    if (ev.tipo === 'comodo') ui.comodo(ev.nome, c.an[S3.passeio.andar] ? c.an[S3.passeio.andar].nome : '');
    if (ev.tipo === 'andar') { ui.andar(S3.passeio.andar, c.an.length); ui.comodo(undefined, ev.nome); }
  }
  S3.ouvintes.slice().forEach(function (fn) { try { fn(ev); } catch (e) { /* o ouvinte é de outro módulo */ } });
}
function indiceAndar(estado, andarId) { var a = (estado && estado.andares) || [], i; for (i = 0; i < a.length && i < 2; i++) if (a[i] && a[i].id === andarId) return i; return 0; }
function falha(titulo, texto, erro) {
  S3.carregando = false; S3.erro = { titulo: titulo, texto: texto };
  if (S3.ui) S3.ui.erro(titulo, texto);
  emitir({ tipo: 'erro', mensagem: titulo, detalhe: erro ? String(erro && erro.message || erro) : '' });
}
/* roda um gerador em fatias curtas (≈ 12 ms), devolvendo a vez à página entre elas; pausa enquanto a aba 3D está fechada */
function rodar(gen, fim, erro) {
  var t = { cancelada: false };
  (function fatia() {
    var r;
    if (t.cancelada) return;
    if (!S3.aberto) { setTimeout(fatia, 160); return; }
    var t0 = agoraMs(), t1, t2;
    PRAZO = t0 + 12;
    try {
      do { t1 = agoraMs(); r = gen.next(); t2 = agoraMs(); if (t2 - t1 > S3.fatias.pior) { S3.fatias.pior = Math.round(t2 - t1); S3.fatias.onde = S3.fase; } } while (!r.done && r.value !== 'espera' && t2 < PRAZO);
    } catch (e) { PRAZO = Infinity; if (window.console) console.error('[tresd]', e); erro(e); return; }
    PRAZO = Infinity;
    if (r.done) fim(r.value); else setTimeout(fatia, r.value === 'espera' && t2 - t0 < 1 ? 5 : 0);   // 'espera': a placa ainda está ocupada com a fatia anterior
  })();
  return t;
}
/* monta a casa fora da cena e só no fim troca a antiga pela nova (a tela nunca fica pela metade) */
function* instalarCasa(estado, prog) {
  var casa = yield* levantarCasa(estado), tc, tv, atlas;
  if (prog) prog(0.4);
  casa.campo = yield* calcularCampos(casa);
  if (prog) prog(0.8);
  luminarias(casa); yield;
  atlas = yield* atlasLuminarias(casa);
  montarCasa(casa); yield;
  tv = new T3.CanvasTexture(atlas); tv.flipY = false; tv.minFilter = tv.magFilter = T3.LinearFilter; tv.generateMipmaps = false;
  tc = new T3.DataTexture(casa.campo.dados, casa.campo.W * 2, casa.campo.H, T3.RGBAFormat); tc.minFilter = tc.magFilter = T3.LinearFilter; tc.generateMipmaps = false; tc.needsUpdate = true;
  S3.motor.retirarCasa(); S3.motor.definirCasa(casa, tc, tv);
  S3.casa = casa; S3.passeio.definirCasa(casa); S3.ui.definirCasa(casa, S3.passeio);
  if (prog) prog(1);
  return casa;
}
function acao(nome, d) {
  var P = S3.passeio, M = S3.motor, k;
  if (!S3.pronto || !P || !M) return;
  if (nome === 'andar') P.trocarAndar();
  else if (nome === 'ir') P.irPara(d.andar, d.id);
  else if (nome === 'dia') { S3.noite = !S3.noite; M.definirNoite(S3.noite); S3.ui.noite(S3.noite); P.ambiente(); M.exposicao = M.exposicaoAlvo; }
  else if (nome === 'nivel') { k = ['auto', 'alta', 'media', 'baixa']; S3.pedido = k[(k.indexOf(S3.pedido) + 1) % k.length]; M.qualidade(S3.pedido); }
  M.sujar();
}
function medir() { var c = S3.cont; if (!c || !S3.motor) return; var w = c.clientWidth, h = c.clientHeight; if (w > 4 && h > 4) S3.motor.tamanho(w, h); }
function retomar() {
  if (!S3.pronto || !S3.aberto) return;
  S3.ui.ligar(true); medir(); S3.motor.iniciar();
}
function* montagem(ui) {
  var M, S, ent, P;
  function esp(texto, fr) { S3.fase = texto + ' ' + Math.round(fr * 100) + '%'; ui.espera('Montando o passeio…', texto, fr); }
  S3.fraco = (navigator.maxTouchPoints || 0) > 0 && Math.min(window.screen.width || 9999, window.screen.height || 9999) < 900;
  S = S3.fraco ? 512 : 1024;
  esp('Preparando os materiais…', 0.02); yield;
  yield* fazerMateriais(S, function (f) { esp('Preparando os materiais…', 0.02 + f * 0.5); });
  M = S3.motor;
  P = S3.passeio = criarPasseio(M, emitir);
  M.aoQuadro = function (dt) { S3.passeio.quadro(dt); S3.ui.mapa(); }; M.aoProgresso = ui.progresso; M.aoNivel = ui.nivel;
  esp('Levantando as paredes…', 0.54); yield;
  yield* instalarCasa(S3.pendente || S3.estado, function (f) { esp('Levantando as paredes…', 0.54 + f * 0.2); }); S3.pendente = null;
  esp('Plantando a vista…', 0.76); yield;
  ent = yield* criarEntorno(S3.casa, S); M.definirEntorno(ent); yield;
  medir(); M.qualidade(S3.pedido, S3.forcar); M.definirNoite(S3.noite); yield;
  P.inicio(S3.andarPedido); P.quadro(0); P.ambiente(); M.exposicao = M.exposicaoAlvo;
  esp('Acendendo as luzes…', 0.82); yield;
  yield* M.aquecer(function (f) { esp('Acendendo as luzes…', 0.82 + f * 0.18); });
}
function carregar() {
  var ui = S3.ui;
  S3.carregando = true; S3.erro = null;
  ui.espera('Montando o passeio…', 'Na primeira vez leva alguns segundos.', 0);
  T3 = window.THREE;
  if (!T3 || !T3.WebGLRenderer) return falha('O passeio 3D não carregou', 'O componente de 3D não chegou a este aparelho. Confira a internet e abra a aba de novo. A planta continua na aba Croqui.');
  try {
    var tm = agoraMs();
    if (T3.ColorManagement) T3.ColorManagement.legacyMode = false;
    criarUniformes();
    S3.motor = criarMotor(ui.tela);
    S3.fatias.motor = Math.round(agoraMs() - tm);
  } catch (e) {
    S3.motor = null;
    return falha('Este aparelho não consegue mostrar o 3D', 'O navegador não liberou os gráficos 3D (WebGL 2). Tente em outro navegador ou aparelho. A planta continua na aba Croqui.', e);
  }
  ui.tela.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (S3.tarefa) S3.tarefa.cancelada = true; if (S3.motor) { S3.motor.contexto = false; S3.motor.parar(); } S3.pronto = false; S3.carregando = false; S3.erro = { titulo: 'O 3D foi pausado pelo aparelho', texto: 'Faltou memória de vídeo. Toque no botão para montar de novo.' }; ui.erro(S3.erro.titulo, S3.erro.texto, 'Montar o 3D de novo', reiniciar); });
  S3.tarefa = rodar(montagem(ui), function () {
    var M = S3.motor;
    S3.tarefa = null; S3.carregando = false; S3.pronto = true;
    ui.noite(S3.noite); ui.nivel(S3.pedido, M.nivel, M.grau < 3); ui.andar(S3.passeio.andar, S3.casa.an.length); ui.pronto(S3.primeira); S3.primeira = false;
    if (S3.pendente) { var p = S3.pendente; S3.pendente = null; atualizar(p); }
    retomar(); emitir({ tipo: 'pronto' });
  }, function (e) { S3.tarefa = null; falha('Não foi possível montar o 3D', 'Algo deu errado ao montar a cena. Volte para a aba Croqui e tente de novo.', e); });
}
function desmontar() {
  if (S3.tarefa) { S3.tarefa.cancelada = true; S3.tarefa = null; }
  if (S3.refazendo) { S3.refazendo.cancelada = true; S3.refazendo = null; }
  if (S3.obs) { try { S3.obs.disconnect(); } catch (e) { /* ok */ } S3.obs = null; }
  if (S3.motor) { try { S3.motor.descartar(); } catch (e) { /* ok */ } }
  if (MAT) Object.keys(MAT).forEach(function (k) { if (MAT[k] && MAT[k].dispose) MAT[k].dispose(); });
  if (TEX) Object.keys(TEX).forEach(function (k) { var t = TEX[k]; if (!t) return; if (t.isTexture) t.dispose(); else ['map', 'ro', 'rel'].forEach(function (c) { if (t[c]) t[c].dispose(); }); });
  MAT = null; TEX = null; UNI = null; REMENDOS = null;
  if (S3.ui) S3.ui.destruir();
  S3.ui = null; S3.motor = null; S3.passeio = null; S3.casa = null; S3.pronto = false; S3.carregando = false; S3.erro = null;
}
function reiniciar() { var c = S3.cont, e = S3.estado, a = S3.aberto; desmontar(); S3.cont = null; if (a && c) abrir(c, e, {}); }
function abrir(cont, estado, opc) {
  if (!cont || !doc) return;
  if (estado) S3.estado = estado;
  S3.aberto = true;
  var ai = indiceAndar(S3.estado, opc && opc.andarId);
  if (S3.cont !== cont || !S3.ui) {
    desmontar(); S3.cont = cont; S3.andarPedido = ai;
    S3.ui = criarInterface(cont, acao);
    if (window.ResizeObserver) { S3.obs = new window.ResizeObserver(function () { if (S3.aberto) medir(); }); S3.obs.observe(cont); }
  }
  if (S3.pronto) {
    if (opc && opc.andarId && S3.passeio && S3.passeio.andar !== ai && !S3.passeio.escada) S3.passeio.inicio(ai);
    retomar(); return;
  }
  S3.andarPedido = ai;
  if (S3.carregando) return;                                             // a montagem em fatias continua de onde parou
  carregar();                                                            // primeira vez, ou nova tentativa depois de um erro
}
/* a planta mudou: refaz a casa em fatias, sem travar; a casa antiga fica na tela até a nova estar pronta */
function atualizar(estado) {
  if (!estado) return;
  S3.estado = estado;
  if (!S3.pronto) { S3.pendente = estado; return; }
  if (S3.refazendo) S3.refazendo.cancelada = true;
  var copia;
  try { copia = JSON.parse(JSON.stringify({ andares: estado.andares })); } catch (e) { copia = estado; }   // a montagem leva alguns quadros: trabalha numa cópia
  S3.refazendo = rodar(instalarCasa(copia), function () {
    var P = S3.passeio, M = S3.motor, a = P.andar;
    S3.refazendo = null;
    if (M.entorno && M.entorno.predio) M.entorno.predio(S3.casa);
    M.definirNoite(S3.noite);
    if (a < S3.casa.an.length && !P.escada && P.livreEm(a, P.x, P.y)) P.colocar(a, P.x, P.y, P.yaw, P.pitch); else P.inicio(Math.min(a, S3.casa.an.length - 1));
    S3.ui.andar(P.andar, S3.casa.an.length); P.quadro(0); P.ambiente(); M.sujar(true);
  }, function (e) { S3.refazendo = null; falha('Não foi possível atualizar o 3D', 'A planta mudou de um jeito que o 3D não conseguiu acompanhar. Volte para a aba Croqui.', e); });
}
function fechar() {
  S3.aberto = false;
  if (S3.motor) S3.motor.parar();
  if (S3.ui) S3.ui.ligar(false);
}
Planta.tresd = {
  abrir: abrir, atualizar: atualizar, fechar: fechar,
  aoEvento: function (fn) { if (typeof fn === 'function') S3.ouvintes.push(fn); },
  /* ganchos de teste e depuração (não fazem parte do contrato) */
  depurar: {
    estado: function () {
      var P = S3.passeio, M = S3.motor;
      return { pronto: S3.pronto, aberto: S3.aberto, carregando: S3.carregando, erro: S3.erro, noite: S3.noite, pedido: S3.pedido,
        fatias: S3.fatias, calibre: M ? M.calibre : '', nivel: M ? M.nivel : null, grau: M ? M.grau : -1, custo: M ? Math.round(M.custo) : 0, tela: M ? M.tela() : null, atualizando: !!S3.refazendo,
        ativo: M ? M.ativo() : false, amostra: M ? M.amostra : 0, refinado: M ? M.pronto() : false, quadros: M ? M.quadros : 0, exposicao: M ? M.exposicao : 0, ms: M ? M.emaMs : 0,
        pos: P ? { x: P.x, y: P.y, z: P.z, h: P.h, andar: P.andar, escada: P.escada, yaw: P.yaw, pitch: P.pitch, regiao: P.regiao } : null,
        memoria: M ? { geometrias: M.renderer.info.memory.geometries, texturas: M.renderer.info.memory.textures, chamadas: M.renderer.info.render.calls, triangulos: M.renderer.info.render.triangles } : null,
        lampadas: S3.casa ? S3.casa.lampadas.map(function (l) { return { x: l.x, y: l.y, andar: l.andar, reg: l.reg, tipo: l.tipo, sempre: l.sempre }; }) : [] };
    },
    colocar: function (andar, x, y, yawGraus, pitchGraus) { S3.passeio.colocar(andar, x, y, yawGraus === undefined || yawGraus === null ? undefined : yawGraus * Math.PI / 180, (pitchGraus || 0) * Math.PI / 180); S3.passeio.quadro(0); S3.passeio.ambiente(); S3.motor.exposicao = S3.motor.exposicaoAlvo; S3.motor.sujar(); },
    camera: function (x, y, z, alvoX, alvoY, alvoZ) {                     // câmera livre (vista de fora): desliga o passeio até o próximo colocar()
      var M = S3.motor, f = M.aoQuadro; M.aoQuadro = null; M.camera.position.set(x, z, -y); M.camera.lookAt(alvoX, alvoZ, -alvoY); M.camera.updateMatrixWorld(); M.exposicaoAlvo = M.exposicao = S3.noite ? 1.6 : 0.62; M.reflLigado = false; M.aguaVista = false; M.sujar();
      S3.depurarSolta = function () { M.aoQuadro = f; };
    },
    passeio: function () { if (S3.depurarSolta) { S3.depurarSolta(); S3.depurarSolta = null; } },
    noite: function (sim) { if (S3.noite !== !!sim) acao('dia'); },
    qualidade: function (q, forcar) { S3.pedido = q; S3.forcar = !!forcar; S3.motor.qualidade(q, forcar); },   // forcar: ignora o orçamento de quadro (só para capturas de teste)
    ir: function (andar, id) { return S3.passeio.irPara(andar, id); },
    acao: acao,
    /* anda por script, sem desenhar: vai em linha reta até (x, y) com a mesma colisão do passeio; devolve onde parou */
    andarAte: function (x, y, maxSeg) {
      var P = S3.passeio, en = P.entrada, t = 0, dt = 1 / 30, d, parado = 0, ax = P.x, ay = P.y, naParede = 0, salto = 0, az = P.z + P.h;
      for (; t < (maxSeg || 20); t += dt) {
        d = hyp(x - P.x, y - P.y); if (d < 0.12) break;
        P.yaw = Math.atan2(y - P.y, x - P.x); en.frente = 1; P.quadro(dt);
        if (!P.escada && S3.casa.an[P.andar].solido(P.x, P.y) && !S3.casa.an[P.andar].vaos.some(function (v) { return v.passa && distSeg(P.x, P.y, v.a[0], v.a[1], v.b[0], v.b[1]) < 0.3; })) naParede++;
        salto = Math.max(salto, hyp(P.x - ax, P.y - ay), Math.abs(P.z + P.h - az) > 0.35 ? 9 : 0);
        if (hyp(P.x - ax, P.y - ay) < 0.002) { parado += dt; if (parado > 1.2) break; } else parado = 0;
        ax = P.x; ay = P.y; az = P.z + P.h;
      }
      en.frente = 0; P.vx = P.vy = 0; P.quadro(0);
      return { chegou: hyp(x - P.x, y - P.y) < 0.2, x: +P.x.toFixed(3), y: +P.y.toFixed(3), z: +P.z.toFixed(3), h: P.h, andar: P.andar, escada: P.escada, regiao: P.regiao, t: +t.toFixed(2), naParede: naParede, salto: +salto.toFixed(3) };
    },
    interno: { analisarAndar: analisarAndar, analisarEscada: analisarEscada, S3: S3 }
  },
  _interno: { analisarAndar: analisarAndar, analisarEscada: analisarEscada, deslocar: deslocar, menosRet: menosRet, poligonoVisivel: poligonoVisivel }
};
if (typeof module !== 'undefined' && module.exports) module.exports = Planta.tresd;
})(typeof window !== 'undefined' ? window : globalThis);

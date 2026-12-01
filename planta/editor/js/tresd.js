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
function voltas(p, x, y) {            // número de voltas do polígono em torno do ponto (≠ 0 = dentro, mesmo se o contorno se cruza)
  var w = 0, i, j, n = p.length, a, b;
  for (i = 0, j = n - 1; i < n; j = i++) {
    a = p[j]; b = p[i];
    if (a[1] <= y) { if (b[1] > y && (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]) > 0) w++; }
    else if (b[1] <= y && (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]) < 0) w--;
  }
  return w;
}
/* Colunas: dentes retangulares pequenos que entram no cômodo (lados de 5 a 60 cm). Devolve o contorno SEM os dentes
   (ou null se não houver nenhum): serve para a parede por trás da coluna ficar maciça e a fachada ficar reta. */
function semDentes(pts) {
  var MAXC = 0.66, p = pts.slice(), mudou = false, volta, n, s, i, k, m, j, ok, Z, P, N, X, d1x, d1y, d2x, d2y, cr, t, I, cadeia, novo, longo, rel, fora;
  function reflexo(q, a) { var a2 = q[(a + q.length - 1) % q.length], b2 = q[a], c2 = q[(a + 1) % q.length]; return ((b2[0] - a2[0]) * (c2[1] - b2[1]) - (b2[1] - a2[1]) * (c2[0] - b2[0])) * s < -1e-9; }
  for (volta = 0; volta < 40; volta++) {
    n = p.length; if (n < 5) break;
    s = sinalArea(p) >= 0 ? 1 : -1; ok = false;
    for (i = 0; i < n && !ok; i++) {
      if (!reflexo(p, i) || reflexo(p, (i + n - 1) % n)) continue;                 // começo de uma sequência de cantos reentrantes
      m = 1; while (m < 3 && reflexo(p, (i + m) % n)) m++;
      if (m > 2 || n - m - 2 < 3) continue;
      cadeia = []; for (k = -1; k <= m; k++) cadeia.push(p[(i + k + n) % n]);
      longo = false; for (j = 1; j < cadeia.length; j++) if (hyp(cadeia[j][0] - cadeia[j - 1][0], cadeia[j][1] - cadeia[j - 1][1]) > MAXC) longo = true;
      if (longo) continue;
      Z = p[(i - 2 + n) % n]; P = cadeia[0]; N = cadeia[m + 1]; X = p[(i + m + 1) % n];
      d1x = P[0] - Z[0]; d1y = P[1] - Z[1]; d2x = X[0] - N[0]; d2y = X[1] - N[1]; cr = d1x * d2y - d1y * d2x; novo = [];
      if (Math.abs(cr) < 1e-6 * (hyp(d1x, d1y) * hyp(d2x, d2y) + 1e-9)) {             // dente no meio da parede: tira só os cantos de dentro
        for (k = 0; k < n; k++) { fora = false; for (j = 0; j < m; j++) if (k === (i + j) % n) fora = true; if (!fora) novo.push(p[k]); }
      } else {                                                                      // coluna no canto: volta a ser o canto vivo
        t = ((N[0] - Z[0]) * d2y - (N[1] - Z[1]) * d2x) / cr; I = [Z[0] + d1x * t, Z[1] + d1y * t];
        if (hyp(I[0] - P[0], I[1] - P[1]) > MAXC || hyp(I[0] - N[0], I[1] - N[1]) > MAXC) continue;
        for (k = 0; k < n; k++) { rel = (k - i + 1 + n) % n; if (rel === 0) novo.push(I); else if (rel > m + 1) novo.push(p[k]); }
      }
      novo = limparPoli(novo);
      if (novo.length >= 3 && Math.abs(sinalArea(novo)) > Math.abs(sinalArea(p))) { p = novo; ok = true; mudou = true; }
    }
    if (!ok) break;
  }
  return mudou ? p : null;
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
    var casca = semDentes(c.pts);                                                 // sem as colunas (dentes para dentro)
    comodos.push({ id: c.id, nome: c.nome || c.id, piso: c.piso, pts: c.pts, interno: !!c.interno, comodo: true, tipo: 'comodo',
      fora: deslocar(c.pts, T), fora2: casca ? deslocar(casca, T) : null, cx: caixaDe(c.pts), rotulo: c.rotulo && c.rotulo.pts && c.rotulo.pts[0] });
  });
  (andar.areas || []).forEach(function (a) {
    if (!a || !a.pts || a.pts.length < 3) return;
    areas.push({ id: a.id, nome: a.nome || a.id, pts: a.pts, comodo: false, tipo: a.tipo || 'varanda', cx: caixaDe(a.pts), rotulo: a.rotulo && a.rotulo.pts && a.rotulo.pts[0] });
  });
  var internos = comodos.filter(function (c) { return c.interno; }), normais = comodos.filter(function (c) { return !c.interno; });
  comodos.forEach(function (c) {
    [c.pts, c.fora, c.fora2 || []].forEach(function (p) { for (var i = 0; i < p.length; i++) arestas.push([p[i][0], p[i][1], p[(i + 1) % p.length][0], p[(i + 1) % p.length][1]]); });
    c.fcx = caixaDe(c.fora2 ? c.fora.concat(c.fora2) : c.fora);
    c.capa = c.fora2 || c.fora;                                                   // contorno limpo, para lajes e coberturas
  });
  /* dentro da faixa de parede de um cômodo? (número de voltas: o contorno deslocado se cruza quando há coluna estreita) */
  function naFaixa(c, x, y) { return noRet(c.fcx, x, y) && (voltas(c.fora, x, y) !== 0 || (c.fora2 !== null && pontoEmPoli(c.fora2, x, y))); }
  function comodoEm(x, y) {
    var i, c, banda = false;
    for (i = 0; i < internos.length; i++) { c = internos[i]; if (noRet(c.fcx, x, y) && pontoEmPoli(c.pts, x, y)) return c; }
    for (i = 0; i < internos.length; i++) { c = internos[i]; if (naFaixa(c, x, y)) { banda = true; break; } }
    for (i = 0; i < normais.length; i++) { c = normais[i]; if (noRet(c.cx, x, y) && pontoEmPoli(c.pts, x, y)) return banda ? null : c; }
    return null;
  }
  function solido(x, y) {
    if (comodoEm(x, y)) return false;
    for (var i = 0; i < comodos.length; i++) if (naFaixa(comodos[i], x, y)) return true;
    return false;
  }
  function areaEm(x, y) { for (var i = 0; i < areas.length; i++) if (noRet(areas[i].cx, x, y) && pontoEmPoli(areas[i].pts, x, y)) return areas[i]; return null; }
  function regiaoEm(x, y) { return comodoEm(x, y) || (solido(x, y) ? null : areaEm(x, y)); }

  /* --- faces candidatas: a aresta de dentro de cada cômodo e a aresta de fora (deslocada em T) --- */
  var cand = [];
  comodos.forEach(function (c) {
    [[c.pts, true], [c.fora, false], [c.fora2 || [], false]].forEach(function (par) {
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
/* PARÂMETROS DA ESCADA — o que é mais provável de mudar quando chegarem mais fotos fica aqui, num lugar só */
var ESCADA = {
  degraus: null,              // null = conta pelas `linhas` do croqui (linhas + 1 em cada lance, diagonais + 1 no leque); ou [1º lance, leque, 2º lance]
  pisoPadrao: 0.25,           // se o croqui não tiver linhas: profundidade de cada degrau, em metros
  paredeSobLance: 'degraus',  // parede debaixo dos lances, do lado da sala: 'degraus' = fechada só até a linha dos degraus (foto) | 'teto' = inteira até o teto | 'aberta' = sem parede
  recuoCorrimao: 0.05,        // quanto o corrimão entra na largura do degrau
  alturaCorrimao: 0.92,       // guarda de tubo em volta do vão, no 2º andar
  fita: true,                 // fita antiderrapante preta em cada degrau
  faixa: 0.55,                // lateral branca do 2º lance: quanto a borda reta de baixo fica abaixo da linha dos narizes dos degraus (medido na foto)
  saliencia: 0.04,            // quanto essa faixa salta para fora da parede debaixo dela
  /* corrimão do 2º lance (medido na foto): barra chata que NÃO acompanha a inclinação dos degraus — sai alta de um montante em cima do
     leque e chega baixa num montante curto a ~55% do lance, terminando pouco antes do teto */
  barra: { alto: 0.80, inclinacao: 0.42, sobra: 0.2, poste2: 0.56, largura: 0.09, espessura: 0.035, fina: 0.34 },
  /* corrimão do 1º lance: peça separada — montante no piso ao lado do 1º degrau (sapata preta) e um tubo grosso e curto até o canto */
  tubo: { alto: 0.70, inclinacao: 0.3, raio: 0.042 },
  forroHall: true,            // forro rebaixado e liso, com um spot, no hall depois do fim do lance (na altura em que a faixa chega lá); false = sem
  /* 2º andar (fotos da sala de cima): forro rebaixado por cima do vão e do corredor atrás dele, com uma fileira de spots */
  forroSup: { queda: 0.15, alem: 0, spots: 4, recuo: 0.38 },   // queda = quanto desce do teto; alem = quanto passa da borda do vão para dentro da sala; recuo = distância dos spots à borda; null = sem
  /* guarda-corpo do vão (fotos): montantes brancos com sapata preta, corrimão largo e duas barras intermediárias */
  guardaSup: { alto: 0.92, passo: 1.15, largura: 0.085, espessura: 0.04, barras: [0.34, 0.63], sobra: 0.06 },
  alturaLivre: 1.8            // debaixo do lance (banheiro e lavabo, base 3): com menos que isto de altura a pessoa não entra
};
function analisarEscada(a1, a2, an1, an2) {
  var e1 = a1 && a1.escadas && a1.escadas[0], e2 = a2 && a2.escadas && a2.escadas[0];
  if (e1 && e1.inteira && e1.inteira.length >= 2) e1 = { caixas: e1.inteira, linhas: e1.linhas };       // base 3: `caixas` é só o que aparece no croqui; `inteira` é a escada toda (1º lance, leque, 2º lance)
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
  if (len1 < 0.2 || len2 < 0.5 || W1 < 0.5 || W2 < 0.5) return null;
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
  if (n1 < 2 && !conta(e1.linhas, B1, d1)) n1 = Math.max(1, Math.round(len1 / ESCADA.pisoPadrao));   // sem linhas no croqui: piso padrão
  if (n2 < 2 && !conta(e2.linhas, B2, d2)) n2 = Math.max(2, Math.round(len2 / ESCADA.pisoPadrao));
  if (ESCADA.degraus) { n1 = Math.max(1, ESCADA.degraus[0] | 0); n2 = Math.max(1, ESCADA.degraus[2] | 0); }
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
  if (ESCADA.degraus && ESCADA.degraus[1] > 0 && ESCADA.degraus[1] !== leq.length + 1) { leq = []; for (var kq = 1; kq < ESCADA.degraus[1]; kq++) leq.push(Math.PI / 2 * kq / ESCADA.degraus[1]); }
  var nw = leq.length + 1, h = ALT.andar / (n1 + nw + n2 + 1), g1 = ESCADA.recuoCorrimao, g2 = ESCADA.recuoCorrimao;   // recuo do corrimão de tubo em cada lance
  function P(ka, kb, kc) { return [piv[0] + u1[0] * ka + u2[0] * kb + d2[0] * (kc || 0), piv[1] + u1[1] * ka + u2[1] * kb + d2[1] * (kc || 0)]; }
  function sg(a, b) { return [a[0], a[1], b[0], b[1]]; }
  var e = { B1: B1, C: C, B2: B2, vao: vao, d1: d1, d2: d2, u1: u1, u2: u2, piv: piv, len1: len1, len2: len2, W1: W1, W2: W2, n1: n1, nw: nw, n2: n2, h: h, leq: leq,
    g1: g1, g2: g2, T2: T2, P: P, corrimao: e2.corrimao && e2.corrimao.pts && e2.corrimao.pts.length > 1 ? e2.corrimao.pts : null };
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
  var eA = P(g1, -len1), eB = P(W1, -len1), jA = P(g1, 0), inB = P(0, g2), inT = P(0, g2, len2), exT = P(0, W2, len2), exJ = P(0, W2), cF = P(W1, W2), topo0 = P(0, 0, len2);
  e.pt = { eA: eA, eB: eB, jA: jA, inB: inB, inT: inT, exT: exT, exJ: exJ, cF: cF, topo0: topo0, gA: P(0, -len1) };
  e.poli = [eA, jA, piv, inB, inT, exT, exJ, cF, eB];
  e.corredor = [sg(eA, jA), sg(jA, piv), sg(piv, inB), sg(inB, inT), sg(exT, exJ), sg(exJ, cF), sg(cF, eB)];
  e.dentro = function (x, y) { return pontoEmPoli(e.poli, x, y); };
  e.barra1 = [sg(e.pt.gA, piv), sg(e.pt.gA, eA), sg(piv, topo0), sg(topo0, exT)];  // 1º andar: guarda-corpo do 1º lance, parede sob o 2º e o fecho no fim dele
  /* base 3: a escada não encosta na parede do fundo; o cômodo DELA é o do lado aberto do 2º lance, e outros cômodos (banheiro, lavabo)
     passam por baixo do lance e do leque. e.sob.lance = trechos do lance com cômodo embaixo { reg, kc0, kc1, kb (até onde o cômodo entra) };
     e.sob.leque = idem para o canto. Debaixo do lance o cômodo ganha forro inclinado; debaixo do leque (baixo demais) fica fechado. */
  e.cm = null; e.sob = { lance: [], leque: null };
  (function () {
    if (!an1 || !an1.comodoEm) return;
    var q = P(0, -0.15, len2 * 0.5), k, r, cur = null, N = Math.round(len2 / 0.02), kbE = W2 - 0.03;
    e.cm = an1.comodoEm(q[0], q[1]) || an1.comodoEm((C.x0 + C.x1) / 2, (C.y0 + C.y1) / 2);
    function reg(ka, kb, kc) { var p = P(ka, kb, kc), o = an1.comodoEm(p[0], p[1]); return o && o !== e.cm ? o : null; }
    function corte(f, a, b) { var lo = a, hi = b, i, m; for (i = 0; i < 9; i++) { m = (lo + hi) / 2; if (f(m)) lo = m; else hi = m; } return (lo + hi) / 2; }   // f vale em a e não vale em b
    function fundo(ka, kc, o) { var kb = kbE; while (kb > 0.02 && reg(ka, kb - 0.02, kc) === o) kb -= 0.02; return kb > 0.02 ? corte(function (v) { return reg(ka, v, kc) === o; }, kb, kb - 0.02) : 0; }
    for (k = 0; k <= N; k++) {
      r = k < N ? reg(0, kbE, (k + 0.5) * 0.02) : null;
      if (cur && r !== cur.reg) { cur.kc1 = corte(function (v) { return reg(0, kbE, v) === cur.reg; }, (k - 0.5) * 0.02, Math.min(len2, (k + 0.5) * 0.02)); cur.kb = fundo(0, (cur.kc0 + cur.kc1) / 2, cur.reg); e.sob.lance.push(cur); cur = null; }
      if (r && !cur) cur = { reg: r, kc0: k ? corte(function (v) { return reg(0, kbE, v) === r; }, (k + 0.5) * 0.02, (k - 0.5) * 0.02) : 0 };
    }
    r = reg(W1 * 0.5, kbE, 0);
    if (r) e.sob.leque = { reg: r, kb: fundo(W1 * 0.5, 0, r) };
    /* onde a pessoa não cabe debaixo da escada: o leque inteiro e o trecho baixo de cada cômodo sob o lance */
    if (e.sob.leque) e.barra1.push(sg(P(0, W2), P(W1, W2)), sg(P(W1, W2), P(W1, e.sob.leque.kb)), sg(P(0, W2), P(0, e.sob.leque.kb)));
    e.sob.lance.forEach(function (o) {
      var alto = (ESCADA.alturaLivre - ((n1 + nw) * h - 0.14)) / (h / (len2 / n2));          // a partir de que ponto do lance o forro passa da altura livre
      o.kcAlto = clamp(alto, o.kc0, o.kc1);
      if (o.kcAlto > o.kc0 + 0.01) { e.barra1.push(sg(P(0, W2, o.kc0), P(0, W2, o.kcAlto))); if (o.kcAlto < o.kc1 - 0.01) e.barra1.push(sg(P(0, W2, o.kcAlto), P(0, o.kb, o.kcAlto))); }
    });
  })();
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
  /* hall depois do fim do 2º lance (fotos): o trecho do cômodo da escada que continua, na largura do lance, até a parede seguinte.
     Ganha forro rebaixado na altura em que a faixa lateral chega ao fim do lance. Só vale se for mesmo um recanto (até 1,8 m). */
  e.hall = null; e.zFaixa = function (s2) { return (n1 + nw + 1) * h + (s2 / (len2 / n2)) * h - ESCADA.faixa; };
  (function () {
    var cm = an1 && an1.comodoEm && an1.solido ? e.cm : null, s, s0 = null, s1, D, k, lo, hi, md;
    function livre(kb, kc) { var q = P(0, kb, kc); return an1.comodoEm(q[0], q[1]) === cm && !an1.solido(q[0], q[1]); }
    function fio(kc) { return livre(W2 * 0.5, kc) && livre(W2 * 0.2, kc) && livre(W2 * 0.8, kc); }
    if (!cm || !ESCADA.forroHall) return;
    for (s = len2 - 0.3; s <= len2 + 1.2; s += 0.025) if (fio(s)) { s0 = s; break; }
    if (s0 === null) return;
    if (s0 > len2 - 0.3) { lo = s0 - 0.025; hi = s0; for (k = 0; k < 8; k++) { md = (lo + hi) / 2; if (fio(md)) hi = md; else lo = md; } s0 = hi; }
    for (s1 = s0; s1 < s0 + 2.0 && fio(s1 + 0.025); s1 += 0.025);
    lo = s1; hi = s1 + 0.025; for (k = 0; k < 8; k++) { md = (lo + hi) / 2; if (fio(md)) lo = md; else hi = md; } s1 = lo;
    for (D = W2 * 0.5; D < W2 + 1.3 && livre(D + 0.025, (s0 + s1) / 2); D += 0.025);
    lo = D; hi = D + 0.025; for (k = 0; k < 8; k++) { md = (lo + hi) / 2; if (livre(md, (s0 + s1) / 2)) lo = md; else hi = md; } D = lo;
    if (s1 - s0 < 0.6 || s1 - s0 > 1.8 || D < 0.6 || D > W2 + 1.1) return;                       // base 3: o recanto da entrada passa 0,79 m da largura do lance
    e.hall = { s0: s0, s1: s1, D: D, z: Math.min(e.zFaixa(len2), ALT.pe - 0.12), reg: cm.id, centro: P(0, D / 2, (s0 + s1) / 2), poli: [P(0, 0, s0), P(0, 0, s1), P(0, D, s1), P(0, D, s0)] };
    if (e.hall.z < ALT.porta + 0.06) e.hall = null;                  // não pode ficar abaixo das portas
  })();
  /* 2º andar: forro rebaixado por cima do vão e do corredor atrás dele (do lado de lá do 2º lance), na largura toda do cômodo */
  e.forroSup = null;
  (function () {
    var F = ESCADA.forroSup, q = P(0, -0.2, len2 * 0.5), R = F && an2 && an2.comodoEm ? an2.comodoEm(q[0], q[1]) : null, r, a, b, n, k, sp = [];
    if (!R) return;
    r = { x0: R.cx.x0, y0: R.cx.y0, x1: R.cx.x1, y1: R.cx.y1 };
    if (u2[1] < -0.5) r.y1 = Math.min(r.y1, piv[1] + F.alem); else if (u2[1] > 0.5) r.y0 = Math.max(r.y0, piv[1] - F.alem); else if (u2[0] < -0.5) r.x1 = Math.min(r.x1, piv[0] + F.alem); else r.x0 = Math.max(r.x0, piv[0] - F.alem);
    if (r.x1 - r.x0 < 0.6 || r.y1 - r.y0 < 0.6) return;
    if (u2[1]) { a = [r.x0, u2[1] < 0 ? r.y1 : r.y0]; b = [r.x1, a[1]]; } else { a = [u2[0] < 0 ? r.x1 : r.x0, r.y0]; b = [a[0], r.y1]; }                 // a borda (testeira) do rebaixo
    n = Math.max(1, F.spots | 0);
    for (k = 0; k < n; k++) sp.push([a[0] + (b[0] - a[0]) * (k + 0.5) / n + u2[0] * F.recuo, a[1] + (b[1] - a[1]) * (k + 0.5) / n + u2[1] * F.recuo]);
    e.forroSup = { ret: r, z: ALT.pe - F.queda, reg: R.id, borda: [a, b], spots: sp };
  })();
  /* caminho pelo meio (patamar de baixo -> patamar de cima), para subir e descer sozinho */
  var c1 = (g1 + W1) / 2, c2 = (g2 + W2) / 2;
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
Malha.prototype.chapa = function (pts, z, cima, fuv, furo) {           // furo: polígono de um buraco (opcional)
  var i, V = [], F = [], tri, base = this.n, a, b, c, p, s, u;
  if (pts.length < 3) return;
  for (i = 0; i < pts.length; i++) V.push(new T3.Vector2(pts[i][0], pts[i][1]));
  if (furo) { for (i = 0; i < furo.length; i++) F.push(new T3.Vector2(furo[i][0], furo[i][1])); pts = pts.concat(furo); }
  tri = T3.ShapeUtils.triangulateShape(V, furo ? [F] : []);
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
/* tubo redondo entre dois pontos de planta [x, y, z] (corrimãos, hastes, pés) */
Malha.prototype.tubo = function (a, b, r, seg, r2) {
  var A = new T3.Vector3(a[0], a[2], -a[1]), B = new T3.Vector3(b[0], b[2], -b[1]), d = B.clone().sub(A), L = d.length();
  if (L < 1e-4) return;
  var t = this.tr; this.tr = null;
  this.geo(new T3.CylinderGeometry(r2 === undefined ? r : r2, r, L, seg || 10, 1, false), new T3.Matrix4().compose(A.add(B).multiplyScalar(0.5), new T3.Quaternion().setFromUnitVectors(new T3.Vector3(0, 1, 0), d.normalize()), new T3.Vector3(1, 1, 1)));
  this.tr = t;
};
/* tubo no referencial local atual (ver em()) */
Malha.prototype.tuboLoc = function (a, b, r, seg, r2) {
  var t = this.tr || { ox: 0, oy: 0, oz: 0, c: 1, s: 0 };
  function g(p) { return [t.ox + p[0] * t.c - p[1] * t.s, t.oy + p[0] * t.s + p[1] * t.c, t.oz + p[2]]; }
  this.tubo(g(a), g(b), r, seg, r2);
};
/* almofada: caixa de cantos bem arredondados (raio r), com abaulado opcional numa face: bojo = [eixo 0..2, sinal, altura].
   Cada face é uma grade; os pontos são puxados para a superfície arredondada e a normal sai da própria forma. */
Malha.prototype.almofada = function (x0, y0, z0, x1, y1, z1, r, e, bojo) {
  var lo = [x0, y0, z0], hi = [x1, y1, z1], q = this, a, s, b, c, i, j, base, P, cq, d, dl, k, N = 5, T = [0, 0.3, 1, -1, -0.3, 0], w, tb, tc;
  r = Math.min(r, (x1 - x0) / 2.02, (y1 - y0) / 2.02, (z1 - z0) / 2.02); e = e || 1;
  function par(ax, k2) { var t = T[k2]; return k2 < 3 ? lo[ax] + t * r : hi[ax] + t * r; }
  for (a = 0; a < 3; a++) for (s = -1; s <= 1; s += 2) {
    b = (a + 1) % 3; c = (a + 2) % 3; base = q.n;
    for (i = 0; i <= N; i++) for (j = 0; j <= N; j++) {
      P = [0, 0, 0]; P[a] = s > 0 ? hi[a] : lo[a]; P[b] = par(b, i); P[c] = par(c, j);
      cq = [clamp(P[0], lo[0] + r, hi[0] - r), clamp(P[1], lo[1] + r, hi[1] - r), clamp(P[2], lo[2] + r, hi[2] - r)];
      d = [P[0] - cq[0], P[1] - cq[1], P[2] - cq[2]]; dl = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || 1; d = [d[0] / dl, d[1] / dl, d[2] / dl];
      P = [cq[0] + d[0] * r, cq[1] + d[1] * r, cq[2] + d[2] * r];
      if (bojo && bojo[0] === a && bojo[1] === s) { tb = (P[b] - lo[b]) / (hi[b] - lo[b]); tc = (P[c] - lo[c]) / (hi[c] - lo[c]); w = (1 - Math.pow(2 * tb - 1, 4)) * (1 - Math.pow(2 * tc - 1, 4)); P[a] += s * bojo[2] * w; }
      q.v(P[0], P[1], P[2], d[0], d[1], d[2], (a === 2 ? P[0] : a === 0 ? P[1] : P[0]) * e, (a === 2 ? P[1] : P[2]) * e);
    }
    for (i = 0; i < N; i++) for (j = 0; j < N; j++) {
      k = base + i * (N + 1) + j;
      if (s > 0) q.idx.push(k, k + N + 1, k + N + 2, k, k + N + 2, k + 1); else q.idx.push(k, k + N + 2, k + N + 1, k, k + 1, k + N + 2);
    }
  }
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
  var nR = reticula(seed + 7, 3, 260), riscos = o.riscos || 0, pedra = o.pedra || 0;      // riscos: escovado fino da cerâmica; pedra: relevo de pedra estampada
  return yield* pintar(S, function (u, v, q) {
    var tu = u * n, tv = v * n, ix = Math.floor(tu), iy = Math.floor(tv), fu = tu - ix, fv = tv - iy, e = Math.min(fu, 1 - fu, fv, 1 - fv) * px;
    var hx = hash2(ix, iy, seed), hy = hash2(ix, iy, seed + 9), uu = u + hx * 3.7, vv = v + hy * 5.3, tl = 1 + (hx - 0.5) * vr;
    var m = (n1(uu * 6, vv * 6) - 0.5) * 0.06 + (n2(uu * 28, vv * 28) - 0.5) * 0.035 + (n3(u * 160, v * 160) - 0.5) * 0.022, ve = Math.abs(n4(uu * 9, vv * 40) - 0.5);
    if (ve < 0.02) m -= (0.02 - ve) * 0.9 * veio;
    if (riscos) m += (nR(uu * 3, vv * 260) - 0.5) * riscos;
    var r = cor[0] * tl * (1 + m), g = cor[1] * tl * (1 + m), b = cor[2] * tl * (1 + m * 1.15) * (1 + (hy - 0.5) * vr * 0.5);
    var ro = ro0 + (n2(uu * 28, vv * 28) - 0.5) * 0.07 + (n3(u * 160, v * 160) - 0.5) * 0.05, h = 1, k;
    if (e < jw + bw) {
      if (e < jw) { k = 1; h = 0; } else { k = 0; h = (e - jw) / bw; h = h * h * (3 - 2 * h); }
      if (k) { var jn = 0.9 + (n3(u * 160, v * 160) - 0.5) * 0.25; r = jc[0] * jn; g = jc[1] * jn; b = jc[2] * jn; ro = 0.92; }
    }
    if (pedra) h *= 0.72 + pedra * ((n1(uu * 6, vv * 6) - 0.5) * 0.9 + (n2(uu * 28, vv * 28) - 0.5) * 0.7 + (ve < 0.03 ? -0.25 : 0));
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
function* texAzulejo(S, seed, cor, nx, ny) {
  cor = cor || [240, 240, 236]; nx = nx || 4; ny = ny || 2;
  var n1 = reticula(seed, 9, 9), n2 = reticula(seed + 1, 40, 40), n3 = reticula(seed + 2, 150, 150);
  return yield* pintar(S, function (u, v, q) {
    var tu = u * nx, tv = v * ny, ix = Math.floor(tu), iy = Math.floor(tv), e = Math.min((tu - ix) * S / nx, (1 - tu + ix) * S / nx, (tv - iy) * S / ny, (1 - tv + iy) * S / ny);
    var tl = 1 + (hash2(ix, iy, seed) - 0.5) * 0.018, m = (n2(u * 40, v * 40) - 0.5) * 0.012 + (cor[2] < 225 ? (n1(u * 9 + ix * 1.7, v * 9 + iy * 2.3) - 0.5) * 0.05 : 0), r = cor[0] * tl * (1 + m), g = cor[1] * tl * (1 + m), b = cor[2] * tl * (1 + m), ro = 0.11 + (n2(u * 40, v * 40) - 0.5) * 0.04, h = 1 + (n1(u * 9 + ix * 1.7, v * 9 + iy * 2.3) - 0.5) * 0.5;
    if (e < 3.4) { if (e < 1.3) { var j = 0.94 + (n3(u * 150, v * 150) - 0.5) * 0.2; r = cor[0] * 0.78 * j; g = cor[1] * 0.78 * j; b = cor[2] * 0.77 * j; ro = 0.9; h = 0; } else h *= (e - 1.3) / 2.1; }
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
  var n1 = reticula(seed, 4, 4), n2 = reticula(seed + 1, 17, 17), n3 = reticula(seed + 2, 110, 110), n4 = reticula(seed + 3, 256, 256), n5 = reticula(seed + 4, 180, 14), n6 = reticula(seed + 5, 56, 56);
  return yield* pintar(S, function (u, v, q) {
    var m = (n1(u * 4, v * 4) - 0.5) * (grafiato ? 0.06 : 0.022) + (n2(u * 17, v * 17) - 0.5) * (grafiato ? 0.04 : 0.012), c = 247 * (1 + m);
    q.r = c; q.g = c; q.b = c;
    /* por fora: massa texturada (grãos de 1 a 3 cm, como chapisco fino desempenado), não riscos */
    q.h = grafiato ? Math.pow(n6(u * 56, v * 56), 1.5) * 0.55 + n3(u * 110, v * 110) * 0.45 + (n5(u * 180, v * 14) - 0.5) * 0.12 : n3(u * 110, v * 110) * 0.6 + n4(u * 256, v * 256) * 0.4;
  }, { rel: grafiato ? 2.6 : 1.5 });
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

/* ---------- texturas da fase 2: tecidos, couro, fibra, tapete, papéis de parede, moldura dourada, copas da mata ---------- */
/* trama de tecido (tela): n fios por lado; serve para tecido de sofá (fina) e fibra sintética (grossa) */
function* texTecido(S, seed, n, forca, contraste) {
  var n1 = reticula(seed, 9, 9), n2 = reticula(seed + 1, 120, 120);
  return yield* pintar(S, function (u, v, q) {
    var tu = u * n, tv = v * n, fu = tu - Math.floor(tu), fv = tv - Math.floor(tv), par = (Math.floor(tu) + Math.floor(tv)) & 1;
    var a = Math.sin(Math.PI * fu), b = Math.sin(Math.PI * fv), h = par ? a * (0.55 + 0.45 * b) : b * (0.55 + 0.45 * a), m = (n1(u * 9, v * 9) - 0.5) * 0.08 + (n2(u * 120, v * 120) - 0.5) * 0.1;
    var c = 232 * (1 - contraste + contraste * h) * (1 + m);
    q.r = c; q.g = c; q.b = c; q.h = h + m * 2;
  }, { rel: forca });
}
function* texCouro(S, seed) {
  var n1 = reticula(seed, 34, 34), n2 = reticula(seed + 1, 34, 34), n3 = reticula(seed + 2, 5, 5), n4 = reticula(seed + 3, 140, 140);
  return yield* pintar(S, function (u, v, q) {
    var a = Math.abs(n1(u * 34, v * 34) - 0.5), b = Math.abs(n2(u * 34 + 0.37, v * 34 + 0.61) - 0.5), h = suave(0, 0.07, Math.min(a, b)), m = (n3(u * 5, v * 5) - 0.5) * 0.16 + (n4(u * 140, v * 140) - 0.5) * 0.06;
    var c = 236 * (0.84 + 0.16 * h) * (1 + m);
    q.r = c; q.g = c; q.b = c; q.ro = 0.4 + (1 - h) * 0.22 + m; q.h = h * 0.8 + n4(u * 140, v * 140) * 0.2;
  }, { ro: true, rel: 1.6 });
}
function* texFelpa(S, seed) {
  var n1 = reticula(seed, 70, 70), n2 = reticula(seed + 1, 180, 180), n3 = reticula(seed + 2, 7, 7);
  return yield* pintar(S, function (u, v, q) {
    var h = n1(u * 70, v * 70) * 0.55 + n2(u * 180, v * 180) * 0.45, c = 236 * (0.78 + 0.3 * h) * (1 + (n3(u * 7, v * 7) - 0.5) * 0.1);
    q.r = c; q.g = c; q.b = c; q.h = h;
  }, { rel: 4.5 });
}
function* texOrnato(S, seed) {
  var n1 = reticula(seed, 40, 40);
  return yield* pintar(S, function (u, v, q) {
    var a = Math.sin(u * 37.7 + 2.6 * Math.sin(v * 12.57)) * Math.sin(v * 25.13 + 2.2 * Math.sin(u * 18.85)), h = 0.5 + 0.5 * a + (n1(u * 40, v * 40) - 0.5) * 0.3, c = 150 + 95 * clamp(h, 0, 1);
    q.r = c; q.g = c; q.b = c; q.h = h;
  }, { rel: 3.2 });
}
/* papéis de parede desenhados (estampas próprias, genéricas). 'pop': balões, estrelas e retículas em preto e branco; 'folhas': marcas pequenas */
function texPapelDesenho(S, seed, tipo) {
  var c = tela(S, S), g = c.getContext('2d'), r = rng(seed), i, k, x, y, R, a, dx, dy;
  g.fillStyle = tipo === 'pop' ? '#f1f1ee' : '#efede6'; g.fillRect(0, 0, S, S);
  function rep(fn) { for (dx = -1; dx <= 1; dx++) for (dy = -1; dy <= 1; dy++) { g.save(); g.translate(dx * S, dy * S); fn(); g.restore(); } }   // desenha com emenda nas bordas
  if (tipo === 'pop') {
    g.lineJoin = 'round';
    for (i = 0; i < 26; i++) {
      x = r() * S; y = r() * S; R = S * (0.045 + r() * 0.06); k = Math.floor(r() * 4); a = r() * 6.28;
      (function (x, y, R, k, a, cheio) {
        rep(function () {
          g.lineWidth = S / 170; g.strokeStyle = '#141416'; g.fillStyle = cheio ? '#141416' : '#fbfbf8'; g.beginPath();
          var j, n, rr;
          if (k === 0) { n = 9 + Math.floor(a * 1.3) % 5; for (j = 0; j < n * 2; j++) { rr = j % 2 ? R * 0.62 : R; g.lineTo(x + Math.cos(a + j * Math.PI / n) * rr, y + Math.sin(a + j * Math.PI / n) * rr * 0.8); } g.closePath(); }      // estouro
          else if (k === 1) { for (j = 0; j < 6; j++) { g.moveTo(x + Math.cos(j * 1.047) * R * 0.55 + R * 0.5, y + Math.sin(j * 1.047) * R * 0.35); g.arc(x + Math.cos(j * 1.047) * R * 0.55, y + Math.sin(j * 1.047) * R * 0.35, R * 0.5, 0, 6.3); } }   // nuvem
          else if (k === 2) { g.ellipse(x, y, R, R * 0.7, a * 0.2, 0, 6.3); g.moveTo(x - R * 0.3, y + R * 0.6); g.lineTo(x - R * 0.75, y + R * 1.15); g.lineTo(x + R * 0.1, y + R * 0.68); }   // balão
          else { for (j = 0; j < 10; j++) { rr = j % 2 ? R * 0.4 : R * 0.9; g.lineTo(x + Math.cos(a + j * 0.628) * rr, y + Math.sin(a + j * 0.628) * rr); } g.closePath(); }       // estrela
          g.fill(); g.stroke();
        });
      })(x, y, R, k, a, k === 3 && r() < 0.6);
    }
    for (i = 0; i < 9; i++) {                                           // retículas de pontos e raios
      x = r() * S; y = r() * S; R = S * (0.04 + r() * 0.05);
      (function (x, y, R, raio) {
        rep(function () {
          var j, q; g.fillStyle = '#141416'; g.strokeStyle = '#141416'; g.lineWidth = S / 260;
          if (raio) { g.beginPath(); for (j = 0; j < 14; j++) { g.moveTo(x + Math.cos(j * 0.449) * R * 0.45, y + Math.sin(j * 0.449) * R * 0.45); g.lineTo(x + Math.cos(j * 0.449) * R, y + Math.sin(j * 0.449) * R); } g.stroke(); }
          else for (j = -3; j <= 3; j++) for (q = -3; q <= 3; q++) if (j * j + q * q <= 10) { g.beginPath(); g.arc(x + j * R * 0.28, y + q * R * 0.28, R * 0.085 * (1.4 - (j * j + q * q) / 14), 0, 6.3); g.fill(); }
        });
      })(x, y, R, r() < 0.45);
    }
  } else {
    for (i = 0; i < 300; i++) {
      x = r() * S; y = r() * S; R = S * (0.004 + r() * 0.007); a = r() * 3.14;
      (function (x, y, R, a, v) { rep(function () { g.fillStyle = 'rgba(60,60,64,' + v * 0.7 + ')'; g.beginPath(); g.ellipse(x, y, R * 1.9, R * 0.75, a, 0, 6.3); g.fill(); g.beginPath(); g.ellipse(x + Math.cos(a + 1.2) * R * 1.6, y + Math.sin(a + 1.2) * R * 1.6, R * 1.1, R * 0.5, a + 0.9, 0, 6.3); g.fill(); }); })(x, y, R, a, 0.75 + r() * 0.25);
    }
  }
  return texDe(c, true);
}
/* dossel visto de longe: copas arredondadas de tons diferentes, com vãos escuros entre elas (retícula de células com emenda) */
function* texCopas(S, seed, N) {
  var r = rng(seed), px = [], py = [], tom = [], i, n1 = reticula(seed + 1, 90, 90);
  for (i = 0; i < N * N; i++) { px.push(0.15 + r() * 0.7); py.push(0.15 + r() * 0.7); tom.push(r()); }
  return yield* pintar(S, function (u, v, q) {
    var tu = u * N, tv = v * N, ix = Math.floor(tu), iy = Math.floor(tv), d1 = 9, d2 = 9, t1 = 0, a, b, k, dx, dy, d;
    for (a = -1; a <= 1; a++) for (b = -1; b <= 1; b++) {
      k = ((iy + b + N) % N) * N + (ix + a + N) % N; dx = ix + a + px[k] - tu; dy = iy + b + py[k] - tv; d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; t1 = tom[k]; } else if (d < d2) d2 = d;
    }
    d1 = Math.sqrt(d1); d2 = Math.sqrt(d2);
    var borda = suave(0, 0.3, d2 - d1), dome = Math.sqrt(Math.max(0, 1 - d1 * d1 * 1.4)), f = n1(u * 90, v * 90), g2 = n1(u * 23 + 5, v * 23 + 9), luz = (0.62 + 0.38 * dome * (0.45 + 0.55 * borda)) * (0.7 + 0.4 * f + 0.3 * g2), am = t1 > 0.93 ? 1 : 0;
    q.r = (36 + t1 * 30 + am * 60) * luz * 1.35; q.g = (78 + t1 * 44 + am * 26) * luz * 1.35; q.b = (30 + t1 * 22) * luz * 1.35; q.h = dome * (0.5 + 0.5 * borda) * 0.7 + f * 0.5 + g2 * 0.3;
  }, { rel: 3 });
}

/* ---------- uniformes compartilhados e remendo dos materiais padrão do three.js ----------
   Luz em planta: uma textura por andar (lado a lado num atlas) guarda, para cada ponto da planta,
   R = quanto de luz do dia chega ali (1 = céu aberto), G = luz rebatida das luminárias, BA = de onde vem a luz do dia.
   Cada luminária tem um "mapa de visibilidade" em planta (o que ela enxerga por cima das paredes e através dos vãos),
   então a luz atravessa as portas e não vaza pelas paredes, sem custar mapas de sombra. */
var UNI = null, N_LAMP = 24;
/* luzes de enfeite (globo, lanterna, fita da estante, neon): brilho próprio, compensado pela exposição para não estourar de noite */
var EMISSIVOS = { luzTela: [0.22, 0.55, 1.5], luzSuave: [2.4, 2.0, 1.5], luzNeonR: [2.9, 0.35, 1.3], luzNeonA: [0.2, 1.15, 2.7], luzNeonY: [2.6, 1.7, 0.2] };
/* o clarão que essas luzes deixam na parede e nas prateleiras (somado por cima, some no escuro): é luz da cena, não se compensa */
var HALOS = { luzHalo: [0.8, 0.62, 0.36], luzHaloR: [1.5, 0.25, 0.75], luzHaloA: [0.22, 0.78, 1.5], luzHaloY: [1.4, 1.0, 0.18] };
function compensarEmissivos(exp) { var k = clamp(0.85 / Math.max(exp, 0.1), 0.3, 1.4), n; if (!MAT) return; for (n in EMISSIVOS) if (MAT[n]) MAT[n].color.setRGB(EMISSIVOS[n][0] * k, EMISSIVOS[n][1] * k, EMISSIVOS[n][2] * k); }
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
var ESC = { azulB: 1 / 0.9, tec: 1 / 0.26, couro: 1 / 0.6, fibra: 1 / 0.22, felpa: 1 / 0.5, papelQ: 1 / 1.3, papelS: 1 / 0.9, p40: 1 / 2.0, p30: 1 / 1.5, pvar: 1 / 1.8, liso: 1 / 2.4, ppedra: 1 / 1.8, pint: 1 / 1.6, pext: 1 / 1.6, azul: 1 / 1.2, pedra: 1 / 1.25, deck: 1 / 1.5, mad: 1 / 1.4, gran: 1 / 0.9, conc: 1 / 2.2, papel: 1 / 0.9, telha: 1 / 2.0 };
function hex(c) { return new T3.Color(c); }                   // cor sRGB -> linear (ColorManagement moderno)
function* fazerMateriais(S, prog) {
  /* gerador: cada textura é pintada em fatias; prog(fração) faz a tela de espera andar. S = lado das texturas grandes */
  var s2 = Math.max(256, S >> 1), t, M = {}, X = {}, k = 0, N = 14;
  function std(o) { return remendar(new T3.MeshStandardMaterial(o), 0); }
  function fis(o) { return remendar(new T3.MeshPhysicalMaterial(o), 0); }
  function comRel(m, tx, f) { if (tx.rel) { m.normalMap = tx.rel; m.normalScale.set(f, f); } return m; }
  function ok() { k++; if (prog) prog(k / N); }
  t = X.p40 = yield* texLajota(S, 5, [217, 214, 209], 11, { junta: 1.6 * S / 1024, variacao: 0.035, ro: 0.2, corJunta: [122, 119, 114], veio: 0.25, riscos: 0.05 });   // cerâmica cinza-clara 40 cm, escovada
  M.p40 = remendar(comRel(new T3.MeshStandardMaterial({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.5), 1); ok(); yield;
  t = X.p30 = yield* texLajota(S, 5, [229, 229, 225], 21, { junta: 2 * S / 1024, variacao: 0.035, ro: 0.24, corJunta: [152, 152, 150], veio: 0.3 });
  M.p30 = remendar(comRel(new T3.MeshStandardMaterial({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.5), 1); ok(); yield;
  t = X.pvar = yield* texLajota(s2, 4, [228, 215, 192], 31, { junta: 2.0 * s2 / 512, variacao: 0.06, ro: 0.5, corJunta: [150, 140, 124], veio: 0.2, rel: 1.5 });      // varanda: bege 45 cm, assentado a 45°
  M.pvar = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.8); ok(); yield;
  t = X.liso = yield* texLiso(s2, [204, 208, 210], 41); M.liso = remendar(new T3.MeshStandardMaterial({ map: t.map, roughnessMap: t.ro, roughness: 1 }), 1); ok(); yield;
  t = X.ppedra = yield* texLajota(S, 4, [190, 170, 138], 51, { junta: 5 * S / 1024, variacao: 0.1, ro: 0.72, corJunta: [104, 96, 86], veio: 1.4, rel: 2.2, pedra: 0.5 });   // terraço: lajota bege tipo pedra 45 cm, junta larga
  M.ppedra = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 1.0); ok(); yield;
  t = X.pedra = yield* texPedraParede(S, 61); M.pedra = comRel(std({ map: t.map, roughness: 0.92 }), t, 1.3); ok(); yield;
  t = X.pint = yield* texPintura(s2, 71, false);
  M.pint = comRel(std({ map: t.map, color: hex('#f3efe6'), roughness: 0.9, vertexColors: true }), t, 0.13);   // pintável: a cor escolhida entra por vértice, o relevo da tinta fica
  M.teto = comRel(std({ map: t.map, color: hex('#f8f7f3'), roughness: 0.95 }), t, 0.06);
  M.guarda = comRel(std({ map: t.map, color: hex('#f4f2ed'), roughness: 0.8 }), t, 0.12); ok(); yield;
  t = X.pext = yield* texPintura(s2, 81, true);
  M.pext = comRel(std({ map: t.map, color: hex('#e6d181'), roughness: 0.94, vertexColors: true }), t, 0.6);          // fachada, varanda e terraço: amarelo texturado
  M.mureta = comRel(std({ map: t.map, color: hex('#e3cd7c'), roughness: 0.94, vertexColors: true }), t, 0.6); ok(); yield;
  t = X.azul = yield* texAzulejo(s2, 91, null, 6, 5); M.azul = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.35); yield;
  t = X.azulB = yield* texAzulejo(s2, 93, [218, 208, 192], 2, 2); M.azulB = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.35); ok(); yield;   // banheiros: revestimento bege grande
  t = X.deck = yield* texMadeira(S, 101, [[58, 40, 28], [102, 74, 52], [142, 108, 78]], 10); M.deck = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 1.0); ok(); yield;
  t = X.mad = yield* texMadeira(S, 111, [[112, 76, 46], [164, 120, 78], [198, 158, 112]], 0);
  M.mad = comRel(fis({ map: t.map, roughnessMap: t.ro, roughness: 1, clearcoat: 0.35, clearcoatRoughness: 0.22 }), t, 0.35); ok(); yield;
  t = X.gran = yield* texGranito(s2, 121, [168, 160, 146], 0.5); M.soleira = std({ map: t.map, roughnessMap: t.ro, roughness: 1 });
  t = X.granP = yield* texGranito(s2, 131, [150, 143, 124], 0.6); M.granito = fis({ map: t.map, roughnessMap: t.ro, roughness: 1, clearcoat: 0.5, clearcoatRoughness: 0.1 }); ok(); yield;   // bancadas: granito bege-esverdeado
  t = X.tec = yield* texTecido(256, 171, 26, 1.6, 0.22);
  M.tecCinza = comRel(fis({ map: t.map, color: hex('#868a90'), roughness: 0.95, sheen: 0.5, sheenRoughness: 0.6, sheenColor: hex('#c9ccd2') }), t, 0.7);
  M.mostarda = std({ color: hex('#c9973a'), roughness: 0.8 });
  M.tecBranco = comRel(fis({ map: t.map, color: new T3.Color(1.16, 1.14, 1.08), roughness: 0.93, sheen: 0.5, sheenRoughness: 0.55, sheenColor: hex('#ffffff') }), t, 0.5);                     // roupa de cama
  M.tecEscuro = comRel(fis({ map: t.map, color: hex('#3d4046'), roughness: 0.95, sheen: 0.4, sheenRoughness: 0.6, sheenColor: hex('#8d9199') }), t, 0.7);   // grafite: também com o brilho de pano
  M.tecAzul = comRel(fis({ map: t.map, color: hex('#4f6f95'), roughness: 0.93, sheen: 0.55, sheenRoughness: 0.55, sheenColor: hex('#b9cbe0') }), t, 0.7);     // cores de tecido da etapa 3B (com o brilho de pano)
  M.tecVerde = comRel(fis({ map: t.map, color: hex('#6f8a63'), roughness: 0.93, sheen: 0.55, sheenRoughness: 0.55, sheenColor: hex('#c9d8c0') }), t, 0.7);
  M.tecCaramelo = comRel(fis({ map: t.map, color: hex('#b5814f'), roughness: 0.97, sheen: 0.9, sheenRoughness: 0.45, sheenColor: hex('#edc79b') }), t, 0.3);   // camurça caramelo do sofá da sala de cima (fotos)
  M.tecMarinho = comRel(fis({ map: t.map, color: hex('#1c2c57'), roughness: 0.9, sheen: 0.7, sheenRoughness: 0.5, sheenColor: hex('#8fa6d8') }), t, 0.9);   // colcha azul-marinho matelassê
  M.tecGelo = comRel(fis({ map: t.map, color: hex('#c9c4ba'), roughness: 0.93, sheen: 0.6, sheenRoughness: 0.5, sheenColor: hex('#f2efe9') }), t, 0.6);      // fronhas cinza-claras
  M.tecTrico = comRel(fis({ map: t.map, color: hex('#b4b5b6'), roughness: 1, sheen: 0.9, sheenRoughness: 0.7, sheenColor: hex('#d5d7da') }), t, 1.4);          // manta de tricô grosso
  M.tecCeu = comRel(fis({ map: t.map, color: hex('#9dbfe6'), roughness: 0.92, sheen: 0.6, sheenRoughness: 0.5, sheenColor: hex('#e3eefb') }), t, 0.6);      // manta e almofada azul-claras
  M.tecTerra = comRel(fis({ map: t.map, color: hex('#b06a4a'), roughness: 0.92, sheen: 0.55, sheenRoughness: 0.55, sheenColor: hex('#e6c3ae') }), t, 0.7);
  M.tecBege = comRel(fis({ map: t.map, color: hex('#cfc0a4'), roughness: 0.9, sheen: 0.8, sheenRoughness: 0.5, sheenColor: hex('#f1e7d2') }), t, 0.45); yield;
  t = X.couro = yield* texCouro(256, 181);
  M.couro = comRel(fis({ map: t.map, color: hex('#a8612c'), roughnessMap: t.ro, roughness: 1, clearcoat: 0.22, clearcoatRoughness: 0.35 }), t, 0.55); yield;
  t = X.fibra = yield* texTecido(256, 191, 6, 3.2, 0.5); M.fibra = comRel(std({ map: t.map, color: hex('#55585d'), roughness: 0.62 }), t, 1.0); yield;
  t = X.felpa = yield* texFelpa(256, 201); M.tapete = comRel(fis({ map: t.map, color: hex('#d9c9a9'), roughness: 1, sheen: 1, sheenRoughness: 0.8, sheenColor: hex('#f4ead6') }), t, 1.3); yield;
  M.tapeteAzul = comRel(fis({ map: t.map, color: hex('#22356a'), roughness: 1, sheen: 1, sheenRoughness: 0.8, sheenColor: hex('#93a8dc') }), t, 1.3);
  M.tapeteCinza = comRel(fis({ map: t.map, color: hex('#a4a6a8'), roughness: 1, sheen: 1, sheenRoughness: 0.8, sheenColor: hex('#e6e7e8') }), t, 1.3);
  t = X.ornato = yield* texOrnato(128, 211); M.dourado = comRel(std({ map: t.map, color: hex('#c9a04a'), metalness: 0.9, roughness: 0.36 }), t, 0.8); yield;
  X.papelQ = texPapelDesenho(512, 221, 'pop'); M.papelQ = std({ map: X.papelQ, roughness: 0.85 });
  X.papelS = texPapelDesenho(512, 231, 'folhas'); M.papelS = std({ map: X.papelS, roughness: 0.85 }); yield;
  t = X.conc = yield* texConcreto(s2, 141); M.conc = comRel(std({ map: t.map, color: hex('#d2cec5'), roughness: 0.95 }), t, 0.6);
  M.pedraClara = comRel(std({ map: t.map, color: new T3.Color(1.34, 1.31, 1.22), roughness: 0.94 }), X.pedra, 1.7);        // colunas do aparador: pedra clara, com o relevo dos filetes
  t = X.papel = yield* texPapel(s2, 151); M.papel = comRel(std({ map: t.map, roughness: 0.88 }), t, 0.3);
  t = X.telha = yield* texTelha(256); M.telha = comRel(std({ map: t.map, roughness: 0.85 }), t, 1.0); ok(); yield;
  X.past = (yield* texPastilha(s2, 161)).map; X.ondas = yield* texOndas(256); UNI.uOndas.value = X.ondas; UNI.uPast.value = X.past;
  M.agua = remendar(new T3.MeshStandardMaterial({ color: 0x000000, roughness: 0.045, metalness: 0 }), 2);
  M.pastilha = std({ map: X.past, roughness: 0.25 });
  M.rodape = fis({ color: hex('#f5f3ef'), roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.3 });
  M.lacaBrilho = fis({ color: hex('#f1efe8'), roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03, reflectivity: 0.6 });   // portas de correr laqueadas: refletem o ambiente
  M.azulMarinho = fis({ color: hex('#1b2a52'), roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.25 });
  M.tijolo = std({ color: hex('#efeee9'), roughness: 0.88 });                                    // tijolinho branco fosco (o relevo é de verdade)
  M.pretoFosco = std({ color: hex('#18181a'), roughness: 0.92 });
  M.madMel = comRel(fis({ map: X.mad.map, color: new T3.Color(1.7, 2.05, 2.1), roughnessMap: X.mad.ro, roughness: 1, clearcoat: 0.45, clearcoatRoughness: 0.2 }), X.mad, 0.35);   // carvalho cor de mel envernizado (marcenaria dos quartos)
  M.madCarvalho = comRel(fis({ map: X.mad.map, color: new T3.Color(1.32, 1.4, 1.46), roughnessMap: X.mad.ro, roughness: 1, clearcoat: 0.2, clearcoatRoughness: 0.3 }), X.mad, 0.35);   // carvalho claro de réguas largas (parede da TV de cima)
  M.laca = fis({ color: hex('#f3f1eb'), roughness: 0.36, clearcoat: 0.4, clearcoatRoughness: 0.18 });
  M.louca = fis({ color: hex('#f6f6f3'), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04 });
  M.preto = fis({ color: hex('#161618'), roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.2 });
  M.armario = fis({ color: hex('#ece9e2'), roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.2 });
  M.alu = std({ color: hex('#c2c5c8'), metalness: 0.9, roughness: 0.46 });                       // esquadrias: alumínio natural
  M.ferro = std({ color: hex('#1b1b1d'), metalness: 0.7, roughness: 0.45 });
  M.nogueira = comRel(fis({ map: X.mad.map, color: new T3.Color(0.5, 0.36, 0.3), roughnessMap: X.mad.ro, roughness: 1, clearcoat: 0.25, clearcoatRoughness: 0.3 }), X.mad, 0.35);
  M.laminado = comRel(fis({ map: X.mad.map, color: new T3.Color(0.24, 0.2, 0.19), roughnessMap: X.mad.ro, roughness: 1, clearcoat: 0.25, clearcoatRoughness: 0.3 }), X.mad, 0.35);   // tampo e nichos da cozinha: laminado imitando nogueira escura (fotos)
  M.madClara = comRel(fis({ map: X.mad.map, color: new T3.Color(1.75, 2.3, 2.9), roughnessMap: X.mad.ro, roughness: 1, clearcoat: 0.3, clearcoatRoughness: 0.24 }), X.mad, 0.35);   // madeira clara envernizada
  M.verde = fis({ color: hex('#93bd2c'), roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.15, side: T3.DoubleSide });
  M.vermelho = fis({ color: hex('#b3261d'), roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  M.acBege = std({ color: hex('#ddd3b6'), roughness: 0.55 });
  M.planta = std({ color: hex('#356f2c'), roughness: 0.6, side: T3.DoubleSide });
  M.persiana = std({ color: hex('#18181b'), roughness: 0.75, side: T3.DoubleSide });
  M.vidroBloco = fis({ color: hex('#a9bcb8'), roughness: 0.12, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });
  M.inox = std({ color: hex('#c9ccd0'), metalness: 1, roughness: 0.28 });
  M.cromo = std({ color: hex('#dfe2e6'), metalness: 1, roughness: 0.12 });
  M.espelho = remendar(new T3.MeshStandardMaterial({ color: hex('#f1f4f5'), metalness: 1, roughness: 0.02 }), 3);
  M.tela = fis({ color: hex('#050506'), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 });
  M.plastico = std({ color: hex('#eeede9'), roughness: 0.5 });
  M.borracha = std({ color: hex('#2a2b2d'), roughness: 0.8 });
  function vd(op, cor) { return remendar(new T3.MeshPhysicalMaterial({ color: cor || 0x000000, roughness: 0.03, metalness: 0, transparent: true, opacity: op, depthWrite: false, side: T3.DoubleSide,
    blending: T3.CustomBlending, blendSrc: T3.OneFactor, blendDst: T3.OneMinusSrcAlphaFactor, blendEquation: T3.AddEquation }), 0); }
  M.vidro = vd(0.06); M.vidroVerde = vd(0.12, 0x030705); M.vidroFume = vd(0.5, 0x2a1309); M.vidroMesa = vd(0.16, 0x050807);   // fumê: portas de correr
  M.luzOn = new T3.MeshBasicMaterial({ color: new T3.Color(7.5, 6.0, 4.1), fog: false });
  M.luzOff = std({ color: hex('#f4f3ee'), roughness: 0.35 });
  M.luzAuto = M.luzOn;
  Object.keys(EMISSIVOS).forEach(function (n) { M[n] = new T3.MeshBasicMaterial({ color: new T3.Color(EMISSIVOS[n][0], EMISSIVOS[n][1], EMISSIVOS[n][2]), fog: false }); });
  var hd = new Uint8Array(32 * 32 * 4), hi, hj, hv;                    // mancha redonda que some para as bordas
  for (hi = 0; hi < 32; hi++) for (hj = 0; hj < 32; hj++) { hv = Math.round(255 * Math.pow(Math.max(0, 1 - hyp(hi - 15.5, hj - 15.5) / 15.5), 2)); hd[(hi * 32 + hj) * 4] = hd[(hi * 32 + hj) * 4 + 1] = hd[(hi * 32 + hj) * 4 + 2] = hv; hd[(hi * 32 + hj) * 4 + 3] = 255; }
  X.halo = new T3.DataTexture(hd, 32, 32, T3.RGBAFormat); X.halo.magFilter = X.halo.minFilter = T3.LinearFilter; X.halo.needsUpdate = true;
  M.sombraChao = new T3.MeshBasicMaterial({ color: 0x000000, alphaMap: X.halo, transparent: true, opacity: 0.42, depthWrite: false, fog: false });   // sombra de contato debaixo dos móveis
  Object.keys(HALOS).forEach(function (n) { M[n] = new T3.MeshBasicMaterial({ map: X.halo, color: new T3.Color(HALOS[n][0], HALOS[n][1], HALOS[n][2]), transparent: true, blending: T3.AdditiveBlending, depthWrite: false, fog: false }); });
  MAT = M; TEX = X; ok();
}
/* como cada material vira malha: lança sombra? recebe? camada 1 = vidro (fica fora do passe de oclusão) */
var REGRA = { vidroFume: { sombra: false, camada: 1, ordem: 5 }, vidroMesa: { sombra: false, camada: 1, ordem: 5 }, tapete: { sombra: false }, papelQ: { sombra: false }, papelS: { sombra: false },
  vidro: { sombra: false, camada: 1, ordem: 5 }, vidroVerde: { sombra: false, camada: 1, ordem: 5 }, agua: { sombra: false, camada: 1 } };
Object.keys(HALOS).forEach(function (n) { REGRA[n] = { sombra: false, camada: 1, ordem: 6 }; });
REGRA.sombraChao = { sombra: false, camada: 1, ordem: 3 }; REGRA.tapeteAzul = REGRA.tapeteCinza = { sombra: false };

/* =====================================================================================================
   4. A CASA: do estado para as malhas (paredes com vãos, pisos, tetos, esquadrias, escada, guardas, móveis)
   ===================================================================================================== */
function graus(tx, ty) { return Math.atan2(ty, tx) * 180 / Math.PI; }
function construirCasa(estado) {
  var base = Planta.BASE || {}, T = base.T || 0.15, andares = ((estado && estado.andares) || []).slice(0, 2), O = new Obra(), an = [], k;
  for (k = 0; k < andares.length; k++) an.push(analisarAndar(andares[k] || {}, T));
  var esc = an.length > 1 ? analisarEscada(andares[0], andares[1], an[0], an[1]) : null;
  var casa = { an: an, esc: esc, T: T, obra: O, lampadas: [], colisao: [], luz: [], blocos: [], decks: [], espelhos: [], paredoes: [], mobilia: [], folgas: [], itens: [], tintas: [], apoios: [[], [], []], piscina: null, cobertura: null };
  an.forEach(function (A, i) { casa.colisao[i] = A.colisao.slice(); casa.luz[i] = A.luz.slice(); casa.decks[i] = []; casa.blocos[i] = []; });
  function zDe(i) { return i * ALT.andar; }
  if (esc && esc.sob && (esc.sob.leque || esc.sob.lance.length)) (function () {      // base 3: a luz da sala chega à escada toda; quem fecha é a parede atrás do lance
    var r = { x0: Math.min(esc.B2.x0, esc.C.x0) + 0.004, y0: Math.min(esc.B2.y0, esc.C.y0) + 0.004, x1: Math.max(esc.B2.x1, esc.C.x1) - 0.004, y1: Math.max(esc.B2.y1, esc.C.y1) - 0.004 }, out = [];
    casa.luz[0].forEach(function (g) {
      var dx = g[2] - g[0], dy = g[3] - g[1], t0 = 0, t1 = 1, k, p, q, c = [[-dx, g[0] - r.x0], [dx, r.x1 - g[0]], [-dy, g[1] - r.y0], [dy, r.y1 - g[1]]], fora = false;
      for (k = 0; k < 4; k++) { p = c[k][0]; q = c[k][1]; if (Math.abs(p) < 1e-9) { if (q < 0) fora = true; } else if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p); }
      if (fora || t0 >= t1) { out.push(g); return; }
      if (t0 * hyp(dx, dy) > 0.02) out.push([g[0], g[1], g[0] + dx * t0, g[1] + dy * t0]);
      if ((1 - t1) * hyp(dx, dy) > 0.02) out.push([g[0] + dx * t1, g[1] + dy * t1, g[2], g[3]]);
    });
    casa.luz[0] = out;
  })();
  function retSeg(r, dest) { dest.push([r.x0, r.y0, r.x1, r.y0], [r.x1, r.y0, r.x1, r.y1], [r.x1, r.y1, r.x0, r.y1], [r.x0, r.y1, r.x0, r.y0]); }
  function ocupado(i, x, y, folga) {                                // parede ou móvel alto neste ponto?
    if (an[i].solido(x, y)) return true;
    for (var j = 0, b; j < casa.blocos[i].length; j++) { b = casa.blocos[i][j]; if (b.poli ? pontoEmPoli(b.poli, x, y) : noRet(b, x, y, -(folga || 0))) return true; }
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
      var ch = c.piso === 30 ? 'p30' : c.piso === 0 ? 'liso' : 'p40', chao = [c.pts], teto = [c.pts], topo = [c.capa];
      if (!c.interno) A.comodos.forEach(function (o) { if (o.interno) { chao = menosRet(chao, o.fcx); teto = menosRet(teto, o.fcx); } });
      if (esc && i === 1) esc.vao.forEach(function (r) { chao = menosRet(chao, r); });
      if (esc && i === 0) { esc.vao.forEach(function (r) { teto = menosRet(teto, r); }); teto = menosRet(teto, esc.B2); }   // sob o 2º lance o teto é o forro da escada
      var fs = esc && i === 1 && esc.forroSup && esc.forroSup.reg === c.id ? esc.forroSup : null, rb;
      if (fs) {                                                      // forro rebaixado por cima do vão e do corredor (fotos): chapa mais baixa e a testeira
        rb = { x0: Math.max(fs.ret.x0, c.cx.x0), y0: Math.max(fs.ret.y0, c.cx.y0), x1: Math.min(fs.ret.x1, c.cx.x1), y1: Math.min(fs.ret.y1, c.cx.y1) };
        teto = menosRet(teto, rb); O.de('teto').chapa(retPts(rb), zb + fs.z, false, uvPiso('pint', 0, 0));
        O.de('teto').pano(fs.borda[0][0], fs.borda[0][1], fs.borda[1][0], fs.borda[1][1], zb + fs.z, zb + ALT.pe, zb + fs.z, zb + ALT.pe, -esc.u2[0], -esc.u2[1], ESC.pint, 0, zb);
      }
      chao.forEach(function (p) { O.de(ch).chapa(p, zb, true, uvPiso(ch, 0, 0.9)); });
      teto.forEach(function (p) { O.de('teto').chapa(p, zb + ALT.pe, false, uvPiso('pint', 0, 0)); });
      if (i > 0) {                                                   // lado de baixo da laje, só onde o andar de cima passa do de baixo (balanço)
        var sub = [c.capa]; an[i - 1].comodos.forEach(function (o) { sub = menosRet(sub, o.fcx); });
        sub.forEach(function (p) { O.de('conc').chapa(p, zb - ALT.laje + 0.004, false, uvPiso('conc', 0, 0)); });
      }
      if (temCima) an[i + 1].comodos.forEach(function (o) { topo = menosRet(topo, o.fcx); });
      topo.forEach(function (p) { O.de('conc').chapa(p, zb + ALT.andar - (temCima ? 0.03 : 0), true, uvPiso('conc', 0, 0)); });
    });
    A.areas.forEach(function (a) {
      var ch = a.tipo === 'terraco' ? 'ppedra' : 'pvar';
      O.de(ch).chapa(a.pts, zb, true, uvPiso(ch, a.cx.x0, a.cx.y0));
      O.de('conc').chapa(a.pts, zb - ALT.laje + 0.02 - (i ? 0 : 0.15), false, uvPiso('conc', 0, 0));          // lado de baixo da laje
      if (a.tipo === 'varanda') {                                    // a varanda é coberta (fotos): forro branco e a laje por cima
        a.coberta = true;
        O.de('teto').chapa(a.pts, zb + ALT.pe, false, uvPiso('pint', 0, 0)); O.de('conc').chapa(a.pts, zb + ALT.andar - 0.035, true, uvPiso('conc', 0, 0));
      }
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
    if (noRet(pegada, x, y, -0.004)) {                                // base 3: parede que atravessa a escada por dentro (a escada passa por cima de outros cômodos)
      if (noRet(esc.C, x, y) || f.frente === esc.cm) return -9;      // no leque não sobra nada dela acima do piso; e a do próprio cômodo da escada fica toda dentro do vão fechado debaixo do lance
      return Math.max(0.3, Math.min(zT, esc.forro(esc.s2(x, y)) - (f.frente === esc.cm ? 0.03 : 0)));
    }
    if (noRet(esc.B2, x - f.nx * T / 2, y - f.ny * T / 2) || (f.frente.interno && noRet(esc.B2, x + f.nx * 0.04, y + f.ny * 0.04)))   // parede debaixo do lance, ou parede do cômodo que fica debaixo dele (o azulejo do lavabo não sobe pela escada)
      return Math.max(0.3, Math.min(zT, esc.forro(esc.s2(x, y)) - 0.03));                                                          // a faixa em dente de serra cobre o encontro
    return zT;
  }
  var pegada = esc ? { x0: Math.min(esc.B2.x0, esc.C.x0), y0: Math.min(esc.B2.y0, esc.C.y0), x1: Math.max(esc.B2.x1, esc.C.x1), y1: Math.max(esc.B2.y1, esc.C.y1) } : null;   // leque + 2º lance
  /* fachada do andar de cima: onde não há parede do andar de baixo por baixo dela (balanço), desce até cobrir a borda da laje */
  function apoiada(i, x, y) { return i < 1 || an[i - 1].solido(x, y) || !!an[i - 1].comodoEm(x, y); }
  function paredes(A, i) {
    var zb = zDe(i);
    A.faces.forEach(function (f) {
      var ext = !f.frente, ch = ext ? 'pext' : f.frente.piso === 0 ? 'azulB' : f.frente.piso === 30 ? 'azul' : 'pint', m = O.de(ch), e = ESC[ch];
      var pmx = (f.a[0] + f.b[0]) / 2 + f.nx * 0.12, pmy = (f.a[1] + f.b[1]) / 2 + f.ny * 0.12, daArea = ext && !!A.areaEm(pmx, pmy);   // fachada que dá para a varanda/terraço
      var zA = ext ? (i === 0 ? -0.3 : zb) : zb - (i ? ALT.laje : 0), zT = ext ? zb + ALT.andar : zb + ALT.pe;
      var u0 = f.a[0] * f.tx + f.a[1] * f.ty, cortes = [0, f.comp], j, n, s0, s1, sm, o, t0, t1, ax, ay, bx, by, vIni = m.n;
      f.vaos.forEach(function (q) { cortes.push(q.s0, q.s1); });
      if (i === 0 && esc && !ext) [[esc.B2.x0, 0], [esc.B2.x1, 0], [esc.B2.y0, 1], [esc.B2.y1, 1], [esc.C.x0, 0], [esc.C.x1, 0], [esc.C.y0, 1], [esc.C.y1, 1]].forEach(function (Lr) {
        var tt = Lr[1] ? f.ty : f.tx, s; if (Math.abs(tt) < 1e-6) return;
        [0, -0.004, 0.004].forEach(function (dq) { s = (Lr[0] + dq - f.a[Lr[1]]) / tt; if (s > 0.002 && s < f.comp - 0.002) cortes.push(s); });     // ± 4 mm: a parede que é a própria borda da escada fica de fora do recorte
      });
      if (ext && i > 0) { var sq, ap0 = apoiada(i, f.a[0] - f.nx * T / 2, f.a[1] - f.ny * T / 2), ap1;       // onde o apoio de baixo começa e acaba
        for (sq = 0.05; sq < f.comp; sq += 0.05) { ap1 = apoiada(i, f.a[0] + f.tx * sq - f.nx * T / 2, f.a[1] + f.ty * sq - f.ny * T / 2); if (ap1 !== ap0) { cortes.push(sq - 0.025); ap0 = ap1; } } }
      cortes.sort(function (p, q) { return p - q; });
      if (i === 0 && esc && !ext) {                                    // sobra menos de um palmo de parede à vista (o resto ficou dentro da escada): não é parede
        var visto = 0; for (j = 0; j + 1 < cortes.length; j++) if (topoFace(f, (cortes[j] + cortes[j + 1]) / 2, zT, i) > zA + 0.01) visto += cortes[j + 1] - cortes[j];
        if (visto < 0.08) return;
      }
      for (j = 0; j + 1 < cortes.length; j++) {
        s0 = cortes[j]; s1 = cortes[j + 1]; if (s1 - s0 < 0.002) continue;
        sm = (s0 + s1) / 2; o = null;
        for (n = 0; n < f.vaos.length; n++) if (sm > f.vaos[n].s0 && sm < f.vaos[n].s1) o = f.vaos[n];
        t0 = topoFace(f, s0 + 0.001, zT, i); t1 = topoFace(f, s1 - 0.001, zT, i);
        if (Math.max(t0, t1) <= zA + 0.01) continue;                    // parede que não existe aqui (por dentro do leque da escada)
        ax = f.a[0] + f.tx * s0; ay = f.a[1] + f.ty * s0; bx = f.a[0] + f.tx * s1; by = f.a[1] + f.ty * s1;
        var zA2 = ext && i > 0 && !apoiada(i, f.a[0] + f.tx * sm - f.nx * T / 2, f.a[1] + f.ty * sm - f.ny * T / 2) ? zb - ALT.laje : zA;
        if (!o) m.pano(ax, ay, bx, by, zA2, t0, zA2, t1, f.nx, f.ny, e, u0 + s0, zb);
        else {
          if (zb + o.v.z0 > zA2 + 0.002) m.pano(ax, ay, bx, by, zA2, zb + o.v.z0, zA2, zb + o.v.z0, f.nx, f.ny, e, u0 + s0, zb);
          if (zb + o.v.z1 < Math.min(t0, t1) - 0.002) m.pano(ax, ay, bx, by, zb + o.v.z1, t0, zb + o.v.z1, t1, f.nx, f.ny, e, u0 + s0, zb);
        }
      }
      if (m.n === vIni) return;                                        // nada desenhado: não é parede de pintar nem de pendurar
      /* unidade de pintura (etapa 2): os vértices desta face na malha do material, para trocar a cor sem remontar a casa;
         as faces de azulejo entram só para barrar o toque (não se pintam) */
      casa.tintas.push({ andar: i, reg: ext ? '#fora' : f.frente.id, a: f.a, b: f.b, n: [f.nx, f.ny], comp: f.comp, z0: zA, z1: zT, ch: ch, v0: vIni, v1: m.n, pinta: ch === 'pint' || ch === 'pext',
        vaos: f.vaos.map(function (q) { return [q.s0, q.s1, zb + q.v.z0, zb + q.v.z1]; }) });
      /* rodapé nos cômodos de piso 40 (banheiros e cozinha têm azulejo até o chão) */
      if (daArea || (!ext && f.frente.piso !== 0 && f.frente.piso !== 30)) {       // rodapé branco (por fora, a faixa de cerâmica das fotos)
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
    if (v.ab.vao) { (casa.portasAbertas = casa.portasAbertas || {})[v.id] = -1; return; }       // vão sem folha (base 3): só o requadro e a soleira, que já foram feitos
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
      /* e a folha aberta não pode ficar na frente de OUTRA porta (a do lavabo tapava a de entrada): nesse caso fica entreaberta (20°) */
      var cand = [88, 172, 135, 60, 45, 20], melhor = null, c, q, a, dx, dy, bate, solta, px, py;
      var naFrenteDeOutra = function (x, y) {
        return an[i].vaos.some(function (o) {
          if (o === v || o.tipo === 'janela') return false;
          var s = (x - o.a[0]) * o.tx + (y - o.a[1]) * o.ty, dn = (x - o.a[0]) * o.nx + (y - o.a[1]) * o.ny;
          return s > 0.03 && s < o.larg - 0.03 && Math.abs(dn) < 0.95;
        });
      };
      for (c = 0; c < cand.length && melhor === null; c++) {
        a = (a0 + cz * cand[c]) * Math.PI / 180; dx = Math.cos(a); dy = Math.sin(a); bate = false;
        for (q = 0.22; q <= 1.001; q += 0.13) if (ocupado(i, H[0] + dx * Lf * q, H[1] + dy * Lf * q, 0.05) || (cand[c] > 20 && q > 0.3 && naFrenteDeOutra(H[0] + dx * Lf * q, H[1] + dy * Lf * q))) bate = true;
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
    (casa.portasAbertas = casa.portasAbertas || {})[v.id] = abre;       // para conferir nos testes
    var F = O.de(chF).em(H[0], H[1], zb, a0 + cz * abre), M = O.de('inox').em(H[0], H[1], zb, a0 + cz * abre), y0 = cz > 0 ? -esp : 0;
    F.bloco(0, y0, 0.008, Lf, y0 + esp, hz, 0.003, em);
    if (v.trancada) {                                                // porta de entrada: madeira com frisos horizontais e puxador vertical comprido
      var Nf = O.de('nogueira').em(H[0], H[1], zb, a0), k;
      for (k = 1; k < 5; k++) { Nf.caixa(0.012, y0 - 0.0015, hz * k / 5 - 0.004, Lf - 0.012, y0, hz * k / 5 + 0.004, 1); Nf.caixa(0.012, y0 + esp, hz * k / 5 - 0.004, Lf - 0.012, y0 + esp + 0.0015, hz * k / 5 + 0.004, 1); }
      Nf.em();
      [[y0 + esp, 1], [y0, -1]].forEach(function (q) {
        var y = q[0], sg = q[1], x = Lf - 0.11;
        M.caixa(x - 0.012, Math.min(y + sg * 0.045, y + sg * 0.07), 0.72, x + 0.012, Math.max(y + sg * 0.045, y + sg * 0.07), 1.62, 1);
        [0.82, 1.52].forEach(function (z) { M.caixa(x - 0.008, Math.min(y, y + sg * 0.05), z - 0.008, x + 0.008, Math.max(y, y + sg * 0.05), z + 0.008, 1); });
      });
    } else puxador(M, Lf - 0.065, y0, esp);
    F.em(); M.em();
  }
  function folhaVidro(al, vd, x0, x1, y, zA, zB, mont, esp, travessa) {   // folha de alumínio com vidro, no referencial do vão; travessa = altura da barra do meio
    al.caixa(x0, y - esp / 2, zA, x0 + mont, y + esp / 2, zB, 1); al.caixa(x1 - mont, y - esp / 2, zA, x1, y + esp / 2, zB, 1);
    al.caixa(x0 + mont, y - esp / 2, zA, x1 - mont, y + esp / 2, zA + mont, 1); al.caixa(x0 + mont, y - esp / 2, zB - mont, x1 - mont, y + esp / 2, zB, 1);
    if (travessa) al.caixa(x0 + mont, y - esp / 2, travessa - mont / 2, x1 - mont, y + esp / 2, travessa + mont / 2, 1);
    vd.quad([x0 + mont, y, zA + mont], [x1 - mont, y, zA + mont], [x1 - mont, y, zB - mont], [x0 + mont, y, zB - mont], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  /* moldura branca por fora (como nas fotos da varanda e do terraço): só nas faces viradas para fora do apartamento */
  function molduraFora(v, loc, z0, z1, comBase) {
    var m = loc(O.de('laca')), L = v.larg, w = 0.085, f = 0.022;
    [[v.ladoP, v.d1, 1], [v.ladoN, v.d0, -1]].forEach(function (o) {
      if (o[0] && o[0].comodo) return;
      var ya = o[2] > 0 ? o[1] : o[1] - f, yb = ya + f;
      m.caixa(-w, ya, z0 - (comBase ? w : 0), 0, yb, z1 + w, 1); m.caixa(L, ya, z0 - (comBase ? w : 0), L + w, yb, z1 + w, 1); m.caixa(0, ya, z1, L, yb, z1 + w, 1);
    });
    m.em();
  }
  function correr(v, i, loc) {
    var L = v.larg, z1 = v.z1, al = loc(O.de('alu')), vd = loc(O.de('vidroFume')), p = 0.045, pr = 0.055, w = (L - 2 * p) / 2 + 0.03;
    al.caixa(0, -pr, 0, p, pr, z1, 1); al.caixa(L - p, -pr, 0, L, pr, z1, 1); al.caixa(p, -pr, z1 - p, L - p, pr, z1, 1); al.caixa(p, -pr, 0, L - p, pr, 0.02, 1);
    folhaVidro(al, vd, p, p + w, -0.026, 0.02, z1 - p, 0.05, 0.028, 1.02);                    // folha fixa
    folhaVidro(al, vd, p + 0.05, p + 0.05 + w, 0.026, 0.02, z1 - p, 0.05, 0.028, 1.02);       // a outra folha correu para cima da fixa: metade do vão fica aberta
    O.de('ferro').em(v.a[0], v.a[1], zDe(i), graus(v.tx, v.ty)).caixa(p + 0.05 + w - 0.036, 0.04, 0.96, p + 0.05 + w - 0.014, 0.052, 1.1, 1); O.de('ferro').em();
    al.em(); vd.em();
    if (v.externa) molduraFora(v, loc, 0, z1, false);
    casa.colisao[i].push([v.a[0], v.a[1], v.a[0] + v.tx * v.q0, v.a[1] + v.ty * v.q0]);    // a metade com vidro barra a passagem
  }
  function janela(v, i, loc) {
    var L = v.larg, z0 = v.z0, z1 = v.z1, al = loc(O.de('alu')), vd = loc(O.de('vidro')), p = 0.035, pr = 0.045, m;
    al.caixa(0, -pr, z0, p, pr, z1, 1); al.caixa(L - p, -pr, z0, L, pr, z1, 1); al.caixa(p, -pr, z1 - p, L - p, pr, z1, 1); al.caixa(p, -pr, z0, L - p, pr, z0 + p, 1);
    if (L >= ALT.janelinhaLarg) { m = L / 2; folhaVidro(al, vd, p, m + 0.02, -0.02, z0 + p, z1 - p, 0.035, 0.024); folhaVidro(al, vd, m - 0.02, L - p, 0.02, z0 + p, z1 - p, 0.035, 0.024); }
    else folhaVidro(al, vd, p, L - p, 0, z0 + p, z1 - p, 0.03, 0.024);
    al.em(); vd.em();
    if (v.externa) molduraFora(v, loc, z0, z1, true);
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
  function guardaVidro(pts, zb) {                                    // vidro esverdeado entre montantes, com corrimão de alumínio branco
    var vd = O.de('vidroVerde'), ix = O.de('laca'), i, a, b, l, tx, ty, n, j, s0, s1, ang;
    muro(pts, zb - (zb > 0 ? ALT.laje : 0.3), zb + 0.07, 0.12, 'mureta', 'soleira', 0.02, 0.012);
    for (i = 0; i + 1 < pts.length; i++) {
      a = pts[i]; b = pts[i + 1]; l = hyp(b[0] - a[0], b[1] - a[1]); if (l < 0.05) continue; tx = (b[0] - a[0]) / l; ty = (b[1] - a[1]) / l; ang = graus(tx, ty);
      n = Math.max(1, Math.round(l / 1.25)); vd.em(a[0], a[1], zb, ang); ix.em(a[0], a[1], zb, ang);
      for (j = 0; j < n; j++) {
        s0 = l * j / n + 0.035; s1 = l * (j + 1) / n - 0.035;
        vd.quad([s0, 0, 0.13], [s1, 0, 0.13], [s1, 0, ALT.vidro - 0.07], [s0, 0, ALT.vidro - 0.07], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        ix.caixa(s0, -0.012, 0.11, s1, 0.012, 0.135, 1); ix.caixa(s0, -0.012, ALT.vidro - 0.075, s1, 0.012, ALT.vidro - 0.05, 1);
      }
      for (j = 0; j <= n; j++) ix.caixa(l * j / n - 0.024, -0.024, 0.09, l * j / n + 0.024, 0.024, ALT.vidro - 0.03, 1);
      vd.em(); ix.em();
      ix.tubo([a[0], a[1], zb + ALT.vidro], [b[0], b[1], zb + ALT.vidro], 0.036, 12);
    }
  }
  /* ponta de varanda fechada: o croqui marca "vidro" até a parede do prédio, mas nas fotos o último trecho, curto e encostado
     na parede, é parede cheia (é onde ficam as arandelas e o sofá de fibra). Devolve os trechos com o tipo que vale. */
  function trechosDe(A, g) {
    var pts = g.pts, n = pts.length, out = [], k, fim, a, b, l, toca;
    if (g.tipo !== 'vidro' || n < 3) return [{ tipo: g.tipo, pts: pts }];
    function curto(i0, i1, ponta) {
      a = pts[i0]; b = pts[i1]; l = hyp(b[0] - a[0], b[1] - a[1]); if (l > 2.0 || l < 0.4) return false;       // base 3: a ponta da varanda mede 1,86 m (continua fechada, como nas fotos)
      var e = pts[ponta], dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l, s = ponta === i1 ? 1 : -1;
      toca = A.solido(e[0] + dx * s * 0.05, e[1] + dy * s * 0.05) || A.solido(e[0] + dx * s * 0.05 - dy * 0.05, e[1] + dy * s * 0.05 + dx * 0.05) || A.solido(e[0] + dx * s * 0.05 + dy * 0.05, e[1] + dy * s * 0.05 - dx * 0.05);
      return toca;
    }
    k = curto(0, 1, 0) ? 1 : 0; fim = curto(n - 2, n - 1, n - 1) ? n - 2 : n - 1;
    if (k) out.push({ tipo: 'parede', pts: [pts[0], pts[1]], ponta: true });
    if (fim > k) out.push({ tipo: 'vidro', pts: pts.slice(k, fim + 1) });
    if (fim < n - 1) out.push({ tipo: 'parede', pts: [pts[n - 2], pts[n - 1]], ponta: true });
    return out;
  }
  function guardas(A, i) {
    var zb = zDe(i), saia = zb - (i ? ALT.laje : 0.3);                 // a guarda desce para cobrir a borda da laje (sem invadir o cômodo de baixo)
    (A.andar.guardas || []).forEach(function (g0) {
      if (!g0 || !g0.pts || g0.pts.length < 2) return;
      var coberta = null, pm = g0.pts[0], q = g0.pts[1], mx = (pm[0] + q[0]) / 2, my = (pm[1] + q[1]) / 2;
      A.areas.forEach(function (ar) { if (ar.coberta && distPoli(ar.pts, mx, my) < 0.2) coberta = ar; });
      trechosDe(A, g0).forEach(function (g) {
        var alto = coberta ? zb + ALT.pe : 0;                          // em área coberta, parede vai até o teto
        if (g.tipo === 'vidro') guardaVidro(g.pts, zb);
        else if (g.tipo === 'pedra') muro(g.pts, saia, alto || zb + ALT.pedra, 0.2, 'pedra', alto ? null : 'soleira', 0.04, 0.02);
        else if (g.tipo === 'parede') { muro(g.pts, saia, alto || zb + ALT.parede, 0.15, 'pext', alto ? null : 'conc', 0.04, 0.015); casa.paredoes.push({ pts: g.pts, andar: i, topo: alto || zb + ALT.parede, coberta: !!alto, ponta: !!g.ponta }); }
        else muro(g.pts, saia, zb + ALT.mureta - 0.03, 0.12, 'mureta', 'soleira', 0.03, 0.022);
        for (var j = 0; j + 1 < g.pts.length; j++) {
          casa.colisao[i].push([g.pts[j][0], g.pts[j][1], g.pts[j + 1][0], g.pts[j + 1][1]]);
          if (g.tipo === 'pedra' || g.tipo === 'parede') casa.luz[i].push([g.pts[j][0], g.pts[j][1], g.pts[j + 1][0], g.pts[j + 1][1]]);
        }
      });
      if (coberta) muro(g0.pts, zb + ALT.pe - 0.28, zb + ALT.andar, 0.16, 'mureta');   // viga de borda da laje que cobre a varanda
    });
  }

  /* ---------- escada (como na foto): degraus e espelhos de cerâmica com fita antiderrapante, fechada em branco por baixo,
     corrimão de tubo branco com montantes e uma barra intermediária ---------- */
  function escada() {
    var e = esc, P = e.P, h = e.h, n1 = e.n1, nw = e.nw, n2 = e.n2, W1 = e.W1, W2 = e.W2, r1 = e.len1 / n1, r2 = e.len2 / n2;
    var cer = O.de('p40'), gd = O.de('guarda'), tt = O.de('teto'), fita = O.de('borracha'), tb = O.de('laca'), fe = O.de('ferro'), ec = ESC.p40, ep = ESC.pint, i, j, z, kb0, kb1, a, b, s, s1, nariz = 0.02, pe = 0.03;
    function cx(a0, b0, c0, a1, b1, c1) { var p = P(a0, b0, c0), q = P(a1, b1, c1); return { x0: Math.min(p[0], q[0]), y0: Math.min(p[1], q[1]), x1: Math.max(p[0], q[0]), y1: Math.max(p[1], q[1]) }; }
    function p3(ka, kb, kc, zz) { var p = P(ka, kb, kc); return [p[0], p[1], zz]; }
    var nU1 = [e.u1[0], e.u1[1], 0], nU2 = [e.u2[0], e.u2[1], 0], nD2 = [e.d2[0], e.d2[1], 0];
    function neg(v) { return [-v[0], -v[1], -v[2]]; }
    var modoParede = ESCADA.paredeSobLance, altC = ESCADA.alturaCorrimao;
    function antiderrapante(c, dir, zz, comp) {                     // fita preta no piso do degrau: centro c, ao longo de dir
      if (!ESCADA.fita) return;
      var hx = dir[0] * comp / 2, hy = dir[1] * comp / 2, wx = -dir[1] * 0.024, wy = dir[0] * 0.024;
      fita.face([c[0] - hx - wx, c[1] - hy - wy, zz + 0.002], [c[0] + hx - wx, c[1] + hy - wy, zz + 0.002], [c[0] + hx + wx, c[1] + hy + wy, zz + 0.002], [c[0] - hx + wx, c[1] - hy + wy, zz + 0.002], [0, 0, 1], 1);
    }
    function uvc(x, y) { return [x * ec, (y - 0.9) * ec]; }
    /* 1º lance */
    for (i = 1; i <= n1; i++) {
      z = i * h; kb0 = -e.len1 + (i - 1) * r1; kb1 = -e.len1 + i * r1;
      cer.face(p3(0, kb0, 0, z - h), p3(W1, kb0, 0, z - h), p3(W1, kb0, 0, z - pe), p3(0, kb0, 0, z - pe), neg(nU2), ec);
      a = cx(0, kb0 - nariz, 0, W1, kb1, 0); cer.caixa(a.x0, a.y0, z - pe, a.x1, a.y1, z, ec);
      antiderrapante(P(W1 / 2, kb0 + 0.065), e.u1, z, 0.3);
      if (modoParede !== 'aberta') gd.face(p3(0, kb0, 0, 0), p3(0, kb1, 0, 0), p3(0, kb1, 0, modoParede === 'teto' ? ALT.pe : z - pe), p3(0, kb0, 0, modoParede === 'teto' ? ALT.pe : z - pe), neg(nU1), ep);     // fechado por baixo, do lado da sala
    }
    /* leque do canto */
    var angs = [0].concat(e.leq).concat([Math.PI / 2]), ac = Math.atan2(W2, W1);
    function borda(an2) { var t = Math.tan(an2); return an2 >= Math.PI / 2 - 1e-6 ? [0, W2] : t * W1 <= W2 ? [W1, W1 * t] : [W2 / t, W2]; }
    for (j = 1; j <= nw; j++) {
      z = (n1 + j) * h; a = borda(angs[j - 1]); b = borda(angs[j]);
      var poly = [P(0, 0), P(a[0], a[1])]; if (angs[j - 1] < ac - 1e-6 && angs[j] > ac + 1e-6) poly.push(P(W1, W2)); poly.push(P(b[0], b[1]));
      cer.chapa(poly, z, true, uvc);
      var ca = Math.cos(angs[j - 1]), sa = Math.sin(angs[j - 1]), nr = [e.u1[0] * sa - e.u2[0] * ca, e.u1[1] * sa - e.u2[1] * ca, 0], dr = [e.u1[0] * ca + e.u2[0] * sa, e.u1[1] * ca + e.u2[1] * sa], rr = Math.min(W1, W2) * 0.6;
      cer.face(p3(0, 0, 0, z - h), p3(a[0], a[1], 0, z - h), p3(a[0], a[1], 0, z), p3(0, 0, 0, z), nr, ec);
      antiderrapante([e.piv[0] + dr[0] * rr - nr[0] * 0.075, e.piv[1] + dr[1] * rr - nr[1] * 0.075], dr, z, 0.26);
    }
    /* 2º lance, último espelho, forro inclinado e a viga na chegada */
    for (i = 1; i <= n2; i++) {
      z = (n1 + nw + i) * h; kb0 = (i - 1) * r2; kb1 = i * r2;
      cer.face(p3(0, 0, kb0, z - h), p3(0, W2, kb0, z - h), p3(0, W2, kb0, z - pe), p3(0, 0, kb0, z - pe), neg(nD2), ec);
      a = cx(0, 0, kb0 - nariz, 0, W2, kb1); cer.caixa(a.x0, a.y0, z - pe, a.x1, a.y1, z, ec);
      antiderrapante(P(0, W2 / 2, kb0 + 0.065), e.u2, z, 0.3);
    }
    z = (n1 + nw + n2) * h;
    cer.face(p3(0, 0, e.len2, z), p3(0, W2, e.len2, z), p3(0, W2, e.len2, ALT.andar), p3(0, 0, e.len2, ALT.andar), neg(nD2), ec);
    var f0 = e.forro(0), f1 = e.forro(e.len2);
    tt.face(p3(0, 0, 0, f0), p3(0, W2, 0, f0), p3(0, W2, e.len2, f1), p3(0, 0, e.len2, f1), [0, 0, -1], ep);
    tt.face(p3(0, 0, e.len2, f1), p3(0, W2, e.len2, f1), p3(0, W2, e.len2, ALT.pe), p3(0, 0, e.len2, ALT.pe), nD2, ep);
    /* parede do fundo, por cima do 2º lance: onde o cômodo de baixo (lavabo) e as paredes dele param no forro da escada, a parede
       continua pintada até o teto (sem isso ficava uma fresta para a rua no encontro das paredes) */
    (function () {
      var cob = [], ini = null, k, N = Math.ceil(e.len2 / 0.01), sa, livre, pm = O.de('pint'), cmE = an[0].comodoEm((e.C.x0 + e.C.x1) / 2, (e.C.y0 + e.C.y1) / 2);
      function fecha(a0, b0) {
        var v0 = pm.n, pa = P(0, W2, a0), pb = P(0, W2, b0);
        pm.face(p3(0, W2, a0, Math.max(0, e.forro(a0) - 0.06)), p3(0, W2, b0, Math.max(0, e.forro(b0) - 0.06)), p3(0, W2, b0, ALT.pe), p3(0, W2, a0, ALT.pe), neg(nU2), ESC.pint);
        if (cmE) casa.tintas.push({ andar: 0, reg: cmE.id, a: pa, b: pb, n: [-e.u2[0], -e.u2[1]], comp: Math.abs(b0 - a0), z0: Math.max(0, e.forro((a0 + b0) / 2) - 0.06), z1: ALT.pe, ch: 'pint', v0: v0, v1: pm.n, pinta: true, vaos: [] });   // pinta junto com a parede do fundo da sala
      }
      an[0].faces.forEach(function (f) {
        if (!f.frente || f.frente.interno || f.nx * e.u2[0] + f.ny * e.u2[1] > -0.98) return;
        if (Math.abs((f.a[0] - e.piv[0]) * e.u2[0] + (f.a[1] - e.piv[1]) * e.u2[1] - W2) > 0.03) return;
        var fa = e.s2(f.a[0], f.a[1]), fb = e.s2(f.b[0], f.b[1]); cob.push([Math.min(fa, fb) - 0.002, Math.max(fa, fb) + 0.002]);
      });
      for (k = 0; k <= N; k++) {
        sa = Math.min(e.len2, k * 0.01); a = P(0, W2 + 0.05, sa + 0.005);
        livre = k < N && an[0].solido(a[0], a[1]) && !cob.some(function (c) { return sa + 0.005 >= c[0] && sa + 0.005 <= c[1]; });
        if (livre && ini === null) ini = sa;
        if (!livre && ini !== null) { fecha(ini, sa); ini = null; }
      }
    })();
    /* lateral do 2º lance, virada para a sala (fotos): faixa branca saliente com o topo em dente de serra e a borda de baixo reta, em
       diagonal (ESCADA.faixa abaixo dos narizes); a parede debaixo fica recuada e só existe até essa faixa. Acima dos degraus é tudo aberto. */
    var sal = ESCADA.saliencia, zBx = e.zFaixa, zt0, zt1, hl = e.hall;
    function pS(kc, zz) { var p = P(0, -sal, kc); return [p[0], p[1], zz]; }
    if (modoParede !== 'aberta') for (i = 1; i <= n2; i++) {
      kb0 = (i - 1) * r2; kb1 = i * r2; zt1 = modoParede === 'teto' ? ALT.andar : (n1 + nw + i) * h; zt0 = modoParede === 'teto' ? ALT.andar : (n1 + nw + i - 1) * h;
      gd.face(pS(kb0, zBx(kb0)), pS(kb1, zBx(kb1)), pS(kb1, zt1), pS(kb0, zt1), neg(nU2), ep);                                   // face da faixa
      gd.face(pS(kb0, zt1), pS(kb1, zt1), p3(0, 0, kb1, zt1), p3(0, 0, kb0, zt1), [0, 0, 1], ep);                                // topo do dente
      gd.face(pS(kb0, zt0), pS(kb0, zt1), p3(0, 0, kb0, zt1), p3(0, 0, kb0, zt0), neg(nD2), ep);                                 // frente do dente
      gd.face(pS(kb0, zBx(kb0)), pS(kb1, zBx(kb1)), p3(0, 0, kb1, zBx(kb1)), p3(0, 0, kb0, zBx(kb0)), [0, 0, -1], ep);           // borda de baixo
    }
    if (modoParede !== 'aberta') { gd.face(pS(0, zBx(0)), pS(0, zc0s()), p3(0, 0, 0, zc0s()), p3(0, 0, 0, zBx(0)), neg(nD2), ep); }
    function zc0s() { return (n1 + nw) * h; }
    for (s = 0; s < e.len2 - 1e-6; s += 0.05) {                         // onde não há cômodo embaixo (entre o lavabo e o leque), a parede recuada vai do chão à faixa
      s1 = Math.min(s + 0.05, e.len2); a = P(0, 0.075, (s + s1) / 2);
      if (modoParede === 'aberta' || an[0].solido(a[0], a[1])) continue;
      gd.face(p3(0, 0, s, 0), p3(0, 0, s1, 0), p3(0, 0, s1, zBx(s1) + 0.02), p3(0, 0, s, zBx(s) + 0.02), neg(nU2), ep);
    }
    /* fim do lance e hall (fotos): a faixa chega na altura do forro rebaixado do hall e segue reta até a parede; o forro do hall é liso */
    if (hl && modoParede !== 'aberta') {
      z = hl.z;
      gd.face(pS(e.len2, z), pS(hl.s1, z), pS(hl.s1, ALT.pe), pS(e.len2, ALT.pe), neg(nU2), ep);
      gd.face(pS(e.len2, (n1 + nw + n2) * h), pS(e.len2, ALT.pe), p3(0, 0, e.len2, ALT.pe), p3(0, 0, e.len2, (n1 + nw + n2) * h), neg(nD2), ep);
      if (hl.s0 > e.len2 + 0.005) gd.face(pS(e.len2, z), pS(hl.s0, z), p3(0, 0, hl.s0, z), p3(0, 0, e.len2, z), [0, 0, -1], ep);
      tt.face(pS(hl.s0, z), pS(hl.s1, z), p3(0, hl.D, hl.s1, z), p3(0, hl.D, hl.s0, z), [0, 0, -1], ep);
    }
    /* ---- base 3: a escada não encosta na parede do fundo e passa por cima do banheiro e do lavabo. Onde o cômodo da escada não tem
       parede própria, fecha-se a caixa: parede atrás do lance e do leque (do degrau ao teto: a "parede dos quadros" da foto), o lado do
       leque e o fim do vão debaixo do lance. Do lado dos cômodos de baixo: forro inclinado (o do próprio lance) e a parede por cima dele;
       debaixo do leque, baixo demais, fica fechado até o chão. ---- */
    (function () {
      var pm = O.de('pint'), sob = e.sob || { lance: [], leque: null }, cm = e.cm, A0 = an[0], angC = Math.atan2(W2, W1), lim, k, v0, zmin, q, pa, pb, zl;
      if (!cm) return;
      function meu(ka, kb, kc) { var p = P(ka, kb, kc); return A0.comodoEm(p[0], p[1]) === cm; }
      function quebras(a, b, f) { var o = [a], t, v = f(a + 0.004), w; for (t = a + 0.01; t < b - 0.004; t += 0.01) { w = f(t); if (w !== v) { o.push(t - 0.005); v = w; } } o.push(b); return o; }
      function unir(l1, l2, a, b) { return l1.concat(l2).filter(function (t) { return t >= a - 1e-6 && t <= b + 1e-6; }).sort(function (x, y) { return x - y; }); }
      function unidade(reg, pA, pB, nrm, z0, ini, ch, padrao) { if (pm.n > ini || ch) casa.tintas.push({ andar: 0, reg: reg.id, a: pA, b: pB, n: nrm, comp: hyp(pB[0] - pA[0], pB[1] - pA[1]), z0: z0, z1: ALT.pe, ch: ch || 'pint', v0: ini, v1: ch ? ini : pm.n, pinta: !ch, vaos: [], padrao: padrao || '' }); }
      /* parede de trás (kb = W2), do lado da escada: do leque (ka de W1 a 0) e depois do lance (kc de 0 a len2) */
      v0 = pm.n; zmin = 9;
      lim = [0]; for (j = 1; j <= nw; j++) if (angs[j] > angC + 1e-6 && angs[j] < Math.PI / 2 - 1e-6) lim.push(W2 / Math.tan(angs[j])); lim.push(W1);
      lim = unir(lim, quebras(0, W1, function (t) { return meu(t, W2 - 0.03); }), 0, W1);
      for (k = lim.length - 1; k > 0; k--) {
        q = (lim[k] + lim[k - 1]) / 2; if (lim[k] - lim[k - 1] < 0.003 || meu(q, W2 - 0.03)) continue;
        zl = e.altura(P(q, W2 - 0.01)[0], P(q, W2 - 0.01)[1]); zl = Math.max(0, (zl === null ? (n1 + nw) * h : Math.ceil(zl / h - 1e-6) * h) - 0.02); zmin = Math.min(zmin, zl);
        pm.face(p3(lim[k], W2, 0, zl), p3(lim[k - 1], W2, 0, zl), p3(lim[k - 1], W2, 0, ALT.pe), p3(lim[k], W2, 0, ALT.pe), neg(nU2), ep);
      }
      lim = [0]; for (i = 1; i <= n2; i++) lim.push(i * r2);
      lim = unir(lim, quebras(0, e.len2, function (t) { return meu(0, W2 - 0.03, t); }), 0, e.len2);
      for (k = 0; k + 1 < lim.length; k++) {
        q = (lim[k] + lim[k + 1]) / 2; if (lim[k + 1] - lim[k] < 0.003 || meu(0, W2 - 0.03, q)) continue;
        zl = (n1 + nw + Math.min(n2, Math.floor(q / r2) + 1)) * h - 0.02; zmin = Math.min(zmin, zl);
        pm.face(p3(0, W2, lim[k], zl), p3(0, W2, lim[k + 1], zl), p3(0, W2, lim[k + 1], ALT.pe), p3(0, W2, lim[k], ALT.pe), neg(nU2), ep);
      }
      unidade(cm, P(W1, W2), P(0, W2, e.len2), [-e.u2[0], -e.u2[1]], zmin, v0, '', 'preto');   // fotos: a parede atrás da escada é preta
      /* lado do leque (ka = W1), onde a parede do cômodo acaba antes do canto */
      v0 = pm.n; zmin = 9;
      lim = [0]; for (j = 1; j <= nw; j++) if (angs[j] < angC - 1e-6) lim.push(W1 * Math.tan(angs[j])); lim.push(W2);
      lim = unir(lim, quebras(0, W2, function (t) { return meu(W1 - 0.03, t); }), 0, W2);
      for (k = 0; k + 1 < lim.length; k++) {
        q = (lim[k] + lim[k + 1]) / 2; if (lim[k + 1] - lim[k] < 0.003 || meu(W1 - 0.03, q)) continue;
        zl = e.altura(P(W1 - 0.01, q)[0], P(W1 - 0.01, q)[1]); zl = Math.max(0, (zl === null ? n1 * h : Math.ceil(zl / h - 1e-6) * h) - 0.02); zmin = Math.min(zmin, zl);
        pm.face(p3(W1, lim[k], 0, zl), p3(W1, lim[k + 1], 0, zl), p3(W1, lim[k + 1], 0, ALT.pe), p3(W1, lim[k], 0, ALT.pe), neg(nU1), ep);
        if (pa === undefined) pa = lim[k]; pb = lim[k + 1];
      }
      if (pa !== undefined) unidade(cm, P(W1, pa), P(W1, pb), [-e.u1[0], -e.u1[1]], zmin, v0, '', 'preto');
      /* fim do lance: fecha o vão debaixo dele onde dá para o cômodo (o resto é parede) */
      v0 = pm.n; pa = undefined;
      lim = quebras(0, W2, function (t) { var p = P(0, t, e.len2 + 0.03); return A0.solido(p[0], p[1]); });
      for (k = 0; k + 1 < lim.length; k++) {
        q = P(0, (lim[k] + lim[k + 1]) / 2, e.len2 + 0.03); if (lim[k + 1] - lim[k] < 0.003 || A0.solido(q[0], q[1])) continue;
        pm.face(p3(0, lim[k], e.len2, 0), p3(0, lim[k + 1], e.len2, 0), p3(0, lim[k + 1], e.len2, ALT.pe), p3(0, lim[k], e.len2, ALT.pe), nD2, ep);
        if (pa === undefined) pa = lim[k]; pb = lim[k + 1];
      }
      if (pa !== undefined) unidade(cm, P(0, pa, e.len2), P(0, pb, e.len2), [e.d2[0], e.d2[1]], 0, v0);
      /* lado dos cômodos de baixo */
      function chDe(r) { return r.piso === 0 ? 'azulB' : r.piso === 30 ? 'azul' : 'pint'; }
      sob.lance.forEach(function (o) {
        var ch = chDe(o.reg), m = O.de(ch), ini = m.n;
        m.face(p3(0, W2, o.kc0, e.forro(o.kc0)), p3(0, W2, o.kc1, e.forro(o.kc1)), p3(0, W2, o.kc1, ALT.pe), p3(0, W2, o.kc0, ALT.pe), nU2, ESC[ch]);
        casa.tintas.push({ andar: 0, reg: o.reg.id, a: P(0, W2, o.kc1), b: P(0, W2, o.kc0), n: [e.u2[0], e.u2[1]], comp: o.kc1 - o.kc0, z0: e.forro(o.kc0), z1: ALT.pe, ch: ch, v0: ini, v1: m.n, pinta: ch === 'pint', vaos: [] });
      });
      if (sob.leque) (function (o) {
        var ch = chDe(o.reg), m = O.de(ch), ini = m.n, f0 = e.forro(0);
        m.face(p3(0, W2, 0, 0), p3(W1, W2, 0, 0), p3(W1, W2, 0, ALT.pe), p3(0, W2, 0, ALT.pe), nU2, ESC[ch]);
        casa.tintas.push({ andar: 0, reg: o.reg.id, a: P(0, W2), b: P(W1, W2), n: [e.u2[0], e.u2[1]], comp: W1, z0: 0, z1: ALT.pe, ch: ch, v0: ini, v1: m.n, pinta: ch === 'pint', vaos: [] });
        q = P(W1 + 0.05, (o.kb + W2) / 2);
        if (A0.comodoEm(q[0], q[1]) === o.reg) { ini = m.n; m.face(p3(W1, o.kb, 0, 0), p3(W1, W2, 0, 0), p3(W1, W2, 0, ALT.pe), p3(W1, o.kb, 0, ALT.pe), nU1, ESC[ch]);
          casa.tintas.push({ andar: 0, reg: o.reg.id, a: P(W1, W2), b: P(W1, o.kb), n: [e.u1[0], e.u1[1]], comp: W2 - o.kb, z0: 0, z1: ALT.pe, ch: ch, v0: ini, v1: m.n, pinta: ch === 'pint', vaos: [] }); }
        q = P(0, (o.kb + W2) / 2, 0.05);
        if (A0.comodoEm(q[0], q[1]) === o.reg) m.face(p3(0, o.kb, 0, 0), p3(0, W2, 0, 0), p3(0, W2, 0, f0), p3(0, o.kb, 0, f0), nD2, ESC[ch]);
      })(sob.leque);
      casa.luz[0].push([P(W1, 0)[0], P(W1, 0)[1], P(W1, W2)[0], P(W1, W2)[1]], [P(W1, W2)[0], P(W1, W2)[1], P(0, W2, e.len2)[0], P(0, W2, e.len2)[1]]);
    })();
    /* corrimãos (fotos): no 2º lance, barra branca chata e larga que sai alta de um montante em cima do leque e chega baixa num montante
       curto perto do meio do lance (ela é menos inclinada que os degraus), com uma barra fina paralela; no 1º lance, peça separada:
       montante no piso (sapata preta) e um tubo redondo grosso e curto até o canto */
    function poste(p, alt, semBase) { tb.caixa(p[0] - 0.017, p[1] - 0.017, p[2], p[0] + 0.017, p[1] + 0.017, p[2] + alt - 0.01, 1, 15); if (!semBase) fe.caixa(p[0] - 0.034, p[1] - 0.034, p[2], p[0] + 0.034, p[1] + 0.034, p[2] + 0.012, 1, 47); }
    function barraChata(pa, pb, perp, larg, alt) {                   // barra de seção retangular entre dois pontos [x, y, z]: `larg` na horizontal, `alt` na vertical
      var hx = perp[0] * larg / 2, hy = perp[1] * larg / 2;
      function c(p, sx, sz) { return [p[0] + hx * sx, p[1] + hy * sx, p[2] + sz * alt / 2]; }
      tb.face(c(pa, -1, -1), c(pb, -1, -1), c(pb, -1, 1), c(pa, -1, 1), [-perp[0], -perp[1], 0], 1); tb.face(c(pa, 1, -1), c(pb, 1, -1), c(pb, 1, 1), c(pa, 1, 1), [perp[0], perp[1], 0], 1);
      tb.face(c(pa, -1, 1), c(pb, -1, 1), c(pb, 1, 1), c(pa, 1, 1), [0, 0, 1], 1); tb.face(c(pa, -1, -1), c(pb, -1, -1), c(pb, 1, -1), c(pa, 1, -1), [0, 0, -1], 1);
      tb.face(c(pa, -1, -1), c(pa, 1, -1), c(pa, 1, 1), c(pa, -1, 1), [pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]], 1); tb.face(c(pb, -1, -1), c(pb, 1, -1), c(pb, 1, 1), c(pb, -1, 1), [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], 1);
    }
    function grade(pontos, alt, passoPoste, semBase) {              // guarda de tubo (vão do 2º andar): pontos [[x, y, z do piso], ...]
      var k, q, n, t, pa, pb, l;
      for (k = 0; k + 1 < pontos.length; k++) {
        pa = pontos[k]; pb = pontos[k + 1]; l = hyp(pb[0] - pa[0], pb[1] - pa[1]); if (l < 0.02) continue;
        tb.tubo([pa[0], pa[1], pa[2] + alt], [pb[0], pb[1], pb[2] + alt], 0.025, 12); tb.tubo([pa[0], pa[1], pa[2] + alt * 0.52], [pb[0], pb[1], pb[2] + alt * 0.52], 0.012, 6);
        n = Math.max(1, Math.round(l / passoPoste));
        for (q = k ? 1 : 0; q <= n; q++) { t = q / n; poste([pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t], alt, semBase); }
      }
    }
    var Bp = ESCADA.barra, Tp = ESCADA.tubo, gr = Math.max(0.03, e.g2 * 0.5 + 0.02), zc = (n1 + nw) * h, sP1 = 0.02, iP2 = clamp(Math.round(Bp.poste2 * n2), 1, n2 - 1), sP2 = (iP2 - 0.18) * r2;
    function zBar(kc) { return zc + Bp.alto + (kc - sP1) * Bp.inclinacao; }                                                     // topo da barra chata
    var sFim = sP2 + Bp.sobra + 0.1; while (sFim > sP2 + 0.05 && zBar(sFim) > ALT.pe - 0.08) sFim -= 0.02;                         // termina antes de bater no teto
    var B0 = p3(0, gr, sP1, zc), B2p = p3(0, gr, sP2, zc + iP2 * h);
    poste(B0, zBar(sP1) - Bp.espessura - B0[2] + 0.01, true); poste(B2p, zBar(sP2) - Bp.espessura - B2p[2] + 0.01, true);
    barraChata(p3(0, gr, sP1 - Bp.sobra, zBar(sP1 - Bp.sobra) - Bp.espessura / 2), p3(0, gr, sFim, zBar(sFim) - Bp.espessura / 2), e.u2, Bp.largura, Bp.espessura);
    tb.tubo([B0[0], B0[1], zBar(sP1) - Bp.fina], [B2p[0], B2p[1], Math.max(zBar(sP2) - Bp.fina, B2p[2] + 0.05)], 0.011, 6);
    var A0 = p3(e.g1 * 0.5 + 0.02, -e.len1 - 0.1, 0, 0), A1 = p3(e.g1 * 0.5 + 0.02, -0.06, 0, 0), LA = hyp(A1[0] - A0[0], A1[1] - A0[1]);
    poste(A0, Tp.alto + 0.01); tb.tubo([A0[0] - e.d1[0] * 0.05, A0[1] - e.d1[1] * 0.05, Tp.alto - 0.05 * Tp.inclinacao], [A1[0], A1[1], Tp.alto + LA * Tp.inclinacao], Tp.raio, 16);
    /* bordas da laje em volta do vão (onde não há parede nem a chegada da escada) */
    e.vao.forEach(function (r, kk) {
      retPts(r).forEach(function (p, ii, arr) {
        var q = arr[(ii + 1) % 4], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, nx = q[1] - p[1], ny = -(q[0] - p[0]), nl = hyp(nx, ny) || 1, outra = false;
        nx /= nl; ny /= nl;
        e.vao.forEach(function (o, jj) { if (jj !== kk && noRet(o, mx + nx * 0.03, my + ny * 0.03)) outra = true; });
        if (outra || an[1].solido(mx + nx * 0.06, my + ny * 0.06) || !an[1].comodoEm(mx + nx * 0.06, my + ny * 0.06)) return;
        if (distSeg(mx, my, e.pt.topo0[0], e.pt.topo0[1], e.pt.exT[0], e.pt.exT[1]) < 0.05) return;
        gd.pano(p[0], p[1], q[0], q[1], ALT.pe, ALT.andar, ALT.pe, ALT.andar, -nx, -ny, ep, 0, 0);
      });
    });
    /* guarda-corpo do vão no 2º andar (polilinha do croqui): o mesmo corrimão de tubo */
    if (e.corrimao) {
      (function (G) {                                                // fotos: montantes brancos com sapata preta, corrimão branco largo e duas barras intermediárias
        var pts = e.corrimao, n = pts.length, k, q, a, b, l, tx, ty, np, zb = ALT.andar, zt = zb + G.alto;
        for (k = 0; k + 1 < n; k++) {
          a = pts[k]; b = pts[k + 1]; l = hyp(b[0] - a[0], b[1] - a[1]); if (l < 0.05) continue; tx = (b[0] - a[0]) / l; ty = (b[1] - a[1]) / l;
          var s0 = k === 0 ? -G.sobra : -G.largura / 2, s1 = k === n - 2 ? l + G.sobra : l + G.largura / 2;          // nas pontas livres o corrimão passa um pouco do montante; nos cantos, fecha com o vizinho
          barraChata([a[0] + tx * s0, a[1] + ty * s0, zt - G.espessura / 2], [a[0] + tx * s1, a[1] + ty * s1, zt - G.espessura / 2], [-ty, tx], G.largura, G.espessura);
          G.barras.forEach(function (fr) { barraChata([a[0], a[1], zb + G.alto * fr], [b[0], b[1], zb + G.alto * fr], [-ty, tx], 0.018, 0.03); });
          np = Math.max(1, Math.round(l / G.passo));
          for (q = k ? 1 : 0; q <= np; q++) poste([a[0] + (b[0] - a[0]) * q / np, a[1] + (b[1] - a[1]) * q / np, zb], G.alto - G.espessura + 0.01);
        }
      })(ESCADA.guardaSup);
      for (i = 0; i + 1 < e.corrimao.length; i++) casa.colisao[1].push([e.corrimao[i][0], e.corrimao[i][1], e.corrimao[i + 1][0], e.corrimao[i + 1][1]]);
    }
    e.barra1.forEach(function (sg) { casa.colisao[0].push(sg); });
    e.barra2.forEach(function (sg) { casa.colisao[1].push(sg); });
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
  function portas(i, r, zb, z0, z1, modulo, chCorpo, chPorta, ladoDado) {   // armário com portas (frisos escuros entre elas) e puxadores
    var lado = ladoDado || ladoLivre(i, r), C = O.de(chCorpo || 'borracha'), Pm = O.de(chPorta || 'armario'), X = O.de('inox'), q = frenteLoc(C, r, lado, zb), n = Math.max(1, Math.round(q.L / modulo)), w = q.L / n, j;
    C.caixa(0.003, 0.016, z0, q.L - 0.003, q.D, z1 - 0.003, 1); C.em();
    frenteLoc(Pm, r, lado, zb); frenteLoc(X, r, lado, zb);
    if (ladoDado && z1 - z0 < 1.0) { Pm.caixa(0, 0.002, z0 - 0.003, 0.0035, q.D, z1 - 0.002, 1); Pm.caixa(q.L - 0.0035, 0.002, z0 - 0.003, q.L, q.D, z1 - 0.002, 1); Pm.caixa(0, 0.002, z0 - 0.003, q.L, q.D, z0, 1, 16 | 4); }   // cozinha: laterais e fundo brancos (o corpo escuro só aparece nos frisos)
    for (j = 0; j < n; j++) {
      if (ladoDado && z1 - z0 < 1.0) {                                  // cozinha (fotos): módulos de gavetas e de porta, puxadores de barra metálica
        var hz = j % 2 ? [z0, z1] : [z0, z0 + (z1 - z0) * 0.42, z0 + (z1 - z0) * 0.71, z1], gk, zb2, xa = j * w, xb = (j + 1) * w;
        for (gk = 0; gk + 1 < hz.length; gk++) {
          Pm.bloco(xa + 0.002, 0, hz[gk] + 0.002, xb - 0.002, 0.019, hz[gk + 1] - 0.002, 0.0025, 1);
          if (j % 2) { zb2 = z1 - 0.3; X.caixa(xa + 0.05, -0.03, zb2, xa + 0.062, -0.018, zb2 + 0.22, 1); X.caixa(xa + 0.05, -0.02, zb2 + 0.02, xa + 0.062, 0, zb2 + 0.032, 1); X.caixa(xa + 0.05, -0.02, zb2 + 0.19, xa + 0.062, 0, zb2 + 0.202, 1); }
          else { zb2 = hz[gk + 1] - 0.055; X.caixa(xa + w * 0.2, -0.03, zb2, xb - w * 0.2, -0.018, zb2 + 0.012, 1); X.caixa(xa + w * 0.24, -0.02, zb2, xa + w * 0.24 + 0.012, 0, zb2 + 0.012, 1); X.caixa(xb - w * 0.24 - 0.012, -0.02, zb2, xb - w * 0.24, 0, zb2 + 0.012, 1); }
        }
        continue;
      }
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
        r = encostar(i, r); lado = r.frente || ladoLivre(i, r); M = O.de('mad'); q = frenteLoc(M, r, lado, zb); M.em();
        if (q.L >= 3) {                                                // parede inteira de madeira (fotos da sala de cima): carvalho claro em réguas largas deitadas, com as juntas desencontradas
          var MC = O.de('madCarvalho'), JN = O.de('nogueira'), nr = Math.round((ALT.pe - 0.002) / 0.2), hr = (ALT.pe - 0.002) / nr, kr, xj;
          frenteLoc(MC, r, lado, zb); frenteLoc(JN, r, lado, zb);
          MC.bloco(0, 0, 0, q.L, q.D, ALT.pe - 0.002, 0.004, ESC.mad * 0.8, true);
          for (kr = 1; kr < nr; kr++) JN.caixa(0, -0.0012, kr * hr - 0.0016, q.L, 0, kr * hr + 0.0016, ESC.mad, 4);
          for (kr = 0; kr < nr; kr++) for (xj = 0.5 + (kr * 0.77) % 1.25; xj < q.L - 0.2; xj += 1.25) JN.caixa(xj - 0.0014, -0.0012, kr * hr, xj + 0.0014, 0, (kr + 1) * hr, ESC.mad, 4);
          MC.em(); JN.em();
        } else { frenteLoc(M, r, lado, zb); M.gira = true; M.bloco(0, 0, 0, q.L, q.D, ALT.pe - 0.002, 0.004, ESC.mad, true); M.gira = false; M.em(); }
        if (q.L >= 1.5) {
          var paredeToda = q.L >= 3, tw = paredeToda ? 1.12 : Math.min(1.46, q.L * 0.6), sc = q.L / 2, rk = null, B2;
          if (paredeToda) {                                             // fotos da sala de cima: a parede inteira é de madeira; a TV fica por cima do rack, com uma peça preta alta ao lado e três arandelas pequenas no alto
            mv.forEach(function (o) { if (!rk && o.estilo === 'escuro' && o.pts && o.pts.length > 1) { var rr = ret2(o.pts); if (Math.abs((lado === 'x0' || lado === 'x1' ? (rr.x0 + rr.x1) / 2 - (r.x0 + r.x1) / 2 : (rr.y0 + rr.y1) / 2 - (r.y0 + r.y1) / 2)) < 0.9) rk = rr; } });
            if (rk) sc = lado === 'x1' ? (rk.y0 + rk.y1) / 2 - r.y0 : lado === 'x0' ? r.y1 - (rk.y0 + rk.y1) / 2 : lado === 'y0' ? (rk.x0 + rk.x1) / 2 - r.x0 : r.x1 - (rk.x0 + rk.x1) / 2;
            sc = clamp(sc + (lado === 'x1' || lado === 'y0' ? 0.35 : -0.35), tw / 2 + 0.9, q.L - tw / 2 - 0.2);
            B2 = O.de('tela'); frenteLoc(B2, r, lado, zb); var sp = sc + (lado === 'x1' || lado === 'y0' ? -1 : 1) * (tw / 2 + 0.42); B2.bloco(sp - 0.23, -0.045, 0.98, sp + 0.23, 0, 1.86, 0.008, 1); B2.em();
            var Cr = O.de('cromo'), Lz = O.de('luzTeto'); frenteLoc(Cr, r, lado, zb); frenteLoc(Lz, r, lado, zb);
            [0.08, 0.4, 0.92].forEach(function (fr) { var sx = q.L * fr; Cr.caixa(sx - 0.02, -0.05, 2.2, sx + 0.02, 0, 2.24, 1); Cr.pecaLoc(new T3.CylinderGeometry(0.032, 0.026, 0.07, 14), sx, -0.075, 2.2); Lz.pecaLoc(new T3.CylinderGeometry(0.022, 0.022, 0.004, 12), sx, -0.075, 2.163); });
            Cr.em(); Lz.em();
          }
          M = O.de('tela'); frenteLoc(M, r, lado, zb); M.bloco(sc - tw / 2, -0.05, paredeToda ? 1.08 : 1.0, sc + tw / 2, -0.012, (paredeToda ? 1.08 : 1.0) + tw * 0.575, 0.006, 1); M.em();
          M = O.de('borracha'); frenteLoc(M, r, lado, zb); M.caixa(sc - 0.2, -0.014, 1.2, sc + 0.2, 0, 1.55, 1); M.em(); }
        return;
      }
      if (m.tipo === 'pia') {
        if (mv.some(function (o) { return o.tipo === 'caixa' && /bancada/i.test(String(o.id)) && noRet(ret2(o.pts), cx, cy); })) return;   // pia de cozinha: sai junto com a bancada
        /* banheiro (foto do banho social): bancada de granito presa na parede, cuba oval branca embutida, espelho em cima */
        r = encostar(i, r); lado = r.frente || ladoLivre(i, r);
        var G = O.de('granito'), eg = ESC.gran, zt = 0.86, reg = A.comodoEm(cx, cy), acab = (reg && ACABAMENTO[reg.id]) || {}, oval = [], kk;
        q = frenteLoc(G, r, lado, zb);
        var ea = Math.min(q.L * 0.36, 0.2), eb = Math.min(q.D * 0.3, 0.15), ex = q.L / 2, ey = q.D * 0.48;
        for (kk = 0; kk < 20; kk++) oval.push([ex + Math.cos(kk * 0.314159) * ea, ey + Math.sin(kk * 0.314159) * eb]);
        G.chapa([[-0.02, -0.02], [q.L + 0.02, -0.02], [q.L + 0.02, q.D], [-0.02, q.D]], zt, true, function (x, y) { return [x * eg, y * eg]; }, oval);
        G.caixa(-0.02, -0.02, zt - 0.11, q.L + 0.02, 0, zt, eg, 4 | 1 | 2 | 16); G.caixa(-0.02, 0, zt - 0.03, 0, q.D, zt, eg, 1 | 16); G.caixa(q.L, 0, zt - 0.03, q.L + 0.02, q.D, zt, eg, 2 | 16);
        G.caixa(-0.02, q.D - 0.02, zt, q.L + 0.02, q.D, zt + 0.09, eg, 4 | 1 | 2 | 32); G.em();
        M = O.de('louca'); frenteLoc(M, r, lado, zb);
        var an = [[1, 0], [0.93, 0.045], [0.72, 0.095], [0.36, 0.118], [0.08, 0.124]], ia, ib, pA, pB, c0, s0, c1, s1;
        for (ia = 0; ia + 1 < an.length; ia++) for (ib = 0; ib < 20; ib++) {
          c0 = Math.cos(ib * 0.314159); s0 = Math.sin(ib * 0.314159); c1 = Math.cos((ib + 1) * 0.314159); s1 = Math.sin((ib + 1) * 0.314159); pA = an[ia]; pB = an[ia + 1];
          M.face([ex + c0 * ea * pA[0], ey + s0 * eb * pA[0], zt - pA[1]], [ex + c1 * ea * pA[0], ey + s1 * eb * pA[0], zt - pA[1]], [ex + c1 * ea * pB[0], ey + s1 * eb * pB[0], zt - pB[1]], [ex + c0 * ea * pB[0], ey + s0 * eb * pB[0], zt - pB[1]], [-(c0 + c1), -(s0 + s1), 1.2], 1);
        }
        M.em();
        var tp = ptLoc(r, lado, q.L / 2, q.D - 0.05); torneira(O.de('cromo'), angFrente(lado), tp[0], tp[1], zb + zt, 0.13, 0.11);
        [-0.1, 0.1].forEach(function (dxk) { var pk = ptLoc(r, lado, q.L / 2 + dxk, q.D - 0.05); O.de('cromo').peca(new T3.CylinderGeometry(0.02, 0.024, 0.045, 12), pk[0], pk[1], zb + zt + 0.022); });
        /* espelho em cima da bancada (moldura dourada trabalhada no banho social; simples nos outros) */
        var mw = Math.max(0.5, Math.min(0.75, q.L + 0.2)), mz0 = 1.08, mz1 = 1.92, mo = acab.espelho === 'dourado' ? 0.085 : 0.02, Fm = O.de(acab.espelho === 'dourado' ? 'dourado' : 'alu'), Em = O.de('espelho'), eo = 1 / 0.17;
        frenteLoc(Fm, r, lado, zb); frenteLoc(Em, r, lado, zb);
        var mx0 = q.L / 2 - mw / 2, mx1 = q.L / 2 + mw / 2, myp = q.D - (acab.espelho === 'dourado' ? 0.035 : 0.012);
        Fm.gira = false; Fm.caixa(mx0 - mo, myp, mz0 - mo, mx0, q.D, mz1 + mo, eo, 4 | 1 | 2 | 16 | 32); Fm.caixa(mx1, myp, mz0 - mo, mx1 + mo, q.D, mz1 + mo, eo, 4 | 1 | 2 | 16 | 32);
        Fm.gira = true; Fm.caixa(mx0, myp, mz0 - mo, mx1, q.D, mz0, eo, 4 | 16 | 32); Fm.caixa(mx0, myp, mz1, mx1, q.D, mz1 + mo, eo, 4 | 16 | 32); Fm.gira = false;
        Em.quad([mx0, q.D - 0.008, mz0], [mx1, q.D - 0.008, mz0], [mx1, q.D - 0.008, mz1], [mx0, q.D - 0.008, mz1], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        Fm.em(); Em.em();
        var en = lado === 'x0' ? [-1, 0] : lado === 'x1' ? [1, 0] : lado === 'y0' ? [0, -1] : [0, 1], ec = ptLoc(r, lado, q.L / 2, q.D - 0.008);
        casa.espelhos.push({ x: ec[0], y: ec[1], z: zb + (mz0 + mz1) / 2, nx: en[0], ny: en[1], larg: mw, alt: mz1 - mz0, andar: i });
        bloquear(r); return;
      }
      /* ---- caixas ---- */
      if (est === 'papel') { r = encostar(i, r); M = O.de('papelQ'); M.caixa(r.x0, r.y0, zb + 0.076, r.x1, r.y1, zb + ALT.pe - 0.056, ESC.papelQ, 15); return; }   // papel de parede estampado (estampa própria)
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
      if (est === 'escuro') {                                          // rack preto baixo e comprido (fotos da sala de cima), com um friso claro
        M = O.de('preto'); M.bloco(r.x0, r.y0, zb + 0.07, r.x1, r.y1, zb + 0.4, 0.006, 1); O.de('borracha').caixa(r.x0 + 0.04, r.y0 + 0.04, zb, r.x1 - 0.04, r.y1 - 0.04, zb + 0.07, 1, 15);
        O.de('inox').caixa(r.x0 - 0.002, r.y0 - 0.002, zb + 0.225, r.x1 + 0.002, r.y1 + 0.002, zb + 0.24, 1, 15); bloquear(r); return; }
      if (/bancada/i.test(id) || (/arm/i.test(id) && A.comodoEm(cx, cy) && A.comodoEm(cx, cy).piso === 30)) {
        /* cozinha (fotos): armário de baixo branco com tampo de madeira escura; no trecho da pia, bancada de granito com cuba de inox,
           aberta por baixo; em cima, armários aéreos brancos com nichos de madeira */
        r = encostar(i, r); lado = r.frente || ladoLivre(i, r);
        var Gk = O.de('granito'), Nk = O.de('laminado'), Ak = O.de('armario'), Ik = O.de('inox'), egk = ESC.gran, emk = ESC.mad, cub = null, g0 = 0, g1 = 0, zc = 0.9, partes = [], pk, x0k, x1k;
        function locDe(X, Y) { return lado === 'y0' ? [X - r.x0, Y - r.y0] : lado === 'y1' ? [r.x1 - X, r.y1 - Y] : lado === 'x1' ? [Y - r.y0, r.x1 - X] : [r.y1 - Y, X - r.x0]; }
        q = frenteLoc(Gk, r, lado, zb); [Nk, Ak, Ik].forEach(function (mm) { frenteLoc(mm, r, lado, zb); });
        pias.forEach(function (p) {
          var pc = ret2(p.pts), a0 = locDe(pc.x0, pc.y0), a1 = locDe(pc.x1, pc.y1);
          if (!noRet(r, (pc.x0 + pc.x1) / 2, (pc.y0 + pc.y1) / 2)) return;
          cub = { x0: clamp(Math.min(a0[0], a1[0]), 0.08, q.L - 0.3), x1: clamp(Math.max(a0[0], a1[0]), 0.3, q.L - 0.08), y0: Math.max(0.08, Math.min(a0[1], a1[1])), y1: Math.min(q.D - 0.1, Math.max(a0[1], a1[1])) };
        });
        if (cub) { g0 = Math.max(0, cub.x0 - 0.55); g1 = Math.min(q.L, cub.x1 + 0.45); if (g0 < 0.4) g0 = 0; if (q.L - g1 < 0.4) g1 = q.L; }
        if (g0 > 0) partes.push([0, g0]); if (g1 < q.L || !cub) partes.push([cub ? g1 : 0, q.L]);
        /* armário de baixo com tampo laminado imitando madeira escura, em dois níveis: um ressalto mais alto junto do granito (fotos) */
        var niveis = [];
        partes.forEach(function (pt) {
          if (pt[1] - pt[0] < 0.2) return;
          var junto = cub && Math.abs(pt[1] - g0) < 1e-6, depois = cub && Math.abs(pt[0] - g1) < 1e-6, res = Math.min(0.62, (pt[1] - pt[0]) * 0.45);
          if (junto && pt[1] - pt[0] > 1.0) niveis.push([pt[0], pt[1] - res, 0.84], [pt[1] - res, pt[1], 0.95]);
          else if (depois && pt[1] - pt[0] > 1.0) niveis.push([pt[0], pt[0] + res, 0.95], [pt[0] + res, pt[1], 0.84]);
          else niveis.push([pt[0], pt[1], 0.84]);
        });
        niveis.forEach(function (pt) {
          var c0 = ptLoc(r, lado, pt[0], 0), c1 = ptLoc(r, lado, pt[1], q.D);
          portas(i, { x0: Math.min(c0[0], c1[0]), y0: Math.min(c0[1], c1[1]), x1: Math.max(c0[0], c1[0]), y1: Math.max(c0[1], c1[1]) }, zb, 0.2, pt[2], 0.5, null, null, lado);
        });
        Nk.gira = false; frenteLoc(Nk, r, lado, zb);
        niveis.forEach(function (pt) { var c0 = ptLoc(r, lado, pt[0], 0), c1 = ptLoc(r, lado, pt[1], q.D - 0.03); casa.apoios[i].push({ x0: Math.min(c0[0], c1[0]), y0: Math.min(c0[1], c1[1]), x1: Math.max(c0[0], c1[0]), y1: Math.max(c0[1], c1[1]), z: pt[2] + 0.04, folga: 0.55 }); });   // tampo da bancada: apoio para peças pequenas (etapa 3B)
        niveis.forEach(function (pt) { Nk.bloco(pt[0], -0.025, pt[2], pt[1], q.D, pt[2] + 0.04, 0.004, emk); Nk.caixa(pt[0], q.D - 0.02, pt[2] + 0.04, pt[1], q.D, pt[2] + 0.1, emk, 4 | 1 | 2 | 32); });
        partes.forEach(function (pt) {                                   // armário suspenso (fotos): fica um vão embaixo; nas pontas de cada trecho, um pé de painel de madeira
          if (pt[1] - pt[0] < 0.2) return;
          Nk.caixa(pt[0] + 0.004, 0.05, 0, pt[0] + 0.024, q.D, 0.2, emk, 1 | 2 | 4); Nk.caixa(pt[1] - 0.024, 0.05, 0, pt[1] - 0.004, q.D, 0.2, emk, 1 | 2 | 4);
        });
        [Gk, Nk, Ak, Ik].forEach(function (mm) { frenteLoc(mm, r, lado, zb); });   // portas() mexe no referencial destas malhas: repõe
        if (cub) {                                                       // granito com cuba
          menosRet([[[g0, -0.025], [g1, -0.025], [g1, q.D], [g0, q.D]]], cub).forEach(function (pp) { Gk.chapa(pp, zc, true, function (x, y) { return [x * egk, y * egk]; }); });
          Gk.caixa(g0, -0.025, zc - 0.1, g1, -0.005, zc, egk, 4 | 1 | 2 | 16); Gk.caixa(g0, -0.005, zc - 0.03, g1, q.D, zc, egk, 1 | 2 | 16); Gk.caixa(g0, q.D - 0.02, zc, g1, q.D, zc + 0.1, egk, 4 | 1 | 2 | 32);
          var zf = zc - 0.17;
          Ik.pano(cub.x0, cub.y0, cub.x1, cub.y0, zf, zc, zf, zc, 0, 1, 1, 0, 0); Ik.pano(cub.x0, cub.y1, cub.x1, cub.y1, zf, zc, zf, zc, 0, -1, 1, 0, 0);
          Ik.pano(cub.x0, cub.y0, cub.x0, cub.y1, zf, zc, zf, zc, 1, 0, 1, 0, 0); Ik.pano(cub.x1, cub.y0, cub.x1, cub.y1, zf, zc, zf, zc, -1, 0, 1, 0, 0);
          Ik.chapa(retPts(cub), zf, true); Ik.caixa(cub.x0 - 0.012, cub.y0 - 0.012, zf - 0.012, cub.x1 + 0.012, cub.y1 + 0.012, zc - 0.03, 1, 15 | 16);
          pk = ptLoc(r, lado, (cub.x0 + cub.x1) / 2, cub.y1 + 0.06); torneira(O.de('cromo'), angFrente(lado), pk[0], pk[1], zb + zc, 0.3, 0.17);
          O.de('plastico').em(r.x0, r.y0, zb, 0); pk = ptLoc(r, lado, (cub.x0 + cub.x1) / 2, (cub.y0 + cub.y1) / 2); O.de('plastico').em();
          O.de('plastico').tubo([pk[0], pk[1], zb + zf - 0.012], [pk[0], pk[1], zb + 0.45], 0.022, 8);
        }
        /* aéreos: nicho de madeira embaixo, portas brancas em cima */
        var za = 1.42, zn = 1.62, zt2 = 2.24, da = 0.33, coifa = q.L > 2.2 ? 0.62 : 0, La = q.L - coifa, nd = Math.max(1, Math.round(La / 0.75)), wd = La / nd, jd, zp, xm, Bk = O.de('borracha');
        frenteLoc(Bk, r, lado, zb); [Gk, Nk, Ak, Ik].forEach(function (mm) { frenteLoc(mm, r, lado, zb); });
        Nk.gira = false; Nk.caixa(0, q.D - da, za, La, q.D, za + 0.018, emk); Nk.caixa(0, q.D - da, zn - 0.018, La, q.D, zn, emk); Nk.caixa(0, q.D - 0.016, za, La, q.D, zn, emk, 4);
        for (jd = 0; jd <= nd; jd++) { xm = clamp(jd * wd - 0.009, 0, La - 0.018); Nk.caixa(xm, q.D - da, za, xm + 0.018, q.D, zn, emk); }
        for (jd = 0; jd < nd; jd++) {
          zp = nd >= 3 && jd % 3 === 1 ? zn + 0.3 : zn;                 // um módulo com nicho alto aberto (porta só em cima), como nas fotos
          if (zp > zn) { Nk.caixa(jd * wd, q.D - 0.016, zn, (jd + 1) * wd, q.D, zp, emk, 4); Nk.caixa(jd * wd, q.D - da, zn, jd * wd + 0.018, q.D, zp, emk); Nk.caixa((jd + 1) * wd - 0.018, q.D - da, zn, (jd + 1) * wd, q.D, zp, emk); Nk.caixa(jd * wd, q.D - da, zp - 0.018, (jd + 1) * wd, q.D, zp, emk); }
          Bk.caixa(jd * wd + 0.004, q.D - da + 0.02, zp, (jd + 1) * wd - 0.004, q.D, zt2 - 0.003, 1);
          Ak.bloco(jd * wd + 0.002, q.D - da, zp + 0.002, (jd + 1) * wd - 0.002, q.D - da + 0.02, zt2, 0.0025, 1);
          Ik.caixa(jd * wd + wd * 0.16, q.D - da - 0.03, zp + 0.06, (jd + 1) * wd - wd * 0.16, q.D - da - 0.018, zp + 0.072, 1); Ik.caixa(jd * wd + wd * 0.2, q.D - da - 0.02, zp + 0.06, jd * wd + wd * 0.2 + 0.012, q.D - da, zp + 0.072, 1); Ik.caixa((jd + 1) * wd - wd * 0.2 - 0.012, q.D - da - 0.02, zp + 0.06, (jd + 1) * wd - wd * 0.2, q.D - da, zp + 0.072, 1);
        }
        if (coifa) { Ik.bloco(La + 0.04, q.D - 0.48, 1.5, q.L - 0.04, q.D, 1.555, 0.008, 1); Ik.caixa(La + 0.2, q.D - 0.26, 1.555, q.L - 0.2, q.D, zt2, 1); Bk.caixa(La + 0.07, q.D - 0.45, 1.497, q.L - 0.07, q.D - 0.03, 1.5, 1, 16); }   // coifa no fim da bancada
        Bk.em();
        [Gk, Nk, Ak, Ik].forEach(function (mm) { mm.em(); });
        bloquear(r); return;
      }
      if (/console/i.test(id) && (MOBILIA[(A.comodoEm(cx, cy) || {}).id] || []).some(function (L) { return L.item === 'aparador_cafe'; })) return;   // base 3: o console do croqui É o aparador do café (peça solta da arrumação padrão)
      if (/console/i.test(id)) {                                       // console do croqui (junto à porta da varanda): tampo e pés de madeira
        M = O.de('mad'); lado = ladoLivre(i, r); q = frenteLoc(M, r, lado, zb);
        M.bloco(0, 0, 0.76, q.L, q.D, 0.8, 0.004, ESC.mad); M.bloco(0.02, 0.02, 0, 0.06, q.D - 0.02, 0.76, 0.004, ESC.mad, true); M.bloco(q.L - 0.06, 0.02, 0, q.L - 0.02, q.D - 0.02, 0.76, 0.004, ESC.mad, true); M.em();
        bloquear(r); return;
      }
      if (Math.min(w, d) < 0.09) { O.de('armario').caixa(r.x0, r.y0, zb, r.x1, r.y1, zb + 1.0, 1, 47); return; }
      if (/arm/i.test(id)) { portas(i, r, zb, 0.08, Math.max(w, d) > 1.8 ? 2.42 : 2.2, 0.48); O.de('borracha').caixa(r.x0 + 0.03, r.y0 + 0.03, zb, r.x1 - 0.03, r.y1 - 0.03, zb + 0.08, 1, 15); bloquear(r); return; }
      portas(i, r, zb, 0.08, 0.9, 0.5); bloquear(r);
    });

    /* ---- ar-condicionado de janela onde o croqui anota "ar-cond." (fotos: aparelho bege no alto, atravessando a parede) ---- */
    (A.andar.rotulos || []).forEach(function (ro) {
      if (!ro || !ro.pts || !ro.pts[0] || !/ar-cond/i.test(String(ro.texto || ''))) return;
      var x = ro.pts[0][0], y = ro.pts[0][1], best = null, bd = 0.75;
      A.faces.forEach(function (f) {
        if (!f.frente || f.comp < 1.0) return;
        var s = clamp((x - f.a[0]) * f.tx + (y - f.a[1]) * f.ty, 0.5, f.comp - 0.5), dd = hyp(f.a[0] + f.tx * s - x, f.a[1] + f.ty * s - y);
        if (dd < bd && (x - f.a[0]) * f.nx + (y - f.a[1]) * f.ny > -0.05) { bd = dd; best = { f: f, s: s }; }
      });
      if (!best) return;
      if ((MOBILIA[best.f.frente.id] || []).some(function (L) { return L.peca === 'split'; })) return;   // onde a arrumação põe um split, não há ar de janela
      var f = best.f, s0 = best.s, livre = true, w = 0.31, z0 = 1.98, z1 = 2.38, px = f.a[0] + f.tx * s0, py = f.a[1] + f.ty * s0, fora = !A.comodoEm(px - f.nx * (casa.T + 0.25), py - f.ny * (casa.T + 0.25)) && !A.solido(px - f.nx * (casa.T + 0.25), py - f.ny * (casa.T + 0.25));
      f.vaos.forEach(function (o) { if (s0 + w + 0.1 > o.s0 && s0 - w - 0.1 < o.s1 && o.v.z1 > 1.9) livre = false; });
      if (!livre) return;
      var Pm = O.de('acBege').em(f.a[0], f.a[1], zb, graus(f.tx, f.ty)), B = O.de('borracha').em(f.a[0], f.a[1], zb, graus(f.tx, f.ty)), k;
      Pm.bloco(s0 - w, 0, z0, s0 + w, 0.07, z1, 0.012, 1);                                  // frente, por dentro (y local = para dentro do cômodo)
      for (k = 0; k < 5; k++) B.caixa(s0 - w + 0.2, 0.07, z0 + 0.1 + k * 0.055, s0 + w - 0.03, 0.073, z0 + 0.112 + k * 0.055, 1, 8);
      B.caixa(s0 - w + 0.03, 0.07, z0 + 0.04, s0 - w + 0.17, 0.073, z1 - 0.04, 1, 8);
      if (fora) { Pm.bloco(s0 - w + 0.02, -casa.T - 0.4, z0 + 0.02, s0 + w - 0.02, 0, z1 - 0.02, 0.01, 1); for (k = 0; k < 6; k++) B.caixa(s0 - w + 0.05, -casa.T - 0.403, z0 + 0.06 + k * 0.05, s0 + w - 0.05, -casa.T - 0.4, z0 + 0.075 + k * 0.05, 1, 4); }
      Pm.em(); B.em();
    });
  });
  mobiliaDasFotos(casa, { ladoLivre: ladoLivre, frenteLoc: frenteLoc, ptLoc: ptLoc, encostar: encostar, torneira: torneira, torno: torno, angFrente: angFrente });
}

/* =====================================================================================================
   MOBÍLIA DAS FOTOS — TABELA POR CÔMODO  (é aqui que se ajusta quando chegarem mais fotos e vídeos)

   Nada tem coordenada fixa: cada linha diz O QUE é e ONDE fica em relação ao cômodo; a posição sai da geometria atual.
   Se a parede andar, o móvel acompanha; se não couber, ou cair em cima de porta, escada ou de outro móvel, ele some.

     parede: [lado, qual]  lado = em que parede do cômodo encosta: 'N' norte, 'S' sul, 'L' leste, 'O' oeste
                           qual = se houver mais de uma parede desse lado: a mais ao 'N' | 'S' | 'L' | 'O', ou a 'maior'
     ponta, dist           de que ponta da parede se mede ('N' | 'S' | 'L' | 'O' | 'centro') e a quantos metros dela
     larg, prof            tamanho ao longo da parede e para dentro do cômodo (metros)
     desliza               se não couber ali, pode escorregar pela parede até tantos metros, para longe da ponta
     frente: id            de frente para outro item (id de uma linha anterior, ou 'croqui:<tipo>' para um móvel do croqui)
     entre: [id, id]       no chão, no meio de dois itens

   O que já vem do croqui (`moveis`: bancada, armários, tanque, louças, console, painel e rack de cima, espelho do quarto de cima,
   papel de parede do Quarto Letícia) NÃO entra aqui: é desenhado na parte anterior, na posição do croqui.
   ===================================================================================================== */
var ACABAMENTO = { banho_social: { espelho: 'dourado' } };                // detalhes por cômodo que mudam o desenho de um móvel do croqui
var MOBILIA = {
  sala: [
    { item: 'papel', parede: ['L', 'maior'], estampa: 'papelS' },                                     // papel de parede da parede leste (foto antiga); contorna o vão da circulação e segue até o canto da escada
    { item: 'painel_tv', id: 'tv', parede: ['O', 'N'], ponta: 'S', dist: 0.05, larg: 1.6, prof: 0.42 },   // painel de madeira com prateleira, gavetas e TV
    { item: 'aparador_cafe', parede: ['S', 'N'], ponta: 'O', dist: 0.32, larg: 1.05, prof: 0.36 },   // cantinho do café: aparador de vidro sob a escada (foto); se o croqui tiver o `m_console`, fica no lugar dele
    { item: 'mesinha', id: 'mesinha', aoPe: 0.5, parede: ['L', 'maior'], ponta: 'S', dist: 0.05, larg: 0.55, prof: 0.4 },   // mesinha vermelha com abajur ao pé da escada, de costas para a parede do lado dela, a `aoPe` metros do 1º degrau ou logo depois do vão (foto); sem escada, vale a `parede`
    { item: 'lanterna_parede', parede: ['L', 'maior'], ponta: 'S', dist: 0.2 },                         // lanterna branca pendurada num suporte de ferro, no canto da parede do papel por cima do leque (foto)
    { item: 'quadros_escada', palavras: ['AMIGOS', 'FAMILIA', 'AMIGOS'] },                              // molduras brancas na parede preta atrás do lance (fotos): palavras simples e figuras sem rosto
    { item: 'lustre_globo' },                                                                         // pendente de globo de vidro no lugar do plafon da sala mais longe da escada (foto)
    { item: 'sofa', id: 'sofa2', lugares: 2, parede: ['N', 'N'], ponta: 'O', dist: 0 },               // 2 lugares em L, na parede da varanda
    { item: 'sofa', id: 'sofa3', lugares: 3, frente: 'tv', passagem: 0.45 },                          // 3 lugares de frente para a TV, sem fechar a passagem para a porta da varanda
    { item: 'tapete', entre: ['tv', 'sofa3'], larg: 1.9, prof: 1.4 }                                  // tapete felpudo bege
  ],
  cozinha: [
    { item: 'geladeira', parede: ['L', 'S'], ponta: 'S', dist: 0, larg: 0.7, prof: 0.68, desliza: 3 },   // do lado oposto à bancada, logo depois da porta
    { item: 'maquina', parede: ['O', 'maior'], ponta: 'N', dist: 0.02, larg: 0.6, prof: 0.63, desliza: 1.6, semFolga: true } // máquina de lavar na área de serviço, ao lado do tanque
  ],
  /* ---- os três quartos (etapa 4, parte 2), pelas imagens de referência. `peca` = móvel de chão encostado numa parede; `na_parede` = peça de
     parede (z = altura da base; `frenteDe` alinha com outro item); `em_cima` = peça pequena sobre o tampo de outra; parede ['D'] = a inclinada ---- */
  suite: [
    { item: 'plafon_led' },
    { item: 'peca', peca: 'cama_ponte', id: 'cama', m: 1, parede: ['L', 'maior'], ponta: 'N', dist: 0.03, larg: 2.3, prof: 2.0, desliza: 0.15 },   // cama embutida na marcenaria, entre a porta do banho e o chanfro
    { item: 'na_parede', peca: 'painel_ripado', parede: ['O', 'maior'], frenteDe: 'cama', z: 0.07, larg: 1.8 },   // de frente para a cama: ripado de meia altura e a TV por cima
    { item: 'na_parede', peca: 'tv_parede', parede: ['O', 'maior'], frenteDe: 'cama', z: 1.12 },
    { item: 'na_parede', peca: 'prateleira_fotos', m: 2, parede: ['S', 'maior'], ponta: 'L', dist: 1.05, z: 1.7 },
    { item: 'na_parede', peca: 'prateleira_fotos', m: 1, parede: ['S', 'maior'], ponta: 'L', dist: 1.05, z: 1.22 },
    { item: 'na_parede', peca: 'espelho_corpo', parede: ['S', 'maior'], ponta: 'L', dist: 0.35, z: 0.3 },
    { item: 'na_parede', peca: 'prateleira_fotos', m: 1, parede: ['D'], ponta: 'centro', z: 1.35 },
    { item: 'na_parede', peca: 'split', parede: ['D'], ponta: 'centro' }
  ],
  quarto_sup: [
    { item: 'plafon_led' },
    { item: 'peca', peca: 'roupeiro_abrir5', id: 'roupeiro', parede: ['S', 'maior'], ponta: 'O', dist: 0, larg: 1.68, prof: 0.55 },   // armário de 5 portas sob medida: 5 folhas de 32 cm no vão de 1,68 m entre o pilar e a porta (no catálogo a peça nasce com 2,15 m)
    { item: 'peca', peca: 'cama_ponte', id: 'cama', m: 2, parede: ['O', 'maior'], ponta: 'N', dist: 0.03, larg: 2.2, prof: 1.95, desliza: 0.2 },
    { item: 'na_parede', peca: 'tijolinho', parede: ['S', 'maior'], frenteDe: 'roupeiro', z: 2.31, larg: 1.68, alt: 0.26 },       // quina decorada: tijolinho por cima do guarda-roupa…
    { item: 'na_parede', peca: 'tijolinho', parede: ['O', 'maior'], ponta: 'S', dist: 0.02, z: 0.06, larg: 0.7, alt: 2.5 },        // …e dobrando o canto até a cama
    { item: 'na_parede', peca: 'prateleira_fotos', m: 3, parede: ['O', 'maior'], ponta: 'S', dist: 0.11, z: 1.05, larg: 0.5 },
    { item: 'na_parede', peca: 'prateleira_fotos', m: 3, parede: ['O', 'maior'], ponta: 'S', dist: 0.11, z: 1.6, larg: 0.5 },
    { item: 'na_parede', peca: 'painel_ripado', parede: ['L', 'maior'], ponta: 'N', dist: 0.02, z: 0.07, larg: 2.4 },   // ripado comprido na metade de baixo da parede da TV (depois da folha da porta)
    { item: 'na_parede', peca: 'tv_parede', parede: ['L', 'maior'], frenteDe: 'cama', z: 1.14 },
    { item: 'na_parede', peca: 'espelho_corpo', c: 'clara', parede: ['L', 'maior'], ponta: 'S', dist: 0.95, z: 0.35, larg: 0.36 },   // moldura clara, como na referência
    { item: 'na_parede', peca: 'prateleira_fotos', m: 1, parede: ['L', 'maior'], ponta: 'N', dist: 0.03, z: 1.78, larg: 0.5 },
    { item: 'na_parede', peca: 'prateleira_fotos', m: 2, parede: ['L', 'maior'], ponta: 'N', dist: 0.03, z: 1.32, larg: 0.5 },
    { item: 'na_parede', peca: 'split', parede: ['N', 'maior'], ponta: 'O', dist: 0.48 }
  ],
  quarto2: [
    { item: 'persiana' },                                                                             // persiana vertical preta na porta de correr
    { item: 'pendente', cor: 'marinho', luz: true, pot: 0.16 },                                        // pendente azul-marinho; a luz do quarto fica mais baixa para o azul dos LEDs aparecer
    { item: 'cama_lado', peca: 'cama_solteiro', id: 'cama', m: 4, parede: ['S', 'maior'], ponta: 'L', dist: 0, cabeca: 'L' },   // cama de lado na parede sul, cabeceira para o lado da porta de correr
    { item: 'peca', peca: 'escrivaninha', id: 'mesa', m: 2, parede: ['O', 'maior'], ponta: 'N', dist: 0.86, larg: 1.1, prof: 0.55, desliza: 0.3, ou: [{ parede: ['S', 'maior'], ponta: 'O', dist: 0, desliza: 0.1 }] },   // parede oeste, depois da passagem da porta; se não couber ali (coluna), no canto da parede sul
    { item: 'em_cima', peca: 'pc_mesa', m: 2, sobre: 'mesa', u: 0.5, v: 0.5 },
    { item: 'cadeira_de', peca: 'cadeira_gamer', c: 'branco', mesa: 'mesa' },
    { item: 'na_parede', peca: 'prateleira_led', paredeDe: 'mesa', frenteDe: 'mesa', z: 1.45, larg: 1.1 },
    { item: 'na_parede', peca: 'prateleira_led', paredeDe: 'mesa', frenteDe: 'mesa', z: 1.87, larg: 1.1 },
    { item: 'luz_led', de: 'mesa', z: 1.75, pot: 4.6, dist: 0.85 },                                                // a fita de LED é luz de verdade neste quarto (acende de noite, enquanto houver prateleira de LED nele)
    { item: 'na_parede', peca: 'poster', m: 1, parede: ['S', 'maior'], ponta: 'L', dist: 0.62, z: 1.74 },
    { item: 'na_parede', peca: 'poster', m: 2, parede: ['S', 'maior'], ponta: 'L', dist: 1.1, z: 1.74 },
    { item: 'na_parede', peca: 'poster', m: 3, parede: ['S', 'maior'], ponta: 'L', dist: 0.62, z: 1.08 },
    { item: 'na_parede', peca: 'poster', m: 4, parede: ['S', 'maior'], ponta: 'L', dist: 1.1, z: 1.08 },
    { item: 'em_cima', peca: 'pelucia', sobre: 'cama', u: 0.5, v: 0.36 },
    { item: 'tapete_ao_lado', de: 'cama', larg: 1.6, prof: 1.0, c: 'marinho' },
    { item: 'peca', peca: 'comoda', id: 'comoda', parede: ['N', 'maior'], ponta: 'O', dist: 1.0, larg: 1.2, prof: 0.45, desliza: 0.3 },   // depois da folha da porta
    { item: 'na_parede', peca: 'tv_parede', m: 2, parede: ['N', 'maior'], frenteDe: 'comoda', z: 1.12 },
    { item: 'em_cima', peca: 'luminaria_estrela', sobre: 'comoda', u: 0.86, v: 0.5 },
    /* guarda-roupa de espelho e estante (referência): com a cama, a mesa e a cômoda não sobra trecho de parede livre de porta neste quarto de 3,11 × 2,62 m;
       ficam no catálogo ("Guarda-roupa de correr com espelho", "Estante") para quem quiser trocar alguma peça por eles */
    { item: 'na_parede', peca: 'split', parede: ['S', 'maior'], ponta: 'O', dist: 0.12 }
  ],
  varanda: [
    { item: 'conjunto_fibra', id: 'conjunto' },                                                       // sofá de 2 lugares, mesinha e poltronas de fibra, na ponta fechada da varanda
    { item: 'pendente', cor: 'branco', sobre: 'conjunto' }
  ],
  sala_sup: [                                                                                         // fotos da sala de cima: a parede de madeira, a TV e o rack vêm do croqui
    { item: 'peca', peca: 'sofa_chaise', id: 'sofa_sup', c: 'caramelo', larg: 2.15, prof: 1.62, parede: ['N', 'maior'], ponta: 'O', dist: 0.72, desliza: 0.2 },   // sofá grande de camurça caramelo com chaise, na parede norte
    { item: 'na_parede', peca: 'split', parede: ['N', 'maior'], ponta: 'O', dist: 1.42 },             // split no lugar do ar de janela
    { item: 'tapete_porta', larg: 1.15, prof: 0.7 },                                                  // tapete felpudo claro perto da porta de correr
    { item: 'lampada_fio', sobre: 'sofa_sup' }                                                        // pendente simples (lâmpada no fio) no lugar do plafon
  ],
  hall_sup: [
    { item: 'espelho_moldura', parede: ['O', 'maior'], ponta: 'S', dist: 0.3, larg: 0.45 }            // espelho de moldura branca na parede do fundo do corredor (fotos)
  ],
  terraco: [
    { item: 'refletor' }, { item: 'tijolos_vidro' }
  ]
};
var COR_LED = { azul: [0.12, 0.32, 1.0], rosa: [1.0, 0.2, 0.55], amarelo: [1.0, 0.7, 0.16] };   // cor da luz de verdade da fita, pela cor escolhida na prateleira
var TAM_SOFA = { 2: [1.45, 0.92], 3: [2.05, 0.92] };                      // largura × profundidade que cada sofá ocupa (igual nos três modelos)

function mobiliaDasFotos(casa, H) {
  var O = casa.obra, an = casa.an, T = casa.T, DIR = { L: [1, 0], O: [-1, 0], N: [0, 1], S: [0, -1] }, postos = {};
  casa.folgas = an.map(function () { return []; }); casa.itens = [];
  function soma(p, a, ka, b, kb) { return [p[0] + a[0] * ka + (b ? b[0] * kb : 0), p[1] + a[1] * ka + (b ? b[1] * kb : 0)]; }
  /* ---------- onde nada pode ficar: passagem das portas, escada e a chegada dela ---------- */
  an.forEach(function (A, i) {
    A.vaos.forEach(function (v) {
      if (!v.passa) return;
      var t = [v.tx, v.ty], n = [v.nx, v.ny], q0 = v.q0 - (v.tipo === 'correr' ? 0.02 : 0.06), q1 = v.q1 + 0.06, a = 0.8;
      casa.folgas[i].push([soma(v.a, t, q0, n, v.d0 - a), soma(v.a, t, q1, n, v.d0 - a), soma(v.a, t, q1, n, v.d1 + a), soma(v.a, t, q0, n, v.d1 + a)]);
    });
    var e = casa.esc; if (!e) return;
    if (i === 0) { casa.chegadaEscada = [e.pt.gA, e.pt.eB, soma(e.pt.eB, e.d1, -1.0), soma(e.pt.gA, e.d1, -1.0)]; casa.folgas[i].push(e.poli, casa.chegadaEscada); }
    else { e.vao.forEach(function (r) { casa.folgas[i].push(retPts({ x0: r.x0 - 0.05, y0: r.y0 - 0.05, x1: r.x1 + 0.05, y1: r.y1 + 0.05 })); }); casa.folgas[i].push([e.pt.topo0, e.pt.exT, soma(e.pt.exT, e.d2, 1.0), soma(e.pt.topo0, e.d2, 1.0)]); }
  });
  function noBloco(b, x, y) { return b.poli ? pontoEmPoli(b.poli, x, y) : noRet(b, x, y, -0.005); }
  /* o retângulo (polígono) cabe? fica inteiro na região, fora das passagens e sem pisar em outro móvel */
  function cabe(i, poli, reg, o) {
    o = o || {};
    var A = an[i], pts = [], c = caixaDe(poli), k, x, y, p, j, a, b;
    for (k = 0; k < poli.length; k++) { a = poli[k]; b = poli[(k + 1) % poli.length]; pts.push(a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    for (x = c.x0 + 0.05; x < c.x1; x += 0.11) for (y = c.y0 + 0.05; y < c.y1; y += 0.11) if (pontoEmPoli(poli, x, y)) pts.push([x, y]);
    var m = [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2];
    for (k = 0; k < pts.length; k++) {
      p = [pts[k][0] + (m[0] - pts[k][0]) * 0.02, pts[k][1] + (m[1] - pts[k][1]) * 0.02];     // um fio para dentro: encostar na parede não é invadir
      if (reg && A.regiaoEm(p[0], p[1]) !== reg) return false;
      if (!o.semFolga) for (j = 0; j < casa.folgas[i].length; j++) if (casa.folgas[i][j] !== o.menos && pontoEmPoli(casa.folgas[i][j], p[0], p[1])) return false;
      if (!o.sobre) { for (j = 0; j < casa.blocos[i].length; j++) if (noBloco(casa.blocos[i][j], p[0], p[1])) return false; for (j = 0; j < casa.decks[i].length; j++) if (noRet(casa.decks[i][j], p[0], p[1])) return false; }
    }
    if (o.passagem) for (j = casa.nFixos[i]; j < casa.blocos[i].length; j++) {            // nem encostado nem com passagem: a menos de `passagem` de outro móvel solto, fecha o caminho
      b = casa.blocos[i][j]; a = hyp(Math.max(0, b.x0 - c.x1, c.x0 - b.x1), Math.max(0, b.y0 - c.y1, c.y0 - b.y1));
      if (a > 0.05 && a < o.passagem - 0.005) return false;
    }
    return true;
  }
  function bloquear(i, poli, soReserva) {                               // o móvel passa a barrar a passagem (e os próximos não pisam nele)
    var c = caixaDe(poli); casa.blocos[i].push({ poli: poli, x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 });
    if (!soReserva) poli.forEach(function (a, k) { var b = poli[(k + 1) % poli.length]; casa.colisao[i].push([a[0], a[1], b[0], b[1]]); });
  }
  /* ---------- escolher a parede e a posição ---------- */
  function paredeDe(A, reg, lado, qual) {
    var n = DIR[lado], c, q = DIR[qual];
    if (!n) return null;
    c = A.faces.filter(function (f) { return f.frente === reg && f.nx * -n[0] + f.ny * -n[1] > 0.97 && f.comp >= 0.3; });
    c.sort(function (f, g) { return q ? ((g.a[0] + g.b[0]) * q[0] + (g.a[1] + g.b[1]) * q[1]) - ((f.a[0] + f.b[0]) * q[0] + (f.a[1] + f.b[1]) * q[1]) : g.comp - f.comp; });
    return c[0] || null;
  }
  function posto(i, f, s0, s1, prof) {                                  // retângulo encostado na face f, de s0 a s1, com `prof` para dentro
    var t = [f.tx, f.ty], n = [f.nx, f.ny], a = soma(f.a, t, s0), b = soma(f.a, t, s1), m = soma(f.a, t, (s0 + s1) / 2, n, prof / 2);
    return { andar: i, zb: i * ALT.andar, face: f, s0: s0, s1: s1, larg: s1 - s0, prof: prof, cx: m[0], cy: m[1], nx: n[0], ny: n[1], poli: [a, b, soma(b, n, prof), soma(a, n, prof)],
      ox: b[0], oy: b[1], ang: graus(-t[0], -t[1]) };                   // referencial local: x ao longo da parede (0..larg), y para dentro do cômodo
  }
  function vaoLivre(f, s0, s1, z0, z1) { return !f.vaos.some(function (o) { return s1 > o.s0 - 0.03 && s0 < o.s1 + 0.03 && o.v.z1 > z0 && o.v.z0 < z1; }); }
  function naParede(A, i, reg, L, o) {                                  // linha da tabela com `parede`: devolve o posto, ou null se não couber
    var f = paredeDe(A, reg, L.parede[0], L.parede[1]), w = L.larg, d = L.dist || 0, k, s0, ref, p, max = L.desliza || 0;
    if (!f || f.comp < w + d - 0.001) return null;
    o = o || {};
    if (L.ponta === 'centro' || !DIR[L.ponta]) { p = posto(i, f, (f.comp - w) / 2, (f.comp + w) / 2, L.prof); return (!o.alto || vaoLivre(f, p.s0, p.s1, o.alto[0], o.alto[1])) && cabe(i, p.poli, reg, o) ? p : null; }
    ref = (f.a[0] - f.b[0]) * DIR[L.ponta][0] + (f.a[1] - f.b[1]) * DIR[L.ponta][1] >= 0 ? 0 : 1;        // 0: mede a partir de a; 1: a partir de b
    for (k = 0; k * 0.05 <= max + 1e-9; k++) {
      s0 = ref ? f.comp - d - w - k * 0.05 : d + k * 0.05;
      if (s0 < -0.001 || s0 + w > f.comp + 0.001) break;
      p = posto(i, f, s0, s0 + w, L.prof);
      if ((!o.alto || vaoLivre(f, p.s0, p.s1, o.alto[0], o.alto[1])) && cabe(i, p.poli, reg, o)) return p;
    }
    return null;
  }
  function solto(i, c, f, larg, prof) {                                  // retângulo solto no chão: centro c, virado para f (unitário)
    var t = [-f[1], f[0]], a = soma(c, t, -larg / 2, f, -prof / 2), b = soma(c, t, larg / 2, f, -prof / 2), o = soma(c, t, larg / 2, f, prof / 2);
    return { andar: i, zb: i * ALT.andar, larg: larg, prof: prof, cx: c[0], cy: c[1], nx: f[0], ny: f[1], poli: [a, b, soma(b, f, prof), soma(a, f, prof)], ox: a[0], oy: a[1], ang: graus(t[0], t[1]) };
  }
  /* de frente para um alvo (painel de TV): encostado na parede oposta se ela estiver perto; senão solto no meio, sem fechar passagem */
  function deFrente(A, i, reg, alvo, larg, prof, o) {
    var n = [alvo.nx, alvo.ny], t = [-n[1], n[0]], Fc = soma([alvo.cx, alvo.cy], n, alvo.prof / 2), melhor = null, bd = 1e9, k, s, p, d, lat, c;
    A.faces.forEach(function (f) {
      if (f.frente !== reg || f.nx * n[0] + f.ny * n[1] > -0.97) return;
      var D = (f.a[0] - Fc[0]) * n[0] + (f.a[1] - Fc[1]) * n[1], sc = (Fc[0] - f.a[0]) * f.tx + (Fc[1] - f.a[1]) * f.ty;
      if (D > 0.5 && D < bd && sc > -0.6 && sc < f.comp + 0.6) { bd = D; melhor = { f: f, sc: sc }; }
    });
    if (melhor && bd - prof >= 0.95 && bd <= 4.6) for (k = 0; k <= 72; k++) {                 // encostado, o mais alinhado possível com o alvo
      s = melhor.sc + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.025 - larg / 2;
      if (s < 0.02 || s + larg > melhor.f.comp - 0.02) continue;
      p = posto(i, melhor.f, s, s + larg, prof);
      if (cabe(i, p.poli, reg, o)) return p;
    }
    for (d = 2.2; d >= 1.19; d -= 0.2) for (k = 0; k <= 16; k++) {
      lat = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.1; c = soma(Fc, n, d + prof / 2, t, lat);
      p = solto(i, c, [-n[0], -n[1]], larg, prof);
      if (cabe(i, p.poli, reg)) return p;
    }
    return null;
  }
  function loc(m, p) { return m.em(p.ox, p.oy, p.zb, p.ang); }

  /* ---------- as linhas da tabela viram ITENS da lista casa.itens: { k: peça do catálogo, a: andar, r: cômodo, x, y: centro,
     g: para onde a frente aponta (graus; 0 = leste, 90 = norte), w, d: largura e profundidade }. Quem desenha é o catálogo PECAS.
     O que é preso à obra (papel de parede, persiana, pendentes, arandelas, refletor, tijolos de vidro) é desenhado aqui mesmo. ---------- */
  function item(i, reg, k, p, f, extra) {
    var it = { k: k, a: i, r: reg.id, x: +p.cx.toFixed(3), y: +p.cy.toFixed(3), g: +graus(f[0], f[1]).toFixed(1), w: +p.larg.toFixed(3), d: +p.prof.toFixed(3) }, c;
    if (extra) for (c in extra) it[c] = extra[c];
    casa.itens.push(it); bloquear(i, p.poli, true); p.it = it; return p;
  }
  function faceDe(A, reg, par) {                                        // parede do cômodo pela regra da tabela; ['D'] = a parede inclinada mais comprida
    if (par[0] !== 'D') return paredeDe(A, reg, par[0], par[1]);
    return A.faces.filter(function (f) { return f.frente === reg && Math.abs(f.nx) > 0.3 && Math.abs(f.ny) > 0.3 && f.comp > 0.5; }).sort(function (a, b) { return b.comp - a.comp; })[0] || null;
  }
  function naFace(i, reg, f, s, z, k, ex) {                              // peça de parede da arrumação padrão: centro a `s` do começo da face, base a `z` do piso
    var pc = PECAS[k], w = (ex && ex.w) || pc.tam[0], d = pc.tam[1], h = (ex && ex.h) || pc.alt, c, it, q;
    if (!f || s - w / 2 < 0.019 || s + w / 2 > f.comp - 0.019 || z < 0.05 || z + h > ALT.pe - 0.029 || !vaoLivre(f, s - w / 2, s + w / 2, z - 0.03, z + h + 0.03)) return null;
    c = soma(f.a, [f.tx, f.ty], s, [f.nx, f.ny], d / 2 + 0.003);
    it = { k: k, a: i, r: reg.id, x: +c[0].toFixed(3), y: +c[1].toFixed(3), g: ((Math.round(graus(f.nx, f.ny)) % 360) + 360) % 360, w: w, d: d, z: +z.toFixed(3), pa: 1, pn: [+f.nx.toFixed(2), +f.ny.toFixed(2)] };
    if (ex) for (q in ex) if (q !== 'w') it[q] = ex[q];
    casa.itens.push(it); return it;
  }
  function extras(L) { var ex = {}; if (L.m) { ex.m = ex.m0 = L.m; } if (L.c) { ex.c = ex.c0 = L.c; } return ex; }
  function simples(k) { return function (A, i, reg, L) { var p = naParede(A, i, reg, L, { alto: PECAS[k].alto || null, semFolga: !!L.semFolga }); return p ? item(i, reg, k, p, [p.nx, p.ny]) : null; }; }
  var FAZ = {
    papel: function (A, i, reg, L) {
      var f = paredeDe(A, reg, L.parede[0], L.parede[1]), m, e = ESC[L.estampa] || 1, s = 0, z0 = 0.076, z1 = ALT.pe - 0.056, E = casa.esc; if (!f) return null;
      m = O.de(L.estampa).em(f.a[0], f.a[1], i * ALT.andar, graus(f.tx, f.ty));
      function tira(a, b, za, zb2) { if (b - a > 0.02 && zb2 - za > 0.02) m.caixa(a, -0.004, za, b, 0, zb2, e, 4 | 1 | 2); }
      f.vaos.forEach(function (o) {                                    // em volta de cada vão (com a guarnição, se for porta com folha)
        var g = o.v.ab && o.v.ab.vao ? 0.004 : 0.062;
        tira(s + 0.002, o.s0 - g, z0, z1); tira(o.s0 - g, o.s1 + g, o.v.z1 + g, z1); if (o.v.z0 > 0.3) tira(o.s0 - g, o.s1 + g, z0, o.v.z0 - g); s = o.s1 + g;
      });
      tira(s + 0.002, f.comp - 0.002, z0, z1);
      if (E && i === 0 && reg === E.cm && f.nx * E.u1[0] + f.ny * E.u1[1] < -0.97 && Math.abs((f.a[0] - E.piv[0]) * E.u1[0] + (f.a[1] - E.piv[1]) * E.u1[1] - E.W1) < 0.03) (function () {   // a parede segue por cima do leque até a parede de trás (base 3)
        var kA = (f.a[0] - E.piv[0]) * E.u2[0] + (f.a[1] - E.piv[1]) * E.u2[1], kB = (f.b[0] - E.piv[0]) * E.u2[0] + (f.b[1] - E.piv[1]) * E.u2[1], fim = kA > kB ? 0 : f.comp, kb0 = Math.max(kA, kB), sg = kA > kB ? -1 : 1, kb, q, zq, esc2 = O.de('pretoFosco').em(f.a[0], f.a[1], i * ALT.andar, graus(f.tx, f.ty));   // fotos: a parede por cima do leque é escura como a de trás
        for (kb = kb0; kb < E.W2 - 0.004; kb += 0.05) { q = E.P(E.W1 - 0.01, Math.min(E.W2, kb + 0.025)); zq = E.altura(q[0], q[1]); zq = zq === null ? 0 : Math.ceil(zq / E.h - 1e-6) * E.h;
          esc2.caixa(Math.min(fim + sg * (kb - kb0), fim + sg * (Math.min(E.W2 - 0.004, kb + 0.05) - kb0)), -0.004, zq + 0.02, Math.max(fim + sg * (kb - kb0), fim + sg * (Math.min(E.W2 - 0.004, kb + 0.05) - kb0)), 0, ALT.pe - 0.004, 1, 4 | 1 | 2); }
        esc2.em();
      })();
      m.em(); return {};
    },
    painel_tv: simples('painel_tv'),
    mesinha: function (A, i, reg, L) {                                  // ao pé da escada, de costas para a parede do lado do 1º lance; deixa passagem até o 1º degrau e metade da largura da escada livre
      var e = casa.esc, p, k, c, ka, q, f;
      if (e && i === 0 && L.aoPe && A.regiaoEm(e.baixo[0], e.baixo[1]) === reg) {
        for (ka = e.W1 - 0.06; ka < e.W1 + 0.3; ka += 0.01) { q = e.P(ka, -e.len1 - L.aoPe - L.larg / 2); if (A.regiaoEm(q[0], q[1]) !== reg) break; }
        if (ka < e.W1 + 0.3 && ka - 0.01 - L.prof > 0.3) for (k = 0; k < 16; k++) {         // há parede desse lado e sobra entrada para a escada; se houver um vão logo ali (base 3), fica depois dele
          c = e.P(ka - 0.012 - L.prof / 2, -e.len1 - L.aoPe - k * 0.05 - L.larg / 2); f = [-e.u1[0], -e.u1[1]];
          p = solto(i, c, f, L.larg, L.prof);
          if (cabe(i, p.poli, reg, { menos: casa.chegadaEscada })) { q = e.P(ka - 0.005, -e.len1 - L.aoPe - k * 0.05 - L.larg / 2); p.naParede = { p: q, n: f }; return item(i, reg, 'mesinha', p, f); }
        }
      }
      p = naParede(A, i, reg, L, { alto: PECAS.mesinha.alto || null }); if (!p) return null;
      p.naParede = { p: soma(p.face.a, [p.face.tx, p.face.ty], (p.s0 + p.s1) / 2), n: [p.nx, p.ny] };
      return item(i, reg, 'mesinha', p, [p.nx, p.ny]);
    },
    aparador_cafe: function (A, i, reg, L) {                            // encostado na parede debaixo do 2º lance da escada, a ~60% do lance (foto); sem escada, vale a `parede` da linha
      var e = casa.esc, p, k, c, cr = null;
      (A.andar.moveis || []).forEach(function (mv) { if (!cr && mv && /console/i.test(String(mv.id || '')) && mv.pts && mv.pts.length > 1) { var r = ret2(mv.pts); if (A.regiaoEm((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2) === reg) cr = r; } });
      if (cr) {                                                       // base 3: o croqui diz onde fica (`m_console`); a frente é o lado livre
        var ld = H.ladoLivre(i, cr), nf = ld === 'x0' ? [-1, 0] : ld === 'x1' ? [1, 0] : ld === 'y0' ? [0, -1] : [0, 1];
        p = solto(i, [(cr.x0 + cr.x1) / 2, (cr.y0 + cr.y1) / 2], nf, L.larg, L.prof);
        if (cabe(i, p.poli, reg)) return item(i, reg, 'aparador_cafe', p, nf);
      }
      if (!e || i !== 0) { p = naParede(A, i, reg, L); return p ? item(i, reg, 'aparador_cafe', p, [p.nx, p.ny]) : null; }
      for (k = 0; k < 12; k++) {
        c = e.P(0, -L.prof / 2 - 0.045, e.len2 * (0.62 - k * 0.03));
        p = solto(i, c, [-e.u2[0], -e.u2[1]], L.larg, L.prof);
        if (cabe(i, p.poli, reg)) return item(i, reg, 'aparador_cafe', p, [-e.u2[0], -e.u2[1]]);
      }
      return null;
    }, geladeira: simples('geladeira'), maquina: simples('maquina'), espelho_apoiado: simples('espelho_apoiado'),
    tapete: function (A, i, reg, L) {
      var a = postos[L.entre[0]], b = postos[L.entre[1]], c, f, p; if (!a) return null;
      f = [a.nx, a.ny]; c = b ? soma([a.cx, a.cy], f, a.prof / 2 + (hyp(b.cx - a.cx, b.cy - a.cy) - a.prof / 2 - b.prof / 2) / 2) : soma([a.cx, a.cy], f, a.prof / 2 + 0.3 + L.prof / 2);
      p = solto(i, c, f, L.larg, Math.min(L.prof, b ? Math.max(0.6, hyp(b.cx - a.cx, b.cy - a.cy) - a.prof / 2 - b.prof / 2 - 0.3) : L.prof));
      if (!cabe(i, p.poli, reg, { semFolga: true, sobre: true })) return null;
      casa.itens.push({ k: 'tapete', a: i, r: reg.id, x: +p.cx.toFixed(3), y: +p.cy.toFixed(3), g: +graus(f[0], f[1]).toFixed(1), w: p.larg, d: +p.prof.toFixed(3) }); return p;
    },
    sofa: function (A, i, reg, L) {
      var t = TAM_SOFA[L.lugares] || TAM_SOFA[2], p = null, alvo, ex = {}; t = [L.larg || t[0], L.prof || t[1]]; if (L.modelo) { ex.m = ex.m0 = L.modelo; } if (L.cor) { ex.c = ex.c0 = L.cor; }
      if (L.frente) {
        alvo = postos[L.frente];
        if (!alvo && /^croqui:/.test(L.frente)) (A.andar.moveis || []).forEach(function (m) {
          if (alvo || !m || m.tipo !== L.frente.slice(7) || !m.pts || m.pts.length < 2) return;
          var r = H.encostar(i, ret2(m.pts)), lado = r.frente || H.ladoLivre(i, r), n = lado === 'x0' ? [-1, 0] : lado === 'x1' ? [1, 0] : lado === 'y0' ? [0, -1] : [0, 1];
          if (A.comodoEm((r.x0 + r.x1) / 2 + n[0] * 0.3, (r.y0 + r.y1) / 2 + n[1] * 0.3) !== reg) return;
          alvo = { cx: (r.x0 + r.x1) / 2, cy: (r.y0 + r.y1) / 2, nx: n[0], ny: n[1], prof: (n[0] ? r.x1 - r.x0 : r.y1 - r.y0) + 0.84 };   // + o rack na frente do painel
        });
        if (alvo) p = deFrente(A, i, reg, alvo, t[0], t[1], L.passagem ? { passagem: L.passagem } : null);
      } else p = naParede(A, i, reg, { parede: L.parede, ponta: L.ponta, dist: L.dist, larg: t[0], prof: t[1] });
      if (!p) return null;
      return item(i, reg, L.lugares === 3 ? 'sofa3' : 'sofa2', p, L.frente ? [-alvo.nx, -alvo.ny] : [p.nx, p.ny], ex);
    },
    persiana: function (A, i, reg) {                                    // persiana vertical recolhida ao lado da porta de correr, com o trilho em cima
      var feito = null;
      A.vaos.forEach(function (v) {
        if (feito || v.tipo !== 'correr' || (v.ladoP !== reg && v.ladoN !== reg)) return;
        var sn = v.ladoP === reg ? 1 : -1, d = sn > 0 ? v.d1 : v.d0, m = O.de('laca').em(v.a[0], v.a[1], i * ALT.andar, graus(v.tx, v.ty)), y0 = d + sn * 0.05, k, s;
        m.caixa(-0.2, Math.min(y0, y0 + sn * 0.035), v.z1 + 0.09, v.larg + 0.34, Math.max(y0, y0 + sn * 0.035), v.z1 + 0.13, 1); m.em();
        m = O.de('persiana').em(v.a[0], v.a[1], i * ALT.andar, graus(v.tx, v.ty));
        for (k = 0; k < 13; k++) { s = v.larg + 0.04 + k * 0.022; m.face([s, y0 + sn * 0.005, 0.03], [s + 0.03, y0 + sn * 0.085, 0.03], [s + 0.03, y0 + sn * 0.085, v.z1 + 0.09], [s, y0 + sn * 0.005, v.z1 + 0.09], [1, -sn * 0.4, 0], 1); }
        m.em(); feito = {};
      });
      return feito;
    },
    pendente: function (A, i, reg, L) {
      var c = reg.rotulo && A.regiaoEm(reg.rotulo[0], reg.rotulo[1]) === reg ? reg.rotulo : [(reg.cx.x0 + reg.cx.x1) / 2, (reg.cx.y0 + reg.cx.y1) / 2], zb = i * ALT.andar, zt = zb + ALT.pe, m, b = postos[L.sobre];
      if (b) c = soma([b.cx, b.cy], [b.nx, b.ny], b.prof / 2 + 0.25);
      if (A.regiaoEm(c[0], c[1]) !== reg) return null;
      O.de('ferro').tubo([c[0], c[1], zt], [c[0], c[1], zt - (L.cor === 'verde' || L.cor === 'marinho' ? 0.565 : 0.3)], 0.004, 5);
      if (L.luz) casa.lampadas.forEach(function (q) { if (q.andar === i && q.tipo === 'plafon' && !q.spot && q.reg === reg.id && !q.semPeca) { q.x = c[0]; q.y = c[1]; q.z = zt - 0.78; q.semPeca = true; if (L.pot) q.pot *= L.pot; } });   // o pendente passa a ser a luz do cômodo
      if (L.cor === 'verde' || L.cor === 'marinho') {
        m = O.de(L.cor === 'marinho' ? 'azulMarinho' : 'verde'); m.peca(new T3.CylinderGeometry(0.06, 0.06, 0.025, 20), c[0], c[1], zt - 0.013);
        m.peca(geoCupula(false), c[0], c[1], zt - 0.825); O.de('laca').peca(geoCupula(true), c[0], c[1], zt - 0.825);   // cúpula funda, tipo sino, branca por dentro; a boca fica a 82 cm do teto, como antes
        O.de('luzTeto').peca(new T3.SphereGeometry(0.052, 14, 10), c[0], c[1], zt - 0.815);                              // a lâmpada aparece um pouco abaixo da boca
      } else {
        m = O.de('laca'); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { m.caixa(c[0] + q[0] * 0.085 - 0.01, c[1] + q[1] * 0.085 - 0.01, zt - 0.58, c[0] + q[0] * 0.085 + 0.01, c[1] + q[1] * 0.085 + 0.01, zt - 0.3, 1); });
        m.caixa(c[0] - 0.1, c[1] - 0.1, zt - 0.32, c[0] + 0.1, c[1] + 0.1, zt - 0.295, 1); m.caixa(c[0] - 0.1, c[1] - 0.1, zt - 0.6, c[0] + 0.1, c[1] + 0.1, zt - 0.575, 1);
        O.de('luzFora').caixa(c[0] - 0.07, c[1] - 0.07, zt - 0.565, c[0] + 0.07, c[1] + 0.07, zt - 0.33, 1);
      }
      return {};
    },
    lanterna_parede: function (A, i, reg, L) {                          // lanterna branca pendurada num suporte de ferro
      var b = L.sobre ? postos[L.sobre] : null, f, ref, s0, c, m, g, zb = i * ALT.andar;
      if (L.sobre && !b) return null;                                   // a lanterna vai com a mesinha
      if (b && b.naParede) { c = b.naParede.p; f = { nx: b.naParede.n[0], ny: b.naParede.n[1] }; }
      else if (casa.esc && i === 0 && reg === casa.esc.cm && casa.esc.sob && casa.esc.sob.leque) { c = casa.esc.P(casa.esc.W1, casa.esc.W2 - 0.3); f = { nx: -casa.esc.u1[0], ny: -casa.esc.u1[1] }; zb += 0.15; }   // base 3: no canto da parede do papel, por cima do leque (foto)
      else {
        f = paredeDe(A, reg, L.parede[0], L.parede[1]); if (!f) return null;
        ref = (f.a[0] - f.b[0]) * DIR[L.ponta][0] + (f.a[1] - f.b[1]) * DIR[L.ponta][1] >= 0 ? 0 : 1; s0 = ref ? f.comp - L.dist : L.dist;
        if (s0 < 0.12 || s0 > f.comp - 0.12 || !vaoLivre(f, s0 - 0.15, s0 + 0.15, 1.3, 2.3)) return null;
        c = soma(f.a, [f.tx, f.ty], s0);
      }
      m = O.de('ferro'); g = graus(f.nx, f.ny); zb += 0.2;               // fica acima da cabeça de quem passa (foto: de 1,8 a 2,1 m)
      m.tubo([c[0], c[1], zb + 2.0], [c[0] + f.nx * 0.22, c[1] + f.ny * 0.22, zb + 2.0], 0.006, 5); m.tubo([c[0] + f.nx * 0.2, c[1] + f.ny * 0.2, zb + 2.0], [c[0] + f.nx * 0.2, c[1] + f.ny * 0.2, zb + 1.9], 0.004, 5);
      m = O.de('laca').em(c[0] + f.nx * 0.2, c[1] + f.ny * 0.2, zb + 1.58, g);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { m.caixa(q[0] * 0.07 - 0.009, q[1] * 0.07 - 0.009, 0, q[0] * 0.07 + 0.009, q[1] * 0.07 + 0.009, 0.26, 1); });
      [[-0.07, -0.07, 0.07, -0.07], [0.07, -0.07, 0.07, 0.07], [0.07, 0.07, -0.07, 0.07], [-0.07, 0.07, -0.07, -0.07]].forEach(function (q) {   // cruzetas em X em cada lado (foto)
        m.tuboLoc([q[0], q[1], 0.02], [q[2], q[3], 0.24], 0.005, 5); m.tuboLoc([q[0], q[1], 0.24], [q[2], q[3], 0.02], 0.005, 5);
      });
      m.caixa(-0.085, -0.085, -0.012, 0.085, 0.085, 0.005, 1); m.caixa(-0.085, -0.085, 0.255, 0.085, 0.085, 0.27, 1); m.pecaLoc(new T3.ConeGeometry(0.075, 0.06, 4), 0, 0, 0.3, 1, 1, 1, 45); m.em();
      O.de('luzFora').em(c[0] + f.nx * 0.2, c[1] + f.ny * 0.2, zb + 1.58, g).caixa(-0.02, -0.02, 0.02, 0.02, 0.02, 0.14, 1); O.de('luzFora').em();
      return {};
    },
    lustre_globo: function (A, i, reg) {                                // troca o plafon mais longe da escada por um pendente de globo de vidro (quem desenha é luminarias())
      var e = casa.esc, melhor = null, bd = -1;
      casa.lampadas.forEach(function (l) {
        if (l.andar !== i || l.tipo !== 'plafon' || l.spot || l.reg !== reg.id) return;
        var d = e && i === 0 ? hyp(l.x - e.piv[0], l.y - e.piv[1]) : 1;
        if (d > bd) { bd = d; melhor = l; }
      });
      if (!melhor) return null;
      melhor.globo = true; melhor.zTeto = melhor.z + 0.13; melhor.z = melhor.zTeto - 0.56; return {};
    },
    tapete_porta: function (A, i, reg, L) {                            // tapete no chão, de frente para a metade aberta da porta de correr do cômodo
      var feito = null;
      A.vaos.forEach(function (v) {
        if (feito || v.tipo !== 'correr' || (v.ladoP !== reg && v.ladoN !== reg)) return;
        var sn = v.ladoP === reg ? 1 : -1, d = sn > 0 ? v.d1 : v.d0, n = [v.nx * sn, v.ny * sn], c = soma(v.a, [v.tx, v.ty], (v.q0 + v.q1) / 2, n, Math.abs(d) + 0.12 + L.prof / 2), p = solto(i, c, n, L.larg, L.prof);
        if (!cabe(i, p.poli, reg, { semFolga: true, sobre: true })) return;
        casa.itens.push({ k: 'tapete', a: i, r: reg.id, x: +p.cx.toFixed(3), y: +p.cy.toFixed(3), g: +graus(n[0], n[1]).toFixed(1), w: p.larg, d: p.prof }); feito = p;
      });
      return feito;
    },
    lampada_fio: function (A, i, reg, L) {                              // lâmpada pendurada no fio (foto da sala de cima): toma o lugar do plafon do cômodo; quem desenha é luminarias()
      var l = null, b = postos[L.sobre], c;
      casa.lampadas.forEach(function (q) { if (!l && q.andar === i && q.tipo === 'plafon' && !q.spot && q.reg === reg.id) l = q; });
      if (!l) return null;
      if (b) { c = soma([b.cx, b.cy], [b.nx, b.ny], b.prof / 2 + 0.3); if (A.regiaoEm(c[0], c[1]) === reg) { l.x = c[0]; l.y = c[1]; } }
      l.fio = true; l.zTeto = l.z + 0.13; l.z = l.zTeto - 0.5; return {};
    },
    espelho_moldura: function (A, i, reg, L) {                          // espelho de parede com moldura branca larga (fotos do corredor de cima)
      var f = paredeDe(A, reg, L.parede[0], L.parede[1]), ref, s0, zb = i * ALT.andar, m, z0 = 0.95, z1 = 1.85, mo = 0.07; if (!f) return null;
      ref = (f.a[0] - f.b[0]) * DIR[L.ponta][0] + (f.a[1] - f.b[1]) * DIR[L.ponta][1] >= 0 ? 0 : 1; s0 = ref ? f.comp - L.dist - L.larg : L.dist;
      if (s0 < 0.02 || s0 + L.larg > f.comp - 0.02 || !vaoLivre(f, s0 - 0.05, s0 + L.larg + 0.05, 0.8, 2.0)) return null;
      m = O.de('laca').em(f.a[0], f.a[1], zb, graus(f.tx, f.ty));
      m.bloco(s0, -0.03, z0, s0 + mo, 0, z1, 0.004, 1); m.bloco(s0 + L.larg - mo, -0.03, z0, s0 + L.larg, 0, z1, 0.004, 1); m.bloco(s0 + mo, -0.03, z0, s0 + L.larg - mo, 0, z0 + mo, 0.004, 1); m.bloco(s0 + mo, -0.03, z1 - mo, s0 + L.larg - mo, 0, z1, 0.004, 1); m.em();
      m = O.de('espelho').em(f.a[0], f.a[1], zb, graus(f.tx, f.ty)); m.quad([s0 + mo, -0.012, z0 + mo], [s0 + L.larg - mo, -0.012, z0 + mo], [s0 + L.larg - mo, -0.012, z1 - mo], [s0 + mo, -0.012, z1 - mo], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); m.em();
      var qa = ref ? s0 + L.larg + 0.05 : s0 - 0.25, qb = qa + 0.2;       // quadro de luz cinza (foto do corredor): ao lado do espelho, do lado da ponta de onde a regra mede
      if (qa > 0.03 && qb < f.comp - 0.03 && vaoLivre(f, qa - 0.03, qb + 0.03, 1.4, 1.85)) { m = O.de('alu').em(f.a[0], f.a[1], zb, graus(f.tx, f.ty)); m.bloco(qa, -0.024, 1.45, qb, 0, 1.8, 0.006, 1); m.caixa(qa + 0.02, -0.027, 1.47, qb - 0.02, -0.024, 1.78, 1, 4 | 1 | 2 | 16 | 32); m.em(); }
      var c = soma(f.a, [f.tx, f.ty], s0 + L.larg / 2, [f.nx, f.ny], 0.012);
      casa.espelhos.push({ x: c[0], y: c[1], z: zb + (z0 + z1) / 2, nx: f.nx, ny: f.ny, larg: L.larg - 2 * mo, alt: z1 - z0 - 2 * mo, andar: i });
      return {};
    },
    peca: function (A, i, reg, L) {                                     // móvel de chão do catálogo encostado numa parede
      var pc = PECAS[L.peca], ops = [L].concat(L.ou || []), k, o, p;       // `ou`: outras paredes para tentar, na ordem, se na primeira não couber (coluna nova, parede mais curta)
      for (k = 0; k < ops.length; k++) {
        o = ops[k]; p = naParede(A, i, reg, { parede: o.parede, ponta: o.ponta, dist: o.dist, desliza: o.desliza, larg: L.larg, prof: L.prof }, { alto: pc.alto || null, semFolga: !!L.semFolga });
        if (p) return item(i, reg, L.peca, p, [p.nx, p.ny], extras(L));
      }
      return null;
    },
    na_parede: function (A, i, reg, L) {
      var pc = PECAS[L.peca], f = L.paredeDe ? (postos[L.paredeDe] && postos[L.paredeDe].face) || null : faceDe(A, reg, L.parede), w = L.larg || pc.tam[0], al = postos[L.frenteDe], s, ref, ex = extras(L), it; if (!f || (L.frenteDe && !al)) return null;   // paredeDe: a mesma parede em que outro móvel encostou
      if (al) s = (al.cx - f.a[0]) * f.tx + (al.cy - f.a[1]) * f.ty;
      else if (L.ponta === 'centro' || !DIR[L.ponta]) s = f.comp / 2;
      else { ref = (f.a[0] - f.b[0]) * DIR[L.ponta][0] + (f.a[1] - f.b[1]) * DIR[L.ponta][1] >= 0 ? 0 : 1; s = ref ? f.comp - (L.dist || 0) - w / 2 : (L.dist || 0) + w / 2; }
      s = clamp(s, w / 2 + 0.02, f.comp - w / 2 - 0.02); if (L.larg) ex.w = L.larg; if (L.alt) ex.h = L.alt;   // as mesmas folgas de quem pendura à mão (porNaParede): reabrir não muda nada de lugar
      it = naFace(i, reg, f, s, L.z === undefined ? pc.parede - pc.alt / 2 : L.z, L.peca, ex);
      return it ? { cx: it.x, cy: it.y, nx: f.nx, ny: f.ny, prof: it.d, it: it } : null;
    },
    em_cima: function (A, i, reg, L) {                                  // peça pequena em cima do tampo de outra (fração u ao longo da largura, v das costas para a frente)
      var b = postos[L.sobre], sup = b && b.it, ps = sup && PECAS[sup.k], pc = PECAS[L.peca], t = ps && ps.tops && ps.tops[0], g, f, l, it, ex = extras(L), q; if (!sup || !t || pc.alt > t[5]) return null;
      g = sup.g * Math.PI / 180; f = [Math.cos(g), Math.sin(g)]; l = [f[1], -f[0]];
      it = { k: L.peca, a: i, r: reg.id, x: +(sup.x + l[0] * (L.u - 0.5) * sup.w + f[0] * (L.v - 0.5) * sup.d).toFixed(3), y: +(sup.y + l[1] * (L.u - 0.5) * sup.w + f[1] * (L.v - 0.5) * sup.d).toFixed(3), g: sup.g, w: pc.tam[0], d: pc.tam[1], z: +((sup.z || 0) + t[4]).toFixed(3), sobre: sup };
      for (q in ex) it[q] = ex[q];
      casa.itens.push(it); return { cx: it.x, cy: it.y, nx: f[0], ny: f[1], prof: it.d, it: it };
    },
    cama_lado: function (A, i, reg, L) {                                 // cama com o lado comprido encostado na parede; `cabeca` diz para que ponta fica a cabeceira
      var pc = PECAS[L.peca], f = faceDe(A, reg, L.parede), W = pc.tam[0], D = pc.tam[1], ref, s0, fr, p; if (!f || f.comp < D + (L.dist || 0)) return null;
      ref = (f.a[0] - f.b[0]) * DIR[L.ponta][0] + (f.a[1] - f.b[1]) * DIR[L.ponta][1] >= 0 ? 0 : 1; s0 = ref ? f.comp - (L.dist || 0) - D : (L.dist || 0);
      fr = [-DIR[L.cabeca][0], -DIR[L.cabeca][1]];                       // a frente da cama (os pés) aponta para longe da cabeceira
      p = solto(i, soma(f.a, [f.tx, f.ty], s0 + D / 2, [f.nx, f.ny], W / 2 + 0.012), fr, W, D);
      return cabe(i, p.poli, reg) ? item(i, reg, L.peca, p, fr, extras(L)) : null;
    },
    cadeira_de: function (A, i, reg, L) {                                // cadeira na frente de uma mesa, virada para ela
      var b = postos[L.mesa], pc = PECAS[L.peca], p, k; if (!b) return null;
      for (k = 0; k < 20; k++) {                                        // bem em frente; se esbarrar noutro móvel, um pouco para um lado ou para o outro
        p = solto(i, soma([b.cx, b.cy], [b.nx, b.ny], b.prof / 2 + 0.06 + (k % 4) * 0.04 + pc.tam[1] / 2, [-b.ny, b.nx], (Math.floor(k / 4) % 2 ? -1 : 1) * Math.ceil(Math.floor(k / 4) / 2) * 0.06), [-b.nx, -b.ny], pc.tam[0], pc.tam[1]);
        if (cabe(i, p.poli, reg, { semFolga: true })) return item(i, reg, L.peca, p, [-b.nx, -b.ny], extras(L));
      }
      return null;
    },
    tapete_ao_lado: function (A, i, reg, L) {                            // tapete no chão, ao lado comprido de um móvel (o lado livre)
      var b = postos[L.de], it = b && b.it, g, f, l, sg, c, p, ex = extras(L), q; if (!it) return null;
      g = it.g * Math.PI / 180; f = [Math.cos(g), Math.sin(g)]; l = [f[1], -f[0]];
      for (sg = -1; sg <= 1; sg += 2) { c = soma([it.x, it.y], l, sg * (it.w / 2 + 0.06 + L.prof / 2)); p = solto(i, c, [l[0] * sg, l[1] * sg], L.larg, L.prof);
        if (cabe(i, p.poli, reg, { semFolga: true, sobre: true })) { q = { k: 'tapete', a: i, r: reg.id, x: +p.cx.toFixed(3), y: +p.cy.toFixed(3), g: +graus(l[0] * sg, l[1] * sg).toFixed(1), w: p.larg, d: p.prof }; for (g in ex) q[g] = ex[g]; casa.itens.push(q); return p; } }
      return null;
    },
    luz_led: function (A, i, reg, L) {                                   // fonte de luz azul junto da parede das prateleiras de LED (uma só, dentro do limite de fontes)
      var b = postos[L.de], Lp = casa.lampadas, c; if (!b || Lp.length >= N_LAMP - 1) return null;
      c = soma([b.cx, b.cy], [b.nx, b.ny], -b.prof / 2 + (L.dist || 0.5));   // afastada da parede: de perto demais a parede estoura para o branco em vez de ficar azul
      Lp.push({ x: c[0], y: c[1], z: i * ALT.andar + L.z, cor: COR_LED.azul, pot: L.pot, pot0: L.pot, alc: 3.8, andar: i, reg: reg.id, tipo: 'plafon', sempre: false, semPeca: true, deLed: true, k: Lp.length });
      return {};
    },
    plafon_led: function (A, i, reg) { var l = null; casa.lampadas.forEach(function (q) { if (!l && q.andar === i && q.tipo === 'plafon' && !q.spot && q.reg === reg.id) l = q; }); if (!l) return null; l.led = true; return {}; },
    quadros_escada: function (A, i, reg, L) {                            // base 3: conjuntos de molduras brancas na parede de trás da escada, por cima dos degraus
      var e = casa.esc, lc, pr, LET; if (!e || i !== 0 || reg !== e.cm || !e.sob || !e.sob.lance.length) return null;
      LET = { A: [[[0, 0], [0.5, 1], [1, 0]], [[0.22, 0.4], [0.78, 0.4]]], M: [[[0, 0], [0, 1], [0.5, 0.45], [1, 1], [1, 0]]], I: [[[0.5, 0], [0.5, 1]]], G: [[[1, 0.8], [0.75, 1], [0.25, 1], [0, 0.75], [0, 0.25], [0.25, 0], [0.75, 0], [1, 0.25], [1, 0.5], [0.55, 0.5]]],
        O: [[[0.25, 0], [0, 0.25], [0, 0.75], [0.25, 1], [0.75, 1], [1, 0.75], [1, 0.25], [0.75, 0], [0.25, 0]]], S: [[[1, 0.8], [0.75, 1], [0.25, 1], [0, 0.8], [0, 0.6], [1, 0.4], [1, 0.2], [0.75, 0], [0.25, 0], [0, 0.2]]], F: [[[0, 0], [0, 1], [1, 1]], [[0, 0.55], [0.7, 0.55]]], L: [[[0, 1], [0, 0], [1, 0]]] };
      var og = e.P(0, e.W2), ang = graus(e.d2[0], e.d2[1]), bg, fl;        // x local = ao longo do lance (para oeste = direita de quem olha da sala); y local negativo = para fora da parede, para o lado da sala
      lc = O.de('laca').em(og[0], og[1], 0, ang); pr = O.de('preto').em(og[0], og[1], 0, ang); bg = O.de('tecBege').em(og[0], og[1], 0, ang); fl = O.de('mostarda').em(og[0], og[1], 0, ang);
      [-0.42, 0.3, 0.98].forEach(function (cx, n) {                     // um conjunto sobre o leque e dois sobre o lance
        var w = 0.52, z0 = 1.98, pal = String((L.palavras || [])[n] || ''), lw = Math.min(0.06, (w - 0.08) / Math.max(1, pal.length)), x0 = cx - pal.length * lw / 2, c, q;
        lc.bloco(cx - w / 2, -0.016, z0 + 0.335, cx + w / 2, -0.004, z0 + 0.435, 0.003, 1);                            // plaquinha da palavra, entre as duas fileiras
        for (c = 0; c < pal.length; c++) (LET[pal[c]] || []).forEach(function (tr) { for (q = 0; q + 1 < tr.length; q++) pr.tuboLoc([x0 + (c + 0.14 + tr[q][0] * 0.72) * lw, -0.018, z0 + 0.352 + tr[q][1] * 0.066], [x0 + (c + 0.14 + tr[q + 1][0] * 0.72) * lw, -0.018, z0 + 0.352 + tr[q + 1][1] * 0.066], 0.0032, 4); });
        [0, 1].forEach(function (lin) { [0, 1, 2].forEach(function (col) {                                              // seis molduras: flores ou figuras sem rosto
          var fx = cx - w / 2 + col * (w / 3) + 0.008, fz = z0 + lin * 0.455, fw = w / 3 - 0.016, fh = 0.2;
          lc.bloco(fx, -0.018, fz, fx + fw, -0.004, fz + fh, 0.003, 1); bg.caixa(fx + 0.018, -0.0195, fz + 0.018, fx + fw - 0.018, -0.018, fz + fh - 0.018, 1, 4);
          if ((lin + col + n) % 2) { discoFrente(pr, fx + fw / 2, -0.0215, fz + fh * 0.66, 0.022, 10); pr.caixa(fx + fw / 2 - 0.034, -0.0205, fz + 0.03, fx + fw / 2 + 0.034, -0.0195, fz + fh * 0.5, 1, 4); }
          else for (q = 0; q < 5; q++) discoFrente(fl, fx + fw / 2 + Math.cos(q * 1.257) * 0.026, -0.0215, fz + fh * 0.5 + Math.sin(q * 1.257) * 0.026, 0.016, 8);
        }); });
      });
      lc.em(); pr.em(); bg.em(); fl.em(); return {};
    },
    conjunto_fibra: function (A, i, reg) { return conjuntoFibra(A, i, reg); },
    refletor: function (A, i) {                                         // refletor na parede do terraço, ao lado da arandela (foto)
      var l = null, m; casa.lampadas.forEach(function (q) { if (!l && q.andar === i && q.tipo === 'arandela') l = q; });
      if (!l) return null;
      m = O.de('ferro').em(l.fx, l.fy, 0, graus(l.tx, l.ty) + (l.nx * -l.ty + l.ny * l.tx >= 0 ? 0 : 180));
      m.caixa(0.5, 0, l.z + 0.33, 0.52, 0.16, l.z + 0.35, 1); m.bloco(0.4, 0.1, l.z + 0.2, 0.62, 0.2, l.z + 0.36, 0.01, 1); m.em();
      m = O.de('luzFora').em(l.fx, l.fy, 0, graus(l.tx, l.ty) + (l.nx * -l.ty + l.ny * l.tx >= 0 ? 0 : 180)); m.caixa(0.415, 0.2, l.z + 0.215, 0.605, 0.203, l.z + 0.345, 1, 8); m.em();
      return {};
    },
    tijolos_vidro: function (A, i) {                                    // fiada de tijolos de vidro em cima da parede alta do fim do terraço (foto)
      var feito = null;
      casa.paredoes.forEach(function (w) {
        if (w.andar !== i || w.coberta) return;
        var a = w.pts[0], b = w.pts[w.pts.length - 1], l = hyp(b[0] - a[0], b[1] - a[1]), n = Math.floor((l - 0.3) / 0.2), m, k; if (n < 2) return;
        m = O.de('vidroBloco').em(a[0], a[1], w.topo + 0.04, graus(b[0] - a[0], b[1] - a[1]));
        for (k = 0; k < n; k++) m.bloco(0.1 + k * 0.2, -0.045, 0, 0.1 + k * 0.2 + 0.192, 0.045, 0.19, 0.008, 1);
        m.em(); feito = {};
      });
      return feito;
    }
  };

  /* conjunto de fibra da varanda: na ponta fechada (trecho curto entre dois lados compridos), sofá de costas para o fundo,
     mesinha na frente, poltronas onde couber sem fechar a porta; vaso no canto e lanternas na parede do fundo, se houver parede */
  function conjuntoFibra(A, i, reg) {
    var pts = reg.pts, n = pts.length, k, a, b, l, la, lb, best = null, sgn = sinalArea(pts) >= 0 ? 1 : -1, zb = i * ALT.andar;
    for (k = 0; k < n; k++) {
      a = pts[k]; b = pts[(k + 1) % n]; l = hyp(b[0] - a[0], b[1] - a[1]);
      la = hyp(a[0] - pts[(k + n - 1) % n][0], a[1] - pts[(k + n - 1) % n][1]); lb = hyp(pts[(k + 2) % n][0] - b[0], pts[(k + 2) % n][1] - b[1]);
      if (l >= 0.95 && l <= 2.4 && la > l * 1.8 && lb > l * 1.8 && (!best || l < best.l)) best = { a: a, b: b, l: l };
    }
    if (!best) return null;
    var u = [(best.b[0] - best.a[0]) / best.l, (best.b[1] - best.a[1]) / best.l], w = [-sgn * u[1], sgn * u[0]], mid = soma(best.a, u, best.l / 2), fundo = null, ladoPredio = 0;
    casa.paredoes.forEach(function (q) { if (q.andar === i && q.coberta && distSeg(mid[0], mid[1], q.pts[0][0], q.pts[0][1], q.pts[1][0], q.pts[1][1]) < 0.2) fundo = q; });
    [-1, 1].forEach(function (s) { var p = soma(mid, u, s * (best.l / 2 + 0.1), w, 0.6); if (A.solido(p[0], p[1])) ladoPredio = s; });
    var livreW = best.l - 0.1 - (fundo ? 0 : 0.04), vaso = livreW >= 1.42 && ladoPredio !== 0, ws = clamp(livreW - (vaso ? 0.36 : 0) - 0.04, 0, 1.25), cs = -ladoPredio * (vaso ? 0.17 : 0), d0 = fundo ? 0.085 : 0.08, p, r, wn = [-w[0], -w[1]];
    if (ws < 0.98) return null;
    p = solto(i, soma(mid, u, cs, w, d0 + 0.34), w, ws, 0.68);
    if (!cabe(i, p.poli, reg)) return null;
    r = item(i, reg, 'sofa_fibra', p, w);
    p = solto(i, soma(mid, u, cs, w, d0 + 0.68 + 0.24 + 0.18), w, 0.52, 0.36);
    if (cabe(i, p.poli, reg)) item(i, reg, 'mesa_fibra', p, w);
    var postas = 0, dd, s;
    for (dd = d0 + 0.68 + 0.24 + 0.36 + 0.2 + 0.31; dd < 5.2 && postas < 2; dd += 0.1) {                         // poltronas viradas para o sofá
      s = ladoPredio ? -ladoPredio * (livreW / 2 - 0.34) : (postas ? 1 : -1) * (livreW / 2 - 0.34);
      p = solto(i, soma(mid, u, s, w, dd), wn, 0.62, 0.62);
      if (cabe(i, p.poli, reg)) { item(i, reg, 'poltrona_fibra', p, wn); postas++; dd += 0.72; }
    }
    if (vaso) { p = solto(i, soma(mid, u, ladoPredio * (best.l / 2 - 0.2), w, d0 + 0.17), w, 0.3, 0.3); if (cabe(i, p.poli, reg)) item(i, reg, 'vaso_planta', p, w); }
    else for (dd = 1.0; dd < 4.5; dd += 0.15) {                         // sem largura para o vaso ao lado do sofá: no primeiro canto livre junto da parede
      p = solto(i, soma(mid, u, (ladoPredio || 1) * (best.l / 2 - 0.22), w, dd), w, 0.3, 0.3);
      if (cabe(i, p.poli, reg)) { item(i, reg, 'vaso_planta', p, w); break; }
    }
    if (fundo) [-0.3, 0.3].forEach(function (du) {                       // duas arandelas tipo lanterna na parede do fundo
      var c = soma(mid, u, cs + du, w, 0.075), f = O.de('ferro'), g = O.de('luzFora');
      f.em(c[0], c[1], zb + 1.72, graus(u[0], u[1])); g.em(c[0], c[1], zb + 1.72, graus(u[0], u[1]));
      f.caixa(-0.055, 0, 0.2, 0.055, 0.1 * sgn, 0.225, 1); f.caixa(-0.055, 0, -0.01, 0.055, 0.1 * sgn, 0.012, 1); f.peca(new T3.ConeGeometry(0.075, 0.07, 4), c[0] + w[0] * 0.05, c[1] + w[1] * 0.05, zb + 1.72 + 0.26, graus(u[0], u[1]) + 45);
      [[-0.05, 0.005], [0.05, 0.005], [-0.05, 0.095], [0.05, 0.095]].forEach(function (q) { f.caixa(q[0] - 0.006, Math.min(q[1] * sgn - 0.006, q[1] * sgn + 0.006), 0, q[0] + 0.006, Math.max(q[1] * sgn - 0.006, q[1] * sgn + 0.006), 0.2, 1); });
      g.caixa(-0.04, Math.min(0.015 * sgn, 0.085 * sgn), 0.02, 0.04, Math.max(0.015 * sgn, 0.085 * sgn), 0.19, 1);
      f.em(); g.em();
    });
    return r;
  }

  /* para a etapa 2 (móveis que a pessoa arruma): o que já é fixo de obra, e a faixa livre no pé e no topo da escada */
  casa.nFixos = casa.blocos.map(function (b) { return b.length; });
  if (casa.esc) { var eE = casa.esc; casa.pePeca = [eE.pt.gA, eE.pt.eB, soma(eE.pt.eB, eE.d1, -0.45), soma(eE.pt.gA, eE.d1, -0.45)]; casa.topoPeca = [eE.pt.topo0, eE.pt.exT, soma(eE.pt.exT, eE.d2, 0.6), soma(eE.pt.topo0, eE.d2, 0.6)]; }
  /* ---------- percorre a tabela ---------- */
  an.forEach(function (A, i) {
    A.regioes.forEach(function (reg) {
      (MOBILIA[reg.id] || []).forEach(function (L) {
        var p = null;
        try { p = FAZ[L.item] ? FAZ[L.item](A, i, reg, L) : null; } catch (e) { p = null; if (window.console) console.warn('[tresd] móvel ' + L.item + ' de ' + reg.id + ' não pôde ser montado:', e); }
        if (p && L.id) postos[L.id] = p;
        casa.mobilia.push({ regiao: reg.id, item: L.item, id: L.id || null, posto: !!p, x: p && p.cx !== undefined ? +p.cx.toFixed(2) : null, y: p && p.cy !== undefined ? +p.cy.toFixed(2) : null });
      });
    });
  });
  /* o pé da escada não pode cair em cima de um móvel: o começo do caminho de subir e descer sozinho desvia para o lado livre */
  (function () {
    var e = casa.esc, k, q;
    function livre(q) {
      var j, b; for (j = 0; j < casa.blocos[0].length; j++) { b = casa.blocos[0][j]; if (q[0] > b.x0 - 0.3 && q[0] < b.x1 + 0.3 && q[1] > b.y0 - 0.3 && q[1] < b.y1 + 0.3) return false; }
      return !!an[0].regiaoEm(q[0], q[1]) && !an[0].solido(q[0], q[1]);
    }
    if (!e || livre(e.baixo)) return;
    for (k = 1; k <= 16; k++) { q = e.P((e.g1 + e.W1) / 2 - k * 0.06, -e.len1 - 0.7); if (livre(q)) { e.baixo = q; e.caminho[0] = q; return; } }
  })();
}

/* ---------- sofás: três modelos bem diferentes, de 2 e de 3 lugares. Trocam sem refazer a casa (botão "Sofás") ----------
   Referencial de cada sofá: x ao longo do comprimento (-W/2..W/2), y da frente (-D/2) para as costas (D/2), z para cima. */
var NOME_SOFA = ['Sem sofá', 'Cinza', 'Bege', 'Couro'], FORMA_SOFA = ['Reto', 'Retrátil', 'Baixo'];   // com outra cor de tecido escolhida, o modelo passa a ser chamado pela forma
var FAZ_SOFA = [null,
  function (m, W, D, n) {                                               // 1: reto, tecido cinza, braço fino, pés de madeira
    var x0 = -W / 2, x1 = W / 2, yf = -D / 2, yb = D / 2, t = m('tecCinza'), e = ESC.tec, b = m('tecEscuro'), w = m('mad'), ab = 0.13, ws = (W - 2 * ab) / n, k;
    [[x0 + 0.07, yf + 0.1], [x1 - 0.07, yf + 0.1], [x0 + 0.07, yb - 0.07], [x1 - 0.07, yb - 0.07]].forEach(function (p) { w.tuboLoc([p[0], p[1], 0.15], [p[0], p[1], 0], 0.024, 8, 0.015); });
    b.bloco(x0 + 0.01, yf + 0.05, 0.14, x1 - 0.01, yb - 0.01, 0.3, 0.01, e);
    t.almofada(x0, yf + 0.03, 0.16, x0 + ab, yb, 0.62, 0.035, e); t.almofada(x1 - ab, yf + 0.03, 0.16, x1, yb, 0.62, 0.035, e);
    t.almofada(x0 + ab - 0.01, yb - 0.17, 0.28, x1 - ab + 0.01, yb, 0.8, 0.035, e);
    for (k = 0; k < n; k++) {
      t.almofada(x0 + ab + k * ws + 0.004, yf, 0.29, x0 + ab + (k + 1) * ws - 0.004, yb - 0.15, 0.46, 0.045, e, [2, 1, 0.015]);
      t.almofada(x0 + ab + k * ws + 0.006, yb - 0.33, 0.44, x0 + ab + (k + 1) * ws - 0.006, yb - 0.13, 0.86, 0.06, e, [1, -1, 0.03]);
    }
  },
  function (m, W, D, n) {                                               // 2: retrátil, bege, braço largo, encosto em gomos
    var x0 = -W / 2, x1 = W / 2, yf = -D / 2, yb = D / 2, t = m('tecBege'), e = ESC.tec * 1.5, b = m('borracha'), ab = 0.23, ws = (W - 2 * ab) / n, k, a, c;
    b.caixa(x0 + 0.04, yf + 0.1, 0, x1 - 0.04, yb - 0.04, 0.06, 1, 15);
    t.almofada(x0 + 0.01, yf + 0.06, 0.05, x1 - 0.01, yb, 0.4, 0.05, e);
    t.almofada(x0, yf + 0.02, 0.05, x0 + ab, yb, 0.64, 0.09, e, [2, 1, 0.02]); t.almofada(x1 - ab, yf + 0.02, 0.05, x1, yb, 0.64, 0.09, e, [2, 1, 0.02]);
    for (k = 0; k < n; k++) {
      a = x0 + ab + k * ws; c = a + ws;
      t.almofada(a + 0.004, yf, 0.2, c - 0.004, yf + 0.16, 0.42, 0.06, e, [1, -1, 0.02]);            // frente do assento (por onde abre o retrátil)
      t.almofada(a + 0.004, yf + 0.01, 0.36, c - 0.004, yb - 0.2, 0.5, 0.07, e, [2, 1, 0.03]);
      t.almofada(a + 0.004, yb - 0.36, 0.44, c - 0.004, yb - 0.04, 0.72, 0.09, e, [1, -1, 0.04]);     // gomo lombar
      t.almofada(a + 0.004, yb - 0.3, 0.68, c - 0.004, yb - 0.02, 0.97, 0.1, e, [1, -1, 0.035]);      // gomo da cabeça
    }
  },
  function (m, W, D, n) {                                               // 3: couro caramelo com costura aparente, baixo, pés de metal
    var x0 = -W / 2, x1 = W / 2, yf = -D / 2, yb = D / 2, c = m('couro'), e = ESC.couro, f = m('ferro'), s = m('borracha'), ab = 0.1, ws = (W - 2 * ab) / n, k, xs;
    [[x0 + 0.05, yf + 0.08], [x1 - 0.05, yf + 0.08], [x0 + 0.05, yb - 0.06], [x1 - 0.05, yb - 0.06], [0, yf + 0.08], [0, yb - 0.06]].forEach(function (p) { f.caixa(p[0] - 0.012, p[1] - 0.012, 0, p[0] + 0.012, p[1] + 0.012, 0.17, 1, 15); });
    f.caixa(x0 + 0.04, yf + 0.07, 0.15, x1 - 0.04, yb - 0.05, 0.175, 1);
    c.almofada(x0 + 0.01, yf + 0.04, 0.17, x1 - 0.01, yb - 0.01, 0.27, 0.025, e);
    c.almofada(x0, yf + 0.03, 0.17, x0 + ab, yb, 0.6, 0.03, e); c.almofada(x1 - ab, yf + 0.03, 0.17, x1, yb, 0.6, 0.03, e);
    c.almofada(x0 + ab - 0.005, yf, 0.26, x1 - ab + 0.005, yb - 0.17, 0.43, 0.04, e);
    c.almofada(x0 + ab - 0.005, yb - 0.2, 0.3, x1 - ab + 0.005, yb, 0.78, 0.04, e);
    for (k = 0; k < n; k++) { c.almofada(x0 + ab + k * ws + 0.004, yb - 0.3, 0.42, x0 + ab + (k + 1) * ws - 0.004, yb - 0.16, 0.8, 0.045, e, [1, -1, 0.02]); s.pecaLoc(new T3.SphereGeometry(0.013, 8, 6), x0 + ab + (k + 0.5) * ws, yb - 0.322, 0.63); }
    for (k = 1; k < n; k++) { xs = x0 + ab + k * ws; s.caixa(xs - 0.003, yf + 0.035, 0.428, xs + 0.003, yb - 0.3, 0.4335, 1, 32 | 1 | 2 | 4); s.caixa(xs - 0.003, yf - 0.001, 0.3, xs + 0.003, yf + 0.035, 0.425, 1, 4 | 1 | 2); }
    s.caixa(x0 + ab + 0.03, yf + 0.05, 0.4285, x1 - ab - 0.03, yf + 0.056, 0.433, 1, 32 | 4 | 8);                                 // pesponto ao longo da borda do assento
  }
];
/* uma malha por material, a partir de uma obra */
function malhasDe(O, G) {
  Object.keys(O.m).forEach(function (ch) {
    var geo = O.m[ch].pronta(), mat = MAT[ch] || (ch === 'luzTeto' || ch === 'luzFora' ? MAT.luzOff : MAT.conc), r = REGRA[ch] || {}, mesh;
    if (!geo) return;
    if (mat.vertexColors && !geo.attributes.color) { var cv = new Float32Array(geo.attributes.position.count * 3); cv.fill(1); geo.setAttribute('color', new T3.BufferAttribute(cv, 3)); }   // materiais pintáveis: cor por vértice (branco = cor original)
    mesh = new T3.Mesh(geo, mat); mesh.name = ch; mesh.userData.chave = ch;
    mesh.castShadow = r.sombra !== false && ch.indexOf('luz') !== 0; mesh.receiveShadow = ch.indexOf('luz') !== 0;
    if (r.camada) mesh.layers.set(r.camada);
    if (r.ordem) mesh.renderOrder = r.ordem;
    mesh.matrixAutoUpdate = false; mesh.frustumCulled = true;
    G.add(mesh);
  });
  return G;
}
/* =====================================================================================================
   CATÁLOGO DE PEÇAS (móveis soltos). Cada peça desenha a si mesma a partir de um item da lista:
   faz(it, B, A, cfg, O)   B(ch) = malha no referencial "de parede": x ao longo (0..w), y das costas (0) para a frente (d)
                           A(ch) = malha no referencial "de sofá": centro na origem, x ao longo, y da frente (-d/2) para as costas (d/2)
   chao: não barra a passagem (tapete) · alto: faixa de altura que precisa de parede livre atrás · sofa: segue o botão "Sofás"
   ===================================================================================================== */
function sofaFibra(A, W, D, lug) {                                    // fibra sintética cinza-escura com almofadas (fotos da varanda)
  var m = A('fibra'), a = A('tecEscuro'), e = ESC.fibra, x0 = -W / 2, y0 = -D / 2, k, wa = 0.09, ws = (W - 2 * wa) / lug;
  m.bloco(x0, y0 + 0.03, 0.04, x0 + W, y0 + D, 0.27, 0.012, e); m.bloco(x0, y0 + 0.02, 0.04, x0 + wa, y0 + D, 0.58, 0.02, e); m.bloco(x0 + W - wa, y0 + 0.02, 0.04, x0 + W, y0 + D, 0.58, 0.02, e);
  m.bloco(x0 + wa, y0 + D - 0.1, 0.27, x0 + W - wa, y0 + D, 0.74, 0.02, e);
  for (k = 0; k < lug; k++) { a.almofada(x0 + wa + k * ws + 0.006, y0, 0.27, x0 + wa + (k + 1) * ws - 0.006, y0 + D - 0.1, 0.37, 0.035, ESC.tec, [2, 1, 0.012]); a.almofada(x0 + wa + k * ws + 0.012, y0 + D - 0.2, 0.37, x0 + wa + (k + 1) * ws - 0.012, y0 + D - 0.09, 0.7, 0.04, ESC.tec, [1, -1, 0.015]); }
}
/* cor da peça (etapa 3B): [id, nome, cor da amostra, material]. TROCA_COR diz que materiais do desenho da peça dão lugar ao escolhido */
var CORES_PECA = {
  tecido: [['cinza', 'Cinza', '#868a90', 'tecCinza'], ['bege', 'Bege', '#cfc0a4', 'tecBege'], ['grafite', 'Grafite', '#3d4046', 'tecEscuro'], ['azul', 'Azul', '#4f6f95', 'tecAzul'], ['verde', 'Verde', '#6f8a63', 'tecVerde'], ['terracota', 'Terracota', '#b06a4a', 'tecTerra'], ['caramelo', 'Caramelo', '#b5814f', 'tecCaramelo'], ['branco', 'Branco', '#efede7', 'tecBranco'], ['marinho', 'Azul-marinho', '#1c2c57', 'tecMarinho']],
  tapete: [['bege', 'Bege', '#d9c9a9', 'tapete'], ['marinho', 'Azul-marinho', '#22356a', 'tapeteAzul'], ['cinza', 'Cinza', '#a4a6a8', 'tapeteCinza']],
  led: [['azul', 'Azul', '#5fc8ff', 'luzNeonA', 'luzHaloA'], ['rosa', 'Rosa', '#ff5fa8', 'luzNeonR', 'luzHaloR'], ['amarelo', 'Amarelo', '#ffd95f', 'luzNeonY', 'luzHaloY']],
  madeira: [['clara', 'Madeira clara', '#d9bb8c', 'madClara'], ['media', 'Madeira média', '#a9743f', 'mad'], ['escura', 'Madeira escura', '#5a3a28', 'nogueira']],
  marcenaria: [['mel', 'Carvalho mel', '#d8a45c', 'madMel'], ['clara', 'Madeira clara', '#d9bb8c', 'madClara'], ['media', 'Madeira média', '#a9743f', 'mad'], ['escura', 'Madeira escura', '#5a3a28', 'nogueira']],   // marcenaria dos quartos: nasce em carvalho mel
  laca: [['branca', 'Laca branca', '#f3f1eb', 'laca'], ['preta', 'Laca preta', '#161618', 'preto']],
  neon: [['rosa', 'Rosa', '#ff5fa8', 'luzNeonR', 'luzHaloR'], ['azul', 'Azul', '#5fc8ff', 'luzNeonA', 'luzHaloA'], ['amarelo', 'Amarelo', '#ffd95f', 'luzNeonY', 'luzHaloY']]
};
var TROCA_COR = { tecido: ['tecCinza', 'tecBege', 'couro'], madeira: ['mad'], marcenaria: ['madMel'], laca: ['laca', 'armario'], neon: ['luzNeonR'], tapete: ['tapete'], led: ['luzNeonA'] };
/* a paleta de uma peça pode depender do modelo: 'tecido', ou ['madeira', 'laca'] (modelo 1 em madeira, modelo 2 em laca) */
function paletaDe(pc, m) { var c = pc && pc.cores; return !c ? '' : typeof c === 'string' ? c : c[((m || 1) - 1) % c.length] || ''; }
function corDaPeca(pc, m, id) { var l = CORES_PECA[paletaDe(pc, m)], k; if (id && l) for (k = 0; k < l.length; k++) if (l[k][0] === id) return l[k]; return null; }
var PECAS = {
  sofa2: { nome: 'Sofá de 2 lugares', sofa: true, faz: function (it, B, A, cfg) { var m = it.m || cfg.sofa; if (FAZ_SOFA[m]) FAZ_SOFA[m](A, it.w, it.d, 2); } },
  sofa3: { nome: 'Sofá de 3 lugares', sofa: true, faz: function (it, B, A, cfg) { var m = it.m || cfg.sofa; if (FAZ_SOFA[m]) FAZ_SOFA[m](A, it.w, it.d, 3); } },
  painel_tv: { nome: 'Painel de TV', alto: [0.2, 2.1], faz: function (it, B) {      // painel de madeira com prateleira, gavetas e a TV (foto da sala)
    var W = it.w, D = it.d, m = B('mad'), x;
    m.bloco(0, 0, 0.66, W, 0.035, 1.3, 0.003, ESC.mad); m.bloco(0, 0, 1.305, W, 0.035, 1.96, 0.003, ESC.mad);
    m.bloco(-0.04, 0, 1.965, W * 0.92, 0.26, 2.0, 0.004, ESC.mad); m.bloco(-0.04, 0, 2.0, W * 0.92, 0.03, 2.22, 0.003, ESC.mad);
    m.bloco(-0.06, 0, 0.60, W + 0.06, D, 0.64, 0.004, ESC.mad); m.bloco(-0.06, 0.02, 0.30, W + 0.06, D - 0.02, 0.33, 0.004, ESC.mad);
    [[-0.06, 0.48], [W + 0.06 - 0.54, W + 0.06]].forEach(function (g) { m.bloco(g[0], 0.02, 0.33, g[1], D - 0.03, 0.6, 0.003, ESC.mad); m.bloco(g[0] + 0.004, D - 0.03, 0.334, g[1] - 0.004, D - 0.008, 0.596, 0.003, ESC.mad); });
    B('borracha').caixa(0.48, 0, 0.33, W - 0.48, 0.012, 0.6, 1, 8);
    m = B('inox'); [0.21, W - 0.21].forEach(function (cx) { m.caixa(cx - 0.11, D - 0.008, 0.46, cx + 0.11, D + 0.012, 0.472, 1); });
    x = Math.min(1.14, W * 0.74); B('tela').bloco(W / 2 - x / 2, 0.035, 1.0, W / 2 + x / 2, 0.075, 1.0 + x * 0.575, 0.006, 1);
  } },
  aparador_cafe: { nome: 'Aparador do café', faz: function (it, B, A, cfg, O) {     // tampo de vidro sobre duas colunas de pedra clara, enfeite de ferro; em cima: máquina de cápsulas, bomboniere e uma fruteira
    var W = it.w, D = it.d, m = B('pedraClara'), cw = 0.17, cd = Math.min(0.2, D - 0.08), y0 = 0.05, k, f = B('ferro'), v = B('vidroMesa'), xm = W * 0.2, xb = W * 0.78, ep = 2.4, vao = W - 0.12 - 2 * cw, nr = Math.max(2, Math.round(vao / 0.118));
    [0.06, W - 0.06 - cw].forEach(function (x) { m.bloco(x - 0.015, y0 - 0.015, 0, x + cw + 0.015, y0 + cd + 0.015, 0.05, 0.006, ep); m.bloco(x, y0, 0.05, x + cw, y0 + cd, 0.7, 0.008, ep); m.bloco(x - 0.012, y0 - 0.012, 0.7, x + cw + 0.012, y0 + cd + 0.012, 0.74, 0.006, ep); });
    f.caixa(0.06 + cw, y0 + cd / 2 - 0.006, 0.4, W - 0.06 - cw, y0 + cd / 2 + 0.006, 0.412, 1); f.caixa(0.06 + cw, y0 + cd / 2 - 0.006, 0.528, W - 0.06 - cw, y0 + cd / 2 + 0.006, 0.54, 1);
    for (k = 0; k < nr; k++) {                                         // enfeite de ferro: argolas em pé entre as duas barras, com uma folhinha em cada encontro
      f.pecaLoc(new T3.TorusGeometry(Math.min(0.052, vao / nr / 2 - 0.006), 0.0055, 6, 20), 0.06 + cw + vao * (k + 0.5) / nr, y0 + cd / 2, 0.47);
      if (k) f.pecaLoc(new T3.SphereGeometry(0.017, 8, 6), 0.06 + cw + vao * k / nr, y0 + cd / 2, 0.47, 0.55, 1.5, 0.3);
    }
    v.bloco(-0.04, 0.005, 0.74, W + 0.04, D, 0.752, 0.004, 1);
    m = B('preto'); m.bloco(xm - 0.06, D * 0.3, 0.752, xm + 0.06, D * 0.3 + 0.22, 0.79, 0.008, 1); m.bloco(xm - 0.055, D * 0.3, 0.79, xm + 0.055, D * 0.3 + 0.1, 0.98, 0.012, 1); m.bloco(xm - 0.05, D * 0.3 + 0.08, 0.93, xm + 0.05, D * 0.3 + 0.19, 0.985, 0.012, 1);   // máquina de cápsulas
    B('inox').pecaLoc(new T3.CylinderGeometry(0.012, 0.012, 0.03, 10), xm, D * 0.3 + 0.15, 0.918); B('louca').pecaLoc(new T3.CylinderGeometry(0.03, 0.022, 0.05, 14), xm, D * 0.3 + 0.15, 0.815);
    v.pecaLoc(new T3.SphereGeometry(0.085, 16, 10, 0, 6.2832, 0.5, 2.3), xb, D * 0.55, 0.835); v.pecaLoc(new T3.CylinderGeometry(0.05, 0.062, 0.012, 16), xb, D * 0.55, 0.905); v.pecaLoc(new T3.SphereGeometry(0.018, 10, 8), xb, D * 0.55, 0.925); v.pecaLoc(new T3.CylinderGeometry(0.03, 0.045, 0.02, 14), xb, D * 0.55, 0.762);   // bomboniere de vidro com tampa
    for (k = 0; k < 9; k++) B(k % 3 === 0 ? 'vermelho' : k % 3 === 1 ? 'dourado' : 'verde').pecaLoc(new T3.SphereGeometry(0.016, 8, 6), xb + Math.cos(k * 2.4) * 0.035 * (k % 2 + 0.6), D * 0.55 + Math.sin(k * 2.4) * 0.035 * (k % 2 + 0.6), 0.795 + (k % 3) * 0.02);
    B('dourado').pecaLoc(new T3.SphereGeometry(0.11, 16, 8, 0, 6.2832, 1.75, 1.39), W * 0.49, D * 0.5, 0.865, 1.25, 0.42, 0.7);   // fruteira dourada
  } },
  mesinha: { nome: 'Mesinha vermelha com abajur', redondo: true, faz: function (it, B) {      // baú baixo vermelho com tampo em bandeja, travessa com friso de metal e um abajur de cúpula escura (foto da sala)
    var W = it.w, D = it.d, m = B('vermelho'), cx = W * 0.42, cy = D * 0.5, t = 0.016;
    [[0.012, 0.012], [W - 0.067, 0.012], [0.012, D - 0.067], [W - 0.067, D - 0.067]].forEach(function (q) { m.bloco(q[0], q[1], 0, q[0] + 0.055, q[1] + 0.055, 0.24, 0.006, 1, true); });
    m.bloco(0.05, D - 0.05, 0.07, W - 0.05, D - 0.022, 0.125, 0.004, 1); m.bloco(0.05, 0.022, 0.07, W - 0.05, 0.05, 0.125, 0.004, 1);
    m.bloco(0.004, 0.004, 0.21, W - 0.004, D - 0.004, 0.47, 0.01, 1); m.bloco(-0.012, -0.012, 0.47, W + 0.012, D + 0.012, 0.492, 0.006, 1);
    m.caixa(-0.012, -0.012, 0.492, W + 0.012, -0.012 + t, 0.53, 1, 47); m.caixa(-0.012, D + 0.012 - t, 0.492, W + 0.012, D + 0.012, 0.53, 1, 47);
    m.caixa(-0.012, -0.012 + t, 0.492, -0.012 + t, D + 0.012 - t, 0.53, 1, 47); m.caixa(W + 0.012 - t, -0.012 + t, 0.492, W + 0.012, D + 0.012 - t, 0.53, 1, 47);
    B('inox').caixa(0.09, D - 0.022, 0.088, W - 0.09, D - 0.019, 0.108, 1, 8 | 32 | 16);
    m = B('inox'); m.pecaLoc(new T3.CylinderGeometry(0.058, 0.066, 0.014, 18), cx, cy, 0.499); m.tuboLoc([cx, cy, 0.5], [cx, cy, 0.66], 0.007, 6);
    m = B('tecEscuro'); m.pecaLoc(new T3.CylinderGeometry(0.07, 0.078, 0.3, 22, 1, false), cx, cy, 0.8);
  } },
  tapete: { nome: 'Tapete felpudo', chao: true, faz: function (it, B) { B('tapete').bloco(0, 0, 0.002, it.w, it.d, 0.024, 0.01, ESC.felpa, true); } },
  geladeira: { nome: 'Geladeira duplex', faz: function (it, B) {
    var W = it.w, D = it.d, m = B('armario');
    m.bloco(0.01, 0.03, 0.02, W - 0.01, D - 0.06, 1.76, 0.012, 1); m.bloco(0.012, D - 0.058, 0.03, W - 0.012, D, 1.22, 0.018, 1); m.bloco(0.012, D - 0.058, 1.235, W - 0.012, D, 1.755, 0.018, 1);
    m = B('inox'); m.caixa(0.05, D, 0.75, 0.075, D + 0.035, 1.15, 1); m.caixa(0.05, D, 1.3, 0.075, D + 0.035, 1.6, 1);
    B('borracha').caixa(0.03, 0.05, 0, W - 0.03, D - 0.05, 0.02, 1, 15);
  } },
  maquina: { nome: 'Máquina de lavar', faz: function (it, B) {
    var W = it.w, D = it.d, m = B('armario');
    m.bloco(0.01, 0.03, 0.02, W - 0.01, D, 0.9, 0.02, 1); m.bloco(0.01, 0.03, 0.9, W - 0.01, 0.16, 1.0, 0.015, 1); m.bloco(0.05, 0.18, 0.9, W - 0.05, D - 0.04, 0.925, 0.01, 1);
    B('tela').pecaLoc(new T3.CylinderGeometry(0.17, 0.17, 0.006, 24), W / 2, (0.18 + D - 0.04) / 2, 0.928);
    B('borracha').caixa(0.06, 0.158, 0.93, W - 0.06, 0.162, 0.98, 1, 8);
  } },
  espelho_apoiado: { nome: 'Espelho apoiado', chao: true, faz: function (it, B) {
    var W = it.w, m = B('nogueira');
    m.face([0, 0.14, 0], [W, 0.14, 0], [W, 0.025, 0.78], [0, 0.025, 0.78], [0, 1, 0.2], ESC.mad); m.face([0, 0.125, 0], [W, 0.125, 0], [W, 0.01, 0.78], [0, 0.01, 0.78], [0, -1, -0.2], ESC.mad);
    B('espelho').face([0.025, 0.143, 0.03], [W - 0.025, 0.143, 0.03], [W - 0.025, 0.031, 0.755], [0.025, 0.031, 0.755], [0, 1, 0.2], 1);
  } },
  sofa_fibra: { nome: 'Sofá de fibra (varanda)', faz: function (it, B, A) { sofaFibra(A, it.w, it.d, 2); } },
  poltrona_fibra: { nome: 'Poltrona de fibra', redondo: true, faz: function (it, B, A) { sofaFibra(A, it.w, it.d, 1); } },
  mesa_fibra: { nome: 'Mesinha de fibra', redondo: true, faz: function (it, B) { B('fibra').bloco(0, 0, 0.03, it.w, it.d, 0.34, 0.012, ESC.fibra, true); B('tecEscuro').bloco(-0.01, -0.01, 0.34, it.w + 0.01, it.d + 0.01, 0.365, 0.008, ESC.tec); } },
  vaso_planta: { nome: 'Vaso alto com planta', redondo: true, faz: function (it, B, A, cfg, O, zb) {
    var c = [it.x, it.y], m = O.de('nogueira').em(), g = O.de('planta').em(), k, j, a, r0, h, base;
    m.peca(new T3.CylinderGeometry(0.2, 0.12, 0.86, 4, 1, false), c[0], c[1], zb + 0.43, 45); O.de('borracha').em().peca(new T3.CylinderGeometry(0.165, 0.165, 0.01, 4), c[0], c[1], zb + 0.84, 45);
    m.tubo([c[0], c[1], zb + 0.84], [c[0] + 0.03, c[1], zb + 1.75], 0.016, 6); m.tubo([c[0], c[1], zb + 0.84], [c[0] - 0.07, c[1] + 0.04, zb + 1.25], 0.014, 6);
    [[0.03, 0, 1.75, 15, 0.52], [-0.07, 0.04, 1.25, 11, 0.42]].forEach(function (t, ti) {
      for (k = 0; k < t[3]; k++) {
        a = k * 2.399 + ti; h = 0.25 + 0.55 * hash2(k, ti, 7); base = [c[0] + t[0], c[1] + t[1], zb + t[2]]; r0 = t[4] * (0.75 + 0.3 * hash2(k, ti, 9));
        for (j = 0; j < 3; j++) {
          var f0 = j / 3, f1 = (j + 1) / 3, z0 = h * Math.sin(f0 * 2.2) * 0.5 - f0 * f0 * 0.28, z1 = h * Math.sin(f1 * 2.2) * 0.5 - f1 * f1 * 0.28, w0 = 0.028 * (1 - f0 * 0.8), w1 = 0.028 * (1 - f1 * 0.8) * (j === 2 ? 0.1 : 1), ca = Math.cos(a), sa = Math.sin(a);
          g.face([base[0] + ca * r0 * f0 - sa * w0, base[1] + sa * r0 * f0 + ca * w0, base[2] + z0], [base[0] + ca * r0 * f0 + sa * w0, base[1] + sa * r0 * f0 - ca * w0, base[2] + z0],
            [base[0] + ca * r0 * f1 + sa * w1, base[1] + sa * r0 * f1 - ca * w1, base[2] + z1], [base[0] + ca * r0 * f1 - sa * w1, base[1] + sa * r0 * f1 + ca * w1, base[2] + z1], [0, 0, 1], 1);
        }
      }
    });
  } }
};
/* os itens da lista viram um grupo de malhas (uma por material) e os segmentos que barram a passagem em cada andar.
   cfg.sofa = modelo dos sofás (0 = sem sofá). É refeito sozinho, sem tocar na casa, quando a lista ou o modelo mudam. */
function construirItens(casa, cfg) {
  var O = new Obra(), segs = casa.an.map(function () { return []; });
  (cfg.itens || casa.itens || []).forEach(function (it) {
    var pc = PECAS[it.k]; if (!pc || it.oculto || (pc.sofa && !FAZ_SOFA[it.m || cfg.sofa]) || it.a >= casa.an.length) return;
    if (cfg.menos && cfg.menos.indexOf(it) >= 0) return;
    var zb = it.a * ALT.andar + (it.z || 0), g = it.g * Math.PI / 180, fx = Math.cos(g), fy = Math.sin(g), xb = [fy, -fx], av = 0, ob;
    if (it.pa && !pc.fundo) (cfg.todos || cfg.itens || casa.itens || []).forEach(function (o) {      // por cima de um revestimento de parede (ripado, tijolinho): a peça sai a espessura dele para fora
      var po = PECAS[o.k]; if (o === it || !po || !po.fundo || !o.pa || o.oculto || o.a !== it.a || o.g !== it.g || Math.abs((o.x - it.x) * fx + (o.y - it.y) * fy) > 0.3) return;
      if (Math.abs((o.x - it.x) * xb[0] + (o.y - it.y) * xb[1]) < (o.w + it.w) / 2 && (it.z || 0) < (o.z || 0) + (o.h || po.alt) && (o.z || 0) < (it.z || 0) + (it.h || pc.alt)) av = Math.max(av, o.d);
    });
    ob = [it.x + fx * av - xb[0] * it.w / 2 - fx * it.d / 2, it.y + fy * av - xb[1] * it.w / 2 - fy * it.d / 2];
    var aA = Math.atan2(fx, -fy) * 180 / Math.PI, aB = Math.atan2(-fx, fy) * 180 / Math.PI, p1 = [ob[0] + xb[0] * it.w, ob[1] + xb[1] * it.w], poli = [ob, p1, [p1[0] + fx * it.d, p1[1] + fy * it.d], [ob[0] + fx * it.d, ob[1] + fy * it.d]];
    var cp = corDaPeca(pc, it.m, it.c), tr = cp ? TROCA_COR[paletaDe(pc, it.m)] : null;
    var cor = function (ch) { return tr && tr.indexOf(ch) >= 0 ? cp[3] : cp && cp[4] && /^luzHalo[RAY]$/.test(ch) ? cp[4] : ch; };                    // cor escolhida: troca o material principal da peça
    pc.faz(it, function (ch) { return O.de(cor(ch)).em(ob[0], ob[1], zb, aB); }, function (ch) { return O.de(cor(ch)).em(it.x + fx * av, it.y + fy * av, zb, aA); }, cfg, O, zb);
    Object.keys(O.m).forEach(function (ch) { O.m[ch].em(); O.m[ch].gira = false; });
    if (pc.redondo) {                                                  // peça pequena: a barreira tem os cantos cortados, para quem esbarra escorregar em volta em vez de travar
      var cq = 0.3 * Math.min(it.w, it.d), hw = it.w / 2, hd = it.d / 2;
      poli = [[-hw + cq, -hd], [hw - cq, -hd], [hw, -hd + cq], [hw, hd - cq], [hw - cq, hd], [-hw + cq, hd], [-hw, hd - cq], [-hw, -hd + cq]].map(function (q) { return [it.x + xb[0] * q[0] + fx * q[1], it.y + xb[1] * q[0] + fy * q[1]]; });
    }
    if (!pc.chao && !pc.parede && !(it.z > 0)) {                       // sombra de contato: mancha escura e macia no piso, debaixo do móvel
      var sm = O.de('sombraChao'), sq = 0.11, sc = [[-it.w / 2 - sq, -it.d / 2 - sq], [it.w / 2 + sq, -it.d / 2 - sq], [it.w / 2 + sq, it.d / 2 + sq], [-it.w / 2 - sq, it.d / 2 + sq]].map(function (q) { return [it.x + xb[0] * q[0] + fx * q[1], it.y + xb[1] * q[0] + fy * q[1], zb + 0.006]; });
      sm.quad(sc[0], sc[1], sc[2], sc[3], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
    if (!pc.chao && !(it.z > 0)) poli.forEach(function (a, k) { var b = poli[(k + 1) % poli.length]; segs[it.a].push([a[0], a[1], b[0], b[1]]); });
  });
  return { grupo: malhasDe(O, new T3.Group()), segs: segs };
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
          if (esc.hall && pontoEmPoli(esc.hall.poli, x, y)) continue;   // o hall rebaixado tem o spot dele
        }
        if (esc && i === 1 && esc.forroSup && esc.forroSup.reg === c.id && noRet(esc.forroSup.ret, x, y, 0.5)) continue;   // o forro rebaixado de cima tem os spots dele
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
    if (i === 0 && esc && esc.hall) L.push({ x: esc.hall.centro[0], y: esc.hall.centro[1], z: esc.hall.z - 0.05, cor: quente, pot: 6.5, alc: 3.4, andar: 0, reg: esc.hall.reg, tipo: 'plafon', spot: true, sempre: false });
    if (i === 1 && esc && esc.forroSup) (function (F) {               // fileira de spots redondos no forro rebaixado (foto): uma fonte de luz só, no meio, e os outros desenhados
      var n = F.spots.length, mx = 0, my = 0; F.spots.forEach(function (q) { mx += q[0] / n; my += q[1] / n; });
      L.push({ x: mx, y: my, z: i * ALT.andar + F.z - 0.05, cor: quente, pot: 9, alc: 4.2, andar: 1, reg: F.reg, tipo: 'plafon', spot: true, redondo: true, pontos: F.spots, sempre: false });
    })(esc.forroSup);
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
  if (L.length > N_LAMP - 1) L.length = N_LAMP - 1;                    // fica um lugar para a luz da piscina
  L.forEach(function (l, k) { l.k = k; });
}
function luzDaPiscina(casa) {                                         // depois dos móveis: é o croqui dos móveis que diz onde fica a piscina
  var L = casa.lampadas, r;
  if (!casa.piscina || L.length >= N_LAMP) return;
  r = casa.piscina.r; L.push({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, z: casa.piscina.zAgua + 0.3, cor: [0.2, 0.72, 1.0], pot: 9, alc: 4.6, andar: casa.piscina.andar, reg: 'piscina', tipo: 'piscina', sempre: false });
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
    casa.lampadas.forEach(function (l) { if (l.andar === andar && !l.deLed) fontes.push([l.x, l.y, l.pot / 16, 1.7, l.alc + 0.8, 0, 0, EL, false]); });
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
    if (l.semPeca) return;                                             // a peça é desenhada pela arrumação (pendente do quarto)
    var cmd = null; if (l.tipo === 'plafon') casa.an[l.andar].comodos.forEach(function (c) { if (c.id === l.reg) cmd = c; });
    if (l.tipo === 'plafon' && cmd && cmd.piso === 30) {               // cozinha (fotos): luminária de placa de vidro quadrada com lâmpadas à vista
      var zk = l.z + 0.13, mk = O.de(l.sempre ? 'luzAuto' : 'luzTeto');
      O.de('vidroMesa').caixa(l.x - 0.2, l.y - 0.2, zk - 0.07, l.x + 0.2, l.y + 0.2, zk - 0.062, 1); O.de('inox').caixa(l.x - 0.07, l.y - 0.07, zk - 0.062, l.x + 0.07, l.y + 0.07, zk, 1);
      [[-0.09, 0], [0.09, 0], [0, 0.09]].forEach(function (d) { mk.peca(new T3.SphereGeometry(0.032, 10, 8), l.x + d[0], l.y + d[1], zk - 0.105); });
    } else if (l.globo) {                                              // pendente da sala (foto): canopla, haste e um globo de vidro com a lâmpada dentro
      O.de('inox').peca(new T3.CylinderGeometry(0.06, 0.06, 0.02, 20), l.x, l.y, l.zTeto - 0.01); O.de('inox').tubo([l.x, l.y, l.zTeto - 0.02], [l.x, l.y, l.z + 0.17], 0.006, 6);
      O.de('inox').peca(new T3.CylinderGeometry(0.035, 0.05, 0.05, 16), l.x, l.y, l.z + 0.165);
      O.de('vidroMesa').peca(new T3.SphereGeometry(0.2, 28, 18, 0, 6.2832, 0.16, 2.42), l.x, l.y, l.z);
      O.de(l.sempre ? 'luzAuto' : 'luzTeto').peca(new T3.SphereGeometry(0.045, 12, 10), l.x, l.y, l.z + 0.06);
    } else if (l.fio) {                                                // lâmpada no fio (foto da sala de cima): canopla, fio preto, soquete e a lâmpada
      O.de('preto').peca(new T3.CylinderGeometry(0.045, 0.045, 0.018, 16), l.x, l.y, l.zTeto - 0.009); O.de('preto').tubo([l.x, l.y, l.zTeto - 0.018], [l.x, l.y, l.z + 0.11], 0.004, 5);
      O.de('preto').peca(new T3.CylinderGeometry(0.022, 0.026, 0.06, 12), l.x, l.y, l.z + 0.085); O.de(l.sempre ? 'luzAuto' : 'luzTeto').peca(new T3.SphereGeometry(0.036, 14, 10), l.x, l.y, l.z + 0.025, 0, 1, 1.25, 1);
    } else if (l.spot && l.redondo) {                                  // spots redondos embutidos no forro rebaixado do 2º andar (foto)
      (l.pontos || [[l.x, l.y]]).forEach(function (q) {
        O.de(l.sempre ? 'luzAuto' : 'luzTeto').peca(new T3.CylinderGeometry(0.038, 0.038, 0.006, 20), q[0], q[1], l.z + 0.046);
        O.de('alu').peca(new T3.CylinderGeometry(0.052, 0.052, 0.008, 24, 1, true), q[0], q[1], l.z + 0.046); O.de('laca').peca(new T3.RingGeometry(0.038, 0.052, 24).rotateX(Math.PI / 2), q[0], q[1], l.z + 0.0425);
      });
    } else if (l.spot) {                                               // spot quadrado embutido no forro rebaixado do hall (foto)
      O.de(l.sempre ? 'luzAuto' : 'luzTeto').caixa(l.x - 0.055, l.y - 0.055, l.z + 0.042, l.x + 0.055, l.y + 0.055, l.z + 0.05, 1, 16);
      O.de('laca').caixa(l.x - 0.075, l.y - 0.075, l.z + 0.044, l.x + 0.075, l.y + 0.075, l.z + 0.0505, 1, 31);
    } else if (l.tipo === 'plafon' && l.led) {                         // plafon redondo de LED (quartos): disco largo de luz com aro branco fino
      var zl = l.z + 0.13;
      O.de(l.sempre ? 'luzAuto' : 'luzTeto').peca(new T3.CylinderGeometry(0.2, 0.2, 0.012, 36), l.x, l.y, zl - 0.046);
      O.de('laca').peca(new T3.CylinderGeometry(0.222, 0.222, 0.05, 36, 1, true), l.x, l.y, zl - 0.025); O.de('laca').peca(new T3.RingGeometry(0.2, 0.222, 36).rotateX(Math.PI / 2), l.x, l.y, zl - 0.0502);
    } else if (l.tipo === 'plafon') {
      var m = O.de(l.sempre ? 'luzAuto' : 'luzTeto'), zt = l.z + 0.13;
      m.peca(new T3.CylinderGeometry(0.15, 0.15, 0.03, 32), l.x, l.y, zt - 0.027);
      O.de('alu').peca(new T3.CylinderGeometry(0.165, 0.165, 0.012, 32, 1, true), l.x, l.y, zt - 0.006);
    } else if (l.tipo === 'arandela') {                                // arandela redonda tipo tartaruga (foto do terraço)
      var ga = graus(l.nx, l.ny) , q = new T3.Quaternion().setFromUnitVectors(new T3.Vector3(0, 1, 0), new T3.Vector3(l.nx, 0, -l.ny));
      var mA = new T3.Matrix4().compose(new T3.Vector3(l.fx + l.nx * 0.02, l.z, -(l.fy + l.ny * 0.02)), q, new T3.Vector3(1, 1, 1)), mB = new T3.Matrix4().compose(new T3.Vector3(l.fx + l.nx * 0.055, l.z, -(l.fy + l.ny * 0.055)), q, new T3.Vector3(1, 0.55, 1));
      O.de('plastico').geo(new T3.CylinderGeometry(0.1, 0.105, 0.04, 20), mA); O.de('luzFora').geo(new T3.SphereGeometry(0.082, 16, 10), mB);
    }
  });
}
/* tudo pronto: uma malha por material */
function montarCasa(casa) {
  var G = malhasDe(casa.obra, new T3.Group()), cx = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
  casa.colisaoBase = casa.colisao.map(function (c) { return c.slice(); });            // sem os sofás (que entram e saem)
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
  for (i = 0; i < casa.an.length; i++) { q.guardas(casa.an[i], i); yield; }
  iluminar(casa);                                                     // antes dos móveis: o refletor do terraço fica ao lado de uma arandela
  mobiliar(casa); luzDaPiscina(casa); yield;
  for (i = 0; i < casa.an.length; i++) { q.vaosDe(casa.an[i], i); yield; }
  if (casa.esc) { q.escada(); yield; }
  return casa;
}
/* =====================================================================================================
   CATÁLOGO, 2ª parte (etapa 2): peças que a pessoa põe pelo botão "Móveis". Mesmo referencial das outras:
   B(ch) = malha com x de 0 a w (largura), y de 0 (costas) a d (frente), z para cima.
   tam: [largura, profundidade] padrão · alt: altura (para o toque) · modelos: nomes das variações (it.m = 1, 2, …)
   ===================================================================================================== */
function pecaCadeira(B, cx, cy, sn) {                                 // cadeira de madeira com assento estofado; sn = +1: encosto do lado y maior
  var m = B('mad'), h = 0.21, yb = cy + sn * 0.19;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { m.caixa(cx + q[0] * 0.19 - 0.018, cy + q[1] * 0.19 - 0.018, 0, cx + q[0] * 0.19 + 0.018, cy + q[1] * 0.19 + 0.018, q[1] === sn ? 0.92 : 0.43, ESC.mad, 15 | 32); });
  m.bloco(cx - h, cy - h, 0.4, cx + h, cy + h, 0.44, 0.004, ESC.mad);
  m.bloco(cx - 0.19, Math.min(yb - 0.012, yb + 0.012), 0.66, cx + 0.19, Math.max(yb - 0.012, yb + 0.012), 0.9, 0.006, ESC.mad);
  B('tecCinza').almofada(cx - 0.2, cy - 0.2, 0.44, cx + 0.2, cy + 0.2, 0.49, 0.02, ESC.tec, [2, 1, 0.008]);
}
function pecaCama(B, W, D, m) {                                       // base de madeira, colchão, colcha, travesseiros e cabeceira
  var md = B('mad'), tc = B(m === 2 ? 'tecCinza' : m === 3 ? 'tecEscuro' : m === 4 ? 'tecMarinho' : 'tecBege'), br = B('tecBranco'), np = W > 1.2 ? 2 : 1, k, wp = (W - 0.16) / np;
  md.bloco(0, 0, 0.3, W, 0.06, 1.05, 0.008, ESC.mad); md.bloco(0.02, 0.06, 0.1, W - 0.02, D, 0.3, 0.006, ESC.mad);
  [[0.05, 0.1], [W - 0.11, 0.1], [0.05, D - 0.1], [W - 0.11, D - 0.1]].forEach(function (q) { md.caixa(q[0], q[1], 0, q[0] + 0.06, q[1] + 0.06, 0.1, 1, 15); });
  br.almofada(0.03, 0.07, 0.3, W - 0.03, D - 0.01, 0.52, 0.05, ESC.tec);
  tc.almofada(0.012, 0.62, 0.36, W - 0.012, D + 0.004, 0.555, 0.04, ESC.tec, [2, 1, 0.012]);
  for (k = 0; k < np; k++) (m === 4 ? tc : br).almofada(0.08 + k * wp + 0.02, 0.1, 0.5, 0.08 + (k + 1) * wp - 0.02, 0.5, 0.63, 0.06, ESC.tec, [2, 1, 0.02]);
  if (m === 4) {                                                      // enxoval azul-marinho matelassê: cabeceira estofada, almofada e manta azul-claras
    tc.almofada(0.01, 0.055, 0.3, W - 0.01, 0.13, 1.0, 0.035, ESC.tec, [1, 1, 0.012]); B('tecCeu').almofada(W * 0.28, 0.3, 0.56, W * 0.72, 0.62, 0.7, 0.06, ESC.tec, [2, 1, 0.02]);
    B('tecCeu').almofada(-0.02, D - 0.62, 0.556, W + 0.02, D - 0.2, 0.582, 0.02, ESC.tec);
    for (k = 1; k * 0.32 < D - 0.7; k++) tc.caixa(0.02, 0.62 + k * 0.32 - 0.004, 0.555, W - 0.02, 0.62 + k * 0.32 + 0.004, 0.5565, 1, 32);
  }
}
(function () {
  var N = {
    poltrona: { nome: 'Poltrona', tam: [0.86, 0.86], alt: 0.85, sofa: true, modelos: ['Cinza', 'Bege', 'Couro'], faz: function (it, B, A, cfg) { var m = it.m || cfg.sofa || 1; if (FAZ_SOFA[m]) FAZ_SOFA[m](A, it.w, it.d, 1); } },
    mesa_centro: { nome: 'Mesa de centro', tam: [0.9, 0.5], alt: 0.42, redondo: true, modelos: ['Madeira', 'Branca'], faz: function (it, B) {
      var W = it.w, D = it.d, t = B(it.m === 2 ? 'laca' : 'mad'), f = B('preto'), e = it.m === 2 ? 1 : ESC.mad;
      t.bloco(0, 0, 0.36, W, D, 0.4, 0.006, e); t.bloco(0.06, 0.06, 0.12, W - 0.06, D - 0.06, 0.145, 0.004, e);
      [[0.04, 0.04], [W - 0.065, 0.04], [0.04, D - 0.065], [W - 0.065, D - 0.065]].forEach(function (q) { f.caixa(q[0], q[1], 0, q[0] + 0.025, q[1] + 0.025, 0.36, 1, 15); });
    } },
    rack_tv: { nome: 'Rack com TV', tam: [1.6, 0.42], alt: 1.3, faz: function (it, B) {
      var W = it.w, D = it.d, m = B('mad'), x, tw = Math.min(1.2, W * 0.72);
      m.bloco(0, 0.02, 0.14, W, D, 0.56, 0.006, ESC.mad); B('borracha').caixa(0.04, 0.05, 0, W - 0.04, D - 0.05, 0.14, 1, 15);
      for (x = 0; x < 3; x++) { B('laca').bloco(0.012 + x * (W - 0.024) / 3 + 0.004, D, 0.165, 0.012 + (x + 1) * (W - 0.024) / 3 - 0.004, D + 0.016, 0.535, 0.003, 1); B('inox').caixa(0.012 + (x + 0.5) * (W - 0.024) / 3 - 0.07, D + 0.016, 0.47, 0.012 + (x + 0.5) * (W - 0.024) / 3 + 0.07, D + 0.034, 0.482, 1); }
      B('preto').bloco(W / 2 - 0.16, D / 2 - 0.1, 0.56, W / 2 + 0.16, D / 2 + 0.1, 0.575, 0.004, 1); B('preto').caixa(W / 2 - 0.03, D / 2 - 0.02, 0.575, W / 2 + 0.03, D / 2 + 0.02, 0.66, 1, 15);
      B('tela').bloco(W / 2 - tw / 2, D / 2 - 0.02, 0.64, W / 2 + tw / 2, D / 2 + 0.02, 0.64 + tw * 0.575, 0.006, 1);
    } },
    estante: { nome: 'Estante', tam: [0.9, 0.32], alt: 1.85, modelos: ['Madeira', 'Branca'], faz: function (it, B) {
      var W = it.w, D = it.d, m = B(it.m === 2 ? 'laca' : 'mad'), e = it.m === 2 ? 1 : ESC.mad, k, j, x, cores = ['vermelho', 'tecEscuro', 'verde', 'laca', 'couro', 'tecBege'], hb;
      m.caixa(0, 0, 0, 0.022, D, 1.8, e); m.caixa(W - 0.022, 0, 0, W, D, 1.8, e); m.caixa(0.022, 0, 0, W - 0.022, 0.012, 1.8, e, 8);
      for (k = 0; k < 6; k++) m.caixa(0.022, 0.012, 0.06 + k * 0.344, W - 0.022, D, 0.082 + k * 0.344, e, 8 | 16 | 32);
      for (k = 1; k < 5; k++) for (j = 0, x = 0.05 + (k % 2) * 0.1; j < 5 + (k % 3) && x < W - 0.12; j++) { hb = 0.2 + ((k * 7 + j * 5) % 6) * 0.015; B(cores[(k * 3 + j) % 6]).caixa(x, 0.05, 0.082 + k * 0.344, x + 0.03 + ((j + k) % 3) * 0.008, D - 0.05, 0.082 + k * 0.344 + hb, 1, 1 | 2 | 8 | 32); x += 0.034 + ((j + k) % 3) * 0.008; }
      B('planta').pecaLoc(new T3.SphereGeometry(0.09, 8, 6), W * 0.7, D / 2, 0.082 + 0.16, 1, 1.25, 1); B('louca').pecaLoc(new T3.CylinderGeometry(0.06, 0.045, 0.09, 12), W * 0.7, D / 2, 0.082 + 0.045);
    } },
    luminaria_piso: { nome: 'Luminária de piso', tam: [0.36, 0.36], alt: 1.6, redondo: true, faz: function (it, B) {
      var c = it.w / 2;
      B('preto').pecaLoc(new T3.CylinderGeometry(0.14, 0.15, 0.02, 20), c, c, 0.01); B('preto').tuboLoc([c, c, 0.02], [c, c, 1.32], 0.011, 8);
      B('tecBege').pecaLoc(new T3.CylinderGeometry(0.13, 0.17, 0.26, 22, 1, true), c, c, 1.45); B('luzFora').pecaLoc(new T3.SphereGeometry(0.045, 10, 8), c, c, 1.42);
    } },
    mesa_jantar: { nome: 'Mesa de jantar com 4 cadeiras', tam: [1.4, 1.7], alt: 0.95, faz: function (it, B) {
      var W = it.w, D = it.d, m = B('mad'), y0 = D / 2 - 0.42, y1 = D / 2 + 0.42;
      m.bloco(0, y0, 0.72, W, y1, 0.76, 0.006, ESC.mad); m.caixa(0.08, y0 + 0.06, 0.64, W - 0.08, y1 - 0.06, 0.72, ESC.mad, 15);
      [[0.06, y0 + 0.05], [W - 0.12, y0 + 0.05], [0.06, y1 - 0.11], [W - 0.12, y1 - 0.11]].forEach(function (q) { m.caixa(q[0], q[1], 0, q[0] + 0.06, q[1] + 0.06, 0.72, ESC.mad, 15); });
      [W * 0.27, W * 0.73].forEach(function (x) { pecaCadeira(B, x, y0 - 0.14, -1); pecaCadeira(B, x, y1 + 0.14, 1); });
    } },
    cadeira: { nome: 'Cadeira', tam: [0.46, 0.46], alt: 0.92, redondo: true, faz: function (it, B) { pecaCadeira(B, it.w / 2, it.d / 2, -1); } },
    cama_casal: { nome: 'Cama de casal', tam: [1.5, 2.0], alt: 1.05, modelos: ['Bege', 'Cinza', 'Escura', 'Azul-marinho'], faz: function (it, B) { pecaCama(B, it.w, it.d, it.m); } },
    cama_solteiro: { nome: 'Cama de solteiro', tam: [0.95, 2.0], alt: 1.05, modelos: ['Bege', 'Cinza', 'Escura', 'Azul-marinho'], faz: function (it, B) { pecaCama(B, it.w, it.d, it.m); } },
    criado_mudo: { nome: 'Criado-mudo', tam: [0.45, 0.4], alt: 0.55, redondo: true, modelos: ['Madeira', 'Branco'], faz: function (it, B) {
      var W = it.w, D = it.d, m = B(it.m === 2 ? 'laca' : 'mad'), e = it.m === 2 ? 1 : ESC.mad;
      m.bloco(0, 0, 0.12, W, D - 0.018, 0.5, 0.006, e); m.bloco(-0.01, -0.01, 0.5, W + 0.01, D + 0.004, 0.525, 0.005, e);
      [[0.03, 0.03], [W - 0.065, 0.03], [0.03, D - 0.085], [W - 0.065, D - 0.085]].forEach(function (q) { m.caixa(q[0], q[1], 0, q[0] + 0.035, q[1] + 0.035, 0.12, 1, 15); });
      [[0.135, 0.3], [0.315, 0.485]].forEach(function (z) { B('laca').bloco(0.012, D - 0.018, z[0], W - 0.012, D, z[1], 0.003, 1); B('inox').caixa(W / 2 - 0.05, D, (z[0] + z[1]) / 2 - 0.005, W / 2 + 0.05, D + 0.016, (z[0] + z[1]) / 2 + 0.005, 1); });
    } },
    guarda_roupa: { nome: 'Guarda-roupa', tam: [1.6, 0.58], alt: 2.2, modelos: ['Branco', 'Madeira'], faz: function (it, B) {
      var W = it.w, D = it.d, k, n = Math.max(2, Math.round(W / 0.53)), w = W / n, p = B(it.m === 2 ? 'mad' : 'armario'), e = it.m === 2 ? ESC.mad : 1;
      B('borracha').caixa(0.003, 0.01, 0.06, W - 0.003, D - 0.02, 2.17, 1); B('borracha').caixa(0.03, 0.04, 0, W - 0.03, D - 0.06, 0.06, 1, 15);
      p.caixa(0, 0.004, 0.058, 0.004, D - 0.004, 2.18, e); p.caixa(W - 0.004, 0.004, 0.058, W, D - 0.004, 2.18, e); p.caixa(0, 0.004, 2.17, W, D - 0.004, 2.18, e);
      for (k = 0; k < n; k++) { p.bloco(k * w + 0.002, D - 0.02, 0.062, (k + 1) * w - 0.002, D, 2.176, 0.003, e); B('inox').caixa(k % 2 ? k * w + 0.04 : (k + 1) * w - 0.052, D, 0.95, k % 2 ? k * w + 0.052 : (k + 1) * w - 0.04, D + 0.022, 1.25, 1); }
    } },
    escrivaninha: { nome: 'Escrivaninha', tam: [1.1, 0.55], alt: 0.78, modelos: ['Tampo de madeira', 'Branca'], faz: function (it, B) {
      var W = it.w, D = it.d, m = B(it.m === 2 ? 'armario' : 'mad'), l = B('laca');
      m.bloco(0, 0, 0.72, W, D, 0.755, 0.005, it.m === 2 ? 1 : ESC.mad); l.caixa(0.03, 0.03, 0, 0.06, D - 0.03, 0.72, 1, 15); l.caixa(W - 0.4, 0.03, 0.2, W - 0.03, D - 0.03, 0.72, 1);
      l.caixa(W - 0.06, 0.03, 0, W - 0.03, D - 0.03, 0.2, 1, 15); l.caixa(W - 0.4, 0.03, 0, W - 0.37, D - 0.03, 0.2, 1, 15);
      [[0.22, 0.45], [0.47, 0.7]].forEach(function (z) { l.bloco(W - 0.395, D - 0.03, z[0], W - 0.035, D - 0.012, z[1], 0.003, 1); B('inox').caixa(W - 0.27, D - 0.012, (z[0] + z[1]) / 2 - 0.005, W - 0.16, D + 0.004, (z[0] + z[1]) / 2 + 0.005, 1); });
    } },
    espreguicadeira: { nome: 'Espreguiçadeira', tam: [0.68, 1.9], alt: 0.75, faz: function (it, B) {
      var W = it.w, D = it.d, f = B('laca'), t = B('tecBege'), yq = D * 0.36;
      [[0.02, 0.12], [W - 0.07, 0.12], [0.02, D - 0.2], [W - 0.07, D - 0.2]].forEach(function (q) { f.caixa(q[0], q[1], 0, q[0] + 0.05, q[1] + 0.05, 0.28, 1, 15); });
      f.caixa(0, yq, 0.28, 0.05, D, 0.33, 1); f.caixa(W - 0.05, yq, 0.28, W, D, 0.33, 1); f.caixa(0, D - 0.05, 0.28, W, D, 0.33, 1);
      t.almofada(0.04, yq, 0.31, W - 0.04, D - 0.03, 0.39, 0.03, ESC.tec, [2, 1, 0.006]);
      f.face([0, yq, 0.3], [0.05, yq, 0.3], [0.05, 0.04, 0.72], [0, 0.04, 0.72], [0, -1, 0.4], 1); f.face([W - 0.05, yq, 0.3], [W, yq, 0.3], [W, 0.04, 0.72], [W - 0.05, 0.04, 0.72], [0, -1, 0.4], 1);
      t.face([0.04, yq + 0.02, 0.36], [W - 0.04, yq + 0.02, 0.36], [W - 0.04, 0.06, 0.76], [0.04, 0.06, 0.76], [0, 1, 0.6], ESC.tec); t.face([0.04, yq, 0.3], [W - 0.04, yq, 0.3], [W - 0.04, 0.035, 0.72], [0.04, 0.035, 0.72], [0, -1, -0.6], ESC.tec);
      f.tuboLoc([0.03, 0.05, 0], [0.03, 0.05, 0.72], 0.014, 6); f.tuboLoc([W - 0.03, 0.05, 0], [W - 0.03, 0.05, 0.72], 0.014, 6);
    } },
    ombrelone: { nome: 'Ombrelone', tam: [0.5, 0.5], alt: 2.3, redondo: true, faz: function (it, B) {
      var c = it.w / 2, k, a0, a1, R = 1.25, t = B('tecBege'), top = [c, c, 2.42];
      B('conc').pecaLoc(new T3.CylinderGeometry(0.22, 0.24, 0.08, 20), c, c, 0.04); B('alu').tuboLoc([c, c, 0.08], [c, c, 2.4], 0.022, 10);
      for (k = 0; k < 8; k++) {
        a0 = k * Math.PI / 4; a1 = (k + 1) * Math.PI / 4;
        var p0 = [c + Math.cos(a0) * R, c + Math.sin(a0) * R, 2.08], p1 = [c + Math.cos(a1) * R, c + Math.sin(a1) * R, 2.08], nn = [Math.cos((a0 + a1) / 2) * 0.3, Math.sin((a0 + a1) / 2) * 0.3, 1];
        t.tri(top, p0, p1, nn, [[0.5, 1], [0, 0], [1, 0]]); t.tri(top, p1, p0, [-nn[0], -nn[1], -1], [[0.5, 1], [1, 0], [0, 0]]);
        B('alu').tuboLoc([c, c, 2.36], [p0[0], p0[1], 2.07], 0.006, 4);
      }
    } }
  }, k, T = { sofa2: [[1.45, 0.92], 0.85], sofa3: [[2.05, 0.92], 0.85], painel_tv: [[1.6, 0.42], 2.2], aparador_cafe: [[1.05, 0.36], 1.0], mesinha: [[0.55, 0.4], 0.95], tapete: [[1.9, 1.4], 0.05], geladeira: [[0.7, 0.68], 1.76],
    maquina: [[0.6, 0.63], 1.0], espelho_apoiado: [[0.45, 0.16], 0.8], sofa_fibra: [[1.06, 0.68], 0.75], poltrona_fibra: [[0.62, 0.62], 0.75], mesa_fibra: [[0.52, 0.36], 0.36], vaso_planta: [[0.3, 0.3], 1.7] };
  for (k in N) PECAS[k] = N[k];
  for (k in T) if (PECAS[k]) { PECAS[k].tam = T[k][0]; PECAS[k].alt = T[k][1]; }
  PECAS.sofa2.modelos = PECAS.sofa3.modelos = ['Cinza', 'Bege', 'Couro'];
  /* etapa 3B — superfícies de apoio: [u0, v0, u1, v1 (frações da largura e da profundidade), altura do tampo, folga de altura] */
  var AP = { criado_mudo: [[0, 0, 1, 1, 0.525, 0.9]], mesa_centro: [[0, 0, 1, 1, 0.4, 0.9]], mesa_jantar: [[0, 0.253, 1, 0.747, 0.76, 0.9]], escrivaninha: [[0, 0, 1, 1, 0.755, 0.9]], aparador_cafe: [[0, 0, 1, 1, 0.752, 0.9]],
    rack_tv: [[0, 0, 0.2, 1, 0.56, 0.9], [0.8, 0, 1, 1, 0.56, 0.9]], mesinha: [[0, 0, 1, 1, 0.492, 0.5]], painel_tv: [[0, 0, 1, 1, 0.64, 0.3]], mesa_fibra: [[0, 0, 1, 1, 0.37, 0.9]], prateleira_parede: [[0, 0, 1, 1, 0.035, 0.6]],
    estante: [[0.03, 0.05, 0.97, 1, 0.426, 0.3], [0.03, 0.05, 0.97, 1, 0.77, 0.3], [0.03, 0.05, 0.97, 1, 1.114, 0.3], [0.03, 0.05, 0.97, 1, 1.458, 0.3]] };
  var NB = {
    abajur: { nome: 'Abajur', tam: [0.22, 0.22], alt: 0.42, pequeno: true, redondo: true, faz: function (it, B) {
      var c = it.w / 2;
      B('louca').pecaLoc(new T3.CylinderGeometry(0.035, 0.06, 0.2, 16), c, c, 0.1); B('inox').tuboLoc([c, c, 0.2], [c, c, 0.27], 0.006, 6);
      B('tecBege').pecaLoc(new T3.CylinderGeometry(0.075, 0.105, 0.16, 20, 1, true), c, c, 0.33); B('luzFora').pecaLoc(new T3.SphereGeometry(0.03, 10, 8), c, c, 0.31);
    } },
    livros: { nome: 'Livros', tam: [0.24, 0.17], alt: 0.1, pequeno: true, faz: function (it, B) {
      B('vermelho').bloco(0, 0.005, 0, it.w, it.d, 0.03, 0.003, 1, true); B('laca').caixa(0.004, 0.012, 0.004, it.w - 0.002, it.d + 0.001, 0.026, 1, 2 | 8);
      B('tecEscuro').bloco(0.012, 0, 0.03, it.w - 0.01, it.d - 0.012, 0.062, 0.003, 1, true); B('verde').bloco(0.02, 0.012, 0.062, it.w - 0.03, it.d - 0.02, 0.088, 0.003, 1, true);
    } },
    porta_retrato: { nome: 'Porta-retrato', tam: [0.19, 0.07], alt: 0.2, pequeno: true, faz: function (it, B) {
      var W = it.w, m = B('mad');
      m.face([0, 0.01, 0], [W, 0.01, 0], [W, 0.05, 0.19], [0, 0.05, 0.19], [0, -1, 0.2], ESC.mad); m.face([0, 0.016, 0], [W, 0.016, 0], [W, 0.056, 0.19], [0, 0.056, 0.19], [0, 1, -0.2], ESC.mad);
      B('tecBege').face([0.02, 0.0175, 0.02], [W - 0.02, 0.0175, 0.02], [W - 0.02, 0.0535, 0.172], [0.02, 0.0535, 0.172], [0, 1, -0.2], 1); m.caixa(W / 2 - 0.006, 0.0, 0, W / 2 + 0.006, 0.012, 0.13, 1);
    } },
    /* peças de PAREDE: y = 0 é a parede; desenhadas a partir da base (z = 0 é o pé da peça) */
    quadro: { nome: 'Quadro', tam: [0.7, 0.035], alt: 0.5, parede: 1.5, faz: function (it, B) {
      var W = it.w, H = 0.5, m = B('preto');
      m.bloco(0, 0, 0, W, 0.03, H, 0.004, 1); B('laca').caixa(0.03, 0.03, 0.03, W - 0.03, 0.032, H - 0.03, 1, 8);
      B('tecBege').caixa(0.09, 0.032, 0.09, W - 0.09, 0.0335, H - 0.09, 1, 8); B('mostarda').caixa(0.14, 0.0335, 0.13, W * 0.55, 0.0345, H - 0.16, 1, 8); B('tecEscuro').caixa(W * 0.45, 0.0345, 0.17, W - 0.15, 0.0355, H - 0.12, 1, 8);
    } },
    espelho_parede: { nome: 'Espelho de parede', tam: [0.5, 0.03], alt: 1.2, parede: 1.25, faz: function (it, B) {
      B('mad').bloco(0, 0, 0, it.w, 0.026, 1.2, 0.004, ESC.mad); B('cromo').caixa(0.035, 0.026, 0.035, it.w - 0.035, 0.028, 1.165, 1, 8);
    } },
    tv_parede: { nome: 'TV de parede', tam: [1.1, 0.07], alt: 0.64, parede: 1.3, modelos: ['Desligada', 'Tela azul'], faz: function (it, B) {
      var W = it.w, k;
      B('preto').caixa(W / 2 - 0.15, 0, 0.22, W / 2 + 0.15, 0.03, 0.42, 1); B('tela').bloco(0, 0.03, 0, W, 0.065, 0.64, 0.006, 1);
      if (it.m === 2) {                                                // tela acesa: fundo azul e faixas claras abstratas (sem imagem de ninguém)
        B('luzTela').caixa(0.014, 0.065, 0.014, W - 0.014, 0.0655, 0.626, 1, 8);
        for (k = 0; k < 4; k++) B('luzNeonA').quad([0.014, 0.0662, 0.08 + k * 0.13], [W - 0.014, 0.0662, 0.2 + k * 0.13], [W - 0.014, 0.0662, 0.225 + k * 0.13], [0.014, 0.0662, 0.105 + k * 0.13], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        B('luzHaloA').quad([-0.35, 0.004, -0.3], [W + 0.35, 0.004, -0.3], [W + 0.35, 0.004, 0.94], [-0.35, 0.004, 0.94], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
    } },
    prateleira_parede: { nome: 'Prateleira de parede', tam: [0.8, 0.22], alt: 0.035, parede: 1.4, faz: function (it, B) {
      B('mad').bloco(0, 0, 0, it.w, it.d, 0.035, 0.004, ESC.mad); B('preto').caixa(0.1, 0, -0.12, 0.115, 0.16, 0, 1); B('preto').caixa(it.w - 0.115, 0, -0.12, it.w - 0.1, 0.16, 0, 1);
    } }
  };
  /* 2ª leva: mesma linha do quarto3d (sem marca nem logotipo). Arestas com bisel (bloco/almofada), nada branco nem preto puros */
  var NC = {
    luminaria_globo: { nome: 'Luminária globo', tam: [0.26, 0.26], alt: 0.28, pequeno: true, redondo: true, faz: function (it, B) { var c = it.w / 2; B('preto').pecaLoc(new T3.CylinderGeometry(0.06, 0.075, 0.03, 20), c, c, 0.015); B('luzSuave').pecaLoc(new T3.SphereGeometry(0.12, 22, 16), c, c, 0.145); } },
    lanterna_decor: { nome: 'Lanterna decorativa', tam: [0.2, 0.2], alt: 0.37, pequeno: true, redondo: true, faz: function (it, B) {
      var m = B('preto'), c = it.w / 2, h = 0.085;
      m.bloco(c - h, c - h, 0, c + h, c + h, 0.02, 0.004, 1); m.bloco(c - h, c - h, 0.26, c + h, c + h, 0.275, 0.004, 1);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { m.caixa(c + q[0] * 0.076 - 0.007, c + q[1] * 0.076 - 0.007, 0.02, c + q[0] * 0.076 + 0.007, c + q[1] * 0.076 + 0.007, 0.26, 1, 15); });
      m.pecaLoc(new T3.ConeGeometry(0.1, 0.06, 4), c, c, 0.305, 1, 1, 1, 45); m.pecaLoc(new T3.TorusGeometry(0.03, 0.004, 5, 14), c, c, 0.352);
      B('louca').pecaLoc(new T3.CylinderGeometry(0.028, 0.028, 0.1, 12), c, c, 0.07); B('luzSuave').pecaLoc(new T3.SphereGeometry(0.014, 8, 6), c, c, 0.136, 1, 1.6, 1);
    } },
    colecao_livros: { nome: 'Coleção de livros', tam: [0.42, 0.17], alt: 0.26, pequeno: true, faz: function (it, B) {
      var cs = ['vermelho', 'tecEscuro', 'verde', 'mostarda', 'laca', 'tecAzul', 'couro', 'tecTerra'], x = 0.005, k, w, h;
      for (k = 0; x < it.w - 0.045; k++) { w = 0.028 + (k * 7 % 4) * 0.006; h = 0.2 + (k * 5 % 5) * 0.012; B(cs[k % 8]).bloco(x, 0.01 + (k % 3) * 0.006, 0, x + w, it.d - 0.004, h, 0.003, 1, true); x += w + 0.002; }
    } },
    jiboia: { nome: 'Jiboia pendente', tam: [0.24, 0.24], alt: 0.3, pequeno: true, redondo: true, faz: function (it, B) {
      /* perto da borda de uma prateleira os ramos caem pela frente dela; no meio de uma mesa ou no chão ficam curtos, em volta do vaso */
      var c = it.w / 2, g = B('planta'), cl = B('verde'), sup = it.em && S3.itens ? S3.itens.filter(function (q) { return q.id === it.em; })[0] : null, th0 = Math.PI / 2, borda = 0, pende = false, e, tp, k, j, th, R, L, P, Q, n;
      if (sup && PECAS[sup.k].tops) {
        e = eixosItem(sup); tp = PECAS[sup.k].tops.filter(function (t) { return Math.abs((sup.z || 0) + t[4] - it.z) < 0.03; })[0];
        if (tp) { borda = tp[3] * sup.d - ((it.x - sup.x) * e.f[0] + (it.y - sup.y) * e.f[1] + sup.d / 2); if (borda < 0.27) { pende = true; th0 = Math.atan2(Math.cos((it.g - sup.g) * Math.PI / 180), Math.sin((it.g - sup.g) * Math.PI / 180)); } }
      }
      function pt(r, a, z) { return [c + Math.cos(a) * r, c + Math.sin(a) * r, z]; }
      function folha(p, a, deitada, q) { (q % 4 === 3 ? cl : g).pecaLoc(new T3.SphereGeometry(0.031, 8, 5), p[0], p[1], p[2], 1, deitada ? 0.2 : 1.3, deitada ? 1.3 : 0.2, a * 57.3 + 90 + ((q * 37) % 50 - 25)); }
      B('louca').pecaLoc(new T3.CylinderGeometry(0.085, 0.06, 0.13, 16), c, c, 0.065); B('borracha').pecaLoc(new T3.CylinderGeometry(0.078, 0.078, 0.008, 16), c, c, 0.127);
      for (k = 0; k < 6; k++) folha(pt(0.04, k * 1.05, 0.165 + (k % 2) * 0.012), k * 1.05, false, k);                                    // tufo em cima do vaso
      for (k = 0; k < 8; k++) {
        th = pende ? th0 + (k - 3.5) * 0.3 : k * 0.785 + 0.3; R = pende ? Math.min(0.3, Math.max(0.14, borda / Math.max(0.4, Math.cos(th - th0)) + 0.03)) : 0.15;
        L = pende ? Math.min(0.7, Math.max(0.1, (it.z || 0) - 0.04)) * (0.45 + 0.55 * ((k * 0.618) % 1)) : 0;
        P = [pt(0.07, th, 0.125), pt(0.105, th, 0.15)];
        if (pende) { P.push(pt((0.105 + R) / 2, th, 0.07), pt(R, th, 0.014)); for (j = 1; 0.014 - j * 0.085 > -L; j++) P.push(pt(R + 0.02 + 0.01 * Math.sin(j * 1.7 + k), th + 0.05 * Math.sin(j + k), 0.014 - j * 0.085)); }
        else P.push(pt(0.15, th + 0.1, 0.06), pt(0.185, th + 0.2, 0.014), pt(0.215, th + 0.38, 0.012));
        for (n = 1; n < P.length; n++) {
          Q = P[n]; g.tuboLoc(P[n - 1], Q, 0.0035, 5); e = n > 3 && pende ? (n % 2 ? 0.02 : -0.02) : 0;                               // as folhas que pendem alternam de lado
          folha([Q[0] - Math.sin(th) * e, Q[1] + Math.cos(th) * e, Q[2] - (e ? 0.03 : -0.005)], th + (e ? e * 12 : 0), !e, k * 5 + n);
        }
      }
    } },
    espada: { nome: 'Espada-de-são-jorge', tam: [0.3, 0.3], alt: 0.95, redondo: true, faz: function (it, B) {
      var c = it.w / 2, g = B('planta'), k, a, r, h, ca, sa;
      B('louca').pecaLoc(new T3.CylinderGeometry(0.13, 0.1, 0.26, 18), c, c, 0.13); B('borracha').pecaLoc(new T3.CylinderGeometry(0.12, 0.12, 0.01, 18), c, c, 0.256);
      for (k = 0; k < 11; k++) { a = k * 2.4; ca = Math.cos(a); sa = Math.sin(a); r = 0.02 + (k % 4) * 0.022; h = 0.42 + (k * 7 % 5) * 0.07;
        g.face([c + ca * r - sa * 0.028, c + sa * r + ca * 0.028, 0.25], [c + ca * r + sa * 0.028, c + sa * r - ca * 0.028, 0.25], [c + ca * (r + 0.05) + sa * 0.008, c + sa * (r + 0.05) - ca * 0.008, 0.25 + h], [c + ca * (r + 0.05) - sa * 0.008, c + sa * (r + 0.05) + ca * 0.008, 0.25 + h], [ca, sa, 0.1], 1); }
    } },
    pufe: { nome: 'Pufe', tam: [0.5, 0.5], alt: 0.42, redondo: true, cores: 'tecido', faz: function (it, B) { B('tecCinza').almofada(0.01, 0.01, 0.03, it.w - 0.01, it.d - 0.01, 0.42, 0.09, ESC.tec, [2, 1, 0.02]); B('preto').caixa(0.06, 0.06, 0, it.w - 0.06, it.d - 0.06, 0.03, 1, 15); } },
    tapete_redondo: { nome: 'Tapete redondo', tam: [1.6, 1.6], alt: 0.03, chao: true, faz: function (it, B) { B('tapete').pecaLoc(new T3.CylinderGeometry(it.w / 2, it.w / 2, 0.022, 44), it.w / 2, it.d / 2, 0.013); } },
    caixa_som: { nome: 'Caixa de som', tam: [0.2, 0.22], alt: 0.34, pequeno: true, faz: function (it, B) {
      var W = it.w, D = it.d; B('preto').bloco(0, 0, 0, W, D, 0.34, 0.012, 1); B('tecEscuro').caixa(0.015, D, 0.015, W - 0.015, D + 0.004, 0.325, 1, 8);
      B('borracha').pecaLoc(new T3.CylinderGeometry(0.06, 0.06, 0.006, 20).rotateX(Math.PI / 2), W / 2, D + 0.005, 0.11); B('borracha').pecaLoc(new T3.CylinderGeometry(0.03, 0.03, 0.006, 16).rotateX(Math.PI / 2), W / 2, D + 0.005, 0.25);   // cones foscos
      B('cromo').pecaLoc(new T3.TorusGeometry(0.06, 0.004, 5, 20), W / 2, D + 0.006, 0.11); B('cromo').pecaLoc(new T3.TorusGeometry(0.03, 0.003, 5, 16), W / 2, D + 0.006, 0.25);
    } },
    console_jogo: { nome: 'Videogame', tam: [0.3, 0.24], alt: 0.08, pequeno: true, faz: function (it, B) { B('laca').bloco(0, 0.02, 0, it.w, it.d, 0.055, 0.012, 1); B('preto').bloco(0.02, 0.03, 0.055, it.w - 0.02, it.d - 0.01, 0.07, 0.006, 1); B('luzSuave').caixa(0.04, it.d, 0.024, it.w - 0.04, it.d + 0.002, 0.03, 1, 8); } },
    estante_iluminada: { nome: 'Estante iluminada', tam: [0.9, 0.32], alt: 1.85, modelos: ['Madeira', 'Branca'], faz: function (it, B, A, cfg, O, zb) { PECAS.estante.faz(it, B, A, cfg, O, zb);
      for (var q = 1, z, W = it.w, D = it.d; q < 6; q++) {              // fita de luz debaixo de cada prateleira, com o clarão no fundo e na tábua de baixo
        z = 0.052 + q * 0.344; B('luzSuave').caixa(0.04, 0.03, z, W - 0.04, 0.045, z + 0.006, 1, 16 | 8);
        B('luzHalo').quad([0.024, 0.0135, z], [W - 0.024, 0.0135, z], [W - 0.024, 0.0135, z - 0.3], [0.024, 0.0135, z - 0.3], [0, 1, 0], [[0.5, 0.5], [0.5, 0.5], [0.5, 1], [0.5, 1]]);
        B('luzHalo').quad([0.024, 0.013, z - 0.3085], [W - 0.024, 0.013, z - 0.3085], [W - 0.024, D - 0.01, z - 0.3085], [0.024, D - 0.01, z - 0.3085], [0, 0, 1], [[0.5, 0.62], [0.5, 0.62], [0.5, 1], [0.5, 1]]);
      }
    } },
    neon_parede: { nome: 'Neon de parede', tam: [0.6, 0.03], alt: 0.5, parede: 1.6, cores: 'neon', modelos: ['Coração', 'Estrela', 'Raio', 'Lua', 'OI', 'LAR'], faz: function (it, B) {
      var m = B('luzNeonR'), W = it.w, H = 0.5, F = [null,
        [[[0.5, 0.08], [0.14, 0.5], [0.12, 0.72], [0.25, 0.9], [0.4, 0.88], [0.5, 0.72], [0.6, 0.88], [0.75, 0.9], [0.88, 0.72], [0.86, 0.5], [0.5, 0.08]]],
        [[[0.5, 0.95], [0.62, 0.62], [0.95, 0.62], [0.69, 0.42], [0.8, 0.08], [0.5, 0.28], [0.2, 0.08], [0.31, 0.42], [0.05, 0.62], [0.38, 0.62], [0.5, 0.95]]],
        [[[0.62, 0.95], [0.3, 0.5], [0.52, 0.5], [0.38, 0.05], [0.72, 0.58], [0.5, 0.58], [0.62, 0.95]]],
        [[[0.62, 0.92], [0.42, 0.82], [0.3, 0.62], [0.3, 0.4], [0.42, 0.2], [0.62, 0.1], [0.52, 0.3], [0.48, 0.5], [0.52, 0.7], [0.62, 0.92]]],
        [[[0.12, 0.25], [0.08, 0.5], [0.12, 0.75], [0.25, 0.88], [0.38, 0.75], [0.42, 0.5], [0.38, 0.25], [0.25, 0.12], [0.12, 0.25]], [[0.62, 0.88], [0.88, 0.88]], [[0.75, 0.88], [0.75, 0.12]], [[0.62, 0.12], [0.88, 0.12]]],
        [[[0.06, 0.85], [0.06, 0.15], [0.27, 0.15]], [[0.37, 0.15], [0.5, 0.85], [0.63, 0.15]], [[0.42, 0.42], [0.58, 0.42]], [[0.73, 0.15], [0.73, 0.85], [0.9, 0.85], [0.95, 0.69], [0.9, 0.52], [0.73, 0.52]], [[0.82, 0.52], [0.95, 0.15]]]][it.m || 1] || [];
      B('vidroMesa').caixa(0, 0.004, 0, W, 0.008, H, 1);
      B('luzHaloR').quad([-0.35, 0.002, -0.3], [W + 0.35, 0.002, -0.3], [W + 0.35, 0.002, H + 0.3], [-0.35, 0.002, H + 0.3], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);   // o clarão do neon na parede
      F.forEach(function (l) {                                         // visto de frente, o x da peça cresce para a esquerda: espelha, para o texto sair direito
        for (var q = 0; q + 1 < l.length; q++) m.tuboLoc([(1 - l[q][0]) * W, 0.022, l[q][1] * H], [(1 - l[q + 1][0]) * W, 0.022, l[q + 1][1] * H], 0.008, 6);
        l.forEach(function (v) { m.pecaLoc(new T3.SphereGeometry(0.008, 6, 5), (1 - v[0]) * W, 0.022, v[1] * H); });
      });
    } },
    pc_mesa: { nome: 'Computador de mesa', tam: [0.95, 0.5], alt: 0.5, pequeno: true, alinha: true, modelos: ['Preto', 'Claro com luz azul'], faz: function (it, B) {
      var D = it.d, cl = it.m === 2, p = B(cl ? 'laca' : 'preto');
      B('tecEscuro').bloco(0.3, D - 0.27, 0, 0.92, D - 0.02, 0.004, 0.002, 1, true);                                                   // mousepad
      p.bloco(0.33, D - 0.22, 0.004, 0.7, D - 0.08, 0.022, 0.004, 1, true); B('laca').caixa(0.34, D - 0.21, 0.022, 0.69, D - 0.09, 0.0235, 1, 32);   // teclado
      p.almofada(0.78, D - 0.19, 0.004, 0.84, D - 0.09, 0.036, 0.014, 1);                                                                 // mouse
      p.bloco(0.42, 0.1, 0, 0.62, 0.24, 0.012, 0.004, 1, true); p.caixa(0.5, 0.15, 0.012, 0.54, 0.18, 0.14, 1, 15); B('tela').bloco(0.22, 0.13, 0.12, 0.82, 0.16, 0.47, 0.006, 1);   // monitor
      p.bloco(0, 0.04, 0, 0.19, D - 0.06, 0.42, 0.008, 1, true); B('vidroMesa').caixa(0.19, 0.07, 0.03, 0.192, D - 0.09, 0.39, 1, 2); B(cl ? 'luzNeonA' : 'luzSuave').caixa(0.02, D - 0.06, 0.05, 0.03, D - 0.058, 0.37, 1, 8);   // gabinete
      if (cl) { B('luzNeonA').caixa(0.192, 0.09, 0.05, 0.193, D - 0.11, 0.37, 1, 2); B('luzHaloA').quad([-0.25, 0.003, -0.1], [1.2, 0.003, -0.1], [1.2, 0.003, 0.7], [-0.25, 0.003, 0.7], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); B('luzTela').caixa(0.23, 0.16, 0.13, 0.81, 0.1605, 0.46, 1, 8); }   // vidro lateral aceso, clarão na parede e a tela ligada
    } },
    cadeira_gamer: { nome: 'Cadeira gamer', tam: [0.64, 0.64], alt: 1.28, redondo: true, cores: 'tecido', faz: function (it, B) {
      var c = it.w / 2, p = B('preto'), t = B(it.c ? 'tecCinza' : 'tecEscuro'), a = B('tecCinza'), k, an;   // com cor escolhida, a cadeira inteira fica nela
      for (k = 0; k < 5; k++) { an = k * 1.2566; p.tuboLoc([c, c, 0.07], [c + Math.cos(an) * 0.29, c + Math.sin(an) * 0.29, 0.045], 0.018, 6); p.pecaLoc(new T3.SphereGeometry(0.028, 8, 6), c + Math.cos(an) * 0.29, c + Math.sin(an) * 0.29, 0.028); }
      B('cromo').tuboLoc([c, c, 0.07], [c, c, 0.4], 0.022, 10);
      t.almofada(c - 0.24, c - 0.22, 0.4, c + 0.24, c + 0.26, 0.5, 0.04, ESC.tec, [2, 1, 0.012]); a.almofada(c - 0.25, c - 0.2, 0.42, c - 0.19, c + 0.24, 0.52, 0.02, ESC.tec); a.almofada(c + 0.19, c - 0.2, 0.42, c + 0.25, c + 0.24, 0.52, 0.02, ESC.tec);
      t.almofada(c - 0.23, c - 0.3, 0.46, c + 0.23, c - 0.2, 1.18, 0.04, ESC.tec, [1, 1, 0.015]); a.almofada(c - 0.13, c - 0.33, 1.0, c + 0.13, c - 0.24, 1.26, 0.035, ESC.tec);
      a.almofada(c - 0.25, c - 0.29, 0.56, c - 0.2, c - 0.19, 1.1, 0.02, ESC.tec); a.almofada(c + 0.2, c - 0.29, 0.56, c + 0.25, c - 0.19, 1.1, 0.02, ESC.tec);
      [-1, 1].forEach(function (sg) { p.caixa(c + sg * 0.3 - 0.02, c - 0.05, 0.5, c + sg * 0.3 + 0.02, c - 0.02, 0.66, 1, 15); p.bloco(c + sg * 0.3 - 0.035, c - 0.12, 0.66, c + sg * 0.3 + 0.035, c + 0.14, 0.685, 0.006, 1); });
    } }
  };
  for (k in NB) PECAS[k] = NB[k];
  for (k in NC) PECAS[k] = NC[k];
  AP.estante_iluminada = AP.estante;
  for (k in AP) if (PECAS[k]) PECAS[k].tops = AP[k];
  ['sofa2', 'sofa3', 'poltrona'].forEach(function (q) { PECAS[q].cores = 'tecido'; });
  ['rack_tv', 'mesa_jantar', 'cadeira', 'escrivaninha', 'painel_tv', 'prateleira_parede', 'cama_casal', 'cama_solteiro'].forEach(function (q) { PECAS[q].cores = 'madeira'; });
  ['mesa_centro', 'estante', 'estante_iluminada', 'criado_mudo'].forEach(function (q) { PECAS[q].cores = ['madeira', 'laca']; });   // modelo 1 em madeira, modelo 2 em laca
  PECAS.guarda_roupa.cores = ['laca', 'madeira'];
})();
/* categorias do catálogo (ordem em que aparecem na folha "Móveis") */
var CATEGORIAS = [
  ['sala', 'Sala', ['sofa3', 'sofa2', 'poltrona', 'pufe', 'mesa_centro', 'rack_tv', 'painel_tv', 'estante', 'estante_iluminada', 'tapete', 'tapete_redondo', 'caixa_som', 'console_jogo', 'mesinha', 'aparador_cafe']],
  ['quarto', 'Quarto', ['cama_casal', 'cama_solteiro', 'criado_mudo', 'guarda_roupa', 'escrivaninha', 'pc_mesa', 'cadeira_gamer', 'cadeira', 'espelho_apoiado']],
  ['jantar', 'Jantar e cozinha', ['mesa_jantar', 'cadeira', 'geladeira', 'maquina']],
  ['fora', 'Varanda e terraço', ['sofa_fibra', 'poltrona_fibra', 'mesa_fibra', 'espreguicadeira', 'ombrelone', 'vaso_planta']],
  ['enfeite', 'Enfeites', ['abajur', 'luminaria_globo', 'lanterna_decor', 'livros', 'colecao_livros', 'porta_retrato', 'jiboia', 'espada', 'vaso_planta', 'luminaria_piso', 'tapete', 'espelho_apoiado']],
  ['parede', 'Parede', ['quadro', 'espelho_parede', 'tv_parede', 'prateleira_parede', 'neon_parede']]
];
/* =====================================================================================================
   CATÁLOGO, 3ª parte (etapa 4, parte 2): marcenaria dos quartos, split, peças de parede e de teto.
   Tudo genérico (sem marca, logotipo nem personagem). Mesmo referencial: B(ch) com x de 0 a w, y de 0 (costas/parede) a d, z para cima.
   Flags novas: teto (pendurada no teto: z = pé-direito - alt) · fundo (revestimento de parede: outras peças de parede podem ficar por cima)
   · altoLivre (a altura é do item: it.h)
   ===================================================================================================== */
function discoFrente(m, x, y, z, r, seg) { m.pecaLoc(new T3.CylinderGeometry(r, r, 0.004, seg || 16).rotateX(Math.PI / 2), x, y, z); }
function folhasPendentes(B, x, y, z, cai, n) {                        // raminho que cai (jiboia miúda das prateleiras)
  var g = B('planta'), k, j, a, zz;
  for (k = 0; k < (n || 3); k++) { a = k * 2.1; for (j = 0; j * 0.07 < cai * (0.6 + 0.2 * k); j++) { zz = z - j * 0.07; g.pecaLoc(new T3.SphereGeometry(0.026, 6, 4), x + Math.cos(a) * 0.035 + (j % 2 ? 0.015 : -0.015), y + Math.sin(a) * 0.02, zz, 1, 1.25, 0.25, a * 57 + j * 40); } }
}
function vasinho(B, x, y, z, s) { s = s || 1; B('louca').pecaLoc(new T3.CylinderGeometry(0.055 * s, 0.04 * s, 0.1 * s, 12), x, y, z + 0.05 * s); B('planta').pecaLoc(new T3.SphereGeometry(0.085 * s, 8, 6), x, y, z + 0.16 * s, 1, 0.85, 1); }
function livrosEmPe(B, x0, x1, y0, y1, z, cs) { var x = x0, k = 0, w, h; while (x < x1 - 0.03) { w = 0.026 + (k * 7 % 4) * 0.006; h = 0.17 + (k * 5 % 5) * 0.012; B(cs[k % cs.length]).bloco(x, y0 + (k % 3) * 0.006, z, x + w, y1, z + h, 0.003, 1, true); x += w + 0.002; k++; } }
/* cama embutida em marcenaria: torres dos lados, ponte com aéreos e nichos por cima da cabeceira. m = 1: torres com ripas e manta de tricô;
   m = 2: porta alta de cada lado e peseira bege */
function pecaCamaPonte(it, B) {
  var W = it.w, D = it.d, m = it.m || 1, md = B('madMel'), lc = B('laca'), e = ESC.mad, tw = Math.min(0.42, W * 0.19), td = 0.46, H = 2.32, x0 = tw, x1 = W - tw, k, x, am = (x0 + x1) / 2, a0 = x0 + 0.24, a1 = x1 - 0.24;
  [0, W - tw].forEach(function (tx, s) {
    md.caixa(tx, 0, 0, tx + tw, td - 0.03, 0.08, e, 15);
    lc.bloco(tx + 0.014, 0.01, 0.08, tx + tw - 0.014, td - 0.02, H - 0.03, 0.004, 1, true);
    md.caixa(tx, 0, H - 0.03, tx + tw, td, H, e); md.caixa(s ? tx + tw - 0.014 : tx, 0, 0.08, s ? tx + tw : tx + 0.014, td, H - 0.03, e); md.caixa(s ? tx : tx + tw - 0.014, 0, 0.08, s ? tx + 0.014 : tx + tw, td, H - 0.03, e);
    if (m === 2) { lc.bloco(tx + 0.03, td - 0.02, 0.1, tx + tw - 0.03, td, H - 0.05, 0.004, 1); md.bloco(s ? tx + 0.05 : tx + tw - 0.08, td, 0.95, s ? tx + 0.08 : tx + tw - 0.05, td + 0.024, 1.5, 0.005, e); }
    else for (k = 0; k < 3; k++) { x = tx + 0.07 + k * (tw - 0.175) / 2; md.bloco(x, td - 0.02, 0.08, x + 0.035, td + 0.014, H - 0.03, 0.004, e); }
  });
  md.caixa(x0, 0, 0.3, x1, 0.03, H - 0.03, e, 8); md.bloco(x0, 0.03, 0.3, x1, 0.075, 1.22, 0.006, e);                 // fundo e cabeceira
  md.caixa(x0, 0.03, 1.22, x1, 0.36, 1.25, e); md.caixa(x0, 0.03, 1.66, x1, 0.36, 1.69, e); md.caixa(x0, 0, H - 0.03, x1, 0.38, H, e);
  md.caixa(am - 0.012, 0.03, 1.25, am + 0.012, 0.36, 1.66, e); md.caixa(a0 - 0.014, 0.03, 1.69, a0, 0.36, H - 0.03, e); md.caixa(a1, 0.03, 1.69, a1 + 0.014, 0.36, H - 0.03, e);
  [[a0, am - 0.002], [am + 0.002, a1]].forEach(function (q, j) { lc.bloco(q[0], 0.345, 1.7, q[1], 0.366, H - 0.04, 0.004, 1); md.bloco(j ? q[0] + 0.05 : q[1] - 0.2, 0.366, 1.745, j ? q[0] + 0.2 : q[1] - 0.05, 0.388, 1.77, 0.005, e); });
  vasinho(B, x0 + 0.17, 0.2, 1.25, 1.1); folhasPendentes(B, x0 + 0.2, 0.33, 1.3, 0.3, 2);                                 // enfeites dos nichos: fazem parte do móvel
  B('laca').bloco(am - 0.36, 0.1, 1.25, am - 0.1, 0.3, 1.275, 0.003, 1, true); B('tecBege').bloco(am - 0.34, 0.11, 1.275, am - 0.12, 0.29, 1.3, 0.003, 1, true);
  B('louca').pecaLoc(new T3.CylinderGeometry(0.03, 0.036, 0.09, 12), am + 0.14, 0.2, 1.295); [0, 1, 2].forEach(function (q) { B('nogueira').tuboLoc([am + 0.14, 0.2, 1.33], [am + 0.11 + q * 0.03, 0.19 + q * 0.012, 1.5], 0.0025, 4); });
  B('louca').pecaLoc(new T3.CylinderGeometry(0.034, 0.045, 0.07, 12), x1 - 0.2, 0.2, 1.285); B('luzSuave').pecaLoc(new T3.SphereGeometry(0.062, 14, 9), x1 - 0.2, 0.2, 1.35, 1, 0.62, 1);
  livrosEmPe(B, x0 + 0.03, a0 - 0.03, 0.08, 0.3, 1.69, ['laca', 'tecBege', 'armario']); vasinho(B, x1 - 0.12, 0.2, 1.69, 0.95);
  var bx0 = x0 + 0.02, bx1 = x1 - 0.02, br = B('tecBranco'), tp = B(m === 2 ? 'tecBranco' : 'tecGelo'), et = ESC.tec, nx, sx, tr, wp = (bx1 - bx0) / 2;
  md.bloco(bx0, 0.075, 0.1, bx1, D, 0.3, 0.006, e); [[bx0 + 0.05, 0.5], [bx1 - 0.11, 0.5], [bx0 + 0.05, D - 0.14], [bx1 - 0.11, D - 0.14]].forEach(function (q) { B('preto').caixa(q[0], q[1], 0, q[0] + 0.06, q[1] + 0.06, 0.1, 1, 15); });
  br.almofada(bx0 + 0.01, 0.08, 0.3, bx1 - 0.01, D - 0.01, 0.54, 0.05, et); br.almofada(bx0 - 0.025, 0.56, 0.37, bx1 + 0.025, D + 0.012, 0.59, 0.05, et, [2, 1, 0.014]);
  [0, 1].forEach(function (q) { tp.almofada(bx0 + q * wp + 0.03, 0.09, 0.5, bx0 + (q + 1) * wp - 0.03, 0.3, 0.9, 0.08, et, [1, 1, 0.03]); tp.almofada(bx0 + q * wp + 0.08, 0.3, 0.55, bx0 + (q + 1) * wp - 0.08, 0.56, 0.72, 0.07, et, [2, 1, 0.03]); });
  if (m === 2) B('tecBege').almofada(bx0 - 0.035, D - 0.82, 0.575, bx1 + 0.035, D - 0.36, 0.606, 0.02, et);                 // peseira bege
  else {                                                             // manta de tricô grosso atravessada perto dos pés: tranças de gomos em espinha, caindo um pouco dos dois lados
    tr = B('tecTrico'); tr.almofada(bx0 - 0.05, D - 0.9, 0.5, bx1 + 0.05, D - 0.2, 0.618, 0.03, et);
    nx = Math.round((bx1 - bx0 + 0.1) / 0.075); sx = (bx1 - bx0 + 0.1) / nx;
    for (k = 0; k < 11; k++) for (x = 0; x < nx; x++) tr.pecaLoc(new T3.SphereGeometry(0.05, 6, 3), bx0 - 0.05 + (x + 0.5) * sx, D - 0.87 + k * 0.064, 0.618, 1.12, 0.42, 0.44, (k % 2 ? 1 : -1) * 30);
  }
}
/* guarda-roupa de correr: moldura (madeira, ou branca com espelho), folhas de laca brilhante que se sobrepõem, puxadores verticais */
function pecaRoupeiroCorrer(it, B, n, espelho) {
  var W = it.w, D = it.d, H = 2.3, fr = B(espelho ? 'laca' : 'mad'), e = espelho ? 1 : ESC.mad, f = 0.05, w = (W - 2 * f) / n, k, x, yy;
  fr.caixa(0, 0, 0, f, D, H, e); fr.caixa(W - f, 0, 0, W, D, H, e); fr.caixa(f, 0, H - f, W - f, D, H, e); fr.caixa(f, 0, 0, W - f, D, 0.07, e);
  B('borracha').caixa(f, 0.01, 0.07, W - f, D - 0.07, H - f, 1, 8);
  for (k = 0; k < n; k++) {
    x = f + k * w; yy = D - 0.05 + (k % 2) * 0.022;
    B(espelho && k % 2 === 0 ? 'cromo' : 'lacaBrilho').bloco(x - (k ? 0.012 : 0), yy, 0.075, x + w + (k < n - 1 ? 0.012 : 0), yy + 0.018, H - f - 0.005, 0.003, 1);
    if (espelho) { B('laca').caixa(x, yy + 0.018, 0.075, x + 0.022, yy + 0.021, H - f - 0.005, 1); B('laca').caixa(x + w - 0.022, yy + 0.018, 0.075, x + w, yy + 0.021, H - f - 0.005, 1); }
    else B('madMel').bloco(k % 2 ? x + 0.05 : x + w - 0.078, yy + 0.018, 0.92, k % 2 ? x + 0.078 : x + w - 0.05, yy + 0.04, 1.52, 0.005, ESC.mad);
  }
}
/* guarda-roupa de portas de abrir: laca fosca off-white, moldura e puxadores verticais de madeira (os puxadores ficam aos pares) */
function pecaRoupeiroAbrir(it, B, n) {
  var W = it.w, D = it.d, H = 2.3, md = B('madMel'), e = ESC.mad, f = 0.04, w = (W - 2 * f) / n, k, x, dir;
  md.caixa(0, 0, 0, f, D, H, e); md.caixa(W - f, 0, 0, W, D, H, e); md.caixa(f, 0, H - f, W - f, D, H, e); md.caixa(f, 0.02, 0, W - f, D - 0.03, 0.07, e, 15);
  B('borracha').caixa(f, 0.01, 0.07, W - f, D - 0.03, H - f, 1, 8);
  for (k = 0; k < n; k++) {
    x = f + k * w; dir = k % 2 === 0 && k < n - 1;                       // porta par abre para a esquerda: puxador do lado direito (junto da vizinha)
    B('laca').bloco(x + 0.003, D - 0.022, 0.075, x + w - 0.003, D, H - f - 0.004, 0.004, 1);
    md.bloco(dir ? x + w - 0.055 : x + 0.03, D, 0.95, dir ? x + w - 0.03 : x + 0.055, D + 0.024, 1.5, 0.005, e);
  }
}
/* cúpula funda de pendente (perfil de sino torneado): boca de 38 cm embaixo (altura 0), 21 cm de fundo e um gargalo de 5 cm em cima.
   interno = a face de dentro (um fio menor, sem o gargalo), para a cúpula não ficar vazada vista de baixo */
function geoCupula(interno) {
  var P = [[0.19, 0], [0.187, 0.012], [0.176, 0.05], [0.156, 0.1], [0.126, 0.145], [0.092, 0.18], [0.062, 0.2], [0.042, 0.212], [0.04, 0.26], [0.001, 0.262]], pts;
  if (interno) pts = P.slice(0, 8).reverse().map(function (q) { return new T3.Vector2(Math.max(0.001, q[0] - 0.005), q[1] + (q[1] > 0.19 ? -0.004 : 0)); });
  else pts = P.map(function (q) { return new T3.Vector2(q[0], q[1]); });
  return new T3.LatheGeometry(pts, 28);
}
function estrela(m, cx, y, cz, R, r, ny) { var k, a0, a1; ny = ny || 1; for (k = 0; k < 10; k++) { a0 = Math.PI / 2 + k * Math.PI / 5; a1 = a0 + Math.PI / 5; m.tri([cx, y, cz], [cx + Math.cos(a0) * (k % 2 ? r : R), y, cz + Math.sin(a0) * (k % 2 ? r : R)], [cx + Math.cos(a1) * (k % 2 ? R : r), y, cz + Math.sin(a1) * (k % 2 ? R : r)], [0, ny, 0], [[0, 0], [1, 0], [1, 1]]); } }
function retFrente(m, x0, z0, x1, z1, y) { m.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
(function () {
  var Q = {
    cama_ponte: { nome: 'Cama com armário-ponte', tam: [2.3, 2.1], alt: 2.32, modelos: ['Ripas e manta de tricô', 'Portas altas e peseira'], cores: 'marcenaria', faz: function (it, B) { pecaCamaPonte(it, B); } },
    roupeiro_correr2: { nome: 'Guarda-roupa de correr, 2 portas', tam: [1.3, 0.58], alt: 2.3, cores: 'marcenaria', alto: [0.2, 2.2], faz: function (it, B) { pecaRoupeiroCorrer(it, B, 2, false); } },
    roupeiro_correr3: { nome: 'Guarda-roupa de correr, 3 portas', tam: [1.9, 0.58], alt: 2.3, cores: 'marcenaria', alto: [0.2, 2.2], faz: function (it, B) { pecaRoupeiroCorrer(it, B, 3, false); } },
    roupeiro_espelho: { nome: 'Guarda-roupa de correr com espelho', tam: [1.3, 0.58], alt: 2.3, cores: 'laca', alto: [0.2, 2.2], faz: function (it, B) { pecaRoupeiroCorrer(it, B, 2, true); } },
    roupeiro_abrir4: { nome: 'Guarda-roupa, 4 portas de abrir', tam: [1.68, 0.55], alt: 2.3, cores: 'marcenaria', alto: [0.2, 2.2], faz: function (it, B) { pecaRoupeiroAbrir(it, B, 4); } },
    roupeiro_abrir5: { nome: 'Guarda-roupa, 5 portas de abrir', tam: [2.15, 0.55], alt: 2.3, cores: 'marcenaria', alto: [0.2, 2.2], faz: function (it, B) { pecaRoupeiroAbrir(it, B, 5); } },
    comoda: { nome: 'Cômoda', tam: [1.2, 0.45], alt: 0.82, cores: 'laca', tops: [[0, 0, 1, 1, 0.82, 0.9]], faz: function (it, B) {
      var W = it.w, D = it.d, l = B('laca'), k, j;
      l.bloco(0, 0, 0.06, W, D - 0.02, 0.8, 0.006, 1); l.bloco(-0.008, -0.004, 0.8, W + 0.008, D + 0.004, 0.82, 0.005, 1); B('borracha').caixa(0.03, 0.03, 0, W - 0.03, D - 0.05, 0.06, 1, 15);
      for (k = 0; k < 3; k++) for (j = 0; j < 2; j++) l.bloco(0.012 + j * (W - 0.024) / 2 + 0.003, D - 0.02, 0.075 + k * 0.24, 0.012 + (j + 1) * (W - 0.024) / 2 - 0.003, D, 0.075 + (k + 1) * 0.24 - 0.006, 0.004, 1);
    } },
    sofa_chaise: { nome: 'Sofá retrátil com chaise', tam: [2.3, 1.62], alt: 0.97, cores: 'tecido', faz: function (it, B, A) {
      var Dc = 1.0, dy = (it.d - Dc) / 2, W = it.w;                     // o corpo fica nas costas da peça; a chaise avança na frente, do lado esquerdo de quem senta
      function A2(ch) { var M = A(ch), t = M.tr; M.tr = { ox: t.ox - dy * t.s, oy: t.oy + dy * t.c, oz: t.oz, c: t.c, s: t.s }; return M; }
      FAZ_SOFA[2](A2, W, Dc, 3);
      A2('tecBege').almofada(-W / 2 + 0.235, -Dc / 2 - (it.d - Dc), 0.05, -W / 2 + 0.23 + (W - 0.46) / 3, -Dc / 2 + 0.04, 0.42, 0.07, ESC.tec * 1.5, [2, 1, 0.03]);
    } },
    pelucia: { nome: 'Pelúcia', tam: [0.3, 0.28], alt: 0.36, pequeno: true, redondo: true, faz: function (it, B) {
      var c = it.w / 2, d = it.d / 2, t = B('tecBranco');
      t.pecaLoc(new T3.SphereGeometry(0.1, 14, 10), c, d - 0.02, 0.1, 1, 0.95, 0.9); t.pecaLoc(new T3.SphereGeometry(0.085, 14, 10), c, d, 0.24);
      [-1, 1].forEach(function (s) { t.pecaLoc(new T3.SphereGeometry(0.035, 8, 6), c + s * 0.06, d - 0.01, 0.32, 0.8, 1.5, 0.6, s * -12); t.pecaLoc(new T3.SphereGeometry(0.04, 8, 6), c + s * 0.105, d + 0.03, 0.12, 1, 1.2, 0.9); t.pecaLoc(new T3.SphereGeometry(0.045, 8, 6), c + s * 0.06, d + 0.09, 0.04, 1, 0.8, 1.3); });
      B('tecCeu').pecaLoc(new T3.SphereGeometry(0.022, 8, 6), c, d + 0.075, 0.17, 2, 0.8, 0.8); B('borracha').pecaLoc(new T3.SphereGeometry(0.008, 6, 4), c - 0.03, d + 0.078, 0.255); B('borracha').pecaLoc(new T3.SphereGeometry(0.008, 6, 4), c + 0.03, d + 0.078, 0.255);
    } },
    luminaria_estrela: { nome: 'Luminária de estrela', tam: [0.2, 0.08], alt: 0.24, pequeno: true, faz: function (it, B) {
      var c = it.w / 2, m = B('luzSuave'); B('laca').bloco(c - 0.05, 0.015, 0, c + 0.05, 0.065, 0.02, 0.004, 1); estrela(m, c, 0.046, 0.13, 0.1, 0.045, 1); estrela(m, c, 0.034, 0.13, 0.1, 0.045, -1); B('laca').caixa(c - 0.004, 0.036, 0.02, c + 0.004, 0.044, 0.06, 1, 15);
    } },
    /* ---- parede ---- */
    split: { nome: 'Ar-condicionado split', tam: [0.82, 0.2], alt: 0.28, parede: 2.3, faz: function (it, B) {
      var W = it.w, l = B('laca'), cs = S3 && S3.casa, A = cs && cs.an[it.a], g = it.g * Math.PI / 180, n = it.pn || [Math.cos(g), Math.sin(g)], T = cs ? cs.T : 0.1, yo = -(T + 0.006), zc = 0.14 - (it.z || 0), px, py;
      l.bloco(0, 0, 0.035, W, 0.185, 0.28, 0.035, 1); l.face([0.03, 0.2, 0.04], [W - 0.03, 0.2, 0.04], [W - 0.03, 0.135, 0.004], [0.03, 0.135, 0.004], [0, 1, -1], 1); l.caixa(0.03, 0.02, 0.004, W - 0.03, 0.135, 0.04, 1, 16 | 1 | 2);
      B('borracha').caixa(0.045, 0.14, 0.022, W - 0.045, 0.196, 0.03, 1, 8 | 16); B('luzSuave').caixa(W - 0.13, 0.186, 0.11, W - 0.1, 0.1875, 0.116, 1, 8); B('armario').caixa(0.02, 0.186, 0.19, W - 0.02, 0.1875, 0.193, 1, 8);
      px = it.x - n[0] * (it.d / 2 + T + 0.3); py = it.y - n[1] * (it.d / 2 + T + 0.3);
      if (A && it.pa && A.areaEm(px, py) && !A.solido(px, py)) {        // parede que dá para a varanda ou o terraço: a unidade de fora fica do outro lado, perto do piso
        var p = B('plastico'), q;
        p.bloco(0.02, yo - 0.3, zc, W - 0.04, yo - 0.02, zc + 0.52, 0.015, 1); B('borracha').pecaLoc(new T3.CylinderGeometry(0.19, 0.19, 0.012, 24).rotateX(Math.PI / 2), 0.3, yo - 0.305, zc + 0.26); B('alu').pecaLoc(new T3.TorusGeometry(0.19, 0.008, 6, 24), 0.3, yo - 0.31, zc + 0.26);
        for (q = 0; q < 6; q++) B('borracha').caixa(0.56, yo - 0.302, zc + 0.08 + q * 0.065, W - 0.08, yo - 0.3, zc + 0.1 + q * 0.065, 1, 4);
        [0.08, W - 0.12].forEach(function (x) { B('ferro').caixa(x, yo - 0.28, zc - 0.03, x + 0.03, yo, zc, 1); });
        B('plastico').tuboLoc([W - 0.06, yo - 0.02, zc + 0.4], [W - 0.06, yo - 0.02, 0.1], 0.016, 6);                 // o duto sobe encostado na parede
      }
    } },
    painel_ripado: { nome: 'Painel ripado de meia parede', tam: [1.6, 0.032], alt: 1.0, parede: 0.5, fundo: true, cores: 'marcenaria', faz: function (it, B) {
      var W = it.w, H = 1.0, md = B('madMel'), e = ESC.mad, n = Math.max(2, Math.round(W / 0.06)), p = W / n, k;
      B('laca').caixa(0, 0, 0, W, 0.01, H, 1, 8 | 1 | 2 | 32); md.gira = true; md.caixa(0, 0.01, H - 0.022, W, 0.034, H, e); md.gira = false;   // fundo claro (aparece nas frestas) e régua de arremate em cima
      for (k = 0; k < n; k++) md.caixa(k * p + 0.0075, 0.01, 0, (k + 1) * p - 0.0075, 0.03, H - 0.022, e, 8 | 1 | 2);
    } },
    prateleira_fotos: { nome: 'Prateleira com porta-retratos', tam: [0.6, 0.16], alt: 0.3, parede: 1.5, cores: 'marcenaria', modelos: ['Com planta', 'Só porta-retratos', 'Folhagem'], tops: null, faz: function (it, B) {
      var W = it.w, D = it.d, md = B('madMel'), e = ESC.mad, m = it.m || 1, k;
      md.bloco(0, 0, 0, W, D, 0.032, 0.005, e);
      [[0.06, 0.2, 0.24], [m === 1 ? 0.3 : 0.34, 0.16, 0.2]].forEach(function (q, j) {      // porta-retratos encostados na parede: moldura, passe-partout e uma figura sem rosto (ou um raminho)
        var x = q[0], w = q[1], h = q[2];
        md.bloco(x, 0.02, 0.032, x + w, 0.04, 0.032 + h, 0.004, e); B('laca').caixa(x + 0.014, 0.04, 0.046, x + w - 0.014, 0.0415, 0.018 + h, 1, 8);
        if (m === 3) { B('planta').tuboLoc([x + w / 2, 0.043, 0.07], [x + w / 2, 0.043, h - 0.02], 0.003, 4); for (k = 0; k < 4; k++) B('planta').pecaLoc(new T3.SphereGeometry(0.018, 6, 4), x + w / 2 + (k % 2 ? 0.022 : -0.022), 0.043, 0.09 + k * (h - 0.11) / 4, 1.2, 0.5, 0.2, k % 2 ? 30 : -30); }
        else { B('tecBege').caixa(x + 0.032, 0.0415, 0.062, x + w - 0.032, 0.0425, h + 0.002, 1, 8); [-1, 1].forEach(function (s) {
          var px = x + w / 2 + s * w * 0.12, c = B(s < 0 ? 'tecAzul' : 'tecTerra');
          discoFrente(B('tecGelo'), px, 0.0445, h * 0.64 + (s < 0 ? 0.008 : 0), w * 0.07, 12); c.pecaLoc(new T3.SphereGeometry(w * 0.115, 10, 6, 0, 6.2832, 0, 1.5708), px, 0.043, 0.064, 1, (h * 0.42) / (w * 0.115), 0.04); }); }
      });
      if (m === 1) { B('louca').pecaLoc(new T3.CylinderGeometry(0.05, 0.036, 0.085, 12), W - 0.08, D / 2, 0.075); B('planta').pecaLoc(new T3.SphereGeometry(0.07, 8, 6), W - 0.08, D / 2, 0.16, 1, 0.8, 1); folhasPendentes(B, W - 0.07, D - 0.01, 0.11, 0.42, 3); }
    } },
    prateleira_led: { nome: 'Prateleira com fita de LED', tam: [1.2, 0.2], alt: 0.27, parede: 1.75, cores: 'led', faz: function (it, B) {
      var W = it.w, D = it.d;
      B('laca').bloco(0, 0, 0, W, D, 0.036, 0.006, 1); B('luzNeonA').caixa(0.02, 0.012, -0.007, W - 0.02, 0.03, 0, 1, 16 | 8 | 4);
      B('luzHaloA').quad([-0.3, 0.003, -0.55], [W + 0.3, 0.003, -0.55], [W + 0.3, 0.003, 0.28], [-0.3, 0.003, 0.28], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);   // a fita clareia a parede (luz pintada)
      livrosEmPe(B, 0.06, W * 0.42, 0.03, D - 0.02, 0.036, ['tecMarinho', 'tecCeu', 'laca', 'tecEscuro', 'tecAzul']); vasinho(B, W * 0.55, D / 2, 0.036, 0.8);
      B('laca').bloco(W * 0.68, 0.04, 0.036, W * 0.68 + 0.09, 0.13, 0.126, 0.006, 1); B('tecAzul').bloco(W * 0.8, 0.05, 0.036, W * 0.8 + 0.07, 0.12, 0.106, 0.006, 1); livrosEmPe(B, W * 0.88, W - 0.04, 0.03, D - 0.02, 0.036, ['tecCeu', 'tecMarinho', 'laca']);
    } },
    poster: { nome: 'Pôster', tam: [0.42, 0.02], alt: 0.6, parede: 1.65, modelos: ['Silhueta', 'Estrela', 'Raio', 'Cidade', 'Folhagem'], faz: function (it, B) {
      var W = it.w, H = 0.6, m = it.m || 1, y = 0.0195, a = B(m === 5 ? 'madMel' : 'laca'), c = B('tecCeu'), b = B('laca'), k;
      B(m === 5 ? 'laca' : 'azulMarinho').bloco(0, 0, 0, W, 0.018, H, 0.003, 1);
      [[0, 0, 0.012, H], [W - 0.012, 0, W, H], [0.012, 0, W - 0.012, 0.012], [0.012, H - 0.012, W - 0.012, H]].forEach(function (q) { a.caixa(q[0], 0.018, q[1], q[2], 0.024, q[3], 1); });
      if (m === 1) { discoFrente(c, W / 2, y, H * 0.72, W * 0.11, 16); c.quad([W * 0.3, y, H * 0.2], [W * 0.7, y, H * 0.2], [W * 0.62, y, H * 0.6], [W * 0.38, y, H * 0.6], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); b.tri([W * 0.3, y - 0.0005, H * 0.6], [W * 0.14, y - 0.0005, H * 0.16], [W * 0.38, y - 0.0005, H * 0.3], [0, 1, 0], [[0, 0], [1, 0], [1, 1]]); }
      else if (m === 2) { estrela(c, W / 2, y, H * 0.55, W * 0.34, W * 0.14); retFrente(b, W * 0.2, H * 0.14, W * 0.8, H * 0.155, y); }
      else if (m === 3) { c.quad([W * 0.58, y, H * 0.86], [W * 0.3, y, H * 0.5], [W * 0.5, y, H * 0.5], [W * 0.7, y, H * 0.86], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); c.tri([W * 0.36, y, H * 0.54], [W * 0.42, y, H * 0.14], [W * 0.66, y, H * 0.54], [0, 1, 0], [[0, 0], [1, 0], [1, 1]]); }
      else if (m === 4) { [[0.1, 0.34], [0.26, 0.52], [0.42, 0.4], [0.58, 0.62], [0.76, 0.3]].forEach(function (q) { retFrente(c, W * q[0], H * 0.1, W * (q[0] + 0.14), H * q[1], y); }); discoFrente(b, W * 0.74, y, H * 0.8, W * 0.08, 16); }
      else { B('planta').tuboLoc([W / 2, y, H * 0.14], [W / 2, y, H * 0.84], 0.004, 4); for (k = 0; k < 6; k++) B('planta').pecaLoc(new T3.SphereGeometry(0.03, 6, 4), W / 2 + (k % 2 ? 0.045 : -0.045), y, H * (0.24 + k * 0.1), 1.3, 0.55, 0.15, k % 2 ? 35 : -35); }
    } },
    espelho_corpo: { nome: 'Espelho de corpo inteiro', tam: [0.42, 0.03], alt: 1.5, parede: 1.0, cores: 'marcenaria', faz: function (it, B) {
      var W = it.w, H = 1.5, md = B('madMel'), e = ESC.mad, f = 0.03;
      md.bloco(0, 0, 0, f, 0.03, H, 0.006, e); md.bloco(W - f, 0, 0, W, 0.03, H, 0.006, e); md.bloco(f, 0, 0, W - f, 0.03, f, 0.006, e); md.bloco(f, 0, H - f, W - f, 0.03, H, 0.006, e);
      B('cromo').caixa(f, 0.012, f, W - f, 0.016, H - f, 1, 8);
    } },
    tijolinho: { nome: 'Tijolinho branco 3D', tam: [1.2, 0.022], alt: 1.2, parede: 1.5, fundo: true, altoLivre: true, faz: function (it, B) {
      var W = it.w, H = it.h || 1.2, m = B('tijolo'), bw = 0.2, bh = 0.068, j = 0.006, r, x, x1, z, k = 0;
      B('laca').caixa(0, 0, 0, W, 0.004, H, 1, 8);
      for (r = 0; r * (bh + j) < H - 0.02; r++) { z = r * (bh + j); for (x = r % 2 ? -bw / 2 : 0; x < W - 0.01; x += bw + j) { x1 = Math.min(W, x + bw); k++; if (x1 - Math.max(0, x) > 0.03) m.caixa(Math.max(0, x), 0.004, z, x1, 0.014 + (k * 7 % 5) * 0.0018, Math.min(H, z + bh), 1, 8 | 1 | 2 | 16 | 32); } }
    } },
    /* ---- teto ---- */
    plafon_led: { nome: 'Plafon de LED', tam: [0.42, 0.42], alt: 0.055, teto: true, faz: function (it, B) { var c = it.w / 2; B('luzSuave').pecaLoc(new T3.CylinderGeometry(0.19, 0.19, 0.03, 32), c, c, 0.015); B('laca').pecaLoc(new T3.CylinderGeometry(0.21, 0.21, 0.05, 32, 1, true), c, c, 0.03); B('laca').pecaLoc(new T3.RingGeometry(0.19, 0.21, 32).rotateX(Math.PI / 2), c, c, 0.004); } },
    pendente: { nome: 'Pendente', tam: [0.4, 0.4], alt: 0.75, teto: true, modelos: ['Azul-marinho', 'Branco', 'Preto'], faz: function (it, B) {
      var c = it.w / 2, m = B(it.m === 2 ? 'laca' : it.m === 3 ? 'preto' : 'azulMarinho'), H = 0.75;                     // canopla, fio e cúpula funda (sino), com a lâmpada aparecendo embaixo
      m.pecaLoc(new T3.CylinderGeometry(0.05, 0.05, 0.02, 16), c, c, H - 0.01); B('preto').tuboLoc([c, c, H - 0.02], [c, c, 0.3], 0.004, 5);
      m.pecaLoc(geoCupula(false), c, c, 0.045); B(it.m === 2 ? 'armario' : 'laca').pecaLoc(geoCupula(true), c, c, 0.045); B('luzSuave').pecaLoc(new T3.SphereGeometry(0.052, 14, 10), c, c, 0.055);
    } }
  }, k;
  for (k in Q) PECAS[k] = Q[k];
  PECAS.tapete.cores = PECAS.tapete_redondo.cores = 'tapete';
  PECAS.cama_casal.tops = PECAS.cama_solteiro.tops = [[0.06, 0.32, 0.94, 0.97, 0.565, 0.6]];        // em cima da colcha cabem almofada e pelúcia
  CATEGORIAS.forEach(function (c) {
    if (c[0] === 'sala') c[2].splice(3, 0, 'sofa_chaise');
    if (c[0] === 'quarto') c[2].splice(2, 0, 'cama_ponte', 'roupeiro_correr2', 'roupeiro_correr3', 'roupeiro_espelho', 'roupeiro_abrir4', 'roupeiro_abrir5', 'comoda');
    if (c[0] === 'enfeite') c[2].push('pelucia', 'luminaria_estrela', 'plafon_led', 'pendente');
    if (c[0] === 'parede') c[2].push('split', 'painel_ripado', 'tijolinho', 'prateleira_fotos', 'prateleira_led', 'poster', 'espelho_corpo');
  });
})();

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
  var tMata = yield* texCopas(256, 801, 9), tAsf = yield* texAsfalto(256, 811), tChao = yield* texConcreto(256, 821); texs.push(tMata.map, tMata.rel, tAsf.map, tChao.map, tChao.rel);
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
  /* o morro fica logo atrás (norte) e dá a volta pelo oeste, como nas fotos do terraço: mata fechada subindo acima do prédio */
  function sobe(px, py) { var rn = suave(0, 150, py - 36), rw = suave(0, 150, -40 - px) * suave(-190, -90, py); return 1 - (1 - rn) * (1 - rw); }
  function alt(px, py) { var s = sobe(px, py); return s <= 0 ? SOLO : SOLO + s * (50 + 26 * n1((px + 400) / 90, (py + 150) / 90) + 7 * n2((px + 400) / 26, (py + 150) / 26)) * (1 - suave(250, 380, Math.abs(px - 10)) * 0.4); }
  function copas(px, py) { var d = suave(0.02, 0.2, sobe(px, py)); return d * (n3((px + 400) / 13, (py + 150) / 13) * 3.4 + n2((px + 400) / 5.5, (py + 150) / 5.5) * 1.4) - (d <= 0 ? 0.5 : 0); }
  W = 800; D = 590; nx = 112; nz = 76;
  for (z = 0; z <= nz; z++) for (x = 0; x <= nx; x++) { var px = -W / 2 - 4 + W * x / nx, py = -150 + D * z / nz; hm.push([px, py, alt(px, py) + copas(px, py)]); }
  for (z = 0; z < nz; z++) {
    for (x = 0; x < nx; x++) {
      q = [hm[z * (nx + 1) + x], hm[z * (nx + 1) + x + 1], hm[(z + 1) * (nx + 1) + x + 1], hm[(z + 1) * (nx + 1) + x]];
      if (q[0][2] > SOLO || q[1][2] > SOLO || q[2][2] > SOLO || q[3][2] > SOLO) mo.face(q[0], q[1], q[2], q[3], [0, 0, 1], 1 / 34);
    }
    if (cedeu()) yield;
  }
  yield;
  var gm = mo.pronta(), gp = gm.attributes.position, gn = gm.attributes.normal, gi, v3n = new T3.Vector3();
  yield;
  /* normais suaves: a malha foi feita face a face; soma as normais dos vértices que coincidem */
  (function () { var mapa = {}, ch; gm.computeVertexNormals(); for (gi = 0; gi < gp.count; gi++) { ch = Math.round(gp.getX(gi) * 20) + '|' + Math.round(gp.getZ(gi) * 20); (mapa[ch] = mapa[ch] || [0, 0, 0]); mapa[ch][0] += gn.getX(gi); mapa[ch][1] += gn.getY(gi); mapa[ch][2] += gn.getZ(gi); }
    for (gi = 0; gi < gp.count; gi++) { ch = mapa[Math.round(gp.getX(gi) * 20) + '|' + Math.round(gp.getZ(gi) * 20)]; v3n.set(ch[0], ch[1], ch[2]).normalize(); gn.setXYZ(gi, v3n.x, v3n.y, v3n.z); } })();
  var mm = new T3.Mesh(gm, std({ map: tMata.map, normalMap: tMata.rel, roughness: 1 })); mm.material.normalScale.set(1.5, 1.5); mm.matrixAutoUpdate = false; G.add(mm);
  yield;
  /* árvores (instâncias): copa em gomos achatados (um grande e três menores fundidos), mais escura por baixo e por dentro,
     com a textura de dossel; no pé do morro, em volta das casas e ao longo da avenida */
  var copaM = new Malha(), k, j, v3 = new T3.Vector3(), cores = [], lobos = [[0, 0.1, 0, 1, 0.62], [0.62, -0.08, 0.2, 0.62, 0.5], [-0.4, -0.05, 0.55, 0.66, 0.5], [-0.25, -0.1, -0.62, 0.6, 0.48]];
  lobos.forEach(function (L, li) {
    var g = new T3.IcosahedronGeometry(1, 1), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, q, f, y;
    for (q = 0; q < P.count; q++) {
      v3.fromBufferAttribute(P, q); f = 0.86 + 0.28 * n2(v3.x * 2.3 + 7 + li * 3.1 + v3.y * 1.7, v3.z * 2.3 + 3 - v3.y); y = v3.y;
      P.setXYZ(q, L[0] + v3.x * f * L[3], L[1] + (y < 0 ? y * 0.45 : y) * f * L[4], L[2] + v3.z * f * L[3]);
      v3.set(v3.x, v3.y * 0.6 + 0.55, v3.z).normalize(); N.setXYZ(q, v3.x, v3.y, v3.z);
      U.setXY(q, U.getX(q) * 3 + li * 0.37, U.getY(q) * 2 + li * 0.21);
      f = (0.5 + 0.5 * suave(-0.45, 0.7, y)) * (li ? 0.9 : 1); cores.push(f, f, f * 0.97);
    }
    copaM.geo(g);
  });
  var copa = copaM.pronta(); copa.setAttribute('color', new T3.BufferAttribute(new Float32Array(cores), 3));
  var nArv = 210, arv = new T3.InstancedMesh(copa, std({ map: tMata.map, normalMap: tMata.rel, roughness: 1, vertexColors: true }), nArv), tron = new T3.InstancedMesh(new T3.CylinderGeometry(0.12, 0.2, 1, 6), std({ color: hex('#4a3a2b'), roughness: 1 }), nArv), M4 = new T3.Matrix4(), cor = new T3.Color(), qz = new T3.Quaternion(), e3 = new T3.Euler();
  arv.material.normalScale.set(1.8, 1.8);
  for (k = 0; k < nArv; k++) {
    var ax, ay, sc = 2.8 + r() * 2.6, zc, base, tom = 0.8 + r() * 0.4, tipo = r();
    if (k < nArv * 0.66) { ax = -95 + r() * 215; ay = 24 + Math.pow(r(), 1.4) * 104; if (Math.abs(ax - 3) < 8.5 && ay > 23 && ay < 37) ay += 17; if (ax > 15.5 && ax < 34.5) ax += (ax < 25 ? -14 : 14) * (0.6 + r()); }
    else if (k < nArv * 0.8) { ax = (r() < 0.5 ? 17.6 : 32.4) + (r() - 0.5) * 0.5; ay = -140 + r() * 150; sc *= 0.7; }
    else { ax = -70 + r() * 62; ay = -70 + r() * 80; if (ax > -34 && ay > -42) ax -= 38; sc *= 0.8; }
    base = alt(ax, ay); zc = base + 3.0 + r() * 5.5;                    // altura do tronco: as copas chegam à altura do apartamento
    e3.set((r() - 0.5) * 0.25, r() * 6.28, (r() - 0.5) * 0.25); qz.setFromEuler(e3);
    M4.compose(v3.set(ax, zc + sc * 0.25, -ay), qz, new T3.Vector3(sc * (0.95 + r() * 0.3), sc * (0.8 + r() * 0.5), sc * (0.95 + r() * 0.3))); arv.setMatrixAt(k, M4);
    if (tipo > 0.93) cor.setRGB(1.25, 1.2, 0.75); else cor.setRGB(tom * (0.8 + r() * 0.3), tom * (0.95 + r() * 0.25), tom * (0.72 + r() * 0.25));
    arv.setColorAt(k, cor);
    qz.identity(); M4.compose(v3.set(ax, (zc + base) / 2, -ay), qz, new T3.Vector3(1, zc - base + 0.4, 1)); tron.setMatrixAt(k, M4);
    if (!(k & 31) && cedeu()) yield;
  }
  arv.frustumCulled = false; tron.frustumCulled = false; G.add(arv); G.add(tron);
  /* as MESMAS árvores com copa simplificada (um gomo só), para o degrau mais leve: nunca somem, só ficam mais simples */
  var gl = new T3.IcosahedronGeometry(1, 1), pl = gl.attributes.position, cl = [];
  for (k = 0; k < pl.count; k++) { v3.fromBufferAttribute(pl, k); cl.push(0.55 + 0.45 * suave(-0.45, 0.7, v3.y), 0.55 + 0.45 * suave(-0.45, 0.7, v3.y), 0.53 + 0.44 * suave(-0.45, 0.7, v3.y)); pl.setXYZ(k, v3.x * 1.25, 0.1 + (v3.y < 0 ? v3.y * 0.45 : v3.y) * 0.66, v3.z * 1.25); }
  gl.setAttribute('color', new T3.BufferAttribute(new Float32Array(cl), 3));
  var arvLeve = new T3.InstancedMesh(gl, arv.material, nArv); arvLeve.instanceMatrix = arv.instanceMatrix; arvLeve.instanceColor = arv.instanceColor; arvLeve.frustumCulled = false; arvLeve.visible = false; G.add(arvLeve);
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
  var fach = [texFachada(841, [228, 208, 136]), texFachada(842, [222, 224, 226]), texFachada(843, [224, 206, 180]), texFachada(844, [216, 168, 124])], fm = fach.map(function (f) { texs.push(f.map, f.emi); return std({ map: f.map, emissiveMap: f.emi, emissive: new T3.Color(0, 0, 0), roughness: 0.85 }); });
  var pred = [new Malha(), new Malha(), new Malha(), new Malha()], topo = new Malha(), sac = new Malha();
  function predio(x0, y0, x1, y1, z0, z1, qual, lado) {                 // lado: fachada com sacadas ('O' = virada para nós, a oeste; 'L'; 'S'; 'N')
    var e = 1 / 12, z, w = Math.min(x1 - x0, y1 - y0);
    pred[qual].caixa(x0, y0, z0, x1, y1, z1, e, 15); topo.caixa(x0, y0, z1 - 0.2, x1, y1, z1, 1 / 4, 32);
    if (z1 - z0 > 11) {                                                 // casa de máquinas e caixa-d'água na cobertura; sacadas em lajes salientes
      topo.caixa(x0 + w * 0.3, y0 + w * 0.3, z1, x0 + w * 0.3 + w * 0.34, y0 + w * 0.3 + w * 0.3, z1 + 2.6, 1 / 4, 47); topo.caixa(x0 - 0.15, y0 - 0.15, z1 - 0.1, x1 + 0.15, y1 + 0.15, z1 + 0.9, 1 / 4, 15);
      for (z = z0 + 3.05; z < z1 - 1; z += 3) {
        if (lado === 'O') sac.caixa(x0 - 1.0, y0 + 1.2, z - 0.12, x0, y1 - 1.2, z + 0.9, 1 / 6, 63); else if (lado === 'L') sac.caixa(x1, y0 + 1.2, z - 0.12, x1 + 1.0, y1 - 1.2, z + 0.9, 1 / 6, 63);
        else if (lado === 'S') sac.caixa(x0 + 1.2, y0 - 1.0, z - 0.12, x1 - 1.2, y0, z + 0.9, 1 / 6, 63); else if (lado === 'N') sac.caixa(x0 + 1.2, y1, z - 0.12, x1 - 1.2, y1 + 1.0, z + 0.9, 1 / 6, 63);
      }
    }
  }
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
  predio(cxa.x0 - 13, cxa.y0 - 19, cxa.x1 - 3, cxa.y0 - 0.9, SOLO, -3.4, 2, ''); predio(cxa.x0 - 17, cxa.y0 - 1.5, cxa.x0 - 1.4, cxa.y0 + 9.5, SOLO, -4.6, 1, '');
  [[40, -92, 56, -70, 24, 1, 'O'], [42, -58, 58, -38, 12, 3, 'O'], [66, -30, 84, -6, 30, 3, 'O'], [60, 16, 76, 34, 21, 1, 'O'], [38, 46, 52, 62, 9, 2, 'O'], [64, 44, 80, 62, 27, 1, 'O'], [-62, -66, -42, -46, 15, 2, 'L'], [-98, -30, -76, -4, 24, 1, 'L'],
    [-60, -26, -40, -8, 9, 2, 'L'], [100, -84, 126, -52, 36, 1, 'O'], [-30, -112, -4, -84, 21, 3, 'N'], [12, -98, 32, -74, 15, 2, 'N'], [104, 0, 130, 36, 24, 2, 'O'], [56, -62, 64, -44, 6, 1, ''], [86, 6, 98, 22, 9, 3, ''], [38, 72, 50, 86, 18, 3, 'O']]
    .forEach(function (b) { predio(b[0], b[1], b[2], b[3], SOLO, SOLO + b[4], b[5], b[6]); });
  pred.forEach(function (p, j) { malha(p, fm[j]); }); malha(topo, std({ map: tChao.map, color: hex('#a9a39a'), roughness: 1 })); malha(sac, std({ map: tChao.map, color: hex('#e9e6df'), roughness: 0.9 }));
  /* caixa-d'água de concreto e a casa velha de telha, ao lado do terraço (fotos) */
  var cdg = new Malha(), cv = new Malha(), tv2 = new Malha(), wx = cxa.x0 - 7.2, wy = cxa.y1 - 1.5;
  cdg.caixa(wx, wy, SOLO, wx + 3.6, wy + 3.6, 4.3, 1 / 3, 47); cdg.caixa(wx - 0.12, wy - 0.12, 2.9, wx + 3.72, wy + 3.72, 3.05, 1 / 3, 63);
  malha(cdg, std({ map: tChao.map, normalMap: tChao.rel, color: hex('#8d8c88'), roughness: 1 }));
  cv.caixa(wx - 9, wy + 5, SOLO, wx + 1.5, wy + 11, 0.4, 1 / 3, 15); tv2.gira = true;
  tv2.face([wx - 9.5, wy + 4.5, 0.4], [wx + 2, wy + 4.5, 0.4], [wx + 2, wy + 8, 2.2], [wx - 9.5, wy + 8, 2.2], [0, -1, 1], 1 / 2); tv2.face([wx + 2, wy + 11.5, 0.4], [wx - 9.5, wy + 11.5, 0.4], [wx - 9.5, wy + 8, 2.2], [wx + 2, wy + 8, 2.2], [0, 1, 1], 1 / 2); tv2.gira = false;
  cv.tri([wx + 1.5, wy + 5, 0.4], [wx + 1.5, wy + 11, 0.4], [wx + 1.5, wy + 8, 2.1], [1, 0, 0], [[0, 0], [2, 0], [1, 1]]);
  malha(cv, std({ map: tChao.map, color: hex('#e4e1d8'), roughness: 0.95 })); malha(tv2, std({ map: MAT.telha.map, normalMap: MAT.telha.normalMap, roughness: 0.9 }));
  /* carros (caixas) na avenida e no posto */
  var car = [new Malha(), new Malha(), new Malha()], cvd = new Malha();
  [[22.3, -42, 0], [22.3, -18, 1], [22.4, 9, 2], [27.6, -30, 1], [27.6, 2, 0], [27.7, 31, 2], [22.3, 47, 0], [40.5, -2.5, 1], [47.5, 1.5, 0], [27.6, -64, 2], [22.4, -75, 1]].forEach(function (c) {
    car[c[2]].bloco(c[0] - 0.85, c[1] - 2.05, SOLO + 0.28, c[0] + 0.85, c[1] + 2.05, SOLO + 0.95, 0.12, 1); cvd.bloco(c[0] - 0.74, c[1] - 1.05, SOLO + 0.95, c[0] + 0.74, c[1] + 0.95, SOLO + 1.45, 0.14, 1);
  });
  malha(car[0], std({ color: hex('#e9e9e6'), roughness: 0.35, metalness: 0.3 })); malha(car[1], std({ color: hex('#2b2d31'), roughness: 0.35, metalness: 0.4 })); malha(car[2], std({ color: hex('#e8b90f'), roughness: 0.4, metalness: 0.2 })); malha(cvd, std({ color: hex('#1a2026'), roughness: 0.15, metalness: 0.5 }));
  yield;
  /* posto de combustível do outro lado da avenida */
  var po = new Malha(), pv = new Malha(), pb = new Malha(), px0 = 36, py0 = -6;
  po.caixa(px0, py0, SOLO + 5.2, px0 + 16, py0 + 11, SOLO + 5.9, 1, 63); [[1, 1], [15, 1], [1, 10], [15, 10]].forEach(function (c) { pb.caixa(px0 + c[0] - 0.2, py0 + c[1] - 0.2, SOLO, px0 + c[0] + 0.2, py0 + c[1] + 0.2, SOLO + 5.2, 1, 15); });
  pv.caixa(px0 - 0.03, py0 - 0.03, SOLO + 5.3, px0 + 16.03, py0 + 11.03, SOLO + 5.62, 1, 15);
  [[4, 3.5], [4, 7.5], [11, 3.5], [11, 7.5]].forEach(function (c) { pb.caixa(px0 + c[0] - 0.3, py0 + c[1] - 0.5, SOLO, px0 + c[0] + 0.3, py0 + c[1] + 0.5, SOLO + 1.7, 1, 47); });
  po.caixa(px0 + 18, py0 - 2, SOLO, px0 + 27, py0 + 12, SOLO + 3.6, 1 / 3, 47);
  malha(po, std({ color: hex('#f1f1ee'), roughness: 0.6 })); malha(pv, std({ color: hex('#f0c116'), roughness: 0.5 }));   /* cobertura amarela, sem marca */ malha(pb, std({ color: hex('#d9dadc'), roughness: 0.5, metalness: 0.3 }));
  /* luzes da rua (só acendem à noite) */
  var post = new Malha(), lz = new Malha();
  for (i = -6; i <= 6; i++) [18.2, 31.8].forEach(function (xx, j) { var yy = i * 22 + j * 11; post.caixa(xx - 0.07, yy - 0.07, SOLO, xx + 0.07, yy + 0.07, SOLO + 7, 1, 15); post.caixa(xx + (j ? -1.6 : 0), yy - 0.06, SOLO + 6.9, xx + (j ? 0 : 1.6), yy + 0.06, SOLO + 7, 1, 63); lz.caixa(xx + (j ? -1.7 : 1.2), yy - 0.14, SOLO + 6.82, xx + (j ? -1.2 : 1.7), yy + 0.14, SOLO + 6.9, 1, 63); });
  [[px0 + 4, py0 + 3], [px0 + 12, py0 + 3], [px0 + 4, py0 + 8], [px0 + 12, py0 + 8]].forEach(function (c) { lz.caixa(c[0] - 0.6, c[1] - 0.6, SOLO + 5.16, c[0] + 0.6, c[1] + 0.6, SOLO + 5.2, 1, 16); });
  malha(post, std({ color: hex('#55585c'), roughness: 0.6, metalness: 0.5 }));
  var mLuz = new T3.MeshBasicMaterial({ color: 0x000000, fog: false }), ml = malha(lz, mLuz); mats.push(mLuz);
  G.traverse(function (o) { if (o.isMesh) o.updateMatrix(); });
  return {
    grupo: G, predio: nosso, detalhe: function (sim) { arv.visible = !!sim; arvLeve.visible = !sim; },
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
    if (E.entorno) E.entorno.detalhe(g > 0);                              // no degrau de emergência as copas ficam simplificadas (as mesmas árvores, um gomo só)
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
      if (n >= N_LAMP || !(E.noite || l.sempre) || !(l.pot > 0)) return;
      var fora = l.tipo !== 'plafon', z0 = l.andar * ALT.andar;
      UNI.uPlPos.value[n].set(l.x, l.z, -l.y, l.alc);
      UNI.uPlCor.value[n].set(l.cor[0] * l.pot, l.cor[1] * l.pot, l.cor[2] * l.pot, l.k);
      UNI.uPlAlt.value[n].set(z0 - (l.andar ? 0.16 : 0.5), z0 + (fora ? 4.5 : ALT.andar - 0.075), l.alc);
      n++;
    });
    UNI.uPlN.value = n;
  }
  E.lampadas = function () { lampadas(); E.sujo = true; };              // a decoração apagou ou trocou a cor de uma luz (fita de LED)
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
  /* sofás: grupo à parte, para trocar de modelo sem refazer a casa */
  E.definirSofas = function (g) {
    if (E.sofas) { cena.remove(E.sofas); E.sofas.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); }
    E.sofas = g || null; if (g) cena.add(g);
    E.sombraSuja = true; E.sujo = true;
  };
  /* grupos avulsos da etapa 2: o móvel selecionado (desenhado à parte enquanto é arrastado) e as marcas de seleção */
  E.extras = {};
  E.definirExtra = function (nome, g) {
    var a = E.extras[nome]; if (a) { cena.remove(a); a.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); }
    E.extras[nome] = g || null; if (g) cena.add(g);
    E.sombraSuja = true; E.sujo = true;
  };
  E.retirarCasa = function () {
    E.definirSofas(null); Object.keys(E.extras).forEach(function (k) { E.definirExtra(k, null); });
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
    /* quadro caro: deixa a página respirar antes do próximo. Refinando parado, a folga é do tamanho do próprio quadro (até 0,4 s):
       há aparelhos em que mostrar o quadro segura a página o tempo todo dele, e sem folga os toques esperavam vários quadros seguidos */
    proximo = agora + (E.custo > 45 ? (E.amostra > 0 && !E.sujo ? Math.min(E.custo * 1.2, 400) : Math.min(E.custo * 0.25, 60)) : 0);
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
    if (E.expEmis !== E.exposicao) { E.expEmis = E.exposicao; compensarEmissivos(E.exposicao); }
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
    var todos = cena.children, lista = [], j, mats = [aoMat, blurMat, compMat, claroMat, desceMat, sobeMat, finalMat, accMat, blitMat], mini = mk({ type: hdr }), n, vistos = [], c;   // mesmo formato do alvo da cena: num aparelho sem placa, o 1º quadro de verdade não precisa preparar tudo de novo de uma vez
    ambiente(E.noite); yield* esperarPlaca();
    if (E.casa) E.casa.grupo.children.forEach(function (m) { lista.push(m); });
    if (E.sofas) E.sofas.children.forEach(function (m) { lista.push(m); });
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
    if (!E.forcar && E.grau !== 0) { aplicarGrau(0); yield* esperarPlaca(); }   // o 1º quadro inteiro sai no degrau mais leve (sem suavização nem reflexo): num aparelho sem placa ele custava mais de 1 s de uma vez
    /* os passes de tela cheia, cada um no alvo de verdade dele (formato e profundidade diferentes do alvo de aquecimento), um por fatia */
    var aquec = [[finalMat, null], [finalMat, ldrRT], [accMat, accB], [blitMat, null], [compMat, corRT], [aoMat, aoRT], [blurMat, aoRT2]];
    for (j = 0; j < aquec.length; j++) { try { passe(aquec[j][0], aquec[j][1]); } catch (e) { /* prepara no primeiro uso */ } yield* esperarPlaca(); }
    /* a sombra do sol, uma vez, numa fatia só dela: a câmera olha para longe de tudo, então só o mapa de sombra é desenhado */
    var camFora = new T3.PerspectiveCamera(20, 1, 0.1, 2); camFora.position.set(0, -9000, 0); camFora.lookAt(0, -9999, 0); camFora.layers.enable(1); camFora.updateMatrixWorld();
    renderer.shadowMap.needsUpdate = true; E.sombraSuja = false; tremido = false;
    var tS0 = agoraMs(); try { renderer.setRenderTarget(mini); renderer.render(cena, camFora); } catch (e) { renderer.shadowMap.needsUpdate = true; }
    var tS1 = agoraMs(); yield* esperarPlaca(); if (prog) prog(1); E.calibre = 'sombra:' + Math.round(tS1 - tS0) + '+' + Math.round(agoraMs() - tS1) + ' ';
    var tM0 = agoraMs(); try { renderer.setRenderTarget(mini); renderer.render(cena, camera); } catch (e) { /* ok */ }
    var tM1 = agoraMs(); yield* esperarPlaca(); E.calibre += 'cenaMini:' + Math.round(tM1 - tM0) + '+' + Math.round(agoraMs() - tM1) + ' ';
    renderer.setRenderTarget(null); mini.dispose();
    var tQ0 = agoraMs(); renderizar(0, false, false, false); var tQ1 = agoraMs(); yield* esperarPlaca(); E.calibre += 'quadro1:' + Math.round(tQ1 - tQ0) + '+' + Math.round(agoraMs() - tQ1) + ' ';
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
  /* se um móvel apareceu em cima da pessoa (troca de sofá), leva-a para o ponto livre mais próximo */
  P.desencalhar = function () {
    if (!P.casa || P.escada || livreEm(P.andar, P.x, P.y)) return;
    var r, a, x, y;
    for (r = 0.15; r < 3; r += 0.15) for (a = 0; a < 6.28; a += 0.5) { x = P.x + Math.cos(a) * r; y = P.y + Math.sin(a) * r; if (livreEm(P.andar, x, y) && !cruza(P.x, P.y, x, y, P.casa.colisaoBase[P.andar])) { P.colocar(P.andar, x, y, P.yaw, P.pitch); return; } }
    P.inicio(P.andar);
  };
  /* até onde se chega andando neste andar a partir de (x, y)? malha de 10 cm, corpo de 20 cm. Devolve as regiões alcançadas e um teste de ponto */
  P.alcance = function (andar, x, y) {
    var A = P.casa.an[andar], S = P.casa.colisao[andar], c = A.caixa, e = 0.1, W = Math.ceil((c.x1 - c.x0) / e) + 2, H = Math.ceil((c.y1 - c.y0) / e) + 2, livre = new Int8Array(W * H), visto = new Uint8Array(W * H), fila, k, i, j, q, s, d, regs = {}, n = 0;
    var vaos = A.vaos.filter(function (v) { return v.passa; });
    function noVao(px, py) { for (var j2 = 0, v, sv, dv; j2 < vaos.length; j2++) { v = vaos[j2]; sv = (px - v.a[0]) * v.tx + (py - v.a[1]) * v.ty; dv = (px - v.a[0]) * v.nx + (py - v.a[1]) * v.ny; if (sv >= v.q0 && sv <= v.q1 && dv >= v.d0 - 0.06 && dv <= v.d1 + 0.06) return true; } return false; }
    function cel(px, py) { return Math.round((py - c.y0) / e) * W + Math.round((px - c.x0) / e); }
    function ok(k2) {
      if (livre[k2]) return livre[k2] > 0;
      var px = c.x0 + (k2 % W) * e, py = c.y0 + Math.floor(k2 / W) * e, v = 1;
      if (!A.regiaoEm(px, py) && !noVao(px, py)) v = -1; else for (q = 0; q < S.length; q++) { s = S[q]; if (distSeg(px, py, s[0], s[1], s[2], s[3]) < RAIO + 0.005) { v = -1; break; } }
      livre[k2] = v; return v > 0;
    }
    k = cel(x, y); fila = ok(k) ? [k] : []; if (fila.length) visto[k] = 1;
    while (fila.length) {
      k = fila.pop(); n++; i = k % W; j = Math.floor(k / W); d = A.regiaoEm(c.x0 + i * e, c.y0 + j * e); if (d) regs[d.id] = (regs[d.id] || 0) + 1;
      [k - 1, k + 1, k - W, k + W].forEach(function (v) { if (v >= 0 && v < W * H && !visto[v] && ok(v)) { visto[v] = 1; fila.push(v); } });
    }
    return { regioes: regs, celulas: n, chega: function (px, py) { var kk = cel(px, py), dd, o; for (dd = 0; dd < 4; dd++) for (o = 0; o < 9; o++) { var v = kk + ((o % 3) - 1) * dd + (Math.floor(o / 3) - 1) * dd * W; if (v >= 0 && v < W * H && visto[v]) return true; } return false; } };
  };
  P.colocar = function (andar, x, y, yaw, pitch) { P.destino = null;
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
      if (P.destino) {                                                 // toque duplo no chão: vai até lá com a mesma colisão de quem anda; qualquer comando da pessoa cancela
        var dq = P.destino, ddx = dq.x - P.x, ddy = dq.y - P.y, dd = hyp(ddx, ddy), px0 = P.x, py0 = P.y;
        if (n > 0.3 || P.escada || dd < 0.12 || dq.parado > 0.5) P.destino = null;
        else { ax = ddx / dd * Math.min(1.95, 0.6 + dd * 2.2); ay = ddy / dd * Math.min(1.95, 0.6 + dd * 2.2); P.vx += (ax - P.vx) * k; P.vy += (ay - P.vy) * k; mover(P.vx * dt, P.vy * dt); dq.parado = hyp(P.x - px0, P.y - py0) < 0.0015 * Math.max(dt * 60, 0.2) ? dq.parado + dt : 0; ax = ay = null; }
      }
      if (ax === null) { /* já andou */ } else {
      P.vx += (ax - P.vx) * k; P.vy += (ay - P.vy) * k;
      if (Math.abs(P.vx) + Math.abs(P.vy) > 0.004) mover(P.vx * dt, P.vy * dt); else P.vx = P.vy = 0;
      }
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
  '.p3d-folha{position:absolute;left:max(8px,env(safe-area-inset-left,0px));right:max(8px,env(safe-area-inset-right,0px));bottom:calc(8px + env(safe-area-inset-bottom,0px));max-height:min(50%,410px);overflow:auto;padding:10px 12px 12px;display:flex;flex-direction:column;gap:8px;background:var(--pl-papel,#fbfcfd);color:var(--pl-tinta,#131b26);border:1px solid var(--pl-linha,#d5dbe1);border-radius:12px;box-shadow:var(--pl-ui-sombra-3,0 12px 32px rgba(0,0,0,.3));touch-action:pan-y}',
  '.p3d-folha .p3d-cab{margin-bottom:0}.p3d-tit{display:flex;flex-direction:column;gap:1px;min-width:0}.p3d-tit span{font-size:12.5px;color:var(--pl-apagado,#515d6b)}',
  '.p3d-x{min-width:44px!important;width:44px;padding:0;justify-content:center;flex:none}.p3d-folha .p3d-cab{gap:6px}.p3d-folha .p3d-tit{flex:1 1 auto}',
  '.p3d-seg,.p3d-acoes,.p3d-rod{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.p3d-seg .p3d-item,.p3d-acoes .p3d-item{flex:1 1 0;text-align:center;white-space:nowrap}',
  '.p3d-cats{display:flex;gap:6px;overflow-x:auto;touch-action:pan-x;padding-bottom:2px;flex:none}.p3d-cats .p3d-item{flex:none;white-space:nowrap}',
  '.p3d-folha .p3d-cab,.p3d-folha .p3d-seg,.p3d-folha .p3d-acoes,.p3d-folha .p3d-rod{flex:none}.p3d-folha .p3d-grade{flex:1 1 auto;min-height:96px;overflow-y:auto;touch-action:pan-y;padding:1px}',
  '.p3d-item[aria-pressed="true"],.p3d-bt[aria-pressed="true"]{border-color:var(--pl-sel,#d4460c);box-shadow:inset 0 0 0 2px var(--pl-sel,#d4460c);font-weight:700}',
  '.p3d-item[disabled]{opacity:.45;cursor:default}',
  '.p3d-cores{display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:6px;flex:none}',
  '.p3d-cor{min-width:44px;height:44px;padding:0;border-radius:8px;border:1px solid rgba(0,0,0,.4);cursor:pointer}',
  '.p3d-cor[aria-pressed="true"]{outline:3px solid var(--pl-sel,#d4460c);outline-offset:1px}',
  '.p3d-nomecor{font-weight:600}.p3d-txt{margin:0;font-size:13.5px}',
  '.p3d-folha .p3d-corpeca{display:flex;gap:6px;overflow-x:auto;touch-action:pan-x;grid-template-rows:none}.p3d-corpeca .p3d-cor{flex:0 0 44px}',
  '.p3d-rotulo{position:absolute;transform:translate(-50%,-100%);padding:4px 9px;font-size:12.5px;font-weight:600;white-space:nowrap;pointer-events:none}',
  '.p3d-regua{display:flex;align-items:center;gap:8px;flex:none}.p3d-regua input{flex:1 1 auto;min-width:0;height:44px;margin:0;accent-color:var(--pl-sel,#d4460c);touch-action:none;cursor:pointer}.p3d-regua b{min-width:3.4em;text-align:right;font-family:var(--pl-fonte-num,ui-monospace,Menlo,Consolas,monospace)}',
  '.p3d-acoes .p3d-seta{flex:0 0 44px;min-width:44px;padding:0;font-size:19px;line-height:1}',
  '.p3d-peca{display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px 4px;min-height:92px;text-align:center;font-size:12px;line-height:1.15;font-weight:500}.p3d-peca img{width:60px;height:60px;flex:none;border-radius:6px;background:var(--pl-papel-2,#edf1f4)}.p3d-folha .p3d-grade{grid-template-columns:repeat(auto-fill,minmax(84px,1fr))}',
  '.p3d-com-folha .p3d-manche{bottom:calc(var(--p3d-folha,0px) + 14px + env(safe-area-inset-bottom,0px))}',
  '.p3d-com-folha .p3d-dica{bottom:calc(var(--p3d-folha,0px) + 150px + env(safe-area-inset-bottom,0px))}',
  '.p3d [hidden]{display:none!important}',
  '@media (min-width:760px){.p3d-lista{left:auto;width:380px;top:max(10px,env(safe-area-inset-top,0px));bottom:auto;right:max(132px,env(safe-area-inset-right,0px))}.p3d-manche{opacity:.75}.p3d-folha{left:auto;width:430px;right:max(12px,env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px))}.p3d-com-folha .p3d-manche{bottom:calc(22px + env(safe-area-inset-bottom,0px))}}',
  /* tela estreita: os botões viram só ícones, em duas colunas debaixo do mapa (o nome continua no rótulo de acessibilidade) */
  '@media (max-width:520px){.p3d-bt{min-width:0;padding:0 11px 0 9px;gap:7px}.p3d-mapa{width:96px;height:96px}.p3d-manche{width:116px;height:116px}.p3d-lado{width:96px;flex-direction:row;flex-wrap:wrap;justify-content:flex-end;gap:8px}.p3d-lado .p3d-bt{width:44px;min-width:44px;padding:0;justify-content:center;position:relative}.p3d-lado .p3d-bt span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}}',
  /* celular: as folhas ficam baixas (a paleta em duas fileiras que rolam de lado, o catálogo em duas linhas que rolam), para sobrar tela para tocar nas paredes e nos móveis */
  '@media (max-width:520px),(max-height:700px){.p3d-cores{grid-template-columns:none;grid-auto-flow:column;grid-template-rows:repeat(2,44px);grid-auto-columns:44px;overflow-x:auto;touch-action:pan-x;padding-bottom:2px}.p3d-folha .p3d-grade{display:flex;gap:6px;overflow-x:auto;overflow-y:hidden;touch-action:pan-x;min-height:100px;flex:none;padding-bottom:2px}.p3d-folha .p3d-grade .p3d-item{flex:0 0 132px}.p3d-folha .p3d-grade .p3d-peca{flex:0 0 86px}.p3d-folha{max-height:min(53%,344px)}.p3d-tit span{font-size:12px}}',
  /* celular deitado (janela baixa): botões só com ícone em duas colunas finas à direita, mapa menor, manche menor, dica embaixo no meio, e a folha vira um painel de lado */
  '@media (max-height:520px){.p3d-lado{width:92px;max-width:none;flex-direction:row;flex-wrap:wrap;justify-content:flex-end;gap:4px;top:max(8px,env(safe-area-inset-top,0px))}.p3d-mapa{width:72px;height:72px}.p3d-lado .p3d-bt{width:44px;min-width:44px;padding:0;justify-content:center;position:relative}.p3d-lado .p3d-bt span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.p3d-manche,.p3d-com-folha .p3d-manche{width:104px;height:104px;bottom:calc(12px + env(safe-area-inset-bottom,0px))}.p3d-dica,.p3d-com-folha .p3d-dica{left:calc(50% + 12px);bottom:calc(10px + env(safe-area-inset-bottom,0px));max-width:min(42%,330px);font-size:12.5px;padding:6px 10px}.p3d-folha{left:auto;right:calc(104px + max(12px,env(safe-area-inset-right,0px)));top:max(8px,env(safe-area-inset-top,0px));bottom:calc(8px + env(safe-area-inset-bottom,0px));width:min(48%,330px);max-height:none}.p3d-topo{padding:5px 9px}.p3d-folha .p3d-grade{display:grid;overflow-x:hidden;overflow-y:auto;touch-action:pan-y;max-height:none;min-height:52px;flex:1 1 auto}}',
  /* tela cheia (quem liga é o app, por Planta.tresd.foco): só a imagem, o controle de andar e a tela de espera; o canto de cima à direita fica livre para o botão do app */
  '@media (max-height:520px){.p3d-com-folha .p3d-dica{left:max(8px,env(safe-area-inset-left,0px));top:calc(64px + env(safe-area-inset-top,0px));bottom:auto;transform:none;text-align:left;max-width:calc(100% - 136px - min(48%,330px))}}',   // deitado com folha aberta: o aviso vai para o lado livre, não cobre a folha
  '.p3d-foco .p3d-topo,.p3d-foco .p3d-lado,.p3d-foco .p3d-dica,.p3d-foco .p3d-lista,.p3d-foco .p3d-folha,.p3d-foco .p3d-refino,.p3d-foco .p3d-rotulo{display:none!important}',
  '.p3d-foco .p3d-espera{padding-top:max(76px,calc(env(safe-area-inset-top,0px) + 70px))}'
].join('\n');
var ICO = {
  subir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4v-4h4v-4h4V8h4"/><path d="M5 10l4-4m0 0v3.5M9 6H5.5"/></svg>',
  descer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h4v4h4v4h4v4h4"/><path d="M15 5l4 4m0 0h-3.5M19 9V5.5"/></svg>',
  lista: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 5h7v6H4zM13 5h7v9h-7zM4 13h7v6H4zM13 16h7v3h-7z"/></svg>',
  noite: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  dia: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>',
  nivel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 19v-4M10 19V11M15 19V8M20 19V4"/></svg>',
  sofa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3z"/><path d="M6 17v2M18 17v2"/></svg>',
  pintar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3.5" width="14" height="6" rx="1.5"/><path d="M17 6.5h3.5V12H12v3.5"/><rect x="10.5" y="15.5" width="3" height="5.5" rx="1"/></svg>',
  fechar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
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
  var bDia = botao('p3d-dia', 'noite', 'Noite', function () { acao('dia'); }), bPintar = botao('p3d-pintar', 'pintar', 'Pintar', function () { acao('modo', 'pintar'); }), bMoveis = botao('p3d-moveis', 'sofa', 'Móveis', function () { acao('modo', 'moveis'); });
  var bNivel = botao('p3d-qualidade', 'nivel', 'Qualidade', function () { acao('nivel'); });
  bLista.setAttribute('aria-label', 'Cômodos: ir direto para um cômodo'); [[bSubir, 'Subir ou descer pela escada'], [bLista, 'Cômodos'], [bDia, 'Dia ou noite'], [bPintar, 'Pintar paredes'], [bMoveis, 'Móveis'], [bNivel, 'Qualidade da imagem']].forEach(function (q) { q[0].title = q[1]; }); bPintar.setAttribute('aria-label', 'Pintar paredes'); bMoveis.setAttribute('aria-label', 'Móveis: pôr, mudar de lugar e tirar'); bPintar.setAttribute('aria-pressed', 'false'); bMoveis.setAttribute('aria-pressed', 'false');
  var folha = el('div', 'p3d-folha', raiz); folha.id = 'p3d-folha'; folha.hidden = true; folha.setAttribute('role', 'dialog');
  var manche = el('div', 'p3d-manche', raiz), pino = el('div', 'p3d-pino', manche); manche.id = 'p3d-manche'; manche.setAttribute('role', 'application'); manche.setAttribute('aria-label', 'Controle de andar: arraste para andar');
  var dica = el('div', 'p3d-dica p3d-chip', raiz); dica.textContent = 'Arraste a tela para olhar · use o controle redondo para andar'; dica.hidden = true;
  var refino = el('div', 'p3d-refino', raiz);
  var lista = el('div', 'p3d-lista', raiz); lista.id = 'p3d-lista'; lista.hidden = true; lista.setAttribute('role', 'dialog'); lista.setAttribute('aria-label', 'Ir para um cômodo');
  var espera = el('div', 'p3d-espera', raiz), eTit = el('b', '', espera), eTxt = el('span', '', espera), eBarra = el('div', 'p3d-barra', espera), eFill = el('i', '', eBarra), eBt = el('button', 'p3d-bt', espera, '<span></span>'); eBt.type = 'button'; eBt.hidden = true; eBt.style.minWidth = '0';
  var ui = { raiz: raiz, tela: tela, entrada: null, casa: null, P: null };
  [lado, manche, lista].forEach(function (e) { e.hidden = true; });

  /* ---- folha de baixo dos modos Pintar e Móveis (etapa 2) ---- */
  function medirFolha() { raiz.style.setProperty('--p3d-folha', folha.hidden ? '0px' : (folha.offsetHeight + 8) + 'px'); if (folha.hidden) raiz.classList.remove('p3d-com-folha'); else raiz.classList.add('p3d-com-folha'); }
  function cabFolha(titulo, sub, hist) {                                // hist: [há o que desfazer, há o que refazer] → botões ↶ ↷ ao lado do X
    folha.textContent = ''; folha.setAttribute('aria-label', titulo);
    var cab = el('div', 'p3d-cab', folha), t = el('div', 'p3d-tit', cab), fe;
    el('b', '', t).textContent = titulo; if (sub) el('span', '', t).textContent = sub;
    if (hist) [['p3d-desfazer', '↶', 'Desfazer a última mudança da decoração', 'deco-desfazer', hist[0]], ['p3d-refazer', '↷', 'Refazer', 'deco-refazer', hist[1]]].forEach(function (q) {
      var b = el('button', 'p3d-bt p3d-x', cab); b.type = 'button'; b.id = q[0]; b.textContent = q[1]; b.style.fontSize = '20px'; b.setAttribute('aria-label', q[2]); b.title = q[2]; b.disabled = !q[4];
      b.addEventListener('click', function (e) { e.stopPropagation(); acao(q[3]); });
    });
    fe = el('button', 'p3d-bt p3d-x', cab, ICO.fechar); fe.type = 'button'; fe.id = 'p3d-folha-fechar'; fe.setAttribute('aria-label', 'Fechar'); fe.addEventListener('click', function () { acao('modo', null); });
  }
  function item(pai, id, txt, fn) { var b = el('button', 'p3d-item', pai); b.type = 'button'; if (id) b.id = id; b.textContent = txt; b.addEventListener('click', function (e) { e.stopPropagation(); fn(); }); return b; }
  ui.modo = function (m) { bPintar.setAttribute('aria-pressed', m === 'pintar' ? 'true' : 'false'); bMoveis.setAttribute('aria-pressed', m === 'moveis' ? 'true' : 'false'); if (!m) { folha.hidden = true; medirFolha(); } else abrirLista(false); };
  ui.folhaPintar = function (d, hist) {                                // d: null (falta escolher a parede) | { nome, fora, todo, cor }; hist: [há o que desfazer, há o que refazer]
    var seg, g, rod, b;
    folha.hidden = false; cabFolha('Pintar', d ? d.nome : 'Escolha uma parede', hist || [false, false]);
    if (!d) { el('p', 'p3d-txt', folha).textContent = 'Toque numa parede para escolher a cor dela. Azulejo, piso e teto não são pintados.'; medirFolha(); return; }
    seg = el('div', 'p3d-seg', folha);
    b = item(seg, 'p3d-so-parede', 'Só esta parede', function () { acao('pintar-alvo', false); }); b.setAttribute('aria-pressed', d.todo ? 'false' : 'true');
    b = item(seg, 'p3d-comodo-todo', d.fora ? 'A fachada toda' : 'O cômodo todo', function () { acao('pintar-alvo', true); }); b.setAttribute('aria-pressed', d.todo ? 'true' : 'false');
    g = el('div', 'p3d-cores', folha);
    PALETA.forEach(function (c) {
      var bc = el('button', 'p3d-cor', g); bc.type = 'button'; bc.style.background = c[2]; bc.setAttribute('data-cor', c[0]); bc.setAttribute('aria-label', c[1]); bc.title = c[1]; bc.setAttribute('aria-pressed', d.cor === c[0] ? 'true' : 'false');
      bc.addEventListener('click', function (e) { e.stopPropagation(); acao('pintar-cor', c[0]); });
    });
    rod = el('div', 'p3d-rod', folha); item(rod, 'p3d-cor-original', 'Voltar à cor original', function () { acao('pintar-cor', ''); });
    el('span', 'p3d-nomecor', rod).textContent = d.cor && COR[d.cor] ? COR[d.cor][1] : 'Cor original';
    medirFolha();
  };
  ui.folhaMoveis = function (d) {                                      // d: { cat, sofa, originais, sel: null | { nome, modelo } }
    var r, cs, g, b;
    folha.hidden = false;
    if (d.sel && d.sel.levar) {                                        // "Levar para…": os outros cômodos do andar
      cabFolha(d.sel.nome, 'Levar para qual cômodo?'); g = el('div', 'p3d-grade', folha);
      d.sel.levar.forEach(function (c) { item(g, '', c[1], function () { acao('movel-levar', c[0]); }).setAttribute('data-levar', c[0]); });
      item(el('div', 'p3d-rod', folha), 'p3d-levar-voltar', 'Voltar', function () { acao('movel-levar'); });
      medirFolha(); return;
    }
    if (d.sel) {
      cabFolha(d.sel.nome, d.sel.tipo === 'parede' ? 'Arraste ao longo da parede; as setas sobem e descem' : d.sel.tipo === 'teto' ? 'Arraste para mudar de lugar no teto' : 'Arraste pelo chão para mudar de lugar', d.desfaz);
      var tp = d.sel.tipo, par = tp === 'parede';
      r = el('div', 'p3d-acoes', folha);
      if (!par) {
        b = item(r, 'p3d-girar-e', '↺', function () { acao('movel-girar', 15); }); b.className += ' p3d-seta'; b.setAttribute('aria-label', 'Girar 15 graus para a esquerda'); b.title = 'Girar 15°';
        b = item(r, 'p3d-girar', '↻', function () { acao('movel-girar', -15); }); b.className += ' p3d-seta'; b.setAttribute('aria-label', 'Girar 15 graus para a direita'); b.title = 'Girar 15°';
      }
      item(r, 'p3d-duplicar', 'Duplicar', function () { acao('movel-duplicar'); });
      item(r, 'p3d-remover', 'Remover', function () { acao('movel-remover'); }); item(r, 'p3d-pronto', 'Pronto', function () { acao('movel-soltar'); });
      if (!par) {
        r = el('div', 'p3d-regua', folha); el('span', '', r).textContent = 'Giro';
        var rg = el('input', '', r), val = el('b', '', r); rg.type = 'range'; rg.id = 'p3d-giro'; rg.min = '-180'; rg.max = '180'; rg.step = '5'; rg.value = String(d.sel.giro); rg.setAttribute('aria-label', 'Giro do móvel, de menos 180 a 180 graus'); val.textContent = d.sel.giro + '°';
        rg.addEventListener('input', function () { val.textContent = rg.value + '°'; acao('movel-giro', +rg.value); });
        rg.addEventListener('change', function () { acao('movel-giro-fim'); });
        ['pointerdown', 'pointermove', 'pointerup'].forEach(function (n) { rg.addEventListener(n, function (e) { e.stopPropagation(); }); });
      }
      r = el('div', 'p3d-acoes', folha);
      [['p3d-seta-e', '←', 'Esquerda', [-1, 0]], ['p3d-seta-f', '↑', par ? 'Subir' : 'Afastar', [0, 1]], ['p3d-seta-t', '↓', par ? 'Descer' : 'Aproximar', [0, -1]], ['p3d-seta-d', '→', 'Direita', [1, 0]]].forEach(function (q) {
        b = el('button', 'p3d-item p3d-seta', r); b.type = 'button'; b.id = q[0]; b.textContent = q[1]; b.setAttribute('aria-label', q[2] + ' 1 centímetro'); b.title = q[2] + ' (1 cm)';
        segurar(b, function () { acao('movel-empurra', q[3]); }, function () { acao('movel-empurra-fim'); });
      });
      if (tp === 'chao') item(r, 'p3d-levar', 'Levar para…', function () { acao('movel-levar'); }); if (d.sel.modelo) item(r, 'p3d-modelo', 'Modelo: ' + d.sel.modelo.toLowerCase(), function () { acao('movel-modelo'); });
      if (d.sel.cores) {                                               // amostras de cor da peça (tecido, madeira, laca ou neon)
        r = el('div', 'p3d-cores p3d-corpeca', folha);
        d.sel.cores.forEach(function (c) { var bc = el('button', 'p3d-cor', r); bc.type = 'button'; bc.style.background = c[2]; bc.setAttribute('data-corpeca', c[0]); bc.setAttribute('aria-label', 'Cor: ' + c[1]); bc.title = c[1]; bc.setAttribute('aria-pressed', d.sel.cor === c[0] ? 'true' : 'false'); bc.addEventListener('click', function (e) { e.stopPropagation(); acao('movel-cor', c[0]); }); });
      }
      medirFolha(); return;
    }
    cabFolha('Móveis', 'Toque numa peça para pôr aqui, ou num móvel da casa para mexer nele', d.desfaz);
    cs = el('div', 'p3d-cats', folha); g = el('div', 'p3d-grade', folha);
    CATEGORIAS.forEach(function (c) {
      b = item(cs, '', c[1], function () { acao('movel-cat', c[0]); }); b.setAttribute('data-cat', c[0]); b.setAttribute('aria-pressed', c[0] === d.cat ? 'true' : 'false');
      if (c[0] === d.cat) c[2].forEach(function (k) {
        var bp = item(g, '', '', function () { acao('movel-por', k); }), im = el('img', '', bp); bp.className += ' p3d-peca'; bp.setAttribute('data-peca', k); im.alt = ''; im.width = 60; im.height = 60;
        if (d.minis && d.minis[k]) im.src = d.minis[k]; else im.style.visibility = 'hidden';
        el('span', '', bp).textContent = PECAS[k].nome;
      });
    });
    r = el('div', 'p3d-rod', folha);
    item(r, 'p3d-sofas', d.sofa ? 'Sofás: ' + NOME_SOFA[d.sofa].toLowerCase() : 'Sem sofá', function () { acao('sofa'); }).setAttribute('aria-label', 'Modelo de todos os sofás: ' + NOME_SOFA[d.sofa] + '. Toque para trocar');
    b = item(r, 'p3d-moveis-originais', 'Móveis originais', function () { acao('movel-originais'); }); b.disabled = !!d.originais; b.setAttribute('aria-label', 'Voltar aos móveis originais'); b.title = 'Desfaz a arrumação e volta aos móveis originais';
    medirFolha();
  };
  ui.foco = function (sim) { if (sim) { raiz.classList.add('p3d-foco'); abrirLista(false); } else raiz.classList.remove('p3d-foco'); medirFolha(); };
  var rotulo = el('div', 'p3d-rotulo p3d-chip', raiz); rotulo.hidden = true;
  ui.rotulo = function (t, x, y) {
    if (!t) { rotulo.hidden = true; return; }
    var Lr = lado.getBoundingClientRect(), Rr = raiz.getBoundingClientRect();
    if (!lado.hidden && Lr.width > 0 && x > Lr.left - Rr.left - 74 && y < Lr.bottom - Rr.top + 34) x = Lr.left - Rr.left - 74;   // não cai em cima da coluna de botões
    rotulo.textContent = t; rotulo.hidden = false; rotulo.style.left = clamp(x, 60, Math.max(60, raiz.clientWidth - 60)).toFixed(0) + 'px'; rotulo.style.top = clamp(y, 40, Math.max(40, raiz.clientHeight - 20)).toFixed(0) + 'px'; };
  function segurar(b, fn, fim) {                                        // botão que repete enquanto fica apertado (setas de 1 cm)
    var t = 0, iv = 0;
    function para() { if (t || iv) { clearTimeout(t); clearInterval(iv); t = iv = 0; if (fim) fim(); } }
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); para(); fn(); t = setTimeout(function () { iv = setInterval(fn, 80); }, 380); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { b.addEventListener(n, para); });
    b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); if (fim) fim(); } });
  }
  ui.miniatura = function (k, url) { var im = folha.querySelector('[data-peca="' + k + '"] img'); if (im) { im.src = url; im.style.visibility = ''; } };
  var tAviso = 0;
  ui.aviso = function (texto) { dica.textContent = texto; dica.hidden = false; dica.style.opacity = '1'; clearTimeout(tAviso); tAviso = setTimeout(sumirDica, 3200); };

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
  /* nos modos Pintar e Móveis: toque curto (sem arrastar) escolhe parede ou móvel; arrastar continua sendo olhar, a não ser que comece em cima do móvel selecionado */
  var toques = {}, pegou = null, tLongo = 0, uTq = null;
  function ndc(e) { var r = tela.getBoundingClientRect(); return [(e.clientX - r.left) / Math.max(r.width, 1) * 2 - 1, -((e.clientY - r.top) / Math.max(r.height, 1) * 2 - 1)]; }
  tela.addEventListener('pointerdown', function (e) {
    var g = ui.gesto, p = ndc(e);
    toques[e.pointerId] = [e.clientX, e.clientY, Date.now()];
    try { tela.setPointerCapture(e.pointerId); } catch (x) { /* ok */ }
    if (pegou === null && g && g.pegar && g.pegar(p[0], p[1])) pegou = e.pointerId; else olhar[e.pointerId] = [e.clientX, e.clientY];
    clearTimeout(tLongo);
    if (pegou === null && g && g.longo) tLongo = setTimeout(function () {             // toque longo num móvel: pega para arrastar (com um tremidinho, onde houver)
      var tq = toques[e.pointerId]; if (!tq || tq[3] || pegou !== null) return;
      if (g.longo(p[0], p[1])) { pegou = e.pointerId; delete olhar[e.pointerId]; tq[4] = true; try { if (navigator.vibrate) navigator.vibrate(12); } catch (x3) { /* sem vibração */ } }
    }, 240);
    if (!lista.hidden) abrirLista(false); sumirDica(); if (e.pointerType === 'mouse') { try { tela.focus({ preventScroll: true }); } catch (x2) { /* ok */ } } e.preventDefault();
  });
  tela.addEventListener('pointermove', function (e) {
    var tq0 = toques[e.pointerId]; if (tq0 && !tq0[3] && hyp(e.clientX - tq0[0], e.clientY - tq0[1]) > 8) { tq0[3] = true; clearTimeout(tLongo); }   // mexeu antes dos 240 ms: é olhar em volta
    if (e.pointerId === pegou) { var q = ndc(e); if (ui.gesto) ui.gesto.arrastar(q[0], q[1]); e.preventDefault(); return; }
    var o = olhar[e.pointerId]; if (!o || !ui.entrada) return;
    var k = e.pointerType === 'mouse' ? 0.0042 : 0.0052; ui.entrada.olharX += (e.clientX - o[0]) * k; ui.entrada.olharY += (e.clientY - o[1]) * k; o[0] = e.clientX; o[1] = e.clientY; e.preventDefault();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) {
    tela.addEventListener(t, function (e) {
      var tq = toques[e.pointerId], g = ui.gesto, p;
      delete olhar[e.pointerId]; delete toques[e.pointerId];
      if (e.pointerId === pegou) { pegou = null; if (g) g.soltar(); }
      clearTimeout(tLongo);
      if (t === 'pointerup' && tq && !tq[4] && g && g.toque && hyp(e.clientX - tq[0], e.clientY - tq[1]) < 9 && Date.now() - tq[2] < 700) {
        p = ndc(e);
        if (uTq && !uTq[3] && !(g.ocupado && g.ocupado()) && Date.now() - uTq[2] < 400 && hyp(e.clientX - uTq[0], e.clientY - uTq[1]) < 34 && g.duplo) { uTq = null; g.duplo(p[0], p[1]); }   // toque duplo no chão: andar até lá
        else { uTq = [e.clientX, e.clientY, Date.now(), !!(g.ocupado && g.ocupado())]; g.toque(p[0], p[1]); }   // se o 1º toque foi em modo Pintar ou com móvel selecionado, o par não vira "andar"
      }
    });
  });
  tela.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  raiz.addEventListener('wheel', function (e) { if ((lista.hidden || !lista.contains(e.target)) && (folha.hidden || !folha.contains(e.target))) e.preventDefault(); }, { passive: false });
  var MAPA_TECLA = { KeyW: 'f', ArrowUp: 'f', KeyS: 't', ArrowDown: 't', KeyA: 'e', KeyD: 'd', ArrowLeft: 'ge', ArrowRight: 'gd', ShiftLeft: 'c', ShiftRight: 'c' };
  function tecla(e, baixo) {
    var k = MAPA_TECLA[e.code], t = e.target, en = ui.entrada;
    if (!k || !en || !ligado || e.ctrlKey || e.metaKey || e.altKey) return;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return;
    if (t && t.tagName === 'BUTTON' && k !== 'c' && !raiz.contains(t)) return;
    en.teclas[k] = baixo; en.frente = (en.teclas.f ? 1 : 0) - (en.teclas.t ? 1 : 0); en.lado = (en.teclas.d ? 1 : 0) - (en.teclas.e ? 1 : 0); en.giro = (en.teclas.ge ? 1 : 0) - (en.teclas.gd ? 1 : 0); en.correr = !!en.teclas.c;
    if (k !== 'c') { e.preventDefault(); sumirDica(); }
  }
  function tBaixo(e) { if (e.code === 'Escape' && !lista.hidden) { abrirLista(false); return; } if (e.code === 'Escape' && !folha.hidden) { acao('modo', null); return; } tecla(e, true); }
  function tCima(e) { tecla(e, false); }
  function soltarTudo() { var en = ui.entrada; olhar = {}; toques = {}; if (pegou !== null) { pegou = null; if (ui.gesto) ui.gesto.soltar(); } mancheSolta(); if (en) { en.teclas = {}; en.frente = en.lado = en.giro = 0; en.correr = false; en.olharX = en.olharY = 0; } }
  ui.ligar = function (sim) {
    if (sim === ligado) return; ligado = sim;
    if (sim) { window.addEventListener('keydown', tBaixo); window.addEventListener('keyup', tCima); window.addEventListener('blur', soltarTudo); }
    else { window.removeEventListener('keydown', tBaixo); window.removeEventListener('keyup', tCima); window.removeEventListener('blur', soltarTudo); soltarTudo(); abrirLista(false); if (doc.pointerLockElement === tela && doc.exitPointerLock) doc.exitPointerLock(); }
  };
  ui.destruir = function () { ui.ligar(false); if (raiz.parentNode) raiz.parentNode.removeChild(raiz); };
  return ui;
}
/* =====================================================================================================
   8. DECORAÇÃO (etapa 2): cores de parede e móveis soltos. Tudo o que a pessoa muda vive em S3.deco, um JSON pequeno:
     { v: 1, sofa: 0..3,
       cores: [ { a: id do andar ('*' = todos), r: id do cômodo ('#fora' = fachada), t: 1, c: cor }            ← o cômodo todo
              | { a, r, n: [nx, ny], p: [x, y], L, c } ],                                                       ← uma parede
       moveis: null | [ { k: peça, a: id do andar, r: cômodo, x, y, g, w?, d?, m? } ] }
   - A parede é achada pelo cômodo + direção (n) + lugar (p, o meio dela, medido a partir do canto de menor x e y do cômodo) + comprimento:
     nunca pelo índice do lado, que muda quando entra uma coluna. Entrada que não acha parede fica guardada, sem efeito.
   - moveis: null = os móveis originais (regras da tabela MOBILIA); lista = o que a pessoa arrumou, com x, y relativos ao mesmo canto
     do cômodo. c: '' = cor original. Nada daqui remonta a casa: cor é atributo por vértice; móveis são um grupo à parte.
   ===================================================================================================== */
var PALETA = [
  ['branco', 'Branco neve', '#f6f5f1'], ['gelo', 'Branco gelo', '#e6eaea'], ['marfim', 'Marfim', '#efe5cf'], ['areia', 'Areia', '#d9c7a3'], ['bege', 'Bege', '#c8b08c'], ['amarelo', 'Amarelo claro', '#ecd77e'],
  ['mostarda', 'Mostarda', '#cf9f35'], ['pessego', 'Pêssego', '#f0c4a2'], ['rosa', 'Rosa antigo', '#d8a39d'], ['terracota', 'Terracota', '#b25e3d'], ['vinho', 'Vinho', '#6c2834'], ['lilas', 'Lilás', '#c5b5d8'],
  ['cinza_claro', 'Cinza claro', '#cfd0cf'], ['cinza', 'Cinza médio', '#9a9c9e'], ['chumbo', 'Chumbo', '#5b5f64'], ['grafite', 'Grafite', '#34373b'], ['preto', 'Preto', '#17181a'], ['menta', 'Verde menta', '#bfe0cb'],
  ['salvia', 'Verde sálvia', '#9bb398'], ['oliva', 'Verde oliva', '#747e4c'], ['musgo', 'Verde musgo', '#4d694d'], ['ceu', 'Azul céu', '#bcd9ea'], ['azul', 'Azul sereno', '#7ba6c8'], ['marinho', 'Azul marinho', '#22344f']
];
var COR = {}; PALETA.forEach(function (c) { COR[c[0]] = c; });
var MAX_ITENS = 150, MAX_CORES = 300;
function decoVazio() { return { v: 1, sofa: null, cores: [], moveis: null }; }   // v: 2 = v: 1 + id, apoio (em, ef, z) e parede (pa, n) nos móveis; o v: 1 salvo continua sendo lido
function numOk(v, lim) { return typeof v === 'number' && isFinite(v) && Math.abs(v) <= lim; }
/* valida o que chega em estado.deco: lixo vira null (vale o padrão) e entrada estranha é descartada, tudo em silêncio */
function lerDecoE(d) {
  try {
    if (!d || typeof d !== 'object' || (d.v !== 1 && d.v !== 2)) return null;
    var o = decoVazio();
    if (d.sofa === 0 || d.sofa === 1 || d.sofa === 2 || d.sofa === 3) o.sofa = d.sofa;
    if (Array.isArray(d.cores)) d.cores.slice(-MAX_CORES).forEach(function (c) {
      if (!c || typeof c !== 'object' || typeof c.a !== 'string' || typeof c.r !== 'string' || c.a.length > 40 || c.r.length > 60 || (c.c !== '' && !COR[c.c])) return;
      if (c.t === 1) { o.cores.push({ a: c.a, r: c.r, t: 1, c: c.c }); return; }
      if (!Array.isArray(c.n) || !Array.isArray(c.p) || !numOk(c.n[0], 1.01) || !numOk(c.n[1], 1.01) || !numOk(c.p[0], 300) || !numOk(c.p[1], 300) || !numOk(c.L, 300)) return;
      o.cores.push({ a: c.a, r: c.r, n: [c.n[0], c.n[1]], p: [c.p[0], c.p[1]], L: c.L, c: c.c });
    });
    if (Array.isArray(d.moveis)) {
      o.moveis = [];
      d.moveis.slice(0, MAX_ITENS).forEach(function (m) {
        if (!m || typeof m !== 'object' || typeof m.k !== 'string' || !PECAS.hasOwnProperty(m.k) || typeof m.a !== 'string' || typeof m.r !== 'string' || m.a.length > 40 || m.r.length > 60 || !numOk(m.x, 300) || !numOk(m.y, 300) || !numOk(m.g, 1e6)) return;
        var e = { k: m.k, a: m.a, r: m.r, x: m.x, y: m.y, g: ((Math.round(m.g) % 360) + 360) % 360 };
        if (numOk(m.w, 6) && numOk(m.d, 6) && m.w >= 0.2 && m.d >= (PECAS[m.k].parede ? 0.015 : 0.1)) { e.w = m.w; e.d = m.d; }   // peça de parede pode ser fina (pôster, ripado, tijolinho)
        if (m.m === 1 || m.m === 2 || m.m === 3 || (m.m === (m.m | 0) && m.m > 3 && PECAS[m.k].modelos && m.m <= PECAS[m.k].modelos.length)) e.m = m.m;
        if (typeof m.id === 'string' && /^m\d{1,6}$/.test(m.id)) e.id = m.id;
        if (numOk(m.h, 3) && m.h >= 0.1 && PECAS[m.k].altoLivre) e.h = m.h;                          // altura própria (revestimento de parede)
        if (typeof m.c === 'string' && corDaPeca(PECAS[m.k], e.m, m.c)) e.c = m.c;                 // cor da peça: só as da paleta dela
        if (numOk(m.z, 4) && m.z > 0) { e.z = m.z; if (typeof m.em === 'string' && /^m\d{1,6}$/.test(m.em)) e.em = m.em; if (m.ef === 1) e.ef = 1; }
        if (m.pa === 1 && Array.isArray(m.n) && numOk(m.n[0], 1.01) && numOk(m.n[1], 1.01) && PECAS[m.k].parede) { e.pa = 1; e.n = [m.n[0], m.n[1]]; if (!e.z) e.z = 1; }
        o.moveis.push(e);
      });
      if (o.moveis.some(function (m) { return m.z > 0 || m.pa; })) o.v = 2;                        // a mesma conta de emitirDeco: o que volta do app igual ao que saiu não conta como mudança
    }
    return o;
  } catch (e) { return null; }
}
function definirDeco(d) {                                             // devolve true se mudou alguma coisa
  var antes = JSON.stringify(S3.deco || null), n = lerDecoE(d) || decoVazio();
  if (n.sofa === null) n.sofa = S3.sofa; else S3.sofa = n.sofa;
  S3.deco = n; S3.ultimo = JSON.stringify(n);
  if (S3.ultimo !== antes) { S3.hist = []; S3.refaz = []; return true; }   // veio de fora (outro aparelho, arquivo): a pilha do Desfazer recomeça
  return false;
}
/* cada mudança da pessoa avisa o app e entra na pilha do Desfazer da decoração (até 40 estados; o Desfazer do croqui não mexe aqui) */
function emitirDeco(semPilha) {
  var j;
  S3.deco.v = (S3.deco.moveis || []).some(function (m) { return m.z > 0 || m.pa; }) ? 2 : 1;   // v: 2 só quando há o que um leitor de v: 1 não entende (peça em cima de outra ou de parede)
  try { j = JSON.stringify(S3.deco); } catch (e) { return; }
  if (j === S3.ultimo) return;
  if (!semPilha) { S3.hist.push(S3.ultimo || JSON.stringify(decoVazio())); if (S3.hist.length > 40) S3.hist.shift(); S3.refaz = []; }
  S3.ultimo = j; emitir({ tipo: 'deco', deco: JSON.parse(j) });
}
function voltarDeco(refazer) {
  var de = refazer ? S3.refaz : S3.hist, para = refazer ? S3.hist : S3.refaz, j = de.pop(), d;
  if (!j) return;
  para.push(S3.ultimo); d = lerDecoE(JSON.parse(j)) || decoVazio(); if (d.sofa === null) d.sofa = S3.sofa; else S3.sofa = d.sofa;
  S3.deco = d; S3.levar = false; aplicarDeco(); emitirDeco(true);
}
function andarDe(casa, id) { for (var i = 0; i < casa.an.length; i++) if (casa.an[i].id === id) return i; return -1; }
function regiaoDe(casa, ai, id) { var R = casa.an[ai] ? casa.an[ai].regioes : [], i; for (i = 0; i < R.length; i++) if (R[i].id === id) return R[i]; return null; }
function refDe(casa, ai, id) { if (id === '#fora') return [0, 0]; var r = regiaoDe(casa, ai, id); return r ? [r.cx.x0, r.cx.y0] : null; }

/* ---------- paredes pintáveis: as faces viram GRUPOS (uma "parede" como a pessoa vê) ---------- */
function agruparTintas(casa) {
  var U = casa.tintas, n = U.length, pai = [], i, j, k, r, mapa = {};
  function raiz(a) { while (pai[a] !== a) { pai[a] = pai[pai[a]]; a = pai[a]; } return a; }
  function une(a, b) { a = raiz(a); b = raiz(b); if (a !== b) pai[b] = a; }
  function rel(u, w) {                                                // w visto de u: afastamento da linha e folga ao longo dela (só se olham para o mesmo lado)
    if (u.andar !== w.andar || u.reg !== w.reg || !u.pinta || !w.pinta || u.n[0] * w.n[0] + u.n[1] * w.n[1] < 0.97) return null;
    var s0 = (w.a[0] - u.a[0]) * u.t[0] + (w.a[1] - u.a[1]) * u.t[1], s1 = (w.b[0] - u.a[0]) * u.t[0] + (w.b[1] - u.a[1]) * u.t[1];
    return { off: Math.abs(((w.a[0] + w.b[0]) / 2 - u.a[0]) * u.n[0] + ((w.a[1] + w.b[1]) / 2 - u.a[1]) * u.n[1]), gap: Math.max(0, Math.min(s0, s1) - u.comp, -Math.max(s0, s1)) };
  }
  function toca(p, w) { return hyp(p[0] - w.a[0], p[1] - w.a[1]) < 0.03 || hyp(p[0] - w.b[0], p[1] - w.b[1]) < 0.03; }
  for (i = 0; i < n; i++) { pai[i] = i; U[i].t = [(U[i].b[0] - U[i].a[0]) / (U[i].comp || 1), (U[i].b[1] - U[i].a[1]) / (U[i].comp || 1)]; }
  for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) { r = rel(U[i], U[j]); if (r && r.off <= 0.02 && r.gap <= 0.66) une(i, j); }        // mesma linha (continua depois de uma coluna ou de outra parede)
  for (i = 0; i < n; i++) if (U[i].pinta && U[i].comp <= 0.66) for (j = 0; j < n; j++) {                                             // frente de coluna: curta, paralela e colada à parede
    r = j !== i ? rel(U[j], U[i]) : null; if (r && r.off > 0.02 && r.off <= 0.66 && r.gap <= 0.03) { une(j, i); break; }
  }
  for (i = 0; i < n; i++) if (U[i].pinta && U[i].comp <= 0.66) {                                                                     // laterais da coluna: as duas pontas encostam na mesma parede
    var ga = [], gb = [];
    for (j = 0; j < n; j++) if (j !== i && U[j].pinta && U[j].andar === U[i].andar && U[j].reg === U[i].reg) { if (toca(U[i].a, U[j])) ga.push(raiz(j)); if (toca(U[i].b, U[j])) gb.push(raiz(j)); }
    for (k = 0; k < ga.length; k++) if (gb.indexOf(ga[k]) >= 0) { une(ga[k], i); break; }
  }
  casa.grupos = [];
  for (i = 0; i < n; i++) {
    if (!U[i].pinta) { U[i].g = -1; continue; }
    k = raiz(i); if (mapa[k] === undefined) { mapa[k] = casa.grupos.length; casa.grupos.push({ andar: U[i].andar, reg: U[i].reg, us: [], cor: '' }); }
    U[i].g = mapa[k]; casa.grupos[mapa[k]].us.push(U[i]);
  }
  casa.grupos.forEach(function (G) {
    var m = G.us[0], lo = 1e9, hi = -1e9;
    G.us.forEach(function (u) { if (u.comp > m.comp) m = u; });
    G.us.forEach(function (u) { if (u.n[0] * m.n[0] + u.n[1] * m.n[1] < 0.97) return; [u.a, u.b].forEach(function (p) { var s = (p[0] - m.a[0]) * m.t[0] + (p[1] - m.a[1]) * m.t[1]; lo = Math.min(lo, s); hi = Math.max(hi, s); }); });
    G.n = m.n; G.t = m.t; G.L = hi - lo; G.p = [m.a[0] + m.t[0] * (lo + hi) / 2, m.a[1] + m.t[1] * (lo + hi) / 2];
  });
}
function grupoDaCor(casa, e, ai) {                                    // a parede que uma entrada guardada pinta hoje (-1: nenhuma)
  var ref = refDe(casa, ai, e.r), best = -1, bs = 1e9, px, py;
  if (!ref) return -1;
  px = ref[0] + e.p[0]; py = ref[1] + e.p[1];
  casa.grupos.forEach(function (G, gi) {
    if (G.andar !== ai || G.reg !== e.r || G.n[0] * e.n[0] + G.n[1] * e.n[1] < 0.9) return;
    var off = Math.abs((px - G.p[0]) * G.n[0] + (py - G.p[1]) * G.n[1]), tg = Math.abs((px - G.p[0]) * G.t[0] + (py - G.p[1]) * G.t[1]), sobra = (G.L + e.L) / 2 - tg;
    if (off > 0.8 || sobra < Math.min(0.2, 0.5 * Math.min(G.L, e.L))) return;
    if (off + tg * 0.2 < bs) { bs = off + tg * 0.2; best = gi; }
  });
  return best;
}
function aplicarCores() {
  var casa = S3.casa, D = S3.deco, M = {}, corG, toda = '';
  if (!casa || !casa.grupo || !casa.grupos || !D) return;
  casa.grupo.children.forEach(function (m) { if ((m.name === 'pint' || m.name === 'pext' || m.name === 'mureta') && m.geometry.attributes.color) { M[m.name] = m.geometry.attributes.color; M[m.name].array.fill(1); } });
  corG = casa.grupos.map(function () { return ''; });
  D.cores.forEach(function (e) {
    var ai = e.a === '*' ? -1 : andarDe(casa, e.a), g;
    if (e.t === 1) { if (e.r === '#fora') toda = e.c; casa.grupos.forEach(function (G, gi) { if (G.reg === e.r && (e.a === '*' || G.andar === ai)) corG[gi] = e.c; }); return; }
    if (ai < 0) return;
    g = grupoDaCor(casa, e, ai); if (g >= 0) corG[g] = e.c;
  });
  function razao(ch, id) { var c = new T3.Color(COR[id][2]), b = MAT[ch].color; return [c.r / Math.max(b.r, 0.02), c.g / Math.max(b.g, 0.02), c.b / Math.max(b.b, 0.02)]; }
  function encher(at, v0, v1, r) { var a = at.array, j; for (j = v0; j < v1 && j < at.count; j++) { a[j * 3] = r[0]; a[j * 3 + 1] = r[1]; a[j * 3 + 2] = r[2]; } }
  if (toda && COR[toda]) { if (M.pext) encher(M.pext, 0, M.pext.count, razao('pext', toda)); if (M.mureta) encher(M.mureta, 0, M.mureta.count, razao('mureta', toda)); }
  casa.grupos.forEach(function (G, gi) { var id = corG[gi]; G.cor = id && COR[id] ? id : ''; G.us.forEach(function (u) { var idc = G.cor || (u.padrao && COR[u.padrao] ? u.padrao : ''); if (M[u.ch]) encher(M[u.ch], u.v0, u.v1, idc ? razao(u.ch, idc) : [1, 1, 1]); }); });   // sem cor escolhida vale a cor de fábrica da parede (a de trás da escada nasce preta)
  casa.fachadaToda = toda && COR[toda] ? toda : '';
  Object.keys(M).forEach(function (k) { M[k].needsUpdate = true; });
  if (S3.motor) S3.motor.sujar(true);
}

/* ---------- toque na tela: raio da câmera em coordenadas de planta ---------- */
function raioDaTela(nx, ny) {
  var cam = S3.motor.camera, v = new T3.Vector3(nx, ny, 0.5).unproject(cam).sub(cam.position).normalize();
  return { o: [cam.position.x, -cam.position.z, cam.position.y], d: [v.x, -v.z, v.y] };
}
function tocarParede(R, andar) {                                      // a face mais próxima que o raio encontra pela frente (portas e janelas deixam passar)
  var U = S3.casa.tintas, best = null, bt = 1e9, i, u, den, t, hx, hy, hz, s, j, v, passa;
  for (i = 0; i < U.length; i++) {
    u = U[i]; if (u.andar !== andar) continue;
    den = R.d[0] * u.n[0] + R.d[1] * u.n[1]; if (den > -1e-4) continue;
    t = ((u.a[0] - R.o[0]) * u.n[0] + (u.a[1] - R.o[1]) * u.n[1]) / den; if (t < 0.05 || t >= bt) continue;
    hx = R.o[0] + R.d[0] * t; hy = R.o[1] + R.d[1] * t; hz = R.o[2] + R.d[2] * t;
    s = (hx - u.a[0]) * u.t[0] + (hy - u.a[1]) * u.t[1]; if (s < 0 || s > u.comp || hz < u.z0 || hz > u.z1) continue;
    for (passa = false, j = 0; j < u.vaos.length; j++) { v = u.vaos[j]; if (s > v[0] && s < v[1] && hz > v[2] && hz < v[3]) passa = true; }
    if (!passa) { bt = t; best = u; }
  }
  return best ? { u: best, t: bt } : null;
}
function eixosItem(it) { var g = it.g * Math.PI / 180, fx = Math.cos(g), fy = Math.sin(g); return { f: [fx, fy], l: [fy, -fx] }; }   // f: para onde a frente aponta; l: ao longo da largura
function tocarItem(R, andar, tMax) {
  var best = null, bt = tMax || 1e9, zb0 = andar * ALT.andar;
  S3.itens.forEach(function (it) {
    var pc = PECAS[it.k], e, o, d, lo, hi, t0 = 0, t1 = 1e9, k, a, b, h, zb = zb0 + (it.z || 0);
    if (!pc || it.oculto || it.a !== andar || (pc.sofa && !FAZ_SOFA[it.m || S3.sofa])) return;
    e = eixosItem(it); h = Math.max(it.h || pc.alt || 0.9, 0.08);
    o = [(R.o[0] - it.x) * e.l[0] + (R.o[1] - it.y) * e.l[1], (R.o[0] - it.x) * e.f[0] + (R.o[1] - it.y) * e.f[1], R.o[2] - zb];
    d = [R.d[0] * e.l[0] + R.d[1] * e.l[1], R.d[0] * e.f[0] + R.d[1] * e.f[1], R.d[2]];
    lo = [-it.w / 2, -it.d / 2, 0]; hi = [it.w / 2, it.d / 2, h];
    for (k = 0; k < 3; k++) {
      if (Math.abs(d[k]) < 1e-6) { if (o[k] < lo[k] || o[k] > hi[k]) return; continue; }
      a = (lo[k] - o[k]) / d[k]; b = (hi[k] - o[k]) / d[k]; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    }
    if (t0 <= t1 && t0 > 0.02 && t0 < bt) { bt = t0; best = it; }
  });
  return best ? { it: best, t: bt } : null;
}
function chaoSob(R, andar, z) { var zb = andar * ALT.andar + (z || 0) + 0.02, t; if (R.d[2] > -0.03) return null; t = (zb - R.o[2]) / R.d[2]; return t > 0.1 && t < 12 ? [R.o[0] + R.d[0] * t, R.o[1] + R.d[1] * t] : null; }

/* ---------- móveis: onde uma peça pode ficar ---------- */
function cantosItem(it, folga) { var e = eixosItem(it), hw = it.w / 2 - (folga || 0), hd = it.d / 2 - (folga || 0); return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(function (q) { return [it.x + e.l[0] * q[0] + e.f[0] * q[1], it.y + e.l[1] * q[0] + e.f[1] * q[1]]; }); }
function dentroItem(it, x, y, folga) { var e = eixosItem(it), u = (x - it.x) * e.l[0] + (y - it.y) * e.l[1], v = (x - it.x) * e.f[0] + (y - it.y) * e.f[1]; return Math.abs(u) < it.w / 2 + (folga || 0) && Math.abs(v) < it.d / 2 + (folga || 0); }
function podeFicar(casa, it, outros) {
  var pc = PECAS[it.k], A = casa.an[it.a], e, nu, nv, i, j, x, y, u, v, reg0 = null, reg, B, k, b, esc = casa.esc, P = [], o, c, nf;
  function nao(m) { S3.motivo = m; return false; }
  S3.motivo = '';
  if (!pc || !A) return nao('parede');
  if (pc.teto) { reg = A.regiaoEm(it.x, it.y); return reg && reg.comodo ? true : nao('parede'); }   // peça de teto: só precisa estar dentro de um cômodo
  if ((it.z || 0) > 0) return true;                                    // em cima de outra peça ou na parede: as regras são outras (topoDe, porNaParede)
  e = eixosItem(it); nu = Math.max(2, Math.ceil(it.w / 0.12)); nv = Math.max(2, Math.ceil(it.d / 0.12));
  for (i = 0; i <= nu; i++) for (j = 0; j <= nv; j++) { u = (i / nu - 0.5) * it.w * 0.98; v = (j / nv - 0.5) * it.d * 0.98; P.push([it.x + e.l[0] * u + e.f[0] * v, it.y + e.l[1] * u + e.f[1] * v]); }
  B = casa.blocos[it.a] || []; nf = casa.nFixos ? casa.nFixos[it.a] : B.length;
  for (k = 0; k < P.length; k++) {
    x = P[k][0]; y = P[k][1];
    reg = A.regiaoEm(x, y); if (!reg || (reg0 && reg !== reg0) || A.solido(x, y)) return nao('parede'); reg0 = reg;
    for (j = 0; j < nf && j < B.length; j++) { b = B[j]; if (b.poli ? pontoEmPoli(b.poli, x, y) : noRet(b, x, y, -0.005)) return nao('fixo'); }
    for (j = 0; j < (casa.decks[it.a] || []).length; j++) if (noRet(casa.decks[it.a][j], x, y)) return nao('fixo');
    if (esc && it.a === 0 && (pontoEmPoli(esc.poli, x, y) || (casa.pePeca && pontoEmPoli(casa.pePeca, x, y)))) return nao('escada');
    if (esc && it.a === 1) { for (j = 0; j < esc.vao.length; j++) if (noRet(esc.vao[j], x, y, 0.05)) return nao('escada'); if (casa.topoPeca && pontoEmPoli(casa.topoPeca, x, y)) return nao('escada'); }
    if (!pc.chao) for (j = 0; j < A.vaos.length; j++) { o = A.vaos[j]; if (!o.passa) continue; u = (x - o.a[0]) * o.tx + (y - o.a[1]) * o.ty; v = (x - o.a[0]) * o.nx + (y - o.a[1]) * o.ny; if (u > o.q0 - 0.02 && u < o.q1 + 0.02 && v > o.d0 - 0.4 && v < o.d1 + 0.4) return nao('porta'); }
  }
  if (!pc.chao) for (k = 0; k < (outros || []).length; k++) {
    o = outros[k]; if (o === it || o.oculto || o.a !== it.a || !PECAS[o.k] || PECAS[o.k].chao || (o.z || 0) > 0 || (PECAS[o.k].sofa && !FAZ_SOFA[o.m || S3.sofa])) continue;
    if (hyp(o.x - it.x, o.y - it.y) > (it.w + it.d + o.w + o.d) / 2) continue;
    for (j = 0; j < P.length; j++) if (dentroItem(o, P[j][0], P[j][1], -0.01)) return nao('movel');
    c = cantosItem(o, 0.01).concat([[o.x, o.y]]); for (j = 0; j < c.length; j++) if (dentroItem(it, c[j][0], c[j][1], -0.01)) return nao('movel');
  }
  return true;
}
function encaixar(casa, it, outros, raio) {                           // procura o lugar livre mais perto (parede que andou, giro que não coube)
  var x0 = it.x, y0 = it.y, r, k;
  for (r = 0.1; r <= raio + 1e-6; r += 0.1) for (k = 0; k < 8; k++) { it.x = x0 + Math.cos(k * Math.PI / 4) * r; it.y = y0 + Math.sin(k * Math.PI / 4) * r; if (podeFicar(casa, it, outros)) return true; }
  it.x = x0; it.y = y0; return false;
}
function entradaDe(casa, it) {                                        // item → o que vai guardado no deco
  var A = casa.an[it.a], reg = A.regiaoEm(it.x, it.y), id = reg ? reg.id : it.r, ref = refDe(casa, it.a, id) || [0, 0], pc = PECAS[it.k], e = { k: it.k, a: A.id, r: id, x: +(it.x - ref[0]).toFixed(3), y: +(it.y - ref[1]).toFixed(3), g: ((Math.round(it.g) % 360) + 360) % 360 };
  if (Math.abs(it.w - pc.tam[0]) > 0.005 || Math.abs(it.d - pc.tam[1]) > 0.005) { e.w = +it.w.toFixed(3); e.d = +it.d.toFixed(3); }
  if (it.m) e.m = it.m;                                                // os campos saem na mesma ordem em que lerDecoE os devolve: o que o app manda de volta tem de ser igual, letra por letra, ao que foi avisado
  if (!it.id) it.id = novoId(); e.id = it.id;
  if (it.h) e.h = +it.h.toFixed(3);
  if (it.c) e.c = it.c;
  if ((it.z || 0) > 0) { e.z = +it.z.toFixed(3); if (it.em) e.em = it.em; if (it.ef) e.ef = 1; }
  if (it.pa) { e.pa = 1; e.n = [+it.pn[0].toFixed(2), +it.pn[1].toFixed(2)]; e.r = it.r; ref = refDe(casa, it.a, it.r) || [0, 0]; e.x = +(it.x - ref[0]).toFixed(3); e.y = +(it.y - ref[1]).toFixed(3); id = it.r; }
  it.r = id; it.g = e.g; return e;
}
function novoId() { S3.seq = (S3.seq || 0) + 1; return 'm' + S3.seq; }
function dependentes(sup) { return sup && sup.id ? S3.itens.filter(function (o) { return o.em === sup.id && (o.z || 0) > 0; }) : []; }
/* superfície de apoio debaixo de um ponto, para peça pequena: a mais alta em que ela caiba (tampos das peças e a bancada da cozinha) */
function topoDe(casa, it, x, y, solto) {                              // tampo debaixo de (x, y). Devolve { z, sup | fixo, x, y, g }: a peça fica inteira em cima (o centro é puxado para dentro)
  var pc = PECAS[it.k], melhor = null, mn = Math.min(it.w, it.d), m = mn * 0.3, sobra = mn * 0.2, alt = pc.alt || 0.3;
  S3.itens.forEach(function (o) {
    var po = PECAS[o.k], e, u, v;
    if (o === it || o.oculto || o.a !== it.a || !po || !po.tops || o.em === it.id) return;
    e = eixosItem(o); u = (x - o.x) * e.l[0] + (y - o.y) * e.l[1] + o.w / 2; v = (x - o.x) * e.f[0] + (y - o.y) * e.f[1] + o.d / 2;
    po.tops.forEach(function (t) {
      var z = (o.z || 0) + t[4], u0 = t[0] * o.w, u1 = t[2] * o.w, v0 = t[1] * o.d, v1 = t[3] * o.d, g = it.g, k, a, hu, hv, q, uu, vv;
      if (alt > t[5] || (melhor && z <= melhor.z)) return;
      if (solto) { if (u > u0 + m && u < u1 - m && v > v0 + m && v < v1 - m) melhor = { z: z, sup: o }; return; }
      if (u <= u0 || u >= u1 || v <= v0 || v >= v1) return;                              // o dedo tem de estar sobre o tampo
      for (k = 0; k < (pc.alinha ? 4 : 1); k++) {                                         // peça que se alinha (computador): o quarto de volta mais perto do giro dela em que caiba
        if (pc.alinha) { q = Math.round((it.g - o.g) / 90) + [0, 1, -1, 2][k]; g = (((o.g + q * 90) % 360) + 360) % 360; }
        a = (g - o.g) * Math.PI / 180; hu = (Math.abs(Math.cos(a)) * it.w + Math.abs(Math.sin(a)) * it.d) / 2 - sobra; hv = (Math.abs(Math.sin(a)) * it.w + Math.abs(Math.cos(a)) * it.d) / 2 - sobra;
        if (2 * hu <= u1 - u0 + 1e-6 && 2 * hv <= v1 - v0 + 1e-6) break;
        if (!pc.alinha && Math.max(it.w, it.d) <= 0.36) { hu = Math.min(hu, (u1 - u0) / 2); hv = Math.min(hv, (v1 - v0) / 2); break; }   // enfeite miúdo em tampo estreito: fica no meio
        if (k === (pc.alinha ? 3 : 0)) return;                                            // grande demais para este tampo
      }
      uu = clamp(u, u0 + hu, u1 - hu) - o.w / 2; vv = clamp(v, v0 + hv, v1 - hv) - o.d / 2;
      melhor = { z: z, sup: o, x: o.x + e.l[0] * uu + e.f[0] * vv, y: o.y + e.l[1] * uu + e.f[1] * vv, g: g };
    });
  });
  (casa.apoios[it.a] || []).forEach(function (f) { if (x > f.x0 + m && x < f.x1 - m && y > f.y0 + m && y < f.y1 - m && alt <= f.folga && (!melhor || f.z > melhor.z)) melhor = { z: f.z, fixo: 1 }; });
  if (melhor && melhor.x === undefined) { melhor.x = x; melhor.y = y; melhor.g = it.g; }
  return melhor;
}
function cabeNoApoio(it) {                                             // depois de girar: a peça grande continua inteira em cima do tampo?
  var o = it.em ? S3.itens.filter(function (q) { return q.id === it.em; })[0] : null, po = o && PECAS[o.k], e, u, v, a, hu, hv, sobra = Math.min(it.w, it.d) * 0.2;
  if (!o || !po || !po.tops || (!PECAS[it.k].alinha && Math.max(it.w, it.d) <= 0.36)) return true;
  e = eixosItem(o); u = (it.x - o.x) * e.l[0] + (it.y - o.y) * e.l[1] + o.w / 2; v = (it.x - o.x) * e.f[0] + (it.y - o.y) * e.f[1] + o.d / 2; a = (it.g - o.g) * Math.PI / 180;
  hu = (Math.abs(Math.cos(a)) * it.w + Math.abs(Math.sin(a)) * it.d) / 2 - sobra - 0.004; hv = (Math.abs(Math.sin(a)) * it.w + Math.abs(Math.cos(a)) * it.d) / 2 - sobra - 0.004;
  return po.tops.some(function (t) { return Math.abs((o.z || 0) + t[4] - it.z) < 0.03 && u >= t[0] * o.w + hu && u <= t[2] * o.w - hu && v >= t[1] * o.d + hv && v <= t[3] * o.d - hv; });
}
function retSobre(a, ax, ay, ag, b) {                                 // duas peças em cima do mesmo tampo se sobrepõem? (retângulos girados, com 10% de tolerância)
  var ea = eixosItem({ g: ag }), eb = eixosItem(b), dx = b.x - ax, dy = b.y - ay, E = [ea.l, ea.f, eb.l, eb.f], k, n, ra, rb;
  for (k = 0; k < 4; k++) {
    n = E[k]; ra = (Math.abs(n[0] * ea.l[0] + n[1] * ea.l[1]) * a.w + Math.abs(n[0] * ea.f[0] + n[1] * ea.f[1]) * a.d) * 0.45; rb = (Math.abs(n[0] * eb.l[0] + n[1] * eb.l[1]) * b.w + Math.abs(n[0] * eb.f[0] + n[1] * eb.f[1]) * b.d) * 0.45;
    if (Math.abs(dx * n[0] + dy * n[1]) >= ra + rb) return false;
  }
  return true;
}
function levarDeps(sup, x0, y0, g0) {                                // o apoio andou ou girou: o que está em cima vai junto
  var a0 = g0 * Math.PI / 180, f0 = [Math.cos(a0), Math.sin(a0)], l0 = [f0[1], -f0[0]], e = eixosItem(sup), dg = sup.g - g0;
  dependentes(sup).forEach(function (o) { var u = (o.x - x0) * l0[0] + (o.y - y0) * l0[1], v = (o.x - x0) * f0[0] + (o.y - y0) * f0[1]; o.x = sup.x + e.l[0] * u + e.f[0] * v; o.y = sup.y + e.l[1] * u + e.f[1] * v; o.g = (((o.g + dg) % 360) + 360) % 360; });
}
/* peças de PAREDE: ficam numa face de parede (centro a `s` metros do começo dela, base a `z` do piso); param em porta, janela, canto e outra peça */
function faceDaParede(casa, andar, px, py, n) {
  var best = null, bd = 0.8;
  casa.tintas.forEach(function (u) { if (u.andar !== andar || u.n[0] * n[0] + u.n[1] * n[1] < 0.9) return; var off = Math.abs((px - u.a[0]) * u.n[0] + (py - u.a[1]) * u.n[1]), q = (px - u.a[0]) * u.t[0] + (py - u.a[1]) * u.t[1]; if (q > -0.3 && q < u.comp + 0.3 && off < bd) { bd = off; best = u; } });
  return best;
}
function porNaParede(casa, it, u, q, z) {
  var pc = PECAS[it.k], h = it.h || pc.alt, w2 = it.w / 2, zb = it.a * ALT.andar, j, v, x, y, g;
  if (u.comp < it.w + 0.04) { S3.motivo = 'canto'; return false; }
  if (q < w2 + 0.02 || q > u.comp - w2 - 0.02) S3.canto = true;
  q = clamp(q, w2 + 0.02, u.comp - w2 - 0.02); z = clamp(z, 0.05, Math.max(0.05, u.z1 - zb - h - 0.03));
  for (j = 0; j < u.vaos.length; j++) { v = u.vaos[j]; if (q + w2 > v[0] - 0.03 && q - w2 < v[1] + 0.03 && zb + z + h > v[2] - 0.03 && zb + z < v[3] + 0.03) { S3.motivo = 'vao'; return false; } }
  x = u.a[0] + u.t[0] * q + u.n[0] * (it.d / 2 + 0.003); y = u.a[1] + u.t[1] * q + u.n[1] * (it.d / 2 + 0.003); g = ((Math.round(graus(u.n[0], u.n[1])) % 360) + 360) % 360;
  if (S3.itens.some(function (o) { return o !== it && o.pa && !o.oculto && !pc.fundo && !PECAS[o.k].fundo && o.a === it.a && o.g === g && Math.abs((o.x - x) * u.n[0] + (o.y - y) * u.n[1]) < 0.3 && Math.abs((o.x - x) * u.t[0] + (o.y - y) * u.t[1]) < (o.w + it.w) / 2 + 0.01 && z < o.z + (o.h || PECAS[o.k].alt) + 0.01 && o.z < z + h + 0.01; })) { S3.motivo = 'movel'; return false; }
  it.x = x; it.y = y; it.z = z; it.g = g; it.r = u.reg; it.pn = [u.n[0], u.n[1]]; it.pa = 1; S3.motivo = ''; return true;
}
function resolverItens() {                                            // deco + casa de agora → S3.itens (posições absolutas)
  var casa = S3.casa, D = S3.deco, porId = {}, mx = 0;
  if (!casa) return;
  if (!D.moveis) {                                                    // "móveis originais": cada item de fábrica volta ao lugar, à parede, à altura e ao apoio de origem
    S3.itens = casa.itens.slice();
    S3.itens.forEach(function (it, k) {
      var o = it.o || (it.o = { x: it.x, y: it.y, g: it.g, w: it.w, d: it.d, r: it.r, z: it.z || 0, pa: it.pa ? 1 : 0, pn: it.pn || null });
      it.x = o.x; it.y = o.y; it.g = o.g; it.w = o.w; it.d = o.d; it.r = o.r; it.z = o.z; if (o.pa) { it.pa = 1; it.pn = o.pn; } else { delete it.pa; delete it.pn; }
      it.oculto = false; it.e = null; if (it.m0) it.m = it.m0; else delete it.m; if (it.c0) it.c = it.c0; else delete it.c; it.ef = 0; it.id = 'm' + (k + 1);
      it.em = it.sobre && casa.itens.indexOf(it.sobre) >= 0 ? 'm' + (casa.itens.indexOf(it.sobre) + 1) : '';
    });
    S3.seq = S3.itens.length; return;
  }
  D.moveis.forEach(function (e) { if (e.id) mx = Math.max(mx, +e.id.slice(1) || 0); }); S3.seq = mx;
  var lista = []; S3.itens = lista;                                    // a lista vai sendo montada: cada peça de parede só se compara com as que já entraram (e não com a própria sombra da lista antiga)
  D.moveis.forEach(function (e) {
    var ai = andarDe(casa, e.a), pc = PECAS[e.k], ref = ai >= 0 ? refDe(casa, ai, e.r) : null, it = { k: e.k, a: Math.max(ai, 0), r: e.r, x: 0, y: 0, g: e.g, w: e.w || pc.tam[0], d: e.d || pc.tam[1], e: e, oculto: !ref, z: e.z || 0, em: e.em || '', ef: e.ef || 0, id: e.id || novoId() }, u, x0, y0;
    if (e.m) it.m = e.m; if (e.c) it.c = e.c; if (e.h) it.h = e.h; if (!e.id) e.id = it.id;
    if (ref) {
      it.x = x0 = ref[0] + e.x; it.y = y0 = ref[1] + e.y;
      if (e.pa) { u = faceDaParede(casa, it.a, it.x - e.n[0] * it.d / 2, it.y - e.n[1] * it.d / 2, e.n); it.pa = 1; it.pn = e.n; if (!u || !porNaParede(casa, it, u, (it.x - u.a[0]) * u.t[0] + (it.y - u.a[1]) * u.t[1], it.z)) it.oculto = true; }   // segue a parede se ela andou; sem parede, fica guardada
      else if (!(it.z > 0) && !podeFicar(casa, it, null) && !encaixar(casa, it, null, 1.2)) it.oculto = true;   // a parede andou: empurra para dentro; sem lugar, fica guardado e some
      it.dx = it.x - x0; it.dy = it.y - y0;
    }
    porId[it.id] = it; lista.push(it);
  });
  S3.itens.forEach(function (it) {                                    // o que estava em cima de outra peça vai com ela; sem o apoio, desce para o chão
    var sup, ap;
    if (it.pa || !(it.z > 0) || it.oculto || PECAS[it.k].teto) return;
    sup = it.em ? porId[it.em] : null;
    if (sup && !sup.oculto) { it.x += sup.dx || 0; it.y += sup.dy || 0; return; }
    ap = !it.em ? topoDe(casa, it, it.x, it.y, true) : null;
    if (ap && ap.fixo && Math.abs(ap.z - it.z) < 0.06) return;
    it.z = 0; it.em = ''; it.ef = 0; if (!podeFicar(casa, it, null) && !encaixar(casa, it, null, 1.5)) it.oculto = true;
  });
}
function materializar() {                                             // a 1ª mudança troca "móveis originais" por uma lista explícita
  var casa = S3.casa;
  if (S3.deco.moveis) return;
  S3.deco.moveis = S3.itens.map(function (it) { it.e = entradaDe(casa, it); return it.e; });
}
function marcaDe(linhas) {                                            // linhas laranja por cima de tudo: [[x, y, z, x, y, z], ...] em planta
  var pos = [], g = new T3.BufferGeometry(), m;
  linhas.forEach(function (l) { pos.push(l[0], l[2], -l[1], l[3], l[5], -l[4]); });
  g.setAttribute('position', new T3.BufferAttribute(new Float32Array(pos), 3));
  if (!S3.matMarca) S3.matMarca = new T3.LineBasicMaterial({ color: new T3.Color(5, 1.5, 0.25), depthTest: false, transparent: true, fog: false });
  m = new T3.LineSegments(g, S3.matMarca); m.layers.set(1); m.renderOrder = 30; m.frustumCulled = false;
  return new T3.Group().add(m);
}
function marcaItem(it) {
  var c = cantosItem(it, -0.03), zb = it.a * ALT.andar + (it.z || 0), h = Math.max(PECAS[it.k].alt || 0.9, 0.1) + 0.03, L = [], k, a, b, G, g, pos = [];
  for (k = 0; k < 4; k++) { a = c[k]; b = c[(k + 1) % 4]; L.push([a[0], a[1], zb + 0.03, b[0], b[1], zb + 0.03], [a[0], a[1], zb + h, b[0], b[1], zb + h], [a[0], a[1], zb + 0.03, a[0], a[1], zb + h]); }
  G = marcaDe(L);
  if (S3.pego && !it.pa) {                                            // arrastando: a base do móvel, clara, no piso (ou no tampo) onde ele vai assentar
    [0, 1, 2, 0, 2, 3].forEach(function (q) { pos.push(c[q][0], zb + 0.012, -c[q][1]); });
    g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(new Float32Array(pos), 3));
    if (!S3.matBase) S3.matBase = new T3.MeshBasicMaterial({ color: new T3.Color(2.2, 2.0, 1.6), transparent: true, opacity: 0.3, depthTest: false, side: T3.DoubleSide, fog: false });
    a = new T3.Mesh(g, S3.matBase); a.layers.set(1); a.renderOrder = 29; a.frustumCulled = false; G.add(a);
  }
  return G;
}
function marcaGrupo(G) {
  var L = [];
  G.us.forEach(function (u) { var a = [u.a[0] + u.n[0] * 0.012, u.a[1] + u.n[1] * 0.012], b = [u.b[0] + u.n[0] * 0.012, u.b[1] + u.n[1] * 0.012], z0 = Math.max(u.z0, u.andar * ALT.andar) + 0.02, z1 = u.z1 - 0.02; L.push([a[0], a[1], z0, b[0], b[1], z0], [a[0], a[1], z1, b[0], b[1], z1], [a[0], a[1], z0, a[0], a[1], z1], [b[0], b[1], z0, b[0], b[1], z1]); });
  return marcaDe(L);
}
function aplicarItens() {                                             // refaz só o grupo dos móveis (e a barreira deles)
  var c = S3.casa, M = S3.motor, r, sel = S3.sel;
  if (!c || !M) return;
  if (sel && S3.itens.indexOf(sel) < 0) sel = S3.sel = null;
  r = construirItens(c, { sofa: S3.sofa, itens: S3.itens, menos: sel ? [sel].concat(dependentes(sel)) : null });
  c.colisao = c.colisaoBase.map(function (b, i) { return b.concat(r.segs[i] || []); });
  M.definirSofas(r.grupo);
  if (c.lampadas.some(function (l) { return l.deLed; })) {            // a luz azul de verdade acompanha as prateleiras de LED do cômodo: sem prateleira, apaga; a cor é a da fita
    c.lampadas.forEach(function (l) {
      if (!l.deLed) return;
      var f = S3.itens.filter(function (o) { return o.k === 'prateleira_led' && !o.oculto && o.a === l.andar && o.r === l.reg; })[0], cp = f ? corDaPeca(PECAS.prateleira_led, f.m, f.c) : null;
      l.pot = f ? l.pot0 : 0; l.cor = COR_LED[cp ? cp[0] : 'azul'] || COR_LED.azul;
    });
    if (M.lampadas) M.lampadas();
  }
  desenharSel();
}
function desenharSel() {
  var M = S3.motor, sel = S3.sel, G;
  if (!M) return;
  M.definirExtra('sel', sel ? construirItens(S3.casa, { sofa: S3.sofa || 1, itens: [sel].concat(dependentes(sel)), todos: S3.itens }).grupo : null);   // todos: para a peça de parede selecionada continuar por cima do revestimento
  G = S3.pint && S3.casa.grupos ? S3.casa.grupos[S3.pint.g] : null;
  M.definirExtra('marca', sel ? marcaItem(sel) : G ? marcaGrupo(G) : null);
}
function aplicarDeco() { S3.sel = null; S3.pint = null; S3.pego = null; S3.levar = false; resolverItens(); aplicarItens(); aplicarCores(); if (S3.passeio) S3.passeio.desencalhar(); folhaDoModo(); }

/* ---------- modos Pintar e Móveis ---------- */
function nomeDoGrupo(G) { var c = S3.casa, r = regiaoDe(c, G.andar, G.reg); return G.reg === '#fora' ? 'Fachada · ' + c.an[G.andar].nome : r ? r.nome : 'Parede'; }
function folhaDoModo() {
  var ui = S3.ui, G, sel = S3.sel, pc, todo;
  if (!ui || !S3.casa) return;
  ui.modo(S3.modo);
  if (S3.modo === 'pintar') {
    G = S3.pint ? S3.casa.grupos[S3.pint.g] : null; todo = !!(S3.pint && S3.pint.todo);
    ui.folhaPintar(G ? { nome: nomeDoGrupo(G), fora: G.reg === '#fora', todo: todo, cor: todo ? corDoComodo(G) : G.cor } : null, [S3.hist.length > 0, S3.refaz.length > 0]);
  } else if (S3.modo === 'moveis') {
    pc = sel ? PECAS[sel.k] : null;
    bombearMinis();
    ui.folhaMoveis({ cat: S3.cat || 'sala', sofa: S3.sofa, originais: !S3.deco.moveis, desfaz: [S3.hist.length > 0, S3.refaz.length > 0],
      minis: S3.minis,
      sel: sel ? { nome: pc.nome, cores: paletaDe(pc, sel.m) ? CORES_PECA[paletaDe(pc, sel.m)].map(function (q) { return [q[0], q[1], q[2]]; }) : null, cor: sel.c || '', tipo: sel.pa ? 'parede' : pc.teto ? 'teto' : (sel.z || 0) > 0 ? 'apoio' : 'chao', modelo: pc.modelos ? (pc.sofa && sel.c ? FORMA_SOFA : pc.modelos)[((sel.m || S3.sofa || 1) - 1) % pc.modelos.length] : '', giro: ((Math.round(sel.g) + 180) % 360 + 360) % 360 - 180,
        levar: S3.levar && !sel.pa && !(sel.z > 0) ? S3.casa.an[sel.a].regioes.filter(function (r) { return r.id !== sel.r; }).map(function (r) { return [r.id, r.nome]; }) : null } : null });
  }
}
/* ---------- miniaturas do catálogo: desenho próprio em 2D (triângulos da peça, do mais longe para o mais perto, cor média do material e luz simples),
   uma peça por quadro, guardada em memória ---------- */
var COR_MAT = {};
function corMedia(mat, ch) {
  var c, cv, g, d, m = [1, 1, 1];
  if (COR_MAT[ch]) return COR_MAT[ch];
  c = mat.color ? [mat.color.r, mat.color.g, mat.color.b] : [1, 1, 1]; d = mat.isMeshBasicMaterial ? Math.max(1, c[0], c[1], c[2]) : 1;   // luz própria (neon, globo): guarda o tom
  c = c.map(function (q) { return Math.min(q / d, 1); });
  try { if (mat.map && mat.map.image && mat.map.image.width) { cv = tela(4, 4); g = cv.getContext('2d'); g.drawImage(mat.map.image, 0, 0, 4, 4); d = g.getImageData(1, 1, 2, 2).data; m = [0, 1, 2].map(function (k) { return Math.pow((d[k] + d[k + 4] + d[k + 8] + d[k + 12]) / 4 / 255, 2.2); }); } } catch (e) { m = [1, 1, 1]; }
  COR_MAT[ch] = [0, 1, 2].map(function (k) { return Math.pow(clamp(c[k] * m[k], 0, 1), 1 / 2.2) * 255; }); COR_MAT[ch].a = mat.transparent && mat.opacity < 0.6 ? 0.4 : 1;
  return COR_MAT[ch];
}
function miniaturaDe(k) {
  var pc = PECAS[k], S = 132, cv = tela(S, S), g = cv.getContext('2d'), it = { k: k, a: 0, r: '', x: 0, y: 0, g: 270, w: pc.tam[0], d: pc.tam[1], z: 0, oculto: false }, G, T = [], ca = Math.cos(-0.62), sa = Math.sin(-0.62), ct = Math.cos(0.5), st = Math.sin(0.5), Lz = [0.36, 0.8, 0.48], x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, e, ox, oy;
  if (pc.modelos && !pc.sofa) it.m = 1;
  G = construirItens(S3.casa, { sofa: 1, itens: [it] }).grupo;
  G.children.forEach(function (m) {
    var P = m.geometry.attributes.position.array, I = m.geometry.index.array, cor = corMedia(m.material, m.name), j, q, v, ax, ay, az, bx, by, bz, nx, ny, nz, nl, lz;
    if (m.name.indexOf('luzHalo') === 0) { m.geometry.dispose(); return; }                 // o clarão na parede não entra no desenho
    for (j = 0; j + 2 < I.length; j += 3) {
      v = [0, 1, 2].map(function (n) { q = I[j + n] * 3; return [P[q], P[q + 1], P[q + 2]]; });
      ax = v[1][0] - v[0][0]; ay = v[1][1] - v[0][1]; az = v[1][2] - v[0][2]; bx = v[2][0] - v[0][0]; by = v[2][1] - v[0][1]; bz = v[2][2] - v[0][2];
      nx = ay * bz - az * by; ny = az * bx - ax * bz; nz = ax * by - ay * bx; nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      lz = 0.5 + 0.5 * Math.abs((nx * Lz[0] + ny * Lz[1] + nz * Lz[2]) / nl) * ((nx * Lz[0] + ny * Lz[1] + nz * Lz[2]) > 0 ? 1 : 0.45);
      v = v.map(function (p) { var xr = p[0] * ca + p[2] * sa, zr = -p[0] * sa + p[2] * ca; x0 = Math.min(x0, xr); x1 = Math.max(x1, xr); y0 = Math.min(y0, p[1] * ct - zr * st); y1 = Math.max(y1, p[1] * ct - zr * st); return [xr, p[1] * ct - zr * st, p[1] * st + zr * ct]; });
      T.push([v[0][2] + v[1][2] + v[2][2], v, cor, lz]);
    }
    m.geometry.dispose();
  });
  if (!T.length) return '';
  T.sort(function (a, b) { return a[0] - b[0]; });
  e = (S - 14) / Math.max(x1 - x0, y1 - y0, 0.05); ox = S / 2 - (x0 + x1) / 2 * e; oy = S / 2 + (y0 + y1) / 2 * e;
  T.forEach(function (t) {
    var v = t[1], c = t[2], f = t[3], cs = 'rgba(' + Math.round(c[0] * f) + ',' + Math.round(c[1] * f) + ',' + Math.round(c[2] * f) + ',' + c.a + ')';
    g.fillStyle = cs; g.strokeStyle = cs; g.lineWidth = 0.7; g.beginPath(); g.moveTo(ox + v[0][0] * e, oy - v[0][1] * e); g.lineTo(ox + v[1][0] * e, oy - v[1][1] * e); g.lineTo(ox + v[2][0] * e, oy - v[2][1] * e); g.closePath(); g.fill(); if (c.a === 1) g.stroke();
  });
  try { return cv.toDataURL('image/png'); } catch (x) { return ''; }
}
function bombearMinis() {                                             // uma miniatura por quadro, primeiro as da categoria aberta
  var fila = [], aberta = [], k;
  if (S3.bomba || !S3.pronto || S3.modo !== 'moveis' || S3.sel || !S3.casa) return;
  CATEGORIAS.forEach(function (c) { c[2].forEach(function (q) { if (S3.minis[q] === undefined && fila.indexOf(q) < 0 && aberta.indexOf(q) < 0) (c[0] === (S3.cat || 'sala') ? aberta : fila).push(q); }); });
  fila = aberta.concat(fila);                                          // na ordem em que aparecem: os primeiros cartões da categoria aberta ficam prontos primeiro
  if (!fila.length) return;
  k = fila[0];
  S3.bomba = setTimeout(function () { S3.bomba = 0; if (!S3.casa || !S3.pronto) return; try { S3.minis[k] = miniaturaDe(k); } catch (e) { S3.minis[k] = ''; } if (S3.ui && S3.minis[k]) S3.ui.miniatura(k, S3.minis[k]); bombearMinis(); }, 30);
}
function corDoComodo(G) { var c = '', aId = S3.casa.an[G.andar].id; S3.deco.cores.forEach(function (e) { if (e.t === 1 && e.r === G.reg && (e.a === '*' || e.a === aId)) c = e.c; }); return c; }
function trocarModo(m) {
  var tinha = S3.sel || S3.pint;
  S3.modo = m && m !== S3.modo ? m : null; S3.pint = null; S3.pego = null; S3.levar = false; if (S3.ui) S3.ui.rotulo(null);
  if (S3.sel) { S3.sel = null; aplicarItens(); } else if (tinha) desenharSel();
  folhaDoModo(); S3.motor.sujar();
}
function pintarCor(id) {
  var casa = S3.casa, D = S3.deco, G = S3.pint && casa.grupos[S3.pint.g], aId, ref;
  if (!G || (id !== '' && !COR[id])) return;
  aId = casa.an[G.andar].id;
  if (S3.pint.todo) {
    D.cores = D.cores.filter(function (e) { return !(e.r === G.reg && (G.reg === '#fora' || e.a === aId)); });
    if (id) D.cores.push({ a: G.reg === '#fora' ? '*' : aId, r: G.reg, t: 1, c: id });
  } else {
    D.cores = D.cores.filter(function (e) { return e.t === 1 || !(e.r === G.reg && e.a === aId && grupoDaCor(casa, e, G.andar) === S3.pint.g); });
    ref = refDe(casa, G.andar, G.reg) || [0, 0];
    if (id || corDoComodo(G)) D.cores.push({ a: aId, r: G.reg, n: [+G.n[0].toFixed(2), +G.n[1].toFixed(2)], p: [+(G.p[0] - ref[0]).toFixed(2), +(G.p[1] - ref[1]).toFixed(2)], L: +G.L.toFixed(2), c: id });
  }
  if (D.cores.length > MAX_CORES) D.cores = D.cores.slice(-MAX_CORES);
  aplicarCores(); emitirDeco(); folhaDoModo();
}
function olharPara(it) {                                             // vira a pessoa para o móvel e o deixa na metade de cima da tela (no celular a folha cobre a de baixo)
  var P = S3.passeio, d = hyp(it.x - P.x, it.y - P.y), pc = PECAS[it.k];
  if (!P || P.escada || d < 0.25) return;
  P.yaw = Math.atan2(it.y - P.y, it.x - P.x); P.pitch = clamp(Math.atan2(it.a * ALT.andar + (it.z || 0) + (pc.alt || 0.9) * 0.6 - (P.z + ALT.olhos), d) - 0.2, -1.15, 0.5);
}
function porPeca(k) {
  var P = S3.passeio, casa = S3.casa, pc = PECAS[k], A = casa.an[P.andar], reg = A && A.regiaoEm(P.x, P.y), it, dist, j, ang, ok = false;
  if (!pc || !pc.tam) return;
  if (!reg || P.escada) { S3.ui.aviso('Vá para dentro de um cômodo para pôr o móvel.'); return; }
  if (S3.itens.length >= MAX_ITENS) { S3.ui.aviso('Já há móveis demais. Remova algum antes de pôr outro.'); return; }
  it = { k: k, a: P.andar, r: reg.id, x: 0, y: 0, g: ((Math.round((P.yaw * 180 / Math.PI + 180) / 90) * 90) % 360 + 360) % 360, w: pc.tam[0], d: pc.tam[1], oculto: false };
  if (pc.modelos && !pc.sofa) it.m = 1;
  it.z = 0; it.em = '';
  if (pc.teto) {                                                      // peça de teto: nasce no teto, um passo à frente de quem olha
    it.z = ALT.pe - pc.alt; it.x = P.x + Math.cos(P.yaw) * 0.7; it.y = P.y + Math.sin(P.yaw) * 0.7; if (!podeFicar(casa, it, S3.itens)) { it.x = P.x; it.y = P.y; }
    materializar(); it.e = entradaDe(casa, it); S3.deco.moveis.push(it.e); S3.itens.push(it); S3.sel = it; aplicarItens(); emitirDeco(); folhaDoModo(); return;
  }
  if (pc.parede) {                                                    // peça de parede: vai para a parede para onde a pessoa olha
    var R = raioDaTela(0, 0.12), w = tocarParede(R, P.andar), q0;
    if (!w) { S3.ui.aviso('Olhe para uma parede para pendurar a peça.'); return; }
    q0 = (R.o[0] + R.d[0] * w.t - w.u.a[0]) * w.u.t[0] + (R.o[1] + R.d[1] * w.t - w.u.a[1]) * w.u.t[1];
    [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3].forEach(function (dq) { if (!ok) ok = porNaParede(casa, it, w.u, q0 + dq, pc.parede - pc.alt / 2); });
    if (!ok) { S3.ui.aviso('Não coube nesse trecho de parede. Olhe para um trecho livre.'); return; }
    materializar(); it.e = entradaDe(casa, it); S3.deco.moveis.push(it.e); S3.itens.push(it); S3.sel = it; aplicarItens(); emitirDeco(); folhaDoModo(); return;
  }
  var tent = [], d0 = pc.chao ? 0.4 : 0.9 + pc.tam[1] / 2, perto = Math.max(0.45, pc.tam[1] / 2 + 0.38), vez, q;       // tapete pode nascer debaixo dos pés: cabe em quarto pequeno
  for (dist = d0; dist <= 3.4; dist += 0.25) tent.push(dist);
  for (dist = d0 - 0.1; dist >= perto; dist -= 0.1) tent.push(dist);    // cômodo apertado: tenta também mais perto de quem põe (sem pisar nos pés)
  for (vez = 0; vez < 2 && !ok; vez++) for (q = 0; q < tent.length && !ok; q++) for (j = 0; j < 9 && !ok; j++) {       // 1ª vez: só no cômodo em que a pessoa está; 2ª: onde couber por perto
    dist = tent[q]; ang = P.yaw + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.32; it.x = P.x + Math.cos(ang) * dist; it.y = P.y + Math.sin(ang) * dist; ok = podeFicar(casa, it, S3.itens) && (vez > 0 || A.regiaoEm(it.x, it.y) === reg);
    if (!ok && pc.pequeno && (vez > 0 || A.regiaoEm(it.x, it.y) === reg)) { var ap = topoDe(casa, it, it.x, it.y); if (ap && !S3.itens.some(function (o) { return !o.oculto && o.a === it.a && (o.z || 0) > 0 && !o.pa && Math.abs(o.z - ap.z) < 0.03 && retSobre(it, ap.x, ap.y, ap.g, o); })) { it.x = ap.x; it.y = ap.y; it.g = ap.g; it.z = ap.z; it.em = ap.sup ? ap.sup.id : ''; it.ef = ap.fixo ? 1 : 0; ok = true; } }   // peça pequena: pode nascer em cima do que está à frente
  }
  if (!ok) { S3.ui.aviso('Não coube aqui. Vá para um lugar com mais espaço livre à frente.'); return; }
  materializar(); it.e = entradaDe(casa, it); S3.deco.moveis.push(it.e); S3.itens.push(it); S3.sel = it; olharPara(it);
  aplicarItens(); emitirDeco(); folhaDoModo();
}
function gravar(it) { var e = entradaDe(S3.casa, it), k; if (!it.e) { it.e = e; S3.deco.moveis.push(e); } else { for (k in it.e) delete it.e[k]; for (k in e) it.e[k] = e[k]; } }
function mudouItem(it) { materializar(); gravar(it); dependentes(it).forEach(gravar); emitirDeco(); }
var TXT_MOTIVO = { vao: 'Porta ou janela no caminho', canto: 'Não cabe nessa parede', parede: 'Encostou na parede', fixo: 'Encostou num móvel fixo', movel: 'Encostou em outro móvel', porta: 'Na frente da porta não pode', escada: 'Na escada não pode' };
/* leva o móvel para outro cômodo do mesmo andar: o lugar livre mais perto do meio dele; a pessoa vai junto para ver */
function levarPara(it, id) {
  var casa = S3.casa, A = casa.an[it.a], reg = regiaoDe(casa, it.a, id), P = S3.passeio, c, cand = [], x, y, k, g, x0 = it.x, y0 = it.y, g0 = it.g, r0 = it.r;
  if (!reg) return false;
  c = reg.rotulo && A.regiaoEm(reg.rotulo[0], reg.rotulo[1]) === reg ? reg.rotulo : [(reg.cx.x0 + reg.cx.x1) / 2, (reg.cx.y0 + reg.cx.y1) / 2];
  for (x = reg.cx.x0 + 0.1; x < reg.cx.x1; x += 0.2) for (y = reg.cx.y0 + 0.1; y < reg.cx.y1; y += 0.2) if (A.regiaoEm(x, y) === reg) cand.push([hyp(x - c[0], y - c[1]), x, y]);
  cand.sort(function (p, q) { return p[0] - q[0]; });
  for (k = 0; k < cand.length; k++) for (g = 0; g < 2; g++) {
    it.x = cand[k][1]; it.y = cand[k][2]; it.g = (g0 + g * 90) % 360;
    if (podeFicar(casa, it, S3.itens)) {
      it.r = id; P.irPara(it.a, id);
      olharPara(it);
      return true;
    }
  }
  it.x = x0; it.y = y0; it.g = g0; it.r = r0; return false;
}
/* arrastar: tenta o lugar pedido; se não der, escorrega na parede; se o dedo já está em outro cômodo e há porta onde o móvel passe, ele muda de cômodo */
function moverSel(x, y) {
  var casa = S3.casa, sel = S3.sel, x0 = sel.x, y0 = sel.y, z0 = sel.z || 0, em0 = sel.em || '', ef0 = sel.ef || 0, ap, r;
  S3.emCima = '';
  if (sel.pa) return false;
  if (PECAS[sel.k].pequeno) {
    ap = topoDe(casa, sel, x, y);
    if (ap) {
      if (S3.itens.some(function (o) { return o !== sel && !o.oculto && o.a === sel.a && (o.z || 0) > 0 && !o.pa && Math.abs(o.z - ap.z) < 0.03 && retSobre(sel, ap.x, ap.y, ap.g, o); })) { S3.motivo = 'movel'; return false; }
      sel.x = ap.x; sel.y = ap.y; sel.g = ap.g; sel.z = ap.z; sel.em = ap.sup ? ap.sup.id : ''; sel.ef = ap.fixo ? 1 : 0; S3.motivo = ''; S3.emCima = 'Em cima: ' + (ap.sup ? PECAS[ap.sup.k].nome.toLowerCase() : 'bancada'); return true;
    }
    sel.z = 0; sel.em = ''; sel.ef = 0;
  }
  r = moverChao(x, y);
  if (!r && PECAS[sel.k].pequeno) { sel.z = z0; sel.em = em0; sel.ef = ef0; }
  if (r && (sel.x !== x0 || sel.y !== y0)) levarDeps(sel, x0, y0, sel.g);
  return r;
}
function moverChao(x, y) {
  var casa = S3.casa, sel = S3.sel, A = casa.an[sel.a], x0 = sel.x, y0 = sel.y, alvo, de, porta, motivo;
  sel.x = x; sel.y = y;
  if (podeFicar(casa, sel, S3.itens)) return true;
  motivo = S3.motivo;
  alvo = A.regiaoEm(x, y); de = A.regiaoEm(x0, y0);
  if (alvo && de && alvo !== de) {                                      // o dedo já está em outro cômodo: passa se houver porta entre os dois onde o móvel caiba
    porta = A.vaos.some(function (o) { return o.passa && ((o.ladoP === alvo && o.ladoN === de) || (o.ladoP === de && o.ladoN === alvo)) && (o.q1 - o.q0) >= Math.min(sel.w, sel.d) + 0.02; });
    if (porta && encaixar(casa, sel, S3.itens, 0.6) && A.regiaoEm(sel.x, sel.y) === alvo) { S3.motivo = ''; return true; }
    sel.x = x0; sel.y = y0; S3.motivo = porta ? motivo : 'passa'; return false;
  }
  sel.y = y0; if (podeFicar(casa, sel, S3.itens)) { S3.motivo = motivo; return true; }
  sel.x = x0; sel.y = y; if (podeFicar(casa, sel, S3.itens)) { S3.motivo = motivo; return true; }
  sel.y = y0; S3.motivo = motivo; return false;
}
function rotularSel() {                                               // etiqueta curta junto do móvel: o cômodo onde ele está, ou em que encostou
  var sel = S3.sel, ui = S3.ui, reg, v, r, t;
  if (!ui) return; if (!sel || !S3.pego) { ui.rotulo(null); return; }
  reg = S3.casa.an[sel.a].regiaoEm(sel.x, sel.y);
  t = S3.motivo === 'passa' ? 'Não passa por essa porta' : TXT_MOTIVO[S3.motivo] || S3.emCima || (S3.canto && sel.pa ? 'Fim da parede' : reg ? reg.nome : sel.pa ? 'Parede de fora' : '');
  v = new T3.Vector3(sel.x, sel.a * ALT.andar + (sel.z || 0) + (PECAS[sel.k].alt || 0.9) + 0.12, -sel.y).project(S3.motor.camera); r = ui.tela.getBoundingClientRect();
  ui.rotulo(t, (v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height);
}
function acaoDeco(nome, d) {                                          // devolve true se a ação era daqui
  var sel = S3.sel, pc = sel ? PECAS[sel.k] : null, g0, i;
  if (nome === 'modo') trocarModo(S3.foco ? null : d);                 // em tela cheia não se entra em modo nenhum
  else if (nome === 'pintar-alvo') { if (S3.pint) { S3.pint.todo = !!d; folhaDoModo(); } }
  else if (nome === 'pintar-cor') pintarCor(d);
  else if (nome === 'movel-cat') { S3.cat = d; folhaDoModo(); }
  else if (nome === 'movel-por') porPeca(d);
  else if (nome === 'movel-soltar') { S3.levar = false; S3.sel = null; aplicarItens(); S3.passeio.desencalhar(); folhaDoModo(); }
  else if (nome === 'movel-originais') { S3.deco.moveis = null; S3.sel = null; resolverItens(); aplicarItens(); S3.passeio.desencalhar(); emitirDeco(); folhaDoModo(); }
  else if (nome === 'movel-cor' && sel && paletaDe(pc, sel.m)) { if (sel.c === d || !corDaPeca(pc, sel.m, d)) delete sel.c; else sel.c = String(d); mudouItem(sel); desenharSel(); folhaDoModo(); }   // tocar de novo na mesma amostra volta à cor original
  else if (nome === 'deco-desfazer') voltarDeco(false);
  else if (nome === 'deco-refazer') voltarDeco(true);
  else if ((nome === 'movel-girar' || nome === 'movel-giro') && sel) {                 // girar: passos de 15° pelos botões, ou o ângulo da régua; sem espaço, não gira
    if (sel.pa) return true;
    g0 = sel.g; i = pc.alinha && sel.em ? 6 : 1;                         // o computador em cima da mesa gira de quarto em quarto de volta
    sel.g = nome === 'movel-giro' ? ((Math.round(+d || 0) % 360) + 360) % 360 : (((sel.g + (typeof d === 'number' ? d : 15) * i) % 360) + 360) % 360;
    if ((sel.z || 0) > 0 && !cabeNoApoio(sel)) { sel.g = g0; S3.ui.aviso('Girado assim não cabe em cima deste móvel.'); if (nome === 'movel-giro') folhaDoModo(); return true; }
    if (!podeFicar(S3.casa, sel, S3.itens)) { sel.g = g0; S3.ui.aviso('Não há espaço para girar aqui. Afaste o móvel da parede.'); if (nome === 'movel-giro') folhaDoModo(); return true; }
    levarDeps(sel, sel.x, sel.y, g0); desenharSel(); if (nome === 'movel-girar') { mudouItem(sel); folhaDoModo(); }
  } else if (nome === 'movel-giro-fim' && sel) { mudouItem(sel); folhaDoModo(); }
  else if (nome === 'movel-empurra' && sel && d) {                                    // 1 cm por toque, no sentido da tela (pelo eixo da casa mais perto de para onde a pessoa olha)
    var P = S3.passeio, fx = Math.cos(P.yaw), fy = Math.sin(P.yaw), x0 = sel.x, y0 = sel.y;
    if (Math.abs(fx) > Math.abs(fy)) { fx = fx > 0 ? 1 : -1; fy = 0; } else { fy = fy > 0 ? 1 : -1; fx = 0; }
    if (sel.pa) {                                                     // na parede: ← → ao longo dela, ↑ ↓ sobe e desce
      var up = faceDaParede(S3.casa, sel.a, sel.x - sel.pn[0] * sel.d / 2, sel.y - sel.pn[1] * sel.d / 2, sel.pn), sg;
      if (!up) return true;
      sg = (Math.sin(P.yaw) * up.t[0] - Math.cos(P.yaw) * up.t[1]) >= 0 ? 1 : -1;
      if (!porNaParede(S3.casa, sel, up, (sel.x - up.a[0]) * up.t[0] + (sel.y - up.a[1]) * up.t[1] + d[0] * 0.01 * sg, sel.z + d[1] * 0.01)) { S3.ui.aviso(TXT_MOTIVO[S3.motivo] || 'Encostou em algo'); return true; }
      desenharSel(); return true;
    }
    if ((sel.z || 0) > 0) { if (!moverSel(sel.x + (fy * d[0] + fx * d[1]) * 0.01, sel.y + (-fx * d[0] + fy * d[1]) * 0.01)) S3.ui.aviso(TXT_MOTIVO[S3.motivo] || 'Encostou em algo'); desenharSel(); return true; }
    sel.x += (fy * d[0] + fx * d[1]) * 0.01; sel.y += (-fx * d[0] + fy * d[1]) * 0.01;
    if (!podeFicar(S3.casa, sel, S3.itens)) { sel.x = x0; sel.y = y0; S3.ui.aviso(TXT_MOTIVO[S3.motivo] || 'Encostou em algo'); return true; }
    levarDeps(sel, x0, y0, sel.g); desenharSel();
  } else if (nome === 'movel-empurra-fim' && sel) mudouItem(sel);
  else if (nome === 'movel-duplicar' && sel) {
    if (sel.pa) {                                                    // peça de parede: outra igual ao lado, na mesma parede e na mesma altura
      var ud = faceDaParede(S3.casa, sel.a, sel.x - sel.pn[0] * sel.d / 2, sel.y - sel.pn[1] * sel.d / 2, sel.pn), nv = { k: sel.k, a: sel.a, r: sel.r, x: 0, y: 0, g: sel.g, w: sel.w, d: sel.d, oculto: false, z: sel.z, pa: 1, pn: sel.pn, em: '' }, qd, okd = false;
      if (sel.m) nv.m = sel.m; if (sel.c) nv.c = sel.c; if (sel.h) nv.h = sel.h;
      if (S3.itens.length >= MAX_ITENS) { S3.ui.aviso('Já há móveis demais. Remova algum antes de pôr outro.'); return true; }
      if (ud) { qd = (sel.x - ud.a[0]) * ud.t[0] + (sel.y - ud.a[1]) * ud.t[1]; [sel.w + 0.05, -sel.w - 0.05, 2 * sel.w + 0.1, -2 * sel.w - 0.1].forEach(function (dq) { if (!okd && qd + dq > sel.w / 2 && qd + dq < ud.comp - sel.w / 2) okd = porNaParede(S3.casa, nv, ud, qd + dq, sel.z); }); }
      if (!okd) { S3.ui.aviso('Não coube outra igual nessa parede.'); return true; }
      materializar(); nv.e = entradaDe(S3.casa, nv); S3.deco.moveis.push(nv.e); S3.itens.push(nv); S3.sel = nv; aplicarItens(); emitirDeco(); folhaDoModo(); return true;
    }
    if ((sel.z || 0) > 0 && !pc.teto) {                             // peça em cima de um tampo: outra igual ao lado, no mesmo tampo; se não couber, no chão ali perto
      var nd = { k: sel.k, a: sel.a, r: sel.r, x: 0, y: 0, g: sel.g, w: sel.w, d: sel.d, oculto: false, z: 0, em: '' }, ed = eixosItem(sel), okz = false;
      if (sel.m) nd.m = sel.m; if (sel.c) nd.c = sel.c;
      if (S3.itens.length >= MAX_ITENS) { S3.ui.aviso('Já há móveis demais. Remova algum antes de pôr outro.'); return true; }
      [[sel.w + 0.03, 0], [-sel.w - 0.03, 0], [0, sel.d + 0.03], [0, -sel.d - 0.03]].forEach(function (q) {
        var ap = okz ? null : topoDe(S3.casa, nd, sel.x + ed.l[0] * q[0] + ed.f[0] * q[1], sel.y + ed.l[1] * q[0] + ed.f[1] * q[1]);
        if (ap && Math.abs(ap.z - sel.z) < 0.03 && !S3.itens.some(function (o) { return !o.oculto && o.a === nd.a && (o.z || 0) > 0 && !o.pa && Math.abs(o.z - ap.z) < 0.03 && retSobre(nd, ap.x, ap.y, ap.g, o); })) { nd.x = ap.x; nd.y = ap.y; nd.g = ap.g; nd.z = ap.z; nd.em = ap.sup ? ap.sup.id : ''; okz = true; }
      });
      if (!okz) { nd.x = sel.x; nd.y = sel.y; okz = encaixar(S3.casa, nd, S3.itens, 2.2); }
      if (!okz) { S3.ui.aviso('Não coube outro igual aqui perto.'); return true; }
      materializar(); nd.e = entradaDe(S3.casa, nd); S3.deco.moveis.push(nd.e); S3.itens.push(nd); S3.sel = nd; aplicarItens(); emitirDeco(); folhaDoModo(); return true;
    }
    if (S3.itens.length >= MAX_ITENS) { S3.ui.aviso('Já há móveis demais. Remova algum antes de pôr outro.'); return true; }
    var e = eixosItem(sel), novo = { k: sel.k, a: sel.a, r: sel.r, x: 0, y: 0, g: sel.g, w: sel.w, d: sel.d, oculto: false }, ok = false;
    if (sel.m) novo.m = sel.m; if (sel.c) novo.c = sel.c; if (pc.teto) novo.z = sel.z;
    [[sel.w + 0.05, 0], [-sel.w - 0.05, 0], [0, sel.d + 0.05], [0, -sel.d - 0.05]].forEach(function (q) { if (ok) return; novo.x = sel.x + e.l[0] * q[0] + e.f[0] * q[1]; novo.y = sel.y + e.l[1] * q[0] + e.f[1] * q[1]; ok = podeFicar(S3.casa, novo, S3.itens); });
    if (!ok) { novo.x = sel.x; novo.y = sel.y; ok = encaixar(S3.casa, novo, S3.itens, 2.2); }
    if (!ok) { S3.ui.aviso('Não coube outro igual aqui perto.'); return true; }
    materializar(); novo.e = entradaDe(S3.casa, novo); S3.deco.moveis.push(novo.e); S3.itens.push(novo); S3.sel = novo; olharPara(novo); aplicarItens(); emitirDeco(); folhaDoModo();
  } else if (nome === 'movel-levar' && sel) {
    if (sel.pa || (sel.z || 0) > 0) return true;
    if (!d) { S3.levar = !S3.levar; folhaDoModo(); return true; }
    var lx = sel.x, ly = sel.y, lg = sel.g;
    if (!levarPara(sel, d)) { S3.ui.aviso('Não achei lugar livre para ele nesse cômodo.'); return true; }
    levarDeps(sel, lx, ly, lg);
    S3.levar = false; mudouItem(sel); aplicarItens(); folhaDoModo();
  } else if (nome === 'movel-modelo' && sel && pc.modelos) { sel.m = ((sel.m || S3.sofa || 1) % pc.modelos.length) + 1; if (sel.c && !corDaPeca(pc, sel.m, sel.c)) delete sel.c; mudouItem(sel); desenharSel(); folhaDoModo(); }
  else if (nome === 'movel-remover' && sel) {
    var deps = dependentes(sel); materializar(); i = S3.itens.indexOf(sel); if (i >= 0) S3.itens.splice(i, 1); i = S3.deco.moveis.indexOf(sel.e); if (i >= 0) S3.deco.moveis.splice(i, 1); S3.sel = null;
    deps.forEach(function (o) { o.z = 0; o.em = ''; o.ef = 0; if (!podeFicar(S3.casa, o, S3.itens)) encaixar(S3.casa, o, S3.itens, 1.5); gravar(o); });   // o que estava em cima desce para o chão ali perto
    aplicarItens(); emitirDeco(); folhaDoModo(); }
  else return false;
  return true;
}
/* gestos da tela nos modos: toque curto escolhe parede ou móvel; arrastar um móvel selecionado muda o lugar dele */
function agarrar(it, R) {                                             // guarda de onde o móvel foi pego, para ele não pular para baixo do dedo
  var c, w, u;
  S3.emCima = ''; S3.canto = false;
  if (it.pa) { w = tocarParede(R, it.a); u = w ? w.u : null; S3.pego = { ds: u && u.n[0] * it.pn[0] + u.n[1] * it.pn[1] > 0.9 ? clamp(((it.x - u.a[0]) * u.t[0] + (it.y - u.a[1]) * u.t[1]) - ((R.o[0] + R.d[0] * w.t - u.a[0]) * u.t[0] + (R.o[1] + R.d[1] * w.t - u.a[1]) * u.t[1]), -1.5, 1.5) : 0, x0: it.x, y0: it.y }; S3.motivo = ''; return true; }
  c = chaoSob(R, it.a, it.z); if (!c) return false;
  S3.pego = { dx: clamp(it.x - c[0], -1.2, 1.2), dy: clamp(it.y - c[1], -1.2, 1.2), x0: it.x, y0: it.y }; S3.motivo = ''; return true;
}
var GESTO = {
  toque: function (nx, ny) {
    var P = S3.passeio, R, w, m, G;
    if (!S3.pronto || !S3.modo || !P || !S3.casa) return;
    R = raioDaTela(nx, ny); w = tocarParede(R, P.andar);
    if (S3.modo === 'pintar') {
      if (w && w.u.g >= 0) { S3.pint = { g: w.u.g, todo: false }; desenharSel(); folhaDoModo(); S3.motor.sujar(); return; }
      S3.ui.aviso(w ? 'Azulejo não é pintado. Toque numa parede de tinta.' : 'Piso e teto não são pintados. Toque numa parede.');
      if (S3.pint) { S3.pint = null; desenharSel(); folhaDoModo(); } else trocarModo(null);
    } else {
      m = tocarItem(R, P.andar, w ? w.t : 1e9);
      if (m) { if (m.it !== S3.sel) { S3.sel = m.it; aplicarItens(); folhaDoModo(); } return; }
      if (S3.sel) { S3.sel = null; aplicarItens(); P.desencalhar(); folhaDoModo(); } else trocarModo(null);
    }
  },
  pegar: function (nx, ny) {
    var P = S3.passeio, sel = S3.sel, R, m, c;
    if (!S3.pronto || S3.modo !== 'moveis' || !sel || !P) return false;
    R = raioDaTela(nx, ny); m = tocarItem(R, P.andar);
    if (!m || m.it !== sel || !agarrar(sel, R)) return false;
    rotularSel(); return true;
  },
  /* toque longo (~240 ms) num móvel: já pega para arrastar, mesmo fora do modo Móveis (menos em Pintar e em tela cheia) */
  longo: function (nx, ny) {
    var P = S3.passeio, R, w, m, c;
    if (!S3.pronto || S3.foco || S3.modo === 'pintar' || !P || !S3.casa || P.escada) return false;
    R = raioDaTela(nx, ny); w = tocarParede(R, P.andar); m = tocarItem(R, P.andar, w ? w.t + 0.4 : 1e9);
    if (!m) return false;
    S3.modo = 'moveis'; S3.pint = null; S3.levar = false;
    if (S3.sel !== m.it) { S3.sel = m.it; aplicarItens(); }
    if (!agarrar(m.it, R)) S3.pego = { dx: 0, dy: 0, ds: 0, x0: m.it.x, y0: m.it.y };
    desenharSel(); folhaDoModo(); rotularSel(); S3.motor.sujar(); return true;
  },
  ocupado: function () { return S3.modo === 'pintar' || !!S3.sel; },
  /* toque duplo no chão: a pessoa anda até lá (para em parede e em móvel). Não vale em Pintar nem com móvel selecionado */
  duplo: function (nx, ny) {
    var P = S3.passeio, R, w, m, c, tc;
    if (!S3.pronto || S3.modo === 'pintar' || S3.sel || !P || !S3.casa || P.escada) return false;
    R = raioDaTela(nx, ny); c = chaoSob(R, P.andar); if (!c) return false;
    tc = hyp(c[0] - R.o[0], c[1] - R.o[1]); w = tocarParede(R, P.andar); m = tocarItem(R, P.andar);
    if ((w && w.t * hyp(R.d[0], R.d[1]) < tc - 0.05) || (m && m.t * hyp(R.d[0], R.d[1]) < tc - 0.05) || !S3.casa.an[P.andar].regiaoEm(c[0], c[1])) return false;
    P.destino = { x: c[0], y: c[1], parado: 0 }; return true;
  },
  arrastar: function (nx, ny) {
    var sel = S3.sel, pg = S3.pego, c, x0, y0;
    if (!sel || !pg) return;
    x0 = sel.x; y0 = sel.y; S3.canto = false;
    if (sel.pa) {                                                     // peça de parede: corre ao longo da parede que o dedo aponta (a altura fica; sobe e desce pelas setas)
      var Rw = raioDaTela(nx, ny), w = tocarParede(Rw, sel.a), z0 = sel.z;
      if (w) {
        var hx = Rw.o[0] + Rw.d[0] * w.t, hy = Rw.o[1] + Rw.d[1] * w.t, ua = faceDaParede(S3.casa, sel.a, sel.x - sel.pn[0] * sel.d / 2, sel.y - sel.pn[1] * sel.d / 2, sel.pn), sv = [sel.x, sel.y, sel.g, sel.r, sel.pn], okN;
        if (ua && w.u !== ua) {                                       // o dedo passou para outra parede: só muda de parede se a peça couber inteira lá; senão para no canto da dela
          okN = porNaParede(S3.casa, sel, w.u, (hx - w.u.a[0]) * w.u.t[0] + (hy - w.u.a[1]) * w.u.t[1], z0);
          if (!okN || S3.canto) { sel.x = sv[0]; sel.y = sv[1]; sel.g = sv[2]; sel.r = sv[3]; sel.pn = sv[4]; S3.canto = false; porNaParede(S3.casa, sel, ua, (hx - ua.a[0]) * ua.t[0] + (hy - ua.a[1]) * ua.t[1], z0); S3.canto = true; S3.motivo = ''; }
        } else porNaParede(S3.casa, sel, w.u, (hx - w.u.a[0]) * w.u.t[0] + (hy - w.u.a[1]) * w.u.t[1] + (pg.ds || 0), z0);
      }
      if (sel.x !== x0 || sel.y !== y0) desenharSel(); rotularSel(); return;
    }
    c = chaoSob(raioDaTela(nx, ny), sel.a, sel.z); if (!c) return;
    moverSel(c[0] + pg.dx, c[1] + pg.dy);
    if (sel.x !== x0 || sel.y !== y0) desenharSel();
    rotularSel();
  },
  soltar: function () { var sel = S3.sel, pg = S3.pego; S3.pego = null; S3.motivo = ''; S3.emCima = ''; S3.canto = false; rotularSel(); if (sel) desenharSel(); if (sel && pg && (Math.abs(sel.x - pg.x0) + Math.abs(sel.y - pg.y0) > 0.005)) { mudouItem(sel); folhaDoModo(); } }
};

/* =====================================================================================================
   9. API pública: Planta.tresd.abrir / atualizar / fechar / aoEvento
   ===================================================================================================== */
var S3 = { cont: null, ui: null, motor: null, passeio: null, casa: null, estado: null, pendente: null, aberto: false, carregando: false, pronto: false, erro: null,
  ouvintes: [], noite: false, sofa: 1, pedido: 'auto', forcar: false, andarPedido: 0, primeira: true, obs: null, fraco: false, tarefa: null, refazendo: null, fase: '', fatias: { pior: 0, onde: '' },
  deco: null, itens: [], sel: null, pint: null, pego: null, modo: null, cat: 'sala', assinatura: '', matMarca: null, hist: [], refaz: [], ultimo: '', motivo: '', levar: false, minis: {}, bomba: 0, seq: 0, emCima: '', canto: false, matBase: null };
function assinar(estado) { try { return JSON.stringify(estado.andares); } catch (e) { return ''; } }   // só a geometria: se não mudou, não remonta a casa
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
  var ass = assinar(estado), casa = yield* levantarCasa(estado), tc, tv, atlas;
  if (prog) prog(0.4);
  casa.campo = yield* calcularCampos(casa);
  if (prog) prog(0.8);
  luminarias(casa); yield;
  atlas = yield* atlasLuminarias(casa);
  montarCasa(casa); yield;
  tv = new T3.CanvasTexture(atlas); tv.flipY = false; tv.minFilter = tv.magFilter = T3.LinearFilter; tv.generateMipmaps = false;
  tc = new T3.DataTexture(casa.campo.dados, casa.campo.W * 2, casa.campo.H, T3.RGBAFormat); tc.minFilter = tc.magFilter = T3.LinearFilter; tc.generateMipmaps = false; tc.needsUpdate = true;
  S3.motor.retirarCasa(); S3.motor.definirCasa(casa, tc, tv);
  S3.casa = casa; S3.assinatura = ass; S3.passeio.definirCasa(casa); S3.ui.definirCasa(casa, S3.passeio);
  agruparTintas(casa); if (!S3.deco) definirDeco(null);
  S3.sel = null; S3.pint = null; S3.pego = null; resolverItens(); aplicarItens(); aplicarCores(); folhaDoModo();   // decoração: cores e móveis por cima da casa nova
  if (prog) prog(1);
  return casa;
}
/* a escolha do sofá fica guardada no aparelho (se o navegador deixar; sem isso, vale o padrão) */
function lerSofa() { try { var v = window.localStorage.getItem('planta.tresd.sofa'); if (v !== null && /^[0-3]$/.test(v)) S3.sofa = +v; } catch (e) { /* sem armazenamento: segue com o padrão */ } }
function guardarSofa() { try { window.localStorage.setItem('planta.tresd.sofa', String(S3.sofa)); } catch (e) { /* idem */ } }
function acao(nome, d) {
  var P = S3.passeio, M = S3.motor, k;
  if (!S3.pronto || !P || !M || !S3.casa) return;
  if (acaoDeco(nome, d)) { M.sujar(); return; }
  if (nome === 'sofa') {                                                  // o modelo vale para todos os sofás sem modelo próprio; vai no deco (e no aparelho, de reserva)
    S3.sofa = typeof d === 'number' ? ((d % 4) + 4) % 4 : (S3.sofa + 1) % 4; S3.deco.sofa = S3.sofa; guardarSofa();
    if (S3.sel && PECAS[S3.sel.k].sofa && !FAZ_SOFA[S3.sel.m || S3.sofa]) S3.sel = null;
    aplicarItens(); P.desencalhar(); emitirDeco(); folhaDoModo();
  }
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
  definirDeco((S3.pendente || S3.estado || {}).deco);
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
  S3.carregando = true; S3.erro = null; lerSofa();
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
  if (S3.matMarca) { S3.matMarca.dispose(); S3.matMarca = null; }
  if (S3.matBase) { S3.matBase.dispose(); S3.matBase = null; }
  clearTimeout(S3.bomba); S3.bomba = 0; S3.minis = {};
  S3.ui = null; S3.motor = null; S3.passeio = null; S3.casa = null; S3.pronto = false; S3.carregando = false; S3.erro = null;
  S3.deco = null; S3.itens = []; S3.sel = null; S3.pint = null; S3.pego = null; S3.modo = null; S3.assinatura = ''; S3.hist = []; S3.refaz = []; S3.ultimo = ''; S3.levar = false;
}
function reiniciar() { var c = S3.cont, e = S3.estado, a = S3.aberto; desmontar(); S3.cont = null; if (a && c) abrir(c, e, {}); }
function abrir(cont, estado, opc) {
  if (!cont || !doc) return;
  if (estado) S3.estado = estado;
  S3.aberto = true;
  var ai = indiceAndar(S3.estado, opc && opc.andarId);
  if (S3.cont !== cont || !S3.ui) {
    desmontar(); S3.cont = cont; S3.andarPedido = ai;
    S3.ui = criarInterface(cont, acao); S3.ui.gesto = GESTO; S3.ui.foco(!!S3.foco);
    if (window.ResizeObserver) { S3.obs = new window.ResizeObserver(function () { if (S3.aberto) medir(); }); S3.obs.observe(cont); }
  }
  if (S3.pronto) {
    if (opc && opc.andarId && S3.passeio && S3.passeio.andar !== ai && !S3.passeio.escada) S3.passeio.inicio(ai);
    if (estado && !S3.refazendo && definirDeco(estado.deco)) aplicarDeco();   // a decoração pode ter mudado com a aba fechada (outro aparelho)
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
  var mudouDeco = definirDeco(estado.deco), ass = assinar(estado);
  if (!S3.refazendo && ass && ass === S3.assinatura) { if (mudouDeco) { aplicarDeco(); S3.motor.sujar(true); } return; }   // mesma planta: no máximo troca cores e móveis, sem remontar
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
/* tela cheia: o app avisa (ao ligar, ao desligar e depois de cada abrir). Ligado, some tudo menos a imagem, o controle de andar e a tela de
   espera; sai do modo Pintar/Móveis e solta a seleção, para um toque na tela só olhar. Não emite evento: quem manda é o app. */
function foco(ligado) {
  S3.foco = !!ligado;
  if (S3.foco && S3.pronto && S3.motor && S3.casa && (S3.modo || S3.sel || S3.pint)) { try { trocarModo(null); } catch (e) { S3.modo = null; S3.sel = null; S3.pint = null; } }
  if (S3.ui) S3.ui.foco(S3.foco);
}
Planta.tresd = {
  abrir: abrir, atualizar: atualizar, fechar: fechar, foco: foco,
  aoEvento: function (fn) { if (typeof fn === 'function') S3.ouvintes.push(fn); },
  /* ganchos de teste e depuração (não fazem parte do contrato) */
  depurar: {
    estado: function () {
      var P = S3.passeio, M = S3.motor;
      return { pronto: S3.pronto, aberto: S3.aberto, carregando: S3.carregando, erro: S3.erro, noite: S3.noite, pedido: S3.pedido, sofa: S3.sofa,
        mobilia: S3.casa ? S3.casa.mobilia : [], itens: S3.casa ? S3.casa.itens : [], modo: S3.modo, foco: !!S3.foco, minis: Object.keys(S3.minis).filter(function (k) { return S3.minis[k]; }).length, desfaz: [S3.hist.length, S3.refaz.length], destino: P && P.destino ? [P.destino.x, P.destino.y] : null,
        moveis: S3.itens.map(function (it) { return { k: it.k, a: it.a, r: it.r, x: +it.x.toFixed(3), y: +it.y.toFixed(3), g: it.g, w: it.w, d: it.d, m: it.m || 0, c: it.c || '', oculto: !!it.oculto, sel: it === S3.sel, id: it.id, z: +(it.z || 0).toFixed(3), em: it.em || '', pa: it.pa ? 1 : 0, h: it.h || 0 }; }),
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
    sofa: function (modelo) { acao('sofa', modelo); },
    /* etapa 2: decoração */
    deco: function () { return JSON.parse(JSON.stringify(S3.deco)); },
    paredes: function () { return S3.casa.grupos.map(function (G, i) { var u = G.us[0], at = null, a; S3.casa.grupo.children.forEach(function (m) { if (m.name === u.ch) at = m.geometry.attributes.color; }); a = at ? at.array : [1, 1, 1];
      return { i: i, andar: G.andar, reg: G.reg, n: G.n, p: [+G.p[0].toFixed(3), +G.p[1].toFixed(3)], L: +G.L.toFixed(3), cor: G.cor, faces: G.us.length, rgb: [+a[u.v0 * 3].toFixed(3), +a[u.v0 * 3 + 1].toFixed(3), +a[u.v0 * 3 + 2].toFixed(3)] }; }); },
    paraTela: function (x, y, z) { var M = S3.motor, r = S3.ui.tela.getBoundingClientRect(), v = new T3.Vector3(x, z, -y).project(M.camera); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, frente: v.z < 1 }; },
    pegar: function (id) { var it = S3.itens.filter(function (i) { return i.id === id && !i.oculto; })[0]; if (!it) return false; if (S3.modo !== 'moveis') trocarModo('moveis'); S3.sel = it; aplicarItens(); folhaDoModo(); return true; },   // o mesmo que tocar na peça
    moverSel: function (x, y) { var ok = S3.sel ? moverSel(x, y) : false; if (ok) { desenharSel(); mudouItem(S3.sel); } return { ok: ok, motivo: S3.motivo, x: S3.sel && S3.sel.x, y: S3.sel && S3.sel.y, r: S3.sel && S3.sel.r }; },
    /* conferência para os testes: peça de parede fora da parede, passando do teto ou em cima de porta/janela; peça de apoio no ar;
       móvel de chão na frente de janela mais baixa que ele. Devolve a lista dos problemas (vazia = tudo certo) */
    conferir: function () {
      var casa = S3.casa, out = [];
      S3.itens.forEach(function (it) {
        var pc = PECAS[it.k], A = casa.an[it.a], h = it.h || (pc && pc.alt) || 0, zb = it.a * ALT.andar, u, q, e, P = [], i, j, nu, nv, reg;
        if (it.oculto || !pc || !A) return;
        if (it.pa) {
          u = faceDaParede(casa, it.a, it.x - it.pn[0] * it.d / 2, it.y - it.pn[1] * it.d / 2, it.pn);
          if (!u) { out.push([it.id, it.k, 'sem parede']); return; }
          q = (it.x - u.a[0]) * u.t[0] + (it.y - u.a[1]) * u.t[1];
          if (q - it.w / 2 < -0.005 || q + it.w / 2 > u.comp + 0.005) out.push([it.id, it.k, 'passa da ponta da parede']);
          if (it.z < 0 || zb + it.z + h > u.z1 + 0.005) out.push([it.id, it.k, 'passa do teto']);
          if (u.vaos.some(function (v) { return q + it.w / 2 > v[0] + 0.005 && q - it.w / 2 < v[1] - 0.005 && zb + it.z + h > v[2] + 0.005 && zb + it.z < v[3] - 0.005; })) out.push([it.id, it.k, 'em cima de porta ou janela']);
          return;
        }
        if (pc.teto) { reg = A.regiaoEm(it.x, it.y); if (!reg || !reg.comodo || Math.abs(it.z + pc.alt - ALT.pe) > 0.01) out.push([it.id, it.k, 'fora do teto']); return; }
        if ((it.z || 0) > 0) { if (!it.em && !topoDe(casa, it, it.x, it.y, true)) out.push([it.id, it.k, 'no ar']); return; }
        if (pc.chao) return;
        e = eixosItem(it); nu = Math.max(2, Math.ceil(it.w / 0.1)); nv = Math.max(2, Math.ceil(it.d / 0.1));
        for (i = 0; i <= nu; i++) for (j = 0; j <= nv; j++) P.push([it.x + e.l[0] * (i / nu - 0.5) * it.w + e.f[0] * (j / nv - 0.5) * it.d, it.y + e.l[1] * (i / nu - 0.5) * it.w + e.f[1] * (j / nv - 0.5) * it.d]);
        A.vaos.forEach(function (v) {
          if (v.tipo === 'porta' || v.tipo === 'correr' || v.z0 === undefined || v.z0 >= Math.min(pc.alt - 0.02, 1.5)) return;      // portas: quem confere é podeFicar; a regra é para janela baixa (peitoril a menos de 1,5 m) e mais baixa que o móvel
          if (P.some(function (p) { var s = (p[0] - v.a[0]) * v.tx + (p[1] - v.a[1]) * v.ty, d = (p[0] - v.a[0]) * v.nx + (p[1] - v.a[1]) * v.ny; return s > 0.02 && s < v.larg - 0.02 && Math.abs(d) < 0.5; })) out.push([it.id, it.k, 'na frente da janela ' + v.id]);
        });
      });
      return out;
    },
    cabem: function () { return S3.itens.map(function (it) { return [it.k, it.r, podeFicar(S3.casa, it, null), podeFicar(S3.casa, it, S3.itens)]; }); },
    /* sobe para a placa tudo o que existe na cena (para contar geometrias e texturas sem depender do que está à vista) */
    subirTudo: function () { var M = S3.motor, f = M.forcar, g, r, n = 0; M.forcar = true; g = M.aquecer(); do { r = g.next(); n++; } while (!r.done && n < 200000); M.forcar = f; M.sujar(true); return M.renderer.info.memory; },
    /* de onde a pessoa começa em cada andar, que cômodos e áreas se alcançam andando? (com os móveis e sofás atuais) */
    alcance: function () {
      var c = S3.casa, P = S3.passeio, out = [];
      c.an.forEach(function (A, i) {
        var ini = i === 0 ? null : c.esc ? c.esc.cima : null, v = null, r, falta;
        if (i === 0) { A.vaos.forEach(function (o) { if (o.trancada && !v) v = o; }); ini = v ? [v.mx + v.nx * (v.ladoP ? 1 : -1) * 0.6, v.my + v.ny * (v.ladoP ? 1 : -1) * 0.6] : [P.x, P.y]; }
        if (!ini) ini = (A.regioes[0] && A.regioes[0].rotulo) || [P.x, P.y];
        r = P.alcance(i, ini[0], ini[1]); falta = A.regioes.filter(function (g) { return !r.regioes[g.id]; }).map(function (g) { return g.id; });
        out.push({ andar: A.id, celulas: r.celulas, falta: falta, escada: c.esc ? r.chega(i ? c.esc.cima[0] : c.esc.baixo[0], i ? c.esc.cima[1] : c.esc.baixo[1]) : null,
          portas: A.vaos.filter(function (o) { return o.passa; }).map(function (o) { var q = (o.q0 + o.q1) / 2, a = [o.a[0] + o.tx * q + o.nx * (o.d1 + 0.3), o.a[1] + o.ty * q + o.ny * (o.d1 + 0.3)], b = [o.a[0] + o.tx * q + o.nx * (o.d0 - 0.3), o.a[1] + o.ty * q + o.ny * (o.d0 - 0.3)]; return [o.id, r.chega(a[0], a[1]) && r.chega(b[0], b[1])]; }).filter(function (x) { return !x[1]; }).map(function (x) { return x[0]; }) });
      });
      return out;
    },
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

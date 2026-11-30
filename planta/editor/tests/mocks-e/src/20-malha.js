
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

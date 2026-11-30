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
var MAX_ITENS = 80, MAX_CORES = 300;
function decoVazio() { return { v: 1, sofa: null, cores: [], moveis: null }; }
function numOk(v, lim) { return typeof v === 'number' && isFinite(v) && Math.abs(v) <= lim; }
/* valida o que chega em estado.deco: lixo vira null (vale o padrão) e entrada estranha é descartada, tudo em silêncio */
function lerDecoE(d) {
  try {
    if (!d || typeof d !== 'object' || d.v !== 1) return null;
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
        if (numOk(m.w, 6) && numOk(m.d, 6) && m.w >= 0.2 && m.d >= 0.1) { e.w = m.w; e.d = m.d; }
        if (m.m === 1 || m.m === 2 || m.m === 3) e.m = m.m;
        o.moveis.push(e);
      });
    }
    return o;
  } catch (e) { return null; }
}
function definirDeco(d) {                                             // devolve true se mudou alguma coisa
  var antes = JSON.stringify(S3.deco || null), n = lerDecoE(d) || decoVazio();
  if (n.sofa === null) n.sofa = S3.sofa; else S3.sofa = n.sofa;
  S3.deco = n;
  return JSON.stringify(n) !== antes;
}
function emitirDeco() { var d; try { d = JSON.parse(JSON.stringify(S3.deco)); } catch (e) { return; } emitir({ tipo: 'deco', deco: d }); }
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
  casa.grupos.forEach(function (G, gi) { var id = corG[gi]; G.cor = id && COR[id] ? id : ''; G.us.forEach(function (u) { if (M[u.ch]) encher(M[u.ch], u.v0, u.v1, G.cor ? razao(u.ch, G.cor) : [1, 1, 1]); }); });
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
  var best = null, bt = tMax || 1e9, zb = andar * ALT.andar;
  S3.itens.forEach(function (it) {
    var pc = PECAS[it.k], e, o, d, lo, hi, t0 = 0, t1 = 1e9, k, a, b, h;
    if (!pc || it.oculto || it.a !== andar || (pc.sofa && !FAZ_SOFA[it.m || S3.sofa])) return;
    e = eixosItem(it); h = Math.max(pc.alt || 0.9, 0.08);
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
function chaoSob(R, andar) { var zb = andar * ALT.andar + 0.02, t; if (R.d[2] > -0.03) return null; t = (zb - R.o[2]) / R.d[2]; return t > 0.1 && t < 12 ? [R.o[0] + R.d[0] * t, R.o[1] + R.d[1] * t] : null; }

/* ---------- móveis: onde uma peça pode ficar ---------- */
function cantosItem(it, folga) { var e = eixosItem(it), hw = it.w / 2 - (folga || 0), hd = it.d / 2 - (folga || 0); return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(function (q) { return [it.x + e.l[0] * q[0] + e.f[0] * q[1], it.y + e.l[1] * q[0] + e.f[1] * q[1]]; }); }
function dentroItem(it, x, y, folga) { var e = eixosItem(it), u = (x - it.x) * e.l[0] + (y - it.y) * e.l[1], v = (x - it.x) * e.f[0] + (y - it.y) * e.f[1]; return Math.abs(u) < it.w / 2 + (folga || 0) && Math.abs(v) < it.d / 2 + (folga || 0); }
function podeFicar(casa, it, outros) {
  var pc = PECAS[it.k], A = casa.an[it.a], e, nu, nv, i, j, x, y, u, v, reg0 = null, reg, B, k, b, esc = casa.esc, P = [], o, c, nf;
  if (!pc || !A) return false;
  e = eixosItem(it); nu = Math.max(2, Math.ceil(it.w / 0.12)); nv = Math.max(2, Math.ceil(it.d / 0.12));
  for (i = 0; i <= nu; i++) for (j = 0; j <= nv; j++) { u = (i / nu - 0.5) * it.w * 0.98; v = (j / nv - 0.5) * it.d * 0.98; P.push([it.x + e.l[0] * u + e.f[0] * v, it.y + e.l[1] * u + e.f[1] * v]); }
  B = casa.blocos[it.a] || []; nf = casa.nFixos ? casa.nFixos[it.a] : B.length;
  for (k = 0; k < P.length; k++) {
    x = P[k][0]; y = P[k][1];
    reg = A.regiaoEm(x, y); if (!reg || (reg0 && reg !== reg0) || A.solido(x, y)) return false; reg0 = reg;
    for (j = 0; j < nf && j < B.length; j++) { b = B[j]; if (b.poli ? pontoEmPoli(b.poli, x, y) : noRet(b, x, y, -0.005)) return false; }
    for (j = 0; j < (casa.decks[it.a] || []).length; j++) if (noRet(casa.decks[it.a][j], x, y)) return false;
    if (esc && it.a === 0 && (pontoEmPoli(esc.poli, x, y) || (casa.pePeca && pontoEmPoli(casa.pePeca, x, y)))) return false;
    if (esc && it.a === 1) { for (j = 0; j < esc.vao.length; j++) if (noRet(esc.vao[j], x, y, 0.05)) return false; if (casa.topoPeca && pontoEmPoli(casa.topoPeca, x, y)) return false; }
    if (!pc.chao) for (j = 0; j < A.vaos.length; j++) { o = A.vaos[j]; if (!o.passa) continue; u = (x - o.a[0]) * o.tx + (y - o.a[1]) * o.ty; v = (x - o.a[0]) * o.nx + (y - o.a[1]) * o.ny; if (u > o.q0 - 0.02 && u < o.q1 + 0.02 && v > o.d0 - 0.4 && v < o.d1 + 0.4) return false; }
  }
  if (!pc.chao) for (k = 0; k < (outros || []).length; k++) {
    o = outros[k]; if (o === it || o.oculto || o.a !== it.a || !PECAS[o.k] || PECAS[o.k].chao || (PECAS[o.k].sofa && !FAZ_SOFA[o.m || S3.sofa])) continue;
    if (hyp(o.x - it.x, o.y - it.y) > (it.w + it.d + o.w + o.d) / 2) continue;
    for (j = 0; j < P.length; j++) if (dentroItem(o, P[j][0], P[j][1], -0.01)) return false;
    c = cantosItem(o, 0.01).concat([[o.x, o.y]]); for (j = 0; j < c.length; j++) if (dentroItem(it, c[j][0], c[j][1], -0.01)) return false;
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
  if (it.m) e.m = it.m;
  it.r = id; it.g = e.g; return e;
}
function resolverItens() {                                            // deco + casa de agora → S3.itens (posições absolutas)
  var casa = S3.casa, D = S3.deco;
  if (!casa) return;
  if (!D.moveis) { S3.itens = casa.itens.slice(); S3.itens.forEach(function (it) { it.oculto = false; it.e = null; delete it.m; }); return; }
  S3.itens = D.moveis.map(function (e) {
    var ai = andarDe(casa, e.a), pc = PECAS[e.k], ref = ai >= 0 ? refDe(casa, ai, e.r) : null, it = { k: e.k, a: Math.max(ai, 0), r: e.r, x: 0, y: 0, g: e.g, w: e.w || pc.tam[0], d: e.d || pc.tam[1], e: e, oculto: !ref };
    if (e.m) it.m = e.m;
    if (ref) { it.x = ref[0] + e.x; it.y = ref[1] + e.y; if (!podeFicar(casa, it, null) && !encaixar(casa, it, null, 1.2)) it.oculto = true; }   // a parede andou: empurra para dentro; sem lugar, fica guardado e some
    return it;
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
  var c = cantosItem(it, -0.03), zb = it.a * ALT.andar, h = Math.max(PECAS[it.k].alt || 0.9, 0.1) + 0.03, L = [], k, a, b;
  for (k = 0; k < 4; k++) { a = c[k]; b = c[(k + 1) % 4]; L.push([a[0], a[1], zb + 0.03, b[0], b[1], zb + 0.03], [a[0], a[1], zb + h, b[0], b[1], zb + h], [a[0], a[1], zb + 0.03, a[0], a[1], zb + h]); }
  return marcaDe(L);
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
  r = construirItens(c, { sofa: S3.sofa, itens: S3.itens, menos: sel });
  c.colisao = c.colisaoBase.map(function (b, i) { return b.concat(r.segs[i] || []); });
  M.definirSofas(r.grupo);
  desenharSel();
}
function desenharSel() {
  var M = S3.motor, sel = S3.sel, G;
  if (!M) return;
  M.definirExtra('sel', sel ? construirItens(S3.casa, { sofa: S3.sofa || 1, itens: [sel] }).grupo : null);
  G = S3.pint && S3.casa.grupos ? S3.casa.grupos[S3.pint.g] : null;
  M.definirExtra('marca', sel ? marcaItem(sel) : G ? marcaGrupo(G) : null);
}
function aplicarDeco() { S3.sel = null; S3.pint = null; S3.pego = null; resolverItens(); aplicarItens(); aplicarCores(); if (S3.passeio) S3.passeio.desencalhar(); folhaDoModo(); }

/* ---------- modos Pintar e Móveis ---------- */
function nomeDoGrupo(G) { var c = S3.casa, r = regiaoDe(c, G.andar, G.reg); return G.reg === '#fora' ? 'Fachada · ' + c.an[G.andar].nome : r ? r.nome : 'Parede'; }
function folhaDoModo() {
  var ui = S3.ui, G, sel = S3.sel, pc, todo;
  if (!ui || !S3.casa) return;
  ui.modo(S3.modo);
  if (S3.modo === 'pintar') {
    G = S3.pint ? S3.casa.grupos[S3.pint.g] : null; todo = !!(S3.pint && S3.pint.todo);
    ui.folhaPintar(G ? { nome: nomeDoGrupo(G), fora: G.reg === '#fora', todo: todo, cor: todo ? corDoComodo(G) : G.cor } : null);
  } else if (S3.modo === 'moveis') {
    pc = sel ? PECAS[sel.k] : null;
    ui.folhaMoveis({ cat: S3.cat || 'sala', sofa: S3.sofa, originais: !S3.deco.moveis, sel: sel ? { nome: pc.nome, modelo: pc.modelos ? pc.modelos[((sel.m || S3.sofa || 1) - 1) % pc.modelos.length] : '' } : null });
  }
}
function corDoComodo(G) { var c = '', aId = S3.casa.an[G.andar].id; S3.deco.cores.forEach(function (e) { if (e.t === 1 && e.r === G.reg && (e.a === '*' || e.a === aId)) c = e.c; }); return c; }
function trocarModo(m) {
  var tinha = S3.sel || S3.pint;
  S3.modo = m && m !== S3.modo ? m : null; S3.pint = null; S3.pego = null;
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
function porPeca(k) {
  var P = S3.passeio, casa = S3.casa, pc = PECAS[k], A = casa.an[P.andar], reg = A && A.regiaoEm(P.x, P.y), it, dist, j, ang, ok = false;
  if (!pc || !pc.tam) return;
  if (!reg || P.escada) { S3.ui.aviso('Vá para dentro de um cômodo para pôr o móvel.'); return; }
  if (S3.itens.length >= MAX_ITENS) { S3.ui.aviso('Já há móveis demais. Remova algum antes de pôr outro.'); return; }
  it = { k: k, a: P.andar, r: reg.id, x: 0, y: 0, g: ((Math.round((P.yaw * 180 / Math.PI + 180) / 90) * 90) % 360 + 360) % 360, w: pc.tam[0], d: pc.tam[1], oculto: false };
  if (pc.modelos && !pc.sofa) it.m = 1;
  for (dist = 0.9 + pc.tam[1] / 2; dist <= 3.4 && !ok; dist += 0.25) for (j = 0; j < 9 && !ok; j++) {
    ang = P.yaw + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.32; it.x = P.x + Math.cos(ang) * dist; it.y = P.y + Math.sin(ang) * dist; ok = podeFicar(casa, it, S3.itens);
  }
  if (!ok) { S3.ui.aviso('Não coube aqui. Vá para um lugar com mais espaço livre à frente.'); return; }
  materializar(); it.e = entradaDe(casa, it); S3.deco.moveis.push(it.e); S3.itens.push(it); S3.sel = it;
  aplicarItens(); emitirDeco(); folhaDoModo();
}
function mudouItem(it) { var e = entradaDe(S3.casa, it), k; materializar(); if (!it.e) { it.e = e; S3.deco.moveis.push(e); } else { for (k in it.e) delete it.e[k]; for (k in e) it.e[k] = e[k]; } emitirDeco(); }
function acaoDeco(nome, d) {                                          // devolve true se a ação era daqui
  var sel = S3.sel, pc = sel ? PECAS[sel.k] : null, g0, i;
  if (nome === 'modo') trocarModo(S3.foco ? null : d);                 // em tela cheia não se entra em modo nenhum
  else if (nome === 'pintar-alvo') { if (S3.pint) { S3.pint.todo = !!d; folhaDoModo(); } }
  else if (nome === 'pintar-cor') pintarCor(d);
  else if (nome === 'movel-cat') { S3.cat = d; folhaDoModo(); }
  else if (nome === 'movel-por') porPeca(d);
  else if (nome === 'movel-soltar') { S3.sel = null; aplicarItens(); S3.passeio.desencalhar(); folhaDoModo(); }
  else if (nome === 'movel-originais') { S3.deco.moveis = null; S3.sel = null; resolverItens(); aplicarItens(); S3.passeio.desencalhar(); emitirDeco(); folhaDoModo(); }
  else if (nome === 'movel-girar' && sel) {
    g0 = sel.g; sel.g = (sel.g + 90) % 360;
    if (!podeFicar(S3.casa, sel, S3.itens) && !encaixar(S3.casa, sel, S3.itens, 0.6)) { sel.g = g0; S3.ui.aviso('Girado não cabe aqui. Afaste o móvel da parede e tente de novo.'); return true; }
    mudouItem(sel); desenharSel();
  } else if (nome === 'movel-modelo' && sel && pc.modelos) { sel.m = ((sel.m || S3.sofa || 1) % pc.modelos.length) + 1; mudouItem(sel); desenharSel(); folhaDoModo(); }
  else if (nome === 'movel-remover' && sel) { materializar(); i = S3.itens.indexOf(sel); if (i >= 0) S3.itens.splice(i, 1); i = S3.deco.moveis.indexOf(sel.e); if (i >= 0) S3.deco.moveis.splice(i, 1); S3.sel = null; aplicarItens(); emitirDeco(); folhaDoModo(); }
  else return false;
  return true;
}
/* gestos da tela nos modos: toque curto escolhe parede ou móvel; arrastar um móvel selecionado muda o lugar dele */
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
    R = raioDaTela(nx, ny); m = tocarItem(R, P.andar); c = chaoSob(R, sel.a);
    if (!m || m.it !== sel || !c) return false;
    S3.pego = { dx: sel.x - c[0], dy: sel.y - c[1], x0: sel.x, y0: sel.y }; return true;
  },
  arrastar: function (nx, ny) {
    var sel = S3.sel, pg = S3.pego, c, x0, y0, x, y;
    if (!sel || !pg) return;
    c = chaoSob(raioDaTela(nx, ny), sel.a); if (!c) return;
    x0 = sel.x; y0 = sel.y; x = c[0] + pg.dx; y = c[1] + pg.dy;
    sel.x = x; sel.y = y;
    if (!podeFicar(S3.casa, sel, S3.itens)) { sel.y = y0; if (!podeFicar(S3.casa, sel, S3.itens)) { sel.x = x0; sel.y = y; if (!podeFicar(S3.casa, sel, S3.itens)) { sel.y = y0; return; } } }   // escorrega ao longo da parede
    desenharSel();
  },
  soltar: function () { var sel = S3.sel, pg = S3.pego; S3.pego = null; if (sel && pg && (Math.abs(sel.x - pg.x0) + Math.abs(sel.y - pg.y0) > 0.005)) mudouItem(sel); }
};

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

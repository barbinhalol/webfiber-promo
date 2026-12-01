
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

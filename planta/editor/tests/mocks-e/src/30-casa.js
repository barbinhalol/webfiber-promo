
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

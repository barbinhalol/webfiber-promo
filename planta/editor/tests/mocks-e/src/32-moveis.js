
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

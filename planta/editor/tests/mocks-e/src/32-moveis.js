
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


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

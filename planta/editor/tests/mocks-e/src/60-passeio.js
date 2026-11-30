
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

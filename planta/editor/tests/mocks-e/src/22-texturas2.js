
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

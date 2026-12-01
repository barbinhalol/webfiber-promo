/* =====================================================================================================
   CATÁLOGO, 3ª parte (etapa 4, parte 2): marcenaria dos quartos, split, peças de parede e de teto.
   Tudo genérico (sem marca, logotipo nem personagem). Mesmo referencial: B(ch) com x de 0 a w, y de 0 (costas/parede) a d, z para cima.
   Flags novas: teto (pendurada no teto: z = pé-direito - alt) · fundo (revestimento de parede: outras peças de parede podem ficar por cima)
   · altoLivre (a altura é do item: it.h)
   ===================================================================================================== */
function discoFrente(m, x, y, z, r, seg) { m.pecaLoc(new T3.CylinderGeometry(r, r, 0.004, seg || 16).rotateX(Math.PI / 2), x, y, z); }
function folhasPendentes(B, x, y, z, cai, n) {                        // raminho que cai (jiboia miúda das prateleiras)
  var g = B('planta'), k, j, a, zz;
  for (k = 0; k < (n || 3); k++) { a = k * 2.1; for (j = 0; j * 0.07 < cai * (0.6 + 0.2 * k); j++) { zz = z - j * 0.07; g.pecaLoc(new T3.SphereGeometry(0.026, 6, 4), x + Math.cos(a) * 0.035 + (j % 2 ? 0.015 : -0.015), y + Math.sin(a) * 0.02, zz, 1, 1.25, 0.25, a * 57 + j * 40); } }
}
function vasinho(B, x, y, z, s) { s = s || 1; B('louca').pecaLoc(new T3.CylinderGeometry(0.055 * s, 0.04 * s, 0.1 * s, 12), x, y, z + 0.05 * s); B('planta').pecaLoc(new T3.SphereGeometry(0.085 * s, 8, 6), x, y, z + 0.16 * s, 1, 0.85, 1); }
function livrosEmPe(B, x0, x1, y0, y1, z, cs) { var x = x0, k = 0, w, h; while (x < x1 - 0.03) { w = 0.026 + (k * 7 % 4) * 0.006; h = 0.17 + (k * 5 % 5) * 0.012; B(cs[k % cs.length]).bloco(x, y0 + (k % 3) * 0.006, z, x + w, y1, z + h, 0.003, 1, true); x += w + 0.002; k++; } }
/* cama embutida em marcenaria: torres dos lados, ponte com aéreos e nichos por cima da cabeceira. m = 1: torres com ripas e manta de tricô;
   m = 2: porta alta de cada lado e peseira bege */
function pecaCamaPonte(it, B) {
  var W = it.w, D = it.d, m = it.m || 1, md = B('madMel'), lc = B('laca'), e = ESC.mad, tw = Math.min(0.42, W * 0.19), td = 0.46, H = 2.32, x0 = tw, x1 = W - tw, k, x, am = (x0 + x1) / 2, a0 = x0 + 0.24, a1 = x1 - 0.24;
  [0, W - tw].forEach(function (tx, s) {
    md.caixa(tx, 0, 0, tx + tw, td - 0.03, 0.08, e, 15);
    lc.bloco(tx + 0.014, 0.01, 0.08, tx + tw - 0.014, td - 0.02, H - 0.03, 0.004, 1, true);
    md.caixa(tx, 0, H - 0.03, tx + tw, td, H, e); md.caixa(s ? tx + tw - 0.014 : tx, 0, 0.08, s ? tx + tw : tx + 0.014, td, H - 0.03, e); md.caixa(s ? tx : tx + tw - 0.014, 0, 0.08, s ? tx + 0.014 : tx + tw, td, H - 0.03, e);
    if (m === 2) { lc.bloco(tx + 0.03, td - 0.02, 0.1, tx + tw - 0.03, td, H - 0.05, 0.004, 1); md.bloco(s ? tx + 0.05 : tx + tw - 0.08, td, 0.95, s ? tx + 0.08 : tx + tw - 0.05, td + 0.024, 1.5, 0.005, e); }
    else for (k = 0; k < 3; k++) { x = tx + 0.07 + k * (tw - 0.175) / 2; md.bloco(x, td - 0.02, 0.08, x + 0.035, td + 0.014, H - 0.03, 0.004, e); }
  });
  md.caixa(x0, 0, 0.3, x1, 0.03, H - 0.03, e, 8); md.bloco(x0, 0.03, 0.3, x1, 0.075, 1.22, 0.006, e);                 // fundo e cabeceira
  md.caixa(x0, 0.03, 1.22, x1, 0.36, 1.25, e); md.caixa(x0, 0.03, 1.66, x1, 0.36, 1.69, e); md.caixa(x0, 0, H - 0.03, x1, 0.38, H, e);
  md.caixa(am - 0.012, 0.03, 1.25, am + 0.012, 0.36, 1.66, e); md.caixa(a0 - 0.014, 0.03, 1.69, a0, 0.36, H - 0.03, e); md.caixa(a1, 0.03, 1.69, a1 + 0.014, 0.36, H - 0.03, e);
  [[a0, am - 0.002], [am + 0.002, a1]].forEach(function (q, j) { lc.bloco(q[0], 0.345, 1.7, q[1], 0.366, H - 0.04, 0.004, 1); md.bloco(j ? q[0] + 0.05 : q[1] - 0.2, 0.366, 1.745, j ? q[0] + 0.2 : q[1] - 0.05, 0.388, 1.77, 0.005, e); });
  vasinho(B, x0 + 0.17, 0.2, 1.25, 1.1); folhasPendentes(B, x0 + 0.2, 0.33, 1.3, 0.3, 2);                                 // enfeites dos nichos: fazem parte do móvel
  B('laca').bloco(am - 0.36, 0.1, 1.25, am - 0.1, 0.3, 1.275, 0.003, 1, true); B('tecBege').bloco(am - 0.34, 0.11, 1.275, am - 0.12, 0.29, 1.3, 0.003, 1, true);
  B('louca').pecaLoc(new T3.CylinderGeometry(0.03, 0.036, 0.09, 12), am + 0.14, 0.2, 1.295); [0, 1, 2].forEach(function (q) { B('nogueira').tuboLoc([am + 0.14, 0.2, 1.33], [am + 0.11 + q * 0.03, 0.19 + q * 0.012, 1.5], 0.0025, 4); });
  B('louca').pecaLoc(new T3.CylinderGeometry(0.034, 0.045, 0.07, 12), x1 - 0.2, 0.2, 1.285); B('luzSuave').pecaLoc(new T3.SphereGeometry(0.062, 14, 9), x1 - 0.2, 0.2, 1.35, 1, 0.62, 1);
  livrosEmPe(B, x0 + 0.03, a0 - 0.03, 0.08, 0.3, 1.69, ['laca', 'tecBege', 'armario']); vasinho(B, x1 - 0.12, 0.2, 1.69, 0.95);
  var bx0 = x0 + 0.02, bx1 = x1 - 0.02, br = B('tecBranco'), tp = B(m === 2 ? 'tecBranco' : 'tecGelo'), et = ESC.tec, nx, sx, tr, wp = (bx1 - bx0) / 2;
  md.bloco(bx0, 0.075, 0.1, bx1, D, 0.3, 0.006, e); [[bx0 + 0.05, 0.5], [bx1 - 0.11, 0.5], [bx0 + 0.05, D - 0.14], [bx1 - 0.11, D - 0.14]].forEach(function (q) { B('preto').caixa(q[0], q[1], 0, q[0] + 0.06, q[1] + 0.06, 0.1, 1, 15); });
  br.almofada(bx0 + 0.01, 0.08, 0.3, bx1 - 0.01, D - 0.01, 0.54, 0.05, et); br.almofada(bx0 - 0.025, 0.56, 0.37, bx1 + 0.025, D + 0.012, 0.59, 0.05, et, [2, 1, 0.014]);
  [0, 1].forEach(function (q) { tp.almofada(bx0 + q * wp + 0.03, 0.09, 0.5, bx0 + (q + 1) * wp - 0.03, 0.3, 0.9, 0.08, et, [1, 1, 0.03]); tp.almofada(bx0 + q * wp + 0.08, 0.3, 0.55, bx0 + (q + 1) * wp - 0.08, 0.56, 0.72, 0.07, et, [2, 1, 0.03]); });
  if (m === 2) B('tecBege').almofada(bx0 - 0.035, D - 0.82, 0.575, bx1 + 0.035, D - 0.36, 0.606, 0.02, et);                 // peseira bege
  else {                                                             // manta de tricô grosso atravessada perto dos pés: tranças de gomos em espinha, caindo um pouco dos dois lados
    tr = B('tecTrico'); tr.almofada(bx0 - 0.05, D - 0.9, 0.5, bx1 + 0.05, D - 0.2, 0.618, 0.03, et);
    nx = Math.round((bx1 - bx0 + 0.1) / 0.075); sx = (bx1 - bx0 + 0.1) / nx;
    for (k = 0; k < 11; k++) for (x = 0; x < nx; x++) tr.pecaLoc(new T3.SphereGeometry(0.05, 6, 3), bx0 - 0.05 + (x + 0.5) * sx, D - 0.87 + k * 0.064, 0.618, 1.12, 0.42, 0.44, (k % 2 ? 1 : -1) * 30);
  }
}
/* guarda-roupa de correr: moldura (madeira, ou branca com espelho), folhas de laca brilhante que se sobrepõem, puxadores verticais */
function pecaRoupeiroCorrer(it, B, n, espelho) {
  var W = it.w, D = it.d, H = 2.3, fr = B(espelho ? 'laca' : 'mad'), e = espelho ? 1 : ESC.mad, f = 0.05, w = (W - 2 * f) / n, k, x, yy;
  fr.caixa(0, 0, 0, f, D, H, e); fr.caixa(W - f, 0, 0, W, D, H, e); fr.caixa(f, 0, H - f, W - f, D, H, e); fr.caixa(f, 0, 0, W - f, D, 0.07, e);
  B('borracha').caixa(f, 0.01, 0.07, W - f, D - 0.07, H - f, 1, 8);
  for (k = 0; k < n; k++) {
    x = f + k * w; yy = D - 0.05 + (k % 2) * 0.022;
    B(espelho && k % 2 === 0 ? 'cromo' : 'lacaBrilho').bloco(x - (k ? 0.012 : 0), yy, 0.075, x + w + (k < n - 1 ? 0.012 : 0), yy + 0.018, H - f - 0.005, 0.003, 1);
    if (espelho) { B('laca').caixa(x, yy + 0.018, 0.075, x + 0.022, yy + 0.021, H - f - 0.005, 1); B('laca').caixa(x + w - 0.022, yy + 0.018, 0.075, x + w, yy + 0.021, H - f - 0.005, 1); }
    else B('madMel').bloco(k % 2 ? x + 0.05 : x + w - 0.078, yy + 0.018, 0.92, k % 2 ? x + 0.078 : x + w - 0.05, yy + 0.04, 1.52, 0.005, ESC.mad);
  }
}
/* guarda-roupa de portas de abrir: laca fosca off-white, moldura e puxadores verticais de madeira (os puxadores ficam aos pares) */
function pecaRoupeiroAbrir(it, B, n) {
  var W = it.w, D = it.d, H = 2.3, md = B('madMel'), e = ESC.mad, f = 0.04, w = (W - 2 * f) / n, k, x, dir;
  md.caixa(0, 0, 0, f, D, H, e); md.caixa(W - f, 0, 0, W, D, H, e); md.caixa(f, 0, H - f, W - f, D, H, e); md.caixa(f, 0.02, 0, W - f, D - 0.03, 0.07, e, 15);
  B('borracha').caixa(f, 0.01, 0.07, W - f, D - 0.03, H - f, 1, 8);
  for (k = 0; k < n; k++) {
    x = f + k * w; dir = k % 2 === 0 && k < n - 1;                       // porta par abre para a esquerda: puxador do lado direito (junto da vizinha)
    B('laca').bloco(x + 0.003, D - 0.022, 0.075, x + w - 0.003, D, H - f - 0.004, 0.004, 1);
    md.bloco(dir ? x + w - 0.055 : x + 0.03, D, 0.95, dir ? x + w - 0.03 : x + 0.055, D + 0.024, 1.5, 0.005, e);
  }
}
/* cúpula funda de pendente (perfil de sino torneado): boca de 38 cm embaixo (altura 0), 21 cm de fundo e um gargalo de 5 cm em cima.
   interno = a face de dentro (um fio menor, sem o gargalo), para a cúpula não ficar vazada vista de baixo */
function geoCupula(interno) {
  var P = [[0.19, 0], [0.187, 0.012], [0.176, 0.05], [0.156, 0.1], [0.126, 0.145], [0.092, 0.18], [0.062, 0.2], [0.042, 0.212], [0.04, 0.26], [0.001, 0.262]], pts;
  if (interno) pts = P.slice(0, 8).reverse().map(function (q) { return new T3.Vector2(Math.max(0.001, q[0] - 0.005), q[1] + (q[1] > 0.19 ? -0.004 : 0)); });
  else pts = P.map(function (q) { return new T3.Vector2(q[0], q[1]); });
  return new T3.LatheGeometry(pts, 28);
}
function estrela(m, cx, y, cz, R, r, ny) { var k, a0, a1; ny = ny || 1; for (k = 0; k < 10; k++) { a0 = Math.PI / 2 + k * Math.PI / 5; a1 = a0 + Math.PI / 5; m.tri([cx, y, cz], [cx + Math.cos(a0) * (k % 2 ? r : R), y, cz + Math.sin(a0) * (k % 2 ? r : R)], [cx + Math.cos(a1) * (k % 2 ? R : r), y, cz + Math.sin(a1) * (k % 2 ? R : r)], [0, ny, 0], [[0, 0], [1, 0], [1, 1]]); } }
function retFrente(m, x0, z0, x1, z1, y) { m.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
(function () {
  var Q = {
    cama_ponte: { nome: 'Cama com armário-ponte', tam: [2.3, 2.1], alt: 2.32, modelos: ['Ripas e manta de tricô', 'Portas altas e peseira'], cores: 'marcenaria', faz: function (it, B) { pecaCamaPonte(it, B); } },
    roupeiro_correr2: { nome: 'Guarda-roupa de correr, 2 portas', tam: [1.3, 0.58], alt: 2.3, cores: 'marcenaria', alto: [0.2, 2.2], faz: function (it, B) { pecaRoupeiroCorrer(it, B, 2, false); } },
    roupeiro_correr3: { nome: 'Guarda-roupa de correr, 3 portas', tam: [1.9, 0.58], alt: 2.3, cores: 'marcenaria', alto: [0.2, 2.2], faz: function (it, B) { pecaRoupeiroCorrer(it, B, 3, false); } },
    roupeiro_espelho: { nome: 'Guarda-roupa de correr com espelho', tam: [1.3, 0.58], alt: 2.3, cores: 'laca', alto: [0.2, 2.2], faz: function (it, B) { pecaRoupeiroCorrer(it, B, 2, true); } },
    roupeiro_abrir4: { nome: 'Guarda-roupa, 4 portas de abrir', tam: [1.68, 0.55], alt: 2.3, cores: 'marcenaria', alto: [0.2, 2.2], faz: function (it, B) { pecaRoupeiroAbrir(it, B, 4); } },
    roupeiro_abrir5: { nome: 'Guarda-roupa, 5 portas de abrir', tam: [2.15, 0.55], alt: 2.3, cores: 'marcenaria', alto: [0.2, 2.2], faz: function (it, B) { pecaRoupeiroAbrir(it, B, 5); } },
    comoda: { nome: 'Cômoda', tam: [1.2, 0.45], alt: 0.82, cores: 'laca', tops: [[0, 0, 1, 1, 0.82, 0.9]], faz: function (it, B) {
      var W = it.w, D = it.d, l = B('laca'), k, j;
      l.bloco(0, 0, 0.06, W, D - 0.02, 0.8, 0.006, 1); l.bloco(-0.008, -0.004, 0.8, W + 0.008, D + 0.004, 0.82, 0.005, 1); B('borracha').caixa(0.03, 0.03, 0, W - 0.03, D - 0.05, 0.06, 1, 15);
      for (k = 0; k < 3; k++) for (j = 0; j < 2; j++) l.bloco(0.012 + j * (W - 0.024) / 2 + 0.003, D - 0.02, 0.075 + k * 0.24, 0.012 + (j + 1) * (W - 0.024) / 2 - 0.003, D, 0.075 + (k + 1) * 0.24 - 0.006, 0.004, 1);
    } },
    sofa_chaise: { nome: 'Sofá retrátil com chaise', tam: [2.3, 1.62], alt: 0.97, cores: 'tecido', faz: function (it, B, A) {
      var Dc = 1.0, dy = (it.d - Dc) / 2, W = it.w;                     // o corpo fica nas costas da peça; a chaise avança na frente, do lado esquerdo de quem senta
      function A2(ch) { var M = A(ch), t = M.tr; M.tr = { ox: t.ox - dy * t.s, oy: t.oy + dy * t.c, oz: t.oz, c: t.c, s: t.s }; return M; }
      FAZ_SOFA[2](A2, W, Dc, 3);
      A2('tecBege').almofada(-W / 2 + 0.235, -Dc / 2 - (it.d - Dc), 0.05, -W / 2 + 0.23 + (W - 0.46) / 3, -Dc / 2 + 0.04, 0.42, 0.07, ESC.tec * 1.5, [2, 1, 0.03]);
    } },
    pelucia: { nome: 'Pelúcia', tam: [0.3, 0.28], alt: 0.36, pequeno: true, redondo: true, faz: function (it, B) {
      var c = it.w / 2, d = it.d / 2, t = B('tecBranco');
      t.pecaLoc(new T3.SphereGeometry(0.1, 14, 10), c, d - 0.02, 0.1, 1, 0.95, 0.9); t.pecaLoc(new T3.SphereGeometry(0.085, 14, 10), c, d, 0.24);
      [-1, 1].forEach(function (s) { t.pecaLoc(new T3.SphereGeometry(0.035, 8, 6), c + s * 0.06, d - 0.01, 0.32, 0.8, 1.5, 0.6, s * -12); t.pecaLoc(new T3.SphereGeometry(0.04, 8, 6), c + s * 0.105, d + 0.03, 0.12, 1, 1.2, 0.9); t.pecaLoc(new T3.SphereGeometry(0.045, 8, 6), c + s * 0.06, d + 0.09, 0.04, 1, 0.8, 1.3); });
      B('tecCeu').pecaLoc(new T3.SphereGeometry(0.022, 8, 6), c, d + 0.075, 0.17, 2, 0.8, 0.8); B('borracha').pecaLoc(new T3.SphereGeometry(0.008, 6, 4), c - 0.03, d + 0.078, 0.255); B('borracha').pecaLoc(new T3.SphereGeometry(0.008, 6, 4), c + 0.03, d + 0.078, 0.255);
    } },
    luminaria_estrela: { nome: 'Luminária de estrela', tam: [0.2, 0.08], alt: 0.24, pequeno: true, faz: function (it, B) {
      var c = it.w / 2, m = B('luzSuave'); B('laca').bloco(c - 0.05, 0.015, 0, c + 0.05, 0.065, 0.02, 0.004, 1); estrela(m, c, 0.046, 0.13, 0.1, 0.045, 1); estrela(m, c, 0.034, 0.13, 0.1, 0.045, -1); B('laca').caixa(c - 0.004, 0.036, 0.02, c + 0.004, 0.044, 0.06, 1, 15);
    } },
    /* ---- parede ---- */
    split: { nome: 'Ar-condicionado split', tam: [0.82, 0.2], alt: 0.28, parede: 2.3, faz: function (it, B) {
      var W = it.w, l = B('laca'), cs = S3 && S3.casa, A = cs && cs.an[it.a], g = it.g * Math.PI / 180, n = it.pn || [Math.cos(g), Math.sin(g)], T = cs ? cs.T : 0.1, yo = -(T + 0.006), zc = 0.14 - (it.z || 0), px, py;
      l.bloco(0, 0, 0.035, W, 0.185, 0.28, 0.035, 1); l.face([0.03, 0.2, 0.04], [W - 0.03, 0.2, 0.04], [W - 0.03, 0.135, 0.004], [0.03, 0.135, 0.004], [0, 1, -1], 1); l.caixa(0.03, 0.02, 0.004, W - 0.03, 0.135, 0.04, 1, 16 | 1 | 2);
      B('borracha').caixa(0.045, 0.14, 0.022, W - 0.045, 0.196, 0.03, 1, 8 | 16); B('luzSuave').caixa(W - 0.13, 0.186, 0.11, W - 0.1, 0.1875, 0.116, 1, 8); B('armario').caixa(0.02, 0.186, 0.19, W - 0.02, 0.1875, 0.193, 1, 8);
      px = it.x - n[0] * (it.d / 2 + T + 0.3); py = it.y - n[1] * (it.d / 2 + T + 0.3);
      if (A && it.pa && A.areaEm(px, py) && !A.solido(px, py)) {        // parede que dá para a varanda ou o terraço: a unidade de fora fica do outro lado, perto do piso
        var p = B('plastico'), q;
        p.bloco(0.02, yo - 0.3, zc, W - 0.04, yo - 0.02, zc + 0.52, 0.015, 1); B('borracha').pecaLoc(new T3.CylinderGeometry(0.19, 0.19, 0.012, 24).rotateX(Math.PI / 2), 0.3, yo - 0.305, zc + 0.26); B('alu').pecaLoc(new T3.TorusGeometry(0.19, 0.008, 6, 24), 0.3, yo - 0.31, zc + 0.26);
        for (q = 0; q < 6; q++) B('borracha').caixa(0.56, yo - 0.302, zc + 0.08 + q * 0.065, W - 0.08, yo - 0.3, zc + 0.1 + q * 0.065, 1, 4);
        [0.08, W - 0.12].forEach(function (x) { B('ferro').caixa(x, yo - 0.28, zc - 0.03, x + 0.03, yo, zc, 1); });
        B('plastico').tuboLoc([W - 0.06, yo - 0.02, zc + 0.4], [W - 0.06, yo - 0.02, 0.1], 0.016, 6);                 // o duto sobe encostado na parede
      }
    } },
    painel_ripado: { nome: 'Painel ripado de meia parede', tam: [1.6, 0.032], alt: 1.0, parede: 0.5, fundo: true, cores: 'marcenaria', faz: function (it, B) {
      var W = it.w, H = 1.0, md = B('madMel'), e = ESC.mad, n = Math.max(2, Math.round(W / 0.06)), p = W / n, k;
      B('laca').caixa(0, 0, 0, W, 0.01, H, 1, 8 | 1 | 2 | 32); md.gira = true; md.caixa(0, 0.01, H - 0.022, W, 0.034, H, e); md.gira = false;   // fundo claro (aparece nas frestas) e régua de arremate em cima
      for (k = 0; k < n; k++) md.caixa(k * p + 0.0075, 0.01, 0, (k + 1) * p - 0.0075, 0.03, H - 0.022, e, 8 | 1 | 2);
    } },
    prateleira_fotos: { nome: 'Prateleira com porta-retratos', tam: [0.6, 0.16], alt: 0.3, parede: 1.5, cores: 'marcenaria', modelos: ['Com planta', 'Só porta-retratos', 'Folhagem'], tops: null, faz: function (it, B) {
      var W = it.w, D = it.d, md = B('madMel'), e = ESC.mad, m = it.m || 1, k;
      md.bloco(0, 0, 0, W, D, 0.032, 0.005, e);
      [[0.06, 0.2, 0.24], [m === 1 ? 0.3 : 0.34, 0.16, 0.2]].forEach(function (q, j) {      // porta-retratos encostados na parede: moldura, passe-partout e uma figura sem rosto (ou um raminho)
        var x = q[0], w = q[1], h = q[2];
        md.bloco(x, 0.02, 0.032, x + w, 0.04, 0.032 + h, 0.004, e); B('laca').caixa(x + 0.014, 0.04, 0.046, x + w - 0.014, 0.0415, 0.018 + h, 1, 8);
        if (m === 3) { B('planta').tuboLoc([x + w / 2, 0.043, 0.07], [x + w / 2, 0.043, h - 0.02], 0.003, 4); for (k = 0; k < 4; k++) B('planta').pecaLoc(new T3.SphereGeometry(0.018, 6, 4), x + w / 2 + (k % 2 ? 0.022 : -0.022), 0.043, 0.09 + k * (h - 0.11) / 4, 1.2, 0.5, 0.2, k % 2 ? 30 : -30); }
        else { B('tecBege').caixa(x + 0.032, 0.0415, 0.062, x + w - 0.032, 0.0425, h + 0.002, 1, 8); [-1, 1].forEach(function (s) {
          var px = x + w / 2 + s * w * 0.12, c = B(s < 0 ? 'tecAzul' : 'tecTerra');
          discoFrente(B('tecGelo'), px, 0.0445, h * 0.64 + (s < 0 ? 0.008 : 0), w * 0.07, 12); c.pecaLoc(new T3.SphereGeometry(w * 0.115, 10, 6, 0, 6.2832, 0, 1.5708), px, 0.043, 0.064, 1, (h * 0.42) / (w * 0.115), 0.04); }); }
      });
      if (m === 1) { B('louca').pecaLoc(new T3.CylinderGeometry(0.05, 0.036, 0.085, 12), W - 0.08, D / 2, 0.075); B('planta').pecaLoc(new T3.SphereGeometry(0.07, 8, 6), W - 0.08, D / 2, 0.16, 1, 0.8, 1); folhasPendentes(B, W - 0.07, D - 0.01, 0.11, 0.42, 3); }
    } },
    prateleira_led: { nome: 'Prateleira com fita de LED', tam: [1.2, 0.2], alt: 0.27, parede: 1.75, cores: 'led', faz: function (it, B) {
      var W = it.w, D = it.d;
      B('laca').bloco(0, 0, 0, W, D, 0.036, 0.006, 1); B('luzNeonA').caixa(0.02, 0.012, -0.007, W - 0.02, 0.03, 0, 1, 16 | 8 | 4);
      B('luzHaloA').quad([-0.3, 0.003, -0.55], [W + 0.3, 0.003, -0.55], [W + 0.3, 0.003, 0.28], [-0.3, 0.003, 0.28], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);   // a fita clareia a parede (luz pintada)
      livrosEmPe(B, 0.06, W * 0.42, 0.03, D - 0.02, 0.036, ['tecMarinho', 'tecCeu', 'laca', 'tecEscuro', 'tecAzul']); vasinho(B, W * 0.55, D / 2, 0.036, 0.8);
      B('laca').bloco(W * 0.68, 0.04, 0.036, W * 0.68 + 0.09, 0.13, 0.126, 0.006, 1); B('tecAzul').bloco(W * 0.8, 0.05, 0.036, W * 0.8 + 0.07, 0.12, 0.106, 0.006, 1); livrosEmPe(B, W * 0.88, W - 0.04, 0.03, D - 0.02, 0.036, ['tecCeu', 'tecMarinho', 'laca']);
    } },
    poster: { nome: 'Pôster', tam: [0.42, 0.02], alt: 0.6, parede: 1.65, modelos: ['Silhueta', 'Estrela', 'Raio', 'Cidade', 'Folhagem'], faz: function (it, B) {
      var W = it.w, H = 0.6, m = it.m || 1, y = 0.0195, a = B(m === 5 ? 'madMel' : 'laca'), c = B('tecCeu'), b = B('laca'), k;
      B(m === 5 ? 'laca' : 'azulMarinho').bloco(0, 0, 0, W, 0.018, H, 0.003, 1);
      [[0, 0, 0.012, H], [W - 0.012, 0, W, H], [0.012, 0, W - 0.012, 0.012], [0.012, H - 0.012, W - 0.012, H]].forEach(function (q) { a.caixa(q[0], 0.018, q[1], q[2], 0.024, q[3], 1); });
      if (m === 1) { discoFrente(c, W / 2, y, H * 0.72, W * 0.11, 16); c.quad([W * 0.3, y, H * 0.2], [W * 0.7, y, H * 0.2], [W * 0.62, y, H * 0.6], [W * 0.38, y, H * 0.6], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); b.tri([W * 0.3, y - 0.0005, H * 0.6], [W * 0.14, y - 0.0005, H * 0.16], [W * 0.38, y - 0.0005, H * 0.3], [0, 1, 0], [[0, 0], [1, 0], [1, 1]]); }
      else if (m === 2) { estrela(c, W / 2, y, H * 0.55, W * 0.34, W * 0.14); retFrente(b, W * 0.2, H * 0.14, W * 0.8, H * 0.155, y); }
      else if (m === 3) { c.quad([W * 0.58, y, H * 0.86], [W * 0.3, y, H * 0.5], [W * 0.5, y, H * 0.5], [W * 0.7, y, H * 0.86], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); c.tri([W * 0.36, y, H * 0.54], [W * 0.42, y, H * 0.14], [W * 0.66, y, H * 0.54], [0, 1, 0], [[0, 0], [1, 0], [1, 1]]); }
      else if (m === 4) { [[0.1, 0.34], [0.26, 0.52], [0.42, 0.4], [0.58, 0.62], [0.76, 0.3]].forEach(function (q) { retFrente(c, W * q[0], H * 0.1, W * (q[0] + 0.14), H * q[1], y); }); discoFrente(b, W * 0.74, y, H * 0.8, W * 0.08, 16); }
      else { B('planta').tuboLoc([W / 2, y, H * 0.14], [W / 2, y, H * 0.84], 0.004, 4); for (k = 0; k < 6; k++) B('planta').pecaLoc(new T3.SphereGeometry(0.03, 6, 4), W / 2 + (k % 2 ? 0.045 : -0.045), y, H * (0.24 + k * 0.1), 1.3, 0.55, 0.15, k % 2 ? 35 : -35); }
    } },
    espelho_corpo: { nome: 'Espelho de corpo inteiro', tam: [0.42, 0.03], alt: 1.5, parede: 1.0, cores: 'marcenaria', faz: function (it, B) {
      var W = it.w, H = 1.5, md = B('madMel'), e = ESC.mad, f = 0.03;
      md.bloco(0, 0, 0, f, 0.03, H, 0.006, e); md.bloco(W - f, 0, 0, W, 0.03, H, 0.006, e); md.bloco(f, 0, 0, W - f, 0.03, f, 0.006, e); md.bloco(f, 0, H - f, W - f, 0.03, H, 0.006, e);
      B('cromo').caixa(f, 0.012, f, W - f, 0.016, H - f, 1, 8);
    } },
    tijolinho: { nome: 'Tijolinho branco 3D', tam: [1.2, 0.022], alt: 1.2, parede: 1.5, fundo: true, altoLivre: true, faz: function (it, B) {
      var W = it.w, H = it.h || 1.2, m = B('tijolo'), bw = 0.2, bh = 0.068, j = 0.006, r, x, x1, z, k = 0;
      B('laca').caixa(0, 0, 0, W, 0.004, H, 1, 8);
      for (r = 0; r * (bh + j) < H - 0.02; r++) { z = r * (bh + j); for (x = r % 2 ? -bw / 2 : 0; x < W - 0.01; x += bw + j) { x1 = Math.min(W, x + bw); k++; if (x1 - Math.max(0, x) > 0.03) m.caixa(Math.max(0, x), 0.004, z, x1, 0.014 + (k * 7 % 5) * 0.0018, Math.min(H, z + bh), 1, 8 | 1 | 2 | 16 | 32); } }
    } },
    /* ---- teto ---- */
    plafon_led: { nome: 'Plafon de LED', tam: [0.42, 0.42], alt: 0.055, teto: true, faz: function (it, B) { var c = it.w / 2; B('luzSuave').pecaLoc(new T3.CylinderGeometry(0.19, 0.19, 0.03, 32), c, c, 0.015); B('laca').pecaLoc(new T3.CylinderGeometry(0.21, 0.21, 0.05, 32, 1, true), c, c, 0.03); B('laca').pecaLoc(new T3.RingGeometry(0.19, 0.21, 32).rotateX(Math.PI / 2), c, c, 0.004); } },
    pendente: { nome: 'Pendente', tam: [0.4, 0.4], alt: 0.75, teto: true, modelos: ['Azul-marinho', 'Branco', 'Preto'], faz: function (it, B) {
      var c = it.w / 2, m = B(it.m === 2 ? 'laca' : it.m === 3 ? 'preto' : 'azulMarinho'), H = 0.75;                     // canopla, fio e cúpula funda (sino), com a lâmpada aparecendo embaixo
      m.pecaLoc(new T3.CylinderGeometry(0.05, 0.05, 0.02, 16), c, c, H - 0.01); B('preto').tuboLoc([c, c, H - 0.02], [c, c, 0.3], 0.004, 5);
      m.pecaLoc(geoCupula(false), c, c, 0.045); B(it.m === 2 ? 'armario' : 'laca').pecaLoc(geoCupula(true), c, c, 0.045); B('luzSuave').pecaLoc(new T3.SphereGeometry(0.052, 14, 10), c, c, 0.055);
    } }
  }, k;
  for (k in Q) PECAS[k] = Q[k];
  PECAS.tapete.cores = PECAS.tapete_redondo.cores = 'tapete';
  PECAS.cama_casal.tops = PECAS.cama_solteiro.tops = [[0.06, 0.32, 0.94, 0.97, 0.565, 0.6]];        // em cima da colcha cabem almofada e pelúcia
  CATEGORIAS.forEach(function (c) {
    if (c[0] === 'sala') c[2].splice(3, 0, 'sofa_chaise');
    if (c[0] === 'quarto') c[2].splice(2, 0, 'cama_ponte', 'roupeiro_correr2', 'roupeiro_correr3', 'roupeiro_espelho', 'roupeiro_abrir4', 'roupeiro_abrir5', 'comoda');
    if (c[0] === 'enfeite') c[2].push('pelucia', 'luminaria_estrela', 'plafon_led', 'pendente');
    if (c[0] === 'parede') c[2].push('split', 'painel_ripado', 'tijolinho', 'prateleira_fotos', 'prateleira_led', 'poster', 'espelho_corpo');
  });
})();

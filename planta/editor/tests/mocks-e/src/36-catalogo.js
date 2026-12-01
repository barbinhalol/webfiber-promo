/* =====================================================================================================
   CATÁLOGO, 2ª parte (etapa 2): peças que a pessoa põe pelo botão "Móveis". Mesmo referencial das outras:
   B(ch) = malha com x de 0 a w (largura), y de 0 (costas) a d (frente), z para cima.
   tam: [largura, profundidade] padrão · alt: altura (para o toque) · modelos: nomes das variações (it.m = 1, 2, …)
   ===================================================================================================== */
function pecaCadeira(B, cx, cy, sn) {                                 // cadeira de madeira com assento estofado; sn = +1: encosto do lado y maior
  var m = B('mad'), h = 0.21, yb = cy + sn * 0.19;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { m.caixa(cx + q[0] * 0.19 - 0.018, cy + q[1] * 0.19 - 0.018, 0, cx + q[0] * 0.19 + 0.018, cy + q[1] * 0.19 + 0.018, q[1] === sn ? 0.92 : 0.43, ESC.mad, 15 | 32); });
  m.bloco(cx - h, cy - h, 0.4, cx + h, cy + h, 0.44, 0.004, ESC.mad);
  m.bloco(cx - 0.19, Math.min(yb - 0.012, yb + 0.012), 0.66, cx + 0.19, Math.max(yb - 0.012, yb + 0.012), 0.9, 0.006, ESC.mad);
  B('tecCinza').almofada(cx - 0.2, cy - 0.2, 0.44, cx + 0.2, cy + 0.2, 0.49, 0.02, ESC.tec, [2, 1, 0.008]);
}
function pecaCama(B, W, D, m) {                                       // base de madeira, colchão, colcha, travesseiros e cabeceira
  var md = B('mad'), tc = B(m === 2 ? 'tecCinza' : m === 3 ? 'tecEscuro' : m === 4 ? 'tecMarinho' : 'tecBege'), br = B('tecBranco'), np = W > 1.2 ? 2 : 1, k, wp = (W - 0.16) / np;
  md.bloco(0, 0, 0.3, W, 0.06, 1.05, 0.008, ESC.mad); md.bloco(0.02, 0.06, 0.1, W - 0.02, D, 0.3, 0.006, ESC.mad);
  [[0.05, 0.1], [W - 0.11, 0.1], [0.05, D - 0.1], [W - 0.11, D - 0.1]].forEach(function (q) { md.caixa(q[0], q[1], 0, q[0] + 0.06, q[1] + 0.06, 0.1, 1, 15); });
  br.almofada(0.03, 0.07, 0.3, W - 0.03, D - 0.01, 0.52, 0.05, ESC.tec);
  tc.almofada(0.012, 0.62, 0.36, W - 0.012, D + 0.004, 0.555, 0.04, ESC.tec, [2, 1, 0.012]);
  for (k = 0; k < np; k++) (m === 4 ? tc : br).almofada(0.08 + k * wp + 0.02, 0.1, 0.5, 0.08 + (k + 1) * wp - 0.02, 0.5, 0.63, 0.06, ESC.tec, [2, 1, 0.02]);
  if (m === 4) {                                                      // enxoval azul-marinho matelassê: cabeceira estofada, almofada e manta azul-claras
    tc.almofada(0.01, 0.055, 0.3, W - 0.01, 0.13, 1.0, 0.035, ESC.tec, [1, 1, 0.012]); B('tecCeu').almofada(W * 0.28, 0.3, 0.56, W * 0.72, 0.62, 0.7, 0.06, ESC.tec, [2, 1, 0.02]);
    B('tecCeu').almofada(-0.02, D - 0.62, 0.556, W + 0.02, D - 0.2, 0.582, 0.02, ESC.tec);
    for (k = 1; k * 0.32 < D - 0.7; k++) tc.caixa(0.02, 0.62 + k * 0.32 - 0.004, 0.555, W - 0.02, 0.62 + k * 0.32 + 0.004, 0.5565, 1, 32);
  }
}
(function () {
  var N = {
    poltrona: { nome: 'Poltrona', tam: [0.86, 0.86], alt: 0.85, sofa: true, modelos: ['Cinza', 'Bege', 'Couro'], faz: function (it, B, A, cfg) { var m = it.m || cfg.sofa || 1; if (FAZ_SOFA[m]) FAZ_SOFA[m](A, it.w, it.d, 1); } },
    mesa_centro: { nome: 'Mesa de centro', tam: [0.9, 0.5], alt: 0.42, redondo: true, modelos: ['Madeira', 'Branca'], faz: function (it, B) {
      var W = it.w, D = it.d, t = B(it.m === 2 ? 'laca' : 'mad'), f = B('preto'), e = it.m === 2 ? 1 : ESC.mad;
      t.bloco(0, 0, 0.36, W, D, 0.4, 0.006, e); t.bloco(0.06, 0.06, 0.12, W - 0.06, D - 0.06, 0.145, 0.004, e);
      [[0.04, 0.04], [W - 0.065, 0.04], [0.04, D - 0.065], [W - 0.065, D - 0.065]].forEach(function (q) { f.caixa(q[0], q[1], 0, q[0] + 0.025, q[1] + 0.025, 0.36, 1, 15); });
    } },
    rack_tv: { nome: 'Rack com TV', tam: [1.6, 0.42], alt: 1.3, faz: function (it, B) {
      var W = it.w, D = it.d, m = B('mad'), x, tw = Math.min(1.2, W * 0.72);
      m.bloco(0, 0.02, 0.14, W, D, 0.56, 0.006, ESC.mad); B('borracha').caixa(0.04, 0.05, 0, W - 0.04, D - 0.05, 0.14, 1, 15);
      for (x = 0; x < 3; x++) { B('laca').bloco(0.012 + x * (W - 0.024) / 3 + 0.004, D, 0.165, 0.012 + (x + 1) * (W - 0.024) / 3 - 0.004, D + 0.016, 0.535, 0.003, 1); B('inox').caixa(0.012 + (x + 0.5) * (W - 0.024) / 3 - 0.07, D + 0.016, 0.47, 0.012 + (x + 0.5) * (W - 0.024) / 3 + 0.07, D + 0.034, 0.482, 1); }
      B('preto').bloco(W / 2 - 0.16, D / 2 - 0.1, 0.56, W / 2 + 0.16, D / 2 + 0.1, 0.575, 0.004, 1); B('preto').caixa(W / 2 - 0.03, D / 2 - 0.02, 0.575, W / 2 + 0.03, D / 2 + 0.02, 0.66, 1, 15);
      B('tela').bloco(W / 2 - tw / 2, D / 2 - 0.02, 0.64, W / 2 + tw / 2, D / 2 + 0.02, 0.64 + tw * 0.575, 0.006, 1);
    } },
    estante: { nome: 'Estante', tam: [0.9, 0.32], alt: 1.85, modelos: ['Madeira', 'Branca'], faz: function (it, B) {
      var W = it.w, D = it.d, m = B(it.m === 2 ? 'laca' : 'mad'), e = it.m === 2 ? 1 : ESC.mad, k, j, x, cores = ['vermelho', 'tecEscuro', 'verde', 'laca', 'couro', 'tecBege'], hb;
      m.caixa(0, 0, 0, 0.022, D, 1.8, e); m.caixa(W - 0.022, 0, 0, W, D, 1.8, e); m.caixa(0.022, 0, 0, W - 0.022, 0.012, 1.8, e, 8);
      for (k = 0; k < 6; k++) m.caixa(0.022, 0.012, 0.06 + k * 0.344, W - 0.022, D, 0.082 + k * 0.344, e, 8 | 16 | 32);
      for (k = 1; k < 5; k++) for (j = 0, x = 0.05 + (k % 2) * 0.1; j < 5 + (k % 3) && x < W - 0.12; j++) { hb = 0.2 + ((k * 7 + j * 5) % 6) * 0.015; B(cores[(k * 3 + j) % 6]).caixa(x, 0.05, 0.082 + k * 0.344, x + 0.03 + ((j + k) % 3) * 0.008, D - 0.05, 0.082 + k * 0.344 + hb, 1, 1 | 2 | 8 | 32); x += 0.034 + ((j + k) % 3) * 0.008; }
      B('planta').pecaLoc(new T3.SphereGeometry(0.09, 8, 6), W * 0.7, D / 2, 0.082 + 0.16, 1, 1.25, 1); B('louca').pecaLoc(new T3.CylinderGeometry(0.06, 0.045, 0.09, 12), W * 0.7, D / 2, 0.082 + 0.045);
    } },
    luminaria_piso: { nome: 'Luminária de piso', tam: [0.36, 0.36], alt: 1.6, redondo: true, faz: function (it, B) {
      var c = it.w / 2;
      B('preto').pecaLoc(new T3.CylinderGeometry(0.14, 0.15, 0.02, 20), c, c, 0.01); B('preto').tuboLoc([c, c, 0.02], [c, c, 1.32], 0.011, 8);
      B('tecBege').pecaLoc(new T3.CylinderGeometry(0.13, 0.17, 0.26, 22, 1, true), c, c, 1.45); B('luzFora').pecaLoc(new T3.SphereGeometry(0.045, 10, 8), c, c, 1.42);
    } },
    mesa_jantar: { nome: 'Mesa de jantar com 4 cadeiras', tam: [1.4, 1.7], alt: 0.95, faz: function (it, B) {
      var W = it.w, D = it.d, m = B('mad'), y0 = D / 2 - 0.42, y1 = D / 2 + 0.42;
      m.bloco(0, y0, 0.72, W, y1, 0.76, 0.006, ESC.mad); m.caixa(0.08, y0 + 0.06, 0.64, W - 0.08, y1 - 0.06, 0.72, ESC.mad, 15);
      [[0.06, y0 + 0.05], [W - 0.12, y0 + 0.05], [0.06, y1 - 0.11], [W - 0.12, y1 - 0.11]].forEach(function (q) { m.caixa(q[0], q[1], 0, q[0] + 0.06, q[1] + 0.06, 0.72, ESC.mad, 15); });
      [W * 0.27, W * 0.73].forEach(function (x) { pecaCadeira(B, x, y0 - 0.14, -1); pecaCadeira(B, x, y1 + 0.14, 1); });
    } },
    cadeira: { nome: 'Cadeira', tam: [0.46, 0.46], alt: 0.92, redondo: true, faz: function (it, B) { pecaCadeira(B, it.w / 2, it.d / 2, -1); } },
    cama_casal: { nome: 'Cama de casal', tam: [1.5, 2.0], alt: 1.05, modelos: ['Bege', 'Cinza', 'Escura', 'Azul-marinho'], faz: function (it, B) { pecaCama(B, it.w, it.d, it.m); } },
    cama_solteiro: { nome: 'Cama de solteiro', tam: [0.95, 2.0], alt: 1.05, modelos: ['Bege', 'Cinza', 'Escura', 'Azul-marinho'], faz: function (it, B) { pecaCama(B, it.w, it.d, it.m); } },
    criado_mudo: { nome: 'Criado-mudo', tam: [0.45, 0.4], alt: 0.55, redondo: true, modelos: ['Madeira', 'Branco'], faz: function (it, B) {
      var W = it.w, D = it.d, m = B(it.m === 2 ? 'laca' : 'mad'), e = it.m === 2 ? 1 : ESC.mad;
      m.bloco(0, 0, 0.12, W, D - 0.018, 0.5, 0.006, e); m.bloco(-0.01, -0.01, 0.5, W + 0.01, D + 0.004, 0.525, 0.005, e);
      [[0.03, 0.03], [W - 0.065, 0.03], [0.03, D - 0.085], [W - 0.065, D - 0.085]].forEach(function (q) { m.caixa(q[0], q[1], 0, q[0] + 0.035, q[1] + 0.035, 0.12, 1, 15); });
      [[0.135, 0.3], [0.315, 0.485]].forEach(function (z) { B('laca').bloco(0.012, D - 0.018, z[0], W - 0.012, D, z[1], 0.003, 1); B('inox').caixa(W / 2 - 0.05, D, (z[0] + z[1]) / 2 - 0.005, W / 2 + 0.05, D + 0.016, (z[0] + z[1]) / 2 + 0.005, 1); });
    } },
    guarda_roupa: { nome: 'Guarda-roupa', tam: [1.6, 0.58], alt: 2.2, modelos: ['Branco', 'Madeira'], faz: function (it, B) {
      var W = it.w, D = it.d, k, n = Math.max(2, Math.round(W / 0.53)), w = W / n, p = B(it.m === 2 ? 'mad' : 'armario'), e = it.m === 2 ? ESC.mad : 1;
      B('borracha').caixa(0.003, 0.01, 0.06, W - 0.003, D - 0.02, 2.17, 1); B('borracha').caixa(0.03, 0.04, 0, W - 0.03, D - 0.06, 0.06, 1, 15);
      p.caixa(0, 0.004, 0.058, 0.004, D - 0.004, 2.18, e); p.caixa(W - 0.004, 0.004, 0.058, W, D - 0.004, 2.18, e); p.caixa(0, 0.004, 2.17, W, D - 0.004, 2.18, e);
      for (k = 0; k < n; k++) { p.bloco(k * w + 0.002, D - 0.02, 0.062, (k + 1) * w - 0.002, D, 2.176, 0.003, e); B('inox').caixa(k % 2 ? k * w + 0.04 : (k + 1) * w - 0.052, D, 0.95, k % 2 ? k * w + 0.052 : (k + 1) * w - 0.04, D + 0.022, 1.25, 1); }
    } },
    escrivaninha: { nome: 'Escrivaninha', tam: [1.1, 0.55], alt: 0.78, modelos: ['Tampo de madeira', 'Branca'], faz: function (it, B) {
      var W = it.w, D = it.d, m = B(it.m === 2 ? 'armario' : 'mad'), l = B('laca');
      m.bloco(0, 0, 0.72, W, D, 0.755, 0.005, it.m === 2 ? 1 : ESC.mad); l.caixa(0.03, 0.03, 0, 0.06, D - 0.03, 0.72, 1, 15); l.caixa(W - 0.4, 0.03, 0.2, W - 0.03, D - 0.03, 0.72, 1);
      l.caixa(W - 0.06, 0.03, 0, W - 0.03, D - 0.03, 0.2, 1, 15); l.caixa(W - 0.4, 0.03, 0, W - 0.37, D - 0.03, 0.2, 1, 15);
      [[0.22, 0.45], [0.47, 0.7]].forEach(function (z) { l.bloco(W - 0.395, D - 0.03, z[0], W - 0.035, D - 0.012, z[1], 0.003, 1); B('inox').caixa(W - 0.27, D - 0.012, (z[0] + z[1]) / 2 - 0.005, W - 0.16, D + 0.004, (z[0] + z[1]) / 2 + 0.005, 1); });
    } },
    espreguicadeira: { nome: 'Espreguiçadeira', tam: [0.68, 1.9], alt: 0.75, faz: function (it, B) {
      var W = it.w, D = it.d, f = B('laca'), t = B('tecBege'), yq = D * 0.36;
      [[0.02, 0.12], [W - 0.07, 0.12], [0.02, D - 0.2], [W - 0.07, D - 0.2]].forEach(function (q) { f.caixa(q[0], q[1], 0, q[0] + 0.05, q[1] + 0.05, 0.28, 1, 15); });
      f.caixa(0, yq, 0.28, 0.05, D, 0.33, 1); f.caixa(W - 0.05, yq, 0.28, W, D, 0.33, 1); f.caixa(0, D - 0.05, 0.28, W, D, 0.33, 1);
      t.almofada(0.04, yq, 0.31, W - 0.04, D - 0.03, 0.39, 0.03, ESC.tec, [2, 1, 0.006]);
      f.face([0, yq, 0.3], [0.05, yq, 0.3], [0.05, 0.04, 0.72], [0, 0.04, 0.72], [0, -1, 0.4], 1); f.face([W - 0.05, yq, 0.3], [W, yq, 0.3], [W, 0.04, 0.72], [W - 0.05, 0.04, 0.72], [0, -1, 0.4], 1);
      t.face([0.04, yq + 0.02, 0.36], [W - 0.04, yq + 0.02, 0.36], [W - 0.04, 0.06, 0.76], [0.04, 0.06, 0.76], [0, 1, 0.6], ESC.tec); t.face([0.04, yq, 0.3], [W - 0.04, yq, 0.3], [W - 0.04, 0.035, 0.72], [0.04, 0.035, 0.72], [0, -1, -0.6], ESC.tec);
      f.tuboLoc([0.03, 0.05, 0], [0.03, 0.05, 0.72], 0.014, 6); f.tuboLoc([W - 0.03, 0.05, 0], [W - 0.03, 0.05, 0.72], 0.014, 6);
    } },
    ombrelone: { nome: 'Ombrelone', tam: [0.5, 0.5], alt: 2.3, redondo: true, faz: function (it, B) {
      var c = it.w / 2, k, a0, a1, R = 1.25, t = B('tecBege'), top = [c, c, 2.42];
      B('conc').pecaLoc(new T3.CylinderGeometry(0.22, 0.24, 0.08, 20), c, c, 0.04); B('alu').tuboLoc([c, c, 0.08], [c, c, 2.4], 0.022, 10);
      for (k = 0; k < 8; k++) {
        a0 = k * Math.PI / 4; a1 = (k + 1) * Math.PI / 4;
        var p0 = [c + Math.cos(a0) * R, c + Math.sin(a0) * R, 2.08], p1 = [c + Math.cos(a1) * R, c + Math.sin(a1) * R, 2.08], nn = [Math.cos((a0 + a1) / 2) * 0.3, Math.sin((a0 + a1) / 2) * 0.3, 1];
        t.tri(top, p0, p1, nn, [[0.5, 1], [0, 0], [1, 0]]); t.tri(top, p1, p0, [-nn[0], -nn[1], -1], [[0.5, 1], [1, 0], [0, 0]]);
        B('alu').tuboLoc([c, c, 2.36], [p0[0], p0[1], 2.07], 0.006, 4);
      }
    } }
  }, k, T = { sofa2: [[1.45, 0.92], 0.85], sofa3: [[2.05, 0.92], 0.85], painel_tv: [[1.6, 0.42], 2.2], aparador_cafe: [[1.05, 0.36], 1.0], mesinha: [[0.55, 0.4], 0.95], tapete: [[1.9, 1.4], 0.05], geladeira: [[0.7, 0.68], 1.76],
    maquina: [[0.6, 0.63], 1.0], espelho_apoiado: [[0.45, 0.16], 0.8], sofa_fibra: [[1.06, 0.68], 0.75], poltrona_fibra: [[0.62, 0.62], 0.75], mesa_fibra: [[0.52, 0.36], 0.36], vaso_planta: [[0.3, 0.3], 1.7] };
  for (k in N) PECAS[k] = N[k];
  for (k in T) if (PECAS[k]) { PECAS[k].tam = T[k][0]; PECAS[k].alt = T[k][1]; }
  PECAS.sofa2.modelos = PECAS.sofa3.modelos = ['Cinza', 'Bege', 'Couro'];
  /* etapa 3B — superfícies de apoio: [u0, v0, u1, v1 (frações da largura e da profundidade), altura do tampo, folga de altura] */
  var AP = { criado_mudo: [[0, 0, 1, 1, 0.525, 0.9]], mesa_centro: [[0, 0, 1, 1, 0.4, 0.9]], mesa_jantar: [[0, 0.253, 1, 0.747, 0.76, 0.9]], escrivaninha: [[0, 0, 1, 1, 0.755, 0.9]], aparador_cafe: [[0, 0, 1, 1, 0.752, 0.9]],
    rack_tv: [[0, 0, 0.2, 1, 0.56, 0.9], [0.8, 0, 1, 1, 0.56, 0.9]], mesinha: [[0, 0, 1, 1, 0.492, 0.5]], painel_tv: [[0, 0, 1, 1, 0.64, 0.3]], mesa_fibra: [[0, 0, 1, 1, 0.37, 0.9]], prateleira_parede: [[0, 0, 1, 1, 0.035, 0.6]],
    estante: [[0.03, 0.05, 0.97, 1, 0.426, 0.3], [0.03, 0.05, 0.97, 1, 0.77, 0.3], [0.03, 0.05, 0.97, 1, 1.114, 0.3], [0.03, 0.05, 0.97, 1, 1.458, 0.3]] };
  var NB = {
    abajur: { nome: 'Abajur', tam: [0.22, 0.22], alt: 0.42, pequeno: true, redondo: true, faz: function (it, B) {
      var c = it.w / 2;
      B('louca').pecaLoc(new T3.CylinderGeometry(0.035, 0.06, 0.2, 16), c, c, 0.1); B('inox').tuboLoc([c, c, 0.2], [c, c, 0.27], 0.006, 6);
      B('tecBege').pecaLoc(new T3.CylinderGeometry(0.075, 0.105, 0.16, 20, 1, true), c, c, 0.33); B('luzFora').pecaLoc(new T3.SphereGeometry(0.03, 10, 8), c, c, 0.31);
    } },
    livros: { nome: 'Livros', tam: [0.24, 0.17], alt: 0.1, pequeno: true, faz: function (it, B) {
      B('vermelho').bloco(0, 0.005, 0, it.w, it.d, 0.03, 0.003, 1, true); B('laca').caixa(0.004, 0.012, 0.004, it.w - 0.002, it.d + 0.001, 0.026, 1, 2 | 8);
      B('tecEscuro').bloco(0.012, 0, 0.03, it.w - 0.01, it.d - 0.012, 0.062, 0.003, 1, true); B('verde').bloco(0.02, 0.012, 0.062, it.w - 0.03, it.d - 0.02, 0.088, 0.003, 1, true);
    } },
    porta_retrato: { nome: 'Porta-retrato', tam: [0.19, 0.07], alt: 0.2, pequeno: true, faz: function (it, B) {
      var W = it.w, m = B('mad');
      m.face([0, 0.01, 0], [W, 0.01, 0], [W, 0.05, 0.19], [0, 0.05, 0.19], [0, -1, 0.2], ESC.mad); m.face([0, 0.016, 0], [W, 0.016, 0], [W, 0.056, 0.19], [0, 0.056, 0.19], [0, 1, -0.2], ESC.mad);
      B('tecBege').face([0.02, 0.0175, 0.02], [W - 0.02, 0.0175, 0.02], [W - 0.02, 0.0535, 0.172], [0.02, 0.0535, 0.172], [0, 1, -0.2], 1); m.caixa(W / 2 - 0.006, 0.0, 0, W / 2 + 0.006, 0.012, 0.13, 1);
    } },
    /* peças de PAREDE: y = 0 é a parede; desenhadas a partir da base (z = 0 é o pé da peça) */
    quadro: { nome: 'Quadro', tam: [0.7, 0.035], alt: 0.5, parede: 1.5, faz: function (it, B) {
      var W = it.w, H = 0.5, m = B('preto');
      m.bloco(0, 0, 0, W, 0.03, H, 0.004, 1); B('laca').caixa(0.03, 0.03, 0.03, W - 0.03, 0.032, H - 0.03, 1, 8);
      B('tecBege').caixa(0.09, 0.032, 0.09, W - 0.09, 0.0335, H - 0.09, 1, 8); B('mostarda').caixa(0.14, 0.0335, 0.13, W * 0.55, 0.0345, H - 0.16, 1, 8); B('tecEscuro').caixa(W * 0.45, 0.0345, 0.17, W - 0.15, 0.0355, H - 0.12, 1, 8);
    } },
    espelho_parede: { nome: 'Espelho de parede', tam: [0.5, 0.03], alt: 1.2, parede: 1.25, faz: function (it, B) {
      B('mad').bloco(0, 0, 0, it.w, 0.026, 1.2, 0.004, ESC.mad); B('cromo').caixa(0.035, 0.026, 0.035, it.w - 0.035, 0.028, 1.165, 1, 8);
    } },
    tv_parede: { nome: 'TV de parede', tam: [1.1, 0.07], alt: 0.64, parede: 1.3, modelos: ['Desligada', 'Tela azul'], faz: function (it, B) {
      var W = it.w, k;
      B('preto').caixa(W / 2 - 0.15, 0, 0.22, W / 2 + 0.15, 0.03, 0.42, 1); B('tela').bloco(0, 0.03, 0, W, 0.065, 0.64, 0.006, 1);
      if (it.m === 2) {                                                // tela acesa: fundo azul e faixas claras abstratas (sem imagem de ninguém)
        B('luzTela').caixa(0.014, 0.065, 0.014, W - 0.014, 0.0655, 0.626, 1, 8);
        for (k = 0; k < 4; k++) B('luzNeonA').quad([0.014, 0.0662, 0.08 + k * 0.13], [W - 0.014, 0.0662, 0.2 + k * 0.13], [W - 0.014, 0.0662, 0.225 + k * 0.13], [0.014, 0.0662, 0.105 + k * 0.13], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        B('luzHaloA').quad([-0.35, 0.004, -0.3], [W + 0.35, 0.004, -0.3], [W + 0.35, 0.004, 0.94], [-0.35, 0.004, 0.94], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
    } },
    prateleira_parede: { nome: 'Prateleira de parede', tam: [0.8, 0.22], alt: 0.035, parede: 1.4, faz: function (it, B) {
      B('mad').bloco(0, 0, 0, it.w, it.d, 0.035, 0.004, ESC.mad); B('preto').caixa(0.1, 0, -0.12, 0.115, 0.16, 0, 1); B('preto').caixa(it.w - 0.115, 0, -0.12, it.w - 0.1, 0.16, 0, 1);
    } }
  };
  /* 2ª leva: mesma linha do quarto3d (sem marca nem logotipo). Arestas com bisel (bloco/almofada), nada branco nem preto puros */
  var NC = {
    luminaria_globo: { nome: 'Luminária globo', tam: [0.26, 0.26], alt: 0.28, pequeno: true, redondo: true, faz: function (it, B) { var c = it.w / 2; B('preto').pecaLoc(new T3.CylinderGeometry(0.06, 0.075, 0.03, 20), c, c, 0.015); B('luzSuave').pecaLoc(new T3.SphereGeometry(0.12, 22, 16), c, c, 0.145); } },
    lanterna_decor: { nome: 'Lanterna decorativa', tam: [0.2, 0.2], alt: 0.37, pequeno: true, redondo: true, faz: function (it, B) {
      var m = B('preto'), c = it.w / 2, h = 0.085;
      m.bloco(c - h, c - h, 0, c + h, c + h, 0.02, 0.004, 1); m.bloco(c - h, c - h, 0.26, c + h, c + h, 0.275, 0.004, 1);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { m.caixa(c + q[0] * 0.076 - 0.007, c + q[1] * 0.076 - 0.007, 0.02, c + q[0] * 0.076 + 0.007, c + q[1] * 0.076 + 0.007, 0.26, 1, 15); });
      m.pecaLoc(new T3.ConeGeometry(0.1, 0.06, 4), c, c, 0.305, 1, 1, 1, 45); m.pecaLoc(new T3.TorusGeometry(0.03, 0.004, 5, 14), c, c, 0.352);
      B('louca').pecaLoc(new T3.CylinderGeometry(0.028, 0.028, 0.1, 12), c, c, 0.07); B('luzSuave').pecaLoc(new T3.SphereGeometry(0.014, 8, 6), c, c, 0.136, 1, 1.6, 1);
    } },
    colecao_livros: { nome: 'Coleção de livros', tam: [0.42, 0.17], alt: 0.26, pequeno: true, faz: function (it, B) {
      var cs = ['vermelho', 'tecEscuro', 'verde', 'mostarda', 'laca', 'tecAzul', 'couro', 'tecTerra'], x = 0.005, k, w, h;
      for (k = 0; x < it.w - 0.045; k++) { w = 0.028 + (k * 7 % 4) * 0.006; h = 0.2 + (k * 5 % 5) * 0.012; B(cs[k % 8]).bloco(x, 0.01 + (k % 3) * 0.006, 0, x + w, it.d - 0.004, h, 0.003, 1, true); x += w + 0.002; }
    } },
    jiboia: { nome: 'Jiboia pendente', tam: [0.24, 0.24], alt: 0.3, pequeno: true, redondo: true, faz: function (it, B) {
      /* perto da borda de uma prateleira os ramos caem pela frente dela; no meio de uma mesa ou no chão ficam curtos, em volta do vaso */
      var c = it.w / 2, g = B('planta'), cl = B('verde'), sup = it.em && S3.itens ? S3.itens.filter(function (q) { return q.id === it.em; })[0] : null, th0 = Math.PI / 2, borda = 0, pende = false, e, tp, k, j, th, R, L, P, Q, n;
      if (sup && PECAS[sup.k].tops) {
        e = eixosItem(sup); tp = PECAS[sup.k].tops.filter(function (t) { return Math.abs((sup.z || 0) + t[4] - it.z) < 0.03; })[0];
        if (tp) { borda = tp[3] * sup.d - ((it.x - sup.x) * e.f[0] + (it.y - sup.y) * e.f[1] + sup.d / 2); if (borda < 0.27) { pende = true; th0 = Math.atan2(Math.cos((it.g - sup.g) * Math.PI / 180), Math.sin((it.g - sup.g) * Math.PI / 180)); } }
      }
      function pt(r, a, z) { return [c + Math.cos(a) * r, c + Math.sin(a) * r, z]; }
      function folha(p, a, deitada, q) { (q % 4 === 3 ? cl : g).pecaLoc(new T3.SphereGeometry(0.031, 8, 5), p[0], p[1], p[2], 1, deitada ? 0.2 : 1.3, deitada ? 1.3 : 0.2, a * 57.3 + 90 + ((q * 37) % 50 - 25)); }
      B('louca').pecaLoc(new T3.CylinderGeometry(0.085, 0.06, 0.13, 16), c, c, 0.065); B('borracha').pecaLoc(new T3.CylinderGeometry(0.078, 0.078, 0.008, 16), c, c, 0.127);
      for (k = 0; k < 6; k++) folha(pt(0.04, k * 1.05, 0.165 + (k % 2) * 0.012), k * 1.05, false, k);                                    // tufo em cima do vaso
      for (k = 0; k < 8; k++) {
        th = pende ? th0 + (k - 3.5) * 0.3 : k * 0.785 + 0.3; R = pende ? Math.min(0.3, Math.max(0.14, borda / Math.max(0.4, Math.cos(th - th0)) + 0.03)) : 0.15;
        L = pende ? Math.min(0.7, Math.max(0.1, (it.z || 0) - 0.04)) * (0.45 + 0.55 * ((k * 0.618) % 1)) : 0;
        P = [pt(0.07, th, 0.125), pt(0.105, th, 0.15)];
        if (pende) { P.push(pt((0.105 + R) / 2, th, 0.07), pt(R, th, 0.014)); for (j = 1; 0.014 - j * 0.085 > -L; j++) P.push(pt(R + 0.02 + 0.01 * Math.sin(j * 1.7 + k), th + 0.05 * Math.sin(j + k), 0.014 - j * 0.085)); }
        else P.push(pt(0.15, th + 0.1, 0.06), pt(0.185, th + 0.2, 0.014), pt(0.215, th + 0.38, 0.012));
        for (n = 1; n < P.length; n++) {
          Q = P[n]; g.tuboLoc(P[n - 1], Q, 0.0035, 5); e = n > 3 && pende ? (n % 2 ? 0.02 : -0.02) : 0;                               // as folhas que pendem alternam de lado
          folha([Q[0] - Math.sin(th) * e, Q[1] + Math.cos(th) * e, Q[2] - (e ? 0.03 : -0.005)], th + (e ? e * 12 : 0), !e, k * 5 + n);
        }
      }
    } },
    espada: { nome: 'Espada-de-são-jorge', tam: [0.3, 0.3], alt: 0.95, redondo: true, faz: function (it, B) {
      var c = it.w / 2, g = B('planta'), k, a, r, h, ca, sa;
      B('louca').pecaLoc(new T3.CylinderGeometry(0.13, 0.1, 0.26, 18), c, c, 0.13); B('borracha').pecaLoc(new T3.CylinderGeometry(0.12, 0.12, 0.01, 18), c, c, 0.256);
      for (k = 0; k < 11; k++) { a = k * 2.4; ca = Math.cos(a); sa = Math.sin(a); r = 0.02 + (k % 4) * 0.022; h = 0.42 + (k * 7 % 5) * 0.07;
        g.face([c + ca * r - sa * 0.028, c + sa * r + ca * 0.028, 0.25], [c + ca * r + sa * 0.028, c + sa * r - ca * 0.028, 0.25], [c + ca * (r + 0.05) + sa * 0.008, c + sa * (r + 0.05) - ca * 0.008, 0.25 + h], [c + ca * (r + 0.05) - sa * 0.008, c + sa * (r + 0.05) + ca * 0.008, 0.25 + h], [ca, sa, 0.1], 1); }
    } },
    pufe: { nome: 'Pufe', tam: [0.5, 0.5], alt: 0.42, redondo: true, cores: 'tecido', faz: function (it, B) { B('tecCinza').almofada(0.01, 0.01, 0.03, it.w - 0.01, it.d - 0.01, 0.42, 0.09, ESC.tec, [2, 1, 0.02]); B('preto').caixa(0.06, 0.06, 0, it.w - 0.06, it.d - 0.06, 0.03, 1, 15); } },
    tapete_redondo: { nome: 'Tapete redondo', tam: [1.6, 1.6], alt: 0.03, chao: true, faz: function (it, B) { B('tapete').pecaLoc(new T3.CylinderGeometry(it.w / 2, it.w / 2, 0.022, 44), it.w / 2, it.d / 2, 0.013); } },
    caixa_som: { nome: 'Caixa de som', tam: [0.2, 0.22], alt: 0.34, pequeno: true, faz: function (it, B) {
      var W = it.w, D = it.d; B('preto').bloco(0, 0, 0, W, D, 0.34, 0.012, 1); B('tecEscuro').caixa(0.015, D, 0.015, W - 0.015, D + 0.004, 0.325, 1, 8);
      B('borracha').pecaLoc(new T3.CylinderGeometry(0.06, 0.06, 0.006, 20).rotateX(Math.PI / 2), W / 2, D + 0.005, 0.11); B('borracha').pecaLoc(new T3.CylinderGeometry(0.03, 0.03, 0.006, 16).rotateX(Math.PI / 2), W / 2, D + 0.005, 0.25);   // cones foscos
      B('cromo').pecaLoc(new T3.TorusGeometry(0.06, 0.004, 5, 20), W / 2, D + 0.006, 0.11); B('cromo').pecaLoc(new T3.TorusGeometry(0.03, 0.003, 5, 16), W / 2, D + 0.006, 0.25);
    } },
    console_jogo: { nome: 'Videogame', tam: [0.3, 0.24], alt: 0.08, pequeno: true, faz: function (it, B) { B('laca').bloco(0, 0.02, 0, it.w, it.d, 0.055, 0.012, 1); B('preto').bloco(0.02, 0.03, 0.055, it.w - 0.02, it.d - 0.01, 0.07, 0.006, 1); B('luzSuave').caixa(0.04, it.d, 0.024, it.w - 0.04, it.d + 0.002, 0.03, 1, 8); } },
    estante_iluminada: { nome: 'Estante iluminada', tam: [0.9, 0.32], alt: 1.85, modelos: ['Madeira', 'Branca'], faz: function (it, B, A, cfg, O, zb) { PECAS.estante.faz(it, B, A, cfg, O, zb);
      for (var q = 1, z, W = it.w, D = it.d; q < 6; q++) {              // fita de luz debaixo de cada prateleira, com o clarão no fundo e na tábua de baixo
        z = 0.052 + q * 0.344; B('luzSuave').caixa(0.04, 0.03, z, W - 0.04, 0.045, z + 0.006, 1, 16 | 8);
        B('luzHalo').quad([0.024, 0.0135, z], [W - 0.024, 0.0135, z], [W - 0.024, 0.0135, z - 0.3], [0.024, 0.0135, z - 0.3], [0, 1, 0], [[0.5, 0.5], [0.5, 0.5], [0.5, 1], [0.5, 1]]);
        B('luzHalo').quad([0.024, 0.013, z - 0.3085], [W - 0.024, 0.013, z - 0.3085], [W - 0.024, D - 0.01, z - 0.3085], [0.024, D - 0.01, z - 0.3085], [0, 0, 1], [[0.5, 0.62], [0.5, 0.62], [0.5, 1], [0.5, 1]]);
      }
    } },
    neon_parede: { nome: 'Neon de parede', tam: [0.6, 0.03], alt: 0.5, parede: 1.6, cores: 'neon', modelos: ['Coração', 'Estrela', 'Raio', 'Lua', 'OI', 'LAR'], faz: function (it, B) {
      var m = B('luzNeonR'), W = it.w, H = 0.5, F = [null,
        [[[0.5, 0.08], [0.14, 0.5], [0.12, 0.72], [0.25, 0.9], [0.4, 0.88], [0.5, 0.72], [0.6, 0.88], [0.75, 0.9], [0.88, 0.72], [0.86, 0.5], [0.5, 0.08]]],
        [[[0.5, 0.95], [0.62, 0.62], [0.95, 0.62], [0.69, 0.42], [0.8, 0.08], [0.5, 0.28], [0.2, 0.08], [0.31, 0.42], [0.05, 0.62], [0.38, 0.62], [0.5, 0.95]]],
        [[[0.62, 0.95], [0.3, 0.5], [0.52, 0.5], [0.38, 0.05], [0.72, 0.58], [0.5, 0.58], [0.62, 0.95]]],
        [[[0.62, 0.92], [0.42, 0.82], [0.3, 0.62], [0.3, 0.4], [0.42, 0.2], [0.62, 0.1], [0.52, 0.3], [0.48, 0.5], [0.52, 0.7], [0.62, 0.92]]],
        [[[0.12, 0.25], [0.08, 0.5], [0.12, 0.75], [0.25, 0.88], [0.38, 0.75], [0.42, 0.5], [0.38, 0.25], [0.25, 0.12], [0.12, 0.25]], [[0.62, 0.88], [0.88, 0.88]], [[0.75, 0.88], [0.75, 0.12]], [[0.62, 0.12], [0.88, 0.12]]],
        [[[0.06, 0.85], [0.06, 0.15], [0.27, 0.15]], [[0.37, 0.15], [0.5, 0.85], [0.63, 0.15]], [[0.42, 0.42], [0.58, 0.42]], [[0.73, 0.15], [0.73, 0.85], [0.9, 0.85], [0.95, 0.69], [0.9, 0.52], [0.73, 0.52]], [[0.82, 0.52], [0.95, 0.15]]]][it.m || 1] || [];
      B('vidroMesa').caixa(0, 0.004, 0, W, 0.008, H, 1);
      B('luzHaloR').quad([-0.35, 0.002, -0.3], [W + 0.35, 0.002, -0.3], [W + 0.35, 0.002, H + 0.3], [-0.35, 0.002, H + 0.3], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);   // o clarão do neon na parede
      F.forEach(function (l) {                                         // visto de frente, o x da peça cresce para a esquerda: espelha, para o texto sair direito
        for (var q = 0; q + 1 < l.length; q++) m.tuboLoc([(1 - l[q][0]) * W, 0.022, l[q][1] * H], [(1 - l[q + 1][0]) * W, 0.022, l[q + 1][1] * H], 0.008, 6);
        l.forEach(function (v) { m.pecaLoc(new T3.SphereGeometry(0.008, 6, 5), (1 - v[0]) * W, 0.022, v[1] * H); });
      });
    } },
    pc_mesa: { nome: 'Computador de mesa', tam: [0.95, 0.5], alt: 0.5, pequeno: true, alinha: true, modelos: ['Preto', 'Claro com luz azul'], faz: function (it, B) {
      var D = it.d, cl = it.m === 2, p = B(cl ? 'laca' : 'preto');
      B('tecEscuro').bloco(0.3, D - 0.27, 0, 0.92, D - 0.02, 0.004, 0.002, 1, true);                                                   // mousepad
      p.bloco(0.33, D - 0.22, 0.004, 0.7, D - 0.08, 0.022, 0.004, 1, true); B('laca').caixa(0.34, D - 0.21, 0.022, 0.69, D - 0.09, 0.0235, 1, 32);   // teclado
      p.almofada(0.78, D - 0.19, 0.004, 0.84, D - 0.09, 0.036, 0.014, 1);                                                                 // mouse
      p.bloco(0.42, 0.1, 0, 0.62, 0.24, 0.012, 0.004, 1, true); p.caixa(0.5, 0.15, 0.012, 0.54, 0.18, 0.14, 1, 15); B('tela').bloco(0.22, 0.13, 0.12, 0.82, 0.16, 0.47, 0.006, 1);   // monitor
      p.bloco(0, 0.04, 0, 0.19, D - 0.06, 0.42, 0.008, 1, true); B('vidroMesa').caixa(0.19, 0.07, 0.03, 0.192, D - 0.09, 0.39, 1, 2); B(cl ? 'luzNeonA' : 'luzSuave').caixa(0.02, D - 0.06, 0.05, 0.03, D - 0.058, 0.37, 1, 8);   // gabinete
      if (cl) { B('luzNeonA').caixa(0.192, 0.09, 0.05, 0.193, D - 0.11, 0.37, 1, 2); B('luzHaloA').quad([-0.25, 0.003, -0.1], [1.2, 0.003, -0.1], [1.2, 0.003, 0.7], [-0.25, 0.003, 0.7], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); B('luzTela').caixa(0.23, 0.16, 0.13, 0.81, 0.1605, 0.46, 1, 8); }   // vidro lateral aceso, clarão na parede e a tela ligada
    } },
    cadeira_gamer: { nome: 'Cadeira gamer', tam: [0.64, 0.64], alt: 1.28, redondo: true, cores: 'tecido', faz: function (it, B) {
      var c = it.w / 2, p = B('preto'), t = B(it.c ? 'tecCinza' : 'tecEscuro'), a = B('tecCinza'), k, an;   // com cor escolhida, a cadeira inteira fica nela
      for (k = 0; k < 5; k++) { an = k * 1.2566; p.tuboLoc([c, c, 0.07], [c + Math.cos(an) * 0.29, c + Math.sin(an) * 0.29, 0.045], 0.018, 6); p.pecaLoc(new T3.SphereGeometry(0.028, 8, 6), c + Math.cos(an) * 0.29, c + Math.sin(an) * 0.29, 0.028); }
      B('cromo').tuboLoc([c, c, 0.07], [c, c, 0.4], 0.022, 10);
      t.almofada(c - 0.24, c - 0.22, 0.4, c + 0.24, c + 0.26, 0.5, 0.04, ESC.tec, [2, 1, 0.012]); a.almofada(c - 0.25, c - 0.2, 0.42, c - 0.19, c + 0.24, 0.52, 0.02, ESC.tec); a.almofada(c + 0.19, c - 0.2, 0.42, c + 0.25, c + 0.24, 0.52, 0.02, ESC.tec);
      t.almofada(c - 0.23, c - 0.3, 0.46, c + 0.23, c - 0.2, 1.18, 0.04, ESC.tec, [1, 1, 0.015]); a.almofada(c - 0.13, c - 0.33, 1.0, c + 0.13, c - 0.24, 1.26, 0.035, ESC.tec);
      a.almofada(c - 0.25, c - 0.29, 0.56, c - 0.2, c - 0.19, 1.1, 0.02, ESC.tec); a.almofada(c + 0.2, c - 0.29, 0.56, c + 0.25, c - 0.19, 1.1, 0.02, ESC.tec);
      [-1, 1].forEach(function (sg) { p.caixa(c + sg * 0.3 - 0.02, c - 0.05, 0.5, c + sg * 0.3 + 0.02, c - 0.02, 0.66, 1, 15); p.bloco(c + sg * 0.3 - 0.035, c - 0.12, 0.66, c + sg * 0.3 + 0.035, c + 0.14, 0.685, 0.006, 1); });
    } }
  };
  for (k in NB) PECAS[k] = NB[k];
  for (k in NC) PECAS[k] = NC[k];
  AP.estante_iluminada = AP.estante;
  for (k in AP) if (PECAS[k]) PECAS[k].tops = AP[k];
  ['sofa2', 'sofa3', 'poltrona'].forEach(function (q) { PECAS[q].cores = 'tecido'; });
  ['rack_tv', 'mesa_jantar', 'cadeira', 'escrivaninha', 'painel_tv', 'prateleira_parede', 'cama_casal', 'cama_solteiro'].forEach(function (q) { PECAS[q].cores = 'madeira'; });
  ['mesa_centro', 'estante', 'estante_iluminada', 'criado_mudo'].forEach(function (q) { PECAS[q].cores = ['madeira', 'laca']; });   // modelo 1 em madeira, modelo 2 em laca
  PECAS.guarda_roupa.cores = ['laca', 'madeira'];
})();
/* categorias do catálogo (ordem em que aparecem na folha "Móveis") */
var CATEGORIAS = [
  ['sala', 'Sala', ['sofa3', 'sofa2', 'poltrona', 'pufe', 'mesa_centro', 'rack_tv', 'painel_tv', 'estante', 'estante_iluminada', 'tapete', 'tapete_redondo', 'caixa_som', 'console_jogo', 'mesinha', 'aparador_cafe']],
  ['quarto', 'Quarto', ['cama_casal', 'cama_solteiro', 'criado_mudo', 'guarda_roupa', 'escrivaninha', 'pc_mesa', 'cadeira_gamer', 'cadeira', 'espelho_apoiado']],
  ['jantar', 'Jantar e cozinha', ['mesa_jantar', 'cadeira', 'geladeira', 'maquina']],
  ['fora', 'Varanda e terraço', ['sofa_fibra', 'poltrona_fibra', 'mesa_fibra', 'espreguicadeira', 'ombrelone', 'vaso_planta']],
  ['enfeite', 'Enfeites', ['abajur', 'luminaria_globo', 'lanterna_decor', 'livros', 'colecao_livros', 'porta_retrato', 'jiboia', 'espada', 'vaso_planta', 'luminaria_piso', 'tapete', 'espelho_apoiado']],
  ['parede', 'Parede', ['quadro', 'espelho_parede', 'tv_parede', 'prateleira_parede', 'neon_parede']]
];

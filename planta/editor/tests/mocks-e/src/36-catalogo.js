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
  var md = B('mad'), tc = B(m === 2 ? 'tecCinza' : m === 3 ? 'tecEscuro' : 'tecBege'), br = B('tecBranco'), np = W > 1.2 ? 2 : 1, k, wp = (W - 0.16) / np;
  md.bloco(0, 0, 0.3, W, 0.06, 1.05, 0.008, ESC.mad); md.bloco(0.02, 0.06, 0.1, W - 0.02, D, 0.3, 0.006, ESC.mad);
  [[0.05, 0.1], [W - 0.11, 0.1], [0.05, D - 0.1], [W - 0.11, D - 0.1]].forEach(function (q) { md.caixa(q[0], q[1], 0, q[0] + 0.06, q[1] + 0.06, 0.1, 1, 15); });
  br.almofada(0.03, 0.07, 0.3, W - 0.03, D - 0.01, 0.52, 0.05, ESC.tec);
  tc.almofada(0.012, 0.62, 0.36, W - 0.012, D + 0.004, 0.555, 0.04, ESC.tec, [2, 1, 0.012]);
  for (k = 0; k < np; k++) br.almofada(0.08 + k * wp + 0.02, 0.1, 0.5, 0.08 + (k + 1) * wp - 0.02, 0.5, 0.63, 0.06, ESC.tec, [2, 1, 0.02]);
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
    cama_casal: { nome: 'Cama de casal', tam: [1.5, 2.0], alt: 1.05, modelos: ['Bege', 'Cinza', 'Escura'], faz: function (it, B) { pecaCama(B, it.w, it.d, it.m); } },
    cama_solteiro: { nome: 'Cama de solteiro', tam: [0.95, 2.0], alt: 1.05, modelos: ['Bege', 'Cinza', 'Escura'], faz: function (it, B) { pecaCama(B, it.w, it.d, it.m); } },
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
    escrivaninha: { nome: 'Escrivaninha', tam: [1.1, 0.55], alt: 0.78, faz: function (it, B) {
      var W = it.w, D = it.d, m = B('mad'), l = B('laca');
      m.bloco(0, 0, 0.72, W, D, 0.755, 0.005, ESC.mad); l.caixa(0.03, 0.03, 0, 0.06, D - 0.03, 0.72, 1, 15); l.caixa(W - 0.4, 0.03, 0.2, W - 0.03, D - 0.03, 0.72, 1);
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
    tv_parede: { nome: 'TV de parede', tam: [1.1, 0.07], alt: 0.64, parede: 1.3, faz: function (it, B) {
      B('preto').caixa(it.w / 2 - 0.15, 0, 0.22, it.w / 2 + 0.15, 0.03, 0.42, 1); B('tela').bloco(0, 0.03, 0, it.w, 0.065, 0.64, 0.006, 1);
    } },
    prateleira_parede: { nome: 'Prateleira de parede', tam: [0.8, 0.22], alt: 0.035, parede: 1.4, faz: function (it, B) {
      B('mad').bloco(0, 0, 0, it.w, it.d, 0.035, 0.004, ESC.mad); B('preto').caixa(0.1, 0, -0.12, 0.115, 0.16, 0, 1); B('preto').caixa(it.w - 0.115, 0, -0.12, it.w - 0.1, 0.16, 0, 1);
    } }
  };
  for (k in NB) PECAS[k] = NB[k];
  for (k in AP) if (PECAS[k]) PECAS[k].tops = AP[k];
})();
/* categorias do catálogo (ordem em que aparecem na folha "Móveis") */
var CATEGORIAS = [
  ['sala', 'Sala', ['sofa3', 'sofa2', 'poltrona', 'mesa_centro', 'rack_tv', 'painel_tv', 'estante', 'tapete', 'mesinha', 'aparador_cafe']],
  ['quarto', 'Quarto', ['cama_casal', 'cama_solteiro', 'criado_mudo', 'guarda_roupa', 'escrivaninha', 'cadeira', 'espelho_apoiado']],
  ['jantar', 'Jantar e cozinha', ['mesa_jantar', 'cadeira', 'geladeira', 'maquina']],
  ['fora', 'Varanda e terraço', ['sofa_fibra', 'poltrona_fibra', 'mesa_fibra', 'espreguicadeira', 'ombrelone', 'vaso_planta']],
  ['enfeite', 'Enfeites', ['abajur', 'livros', 'porta_retrato', 'vaso_planta', 'luminaria_piso', 'tapete', 'espelho_apoiado']],
  ['parede', 'Parede', ['quadro', 'espelho_parede', 'tv_parede', 'prateleira_parede']]
];

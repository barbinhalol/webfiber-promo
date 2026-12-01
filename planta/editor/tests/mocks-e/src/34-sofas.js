
/* ---------- sofás: três modelos bem diferentes, de 2 e de 3 lugares. Trocam sem refazer a casa (botão "Sofás") ----------
   Referencial de cada sofá: x ao longo do comprimento (-W/2..W/2), y da frente (-D/2) para as costas (D/2), z para cima. */
var NOME_SOFA = ['Sem sofá', 'Cinza', 'Bege', 'Couro'], FORMA_SOFA = ['Reto', 'Retrátil', 'Baixo'];   // com outra cor de tecido escolhida, o modelo passa a ser chamado pela forma
var FAZ_SOFA = [null,
  function (m, W, D, n) {                                               // 1: reto, tecido cinza, braço fino, pés de madeira
    var x0 = -W / 2, x1 = W / 2, yf = -D / 2, yb = D / 2, t = m('tecCinza'), e = ESC.tec, b = m('tecEscuro'), w = m('mad'), ab = 0.13, ws = (W - 2 * ab) / n, k;
    [[x0 + 0.07, yf + 0.1], [x1 - 0.07, yf + 0.1], [x0 + 0.07, yb - 0.07], [x1 - 0.07, yb - 0.07]].forEach(function (p) { w.tuboLoc([p[0], p[1], 0.15], [p[0], p[1], 0], 0.024, 8, 0.015); });
    b.bloco(x0 + 0.01, yf + 0.05, 0.14, x1 - 0.01, yb - 0.01, 0.3, 0.01, e);
    t.almofada(x0, yf + 0.03, 0.16, x0 + ab, yb, 0.62, 0.035, e); t.almofada(x1 - ab, yf + 0.03, 0.16, x1, yb, 0.62, 0.035, e);
    t.almofada(x0 + ab - 0.01, yb - 0.17, 0.28, x1 - ab + 0.01, yb, 0.8, 0.035, e);
    for (k = 0; k < n; k++) {
      t.almofada(x0 + ab + k * ws + 0.004, yf, 0.29, x0 + ab + (k + 1) * ws - 0.004, yb - 0.15, 0.46, 0.045, e, [2, 1, 0.015]);
      t.almofada(x0 + ab + k * ws + 0.006, yb - 0.33, 0.44, x0 + ab + (k + 1) * ws - 0.006, yb - 0.13, 0.86, 0.06, e, [1, -1, 0.03]);
    }
  },
  function (m, W, D, n) {                                               // 2: retrátil, bege, braço largo, encosto em gomos
    var x0 = -W / 2, x1 = W / 2, yf = -D / 2, yb = D / 2, t = m('tecBege'), e = ESC.tec * 1.5, b = m('borracha'), ab = 0.23, ws = (W - 2 * ab) / n, k, a, c;
    b.caixa(x0 + 0.04, yf + 0.1, 0, x1 - 0.04, yb - 0.04, 0.06, 1, 15);
    t.almofada(x0 + 0.01, yf + 0.06, 0.05, x1 - 0.01, yb, 0.4, 0.05, e);
    t.almofada(x0, yf + 0.02, 0.05, x0 + ab, yb, 0.64, 0.09, e, [2, 1, 0.02]); t.almofada(x1 - ab, yf + 0.02, 0.05, x1, yb, 0.64, 0.09, e, [2, 1, 0.02]);
    for (k = 0; k < n; k++) {
      a = x0 + ab + k * ws; c = a + ws;
      t.almofada(a + 0.004, yf, 0.2, c - 0.004, yf + 0.16, 0.42, 0.06, e, [1, -1, 0.02]);            // frente do assento (por onde abre o retrátil)
      t.almofada(a + 0.004, yf + 0.01, 0.36, c - 0.004, yb - 0.2, 0.5, 0.07, e, [2, 1, 0.03]);
      t.almofada(a + 0.004, yb - 0.36, 0.44, c - 0.004, yb - 0.04, 0.72, 0.09, e, [1, -1, 0.04]);     // gomo lombar
      t.almofada(a + 0.004, yb - 0.3, 0.68, c - 0.004, yb - 0.02, 0.97, 0.1, e, [1, -1, 0.035]);      // gomo da cabeça
    }
  },
  function (m, W, D, n) {                                               // 3: couro caramelo com costura aparente, baixo, pés de metal
    var x0 = -W / 2, x1 = W / 2, yf = -D / 2, yb = D / 2, c = m('couro'), e = ESC.couro, f = m('ferro'), s = m('borracha'), ab = 0.1, ws = (W - 2 * ab) / n, k, xs;
    [[x0 + 0.05, yf + 0.08], [x1 - 0.05, yf + 0.08], [x0 + 0.05, yb - 0.06], [x1 - 0.05, yb - 0.06], [0, yf + 0.08], [0, yb - 0.06]].forEach(function (p) { f.caixa(p[0] - 0.012, p[1] - 0.012, 0, p[0] + 0.012, p[1] + 0.012, 0.17, 1, 15); });
    f.caixa(x0 + 0.04, yf + 0.07, 0.15, x1 - 0.04, yb - 0.05, 0.175, 1);
    c.almofada(x0 + 0.01, yf + 0.04, 0.17, x1 - 0.01, yb - 0.01, 0.27, 0.025, e);
    c.almofada(x0, yf + 0.03, 0.17, x0 + ab, yb, 0.6, 0.03, e); c.almofada(x1 - ab, yf + 0.03, 0.17, x1, yb, 0.6, 0.03, e);
    c.almofada(x0 + ab - 0.005, yf, 0.26, x1 - ab + 0.005, yb - 0.17, 0.43, 0.04, e);
    c.almofada(x0 + ab - 0.005, yb - 0.2, 0.3, x1 - ab + 0.005, yb, 0.78, 0.04, e);
    for (k = 0; k < n; k++) { c.almofada(x0 + ab + k * ws + 0.004, yb - 0.3, 0.42, x0 + ab + (k + 1) * ws - 0.004, yb - 0.16, 0.8, 0.045, e, [1, -1, 0.02]); s.pecaLoc(new T3.SphereGeometry(0.013, 8, 6), x0 + ab + (k + 0.5) * ws, yb - 0.322, 0.63); }
    for (k = 1; k < n; k++) { xs = x0 + ab + k * ws; s.caixa(xs - 0.003, yf + 0.035, 0.428, xs + 0.003, yb - 0.3, 0.4335, 1, 32 | 1 | 2 | 4); s.caixa(xs - 0.003, yf - 0.001, 0.3, xs + 0.003, yf + 0.035, 0.425, 1, 4 | 1 | 2); }
    s.caixa(x0 + ab + 0.03, yf + 0.05, 0.4285, x1 - ab - 0.03, yf + 0.056, 0.433, 1, 32 | 4 | 8);                                 // pesponto ao longo da borda do assento
  }
];
/* uma malha por material, a partir de uma obra */
function malhasDe(O, G) {
  Object.keys(O.m).forEach(function (ch) {
    var geo = O.m[ch].pronta(), mat = MAT[ch] || (ch === 'luzTeto' || ch === 'luzFora' ? MAT.luzOff : MAT.conc), r = REGRA[ch] || {}, mesh;
    if (!geo) return;
    if (mat.vertexColors && !geo.attributes.color) { var cv = new Float32Array(geo.attributes.position.count * 3); cv.fill(1); geo.setAttribute('color', new T3.BufferAttribute(cv, 3)); }   // materiais pintáveis: cor por vértice (branco = cor original)
    mesh = new T3.Mesh(geo, mat); mesh.name = ch; mesh.userData.chave = ch;
    mesh.castShadow = r.sombra !== false && ch.indexOf('luz') !== 0; mesh.receiveShadow = ch.indexOf('luz') !== 0;
    if (r.camada) mesh.layers.set(r.camada);
    if (r.ordem) mesh.renderOrder = r.ordem;
    mesh.matrixAutoUpdate = false; mesh.frustumCulled = true;
    G.add(mesh);
  });
  return G;
}
/* =====================================================================================================
   CATÁLOGO DE PEÇAS (móveis soltos). Cada peça desenha a si mesma a partir de um item da lista:
   faz(it, B, A, cfg, O)   B(ch) = malha no referencial "de parede": x ao longo (0..w), y das costas (0) para a frente (d)
                           A(ch) = malha no referencial "de sofá": centro na origem, x ao longo, y da frente (-d/2) para as costas (d/2)
   chao: não barra a passagem (tapete) · alto: faixa de altura que precisa de parede livre atrás · sofa: segue o botão "Sofás"
   ===================================================================================================== */
function sofaFibra(A, W, D, lug) {                                    // fibra sintética cinza-escura com almofadas (fotos da varanda)
  var m = A('fibra'), a = A('tecEscuro'), e = ESC.fibra, x0 = -W / 2, y0 = -D / 2, k, wa = 0.09, ws = (W - 2 * wa) / lug;
  m.bloco(x0, y0 + 0.03, 0.04, x0 + W, y0 + D, 0.27, 0.012, e); m.bloco(x0, y0 + 0.02, 0.04, x0 + wa, y0 + D, 0.58, 0.02, e); m.bloco(x0 + W - wa, y0 + 0.02, 0.04, x0 + W, y0 + D, 0.58, 0.02, e);
  m.bloco(x0 + wa, y0 + D - 0.1, 0.27, x0 + W - wa, y0 + D, 0.74, 0.02, e);
  for (k = 0; k < lug; k++) { a.almofada(x0 + wa + k * ws + 0.006, y0, 0.27, x0 + wa + (k + 1) * ws - 0.006, y0 + D - 0.1, 0.37, 0.035, ESC.tec, [2, 1, 0.012]); a.almofada(x0 + wa + k * ws + 0.012, y0 + D - 0.2, 0.37, x0 + wa + (k + 1) * ws - 0.012, y0 + D - 0.09, 0.7, 0.04, ESC.tec, [1, -1, 0.015]); }
}
/* cor da peça (etapa 3B): [id, nome, cor da amostra, material]. TROCA_COR diz que materiais do desenho da peça dão lugar ao escolhido */
var CORES_PECA = {
  tecido: [['cinza', 'Cinza', '#868a90', 'tecCinza'], ['bege', 'Bege', '#cfc0a4', 'tecBege'], ['grafite', 'Grafite', '#3d4046', 'tecEscuro'], ['azul', 'Azul', '#4f6f95', 'tecAzul'], ['verde', 'Verde', '#6f8a63', 'tecVerde'], ['terracota', 'Terracota', '#b06a4a', 'tecTerra'], ['caramelo', 'Caramelo', '#b5814f', 'tecCaramelo'], ['branco', 'Branco', '#efede7', 'tecBranco'], ['marinho', 'Azul-marinho', '#1c2c57', 'tecMarinho']],
  tapete: [['bege', 'Bege', '#d9c9a9', 'tapete'], ['marinho', 'Azul-marinho', '#22356a', 'tapeteAzul'], ['cinza', 'Cinza', '#a4a6a8', 'tapeteCinza']],
  led: [['azul', 'Azul', '#5fc8ff', 'luzNeonA', 'luzHaloA'], ['rosa', 'Rosa', '#ff5fa8', 'luzNeonR', 'luzHaloR'], ['amarelo', 'Amarelo', '#ffd95f', 'luzNeonY', 'luzHaloY']],
  madeira: [['clara', 'Madeira clara', '#d9bb8c', 'madClara'], ['media', 'Madeira média', '#a9743f', 'mad'], ['escura', 'Madeira escura', '#5a3a28', 'nogueira']],
  marcenaria: [['mel', 'Carvalho mel', '#d8a45c', 'madMel'], ['clara', 'Madeira clara', '#d9bb8c', 'madClara'], ['media', 'Madeira média', '#a9743f', 'mad'], ['escura', 'Madeira escura', '#5a3a28', 'nogueira']],   // marcenaria dos quartos: nasce em carvalho mel
  laca: [['branca', 'Laca branca', '#f3f1eb', 'laca'], ['preta', 'Laca preta', '#161618', 'preto']],
  neon: [['rosa', 'Rosa', '#ff5fa8', 'luzNeonR', 'luzHaloR'], ['azul', 'Azul', '#5fc8ff', 'luzNeonA', 'luzHaloA'], ['amarelo', 'Amarelo', '#ffd95f', 'luzNeonY', 'luzHaloY']]
};
var TROCA_COR = { tecido: ['tecCinza', 'tecBege', 'couro'], madeira: ['mad'], marcenaria: ['madMel'], laca: ['laca', 'armario'], neon: ['luzNeonR'], tapete: ['tapete'], led: ['luzNeonA'] };
/* a paleta de uma peça pode depender do modelo: 'tecido', ou ['madeira', 'laca'] (modelo 1 em madeira, modelo 2 em laca) */
function paletaDe(pc, m) { var c = pc && pc.cores; return !c ? '' : typeof c === 'string' ? c : c[((m || 1) - 1) % c.length] || ''; }
function corDaPeca(pc, m, id) { var l = CORES_PECA[paletaDe(pc, m)], k; if (id && l) for (k = 0; k < l.length; k++) if (l[k][0] === id) return l[k]; return null; }
var PECAS = {
  sofa2: { nome: 'Sofá de 2 lugares', sofa: true, faz: function (it, B, A, cfg) { var m = it.m || cfg.sofa; if (FAZ_SOFA[m]) FAZ_SOFA[m](A, it.w, it.d, 2); } },
  sofa3: { nome: 'Sofá de 3 lugares', sofa: true, faz: function (it, B, A, cfg) { var m = it.m || cfg.sofa; if (FAZ_SOFA[m]) FAZ_SOFA[m](A, it.w, it.d, 3); } },
  painel_tv: { nome: 'Painel de TV', alto: [0.2, 2.1], faz: function (it, B) {      // painel de madeira com prateleira, gavetas e a TV (foto da sala)
    var W = it.w, D = it.d, m = B('mad'), x;
    m.bloco(0, 0, 0.66, W, 0.035, 1.3, 0.003, ESC.mad); m.bloco(0, 0, 1.305, W, 0.035, 1.96, 0.003, ESC.mad);
    m.bloco(-0.04, 0, 1.965, W * 0.92, 0.26, 2.0, 0.004, ESC.mad); m.bloco(-0.04, 0, 2.0, W * 0.92, 0.03, 2.22, 0.003, ESC.mad);
    m.bloco(-0.06, 0, 0.60, W + 0.06, D, 0.64, 0.004, ESC.mad); m.bloco(-0.06, 0.02, 0.30, W + 0.06, D - 0.02, 0.33, 0.004, ESC.mad);
    [[-0.06, 0.48], [W + 0.06 - 0.54, W + 0.06]].forEach(function (g) { m.bloco(g[0], 0.02, 0.33, g[1], D - 0.03, 0.6, 0.003, ESC.mad); m.bloco(g[0] + 0.004, D - 0.03, 0.334, g[1] - 0.004, D - 0.008, 0.596, 0.003, ESC.mad); });
    B('borracha').caixa(0.48, 0, 0.33, W - 0.48, 0.012, 0.6, 1, 8);
    m = B('inox'); [0.21, W - 0.21].forEach(function (cx) { m.caixa(cx - 0.11, D - 0.008, 0.46, cx + 0.11, D + 0.012, 0.472, 1); });
    x = Math.min(1.14, W * 0.74); B('tela').bloco(W / 2 - x / 2, 0.035, 1.0, W / 2 + x / 2, 0.075, 1.0 + x * 0.575, 0.006, 1);
  } },
  aparador_cafe: { nome: 'Aparador do café', faz: function (it, B, A, cfg, O) {     // tampo de vidro sobre duas colunas de pedra clara, enfeite de ferro; em cima: máquina de cápsulas, bomboniere e uma fruteira
    var W = it.w, D = it.d, m = B('pedraClara'), cw = 0.17, cd = Math.min(0.2, D - 0.08), y0 = 0.05, k, f = B('ferro'), v = B('vidroMesa'), xm = W * 0.2, xb = W * 0.78, ep = 2.4, vao = W - 0.12 - 2 * cw, nr = Math.max(2, Math.round(vao / 0.118));
    [0.06, W - 0.06 - cw].forEach(function (x) { m.bloco(x - 0.015, y0 - 0.015, 0, x + cw + 0.015, y0 + cd + 0.015, 0.05, 0.006, ep); m.bloco(x, y0, 0.05, x + cw, y0 + cd, 0.7, 0.008, ep); m.bloco(x - 0.012, y0 - 0.012, 0.7, x + cw + 0.012, y0 + cd + 0.012, 0.74, 0.006, ep); });
    f.caixa(0.06 + cw, y0 + cd / 2 - 0.006, 0.4, W - 0.06 - cw, y0 + cd / 2 + 0.006, 0.412, 1); f.caixa(0.06 + cw, y0 + cd / 2 - 0.006, 0.528, W - 0.06 - cw, y0 + cd / 2 + 0.006, 0.54, 1);
    for (k = 0; k < nr; k++) {                                         // enfeite de ferro: argolas em pé entre as duas barras, com uma folhinha em cada encontro
      f.pecaLoc(new T3.TorusGeometry(Math.min(0.052, vao / nr / 2 - 0.006), 0.0055, 6, 20), 0.06 + cw + vao * (k + 0.5) / nr, y0 + cd / 2, 0.47);
      if (k) f.pecaLoc(new T3.SphereGeometry(0.017, 8, 6), 0.06 + cw + vao * k / nr, y0 + cd / 2, 0.47, 0.55, 1.5, 0.3);
    }
    v.bloco(-0.04, 0.005, 0.74, W + 0.04, D, 0.752, 0.004, 1);
    m = B('preto'); m.bloco(xm - 0.06, D * 0.3, 0.752, xm + 0.06, D * 0.3 + 0.22, 0.79, 0.008, 1); m.bloco(xm - 0.055, D * 0.3, 0.79, xm + 0.055, D * 0.3 + 0.1, 0.98, 0.012, 1); m.bloco(xm - 0.05, D * 0.3 + 0.08, 0.93, xm + 0.05, D * 0.3 + 0.19, 0.985, 0.012, 1);   // máquina de cápsulas
    B('inox').pecaLoc(new T3.CylinderGeometry(0.012, 0.012, 0.03, 10), xm, D * 0.3 + 0.15, 0.918); B('louca').pecaLoc(new T3.CylinderGeometry(0.03, 0.022, 0.05, 14), xm, D * 0.3 + 0.15, 0.815);
    v.pecaLoc(new T3.SphereGeometry(0.085, 16, 10, 0, 6.2832, 0.5, 2.3), xb, D * 0.55, 0.835); v.pecaLoc(new T3.CylinderGeometry(0.05, 0.062, 0.012, 16), xb, D * 0.55, 0.905); v.pecaLoc(new T3.SphereGeometry(0.018, 10, 8), xb, D * 0.55, 0.925); v.pecaLoc(new T3.CylinderGeometry(0.03, 0.045, 0.02, 14), xb, D * 0.55, 0.762);   // bomboniere de vidro com tampa
    for (k = 0; k < 9; k++) B(k % 3 === 0 ? 'vermelho' : k % 3 === 1 ? 'dourado' : 'verde').pecaLoc(new T3.SphereGeometry(0.016, 8, 6), xb + Math.cos(k * 2.4) * 0.035 * (k % 2 + 0.6), D * 0.55 + Math.sin(k * 2.4) * 0.035 * (k % 2 + 0.6), 0.795 + (k % 3) * 0.02);
    B('dourado').pecaLoc(new T3.SphereGeometry(0.11, 16, 8, 0, 6.2832, 1.75, 1.39), W * 0.49, D * 0.5, 0.865, 1.25, 0.42, 0.7);   // fruteira dourada
  } },
  mesinha: { nome: 'Mesinha vermelha com abajur', redondo: true, faz: function (it, B) {      // baú baixo vermelho com tampo em bandeja, travessa com friso de metal e um abajur de cúpula escura (foto da sala)
    var W = it.w, D = it.d, m = B('vermelho'), cx = W * 0.42, cy = D * 0.5, t = 0.016;
    [[0.012, 0.012], [W - 0.067, 0.012], [0.012, D - 0.067], [W - 0.067, D - 0.067]].forEach(function (q) { m.bloco(q[0], q[1], 0, q[0] + 0.055, q[1] + 0.055, 0.24, 0.006, 1, true); });
    m.bloco(0.05, D - 0.05, 0.07, W - 0.05, D - 0.022, 0.125, 0.004, 1); m.bloco(0.05, 0.022, 0.07, W - 0.05, 0.05, 0.125, 0.004, 1);
    m.bloco(0.004, 0.004, 0.21, W - 0.004, D - 0.004, 0.47, 0.01, 1); m.bloco(-0.012, -0.012, 0.47, W + 0.012, D + 0.012, 0.492, 0.006, 1);
    m.caixa(-0.012, -0.012, 0.492, W + 0.012, -0.012 + t, 0.53, 1, 47); m.caixa(-0.012, D + 0.012 - t, 0.492, W + 0.012, D + 0.012, 0.53, 1, 47);
    m.caixa(-0.012, -0.012 + t, 0.492, -0.012 + t, D + 0.012 - t, 0.53, 1, 47); m.caixa(W + 0.012 - t, -0.012 + t, 0.492, W + 0.012, D + 0.012 - t, 0.53, 1, 47);
    B('inox').caixa(0.09, D - 0.022, 0.088, W - 0.09, D - 0.019, 0.108, 1, 8 | 32 | 16);
    m = B('inox'); m.pecaLoc(new T3.CylinderGeometry(0.058, 0.066, 0.014, 18), cx, cy, 0.499); m.tuboLoc([cx, cy, 0.5], [cx, cy, 0.66], 0.007, 6);
    m = B('tecEscuro'); m.pecaLoc(new T3.CylinderGeometry(0.07, 0.078, 0.3, 22, 1, false), cx, cy, 0.8);
  } },
  tapete: { nome: 'Tapete felpudo', chao: true, faz: function (it, B) { B('tapete').bloco(0, 0, 0.002, it.w, it.d, 0.024, 0.01, ESC.felpa, true); } },
  geladeira: { nome: 'Geladeira duplex', faz: function (it, B) {
    var W = it.w, D = it.d, m = B('armario');
    m.bloco(0.01, 0.03, 0.02, W - 0.01, D - 0.06, 1.76, 0.012, 1); m.bloco(0.012, D - 0.058, 0.03, W - 0.012, D, 1.22, 0.018, 1); m.bloco(0.012, D - 0.058, 1.235, W - 0.012, D, 1.755, 0.018, 1);
    m = B('inox'); m.caixa(0.05, D, 0.75, 0.075, D + 0.035, 1.15, 1); m.caixa(0.05, D, 1.3, 0.075, D + 0.035, 1.6, 1);
    B('borracha').caixa(0.03, 0.05, 0, W - 0.03, D - 0.05, 0.02, 1, 15);
  } },
  maquina: { nome: 'Máquina de lavar', faz: function (it, B) {
    var W = it.w, D = it.d, m = B('armario');
    m.bloco(0.01, 0.03, 0.02, W - 0.01, D, 0.9, 0.02, 1); m.bloco(0.01, 0.03, 0.9, W - 0.01, 0.16, 1.0, 0.015, 1); m.bloco(0.05, 0.18, 0.9, W - 0.05, D - 0.04, 0.925, 0.01, 1);
    B('tela').pecaLoc(new T3.CylinderGeometry(0.17, 0.17, 0.006, 24), W / 2, (0.18 + D - 0.04) / 2, 0.928);
    B('borracha').caixa(0.06, 0.158, 0.93, W - 0.06, 0.162, 0.98, 1, 8);
  } },
  espelho_apoiado: { nome: 'Espelho apoiado', chao: true, faz: function (it, B) {
    var W = it.w, m = B('nogueira');
    m.face([0, 0.14, 0], [W, 0.14, 0], [W, 0.025, 0.78], [0, 0.025, 0.78], [0, 1, 0.2], ESC.mad); m.face([0, 0.125, 0], [W, 0.125, 0], [W, 0.01, 0.78], [0, 0.01, 0.78], [0, -1, -0.2], ESC.mad);
    B('espelho').face([0.025, 0.143, 0.03], [W - 0.025, 0.143, 0.03], [W - 0.025, 0.031, 0.755], [0.025, 0.031, 0.755], [0, 1, 0.2], 1);
  } },
  sofa_fibra: { nome: 'Sofá de fibra (varanda)', faz: function (it, B, A) { sofaFibra(A, it.w, it.d, 2); } },
  poltrona_fibra: { nome: 'Poltrona de fibra', redondo: true, faz: function (it, B, A) { sofaFibra(A, it.w, it.d, 1); } },
  mesa_fibra: { nome: 'Mesinha de fibra', redondo: true, faz: function (it, B) { B('fibra').bloco(0, 0, 0.03, it.w, it.d, 0.34, 0.012, ESC.fibra, true); B('tecEscuro').bloco(-0.01, -0.01, 0.34, it.w + 0.01, it.d + 0.01, 0.365, 0.008, ESC.tec); } },
  vaso_planta: { nome: 'Vaso alto com planta', redondo: true, faz: function (it, B, A, cfg, O, zb) {
    var c = [it.x, it.y], m = O.de('nogueira').em(), g = O.de('planta').em(), k, j, a, r0, h, base;
    m.peca(new T3.CylinderGeometry(0.2, 0.12, 0.86, 4, 1, false), c[0], c[1], zb + 0.43, 45); O.de('borracha').em().peca(new T3.CylinderGeometry(0.165, 0.165, 0.01, 4), c[0], c[1], zb + 0.84, 45);
    m.tubo([c[0], c[1], zb + 0.84], [c[0] + 0.03, c[1], zb + 1.75], 0.016, 6); m.tubo([c[0], c[1], zb + 0.84], [c[0] - 0.07, c[1] + 0.04, zb + 1.25], 0.014, 6);
    [[0.03, 0, 1.75, 15, 0.52], [-0.07, 0.04, 1.25, 11, 0.42]].forEach(function (t, ti) {
      for (k = 0; k < t[3]; k++) {
        a = k * 2.399 + ti; h = 0.25 + 0.55 * hash2(k, ti, 7); base = [c[0] + t[0], c[1] + t[1], zb + t[2]]; r0 = t[4] * (0.75 + 0.3 * hash2(k, ti, 9));
        for (j = 0; j < 3; j++) {
          var f0 = j / 3, f1 = (j + 1) / 3, z0 = h * Math.sin(f0 * 2.2) * 0.5 - f0 * f0 * 0.28, z1 = h * Math.sin(f1 * 2.2) * 0.5 - f1 * f1 * 0.28, w0 = 0.028 * (1 - f0 * 0.8), w1 = 0.028 * (1 - f1 * 0.8) * (j === 2 ? 0.1 : 1), ca = Math.cos(a), sa = Math.sin(a);
          g.face([base[0] + ca * r0 * f0 - sa * w0, base[1] + sa * r0 * f0 + ca * w0, base[2] + z0], [base[0] + ca * r0 * f0 + sa * w0, base[1] + sa * r0 * f0 - ca * w0, base[2] + z0],
            [base[0] + ca * r0 * f1 + sa * w1, base[1] + sa * r0 * f1 - ca * w1, base[2] + z1], [base[0] + ca * r0 * f1 - sa * w1, base[1] + sa * r0 * f1 + ca * w1, base[2] + z1], [0, 0, 1], 1);
        }
      }
    });
  } }
};
/* os itens da lista viram um grupo de malhas (uma por material) e os segmentos que barram a passagem em cada andar.
   cfg.sofa = modelo dos sofás (0 = sem sofá). É refeito sozinho, sem tocar na casa, quando a lista ou o modelo mudam. */
function construirItens(casa, cfg) {
  var O = new Obra(), segs = casa.an.map(function () { return []; });
  (cfg.itens || casa.itens || []).forEach(function (it) {
    var pc = PECAS[it.k]; if (!pc || it.oculto || (pc.sofa && !FAZ_SOFA[it.m || cfg.sofa]) || it.a >= casa.an.length) return;
    if (cfg.menos && cfg.menos.indexOf(it) >= 0) return;
    var zb = it.a * ALT.andar + (it.z || 0), g = it.g * Math.PI / 180, fx = Math.cos(g), fy = Math.sin(g), xb = [fy, -fx], av = 0, ob;
    if (it.pa && !pc.fundo) (cfg.todos || cfg.itens || casa.itens || []).forEach(function (o) {      // por cima de um revestimento de parede (ripado, tijolinho): a peça sai a espessura dele para fora
      var po = PECAS[o.k]; if (o === it || !po || !po.fundo || !o.pa || o.oculto || o.a !== it.a || o.g !== it.g || Math.abs((o.x - it.x) * fx + (o.y - it.y) * fy) > 0.3) return;
      if (Math.abs((o.x - it.x) * xb[0] + (o.y - it.y) * xb[1]) < (o.w + it.w) / 2 && (it.z || 0) < (o.z || 0) + (o.h || po.alt) && (o.z || 0) < (it.z || 0) + (it.h || pc.alt)) av = Math.max(av, o.d);
    });
    ob = [it.x + fx * av - xb[0] * it.w / 2 - fx * it.d / 2, it.y + fy * av - xb[1] * it.w / 2 - fy * it.d / 2];
    var aA = Math.atan2(fx, -fy) * 180 / Math.PI, aB = Math.atan2(-fx, fy) * 180 / Math.PI, p1 = [ob[0] + xb[0] * it.w, ob[1] + xb[1] * it.w], poli = [ob, p1, [p1[0] + fx * it.d, p1[1] + fy * it.d], [ob[0] + fx * it.d, ob[1] + fy * it.d]];
    var cp = corDaPeca(pc, it.m, it.c), tr = cp ? TROCA_COR[paletaDe(pc, it.m)] : null;
    var cor = function (ch) { return tr && tr.indexOf(ch) >= 0 ? cp[3] : cp && cp[4] && /^luzHalo[RAY]$/.test(ch) ? cp[4] : ch; };                    // cor escolhida: troca o material principal da peça
    pc.faz(it, function (ch) { return O.de(cor(ch)).em(ob[0], ob[1], zb, aB); }, function (ch) { return O.de(cor(ch)).em(it.x + fx * av, it.y + fy * av, zb, aA); }, cfg, O, zb);
    Object.keys(O.m).forEach(function (ch) { O.m[ch].em(); O.m[ch].gira = false; });
    if (pc.redondo) {                                                  // peça pequena: a barreira tem os cantos cortados, para quem esbarra escorregar em volta em vez de travar
      var cq = 0.3 * Math.min(it.w, it.d), hw = it.w / 2, hd = it.d / 2;
      poli = [[-hw + cq, -hd], [hw - cq, -hd], [hw, -hd + cq], [hw, hd - cq], [hw - cq, hd], [-hw + cq, hd], [-hw, hd - cq], [-hw, -hd + cq]].map(function (q) { return [it.x + xb[0] * q[0] + fx * q[1], it.y + xb[1] * q[0] + fy * q[1]]; });
    }
    if (!pc.chao && !pc.parede && !(it.z > 0)) {                       // sombra de contato: mancha escura e macia no piso, debaixo do móvel
      var sm = O.de('sombraChao'), sq = 0.11, sc = [[-it.w / 2 - sq, -it.d / 2 - sq], [it.w / 2 + sq, -it.d / 2 - sq], [it.w / 2 + sq, it.d / 2 + sq], [-it.w / 2 - sq, it.d / 2 + sq]].map(function (q) { return [it.x + xb[0] * q[0] + fx * q[1], it.y + xb[1] * q[0] + fy * q[1], zb + 0.006]; });
      sm.quad(sc[0], sc[1], sc[2], sc[3], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
    if (!pc.chao && !(it.z > 0)) poli.forEach(function (a, k) { var b = poli[(k + 1) % poli.length]; segs[it.a].push([a[0], a[1], b[0], b[1]]); });
  });
  return { grupo: malhasDe(O, new T3.Group()), segs: segs };
}

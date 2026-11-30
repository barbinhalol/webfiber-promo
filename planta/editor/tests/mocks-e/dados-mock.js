/* Planta.BASE — os dois andares do apartamento, convertidos dos croquis em ref/
   (ref/planta_1andar.py = 1º andar 'a1'; ref/planta_2andar_v3.py = 2º andar 'a2').
   Metros; x cresce para o leste, y cresce para o norte. Toda coordenada mora num array `pts`.
   Extensões mínimas ao contrato (todas opcionais para quem lê) estão descritas em notas/d.md. */
(function (window) {
window.Planta = window.Planta || {};
var Planta = window.Planta;

/* ---------- pequenos construtores (só para o arquivo ficar legível; o resultado é dado puro) ---------- */
function r3(v) { return Math.round(v * 1000) / 1000; }
function P(x, y) { return [r3(x), r3(y)]; }
/* retângulo como polígono, no mesmo sentido do rect() dos scripts (horário, com y para cima) */
function ret(x0, y0, x1, y1) { return [P(x0, y0), P(x0, y1), P(x1, y1), P(x1, y0)]; }
/* dois cantos: [[x0,y0],[x1,y1]] com x0<x1 e y0<y1 */
function cantos(x0, y0, x1, y1) { return [P(Math.min(x0, x1), Math.min(y0, y1)), P(Math.max(x0, x1), Math.max(y0, y1))]; }
function comodo(id, nome, piso, pts, rx, ry, extra) {
  var c = { id: id, nome: nome, piso: piso, pts: pts, rotulo: { pts: [P(rx, ry)] } };
  if (extra) { for (var k in extra) { c[k] = extra[k]; } }
  return c;
}
function area(id, nome, tipo, pts, rx, ry) { return { id: id, nome: nome, tipo: tipo, pts: pts, rotulo: { pts: [P(rx, ry)] } }; }
/* aberturas: mesma ordem de argumentos de OPEN nos scripts */
function porta(id, x0, y0, x1, y1, dob, lado, nome) { return { id: id, tipo: 'porta', pts: [P(x0, y0), P(x1, y1)], dob: dob, lado: lado, nome: nome }; }
function correr(id, x0, y0, x1, y1, nome) { return { id: id, tipo: 'correr', pts: [P(x0, y0), P(x1, y1)], dob: null, lado: null, nome: nome }; }
function janela(id, x0, y0, x1, y1, nome) { return { id: id, tipo: 'janela', pts: [P(x0, y0), P(x1, y1)], dob: null, lado: null, nome: nome }; }
function guarda(id, tipo, pts) { return { id: id, tipo: tipo, pts: pts }; }
function cx(x0, y0, x1, y1) { return { pts: cantos(x0, y0, x1, y1) }; }                       // caixa de escada
function ln(x0, y0, x1, y1, trac) { return { pts: [P(x0, y0), P(x1, y1)], trac: !!trac }; }   // linha de degrau
function caixa(id, x0, y0, x1, y1, estilo) {
  var m = { id: id, tipo: 'caixa', pts: cantos(x0, y0, x1, y1) };
  if (estilo) { m.estilo = estilo; }
  return m;
}
function movel(id, tipo, x0, y0, x1, y1) { return { id: id, tipo: tipo, pts: cantos(x0, y0, x1, y1) }; }
/* pia(x, y, w, d) dos scripts: centro + largura e profundidade -> dois cantos */
function pia(id, x, y, w, d) { return { id: id, tipo: 'pia', pts: cantos(x - w / 2, y - d / 2, x + w / 2, y + d / 2) }; }
/* vaso: ponto + ang em graus; 0 = caixa acoplada para o norte; positivo = horário na tela (norte -> leste), como o rotate() do SVG */
function vaso(id, x, y, ang) { return { id: id, tipo: 'vaso', pts: [P(x, y)], ang: ang }; }
/* boxe: dois cantos; a diagonal desenhada vai de pts[0] a pts[1] */
function boxe(id, x0, y0, x1, y1) { return { id: id, tipo: 'boxe', pts: [P(x0, y0), P(x1, y1)] }; }
/* rótulo solto: txt(x, y, s, size, cor, weight, anchor, rot) dos scripts.
   pts = ponto do meio da linha de base da 1ª linha; tam em px do croqui (100 px = 1 m, ou seja, tam 12 = 0,12 m);
   rot em graus, positivo = horário na tela (-90 = lê-se de baixo para cima); '\n' no texto = quebra de linha (1,2 × tam). */
function rot(id, x, y, texto, tam, cor, peso, giro, extra) {
  var r = { id: id, pts: [P(x, y)], texto: texto, tam: tam, peso: peso || 400, rot: giro || 0, cor: cor };
  if (extra) { for (var k in extra) { r[k] = extra[k]; } }
  return r;
}
var k, linhas;

/* =====================================================================================================
   1º ANDAR  (ref/planta_1andar.py)
   ===================================================================================================== */
linhas = [];
/* escada como nas fotos da sala e do canto: 2 degraus retos, 4 em leque e 8 para o oeste (22,5 cm cada), até x = 0,30 */
linhas.push(ln(2.1, 1.12, 2.98, 1.12));                                                              // 1º lance: só dois degraus retos
linhas.push(ln(2.1, 0.85, 2.98, 0.486)); linhas.push(ln(2.1, 0.85, 2.98, -0.03)); linhas.push(ln(2.1, 0.85, 2.547, -0.23));   // canto em leque: 4 degraus
for (k = 1; k <= 2; k++) { linhas.push(ln(2.1 - k * 0.225, -0.23, 2.1 - k * 0.225, 0.85)); }         // começo do 2º lance
for (k = 3; k <= 8; k++) { linhas.push(ln(2.1 - k * 0.225, -0.23, 2.1 - k * 0.225, 0.83, true)); }   // degraus por cima do lavabo (acima do corte)

var A1 = {
  id: 'a1', nome: '1º andar',
  comodos: [
    comodo('sala', 'Sala', 40, [P(-1.1, -0.25), P(-1.1, 4.55), P(0, 4.55), P(0, 7.2), P(3.0, 7.2), P(3.0, 3.65), P(4.45, 3.65), P(4.45, 2.5), P(3.0, 2.5), P(3.0, -0.25)], 1.2, 4.0),
    comodo('suite', 'Quarto Vovô e Vovó', 40, [P(3.15, 3.8), P(3.15, 7.2), P(5.0, 7.2), P(5.95, 6.25), P(5.95, 3.8)], 4.5, 5.6),
    comodo('banho_suite', 'Banho suíte', 0, [P(6.1, 3.8), P(6.1, 6.1), P(8.0, 4.2), P(8.0, 3.8)], 6.75, 4.78),
    comodo('quarto2', 'Quarto Letícia', 40, ret(4.6, 0.9, 8.0, 3.65), 6.3, 2.35),
    comodo('banho_social', 'Banho social', 0, ret(3.3, 0.6, 4.45, 2.35), 3.87, 2.12),
    comodo('cozinha', 'Cozinha', 30, [P(-3.2, 0.9), P(-3.2, 7.2), P(-2.05, 7.2), P(-2.05, 4.55), P(-1.25, 4.55), P(-1.25, 0.9)], -1.95, 3.1),
    comodo('quarto_servico', 'Quarto de serviço', 40, ret(-1.9, 4.7, -0.15, 7.2), -1.35, 6.2),
    /* interno: fica DENTRO do polígono da sala (embaixo da escada); parede e piso dele são desenhados por último */
    comodo('lavabo', 'Lavabo', 0, ret(0.05, -0.25, 1.3, 0.7), 0.45, -0.1, { interno: true })
  ],
  areas: [
    area('varanda', 'Varanda', 'varanda', [P(-1.75, 7.35), P(-0.55, 8.55), P(5.559, 8.55), P(9.35, 4.759), P(9.35, 0.75), P(8.15, 0.75), P(8.15, 4.262), P(5.062, 7.35)], 1.5, 7.92)
  ],
  aberturas: [
    porta('p_entrada', -1.175, -0.2, -1.175, 0.65, 'a', 1, 'entrada'),
    porta('p_lavabo', -0.025, -0.13, -0.025, 0.57, 'b', -1, 'lavabo'),
    porta('p_cozinha', -1.175, 1.2, -1.175, 2.0, 'a', -1, 'cozinha'),
    porta('p_quarto_servico', -1.975, 4.9, -1.975, 5.6, 'a', 1, 'quarto de serviço'),
    porta('p_suite', 3.3, 3.725, 4.1, 3.725, 'a', 1, 'suíte'),
    porta('p_banho_suite', 6.025, 4.0, 6.025, 4.7, 'a', 1, 'banho suíte'),
    porta('p_quarto2', 4.525, 2.8, 4.525, 3.55, 'b', 1, 'quarto 2'),
    porta('p_banho_social', 3.5, 2.425, 4.2, 2.425, 'b', -1, 'banho social'),
    correr('c_sala', 1.5, 7.275, 2.85, 7.275, 'sala → varanda'),
    correr('c_suite', 3.6, 7.275, 4.8, 7.275, 'suíte → varanda'),
    correr('c_quarto2', 8.075, 2.0, 8.075, 3.5, 'quarto 2 → varanda'),
    janela('j_sala', 0.35, 7.275, 0.85, 7.275, 'janelinha sala'),
    janela('j_quarto_servico', -1.7, 7.275, -0.85, 7.275, 'janela quarto de serviço'),
    janela('j_quarto_servico2', -0.6, 7.275, -0.3, 7.275, 'janelinha quarto de serviço'),
    janela('j_area_servico', -3.0, 7.275, -2.25, 7.275, 'janela área de serviço'),
    janela('j_quarto2', 8.075, 1.1, 8.075, 1.6, 'janelinha quarto 2'),
    janela('j_boxe', 6.5, 5.806, 6.95, 5.356, 'janela do box')            // na parede inclinada do banho da suíte
  ],
  guardas: [
    guarda('g_mureta_oeste', 'mureta', [P(-1.75, 7.35), P(-0.55, 8.55), P(0.1, 8.55)]),
    guarda('g_vidro_norte', 'vidro', [P(0.1, 8.55), P(3.0, 8.55)]),
    guarda('g_mureta_leste', 'mureta', [P(3.0, 8.55), P(5.559, 8.55), P(9.35, 4.759), P(9.35, 2.9)]),
    guarda('g_vidro_leste', 'vidro', [P(9.35, 2.9), P(9.35, 0.75), P(8.15, 0.75)])
  ],
  escadas: [
    { id: 'escada',
      caixas: [cx(2.1, 0.85, 2.98, 1.39),      // 1º lance: dois degraus encostados na parede dos quartos
               cx(2.1, -0.23, 2.98, 0.85),     // canto em leque
               cx(1.45, -0.23, 2.1, 0.85)],    // começo do 2º lance
      linhas: linhas,
      seta: { pts: [P(2.55, 1.32), P(2.55, 0.31), P(1.55, 0.31)] },       // ponta da seta no último ponto
      corrimao: null }
  ],
  moveis: [
    /* cozinha e área de serviço */
    caixa('m_bancada', -3.2, 1.5, -2.6, 4.5),
    pia('m_pia_cozinha', -2.9, 3.6, 0.42, 0.5),
    caixa('m_armario_cozinha', -3.2, 0.9, -1.95, 1.5),
    caixa('m_tanque', -2.95, 6.75, -2.4, 7.15, 'branco'),
    /* quarto de serviço */
    caixa('m_armarios_servico', -0.75, 4.75, -0.2, 7.15),
    /* lavabo */
    vaso('m_vaso_lavabo', 0.62, 0.38, 0),
    pia('m_pia_lavabo', 1.12, 0.02, 0.3, 0.36),
    /* banho social */
    pia('m_pia_banho_social', 3.58, 1.42, 0.46, 0.4),
    vaso('m_vaso_banho_social', 4.14, 1.38, 90),
    boxe('m_boxe_banho_social', 3.3, 0.6, 4.45, 1.05),
    /* banho da suíte */
    pia('m_pia_banho_suite', 7.55, 4.03, 0.5, 0.4),
    vaso('m_vaso_banho_suite', 6.85, 4.14, 180),
    { id: 'm_boxe_banho_suite', tipo: 'boxe', pts: [P(6.1, 5.0), P(6.1, 6.1), P(7.2, 5.0)] },   // boxe triangular: 3 pontos = polígono
    /* sala */
    caixa('m_console', 2.72, 6.2, 3.0, 6.85),
    /* quarto 2: faixa fina marcando a parede com papel de parede (linha roxa tracejada do croqui, em y = 3,60) */
    caixa('m_papel_parede', 4.7, 3.585, 7.9, 3.615, 'papel')
  ],
  rotulos: [
    rot('r_bancada', -2.9, 2.5, 'bancada', 11, 'apagado', 400, -90),
    rot('r_armario', -2.55, 1.15, 'armário', 11, 'apagado'),
    rot('r_tanque', -2.67, 6.5, 'tanque', 11, 'apagado'),
    rot('r_area_servico', -2.62, 5.9, 'ÁREA DE\nSERVIÇO', 12, 'tinta', 600),
    rot('r_armarios', -0.47, 5.95, 'armários', 11, 'apagado', 400, -90),
    rot('r_console', 2.3, 6.55, 'console', 11, 'apagado'),
    rot('r_ar_suite', 5.2, 6.55, 'ar-cond.', 11, 'apagado', 400, 45),
    rot('r_papel_parede', 6.3, 3.36, 'papel de parede', 11, 'apagado'),
    rot('r_escada', 0.85, 1.5, 'ESCADA', 12, 'tinta', 700),
    rot('r_escada_sobe', 0.85, 1.3, 'sobe em L, por cima do lavabo', 11, 'apagado', 500),
    rot('r_hall', -0.6, 1.08, 'HALL', 11, 'tinta', 700),
    rot('r_circulacao', 3.72, 3.12, 'circulação', 11, 'apagado', 500),
    rot('r_lavabo_nota', 0.65, -0.62, 'lavabo embaixo da escada, de frente para a porta de entrada', 11, 'apagado', 500),
    /* a varanda dá a volta em três faces: o nome se repete nas outras duas (o nome principal o desenho gera) */
    rot('r_varanda_leste', 8.72, 2.3, 'VARANDA', 13, 'tinta', 700, -90, { de: 'varanda' }),
    rot('r_varanda_diagonal', 7.35, 6.0, 'VARANDA', 13, 'tinta', 700, 45, { de: 'varanda' }),
    rot('r_entrada', -2.45, 0.37, 'ENTRADA', 12, 'tinta', 700),
    rot('r_corredor', -2.45, -0.02, 'corredor do prédio', 11, 'apagado', 500),
    rot('r_seta_entrada', -1.66, 0.15, '→', 22, 'tinta', 700),              // a seta da entrada do croqui (de x=-2,00 a x=-1,32, em y=0,22)
    rot('r_guarda_vidro', 1.55, 8.67, 'guarda-corpo de vidro', 11, 'azul'),
    rot('r_mureta', 4.2, 8.67, 'mureta', 11, 'ocre'),
    rot('r_vista_norte', 1.9, 9.0, '↑ vista: árvores e a casa antiga', 12, 'apagado', 500),
    rot('r_vista_leste', 9.75, 2.3, 'vista: avenida e posto →', 12, 'apagado', 500, -90)
  ]
};

/* =====================================================================================================
   2º ANDAR  (ref/planta_2andar_v3.py — versão 3; a planta veio da foto aérea)
   Mesmo sistema de coordenadas do 1º andar: a escada e as paredes coincidem.
   ===================================================================================================== */
linhas = [];
for (k = 1; k <= 7; k++) { linhas.push(ln(0.3 + k * 0.225, -0.23, 0.3 + k * 0.225, 0.85)); }         // lance encostado na parede do fundo: 8 degraus
linhas.push(ln(2.1, 0.85, 2.98, 0.486)); linhas.push(ln(2.1, 0.85, 2.98, -0.03)); linhas.push(ln(2.1, 0.85, 2.547, -0.23));   // canto em leque: 4 degraus
linhas.push(ln(2.1, 1.12, 2.98, 1.12));                                                              // 1º lance: dois degraus

var A2 = {
  id: 'a2', nome: '2º andar',
  comodos: [
    comodo('sala_sup', 'Sala de cima', 40, ret(-0.6, -0.25, 3.0, 4.2), 1.45, 2.95),
    comodo('hall_sup', 'Hall', 40, ret(-1.55, -0.25, -0.75, 1.3), -1.15, 0.62),
    comodo('banho_sup', 'Banheiro', 0, ret(-3.35, -0.25, -1.7, 1.3), -2.75, 0.75),
    comodo('quarto_sup', 'Quarto Pai e Mãe', 40, ret(-3.35, 1.45, -0.75, 4.2), -2.1, 3.1)
  ],
  areas: [
    /* terraço em L: faixa na frente do bloco + área do lado da avenida, com um canto chanfrado a 45° */
    area('terraco', 'Terraço', 'terraco', [P(-2.3, 4.35), P(-2.3, 6.45), P(-0.8, 6.45), P(-0.8, 7.25), P(5.3, 7.25), P(8.5, 4.05), P(8.5, -0.25), P(3.15, -0.25), P(3.15, 4.35)], 1.6, 5.9)
  ],
  aberturas: [
    porta('p_sala_sup', -0.675, 0.3, -0.675, 1.1, 'a', -1, 'sala de cima → hall'),
    porta('p_quarto_sup', -1.5, 1.375, -0.8, 1.375, 'b', 1, 'quarto de cima'),
    porta('p_banho_sup', -1.625, 0.3, -1.625, 1.0, 'b', -1, 'banheiro'),
    correr('c_quarto_sup', -1.95, 4.275, -0.85, 4.275, 'quarto de cima → terraço'),
    correr('c_sala_sup', 3.075, 1.4, 3.075, 2.95, 'sala de cima → terraço'),
    janela('j_sala_sup', -0.45, 4.275, 0.15, 4.275, 'janelinha alta da sala de cima')
  ],
  guardas: [
    guarda('g_sup_parede_alta', 'parede', [P(-2.3, 4.3), P(-2.3, 6.45)]),                                   // parede alta no fim do terraço (torneira)
    guarda('g_sup_mureta_oeste', 'mureta', [P(-2.3, 6.45), P(-0.8, 6.45), P(-0.8, 7.25), P(1.1, 7.25)]),
    guarda('g_sup_vidro_norte', 'vidro', [P(1.1, 7.25), P(2.7, 7.25)]),                                     // trecho de vidro
    guarda('g_sup_mureta_leste', 'mureta', [P(2.7, 7.25), P(5.3, 7.25), P(8.5, 4.05), P(8.5, 1.4)]),
    guarda('g_sup_vidro_leste', 'vidro', [P(8.5, 1.4), P(8.5, -0.25)]),
    guarda('g_sup_pedra', 'pedra', [P(8.5, -0.25), P(3.1, -0.25)])                                          // parede alta revestida de pedra (toda a borda sul)
  ],
  escadas: [
    { id: 'escada_sup',                           // vão da escada visto de cima
      caixas: [cx(0.3, -0.23, 2.1, 0.85),         // lance encostado na parede do fundo
               cx(2.1, -0.23, 2.98, 0.85),        // canto em leque
               cx(2.1, 0.85, 2.98, 1.39)],        // 1º lance (dois degraus)
      linhas: linhas,
      seta: { pts: [P(0.45, 0.31), P(2.55, 0.31), P(2.55, 1.3)] },                    // ponta da seta no último ponto
      corrimao: { pts: [P(0.3, 0.85), P(2.1, 0.85), P(2.1, 1.39), P(2.98, 1.39)] } }     // guarda-corpo branco
  ],
  moveis: [
    /* sala de cima */
    movel('m_painel_tv', 'painel', -0.6, 1.5, -0.53, 4.05),          // painel de madeira
    caixa('m_rack', -0.52, 1.9, -0.1, 3.95, 'escuro'),               // rack e armário preto
    movel('m_pilar_sala_sup', 'pilar', 2.2, 4.02, 2.45, 4.2),        // pilar na parede do fundo
    /* banheiro */
    boxe('m_boxe_banho_sup', -3.35, -0.25, -2.55, 0.55),
    vaso('m_vaso_banho_sup', -2.08, 0.1, 180),
    pia('m_pia_banho_sup', -2.35, 1.08, 0.5, 0.38),
    /* quarto de cima */
    caixa('m_espelho', -0.795, 2.35, -0.745, 3.35, 'espelho'),        // espelho na parede (linha de 5 cm do croqui, em x = -0,77)
    movel('m_pilar_quarto_sup', 'pilar', -3.35, 3.3, -3.21, 3.75),
    /* terraço: deck, piscina e degraus (medidos na foto aérea), torneira */
    movel('m_deck', 'deck', 4.35, -0.25, 7.45, 2.35),
    movel('m_piscina', 'piscina', 4.9, -0.05, 7.35, 1.8),
    movel('m_degrau_deck_1', 'deck', 6.65, 2.35, 7.45, 2.62),        // degraus do deck: três tábuas, uma acima da outra
    movel('m_degrau_deck_2', 'deck', 6.65, 2.62, 7.45, 2.88),        // (no croqui: uma caixa de y = 2,35 a 3,15 com linhas em y = 2,62 e 2,88)
    movel('m_degrau_deck_3', 'deck', 6.65, 2.88, 7.45, 3.15),
    caixa('m_torneira', -2.23, 5.65, -2.13, 5.75, 'torneira'),       // ponto azul de raio 5 cm no croqui, centro (-2,18; 5,70)
    /* fora do apartamento: telhadinho visto na foto aérea, logo depois da parede alta (contorno tracejado) */
    caixa('m_telhadinho', -3.5, 4.5, -2.45, 6.45, 'tracejado')
  ],
  rotulos: [
    rot('r_escada_sup', 0.95, 1.12, 'ESCADA · desce para o 1º andar', 11, 'tinta', 700),
    rot('r_guarda_corpo_escada', 1.15, 0.5, 'guarda-corpo', 10, 'apagado', 500),
    rot('r_painel_tv', 0.12, 2.95, 'painel de TV e rack', 11, 'apagado', 400, -90),
    rot('r_ar_sala_sup', 1.45, 3.93, 'ar-cond.', 11, 'apagado'),
    rot('r_janelinha_alta', 0.6, 3.93, 'janelinha alta', 10, 'apagado'),
    rot('r_espelho', -1.0, 2.85, 'espelho', 10, 'apagado', 400, -90),
    rot('r_ar_quarto_sup', -2.75, 3.97, 'ar-cond.', 10, 'apagado'),
    rot('r_piscina', 6.12, 0.85, 'PISCINA', 12, 'tinta', 700),
    rot('r_deck', 5.4, 2.55, 'deck de madeira', 11, 'apagado'),
    rot('r_degraus', 7.95, 2.75, 'degraus', 10, 'apagado'),
    rot('r_torneira', -1.75, 5.65, 'torneira', 10, 'apagado'),
    rot('r_telhadinho', -2.97, 5.5, 'telhadinho', 10, 'apagado', 500, -90),
    /* no croqui fica em y = 5,64, logo abaixo do nome; desci uma linha para não cair em cima da área (m²) que o desenho escreve */
    rot('r_terraco_piso', 1.6, 5.38, 'piso de pedra · descoberto', 13, 'apagado', 500),
    rot('r_terraco_leste', 5.6, 4.3, 'TERRAÇO', 15, 'tinta', 700, 0, { de: 'terraco' }),     // o nome se repete do lado da piscina
    rot('r_trecho_vidro', 1.9, 7.4, 'trecho de vidro', 11, 'azul'),
    rot('r_mureta_sup', 4.0, 7.4, 'mureta', 11, 'ocre'),
    rot('r_parede_pedra', 5.8, -0.55, 'parede alta revestida de pedra', 11, 'pedra', 600),
    rot('r_vidro_leste', 8.72, 0.55, 'vidro', 11, 'azul', 400, -90),
    rot('r_vista_norte_sup', 2.0, 7.8, '↑ vista: árvores e a casa antiga', 12, 'apagado', 500),
    rot('r_vista_leste_sup', 9.05, 2.9, 'vista: avenida e posto →', 12, 'apagado', 500, -90),
    /* no croqui este texto começa em x = -2,05 (alinhado à esquerda); aqui o ponto é o MEIO do texto, como em todos os rótulos */
    rot('r_parede_alta', -1.78, 4.75, 'parede alta', 10, 'apagado', 500)
  ]
};

Planta.BASE = {
  versao: 2, T: 0.15, ancora: [-1.1, -0.25],        // âncora: canto da entrada/escada; a planta cresce para longe dela
  andares: [A1, A2]
};

if (typeof module !== 'undefined' && module.exports) { module.exports = Planta.BASE; }   // Node (testes)
})(typeof window !== 'undefined' ? window : globalThis);

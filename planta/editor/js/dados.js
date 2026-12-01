/* Planta.BASE — os dois andares do apartamento, tirados das PLANTAS OFICIAIS (versão 3 da base).
   Metros; x cresce para o leste, y cresce para o norte. Toda coordenada mora num array `pts`.
   A planta oficial é desenhada girada 180° em relação a este sistema (lá a varanda fica à esquerda e embaixo);
   as medidas são as mesmas. De onde saiu cada número, o que foi suposto e o que mudou: notas/base3.md.
   Paredes de 10 cm (T), como no desenho oficial: os cômodos são os polígonos das faces de dentro, afastados 10 cm.
   Extensões mínimas ao contrato (todas opcionais para quem lê) estão descritas em notas/d.md e notas/base3.md. */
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
/* vão sem folha (passagem aberta numa parede): é uma 'porta' com `vao: true`; quem não conhece o campo desenha uma porta comum */
function vao(id, x0, y0, x1, y1, nome) { return { id: id, tipo: 'porta', vao: true, pts: [P(x0, y0), P(x1, y1)], dob: 'a', lado: 1, nome: nome }; }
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
var k, linhas, DEG = 1.77 / 8;      // piso dos 8 degraus do 2º lance (22,1 cm)

/* =====================================================================================================
   ESCADA (igual nos dois andares). Medidas da planta oficial e das fotos:
     1º lance: 2 degraus, sobe para o sul encostado na parede dos quartos   x 2,23..2,97   y 1,42..2,02
     leque:    4 degraus no canto                                           x 2,23..2,97   y 0,54..1,42
     2º lance: 8 degraus, sobe para o oeste e chega ao 2º andar em x = 0,46 x 0,46..2,23   y 0,54..1,42
   O lance tem 88 cm de largura e fica a 79 cm da parede do fundo: no 2º andar sobra um corredor atrás do vão.
   No 1º andar, a faixa y 0,54..1,03 do lance passa POR CIMA do banheiro e do lavabo (por isso a planta oficial só
   desenha 40 cm de escada): `caixas` é o que se vê no croqui, `inteira` é a escada toda (para o 3D).
   ===================================================================================================== */
var ESC = { x0: 0.46, x1: 2.23, x2: 2.97, y0: 0.54, y1: 1.42, y2: 2.02, corte: 1.03 };
function leque(emCima) {             // 3 linhas do canto de dentro (x1, y1) até as bordas de fora: 4 degraus em leque
  var fim = [[ESC.x2, 1.113], [ESC.x2, 0.68], [2.594, ESC.y0]], out = [], i, fx, fy, t;
  for (i = 0; i < 3; i++) {
    fx = fim[i][0]; fy = fim[i][1];
    if (emCima || fy >= ESC.corte) { out.push(ln(ESC.x1, ESC.y1, fx, fy)); continue; }
    t = (ESC.y1 - ESC.corte) / (ESC.y1 - fy);                       // onde a linha cruza a parede dos banheiros
    out.push(ln(ESC.x1, ESC.y1, ESC.x1 + (fx - ESC.x1) * t, ESC.corte));
    out.push(ln(ESC.x1 + (fx - ESC.x1) * t, ESC.corte, fx, fy, true));   // o resto passa por cima do banheiro (tracejado)
  }
  return out;
}

/* =====================================================================================================
   1º ANDAR  (planta oficial "1º andar")
   ===================================================================================================== */
linhas = [];
linhas.push(ln(ESC.x1, 1.72, ESC.x2, 1.72));                                                          // 1º lance: dois degraus
linhas = linhas.concat(leque(false));
for (k = 1; k <= 7; k++) {                                                                            // 2º lance: 8 degraus
  linhas.push(ln(ESC.x1 - k * DEG, ESC.corte, ESC.x1 - k * DEG, ESC.y1));
  linhas.push(ln(ESC.x1 - k * DEG, ESC.y0, ESC.x1 - k * DEG, ESC.corte, true));                       // por cima do banheiro e do lavabo
}
linhas.push(ln(ESC.x0, ESC.y0, ESC.x2, ESC.y0, true));                                                // borda de trás do lance (parede acima dele)

var A1 = {
  id: 'a1', nome: '1º andar',
  comodos: [
    /* sala em L, com o recanto da entrada (sudoeste) e um pilar de 12 x 62 cm no canto nordeste */
    comodo('sala', 'Sala', 40, [P(-0.52, -0.25), P(-0.52, 3.81), P(0.66, 3.81), P(0.66, 6.93), P(2.88, 6.93), P(2.88, 6.31), P(3.0, 6.31), P(3.0, 1.03), P(0.45, 1.03), P(0.45, -0.25)], 1.75, 4.6),
    comodo('circulacao', 'Circulação', 40, ret(3.1, 1.03, 3.78, 2.85), 3.44, 1.6),
    comodo('suite', 'Quarto Vovô e Vovó', 40, [P(3.1, 2.95), P(3.1, 6.93), P(5.02, 6.93), P(5.82, 6.13), P(5.82, 2.95)], 4.45, 4.9),
    /* banho da suíte: vai até a fachada inclinada, onde fica a janela do box (visto no vídeo; a planta oficial pinta esse canto de preto) */
    comodo('banho_suite', 'Banho suíte', 0, [P(5.92, 2.95), P(5.92, 6.03), P(6.99, 4.96), P(6.99, 2.95)], 6.45, 3.75),
    comodo('quarto2', 'Quarto Letícia', 40, ret(3.88, 0.23, 6.99, 2.85), 5.45, 1.55),
    comodo('banho_social', 'Banheiro', 0, ret(1.7, -0.25, 3.78, 0.93), 2.75, 0.5),
    comodo('lavabo', 'Lavabo', 0, ret(0.55, -0.25, 1.6, 0.93), 1.08, 0.2),
    /* cozinha + área de serviço: pilar de canto (10 x 29 cm) e pilar na parede da sala (11 x 22 cm) */
    comodo('cozinha', 'Cozinha', 30, [P(-2.6, 0.78), P(-2.6, 1.07), P(-2.7, 1.07), P(-2.7, 6.93), P(-1.37, 6.93), P(-1.37, 3.81), P(-0.62, 3.81), P(-0.62, 3.65), P(-0.73, 3.65), P(-0.73, 3.43), P(-0.62, 3.43), P(-0.62, 0.78)], -1.65, 2.3),
    /* quarto de serviço: coluna de 13 x 34 cm no canto noroeste */
    comodo('quarto_servico', 'Quarto de serviço', 40, [P(-1.27, 3.91), P(-1.27, 6.59), P(-1.14, 6.59), P(-1.14, 6.93), P(0.56, 6.93), P(0.56, 3.91)], -0.35, 5.35)
  ],
  areas: [
    area('varanda', 'Varanda', 'varanda', [P(8.95, 0.3), P(7.09, 0.3), P(7.09, 5.0), P(5.06, 7.03), P(-1.27, 7.03), P(-1.27, 7.62), P(5.37, 7.62), P(8.95, 4.0)], 1.9, 7.32)
  ],
  aberturas: [
    porta('p_entrada', -0.57, -0.25, -0.57, 0.68, 'a', 1, 'entrada'),
    porta('p_cozinha', -0.57, 0.78, -0.57, 1.68, 'a', -1, 'cozinha'),
    porta('p_lavabo', 0.5, -0.25, 0.5, 0.4, 'a', 1, 'lavabo'),
    porta('p_banho_social', 3.12, 0.98, 3.72, 0.98, 'b', -1, 'banheiro'),
    porta('p_quarto2', 3.83, 2.05, 3.83, 2.85, 'b', 1, 'quarto Letícia'),
    porta('p_suite', 3.12, 2.9, 3.78, 2.9, 'a', 1, 'suíte'),
    porta('p_banho_suite', 5.87, 2.95, 5.87, 3.62, 'a', 1, 'banho suíte'),
    porta('p_quarto_servico', -1.32, 5.03, -1.32, 5.83, 'b', 1, 'quarto de serviço'),
    vao('v_circulacao', 3.05, 2.2, 3.05, 2.85, 'sala → circulação'),
    correr('c_sala', 1.37, 6.98, 2.87, 6.98, 'sala → varanda'),
    correr('c_suite', 3.13, 6.98, 4.65, 6.98, 'suíte → varanda'),
    correr('c_quarto2', 7.04, 1.15, 7.04, 2.85, 'quarto Letícia → varanda'),
    janela('j_sala', 0.82, 6.98, 1.31, 6.98, 'janelinha sala'),
    janela('j_quarto_servico', -1.12, 6.98, -0.18, 6.98, 'janela quarto de serviço'),
    janela('j_quarto_servico2', -0.07, 6.98, 0.44, 6.98, 'janelinha quarto de serviço'),
    janela('j_area_servico', -2.65, 6.98, -1.4, 6.98, 'janela área de serviço'),
    janela('j_quarto2', 7.04, 0.44, 7.04, 0.91, 'janelinha quarto Letícia'),
    janela('j_boxe', 6.65, 5.37, 6.33, 5.69, 'janela do box')                            // na parede inclinada do banho da suíte (vídeo)
  ],
  guardas: [
    guarda('g_mureta_oeste', 'mureta', [P(-1.27, 7.03), P(-1.27, 7.62), P(1.2, 7.62)]),
    guarda('g_vidro_norte', 'vidro', [P(1.2, 7.62), P(3.0, 7.62)]),
    guarda('g_mureta_leste', 'mureta', [P(3.0, 7.62), P(5.37, 7.62), P(8.95, 4.0), P(8.95, 2.9)]),
    guarda('g_vidro_leste', 'vidro', [P(8.95, 2.9), P(8.95, 0.3), P(7.09, 0.3)])
  ],
  escadas: [
    { id: 'escada',
      caixas: [cx(ESC.x1, ESC.y1, ESC.x2, ESC.y2),        // 1º lance: dois degraus encostados na parede dos quartos
               cx(ESC.x1, ESC.corte, ESC.x2, ESC.y1),     // canto em leque (parte que aparece)
               cx(ESC.x0, ESC.corte, ESC.x1, ESC.y1)],    // 2º lance (parte que aparece)
      inteira: [cx(ESC.x1, ESC.y1, ESC.x2, ESC.y2), cx(ESC.x1, ESC.y0, ESC.x2, ESC.y1), cx(ESC.x0, ESC.y0, ESC.x1, ESC.y1)],
      linhas: linhas,
      seta: { pts: [P(2.6, 1.95), P(2.6, 1.225), P(0.6, 1.225)] },        // ponta da seta no último ponto
      corrimao: null }
  ],
  moveis: [
    /* cozinha e área de serviço */
    caixa('m_bancada', -2.7, 1.4, -2.1, 3.75),
    pia('m_pia_cozinha', -2.4, 3.05, 0.42, 0.5),
    caixa('m_armario_cozinha', -2.6, 0.78, -1.65, 1.36),
    caixa('m_tanque', -2.65, 6.45, -2.1, 6.88, 'branco'),
    /* quarto de serviço */
    caixa('m_armarios_servico', 0.01, 3.96, 0.56, 6.3),
    /* lavabo */
    vaso('m_vaso_lavabo', 0.88, 0.6, 0),
    pia('m_pia_lavabo', 1.38, -0.05, 0.3, 0.36),
    /* banheiro */
    pia('m_pia_banho_social', 3.32, -0.02, 0.6, 0.42),
    vaso('m_vaso_banho_social', 2.68, 0.1, 180),
    boxe('m_boxe_banho_social', 1.7, -0.25, 2.42, 0.93),
    /* banho da suíte */
    pia('m_pia_banho_suite', 6.76, 3.5, 0.42, 0.8),
    vaso('m_vaso_banho_suite', 6.72, 4.21, 90),
    { id: 'm_boxe_banho_suite', tipo: 'boxe', pts: [P(5.92, 4.47), P(5.92, 6.03), P(6.99, 4.96), P(6.99, 4.47)] },   // boxe com o fundo inclinado (a fachada)
    /* sala: aparador do cantinho do café, encostado na parede debaixo da escada */
    caixa('m_console', 0.75, 1.42, 1.95, 1.77)
  ],
  rotulos: [
    rot('r_bancada', -2.4, 2.3, 'bancada', 11, 'apagado', 400, -90),
    rot('r_armario', -2.12, 1.02, 'armário', 11, 'apagado'),
    rot('r_tanque', -2.37, 6.25, 'tanque', 11, 'apagado'),
    rot('r_area_servico', -2.03, 5.4, 'ÁREA DE\nSERVIÇO', 12, 'tinta', 600),
    rot('r_armarios', 0.28, 5.1, 'armários', 11, 'apagado', 400, -90),
    rot('r_console', 1.35, 1.93, 'aparador do café', 10, 'apagado'),
    rot('r_escada', 1.35, 1.27, 'ESCADA', 11, 'tinta', 700),
    rot('r_escada_sobe', 1.35, 1.1, 'parede debaixo dela: 1,77 m', 9, 'apagado', 500),
    rot('r_hall', -0.15, 0.3, 'HALL', 11, 'tinta', 700),
    /* a varanda dá a volta em três faces: o nome se repete nas outras duas (o nome principal o desenho gera) */
    rot('r_varanda_leste', 8.05, 2.2, 'VARANDA', 13, 'tinta', 700, -90, { de: 'varanda' }),
    rot('r_varanda_diagonal', 6.95, 5.6, 'VARANDA', 13, 'tinta', 700, 45, { de: 'varanda' }),
    rot('r_entrada', -1.75, 0.37, 'ENTRADA', 12, 'tinta', 700),
    rot('r_corredor', -1.75, -0.02, 'corredor do prédio', 11, 'apagado', 500),
    rot('r_seta_entrada', -1.0, 0.15, '→', 22, 'tinta', 700),
    rot('r_guarda_vidro', 2.1, 7.75, 'guarda-corpo de vidro', 11, 'azul'),
    rot('r_mureta', 4.2, 7.75, 'mureta', 11, 'ocre'),
    rot('r_vista_norte', 1.9, 8.1, '↑ vista: árvores e a casa antiga', 12, 'apagado', 500),
    rot('r_vista_leste', 9.35, 2.2, 'vista: avenida e posto →', 12, 'apagado', 500, -90)
  ]
};

/* =====================================================================================================
   2º ANDAR  (planta oficial "cobertura")
   Mesmo sistema de coordenadas do 1º andar: a parede do fundo (y = -0,25), a parede leste da sala (x = 3,0)
   e a escada coincidem. A sala é uma peça só: o corredor de 79 cm atrás do vão da escada faz parte dela.
   ===================================================================================================== */
linhas = leque(true);
for (k = 1; k <= 7; k++) { linhas.push(ln(ESC.x1 - k * DEG, ESC.y0, ESC.x1 - k * DEG, ESC.y1)); }      // 2º lance visto de cima: 8 degraus

var A2 = {
  id: 'a2', nome: '2º andar',
  comodos: [
    comodo('sala_sup', 'Sala 2º andar', 40, ret(-0.73, -0.25, 3.0, 4.62), 1.15, 3.25),
    comodo('hall_sup', 'Corredor', 40, ret(-1.63, -0.25, -0.83, 1.26), -1.23, 0.5),
    /* banheiro com o nicho da pia (19 x 44 cm) na parede oeste */
    comodo('banho_sup', 'Banheiro', 0, [P(-3.41, -0.25), P(-3.41, 0.82), P(-3.6, 0.82), P(-3.6, 1.26), P(-1.73, 1.26), P(-1.73, -0.25)], -2.55, 0.5),
    /* quarto com um pilar de 21 x 30 cm no canto sudoeste */
    comodo('quarto_sup', 'Quarto Pai e Mãe', 40, [P(-3.36, 1.36), P(-3.36, 1.66), P(-3.57, 1.66), P(-3.57, 4.62), P(-0.83, 4.62), P(-0.83, 1.36)], -2.2, 3.1)
  ],
  areas: [
    /* área externa em L, com um canto chanfrado a 45° e o recorte do lado do quarto. A borda leste e o chanfro seguem o
       contorno do prédio de baixo (a planta oficial da cobertura estica esse lado 1 m além da varanda) */
    area('terraco', 'Terraço', 'terraco', [P(-3.32, 4.72), P(-3.32, 6.7), P(-1.7, 6.7), P(-1.7, 7.5), P(5.3, 7.5), P(8.85, 3.95), P(8.85, -0.25), P(3.1, -0.25), P(3.1, 4.72)], 1.6, 6.1)
  ],
  aberturas: [
    vao('p_sala_sup', -0.78, -0.25, -0.78, 0.5, 'sala → corredor'),
    porta('p_quarto_sup', -1.62, 1.31, -0.85, 1.31, 'b', 1, 'quarto Pai e Mãe'),
    porta('p_banho_sup', -1.68, 0.6, -1.68, 1.25, 'b', -1, 'banheiro'),
    correr('c_quarto_sup', -2.35, 4.67, -0.85, 4.67, 'quarto Pai e Mãe → terraço'),
    correr('c_sala_sup', 3.05, 1.44, 3.05, 2.94, 'sala → terraço'),
    janela('j_sala_sup', -0.4, 4.67, 0.1, 4.67, 'janelinha alta da sala')
  ],
  guardas: [
    guarda('g_sup_parede_alta', 'parede', [P(-3.32, 4.72), P(-3.32, 6.7)]),                                  // parede alta no fim do terraço (torneira)
    guarda('g_sup_mureta_oeste', 'mureta', [P(-3.32, 6.7), P(-1.7, 6.7), P(-1.7, 7.5), P(1.5, 7.5)]),
    guarda('g_sup_vidro_norte', 'vidro', [P(1.5, 7.5), P(3.5, 7.5)]),                                        // trecho de vidro
    guarda('g_sup_mureta_leste', 'mureta', [P(3.5, 7.5), P(5.3, 7.5), P(8.85, 3.95), P(8.85, 1.4)]),
    guarda('g_sup_vidro_leste', 'vidro', [P(8.85, 1.4), P(8.85, -0.25)]),
    guarda('g_sup_pedra', 'pedra', [P(8.85, -0.25), P(3.1, -0.25)])                                          // parede alta revestida de pedra (toda a borda sul)
  ],
  escadas: [
    { id: 'escada_sup',                           // vão da escada visto de cima: fica a 79 cm da parede do fundo
      caixas: [cx(ESC.x0, ESC.y0, ESC.x1, ESC.y1),        // 2º lance
               cx(ESC.x1, ESC.y0, ESC.x2, ESC.y1)],       // canto em leque
      linhas: linhas,
      seta: { pts: [P(0.6, 0.98), P(2.6, 0.98), P(2.6, 1.3)] },                           // ponta da seta no último ponto (desce)
      corrimao: { pts: [P(ESC.x0, ESC.y1), P(ESC.x2, ESC.y1), P(ESC.x2, ESC.y0), P(ESC.x0, ESC.y0)] } }   // guarda-corpo branco em três lados; a saída é pelo oeste
  ],
  moveis: [
    /* sala: a parede de madeira da TV é a que divide a sala do quarto (oeste) */
    movel('m_painel_tv', 'painel', -0.73, 0.55, -0.66, 4.57),         // painel de madeira
    caixa('m_rack', -0.66, 1.6, -0.24, 3.8, 'escuro'),                // rack preto
    movel('m_pilar_sala_sup', 'pilar', 2.2, 4.44, 2.45, 4.62),        // pilar na parede do sofá
    /* banheiro */
    boxe('m_boxe_banho_sup', -3.41, -0.25, -2.51, 0.68),
    vaso('m_vaso_banho_sup', -2.05, 0.05, 180),
    pia('m_pia_banho_sup', -3.43, 1.04, 0.34, 0.38),
    /* área externa: deck, piscina e degraus COMO NAS FOTOS E NO VÍDEO (a planta oficial desenha outra piscina; vale a real),
       no mesmo lugar de antes em relação ao canto sudeste: deck a 1,05 m da borda leste, encostado na parede de pedra */
    movel('m_deck', 'deck', 4.7, -0.25, 7.8, 2.35),
    movel('m_piscina', 'piscina', 5.25, -0.05, 7.7, 1.8),
    movel('m_degrau_deck_1', 'deck', 7.0, 2.35, 7.8, 2.62),           // degraus do deck: três tábuas, uma acima da outra
    movel('m_degrau_deck_2', 'deck', 7.0, 2.62, 7.8, 2.88),
    movel('m_degrau_deck_3', 'deck', 7.0, 2.88, 7.8, 3.15),
    caixa('m_torneira', -3.27, 5.65, -3.17, 5.75, 'torneira')
  ],
  rotulos: [
    rot('r_escada_sup', 1.5, 1.55, 'ESCADA · desce para o 1º andar', 10, 'tinta', 700),
    rot('r_corredor_sala', 1.3, 0.1, 'corredor atrás da escada · 79 cm', 10, 'apagado', 500),
    rot('r_painel_tv', -0.1, 2.7, 'painel de TV e rack', 11, 'apagado', 400, -90),
    rot('r_ar_sala_sup', 1.1, 4.45, 'ar-cond.', 11, 'apagado'),
    rot('r_janelinha_alta', -0.15, 4.45, 'janelinha alta', 10, 'apagado'),
    rot('r_piscina', 6.47, 0.85, 'PISCINA', 12, 'tinta', 700),
    rot('r_deck', 5.75, 2.1, 'deck de madeira', 11, 'apagado'),
    rot('r_degraus', 8.3, 2.75, 'degraus', 10, 'apagado'),
    rot('r_torneira', -2.8, 5.65, 'torneira', 10, 'apagado'),
    rot('r_terraco_piso', 1.6, 5.75, 'piso de pedra · descoberto', 13, 'apagado', 500),
    rot('r_terraco_leste', 5.9, 4.3, 'TERRAÇO', 15, 'tinta', 700, 0, { de: 'terraco' }),     // o nome se repete do lado da piscina
    rot('r_trecho_vidro', 2.5, 7.65, 'trecho de vidro', 11, 'azul'),
    rot('r_mureta_sup', 4.4, 7.65, 'mureta', 11, 'ocre'),
    rot('r_parede_pedra', 6.0, -0.55, 'parede alta revestida de pedra', 11, 'pedra', 600),
    rot('r_vidro_leste', 9.07, 0.55, 'vidro', 11, 'azul', 400, -90),
    rot('r_vista_norte_sup', 2.0, 8.05, '↑ vista: árvores e a casa antiga', 12, 'apagado', 500),
    rot('r_vista_leste_sup', 9.4, 2.9, 'vista: avenida e posto →', 12, 'apagado', 500, -90),
    rot('r_parede_alta', -2.8, 5.0, 'parede alta', 10, 'apagado', 500)
  ]
};

Planta.BASE = {
  versao: 3, T: 0.1, ancora: [-0.52, -0.25],        // âncora: canto da entrada; a planta cresce para longe dela
  andares: [A1, A2]
};

if (typeof module !== 'undefined' && module.exports) { module.exports = Planta.BASE; }   // Node (testes)
})(typeof window !== 'undefined' ? window : globalThis);

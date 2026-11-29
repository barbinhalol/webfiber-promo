/* Planta pequena de mentira, no formato do contrato (Planta.BASE), só para testar o modelo.
 * Dois andares, paredes compartilhadas (T = 0,15), sala em L, lados inclinados, aberturas, área externa e móveis.
 *
 *  1º andar (y para cima):
 *      y=6.35  +--------------------.            varanda (área), canto chanfrado a 45°
 *      y=5.15  +----------------------+
 *      y=5     +---------+ +----------+
 *              |  sala   | |  quarto  |          sala = L horária; quarto = anti-horário
 *      y=3     |         +-+----------+ +----.
 *              |   sala (parte larga)  | |banho \     banho com canto chanfrado (lado inclinado)
 *      y=0     +-----------------------+ +------+
 *              x=0       2 2.15       4 4.15  5  6
 */
(function (raiz) {
  var BASE = {
    versao: 1, T: 0.15, ancora: [0, 0],
    andares: [
      {
        id: 'a1', nome: '1º andar',
        comodos: [
          { id: 'sala', nome: 'SALA', piso: 40, pts: [[0, 0], [0, 5], [2, 5], [2, 3], [4, 3], [4, 0]], rotulo: { pts: [[2, 1.5]] } },
          { id: 'quarto', nome: 'QUARTO', piso: 40, pts: [[2.15, 3.15], [4, 3.15], [4, 5], [2.15, 5]], rotulo: { pts: [[3.1, 4.1]] } },
          { id: 'banho', nome: 'BANHO\nSOCIAL', piso: 0, pts: [[4.15, 0], [4.15, 3], [5, 3], [6, 2], [6, 0]], rotulo: { pts: [[5.9, 2.9]] } }
        ],
        areas: [
          { id: 'varanda', nome: 'VARANDA', tipo: 'varanda', pts: [[0, 5.15], [0, 6.35], [3.2, 6.35], [4, 5.55], [4, 5.15]], rotulo: { pts: [[1.6, 5.75]] } }
        ],
        aberturas: [
          { id: 'p_entrada', tipo: 'porta', pts: [[-0.075, 0.2], [-0.075, 1.05]], dob: 'a', lado: 1, nome: 'entrada' },
          { id: 'p_quarto', tipo: 'porta', pts: [[2.6, 3.075], [3.4, 3.075]], dob: 'a', lado: 1, nome: 'quarto' },
          { id: 'p_banho', tipo: 'porta', pts: [[4.075, 1.0], [4.075, 1.8]], dob: 'a', lado: 1, nome: 'banho' },
          { id: 'c_sala', tipo: 'correr', pts: [[0.4, 5.075], [1.6, 5.075]], dob: 'a', lado: 1, nome: 'sala → varanda' },
          { id: 'j_banho', tipo: 'janela', pts: [[5.353, 2.753], [5.753, 2.353]], dob: 'a', lado: 1, nome: 'janela do banho' }
        ],
        guardas: [
          { id: 'g1', tipo: 'mureta', pts: [[0, 6.35], [1.5, 6.35]] },
          { id: 'g2', tipo: 'vidro', pts: [[1.5, 6.35], [3.2, 6.35], [4, 5.55], [4, 5.15]] }
        ],
        escadas: [
          { id: 'esc', caixas: [{ pts: [[3.1, 0.02], [3.98, 1.6]] }],
            linhas: [{ pts: [[3.1, 0.5], [3.98, 0.5]], trac: false }, { pts: [[3.1, 1.0], [3.98, 1.0]], trac: true }],
            seta: { pts: [[3.54, 0.2], [3.54, 1.4]] }, corrimao: null }
        ],
        moveis: [
          { id: 'sofa', tipo: 'caixa', pts: [[0.3, 0.3], [2.2, 1.1]], texto: 'sofá' },
          { id: 'armario', tipo: 'caixa', pts: [[1.6, 3.4], [2.0, 4.6]], texto: 'armário' },
          { id: 'cama', tipo: 'caixa', pts: [[2.6, 3.6], [3.9, 4.9]], texto: 'cama' },
          { id: 'vaso', tipo: 'vaso', pts: [[5.5, 1.5]], ang: 90 },
          { id: 'pia', tipo: 'pia', pts: [[4.3, 2.4], [4.8, 2.8]] },
          { id: 'boxe', tipo: 'boxe', pts: [[4.15, 0], [6, 0.9]] }
        ],
        rotulos: [
          { id: 'r_entrada', pts: [[-0.9, 0.6]], texto: 'ENTRADA', tam: 12, peso: 700, rot: 0, cor: 'tinta' },
          { id: 'r_vista', pts: [[2, 6.8]], texto: 'vista: rua', tam: 12, peso: 500, rot: 0, cor: 'apagado' }
        ]
      },
      {
        id: 'a2', nome: '2º andar',
        comodos: [
          { id: 'sala_sup', nome: 'SALA DE CIMA', piso: 40, pts: [[0, 0], [0, 3], [4, 3], [4, 0]], rotulo: { pts: [[2, 1.5]] } }
        ],
        areas: [
          { id: 'terraco', nome: 'TERRAÇO', tipo: 'terraco', pts: [[0, 3.15], [0, 6.35], [3.2, 6.35], [4, 5.55], [4, 3.15]], rotulo: { pts: [[2, 4.8]] } }
        ],
        aberturas: [
          { id: 'c_sup', tipo: 'correr', pts: [[1, 3.075], [2.5, 3.075]], dob: 'a', lado: 1, nome: 'sala de cima → terraço' }
        ],
        guardas: [
          { id: 'g3', tipo: 'mureta', pts: [[0, 3.15], [0, 6.35], [3.2, 6.35], [4, 5.55], [4, 3.15]] }
        ],
        escadas: [
          { id: 'esc', caixas: [{ pts: [[3.1, 0.02], [3.98, 1.6]] }],
            linhas: [{ pts: [[3.1, 0.5], [3.98, 0.5]], trac: false }, { pts: [[3.1, 1.0], [3.98, 1.0]], trac: false }],
            seta: { pts: [[3.54, 1.4], [3.54, 0.2]] }, corrimao: { pts: [[3.1, 0.02], [3.1, 1.6], [3.98, 1.6]] } }
        ],
        moveis: [
          { id: 'deck', tipo: 'deck', pts: [[0.5, 3.6], [3.0, 5.6]] },
          { id: 'piscina', tipo: 'piscina', pts: [[1.0, 4.0], [2.5, 5.2]] },
          { id: 'pilar', tipo: 'pilar', pts: [[1.8, 2.82], [2.05, 3.0]] },
          { id: 'painel', tipo: 'painel', pts: [[0, 0.8], [0.07, 2.4]] }
        ],
        rotulos: [
          { id: 'r_pedra', pts: [[2, 6.7]], texto: 'mureta', tam: 11, peso: 500, rot: 0, cor: 'ocre' }
        ]
      }
    ]
  };
  raiz.Planta = raiz.Planta || {};
  if (!raiz.Planta.BASE) raiz.Planta.BASE = BASE;        // no navegador só entra se dados.js não tiver carregado
  if (typeof module !== 'undefined' && module.exports) module.exports = BASE;
})(typeof window !== 'undefined' ? window : globalThis);

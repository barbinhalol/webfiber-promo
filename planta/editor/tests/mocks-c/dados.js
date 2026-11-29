/* IMITAÇÃO (agente C) de js/dados.js — só para desenvolver a casca sem os outros módulos. Não é a planta real. */
window.Planta = window.Planta || {};
Planta.BASE = {
  versao: 1, T: 0.15, ancora: [0, 0],
  andares: [
    {
      id: 'a1', nome: '1º andar',
      comodos: [
        { id: 'sala', nome: 'SALA', piso: 40, pts: [[0, 0], [0, 4], [2, 4], [2, 6], [5, 6], [5, 0]], rotulo: { pts: [[2.6, 2.4]] } },
        { id: 'quarto2', nome: 'QUARTO 2', piso: 40, pts: [[5.15, 0], [5.15, 3], [8.5, 3], [8.5, 0]], rotulo: { pts: [[6.8, 1.5]] } },
        { id: 'banho', nome: 'BANHO\nSUÍTE', piso: 0, pts: [[5.15, 3.15], [5.15, 6], [6.6, 6], [8.5, 4.1], [8.5, 3.15]], rotulo: { pts: [[6.4, 4.3]] } }
      ],
      areas: [
        { id: 'varanda', nome: 'VARANDA', tipo: 'varanda', pts: [[0, 6.15], [0, 7.4], [6.2, 7.4], [6.2, 6.15]], rotulo: { pts: [[3, 6.8]] } }
      ],
      aberturas: [{ id: 'p1', tipo: 'porta', pts: [[5.075, 1], [5.075, 1.8]], dob: 'a', lado: 1, nome: 'quarto 2' }],
      guardas: [], escadas: [], moveis: [],
      rotulos: [{ id: 'r1', pts: [[-0.9, 0.6]], texto: 'ENTRADA', tam: 12, peso: 700, rot: 0, cor: 'tinta' }]
    },
    {
      id: 'a2', nome: '2º andar',
      comodos: [
        { id: 'sala_sup', nome: 'SALA DE CIMA', piso: 40, pts: [[0, 0], [0, 4], [5, 4], [5, 0]], rotulo: { pts: [[2.5, 2]] } }
      ],
      areas: [
        { id: 'terraco', nome: 'TERRAÇO', tipo: 'terraco', pts: [[5.15, 0], [5.15, 6], [8.5, 6], [8.5, 0]], rotulo: { pts: [[6.8, 3]] } }
      ],
      aberturas: [], guardas: [], escadas: [], moveis: [], rotulos: []
    }
  ]
};

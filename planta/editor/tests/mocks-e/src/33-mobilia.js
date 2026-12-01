
/* =====================================================================================================
   MOBÍLIA DAS FOTOS — TABELA POR CÔMODO  (é aqui que se ajusta quando chegarem mais fotos e vídeos)

   Nada tem coordenada fixa: cada linha diz O QUE é e ONDE fica em relação ao cômodo; a posição sai da geometria atual.
   Se a parede andar, o móvel acompanha; se não couber, ou cair em cima de porta, escada ou de outro móvel, ele some.

     parede: [lado, qual]  lado = em que parede do cômodo encosta: 'N' norte, 'S' sul, 'L' leste, 'O' oeste
                           qual = se houver mais de uma parede desse lado: a mais ao 'N' | 'S' | 'L' | 'O', ou a 'maior'
     ponta, dist           de que ponta da parede se mede ('N' | 'S' | 'L' | 'O' | 'centro') e a quantos metros dela
     larg, prof            tamanho ao longo da parede e para dentro do cômodo (metros)
     desliza               se não couber ali, pode escorregar pela parede até tantos metros, para longe da ponta
     frente: id            de frente para outro item (id de uma linha anterior, ou 'croqui:<tipo>' para um móvel do croqui)
     entre: [id, id]       no chão, no meio de dois itens

   O que já vem do croqui (`moveis`: bancada, armários, tanque, louças, console, painel e rack de cima, espelho do quarto de cima,
   papel de parede do Quarto Letícia) NÃO entra aqui: é desenhado na parte anterior, na posição do croqui.
   ===================================================================================================== */
var ACABAMENTO = { banho_social: { espelho: 'dourado' } };                // detalhes por cômodo que mudam o desenho de um móvel do croqui
var MOBILIA = {
  sala: [
    { item: 'papel', parede: ['L', 'maior'], estampa: 'papelS' },                                     // papel de parede da parede leste (foto antiga); contorna o vão da circulação e segue até o canto da escada
    { item: 'painel_tv', id: 'tv', parede: ['O', 'N'], ponta: 'S', dist: 0.05, larg: 1.6, prof: 0.42 },   // painel de madeira com prateleira, gavetas e TV
    { item: 'aparador_cafe', parede: ['S', 'N'], ponta: 'O', dist: 0.32, larg: 1.05, prof: 0.36 },   // cantinho do café: aparador de vidro sob a escada (foto); se o croqui tiver o `m_console`, fica no lugar dele
    { item: 'mesinha', id: 'mesinha', aoPe: 0.5, parede: ['L', 'maior'], ponta: 'S', dist: 0.05, larg: 0.55, prof: 0.4 },   // mesinha vermelha com abajur ao pé da escada, de costas para a parede do lado dela, a `aoPe` metros do 1º degrau ou logo depois do vão (foto); sem escada, vale a `parede`
    { item: 'lanterna_parede', parede: ['L', 'maior'], ponta: 'S', dist: 0.2 },                         // lanterna branca pendurada num suporte de ferro, no canto da parede do papel por cima do leque (foto)
    { item: 'quadros_escada', palavras: ['AMIGOS', 'FAMILIA', 'AMIGOS'] },                              // molduras brancas na parede preta atrás do lance (fotos): palavras simples e figuras sem rosto
    { item: 'lustre_globo' },                                                                         // pendente de globo de vidro no lugar do plafon da sala mais longe da escada (foto)
    { item: 'sofa', id: 'sofa2', lugares: 2, parede: ['N', 'N'], ponta: 'O', dist: 0 },               // 2 lugares em L, na parede da varanda
    { item: 'sofa', id: 'sofa3', lugares: 3, frente: 'tv', passagem: 0.45 },                          // 3 lugares de frente para a TV, sem fechar a passagem para a porta da varanda
    { item: 'tapete', entre: ['tv', 'sofa3'], larg: 1.9, prof: 1.4 }                                  // tapete felpudo bege
  ],
  cozinha: [
    { item: 'geladeira', parede: ['L', 'S'], ponta: 'S', dist: 0, larg: 0.7, prof: 0.68, desliza: 3 },   // do lado oposto à bancada, logo depois da porta
    { item: 'maquina', parede: ['O', 'maior'], ponta: 'N', dist: 0.02, larg: 0.6, prof: 0.63, desliza: 1.6, semFolga: true } // máquina de lavar na área de serviço, ao lado do tanque
  ],
  /* ---- os três quartos (etapa 4, parte 2), pelas imagens de referência. `peca` = móvel de chão encostado numa parede; `na_parede` = peça de
     parede (z = altura da base; `frenteDe` alinha com outro item); `em_cima` = peça pequena sobre o tampo de outra; parede ['D'] = a inclinada ---- */
  suite: [
    { item: 'plafon_led' },
    { item: 'peca', peca: 'cama_ponte', id: 'cama', m: 1, parede: ['L', 'maior'], ponta: 'N', dist: 0.03, larg: 2.3, prof: 2.0, desliza: 0.15 },   // cama embutida na marcenaria, entre a porta do banho e o chanfro
    { item: 'na_parede', peca: 'painel_ripado', parede: ['O', 'maior'], frenteDe: 'cama', z: 0.07, larg: 1.8 },   // de frente para a cama: ripado de meia altura e a TV por cima
    { item: 'na_parede', peca: 'tv_parede', parede: ['O', 'maior'], frenteDe: 'cama', z: 1.12 },
    { item: 'na_parede', peca: 'prateleira_fotos', m: 2, parede: ['S', 'maior'], ponta: 'L', dist: 1.05, z: 1.7 },
    { item: 'na_parede', peca: 'prateleira_fotos', m: 1, parede: ['S', 'maior'], ponta: 'L', dist: 1.05, z: 1.22 },
    { item: 'na_parede', peca: 'espelho_corpo', parede: ['S', 'maior'], ponta: 'L', dist: 0.35, z: 0.3 },
    { item: 'na_parede', peca: 'prateleira_fotos', m: 1, parede: ['D'], ponta: 'centro', z: 1.35 },
    { item: 'na_parede', peca: 'split', parede: ['D'], ponta: 'centro' }
  ],
  quarto_sup: [
    { item: 'plafon_led' },
    { item: 'peca', peca: 'roupeiro_abrir5', id: 'roupeiro', parede: ['S', 'maior'], ponta: 'O', dist: 0, larg: 1.68, prof: 0.55 },   // armário de 5 portas sob medida: 5 folhas de 32 cm no vão de 1,68 m entre o pilar e a porta (no catálogo a peça nasce com 2,15 m)
    { item: 'peca', peca: 'cama_ponte', id: 'cama', m: 2, parede: ['O', 'maior'], ponta: 'N', dist: 0.03, larg: 2.2, prof: 1.95, desliza: 0.2 },
    { item: 'na_parede', peca: 'tijolinho', parede: ['S', 'maior'], frenteDe: 'roupeiro', z: 2.31, larg: 1.68, alt: 0.26 },       // quina decorada: tijolinho por cima do guarda-roupa…
    { item: 'na_parede', peca: 'tijolinho', parede: ['O', 'maior'], ponta: 'S', dist: 0.02, z: 0.06, larg: 0.7, alt: 2.5 },        // …e dobrando o canto até a cama
    { item: 'na_parede', peca: 'prateleira_fotos', m: 3, parede: ['O', 'maior'], ponta: 'S', dist: 0.11, z: 1.05, larg: 0.5 },
    { item: 'na_parede', peca: 'prateleira_fotos', m: 3, parede: ['O', 'maior'], ponta: 'S', dist: 0.11, z: 1.6, larg: 0.5 },
    { item: 'na_parede', peca: 'painel_ripado', parede: ['L', 'maior'], ponta: 'N', dist: 0.02, z: 0.07, larg: 2.4 },   // ripado comprido na metade de baixo da parede da TV (depois da folha da porta)
    { item: 'na_parede', peca: 'tv_parede', parede: ['L', 'maior'], frenteDe: 'cama', z: 1.14 },
    { item: 'na_parede', peca: 'espelho_corpo', c: 'clara', parede: ['L', 'maior'], ponta: 'S', dist: 0.95, z: 0.35, larg: 0.36 },   // moldura clara, como na referência
    { item: 'na_parede', peca: 'prateleira_fotos', m: 1, parede: ['L', 'maior'], ponta: 'N', dist: 0.03, z: 1.78, larg: 0.5 },
    { item: 'na_parede', peca: 'prateleira_fotos', m: 2, parede: ['L', 'maior'], ponta: 'N', dist: 0.03, z: 1.32, larg: 0.5 },
    { item: 'na_parede', peca: 'split', parede: ['N', 'maior'], ponta: 'O', dist: 0.48 }
  ],
  quarto2: [
    { item: 'persiana' },                                                                             // persiana vertical preta na porta de correr
    { item: 'pendente', cor: 'marinho', luz: true, pot: 0.16 },                                        // pendente azul-marinho; a luz do quarto fica mais baixa para o azul dos LEDs aparecer
    { item: 'cama_lado', peca: 'cama_solteiro', id: 'cama', m: 4, parede: ['S', 'maior'], ponta: 'L', dist: 0, cabeca: 'L' },   // cama de lado na parede sul, cabeceira para o lado da porta de correr
    { item: 'peca', peca: 'escrivaninha', id: 'mesa', m: 2, parede: ['O', 'maior'], ponta: 'N', dist: 0.86, larg: 1.1, prof: 0.55, desliza: 0.3, ou: [{ parede: ['S', 'maior'], ponta: 'O', dist: 0, desliza: 0.1 }] },   // parede oeste, depois da passagem da porta; se não couber ali (coluna), no canto da parede sul
    { item: 'em_cima', peca: 'pc_mesa', m: 2, sobre: 'mesa', u: 0.5, v: 0.5 },
    { item: 'cadeira_de', peca: 'cadeira_gamer', c: 'branco', mesa: 'mesa' },
    { item: 'na_parede', peca: 'prateleira_led', paredeDe: 'mesa', frenteDe: 'mesa', z: 1.45, larg: 1.1 },
    { item: 'na_parede', peca: 'prateleira_led', paredeDe: 'mesa', frenteDe: 'mesa', z: 1.87, larg: 1.1 },
    { item: 'luz_led', de: 'mesa', z: 1.75, pot: 4.6, dist: 0.85 },                                                // a fita de LED é luz de verdade neste quarto (acende de noite, enquanto houver prateleira de LED nele)
    { item: 'na_parede', peca: 'poster', m: 1, parede: ['S', 'maior'], ponta: 'L', dist: 0.62, z: 1.74 },
    { item: 'na_parede', peca: 'poster', m: 2, parede: ['S', 'maior'], ponta: 'L', dist: 1.1, z: 1.74 },
    { item: 'na_parede', peca: 'poster', m: 3, parede: ['S', 'maior'], ponta: 'L', dist: 0.62, z: 1.08 },
    { item: 'na_parede', peca: 'poster', m: 4, parede: ['S', 'maior'], ponta: 'L', dist: 1.1, z: 1.08 },
    { item: 'em_cima', peca: 'pelucia', sobre: 'cama', u: 0.5, v: 0.36 },
    { item: 'tapete_ao_lado', de: 'cama', larg: 1.6, prof: 1.0, c: 'marinho' },
    { item: 'peca', peca: 'comoda', id: 'comoda', parede: ['N', 'maior'], ponta: 'O', dist: 1.0, larg: 1.2, prof: 0.45, desliza: 0.3 },   // depois da folha da porta
    { item: 'na_parede', peca: 'tv_parede', m: 2, parede: ['N', 'maior'], frenteDe: 'comoda', z: 1.12 },
    { item: 'em_cima', peca: 'luminaria_estrela', sobre: 'comoda', u: 0.86, v: 0.5 },
    /* guarda-roupa de espelho e estante (referência): com a cama, a mesa e a cômoda não sobra trecho de parede livre de porta neste quarto de 3,11 × 2,62 m;
       ficam no catálogo ("Guarda-roupa de correr com espelho", "Estante") para quem quiser trocar alguma peça por eles */
    { item: 'na_parede', peca: 'split', parede: ['S', 'maior'], ponta: 'O', dist: 0.12 }
  ],
  varanda: [
    { item: 'conjunto_fibra', id: 'conjunto' },                                                       // sofá de 2 lugares, mesinha e poltronas de fibra, na ponta fechada da varanda
    { item: 'pendente', cor: 'branco', sobre: 'conjunto' }
  ],
  sala_sup: [                                                                                         // fotos da sala de cima: a parede de madeira, a TV e o rack vêm do croqui
    { item: 'peca', peca: 'sofa_chaise', id: 'sofa_sup', c: 'caramelo', larg: 2.15, prof: 1.62, parede: ['N', 'maior'], ponta: 'O', dist: 0.72, desliza: 0.2 },   // sofá grande de camurça caramelo com chaise, na parede norte
    { item: 'na_parede', peca: 'split', parede: ['N', 'maior'], ponta: 'O', dist: 1.42 },             // split no lugar do ar de janela
    { item: 'tapete_porta', larg: 1.15, prof: 0.7 },                                                  // tapete felpudo claro perto da porta de correr
    { item: 'lampada_fio', sobre: 'sofa_sup' }                                                        // pendente simples (lâmpada no fio) no lugar do plafon
  ],
  hall_sup: [
    { item: 'espelho_moldura', parede: ['O', 'maior'], ponta: 'S', dist: 0.3, larg: 0.45 }            // espelho de moldura branca na parede do fundo do corredor (fotos)
  ],
  terraco: [
    { item: 'refletor' }, { item: 'tijolos_vidro' }
  ]
};
var COR_LED = { azul: [0.12, 0.32, 1.0], rosa: [1.0, 0.2, 0.55], amarelo: [1.0, 0.7, 0.16] };   // cor da luz de verdade da fita, pela cor escolhida na prateleira
var TAM_SOFA = { 2: [1.45, 0.92], 3: [2.05, 0.92] };                      // largura × profundidade que cada sofá ocupa (igual nos três modelos)

function mobiliaDasFotos(casa, H) {
  var O = casa.obra, an = casa.an, T = casa.T, DIR = { L: [1, 0], O: [-1, 0], N: [0, 1], S: [0, -1] }, postos = {};
  casa.folgas = an.map(function () { return []; }); casa.itens = [];
  function soma(p, a, ka, b, kb) { return [p[0] + a[0] * ka + (b ? b[0] * kb : 0), p[1] + a[1] * ka + (b ? b[1] * kb : 0)]; }
  /* ---------- onde nada pode ficar: passagem das portas, escada e a chegada dela ---------- */
  an.forEach(function (A, i) {
    A.vaos.forEach(function (v) {
      if (!v.passa) return;
      var t = [v.tx, v.ty], n = [v.nx, v.ny], q0 = v.q0 - (v.tipo === 'correr' ? 0.02 : 0.06), q1 = v.q1 + 0.06, a = 0.8;
      casa.folgas[i].push([soma(v.a, t, q0, n, v.d0 - a), soma(v.a, t, q1, n, v.d0 - a), soma(v.a, t, q1, n, v.d1 + a), soma(v.a, t, q0, n, v.d1 + a)]);
    });
    var e = casa.esc; if (!e) return;
    if (i === 0) { casa.chegadaEscada = [e.pt.gA, e.pt.eB, soma(e.pt.eB, e.d1, -1.0), soma(e.pt.gA, e.d1, -1.0)]; casa.folgas[i].push(e.poli, casa.chegadaEscada); }
    else { e.vao.forEach(function (r) { casa.folgas[i].push(retPts({ x0: r.x0 - 0.05, y0: r.y0 - 0.05, x1: r.x1 + 0.05, y1: r.y1 + 0.05 })); }); casa.folgas[i].push([e.pt.topo0, e.pt.exT, soma(e.pt.exT, e.d2, 1.0), soma(e.pt.topo0, e.d2, 1.0)]); }
  });
  function noBloco(b, x, y) { return b.poli ? pontoEmPoli(b.poli, x, y) : noRet(b, x, y, -0.005); }
  /* o retângulo (polígono) cabe? fica inteiro na região, fora das passagens e sem pisar em outro móvel */
  function cabe(i, poli, reg, o) {
    o = o || {};
    var A = an[i], pts = [], c = caixaDe(poli), k, x, y, p, j, a, b;
    for (k = 0; k < poli.length; k++) { a = poli[k]; b = poli[(k + 1) % poli.length]; pts.push(a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    for (x = c.x0 + 0.05; x < c.x1; x += 0.11) for (y = c.y0 + 0.05; y < c.y1; y += 0.11) if (pontoEmPoli(poli, x, y)) pts.push([x, y]);
    var m = [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2];
    for (k = 0; k < pts.length; k++) {
      p = [pts[k][0] + (m[0] - pts[k][0]) * 0.02, pts[k][1] + (m[1] - pts[k][1]) * 0.02];     // um fio para dentro: encostar na parede não é invadir
      if (reg && A.regiaoEm(p[0], p[1]) !== reg) return false;
      if (!o.semFolga) for (j = 0; j < casa.folgas[i].length; j++) if (casa.folgas[i][j] !== o.menos && pontoEmPoli(casa.folgas[i][j], p[0], p[1])) return false;
      if (!o.sobre) { for (j = 0; j < casa.blocos[i].length; j++) if (noBloco(casa.blocos[i][j], p[0], p[1])) return false; for (j = 0; j < casa.decks[i].length; j++) if (noRet(casa.decks[i][j], p[0], p[1])) return false; }
    }
    if (o.passagem) for (j = casa.nFixos[i]; j < casa.blocos[i].length; j++) {            // nem encostado nem com passagem: a menos de `passagem` de outro móvel solto, fecha o caminho
      b = casa.blocos[i][j]; a = hyp(Math.max(0, b.x0 - c.x1, c.x0 - b.x1), Math.max(0, b.y0 - c.y1, c.y0 - b.y1));
      if (a > 0.05 && a < o.passagem - 0.005) return false;
    }
    return true;
  }
  function bloquear(i, poli, soReserva) {                               // o móvel passa a barrar a passagem (e os próximos não pisam nele)
    var c = caixaDe(poli); casa.blocos[i].push({ poli: poli, x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 });
    if (!soReserva) poli.forEach(function (a, k) { var b = poli[(k + 1) % poli.length]; casa.colisao[i].push([a[0], a[1], b[0], b[1]]); });
  }
  /* ---------- escolher a parede e a posição ---------- */
  function paredeDe(A, reg, lado, qual) {
    var n = DIR[lado], c, q = DIR[qual];
    if (!n) return null;
    c = A.faces.filter(function (f) { return f.frente === reg && f.nx * -n[0] + f.ny * -n[1] > 0.97 && f.comp >= 0.3; });
    c.sort(function (f, g) { return q ? ((g.a[0] + g.b[0]) * q[0] + (g.a[1] + g.b[1]) * q[1]) - ((f.a[0] + f.b[0]) * q[0] + (f.a[1] + f.b[1]) * q[1]) : g.comp - f.comp; });
    return c[0] || null;
  }
  function posto(i, f, s0, s1, prof) {                                  // retângulo encostado na face f, de s0 a s1, com `prof` para dentro
    var t = [f.tx, f.ty], n = [f.nx, f.ny], a = soma(f.a, t, s0), b = soma(f.a, t, s1), m = soma(f.a, t, (s0 + s1) / 2, n, prof / 2);
    return { andar: i, zb: i * ALT.andar, face: f, s0: s0, s1: s1, larg: s1 - s0, prof: prof, cx: m[0], cy: m[1], nx: n[0], ny: n[1], poli: [a, b, soma(b, n, prof), soma(a, n, prof)],
      ox: b[0], oy: b[1], ang: graus(-t[0], -t[1]) };                   // referencial local: x ao longo da parede (0..larg), y para dentro do cômodo
  }
  function vaoLivre(f, s0, s1, z0, z1) { return !f.vaos.some(function (o) { return s1 > o.s0 - 0.03 && s0 < o.s1 + 0.03 && o.v.z1 > z0 && o.v.z0 < z1; }); }
  function naParede(A, i, reg, L, o) {                                  // linha da tabela com `parede`: devolve o posto, ou null se não couber
    var f = paredeDe(A, reg, L.parede[0], L.parede[1]), w = L.larg, d = L.dist || 0, k, s0, ref, p, max = L.desliza || 0;
    if (!f || f.comp < w + d - 0.001) return null;
    o = o || {};
    if (L.ponta === 'centro' || !DIR[L.ponta]) { p = posto(i, f, (f.comp - w) / 2, (f.comp + w) / 2, L.prof); return (!o.alto || vaoLivre(f, p.s0, p.s1, o.alto[0], o.alto[1])) && cabe(i, p.poli, reg, o) ? p : null; }
    ref = (f.a[0] - f.b[0]) * DIR[L.ponta][0] + (f.a[1] - f.b[1]) * DIR[L.ponta][1] >= 0 ? 0 : 1;        // 0: mede a partir de a; 1: a partir de b
    for (k = 0; k * 0.05 <= max + 1e-9; k++) {
      s0 = ref ? f.comp - d - w - k * 0.05 : d + k * 0.05;
      if (s0 < -0.001 || s0 + w > f.comp + 0.001) break;
      p = posto(i, f, s0, s0 + w, L.prof);
      if ((!o.alto || vaoLivre(f, p.s0, p.s1, o.alto[0], o.alto[1])) && cabe(i, p.poli, reg, o)) return p;
    }
    return null;
  }
  function solto(i, c, f, larg, prof) {                                  // retângulo solto no chão: centro c, virado para f (unitário)
    var t = [-f[1], f[0]], a = soma(c, t, -larg / 2, f, -prof / 2), b = soma(c, t, larg / 2, f, -prof / 2), o = soma(c, t, larg / 2, f, prof / 2);
    return { andar: i, zb: i * ALT.andar, larg: larg, prof: prof, cx: c[0], cy: c[1], nx: f[0], ny: f[1], poli: [a, b, soma(b, f, prof), soma(a, f, prof)], ox: a[0], oy: a[1], ang: graus(t[0], t[1]) };
  }
  /* de frente para um alvo (painel de TV): encostado na parede oposta se ela estiver perto; senão solto no meio, sem fechar passagem */
  function deFrente(A, i, reg, alvo, larg, prof, o) {
    var n = [alvo.nx, alvo.ny], t = [-n[1], n[0]], Fc = soma([alvo.cx, alvo.cy], n, alvo.prof / 2), melhor = null, bd = 1e9, k, s, p, d, lat, c;
    A.faces.forEach(function (f) {
      if (f.frente !== reg || f.nx * n[0] + f.ny * n[1] > -0.97) return;
      var D = (f.a[0] - Fc[0]) * n[0] + (f.a[1] - Fc[1]) * n[1], sc = (Fc[0] - f.a[0]) * f.tx + (Fc[1] - f.a[1]) * f.ty;
      if (D > 0.5 && D < bd && sc > -0.6 && sc < f.comp + 0.6) { bd = D; melhor = { f: f, sc: sc }; }
    });
    if (melhor && bd - prof >= 0.95 && bd <= 4.6) for (k = 0; k <= 72; k++) {                 // encostado, o mais alinhado possível com o alvo
      s = melhor.sc + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.025 - larg / 2;
      if (s < 0.02 || s + larg > melhor.f.comp - 0.02) continue;
      p = posto(i, melhor.f, s, s + larg, prof);
      if (cabe(i, p.poli, reg, o)) return p;
    }
    for (d = 2.2; d >= 1.19; d -= 0.2) for (k = 0; k <= 16; k++) {
      lat = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.1; c = soma(Fc, n, d + prof / 2, t, lat);
      p = solto(i, c, [-n[0], -n[1]], larg, prof);
      if (cabe(i, p.poli, reg)) return p;
    }
    return null;
  }
  function loc(m, p) { return m.em(p.ox, p.oy, p.zb, p.ang); }

  /* ---------- as linhas da tabela viram ITENS da lista casa.itens: { k: peça do catálogo, a: andar, r: cômodo, x, y: centro,
     g: para onde a frente aponta (graus; 0 = leste, 90 = norte), w, d: largura e profundidade }. Quem desenha é o catálogo PECAS.
     O que é preso à obra (papel de parede, persiana, pendentes, arandelas, refletor, tijolos de vidro) é desenhado aqui mesmo. ---------- */
  function item(i, reg, k, p, f, extra) {
    var it = { k: k, a: i, r: reg.id, x: +p.cx.toFixed(3), y: +p.cy.toFixed(3), g: +graus(f[0], f[1]).toFixed(1), w: +p.larg.toFixed(3), d: +p.prof.toFixed(3) }, c;
    if (extra) for (c in extra) it[c] = extra[c];
    casa.itens.push(it); bloquear(i, p.poli, true); p.it = it; return p;
  }
  function faceDe(A, reg, par) {                                        // parede do cômodo pela regra da tabela; ['D'] = a parede inclinada mais comprida
    if (par[0] !== 'D') return paredeDe(A, reg, par[0], par[1]);
    return A.faces.filter(function (f) { return f.frente === reg && Math.abs(f.nx) > 0.3 && Math.abs(f.ny) > 0.3 && f.comp > 0.5; }).sort(function (a, b) { return b.comp - a.comp; })[0] || null;
  }
  function naFace(i, reg, f, s, z, k, ex) {                              // peça de parede da arrumação padrão: centro a `s` do começo da face, base a `z` do piso
    var pc = PECAS[k], w = (ex && ex.w) || pc.tam[0], d = pc.tam[1], h = (ex && ex.h) || pc.alt, c, it, q;
    if (!f || s - w / 2 < 0.019 || s + w / 2 > f.comp - 0.019 || z < 0.05 || z + h > ALT.pe - 0.029 || !vaoLivre(f, s - w / 2, s + w / 2, z - 0.03, z + h + 0.03)) return null;
    c = soma(f.a, [f.tx, f.ty], s, [f.nx, f.ny], d / 2 + 0.003);
    it = { k: k, a: i, r: reg.id, x: +c[0].toFixed(3), y: +c[1].toFixed(3), g: ((Math.round(graus(f.nx, f.ny)) % 360) + 360) % 360, w: w, d: d, z: +z.toFixed(3), pa: 1, pn: [+f.nx.toFixed(2), +f.ny.toFixed(2)] };
    if (ex) for (q in ex) if (q !== 'w') it[q] = ex[q];
    casa.itens.push(it); return it;
  }
  function extras(L) { var ex = {}; if (L.m) { ex.m = ex.m0 = L.m; } if (L.c) { ex.c = ex.c0 = L.c; } return ex; }
  function simples(k) { return function (A, i, reg, L) { var p = naParede(A, i, reg, L, { alto: PECAS[k].alto || null, semFolga: !!L.semFolga }); return p ? item(i, reg, k, p, [p.nx, p.ny]) : null; }; }
  var FAZ = {
    papel: function (A, i, reg, L) {
      var f = paredeDe(A, reg, L.parede[0], L.parede[1]), m, e = ESC[L.estampa] || 1, s = 0, z0 = 0.076, z1 = ALT.pe - 0.056, E = casa.esc; if (!f) return null;
      m = O.de(L.estampa).em(f.a[0], f.a[1], i * ALT.andar, graus(f.tx, f.ty));
      function tira(a, b, za, zb2) { if (b - a > 0.02 && zb2 - za > 0.02) m.caixa(a, -0.004, za, b, 0, zb2, e, 4 | 1 | 2); }
      f.vaos.forEach(function (o) {                                    // em volta de cada vão (com a guarnição, se for porta com folha)
        var g = o.v.ab && o.v.ab.vao ? 0.004 : 0.062;
        tira(s + 0.002, o.s0 - g, z0, z1); tira(o.s0 - g, o.s1 + g, o.v.z1 + g, z1); if (o.v.z0 > 0.3) tira(o.s0 - g, o.s1 + g, z0, o.v.z0 - g); s = o.s1 + g;
      });
      tira(s + 0.002, f.comp - 0.002, z0, z1);
      if (E && i === 0 && reg === E.cm && f.nx * E.u1[0] + f.ny * E.u1[1] < -0.97 && Math.abs((f.a[0] - E.piv[0]) * E.u1[0] + (f.a[1] - E.piv[1]) * E.u1[1] - E.W1) < 0.03) (function () {   // a parede segue por cima do leque até a parede de trás (base 3)
        var kA = (f.a[0] - E.piv[0]) * E.u2[0] + (f.a[1] - E.piv[1]) * E.u2[1], kB = (f.b[0] - E.piv[0]) * E.u2[0] + (f.b[1] - E.piv[1]) * E.u2[1], fim = kA > kB ? 0 : f.comp, kb0 = Math.max(kA, kB), sg = kA > kB ? -1 : 1, kb, q, zq, esc2 = O.de('pretoFosco').em(f.a[0], f.a[1], i * ALT.andar, graus(f.tx, f.ty));   // fotos: a parede por cima do leque é escura como a de trás
        for (kb = kb0; kb < E.W2 - 0.004; kb += 0.05) { q = E.P(E.W1 - 0.01, Math.min(E.W2, kb + 0.025)); zq = E.altura(q[0], q[1]); zq = zq === null ? 0 : Math.ceil(zq / E.h - 1e-6) * E.h;
          esc2.caixa(Math.min(fim + sg * (kb - kb0), fim + sg * (Math.min(E.W2 - 0.004, kb + 0.05) - kb0)), -0.004, zq + 0.02, Math.max(fim + sg * (kb - kb0), fim + sg * (Math.min(E.W2 - 0.004, kb + 0.05) - kb0)), 0, ALT.pe - 0.004, 1, 4 | 1 | 2); }
        esc2.em();
      })();
      m.em(); return {};
    },
    painel_tv: simples('painel_tv'),
    mesinha: function (A, i, reg, L) {                                  // ao pé da escada, de costas para a parede do lado do 1º lance; deixa passagem até o 1º degrau e metade da largura da escada livre
      var e = casa.esc, p, k, c, ka, q, f;
      if (e && i === 0 && L.aoPe && A.regiaoEm(e.baixo[0], e.baixo[1]) === reg) {
        for (ka = e.W1 - 0.06; ka < e.W1 + 0.3; ka += 0.01) { q = e.P(ka, -e.len1 - L.aoPe - L.larg / 2); if (A.regiaoEm(q[0], q[1]) !== reg) break; }
        if (ka < e.W1 + 0.3 && ka - 0.01 - L.prof > 0.3) for (k = 0; k < 16; k++) {         // há parede desse lado e sobra entrada para a escada; se houver um vão logo ali (base 3), fica depois dele
          c = e.P(ka - 0.012 - L.prof / 2, -e.len1 - L.aoPe - k * 0.05 - L.larg / 2); f = [-e.u1[0], -e.u1[1]];
          p = solto(i, c, f, L.larg, L.prof);
          if (cabe(i, p.poli, reg, { menos: casa.chegadaEscada })) { q = e.P(ka - 0.005, -e.len1 - L.aoPe - k * 0.05 - L.larg / 2); p.naParede = { p: q, n: f }; return item(i, reg, 'mesinha', p, f); }
        }
      }
      p = naParede(A, i, reg, L, { alto: PECAS.mesinha.alto || null }); if (!p) return null;
      p.naParede = { p: soma(p.face.a, [p.face.tx, p.face.ty], (p.s0 + p.s1) / 2), n: [p.nx, p.ny] };
      return item(i, reg, 'mesinha', p, [p.nx, p.ny]);
    },
    aparador_cafe: function (A, i, reg, L) {                            // encostado na parede debaixo do 2º lance da escada, a ~60% do lance (foto); sem escada, vale a `parede` da linha
      var e = casa.esc, p, k, c, cr = null;
      (A.andar.moveis || []).forEach(function (mv) { if (!cr && mv && /console/i.test(String(mv.id || '')) && mv.pts && mv.pts.length > 1) { var r = ret2(mv.pts); if (A.regiaoEm((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2) === reg) cr = r; } });
      if (cr) {                                                       // base 3: o croqui diz onde fica (`m_console`); a frente é o lado livre
        var ld = H.ladoLivre(i, cr), nf = ld === 'x0' ? [-1, 0] : ld === 'x1' ? [1, 0] : ld === 'y0' ? [0, -1] : [0, 1];
        p = solto(i, [(cr.x0 + cr.x1) / 2, (cr.y0 + cr.y1) / 2], nf, L.larg, L.prof);
        if (cabe(i, p.poli, reg)) return item(i, reg, 'aparador_cafe', p, nf);
      }
      if (!e || i !== 0) { p = naParede(A, i, reg, L); return p ? item(i, reg, 'aparador_cafe', p, [p.nx, p.ny]) : null; }
      for (k = 0; k < 12; k++) {
        c = e.P(0, -L.prof / 2 - 0.045, e.len2 * (0.62 - k * 0.03));
        p = solto(i, c, [-e.u2[0], -e.u2[1]], L.larg, L.prof);
        if (cabe(i, p.poli, reg)) return item(i, reg, 'aparador_cafe', p, [-e.u2[0], -e.u2[1]]);
      }
      return null;
    }, geladeira: simples('geladeira'), maquina: simples('maquina'), espelho_apoiado: simples('espelho_apoiado'),
    tapete: function (A, i, reg, L) {
      var a = postos[L.entre[0]], b = postos[L.entre[1]], c, f, p; if (!a) return null;
      f = [a.nx, a.ny]; c = b ? soma([a.cx, a.cy], f, a.prof / 2 + (hyp(b.cx - a.cx, b.cy - a.cy) - a.prof / 2 - b.prof / 2) / 2) : soma([a.cx, a.cy], f, a.prof / 2 + 0.3 + L.prof / 2);
      p = solto(i, c, f, L.larg, Math.min(L.prof, b ? Math.max(0.6, hyp(b.cx - a.cx, b.cy - a.cy) - a.prof / 2 - b.prof / 2 - 0.3) : L.prof));
      if (!cabe(i, p.poli, reg, { semFolga: true, sobre: true })) return null;
      casa.itens.push({ k: 'tapete', a: i, r: reg.id, x: +p.cx.toFixed(3), y: +p.cy.toFixed(3), g: +graus(f[0], f[1]).toFixed(1), w: p.larg, d: +p.prof.toFixed(3) }); return p;
    },
    sofa: function (A, i, reg, L) {
      var t = TAM_SOFA[L.lugares] || TAM_SOFA[2], p = null, alvo, ex = {}; t = [L.larg || t[0], L.prof || t[1]]; if (L.modelo) { ex.m = ex.m0 = L.modelo; } if (L.cor) { ex.c = ex.c0 = L.cor; }
      if (L.frente) {
        alvo = postos[L.frente];
        if (!alvo && /^croqui:/.test(L.frente)) (A.andar.moveis || []).forEach(function (m) {
          if (alvo || !m || m.tipo !== L.frente.slice(7) || !m.pts || m.pts.length < 2) return;
          var r = H.encostar(i, ret2(m.pts)), lado = r.frente || H.ladoLivre(i, r), n = lado === 'x0' ? [-1, 0] : lado === 'x1' ? [1, 0] : lado === 'y0' ? [0, -1] : [0, 1];
          if (A.comodoEm((r.x0 + r.x1) / 2 + n[0] * 0.3, (r.y0 + r.y1) / 2 + n[1] * 0.3) !== reg) return;
          alvo = { cx: (r.x0 + r.x1) / 2, cy: (r.y0 + r.y1) / 2, nx: n[0], ny: n[1], prof: (n[0] ? r.x1 - r.x0 : r.y1 - r.y0) + 0.84 };   // + o rack na frente do painel
        });
        if (alvo) p = deFrente(A, i, reg, alvo, t[0], t[1], L.passagem ? { passagem: L.passagem } : null);
      } else p = naParede(A, i, reg, { parede: L.parede, ponta: L.ponta, dist: L.dist, larg: t[0], prof: t[1] });
      if (!p) return null;
      return item(i, reg, L.lugares === 3 ? 'sofa3' : 'sofa2', p, L.frente ? [-alvo.nx, -alvo.ny] : [p.nx, p.ny], ex);
    },
    persiana: function (A, i, reg) {                                    // persiana vertical recolhida ao lado da porta de correr, com o trilho em cima
      var feito = null;
      A.vaos.forEach(function (v) {
        if (feito || v.tipo !== 'correr' || (v.ladoP !== reg && v.ladoN !== reg)) return;
        var sn = v.ladoP === reg ? 1 : -1, d = sn > 0 ? v.d1 : v.d0, m = O.de('laca').em(v.a[0], v.a[1], i * ALT.andar, graus(v.tx, v.ty)), y0 = d + sn * 0.05, k, s;
        m.caixa(-0.2, Math.min(y0, y0 + sn * 0.035), v.z1 + 0.09, v.larg + 0.34, Math.max(y0, y0 + sn * 0.035), v.z1 + 0.13, 1); m.em();
        m = O.de('persiana').em(v.a[0], v.a[1], i * ALT.andar, graus(v.tx, v.ty));
        for (k = 0; k < 13; k++) { s = v.larg + 0.04 + k * 0.022; m.face([s, y0 + sn * 0.005, 0.03], [s + 0.03, y0 + sn * 0.085, 0.03], [s + 0.03, y0 + sn * 0.085, v.z1 + 0.09], [s, y0 + sn * 0.005, v.z1 + 0.09], [1, -sn * 0.4, 0], 1); }
        m.em(); feito = {};
      });
      return feito;
    },
    pendente: function (A, i, reg, L) {
      var c = reg.rotulo && A.regiaoEm(reg.rotulo[0], reg.rotulo[1]) === reg ? reg.rotulo : [(reg.cx.x0 + reg.cx.x1) / 2, (reg.cx.y0 + reg.cx.y1) / 2], zb = i * ALT.andar, zt = zb + ALT.pe, m, b = postos[L.sobre];
      if (b) c = soma([b.cx, b.cy], [b.nx, b.ny], b.prof / 2 + 0.25);
      if (A.regiaoEm(c[0], c[1]) !== reg) return null;
      O.de('ferro').tubo([c[0], c[1], zt], [c[0], c[1], zt - (L.cor === 'verde' || L.cor === 'marinho' ? 0.565 : 0.3)], 0.004, 5);
      if (L.luz) casa.lampadas.forEach(function (q) { if (q.andar === i && q.tipo === 'plafon' && !q.spot && q.reg === reg.id && !q.semPeca) { q.x = c[0]; q.y = c[1]; q.z = zt - 0.78; q.semPeca = true; if (L.pot) q.pot *= L.pot; } });   // o pendente passa a ser a luz do cômodo
      if (L.cor === 'verde' || L.cor === 'marinho') {
        m = O.de(L.cor === 'marinho' ? 'azulMarinho' : 'verde'); m.peca(new T3.CylinderGeometry(0.06, 0.06, 0.025, 20), c[0], c[1], zt - 0.013);
        m.peca(geoCupula(false), c[0], c[1], zt - 0.825); O.de('laca').peca(geoCupula(true), c[0], c[1], zt - 0.825);   // cúpula funda, tipo sino, branca por dentro; a boca fica a 82 cm do teto, como antes
        O.de('luzTeto').peca(new T3.SphereGeometry(0.052, 14, 10), c[0], c[1], zt - 0.815);                              // a lâmpada aparece um pouco abaixo da boca
      } else {
        m = O.de('laca'); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { m.caixa(c[0] + q[0] * 0.085 - 0.01, c[1] + q[1] * 0.085 - 0.01, zt - 0.58, c[0] + q[0] * 0.085 + 0.01, c[1] + q[1] * 0.085 + 0.01, zt - 0.3, 1); });
        m.caixa(c[0] - 0.1, c[1] - 0.1, zt - 0.32, c[0] + 0.1, c[1] + 0.1, zt - 0.295, 1); m.caixa(c[0] - 0.1, c[1] - 0.1, zt - 0.6, c[0] + 0.1, c[1] + 0.1, zt - 0.575, 1);
        O.de('luzFora').caixa(c[0] - 0.07, c[1] - 0.07, zt - 0.565, c[0] + 0.07, c[1] + 0.07, zt - 0.33, 1);
      }
      return {};
    },
    lanterna_parede: function (A, i, reg, L) {                          // lanterna branca pendurada num suporte de ferro
      var b = L.sobre ? postos[L.sobre] : null, f, ref, s0, c, m, g, zb = i * ALT.andar;
      if (L.sobre && !b) return null;                                   // a lanterna vai com a mesinha
      if (b && b.naParede) { c = b.naParede.p; f = { nx: b.naParede.n[0], ny: b.naParede.n[1] }; }
      else if (casa.esc && i === 0 && reg === casa.esc.cm && casa.esc.sob && casa.esc.sob.leque) { c = casa.esc.P(casa.esc.W1, casa.esc.W2 - 0.3); f = { nx: -casa.esc.u1[0], ny: -casa.esc.u1[1] }; zb += 0.15; }   // base 3: no canto da parede do papel, por cima do leque (foto)
      else {
        f = paredeDe(A, reg, L.parede[0], L.parede[1]); if (!f) return null;
        ref = (f.a[0] - f.b[0]) * DIR[L.ponta][0] + (f.a[1] - f.b[1]) * DIR[L.ponta][1] >= 0 ? 0 : 1; s0 = ref ? f.comp - L.dist : L.dist;
        if (s0 < 0.12 || s0 > f.comp - 0.12 || !vaoLivre(f, s0 - 0.15, s0 + 0.15, 1.3, 2.3)) return null;
        c = soma(f.a, [f.tx, f.ty], s0);
      }
      m = O.de('ferro'); g = graus(f.nx, f.ny); zb += 0.2;               // fica acima da cabeça de quem passa (foto: de 1,8 a 2,1 m)
      m.tubo([c[0], c[1], zb + 2.0], [c[0] + f.nx * 0.22, c[1] + f.ny * 0.22, zb + 2.0], 0.006, 5); m.tubo([c[0] + f.nx * 0.2, c[1] + f.ny * 0.2, zb + 2.0], [c[0] + f.nx * 0.2, c[1] + f.ny * 0.2, zb + 1.9], 0.004, 5);
      m = O.de('laca').em(c[0] + f.nx * 0.2, c[1] + f.ny * 0.2, zb + 1.58, g);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { m.caixa(q[0] * 0.07 - 0.009, q[1] * 0.07 - 0.009, 0, q[0] * 0.07 + 0.009, q[1] * 0.07 + 0.009, 0.26, 1); });
      [[-0.07, -0.07, 0.07, -0.07], [0.07, -0.07, 0.07, 0.07], [0.07, 0.07, -0.07, 0.07], [-0.07, 0.07, -0.07, -0.07]].forEach(function (q) {   // cruzetas em X em cada lado (foto)
        m.tuboLoc([q[0], q[1], 0.02], [q[2], q[3], 0.24], 0.005, 5); m.tuboLoc([q[0], q[1], 0.24], [q[2], q[3], 0.02], 0.005, 5);
      });
      m.caixa(-0.085, -0.085, -0.012, 0.085, 0.085, 0.005, 1); m.caixa(-0.085, -0.085, 0.255, 0.085, 0.085, 0.27, 1); m.pecaLoc(new T3.ConeGeometry(0.075, 0.06, 4), 0, 0, 0.3, 1, 1, 1, 45); m.em();
      O.de('luzFora').em(c[0] + f.nx * 0.2, c[1] + f.ny * 0.2, zb + 1.58, g).caixa(-0.02, -0.02, 0.02, 0.02, 0.02, 0.14, 1); O.de('luzFora').em();
      return {};
    },
    lustre_globo: function (A, i, reg) {                                // troca o plafon mais longe da escada por um pendente de globo de vidro (quem desenha é luminarias())
      var e = casa.esc, melhor = null, bd = -1;
      casa.lampadas.forEach(function (l) {
        if (l.andar !== i || l.tipo !== 'plafon' || l.spot || l.reg !== reg.id) return;
        var d = e && i === 0 ? hyp(l.x - e.piv[0], l.y - e.piv[1]) : 1;
        if (d > bd) { bd = d; melhor = l; }
      });
      if (!melhor) return null;
      melhor.globo = true; melhor.zTeto = melhor.z + 0.13; melhor.z = melhor.zTeto - 0.56; return {};
    },
    tapete_porta: function (A, i, reg, L) {                            // tapete no chão, de frente para a metade aberta da porta de correr do cômodo
      var feito = null;
      A.vaos.forEach(function (v) {
        if (feito || v.tipo !== 'correr' || (v.ladoP !== reg && v.ladoN !== reg)) return;
        var sn = v.ladoP === reg ? 1 : -1, d = sn > 0 ? v.d1 : v.d0, n = [v.nx * sn, v.ny * sn], c = soma(v.a, [v.tx, v.ty], (v.q0 + v.q1) / 2, n, Math.abs(d) + 0.12 + L.prof / 2), p = solto(i, c, n, L.larg, L.prof);
        if (!cabe(i, p.poli, reg, { semFolga: true, sobre: true })) return;
        casa.itens.push({ k: 'tapete', a: i, r: reg.id, x: +p.cx.toFixed(3), y: +p.cy.toFixed(3), g: +graus(n[0], n[1]).toFixed(1), w: p.larg, d: p.prof }); feito = p;
      });
      return feito;
    },
    lampada_fio: function (A, i, reg, L) {                              // lâmpada pendurada no fio (foto da sala de cima): toma o lugar do plafon do cômodo; quem desenha é luminarias()
      var l = null, b = postos[L.sobre], c;
      casa.lampadas.forEach(function (q) { if (!l && q.andar === i && q.tipo === 'plafon' && !q.spot && q.reg === reg.id) l = q; });
      if (!l) return null;
      if (b) { c = soma([b.cx, b.cy], [b.nx, b.ny], b.prof / 2 + 0.3); if (A.regiaoEm(c[0], c[1]) === reg) { l.x = c[0]; l.y = c[1]; } }
      l.fio = true; l.zTeto = l.z + 0.13; l.z = l.zTeto - 0.5; return {};
    },
    espelho_moldura: function (A, i, reg, L) {                          // espelho de parede com moldura branca larga (fotos do corredor de cima)
      var f = paredeDe(A, reg, L.parede[0], L.parede[1]), ref, s0, zb = i * ALT.andar, m, z0 = 0.95, z1 = 1.85, mo = 0.07; if (!f) return null;
      ref = (f.a[0] - f.b[0]) * DIR[L.ponta][0] + (f.a[1] - f.b[1]) * DIR[L.ponta][1] >= 0 ? 0 : 1; s0 = ref ? f.comp - L.dist - L.larg : L.dist;
      if (s0 < 0.02 || s0 + L.larg > f.comp - 0.02 || !vaoLivre(f, s0 - 0.05, s0 + L.larg + 0.05, 0.8, 2.0)) return null;
      m = O.de('laca').em(f.a[0], f.a[1], zb, graus(f.tx, f.ty));
      m.bloco(s0, -0.03, z0, s0 + mo, 0, z1, 0.004, 1); m.bloco(s0 + L.larg - mo, -0.03, z0, s0 + L.larg, 0, z1, 0.004, 1); m.bloco(s0 + mo, -0.03, z0, s0 + L.larg - mo, 0, z0 + mo, 0.004, 1); m.bloco(s0 + mo, -0.03, z1 - mo, s0 + L.larg - mo, 0, z1, 0.004, 1); m.em();
      m = O.de('espelho').em(f.a[0], f.a[1], zb, graus(f.tx, f.ty)); m.quad([s0 + mo, -0.012, z0 + mo], [s0 + L.larg - mo, -0.012, z0 + mo], [s0 + L.larg - mo, -0.012, z1 - mo], [s0 + mo, -0.012, z1 - mo], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); m.em();
      var qa = ref ? s0 + L.larg + 0.05 : s0 - 0.25, qb = qa + 0.2;       // quadro de luz cinza (foto do corredor): ao lado do espelho, do lado da ponta de onde a regra mede
      if (qa > 0.03 && qb < f.comp - 0.03 && vaoLivre(f, qa - 0.03, qb + 0.03, 1.4, 1.85)) { m = O.de('alu').em(f.a[0], f.a[1], zb, graus(f.tx, f.ty)); m.bloco(qa, -0.024, 1.45, qb, 0, 1.8, 0.006, 1); m.caixa(qa + 0.02, -0.027, 1.47, qb - 0.02, -0.024, 1.78, 1, 4 | 1 | 2 | 16 | 32); m.em(); }
      var c = soma(f.a, [f.tx, f.ty], s0 + L.larg / 2, [f.nx, f.ny], 0.012);
      casa.espelhos.push({ x: c[0], y: c[1], z: zb + (z0 + z1) / 2, nx: f.nx, ny: f.ny, larg: L.larg - 2 * mo, alt: z1 - z0 - 2 * mo, andar: i });
      return {};
    },
    peca: function (A, i, reg, L) {                                     // móvel de chão do catálogo encostado numa parede
      var pc = PECAS[L.peca], ops = [L].concat(L.ou || []), k, o, p;       // `ou`: outras paredes para tentar, na ordem, se na primeira não couber (coluna nova, parede mais curta)
      for (k = 0; k < ops.length; k++) {
        o = ops[k]; p = naParede(A, i, reg, { parede: o.parede, ponta: o.ponta, dist: o.dist, desliza: o.desliza, larg: L.larg, prof: L.prof }, { alto: pc.alto || null, semFolga: !!L.semFolga });
        if (p) return item(i, reg, L.peca, p, [p.nx, p.ny], extras(L));
      }
      return null;
    },
    na_parede: function (A, i, reg, L) {
      var pc = PECAS[L.peca], f = L.paredeDe ? (postos[L.paredeDe] && postos[L.paredeDe].face) || null : faceDe(A, reg, L.parede), w = L.larg || pc.tam[0], al = postos[L.frenteDe], s, ref, ex = extras(L), it; if (!f || (L.frenteDe && !al)) return null;   // paredeDe: a mesma parede em que outro móvel encostou
      if (al) s = (al.cx - f.a[0]) * f.tx + (al.cy - f.a[1]) * f.ty;
      else if (L.ponta === 'centro' || !DIR[L.ponta]) s = f.comp / 2;
      else { ref = (f.a[0] - f.b[0]) * DIR[L.ponta][0] + (f.a[1] - f.b[1]) * DIR[L.ponta][1] >= 0 ? 0 : 1; s = ref ? f.comp - (L.dist || 0) - w / 2 : (L.dist || 0) + w / 2; }
      s = clamp(s, w / 2 + 0.02, f.comp - w / 2 - 0.02); if (L.larg) ex.w = L.larg; if (L.alt) ex.h = L.alt;   // as mesmas folgas de quem pendura à mão (porNaParede): reabrir não muda nada de lugar
      it = naFace(i, reg, f, s, L.z === undefined ? pc.parede - pc.alt / 2 : L.z, L.peca, ex);
      return it ? { cx: it.x, cy: it.y, nx: f.nx, ny: f.ny, prof: it.d, it: it } : null;
    },
    em_cima: function (A, i, reg, L) {                                  // peça pequena em cima do tampo de outra (fração u ao longo da largura, v das costas para a frente)
      var b = postos[L.sobre], sup = b && b.it, ps = sup && PECAS[sup.k], pc = PECAS[L.peca], t = ps && ps.tops && ps.tops[0], g, f, l, it, ex = extras(L), q; if (!sup || !t || pc.alt > t[5]) return null;
      g = sup.g * Math.PI / 180; f = [Math.cos(g), Math.sin(g)]; l = [f[1], -f[0]];
      it = { k: L.peca, a: i, r: reg.id, x: +(sup.x + l[0] * (L.u - 0.5) * sup.w + f[0] * (L.v - 0.5) * sup.d).toFixed(3), y: +(sup.y + l[1] * (L.u - 0.5) * sup.w + f[1] * (L.v - 0.5) * sup.d).toFixed(3), g: sup.g, w: pc.tam[0], d: pc.tam[1], z: +((sup.z || 0) + t[4]).toFixed(3), sobre: sup };
      for (q in ex) it[q] = ex[q];
      casa.itens.push(it); return { cx: it.x, cy: it.y, nx: f[0], ny: f[1], prof: it.d, it: it };
    },
    cama_lado: function (A, i, reg, L) {                                 // cama com o lado comprido encostado na parede; `cabeca` diz para que ponta fica a cabeceira
      var pc = PECAS[L.peca], f = faceDe(A, reg, L.parede), W = pc.tam[0], D = pc.tam[1], ref, s0, fr, p; if (!f || f.comp < D + (L.dist || 0)) return null;
      ref = (f.a[0] - f.b[0]) * DIR[L.ponta][0] + (f.a[1] - f.b[1]) * DIR[L.ponta][1] >= 0 ? 0 : 1; s0 = ref ? f.comp - (L.dist || 0) - D : (L.dist || 0);
      fr = [-DIR[L.cabeca][0], -DIR[L.cabeca][1]];                       // a frente da cama (os pés) aponta para longe da cabeceira
      p = solto(i, soma(f.a, [f.tx, f.ty], s0 + D / 2, [f.nx, f.ny], W / 2 + 0.012), fr, W, D);
      return cabe(i, p.poli, reg) ? item(i, reg, L.peca, p, fr, extras(L)) : null;
    },
    cadeira_de: function (A, i, reg, L) {                                // cadeira na frente de uma mesa, virada para ela
      var b = postos[L.mesa], pc = PECAS[L.peca], p, k; if (!b) return null;
      for (k = 0; k < 20; k++) {                                        // bem em frente; se esbarrar noutro móvel, um pouco para um lado ou para o outro
        p = solto(i, soma([b.cx, b.cy], [b.nx, b.ny], b.prof / 2 + 0.06 + (k % 4) * 0.04 + pc.tam[1] / 2, [-b.ny, b.nx], (Math.floor(k / 4) % 2 ? -1 : 1) * Math.ceil(Math.floor(k / 4) / 2) * 0.06), [-b.nx, -b.ny], pc.tam[0], pc.tam[1]);
        if (cabe(i, p.poli, reg, { semFolga: true })) return item(i, reg, L.peca, p, [-b.nx, -b.ny], extras(L));
      }
      return null;
    },
    tapete_ao_lado: function (A, i, reg, L) {                            // tapete no chão, ao lado comprido de um móvel (o lado livre)
      var b = postos[L.de], it = b && b.it, g, f, l, sg, c, p, ex = extras(L), q; if (!it) return null;
      g = it.g * Math.PI / 180; f = [Math.cos(g), Math.sin(g)]; l = [f[1], -f[0]];
      for (sg = -1; sg <= 1; sg += 2) { c = soma([it.x, it.y], l, sg * (it.w / 2 + 0.06 + L.prof / 2)); p = solto(i, c, [l[0] * sg, l[1] * sg], L.larg, L.prof);
        if (cabe(i, p.poli, reg, { semFolga: true, sobre: true })) { q = { k: 'tapete', a: i, r: reg.id, x: +p.cx.toFixed(3), y: +p.cy.toFixed(3), g: +graus(l[0] * sg, l[1] * sg).toFixed(1), w: p.larg, d: p.prof }; for (g in ex) q[g] = ex[g]; casa.itens.push(q); return p; } }
      return null;
    },
    luz_led: function (A, i, reg, L) {                                   // fonte de luz azul junto da parede das prateleiras de LED (uma só, dentro do limite de fontes)
      var b = postos[L.de], Lp = casa.lampadas, c; if (!b || Lp.length >= N_LAMP - 1) return null;
      c = soma([b.cx, b.cy], [b.nx, b.ny], -b.prof / 2 + (L.dist || 0.5));   // afastada da parede: de perto demais a parede estoura para o branco em vez de ficar azul
      Lp.push({ x: c[0], y: c[1], z: i * ALT.andar + L.z, cor: COR_LED.azul, pot: L.pot, pot0: L.pot, alc: 3.8, andar: i, reg: reg.id, tipo: 'plafon', sempre: false, semPeca: true, deLed: true, k: Lp.length });
      return {};
    },
    plafon_led: function (A, i, reg) { var l = null; casa.lampadas.forEach(function (q) { if (!l && q.andar === i && q.tipo === 'plafon' && !q.spot && q.reg === reg.id) l = q; }); if (!l) return null; l.led = true; return {}; },
    quadros_escada: function (A, i, reg, L) {                            // base 3: conjuntos de molduras brancas na parede de trás da escada, por cima dos degraus
      var e = casa.esc, lc, pr, LET; if (!e || i !== 0 || reg !== e.cm || !e.sob || !e.sob.lance.length) return null;
      LET = { A: [[[0, 0], [0.5, 1], [1, 0]], [[0.22, 0.4], [0.78, 0.4]]], M: [[[0, 0], [0, 1], [0.5, 0.45], [1, 1], [1, 0]]], I: [[[0.5, 0], [0.5, 1]]], G: [[[1, 0.8], [0.75, 1], [0.25, 1], [0, 0.75], [0, 0.25], [0.25, 0], [0.75, 0], [1, 0.25], [1, 0.5], [0.55, 0.5]]],
        O: [[[0.25, 0], [0, 0.25], [0, 0.75], [0.25, 1], [0.75, 1], [1, 0.75], [1, 0.25], [0.75, 0], [0.25, 0]]], S: [[[1, 0.8], [0.75, 1], [0.25, 1], [0, 0.8], [0, 0.6], [1, 0.4], [1, 0.2], [0.75, 0], [0.25, 0], [0, 0.2]]], F: [[[0, 0], [0, 1], [1, 1]], [[0, 0.55], [0.7, 0.55]]], L: [[[0, 1], [0, 0], [1, 0]]] };
      var og = e.P(0, e.W2), ang = graus(e.d2[0], e.d2[1]), bg, fl;        // x local = ao longo do lance (para oeste = direita de quem olha da sala); y local negativo = para fora da parede, para o lado da sala
      lc = O.de('laca').em(og[0], og[1], 0, ang); pr = O.de('preto').em(og[0], og[1], 0, ang); bg = O.de('tecBege').em(og[0], og[1], 0, ang); fl = O.de('mostarda').em(og[0], og[1], 0, ang);
      [-0.42, 0.3, 0.98].forEach(function (cx, n) {                     // um conjunto sobre o leque e dois sobre o lance
        var w = 0.52, z0 = 1.98, pal = String((L.palavras || [])[n] || ''), lw = Math.min(0.06, (w - 0.08) / Math.max(1, pal.length)), x0 = cx - pal.length * lw / 2, c, q;
        lc.bloco(cx - w / 2, -0.016, z0 + 0.335, cx + w / 2, -0.004, z0 + 0.435, 0.003, 1);                            // plaquinha da palavra, entre as duas fileiras
        for (c = 0; c < pal.length; c++) (LET[pal[c]] || []).forEach(function (tr) { for (q = 0; q + 1 < tr.length; q++) pr.tuboLoc([x0 + (c + 0.14 + tr[q][0] * 0.72) * lw, -0.018, z0 + 0.352 + tr[q][1] * 0.066], [x0 + (c + 0.14 + tr[q + 1][0] * 0.72) * lw, -0.018, z0 + 0.352 + tr[q + 1][1] * 0.066], 0.0032, 4); });
        [0, 1].forEach(function (lin) { [0, 1, 2].forEach(function (col) {                                              // seis molduras: flores ou figuras sem rosto
          var fx = cx - w / 2 + col * (w / 3) + 0.008, fz = z0 + lin * 0.455, fw = w / 3 - 0.016, fh = 0.2;
          lc.bloco(fx, -0.018, fz, fx + fw, -0.004, fz + fh, 0.003, 1); bg.caixa(fx + 0.018, -0.0195, fz + 0.018, fx + fw - 0.018, -0.018, fz + fh - 0.018, 1, 4);
          if ((lin + col + n) % 2) { discoFrente(pr, fx + fw / 2, -0.0215, fz + fh * 0.66, 0.022, 10); pr.caixa(fx + fw / 2 - 0.034, -0.0205, fz + 0.03, fx + fw / 2 + 0.034, -0.0195, fz + fh * 0.5, 1, 4); }
          else for (q = 0; q < 5; q++) discoFrente(fl, fx + fw / 2 + Math.cos(q * 1.257) * 0.026, -0.0215, fz + fh * 0.5 + Math.sin(q * 1.257) * 0.026, 0.016, 8);
        }); });
      });
      lc.em(); pr.em(); bg.em(); fl.em(); return {};
    },
    conjunto_fibra: function (A, i, reg) { return conjuntoFibra(A, i, reg); },
    refletor: function (A, i) {                                         // refletor na parede do terraço, ao lado da arandela (foto)
      var l = null, m; casa.lampadas.forEach(function (q) { if (!l && q.andar === i && q.tipo === 'arandela') l = q; });
      if (!l) return null;
      m = O.de('ferro').em(l.fx, l.fy, 0, graus(l.tx, l.ty) + (l.nx * -l.ty + l.ny * l.tx >= 0 ? 0 : 180));
      m.caixa(0.5, 0, l.z + 0.33, 0.52, 0.16, l.z + 0.35, 1); m.bloco(0.4, 0.1, l.z + 0.2, 0.62, 0.2, l.z + 0.36, 0.01, 1); m.em();
      m = O.de('luzFora').em(l.fx, l.fy, 0, graus(l.tx, l.ty) + (l.nx * -l.ty + l.ny * l.tx >= 0 ? 0 : 180)); m.caixa(0.415, 0.2, l.z + 0.215, 0.605, 0.203, l.z + 0.345, 1, 8); m.em();
      return {};
    },
    tijolos_vidro: function (A, i) {                                    // fiada de tijolos de vidro em cima da parede alta do fim do terraço (foto)
      var feito = null;
      casa.paredoes.forEach(function (w) {
        if (w.andar !== i || w.coberta) return;
        var a = w.pts[0], b = w.pts[w.pts.length - 1], l = hyp(b[0] - a[0], b[1] - a[1]), n = Math.floor((l - 0.3) / 0.2), m, k; if (n < 2) return;
        m = O.de('vidroBloco').em(a[0], a[1], w.topo + 0.04, graus(b[0] - a[0], b[1] - a[1]));
        for (k = 0; k < n; k++) m.bloco(0.1 + k * 0.2, -0.045, 0, 0.1 + k * 0.2 + 0.192, 0.045, 0.19, 0.008, 1);
        m.em(); feito = {};
      });
      return feito;
    }
  };

  /* conjunto de fibra da varanda: na ponta fechada (trecho curto entre dois lados compridos), sofá de costas para o fundo,
     mesinha na frente, poltronas onde couber sem fechar a porta; vaso no canto e lanternas na parede do fundo, se houver parede */
  function conjuntoFibra(A, i, reg) {
    var pts = reg.pts, n = pts.length, k, a, b, l, la, lb, best = null, sgn = sinalArea(pts) >= 0 ? 1 : -1, zb = i * ALT.andar;
    for (k = 0; k < n; k++) {
      a = pts[k]; b = pts[(k + 1) % n]; l = hyp(b[0] - a[0], b[1] - a[1]);
      la = hyp(a[0] - pts[(k + n - 1) % n][0], a[1] - pts[(k + n - 1) % n][1]); lb = hyp(pts[(k + 2) % n][0] - b[0], pts[(k + 2) % n][1] - b[1]);
      if (l >= 0.95 && l <= 2.4 && la > l * 1.8 && lb > l * 1.8 && (!best || l < best.l)) best = { a: a, b: b, l: l };
    }
    if (!best) return null;
    var u = [(best.b[0] - best.a[0]) / best.l, (best.b[1] - best.a[1]) / best.l], w = [-sgn * u[1], sgn * u[0]], mid = soma(best.a, u, best.l / 2), fundo = null, ladoPredio = 0;
    casa.paredoes.forEach(function (q) { if (q.andar === i && q.coberta && distSeg(mid[0], mid[1], q.pts[0][0], q.pts[0][1], q.pts[1][0], q.pts[1][1]) < 0.2) fundo = q; });
    [-1, 1].forEach(function (s) { var p = soma(mid, u, s * (best.l / 2 + 0.1), w, 0.6); if (A.solido(p[0], p[1])) ladoPredio = s; });
    var livreW = best.l - 0.1 - (fundo ? 0 : 0.04), vaso = livreW >= 1.42 && ladoPredio !== 0, ws = clamp(livreW - (vaso ? 0.36 : 0) - 0.04, 0, 1.25), cs = -ladoPredio * (vaso ? 0.17 : 0), d0 = fundo ? 0.085 : 0.08, p, r, wn = [-w[0], -w[1]];
    if (ws < 0.98) return null;
    p = solto(i, soma(mid, u, cs, w, d0 + 0.34), w, ws, 0.68);
    if (!cabe(i, p.poli, reg)) return null;
    r = item(i, reg, 'sofa_fibra', p, w);
    p = solto(i, soma(mid, u, cs, w, d0 + 0.68 + 0.24 + 0.18), w, 0.52, 0.36);
    if (cabe(i, p.poli, reg)) item(i, reg, 'mesa_fibra', p, w);
    var postas = 0, dd, s;
    for (dd = d0 + 0.68 + 0.24 + 0.36 + 0.2 + 0.31; dd < 5.2 && postas < 2; dd += 0.1) {                         // poltronas viradas para o sofá
      s = ladoPredio ? -ladoPredio * (livreW / 2 - 0.34) : (postas ? 1 : -1) * (livreW / 2 - 0.34);
      p = solto(i, soma(mid, u, s, w, dd), wn, 0.62, 0.62);
      if (cabe(i, p.poli, reg)) { item(i, reg, 'poltrona_fibra', p, wn); postas++; dd += 0.72; }
    }
    if (vaso) { p = solto(i, soma(mid, u, ladoPredio * (best.l / 2 - 0.2), w, d0 + 0.17), w, 0.3, 0.3); if (cabe(i, p.poli, reg)) item(i, reg, 'vaso_planta', p, w); }
    else for (dd = 1.0; dd < 4.5; dd += 0.15) {                         // sem largura para o vaso ao lado do sofá: no primeiro canto livre junto da parede
      p = solto(i, soma(mid, u, (ladoPredio || 1) * (best.l / 2 - 0.22), w, dd), w, 0.3, 0.3);
      if (cabe(i, p.poli, reg)) { item(i, reg, 'vaso_planta', p, w); break; }
    }
    if (fundo) [-0.3, 0.3].forEach(function (du) {                       // duas arandelas tipo lanterna na parede do fundo
      var c = soma(mid, u, cs + du, w, 0.075), f = O.de('ferro'), g = O.de('luzFora');
      f.em(c[0], c[1], zb + 1.72, graus(u[0], u[1])); g.em(c[0], c[1], zb + 1.72, graus(u[0], u[1]));
      f.caixa(-0.055, 0, 0.2, 0.055, 0.1 * sgn, 0.225, 1); f.caixa(-0.055, 0, -0.01, 0.055, 0.1 * sgn, 0.012, 1); f.peca(new T3.ConeGeometry(0.075, 0.07, 4), c[0] + w[0] * 0.05, c[1] + w[1] * 0.05, zb + 1.72 + 0.26, graus(u[0], u[1]) + 45);
      [[-0.05, 0.005], [0.05, 0.005], [-0.05, 0.095], [0.05, 0.095]].forEach(function (q) { f.caixa(q[0] - 0.006, Math.min(q[1] * sgn - 0.006, q[1] * sgn + 0.006), 0, q[0] + 0.006, Math.max(q[1] * sgn - 0.006, q[1] * sgn + 0.006), 0.2, 1); });
      g.caixa(-0.04, Math.min(0.015 * sgn, 0.085 * sgn), 0.02, 0.04, Math.max(0.015 * sgn, 0.085 * sgn), 0.19, 1);
      f.em(); g.em();
    });
    return r;
  }

  /* para a etapa 2 (móveis que a pessoa arruma): o que já é fixo de obra, e a faixa livre no pé e no topo da escada */
  casa.nFixos = casa.blocos.map(function (b) { return b.length; });
  if (casa.esc) { var eE = casa.esc; casa.pePeca = [eE.pt.gA, eE.pt.eB, soma(eE.pt.eB, eE.d1, -0.45), soma(eE.pt.gA, eE.d1, -0.45)]; casa.topoPeca = [eE.pt.topo0, eE.pt.exT, soma(eE.pt.exT, eE.d2, 0.6), soma(eE.pt.topo0, eE.d2, 0.6)]; }
  /* ---------- percorre a tabela ---------- */
  an.forEach(function (A, i) {
    A.regioes.forEach(function (reg) {
      (MOBILIA[reg.id] || []).forEach(function (L) {
        var p = null;
        try { p = FAZ[L.item] ? FAZ[L.item](A, i, reg, L) : null; } catch (e) { p = null; if (window.console) console.warn('[tresd] móvel ' + L.item + ' de ' + reg.id + ' não pôde ser montado:', e); }
        if (p && L.id) postos[L.id] = p;
        casa.mobilia.push({ regiao: reg.id, item: L.item, id: L.id || null, posto: !!p, x: p && p.cx !== undefined ? +p.cx.toFixed(2) : null, y: p && p.cy !== undefined ? +p.cy.toFixed(2) : null });
      });
    });
  });
  /* o pé da escada não pode cair em cima de um móvel: o começo do caminho de subir e descer sozinho desvia para o lado livre */
  (function () {
    var e = casa.esc, k, q;
    function livre(q) {
      var j, b; for (j = 0; j < casa.blocos[0].length; j++) { b = casa.blocos[0][j]; if (q[0] > b.x0 - 0.3 && q[0] < b.x1 + 0.3 && q[1] > b.y0 - 0.3 && q[1] < b.y1 + 0.3) return false; }
      return !!an[0].regiaoEm(q[0], q[1]) && !an[0].solido(q[0], q[1]);
    }
    if (!e || livre(e.baixo)) return;
    for (k = 1; k <= 16; k++) { q = e.P((e.g1 + e.W1) / 2 - k * 0.06, -e.len1 - 0.7); if (livre(q)) { e.baixo = q; e.caminho[0] = q; return; } }
  })();
}

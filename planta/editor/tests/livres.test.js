// Parede livre (medida útil para encostar móvel): Planta.modelo.livres, com a planta de verdade.  node tests/livres.test.js
// Os números esperados foram conferidos À MÃO pelo js/dados.js (coordenadas dos cômodos e das aberturas); a conta de
// cada caso está no comentário ao lado. Se o dados.js mudar, refaça a conta antes de mexer no número.
const path = require('path'); const ED = path.resolve(__dirname, '..');
global.window = global; require(ED + '/js/dados.js'); require(ED + '/js/modelo.js');
const M = Planta.modelo, assert = require('assert'); let n = 0, conf = 0;
function ok(nome, fn) { try { fn(); n++; } catch (e) { console.log('FALHOU', nome, '\n  ', String(e.message).split('\n').slice(0, 14).join('\n   ')); process.exitCode = 1; } }
const novo = () => M.novoEstado(Planta.BASE), J = (x) => JSON.stringify(x);
const igual = (a, b, m) => { conf++; if (a && b && Array.isArray(a.escadas) && Array.isArray(b.trechos) && !('escadas' in b)) b = Object.assign({}, b, { escadas: [] }); assert.deepStrictEqual(a, b, m); };   // `escadas` vazio quando o caso não cita escada
const sim = (c, m) => { conf++; assert.ok(c, m); };
const e0 = novo();
const liv = (a, r, i, e) => M.livres(e || e0, a, r, i);
const T = (de, ate) => ({ de, ate, tam: Math.round((ate - de) * 1000) / 1000 });
const V = (id, tipo, nome, de, ate) => Object.assign({ id, tipo, nome }, T(de, ate));
const F = (id, nome, de, ate) => Object.assign({ id, nome }, T(de, ate));
const E = (id, de, ate) => Object.assign({ id }, T(de, ate));
const pontas = (a, r, i) => { const l = M.lados(M.regiao(M.andar(e0, a), r))[i]; return [l.a, l.b]; };

ok('parede leste da suíte: a porta do banho (0,67 m) fica no fim e sobram 2,51 m', () => {
  // suíte lado 3 = (5,82; 6,13) → (5,82; 2,95): 3,18 m, do norte para o sul. p_banho_suite vai de y = 2,95 a 3,62 no eixo
  // x = 5,87 (5 cm para fora da face): ao longo do lado, de 6,13 − 3,62 = 2,51 até 6,13 − 2,95 = 3,18.
  igual(pontas('a1', 'suite', 3), [[5.82, 6.13], [5.82, 2.95]]);
  igual(liv('a1', 'suite', 3), { total: 3.18, livre: 2.51, maior: 2.51, trechos: [T(0, 2.51)],
    vaos: [V('p_banho_suite', 'porta', 'banho suíte', 2.51, 3.18)], folhas: [] });
});
ok('parede norte do quarto Letícia: a folha da porta do quarto (0,80 m) abre encostada nela e sobram 2,31 m', () => {
  // quarto2 lado 1 = (3,88; 2,85) → (6,99; 2,85): 3,11 m. p_quarto2 fica na parede oeste (x = 3,83, y de 2,05 a 2,85),
  // dobradiça na ponta b = (3,83; 2,85), lado +1: aberta, a folha vai para x + 0,80 ao longo de y = 2,85, que é esta
  // parede. Toma 0,80 m a partir do canto: livre = 3,11 − 0,80 = 2,31.
  igual(pontas('a1', 'quarto2', 1), [[3.88, 2.85], [6.99, 2.85]]);
  igual(liv('a1', 'quarto2', 1), { total: 3.11, livre: 2.31, maior: 2.31, trechos: [T(0.8, 3.11)],
    vaos: [], folhas: [F('p_quarto2', 'quarto Letícia', 0, 0.8)] });
  // na parede oeste do mesmo quarto a porta é abertura: y de 2,05 a 2,85 = de 1,82 a 2,62 a partir de (3,88; 0,23)
  igual(liv('a1', 'quarto2', 0), { total: 2.62, livre: 1.82, maior: 1.82, trechos: [T(0, 1.82)],
    vaos: [V('p_quarto2', 'porta', 'quarto Letícia', 1.82, 2.62)], folhas: [] });
});
ok('parede oeste da sala: porta de entrada + porta da cozinha; sobram 10 cm entre elas e 2,13 m depois', () => {
  // sala lado 0 = (−0,52; −0,25) → (−0,52; 3,81): 4,06 m. Entrada: y de −0,25 a 0,68 = 0 a 0,93. Cozinha: y de 0,78 a
  // 1,68 = 1,03 a 1,93. Livres: 0,93–1,03 (10 cm) e 1,93–4,06 (2,13 m).
  igual(pontas('a1', 'sala', 0), [[-0.52, -0.25], [-0.52, 3.81]]);
  igual(liv('a1', 'sala', 0), { total: 4.06, livre: 2.23, maior: 2.13, trechos: [T(0.93, 1.03), T(1.93, 4.06)],
    vaos: [V('p_entrada', 'porta', 'entrada', 0, 0.93), V('p_cozinha', 'porta', 'cozinha', 1.03, 1.93)], folhas: [] });
});
ok('parede leste da sala: o vão da circulação (0,65 m, sem porta) tira parede como uma porta, e a escada tira quase todo o resto', () => {
  // sala lado 6 = (3,0; 6,31) → (3,0; 1,03): 5,28 m, do norte para o sul. v_circulacao: y de 2,20 a 2,85 no eixo x = 3,05:
  // de 6,31 − 2,85 = 3,46 até 6,31 − 2,20 = 4,11. A escada encosta nessa parede (caixas a 3 cm dela): 1º lance, y de
  // 1,42 a 2,02, e leque, y de 1,03 a 1,42 = de 6,31 − 2,02 = 4,29 até 5,28. Livre: os 3,46 m antes do vão e o toco de
  // 18 cm entre o vão e o 1º degrau (planta oficial: a parede passa 16 cm do 1º degrau).
  igual(pontas('a1', 'sala', 6), [[3, 6.31], [3, 1.03]]);
  igual(liv('a1', 'sala', 6), { total: 5.28, livre: 3.64, maior: 3.46, trechos: [T(0, 3.46), T(4.11, 4.29)],
    vaos: [V('v_circulacao', 'vao', 'sala → circulação', 3.46, 4.11)], folhas: [], escadas: [E('escada', 4.29, 5.28)] });
});
ok('a escada encostada tira parede: a parede dos banheiros na sala some inteira; a de trás do vão no 2º andar perde 88 cm', () => {
  // sala lado 7 = (3,0; 1,03) → (0,45; 1,03): 2,55 m. Leque (x 2,23..2,97) e 2º lance (x 0,46..2,23) encostam nela:
  // de 3,0 − 2,97 = 0,03 até 3,0 − 0,46 = 2,54. Sobram 3 cm e 1 cm: não contam.
  igual(pontas('a1', 'sala', 7), [[3, 1.03], [0.45, 1.03]]);
  igual(liv('a1', 'sala', 7), { total: 2.55, livre: 0, maior: 0, trechos: [], vaos: [], folhas: [], escadas: [E('escada', 0.03, 2.54)] });
  // sala do 2º andar lado 2 = (3,0; 4,62) → (3,0; −0,25): 4,87 m. Porta de correr: y de 1,44 a 2,94 = 1,68 a 3,18. O vão
  // da escada (leque, x até 2,97) encosta de y = 0,54 a 1,42 = 3,20 a 4,08. Livres: 1,68 m, e 4,87 − 4,08 = 0,79 m (o
  // corredor atrás da escada); os 2 cm entre a porta e o vão não contam.
  igual(liv('a2', 'sala_sup', 2), { total: 4.87, livre: 2.47, maior: 1.68, trechos: [T(0, 1.68), T(4.08, 4.87)],
    vaos: [V('c_sala_sup', 'correr', 'sala → terraço', 1.68, 3.18)], folhas: [], escadas: [E('escada_sup', 3.2, 4.08)] });
  // a caixa do 2º lance fica do lado de FORA da parede norte dos banheiros: não tira nada deles
  igual(liv('a1', 'lavabo', 1).escadas, []); igual(liv('a1', 'banho_social', 1).escadas, []);
});
ok('parede oeste do quarto de cima e outros lados sem nada: livre = total, um trecho só', () => {
  // quarto_sup lado 2 = (−3,57; 1,66) → (−3,57; 4,62): 2,96 m; nenhuma abertura em x ≈ −3,62 e nenhuma porta abre ali
  igual(pontas('a2', 'quarto_sup', 2), [[-3.57, 1.66], [-3.57, 4.62]]);
  igual(liv('a2', 'quarto_sup', 2), { total: 2.96, livre: 2.96, maior: 2.96, trechos: [T(0, 2.96)], vaos: [], folhas: [] });
  // sala lado 2 = (0,66; 3,81) → (0,66; 6,93): 3,12 m, parede cega para o quarto de serviço
  igual(liv('a1', 'sala', 2), { total: 3.12, livre: 3.12, maior: 3.12, trechos: [T(0, 3.12)], vaos: [], folhas: [] });
  // parede sul do quarto Letícia: (6,99; 0,23) → (3,88; 0,23), 3,11 m
  igual(liv('a1', 'quarto2', 3), { total: 3.11, livre: 3.11, maior: 3.11, trechos: [T(0, 3.11)], vaos: [], folhas: [] });
});
ok('lado só com janela: a janela aparece em vaos, mas a parede continua toda livre', () => {
  // sala de cima lado 1 = (−0,73; 4,62) → (3,0; 4,62): 3,73 m. j_sala_sup: x de −0,40 a 0,10 = 0,33 a 0,83.
  igual(liv('a2', 'sala_sup', 1), { total: 3.73, livre: 3.73, maior: 3.73, trechos: [T(0, 3.73)],
    vaos: [V('j_sala_sup', 'janela', 'janelinha alta da sala', 0.33, 0.83)], folhas: [] });
  // quarto de serviço lado 3 = (−1,14; 6,93) → (0,56; 6,93): 1,70 m. Janelas: x de −1,12 a −0,18 (0,02 a 0,96) e de
  // −0,07 a 0,44 (1,07 a 1,58).
  igual(liv('a1', 'quarto_servico', 3), { total: 1.7, livre: 1.7, maior: 1.7, trechos: [T(0, 1.7)],
    vaos: [V('j_quarto_servico', 'janela', 'janela quarto de serviço', 0.02, 0.96), V('j_quarto_servico2', 'janela', 'janelinha quarto de serviço', 1.07, 1.58)], folhas: [] });
});
ok('porta de correr + janela na mesma parede: só a porta de correr tira (quarto Letícia, parede leste)', () => {
  // quarto2 lado 2 = (6,99; 2,85) → (6,99; 0,23): 2,62 m. c_quarto2: y de 1,15 a 2,85 = 0 a 1,70 (vai até o canto).
  // j_quarto2: y de 0,44 a 0,91 = 1,94 a 2,41 (não tira). Livre: 1,70–2,62 = 0,92 m.
  igual(liv('a1', 'quarto2', 2), { total: 2.62, livre: 0.92, maior: 0.92, trechos: [T(1.7, 2.62)],
    vaos: [V('c_quarto2', 'correr', 'quarto Letícia → varanda', 0, 1.7), V('j_quarto2', 'janela', 'janelinha quarto Letícia', 1.94, 2.41)], folhas: [] });
});
ok('parede inclinada da suíte (sem abertura nenhuma): livre = total = 1,13 m', () => {
  // suíte lado 2 = (5,02; 6,93) → (5,82; 6,13): a 45°, raiz(0,80² + 0,80²) = 1,1314 (o modelo guarda 1,131)
  igual(pontas('a1', 'suite', 2), [[5.02, 6.93], [5.82, 6.13]]);
  const r = liv('a1', 'suite', 2);
  sim(Math.abs(r.total - Math.hypot(0.8, 0.8)) < 0.001, 'total ' + r.total);
  igual(r, { total: r.total, livre: r.total, maior: r.total, trechos: [T(0, r.total)], vaos: [], folhas: [] });
  igual(M.formatar(r.livre), '1,13 m');
});
ok('parede inclinada do banho da suíte: só a janela do box (não tira parede)', () => {
  // banho_suite lado 1 = (5,92; 6,03) → (6,99; 4,96): a 45°, raiz(1,07² + 1,07²) = 1,513 m; direção (0,7071; −0,7071).
  // j_boxe (6,65; 5,37)–(6,33; 5,69): projeções (0,73 + 0,66)·0,7071 = 0,983 e (0,41 + 0,34)·0,7071 = 0,530.
  igual(pontas('a1', 'banho_suite', 1), [[5.92, 6.03], [6.99, 4.96]]);
  const r = liv('a1', 'banho_suite', 1);
  igual([r.total, r.livre, r.trechos, r.folhas], [1.513, 1.513, [T(0, 1.513)], []]);
  igual(r.vaos.map((v) => [v.id, v.tipo]), [['j_boxe', 'janela']]);
  sim(Math.abs(r.vaos[0].de - 0.53) <= 0.002 && Math.abs(r.vaos[0].ate - 0.983) <= 0.002 && Math.abs(r.vaos[0].tam - 0.453) <= 0.002, J(r.vaos[0]));
});
ok('sobra menor que 5 cm não conta (porta da suíte a 2 cm do canto)', () => {
  // suíte lado 4 = (5,82; 2,95) → (3,10; 2,95): 2,72 m. p_suite: x de 3,12 a 3,78 = de 2,04 a 2,70; sobram 2 cm no canto.
  igual(liv('a1', 'suite', 4), { total: 2.72, livre: 2.04, maior: 2.04, trechos: [T(0, 2.04)],
    vaos: [V('p_suite', 'porta', 'suíte', 2.04, 2.7)], folhas: [] });
  // circulação lado 1 (0,68 m) é quase só essa porta (0,66 m): nada livre
  igual(liv('a1', 'circulacao', 1), { total: 0.68, livre: 0, maior: 0, trechos: [], vaos: [V('p_suite', 'porta', 'suíte', 0.02, 0.68)], folhas: [] });
});
ok('cada folha de porta encosta no lado certo, do cômodo para onde ela abre (convenção dob/lado)', () => {
  // conferido porta a porta pelo dados.js: dobradiça = pts[dob]; parede vertical: a folha vai para x + lado·L; horizontal: y + lado·L
  const esperado = {
    p_entrada: 'a1:sala:9',            // dobradiça (−0,57; −0,25), +x: ao longo de y = −0,25, parede do fundo do hall (0,97 m): toma 0,93
    p_cozinha: 'a1:cozinha:11',        // dobradiça (−0,57; 0,78), −x: ao longo de y = 0,78, parede sul da cozinha
    p_lavabo: 'a1:lavabo:3',           // dobradiça (0,50; −0,25), +x: parede do fundo do lavabo
    p_banho_social: 'a1:banho_social:2',   // dobradiça (3,72; 0,98), −y: ao longo de x = 3,72, a 6 cm da parede leste do banheiro
    p_quarto2: 'a1:quarto2:1',
    p_suite: 'a1:suite:0',             // dobradiça (3,12; 2,90), +y: ao longo de x = 3,12, a 2 cm da parede oeste da suíte
    p_banho_suite: 'a1:banho_suite:3', // dobradiça (5,87; 2,95), +x: parede sul do banho
    p_quarto_sup: 'a2:quarto_sup:4',   // dobradiça (−0,85; 1,31), +y: parede leste do quarto de cima
    p_banho_sup: 'a2:banho_sup:3'      // dobradiça (−1,68; 1,25), −x: parede norte do banheiro de cima
    // p_quarto_servico: dobradiça (−1,32; 5,83), +x: aberta a 90° fica no meio do quarto, longe de qualquer parede -> em lado nenhum
  };
  const achado = {};
  for (const a of e0.andares) for (const reg of M.regioes(a)) for (const l of M.lados(reg)) {
    for (const f of liv(a.id, reg.id, l.i).folhas) { sim(!achado[f.id], f.id + ' em dois lados'); achado[f.id] = M.chave(a.id, reg.id, l.i); }
  }
  igual(achado, esperado);
  // tamanhos e posição: a folha toma, a partir do canto da dobradiça, um trecho do tamanho da porta
  igual(liv('a1', 'suite', 0), { total: 3.98, livre: 3.32, maior: 3.32, trechos: [T(0.66, 3.98)], vaos: [], folhas: [F('p_suite', 'suíte', 0, 0.66)] });
  igual(liv('a1', 'banho_suite', 3), { total: 1.07, livre: 0.4, maior: 0.4, trechos: [T(0, 0.4)], vaos: [], folhas: [F('p_banho_suite', 'banho suíte', 0.4, 1.07)] });
  igual(liv('a1', 'cozinha', 11), { total: 1.98, livre: 1.08, maior: 1.08, trechos: [T(0.9, 1.98)], vaos: [], folhas: [F('p_cozinha', 'cozinha', 0, 0.9)] });
  igual(liv('a1', 'banho_social', 2), { total: 1.18, livre: 0.58, maior: 0.58, trechos: [T(0.6, 1.18)], vaos: [], folhas: [F('p_banho_social', 'banheiro', 0, 0.6)] });
  igual(liv('a2', 'quarto_sup', 4), { total: 3.26, livre: 2.49, maior: 2.49, trechos: [T(0, 2.49)], vaos: [], folhas: [F('p_quarto_sup', 'quarto Pai e Mãe', 2.49, 3.26)] });
  igual(liv('a1', 'sala', 9), { total: 0.97, livre: 0, maior: 0, trechos: [], vaos: [], folhas: [F('p_entrada', 'entrada', 0.04, 0.97)] });   // sobram 4 cm: não contam
});
ok('trocar o lado ou a dobradiça da porta muda onde a folha encosta', () => {
  const e = novo(), p = M.andar(e, 'a1').aberturas.find((x) => x.id === 'p_quarto2');
  p.lado = -1;       // agora abre para a circulação: dobradiça (3,83; 2,85), folha para x − 0,80 ao longo de y = 2,85 = parede norte da circulação (0,68 m): toma tudo
  igual(liv('a1', 'quarto2', 1, e).folhas, []);
  igual(liv('a1', 'quarto2', 1, e).trechos, [T(0, 3.11)]);
  igual(liv('a1', 'circulacao', 1, e).folhas, [F('p_quarto2', 'quarto Letícia', 0, 0.68)]);
  p.lado = 1; p.dob = 'a';   // dobradiça em (3,83; 2,05): aberta fica no meio do quarto, longe das paredes -> não encosta em nenhuma
  for (const reg of M.regioes(M.andar(e, 'a1'))) for (const l of M.lados(reg)) igual(liv('a1', reg.id, l.i, e).folhas.filter((f) => f.id === 'p_quarto2'), [], reg.id + ':' + l.i);
  igual(liv('a1', 'quarto2', 0, e).vaos.map((v) => v.id), ['p_quarto2'], 'como abertura ela continua na parede oeste');
});
ok('toda abertura se encaixa em algum lado (nenhuma fica sem parede) e no número certo de cômodos', () => {
  // quantos lados de cômodo/área cada abertura corta: 2 = parede entre dois espaços; 1 = o outro lado não é cômodo do croqui
  const esperado = { p_entrada: 1, p_cozinha: 2, p_lavabo: 2, p_banho_social: 2, p_quarto2: 2, p_suite: 2, p_banho_suite: 2, p_quarto_servico: 2,
    v_circulacao: 2, c_sala: 2, c_suite: 2, c_quarto2: 2, j_sala: 2, j_quarto_servico: 2, j_quarto_servico2: 2, j_area_servico: 1, j_quarto2: 2, j_boxe: 2,
    p_sala_sup: 2, p_quarto_sup: 2, p_banho_sup: 2, c_quarto_sup: 2, c_sala_sup: 2, j_sala_sup: 2 };
  const conta = {}, tipos = {};
  for (const a of e0.andares) {
    a.aberturas.forEach((ab) => { conta[ab.id] = 0; });
    for (const reg of M.regioes(a)) for (const l of M.lados(reg)) for (const v of liv(a.id, reg.id, l.i).vaos) {
      conta[v.id]++; tipos[v.id] = v.tipo;
      const ab = a.aberturas.find((x) => x.id === v.id), larg = Math.hypot(ab.pts[1][0] - ab.pts[0][0], ab.pts[1][1] - ab.pts[0][1]);
      sim(Math.abs(v.tam - larg) <= 0.011, `${v.id} em ${reg.id}:${l.i}: ${v.tam} de ${larg.toFixed(3)} (a abertura cabe inteira no lado, a menos de 1 cm)`);
    }
  }
  igual(conta, esperado);
  for (const a of e0.andares) for (const ab of a.aberturas) igual(tipos[ab.id], ab.tipo === 'porta' ? (ab.vao ? 'vao' : 'porta') : ab.tipo, ab.id);
});
ok('em todos os lados: trechos em ordem, dentro do lado, sem pisar em porta, vão, folha ou escada; livre = soma', () => {
  let lados = 0, comCorte = 0;
  for (const a of e0.andares) for (const reg of M.regioes(a)) for (const l of M.lados(reg)) {
    const r = liv(a.id, reg.id, l.i), onde = M.chave(a.id, reg.id, l.i); lados++;
    igual(r.total, l.comp, onde);
    const cortes = r.vaos.filter((v) => v.tipo !== 'janela').concat(r.folhas, r.escadas);
    if (cortes.length) comCorte++; else igual(r.trechos, [T(0, r.total)], onde + ' sem nada: um trecho com o lado inteiro');
    let fim = 0, soma = 0;
    for (const t of r.trechos) {
      sim(t.de >= fim - 1e-9 && t.ate <= r.total + 1e-9 && t.tam >= 0.05 - 1e-9 && Math.abs(t.ate - t.de - t.tam) < 0.0011, onde + ' trecho ' + J(t));
      for (const c of cortes) sim(t.ate <= c.de + 0.0011 || t.de >= c.ate - 0.0011, onde + ' trecho ' + J(t) + ' pisa em ' + c.id);
      fim = t.ate; soma += t.tam;
    }
    sim(Math.abs(soma - r.livre) < 0.0011 && r.maior === Math.max(0, ...r.trechos.map((t) => t.tam)), onde + ' soma');
    // o que não é livre é corte ou sobra menor que 5 cm (no máximo uma por corte, mais uma)
    const cortado = cortes.reduce((s, c) => s + c.tam, 0);
    sim(r.total - r.livre <= cortado + 0.05 * (cortes.length + 1) + 0.002, onde + ' perdeu mais que os cortes');
  }
  sim(lados === 90 && comCorte >= 35, lados + ' lados, ' + comCorte + ' com corte');
});
ok('sai do desenho: medida anotada não muda a conta; mexer no desenho muda', () => {
  const e = novo(), antes = J(liv('a1', 'suite', 3, e));
  M.definirMedida(e, 'a1:suite:3', { valor: 3.3, confirmada: true, so: true, nota: 'medi com a trena' });
  igual(J(liv('a1', 'suite', 3, e)), antes);
  // a parede sul da suíte desce 20 cm (só ela): a parede leste cresce 20 cm no fim e a porta do banho, de canto, vai junto
  sim(M.moverParede(e, 'a1', 'suite', 4, 0.2, { modo: 'so-parede' }).ok);
  igual(liv('a1', 'suite', 3, e), { total: 3.38, livre: 2.71, maior: 2.71, trechos: [T(0, 2.71)], vaos: [V('p_banho_suite', 'porta', 'banho suíte', 2.71, 3.38)], folhas: [] });
  // coluna de 30 cm na parede norte do quarto Letícia, a 1 m do canto: os lados mudam de número e cada um tem a sua conta
  const c = novo(), x = M.inserirColuna(c, 'a1', 'quarto2', 1, { dist: 1, larg: 0.3, prof: 0.2 });
  sim(x.ok, J(x));
  igual(liv('a1', 'quarto2', 1, c), { total: 1, livre: 0.2, maior: 0.2, trechos: [T(0.8, 1)], vaos: [], folhas: [F('p_quarto2', 'quarto Letícia', 0, 0.8)] });
  igual(liv('a1', 'quarto2', x.face, c), { total: 0.3, livre: 0.3, maior: 0.3, trechos: [T(0, 0.3)], vaos: [], folhas: [] });
});
ok('porta numa parede inclinada tira parede também; pedido que não existe devolve null', () => {
  // cômodo de mentira com um lado a 45° de (2; 0) a (0; 2) (2,828 m) e uma porta de 0,80 m no meio dele, no eixo (T/2 para fora)
  const k = Math.SQRT1_2, T2 = 0.05;
  const base = { versao: 1, T: 0.1, ancora: [0, 0], andares: [{ id: 'a1', nome: 'x', comodos: [{ id: 'tri', nome: 'Tri', piso: 40, pts: [[0, 0], [2, 0], [0, 2]] }], areas: [],
    aberturas: [{ id: 'p', tipo: 'porta', pts: [[1 + 0.4 * k + T2 * k, 1 - 0.4 * k + T2 * k], [1 - 0.4 * k + T2 * k, 1 + 0.4 * k + T2 * k]], dob: 'a', lado: 1, nome: 'inclinada' }],
    guardas: [], escadas: [], moveis: [], rotulos: [] }] };
  const e = M.novoEstado(base), r = M.livres(e, 'a1', 'tri', 1);
  igual([r.total, r.vaos.length, r.folhas.length], [2.828, 1, 0]);
  // meio do lado a 1,414 m: a porta vai de 1,014 a 1,814 (os pontos dela são guardados ao milímetro: tolerância de 2 mm)
  const perto = (v, x) => Math.abs(v - x) <= 0.002;
  igual(r.vaos[0].tipo, 'porta');
  sim(perto(r.vaos[0].de, 1.014) && perto(r.vaos[0].ate, 1.814) && perto(r.vaos[0].tam, 0.8), J(r.vaos[0]));
  sim(r.trechos.length === 2 && r.trechos[0].de === 0 && perto(r.trechos[0].ate, 1.014) && perto(r.trechos[1].de, 1.814) && r.trechos[1].ate === 2.828, J(r.trechos));
  igual([M.livres(e0, 'a9', 'sala', 0), M.livres(e0, 'a1', 'nada', 0), M.livres(e0, 'a1', 'sala', 99), M.livres(e0, 'a1', 'sala', -1)], [null, null, null, null]);
});
console.log(process.exitCode ? 'HOUVE FALHAS' : 'livres: ' + n + ' grupos ok, ' + conf + ' verificações');

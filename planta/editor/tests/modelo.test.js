/* Testes do Planta.modelo — Node puro: `node tests/modelo.test.js`
 * Usa a planta de mentira de tests/mocks-a/base.js e, se js/dados.js existir, roda uma bateria nos dados reais. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const M = require('../js/modelo.js');
const BASE = require('./mocks-a/base.js');

let passou = 0;
const falhas = [];
function grupo(nome) { console.log('\n' + nome); }
function teste(nome, fn) {
  try { fn(); passou++; console.log('  ok   ' + nome); }
  catch (e) { falhas.push(nome); console.log('  FALHOU ' + nome + '\n         ' + String((e && e.message) || e).split('\n').slice(0, 12).join('\n         ')); }
}
const J = (x) => JSON.stringify(x);
const r3 = (v) => { const r = Math.round(v * 1000) / 1000; return r === 0 ? 0 : r; };
function perto(veio, esperado, tol, msg) { assert.ok(Math.abs(veio - esperado) <= (tol === undefined ? 1e-9 : tol), `${msg || 'valor'}: esperado ${esperado}, veio ${veio}`); }
const novo = () => M.novoEstado(BASE);
const lado = (e, a, r, i) => M.lados(M.regiao(M.andar(e, a), r))[i];
const comp = (e, a, r, i) => lado(e, a, r, i).comp;
const item = (e, a, grupoNome, id) => M.andar(e, a)[grupoNome].find((x) => x.id === id);
function areaAssinada(pts) { let s = 0; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; }); return s / 2; }
function listar(a) { const l = []; M.cadaPonto(a, (p, guarda, info) => l.push({ p: [p[0], p[1]], dono: info.item, guarda, info })); return l; }
const ehPoligono = (x) => (x.info.grupo === 'comodos' || x.info.grupo === 'areas') && x.guarda === x.dono;
const ehRigido = (x) => x.info.grupo === 'aberturas' || x.info.grupo === 'escadas' || (x.info.grupo === 'moveis' && !['boxe', 'deck'].includes(x.dono.tipo));
const tamanho = (pts) => (pts.length === 2 ? Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) : 0);

// ---- invariantes de um corte ('empurrar'): confere TODO ponto de TODO andar contra a regra do contrato ----
const TOLC = 0.0205;
const alem = (v, c, s) => s * (v - c) >= -TOLC;
// O corte não rasga parede: se a linha cair dentro da espessura de uma parede do andar (duas faces que se olham, a até
// T uma da outra, uma de cada lado da linha), vale a face de cá. (Escrito aqui de novo, sem usar o código do modelo.)
function corteDoAndar(a, q, c, s, T) {
  const faces = [];
  for (const reg of M.regioes(a)) for (const l of M.lados(reg)) {
    if (l.eixo !== (q === 0 ? 'y' : 'x')) continue;
    const k = 1 - q;
    faces.push({ u: s * (l.fixo - c), paraFrente: s * M.normalFora(reg, l.i)[q] > 0, lo: Math.min(l.a[k], l.b[k]), hi: Math.max(l.a[k], l.b[k]) });
  }
  let recuo = 0;
  for (let volta = 0; volta < 4; volta++) {
    let novo = recuo;
    for (const la of faces) for (const ca of faces) {
      if (la.paraFrente || !ca.paraFrente) continue;
      const laAnda = la.u >= recuo - TOLC, caAnda = ca.u >= recuo - TOLC;
      if (!laAnda || caAnda) continue;
      if (la.u - ca.u > T + TOLC || Math.min(la.hi, ca.hi) - Math.max(la.lo, ca.lo) <= TOLC) continue;
      novo = Math.min(novo, ca.u);
    }
    if (novo === recuo) break;
    recuo = novo;
  }
  return r3(c + s * recuo);
}
function conferirCorte(antes, depois, corte) {
  const { q, s, D } = corte;
  const res = { lados: 0, esticados: 0, inclinadosTocados: 0, rigidos: 0, recuos: 0 };
  for (const a0 of antes.andares) {
    const a1 = M.andar(depois, a0.id);
    if (!corte.andares.includes(a0.id)) { assert.strictEqual(J(a1), J(a0), `o andar ${a0.id} não devia mudar`); continue; }
    const c = corteDoAndar(a0, q, corte.c, s, antes.T);
    if (c !== corte.c) res.recuos++;
    for (const reg0 of M.regioes(a0)) {
      const reg1 = M.regiao(a1, reg0.id), onde = `${a0.id}:${reg0.id}`;
      assert.strictEqual(reg1.pts.length, reg0.pts.length, onde + ' número de vértices');
      reg0.pts.forEach((p0, k) => {
        const esp = [p0[0], p0[1]];
        if (alem(p0[q], c, s)) esp[q] = r3(esp[q] + D);
        assert.deepStrictEqual(reg1.pts[k], esp, `${onde} vértice ${k}`);
      });
      const L0 = M.lados(reg0), L1 = M.lados(reg1);
      L0.forEach((l0, i) => {
        const l1 = L1[i];
        res.lados++;
        const atravessado = alem(l0.a[q], c, s) !== alem(l0.b[q], c, s);
        if (!atravessado) {                                       // lado inteiro de um lado só do corte: não muda
          perto(l1.comp, l0.comp, 1e-9, `${onde}:${i} não devia mudar`);
          assert.strictEqual(l1.eixo, l0.eixo, `${onde}:${i} eixo`);
        } else if (l0.eixo) {                                     // lado reto atravessado: estica exatamente o pedido
          res.esticados++;
          assert.strictEqual(l0.eixo, q === 0 ? 'x' : 'y', `${onde}:${i} só lados paralelos ao esticão são atravessados`);
          perto(l1.comp, r3(l0.comp + s * D), 1e-9, `${onde}:${i} atravessado`);
          assert.strictEqual(l1.eixo, l0.eixo, `${onde}:${i} continua reto`);
        } else res.inclinadosTocados++;
        if (!(l1.comp < l0.comp - 1e-9)) return;
        assert.ok(l1.comp >= M.MIN_LADO - 1e-9, `${onde}:${i} ficou curto demais`);
      });
      assert.ok(areaAssinada(reg1.pts) * areaAssinada(reg0.pts) > 0, onde + ' mudou de orientação');
    }
    const P0 = listar(a0), P1 = listar(a1), rig = new Map();
    assert.strictEqual(P1.length, P0.length, a0.id + ' número de pontos');
    P0.forEach((x, k) => {
      if (ehPoligono(x)) return;
      const y = P1[k];
      if (ehRigido(x)) { if (!rig.has(x.dono)) rig.set(x.dono, []); rig.get(x.dono).push([x.p, y.p]); return; }
      if (corte.encolhe && x.info.pts.length === 2 && x.info.grupo === 'moveis') return;      // boxe e deck protegidos de esmagar: teste à parte
      const esp = [x.p[0], x.p[1]];
      if (alem(x.p[q], c, s)) esp[q] = r3(esp[q] + D);
      assert.deepStrictEqual(y.p, esp, `${a0.id} ${x.info.grupo}/${x.dono.id} ponto ${x.info.k}`);
    });
    rig.forEach((pares, dono) => {                                // aberturas, móveis e escadas: andam inteiros ou ficam; nunca mudam de tamanho
      res.rigidos++;
      const abertura = a0.aberturas.includes(dono);
      const inclinada = abertura && pares.length === 2 && Math.abs(pares[0][0][0] - pares[1][0][0]) > 5e-4 && Math.abs(pares[0][0][1] - pares[1][0][1]) > 5e-4;
      if (inclinada) {                                            // abertura em parede inclinada: reencaixada na parede, mesmo comprimento
        res.inclinadas = (res.inclinadas || 0) + 1;
        perto(tamanho(pares.map((p) => p[1])), tamanho(pares.map((p) => p[0])), 0.002, `${a0.id} ${dono.id} comprimento`);
        return;
      }
      const d = pares.map((p) => [r3(p[1][0] - p[0][0]), r3(p[1][1] - p[0][1])]);
      d.forEach((v) => assert.deepStrictEqual(v, d[0], `${a0.id} ${dono.id} deformou`));
      assert.strictEqual(d[0][1 - q], 0, `${a0.id} ${dono.id} andou no eixo errado`);
      const empurrado = corte.encolhe && d[0][q] * D > 0 && Math.abs(d[0][q]) < Math.abs(D);     // móvel ou porta empurrado pela parede que avança
      assert.ok(d[0][q] === 0 || d[0][q] === r3(D) || empurrado, `${a0.id} ${dono.id} andou ${d[0][q]} (esperado 0 ou ${D})`);
    });
  }
  return res;
}
// parâmetros do corte que o contrato manda para esticar(…, ponta 'auto')
function corteEsperado(estado, andarId, regiaoId, i, delta, ponta) {
  const L = lado(estado, andarId, regiaoId, i), anc = estado.ancora;
  const q = L.eixo === 'x' ? 0 : 1;
  const da = Math.hypot(L.a[0] - anc[0], L.a[1] - anc[1]), db = Math.hypot(L.b[0] - anc[0], L.b[1] - anc[1]);
  const pt = ponta || (da > db ? 'a' : 'b');
  const movel = pt === 'a' ? L.a : L.b, fixa = pt === 'a' ? L.b : L.a;
  const s = movel[q] >= fixa[q] ? 1 : -1;
  // canto reentrante (a parede vizinha da ponta fica atrás dela): o corte passa pela outra face dessa parede.
  // Exceção (dente de pilar): se o lado é tão curto que esse corte recuado pegaria também a ponta parada (lado <= T + tolerância),
  // não há parede atrás para levar e o corte fica na própria ponta.
  const reg = M.regiao(M.andar(estado, andarId), regiaoId), n = reg.pts.length, j = pt === 'b' ? (i + 1) % n : (i - 1 + n) % n;
  const Lj = M.lados(reg)[j], atras = Lj.eixo && Lj.eixo !== L.eixo && M.normalFora(reg, j)[q] * s < 0;
  const reentrante = atras && !alem(fixa[q], movel[q] - s * estado.T, s);
  return { q, c: r3(movel[q] - (reentrante ? s * estado.T : 0)), s, D: r3(s * delta), ponta: pt, reentrante: !!reentrante };
}

// =====================================================================================================
grupo('Consultas');

teste('novoEstado copia a base a fundo e começa sem medidas nem observações', () => {
  const e = novo();
  assert.strictEqual(e.versaoBase, 1);
  assert.deepStrictEqual(e.medidas, {}); assert.deepStrictEqual(e.obs, {});
  assert.deepStrictEqual(e.andares, BASE.andares);
  e.andares[0].comodos[0].pts[0][0] = 99;
  assert.strictEqual(BASE.andares[0].comodos[0].pts[0][0], 0, 'a base não pode mudar');
  assert.deepStrictEqual(e.ancora, [0, 0]);
});
teste('clonar faz cópia profunda', () => {
  const e = novo(), c = M.clonar(e);
  assert.deepStrictEqual(c, e); assert.notStrictEqual(c.andares[0].comodos[0].pts, e.andares[0].comodos[0].pts);
});
teste('andar, regiao, regioes, chave', () => {
  const e = novo(), a1 = M.andar(e, 'a1');
  assert.strictEqual(a1.nome, '1º andar'); assert.strictEqual(M.andar(e, 'zz'), null);
  assert.strictEqual(M.regiao(a1, 'banho').id, 'banho'); assert.strictEqual(M.regiao(a1, 'varanda').tipo, 'varanda');
  assert.strictEqual(M.regiao(a1, 'nada'), null);
  assert.deepStrictEqual(M.regioes(a1).map((r) => r.id), ['sala', 'quarto', 'banho', 'varanda']);
  assert.strictEqual(M.chave('a1', 'sala', 3), 'a1:sala:3');
});
teste('lados: comprimento, eixo e coordenada fixa; inclinado tem eixo null', () => {
  const e = novo(), sala = M.regiao(M.andar(e, 'a1'), 'sala'), L = M.lados(sala);
  assert.strictEqual(L.length, 6);
  assert.deepStrictEqual(L.map((l) => [l.i, l.eixo, l.fixo, l.comp]), [[0, 'y', 0, 5], [1, 'x', 5, 2], [2, 'y', 2, 2], [3, 'x', 3, 2], [4, 'y', 4, 3], [5, 'x', 0, 4]]);
  assert.deepStrictEqual(L[5].a, [4, 0]); assert.deepStrictEqual(L[5].b, [0, 0]);
  L[5].a[0] = 77; assert.strictEqual(sala.pts[5][0], 4, 'lados devolve cópias dos pontos');
  const inc = lado(e, 'a1', 'banho', 2);
  assert.strictEqual(inc.eixo, null); assert.strictEqual(inc.fixo, null); perto(inc.comp, Math.SQRT2, 0.001);
});
teste('area', () => {
  const e = novo();
  perto(M.area(M.regiao(M.andar(e, 'a1'), 'sala')), 16, 1e-6);
  perto(M.area(M.regiao(M.andar(e, 'a1'), 'banho')), 5.05, 1e-6);
  perto(M.area(M.regiao(M.andar(e, 'a1'), 'quarto')), 1.85 * 1.85, 1e-6);      // anti-horário também dá positivo
});
teste('centro: usa o rótulo quando está dentro, senão acha um ponto DENTRO (inclusive em L)', () => {
  const e = novo(), a1 = M.andar(e, 'a1');
  assert.deepStrictEqual(M.centro(M.regiao(a1, 'sala')), [2, 1.5]);
  const banho = M.regiao(a1, 'banho'), cb = M.centro(banho);                    // rótulo [9, 9] está fora
  assert.ok(M.contem(banho, cb[0], cb[1]), 'centro do banho fora do polígono');
  const L = { id: 'l', pts: [[0, 0], [0, 5], [1, 5], [1, 1], [5, 1], [5, 0]] };   // L fino: o centro de massa (1,61; 1,61) cai fora
  assert.ok(!M.contem(L, 1.61, 1.61));
  const c = M.centro(L);
  assert.ok(M.contem(L, c[0], c[1]), 'centro do L caiu fora: ' + c);
  const folga = Math.min(c[0], c[1], Math.max(1 - c[0], 1 - c[1]));
  assert.ok(folga > 0.3, 'centro do L colado na parede: ' + c);
  const Lanti = { id: 'l2', pts: L.pts.slice().reverse() }, c2 = M.centro(Lanti);
  assert.ok(M.contem(Lanti, c2[0], c2[1]));
  assert.deepStrictEqual(M.centro({ pts: [[0, 0], [4, 0], [4, 2], [0, 2]] }), [2, 1]);
  const naBorda = { pts: [[0, 0], [4, 0], [4, 2], [0, 2]], rotulo: { pts: [[0, 1]] } };
  assert.deepStrictEqual(M.centro(naBorda), [2, 1], 'rótulo em cima da parede não serve');
  // a sala real do croqui (L com dente), sem rótulo
  const sala = { pts: [[-1.1, -0.25], [-1.1, 4.55], [0, 4.55], [0, 7.2], [3, 7.2], [3, 3.65], [4.45, 3.65], [4.45, 2.5], [3, 2.5], [3, -0.25]] };
  const cs = M.centro(sala); assert.ok(M.contem(sala, cs[0], cs[1]));
});
teste('contem: ponto em polígono, com reentrância', () => {
  const e = novo(), a1 = M.andar(e, 'a1'), sala = M.regiao(a1, 'sala'), quarto = M.regiao(a1, 'quarto'), banho = M.regiao(a1, 'banho');
  assert.ok(M.contem(sala, 1, 1)); assert.ok(M.contem(sala, 1, 4.5)); assert.ok(M.contem(sala, 3.5, 2.9));
  assert.ok(!M.contem(sala, 3, 4), 'o dente do L não é sala'); assert.ok(M.contem(quarto, 3, 4));
  assert.ok(!M.contem(sala, -0.1, 1)); assert.ok(!M.contem(sala, 2, 5.2)); assert.ok(!M.contem(sala, 4.1, 1));
  assert.ok(M.contem(sala, 0, 2.5), 'a borda conta como dentro');
  assert.ok(M.contem(banho, 5.4, 2.5)); assert.ok(!M.contem(banho, 5.7, 2.7), 'fora do chanfro');
});
teste('normalFora aponta para fora em polígono horário e anti-horário', () => {
  const e = novo();
  for (const a of e.andares) for (const reg of M.regioes(a)) {
    M.lados(reg).forEach((l) => {
      const n = M.normalFora(reg, l.i), mx = (l.a[0] + l.b[0]) / 2, my = (l.a[1] + l.b[1]) / 2;
      perto(Math.hypot(n[0], n[1]), 1, 1e-9, `${reg.id}:${l.i} unitário`);
      assert.ok(!M.contem(reg, mx + n[0] * 0.05, my + n[1] * 0.05), `${reg.id}:${l.i} normal aponta para dentro`);
      assert.ok(M.contem(reg, mx - n[0] * 0.05, my - n[1] * 0.05), `${reg.id}:${l.i} o lado de dentro não é dentro`);
    });
  }
  const a1 = M.andar(e, 'a1');
  assert.deepStrictEqual(M.normalFora(M.regiao(a1, 'sala'), 0), [-1, 0]);        // horário
  assert.deepStrictEqual(M.normalFora(M.regiao(a1, 'quarto'), 0), [0, -1]);      // anti-horário
  assert.deepStrictEqual(M.normalFora(M.regiao(a1, 'sala'), 2), [1, 0]);         // parede do dente: fora = leste
});
teste('caixa e cadaPonto percorrem tudo que tem pts', () => {
  const e = novo(), a1 = M.andar(e, 'a1');
  assert.deepStrictEqual(M.caixa(a1), { x0: -0.9, y0: 0, x1: 6, y1: 6.8 });
  let n = 0; const grupos = new Set();
  M.cadaPonto(a1, (p, dono, info) => {
    n++; grupos.add(info.grupo);
    assert.ok(dono && dono.pts && dono.pts[info.k] === p, 'dono é quem guarda o pts');
    assert.ok(info.item && info.item.id && a1[info.grupo].includes(info.item), 'info.item é o item do andar');
  });
  // sala 6+1, quarto 4+1, banho 5+1, varanda 5+1, aberturas 5×2, guardas 2+4, escada 2+2+2+2, móveis 2+2+2+1+2+2, rótulos 2
  assert.strictEqual(n, 7 + 5 + 6 + 6 + 10 + 6 + 8 + 11 + 2);
  assert.deepStrictEqual([...grupos].sort(), ['aberturas', 'areas', 'comodos', 'escadas', 'guardas', 'moveis', 'rotulos']);
  M.cadaPonto(a1, (p) => { p[0] += 10; });                                      // os pontos são os de verdade (mutáveis)
  assert.strictEqual(M.caixa(a1).x0, 9.1);
  assert.strictEqual(a1.escadas[0].seta.pts[0][0], 13.54);
});

// =====================================================================================================
grupo("esticar — 'empurrar' (a planta toda acompanha)");

teste('estica a base da sala de 4,00 para 4,50: só mudam os lados atravessados pelo corte, nos dois andares', () => {
  const e = novo(), antes = M.clonar(e);
  const corte = corteEsperado(e, 'a1', 'sala', 5, 0.5);
  assert.deepStrictEqual([corte.q, corte.c, corte.s, corte.D, corte.ponta], [0, 4, 1, 0.5, 'a']);
  const r = M.esticar(e, 'a1', 'sala', 5, 4.5, { modo: 'empurrar', ponta: 'auto', ambos: true });
  assert.strictEqual(r.ok, true); perto(r.delta, 0.5); assert.strictEqual(r.ponta, 'a');
  perto(comp(e, 'a1', 'sala', 5), 4.5, 0.001);
  const res = conferirCorte(antes, e, { ...corte, andares: ['a1', 'a2'] });
  assert.ok(res.esticados >= 5 && res.inclinadosTocados === 2, J(res));
  // conferências com nome, para ficar claro o que aconteceu
  assert.deepStrictEqual(M.lados(M.regiao(M.andar(e, 'a1'), 'sala')).map((l) => l.comp), [5, 2, 2, 2.5, 3, 4.5]);
  assert.deepStrictEqual(M.lados(M.regiao(M.andar(e, 'a1'), 'quarto')).map((l) => l.comp), [2.35, 1.85, 2.35, 1.85]);
  assert.deepStrictEqual(M.lados(M.regiao(M.andar(e, 'a1'), 'banho')).map((l) => l.comp), M.lados(M.regiao(M.andar(antes, 'a1'), 'banho')).map((l) => l.comp), 'o banho só anda, não muda de tamanho');
  assert.strictEqual(M.regiao(M.andar(e, 'a1'), 'banho').pts[0][0], 4.65);
  assert.deepStrictEqual(M.lados(M.regiao(M.andar(e, 'a2'), 'sala_sup')).map((l) => l.comp), [3, 4.5, 3, 4.5]);
  assert.deepStrictEqual(item(e, 'a1', 'aberturas', 'p_banho').pts, [[4.575, 1], [4.575, 1.8]], 'a porta do banho vai com a parede');
  assert.deepStrictEqual(item(e, 'a1', 'aberturas', 'p_quarto').pts, [[2.6, 3.075], [3.4, 3.075]], 'a porta do quarto fica');
  assert.deepStrictEqual(item(e, 'a1', 'moveis', 'cama').pts, [[2.6, 3.6], [3.9, 4.9]], 'a cama não estica');
  assert.deepStrictEqual(e.ancora, [0, 0], 'a âncora não anda');
  assert.deepStrictEqual(e.medidas['a1:sala:5'], { valor: 4.5, confirmada: true });
  assert.deepStrictEqual(Object.keys(e.medidas), ['a1:sala:5']);
});
teste('a medida pedida é atingida com erro menor que 1 mm, mesmo com valor quebrado', () => {
  for (const [a, reg, i, v] of [['a1', 'quarto', 0, 2.3456], ['a1', 'sala', 0, 5.0004], ['a1', 'banho', 3, 2.2219], ['a2', 'terraco', 0, 3.3333], ['a1', 'varanda', 1, 3.1415]]) {
    const e = novo(), r = M.esticar(e, a, reg, i, v);
    assert.strictEqual(r.ok, true, `${a}:${reg}:${i} ${r.motivo}`);
    assert.ok(Math.abs(comp(e, a, reg, i) - v) < 0.001, `${reg}:${i} pediu ${v}, ficou ${comp(e, a, reg, i)}`);
    M.cadaPonto(M.andar(e, a), (p) => { perto(p[0], r3(p[0]), 1e-12, 'coordenada fora do milímetro'); perto(p[1], r3(p[1]), 1e-12, 'coordenada fora do milímetro'); });
  }
});
teste('com ambos:true o outro andar anda igual; com ambos:false ele não muda', () => {
  const e = novo(), antes = M.clonar(e);
  assert.ok(M.esticar(e, 'a1', 'sala', 5, 4.3, { ambos: true }).ok);
  const d1 = M.andar(e, 'a1').escadas[0].caixas[0].pts, d2 = M.andar(e, 'a2').escadas[0].caixas[0].pts;
  assert.deepStrictEqual(d1, d2, 'a escada tem de continuar coincidindo nos dois andares');
  assert.deepStrictEqual(d1, [[3.4, 0.02], [4.28, 1.6]], 'a escada encostada na parede leste acompanha a parede sem mudar de largura');
  assert.strictEqual(J(M.andar(e, 'a1').escadas[0].linhas.map((l) => l.pts)), J([[[3.4, 0.5], [4.28, 0.5]], [[3.4, 1], [4.28, 1]]]));
  assert.deepStrictEqual(M.andar(e, 'a2').escadas[0].corrimao.pts, [[3.4, 0.02], [3.4, 1.6], [4.28, 1.6]]);
  assert.strictEqual(M.regiao(M.andar(e, 'a2'), 'sala_sup').pts[2][0], 4.3);
  const f = novo();
  assert.ok(M.esticar(f, 'a1', 'sala', 5, 4.3, { ambos: false }).ok);
  assert.strictEqual(J(M.andar(f, 'a2')), J(M.andar(antes, 'a2')));
  assert.strictEqual(J(M.andar(f, 'a1')), J(M.andar(e, 'a1')), 'o 1º andar fica igual nos dois casos');
  const g = novo();                                             // sem dizer nada: os dois andares (padrão)
  assert.ok(M.esticar(g, 'a1', 'sala', 5, 4.3).ok);
  assert.strictEqual(J(g.andares), J(e.andares));
});
teste("ponta 'auto' cresce para longe da âncora; 'a' e 'b' escolhem a ponta", () => {
  let e = novo(), antes = M.clonar(e);
  assert.strictEqual(M.pontaAuto(e, 'a1', 'sala', 0), 'b');                     // parede oeste (0,0)→(0,5): a ponta longe é a de cima
  let r = M.esticar(e, 'a1', 'sala', 0, 5.2);
  assert.ok(r.ok); assert.strictEqual(r.ponta, 'b');
  conferirCorte(antes, e, { q: 1, c: 5, s: 1, D: 0.2, andares: ['a1', 'a2'] });
  assert.deepStrictEqual(M.regiao(M.andar(e, 'a1'), 'sala').pts[0], [0, 0], 'o canto da âncora fica parado');

  e = novo(); antes = M.clonar(e);                                              // ponta 'b' da base da sala = canto (0,0): cresce para o oeste
  r = M.esticar(e, 'a1', 'sala', 5, 4.5, { ponta: 'b' });
  assert.ok(r.ok); assert.strictEqual(r.ponta, 'b');
  conferirCorte(antes, e, { q: 0, c: 0, s: -1, D: -0.5, andares: ['a1', 'a2'] });
  assert.deepStrictEqual(corteEsperado(antes, 'a1', 'sala', 5, 0.5, 'b'), { q: 0, c: 0, s: -1, D: -0.5, ponta: 'b', reentrante: false });
  assert.deepStrictEqual(M.regiao(M.andar(e, 'a1'), 'sala').pts[0], [-0.5, 0]);
  assert.deepStrictEqual(M.regiao(M.andar(e, 'a1'), 'sala').pts[5], [4, 0], 'a ponta a fica parada');
  assert.deepStrictEqual(e.ancora, [-0.5, 0], 'a âncora acompanha o canto dela');
  assert.deepStrictEqual(item(e, 'a1', 'aberturas', 'p_entrada').pts, [[-0.575, 0.2], [-0.575, 1.05]]);

  e = novo(); antes = M.clonar(e);                                              // lado vertical do quarto: cresce para o norte
  r = M.esticar(e, 'a1', 'quarto', 1, 2.0);
  assert.ok(r.ok); assert.strictEqual(r.ponta, 'b');
  conferirCorte(antes, e, { q: 1, c: 5, s: 1, D: 0.15, andares: ['a1', 'a2'] });
  assert.deepStrictEqual(item(e, 'a2', 'moveis', 'deck').pts, [[0.5, 3.6], [3, 5.75]], 'o deck estica');
  assert.deepStrictEqual(item(e, 'a2', 'moveis', 'piscina').pts, [[1, 4], [2.5, 5.2]], 'a piscina não estica');
});
teste('ponta num canto reentrante: a parede vizinha anda inteira (não engrossa) e o cômodo de trás estica', () => {
  const e = novo(), antes = M.clonar(e);
  // lado 3 da sala = (2,3)→(4,3); a ponta 'a' é o canto reentrante do L, onde começa a parede do quarto (x de 2 a 2,15)
  const corte = corteEsperado(e, 'a1', 'sala', 3, 0.2, 'a');
  assert.deepStrictEqual(corte, { q: 0, c: 2.15, s: -1, D: -0.2, ponta: 'a', reentrante: true });
  const r = M.esticar(e, 'a1', 'sala', 3, 2.2, { ponta: 'a' });
  assert.ok(r.ok, r.motivo);
  conferirCorte(antes, e, { ...corte, andares: ['a1', 'a2'] });
  const sala = M.regiao(M.andar(e, 'a1'), 'sala'), quarto = M.regiao(M.andar(e, 'a1'), 'quarto');
  assert.deepStrictEqual(sala.pts, [[-0.2, 0], [-0.2, 5], [1.8, 5], [1.8, 3], [4, 3], [4, 0]]);
  assert.deepStrictEqual(quarto.pts, [[1.95, 3.15], [4, 3.15], [4, 5], [1.95, 5]], 'a face do quarto vai junto com a parede');
  perto(quarto.pts[0][0] - sala.pts[2][0], 0.15, 1e-9, 'espessura da parede entre sala e quarto');
  assert.deepStrictEqual(M.lados(sala).map((l) => l.comp), [5, 2, 2, 2.2, 3, 4.2]);
  assert.deepStrictEqual(item(e, 'a1', 'moveis', 'armario').pts, [[1.4, 3.4], [1.8, 4.6]], 'o armário encostado nessa parede acompanha');
});
teste('o corte não rasga a parede do outro andar quando ela está um pouco fora de prumo', () => {
  // 2º andar com a beirada do terraço em y = 3,05: cai no meio da parede de baixo (y de 3,00 a 3,15, entre sala e quarto)
  const base = M.clonar(BASE);
  base.andares[1].areas[0].pts = [[0, 3.2], [0, 6.35], [3.2, 6.35], [4, 5.55], [4, 3.2]];
  base.andares[1].comodos[0].pts = [[0, 0], [0, 3.05], [4, 3.05], [4, 0]];
  base.andares[1].aberturas[0].pts = [[1, 3.125], [2.5, 3.125]];
  const e = M.novoEstado(base), antes = M.clonar(e);
  assert.ok(M.esticar(e, 'a2', 'sala_sup', 0, 3.25).ok);                         // parede oeste da sala de cima: 3,05 → 3,25 (corte em y = 3,05)
  assert.strictEqual(corteDoAndar(M.andar(antes, 'a1'), 1, 3.05, 1, 0.15), 3, 'no 1º andar o corte recua para a face da sala (y = 3)');
  const res = conferirCorte(antes, e, { q: 1, c: 3.05, s: 1, D: 0.2, andares: ['a1', 'a2'] });
  assert.strictEqual(res.recuos, 1);
  const sala = M.regiao(M.andar(e, 'a1'), 'sala'), quarto = M.regiao(M.andar(e, 'a1'), 'quarto');
  assert.deepStrictEqual([sala.pts[3], quarto.pts[0]], [[2, 3.2], [2.15, 3.35]], 'as duas faces da parede de baixo andam juntas');
  perto(quarto.pts[0][1] - sala.pts[3][1], 0.15, 1e-9, 'a parede continua com 15 cm');
  assert.deepStrictEqual(item(e, 'a1', 'aberturas', 'p_quarto').pts, [[2.6, 3.275], [3.4, 3.275]], 'e a porta dela também');
});
teste('pedir a medida que o lado já tem só confirma a medida', () => {
  const e = novo(), antes = J(e.andares);
  const r = M.esticar(e, 'a1', 'sala', 4, '3,00 m');
  assert.deepStrictEqual([r.ok, r.delta], [true, 0]);
  assert.strictEqual(J(e.andares), antes);
  assert.deepStrictEqual(e.medidas['a1:sala:4'], { valor: 3, confirmada: true });
});
teste('encolher também funciona: escada, porta e móvel não são esmagados, são levados pela parede', () => {
  let e = novo(), antes = M.clonar(e);
  assert.ok(M.esticar(e, 'a1', 'sala', 5, 3.6).ok);
  conferirCorte(antes, e, { q: 0, c: 4, s: 1, D: -0.4, andares: ['a1', 'a2'], encolhe: true });
  assert.deepStrictEqual(M.andar(e, 'a1').escadas[0].caixas[0].pts, [[2.7, 0.02], [3.58, 1.6]], 'a escada vem com a parede');
  e = novo(); antes = M.clonar(e);
  const r = M.esticar(e, 'a1', 'sala', 5, 3.05);                                // tira 95 cm
  assert.ok(r.ok, r.motivo);
  conferirCorte(antes, e, { q: 0, c: 4, s: 1, D: -0.95, andares: ['a1', 'a2'], encolhe: true });
  assert.deepStrictEqual(M.regiao(M.andar(e, 'a1'), 'quarto').pts, [[2.15, 3.15], [3.05, 3.15], [3.05, 5], [2.15, 5]]);
  assert.deepStrictEqual(item(e, 'a1', 'aberturas', 'p_quarto').pts, [[2.25, 3.075], [3.05, 3.075]], 'a porta (80 cm) é empurrada para continuar na parede do quarto');
  assert.deepStrictEqual(item(e, 'a1', 'moveis', 'cama').pts, [[1.75, 3.6], [3.05, 4.9]], 'a cama é empurrada pela parede que avança');
  for (const id of ['a1', 'a2']) {
    const cx = M.andar(e, id).escadas[0].caixas[0].pts;
    assert.deepStrictEqual(cx, [[2.15, 0.02], [3.03, 1.6]], 'a escada anda inteira, com os mesmos 88 cm');
    M.andar(e, id).escadas[0].linhas.forEach((l) => assert.deepStrictEqual(l.pts.map((p) => p[0]), [2.15, 3.03]));
  }
});

// =====================================================================================================
grupo("'so-parede' (só esta parede)");

teste('moverParede so-parede: os dois vizinhos mudam em sentidos opostos e a porta vai junto', () => {
  const e = novo(), antes = M.clonar(e);
  const r = M.moverParede(e, 'a1', 'sala', 4, 0.2, { modo: 'so-parede' });
  assert.deepStrictEqual([r.ok, r.delta], [true, 0.2]);
  const sala = M.regiao(M.andar(e, 'a1'), 'sala'), banho = M.regiao(M.andar(e, 'a1'), 'banho');
  assert.deepStrictEqual(M.lados(sala).map((l) => l.comp), [5, 2, 2, 2.2, 3, 4.2], 'a sala cresce 20 cm');
  assert.deepStrictEqual(M.lados(banho).map((l) => l.comp), [3, 0.65, 1.414, 2, 1.65], 'o banho perde os mesmos 20 cm');
  perto(M.area(sala) - M.area(M.regiao(M.andar(antes, 'a1'), 'sala')), 0.6, 1e-6);
  perto(M.area(banho) - M.area(M.regiao(M.andar(antes, 'a1'), 'banho')), -0.6, 1e-6);
  assert.deepStrictEqual(banho.pts, [[4.35, 0], [4.35, 3], [5, 3], [6, 2], [6, 0]], 'as duas faces andam; a parede de fora do banho fica');
  assert.deepStrictEqual(item(e, 'a1', 'aberturas', 'p_banho').pts, [[4.275, 1], [4.275, 1.8]], 'a porta daquela parede vai junto');
  assert.strictEqual(J(M.regiao(M.andar(e, 'a1'), 'quarto')), J(M.regiao(M.andar(antes, 'a1'), 'quarto')), 'o quarto não muda');
  assert.strictEqual(J(M.regiao(M.andar(e, 'a1'), 'varanda')), J(M.regiao(M.andar(antes, 'a1'), 'varanda')), 'a varanda não muda');
  assert.deepStrictEqual(M.andar(e, 'a1').escadas[0].caixas[0].pts, [[3.3, 0.02], [4.18, 1.6]], 'a escada encostada na parede acompanha, inteira');
  assert.deepStrictEqual(M.andar(e, 'a2').escadas[0].caixas[0].pts, [[3.3, 0.02], [4.18, 1.6]], 'e no 2º andar também');
  assert.deepStrictEqual(item(e, 'a1', 'moveis', 'pia').pts, [[4.35, 2.4], [4.85, 2.8]], 'a pia (a 15 cm da parede) é empurrada só os 5 cm que faltavam');
  assert.deepStrictEqual(item(e, 'a1', 'moveis', 'vaso').pts, [[5.5, 1.5]], 'móvel longe da parede não anda');
  assert.deepStrictEqual(item(e, 'a1', 'moveis', 'boxe').pts, [[4.35, 0], [6, 0.9]], 'o boxe continua de parede a parede');
  assert.deepStrictEqual(item(e, 'a1', 'moveis', 'sofa').pts, [[0.3, 0.3], [2.2, 1.1]]);
  for (const id of ['p_entrada', 'p_quarto', 'c_sala', 'j_banho']) assert.strictEqual(J(item(e, 'a1', 'aberturas', id)), J(item(antes, 'a1', 'aberturas', id)), id);
  // 2º andar: a parede de cima fica em cima desta (a sala de cima tem a mesma parede leste) e anda junto; o terraço não
  assert.deepStrictEqual(M.regiao(M.andar(e, 'a2'), 'sala_sup').pts, [[0, 0], [0, 3], [4.2, 3], [4.2, 0]]);
  assert.strictEqual(J(M.regiao(M.andar(e, 'a2'), 'terraco')), J(M.regiao(M.andar(antes, 'a2'), 'terraco')));
  const f = novo();
  assert.ok(M.moverParede(f, 'a1', 'sala', 4, 0.2, { modo: 'so-parede', ambos: false }).ok);
  assert.strictEqual(J(M.andar(f, 'a2')), J(M.andar(antes, 'a2')), 'ambos:false não toca no outro andar');
  assert.strictEqual(J(M.andar(f, 'a1')), J(M.andar(e, 'a1')));
});
teste('moverParede so-parede com delta negativo é o inverso exato (móvel encostado vai e volta junto)', () => {
  const e = novo(), antes = J(e.andares);
  assert.ok(M.moverParede(e, 'a1', 'sala', 2, 0.1, { modo: 'so-parede' }).ok);
  assert.notStrictEqual(J(e.andares), antes);
  assert.ok(M.moverParede(e, 'a1', 'sala', 2, -0.1, { modo: 'so-parede' }).ok);
  assert.strictEqual(J(e.andares), antes);
  const semMoveis = (x) => J(x.andares.map((a) => ({ ...a, moveis: null })));
  const f = novo(), antesF = semMoveis(f);
  assert.ok(M.moverParede(f, 'a1', 'sala', 4, 0.2, { modo: 'so-parede' }).ok);
  assert.ok(M.moverParede(f, 'a1', 'sala', 4, -0.2, { modo: 'so-parede' }).ok);
  assert.strictEqual(semMoveis(f), antesF, 'paredes, portas, escada e rótulos voltam exatamente');
});
teste("móvel encostado acompanha a parede também em 'empurrar'; móvel no caminho de parede que avança é empurrado", () => {
  let e = novo();
  e.andares[0].moveis.push({ id: 'estante', tipo: 'caixa', pts: [[3.5, 2.0], [3.95, 2.9]] });       // a 5 cm da parede leste da sala
  assert.ok(M.esticar(e, 'a1', 'sala', 5, 4.5).ok);
  assert.deepStrictEqual(item(e, 'a1', 'moveis', 'estante').pts, [[4, 2], [4.45, 2.9]], 'continua a 5 cm da parede');
  assert.deepStrictEqual(item(e, 'a1', 'moveis', 'sofa').pts, [[0.3, 0.3], [2.2, 1.1]]);
  e = novo();
  e.andares[0].moveis.push({ id: 'mesa', tipo: 'caixa', pts: [[2.8, 2.0], [3.6, 2.8]] });           // a 40 cm da parede leste
  assert.ok(M.esticar(e, 'a1', 'sala', 5, 3.5).ok);                                                 // a parede vem 50 cm para dentro
  assert.deepStrictEqual(item(e, 'a1', 'moveis', 'mesa').pts, [[2.7, 2], [3.5, 2.8]], 'empurrada 10 cm, fica encostada na parede nova');
  assert.deepStrictEqual(item(e, 'a1', 'moveis', 'sofa').pts, [[0.3, 0.3], [2.2, 1.1]], 'quem não está no caminho fica');
});
teste('porta numa parede perpendicular: longe do canto fica no lugar e só é empurrada se a parede passaria por cima dela; a de canto acompanha a parede e volta com ela', () => {
  // hall de 80 cm com uma porta de 55 cm na parede de cima, a 10 cm de um canto e a 15 cm da parede da sala
  const fazer = (x0, x1) => ({ versao: 1, T: 0.15, ancora: [0, 0], andares: [{ id: 'a1', nome: 'x', comodos: [
    { id: 'hall', nome: 'Hall', piso: 40, pts: [[0, 0], [0, 1.5], [0.8, 1.5], [0.8, 0]] },
    { id: 'sala', nome: 'Sala', piso: 40, pts: [[0.95, 0], [0.95, 4], [4, 4], [4, 0]] },
    { id: 'quarto', nome: 'Quarto', piso: 40, pts: [[-2, 1.65], [-2, 4], [0.8, 4], [0.8, 1.65]] }], areas: [],
    aberturas: [{ id: 'porta', tipo: 'porta', pts: [[x0, 1.575], [x1, 1.575]], dob: 'a', lado: 1, nome: 'quarto' }], guardas: [], escadas: [], moveis: [], rotulos: [] }] });
  const base = fazer(0.1, 0.65);
  const e = M.novoEstado(base), porta = () => item(e, 'a1', 'aberturas', 'porta').pts;
  assert.ok(M.moverParede(e, 'a1', 'sala', 0, 0.05, { modo: 'so-parede' }).ok);            // a parede chega 5 cm mais perto da porta
  assert.deepStrictEqual(porta(), [[0.1, 1.575], [0.65, 1.575]]);
  assert.ok(M.moverParede(e, 'a1', 'sala', 0, -0.05, { modo: 'so-parede' }).ok);           // e volta: a porta não é arrastada
  assert.deepStrictEqual(porta(), [[0.1, 1.575], [0.65, 1.575]]);
  assert.strictEqual(J(e.andares), J(M.novoEstado(base).andares));
  assert.ok(M.moverParede(e, 'a1', 'sala', 0, 0.2, { modo: 'so-parede' }).ok);             // 20 cm: passaria 5 cm por cima da porta
  assert.deepStrictEqual(M.regiao(M.andar(e, 'a1'), 'hall').pts, [[0, 0], [0, 1.5], [0.6, 1.5], [0.6, 0]]);
  assert.deepStrictEqual(porta(), [[0.05, 1.575], [0.6, 1.575]], 'empurrada 5 cm, mesma largura');
  const f = M.novoEstado(base);                                                            // o mesmo em 'empurrar', encolhendo o hall
  assert.ok(M.esticar(f, 'a1', 'hall', 1, 0.6).ok);
  assert.deepStrictEqual(item(f, 'a1', 'aberturas', 'porta').pts, [[0.05, 1.575], [0.6, 1.575]]);
  // porta de canto (como o corredor do 2º andar de verdade: 77 cm de porta em 80 cm de corredor): a ponta está encostada
  // na parede que anda (a 2 cm dela), então acompanha a parede na ida e na volta, nos dois sentidos, e nunca fica para trás
  for (const d of [0.05, -0.05, 0.2]) {
    const canto = fazer(0.01, 0.78), g = M.novoEstado(canto), pg = () => item(g, 'a1', 'aberturas', 'porta').pts;
    assert.ok(M.moverParede(g, 'a1', 'sala', 0, d, { modo: 'so-parede' }).ok);
    assert.deepStrictEqual(pg(), [[r3(0.01 - d), 1.575], [r3(0.78 - d), 1.575]], 'a porta de canto vai com a parede (' + d + ')');
    assert.strictEqual(M.regiao(M.andar(g, 'a1'), 'hall').pts[2][0], r3(0.8 - d));
    assert.ok(M.moverParede(g, 'a1', 'sala', 0, -d, { modo: 'so-parede' }).ok);
    assert.strictEqual(J(g.andares), J(M.novoEstado(canto).andares), 'ida e volta fecha (' + d + ')');
  }
});
teste('esticar so-parede atinge a medida movendo só a parede da ponta (igual a moverParede nela)', () => {
  const e = novo(), f = novo();
  const r = M.esticar(e, 'a1', 'sala', 5, 4.2, { modo: 'so-parede' });
  assert.ok(r.ok, r.motivo); perto(r.delta, 0.2); assert.strictEqual(r.ponta, 'a');
  perto(comp(e, 'a1', 'sala', 5), 4.2, 0.001);
  assert.ok(M.moverParede(f, 'a1', 'sala', 4, 0.2, { modo: 'so-parede' }).ok);
  assert.strictEqual(J(e.andares), J(f.andares));
  assert.deepStrictEqual(e.medidas['a1:sala:5'], { valor: 4.2, confirmada: true });
});
teste('so-parede leva a parede inteira (paredes coladas) e o móvel encostado nela', () => {
  let e = novo(), antes = M.clonar(e);
  // parede do dente da sala (x = 2), entre sala e quarto: a sala ganha, o quarto perde, o armário encostado acompanha
  assert.ok(M.moverParede(e, 'a1', 'sala', 2, 0.1, { modo: 'so-parede' }).ok);
  assert.deepStrictEqual(M.lados(M.regiao(M.andar(e, 'a1'), 'sala')).map((l) => l.comp), [5, 2.1, 2, 1.9, 3, 4]);
  assert.deepStrictEqual(M.lados(M.regiao(M.andar(e, 'a1'), 'quarto')).map((l) => l.comp), [1.75, 1.85, 1.75, 1.85]);
  assert.deepStrictEqual(item(e, 'a1', 'moveis', 'armario').pts, [[1.7, 3.4], [2.1, 4.6]]);
  assert.strictEqual(J(item(e, 'a1', 'aberturas', 'p_quarto')), J(item(antes, 'a1', 'aberturas', 'p_quarto')), 'porta de outra parede fica');
  assert.strictEqual(J(M.andar(e, 'a2')), J(M.andar(antes, 'a2')), 'no 2º andar não há parede ali');
  // parede de baixo do quarto (y = 3,15): a face da sala (y = 3) está colada e vai junto; o topo do banho (também em y = 3) não
  e = novo(); antes = M.clonar(e);
  assert.ok(M.moverParede(e, 'a1', 'quarto', 0, 0.1, { modo: 'so-parede' }).ok);          // quarto cresce para o sul
  assert.deepStrictEqual(M.regiao(M.andar(e, 'a1'), 'quarto').pts, [[2.15, 3.05], [4, 3.05], [4, 5], [2.15, 5]]);
  assert.deepStrictEqual(M.regiao(M.andar(e, 'a1'), 'sala').pts, [[0, 0], [0, 5], [2, 5], [2, 2.9], [4, 2.9], [4, 0]]);
  assert.strictEqual(J(M.regiao(M.andar(e, 'a1'), 'banho')), J(M.regiao(M.andar(antes, 'a1'), 'banho')));
  assert.deepStrictEqual(item(e, 'a1', 'aberturas', 'p_quarto').pts, [[2.6, 2.975], [3.4, 2.975]]);
  assert.strictEqual(J(M.andar(e, 'a2')), J(M.andar(antes, 'a2')), 'a parede de cima só anda se mais da metade dela estiver sobre o trecho movido');
  // todo lado reto continua reto
  for (const a of e.andares) for (const reg of M.regioes(a)) M.lados(reg).forEach((l, i) => assert.strictEqual(l.eixo, lado(antes, a.id, reg.id, i).eixo));
});
teste('so-parede numa ponta que encosta em parede inclinada: anda só o canto e a janela inclinada é reencaixada', () => {
  const e = novo(), antes = M.clonar(e);
  let r = M.esticar(e, 'a1', 'banho', 1, 0.95, { modo: 'so-parede', ponta: 'b' });
  assert.ok(r.ok, r.motivo);
  assert.deepStrictEqual(M.regiao(M.andar(e, 'a1'), 'banho').pts, [[4.15, 0], [4.15, 3], [5.1, 3], [6, 2], [6, 0]]);
  const j = item(e, 'a1', 'aberturas', 'j_banho').pts, A = [5.1, 3], B = [6, 2];
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), mx = (j[0][0] + j[1][0]) / 2, my = (j[0][1] + j[1][1]) / 2;
  const dist = Math.abs((B[0] - A[0]) * (my - A[1]) - (B[1] - A[1]) * (mx - A[0])) / L;
  perto(dist, 0.075, 0.002, 'a janela continua no eixo da parede (T/2 da face)');
  perto(tamanho(j), tamanho(item(antes, 'a1', 'aberturas', 'j_banho').pts), 0.002, 'mesmo comprimento');
  perto(Math.abs((j[1][0] - j[0][0]) * (B[1] - A[1]) - (j[1][1] - j[0][1]) * (B[0] - A[0])), 0, 0.003, 'paralela à parede');
  // com ponta 'auto' o modelo prefere a ponta que tem parede reta: anda a parede entre sala e banho
  const f = novo();
  r = M.esticar(f, 'a1', 'banho', 1, 0.95, { modo: 'so-parede' });
  assert.ok(r.ok); assert.strictEqual(r.ponta, 'a');
  assert.deepStrictEqual(M.regiao(M.andar(f, 'a1'), 'banho').pts, [[4.05, 0], [4.05, 3], [5, 3], [6, 2], [6, 0]]);
  assert.strictEqual(comp(f, 'a1', 'sala', 5), 3.9);
});
teste('janela em parede inclinada acompanha a parede quando um corte a deforma', () => {
  const e = novo(), antes = M.clonar(e);
  assert.ok(M.esticar(e, 'a1', 'banho', 4, 2.25).ok);                             // corte em x = 6: o chanfro (5,3)→(6,2) vira (5,3)→(6,4;2)
  conferirCorte(antes, e, { q: 0, c: 6, s: 1, D: 0.4, andares: ['a1', 'a2'] });
  const A = [5, 3], B = [6.4, 2];
  assert.deepStrictEqual([M.regiao(M.andar(e, 'a1'), 'banho').pts[2], M.regiao(M.andar(e, 'a1'), 'banho').pts[3]], [A, B]);
  const j = item(e, 'a1', 'aberturas', 'j_banho').pts, L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  const mx = (j[0][0] + j[1][0]) / 2, my = (j[0][1] + j[1][1]) / 2;
  perto(Math.abs((B[0] - A[0]) * (my - A[1]) - (B[1] - A[1]) * (mx - A[0])) / L, 0.075, 0.002, 'distância da janela à face da parede');
  perto(tamanho(j), 0.566, 0.002);
});

// =====================================================================================================
grupo('Recusas deixam o estado idêntico');

function recusa(nome, motivo, fn, preparar) {
  teste(nome, () => {
    const e = novo();
    if (preparar) preparar(e);
    M.obsAdicionar(e, 'a1', 'sala', 'nota que não pode sumir');
    const antes = J(e);
    const r = fn(e);
    assert.strictEqual(r.ok, false, 'devia recusar');
    assert.strictEqual(r.motivo, motivo);
    assert.strictEqual(r.delta, 0);
    assert.strictEqual(J(e), antes, 'o estado mudou numa recusa');
    assert.ok(typeof M.motivoTexto(r.motivo) === 'string' && M.motivoTexto(r.motivo).length > 10);
  });
}
recusa('esticar lado inclinado', 'inclinado', (e) => M.esticar(e, 'a1', 'banho', 2, 2));
recusa('moverParede em lado inclinado', 'inclinado', (e) => M.moverParede(e, 'a1', 'varanda', 2, 0.1));
recusa('esticar para menos de 5 cm', 'muito-curto', (e) => M.esticar(e, 'a1', 'sala', 5, 0.03));
recusa('so-parede que deixaria o vizinho com um lado de 3 cm', 'muito-curto', (e) => M.moverParede(e, 'a1', 'banho', 0, -0.82, { modo: 'so-parede' }));
recusa('so-parede que esmagaria a varanda (lado de 40 cm viraria 3)', 'muito-curto', (e) => M.moverParede(e, 'a1', 'quarto', 2, 0.37, { modo: 'so-parede' }));
teste('com o mínimo de 5 cm, encolher até sobrar um dente pequeno no vizinho é aceito (antes era recusado por 30 cm)', () => {
  const e = novo(), r = M.esticar(e, 'a1', 'sala', 5, 2.42);
  assert.ok(r.ok, J(r));
  e.andares.forEach((a) => M.regioes(a).forEach((rg) => M.lados(rg).forEach((l) => assert.ok(l.comp >= M.MIN_LADO - 1e-9, rg.id + ':' + l.i + ' ficou com ' + l.comp))));
});
recusa('empurrar que viraria um lado ao contrário', 'invalido', (e) => M.esticar(e, 'a1', 'sala', 5, 1.0));
recusa('moverParede que viraria o polígono do avesso', 'invalido', (e) => M.moverParede(e, 'a1', 'quarto', 1, -4, { modo: 'so-parede' }));
recusa('empurrar com delta enorme para dentro', 'invalido', (e) => M.moverParede(e, 'a1', 'sala', 1, -9));
recusa('andar que não existe', 'nao-encontrado', (e) => M.esticar(e, 'a9', 'sala', 0, 3));
recusa('cômodo que não existe', 'nao-encontrado', (e) => M.esticar(e, 'a1', 'cozinha', 0, 3));
recusa('lado que não existe', 'nao-encontrado', (e) => M.moverParede(e, 'a1', 'sala', 6, 0.1));
recusa('medida que não é número', 'invalido', (e) => M.esticar(e, 'a1', 'sala', 0, NaN));
recusa('medida em texto que não dá para ler', 'invalido', (e) => M.esticar(e, 'a1', 'sala', 0, 'uns três metros'));
recusa('medida negativa', 'invalido', (e) => M.esticar(e, 'a1', 'sala', 0, -3));
recusa('medida absurda (500 m)', 'invalido', (e) => M.esticar(e, 'a1', 'sala', 0, 500));
recusa('delta que não é número', 'invalido', (e) => M.moverParede(e, 'a1', 'sala', 0, undefined));
recusa('recusa depois de outras edições também volta tudo', 'muito-curto', (e) => M.esticar(e, 'a1', 'quarto', 0, 0.03, { modo: 'so-parede' }),
  (e) => { assert.ok(M.esticar(e, 'a1', 'sala', 5, 4.37).ok); assert.ok(M.moverParede(e, 'a1', 'sala', 2, 0.05, { modo: 'so-parede' }).ok); });
teste('so-parede que faria dois cômodos se sobreporem é recusada (parede dupla)', () => {
  const base = { versao: 1, T: 0.15, ancora: [0, 0], andares: [{ id: 'a1', nome: 'x', comodos: [
    { id: 'A', nome: 'A', piso: 40, pts: [[0, 0], [0, 2], [2, 2], [2, 0]] },
    { id: 'B', nome: 'B', piso: 40, pts: [[2.3, 0], [2.3, 2], [4, 2], [4, 0]] }], areas: [], aberturas: [], guardas: [], escadas: [], moveis: [], rotulos: [] }] };
  const e = M.novoEstado(base);
  const antes = J(e), r = M.moverParede(e, 'a1', 'A', 2, 0.5, { modo: 'so-parede' });       // A passaria 20 cm por cima de B
  assert.deepStrictEqual([r.ok, r.motivo], [false, 'invalido']); assert.strictEqual(J(e), antes);
  assert.ok(M.moverParede(e, 'a1', 'A', 2, 0.1, { modo: 'so-parede' }).ok, 'enquanto não encosta, pode');
  assert.deepStrictEqual([M.regiao(M.andar(e, 'a1'), 'A').pts[2], M.regiao(M.andar(e, 'a1'), 'B').pts[0]], [[2.1, 2], [2.3, 0]]);
  assert.ok(M.moverParede(e, 'a1', 'A', 2, 0.5, { modo: 'empurrar' }).ok, "em 'empurrar' o vizinho é empurrado e não há sobreposição");
  assert.deepStrictEqual([M.regiao(M.andar(e, 'a1'), 'A').pts[2], M.regiao(M.andar(e, 'a1'), 'B').pts[0]], [[2.6, 2], [2.8, 0]]);
});
teste('motivoTexto devolve frase em português para cada código (e para código desconhecido)', () => {
  for (const c of ['inclinado', 'muito-curto', 'invalido', 'nao-encontrado', 'qualquer-coisa', undefined]) {
    const t = M.motivoTexto(c);
    assert.ok(typeof t === 'string' && t.length > 15 && /[a-zà-ú]/.test(t), String(c));
  }
  assert.notStrictEqual(M.motivoTexto('inclinado'), M.motivoTexto('muito-curto'));
});

// =====================================================================================================
grupo('Medidas anotadas');

teste('definirMedida só anota; lado inclinado aceita medida e não é desmentido por edições', () => {
  const e = novo(), antes = J(e.andares);
  M.definirMedida(e, M.chave('a1', 'banho', 2), { valor: 1.45, confirmada: true });
  assert.strictEqual(J(e.andares), antes);
  assert.deepStrictEqual(e.medidas['a1:banho:2'], { valor: 1.45, confirmada: true });
  assert.ok(M.esticar(e, 'a1', 'banho', 4, 2.25).ok);                             // deforma o chanfro
  assert.deepStrictEqual(e.medidas['a1:banho:2'], { valor: 1.45, confirmada: true });
  assert.deepStrictEqual(M.medida(e, 'a1', 'banho', 2), { comp: 1.72, valor: 1.45, confirmada: true, so: false, nota: '', eixo: null, texto: '1,45 m' });
  assert.strictEqual(M.medida(e, 'a1', 'sala', 0).texto, '≈ 5,00 m');
  M.definirMedida(e, 'a1:banho:2', null);
  assert.strictEqual(e.medidas['a1:banho:2'], undefined);
});
teste('medida confirmada que uma edição posterior altera deixa de valer como confirmada (o valor medido fica)', () => {
  const e = novo();
  assert.ok(M.esticar(e, 'a1', 'quarto', 0, 1.9).ok);                             // confirma a largura do quarto
  assert.ok(M.esticar(e, 'a1', 'quarto', 1, 1.9).ok);                             // e a altura
  let r = M.esticar(e, 'a1', 'banho', 4, 2.0);                                    // corte lá no leste: não atravessa o quarto
  assert.deepStrictEqual(r.desconfirmadas, []);
  assert.strictEqual(e.medidas['a1:quarto:0'].confirmada, true);
  r = M.moverParede(e, 'a1', 'sala', 2, 0.1, { modo: 'so-parede' });              // parede entre sala e quarto: o quarto perde 10 cm
  assert.deepStrictEqual(r.desconfirmadas, ['a1:quarto:0']);
  assert.strictEqual(comp(e, 'a1', 'quarto', 0), 1.8);
  assert.deepStrictEqual(e.medidas['a1:quarto:0'], { valor: 1.9, confirmada: false, desatualizada: true });
  assert.strictEqual(e.medidas['a1:quarto:1'].confirmada, true, 'a altura do quarto não mudou');
  assert.ok(M.esticar(e, 'a1', 'quarto', 0, 1.9).ok);                             // medir de novo volta a confirmar
  assert.deepStrictEqual(e.medidas['a1:quarto:0'], { valor: 1.9, confirmada: true });
});

teste('paredes opostas medidas com 1 cm de diferença: as duas continuam confirmadas (folga de 2 cm)', () => {
  const e = novo();
  assert.ok(M.esticar(e, 'a1', 'quarto', 0, 1.93).ok);                            // embaixo: 1,93
  let r = M.esticar(e, 'a1', 'quarto', 2, 1.94);                                  // em cima: 1,94 (o desenho é reto: os dois lados ficam com 1,94)
  assert.deepStrictEqual(r.desconfirmadas, []);
  assert.deepStrictEqual(e.medidas['a1:quarto:0'], { valor: 1.93, confirmada: true }, 'guarda o que a pessoa mediu');
  assert.strictEqual(comp(e, 'a1', 'quarto', 0), 1.94);
  assert.deepStrictEqual(M.medida(e, 'a1', 'quarto', 0), { comp: 1.94, valor: 1.93, confirmada: true, so: false, nota: '', eixo: 'x', texto: '1,93 m' });
  const s = M.serializar(e);
  assert.strictEqual(M.restaurar(BASE, s.geometria, s.anotacoes).medidas['a1:quarto:0'].confirmada, true, 'e continua assim depois de salvar e abrir');
  r = M.esticar(e, 'a1', 'quarto', 2, 1.96);                                      // 3 cm de diferença já não cabe na folga
  assert.deepStrictEqual(r.desconfirmadas, ['a1:quarto:0']);
});

teste('alternativas: lista os jeitos de aplicar a medida, do que menos desmente medidas confirmadas para o que mais desmente', () => {
  const e = novo();
  assert.ok(M.esticar(e, 'a2', 'sala_sup', 1, 4).ok);                             // largura da sala de cima confirmada: 4,00
  assert.ok(M.esticar(e, 'a1', 'quarto', 0, 1.85).ok);                            // largura do quarto confirmada: 1,85
  const antes = J(e);
  const alts = M.alternativas(e, 'a1', 'sala', 5, 4.2);                           // base da sala (1º andar): 4,00 → 4,20
  assert.strictEqual(J(e), antes, 'alternativas não mexe no estado');
  assert.ok(alts.length >= 3 && alts.every((x) => ['empurrar', 'so-parede'].includes(x.modo) && ['a', 'b'].includes(x.ponta) && typeof x.ambos === 'boolean'));
  for (let k = 1; k < alts.length; k++) assert.ok(!alts[k].ok || (alts[k - 1].ok && alts[k - 1].n <= alts[k].n), 'ordenado do melhor para o pior');
  // o padrão (empurrar, ponta auto, dois andares) levaria junto a parede da sala de cima e esticaria o quarto
  const padrao = alts.find((x) => x.modo === 'empurrar' && x.ponta === 'a' && x.ambos === true);
  assert.deepStrictEqual(padrao.desconfirmadas.slice().sort(), ['a1:quarto:0', 'a2:sala_sup:1']);
  // o melhor: só a parede entre sala e banho, só no 1º andar. Não desmente nada, e aplicar exatamente ele dá o prometido
  assert.deepStrictEqual(alts[0], { modo: 'so-parede', ponta: 'a', ambos: false, ok: true, delta: 0.2, desconfirmadas: [], n: 0 });
  const r = M.esticar(e, 'a1', 'sala', 5, 4.2, alts[0]);
  assert.ok(r.ok); assert.deepStrictEqual(r.desconfirmadas, []); assert.strictEqual(comp(e, 'a1', 'sala', 5), 4.2);
  assert.strictEqual(e.medidas['a2:sala_sup:1'].confirmada, true); assert.strictEqual(e.medidas['a1:quarto:0'].confirmada, true);
  // quando as medidas não cabem juntas (esse lado da sala = largura do quarto + parede, e o banho logo depois), todo jeito desmente alguma
  const f = novo();
  assert.ok(M.esticar(f, 'a1', 'banho', 4, 1.9).ok); assert.ok(M.esticar(f, 'a1', 'quarto', 0, 1.85).ok);
  const briga = M.alternativas(f, 'a1', 'sala', 3, 2.2);
  assert.ok(briga.length >= 3 && briga.every((x) => x.ok && x.n === 1), J(briga.map((x) => x.n)));
  // medida impossível: todos os jeitos vêm com ok:false e o motivo
  const ruins = M.alternativas(e, 'a1', 'sala', 3, 0.03);
  assert.ok(ruins.length > 0 && ruins.every((x) => x.ok === false && x.motivo === 'muito-curto' && typeof x.texto === 'string'));
  assert.ok(M.alternativas(e, 'a1', 'banho', 2, 2).every((x) => x.motivo === 'inclinado'));
});

// =====================================================================================================
grupo('Desfazer e refazer');

teste('guardar → desfazer → refazer devolvem cópias dos estados certos', () => {
  const h = M.Historico(), e = novo();
  assert.strictEqual(h.podeDesfazer(), false); assert.strictEqual(h.podeRefazer(), false);
  assert.strictEqual(h.desfazer(e), null); assert.strictEqual(h.refazer(e), null);
  const s0 = J(e);
  h.guardar(e); assert.ok(M.esticar(e, 'a1', 'sala', 5, 4.5).ok); const s1 = J(e);
  h.guardar(e); assert.ok(M.moverParede(e, 'a1', 'sala', 2, 0.1, { modo: 'so-parede' }).ok); const s2 = J(e);
  assert.strictEqual(h.podeDesfazer(), true); assert.strictEqual(h.podeRefazer(), false);
  let v = h.desfazer(e); assert.strictEqual(J(v), s1); assert.notStrictEqual(v, e);
  assert.strictEqual(h.podeRefazer(), true);
  let u = h.desfazer(v); assert.strictEqual(J(u), s0);
  assert.strictEqual(h.podeDesfazer(), false); assert.strictEqual(h.desfazer(u), null);
  let w = h.refazer(u); assert.strictEqual(J(w), s1);
  w = h.refazer(w); assert.strictEqual(J(w), s2);
  assert.strictEqual(h.podeRefazer(), false); assert.strictEqual(h.refazer(w), null);
  assert.strictEqual(J(h.desfazer(w)), s1, 'depois de refazer dá para desfazer de novo');
});
teste('o histórico guarda cópias: mexer no estado depois não muda o que foi guardado', () => {
  const h = new M.Historico(), e = novo(), s0 = J(e);
  h.guardar(e);
  M.cadaPonto(M.andar(e, 'a1'), (p) => { p[0] += 1; });
  const v = h.desfazer(e);
  assert.strictEqual(J(v), s0);
  v.andares[0].comodos[0].pts[1][0] = 55;
  const w = h.refazer(v);
  assert.strictEqual(w.andares[0].comodos[0].pts[1][0], 1, 'o que está guardado não muda quando mexem no que saiu');
  assert.strictEqual(h.desfazer(w).andares[0].comodos[0].pts[1][0], 55);
});
teste('guardar depois de desfazer apaga o refazer; o limite descarta os mais antigos', () => {
  const h = M.Historico(3), e = novo();
  for (let k = 1; k <= 5; k++) { h.guardar(e); assert.ok(M.esticar(e, 'a1', 'sala', 5, 4 + k / 10).ok); }
  let v = e, n = 0, ultimo = null;
  for (;;) { const d = h.desfazer(v); if (!d) break; v = d; ultimo = d; n++; }
  assert.strictEqual(n, 3, 'limite de 3');
  assert.strictEqual(comp(ultimo, 'a1', 'sala', 5), 4.2);
  assert.strictEqual(h.podeRefazer(), true);
  h.guardar(v); assert.strictEqual(h.podeRefazer(), false);
});
teste('desfazer nunca apaga observação escrita depois (as observações são sempre as atuais)', () => {
  const h = M.Historico(), e = novo();
  M.obsAdicionar(e, 'a1', 'sala', 'antes de mexer');
  h.guardar(e); assert.ok(M.esticar(e, 'a1', 'sala', 5, 4.5).ok);
  M.obsAdicionar(e, 'a1', 'quarto', 'escrita depois de mexer na parede');
  const v = h.desfazer(e);
  assert.strictEqual(comp(v, 'a1', 'sala', 5), 4);
  assert.strictEqual(v.medidas['a1:sala:5'], undefined, 'a medida confirmada volta junto com a planta');
  assert.deepStrictEqual(M.obsListar(v).map((x) => x.nota.texto).sort(), ['antes de mexer', 'escrita depois de mexer na parede']);
  M.obsAdicionar(v, 'a1', 'banho', 'mais uma');
  const w = h.refazer(v);
  assert.strictEqual(comp(w, 'a1', 'sala', 5), 4.5);
  assert.strictEqual(M.obsListar(w).length, 3);
});
teste('cópia guardada antes de uma operação recusada não gasta um toque no Desfazer', () => {
  const h = M.Historico(), e = novo();
  h.guardar(e); assert.ok(M.esticar(e, 'a1', 'sala', 5, 4.5).ok);
  h.guardar(e); assert.strictEqual(M.esticar(e, 'a1', 'sala', 5, 0.1).ok, false);
  h.guardar(e); assert.strictEqual(M.esticar(e, 'a1', 'banho', 2, 3).ok, false);
  const v = h.desfazer(e);
  assert.strictEqual(comp(v, 'a1', 'sala', 5), 4, 'um toque só volta a última mudança de verdade');
  assert.strictEqual(h.desfazer(v), null);
});

// =====================================================================================================
grupo('Observações');

teste('adicionar, editar, remover, listar e contar', () => {
  const e = novo();
  assert.strictEqual(M.obsContar(e, 'a1', 'sala'), 0); assert.deepStrictEqual(M.obsListar(e), []);
  const n1 = M.obsAdicionar(e, 'a1', 'sala', '  trocar o piso  ');
  assert.ok(/^n\d+$/.test(n1.id)); assert.strictEqual(n1.texto, 'trocar o piso'); assert.strictEqual(n1.editada, null);
  assert.ok(!isNaN(Date.parse(n1.criada)));
  const n2 = M.obsAdicionar(e, 'a1', 'sala', 'tomada atrás do sofá');
  const n3 = M.obsAdicionar(e, 'a1', 'varanda', 'rede aqui');
  const n4 = M.obsAdicionar(e, 'a2', 'terraco', 'ombrelone');
  assert.strictEqual(new Set([n1.id, n2.id, n3.id, n4.id]).size, 4, 'ids únicos mesmo no mesmo milissegundo');
  assert.strictEqual(M.obsAdicionar(e, 'a1', 'sala', '   '), null, 'texto vazio não vira nota');
  assert.deepStrictEqual(Object.keys(e.obs).sort(), ['a1:sala', 'a1:varanda', 'a2:terraco']);
  assert.strictEqual(M.obsContar(e, 'a1', 'sala'), 2); assert.strictEqual(M.obsContar(e, 'a1', 'varanda'), 1);
  assert.strictEqual(M.obsContar(e, 'a1', 'quarto'), 0); assert.strictEqual(M.obsContar(e, 'a1'), 3); assert.strictEqual(M.obsContar(e), 4);
  const todas = M.obsListar(e);
  assert.deepStrictEqual(todas.map((x) => x.nota.id), [n4.id, n3.id, n2.id, n1.id], 'mais recentes primeiro');
  assert.deepStrictEqual(todas[0], { andarId: 'a2', regiaoId: 'terraco', nomeRegiao: 'TERRAÇO', nomeAndar: '2º andar', nota: n4 });
  assert.deepStrictEqual(M.obsListar(e, 'a1').map((x) => x.regiaoId), ['varanda', 'sala', 'sala']);
  assert.deepStrictEqual(M.obsListar(e, 'a1', 'sala').map((x) => x.nota.texto), ['tomada atrás do sofá', 'trocar o piso']);
  M.obsAdicionar(e, 'a1', 'banho', 'box novo');
  assert.strictEqual(M.obsListar(e, 'a1', 'banho')[0].nomeRegiao, 'BANHO SOCIAL', 'nome sem quebra de linha');
  // ordem por data de criação, não por ordem de gravação
  e.obs['a1:sala'][0].criada = '2031-01-01T00:00:00.000Z';
  assert.strictEqual(M.obsListar(e)[0].nota.id, n1.id);
  // editar
  const ed = M.obsEditar(e, 'a1', 'sala', n2.id, 'tomada atrás do sofá, 2 pontos');
  assert.strictEqual(ed.texto, 'tomada atrás do sofá, 2 pontos'); assert.ok(!isNaN(Date.parse(ed.editada)));
  assert.strictEqual(e.obs['a1:sala'][1].texto, 'tomada atrás do sofá, 2 pontos');
  assert.strictEqual(M.obsEditar(e, 'a1', 'sala', 'n0', 'x'), null);
  assert.strictEqual(M.obsEditar(e, 'a1', 'sala', n1.id, '  '), null, 'editar para vazio não apaga');
  assert.strictEqual(e.obs['a1:sala'][0].texto, 'trocar o piso');
  // remover
  assert.strictEqual(M.obsRemover(e, 'a1', 'sala', n1.id), true);
  assert.strictEqual(M.obsRemover(e, 'a1', 'sala', n1.id), false);
  assert.strictEqual(M.obsContar(e, 'a1', 'sala'), 1);
  assert.strictEqual(M.obsRemover(e, 'a1', 'sala', n2.id), true);
  assert.strictEqual(e.obs['a1:sala'], undefined, 'lista vazia some do estado');
  assert.strictEqual(M.obsContar(e), 3);
});
teste('observações não mudam com edições de parede e vice-versa', () => {
  const e = novo();
  M.obsAdicionar(e, 'a1', 'sala', 'nota'); const obs = J(e.obs), geo = J(e.andares);
  assert.ok(M.esticar(e, 'a1', 'sala', 5, 4.5).ok); assert.strictEqual(J(e.obs), obs);
  const g2 = J(e.andares); M.obsAdicionar(e, 'a1', 'quarto', 'outra'); assert.strictEqual(J(e.andares), g2); assert.notStrictEqual(g2, geo);
});

// =====================================================================================================
grupo('serializar e restaurar');

function estadoMexido() {
  const e = novo();
  assert.ok(M.esticar(e, 'a1', 'sala', 5, 4.42).ok);
  assert.ok(M.esticar(e, 'a1', 'sala', 5, 4.6, { ponta: 'b' }).ok);            // mexe na âncora
  assert.ok(M.moverParede(e, 'a1', 'sala', 2, 0.1, { modo: 'so-parede' }).ok);
  assert.ok(M.esticar(e, 'a1', 'quarto', 1, 1.9).ok);
  assert.ok(M.moverParede(e, 'a1', 'quarto', 2, 0.05, { modo: 'so-parede' }).ok);   // desmente a altura do quarto
  M.definirMedida(e, 'a1:banho:2', { valor: 1.45, confirmada: true });
  M.obsAdicionar(e, 'a1', 'sala', 'trocar o piso'); M.obsAdicionar(e, 'a2', 'terraco', 'ombrelone "grande"\ncom duas linhas');
  return e;
}
teste('serializar → restaurar é ida e volta exata (inclusive passando por JSON)', () => {
  const e = estadoMexido(), s = M.serializar(e);
  assert.deepStrictEqual(Object.keys(s), ['geometria', 'anotacoes']);
  assert.deepStrictEqual(Object.keys(s.geometria), ['versaoBase', 'andares', 'ancora']);
  assert.deepStrictEqual(Object.keys(s.anotacoes), ['medidas', 'obs']);
  assert.strictEqual(e.medidas['a1:quarto:1'].desatualizada, true);
  const v = M.restaurar(BASE, s.geometria, s.anotacoes);
  assert.deepStrictEqual(v, e);
  const fio = JSON.parse(JSON.stringify(s));
  assert.deepStrictEqual(M.restaurar(BASE, fio.geometria, fio.anotacoes), e);
  assert.deepStrictEqual(M.serializar(v), s);
  s.geometria.andares[0].comodos[0].pts[0][0] = 123; s.anotacoes.obs['a1:sala'][0].texto = 'x';
  assert.notStrictEqual(e.andares[0].comodos[0].pts[0][0], 123, 'serializar devolve cópias');
  assert.strictEqual(e.obs['a1:sala'][0].texto, 'trocar o piso');
  assert.ok(J(s).length < 256 * 1024);
});
teste('restaurar sem nada salvo abre a base', () => {
  assert.deepStrictEqual(M.restaurar(BASE, null, null), novo());
  assert.deepStrictEqual(M.restaurar(BASE), novo());
});
teste('restaurar só com anotações (geometria perdida) mantém as observações e não mente nas medidas', () => {
  const e = estadoMexido(), s = M.serializar(e);
  const v = M.restaurar(BASE, null, s.anotacoes);
  assert.deepStrictEqual(v.andares, BASE.andares);
  assert.deepStrictEqual(v.obs, e.obs);
  assert.deepStrictEqual(v.medidas['a1:sala:5'], { valor: 4.6, confirmada: false, desatualizada: true }, 'o desenho voltou a 4,00: a medida fica guardada mas sem o ✓');
  assert.deepStrictEqual(v.medidas['a1:banho:2'], { valor: 1.45, confirmada: true }, 'anotação de lado inclinado continua');
});
teste('restaurar com versão de base diferente usa a base nova, mantém as observações e descarta medidas e decoração da outra base', () => {
  const e = estadoMexido(); e.deco = { v: 1, cores: { sala: '#fff' } };
  const s = M.serializar(e);
  assert.deepStrictEqual(Object.keys(s.anotacoes.medidas).sort(), ['a1:banho:2', 'a1:quarto:1', 'a1:sala:5']); assert.ok(Object.values(s.anotacoes.medidas).every((m) => m.b === 1), 'cada medida salva leva a versão da base');
  assert.strictEqual(s.anotacoes.deco.base, 1, 'a decoração salva leva a versão da base');
  const base2 = M.clonar(BASE); base2.versao = 2; base2.andares[0].comodos[0].pts[4][0] = 4.1; base2.andares[0].comodos[0].pts[5][0] = 4.1;
  const v = M.restaurar(base2, s.geometria, s.anotacoes);
  assert.strictEqual(v.versaoBase, 2);
  assert.deepStrictEqual(v.andares, base2.andares);
  assert.deepStrictEqual(v.ancora, [0, 0]);
  assert.deepStrictEqual(v.obs, e.obs, 'as observações são por cômodo: ficam todas');
  assert.deepStrictEqual(v.medidas, {}, 'medida anotada em outra base não vale: o lado de mesmo número já não é a mesma parede');
  assert.strictEqual(v.deco, null, 'decoração de outra base não serve');
  // na MESMA base tudo volta (medidas e decoração), e o que for salvo de novo leva a marca da base atual
  const mesma = M.restaurar(BASE, s.geometria, s.anotacoes);
  assert.deepStrictEqual(mesma.medidas, e.medidas); assert.deepStrictEqual(mesma.deco, e.deco);
  const s2 = M.serializar(v);
  assert.deepStrictEqual(s2.anotacoes.medidas, {}); assert.strictEqual(s2.anotacoes.deco, undefined);
  // medida já com a marca da base nova entra; sem marca nenhuma (documento de antes das marcas) fica de fora
  const w = M.restaurar(base2, null, { medidas: { 'a1:sala:0': { valor: 5, confirmada: true, b: 2 }, 'a1:sala:1': { valor: 2, confirmada: true, so: true, b: 2 }, 'a1:sala:2': { valor: 2, confirmada: true }, 'a1:sala:3': { valor: 2, confirmada: true, b: 1 } }, obs: {} });
  assert.deepStrictEqual(w.medidas, { 'a1:sala:0': { valor: 5, confirmada: true }, 'a1:sala:1': { valor: 2, confirmada: true, so: true } });
});
teste('restaurar aguenta lixo e nunca perde observações', () => {
  const obs = { 'a1:sala': [{ id: 'n1', texto: 'uma', criada: '2026-01-01T00:00:00.000Z', editada: null }], 'a1:comodo_que_sumiu': [{ id: 'n2', texto: 'órfã', criada: '2026-01-02T00:00:00.000Z', editada: null }],
    'a2:terraco': 'nota antiga em texto puro', 'a1:quarto': [{ texto: 'sem id' }, null, { id: 'n9' }, 7] };
  for (const geo of [undefined, null, 'lixo', 42, [], {}, { versaoBase: 1 }, { versaoBase: 1, andares: 'x' }, { versaoBase: 1, andares: [] }, { versaoBase: 1, andares: [{ id: 'a1' }, { id: 'a2' }] },
    { versaoBase: 1, andares: [{ id: 'a2', comodos: [] }, { id: 'a1', comodos: [] }] }, { versaoBase: 1, andares: [{ id: 'a1', comodos: [{ id: 'sala', pts: [[0, 0], ['a', 1]] }] }, { id: 'a2', comodos: [] }] }]) {
    const v = M.restaurar(BASE, geo, { medidas: { 'a1:sala:0': { valor: 5, confirmada: true, b: BASE.versao }, 'ruim': 3, 'a1:sala:1': { valor: 'x', b: BASE.versao }, 'a1:sala:2': { valor: 2, confirmada: true }, 'a1:sala:3': { valor: 2, confirmada: true, b: 'x' } }, obs });
    assert.deepStrictEqual(v.andares, BASE.andares, 'geometria ruim → base: ' + J(geo));
    assert.deepStrictEqual(M.obsListar(v).map((x) => x.nota.texto).sort(), ['nota antiga em texto puro', 'sem id', 'uma', 'órfã']);
    assert.strictEqual(M.obsListar(v, 'a1', 'comodo_que_sumiu')[0].nomeRegiao, 'comodo_que_sumiu');
    assert.ok(M.obsListar(v).every((x) => typeof x.nota.id === 'string' && x.nota.id.length > 1));
    assert.deepStrictEqual(v.medidas, { 'a1:sala:0': { valor: 5, confirmada: true } }, 'só entra a medida boa e marcada com esta base');
  }
  for (const an of [undefined, null, 'lixo', 3, [], { medidas: null, obs: null }, { medidas: 'x', obs: 7 }]) {
    const v = M.restaurar(BASE, null, an);
    assert.deepStrictEqual(v.medidas, {}); assert.deepStrictEqual(v.obs, {});
  }
  // dá para continuar editando depois de restaurar
  const v = M.restaurar(BASE, null, { obs });
  assert.ok(M.esticar(v, 'a1', 'sala', 5, 4.5).ok); assert.ok(M.obsAdicionar(v, 'a1', 'sala', 'nova'));
  assert.strictEqual(M.obsContar(v, 'a1', 'sala'), 2);
});

// =====================================================================================================
grupo('ler e formatar (padrão brasileiro)');

teste('ler aceita vírgula, ponto, unidade e centímetros', () => {
  const casos = [['3,4', 3.4], ['3.40', 3.4], ['3,40 m', 3.4], ['340', 3.4], ['340 cm', 3.4], ['3,40m', 3.4], [' 3,4 ', 3.4], ['3,425', 3.425], ['3.4 M', 3.4], ['3,4 metros', 3.4],
    ['1 metro', 1], ['340cm', 3.4], ['3400 mm', 3.4], ['85 cm', 0.85], ['0,85', 0.85], [',85', 0.85], ['85', 0.85], ['20', 20], ['20,5', 0.205], ['21', 0.21], ['12', 12], ['12 m', 12], ['150', 1.5],
    ['3m40', 3.4], ['3 m 05', 3.05], ['≈ 3,40 m', 3.4], ['3,40 m.', 3.4], ['40 centímetros', 0.4], [3.4, 3.4], [340, 3.4]];
  for (const [t, v] of casos) assert.strictEqual(M.ler(t), v, `ler(${J(t)})`);
});
teste('ler devolve null para lixo', () => {
  for (const t of ['', '   ', 'abc', 'três', '3,4,5', '3 4', '-3', '0', '0,0', '3,4 km', 'm', '1e3', '3..4', '3,', 'NaN', null, undefined, {}, [], NaN, Infinity, -2, true]) assert.strictEqual(M.ler(t), null, `ler(${J(t)})`);
});
teste('formatar usa vírgula e duas casas; ler(formatar(x)) volta ao valor', () => {
  assert.strictEqual(M.formatar(3.4), '3,40 m'); assert.strictEqual(M.formatar(3), '3,00 m'); assert.strictEqual(M.formatar(0.85), '0,85 m');
  assert.strictEqual(M.formatar(12.345), '12,35 m'); assert.strictEqual(M.formatar(2.675), '2,68 m'); assert.strictEqual(M.formatar(1.005), '1,01 m');
  assert.strictEqual(M.formatar(1.414), '1,41 m'); assert.strictEqual(M.formatar(0), '0,00 m');
  assert.strictEqual(M.formatar(NaN), '—'); assert.strictEqual(M.formatar(undefined), '—'); assert.strictEqual(M.formatar('3'), '—');
  for (const v of [0.3, 0.85, 1, 2.75, 3.42, 7.2, 12.05, 19.99]) assert.strictEqual(M.ler(M.formatar(v)), v);
  assert.strictEqual(M.formatarArea(12.44), '12,4 m²'); assert.strictEqual(M.formatarArea(3.4225), '3,4 m²');
});

// =====================================================================================================
// Bateria nos dados reais (js/dados.js, do agente D), se já existir
function carregarDadosReais() {
  const arq = path.join(__dirname, '..', 'js', 'dados.js');
  if (!fs.existsSync(arq)) return null;
  const caixa = { console };
  caixa.window = caixa; caixa.self = caixa;
  vm.createContext(caixa);
  vm.runInContext(fs.readFileSync(arq, 'utf8'), caixa, { filename: arq });
  const base = caixa.Planta && caixa.Planta.BASE;
  return base ? JSON.parse(JSON.stringify(base)) : null;
}
function conferirSoParede(antes, depois) {              // invariantes que valem para qualquer 'so-parede' aceito
  for (const a0 of antes.andares) {
    const a1 = M.andar(depois, a0.id);
    for (const reg0 of M.regioes(a0)) {
      const reg1 = M.regiao(a1, reg0.id), L0 = M.lados(reg0), L1 = M.lados(reg1), onde = `${a0.id}:${reg0.id}`;
      L0.forEach((l0, i) => {
        if (l0.eixo) assert.strictEqual(L1[i].eixo, l0.eixo, `${onde}:${i} deixou de ser reto`);
        if (L1[i].comp < l0.comp - 1e-9) assert.ok(L1[i].comp >= M.MIN_LADO - 1e-9, `${onde}:${i} ficou com ${L1[i].comp}`);
      });
      assert.ok(areaAssinada(reg1.pts) * areaAssinada(reg0.pts) > 0, onde + ' mudou de orientação');
    }
    const P0 = listar(a0), P1 = listar(a1), rig = new Map();
    P0.forEach((x, k) => { if (ehRigido(x)) { if (!rig.has(x.dono)) rig.set(x.dono, []); rig.get(x.dono).push([x.p, P1[k].p]); } });
    rig.forEach((pares, dono) => {
      if (pares.length === 2) perto(tamanho(pares.map((p) => p[1])), tamanho(pares.map((p) => p[0])), 0.002, `${a0.id} ${dono.id} mudou de tamanho`);
    });
  }
}

grupo('Dados reais (js/dados.js)');
const REAL = (() => { try { return carregarDadosReais(); } catch (e) { console.log('  (não consegui carregar js/dados.js: ' + e.message + ')'); return null; } })();
if (!REAL) console.log('  (js/dados.js ainda não existe ou não define Planta.BASE: bateria pulada)');
else {
  const lista = [];
  const e0 = M.novoEstado(REAL);
  for (const a of e0.andares) for (const reg of M.regioes(a)) M.lados(reg).forEach((l) => lista.push({ a: a.id, reg: reg.id, i: l.i, eixo: l.eixo, comp: l.comp }));
  const retos = lista.filter((x) => x.eixo), inclinados = lista.filter((x) => !x.eixo);
  const ids = e0.andares.map((a) => a.id);
  console.log(`  ${e0.andares.length} andares, ${e0.andares.reduce((n, a) => n + M.regioes(a).length, 0)} regiões, ${retos.length} lados retos, ${inclinados.length} inclinados, âncora ${J(e0.ancora)}`);

  teste('estrutura: toda região tem centro dentro, área positiva e normais para fora', () => {
    for (const a of e0.andares) for (const reg of M.regioes(a)) {
      const c = M.centro(reg);
      assert.ok(M.contem(reg, c[0], c[1]), `${a.id}:${reg.id} centro fora`);
      assert.ok(M.area(reg) > 0.3, `${a.id}:${reg.id} área`);
      M.lados(reg).forEach((l) => {
        const n = M.normalFora(reg, l.i), mx = (l.a[0] + l.b[0]) / 2, my = (l.a[1] + l.b[1]) / 2;
        assert.ok(!M.contem(reg, mx + n[0] * 0.03, my + n[1] * 0.03) && M.contem(reg, mx - n[0] * 0.03, my - n[1] * 0.03), `${a.id}:${reg.id}:${l.i} normal`);
      });
    }
    const s = M.serializar(e0);
    assert.deepStrictEqual(M.restaurar(REAL, s.geometria, s.anotacoes), e0);
    console.log(`         geometria ${J(s.geometria).length} bytes em JSON`);
  });

  const rel = { empurrar: { ok: 0, falhas: [] }, soParedeEsticar: { ok: 0, recusas: [], falhas: [] }, soParedeMover: { ok: 0, recusas: [], falhas: [] }, inclinados: { ok: 0, falhas: [] } };
  teste(`'empurrar': esticar +0,10 m em cada um dos ${retos.length} lados retos (cópia do estado, dois andares)`, () => {
    for (const x of retos) {
      const e = M.clonar(e0), antes = M.clonar(e0), nome = M.chave(x.a, x.reg, x.i);
      try {
        const corte = corteEsperado(e, x.a, x.reg, x.i, 0.10);
        const r = M.esticar(e, x.a, x.reg, x.i, r3(x.comp + 0.10), { modo: 'empurrar', ponta: 'auto', ambos: true });
        assert.strictEqual(r.ok, true, 'recusado: ' + r.motivo);
        assert.ok(Math.abs(comp(e, x.a, x.reg, x.i) - (x.comp + 0.10)) < 0.001, 'medida não atingida');
        assert.strictEqual(r.ponta, corte.ponta);
        conferirCorte(antes, e, { ...corte, andares: ids });
        assert.deepStrictEqual(e.medidas[nome], { valor: r3(x.comp + 0.10), confirmada: true });
        const andou = e.andares.map((a, k) => { const p1 = a.escadas[0].caixas[0].pts[0], p0 = antes.andares[k].escadas[0].caixas[0].pts[0]; return [r3(p1[0] - p0[0]), r3(p1[1] - p0[1])]; });
        andou.forEach((d) => assert.deepStrictEqual(d, andou[0], 'a escada andou diferente nos dois andares'));
        if (andou[0][0] || andou[0][1]) rel.empurrar.escada = (rel.empurrar.escada || 0) + 1;
        rel.empurrar.ok++;
      } catch (err) { rel.empurrar.falhas.push(nome + ' → ' + String(err.message).split('\n')[0]); }
    }
    console.log(`         passaram ${rel.empurrar.ok} de ${retos.length} (em ${rel.empurrar.escada || 0} deles a escada andou, igual nos dois andares)`);
    rel.empurrar.falhas.forEach((f) => console.log('         FALHA ' + f));
    assert.strictEqual(rel.empurrar.falhas.length, 0);
  });
  teste("'empurrar' só no próprio andar (ambos:false): o outro andar fica idêntico", () => {
    let n = 0;
    for (const x of retos) {
      const e = M.clonar(e0), antes = M.clonar(e0), corte = corteEsperado(e, x.a, x.reg, x.i, 0.10);
      assert.ok(M.esticar(e, x.a, x.reg, x.i, r3(x.comp + 0.10), { ambos: false }).ok);
      conferirCorte(antes, e, { ...corte, andares: [x.a] }); n++;
    }
    console.log(`         passaram ${n} de ${retos.length}`);
  });
  teste(`'so-parede': esticar +0,10 m em cada lado reto`, () => {
    for (const x of retos) {
      const e = M.clonar(e0), antes = M.clonar(e0), nome = M.chave(x.a, x.reg, x.i);
      try {
        const r = M.esticar(e, x.a, x.reg, x.i, r3(x.comp + 0.10), { modo: 'so-parede' });
        if (!r.ok) { assert.strictEqual(J(e), J(antes), 'recusa mexeu no estado'); rel.soParedeEsticar.recusas.push(nome + ' (' + r.motivo + ')'); continue; }
        assert.ok(Math.abs(comp(e, x.a, x.reg, x.i) - (x.comp + 0.10)) < 0.001, 'medida não atingida');
        conferirSoParede(antes, e);
        rel.soParedeEsticar.ok++;
      } catch (err) { rel.soParedeEsticar.falhas.push(nome + ' → ' + String(err.message).split('\n')[0]); }
    }
    console.log(`         aceitos e conferidos ${rel.soParedeEsticar.ok} de ${retos.length}; recusados (estado intacto) ${rel.soParedeEsticar.recusas.length}${rel.soParedeEsticar.recusas.length ? ': ' + rel.soParedeEsticar.recusas.join(', ') : ''}`);
    rel.soParedeEsticar.falhas.forEach((f) => console.log('         FALHA ' + f));
    assert.strictEqual(rel.soParedeEsticar.falhas.length, 0);
  });
  teste(`'so-parede': moverParede +0,05 e −0,05 em cada lado reto, e ida e volta`, () => {
    for (const x of retos) for (const d of [0.05, -0.05]) {
      const e = M.clonar(e0), antes = M.clonar(e0), nome = M.chave(x.a, x.reg, x.i) + (d > 0 ? ' +' : ' −');
      try {
        const f0 = lado(e, x.a, x.reg, x.i).fixo, n = M.normalFora(M.regiao(M.andar(e, x.a), x.reg), x.i);
        const r = M.moverParede(e, x.a, x.reg, x.i, d, { modo: 'so-parede' });
        if (!r.ok) { assert.strictEqual(J(e), J(antes), 'recusa mexeu no estado'); rel.soParedeMover.recusas.push(nome + ' (' + r.motivo + ')'); continue; }
        perto(lado(e, x.a, x.reg, x.i).fixo, r3(f0 + d * (n[0] + n[1])), 1e-9, 'a parede não andou o pedido');
        conferirSoParede(antes, e);
        const v = M.moverParede(e, x.a, x.reg, x.i, -d, { modo: 'so-parede' });
        assert.ok(v.ok, 'a volta foi recusada: ' + v.motivo);
        const dif = [];
        e.andares.forEach((an, ai) => { for (const g of Object.keys(an)) if (Array.isArray(an[g])) an[g].forEach((it, k) => {
          const de = antes.andares[ai][g][k];
          if (J(it) === J(de)) return;
          const inclinada = g === 'aberturas' && Math.abs(de.pts[0][0] - de.pts[1][0]) > 5e-4 && Math.abs(de.pts[0][1] - de.pts[1][1]) > 5e-4;
          if (inclinada && it.pts.every((pt, m) => Math.abs(pt[0] - de.pts[m][0]) <= 0.002 && Math.abs(pt[1] - de.pts[m][1]) <= 0.002)) return;   // reencaixe arredonda ao milímetro
          if (g === 'moveis' || g === 'rotulos') { rel.soParedeMover.moveis = (rel.soParedeMover.moveis || new Set()).add(it.id); return; }
          dif.push(`${an.id}/${g}/${it.id}`);
        }); });
        assert.deepStrictEqual(dif, [], 'ida e volta não fechou');
        rel.soParedeMover.ok++;
      } catch (err) { rel.soParedeMover.falhas.push(nome + ' → ' + String(err.message).split('\n')[0]); }
    }
    console.log(`         aceitos e conferidos ${rel.soParedeMover.ok} de ${retos.length * 2}; recusados (estado intacto) ${rel.soParedeMover.recusas.length}${rel.soParedeMover.recusas.length ? ': ' + rel.soParedeMover.recusas.join(', ') : ''}`);
    if (rel.soParedeMover.moveis) console.log(`         (paredes, portas, janelas, guardas e escadas voltam exatamente; móveis e legendas que ficaram a menos de 6 cm / dentro da parede passam a acompanhá-la e não voltam ao lugar: ${[...rel.soParedeMover.moveis].join(', ')})`);
    rel.soParedeMover.falhas.forEach((f) => console.log('         FALHA ' + f));
    assert.strictEqual(rel.soParedeMover.falhas.length, 0);
  });
  teste(`'empurrar': moverParede +0,05 e −0,05 em cada lado reto segue a regra do corte`, () => {
    let n = 0; const recusas = [];
    for (const x of retos) for (const d of [0.05, -0.05]) {
      const e = M.clonar(e0), antes = M.clonar(e0);
      const L = lado(e, x.a, x.reg, x.i), nrm = M.normalFora(M.regiao(M.andar(e, x.a), x.reg), x.i), p = L.eixo === 'x' ? 1 : 0;
      const r = M.moverParede(e, x.a, x.reg, x.i, d, { modo: 'empurrar' });
      if (!r.ok) { assert.strictEqual(J(e), J(antes)); recusas.push(M.chave(x.a, x.reg, x.i) + ' (' + r.motivo + ')'); continue; }
      conferirCorte(antes, e, { q: p, c: L.fixo, s: nrm[p], D: r3(nrm[p] * d), andares: ids, encolhe: d < 0 }); n++;
    }
    console.log(`         passaram ${n} de ${retos.length * 2}; recusados ${recusas.length}${recusas.length ? ': ' + recusas.join(', ') : ''}`);
  });
  teste(`lados inclinados (${inclinados.length}): recusam esticar/mover com 'inclinado' e aceitam medida anotada`, () => {
    for (const x of inclinados) {
      const e = M.clonar(e0), antes = J(e);
      assert.deepStrictEqual([M.esticar(e, x.a, x.reg, x.i, x.comp + 0.1).motivo, M.moverParede(e, x.a, x.reg, x.i, 0.1).motivo], ['inclinado', 'inclinado']);
      assert.strictEqual(J(e), antes);
      M.definirMedida(e, M.chave(x.a, x.reg, x.i), { valor: x.comp + 0.1, confirmada: true });
      assert.strictEqual(M.medida(e, x.a, x.reg, x.i).valor, r3(x.comp + 0.1));
      rel.inclinados.ok++;
    }
    console.log(`         passaram ${rel.inclinados.ok} de ${inclinados.length}`);
  });
  // ---- a planta "de verdade" é a base com algumas correções; a pessoa digita a medida verdadeira de cada lado reto ----
  function digitarTudo(correcoes, comAlternativas) {
    const verdade = M.clonar(e0);
    for (const [a, reg, i, d, op] of correcoes) assert.ok(M.esticar(verdade, a, reg, i, r3(comp(verdade, a, reg, i) + d), op || {}).ok, `correção ${reg}:${i}`);
    const alvo = {}; retos.forEach((x) => { alvo[M.chave(x.a, x.reg, x.i)] = comp(verdade, x.a, x.reg, x.i); });
    const errados = (e) => retos.filter((x) => Math.abs(comp(e, x.a, x.reg, x.i) - alvo[M.chave(x.a, x.reg, x.i)]) > 0.0011).map((x) => M.chave(x.a, x.reg, x.i));
    const e = M.clonar(e0), h = M.Historico(1000), res = { noComeco: errados(e).length, passadas: 0, edicoes: 0, recusas: 0, desmentidas: 0 };
    for (let p = 1; p <= 6; p++) {
      let mexeu = 0;
      for (const x of retos) {
        const k = M.chave(x.a, x.reg, x.i), m = e.medidas[k];
        if (m && m.confirmada && Math.abs(comp(e, x.a, x.reg, x.i) - alvo[k]) <= 0.0011) continue;
        h.guardar(e);
        const jeito = comAlternativas ? M.alternativas(e, x.a, x.reg, x.i, alvo[k])[0] : {};      // {} = tudo no padrão: empurrar, ponta auto, dois andares
        const r = M.esticar(e, x.a, x.reg, x.i, alvo[k], jeito && jeito.ok ? jeito : {});
        res.edicoes++;
        if (!r.ok) { res.recusas++; continue; }
        if (r.delta) mexeu++;
        res.desmentidas += r.desconfirmadas.length;
      }
      res.passadas = p;
      if (!mexeu) break;
    }
    // o que tem de valer SEMPRE, convergindo ou não
    for (const a of e.andares) for (const reg of M.regioes(a)) {
      assert.ok(areaAssinada(reg.pts) * areaAssinada(M.regiao(M.andar(e0, a.id), reg.id).pts) > 0, `${a.id}:${reg.id} virou do avesso`);
      M.lados(reg).forEach((l, i) => { if (lado(e0, a.id, reg.id, i).eixo) assert.strictEqual(l.eixo, lado(e0, a.id, reg.id, i).eixo, `${a.id}:${reg.id}:${i} entortou`); });
    }
    for (const k of Object.keys(e.medidas)) if (e.medidas[k].confirmada) { const c = M.lerChave(k); perto(comp(e, c.andarId, c.regiaoId, c.i), e.medidas[k].valor, 0.0201, k + ' confirmada mas diferente do desenho'); }
    res.faltam = errados(e); res.confirmadas = Object.values(e.medidas).filter((m) => m.confirmada).length;
    let v = e; for (;;) { const d = h.desfazer(v); if (!d) break; v = d; }
    assert.strictEqual(J(v.andares), J(e0.andares), 'desfazer tudo não voltou ao começo');
    assert.deepStrictEqual(v.medidas, {});
    return res;
  }
  const resumo = (r) => `${r.noComeco} lados errados no começo; ${r.edicoes} medidas digitadas em ${r.passadas} passada(s); ${r.recusas} recusadas; ${r.desmentidas} confirmadas desmentidas no caminho; no fim ${r.confirmadas} confirmadas e ${r.faltam.length} lado(s) ainda diferente(s)${r.faltam.length ? ': ' + r.faltam.join(', ') : ''}`;
  teste('digitar a medida verdadeira de todos os lados leva à planta verdadeira (correções no 1º andar)', () => {
    const r1 = digitarTudo([['a1', 'sala', 3, 0.42]]);
    console.log('         sala 42 cm mais larga: ' + resumo(r1));
    const r2 = digitarTudo([['a1', 'sala', 3, 0.42], ['a1', 'suite', 4, -0.25], ['a1', 'quarto2', 1, 0.3], ['a1', 'cozinha', 2, 0.5], ['a1', 'sala', 0, -0.1], ['a1', 'banho_social', 1, 0.1]]);
    console.log('         seis correções de 10 a 50 cm: ' + resumo(r2));
    for (const r of [r1, r2]) { assert.deepStrictEqual(r.faltam, []); assert.strictEqual(r.recusas, 0); assert.strictEqual(r.desmentidas, 0); assert.strictEqual(r.confirmadas, retos.length); assert.ok(r.passadas <= 2); }
  });
  const DIFICIL_1 = [['a1', 'sala', 1, 0.15], ['a1', 'quarto_servico', 0, 0.2], ['a2', 'quarto_sup', 3, -0.1], ['a2', 'sala_sup', 0, 0.25], ['a1', 'lavabo', 1, 0.2, { modo: 'so-parede' }]];
  const DIFICIL_2 = [['a2', 'sala_sup', 1, -0.3, { ponta: 'a', ambos: false }], ['a2', 'quarto_sup', 2, 0.2, { ambos: false }], ['a1', 'suite', 0, 0.3], ['a1', 'quarto2', 0, -0.2, { modo: 'so-parede' }]];
  const DIFICIL_3 = [['a1', 'banho_social', 0, 0.15, { modo: 'so-parede' }], ['a1', 'lavabo', 0, 0.1, { modo: 'so-parede' }], ['a1', 'suite', 4, 0.2, { modo: 'so-parede' }], ['a2', 'hall_sup', 1, 0.1, { modo: 'so-parede' }], ['a2', 'banho_sup', 0, -0.2, { modo: 'so-parede', ambos: false }]];
  teste('casos difíceis só com o padrão (2º andar diferente do 1º, paredes internas): nada quebra; informa se fecha', () => {
    console.log('         2º andar + canto reentrante + lavabo: ' + resumo(digitarTudo(DIFICIL_1)));
    console.log('         andares que não acompanham um ao outro: ' + resumo(digitarTudo(DIFICIL_2)));
    console.log('         só paredes internas fora do lugar: ' + resumo(digitarTudo(DIFICIL_3)));
  });
  teste('os mesmos casos escolhendo sempre alternativas()[0] (o jeito que menos desmente): os dois primeiros fecham numa passada', () => {
    const a = digitarTudo(DIFICIL_1, true), b = digitarTudo(DIFICIL_2, true), c = digitarTudo(DIFICIL_3, true);
    console.log('         2º andar + canto reentrante + lavabo: ' + resumo(a));
    console.log('         andares que não acompanham um ao outro: ' + resumo(b));
    console.log('         só paredes internas fora do lugar: ' + resumo(c));
    for (const r of [a, b]) { assert.deepStrictEqual(r.faltam, []); assert.strictEqual(r.desmentidas, 0); assert.ok(r.passadas <= 2); }
    assert.ok(c.faltam.length <= 3 && c.desmentidas < 60, 'o terceiro melhora muito, mesmo sem fechar');
  });
  teste('sequências aleatórias (1200 operações, os dois modos, deltas de até 80 cm): invariantes valem sempre', () => {
    let semente = 20261129; const rnd = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
    const conta = { aceitas: 0, recusas: {} };
    let e = M.clonar(e0);
    for (let n = 0; n < 1200; n++) {
      if (n % 60 === 0) e = M.clonar(e0);
      const a = e.andares[Math.floor(rnd() * e.andares.length)], regs = M.regioes(a), reg = regs[Math.floor(rnd() * regs.length)], ls = M.lados(reg), l = ls[Math.floor(rnd() * ls.length)];
      const modo = rnd() < 0.5 ? 'empurrar' : 'so-parede', ambos = rnd() < 0.7, ponta = ['auto', 'a', 'b'][Math.floor(rnd() * 3)], d = Math.round((rnd() * 1.6 - 0.8) * 100) / 100;
      const antes = M.clonar(e), sAntes = J(e), usaEsticar = rnd() < 0.5;
      const oque = `#${n} ${usaEsticar ? 'esticar' : 'moverParede'} ${a.id}:${reg.id}:${l.i} ${d} ${modo} ${ponta} ambos=${ambos}`;
      const r = usaEsticar ? M.esticar(e, a.id, reg.id, l.i, r3(l.comp + d), { modo, ponta, ambos }) : M.moverParede(e, a.id, reg.id, l.i, d, { modo, ambos });
      if (!r.ok) {
        const k = r.motivo + (r.detalhe ? '/' + r.detalhe : ''); conta.recusas[k] = (conta.recusas[k] || 0) + 1;
        assert.strictEqual(J(e), sAntes, oque + ': recusa mexeu no estado');
        // 'nao-atingiu' = o modelo desistiu e devolveu tudo como estava (acontece com dentes menores que a parede, depois
        // de muitas operações): é recusa segura, só não pode virar regra. 'falha' (exceção) nunca.
        assert.ok(r.detalhe !== 'falha', oque + ': ' + k);
        continue;
      }
      conta.aceitas++;
      e.andares.forEach((an, ai) => {
        const a0 = antes.andares[ai];
        M.regioes(an).forEach((rg) => {
          const r0 = M.regiao(a0, rg.id), L0 = M.lados(r0);
          assert.ok(areaAssinada(rg.pts) * areaAssinada(r0.pts) > 0, `${oque}: ${rg.id} virou do avesso`);
          M.lados(rg).forEach((x, i) => {
            if (L0[i].eixo) assert.strictEqual(x.eixo, L0[i].eixo, `${oque}: ${rg.id}:${i} entortou`);
            assert.ok(!(x.comp < M.MIN_LADO - 1e-9 && x.comp < L0[i].comp - 1e-9), `${oque}: ${rg.id}:${i} ficou com ${x.comp}`);
          });
          const c = M.centro(rg); assert.ok(M.contem(rg, c[0], c[1]), `${oque}: centro de ${rg.id} fora`);
        });
        an.aberturas.forEach((ab, k) => perto(tamanho(ab.pts), tamanho(a0.aberturas[k].pts), 0.003, `${oque}: ${ab.id} mudou de tamanho`));
        an.moveis.forEach((mv, k) => { if (['boxe', 'deck'].includes(mv.tipo) || mv.pts.length !== 2) return; const p0 = a0.moveis[k].pts;
          perto(mv.pts[1][0] - mv.pts[0][0], p0[1][0] - p0[0][0], 1e-9, `${oque}: ${mv.id} deformou`); perto(mv.pts[1][1] - mv.pts[0][1], p0[1][1] - p0[0][1], 1e-9, `${oque}: ${mv.id} deformou`); });
        an.escadas.forEach((es, k) => { const A = [], B = []; M.cadaPonto({ x: [es] }, (p) => A.push(p)); M.cadaPonto({ x: [a0.escadas[k]] }, (p) => B.push(p));
          A.forEach((p, i) => { perto(p[0] - B[i][0], A[0][0] - B[0][0], 1e-9, `${oque}: ${es.id} deformou`); perto(p[1] - B[i][1], A[0][1] - B[0][1], 1e-9, `${oque}: ${es.id} deformou`); }); });
        M.cadaPonto(an, (p) => assert.ok(isFinite(p[0]) && isFinite(p[1]) && Math.abs(p[0] - r3(p[0])) < 1e-9 && Math.abs(p[1] - r3(p[1])) < 1e-9, oque + ': ponto fora do milímetro'));
      });
      for (const k of Object.keys(e.medidas)) if (e.medidas[k].confirmada) { const c = M.lerChave(k); perto(comp(e, c.andarId, c.regiaoId, c.i), e.medidas[k].valor, 0.0201, `${oque}: ${k} confirmada mas diferente do desenho`); }
      if (n % 10 === 0) { const s = JSON.parse(J(M.serializar(e))); assert.strictEqual(J(M.restaurar(REAL, s.geometria, s.anotacoes)), J(e), oque + ': salvar e abrir não fecha'); }
    }
    console.log(`         ${conta.aceitas} aceitas; recusadas com o estado intacto: ${J(conta.recusas)}`);
  });
}

// =====================================================================================================
console.log('\n' + '='.repeat(60));
console.log(`${passou} testes passaram, ${falhas.length} falharam`);
if (falhas.length) { falhas.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }

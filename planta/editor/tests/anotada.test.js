// Medida só anotada (a pessoa digita a medida dela e o desenho não muda):  node tests/anotada.test.js
const path = require('path'); const ED = path.resolve(__dirname, '..');
global.window = global; require(ED + '/js/dados.js'); require(ED + '/js/modelo.js');
const M = Planta.modelo, assert = require('assert'); let n = 0;
function ok(nome, fn) { try { fn(); n++; } catch (e) { console.log('FALHOU', nome, '\n  ', e.message); process.exitCode = 1; } }
const novo = () => M.novoEstado(Planta.BASE), J = (x) => JSON.stringify(x);
ok('anotar não mexe no desenho e a medida aparece como a pessoa digitou', () => {
  const e = novo(), geo = J(e.andares), ch = M.chave('a1', 'quarto2', 3);          // parede sul do quarto Letícia: 3,11 m no desenho
  M.definirMedida(e, ch, { valor: 2.8, confirmada: true, so: true, nota: '  com a porta   aberta perde 80 cm ' });
  assert.strictEqual(J(e.andares), geo);
  const m = M.medida(e, 'a1', 'quarto2', 3);
  assert.deepStrictEqual([m.valor, m.confirmada, m.so, m.nota, m.comp, m.texto], [2.8, true, true, 'com a porta aberta perde 80 cm', 3.11, '2,80 m']);
});
ok('salvar e abrir de novo mantém a anotação, mesmo diferente do desenho; a confirmada comum segue a regra antiga', () => {
  const e = novo();
  M.definirMedida(e, 'a1:quarto2:3', { valor: 2.8, confirmada: true, so: true, nota: 'nota' });
  M.definirMedida(e, 'a1:quarto2:1', { valor: 2.8, confirmada: true });                      // sem "so": tem de bater com o desenho
  const s = JSON.parse(J(M.serializar(e))), e2 = M.restaurar(Planta.BASE, s.geometria, s.anotacoes);
  assert.deepStrictEqual(e2.medidas['a1:quarto2:3'], { valor: 2.8, confirmada: true, so: true, nota: 'nota' });
  assert.strictEqual(e2.medidas['a1:quarto2:1'].confirmada, false); assert.strictEqual(e2.medidas['a1:quarto2:1'].desatualizada, true);
});
ok('mover parede, esticar outro lado e criar coluna não desmentem a anotação', () => {
  const e = novo();
  M.definirMedida(e, 'a1:quarto2:3', { valor: 2.8, confirmada: true, so: true });
  assert.ok(M.moverParede(e, 'a1', 'quarto2', 2, 0.2, { modo: 'so-parede' }).ok);
  assert.ok(M.esticar(e, 'a1', 'quarto2', 1, 3.2, { modo: 'so-parede' }).ok);
  assert.deepStrictEqual(e.medidas['a1:quarto2:3'], { valor: 2.8, confirmada: true, so: true });
  const x = M.inserirColuna(e, 'a1', 'quarto2', 0, { dist: 0, larg: 0.3, prof: 0.2 }); assert.ok(x.ok, J(x));
  const chaves = Object.keys(e.medidas).filter((k) => e.medidas[k].so);
  assert.strictEqual(chaves.length, 1); assert.strictEqual(e.medidas[chaves[0]].confirmada, true);
});
ok('nota: texto curto, limitado, e apagar a medida tira tudo', () => {
  const e = novo();
  M.definirMedida(e, 'a1:sala:0', { valor: 4.8, confirmada: true, so: true, nota: 'x'.repeat(300) });
  assert.strictEqual(e.medidas['a1:sala:0'].nota.length, M.MAX_NOTA);
  M.definirMedida(e, 'a1:sala:0', null); assert.strictEqual(e.medidas['a1:sala:0'], undefined);
});
ok('reiniciar: o desenho volta à base, as medidas digitadas ficam como anotação e as de cômodo com coluna saem', () => {
  const e = novo(), base = J(novo().andares);
  assert.ok(M.esticar(e, 'a1', 'quarto2', 3, 2.8).ok);                                   // ajustou o desenho (medida confirmada comum)
  M.definirMedida(e, 'a1:suite:1', { valor: 2.52, confirmada: true, so: true, nota: 'porta de correr' });
  assert.ok(M.inserirColuna(e, 'a1', 'sala', 2, { dist: 1, larg: 0.3, prof: 0.2 }).ok);   // parede oeste da sala (sem porta nem janela)
  M.definirMedida(e, 'a1:sala:0', { valor: 4.7, confirmada: true, so: true });
  M.obsAdicionar(e, 'a1', 'sala', 'nota'); e.deco = { v: 1 };
  assert.notStrictEqual(J(e.andares), base);
  const r = M.reiniciar(e, Planta.BASE);
  assert.strictEqual(J(e.andares), base); assert.deepStrictEqual([r.ok, r.medidas, r.perdidas], [true, 2, 1]);
  assert.deepStrictEqual(e.medidas, { 'a1:quarto2:3': { valor: 2.8, confirmada: true, so: true }, 'a1:suite:1': { valor: 2.52, confirmada: true, so: true, nota: 'porta de correr' } });
  assert.strictEqual(M.obsContar(e, 'a1', 'sala'), 1); assert.deepStrictEqual(e.deco, { v: 1 });
  const s = JSON.parse(J(M.serializar(e))), e2 = M.restaurar(Planta.BASE, s.geometria, s.anotacoes); assert.deepStrictEqual(e2.medidas, e.medidas);
});
console.log(process.exitCode ? 'HOUVE FALHAS' : 'anotada: ' + n + ' grupos ok');

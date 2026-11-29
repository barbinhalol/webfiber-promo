// Testes de Planta.modelo.inserirColuna com as plantas reais (js/dados.js):  node tests/coluna.test.js
const path = require('path'); const ED = path.resolve(__dirname, '..');
global.window = global; require(ED + '/js/dados.js'); require(ED + '/js/modelo.js');
const M = Planta.modelo, assert = require('assert'); let n = 0;
function ok(nome, fn) { try { fn(); n++; } catch (e) { console.log('FALHOU', nome, '\n  ', e.message); process.exitCode = 1; } }
const novo = () => M.novoEstado(Planta.BASE);
const reg = (e, a, r) => M.regiao(M.andar(e, a), r);
const fmtPts = (p) => p.map(q => '(' + q[0] + ';' + q[1] + ')').join(' ');
ok('meio da parede: 4 pontos novos e área cai larg×prof', () => {
  const e = novo(), r = reg(e, 'a1', 'quarto2'), a0 = M.area(r), n0 = r.pts.length, L = M.lados(r)[0];
  const x = M.inserirColuna(e, 'a1', 'quarto2', 0, { dist: 1, larg: 0.3, prof: 0.2 });
  assert.ok(x.ok, JSON.stringify(x)); assert.strictEqual(r.pts.length, n0 + 4);
  assert.ok(Math.abs(a0 - M.area(r) - 0.06) < 1e-3, 'área ' + a0 + ' -> ' + M.area(r));
  const f = M.lados(r)[x.face]; assert.ok(Math.abs(f.comp - 0.3) < 1e-9, 'face ' + f.comp);
  console.log('   quarto2 lado 0 (' + L.comp + ' m):', fmtPts(r.pts), 'face', x.face, 'novos', x.lados.join(','));
});
ok('texto sem unidade = centímetros; com unidade vale o escrito', () => {
  const e = novo(), r = reg(e, 'a1', 'quarto2');
  const x = M.inserirColuna(e, 'a1', 'quarto2', 1, { dist: '50', larg: '30', prof: '0,2 m' });
  assert.ok(x.ok, JSON.stringify(x)); const f = M.lados(r)[x.face]; assert.ok(Math.abs(f.comp - 0.3) < 1e-9);
  assert.ok(Math.abs(M.lados(r)[x.face - 1].comp - 0.2) < 1e-9);
});
ok('no canto (dist 0): o canto vira 3 pontos, sem lado de comprimento zero', () => {
  let feitas = 0, barradas = 0;
  for (const i of [0, 1, 2, 3]) for (const de of ['a', 'b']) {
    const e = novo(), r = reg(e, 'a1', 'quarto2'), a0 = M.area(r), n0 = r.pts.length;
    const x = M.inserirColuna(e, 'a1', 'quarto2', i, { dist: 0, larg: 0.4, prof: 0.25, de });
    if (!x.ok && x.detalhe === 'coluna-abertura') { barradas++; continue; }          // canto com porta ou janela: recusa certa
    assert.ok(x.ok, i + de + ' ' + JSON.stringify(x)); assert.strictEqual(r.pts.length, n0 + 2, i + de + ' pontos ' + r.pts.length); feitas++;
    assert.ok(M.lados(r).every(l => l.comp >= 0.05 && l.eixo), i + de + ' lados ' + M.lados(r).map(l => l.comp));
    assert.ok(Math.abs(a0 - M.area(r) - 0.1) < 1e-3, i + de + ' área');
    assert.ok(Math.abs(M.lados(r)[x.face].comp - 0.4) < 1e-9, i + de + ' face ' + M.lados(r)[x.face].comp);
  }
  assert.ok(feitas >= 2 && feitas + barradas === 8, 'cantos livres: ' + feitas); console.log('   cantos do quarto: ' + feitas + ' aceitos, ' + barradas + ' barrados por porta/janela');
});
ok('todas as paredes retas de todos os cômodos aceitam coluna no meio e nos dois cantos (ou recusam com texto)', () => {
  let feitos = 0, recusas = {};
  for (const a of novo().andares) for (const r0 of M.regioes(a)) M.lados(r0).forEach((L) => {
    for (const caso of [{ dist: (L.comp - 0.2) / 2, larg: 0.2, prof: 0.1 }, { dist: 0, larg: 0.15, prof: 0.1, de: 'a' }, { dist: 0, larg: 0.15, prof: 0.1, de: 'b' }]) {
      const e = novo(), r = reg(e, a.id, r0.id), a0 = M.area(r), antes = JSON.stringify(e);
      const x = M.inserirColuna(e, a.id, r0.id, L.i, caso);
      if (!x.ok) { assert.strictEqual(JSON.stringify(e), antes, 'recusou mas mexeu: ' + r0.id + ':' + L.i); assert.ok(x.texto && x.texto.length > 10); recusas[x.detalhe || x.motivo] = (recusas[x.detalhe || x.motivo] || 0) + 1; continue; }
      feitos++;
      assert.ok(Math.abs(a0 - M.area(r) - caso.larg * caso.prof) < 2e-3, r0.id + ':' + L.i + ' área ' + a0 + ' -> ' + M.area(r));
      assert.ok(M.lados(r).every(l => l.comp >= 0.05 - 1e-9), r0.id + ':' + L.i + ' lado curto');
      // depois da coluna, o modelo continua aceitando operações nesse cômodo
      const y = M.esticar(e, a.id, r0.id, x.face, 0.3, { modo: 'so-parede' });
      assert.ok(y.ok || y.texto, 'esticar a face');
    }
  });
  console.log('   colunas criadas:', feitos, '· recusas:', JSON.stringify(recusas));
});
ok('medidas acompanham os índices; a da parede cortada some; a do vizinho encurtado fica desatualizada', () => {
  const e = novo(), r = reg(e, 'a1', 'quarto2'), ls = M.lados(r);
  ls.forEach(l => M.definirMedida(e, M.chave('a1', 'quarto2', l.i), { valor: l.comp, confirmada: true }));
  const x = M.inserirColuna(e, 'a1', 'quarto2', 0, { dist: 0, larg: 0.3, prof: 0.2, de: 'a' });      // canto sem porta nem janela
  assert.ok(x.ok, JSON.stringify(x)); const m = e.medidas, l2 = M.lados(r);
  const conf = Object.keys(m).filter(k => m[k].confirmada), des = Object.keys(m).filter(k => m[k].desatualizada);
  assert.strictEqual(Object.keys(m).length, 3, JSON.stringify(m)); assert.strictEqual(des.length, 1, JSON.stringify(m));
  conf.forEach(k => { const c = M.lerChave(k); assert.ok(Math.abs(l2[c.i].comp - m[k].valor) < 1e-9, k); });
});
ok('recusas: inclinada, não cabe, parede inteira, funda demais, porta no trecho, número ruim', () => {
  const t = (a, r, i, op, det) => { const e = novo(), antes = JSON.stringify(e), x = M.inserirColuna(e, a, r, i, op); assert.strictEqual(x.ok, false, det + ' aceitou'); assert.strictEqual(x.detalhe, det, JSON.stringify(x)); assert.strictEqual(JSON.stringify(e), antes); };
  t('a1', 'suite', 2, { dist: 0.2, larg: 0.2, prof: 0.1 }, 'coluna-inclinada');
  t('a1', 'quarto2', 0, { dist: 3, larg: 0.5, prof: 0.1 }, 'coluna-nao-cabe');
  const L = M.lados(reg(novo(), 'a1', 'quarto2'))[0];
  t('a1', 'quarto2', 0, { dist: 0, larg: L.comp, prof: 0.1 }, 'coluna-inteira');
  t('a1', 'quarto2', 0, { dist: 1, larg: 0.3, prof: 9 }, 'coluna-funda');
  t('a1', 'quarto2', 0, { dist: 1, larg: '', prof: 0.1 }, 'coluna-numero');
  t('a1', 'quarto2', 0, { dist: 1, larg: 0.02, prof: 0.1 }, 'coluna-pequena');
  // porta do quarto 2: acha o lado em que ela está
  const e0 = novo(), a = M.andar(e0, 'a1'); let achou = 0;
  for (const r0 of a.comodos) M.lados(r0).forEach((l) => { if (!l.eixo) return; const e = novo(); const x = M.inserirColuna(e, 'a1', r0.id, l.i, { dist: 0, larg: l.comp - 0.06, prof: 0.06 }); if (!x.ok && x.detalhe === 'coluna-abertura') achou++; });
  assert.ok(achou >= 8, 'paredes com porta/janela barradas: ' + achou); console.log('   paredes com abertura que barram coluna larga:', achou);
});
ok('salvar e abrir de novo mantém a coluna (geometria com mais pontos) e os nomes vêm da base', () => {
  const e = novo(); M.inserirColuna(e, 'a1', 'quarto2', 0, { dist: 1, larg: 0.3, prof: 0.2 });
  const s = JSON.parse(JSON.stringify(M.serializar(e))); s.geometria.andares[0].comodos.forEach(c => { c.nome = 'Nome velho'; });
  const e2 = M.restaurar(Planta.BASE, s.geometria, s.anotacoes);
  assert.strictEqual(reg(e2, 'a1', 'quarto2').pts.length, 8); assert.strictEqual(reg(e2, 'a1', 'quarto2').nome, reg(novo(), 'a1', 'quarto2').nome);
});
console.log(process.exitCode ? 'HOUVE FALHAS' : 'coluna: ' + n + ' grupos ok');

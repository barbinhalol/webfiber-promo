// móveis das fotos, colunas e cômodo encolhido, com js/dados.js e js/modelo.js de verdade (Playwright, sem GPU). uso: node moveis.test.js
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); fs.createReadStream(f).pipe(rs); });
let falhas = 0; const ok = (c, n, x) => { if (!c) falhas++; console.log((c ? '  ok   ' : '  FALHA') + ' ' + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 400, height: 820 }, hasTouch: true }); const erros = [];
  p.on('pageerror', e => erros.push(String(e.stack || e).slice(0, 500))); p.on('console', m => { if (m.type() === 'error' || /\[tresd\]/.test(m.text())) erros.push(m.text().slice(0, 300)); });
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?real=1', { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  const D = (fn, a) => p.evaluate(fn, a);
  const atualiza = () => D(() => window.Planta.tresd.atualizar(window.estado)).then(() => p.waitForFunction(() => !window.Planta.tresd.depurar.estado().atualizando, null, { timeout: 120000 }));
  /* cada item da lista está inteiro dentro do cômodo dele, fora de parede e sem pisar em outro */
  const conferir = () => D(() => {
    const S = window.Planta.tresd.depurar.interno.S3, c = S.casa, ruins = [], pol = [];
    c.itens.forEach(it => {
      const A = c.an[it.a], g = it.g * Math.PI / 180, f = [Math.cos(g), Math.sin(g)], x = [f[1], -f[0]], cs = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(q => [it.x + x[0] * q[0] * (it.w / 2 - 0.02) + f[0] * q[1] * (it.d / 2 - 0.02), it.y + x[1] * q[0] * (it.w / 2 - 0.02) + f[1] * q[1] * (it.d / 2 - 0.02)]);
      if (!cs.every(q => { const r = A.regiaoEm(q[0], q[1]); return r && r.id === it.r; })) ruins.push(it.k + '@' + it.r + ' fora do cômodo');
      pol.push({ it, cs });
    });
    pol.forEach((a, i) => pol.forEach((b2, j) => { if (j <= i || a.it.a !== b2.it.a || a.it.k === 'tapete' || b2.it.k === 'tapete' || a.it.pa || b2.it.pa || a.it.z > 0 || b2.it.z > 0) return;   /* etapa 4, parte 2: peça de parede ou em cima de um tampo fica, de propósito, por cima de outra (quartos.test.js confere essas) */ if (Math.hypot(a.it.x - b2.it.x, a.it.y - b2.it.y) < 0.25) ruins.push(a.it.k + ' em cima de ' + b2.it.k); }));
    return { itens: c.itens.map(i => i.k + '@' + i.r), ruins, tabela: c.mobilia.filter(m => !m.posto).map(m => m.item + '@' + m.regiao) };
  });
  let r = await conferir(); ok(!r.ruins.length && !r.tabela.length && ['sofa3@sala', 'sofa2@sala', 'painel_tv@sala', 'mesinha@sala', 'tapete@sala', 'geladeira@cozinha', 'maquina@cozinha', 'cama_solteiro@quarto2', 'escrivaninha@quarto2', 'comoda@quarto2', 'cama_ponte@suite', 'cama_ponte@quarto_sup', 'roupeiro_abrir5@quarto_sup', 'sofa_fibra@varanda', 'mesa_fibra@varanda', 'poltrona_fibra@varanda', 'vaso_planta@varanda', 'sofa_chaise@sala_sup', 'tapete@sala_sup', 'aparador_cafe@sala'].every(k => r.itens.includes(k)), 'arranjo padrão: todos os móveis da tabela couberam, cada um dentro do seu cômodo', { itens: r.itens, ruins: r.ruins, naoCouberam: r.tabela });
  let al = await D(() => window.Planta.tresd.depurar.alcance()); ok(al.every(a => !a.falta.length && a.escada !== false && !a.portas.length), 'caminho livre: todos os cômodos, a escada e todas as portas', al.map(a => [a.andar, a.falta, a.portas]));
  /* coluna nova no Quarto Letícia (pedido da coordenação) */
  const col = await D(() => window.Planta.modelo.inserirColuna(window.estado, 'a1', 'quarto2', 0, { dist: 1, larg: 0.3, prof: 0.2 }));
  ok(col && col.ok, 'modelo.inserirColuna aceitou a coluna de 30 × 20 cm', col && (col.texto || col.motivo));
  await atualiza(); let e = await D(() => window.Planta.tresd.depurar.estado());
  ok(e.pronto && !e.erro && !erros.length, 'o 3D montou com a coluna, sem erro', erros);
  /* base 3: o quarto vai de x = 3,88 a 6,99 e de y = 0,23 a 2,85; a coluna (a 1 m do canto sul da parede oeste) ocupa y de 1,23 a 1,53 e chega a x = 4,08 */
  /* etapa 4, parte 2: o quarto agora nasce mobiliado (cama, mesa, cadeira); as duas caminhadas até a parede são feitas com a casa sem móveis e, depois, a arrumação de fábrica volta */
  await D(() => { window.estado.deco = { v: 1, sofa: 1, cores: [], moveis: [] }; window.Planta.tresd.atualizar(window.estado); });
  await D(() => window.Planta.tresd.depurar.colocar(0, 5.6, 1.38, 180)); let w = await D(() => window.Planta.tresd.depurar.andarAte(3.6, 1.38, 5));
  ok(!w.chegou && w.x > 4.23 && w.x < 4.33, 'a coluna barra a passagem na face dela (x = 4,08 + 20 cm de corpo)', w);
  await D(() => window.Planta.tresd.depurar.colocar(0, 5.6, 0.7, 180)); w = await D(() => window.Planta.tresd.depurar.andarAte(3.6, 0.7, 5));
  ok(!w.chegou && w.x > 4.03 && w.x < 4.13, 'ao lado da coluna, a parede continua onde estava (x = 3,88 + 20 cm)', w);
  await D(() => { window.estado.deco = null; window.Planta.tresd.atualizar(window.estado); });
  r = await conferir(); ok(!r.ruins.length, 'com a coluna, os móveis continuam nos lugares', r.ruins);
  await p.screenshot({ path: path.join(__dirname, 'saida', 'moveis-coluna.png'), timeout: 300000 }).catch(() => {});
  /* sala encolhida: tenta, com o modelo de verdade, alguns apertos na sala até um ser aceito; o que não couber mais tem de sumir
     (nunca atravessar parede) e o caminho tem de continuar livre. Depois desfaz e tudo volta. */
  const guardado = await D(() => JSON.stringify(window.estado));
  const tent = [['sala', 3, 1.8, { modo: 'so-parede', ponta: 'a' }], ['sala', 3, 1.8, { modo: 'so-parede', ponta: 'b' }], ['sala', 3, 1.8, { modo: 'empurrar', ambos: true }]];   // base 3: o lado 3 é a parede da varanda (2,22 m); com 1,80 m o sofá de frente para a TV não cabe mais   // só a parede da TV anda (o hall e a escada ficam)
  let feito = null;
  for (const t of tent) { const q = await D(t => window.Planta.modelo.esticar(window.estado, 'a1', t[0], t[1], t[2], t[3]), t); if (q && q.ok) { feito = t; break; } }
  ok(!!feito, 'modelo.esticar aceitou um aperto na sala', feito);
  await atualiza(); r = await conferir(); e = await D(() => window.Planta.tresd.depurar.estado());
  ok(e.pronto && !e.erro && !r.ruins.length, 'sala apertada: nenhum móvel atravessa parede nem sai do cômodo', r.ruins);
  ok(r.tabela.some(t => /@sala$/.test(t)), 'pelo menos um móvel da sala sumiu por não caber; o resto que cabe ficou', { itens: r.itens.filter(i => /@sala$/.test(i)), naoCouberam: r.tabela });
  al = await D(() => window.Planta.tresd.depurar.alcance()); ok(al.every(a => !a.falta.length && a.escada !== false && !a.portas.length), 'sala apertada: o caminho continua livre', al.map(a => [a.andar, a.falta, a.portas]));
  await D(g => { const o = JSON.parse(g); Object.keys(window.estado).forEach(k => delete window.estado[k]); Object.assign(window.estado, o); }, guardado); await atualiza(); r = await conferir();
  ok(r.itens.includes('painel_tv@sala') && r.itens.includes('sofa3@sala') && r.itens.includes('sofa2@sala') && !r.ruins.length && !r.tabela.length, 'desfeito o aperto, todos os móveis reaparecem', { itens: r.itens.filter(i => /@sala$/.test(i)), naoCouberam: r.tabela });
  ok(!erros.length, 'nenhum erro no console', erros);
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO CERTO'); await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})();

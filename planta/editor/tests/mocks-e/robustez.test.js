// robustez do Planta.tresd: sem three.js, sem WebGL, fechar no meio da montagem, nada pesado antes do abrir
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); fs.createReadStream(f).pipe(rs); });
let falhas = 0; function ok(c, n, x) { if (!c) falhas++; console.log((c ? '  ok   ' : '  FALHA') + ' ' + n + (x ? '  ' + JSON.stringify(x) : '')); }
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const nova = async (q, antes) => { const p = await b.newPage({ viewport: { width: 400, height: 820 }, hasTouch: true }); p.erros = []; p.on('pageerror', e => p.erros.push(String(e).slice(0, 300))); if (antes) await p.addInitScript(antes); await p.goto(base + q, { waitUntil: 'load' }); return p; };
  let p = await nova('sem3=1'); await p.waitForTimeout(600);
  let t = await p.evaluate(() => ({ texto: document.getElementById('vista3d').innerText, ev: window.eventos.map(e => e.tipo), est: window.Planta.tresd.depurar.estado().erro }));
  ok(/não carregou/.test(t.texto) && t.ev.includes('erro') && !p.erros.length, 'sem three.js: mensagem clara no contêiner, evento erro, página inteira', t); await p.close();
  p = await nova('', () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (tipo) { return /webgl/.test(tipo) ? null : g.apply(this, arguments); }; }); await p.waitForTimeout(600);
  t = await p.evaluate(() => ({ texto: document.getElementById('vista3d').innerText, ev: window.eventos.map(e => e.tipo) }));
  ok(/não consegue mostrar o 3D/.test(t.texto) && t.ev.includes('erro') && !p.erros.length, 'sem WebGL: mensagem clara no contêiner, sem quebrar a página', t); await p.close();
  p = await nova('fechado=1'); await p.waitForTimeout(500);
  t = await p.evaluate(() => ({ filhos: document.getElementById('vista3d').children.length, canvas: document.querySelectorAll('canvas').length, est: window.Planta.tresd.depurar.estado() }));
  ok(t.filhos === 0 && t.canvas === 0 && !t.est.pronto && !t.est.carregando, 'antes do abrir: nada criado (nenhum canvas, nenhum WebGL)', { filhos: t.filhos, canvas: t.canvas });
  await p.evaluate(() => { window.Planta.tresd.abrir(document.getElementById('vista3d'), window.estado, { andarId: 'a2' }); });
  await p.waitForTimeout(700); await p.evaluate(() => window.Planta.tresd.fechar());
  const e1 = await p.evaluate(() => window.Planta.tresd.depurar.estado()); await p.waitForTimeout(2500); const e2 = await p.evaluate(() => ({ e: window.Planta.tresd.depurar.estado(), fase: document.querySelector('.p3d-espera span').textContent, larg: document.querySelector('.p3d-barra i').style.width }));
  ok(!e1.pronto && e1.carregando && !e2.e.pronto && e2.e.carregando, 'fechar no meio da montagem: a montagem pausa (não termina sozinha com a aba fechada)', { fase: e2.fase, barra: e2.larg });
  await p.evaluate(() => window.Planta.tresd.abrir(document.getElementById('vista3d'), window.estado, { andarId: 'a2' }));
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  t = await p.evaluate(() => window.Planta.tresd.depurar.estado());
  ok(t.pronto && t.ativo && t.pos.andar === 1 && !p.erros.length, 'abrir de novo: a montagem continua e termina no 2º andar pedido', { pos: t.pos, fatias: t.fatias, calibre: t.calibre, grau: t.grau, erros: p.erros });
  ok(t.fatias.pior < 400, 'nenhuma fatia da montagem passou de 400 ms na linha principal (sem GPU, o que pesa é compilar cada material)', t.fatias);
  /* luminárias: uma ou mais por cômodo; de dia só as dos cômodos sem janela */
  t = await p.evaluate(() => { const e = window.Planta.tresd.depurar.estado(), S = window.Planta.tresd.depurar.interno.S3; return { lamp: e.lampadas.map(l => l.andar + ':' + l.reg + (l.tipo === 'plafon' ? '' : '(' + l.tipo + ')') + (l.sempre ? '*' : '')), dia: S.casa.an.map(A => A.comodos.map(c => c.id + '=' + c.luzDia.toFixed(2))) }; });
  ok(t.lamp.length >= 12 && t.lamp.length <= 24 && t.lamp.some(l => /lavabo\*/.test(l)) && !t.lamp.some(l => /^0:sala\*/.test(l)), 'luminárias por cômodo; acesas de dia só onde não entra luz (marcadas com *)', t);
  /* estado com um andar só (sem escada): monta, anda e volta */
  await p.evaluate(() => { window.Planta.tresd.atualizar({ andares: [window.estado.andares[0]] }); });
  await p.waitForFunction(() => !window.Planta.tresd.depurar.estado().atualizando, null, { timeout: 120000 });
  t = await p.evaluate(() => { const e = window.Planta.tresd.depurar.estado(); return { pronto: e.pronto, erro: e.erro, pos: e.pos, subir: document.getElementById('p3d-subir').hidden }; });
  ok(t.pronto && !t.erro && t.pos.andar === 0 && t.subir, 'planta de um andar só: monta sem escada, sem botão Subir', t);
  await p.evaluate(() => { window.Planta.tresd.atualizar(window.estado); });
  await p.waitForFunction(() => !window.Planta.tresd.depurar.estado().atualizando, null, { timeout: 120000 });
  t = await p.evaluate(() => { const e = window.Planta.tresd.depurar.estado(); return { pronto: e.pronto, erro: e.erro, subir: document.getElementById('p3d-subir').hidden }; });
  ok(t.pronto && !t.erro && !t.subir && !p.erros.length, 'de volta aos dois andares', { t, erros: p.erros });
  /* a tela muda de tamanho (girar o celular) */
  await p.setViewportSize({ width: 820, height: 400 }); await p.waitForTimeout(1500);
  t = await p.evaluate(() => { const e = window.Planta.tresd.depurar.estado(), c = document.getElementById('p3d-tela').getBoundingClientRect(), ids = ['p3d-subir', 'p3d-comodos', 'p3d-dia', 'p3d-qualidade', 'p3d-manche', 'p3d-mapa']; return { tela: e.tela, css: [Math.round(c.width), Math.round(c.height)], fora: ids.filter(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight; }) }; });
  ok(t.css[0] === 820 && t.css[1] === 400 && Math.abs(t.tela[0] / t.tela[1] - 2.05) < 0.06 && !t.fora.length, 'deitar a tela: o 3D acompanha o tamanho e os controles continuam dentro', t);
  await p.setViewportSize({ width: 400, height: 820 }); await p.waitForTimeout(800);
  /* o aparelho derruba o WebGL (falta de memória): aviso com botão, e o botão monta de novo */
  await p.evaluate(() => { const c = document.getElementById('p3d-tela'), g = c.getContext('webgl2'); g.getExtension('WEBGL_lose_context').loseContext(); });
  await p.waitForTimeout(800);
  t = await p.evaluate(() => ({ texto: document.getElementById('vista3d').innerText, bt: !!document.querySelector('.p3d-espera button:not([hidden])') }));
  ok(/pausado pelo aparelho/.test(t.texto) && t.bt, 'WebGL perdido: aviso claro com botão para montar de novo', t);
  await p.click('.p3d-espera button');
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || (e.erro && !/pausado/.test(e.erro.titulo)); }, null, { timeout: 240000 });
  t = await p.evaluate(() => window.Planta.tresd.depurar.estado());
  ok(t.pronto && t.ativo && !p.erros.length, 'o botão monta o 3D de novo', { erro: t.erro, erros: p.erros });
  await p.close(); await b.close(); srv.close();
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO CERTO'); process.exit(falhas ? 1 : 0);
})();

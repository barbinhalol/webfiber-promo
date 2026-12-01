// etapa 4, parte 2: os três quartos decorados pelas referências, split nos quartos e na sala de cima, peças novas do catálogo.
// uso: node quartos.test.js [larg alt]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs'); const zlib = require('zlib');
const raiz = path.resolve(__dirname, '..', '..'); const W = +process.argv[2] || 400, H = +process.argv[3] || 820;
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
let falhas = 0; const ok = (c, n, x) => { if (!c) falhas++; console.log((c ? '  ok   ' : '  FALHA') + ' ' + n + (x !== undefined ? '  ' + JSON.stringify(x).slice(0, 520) : '')); };
const CHAO = ['cama_ponte', 'roupeiro_correr2', 'roupeiro_correr3', 'roupeiro_espelho', 'roupeiro_abrir4', 'roupeiro_abrir5', 'comoda', 'sofa_chaise', 'pelucia', 'luminaria_estrela'];
const PAREDE = ['split', 'painel_ripado', 'tijolinho', 'prateleira_fotos', 'prateleira_led', 'poster', 'espelho_corpo'], TETO = ['plafon_led', 'pendente'];
const NOVAS = CHAO.concat(PAREDE, TETO);
const COM_COR = { cama_ponte: 4, roupeiro_correr2: 4, roupeiro_correr3: 4, roupeiro_espelho: 2, roupeiro_abrir4: 4, roupeiro_abrir5: 4, comoda: 2, sofa_chaise: 9, painel_ripado: 4, prateleira_fotos: 4, prateleira_led: 3, espelho_corpo: 4 };   // quantas amostras de cor cada peça mostra
const COM_MODELO = { cama_ponte: 2, prateleira_fotos: 3, poster: 5, pendente: 3 };
/* termos que não podem aparecer no código entregue nem nos nomes do catálogo: marcas, estúdios e personagens */
const PROIBIDOS = /marvel|disney|pixar|avengers|vingadores|homem[- ]aranha|spider[- ]?man|batman|superman|\bhulk\b|\bthor\b|capit[ãa]o am[ée]rica|iron[- ]?man|homem de ferro|funko|cinnamoroll|sanrio|hello kitty|pok[ée]mon|pikachu|mickey|minnie|star wars|harry potter|nintendo|playstation|xbox|samsung|philco|electrolux|\bconsul\b|brastemp|\bmidea\b|\bgree\b|daikin|fujitsu|springer|\bcarrier\b|\belgin\b|komeco|\bikea\b|tok ?stok|\bapple\b|razer|logitech|\balexa\b|\bjbl\b/i;
/* média de cor de um PNG pequeno (8 bits, RGB ou RGBA, sem entrelaçar), para medir a luz azul sem depender de biblioteca */
function mediaPng(buf) {
  let p = 8, w = 0, h = 0, ct = 2; const idat = [];
  while (p < buf.length) { const n = buf.readUInt32BE(p), t = buf.toString('ascii', p + 4, p + 8); if (t === 'IHDR') { w = buf.readUInt32BE(p + 8); h = buf.readUInt32BE(p + 12); ct = buf[p + 17]; } if (t === 'IDAT') idat.push(buf.subarray(p + 8, p + 8 + n)); p += 12 + n; }
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), st = w * bpp, o = Buffer.alloc(h * st);
  for (let y = 0; y < h; y++) { const f = raw[y * (st + 1)]; for (let x = 0; x < st; x++) {
    const v = raw[y * (st + 1) + 1 + x], a = x >= bpp ? o[y * st + x - bpp] : 0, b = y ? o[(y - 1) * st + x] : 0, c = x >= bpp && y ? o[(y - 1) * st + x - bpp] : 0; let pr = 0;
    if (f === 1) pr = a; else if (f === 2) pr = b; else if (f === 3) pr = (a + b) >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
    o[y * st + x] = (v + pr) & 255; } }
  let r = 0, g = 0, bl = 0; for (let i = 0; i < w * h; i++) { r += o[i * bpp]; g += o[i * bpp + 1]; bl += o[i * bpp + 2]; }
  return [Math.round(r / (w * h)), Math.round(g / (w * h)), Math.round(bl / (w * h))];
}
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, hasTouch: true }); const erros = [];
  p.on('pageerror', e => erros.push(String(e.stack || e).slice(0, 600))); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  const url = 'http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?real=1';
  const abre = async () => { await p.goto(url, { waitUntil: 'load' }); await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 }); };
  const D = (fn, a) => p.evaluate(fn, a);
  const dep = (nome, ...a) => p.evaluate(([n, a]) => window.Planta.tresd.depurar[n](...a), [nome, a]);
  const ac = (n, d) => p.evaluate(([n, d]) => window.Planta.tresd.depurar.acao(n, d), [n, d]);
  const mv = async () => (await dep('estado')).moveis, todos = async k => (await mv()).filter(i => i.k === k && !i.oculto), um = async k => (await todos(k)).pop();
  const poe = k => D(k => { const Dp = window.Planta.tresd.depurar; if (Dp.estado().modo !== 'moveis') Dp.acao('modo', 'moveis'); Dp.acao('movel-por', k); }, k);
  const solta = () => ac('movel-soltar'), pega = id => dep('pegar', id);
  const amostras = () => D(() => [...document.querySelectorAll('[data-corpeca]')].map(e => { const r = e.getBoundingClientRect(); return [e.getAttribute('data-corpeca'), e.getAttribute('aria-pressed'), Math.round(r.width), Math.round(r.height)]; }));
  const aviso = () => D(() => document.querySelector('.p3d-dica').textContent);
  const malhas = () => D(() => { const S = window.Planta.tresd.depurar.interno.S3, o = {}; S.motor.cena.traverse(m => { if (m.isMesh && m.name) o[m.name] = (o[m.name] || 0) + 1; }); return o; });
  const lista = async () => (await mv()).map(i => [i.k, i.r, i.x, i.y, i.z, i.em, i.pa, i.g, i.w, i.d, i.h, i.m, i.c]);
  const poeDeco = d => D(d => { window.estado.deco = d; window.Planta.tresd.atualizar(window.estado); }, d);
  await p.goto(url + '&fechado=1'); await D(() => { try { sessionStorage.removeItem('decoTeste'); } catch (e) {} }); await abre();

  console.log('— catálogo (' + W + ' × ' + H + ')');
  await dep('colocar', 0, 4.4, 3.3, 90, -25); await ac('modo', 'moveis');
  const cats = await D(() => [...document.querySelectorAll('[data-cat]')].map(e => e.getAttribute('data-cat'))), noCat = {};
  for (const c of cats) { await ac('movel-cat', c); (await D(() => [...document.querySelectorAll('[data-peca]')].map(e => e.getAttribute('data-peca')))).forEach(k => { noCat[k] = c; }); }
  ok(NOVAS.every(k => noCat[k]), 'as ' + NOVAS.length + ' peças novas aparecem no catálogo, cada uma na sua categoria', NOVAS.map(k => k + ':' + noCat[k]).join(' '));
  await p.waitForFunction(n => { const S = window.Planta.tresd.depurar.interno.S3; return !S.bomba && Object.keys(S.minis).length >= n; }, Object.keys(noCat).length, { timeout: 300000, polling: 300 });
  const mi = await D(ks => { const S = window.Planta.tresd.depurar.interno.S3; return ks.map(k => [k, typeof S.minis[k] === 'string' && /^data:image\/png/.test(S.minis[k]) ? S.minis[k].length : 0]); }, NOVAS);
  ok(mi.every(m => m[1] > 600), 'cada peça nova tem miniatura desenhada (não vazia)', mi.filter(m => m[1] <= 600));
  const nomes = await D(() => { const Dp = window.Planta.tresd.depurar, o = []; [...document.querySelectorAll('[data-cat]')].forEach(c => { Dp.acao('movel-cat', c.getAttribute('data-cat')); document.querySelectorAll('[data-peca]').forEach(e => o.push(e.textContent)); }); return o.join(' | '); });
  ok(!PROIBIDOS.test(nomes), 'nenhum nome de marca, estúdio ou personagem nos nomes do catálogo', (nomes.match(PROIBIDOS) || [])[0]);
  const fonte = fs.readFileSync(path.join(raiz, 'js', 'tresd.js'), 'utf8'), achado = fonte.match(PROIBIDOS);
  ok(!achado, 'nenhum nome de marca, estúdio ou personagem no código entregue (js/tresd.js)', achado && [achado[0], fonte.slice(Math.max(0, achado.index - 40), achado.index + 40)]);
  await ac('modo', null);

  console.log('— arrumação de fábrica dos quartos');
  const l0 = await lista(), m0 = await mv(), de = r => m0.filter(i => i.r === r), n = (r, k, f) => de(r).filter(i => i.k === k && (!f || f(i))).length, o1 = (r, k) => de(r).filter(i => i.k === k)[0];
  let cs = o1('suite', 'cama_ponte'), tv = o1('suite', 'tv_parede');
  ok(cs && cs.m === 1 && Math.abs(cs.x + cs.d / 2 - 5.82) < 0.03 && cs.y - cs.w / 2 > 3.62 + 0.1 && cs.y + cs.w / 2 < 6.13, 'vovô e vovó: cama embutida (ripas e manta) na parede leste, entre a porta do banho e o chanfro', cs && [cs.x, cs.y, cs.w, cs.d, cs.g]);
  ok(tv && tv.pa && tv.x < 3.2 && Math.abs(tv.y - cs.y) < 0.05 && n('suite', 'painel_ripado', i => Math.abs(i.y - tv.y) < 0.05 && i.z < 0.2) === 1, 'vovô e vovó: TV na parede oeste, de frente para a cama, com o ripado de meia altura embaixo', tv && [tv.x, tv.y, tv.z]);
  ok(n('suite', 'prateleira_fotos') === 3 && n('suite', 'espelho_corpo') === 1 && n('suite', 'split', i => i.z >= 2.1) === 1, 'vovô e vovó: três prateleiras com porta-retratos, espelho de corpo inteiro e split no alto', de('suite').map(i => i.k).join(' '));
  ok(de('suite').filter(i => /^roupeiro/.test(i.k)).length === 0, 'vovô e vovó: o guarda-roupa de correr NÃO entra de fábrica (não há trecho de parede onde caiba sem fechar passagem); está no catálogo');
  let cp = o1('quarto_sup', 'cama_ponte'), rp = o1('quarto_sup', 'roupeiro_abrir5'); tv = o1('quarto_sup', 'tv_parede');
  ok(cp && cp.m === 2 && Math.abs(cp.x - cp.d / 2 + 3.57) < 0.03, 'pai e mãe: cama com armário-ponte e uma porta alta de cada lado, na parede oeste', cp && [cp.x, cp.y, cp.w, cp.d, cp.g]);
  ok(rp && Math.abs(rp.w - 1.68) < 0.005 && Math.abs(rp.y - rp.d / 2 - 1.36) < 0.03 && rp.x - rp.w / 2 > -3.37 && rp.x + rp.w / 2 < -1.62 && n('quarto_sup', 'roupeiro_abrir4') === 0, 'pai e mãe: guarda-roupa de 5 portas de abrir, sob medida (1,68 m), na parede sul, do pilar até a porta', rp && [rp.x, rp.y, rp.w]);
  ok(n('quarto_sup', 'tijolinho') === 2 && n('quarto_sup', 'tijolinho', i => i.z > 2.25) === 1 && n('quarto_sup', 'prateleira_fotos', i => i.m === 3 && i.x < -3.3) === 2, 'pai e mãe: quina decorada — tijolinho por cima do guarda-roupa e dobrando o canto, com duas prateleirinhas de folhagem', de('quarto_sup').filter(i => i.k === 'tijolinho').map(i => [i.x, i.y, i.z, i.w, i.h]));
  ok(tv && tv.x > -1.0 && Math.abs(tv.y - cp.y) < 0.05 && n('quarto_sup', 'painel_ripado', i => i.x > -1.0 && i.w > 2) === 1 && n('quarto_sup', 'prateleira_fotos', i => i.x > -1.0) === 2 && n('quarto_sup', 'espelho_corpo', i => i.x > -1.0) === 1 && n('quarto_sup', 'split', i => i.z >= 2.1) === 1,
    'pai e mãe: parede leste com TV de frente para a cama, ripado comprido, duas prateleiras e espelho; split no alto', de('quarto_sup').map(i => i.k).join(' '));
  let cl = o1('quarto2', 'cama_solteiro'), ms = o1('quarto2', 'escrivaninha'), pc = o1('quarto2', 'pc_mesa'), cd = o1('quarto2', 'cadeira_gamer'), cm = o1('quarto2', 'comoda'), tp = o1('quarto2', 'tapete');
  ok(cl && cl.m === 4 && Math.abs(cl.y - cl.w / 2 - 0.23) < 0.03 && n('quarto2', 'pelucia', i => i.em === cl.id && i.z > 0.4) === 1, 'Letícia: cama de colcha azul-marinho encostada de lado na parede sul, com a pelúcia branca em cima', cl && [cl.x, cl.y, cl.g, cl.m]);
  ok(ms && ms.m === 2 && Math.abs(ms.x - ms.d / 2 - 3.88) < 0.03 && pc && pc.m === 2 && pc.em === ms.id && Math.abs(pc.z - 0.755) < 0.02 && cd && cd.c === 'branco' && cd.x > ms.x, 'Letícia: escrivaninha branca na parede oeste, computador claro de luz azul em cima e cadeira gamer branca na frente', ms && pc && cd && [ms.x, ms.y, pc.z, pc.em, cd.x, cd.y, cd.c]);
  ok(n('quarto2', 'prateleira_led', i => i.x < 4.1 && Math.abs(i.y - ms.y) < 0.05) === 2 && n('quarto2', 'poster') === 4 && de('quarto2').filter(i => i.k === 'poster').map(i => i.m).sort().join() === '1,2,3,4', 'Letícia: duas prateleiras com fita de LED por cima da mesa e quatro pôsteres genéricos (um de cada desenho) na parede da cama');
  ok(cm && cm.y > 2.5 && n('quarto2', 'tv_parede', i => i.m === 2 && Math.abs(i.x - cm.x) < 0.05) === 1 && n('quarto2', 'luminaria_estrela', i => i.em === cm.id) === 1 && tp && tp.c === 'marinho' && n('quarto2', 'split', i => i.z >= 2.1) === 1, 'Letícia: cômoda branca na parede norte com a TV de tela azul em cima e a luminária de estrela; tapete azul-marinho; split no alto', de('quarto2').map(i => i.k).join(' '));
  ok(n('quarto2', 'roupeiro_espelho') === 0 && n('quarto2', 'estante') === 0, 'Letícia: guarda-roupa de espelho e estante NÃO entram de fábrica (com cama, mesa e cômoda não sobra parede); estão no catálogo');
  ok(n('sala_sup', 'sofa_chaise', i => i.c === 'caramelo') === 1 && n('sala_sup', 'split', i => i.z >= 2.1) === 1 && !(await malhas()).acBege, 'sala de cima: sofá caramelo com chaise e split no lugar do ar de janela', de('sala_sup').map(i => i.k).join(' '));
  const lp = await D(() => window.Planta.tresd.depurar.interno.S3.casa.lampadas.map(l => [l.reg, !!l.led, !!l.semPeca && !l.deLed, !!l.deLed]));
  ok(lp.length <= 24 && lp.filter(l => l[1]).map(l => l[0]).sort().join() === 'quarto_sup,suite' && lp.filter(l => l[2]).map(l => l[0]).join() === 'quarto2' && lp.filter(l => l[3]).map(l => l[0]).join() === 'quarto2',
    'plafon de LED nos dois quartos de casal; no quarto da Letícia, o pendente azul-marinho é a luz do cômodo e a fita de LED é uma fonte azul de verdade; ' + lp.length + ' fontes de luz (cabem 24)', lp.length);
  const pr = await dep('paredes'), pretas = pr.filter(g => g.reg === 'sala' && g.cor === '' && g.rgb[0] < 0.25);
  ok(pretas.length >= 1, 'a parede de trás da escada nasce preta sem estar pintada (' + pretas.length + ' trecho(s))', pretas.map(g => [g.i, g.p, g.L, g.rgb]));
  if (pretas.length) {
    await D(i => { const Dp = window.Planta.tresd.depurar, S = Dp.interno.S3; Dp.acao('modo', 'pintar'); S.pint = { g: i, todo: false }; Dp.acao('pintar-cor', 'branco'); }, pretas[0].i);
    const g1 = (await dep('paredes'))[pretas[0].i]; ok(g1.cor === 'branco' && g1.rgb[0] > 0.8, 'e continua pintável: com branco neve ela clareia', g1.rgb);
    await D(() => { const Dp = window.Planta.tresd.depurar; Dp.acao('pintar-cor', ''); Dp.acao('modo', null); }); const g2 = (await dep('paredes'))[pretas[0].i]; ok(g2.cor === '' && g2.rgb[0] < 0.25, 'tirando a cor, volta ao preto de fábrica', g2.rgb);
  }

  console.log('— nada dentro de parede, porta ou janela; caminhos livres');
  const QUARTOS = ['suite', 'quarto_sup', 'quarto2', 'sala_sup'];
  const cf = await dep('conferir'); ok(cf.length === 0, 'nenhuma peça de parede fora da parede, passando do teto ou em cima de porta/janela; nenhuma no ar; nenhum móvel alto na frente de janela', cf);
  const cb = (await dep('cabem')).filter(c => QUARTOS.indexOf(c[1]) >= 0); ok(cb.length >= 36 && cb.every(c => c[2] && c[3]), 'todo móvel dos quartos está inteiro no cômodo, fora das paredes e das passagens das portas e sem pisar em outro (' + cb.length + ' peças)', cb.filter(c => !c[2] || !c[3]));
  const alc = await dep('alcance'); ok(alc.every(x => x.falta.length === 0 && x.portas.length === 0 && x.escada !== false), 'andando, chega-se a todos os cômodos e passa-se por todas as portas', alc.map(x => [x.falta, x.portas]));
  const anda = async (andar, pts) => { await dep('colocar', andar, pts[0][0], pts[0][1], 90, 0); let r = null; for (const q of pts.slice(1)) { r = await dep('andarAte', q[0], q[1], 12); if (!r.chegou) return { ok: false, em: q, r }; } return { ok: true, r }; };
  let w = await anda(0, [[3.45, 3.3], [3.45, 5.0], [3.45, 6.5], [4.27, 6.55], [4.27, 7.45]]);
  ok(w.ok && w.r.regiao === 'varanda' && w.r.naParede === 0, 'vovô e vovó: da porta ao pé da cama e, pela metade que abre da porta de correr, até a varanda', w.em || [w.r.x, w.r.y, w.r.regiao]);
  w = await anda(0, [[3.45, 3.3], [4.6, 3.32], [5.45, 3.3], [6.35, 3.3]]); ok(w.ok && w.r.regiao === 'banho_suite', 'vovô e vovó: da porta ao banheiro, entre a parede e a lateral da cama', w.em || [w.r.x, w.r.y, w.r.regiao]);
  w = await anda(1, [[-1.24, 1.85], [-1.22, 3.4], [-1.22, 4.3], [-1.22, 5.2]]); ok(w.ok && w.r.regiao === 'terraco', 'pai e mãe: da porta ao lado da cama e, pela porta de correr, ao terraço', w.em || [w.r.x, w.r.y, w.r.regiao]);
  w = await anda(0, [[4.25, 2.25], [5.45, 2.12], [5.95, 1.7], [6.6, 2.4], [7.55, 2.4]]); ok(w.ok && w.r.regiao === 'varanda', 'Letícia: da porta ao lado da cama (por cima do tapete) e, pela porta de correr, à varanda', w.em || [w.r.x, w.r.y, w.r.regiao]);

  console.log('— luz azul do quarto da Letícia');
  let ml = await malhas(); ok(ml.luzNeonA >= 1 && ml.luzHaloA >= 1 && ml.luzTela >= 1 && ml.azulMarinho >= 1, 'fitas de LED, clarão azul na parede, telas acesas e pendente azul-marinho estão na cena', [ml.luzNeonA, ml.luzHaloA, ml.luzTela, ml.azulMarinho]);
  /* a pessoa parada no meio do quarto, olhando para um ponto da parede oeste ao lado das prateleiras de LED (fora do clarão pintado junto da fita, que
     estoura para o branco); o ponto cai no meio da tela e a exposição é a automática do passeio. Devolve a cor média de 10 × 10 pixels ali */
  const alvoLed = [3.885, 0.45, 1.5], olho = [6.0, 1.5];
  const corNaParede = async () => { await dep('colocar', 0, olho[0], olho[1], Math.atan2(alvoLed[1] - olho[1], alvoLed[0] - olho[0]) * 180 / Math.PI, Math.atan2(alvoLed[2] - 1.6, Math.hypot(alvoLed[0] - olho[0], alvoLed[1] - olho[1])) * 180 / Math.PI); await p.waitForTimeout(4000);
    const q = await dep('paraTela', alvoLed[0], alvoLed[1], alvoLed[2]); return mediaPng(await p.screenshot({ clip: { x: Math.round(q.x) - 5, y: Math.round(q.y) - 5, width: 10, height: 10 } })); };
  await dep('noite', true);
  const azul = await corNaParede();
  ok(azul[2] > azul[0] * 1.1 && azul[2] > 70, 'de noite, a parede das prateleiras de LED fica azulada (mais azul que vermelho, ao contrário de uma parede só com a lâmpada)', azul);
  for (const it of m0.filter(i => i.k === 'prateleira_led')) { await pega(it.id); await ac('movel-remover'); } await solta();
  const semFita = await corNaParede();
  ok(semFita[2] < semFita[0] && azul[2] / azul[0] > semFita[2] / semFita[0] + 0.25, 'tirando as duas prateleiras de LED, a luz azul apaga e a mesma parede volta à cor da lâmpada', semFita);
  await dep('noite', false);

  console.log('— cada peça nova: pôr, pegar, mover, girar, cor, modelo, duplicar, remover');
  await poeDeco({ v: 1, sofa: 1, cores: [], moveis: [] }); ok((await mv()).length === 0, 'casa vazia para experimentar as peças');
  for (const k of NOVAS) {
    const par = PAREDE.includes(k), teto = TETO.includes(k), passos = [];
    if (par) await dep('colocar', 0, 4.4, 3.95, 180, 4); else if (teto || k === 'pelucia' || k === 'luminaria_estrela') await dep('colocar', 0, 4.4, 3.6, 90, -25); else await dep('colocar', 1, 0.5, 6.1, 0, -25);
    await ac('modo', null); await poe(k); let it = await um(k);
    if (!it) { ok(false, k + ': entra na casa', await aviso()); continue; }
    passos.push(it.sel && (par ? it.pa === 1 : teto ? Math.abs(it.z - (2.6 - (k === 'pendente' ? 0.75 : 0.055))) < 0.01 : it.z === 0) ? 'pôr' : 'PÔR?');
    await solta(); passos.push(await pega(it.id) && (await um(k)).sel ? 'pegar' : 'PEGAR?');
    if (par) {
      for (let q = 0; q < 5; q++) await ac('movel-empurra', [1, 0]); await ac('movel-empurra', [0, 1]); await ac('movel-empurra-fim'); const b2 = await um(k);
      passos.push(Math.abs(Math.hypot(b2.x - it.x, b2.y - it.y) - 0.05) < 0.003 && Math.abs(b2.z - it.z - 0.01) < 0.003 ? 'mover' : 'MOVER? ' + JSON.stringify([b2.x - it.x, b2.y - it.y, b2.z - it.z]));
      passos.push(await D(() => !document.getElementById('p3d-girar') && !document.getElementById('p3d-giro')) ? 'sem giro (segue a parede)' : 'GIRO NA PAREDE?');
    } else {
      const r = await dep('moverSel', it.x + 0.2, it.y + 0.1), b2 = await um(k); passos.push(r.ok && Math.abs(b2.x - it.x - 0.2) < 0.01 && Math.abs(b2.y - it.y - 0.1) < 0.01 ? 'mover' : 'MOVER? ' + JSON.stringify(r));
      await ac('movel-giro', (it.g + 90) % 360); await ac('movel-giro-fim'); const b3 = await um(k); passos.push(b3.g === (it.g + 90) % 360 ? 'girar' : 'GIRAR? ' + await aviso());
    }
    const am = await amostras();
    if (COM_COR[k]) { const alvo = am[am.length - 1]; if (alvo) await p.click('[data-corpeca="' + alvo[0] + '"]'); const b4 = await um(k), sv = await D(id => { const d = window.estado.deco; return d && d.moveis ? (d.moveis.find(m => m.id === id) || {}).c : null; }, it.id);
      passos.push(am.length === COM_COR[k] && am.every(a => a[2] >= 44 && a[3] >= 44) && b4.c === alvo[0] && sv === alvo[0] ? 'cor (' + am.length + ' amostras)' : 'COR? ' + JSON.stringify([am.length, b4.c, sv])); }
    else passos.push(am.length === 0 ? 'sem cor para escolher' : 'AMOSTRAS? ' + am.length);
    if (COM_MODELO[k]) { const ms2 = []; for (let q = 0; q < COM_MODELO[k]; q++) { await p.click('#p3d-modelo'); ms2.push((await um(k)).m); } passos.push(new Set(ms2).size === COM_MODELO[k] && ms2[ms2.length - 1] === 1 ? 'modelo (' + COM_MODELO[k] + ')' : 'MODELO? ' + ms2); }
    const bd = await D(() => { const e = document.getElementById('p3d-duplicar'); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
    if (bd) await p.click('#p3d-duplicar'); const dois = await todos(k), novo = dois[dois.length - 1];
    passos.push(bd && bd[0] >= 44 && bd[1] >= 44 && dois.length === 2 && novo.sel && novo.id !== it.id && novo.pa === dois[0].pa && (par || teto ? Math.abs(novo.z - dois[0].z) < 0.002 : true) && novo.c === dois[0].c ? 'duplicar' : 'DUPLICAR? ' + JSON.stringify([bd, dois.length, await aviso()]));
    await ac('movel-remover'); if ((await todos(k)).length === 1) { await pega(it.id); await ac('movel-remover'); } passos.push((await todos(k)).length === 0 ? 'remover' : 'REMOVER?');
    await solta(); ok(passos.every(s => !/\?/.test(s)), k + ': ' + passos.join(', '));
  }
  /* peça pequena em cima de um tampo: a cópia nasce ao lado, no mesmo tampo */
  await dep('colocar', 0, 4.4, 3.6, 90, -25); await poe('comoda'); const cmd = await um('comoda'); await solta(); await poe('pelucia'); let rr = await dep('moverSel', cmd.x, cmd.y), pl = await um('pelucia');
  await p.click('#p3d-duplicar'); const pls = await todos('pelucia');
  ok(rr.ok && pl.em === cmd.id && Math.abs(pl.z - 0.82) < 0.01 && pls.length === 2 && pls[1].em === cmd.id && Math.abs(pls[1].z - pl.z) < 0.01 && Math.hypot(pls[1].x - pl.x, pls[1].y - pl.y) > 0.25, 'pelúcia em cima da cômoda: duplicar põe outra ao lado, no mesmo tampo', pls.map(i => [i.x, i.y, i.z, i.em]));
  await solta(); ok((await dep('conferir')).length === 0, 'depois de tudo isso, nada ficou no ar nem fora da parede', await dep('conferir'));

  console.log('— guardar, reabrir e "Móveis originais"');
  await poeDeco(null); ok(JSON.stringify(await lista()) === JSON.stringify(l0), 'sem decoração guardada, os quartos voltam à arrumação de fábrica');
  const ids = await mv(), idDe = (r, k) => ids.filter(i => i.r === r && i.k === k)[0].id;
  await pega(idDe('suite', 'cama_ponte')); rr = await dep('moverSel', cs.x, cs.y - 0.08); await p.click('[data-corpeca="clara"]'); await solta();
  await pega(idDe('suite', 'tv_parede')); await ac('movel-remover'); await solta();
  await pega(idDe('quarto2', 'prateleira_led')); await p.click('[data-corpeca="rosa"]'); await solta();
  await pega(idDe('quarto_sup', 'tijolinho')); for (let q = 0; q < 3; q++) await ac('movel-empurra', [0, -1]); await ac('movel-empurra-fim'); await solta();
  await dep('colocar', 1, 0.5, 6.1, 0, -25); await poe('roupeiro_correr3'); await solta();
  const l1 = await lista(), salvo = await D(() => JSON.stringify(window.estado.deco)), dj = JSON.parse(salvo);
  ok(rr.ok && l1.length === l0.length && dj.v === 2 && dj.moveis.some(m => m.k === 'cama_ponte' && m.c === 'clara') && dj.moveis.some(m => m.k === 'tijolinho' && m.h) && salvo.length < await D(() => window.Planta.modelo.MAX_DECO), 'cama movida e em madeira clara, TV removida, fita rosa, tijolinho mais baixo, guarda-roupa novo: o deco guarda tudo e continua pequeno', [dj.v, dj.moveis.length, salvo.length]);
  await D(s => sessionStorage.setItem('decoTeste', s), salvo); await abre();
  const l2 = await lista(); ok(JSON.stringify(l2) === JSON.stringify(l1), 'reabrindo, tudo volta igual (lugar, parede, altura, apoio, modelo e cor de cada peça)', l2.map((x, i) => JSON.stringify(x) === JSON.stringify(l1[i]) ? null : [x, l1[i]]).filter(Boolean).slice(0, 3));
  ml = await malhas(); ok(ml.madClara >= 1 && ml.luzNeonR >= 1 && ml.lacaBrilho >= 1, 'e está desenhado: madeira clara, fita rosa, laca brilhante do guarda-roupa de correr', [ml.madClara, ml.luzNeonR, ml.lacaBrilho]);
  await ac('modo', 'moveis'); await ac('movel-originais'); const l3 = await lista();
  ok(JSON.stringify(l3) === JSON.stringify(l0) && await D(() => window.estado.deco.moveis === null), '"Móveis originais" devolve o conjunto de fábrica dos quartos, peça por peça', l3.map((x, i) => JSON.stringify(x) === JSON.stringify(l0[i]) ? null : [x, l0[i]]).filter(Boolean).slice(0, 3));
  await ac('modo', null); await D(() => { try { sessionStorage.removeItem('decoTeste'); } catch (e) {} });
  ok((await dep('conferir')).length === 0 && (await dep('estado')).pronto, 'no fim, tudo no lugar e o 3D de pé');
  ok(erros.length === 0, 'nenhum erro nem aviso no console', erros.slice(0, 4));
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO CERTO');
  await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error('ERRO DO TESTE', String(e.stack || e).slice(0, 900)); process.exit(1); });

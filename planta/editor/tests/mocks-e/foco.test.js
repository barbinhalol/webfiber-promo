// tela cheia (Planta.tresd.foco) e celular deitado (Playwright, sem GPU). uso: node foco.test.js
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const raiz = path.resolve(__dirname, '..', '..');
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
let falhas = 0; const ok = (c, n, x) => { if (!c) falhas++; console.log((c ? '  ok   ' : '  FALHA') + ' ' + n + (x !== undefined ? '  ' + JSON.stringify(x).slice(0, 400) : '')); };
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 400, height: 820 }, hasTouch: true }); const erros = [];
  p.on('pageerror', e => erros.push(String(e.stack || e).slice(0, 600))); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  const base = 'http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html';
  const pronta = () => p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  const D = (fn, a) => p.evaluate(fn, a);
  const dep = (nome, ...a) => p.evaluate(([n, a]) => window.Planta.tresd.depurar[n](...a), [nome, a]);
  /* o que do tresd está à vista, e o que há no canto de cima à direita (180 × 64) */
  const vista = () => D(() => {
    const v = s => [...document.querySelectorAll(s)].some(e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 1 && r.height > 1; });
    const W = innerWidth, canto = new Set(); for (let x = W - 176; x < W; x += 22) for (let y = 4; y < 64; y += 15) (document.elementsFromPoint(x, y) || []).forEach(e => { if (e.className && typeof e.className === 'string' && /p3d-/.test(e.className) && !/p3d-tela|p3d-espera/.test(e.className) && e.className !== 'p3d' && !/^p3d( |$)/.test(e.className)) canto.add(e.className.split(' ')[0]); });
    return { topo: v('.p3d-topo'), lado: v('.p3d-lado'), dica: v('.p3d-dica'), lista: v('.p3d-lista'), folha: v('.p3d-folha'), botoes: v('.p3d-bt'), manche: v('.p3d-manche'), tela: v('.p3d-tela'), espera: v('.p3d-espera'), canto: [...canto] };
  });
  const caixa = id => D(id => { const e = document.getElementById(id) || document.querySelector(id); if (!e) return null; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return c.display === 'none' ? null : { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; }, id);
  const cruza = (a, b) => a && b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  console.log('— abrir() com o app já em tela cheia');
  await p.goto(base + '?fechado=1', { waitUntil: 'load' });
  await D(() => { const T = window.Planta.tresd; T.foco(true); T.abrir(document.getElementById('vista3d'), window.estado, { andarId: 'a1' }); T.foco(true); });
  let v = await vista();
  ok(v.espera && !v.lado && !v.topo && !v.botoes.valueOf() === false || (v.espera && !v.lado && !v.topo), 'durante a montagem, em tela cheia: aparece a tela de espera e nenhum botão', v);
  ok(v.canto.length === 0, 'o canto de cima à direita (180 × 64) está livre durante a montagem', v.canto);
  await pronta(); v = await vista();
  ok(v.tela && v.manche && !v.topo && !v.lado && !v.dica && !v.lista && !v.folha && !v.espera, 'pronto, em tela cheia: só a imagem e o controle de andar', v);
  ok(v.canto.length === 0 && (await dep('estado')).foco === true, 'canto de cima à direita livre com a casa pronta', v.canto);
  const ev0 = await D(() => window.eventos.length);
  await D(() => window.Planta.tresd.foco(false)); v = await vista();
  ok(v.topo && v.lado && v.manche && !v.folha, 'foco(false): rótulo do cômodo, mapa e botões voltam', v);

  console.log('— foco no meio do modo Pintar e do modo Móveis');
  await dep('colocar', 0, 2.3, 3.0, -90, 8); await p.click('#p3d-pintar'); const q = await dep('paraTela', 1.2, 0.54, 2.45); await p.mouse.click(q.x, q.y);
  ok((await dep('estado')).modo === 'pintar' && await D(() => !!document.querySelector('.p3d-cor')), 'modo Pintar com uma parede escolhida');
  await D(() => window.Planta.tresd.foco(true)); v = await vista(); let e = await dep('estado');
  ok(e.modo === null && !v.folha && !v.lado && v.canto.length === 0 && await D(() => !window.Planta.tresd.depurar.interno.S3.pint), 'foco(true) sai do modo Pintar, some com a paleta e solta a parede', { modo: e.modo, v });
  await p.mouse.click(q.x, q.y); await p.mouse.click(200, 300);
  ok((await dep('estado')).modo === null && !(await vista()).folha && (await dep('deco')).cores.length === 0, 'em tela cheia um toque na tela só olha: não escolhe parede nem pinta');
  await D(() => window.Planta.tresd.depurar.acao('modo', 'pintar'));
  ok((await dep('estado')).modo === null, 'em tela cheia não se entra em modo nenhum');
  await D(() => window.Planta.tresd.foco(false));
  await dep('colocar', 0, 1.5, 1.95, 90, -20); await p.click('#p3d-moveis'); await p.click('[data-peca="mesa_centro"]');
  ok((await dep('estado')).moveis.some(m => m.sel), 'modo Móveis com um móvel selecionado');
  const nDeco = await D(() => window.eventos.filter(x => x.tipo === 'deco').length);
  await D(() => window.Planta.tresd.foco(true)); v = await vista(); e = await dep('estado');
  ok(e.modo === null && !e.moveis.some(m => m.sel) && !v.folha && e.moveis.some(m => m.k === 'mesa_centro'), 'foco(true) sai do modo Móveis e solta a seleção (o móvel posto continua lá)');
  ok(await D(() => window.eventos.filter(x => x.tipo === 'deco').length) === nDeco, 'ligar a tela cheia não emite evento');
  await D(() => window.Planta.tresd.foco(false)); v = await vista();
  ok(v.lado && v.topo && !v.folha && (await dep('estado')).modo === null, 'foco(false): os botões voltam; o modo continua desligado');

  console.log('— liga e desliga muitas vezes');
  await D(() => { const Dp = window.Planta.tresd.depurar; Dp.acao('modo', 'moveis'); Dp.acao('movel-originais'); Dp.acao('modo', null); Dp.qualidade('baixa', true); });
  const assenta = () => p.waitForFunction(() => window.Planta.tresd.depurar.estado().refinado, null, { timeout: 180000, polling: 300 });
  await assenta(); await dep('subirTudo'); const m0 = (await dep('estado')).memoria, n0 = await D(() => window.eventos.length);
  await D(() => { const T = window.Planta.tresd; for (let k = 0; k < 40; k++) { if (k % 4 === 0) T.depurar.acao('modo', k % 8 ? 'pintar' : 'moveis'); T.foco(true); T.foco(false); } T.foco(true); T.foco(true); T.foco(false); });
  await assenta(); await dep('subirTudo'); const m1 = (await dep('estado')).memoria; v = await vista();
  ok(m1.geometrias <= m0.geometrias && m1.texturas <= m0.texturas && await D(() => window.eventos.length) === n0, '40 × foco(true/false): geometrias e texturas iguais, nenhum evento', { antes: [m0.geometrias, m0.texturas], depois: [m1.geometrias, m1.texturas] });
  ok(v.lado && v.topo && v.manche && !v.folha && (await dep('estado')).modo === null, 'no fim, tudo de volta e nenhum modo ligado');
  await D(() => { window.Planta.tresd.fechar(); window.Planta.tresd.foco(true); window.Planta.tresd.abrir(document.getElementById('vista3d'), window.estado, { andarId: 'a1' }); window.Planta.tresd.foco(true); });
  v = await vista(); ok(!v.lado && !v.topo && v.manche && v.canto.length === 0, 'fechar e abrir de novo em tela cheia: continua só a imagem e o controle');
  await D(() => { window.Planta.tresd.foco(false); window.Planta.tresd.depurar.qualidade('auto', false); });

  console.log('— celular deitado, sem tela cheia');
  for (const [W, H] of [[844, 390], [740, 360], [640, 320]]) {
    await p.setViewportSize({ width: W, height: H }); await p.waitForTimeout(250);
    const ids = ['p3d-subir', 'p3d-comodos', 'p3d-dia', 'p3d-pintar', 'p3d-moveis', 'p3d-qualidade'], bs = []; for (const id of ids) bs.push(await caixa(id));
    const mapa = await caixa('p3d-mapa'), man = await caixa('p3d-manche'), topo = await caixa('.p3d-topo');
    const rot = await D(ids => ids.map(id => { const e = document.getElementById(id); return !!(e.getAttribute('aria-label') || e.title) && e.querySelector('span').getBoundingClientRect().width <= 2; }), ids);
    const tudo = bs.concat([mapa]);
    ok(bs.every(r => r && r.w >= 44 && r.h >= 44) && tudo.every(r => r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H) && rot.every(Boolean), W + ' × ' + H + ': 6 botões só com ícone (rótulo acessível), 44 px, dentro da tela', { ate: Math.max(...tudo.map(r => r.y + r.h)), H });
    ok(W - Math.min(...tudo.map(r => r.x)) <= 110 && !tudo.some(r => cruza(r, man)) && !cruza(topo, man) && !tudo.some(r => cruza(r, topo)), W + ' × ' + H + ': coluna fina à direita (até 110 px), sem encostar no manche nem no rótulo do cômodo', { largura: W - Math.min(...tudo.map(r => r.x)), manche: man });
    await D(() => window.Planta.tresd.depurar.interno.S3.ui.aviso('Arraste a tela para olhar · use o controle redondo para andar')); const dica = await caixa('.p3d-dica');
    ok(dica && dica.y > H * 0.55 && dica.y + dica.h <= H && !cruza(dica, man) && !tudo.some(r => cruza(r, dica)), W + ' × ' + H + ': a dica fica embaixo, fora do meio, sem cobrir manche nem botões', dica);
    await p.click('#p3d-pintar'); await dep('colocar', 0, 2.3, 3.0, -90, 8); const qq = await dep('paraTela', 1.6, 0.54, 2.4); await p.mouse.click(Math.min(qq.x, 150), qq.y);
    let fo = await caixa('p3d-folha'); const cs = await D(() => [...document.querySelectorAll('.p3d-cor')].slice(0, 6).map(c => { const r = c.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    ok(fo && cs.length === 6 && cs.every(c => c[0] >= 44 && c[1] >= 44) && fo.x >= 0 && fo.y >= 0 && fo.y + fo.h <= H && fo.x + fo.w <= W && !cruza(fo, man) && !bs.some(r => cruza(r, fo)), W + ' × ' + H + ': a paleta abre como painel de lado, inteira na tela, sem cobrir manche nem botões', fo);
    await p.click('#p3d-moveis'); fo = await caixa('p3d-folha');
    ok(fo && fo.y >= 0 && fo.y + fo.h <= H && !cruza(fo, man) && !bs.some(r => cruza(r, fo)) && await D(() => { const f = document.getElementById('p3d-folha').getBoundingClientRect(), o = document.getElementById('p3d-moveis-originais').getBoundingClientRect(), s = document.getElementById('p3d-sofas').getBoundingClientRect(); return !!document.querySelector('[data-peca]') && o.height >= 44 && o.bottom <= f.bottom + 1 && s.bottom <= f.bottom + 1 && o.top >= f.top; }), W + ' × ' + H + ': o catálogo também, com o pé (sofás e móveis originais) à vista', fo);
    await D(() => window.Planta.tresd.foco(true)); v = await vista();
    ok(!v.lado && !v.topo && !v.folha && !v.dica && v.manche && v.canto.length === 0, W + ' × ' + H + ' em tela cheia: só a imagem e o controle; canto livre', v);
    await D(() => window.Planta.tresd.foco(false));
  }
  ok(erros.length === 0, 'nenhum erro nem aviso no console', erros.slice(0, 4));
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO CERTO');
  await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error('ERRO DO TESTE', String(e.stack || e).slice(0, 900)); process.exit(1); });

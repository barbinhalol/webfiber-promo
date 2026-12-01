// etapa 3, parte B (2ª leva): peças novas, computador alinhado à mesa, cor da peça, luzes de enfeite. uso: node pecas.test.js [larg alt]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const raiz = path.resolve(__dirname, '..', '..'); const W = +process.argv[2] || 400, H = +process.argv[3] || 820;
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
let falhas = 0; const ok = (c, n, x) => { if (!c) falhas++; console.log((c ? '  ok   ' : '  FALHA') + ' ' + n + (x !== undefined ? '  ' + JSON.stringify(x).slice(0, 420) : '')); };
const NOVAS = ['luminaria_globo', 'lanterna_decor', 'colecao_livros', 'jiboia', 'espada', 'pufe', 'tapete_redondo', 'caixa_som', 'console_jogo', 'estante_iluminada', 'neon_parede', 'pc_mesa', 'cadeira_gamer'];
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
  const mv = async () => (await dep('estado')).moveis, um = async k => (await mv()).filter(i => i.k === k).pop();
  const atualiza = () => D(() => window.Planta.tresd.atualizar(window.estado)).then(() => p.waitForFunction(() => !window.Planta.tresd.depurar.estado().atualizando, null, { timeout: 120000 }));
  const poe = k => D(k => { const Dp = window.Planta.tresd.depurar; if (Dp.estado().modo !== 'moveis') Dp.acao('modo', 'moveis'); Dp.acao('movel-por', k); }, k);
  const solta = () => ac('movel-soltar');
  const pega = id => dep('pegar', id);
  const entrada = id => D(id => { const d = window.estado.deco; return d && d.moveis ? d.moveis.find(m => m.id === id) || null : null; }, id);
  const malhas = () => D(() => { const S = window.Planta.tresd.depurar.interno.S3, o = {}; S.motor.cena.traverse(m => { if (m.isMesh && m.name) o[m.name] = (o[m.name] || 0) + 1; }); return o; });
  const amostras = () => D(() => [...document.querySelectorAll('[data-corpeca]')].map(e => { const r = e.getBoundingClientRect(); return [e.getAttribute('data-corpeca'), e.getAttribute('aria-pressed'), Math.round(r.width), Math.round(r.height), e.getAttribute('aria-label')]; }));
  const aviso = () => D(() => document.querySelector('.p3d-dica').textContent);
  await p.goto(url + '&fechado=1'); await D(() => { try { sessionStorage.removeItem('decoTeste'); } catch (e) {} }); await abre();

  console.log('— peças novas no catálogo (' + W + ' × ' + H + ')');
  await dep('colocar', 0, 0.9, 2.2, 90, -25); await ac('modo', 'moveis');
  const cats = await D(() => [...document.querySelectorAll('[data-cat]')].map(e => e.getAttribute('data-cat'))), noCat = {};
  for (const c of cats) { await ac('movel-cat', c); (await D(() => [...document.querySelectorAll('[data-peca]')].map(e => e.getAttribute('data-peca')))).forEach(k => { noCat[k] = c; }); }
  ok(NOVAS.every(k => noCat[k]), 'as 13 peças novas aparecem no catálogo, cada uma na sua categoria', NOVAS.map(k => k + ':' + noCat[k]).join(' '));
  await p.waitForFunction(n => { const S = window.Planta.tresd.depurar.interno.S3; return !S.bomba && Object.keys(S.minis).length >= n; }, Object.keys(noCat).length, { timeout: 240000, polling: 300 });
  const mi = await D(ks => { const S = window.Planta.tresd.depurar.interno.S3; return ks.map(k => [k, typeof S.minis[k] === 'string' && /^data:image\/png/.test(S.minis[k]) ? S.minis[k].length : 0]); }, NOVAS);
  ok(mi.every(m => m[1] > 600), 'cada peça nova tem miniatura desenhada (não vazia)', mi.filter(m => m[1] <= 600));
  const nomes = await D(() => { const Dp = window.Planta.tresd.depurar, o = []; [...document.querySelectorAll('[data-cat]')].forEach(c => { Dp.acao('movel-cat', c.getAttribute('data-cat')); document.querySelectorAll('[data-peca]').forEach(e => o.push(e.textContent)); }); return o.join(' | '); });
  ok(!/funko|boneco|playstation|xbox|nintendo|alexa|jbl|samsung|\blg\b|apple|razer|logitech|ikea/i.test(nomes), 'nenhum nome de marca nem boneco de coleção no catálogo');
  for (const k of NOVAS.filter(k => k !== 'neon_parede')) {
    await dep('colocar', 0, 0.9, 2.2, 90, -25); await poe(k); const it = await um(k);
    ok(!!it && it.sel && !it.oculto, 'põe: ' + k, it ? [it.x, it.y, it.z] : await aviso());
    if (it) await ac('movel-remover');
  }
  const azul0 = (await malhas()).luzNeonA || 0;   /* etapa 4, parte 2: o quarto da Letícia já tem fita de LED azul de fábrica; conta-se o que há antes do neon */
  await ac('modo', null); await dep('colocar', 0, 1.6, 4.6, 0, 6); await poe('neon_parede'); let ne = await um('neon_parede');
  ok(ne && ne.pa === 1 && ne.m === 1 && Math.abs(ne.z + 0.25 - 1.6) < 0.02, 'o neon nasce na parede para onde a pessoa olha, com o centro a 1,6 m', ne && [ne.x, ne.y, ne.z, ne.m]);
  let am = await amostras(); ok(am.length === 3 && am.every(a => a[2] >= 44 && a[3] >= 44 && a[1] === 'false'), 'neon: 3 amostras de cor (rosa, azul, amarelo), alvos de 44 px', am);
  let ml = await malhas(); ok(ml.luzNeonR >= 1 && ml.luzHaloR >= 1 && (ml.luzNeonA || 0) === azul0, 'sem cor escolhida o neon é rosa, com o clarão na parede', [ml.luzNeonR, ml.luzHaloR]);
  await p.click('[data-corpeca="azul"]'); ne = await um('neon_parede'); ml = await malhas(); am = await amostras();
  ok(ne.c === 'azul' && (await entrada(ne.id)).c === 'azul' && ml.luzNeonA >= 1 && ml.luzHaloA >= 1 && !ml.luzNeonR && am.find(a => a[0] === 'azul')[1] === 'true', 'tocar na amostra azul: tubo e clarão azuis, amostra marcada, cor guardada no deco', [ne.c, ml.luzNeonA, ml.luzHaloA]);
  const ms = []; for (let k = 0; k < 6; k++) { await p.click('#p3d-modelo'); ms.push((await um('neon_parede')).m); }
  ok(ms.join() === '2,3,4,5,6,1' && (await um('neon_parede')).c === 'azul', 'o neon tem 6 desenhos (coração, estrela, raio, lua, "OI", "LAR") e a cor não se perde ao trocar', ms);
  const lz = await D(() => { const S = window.Planta.tresd.depurar.interno.S3, o = []; S.motor.cena.traverse(m => { if (m.isMesh && /^luz(Neon|Halo|Suave)/.test(m.name)) o.push([m.name, m.castShadow, m.receiveShadow, m.layers.mask, m.material.blending, m.material.depthWrite]); }); return o; });
  ok(lz.length >= 2 && lz.every(m => !m[1] && !m[2]) && lz.filter(m => /Halo/.test(m[0])).every(m => m[3] === 2 && m[4] === 2 && m[5] === false), 'luzes de enfeite não lançam nem recebem sombra; o clarão é somado por cima, fora do passe de oclusão', lz);
  await solta();

  console.log('— computador em cima da escrivaninha');
  await dep('colocar', 0, 0.9, 2.2, 90, -25); await poe('escrivaninha'); let ms0 = await um('escrivaninha'); await solta();
  await poe('pc_mesa'); let pc = await um('pc_mesa'); let r = await dep('moverSel', ms0.x, ms0.y); pc = await um('pc_mesa');
  ok(r.ok && Math.abs(pc.z - 0.755) < 0.01 && pc.em === ms0.id && pc.g === ms0.g && Math.hypot(pc.x - ms0.x, pc.y - ms0.y) < 0.03, 'o computador assenta no tampo (75,5 cm), preso à escrivaninha e virado como ela', [pc.z, pc.em, pc.g, ms0.g]);
  const eixo = g => { const a = g * Math.PI / 180; return { f: [Math.cos(a), Math.sin(a)], l: [Math.sin(a), -Math.cos(a)] }; }, e0 = eixo(ms0.g);
  r = await dep('moverSel', ms0.x + e0.l[0] * 0.45, ms0.y + e0.l[1] * 0.45); pc = await um('pc_mesa');
  let du = (pc.x - ms0.x) * e0.l[0] + (pc.y - ms0.y) * e0.l[1], dv = (pc.x - ms0.x) * e0.f[0] + (pc.y - ms0.y) * e0.f[1];
  ok(r.ok && pc.z > 0.7 && Math.abs(du) <= (1.1 - 0.95) / 2 + 0.1 + 0.005 && Math.abs(dv) <= (0.55 - 0.5) / 2 + 0.1 + 0.005, 'puxado para a ponta da mesa, ele não fica pendurado: o centro é trazido para dentro do tampo', [+du.toFixed(3), +dv.toFixed(3)]);
  const g1 = pc.g; await p.click('#p3d-girar'); pc = await um('pc_mesa');
  ok(pc.g === g1 && /não cabe/i.test(await aviso()), 'girar o computador de lado nessa mesa estreita não cabe: fica como estava, com aviso', [pc.g, await aviso()]);
  await pega(ms0.id); await ac('movel-girar', 15); await ac('movel-giro-fim'); const ms1 = await um('escrivaninha'); pc = await um('pc_mesa');
  ok(ms1.g !== ms0.g ? pc.g === ms1.g && pc.em === ms1.id : true, 'girar a escrivaninha leva o computador junto, no mesmo giro', [ms0.g, ms1.g, pc.g]);
  await solta(); await poe('criado_mudo'); const cm = await um('criado_mudo'); await solta(); await pega(pc.id); r = await dep('moverSel', cm.x, cm.y); pc = await um('pc_mesa');
  ok(!(pc.z > 0.5 && pc.em === cm.id), 'em cima do criado-mudo o computador não cabe (não assenta ali)', [r.ok, pc.z, pc.em]);
  await solta(); await poe('abajur'); r = await dep('moverSel', ms1.x, ms1.y); let ab = await um('abajur');
  ok(!r.ok || ab.em !== ms1.id, 'outra peça não entra no lugar ocupado pelo computador', [r.ok, r.motivo]);
  if (ab) { await ac('movel-remover'); } await solta();

  console.log('— cor da peça');
  const sofa = (await mv()).find(i => /^sofa[23]$/.test(i.k) && !i.oculto); await dep('colocar', 0, sofa.x - 1.2, sofa.y - 1.5, 50, -20); await pega(sofa.id);
  am = await amostras(); ok(am.length === 9 && am.every(a => a[2] >= 44 && a[3] >= 44), 'sofá selecionado: 9 amostras de tecido na folha (caramelo veio com o sofá da sala de cima; branco e azul-marinho, com o quarto da Letícia, na etapa 4 parte 2), alvos de 44 px', am.map(a => a[0]));
  const fh = await D(() => Math.round(document.getElementById('p3d-folha').getBoundingClientRect().height)); ok(fh <= Math.max(H * 0.53, 300) + 2, 'a folha com as amostras não cobre mais que o limite de sempre', [fh, H]);
  const nd0 = await D(() => window.eventos.filter(e => e.tipo === 'deco').length);
  const tecAz0 = (await malhas()).tecAzul || 0;   /* etapa 4, parte 2: os enfeites dos quartos já usam tecido azul; conta-se o que há antes */
  await p.click('[data-corpeca="azul"]'); let sf = (await mv()).find(i => i.id === sofa.id); ml = await malhas();
  ok(sf.c === 'azul' && (await entrada(sofa.id)).c === 'azul' && ml.tecAzul > tecAz0 && await D(() => window.eventos.filter(e => e.tipo === 'deco').length) === nd0 + 1, 'tocar em "azul": o sofá muda de tecido na hora, um evento deco, cor guardada', [sf.c, ml.tecAzul]);
  ok(/Modelo: (reto|retrátil|baixo)/i.test(await D(() => document.getElementById('p3d-modelo').textContent)), 'com cor escolhida, o botão de modelo fala da forma (reto, retrátil, baixo)', await D(() => document.getElementById('p3d-modelo').textContent));
  await p.click('[data-corpeca="azul"]'); sf = (await mv()).find(i => i.id === sofa.id); ml = await malhas();
  ok(sf.c === '' && !('c' in (await entrada(sofa.id))) && (ml.tecAzul || 0) === tecAz0, 'tocar de novo na mesma amostra volta à cor original do modelo', [sf.c, ml.tecAzul || 0]);
  await p.click('#p3d-desfazer'); sf = (await mv()).find(i => i.id === sofa.id); ok(sf.c === 'azul', 'Desfazer traz a cor de volta', sf.c);
  await p.click('#p3d-refazer'); sf = (await mv()).find(i => i.id === sofa.id); ok(sf.c === '', 'Refazer tira de novo', sf.c);
  await pega(sofa.id); await p.click('[data-corpeca="terracota"]'); await solta();
  await dep('colocar', 0, 0.9, 2.2, 90, -25); await poe('mesa_centro'); let mc = await um('mesa_centro'); am = await amostras();
  ok(am.map(a => a[0]).join() === 'clara,media,escura', 'mesa de centro em madeira: amostras clara, média e escura', am.map(a => a[0]));
  const clara0 = (await malhas()).madClara || 0;   /* etapa 4, parte 2: o espelho do Quarto Pai e Mãe já nasce com moldura de madeira clara; conta-se o que há antes */
  await p.click('[data-corpeca="clara"]'); ml = await malhas(); ok((await um('mesa_centro')).c === 'clara' && ml.madClara > clara0, 'madeira clara aplicada', ml.madClara);
  await p.click('[data-corpeca="escura"]'); ml = await malhas(); ok((await um('mesa_centro')).c === 'escura' && (ml.madClara || 0) === clara0, 'trocar para escura tira a clara', (await um('mesa_centro')).c);
  await p.click('#p3d-modelo'); mc = await um('mesa_centro'); am = await amostras();
  ok(mc.m === 2 && mc.c === '' && am.map(a => a[0]).join() === 'branca,preta', 'no modelo branco as amostras passam a ser de laca (branca, preta) e a cor de madeira sai', [mc.m, mc.c, am.map(a => a[0])]);
  await p.click('[data-corpeca="preta"]'); mc = await um('mesa_centro'); ok(mc.c === 'preta' && (await entrada(mc.id)).c === 'preta' && (await entrada(mc.id)).m === 2, 'laca preta aplicada e guardada junto do modelo', await entrada(mc.id));
  await solta(); await poe('pufe'); await p.click('[data-corpeca="verde"]'); const pf = await um('pufe'); await p.click('#p3d-duplicar'); const pfs = (await mv()).filter(i => i.k === 'pufe');
  ok(pfs.length === 2 && pfs.every(i => i.c === 'verde'), 'Duplicar leva a cor junto', pfs.map(i => i.c));
  await solta(); await poe('abajur'); am = await amostras(); ok(am.length === 0, 'peça sem cor para escolher (abajur) não mostra amostras', am.length); await ac('movel-remover'); await solta();

  console.log('— guardar, reabrir, planta mudando, lixo no deco');
  const salvo = await D(() => JSON.stringify(window.estado.deco)), l0 = (await mv()).map(i => [i.k, i.r, i.x, i.y, i.z, i.em, i.pa, i.g, i.m, i.c]);
  const dj = JSON.parse(salvo); ok(dj.moveis.filter(m => m.c).length >= 5 && salvo.length < await D(() => window.Planta.modelo.MAX_DECO), 'o deco guarda a cor de cada peça (campo c) e continua pequeno', [dj.moveis.filter(m => m.c).map(m => m.k + ':' + m.c).join(' '), salvo.length]);
  await D(s => sessionStorage.setItem('decoTeste', s), salvo); await abre();
  ok(JSON.stringify((await mv()).map(i => [i.k, i.r, i.x, i.y, i.z, i.em, i.pa, i.g, i.m, i.c])) === JSON.stringify(l0), 'reabrindo, tudo volta igual: cores, modelos, o computador na mesa, o neon na parede');
  ml = await malhas(); ok(ml.tecTerra >= 1 && ml.tecVerde >= 1 && ml.luzNeonA >= 1, 'e as cores estão desenhadas de novo', [ml.tecTerra, ml.tecVerde, ml.luzNeonA]);
  await D(() => window.Planta.modelo.inserirColuna(window.estado, 'a1', 'sala', 0, { dist: 1.2, larg: 0.3, prof: 0.2 })); await atualiza();
  let l1 = await mv(); ok((await dep('estado')).pronto && l0.filter(i => i[9]).every(i => l1.some(j => j.k === i[0] && j.c === i[9])), 'coluna nova na sala: as cores continuam nas peças', l1.filter(i => i.c).map(i => i.k + ':' + i.c).join(' '));
  await D(() => { window.Planta.modelo.reiniciar(window.estado, window.Planta.BASE); }); await atualiza();
  ok(JSON.stringify((await mv()).map(i => [i.k, i.r, i.x, i.y, i.z, i.em, i.pa, i.g, i.m, i.c])) === JSON.stringify(l0), 'depois de Reiniciar a planta, tudo no lugar e na cor guardados');
  const lixo = { v: 1, sofa: 1, cores: [], moveis: [
    { k: 'pufe', a: 'a1', r: 'sala', x: 2.0, y: 2.6, g: 0, c: 'roxo-que-nao-existe', id: 'm1' }, { k: 'pufe', a: 'a1', r: 'sala', x: 2.0, y: 3.4, g: 0, c: 'azul', id: 'm2' },
    { k: 'abajur', a: 'a1', r: 'sala', x: 2.0, y: 4.2, g: 0, c: 'azul', id: 'm3' }, { k: 'mesa_centro', a: 'a1', r: 'sala', x: 1.2, y: 3.4, g: 0, m: 2, c: 'escura', id: 'm4' },
    { k: 'mesa_centro', a: 'a1', r: 'sala', x: 1.2, y: 4.6, g: 0, m: 9, c: 7, id: 'm5' }, { k: 'pufe', a: 'a1', r: 'sala', x: 2.6, y: 2.6, g: 0, c: { toString: 1 }, id: 'm6' } ] };
  await D(d => { window.estado.deco = d; window.Planta.tresd.atualizar(window.estado); }, lixo); l1 = await mv();
  ok(l1.length === 6 && l1.map(i => i.c).join() === ',azul,,,,' && l1[3].m === 2 && l1[4].m === 0 && (await dep('estado')).pronto, 'cor que não existe, cor em peça sem paleta, cor de madeira em modelo de laca, modelo fora da lista: ignorados em silêncio; o resto vale', l1.map(i => [i.k, i.m, i.c]));
  ok(await D(() => { const d = window.Planta.tresd.depurar.interno.S3.deco; return d.v === 1 || d.v === undefined; }), 'só cor de peça não faz o deco virar v: 2 (leitores antigos ignoram o campo novo)');
  await D(() => { window.estado.deco = null; window.Planta.tresd.atualizar(window.estado); });

  console.log('— jiboia, tapete redondo e brilho das luzes');
  const baixo = (x, y) => D(([x, y]) => { const S = window.Planta.tresd.depurar.interno.S3; let mn = 1e9; S.motor.cena.traverse(m => { if (!m.isMesh || (m.name !== 'planta' && m.name !== 'verde')) return; const P = m.geometry.attributes.position.array; for (let i = 0; i < P.length; i += 3) if (Math.hypot(P[i] - x, -P[i + 2] - y) < 0.36 && P[i + 1] > 0.3) mn = Math.min(mn, P[i + 1]); }); return +mn.toFixed(3); }, [x, y]);
  await dep('colocar', 0, 1.6, 4.6, 0, 6); await poe('prateleira_parede'); const pr = await um('prateleira_parede'); await solta();
  await poe('jiboia'); r = await dep('moverSel', pr.x, pr.y); let jb = await um('jiboia'); await solta(); let zb = await baixo(jb.x, jb.y);
  ok(r.ok && jb.em === pr.id && zb < jb.z - 0.3 && zb > jb.z - 0.85, 'jiboia na prateleira de parede: os ramos caem de 30 a 80 cm pela frente', [jb.z, zb]);
  /* base 3: a mesa de jantar (1,4 × 1,7 m) só cabe num quarto vazio; a jiboia é posta ali e levada ao meio do tampo */
  await pega(jb.id); await ac('movel-remover'); await solta();
  await pega((await mv()).find(i => i.k === 'cama_ponte' && i.r === 'suite').id); await ac('movel-remover'); await solta();   /* etapa 4, parte 2: o quarto agora nasce com a cama; tira-se a cama para a mesa caber */
  await dep('colocar', 0, 4.4, 3.4, 90, -25); await poe('mesa_jantar'); const mj = await um('mesa_jantar'); await solta();
  await poe('jiboia'); r = await dep('moverSel', mj.x, mj.y); jb = await um('jiboia'); await solta(); zb = await baixo(jb.x, jb.y);
  ok(!!mj && r.ok && jb.em === mj.id && zb >= jb.z - 0.005, 'no meio da mesa de jantar os ramos ficam curtos, em cima do tampo (não atravessam a mesa)', [jb.z, zb]);
  await pega(mj.id); await ac('movel-remover'); await solta();
  await dep('colocar', 0, 0.9, 2.2, 90, -25); await poe('tapete_redondo'); const tp = await um('tapete_redondo'); await solta();
  const alc = await dep('alcance'); ok(!!tp && alc.every(x => x.falta.length === 0), 'o tapete redondo não barra o caminho', alc.map(x => x.falta));
  await poe('luminaria_globo'); await solta(); await p.waitForTimeout(600);
  const br = await D(() => { const S = window.Planta.tresd.depurar.interno.S3; let c = null; S.motor.cena.traverse(m => { if (m.isMesh && m.name === 'luzSuave') c = m.material.color; }); return c ? [c.r, S.motor.exposicao] : null; });
  ok(br && Math.abs(br[0] - 2.4 * Math.min(1.4, Math.max(0.3, 0.85 / br[1]))) < 0.08, 'o brilho da luminária acompanha a exposição da câmera (2,4 × 0,85 ÷ exposição)', br);
  await dep('noite', true); await p.waitForTimeout(2500);
  const bn = await D(() => { const S = window.Planta.tresd.depurar.interno.S3; let c = null; S.motor.cena.traverse(m => { if (m.isMesh && m.name === 'luzSuave') c = m.material.color; }); return c ? [c.r, S.motor.exposicao] : null; });
  ok(bn && Math.abs(bn[0] - 2.4 * Math.min(1.4, Math.max(0.3, 0.85 / bn[1]))) < 0.12, 'de noite também', bn); await dep('noite', false);
  await ac('modo', null);
  ok(erros.length === 0, 'nenhum erro nem aviso no console', erros.slice(0, 4));
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO CERTO');
  await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error('ERRO DO TESTE', String(e.stack || e).slice(0, 900)); process.exit(1); });

/* Testes de toque de verdade (eventos de toque pelo CDP) e de largura estreita — agente C. Uso: node tests/mocks-c/toque.js */
const { chromium, servidor, pagina, centroDe, ok, SAIDA } = require('./comum');
const path = require('path');
(async () => {
  const srv = await servidor();
  const browser = await chromium.launch();
  try {
    const { page, ctx, erros } = await pagina(browser, { celular: true, sem3d: true });
    const cdp = await ctx.newCDPSession(page);
    const dedo = (tipo, pts) => cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: pts.map((p) => ({ x: p.x, y: p.y, id: 1 })) });
    const toque = async (p, ms) => { await dedo('touchStart', [p]); await page.waitForTimeout(ms || 60); await dedo('touchEnd', []); await page.waitForTimeout(380); };
    const puxar = async (de, dy) => { await dedo('touchStart', [de]); for (let k = 1; k <= 6; k++) { await dedo('touchMove', [{ x: de.x, y: de.y + dy * k / 6 }]); await page.waitForTimeout(16); } await dedo('touchEnd', []); await page.waitForTimeout(350); };
    await page.click('#btn-dica-fechar');
    await page.waitForTimeout(300);

    // toque num cômodo abre a folha; o mesmo toque não aciona nada dentro dela
    const c = await centroDe(page, 'quarto2');
    await page.evaluate(() => { window.__cliques = []; document.addEventListener('click', (e) => { if (!e.target.closest('#planta')) window.__cliques.push(e.target.id || e.target.tagName); }, true); });
    await toque(c);
    ok(await page.isVisible('#folha-comodo'), 'toque (dedo) abre a folha do cômodo');
    ok((await page.evaluate(() => window.__cliques.length)) === 0, 'o click do mesmo toque não chega à folha', JSON.stringify(await page.evaluate(() => window.__cliques)));

    // puxar a folha: para cima abre inteira, para baixo recolhe e depois fecha
    const cab = await page.locator('#folha-comodo .folha-cab').boundingBox();
    const pega = { x: cab.x + cab.width / 2, y: cab.y + 12 };
    await puxar(pega, -70);
    ok(await page.evaluate(() => document.getElementById('folha-comodo').classList.contains('folha--expandida')), 'puxar o cabeçalho para cima abre a folha inteira');
    await page.screenshot({ path: path.join(SAIDA, 't-folha-expandida.png') });
    const cab2 = await page.locator('#folha-comodo .folha-cab').boundingBox();
    await puxar({ x: cab2.x + cab2.width / 2, y: cab2.y + 12 }, 50);
    ok(await page.evaluate(() => !document.getElementById('folha-comodo').classList.contains('folha--expandida') && !document.getElementById('folha-comodo').hidden), 'puxar um pouco para baixo recolhe');
    const cab3 = await page.locator('#folha-comodo .folha-cab').boundingBox();
    await puxar({ x: cab3.x + cab3.width / 2, y: cab3.y + 12 }, 110);
    ok(!(await page.isVisible('#folha-comodo')), 'puxar bastante para baixo fecha a folha');
    ok(await page.evaluate(() => window.Planta.app.situacao().selecionado === null), 'fechar a folha tira a seleção');

    // toque numa etiqueta de medida: o diálogo abre e fica com os padrões
    await page.click('#modo-medidas');
    await page.waitForTimeout(400);
    await page.click('#btn-aviso-fechar').catch(() => {});
    const etqs = await page.evaluate(() => Array.from(document.querySelectorAll('#planta [data-lado][class*="etq"]')).map((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, reg: e.getAttribute('data-regiao'), i: e.getAttribute('data-lado') }; }).filter((p) => p.y > 150));
    let ruins = [];
    for (const e of etqs.slice(0, 12)) {
      await toque(e);
      const st = await page.evaluate(() => ({ aberto: document.getElementById('dialogo-medida').open, auto: document.getElementById('medida-ponta-auto').checked, emp: document.getElementById('medida-modo-empurrar').checked, amb: document.getElementById('medida-ambos').checked }));
      if (!st.aberto || !st.auto || !st.emp || !st.amb) ruins.push(e.reg + ':' + e.i + ' ' + JSON.stringify(st));
      if (st.aberto) await page.click('#btn-medida-cancelar');
      await page.waitForTimeout(120);
    }
    ok(etqs.length > 0 && ruins.length === 0, 'toque em ' + Math.min(etqs.length, 12) + ' etiquetas: o diálogo abre e nada lá dentro é acionado', ruins.join(' | '));

    // segurar abre as observações (dedo parado)
    await page.click('#modo-ver');
    await page.waitForTimeout(250);
    const c2 = await centroDe(page, 'suite');
    await dedo('touchStart', [c2]); await page.waitForTimeout(650); await dedo('touchEnd', []); await page.waitForTimeout(350);
    ok(await page.isVisible('#folha-obs') && (await page.textContent('#obs-titulo')).trim() === 'Suíte', 'dedo parado abre as observações do cômodo', await page.textContent('#obs-titulo'));
    ok(await page.evaluate(() => document.activeElement !== document.getElementById('btn-obs-fechar') && !document.getElementById('folha-obs').hidden), 'e a folha continua aberta depois de soltar o dedo');
    await page.click('#btn-obs-fechar');

    // larguras estreitas
    for (const w of [380, 360, 320]) {
      await page.setViewportSize({ width: w, height: 700 });
      await page.waitForTimeout(250);
      const m = await page.evaluate(() => {
        const de = document.documentElement, fora = [];
        document.querySelectorAll('#barra-topo *, #barra-baixo *, #barra-andar *').forEach((el) => { const r = el.getBoundingClientRect(); if (r.width && (r.right > de.clientWidth + 0.5 || r.left < -0.5)) fora.push(el.id || el.className.baseVal || el.className || el.tagName); });
        const pequenos = [];
        document.querySelectorAll('#app button').forEach((b) => { const r = b.getBoundingClientRect(); if (r.width && (r.width < 43.5 || r.height < 43.5)) pequenos.push((b.id || b.className) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
        const tit = document.getElementById('titulo'), est = document.getElementById('estado-salvamento').getBoundingClientRect(), t = tit.getBoundingClientRect();
        return { sobra: de.scrollWidth - de.clientWidth, fora, pequenos, cortado: tit.scrollWidth > tit.clientWidth + 1, colide: t.right > est.left };
      });
      ok(m.sobra <= 0 && m.fora.length === 0, w + ' px: nada passa da largura da tela', 'sobra=' + m.sobra + ' ' + m.fora.slice(0, 5).join(','));
      ok(m.pequenos.length === 0, w + ' px: todos os botões visíveis têm pelo menos 44 px', m.pequenos.join(', '));
      ok(!m.colide, w + ' px: título e estado não se encostam', m.cortado ? '(título com reticências)' : '');
      await page.screenshot({ path: path.join(SAIDA, 't-largura-' + w + '.png') });
    }
    ok(erros.length === 0, 'sem erros no console', erros.join(' | '));
  } finally { await browser.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

/* Teste de fumaça da casca (agente C) com as IMITAÇÕES de dados/modelo/desenho. Uso: node tests/mocks-c/fumaca.js */
const { chromium, servidor, pagina, centroDe, tocar, ok, SAIDA } = require('./comum');
const path = require('path');
(async () => {
  const srv = await servidor();
  const browser = await chromium.launch();
  try {
    const { page, erros } = await pagina(browser, { mock: true, celular: true, sem3d: true });
    await page.screenshot({ path: path.join(SAIDA, 'mock-inicio.png') });
    const t = async (sel) => (await page.textContent(sel)).trim();
    ok(await t('#estado-texto') === 'Salvo só neste aparelho', 'estado inicial sem nuvem', await t('#estado-texto'));
    ok(await page.isVisible('#dica'), 'dica da primeira visita aparece');
    await page.click('#btn-dica-fechar');
    ok(!(await page.isVisible('#dica')), 'dica some ao dispensar');
    const largura = await page.evaluate(() => document.documentElement.scrollWidth);
    ok(largura <= 400, 'sem rolagem horizontal', 'scrollWidth=' + largura);

    // toque no cômodo -> folha
    await tocar(page, await centroDe(page, 'sala'), true);
    ok(await page.isVisible('#folha-comodo'), 'folha do cômodo abre');
    ok(await t('#comodo-nome') === 'Sala', 'nome do cômodo', await t('#comodo-nome'));
    await page.screenshot({ path: path.join(SAIDA, 'mock-comodo.png') });
    // medida pelo lado 0
    await page.click('#lado-0');
    ok(await page.isVisible('#dialogo-medida'), 'diálogo de medida abre');
    await page.screenshot({ path: path.join(SAIDA, 'mock-medida.png') });
    await page.fill('#medida-valor', 'abc');
    await page.click('#btn-medida-salvar');
    ok(await page.isVisible('#medida-erro'), 'erro em português para número inválido', await t('#medida-erro'));
    await page.fill('#medida-valor', '412');
    ok((await t('#medida-leitura')).includes('4,12 m'), 'leitura ao vivo entende centímetros', await t('#medida-leitura'));
    await page.click('#btn-medida-salvar');
    ok(!(await page.isVisible('#dialogo-medida')), 'diálogo fecha ao salvar');
    const comp = await page.evaluate(() => { const P = window.Planta, M = P.modelo, e = P.app.estado(); return M.lados(M.regiao(M.andar(e, 'a1'), 'sala'))[0].comp; });
    ok(Math.abs(comp - 4.12) < 0.002, 'planta ajustada para 4,12 m', String(comp));
    ok(await page.isEnabled('#btn-desfazer'), 'desfazer liberado');
    await page.waitForFunction(() => document.querySelector('#estado-texto').textContent.indexOf('Salvo') === 0);
    await page.click('#btn-desfazer');
    const comp2 = await page.evaluate(() => { const P = window.Planta, M = P.modelo, e = P.app.estado(); return M.lados(M.regiao(M.andar(e, 'a1'), 'sala'))[0].comp; });
    ok(Math.abs(comp2 - 4) < 0.002, 'desfazer volta para 4,00 m', String(comp2));
    await page.click('#btn-refazer');

    // lado inclinado só anota
    await page.click('#btn-comodo-fechar');
    await tocar(page, await centroDe(page, 'banho'), true);
    await page.click('#lado-2');
    ok(await page.isVisible('#medida-inclinado') && !(await page.isVisible('#medida-opcoes')), 'lado inclinado: explicação visível, opções escondidas');
    await page.fill('#medida-valor', '2,70');
    await page.click('#btn-medida-salvar');
    const anot = await page.evaluate(() => window.Planta.app.estado().medidas['a1:banho:2']);
    ok(anot && anot.confirmada && Math.abs(anot.valor - 2.7) < 0.001, 'lado inclinado: medida só anotada', JSON.stringify(anot));

    // paredes
    await page.click('#btn-comodo-fechar');
    await page.click('#modo-paredes');
    ok(await page.isVisible('#folha-parede') && await page.isVisible('#parede-vazio'), 'modo paredes mostra a instrução');
    const cq = await centroDe(page, 'quarto2');
    await tocar(page, { x: cq.x, y: cq.y }, true);
    ok(await page.isVisible('#parede-escolha'), 'cômodo sem lado: oferece a lista de paredes');
    await page.click('#parede-lado-1');
    ok(await page.isVisible('#parede-controles'), 'controles de passo aparecem');
    await page.click('#btn-parede-mais5');
    await page.click('#btn-parede-mais1');
    await page.screenshot({ path: path.join(SAIDA, 'mock-parede.png') });
    const viz = await t('#parede-vizinhos');
    ok(viz.includes('era'), 'mostra o novo comprimento dos vizinhos', viz.replace(/\s+/g, ' '));
    // arrastar a alça
    const alca = await page.$('[data-alca]');
    const bb = await alca.boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.mouse.down();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2 - 20, { steps: 4 });
    const durante = await t('#parede-vizinhos');
    await page.mouse.up();
    ok(durante.includes('era'), 'prévia durante o arraste mostra vizinhos', durante.replace(/\s+/g, ' '));

    // observações: segurar
    await page.click('#modo-ver');
    ok(await page.isVisible('#folha-comodo'), 'sair do modo paredes com cômodo escolhido mostra a folha do cômodo');
    await page.click('#btn-comodo-fechar');
    const cs = await centroDe(page, 'sala');
    await page.mouse.move(cs.x, cs.y); await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up();
    ok(await page.isVisible('#folha-obs'), 'segurar abre as observações');
    await page.fill('#obs-nova-texto', 'Tomada atrás do sofá\nconferir altura');
    await page.click('#btn-obs-adicionar');
    await page.fill('#obs-nova-texto', 'Segunda nota');
    await page.click('#btn-obs-adicionar');
    ok(await page.locator('#obs-lista .nota').count() === 2, 'duas notas na lista');
    await page.screenshot({ path: path.join(SAIDA, 'mock-obs.png') });
    await page.locator('#obs-lista .nota-editar').first().click();
    await page.locator('#obs-lista .nota-campo').fill('Segunda nota, corrigida');
    await page.locator('#obs-lista .nota-salvar').click();
    ok((await t('#obs-lista')).includes('corrigida'), 'editar nota');
    await page.locator('#obs-lista .nota-apagar').first().click();
    ok(await page.locator('#obs-lista .nota-confirmar').count() === 1, 'apagar pede confirmação na folha');
    await page.locator('#obs-lista .nota-confirmar').click();
    ok(await page.locator('#obs-lista .nota').count() === 1, 'nota apagada');
    await page.click('#btn-obs-fechar');
    ok(await t('#obs-total') === '1', 'contador de observações na barra', await t('#obs-total'));
    await page.click('#btn-observacoes');
    ok(await page.isVisible('#folha-lista') && await page.locator('#lista-obs .lista-item').count() === 1, 'lista geral agrupa as notas');
    await page.screenshot({ path: path.join(SAIDA, 'mock-lista.png') });
    await page.locator('#lista-obs .lista-item').first().click();
    ok(await page.isVisible('#folha-obs') && (await t('#obs-titulo')) === 'Sala', 'tocar na lista leva ao cômodo');
    await page.click('#btn-obs-fechar');

    // recarregar mantém tudo
    await page.waitForFunction(() => document.querySelector('#estado-texto').textContent.indexOf('Salvo') === 0);
    const antes = await page.evaluate(() => JSON.stringify(window.Planta.modelo.serializar(window.Planta.app.estado())));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.Planta.app.situacao().pronto);
    const depois = await page.evaluate(() => { const P = window.Planta, M = P.modelo, e = P.app.estado(); return { igual: JSON.stringify(M.serializar(e)), notas: M.obsListar(e).length, dica: !document.getElementById('dica').hidden }; });
    ok(depois.igual === antes && depois.notas === 1 && !depois.dica, 'recarregar mantém a planta, a nota e a dica dispensada');

    // aba 3D sem o módulo
    await page.click('#aba-3d');
    ok((await t('#vista3d')).includes('O passeio 3D ainda não está disponível'), 'aba 3D sem módulo mostra o aviso');
    ok(!(await page.isVisible('#barra-baixo')), 'barra de modos escondida na aba 3D');
    await page.screenshot({ path: path.join(SAIDA, 'mock-3d.png') });
    await page.click('#aba-croqui');
    ok(await page.isVisible('#barra-baixo'), 'volta ao croqui');
    ok(erros.length === 0, 'sem erros no console', erros.join(' | '));
  } finally { await browser.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

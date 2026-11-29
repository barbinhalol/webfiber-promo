/* Testes do salvamento (agente C) com um banco de mentira no lugar da capacidade `db`. Uso: node tests/mocks-c/nuvem.js [mock] */
const { chromium, servidor, pagina, centroDe, tocar, ok } = require('./comum');
const mock = process.argv[2] === 'mock';
const estadoTxt = (page) => page.evaluate(() => document.getElementById('estado-texto').textContent.trim());
const escritas = (page) => page.evaluate(() => (window.__fakeDbEscritas || []).map((e) => ({ c: e.caminho, i: e.inicio, f: e.fim })));
const esperaTxt = (page, t, ms) => page.waitForFunction((x) => document.getElementById('estado-texto').textContent.trim() === x, t, { timeout: ms || 8000 });
async function salaId(page) { return page.evaluate(() => { const P = window.Planta, a = P.modelo.andar(P.app.estado(), 'a1'); const rs = P.modelo.regioes(a); return (rs.find((r) => r.id === 'sala') || rs[0]).id; }); }
async function ladoReto(page, id) { return page.evaluate((id) => { const P = window.Planta, a = P.modelo.andar(P.app.estado(), 'a1'); return P.modelo.lados(P.modelo.regiao(a, id)).find((l) => l.eixo && l.comp > 1).i; }, id); }
async function corrigir(page, id, i, valor) {
  await page.evaluate(() => { const d = document.getElementById('dica'); if (!d.hidden) document.getElementById('btn-dica-fechar').click(); });
  if (!(await page.isVisible('#folha-comodo'))) await tocar(page, await centroDe(page, id), false);
  await page.click('#lado-' + i);
  if (valor.charAt(0) === '+' || valor.charAt(0) === '-') {      // relativo ao comprimento atual, em centímetros
    const comp = await page.evaluate(([id, i]) => { const P = window.Planta; return P.modelo.lados(P.modelo.regiao(P.modelo.andar(P.app.estado(), 'a1'), id))[i].comp; }, [id, i]);
    valor = String(Math.round(comp * 100 + Number(valor)));
  }
  await page.fill('#medida-valor', valor);
  await page.click('#btn-medida-salvar');
  if (await page.isVisible('#medida-erro')) console.log('    (diálogo recusou: ' + (await page.textContent('#medida-erro')) + ')');
}
(async () => {
  const srv = await servidor();
  const browser = await chromium.launch();
  try {
    /* 1. nuvem normal: nada escrito ao carregar; rajada vira poucas escritas; uma por vez por documento */
    {
      const { page, erros, ctx } = await pagina(browser, { mock, db: {}, sem3d: true });
      await esperaTxt(page, 'Salvo');
      ok(true, 'com banco: estado "Salvo"');
      await page.waitForTimeout(1500);
      ok((await escritas(page)).length === 0, 'nenhuma escrita ao carregar', JSON.stringify(await escritas(page)));
      const id = await salaId(page), i = await ladoReto(page, id);
      const comp = await page.evaluate(([id, i]) => { const P = window.Planta; return P.modelo.lados(P.modelo.regiao(P.modelo.andar(P.app.estado(), 'a1'), id))[i].comp; }, [id, i]);
      await corrigir(page, id, i, String(Math.round((comp + 0.07) * 100)));
      ok(await estadoTxt(page) === 'Salvando…', 'mostra "Salvando…" logo depois da mudança', await estadoTxt(page));
      await esperaTxt(page, 'Salvo');
      let es = await escritas(page);
      ok(es.filter((e) => e.c === 'planta/geometria').length === 1 && es.filter((e) => e.c === 'planta/anotacoes').length === 1, 'uma escrita por documento', JSON.stringify(es.map((e) => e.c)));
      // rajada de passos de parede
      await page.click('#btn-comodo-fechar');
      await page.click('#modo-paredes');
      await tocar(page, await centroDe(page, id), false);
      if (await page.isVisible('#parede-escolha')) await page.click('#parede-lado-' + i);
      for (let k = 0; k < 6; k++) await page.click('#btn-parede-mais1');
      await esperaTxt(page, 'Salvo');
      es = await escritas(page);
      const geo = es.filter((e) => e.c === 'planta/geometria');
      ok(geo.length <= 3, 'rajada de 6 passos virou no máximo 2 escritas novas de geometria', 'total=' + geo.length);
      let sobrepos = false;
      for (const c of ['planta/geometria', 'planta/anotacoes']) { const l = es.filter((e) => e.c === c); for (let k = 1; k < l.length; k++) if (l[k].i < l[k - 1].f) sobrepos = true; }
      ok(!sobrepos, 'uma escrita por vez por documento (sem sobreposição)');
      // desfazer também salva
      const antes = (await escritas(page)).length;
      await page.click('#btn-desfazer');
      await esperaTxt(page, 'Salvando…'); await esperaTxt(page, 'Salvo');
      ok((await escritas(page)).length > antes, 'desfazer também salva');
      // recarregar traz da nuvem
      const salvo = await page.evaluate(() => JSON.stringify(window.Planta.modelo.serializar(window.Planta.app.estado())));
      await page.evaluate(() => { Object.keys(localStorage).filter((k) => k.indexOf('planta-editor:v1:') === 0).forEach((k) => localStorage.removeItem(k)); });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.Planta.app.situacao().pronto);
      const depois = await page.evaluate(() => JSON.stringify(window.Planta.modelo.serializar(window.Planta.app.estado())));
      ok(depois === salvo, 'recarregar (sem espelho local) traz o mesmo estado da nuvem');
      await page.waitForTimeout(1500);
      ok((await escritas(page)).length === 0, 'nenhuma escrita ao recarregar');

      /* 2. outro aparelho: a mudança aparece sem perder o que está sendo digitado */
      const b = await pagina(browser, { mock, db: {}, sem3d: true, contexto: ctx });
      await b.page.evaluate(() => { const d = document.getElementById('dica'); if (!d.hidden) document.getElementById('btn-dica-fechar').click(); });
      await tocar(b.page, await centroDe(b.page, id), false);
      await b.page.click('#btn-comodo-obs');
      await b.page.fill('#obs-nova-texto', 'rascunho que não pode sumir');
      // A escreve uma nota no mesmo cômodo
      await page.evaluate(() => { const d = document.getElementById('dica'); if (!d.hidden) document.getElementById('btn-dica-fechar').click(); });
      await page.click('#modo-ver');
      await tocar(page, await centroDe(page, id), false);
      await page.click('#btn-comodo-obs');
      await page.fill('#obs-nova-texto', 'Nota vinda do outro aparelho');
      await page.click('#btn-obs-adicionar');
      await b.page.waitForFunction(() => document.getElementById('obs-lista').textContent.indexOf('Nota vinda do outro aparelho') >= 0, null, { timeout: 8000 });
      ok(true, 'B recebe a nota de A sem recarregar');
      ok(await b.page.inputValue('#obs-nova-texto') === 'rascunho que não pode sumir', 'o texto que B digitava continua no campo');
      // B está editando essa nota quando A muda outra coisa
      await b.page.locator('#obs-lista .nota-editar').first().click();
      await b.page.locator('#obs-lista .nota-campo').fill('edição em andamento em B');
      await page.fill('#obs-nova-texto', 'Segunda nota de A');
      await page.click('#btn-obs-adicionar');
      await b.page.waitForFunction(() => document.getElementById('obs-lista').textContent.indexOf('Segunda nota de A') >= 0, null, { timeout: 8000 });
      ok(await b.page.locator('#obs-lista .nota-campo').inputValue() === 'edição em andamento em B', 'a edição em andamento em B não foi apagada pela atualização');
      // B com o diálogo de medida aberto e A muda a geometria
      await b.page.locator('#obs-lista .nota-cancelar').click();
      await b.page.click('#btn-obs-comodo');
      await b.page.click('#lado-' + i);
      await b.page.fill('#medida-valor', '999');
      await page.click('#btn-obs-comodo');
      await page.click('#lado-' + i);
      await page.fill('#medida-valor', String(Math.round((comp + 0.21) * 100)));
      await page.click('#btn-medida-salvar');
      await b.page.waitForFunction(([id, i, alvo]) => { const P = window.Planta; return Math.abs(P.modelo.lados(P.modelo.regiao(P.modelo.andar(P.app.estado(), 'a1'), id))[i].comp - alvo) < 0.003; }, [id, i, comp + 0.21], { timeout: 8000 });
      ok(await b.page.inputValue('#medida-valor') === '999' && await b.page.isVisible('#dialogo-medida'), 'B recebe a geometria nova e o número que digitava continua no diálogo');
      await b.page.waitForTimeout(1300);
      ok((await escritas(b.page)).length === 0, 'B não escreveu nada só por receber mudanças');
      ok(erros.concat(b.erros).length === 0, 'sem erros no console (1 e 2)', erros.concat(b.erros).join(' | '));
      await ctx.close();
    }

    /* 3. escrita recusada: vira somente leitura e a tela volta ao que está salvo */
    {
      const { page, ctx } = await pagina(browser, { mock, db: { recusar: true }, sem3d: true, arm: { juntarMs: 150 } });
      const id = await salaId(page), i = await ladoReto(page, id);
      const antes = await page.evaluate(() => JSON.stringify(window.Planta.modelo.serializar(window.Planta.app.estado()).geometria));
      await corrigir(page, id, i, '+4');
      await esperaTxt(page, 'Só para ver');
      ok(await page.isVisible('#faixa-leitura'), 'escrita recusada: faixa de somente leitura');
      const depois = await page.evaluate(() => JSON.stringify(window.Planta.modelo.serializar(window.Planta.app.estado()).geometria));
      ok(depois === antes, 'escrita recusada: a planta volta ao que está salvo');
      const n = (await escritas(page)).length;
      await page.click('#btn-comodo-fechar').catch(() => {});
      await tocar(page, await centroDe(page, id), false);
      await page.click('#lado-' + i);
      ok(await page.isDisabled('#btn-medida-salvar'), 'somente leitura: botão de salvar medida desligado');
      await page.click('#btn-medida-cancelar');
      await page.waitForTimeout(500);
      ok((await escritas(page)).length === n, 'somente leitura: não tenta escrever de novo');
      await ctx.close();
    }

    /* 4. a plataforma já diz que a pessoa só lê */
    {
      const { page, ctx } = await pagina(browser, { mock, db: { podeEscrever: false }, sem3d: true, arm: { juntarMs: 150 } });
      ok(await page.isVisible('#faixa-leitura') && await estadoTxt(page) === 'Só para ver', 'can("data.write") = false: abre em somente leitura', await estadoTxt(page));
      await page.waitForTimeout(600);
      ok((await escritas(page)).length === 0, 'somente leitura desde o início: nenhuma escrita');
      await ctx.close();
    }

    /* 5. limite de carregamento: abre com a base e avisa; o que foi feito sobe na visita seguinte */
    {
      const { page, ctx } = await pagina(browser, { mock, db: { mudo: true }, sem3d: true, arm: { juntarMs: 150, limiteCargaMs: 700 } });
      ok(await page.isVisible('#aviso') && (await page.textContent('#aviso-texto')).indexOf('Não consegui abrir') === 0, 'limite de carga: avisa e abre com a base', (await page.textContent('#aviso-texto')).slice(0, 60));
      ok(await estadoTxt(page) === 'Sem conexão', 'limite de carga: estado "Sem conexão"', await estadoTxt(page));
      const id = await salaId(page), i = await ladoReto(page, id);
      await page.click('#btn-aviso-fechar');
      await corrigir(page, id, i, '+6');
      await page.waitForTimeout(500);
      const feito = await page.evaluate(() => JSON.stringify(window.Planta.modelo.serializar(window.Planta.app.estado())));
      // visita seguinte, agora com o banco respondendo
      const b = await pagina(browser, { mock, db: {}, sem3d: true, contexto: ctx, arm: { juntarMs: 150 } });
      const visto = await b.page.evaluate(() => JSON.stringify(window.Planta.modelo.serializar(window.Planta.app.estado())));
      ok(visto === feito, 'na visita seguinte a mudança feita sem conexão continua na tela');
      await esperaTxt(b.page, 'Salvo');
      const naNuvem = await b.page.evaluate(() => !!localStorage.getItem('__fakedb:planta/geometria') && !!localStorage.getItem('__fakedb:planta/anotacoes'));
      ok(naNuvem, 'e sobe para a nuvem (era mudança pendente da pessoa)');
      await ctx.close();
    }

    /* 6. banco fora do ar na hora de escrever */
    {
      const { page, ctx } = await pagina(browser, { mock, db: { offline: true }, sem3d: true, arm: { juntarMs: 150 } });
      const id = await salaId(page), i = await ladoReto(page, id);
      await corrigir(page, id, i, '+3');
      await esperaTxt(page, 'Sem conexão', 6000);
      ok(true, 'escrita falhou por conexão: estado "Sem conexão"');
      const guardado = await page.evaluate(() => { const t = localStorage.getItem('planta-editor:v1:geometria'); return !!t && JSON.parse(t).pendente === true; });
      ok(guardado, 'a mudança fica guardada no aparelho, marcada como pendente');
      await ctx.close();
    }

    /* 8. a nuvem responde depois do limite: a tela se atualiza sozinha, sem escrever nada */
    {
      const nota = { id: 'n1', texto: 'nota que já estava na nuvem', criada: '2026-11-01T10:00:00.000Z', editada: null };
      const { page, ctx } = await pagina(browser, { mock, db: { atraso: 1600 }, sem3d: true, arm: { juntarMs: 150, limiteCargaMs: 500 },
        init: 'localStorage.setItem("__fakedb:planta/anotacoes", ' + JSON.stringify(JSON.stringify({ medidas: {}, obs: { 'a1:sala': [nota] } })) + ')' });
      ok(await estadoTxt(page) === 'Sem conexão' && (await page.evaluate(() => window.Planta.modelo.obsListar(window.Planta.app.estado()).length)) === 0, 'nuvem lenta: abre com a base e "Sem conexão"', await estadoTxt(page));
      await page.waitForFunction(() => window.Planta.modelo.obsListar(window.Planta.app.estado()).length === 1, null, { timeout: 8000 });
      await esperaTxt(page, 'Salvo');
      ok(true, 'quando a nuvem responde, a nota aparece e o estado vira "Salvo"');
      await page.waitForTimeout(700);
      ok((await escritas(page)).length === 0, 'carga atrasada não escreve nada');
      await ctx.close();
    }

    /* 9. mudança pendente de outra visita + nuvem diferente: as observações dos dois lados ficam */
    {
      const daNuvem = { id: 'n1', texto: 'da nuvem', criada: '2026-11-01T10:00:00.000Z', editada: null };
      const daqui = { id: 'n2', texto: 'feita sem conexão', criada: '2026-11-02T10:00:00.000Z', editada: null };
      const espelho = { v: 1, dados: { medidas: {}, obs: { 'a1:sala': [daqui] } }, pendente: true, base: null };
      const { page, ctx } = await pagina(browser, { mock, db: {}, sem3d: true, arm: { juntarMs: 150 },
        init: 'if (!sessionStorage.getItem("ja")) { sessionStorage.setItem("ja", "1"); localStorage.setItem("__fakedb:planta/anotacoes", ' + JSON.stringify(JSON.stringify({ medidas: {}, obs: { 'a1:sala': [daNuvem] } })) + '); localStorage.setItem("planta-editor:v1:anotacoes", ' + JSON.stringify(JSON.stringify(espelho)) + '); }' });
      const textos = await page.evaluate(() => window.Planta.modelo.obsListar(window.Planta.app.estado()).map((x) => x.nota.texto).sort());
      ok(JSON.stringify(textos) === JSON.stringify(['da nuvem', 'feita sem conexão']), 'pendente local + nuvem diferente: as duas notas na tela', JSON.stringify(textos));
      await esperaTxt(page, 'Salvo');
      const nuvem = await page.evaluate(() => ((d) => (d && typeof d.json === 'string' ? JSON.parse(d.json) : d))(JSON.parse(localStorage.getItem('__fakedb:planta/anotacoes'))).obs['a1:sala'].map((n) => n.texto).sort());
      ok(JSON.stringify(nuvem) === JSON.stringify(['da nuvem', 'feita sem conexão']), 'e as duas vão para a nuvem', JSON.stringify(nuvem));
      await ctx.close();
    }

    /* 7. sem window.claude (página aberta fora do Artifact) */
    {
      const { page, ctx } = await pagina(browser, { mock, sem3d: true });
      ok(await estadoTxt(page) === 'Salvo só neste aparelho', 'sem banco: "Salvo só neste aparelho"', await estadoTxt(page));
      await ctx.close();
    }
  } finally { await browser.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

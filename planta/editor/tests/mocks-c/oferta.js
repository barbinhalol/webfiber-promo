/* Diálogo de medida: oferta de outro jeito de ajustar (Planta.modelo.alternativas) e cômodo interno — agente C. */
const { chromium, servidor, pagina, centroDe, tocar, ok, SAIDA } = require('./comum');
const path = require('path');
(async () => {
  const srv = await servidor();
  const browser = await chromium.launch();
  try {
    for (const celular of [true, false]) {
      const { page, erros } = await pagina(browser, { celular, sem3d: true });
      await page.click('#btn-dica-fechar');
      // confirma uma medida
      await tocar(page, await centroDe(page, 'quarto2'), celular);
      await page.click('#lado-1'); await page.fill('#medida-valor', '3,46'); await page.click('#btn-medida-salvar');
      await page.waitForTimeout(150);
      await page.click('#btn-comodo-fechar');
      // procura um lado cujo ajuste padrão desmente essa medida e que tem alternativa sem desmentir
      const caso = await page.evaluate(() => {
        const P = window.Planta, M = P.modelo, e = P.app.estado();
        for (const a of e.andares) for (const reg of M.regioes(a)) for (const l of M.lados(reg)) {
          if (!l.eixo || l.comp < 1 || a.id !== 'a1') continue;
          for (const d of [0.07, -0.07, 0.12]) {
            const c = M.clonar(e), r = M.esticar(c, a.id, reg.id, l.i, l.comp + d, { modo: reg.interno ? 'so-parede' : 'empurrar', ponta: 'auto', ambos: true });
            if (!r.ok || !r.desconfirmadas.length) continue;
            const alts = M.alternativas(e, a.id, reg.id, l.i, l.comp + d);
            if (alts.some((x) => x.ok && x.n === 0)) return { regiao: reg.id, i: l.i, valor: Math.round((l.comp + d) * 100), perdidas: r.desconfirmadas };
          }
        }
        return null;
      });
      ok(!!caso, (celular ? 'celular' : 'pc') + ': achei um ajuste que desmente a medida confirmada e tem alternativa', JSON.stringify(caso));
      if (caso) {
        await tocar(page, await centroDe(page, caso.regiao), celular);
        await page.waitForTimeout(250);
        await page.click('#lado-' + caso.i);
        await page.fill('#medida-valor', String(caso.valor));
        await page.click('#btn-medida-salvar');
        ok(await page.isVisible('#medida-oferta') && !(await page.isVisible('#btn-medida-salvar')), 'aparece a oferta no lugar dos botões', (await page.textContent('#medida-oferta-texto')).slice(0, 140) + ' | botão: ' + await page.textContent('#btn-medida-trocar'));
        ok(await page.evaluate(() => window.Planta.app.estado().medidas['a1:quarto2:1'].confirmada === true), 'nada foi aplicado ainda');
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(SAIDA, 'oferta-' + (celular ? 'cel' : 'pc') + '.png') });
        // mexer no número desfaz a oferta
        await page.fill('#medida-valor', String(caso.valor + 1));
        ok(!(await page.isVisible('#medida-oferta')) && await page.isVisible('#btn-medida-salvar'), 'mudar o número tira a oferta e devolve os botões');
        await page.fill('#medida-valor', String(caso.valor));
        await page.click('#btn-medida-salvar');
        await page.click('#btn-medida-trocar');
        const depois = await page.evaluate((c) => { const m = window.Planta.app.estado().medidas; return { antiga: m['a1:quarto2:1'], nova: m['a1:' + c.regiao + ':' + c.i], aberto: document.getElementById('dialogo-medida').open }; }, caso);
        ok(!depois.aberto && depois.antiga.confirmada === true && depois.nova && depois.nova.confirmada === true, 'aceitar a troca: as duas medidas ficam confirmadas', JSON.stringify(depois));
        // de novo, agora insistindo no jeito escolhido
        await page.click('#btn-desfazer');
        await page.click('#lado-' + caso.i);
        await page.fill('#medida-valor', String(caso.valor));
        await page.click('#btn-medida-salvar');
        await page.click('#btn-medida-manter');
        const insistiu = await page.evaluate(() => window.Planta.app.estado().medidas['a1:quarto2:1']);
        ok(insistiu.confirmada === false && insistiu.desatualizada === true, '"Salvar do meu jeito": aplica e a outra medida fica para conferir', JSON.stringify(insistiu));
        ok((await page.textContent('#aviso-texto')).indexOf('Confira de novo') === 0, 'o aviso diz qual medida conferir', await page.textContent('#aviso-texto'));
        await page.click('#btn-comodo-fechar');
      }
      // cômodo interno (lavabo) abre em "Só esta parede"
      const interno = await page.evaluate(() => { const P = window.Planta, a = P.modelo.andar(P.app.estado(), 'a1'); const r = P.modelo.regioes(a).find((x) => x.interno); return r ? r.id : null; });
      if (interno) {
        await page.click('#btn-aviso-fechar').catch(() => {});
        await tocar(page, await centroDe(page, interno), celular);
        await page.waitForTimeout(250);
        const nome = await page.textContent('#comodo-nome');
        await page.click('#lado-0');
        ok(await page.isChecked('#medida-modo-so-parede'), 'cômodo interno (' + nome.trim() + '): o diálogo abre em "Só esta parede"');
        await page.click('#btn-medida-cancelar');
        await page.click('#modo-paredes');
        await page.waitForTimeout(250);
        if (await page.isVisible('#parede-escolha')) await page.locator('#parede-lados .ficha').first().click();
        ok(await page.isVisible('#parede-controles') ? await page.isChecked('#parede-modo-so-parede') : true, 'e a folha de paredes também');
      }
      ok(erros.length === 0, 'sem erros no console', erros.join(' | '));
      await page.context().close();
    }
  } finally { await browser.close(); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

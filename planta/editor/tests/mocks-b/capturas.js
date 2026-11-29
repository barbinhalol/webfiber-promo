/* Capturas de tela da página de teste. Uso: node capturas.js [mock|real] [claro|escuro] [prefixo] [css]   (css = usa as variáveis do style.css de verdade)
   Gera saida/<prefixo>-<tela>-<andar>-<modo>.png em 400×820 (toque) e 1280×800. */
const { chromium } = require('playwright');
const path = require('path');
const fonte = process.argv[2] || 'mock';
const tema = process.argv[3] || 'claro';
const prefixo = (process.argv[4] || fonte) + (process.argv[5] === 'css' ? '-temaC' : '') + (tema === 'escuro' ? '-escuro' : '');
const url = 'file://' + path.join(__dirname, 'teste.html');
(async () => {
  const b = await chromium.launch();
  const telas = [
    { nome: 'cel', viewport: { width: 400, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
    { nome: 'pc', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }
  ];
  const erros = [];
  for (const t of telas) {
    const ctx = await b.newContext({ viewport: t.viewport, hasTouch: !!t.hasTouch, isMobile: !!t.isMobile, deviceScaleFactor: t.deviceScaleFactor });
    for (const andar of ['a1', 'a2']) {
      for (const modo of ['ver', 'medidas', 'paredes']) {
        const p = await ctx.newPage();
        p.on('pageerror', e => erros.push(`${t.nome} ${andar} ${modo}: ${e.message}`));
        p.on('console', m => { if (m.type() === 'error') erros.push(`${t.nome} ${andar} ${modo}: console ${m.text()}`); });
        await p.goto(`${url}?dados=${fonte}&modelo=${fonte}&andar=${andar}&modo=${modo}&demo=1${tema === 'escuro' ? '&tema=escuro' : ''}${process.argv[5] === 'css' ? '&css=real' : ''}`);
        await p.waitForFunction('window.PRONTO === true');
        if (modo === 'paredes') {
          await p.evaluate(a => { const id = a === 'a1' ? 'quarto2' : 'sala_sup'; vista.selecionar(id); vista.selecionarLado(id, a === 'a1' ? 1 : 2); }, andar);
        } else if (modo === 'ver') {
          await p.evaluate(a => { vista.selecionar(a === 'a1' ? 'suite' : 'quarto_sup'); }, andar);
        }
        await p.waitForTimeout(120);
        await p.screenshot({ path: path.join(__dirname, 'saida', `${prefixo}-${t.nome}-${andar}-${modo}.png`) });
        await p.close();
      }
    }
    await ctx.close();
  }
  await b.close();
  console.log(erros.length ? 'ERROS:\n' + erros.join('\n') : 'sem erros de página');
})();

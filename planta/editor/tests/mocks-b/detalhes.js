/* Capturas aproximadas para conferir o acabamento. Uso: node detalhes.js [mock|real] [claro|escuro] */
const { chromium } = require('playwright');
const path = require('path');
const fonte = process.argv[2] || 'real', tema = process.argv[3] || 'claro';
const url = 'file://' + path.join(__dirname, 'teste.html');
const alvos = [
  ['a1', 'banhos', 5.4, 3.2, 150], ['a1', 'entrada', 0.2, 0.9, 150], ['a1', 'cozinha', -2.2, 4.2, 120], ['a1', 'varanda', 3.0, 7.4, 130],
  ['a2', 'banheiro', -1.6, 0.9, 150], ['a2', 'piscina', 6.0, 1.4, 130], ['a2', 'escada', 1.4, 1.0, 170], ['a2', 'terraco', -0.6, 5.2, 110]
];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
  const erros = [];
  for (const [andar, nome, x, y, esc] of alvos) {
    const p = await ctx.newPage();
    p.on('pageerror', e => erros.push(e.message));
    p.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
    await p.goto(`${url}?dados=${fonte}&modelo=${fonte}&andar=${andar}&modo=${process.argv[4] || 'ver'}&barra=0${tema === 'escuro' ? '&tema=escuro' : ''}${process.argv[5] === 'css' ? '&css=real' : ''}`);
    await p.waitForFunction('window.PRONTO === true');
    await p.evaluate(([x, y, esc]) => {
      vista.zoom(esc / vista.escala());
      const t = vista.paraTela(x, y), r = document.getElementById('planta').getBoundingClientRect();
      /* arrasta com o mouse sintético não: usa a própria API — zoom mantém o centro, então desloca por eventos de ponteiro */
      const dx = r.left + r.width / 2 - t.x, dy = r.top + r.height / 2 - t.y, svg = document.getElementById('planta');
      const ev = (tipo, cx, cy) => svg.dispatchEvent(new PointerEvent(tipo, { pointerId: 7, pointerType: 'mouse', button: 0, buttons: 1, clientX: cx, clientY: cy, bubbles: true }));
      ev('pointerdown', 10, 10); ev('pointermove', 30, 30); ev('pointermove', 30 + dx, 30 + dy); ev('pointerup', 30 + dx, 30 + dy);
    }, [x, y, esc]);
    await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(__dirname, 'saida', `det-${process.argv[5] === 'css' ? 'temaC-' : ''}${tema}-${andar}-${nome}.png`) });
    await p.close();
  }
  await b.close();
  console.log(erros.length ? 'ERROS:\n' + erros.join('\n') : 'sem erros de página');
})();

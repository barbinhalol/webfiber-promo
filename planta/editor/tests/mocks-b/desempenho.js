/* Mede o custo de redesenhar (definir), de um quadro de zoom e de um quadro de arraste, com a CPU 4× mais lenta
   (aproxima um celular comum). Uso: node desempenho.js [mock|real] */
const { chromium } = require('playwright');
const path = require('path');
const fonte = process.argv[2] || 'real';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  for (const andar of ['a1', 'a2']) {
    await p.goto('file://' + path.join(__dirname, 'teste.html') + `?dados=${fonte}&modelo=${fonte}&barra=0&andar=${andar}&modo=medidas`);
    await p.waitForFunction('window.PRONTO === true');
    for (const taxa of [1, 4]) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: taxa });
      const r = await p.evaluate(async () => {
        const med = (fn, n) => { const t = performance.now(); for (let i = 0; i < n; i++) fn(i); return (performance.now() - t) / n; };
        const quadros = async (fn, n) => {             // tempo real entre quadros com o trabalho feito dentro do rAF (inclui estilo e pintura)
          const ts = [];
          await new Promise(res => { let i = 0; const passo = t => { ts.push(t); if (i++ >= n) return res(); fn(i); requestAnimationFrame(passo); }; requestAnimationFrame(passo); });
          const d = ts.slice(1).map((t, k) => t - ts[k]).sort((a, b) => a - b);
          return { mediana: d[d.length >> 1], p90: d[Math.floor(d.length * 0.9)] };
        };
        const svg = document.getElementById('planta');
        const out = { elementos: svg.querySelectorAll('*').length };
        out.definir_ms = med(() => redefinir(), 15);
        const ev = (tipo, x, y, id) => svg.dispatchEvent(new PointerEvent(tipo, { pointerId: id || 9, pointerType: 'touch', isPrimary: !id, clientX: x, clientY: y, bubbles: true }));
        ev('pointerdown', 200, 300);
        out.quadros_arraste = await quadros(i => ev('pointermove', 200 + (i % 2 ? 30 : 60), 300 + i), 40);
        ev('pointerup', 230, 300);
        /* pinça de verdade (dois ponteiros): o trabalho do zoom acontece no rAF da vista */
        ev('pointerdown', 150, 400, 21); ev('pointerdown', 250, 400, 22);
        const t0 = performance.now(); let n = 0;
        out.quadros_pinca = await quadros(i => { const d = 50 + 40 * Math.abs(Math.sin(i / 6)); ev('pointermove', 200 - d, 400, 21); ev('pointermove', 200 + d, 400, 22); n++; }, 60);
        ev('pointerup', 150, 400, 21); ev('pointerup', 250, 400, 22);
        vista.enquadrar();
        /* arraste da alça no modo paredes, com a página de teste clonando o estado, chamando moverParede e previa() a cada passo */
        const a1 = estado.andares[0].id === 'a1' && document.querySelector('.pl-nome[data-regiao="quarto2"]');
        const reg = a1 ? 'quarto2' : 'sala_sup', lado = a1 ? 1 : 2;
        vista.modo('paredes'); vista.selecionar(reg); vista.selecionarLado(reg, lado);
        const h = document.querySelector('#planta .pl-alca');
        if (h) {
          const r = h.getBoundingClientRect(), hx = r.left + r.width / 2, hy = r.top + r.height / 2;
          h.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 31, pointerType: 'touch', isPrimary: true, clientX: hx, clientY: hy, bubbles: true }));
          eventos.length = 0;
          out.quadros_alca = await quadros(i => ev('pointermove', hx + (a1 ? 0 : 1) * (10 + i * 0.7), hy - (a1 ? 1 : 0) * (10 + i * 0.7), 31), 40);
          out.passos_alca = eventos.filter(e => e.ev === 'arrastar').length;
          ev('pointercancel', hx, hy, 31);
        }
        vista.modo('medidas');
        out.quadros_redesenho_total = await quadros(() => redefinir(), 25);      // pior caso: redesenhar tudo, com as 49 etiquetas, a cada quadro
        return out;
      });
      const f = v => typeof v === 'number' ? +v.toFixed(2) : { mediana: +v.mediana.toFixed(1), p90: +v.p90.toFixed(1) };
      console.log(`${andar} CPU÷${taxa}:`, JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, f(v)]))));
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  await b.close();
})();

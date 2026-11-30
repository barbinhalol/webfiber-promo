/* Conferência (agente A): abre o index.html de verdade num Chromium (celular 400 x 820), sem rede externa,
   e exercita o Planta.modelo dentro da página. Uso: node tests/mocks-a/fumaca.js */
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const RAIZ = path.resolve(__dirname, '..', '..');
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };
const srv = http.createServer((req, res) => { const p = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0])); const f = p.endsWith('/') ? p + 'index.html' : p;
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('x'); return; }
  res.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f)); });
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const porta = srv.address().port;
  const nav = await chromium.launch(); const ctx = await nav.newContext({ viewport: { width: 400, height: 820 }, hasTouch: true });
  const pag = await ctx.newPage(); const erros = [];
  await pag.route('**/*', (rota) => { const u = rota.request().url(); if (u.startsWith('http://127.0.0.1:' + porta)) rota.continue(); else if (u.includes('fonts.googleapis')) rota.fulfill({ status: 200, contentType: 'text/css', body: '' }); else rota.abort(); });
  pag.on('pageerror', (e) => erros.push('pageerror: ' + e.message)); pag.on('console', (m) => { if (m.type() === 'error') erros.push('console: ' + m.text().slice(0, 300)); });
  await pag.goto('http://127.0.0.1:' + porta + '/index.html?aba=croqui'); await pag.waitForTimeout(2500);
  const r = await pag.evaluate(() => {
    const M = window.Planta && window.Planta.modelo, B = window.Planta && window.Planta.BASE; if (!M || !B) return { semModelo: true };
    const e = M.novoEstado(B), out = { funcoes: Object.keys(M).filter((k) => typeof M[k] === 'function').length, mock: !!M._mock };
    const r1 = M.esticar(e, 'a1', 'sala', 3, 3.42); out.esticar = r1; out.comp = M.lados(M.regiao(M.andar(e, 'a1'), 'sala'))[3].comp;
    out.mover = M.moverParede(e, 'a1', 'sala', 4, 0.1, { modo: 'so-parede' });
    out.alt = M.alternativas(e, 'a1', 'quarto2', 1, 3.5).length; out.nota = !!M.obsAdicionar(e, 'a1', 'sala', 'teste'); out.ser = JSON.stringify(M.serializar(e)).length;
    out.poligonos = document.querySelectorAll('#planta polygon, #planta path').length;
    return out; });
  console.log(JSON.stringify(r));
  // fluxo de verdade pela tela (ids do index.html do agente C): fecha a dica, modo Medidas, toca numa etiqueta, digita, salva
  try {
    const fechar = await pag.$('#btn-dica-fechar'); if (fechar && await fechar.isVisible()) await fechar.click();
    await pag.click('#modo-medidas'); await pag.waitForTimeout(400);
    const etq = await pag.$('#planta [data-regiao="quarto2"][data-lado="1"]') || await pag.$('#planta [data-regiao][data-lado]');
    if (!etq) throw new Error('nenhuma etiqueta de medida no SVG');
    const alvo = await etq.evaluate((el) => ({ reg: el.getAttribute('data-regiao'), lado: +el.getAttribute('data-lado') }));
    const cx = await etq.boundingBox(); await pag.touchscreen.tap(cx.x + cx.width / 2, cx.y + cx.height / 2); await pag.waitForTimeout(500);
    const aberto = await pag.evaluate(() => { const d = document.querySelector('#dialogo-medida'); return !!(d && d.open); });
    if (!aberto) throw new Error('o diálogo de medida não abriu');
    const antes = await pag.inputValue('#medida-valor');
    await pag.fill('#medida-valor', '3,57'); await pag.click('#btn-medida-salvar'); await pag.waitForTimeout(1500);
    const depois = await pag.evaluate((al) => {
      const erro = (document.querySelector('#medida-erro') || {}).textContent || '';
      let geo = null, anot = null;
      for (let k = 0; k < localStorage.length; k++) { try { const v = JSON.parse(localStorage.getItem(localStorage.key(k)));
        (function acha(o, n) { if (!o || typeof o !== 'object' || n > 4) return; if (Array.isArray(o.andares)) geo = o; if (o.medidas && o.obs) anot = o; for (const c in o) acha(o[c], n + 1); })(v, 0); } catch (e) { /* não é JSON */ } }
      if (!geo) return { erro, semGeometria: true };
      const M = window.Planta.modelo, est = M.restaurar(window.Planta.BASE, geo, anot);
      return { erro, comp: M.lados(M.regiao(M.andar(est, 'a1'), al.reg))[al.lado].comp, medida: est.medidas['a1:' + al.reg + ':' + al.lado], desfazer: !document.querySelector('#btn-desfazer').disabled };
    }, alvo);
    console.log('pela tela:', JSON.stringify(alvo), 'campo mostrava', antes, '→ digitado 3,57 →', JSON.stringify(depois));
    await pag.click('#btn-desfazer'); await pag.waitForTimeout(1200);
    const volta = await pag.evaluate((al) => { let geo = null;
      for (let k = 0; k < localStorage.length; k++) { try { const v = JSON.parse(localStorage.getItem(localStorage.key(k)));
        (function acha(o, n) { if (!o || typeof o !== 'object' || n > 4) return; if (Array.isArray(o.andares)) geo = o; for (const c in o) acha(o[c], n + 1); })(v, 0); } catch (e) { /* não é JSON */ } }
      const M = window.Planta.modelo, est = M.restaurar(window.Planta.BASE, geo, null);
      return { comp: M.lados(M.regiao(M.andar(est, 'a1'), al.reg))[al.lado].comp, igualBase: JSON.stringify(est.andares) === JSON.stringify(M.novoEstado(window.Planta.BASE).andares) }; }, alvo);
    console.log('depois de Desfazer:', JSON.stringify(volta));
  } catch (e) { console.log('fluxo pela tela não rodou até o fim:', e.message.split('\n')[0]); }
  console.log('erros na página:', erros.length ? erros.slice(0, 6) : 'nenhum');
  await pag.screenshot({ path: RAIZ + '/tests/mocks-a/saida/pagina.png' });
  await nav.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });

/* Apoio dos testes do agente C: sobe o servidor, abre o navegador e prepara as páginas. */
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path'), fs = require('fs');
const AQUI = __dirname, RAIZ = path.resolve(AQUI, '..', '..'), SAIDA = path.join(AQUI, 'saida');
const PORTA = 8771, URL_BASE = 'http://127.0.0.1:' + PORTA + '/index.html?aba=croqui';
fs.mkdirSync(SAIDA, { recursive: true });

async function servidor() {
  const p = spawn(process.execPath, [path.join(AQUI, 'servidor.js'), String(PORTA)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok) => p.stdout.once('data', ok));
  return p;
}

// op: { mock: bool, celular: bool, tema: 'light'|'dark', db: objeto de opções do banco de mentira | null, init: fn extra }
async function pagina(browser, op) {
  op = op || {};
  const ctx = op.contexto || await browser.newContext(op.celular
    ? { viewport: { width: op.largura || 400, height: op.altura || 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, colorScheme: op.tema || 'light', locale: 'pt-BR' }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, colorScheme: op.tema || 'light', locale: 'pt-BR' });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') erros.push('console: ' + m.text()); });
  if (op.mock) {
    for (const n of ['dados', 'modelo', 'desenho']) await page.route('**/js/' + n + '.js', (r) => r.fulfill({ path: path.join(AQUI, n + '.js'), contentType: 'text/javascript' }));
  }
  if (op.sem3d) { await page.route('**/js/tresd.js', (r) => r.fulfill({ body: '', contentType: 'text/javascript' })); await page.route('**/three.min.js', (r) => r.fulfill({ body: '', contentType: 'text/javascript' })); }
  if (op.semRede) { await page.route('**fonts.googleapis.com**', (r) => r.abort()); await page.route('**cdn.jsdelivr.net**', (r) => r.abort()); }
  if (op.db) {
    await page.addInitScript((o) => { window.__FAKE_DB__ = o; }, op.db);
    await page.addInitScript({ path: path.join(AQUI, 'claude-db.js') });
  }
  if (op.arm) await page.addInitScript((o) => { window.Planta = window.Planta || {}; window.Planta.armConfig = o; }, op.arm);
  if (op.init) await page.addInitScript(op.init);
  await page.goto(URL_BASE, { waitUntil: 'domcontentloaded' });
  if (!op.semEsperar) await page.waitForFunction(() => window.Planta && window.Planta.app && window.Planta.app.situacao().pronto, null, { timeout: 20000 });
  return { page, ctx, erros };
}

// centro de uma região na tela (usa o extra vista.paraTela se houver; senão a imitação expõe data-regiao)
async function centroDe(page, regiaoId) {
  return page.evaluate((id) => {
    const P = window.Planta, M = P.modelo, s = P.app.situacao(), e = P.app.estado();
    const reg = M.regiao(M.andar(e, s.andarId), id), c = M.centro(reg), vista = P.app.vista();
    if (vista && typeof vista.paraTela === 'function') { const t = vista.paraTela(c[0], c[1]); return { x: t.x, y: t.y }; }
    const el = document.querySelector('[data-regiao="' + id + '"]'); const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, regiaoId);
}
async function tocar(page, p, celular) { if (celular) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); }
function ok(cond, nome, extra) { console.log((cond ? '  ok   ' : '  FALHA ') + nome + (extra ? ' — ' + extra : '')); if (!cond) process.exitCode = 1; return cond; }

module.exports = { chromium, servidor, pagina, centroDe, tocar, ok, SAIDA, RAIZ, AQUI, URL_BASE };

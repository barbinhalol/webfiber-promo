#!/usr/bin/env node
/* Abre uma prévia gerada pelo build.py (--previa) e imprime, em JSON, a ordem em que os scripts rodaram (window.__ordem)
   e os erros da página. O three.js da CDN é trocado por um arquivo de mentira (sem rede).  Uso: node rodar_previa.js ARQ.html */
'use strict';
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const nav = await chromium.launch();
  const pag = await nav.newPage();
  const erros = [];
  pag.on('pageerror', (e) => erros.push(String(e)));
  pag.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await pag.route(/^https?:\/\//, (rota) => {
    const u = rota.request().url();
    if (/three/.test(u)) return rota.fulfill({ contentType: 'application/javascript', body: 'window.THREE = { REVISION: "147-mentira" }; (window.__ordem = window.__ordem || []).push("three");' });
    if (/fonts\.googleapis\.com/.test(u)) return rota.fulfill({ contentType: 'text/css', body: '/* fontes */' });
    return rota.abort();
  });
  await pag.goto('file://' + path.resolve(process.argv[2]));
  await pag.waitForLoadState('load');
  const r = await pag.evaluate(() => ({ ordem: window.__ordem || [], titulo: document.title, modo: document.compatMode,
    app: !!document.getElementById('app'), corFundo: getComputedStyle(document.body).backgroundColor, extra: window.__extra || null }));
  r.erros = erros;
  console.log(JSON.stringify(r));
  await nav.close();
})().catch((e) => { console.error(e); process.exit(1); });

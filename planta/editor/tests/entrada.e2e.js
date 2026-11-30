#!/usr/bin/env node
/* Teste de ponta a ponta da aba de entrada (a página abre direto no passeio 3D):
     node tests/entrada.e2e.js
   Confere: sem nada no endereço, a página abre no Croqui 3D sem a planta aparecer antes (o véu "Abrindo…" fica até o
   passeio chegar); a dica da primeira visita espera a primeira ida ao Croqui; nas visitas seguintes, o aviso curto das
   medidas; "?aba=croqui" abre na planta; com o three.js atrasado o véu continua e depois vem o 3D; sem three.js a página
   fica na planta e funciona; a página montada (planta-editor.html) e o PC também abrem no 3D.
   Usa a cópia local do three.js de tests/mocks-d/vendor. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const EDITOR = path.resolve(__dirname, '..');
const THREE = path.join(__dirname, 'mocks-d', 'vendor', 'three.min.js');
const MONTADA = path.join(EDITOR, 'planta-editor.html');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((rq, rs) => { const f = path.join(EDITOR, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(EDITOR) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(rs); });
let passou = 0, falhou = 0;
function exige(c, m) { if (!c) throw new Error(m); }
async function passo(nome, fn) { try { const d = await fn(); passou++; console.log('  ok      ' + nome + (d ? ' — ' + d : '')); } catch (e) { falhou++; console.log('  FALHOU  ' + nome + ' — ' + String(e.message).split('\n')[0]); } }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const origem = 'http://127.0.0.1:' + srv.address().port;
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const erros = [];
  /* aparelho novo (nada salvo). three: 'ok' | 'atraso' (chega 2,5 s depois) | 'falha' (não chega) */
  async function aparelho(opc) {
    opc = opc || {};
    const ctx = await nav.newContext(opc.pc ? { viewport: { width: 1280, height: 800 } } : { viewport: { width: 400, height: 820 }, hasTouch: true, isMobile: true });
    await ctx.route('**/*', async (r) => {
      const u = r.request().url();
      if (u.startsWith(origem + '/__artifact__')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n</head>\n<body>\n' + fs.readFileSync(MONTADA, 'utf8') + '</body>\n</html>\n' });
      if (u.startsWith(origem + '/')) return r.continue();
      if (u.includes('three.min.js')) {
        if (opc.three === 'falha') return r.abort();
        if (opc.three === 'atraso') await espera(2500);
        return r.fulfill({ body: fs.readFileSync(THREE), contentType: 'text/javascript' });
      }
      if (/fonts\.(googleapis|gstatic)\.com/.test(u)) return r.fulfill({ status: 200, contentType: 'text/css', body: '' });
      return r.abort();
    });
    // conta os quadros em que a planta aparece sem o véu (é o "piscar" que não pode acontecer antes do 3D)
    await ctx.addInitScript(() => {
      window.__quadros = { planta: 0, veu: 0 };
      (function olhar() { const a = document.getElementById('app'), c = document.getElementById('painel-croqui'); if (a && c && !c.hidden) { if (a.classList.contains('carregando')) window.__quadros.veu++; else window.__quadros.planta++; } requestAnimationFrame(olhar); })();
    });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) erros.push('console: ' + m.text().slice(0, 200)); });
    p.sit = () => p.evaluate(() => window.Planta.app.situacao());
    p.pronta = () => p.waitForFunction(() => window.Planta && window.Planta.app && window.Planta.app.situacao().pronto, null, { timeout: 60000 });
    p.no3d = async () => { await p.waitForFunction(() => { const s = window.Planta.app.situacao(); if (s.aba !== '3d' || !window.Planta.tresd || !window.Planta.tresd.depurar) return false; const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 180000 }); await p.waitForTimeout(500); };
    p.ve = (q) => p.evaluate((q) => { const e = document.querySelector(q); if (!e || e.hidden) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; }, q);
    p.aba = (id) => p.evaluate((id) => document.getElementById(id).getAttribute('aria-selected') === 'true', id);
    p.toca = (q) => (opc.pc ? p.click(q) : p.tap(q));
    p.ctx = ctx;
    return p;
  }

  let p = await aparelho();
  await passo('celular, primeira visita: abre direto no Croqui 3D, sem a planta aparecer antes', async () => {
    await p.goto(origem + '/index.html', { waitUntil: 'load' });
    await p.pronta(); await p.no3d();
    const s = await p.sit(), e = await p.evaluate(() => window.Planta.tresd.depurar.estado()), q = await p.evaluate(() => window.__quadros);
    exige(s.aba === '3d' && !s.entrando, 'situação: ' + JSON.stringify({ aba: s.aba, entrando: s.entrando }));
    exige(e.pronto && !e.erro, 'passeio: ' + JSON.stringify({ pronto: e.pronto, erro: e.erro }));
    exige(await p.aba('aba-3d') && !(await p.aba('aba-croqui')), 'a aba marcada não é a do 3D');
    exige(!(await p.ve('#painel-croqui')) && await p.ve('#vista3d canvas'), 'a planta está à vista ou falta a imagem do 3D');
    exige(!(await p.ve('#dica')) && !(await p.ve('#aviso')), 'dica ou aviso do croqui por cima do 3D');
    exige(q.planta === 0, 'a planta apareceu sem o véu por ' + q.planta + ' quadros antes do 3D');
    exige(!(await p.evaluate(() => document.getElementById('app').classList.contains('carregando'))), 'o véu ficou ligado');
    return q.veu + ' quadros de véu, 0 de planta';
  });
  await passo('ir ao Croqui pela aba: a planta abre e a dica da primeira visita aparece só agora', async () => {
    await p.toca('#aba-croqui'); await p.waitForTimeout(700);
    const s = await p.sit(); exige(s.aba === 'croqui', 'aba: ' + s.aba);
    exige(await p.ve('#painel-croqui') && !(await p.ve('#vista3d')), 'a planta não apareceu');
    const n = await p.evaluate(() => document.querySelectorAll('#planta *').length); exige(n > 300, 'planta com ' + n + ' elementos');
    exige(await p.ve('#dica'), 'a dica da primeira visita não apareceu');
    await p.toca('#btn-dica-fechar'); await p.waitForTimeout(300);
    exige(!(await p.ve('#dica')), 'a dica não fechou');
    return n + ' elementos na planta';
  });
  await passo('visita seguinte (recarregar): 3D de novo; no Croqui, só o aviso curto das medidas', async () => {
    await p.waitForTimeout(600);
    await p.reload({ waitUntil: 'load' }); await p.pronta(); await p.no3d();
    exige((await p.sit()).aba === '3d', 'não voltou no 3D');
    exige((await p.evaluate(() => window.__quadros)).planta === 0, 'a planta piscou ao recarregar');
    await p.toca('#aba-croqui'); await p.waitForTimeout(500);
    exige(!(await p.ve('#dica')), 'a dica grande voltou');
    exige(await p.ve('#aviso') && /medida/i.test(await p.evaluate(() => document.getElementById('aviso-texto').textContent)), 'sem o aviso curto das medidas');
    await p.toca('#aba-3d'); await p.no3d();
    await p.toca('#aba-croqui'); await p.waitForTimeout(500);
    return 'ida e volta entre as abas sem erro';
  });
  await p.ctx.close();

  p = await aparelho();
  await passo('"?aba=croqui" no endereço abre na planta, com a dica da primeira visita', async () => {
    await p.goto(origem + '/index.html?aba=croqui', { waitUntil: 'load' });
    await p.pronta(); await p.waitForTimeout(1500);
    const s = await p.sit(); exige(s.aba === 'croqui' && !s.entrando, 'situação: ' + JSON.stringify({ aba: s.aba, entrando: s.entrando }));
    exige(await p.aba('aba-croqui') && await p.ve('#painel-croqui') && !(await p.ve('#vista3d')), 'não ficou na planta');
    exige(await p.ve('#dica'), 'sem a dica da primeira visita');
    exige(!(await p.evaluate(() => document.getElementById('app').classList.contains('carregando'))), 'o véu ficou ligado');
    await p.toca('#btn-dica-fechar'); await p.waitForTimeout(300);
    await p.goto(origem + '/index.html#aba=croqui', { waitUntil: 'load' }); await p.reload({ waitUntil: 'load' });
    await p.pronta(); await p.waitForTimeout(1200);
    exige((await p.sit()).aba === 'croqui', '"#aba=croqui" não abriu na planta');
  });
  await p.ctx.close();

  p = await aparelho({ three: 'atraso' });
  await passo('three.js chegando 2,5 s depois: o véu segura a planta e depois vem o 3D', async () => {
    await p.goto(origem + '/index.html', { waitUntil: 'commit' });   // sem esperar o fim da página: o three.js ainda está a caminho
    await p.pronta(); await p.waitForTimeout(500);
    const s = await p.sit();
    exige(s.entrando && s.aba === 'croqui', 'devia estar esperando o passeio: ' + JSON.stringify({ aba: s.aba, entrando: s.entrando }));
    exige(await p.evaluate(() => document.getElementById('app').classList.contains('carregando')) && await p.ve('#carregando'), 'sem o véu durante a espera');
    exige(await p.aba('aba-3d'), 'a aba do 3D devia nascer marcada');
    await p.no3d();
    const q = await p.evaluate(() => window.__quadros);
    exige(q.planta === 0, 'a planta apareceu sem o véu por ' + q.planta + ' quadros');
    return q.veu + ' quadros de véu, 0 de planta';
  });
  await p.ctx.close();

  p = await aparelho({ three: 'falha' });
  await passo('sem three.js: fica na planta, sem véu, e a planta funciona', async () => {
    await p.goto(origem + '/index.html', { waitUntil: 'load' });
    await p.pronta();
    await p.waitForFunction(() => !window.Planta.app.situacao().entrando, null, { timeout: 20000 }); await p.waitForTimeout(400);
    const s = await p.sit(); exige(s.aba === 'croqui', 'aba: ' + s.aba);
    exige(!(await p.evaluate(() => document.getElementById('app').classList.contains('carregando'))), 'o véu ficou ligado');
    exige(await p.aba('aba-croqui') && !(await p.aba('aba-3d')), 'a aba marcada devia ser a do Croqui');
    exige(await p.ve('#dica'), 'sem a dica da primeira visita');
    await p.toca('#btn-dica-fechar'); await p.waitForTimeout(300);
    const n = await p.evaluate(() => document.querySelectorAll('#planta .pl-etq').length); exige(n > 5, 'planta sem etiquetas: ' + n);
    return n + ' etiquetas na planta';
  });
  await p.ctx.close();

  if (fs.existsSync(MONTADA)) {
    p = await aparelho();
    await passo('página montada (planta-editor.html): também abre direto no 3D', async () => {
      await p.goto(origem + '/__artifact__.html', { waitUntil: 'load' });
      await p.pronta(); await p.no3d();
      const s = await p.sit(), e = await p.evaluate(() => window.Planta.tresd.depurar.estado()), q = await p.evaluate(() => window.__quadros);
      exige(s.aba === '3d' && e.pronto && !e.erro, JSON.stringify({ aba: s.aba, pronto: e.pronto, erro: e.erro }));
      exige(q.planta === 0, 'a planta apareceu sem o véu por ' + q.planta + ' quadros');
    });
    await p.ctx.close();
  } else console.log('  (sem planta-editor.html: rode python3 build.py para conferir a página montada)');

  p = await aparelho({ pc: true });
  await passo('PC 1280 × 800: abre direto no 3D e a aba Croqui volta à planta', async () => {
    await p.goto(origem + '/index.html', { waitUntil: 'load' });
    await p.pronta(); await p.no3d();
    exige((await p.sit()).aba === '3d' && (await p.evaluate(() => window.__quadros)).planta === 0, 'não abriu no 3D ou a planta piscou');
    await p.toca('#aba-croqui'); await p.waitForTimeout(600);
    exige((await p.sit()).aba === 'croqui' && await p.ve('#painel-croqui'), 'a aba Croqui não voltou à planta');
  });
  await p.ctx.close();

  await passo('nenhum erro de console', async () => { exige(erros.length === 0, erros.slice(0, 3).join(' | ')); });
  console.log('\nRESULTADO: ' + passou + ' passaram, ' + falhou + ' falharam');
  await nav.close(); srv.close();
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

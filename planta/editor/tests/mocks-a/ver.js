#!/usr/bin/env node
/* Conferência no olho (agente A): aplica operações do modelo nos dados reais e grava PNGs em tests/mocks-a/saida/.
   Usa o desenho de conferência do agente D (tests/mocks-d/desenhar.js), só para leitura.
   Uso: node tests/mocks-a/ver.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.resolve(__dirname, '..', '..');
const M = require(path.join(RAIZ, 'js', 'modelo.js'));
const { desenharAndar, moldura } = require(path.join(RAIZ, 'tests', 'mocks-d', 'desenhar.js'));
const cx = { console }; cx.window = cx; vm.createContext(cx);
vm.runInContext(fs.readFileSync(path.join(RAIZ, 'js', 'dados.js'), 'utf8'), cx);
const BASE = JSON.parse(JSON.stringify(cx.Planta.BASE));
const SAIDA = path.join(__dirname, 'saida');

const CENAS = [
  ['0-base', () => {}],
  ['1-empurrar-sala-topo-342', (e) => M.esticar(e, 'a1', 'sala', 3, 3.42)],
  ['2-empurrar-sala-hall-125-reentrante', (e) => M.esticar(e, 'a1', 'sala', 1, 1.25)],
  ['3-soparede-sala-suite-mais30', (e) => M.moverParede(e, 'a1', 'sala', 4, 0.3, { modo: 'so-parede' })],
  ['4-empurrar-cozinha-norte-mais50', (e) => M.esticar(e, 'a1', 'cozinha', 0, 6.8)],
  ['5-encolher-quarto2-largura-menos80', (e) => M.esticar(e, 'a1', 'quarto2', 1, 2.6)],
  ['6-soparede-fachada-norte-mais20', (e) => M.moverParede(e, 'a1', 'sala', 3, 0.2, { modo: 'so-parede' })],
  ['7-soparede-suite-topo-195-canto-inclinado', (e) => M.esticar(e, 'a1', 'suite', 1, 2.05, { modo: 'so-parede', ponta: 'b' })],
  ['8-empurrar-salasup-largura-menos60', (e) => M.esticar(e, 'a2', 'sala_sup', 1, 3.0)],
  ['9-empurrar-lavabo-largura-mais30', (e) => M.esticar(e, 'a1', 'lavabo', 1, 1.55)]
];
(async () => {
  const { chromium } = require('playwright');
  fs.mkdirSync(SAIDA, { recursive: true });
  const nav = await chromium.launch();
  for (const [nome, fn] of CENAS) {
    const e = M.novoEstado(BASE), r = fn(e);
    console.log(nome, r ? JSON.stringify(r) : '');
    const partes = e.andares.map((a) => { const { W, H } = moldura(a.id); return { svg: desenharAndar(BASE, a, { nomes: true }), W, H }; });
    const W = partes.reduce((n, p) => n + p.W, 0), H = Math.max(...partes.map((p) => p.H));
    const pag = await nav.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 0.6 });
    await pag.setContent('<body style="margin:0;display:flex;background:#fbfaf7">' + partes.map((p) => `<div style="width:${p.W}px;height:${p.H}px;overflow:hidden">${p.svg}</div>`).join('') + '</body>');
    await pag.screenshot({ path: path.join(SAIDA, nome + '.png') });
    await pag.close();
  }
  await nav.close();
})().catch((e) => { console.error(e); process.exit(1); });

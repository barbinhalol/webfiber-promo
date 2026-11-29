#!/usr/bin/env node
/* Comparação visual (agente D).   Uso: node tests/mocks-d/verificar.js && node tests/mocks-d/png.js
   Para cada andar grava em tests/mocks-d/saida/:
     <id>-dados.png   os dados de js/dados.js desenhados como o croqui (com os nomes, que o editor gera)
     <id>-ref.png     o croqui de ref/ cortado na área da planta (sem a legenda)
     <id>-dif.png     diferença pixel a pixel (preto = igual): só devem aparecer nomes/medidas, dúvidas, título e escala
     <id>-lado.png    os dois lado a lado, reduzidos                                                                  */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { desenharAndar, moldura, REF } = require('./desenhar.js');

const RAIZ = path.resolve(__dirname, '..', '..');
const SAIDA = path.join(__dirname, 'saida');
const BASE = require(path.join(RAIZ, 'js', 'dados.js'));

(async () => {
  fs.mkdirSync(SAIDA, { recursive: true });
  const nav = await chromium.launch();
  for (const andar of BASE.andares) {
    const { W, H } = moldura(andar.id);
    const ref = 'file://' + path.join(RAIZ, 'ref', REF[andar.id] + '.png');
    const comNomes = desenharAndar(BASE, andar, { nomes: true });
    const semNomes = desenharAndar(BASE, andar, {});
    const caixa = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden`;
    const img = `<img src="${ref}" style="position:absolute;left:0;top:0;width:${W}px">`;
    const paginas = {
      dados: `<div style="${caixa}">${comNomes}</div>`,
      ref: `<div style="${caixa}">${img}</div>`,
      dif: `<div style="${caixa};background:#000;isolation:isolate">${img}<div style="position:absolute;left:0;top:0;mix-blend-mode:difference">${semNomes}</div></div>`
    };
    for (const [nome, corpo] of Object.entries(paginas)) {
      const html = path.join(SAIDA, '_' + andar.id + '-' + nome + '.html');
      fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff">' + corpo + '</body>');
      const pag = await nav.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: nome === 'dif' ? 1 : 2 });
      await pag.goto('file://' + html);
      await pag.waitForLoadState('load');
      await pag.screenshot({ path: path.join(SAIDA, andar.id + '-' + nome + '.png') });
      if (nome === 'dif') {
        /* quanto da imagem difere (limiar 40/255 em algum canal) */
        const shot = (await pag.screenshot()).toString('base64');
        const frac = await pag.evaluate(async (b64) => {
          const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
          const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
          const g = c.getContext('2d'); g.drawImage(im, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i] > 40 || d[i + 1] > 40 || d[i + 2] > 40) n++;
          return n / (d.length / 4);
        }, shot);
        console.log(andar.id + ': ' + (frac * 100).toFixed(2) + '% dos pixels diferem do croqui (nomes, medidas, dúvidas, título, escala e as trocas anotadas)');
      }
      await pag.close();
      fs.unlinkSync(html);
    }
    /* lado a lado, reduzido */
    const lado = path.join(SAIDA, '_' + andar.id + '-lado.html');
    const z = 0.62;
    fs.writeFileSync(lado, `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff;font:600 15px sans-serif">
      <div style="display:flex;gap:8px"><div><div style="padding:4px 8px">CROQUI (ref/${REF[andar.id]}.png)</div><div style="width:${W * z}px;height:${H * z}px;overflow:hidden;position:relative"><img src="${ref}" style="width:${W * z}px"></div></div>
      <div><div style="padding:4px 8px">DADOS (js/dados.js · ${andar.id})</div><img src="file://${path.join(SAIDA, andar.id + '-dados.png')}" style="width:${W * z}px"></div></div></body>`);
    const pag = await nav.newPage({ viewport: { width: Math.ceil(W * z * 2 + 8), height: Math.ceil(H * z + 28) }, deviceScaleFactor: 1 });
    await pag.goto('file://' + lado);
    await pag.waitForLoadState('load');
    await pag.screenshot({ path: path.join(SAIDA, andar.id + '-lado.png') });
    await pag.close();
    fs.unlinkSync(lado);
    console.log(andar.id + ': gravados ' + ['dados', 'ref', 'dif', 'lado'].map((n) => andar.id + '-' + n + '.png').join(', '));
  }
  await nav.close();
})().catch((e) => { console.error(e); process.exit(1); });

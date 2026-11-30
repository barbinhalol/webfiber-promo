// capturas do Croqui 3D sem GPU (lento: espere). uso:
//   node capturas.js <largura> <altura> <qualidade> <dia|noite|ambos> <vistas separadas por vírgula | todas> [prefixo] [parametros da URL]
// as imagens vão para tests/mocks-e/saida/<prefixo><vista>-<dia|noite>-<largura>.png
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const [W, H, Q, QUANDO, QUAIS, PREF, EXTRA] = [+process.argv[2] || 1280, +process.argv[3] || 800, process.argv[4] || 'alta', process.argv[5] || 'dia', process.argv[6] || 'todas', process.argv[7] || '', process.argv[8] || ''];
// [andar, x, y, giro em graus (0 = leste, 90 = norte), inclinação]  ou  { cam: [x, y, z], alvo: [x, y, z] }
const VISTAS = {
  hall: [0, -0.62, 0.3, 78, -4], sala_escada: [0, 0.45, 3.2, -46, -2], escada_frente: [0, 1.25, 4.45, -93, -2], escada_foto: [0, 1.55, 4.7, -110, 2], escada_inteira: [0, 2.0, 5.2, -100, -2], escada_comeco: [0, 2.3, 3.9, -91, -7], escada_fim: [0, 1.6, 4.9, -110, 0], hall_forro: [0, -0.5, 2.6, -95, 6], sala_tv: [0, 1.95, 6.6, -118, -10], sala_sofas: [0, 0.75, 3.7, 72, -12], sala_varanda: [0, 1.3, 2.9, 86, -5],
  sala_fundo: [0, 1.6, 6.4, -98, -6], escada_perto: [0, 1.75, 2.2, -62, -24],
  cozinha_foto: [0, -1.45, 1.35, 128, -10], cozinha_fundo: [0, -2.3, 1.3, 92, -4],
  cozinha: [0, -2.15, 1.25, 84, -8], cozinha_bancada: [0, -1.55, 3.5, 172, -12], servico: [0, -2.4, 5.0, 100, -10], quarto_servico: [0, -1.5, 5.2, 60, -5], lavabo: [0, -0.55, 0.22, 2, -16],
  suite: [0, 3.7, 4.4, 62, -4], banho_suite: [0, 5.6, 4.35, 8, -10], quarto2: [0, 4.95, 3.1, -22, -5], quarto2_papel: [0, 6.6, 1.5, 118, -3], banho_social: [0, 3.85, 2.75, -90, -12], banho_social_dentro: [0, 4.15, 2.0, -152, -8],
  varanda: [0, 0.2, 7.95, 5, -6], varanda_conj: [0, 8.72, 4.25, -90, -9], varanda_leste: [0, 8.75, 3.9, -100, -6],
  topo_escada: [1, -0.25, 0.35, 18, -10], sala_cima: [1, 0.2, 3.4, -28, -5], sala_cima_sofa: [1, 2.65, 3.75, -155, -14], sala_cima_tv: [1, 2.3, 3.0, 175, -4], quarto_cima: [1, -2.9, 1.9, 55, -4], banho_cima: [1, -1.2, 0.65, 180, -12],
  espelho: [1, -2.45, 2.75, 4, -3], escada_cima: [1, 1.4, 1.75, -78, -32],
  terraco: [1, 4.1, 5.2, -52, -9], terraco_norte: [1, 6.4, 3.4, 150, -5], piscina: [1, 5.2, 2.08, -62, -24, true], terraco_oeste: [1, 1.6, 5.75, 176, -2], terraco_mata: [1, 3.5, 5.6, 100, 6],
  fora: { cam: [24, -13, 13], alvo: [2.5, 3.5, 2.2] }, fora_norte: { cam: [9, 26, 9], alvo: [2.5, 3.5, 2.2] }, fora_leste: { cam: [22, 6, 5], alvo: [5, 4, 2] }, cima: { cam: [3, 3.6, 26], alvo: [3, 3.7, 0] }
};
const raiz = path.resolve(__dirname, '..', '..');
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const srv = http.createServer((rq, rs) => { const f = path.join(raiz, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); rs.end(); return; } rs.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: W < 600, isMobile: W < 600 });
  const logs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 600)); });
  p.on('pageerror', e => logs.push('PAGEERROR: ' + String(e.stack || e).slice(0, 1200)));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/tests/mocks-e/teste.html?' + EXTRA, { waitUntil: 'load' });
  await p.waitForFunction(() => { const e = window.Planta.tresd.depurar.estado(); return e.pronto || e.erro; }, null, { timeout: 240000 });
  await p.evaluate(q => { window.Planta.tresd.depurar.qualidade(q, true); const d = document.querySelector('.p3d-dica'); if (d) d.hidden = true; }, Q);   // forçado: sem GPU cada quadro leva segundos, e aqui queremos a imagem completa
  if (process.env.SOFA) await p.evaluate(n => window.Planta.tresd.depurar.sofa(n), +process.env.SOFA);
  if (process.env.HUD === '0') await p.addStyleTag({ content: '.p3d-topo,.p3d-manche,.p3d-mapa,.p3d-cab,.p3d-barra,.p3d-lado,.p3d-chip,.p3d-refino{visibility:hidden!important}' });   // só para comparar com as fotos
  const nomes = QUAIS === 'todas' ? Object.keys(VISTAS) : QUAIS.split(',');
  for (const quando of (QUANDO === 'ambos' ? ['dia', 'noite'] : [QUANDO])) {
    await p.evaluate(n => window.Planta.tresd.depurar.noite(n), quando === 'noite');
    for (const nome of nomes) {
      const v = VISTAS[nome]; if (!v) { console.log('vista desconhecida', nome); continue; }
      const t0 = Date.now();
      try {
        await p.evaluate(v => { const D = window.Planta.tresd.depurar; if (v.cam) D.camera(v.cam[0], v.cam[1], v.cam[2], v.alvo[0], v.alvo[1], v.alvo[2]); else { D.passeio(); D.colocar(v[0], v[1], v[2], v[3], v[4]); if (v[5]) { const S = D.interno.S3; S.passeio.h = S.casa.decks[v[0]].reduce((m, d) => (v[1] >= d.x0 && v[1] <= d.x1 && v[2] >= d.y0 && v[2] <= d.y1 ? Math.max(m, d.h) : m), 0); S.passeio.zs = S.passeio.z + S.passeio.h; S.passeio.quadro(0); S.motor.sujar(); } } }, v);
        await p.waitForTimeout(400);
        await p.waitForFunction(() => window.Planta.tresd.depurar.estado().refinado, null, { timeout: 600000, polling: 400 });
      } catch (e) { logs.push(nome + ' ESPERA: ' + e.message.split('\n')[0]); }
      const arq = path.join(__dirname, 'saida', PREF + nome + '-' + quando + '-' + W + '.png');
      await p.screenshot({ path: arq, timeout: 300000 });
      const e = await p.evaluate(() => { const e = window.Planta.tresd.depurar.estado(); return { am: e.amostra, exp: +e.exposicao.toFixed(2), reg: e.pos.regiao, cham: e.memoria.chamadas, tri: e.memoria.triangulos }; });
      console.log(nome, quando, ((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(e));
    }
  }
  console.log('erros:', [...new Set(logs)].slice(0, 25).join('\n') || 'nenhum');
  await b.close(); srv.close();
})();

/* Gera dados-mock.js: uma cópia dos dois andares só com os campos do contrato (sem as extensões opcionais de
   js/dados.js: `interno`, `estilo`, `de`), para testar o desenho com o formato "puro". Uso: node gerar-dados-mock.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../../js/dados.js'), 'utf8');
const ctx = { window: {} }; ctx.window.window = ctx.window;
vm.runInNewContext(src, ctx);
const base = JSON.parse(JSON.stringify(ctx.window.Planta.BASE));
(function limpa(o) {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { o.forEach(limpa); return; }
  ['interno', 'estilo', 'de'].forEach(k => { delete o[k]; });
  Object.keys(o).forEach(k => limpa(o[k]));
})(base);
/* um móvel com texto, para exercitar `texto?` */
base.andares[0].moveis.push({ id: 'm_teste_texto', tipo: 'caixa', pts: [[5.0, 1.0], [6.4, 1.5]], texto: 'cômoda' });
fs.writeFileSync(path.join(__dirname, 'dados-mock.js'),
  '/* Dados de exemplo no formato do contrato (gerado por gerar-dados-mock.js a partir dos croquis). */\n' +
  'window.Planta = window.Planta || {};\nwindow.Planta.BASE = ' + JSON.stringify(base) + ';\n');
console.log('ok', base.andares.map(a => a.id + ': ' + a.comodos.length + ' cômodos, ' + a.moveis.length + ' móveis, ' + a.rotulos.length + ' rótulos').join(' | '));

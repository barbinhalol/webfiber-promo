/* Roda o teste de ponta a ponta do agente D (tests/e2e.js) contra a página de verdade, SEM escrever na pasta dele:
   faz uma cópia do teste aqui em saida/ trocando só a pasta das capturas, e a executa.
   Uso: node e2e-integrado.js [--sem-3d] [--so celular|pc]      (capturas em saida/e2e/) */
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const editor = path.resolve(__dirname, '..', '..');
let s = fs.readFileSync(path.join(editor, 'tests', 'e2e.js'), 'utf8');
const troca = (a, b) => { if (s.indexOf(a) < 0) { console.error('o tests/e2e.js mudou: não achei  ' + a); process.exit(2); } s = s.replace(a, b); };
troca("const EDITOR = path.resolve(__dirname, '..');", 'const EDITOR = ' + JSON.stringify(editor) + ';');
troca("const SAIDA = path.join(__dirname, 'mocks-d', 'saida');", 'const SAIDA = ' + JSON.stringify(path.join(__dirname, 'saida', 'e2e')) + ';');
troca("const THREE_LOCAL = path.join(__dirname, 'mocks-d', 'vendor', 'three.min.js');", "const THREE_LOCAL = path.join(EDITOR, 'tests', 'mocks-d', 'vendor', 'three.min.js');");
troca("path.join(__dirname, 'servir.sh')", "path.join(EDITOR, 'tests', 'servir.sh')");
fs.mkdirSync(path.join(__dirname, 'saida', 'e2e'), { recursive: true });
const copia = path.join(__dirname, 'saida', 'e2e-copia.js');
fs.writeFileSync(copia, s);
const r = spawnSync(process.execPath, [copia, '--alvo', 'index'].concat(process.argv.slice(2)), { stdio: 'inherit' });
process.exit(r.status === null ? 1 : r.status);

/* Servidor de arquivos mínimo só para os testes do agente C (porta por argumento). Serve a pasta do editor. */
const http = require('http'), fs = require('fs'), path = require('path');
const raiz = path.resolve(__dirname, '..', '..'), porta = +process.argv[2] || 8771;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const arq = path.join(raiz, u === '/' ? 'index.html' : u);
  if (!arq.startsWith(raiz)) { res.writeHead(403); return res.end(); }
  fs.readFile(arq, (e, dados) => {
    if (e) { res.writeHead(404); return res.end('nao achei'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(dados);
  });
}).listen(porta, '127.0.0.1', () => console.log('servindo', raiz, 'em', porta));

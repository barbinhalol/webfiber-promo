#!/bin/bash
# junta as partes de tests/mocks-e/src em js/tresd.js (o arquivo entregue é só o js/tresd.js)
cd "$(dirname "$0")"
cat src/[0-9][0-9]-*.js > ../../js/tresd.js
node -e "new Function(require('fs').readFileSync('../../js/tresd.js','utf8'))" && echo "tresd.js ok: $(wc -c < ../../js/tresd.js) bytes, $(wc -l < ../../js/tresd.js) linhas"
if grep -n '</script\|<!--\|100vh' ../../js/tresd.js; then echo 'ATENCAO: texto proibido pelo build'; fi

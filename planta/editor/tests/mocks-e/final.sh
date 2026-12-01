#!/bin/bash
# passada final (base 3): todos os testes uma vez, as medidas de montagem e de espera, os roteiros da coordenação que só leio e, por último,
# as capturas e7 nos dois tamanhos. Saídas em saida/f-*.txt; saida/f-fim.txt marca o fim dos testes e saida/f-fim-capturas.txt o das capturas.
cd "$(dirname "$0")"; export NODE_PATH=/opt/node-tools/node_modules; rm -f saida/f-fim.txt saida/f-fim-capturas.txt
node coluna.test.js > saida/f-coluna.txt 2>&1
for t in passeio moveis robustez foco; do timeout 1200 node $t.test.js > saida/f-$t.txt 2>&1; done
timeout 1200 node passeio.test.js real > saida/f-passeio-real.txt 2>&1
for t in deco mover apoio pecas; do timeout 1200 node $t.test.js 400 820 > saida/f-$t-400.txt 2>&1; timeout 1200 node $t.test.js 1280 800 > saida/f-$t-1280.txt 2>&1; done
timeout 1200 node deco.test.js 360 640 > saida/f-deco-360.txt 2>&1
timeout 900 node integra.js > saida/f-integra-400.txt 2>&1
timeout 900 node integra.js 1280 800 > saida/f-integra-1280.txt 2>&1
for k in 1 2 3; do timeout 600 node resposta.js 1280 800 > saida/f-resposta-1280-$k.txt 2>&1; timeout 600 node resposta.js 400 820 > saida/f-resposta-400-$k.txt 2>&1; done
(cd ../mocks-c && timeout 600 node tresd-pc.js) > saida/f-tresd-pc-1.txt 2>&1
(cd .. && timeout 900 node tela-cheia.e2e.js) > saida/f-tela-cheia.txt 2>&1
echo FIM > saida/f-fim.txt
node capturas7.js 400 820 alta > saida/f-cap-cel.txt 2>&1
node capturas7.js 1280 800 alta > saida/f-cap-pc.txt 2>&1
echo FIM > saida/f-fim-capturas.txt

#!/bin/bash
# passada final: todos os testes uma vez, as capturas da parte B e, por último, as medidas e os roteiros da coordenação (só leitura)
cd "$(dirname "$0")"; export NODE_PATH=/opt/node-tools/node_modules
node coluna.test.js > saida/f-coluna.txt 2>&1
node apoio.test.js 400 820 > saida/f-apoio-400.txt 2>&1
node apoio.test.js 1280 800 > saida/f-apoio-1280.txt 2>&1
node mover.test.js 400 820 > saida/f-mover-400.txt 2>&1
node mover.test.js 1280 800 > saida/f-mover-1280.txt 2>&1
node foco.test.js > saida/f-foco.txt 2>&1
node deco.test.js 400 820 > saida/f-deco-400.txt 2>&1
node deco.test.js 360 640 > saida/f-deco-360.txt 2>&1
node deco.test.js 1280 800 > saida/f-deco-1280.txt 2>&1
node passeio.test.js > saida/f-passeio.txt 2>&1
node passeio.test.js real > saida/f-passeio-real.txt 2>&1
node moveis.test.js > saida/f-moveis.txt 2>&1
node robustez.test.js > saida/f-robustez.txt 2>&1
node integra.js > saida/f-integra-400.txt 2>&1
node integra.js 1280 800 > saida/f-integra-1280.txt 2>&1
node capturas5.js 400 820 alta > saida/log-e5-cel.txt 2>&1
node capturas5.js 1280 800 media > saida/log-e5-pc.txt 2>&1
node resposta.js 1280 800 > saida/f-resposta-1280.txt 2>&1
node resposta.js 400 820 > saida/f-resposta-400.txt 2>&1
(cd ../mocks-c && timeout 600 node tresd-pc.js) > saida/f-tresd-pc-1.txt 2>&1
(cd .. && timeout 900 node tela-cheia.e2e.js) > saida/f-tela-cheia.txt 2>&1
(cd .. && timeout 1500 node decoracao.e2e.js) > saida/f-decoracao.txt 2>&1
echo FIM > saida/f-fim.txt

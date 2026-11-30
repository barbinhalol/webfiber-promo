#!/bin/bash
# passada final: todos os testes uma vez, as capturas, e por último (com a máquina livre) as medidas de resposta e o roteiro da coordenação
cd "$(dirname "$0")"; export NODE_PATH=/opt/node-tools/node_modules
node coluna.test.js > saida/f-coluna.txt 2>&1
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
node capturas2.js 400 820 alta e2-cel- > saida/log-e2-cel.txt 2>&1
node capturas2.js 1280 800 media e2-pc- > saida/log-e2-pc.txt 2>&1
node capturas2.js 360 640 baixa e2-360- > saida/log-e2-360.txt 2>&1
node capturas3.js media > saida/log-e3.txt 2>&1
node resposta.js 1280 800 > saida/f-resposta-1280.txt 2>&1
node resposta.js 400 820 > saida/f-resposta-400.txt 2>&1
for k in 1 2 3; do (cd ../mocks-c && timeout 600 node tresd-pc.js) > saida/f-tresd-pc-$k.txt 2>&1; done
for d in 9400 12000; do timeout 300 node pc-espera.js $d > saida/f-pc-espera-$d.txt 2>&1; done
echo FIM > saida/f-fim.txt

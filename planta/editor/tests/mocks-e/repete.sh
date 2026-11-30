#!/bin/bash
# item 6b do pedido: passeio.test.js real 10 vezes, com a saída de cada uma guardada em saida/t-passeio-real-N.txt
cd "$(dirname "$0")"; export NODE_PATH=/opt/node-tools/node_modules
node deco.test.js 360 640 > saida/t-deco-360.txt 2>&1
for k in 1 2 3 4 5 6 7 8 9 10; do node passeio.test.js real > saida/t-passeio-real-$k.txt 2>&1; done
node passeio.test.js > saida/t-passeio.txt 2>&1
echo FIM > saida/t-fim2.txt

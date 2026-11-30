#!/bin/bash
# roda todos os testes do agente E em sequência e guarda a saída de cada um em saida/t-*.txt
cd "$(dirname "$0")"; export NODE_PATH=/opt/node-tools/node_modules
node coluna.test.js > saida/t-coluna.txt 2>&1
node deco.test.js 400 820 > saida/t-deco-400.txt 2>&1
node deco.test.js 360 640 > saida/t-deco-360.txt 2>&1
node deco.test.js 1280 800 > saida/t-deco-1280.txt 2>&1
node passeio.test.js > saida/t-passeio.txt 2>&1
node moveis.test.js > saida/t-moveis.txt 2>&1
node robustez.test.js > saida/t-robustez.txt 2>&1
node integra.js > saida/t-integra-400.txt 2>&1
node integra.js 1280 800 > saida/t-integra-1280.txt 2>&1
for k in 1 2 3 4 5 6 7 8 9 10; do node passeio.test.js real > saida/t-passeio-real-$k.txt 2>&1; done
echo FIM > saida/t-fim.txt

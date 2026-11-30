#!/bin/bash
# capturas da 2ª leva nos dois tamanhos (roda em segundo plano; marca o fim em saida/lote6-fim.txt)
cd "$(dirname "$0")"; export NODE_PATH=/opt/node-tools/node_modules; rm -f saida/lote6-fim.txt
node capturas6.js 400 820 alta > saida/lote6-cel.txt 2>&1
node capturas6.js 1280 800 alta > saida/lote6-pc.txt 2>&1
echo fim > saida/lote6-fim.txt

#!/bin/bash
# passada final (etapa 4, parte 2): todos os testes uma vez, as medidas de montagem e de espera (o arquivo de agora e, intercalado, o da parte 1,
# para comparar no mesmo momento da máquina), os roteiros da coordenação que só leio e, por último, as capturas e8 (dia e noite, nos dois tamanhos,
# e o celular deitado). Saídas em saida/f-*.txt; saida/f-fim.txt marca o fim dos testes e saida/f-fim-capturas.txt o das capturas.
cd "$(dirname "$0")"; export NODE_PATH=/opt/node-tools/node_modules; rm -f saida/f-fim.txt saida/f-fim-capturas.txt
node coluna.test.js > saida/f-coluna.txt 2>&1
for t in passeio moveis robustez foco; do timeout 1200 node $t.test.js > saida/f-$t.txt 2>&1; done
timeout 1200 node passeio.test.js real > saida/f-passeio-real.txt 2>&1
for t in deco mover apoio pecas quartos; do timeout 1500 node $t.test.js 400 820 > saida/f-$t-400.txt 2>&1; timeout 1500 node $t.test.js 1280 800 > saida/f-$t-1280.txt 2>&1; done
timeout 1200 node deco.test.js 360 640 > saida/f-deco-360.txt 2>&1
timeout 900 node integra.js > saida/f-integra-400.txt 2>&1
timeout 900 node integra.js 1280 800 > saida/f-integra-1280.txt 2>&1
for k in 1 2 3; do
  timeout 600 node resposta.js 1280 800 saida/ab/tresd.parte1.js > saida/f-antes-1280-$k.txt 2>&1; timeout 600 node resposta.js 1280 800 > saida/f-resposta-1280-$k.txt 2>&1
  timeout 600 node resposta.js 400 820 saida/ab/tresd.parte1.js > saida/f-antes-400-$k.txt 2>&1; timeout 600 node resposta.js 400 820 > saida/f-resposta-400-$k.txt 2>&1
done
(cd ../mocks-c && timeout 600 node tresd-pc.js) > saida/f-tresd-pc-1.txt 2>&1
for t in tela-cheia decoracao entrada novidades livres; do (cd .. && timeout 900 node $t.e2e.js) > saida/f-$t.txt 2>&1; done
(cd .. && timeout 1500 node e2e.js) > saida/f-e2e.txt 2>&1
echo FIM > saida/f-fim.txt
for q in dia noite; do node capturas8.js 400 820 alta $q > saida/f-cap8-cel-$q.txt 2>&1; node capturas8.js 1280 800 alta $q > saida/f-cap8-pc-$q.txt 2>&1; node capturas8.js 820 400 alta $q 01a,02a,03a > saida/f-cap8-deitado-$q.txt 2>&1; done
echo FIM > saida/f-fim-capturas.txt

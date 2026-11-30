#!/bin/bash
# capturas de entrega (lentas, sem GPU): duas filas em paralelo. Celular em qualidade alta; PC em média (cada quadro custa o triplo).
cd "$(dirname "$0")"; export NODE_PATH=/opt/node-tools/node_modules
DIA=sala_sofas,sala_cima_sofa,varanda_conj,terraco,escada_inteira,escada_comeco,escada_fim,cozinha_fundo,cozinha_foto,quarto2,banho_social,banho_social_dentro
NOITE=sala_sofas,sala_cima_sofa,varanda_conj,terraco,escada_inteira,cozinha_fundo,quarto2,banho_social
( SOFA=1 node capturas.js 400 820 alta dia $DIA cel- > saida/log-cel1.txt 2>&1
  SOFA=2 node capturas.js 400 820 alta dia sala_sofas cel-bege- > saida/log-cel2.txt 2>&1
  SOFA=3 node capturas.js 400 820 alta dia sala_sofas cel-couro- > saida/log-cel3.txt 2>&1
  SOFA=1 node capturas.js 400 820 alta noite $NOITE cel- > saida/log-cel4.txt 2>&1
  HUD=0 node capturas.js 400 820 alta dia escada_inteira,escada_comeco,escada_fim foto-cel- > saida/log-cel5.txt 2>&1 ) &
( SOFA=1 node capturas.js 1280 800 media dia $DIA pc- > saida/log-pc1.txt 2>&1
  SOFA=2 node capturas.js 1280 800 media dia sala_sofas pc-bege- > saida/log-pc2.txt 2>&1
  SOFA=3 node capturas.js 1280 800 media dia sala_sofas pc-couro- > saida/log-pc3.txt 2>&1
  SOFA=1 node capturas.js 1280 800 media noite $NOITE pc- > saida/log-pc4.txt 2>&1
  HUD=0 node capturas.js 1280 800 media dia escada_inteira,escada_comeco,escada_fim foto-pc- > saida/log-pc5.txt 2>&1 ) &
wait; echo FIM > saida/log-lote.txt

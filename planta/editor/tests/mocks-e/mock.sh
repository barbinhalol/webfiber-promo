#!/bin/bash
# a cópia de teste da planta (dados-mock.js) tem de ser igual ao js/dados.js: refaz a cópia e diz se mudou
cd "$(dirname "$0")"; cmp -s ../../js/dados.js dados-mock.js && echo "dados-mock.js já está igual ao js/dados.js" || { cp ../../js/dados.js dados-mock.js; echo "dados-mock.js atualizado"; }

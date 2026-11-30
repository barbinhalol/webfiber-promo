# Planta do apartamento (croquis)

Croquis dos dois andares, montados a partir de vídeos e fotos. As medidas são estimativas pela contagem das
lajotas (40 cm; 30 cm na cozinha) e por uma foto aérea; as medidas reais entram depois pelo editor.

| Arquivo | O que é |
|---|---|
| `croquis/planta_1andar.png` | 1º andar, versão oficial |
| `croquis/planta_2andar.png` | 2º andar (sala de cima, quarto, banheiro, terraço com piscina), versão 3 |
| `croquis/*.py` | scripts que geram o `.svg` e o `.json` de cada andar (`python3 planta_1andar.py`) |
| `croquis/*.json` | geometria em metros (x = leste, y = norte), mesma origem nos dois andares |
| `croquis/render.js` | converte o SVG em PNG com Playwright: `node render.js planta_1andar.svg saida.png 2` |

## Editor (`editor/`)

Página para corrigir as medidas, ajustar paredes e anotar observações por cômodo nos dois andares.

- `editor/index.html` abre direto no navegador (sem servidor de aplicação; os dados ficam no aparelho).
- A página abre direto na aba "Croqui 3D" (o passeio). Para abrir na planta, use `index.html?aba=croqui`. Se o passeio
  não puder abrir (sem three.js), ela fica na planta.
- A versão publicada como Artifact no claude.ai guarda tudo na nuvem; ela é gerada por `python3 build.py`.
- `editor/CONTRATO.md` descreve os módulos: `js/dados.js` (as duas plantas), `js/modelo.js` (medidas e paredes),
  `js/desenho.js` (desenho em SVG e gestos), `js/armazenamento.js` e `js/app.js` (interface e salvamento).
- **A medida que a pessoa digita é uma anotação**: fica na etiqueta da parede (com um texto curto opcional, como "com a
  porta aberta perde 80 cm") e o desenho não muda. Só muda se ela marcar "Mudar também o desenho para esta medida".
  A planta e a folha do cômodo não mostram metros quadrados.
- O croqui abre no modo "Medidas": toda parede tem uma etiqueta pequena (cota em metros, sem a unidade). Quando a
  etiqueta não cabe no zoom atual, aparece uma bolinha no lugar; tocar nela abre a mesma medida. Tocar num cômodo
  aproxima a planta nele, e aí todos os lados ficam alcançáveis.
- Parede pequena aceita medida a partir de 5 cm (antes o mínimo era 30 cm). Número sem unidade vale em metros ou em
  centímetros, o que ficar mais perto do desenho ("15" numa parede de 15 cm é 15 cm).
- "Adicionar coluna" (no diálogo de medida e na folha de paredes) cria um dente retangular para dentro do cômodo:
  largura, saliência e distância do canto, em centímetros. As faces da coluna viram lados comuns, cada um com a sua
  medida. A função é `Planta.modelo.inserirColuna`; ela recusa parede inclinada e trecho com porta ou janela.
- "Reiniciar" volta paredes e colunas ao desenho original; as medidas anotadas e as observações ficam, e dá para desfazer.
- Os nomes dos cômodos vêm sempre de `js/dados.js`, mesmo para quem já tinha a planta salva.
- "Tela cheia" (botão no topo, nas duas abas) esconde tudo e deixa só a planta, ou no 3D só a imagem e o controle de
  andar; "Mostrar botões" volta. Deitar o celular liga sozinho e ficar de pé desliga. Onde o navegador deixa, vira tela
  cheia de verdade. Deitado, a barra de baixo fica numa linha e a planta usa a altura toda.
- Testes: `node tests/modelo.test.js`, `node tests/coluna.test.js`, `node tests/anotada.test.js`, `node tests/e2e.js` (Playwright; `--sem-3d` pula a
  aba 3D), `node tests/novidades.e2e.js` (etiquetas e pontos, coluna, Reiniciar), `node tests/tela-cheia.e2e.js` e
  `node tests/entrada.e2e.js` (abertura direto no 3D).

### Aba "Croqui 3D" (`editor/js/tresd.js`)

Passeio em primeira pessoa pelos dois andares, montado a partir do mesmo estado do croqui: se uma parede ou medida muda
no croqui, o 3D acompanha. Tem escada, terraço com piscina, dia e noite, lista de cômodos, minimapa e três níveis de
qualidade (o passeio baixa a carga sozinho quando o aparelho não dá conta).

- Depende só do three.js r147, carregado da CDN pela página.
- `editor/notas/e.md` explica o que foi assumido (alturas, escada, portas, luminárias, entorno), como o visual é feito e
  os limites conhecidos.
- Escada com o 2º lance aberto para a sala (lateral em dente de serra, corrimão de barra chata, hall com forro
  rebaixado); as medidas dela ficam no objeto `ESCADA` do `tresd.js`.
- Móveis como lista de itens (`MOBILIA` → `casa.itens` → catálogo `PECAS`), colocados por regra de cômodo e não por
  coordenada: cozinha com tampo amadeirado em dois níveis, aparador de vidro com o cantinho do café sob a escada, painel
  de TV, conjunto da varanda. Peça que não cabe ou cairia em porta ou escada não entra. O botão "Sofá" troca entre três
  modelos de 2 e 3 lugares, ou nenhum.
- **Pintar**: o botão liga o modo; tocar numa parede abre uma paleta própria de 24 cores ("só esta parede" ou "o cômodo
  todo", e "voltar à cor original"). Fachada e paredes da varanda também. Pintar troca só a cor, sem remontar a casa.
- **Móveis**: catálogo por categoria (47 peças, sofás de 2 e 3 lugares em três modelos); tocar numa peça a põe no
  cômodo; tocar num móvel da casa mostra Girar, Modelo, Remover; arrastar no chão muda o lugar. "Móveis originais"
  volta à arrumação das fotos. Segurar o dedo num móvel já o pega para arrastar; giro livre de 15° ou pela régua;
  setas de 1 cm; Duplicar; "Levar para…" outro cômodo (ou arrastar pela porta, se ele passar); Desfazer e Refazer da
  pintura e dos móveis (até 40 passos). Toque duplo no chão anda até lá.
- Peças pequenas (abajur, livros, porta-retrato) encaixam em cima de criado-mudo, mesas, rack, aparador, estante e
  bancada da cozinha, e andam junto com o apoio; peças de parede (quadro, espelho, TV de parede, prateleira) deslizam
  ao longo da parede. O catálogo mostra uma miniatura de cada peça.
- Peças genéricas, sem marca: luminária globo, lanterna, coleção de livros, jiboia pendente, espada-de-são-jorge, pufe,
  tapete redondo, caixa de som, videogame, estante iluminada, computador de mesa (sobe na escrivaninha), cadeira gamer
  e neon de parede (6 desenhos, 3 cores). Elas têm brilho próprio, mas não iluminam o cômodo.
- **Cor da peça**: amostras na folha do móvel selecionado. Tecido (6 cores) em sofás, poltrona, pufe e cadeira gamer;
  madeira (3 tons) ou laca (branca, preta) nos móveis, conforme o modelo. Tocar de novo na amostra volta ao original.
  Fica no campo `c` de cada móvel do `deco`.
- Cores e móveis ficam em `estado.deco` (formato no `notas/e.md`) e são salvos junto com as anotações, na nuvem quando
  aberto pelo Claude. Paredes são guardadas por cômodo e direção, móveis em coordenadas do cômodo: sobrevivem a coluna
  nova, parede esticada e Reiniciar.
- Tela cheia (`Planta.tresd.foco`): só a imagem e o controle de andar. Celular deitado: botões em grade de ícones à direita.
- O arquivo é a concatenação de `tests/mocks-e/src/*.js` (`bash tests/mocks-e/juntar.sh`); também dá para editar direto.
- Testes em `editor/tests/mocks-e/` (`passeio.test.js`, `moveis.test.js`, `deco.test.js`, `mover.test.js`, `apoio.test.js`, `pecas.test.js`, `foco.test.js`,
  `coluna.test.js`, `robustez.test.js`, `integra.js`, `resposta.js`) e, no editor inteiro, `tests/decoracao.e2e.js`. Eles e o
  `tests/e2e.js` atendem o three.js por uma cópia local que não fica no repositório: baixe
  `three@0.147.0/build/three.min.js` para `tests/mocks-d/vendor/` e `tests/mocks-e/vendor/`.
- Sem placa de vídeo (como no ambiente de teste) o passeio roda no nível mais leve. O desempenho em celular real não
  foi medido.

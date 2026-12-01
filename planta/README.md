# Planta do apartamento (croquis)

Croquis dos dois andares. A planta atual é a do editor (`editor/js/dados.js`, **base 3**): as medidas das paredes vêm
das duas plantas oficiais do apartamento (com cotas, paredes de 10 cm) e o formato do que as fotos e o vídeo mostram
diferente da planta (piscina, deck, banho da suíte, escada) segue as fotos. Como cada número foi tirado, o que foi suposto
e as cotas oficiais que não fecham estão em `editor/notas/base3.md`. As medidas conferidas na trena entram depois pelo
editor, como anotação.

Os arquivos de `croquis/` são a versão anterior, feita só por vídeo e foto (contagem de lajotas e uma foto aérea).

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
- **Parede livre** (medida útil para encostar móvel): com um cômodo escolhido, cada parede que perde espaço ganha um
  fio verde nos trechos livres e a etiqueta "livre 2,31". Tiram parede: porta, porta de correr, vão sem porta, folha de
  porta que abre encostada na parede vizinha e escada encostada; janela aparece na conta mas não tira. A folha do cômodo
  explica em uma frase ("Livre: 2,31 m · a porta do quarto Letícia abre encostada aqui (0,80 m)"). A conta é do
  `Planta.modelo.livres` e sai sempre do desenho.
- Medidas anotadas e decoração do 3D valem para a base em que foram feitas: ao trocar de base (como da 2 para a 3) o que
  era da base antiga fica de fora; as observações por cômodo continuam.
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
- Testes: `node tests/modelo.test.js`, `node tests/coluna.test.js`, `node tests/anotada.test.js`, `node tests/livres.test.js`
  (parede livre), `node tests/e2e.js` (Playwright; `--sem-3d` pula a aba 3D), `node tests/novidades.e2e.js` (etiquetas e
  pontos, coluna, Reiniciar), `node tests/tela-cheia.e2e.js`, `node tests/entrada.e2e.js` (abertura direto no 3D) e
  `node tests/livres.e2e.js` (parede livre na tela, celular em pé, deitado e computador).

### Aba "Croqui 3D" (`editor/js/tresd.js`)

Passeio em primeira pessoa pelos dois andares, montado a partir do mesmo estado do croqui: se uma parede ou medida muda
no croqui, o 3D acompanha. Tem escada, terraço com piscina, dia e noite, lista de cômodos, minimapa e três níveis de
qualidade (o passeio baixa a carga sozinho quando o aparelho não dá conta).

- Depende só do three.js r147, carregado da CDN pela página.
- `editor/notas/e.md` explica o que foi assumido (alturas, escada, portas, luminárias, entorno), como o visual é feito e
  os limites conhecidos.
- Escada com o 2º lance aberto para a sala (lateral em dente de serra, corrimão de barra chata, hall com forro
  rebaixado); as medidas dela ficam no objeto `ESCADA` do `tresd.js`. Na base 3 ela vem de `escadas[0].inteira`: o lance
  passa por cima de 40 cm do banheiro e do lavabo (forro inclinado lá dentro) e tem parede atrás, do degrau ao teto. No
  2º andar o vão tem guarda-corpo branco em três lados e forro rebaixado com spots; a sala de cima é uma peça só, com a
  parede de madeira da TV a oeste. Passagem sem porta (`vao: true`) ganha requadro e soleira, sem folha.
- Móveis como lista de itens (`MOBILIA` → `casa.itens` → catálogo `PECAS`), colocados por regra de cômodo e não por
  coordenada: cozinha com tampo amadeirado em dois níveis, aparador de vidro com o cantinho do café sob a escada, painel
  de TV, conjunto da varanda. Peça que não cabe ou cairia em porta ou escada não entra. O botão "Sofá" troca entre três
  modelos de 2 e 3 lugares, ou nenhum.
- **Quartos decorados** (arrumação de fábrica, pelas imagens de referência; tudo é peça do catálogo e pode ser movido,
  trocado de cor ou removido). Quarto Vovô e Vovó: cama embutida com ponte de armários, TV de frente com painel ripado,
  prateleiras, espelho e split. Quarto Pai e Mãe: guarda-roupa de 5 portas no vão de 1,68 m entre o pilar e a porta
  (folhas de 32 cm), cama com ponte e uma porta alta de cada lado, tijolinho branco no canto, painel ripado com TV.
  Quarto Letícia: branco e azul-marinho, escrivaninha com computador, prateleiras com fita de LED azul (que ilumina o
  quarto de noite), cômoda com TV, pôsteres genéricos. Split também na sala de cima, com as unidades de fora na
  varanda e no terraço.
- O que as referências mostram e **não cabe nas medidas da planta** ficou fora da arrumação, mas está no catálogo:
  o guarda-roupa de correr do Quarto Vovô e Vovó (o quarto tem 2,72 m; com a cama de 2,00 m sobram 72 cm, e o
  guarda-roupa fecharia a passagem) e o guarda-roupa de espelho e a estante do Quarto Letícia (3,11 × 2,62 m). O
  motivo de cada um está em `notas/e.md`.
- A parede atrás da escada nasce preta, com molduras brancas genéricas; continua pintável e volta ao preto ao tirar a cor.
- **Pintar**: o botão liga o modo; tocar numa parede abre uma paleta própria de 24 cores ("só esta parede" ou "o cômodo
  todo", e "voltar à cor original"). Fachada e paredes da varanda também. Pintar troca só a cor, sem remontar a casa.
- **Móveis**: catálogo por categoria (66 peças, sofás de 2 e 3 lugares em três modelos); tocar numa peça a põe no
  cômodo; tocar num móvel da casa mostra Girar, Modelo, Remover; arrastar no chão muda o lugar. "Móveis originais"
  volta à arrumação das fotos. Segurar o dedo num móvel já o pega para arrastar; giro livre de 15° ou pela régua;
  setas de 1 cm; Duplicar; "Levar para…" outro cômodo (ou arrastar pela porta, se ele passar); Desfazer e Refazer da
  pintura e dos móveis (até 40 passos). Toque duplo no chão anda até lá.
- Peças pequenas (abajur, livros, porta-retrato) encaixam em cima de criado-mudo, mesas, rack, aparador, estante e
  bancada da cozinha, e andam junto com o apoio; peças de parede (quadro, espelho, TV de parede, prateleira) deslizam
  ao longo da parede. O catálogo mostra uma miniatura de cada peça. Duplicar vale para qualquer peça (de chão, de
  parede, de teto ou em cima de um tampo).
- Peças de quarto e de parede: cama com ponte (2 modelos), guarda-roupas de correr (2 e 3 portas, e de espelho) e de
  abrir (4 e 5 portas), cômoda, sofá com chaise, split, painel ripado, tijolinho (relevo de verdade, com largura e
  altura próprias), prateleira com porta-retratos, prateleira com fita de LED, pôster (5 desenhos), espelho de corpo
  inteiro, plafon de LED, pendente de cúpula (3 cores), pelúcia e luminária de estrela.
- Peças genéricas, sem marca: luminária globo, lanterna, coleção de livros, jiboia pendente, espada-de-são-jorge, pufe,
  tapete redondo, caixa de som, videogame, estante iluminada, computador de mesa (sobe na escrivaninha), cadeira gamer
  e neon de parede (6 desenhos, 3 cores). Elas têm brilho próprio, mas não iluminam o cômodo (a exceção é a fita de
  LED das prateleiras do Quarto Letícia).
- **Cor da peça**: amostras na folha do móvel selecionado. Tecido (9 cores) em sofás, poltrona, pufe e cadeira gamer;
  madeira (3 tons) ou laca (branca, preta) nos móveis, conforme o modelo. Tocar de novo na amostra volta ao original.
  Fica no campo `c` de cada móvel do `deco`.
- Cores e móveis ficam em `estado.deco` (formato no `notas/e.md`) e são salvos junto com as anotações, na nuvem quando
  aberto pelo Claude. Paredes são guardadas por cômodo e direção, móveis em coordenadas do cômodo: sobrevivem a coluna
  nova, parede esticada e Reiniciar.
- Tela cheia (`Planta.tresd.foco`): só a imagem e o controle de andar. Celular deitado: botões em grade de ícones à direita.
- O arquivo é a concatenação de `tests/mocks-e/src/*.js` (`bash tests/mocks-e/juntar.sh`); também dá para editar direto.
- Testes em `editor/tests/mocks-e/` (`passeio.test.js`, `moveis.test.js`, `deco.test.js`, `mover.test.js`, `apoio.test.js`, `pecas.test.js`, `quartos.test.js`, `foco.test.js`,
  `coluna.test.js`, `robustez.test.js`, `integra.js`, `resposta.js`) e, no editor inteiro, `tests/decoracao.e2e.js`. Eles e o
  `tests/e2e.js` atendem o three.js por uma cópia local que não fica no repositório: baixe
  `three@0.147.0/build/three.min.js` para `tests/mocks-d/vendor/` e `tests/mocks-e/vendor/`.
- Sem placa de vídeo (como no ambiente de teste) o passeio roda no nível mais leve. O desempenho em celular real não
  foi medido.

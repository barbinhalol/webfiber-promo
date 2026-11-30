# Notas do agente E — `js/tresd.js` (aba "Croqui 3D")

## O que é
`Planta.tresd` (API do ADENDO 1: `abrir`, `atualizar`, `fechar`, `aoEvento`) num arquivo só, `js/tresd.js`, que depende apenas do
three.js r147 (global `THREE`). A cena inteira sai do `estado` do croqui: nada de medida fixa no código, fora as alturas do adendo.

O arquivo é montado a partir de partes menores, só para ficar legível enquanto se trabalha:
`tests/mocks-e/src/NN-*.js` → `bash tests/mocks-e/juntar.sh` → `js/tresd.js` (concatenação pura, sem transformação).
**Quem for mexer pode editar o `js/tresd.js` direto**; se preferir as partes, rode o `juntar.sh` depois. O `juntar.sh` também confere
a sintaxe e avisa se aparecer `</script`, `<!--` ou `100vh` (textos que o `build.py` do D recusa ou estranha).

## O que assumi fora do contrato
1. **Só os dois primeiros andares** de `estado.andares` entram (índice 0 = piso em z 0; índice 1 = piso em z 2,75 m). `T` vem de `Planta.BASE.T` (ou 0,15).
2. **Escada**: uso `escadas[0]` dos dois andares, nesta ordem de `caixas` (a mesma dos scripts de `ref/`):
   1º andar `[1º lance, canto em leque, …]`; 2º andar `[lance do fundo, canto, começo do 1º lance]`.
   O 2º lance termina onde termina a caixa do 2º andar (x = 0,30), não onde vão as linhas tracejadas do 1º andar (que passam por cima
   do hall): assim dão 5 + 3 + 6 degraus + o último espelho = 15 espelhos de 18,3 cm, e o lavabo fica debaixo do lance, com o forro inclinado.
   Coordenadas das caixas a menos de 4,5 cm de uma parede da sala são "grudadas" nela (o croqui deixa 2 cm de folga).
   O lado aberto do 1º lance ganhou um guarda-corpo inclinado (parede baixa branca com capa de madeira); o lado aberto do 2º lance é a
   parede do lavabo, que sobe até o piso de cima. Se a escada não fechar um "L" reconhecível, o 3D abre sem escada e os botões Subir/Descer
   levam direto de um andar ao outro.
3. **Portas**: a de entrada (`porta` com um lado fora de qualquer cômodo/área) fica **fechada e não se atravessa** (do outro lado é o
   corredor do prédio, que não existe no 3D). As outras ficam abertas como no croqui (`dob`/`lado`, 88°); quando a folha a 88° cairia em
   cima de um móvel ou ficaria solta no meio da passagem (lavabo, banheiro de cima), tento 172° (encostada na parede), 135° e 60°.
   As folhas não barram a passagem; só as paredes, guardas, móveis e a metade com vidro das portas de correr.
4. **Portas de correr**: duas folhas; a metade do lado `pts[1]` fica aberta (é por onde se passa), a outra guarda as duas folhas.
5. **Extensões do D que eu leio** (todas opcionais): `comodos[].interno`, `moveis[].estilo` (`branco`, `escuro`, `papel`, `espelho`,
   `torneira`, `tracejado`), `boxe` com 3 pontos, rótulos com texto `ar-cond.` (viram um aparelho na parede mais próxima).
   Alturas dos móveis saem do `tipo`/`estilo`/`id` (`bancada`, `arm…`, `console`); móvel desconhecido vira armário baixo de 0,90 m.
   O `deck` que contém a `piscina` é o principal (0,90 m); os outros `deck` viram degraus, do mais próximo (mais alto) ao mais distante.
   O "telhadinho" (`estilo: 'tracejado'`) virou um telhado de telha logo acima da cobertura do 1º andar.
6. **Luminárias não estão no croqui**: ponho um plafon por cômodo (dois nos compridos), arandelas ao lado de cada porta de correr que dá
   para a varanda ou o terraço, e a luz da piscina. De dia, só acendem as dos cômodos onde entra pouca luz (hoje: lavabo, os três
   banheiros e a cozinha); a conta é feita a partir dos vãos, então muda sozinha se uma janela mudar.
7. **Entorno é cenário, não levantamento**: morro com mata ao norte, casa antiga, avenida e posto a leste, prédios vizinhos; o apartamento
   fica 9 m acima da rua. Sol fixo a nordeste (38° do norte, 41° de altura), para entrar pelas portas de correr.
8. `abrir()` numa segunda vez retoma onde a pessoa estava; só muda de andar se o `andarId` pedido for diferente do andar onde ela está.
9. `atualizar()` refaz a casa **em fatias** (a casa antiga fica na tela até a nova ficar pronta, 0,3 a 1 s depois); se chegar outro
   `atualizar()` no meio, o anterior é abandonado. Trabalho sobre uma cópia do estado, então o app pode continuar editando.
10. Eventos: `{tipo:'pronto'}`, `{tipo:'erro', mensagem, detalhe}`, `{tipo:'andar', andarId, nome}`, `{tipo:'comodo', andarId, regiaoId, nome}`
    (`regiaoId: null`, `nome: 'Escada'` quando a pessoa está na escada).
11. `Planta.tresd.depurar` existe só para teste (colocar a câmera, andar por script, forçar qualidade). Não faz parte do contrato.

## Como o visual é feito (resumo; detalhes nos comentários do arquivo)
- HDR em ponto flutuante com MSAA, ACES, bloom próprio, exposição que se adapta a onde a pessoa está (dentro/fora, dia/noite).
- Sol com mapa de sombra justo na casa; parado, o sol "ganha tamanho" (posições diferentes a cada amostra) e a sombra fica nítida perto
  de quem a lança e suave longe; o mesmo acúmulo faz o antisserrilhado e limpa a oclusão de ambiente.
- **Luz em planta** (o que substitui dezenas de sondas e mapas de sombra): uma textura por andar guarda, para cada ponto da planta, quanto
  de luz do dia chega ali, de que direção, e a luz rebatida das luminárias; é calculada com polígonos de visibilidade em 2D (a luz entra
  pelos vãos, bate onde o sol bate e passa pelas portas internas). Cada luminária tem o seu mapa de visibilidade, então a luz atravessa
  as portas e não vaza pelas paredes, sem nenhum mapa de sombra a mais.
- Reflexo planar no porcelanato (borrado pela aspereza; some no rejunte), na água e no espelho do quarto de cima (espelho de verdade,
  mas sem a pessoa: não há corpo); a piscina tem refração calculada no próprio sombreador (raio até o fundo de pastilhas, cáustica,
  absorção pela profundidade) e brilha de noite.
- Todas as texturas são feitas por código (porcelanato com junta e variação entre lajotas, pedra do terraço, parede de pedra em filetes
  com relevo, madeira do deck com juntas, lâmina de madeira, azulejo, granito, pintura com relevo de rolo/grafiato, papel de parede).

## Aparelho fraco (pedido da coordenação)
- **Um quadro em voo por vez**: depois de mandar um quadro, só mando o próximo quando a placa terminou (cerca de sincronismo do WebGL 2,
  consultada sem travar). O tempo medido é o orçamento: acima de ~95 ms desce de degrau já no quadro seguinte; média acima de ~62 ms
  desce; até ~36 ms pode subir. São 6 degraus (de 0,10 a 1,5 milhão de pontos; oclusão, reflexo, MSAA, bloom e sombra de 2048 entram
  só nos de cima). A tela (canvas) tem o tamanho do que se desenha e o CSS estica.
- **Começa baixo**: na montagem, com a tela de espera na frente, meço um quadro em cada degrau, do mais leve para cima, e começo no mais
  alto que coube. `devicePixelRatio` limitado a 2.
- **Montagem em fatias de ~12 ms** (texturas, geometria, luz em planta, entorno), com a barra "Montando o passeio…"; as texturas sobem e
  cada material compila num passo separado, esperando a placa entre um e outro. A montagem pausa se a aba 3D for fechada.
- O refino com a câmera parada é quadro a quadro (qualquer toque o interrompe) e, nos degraus de baixo, só acumula quadros leves.
- `fechar()` cancela o laço na hora; como nunca há fila de quadros, a página volta a responder em seguida.
- Medido no Chromium **sem GPU** (SwiftShader), 1280×800, `tests/mocks-e/resposta.js`:

  | | antes | depois |
  |---|---|---|
  | clique num botão de fora do 3D, parado | 0,6 a 9,9 s | 34 a 84 ms |
  | idem, andando (tecla W) | 5,7 a 10,1 s | 32 a 51 ms |
  | clique logo depois de `fechar()` | 13,0 s | 32 ms |
  | `fechar()` devolve o controle | 2 ms (mas a fila da placa segurava a página) | 1 ms; a página responde em seguida (0 ms) |
  | pior espera da página durante a montagem | 344 ms | 107 a 162 ms |
  | montagem até "pronto" | 5,5 s | 14 a 17 s (espera a placa entre os passos) |

  Em 400×820 (celular) os números de "depois" são os mesmos (cliques de 34 a 85 ms, `fechar()` 3 ms).
  Sem GPU o passeio cai para o degrau 0 (400×250 pontos, 6 a 8 quadros por segundo, sem árvores): fica feio, mas a página não trava.
  A montagem ficou mais longa sem GPU porque agora espera a placa terminar cada passo em vez de empilhar trabalho; com GPU de verdade
  essa espera é de poucos milissegundos por passo (não medido aqui).
  O teste da coordenação (`tests/mocks-c/tresd-pc.js`): dois quadros em 2 a 28 ms e o clique em "Croqui" em 158 ms (era 56 s).
  Limite que sobrou: compilar um material é uma chamada só do navegador; sem GPU custa até ~0,3 s cada (uma dúzia, na montagem).

## Testes (todos em `tests/mocks-e/`, com Playwright; não rodam `playwright install`)
- `node analise.test.js [real]` — leitura da planta em Node (sem WebGL) e desenho de conferência em `saida/analise-a1.svg|a2.svg`.
- `node passeio.test.js [real]` — anda por script: entrada → sala → escada → 2º andar → terraço → deck; paredes, guardas, vidro e
  piscina barram; botões Subir/Descer; lista de cômodos; teclado, manche e arrasto de verdade; `fechar`/`abrir`; `atualizar` 9 vezes.
- `node robustez.test.js` — sem three.js, sem WebGL, nada criado antes do `abrir`, fechar no meio da montagem, planta de um andar só,
  tela deitada, WebGL perdido pelo aparelho (aviso com botão que monta de novo).
- `node resposta.js` — a página continua respondendo com o 3D aberto (tabela acima).
- `node integra.js [larg alt]` — abre o `index.html` de verdade, entra na aba Croqui 3D, volta ao Croqui (88 ms) e entra de novo;
  three.js e Google Fonts são atendidos localmente (nenhum pedido sai para a rede).
- `node capturas.js <larg> <alt> <qualidade> <dia|noite|ambos> <vistas> [prefixo] [real=1]` — capturas (com `real=1`, usa `js/dados.js` e
  `js/modelo.js`; sem isso, `dados-mock.js`, que é uma cópia do `js/dados.js` já com o 2º andar v3).
- `raio.js`, `sonda.js`, `perfil.js`, `campo.js` (imagem da luz em planta), `svg2png.js` — ferramentas de investigação.
`tests/mocks-e/vendor/three.min.js` é uma cópia local do three.js r147 só para os testes (a página de verdade usa a CDN do contrato).

## O que não foi medido
Desempenho em celular de verdade (aqui não há GPU). Os degraus e o orçamento foram pensados para isso, mas os números precisam ser
conferidos num aparelho real.

## O que ficou abaixo do desejado (visto nas capturas)
- **Entorno**: é cenário de baixo detalhe. Da janela e do terraço convence (mata, prédios, casa antiga de telha, avenida); visto de cima ou
  de muito perto, as árvores são "bolas" facetadas e os prédios são caixas com uma textura de janelas que se repete.
- **Cômodos vazios**: só entram os móveis que o croqui tem (`moveis`). Sala, suíte e quartos aparecem sem cama, sofá ou mesa, o que deixa
  as paredes grandes e lisas. Com mobília solta no `estado` o resultado mudaria muito.
- **Luz rebatida é aproximada**: vem da "luz em planta" (2D), não de um cálculo completo. Cantos e tetos ganham gradiente coerente, mas
  não há cor rebatida de um objeto em outro (a madeira não tinge a parede), nem sombra do sol atravessando vidro colorido.
- **Bancada da cozinha** fica azulada de dia (o verniz reflete o céu do ambiente); o granito preto deveria ler mais neutro.
- **Vidros** têm reflexo do céu, mas não reflexo do interior à noite (janela de noite fica escura, sem o "espelho" da sala).
- **Guarda-corpo da escada** é uma parede baixa com capa de madeira (não sei como é o de verdade); as portas internas ficam sempre abertas.
- **Sem GPU** (o que foi possível testar aqui) o passeio roda no degrau mais leve (400×250 pontos, sem sombra suave nem reflexo):
  as capturas bonitas foram tiradas com a qualidade forçada, quadro a quadro, e levam de 40 s a 4 min cada.


---

# FASE 2 — ETAPA 1 (acabamento das fotos, escada pelas fotos, móveis que existem, sofás)

## O que mudou no `js/tresd.js`
- **Escada** refeita pelos dados (`versao: 2`) e pelas três fotos ampliadas da sala. Contagem: 2 degraus retos (27 cm) + 4 em leque +
  8 de 22,5 cm = 14 pisos e 15 espelhos de 18,3 cm; sai das `linhas` de cada caixa (+1) e das diagonais do leque (+1); sem linhas, piso
  de ~25 cm. **No piso da sala a escada vai de y = 1,39 (1º degrau) até a parede do fundo (y = −0,25)**.
  - O 2º lance é **aberto para a sala do começo ao fim** (nenhum pano de parede sobe na frente dos degraus).
  - Lateral em **dente de serra** branca: faixa saliente 4 cm, com a borda de baixo reta e inclinada, 55 cm abaixo da linha dos narizes
    (medido na foto: ~0,72 m de altura no canto do leque). A parede debaixo fica recuada.
  - **Hall**: no fim do lance a faixa chega a 2,20 m e segue reta até a parede da porta de entrada; o recanto do hall (entre o lavabo e a
    parede da entrada) ganha **forro rebaixado liso a 2,20 m com um spot quadrado** (que acende à noite). Sai da geometria: é o trecho do
    cômodo que continua na largura do lance depois do fim dele (só se for um recanto de até 1,8 m).
  - **Corrimão do 2º lance** (medido na foto): barra branca **chata e larga** (9 × 3,5 cm) que **não acompanha a inclinação dos degraus** —
    sai alta (0,80 m acima do patamar do leque) de um montante em cima do leque, sobe com inclinação 0,42 e chega a um montante curto no
    4º piso; sobra ~20 cm para cada lado e termina pouco antes do teto. Barra fina paralela 34 cm abaixo, entre os dois montantes.
  - **Corrimão do 1º lance**: peça separada — montante no piso ao lado do 1º degrau (sapata preta) e um tubo redondo grosso (8,4 cm) e
    curto até o canto.
  - Degraus e espelhos de cerâmica clara com fita antiderrapante preta; guarda de tubo branco no vão do 2º andar (`corrimao` dos dados).
  - Parede do fundo por cima do lance: o azulejo do lavabo para no forro inclinado e a parede segue pintada até o teto (havia uma fresta
    para a rua no encontro com a parede do lavabo; fechada).
  - Altura livre no lavabo: 1,61 m no canto da pia (x = 1,30), 2,17 m na bacia, 2,43 m junto do fim do lance.
  - **Tudo isso é parâmetro** no começo da seção da escada (`ESCADA`, em `tests/mocks-e/src/10-planta.js`): `degraus` (null = conta pelo
    croqui, ou [1º lance, leque, 2º lance]), `pisoPadrao`, `paredeSobLance` ('degraus' | 'teto' | 'aberta'), `faixa`, `saliencia`,
    `barra` {alto, inclinacao, sobra, poste2, largura, espessura, fina}, `tubo` {alto, inclinacao, raio}, `forroHall`, `fita`.
- **Acabamento**: fachada, varanda e terraço amarelos com massa texturada; varanda **coberta** (forro branco, viga de borda) e com a
  ponta sul fechada por parede; piso do terraço em lajota bege tipo pedra de 45 cm com junta larga; varanda bege a 45°; piso interno
  cerâmico cinza-claro escovado; esquadrias de alumínio natural, portas de correr com travessa e vidro fumê, moldura branca por fora;
  rodapé branco (também por fora, a faixa de cerâmica); guarda-corpo de vidro com corrimão branco; muretas com capa de granito;
  ar-condicionado de janela (bege, atravessando a parede) onde o croqui anota "ar-cond."; banheiros com revestimento bege grande,
  cozinha com azulejo branco; porta de entrada de madeira com frisos e puxador vertical comprido. Tudo limpo (sem sujeira nem mofo).
- **Cozinha pelas fotos**: armário de baixo **branco e suspenso** (vão de 20 cm embaixo, pé de painel de madeira nas pontas), com
  módulos de gavetas e de porta e puxadores de barra metálica; **tampo de laminado imitando nogueira escura em dois níveis** (trecho baixo
  + ressalto junto da pia, com rodapia de madeira); **só o trecho da pia é granito** bege mesclado, suspenso (sem armário embaixo), com
  cuba de inox e torneira; aéreos brancos com puxador comprido, **nichos abertos de madeira** embaixo e um módulo de nicho alto; coifa no
  fim da bancada; luminária de placa de vidro quadrada com lâmpadas; geladeira duplex branca na parede oposta; área de serviço no fundo
  com janela, tanque e máquina de lavar.
- **Cantinho do café**: aparador de tampo de vidro sobre duas colunas de pedra clara com enfeite de ferro, encostado na parede debaixo
  da escada (item `aparador_cafe`), com uma máquina de café de cápsulas genérica (sem marca), uma bomboniere de vidro com tampa e uma
  fruteira dourada. **Mesinha vermelha** com abajur de cúpula escura ao pé da escada; **lanterna branca** com cruzetas pendurada num
  suporte de ferro no fim da parede do papel (1,8 a 2,1 m do chão, acima da cabeça); **pendente de globo de vidro** no lugar do plafon da
  sala mais longe da escada (a luz desse ponto desce junto, para dentro do globo).
- **Móveis das fotos** e **sofás** (ver abaixo), botão **Sofás** na coluna da direita.
- **Colunas**: o contorno de cada cômodo é "limpo" dos dentes pequenos (cantos reentrantes com lados ≤ 66 cm) para decidir o que é parede
  maciça; as faces da coluna saem do polígono como qualquer parede. Sem nicho na fachada, sem miolo oco (`tests/mocks-e/coluna.test.js`).
- **Entorno**: morro com mata fechada logo atrás (norte) dando a volta pelo oeste, copas em gomos com textura de dossel, prédios com
  sacadas e casa de máquinas, avenida com carros, posto de cobertura amarela sem marca, caixa-d'água de concreto e casa de telha ao lado.
- **Celular e computador iguais**: a mesma casa, móveis, cores e botões. O degrau de qualidade só mexe em resolução, sombra suave,
  reflexo, oclusão e brilho. No degrau mais leve as árvores **não somem**: trocam para uma copa simplificada (mesma quantidade, mesmos lugares).
- **Luz da piscina** de volta à noite (tinha se perdido quando a ordem de montagem mudou: a luz era criada antes de a piscina existir).

## Móveis: TABELA → LISTA DE ITENS → CATÁLOGO (pronto para a etapa 2)
1. `MOBILIA` (começo da parte de móveis no arquivo): uma tabela por cômodo com regras ("parede leste, ponta sul, a 3 cm", "de frente
   para a TV", "entre a TV e o sofá", "ao pé da escada", "debaixo do 2º lance"). Nenhuma coordenada fixa.
2. Ao montar a casa, as regras viram `casa.itens`: `{ k: peça, a: andar, r: cômodo, x, y: centro, g: giro em graus (para onde a frente
   aponta; 0 = leste, 90 = norte), w, d }`. Móvel que não cabe, ou cairia em porta, escada ou outro móvel, **não entra na lista** (some).
3. `PECAS` (catálogo) desenha cada item; `construirItens()` faz um grupo à parte da casa e os segmentos de colisão. Trocar a lista ou o
   modelo dos sofás refaz só esse grupo (alguns milissegundos), sem remontar a casa.
   Na etapa 2, `estado.deco` só precisa trocar/editar `casa.itens`.
- Peças do catálogo hoje: `sofa2`, `sofa3`, `painel_tv`, `aparador_cafe`, `mesinha`, `tapete`, `geladeira`, `maquina`, `espelho_apoiado`,
  `sofa_fibra`, `poltrona_fibra`, `mesa_fibra`, `vaso_planta`.
- Peças pequenas (`redondo: true`: mesinha, mesinha e poltrona de fibra, vaso) têm a barreira com os cantos cortados: quem esbarra
  escorrega em volta em vez de travar. O começo do caminho de "Subir/Descer" desvia sozinho se houver móvel no pé da escada.
- Fixo de obra (não é item): o que vem do croqui (`moveis`: bancada, cuba, armários, tanque, louças, console, painel e rack de cima,
  espelhos, papel do Quarto Letícia) e o que é preso à parede/teto (papel da sala, persiana, pendentes, lanternas, arandelas, refletor,
  tijolos de vidro).
- **Sofás**: `sofa2` (1,45 × 0,92 m) e `sofa3` (2,05 × 0,92 m) em três modelos (1 reto de tecido cinza com pés de madeira; 2 retrátil
  bege de braço largo e encosto em gomos; 3 couro caramelo com costura e botões, pés de metal) + "sem sofá". A escolha vale para todos e
  fica em `localStorage['planta.tresd.sofa']` (com try/catch; sem ele vale o cinza). Na etapa 2 isso passa para o `deco`.

## Onde tive de SUPOR (sem foto que mostre)
- **Sofás**: posição inteira é suposição (não há foto com eles). 3 lugares encostado na parede leste da sala, de frente para o painel;
  2 lugares em L na parede da varanda, a oeste da porta; na sala de cima, 2 lugares solto a ~1,4 m do rack (encostado não cabe por causa da porta).
- **Painel de TV da sala**: a foto mostra em que parede; a posição ao longo dela (ponta sul) e a largura (1,60 m) foram escolhidas para o sofá em L caber.
- **Aparador do café**: a foto mostra encostado na parede debaixo da escada; pus a ~60% do lance. O `console` do croqui (parede leste,
  junto à varanda) continua lá, como console de madeira. As duas imagens da foto não entraram (ficaram a máquina, a bomboniere e a fruteira).
- **Pendente de globo**: a foto mostra um na sala; pus no ponto de luz mais longe da escada. **Tapete**: entre a TV e o sofá.
- **Mesinha vermelha**: na foto ela fica quase na frente do 1º degrau, de frente para a sala. Encostei na parede do lado da escada, de
  costas para ela, a 50 cm do 1º degrau, para a escada continuar usável no passeio (quem desce pelo meio escorrega em volta dela).
- **Porta do lavabo**: no croqui ela abre para o hall com a dobradiça do lado norte; aberta (as portas internas ficam sempre abertas no
  passeio), a folha atravessa o hall e tapa parte da porta de entrada vista da sala. Nas fotos ela não aparece.
- **Hall**: nas fotos a quina do fim da parede sob a escada fica ~1 piso ANTES do topo do lance; no croqui o lavabo vai até x = −0,10
  (40 cm DEPOIS do topo, que é em x = 0,30). O 3D segue o croqui: a quina aparece ~60 cm mais para a porta do que na foto.
  Altura do forro rebaixado (2,20 m) estimada pela foto.
- **Número de degraus**: as fotos não desmentem 2 + 4 + 8 (contei 8 espelhos no 2º lance; o 1º lance fica atrás da mesinha). Mantido.
- **Geladeira**: parede oposta à bancada, logo depois da porta. **Máquina de lavar**: parede oeste da área de serviço, ao sul do tanque.
- **Cozinha**: quanto da bancada é granito e quanto é armário (pus granito em ~1 m em volta da cuba); a ordem dos módulos de gaveta e de
  porta; o `armário` do croqui no fundo virou armário baixo + aéreo.
- **Varanda**: o croqui dá 1,20 m de largura; o conjunto real precisa de mais. Com 1,20 m entram sofá de 2 lugares (1,06 m), mesinha,
  UMA poltrona e o vaso mais adiante (não cabe ao lado do sofá). Quando a medida real for digitada, a 2ª poltrona e o vaso no canto aparecem sozinhos.
  A ponta sul: os dados dizem guarda de **vidro** até a parede; as fotos mostram **parede cheia** (com as arandelas). Tratei no 3D o
  último trecho curto de vidro que encosta no prédio como parede. Melhor corrigir nos dados (`g_vidro_leste`: último trecho `parede`).
- **Banheiros sem foto** (suíte, lavabo, de cima): mesma bancada de granito, com espelho de moldura simples; só o social tem a dourada.
- **Corrimão do 2º andar**, **arandelas do terraço** (redondas, ao lado das portas) e **refletor**: posição aproximada.
- **Paredes atrás da escada**: a foto antiga mostra preta com quadros; por ordem da coordenação, branca (a pintura entra na etapa 2).
- **Janelinha do Quarto Letícia** (`j_quarto2`): é o vão do ar; desenhei como janelinha de vidro (sem aparelho).

## Testes novos da fase 2 (em `tests/mocks-e/`)
- `node coluna.test.js` — Node, sem WebGL: cômodo com coluna (dente de 5 a 60 cm, mais fino que a parede) sem buraco nem face solta; a
  escada continua 2 + 4 + 8.
- `node moveis.test.js` — com `js/dados.js` e `js/modelo.js` de verdade: arranjo padrão cabe; coluna com
  `inserirColuna(estado, 'a1', 'quarto2', 0, { dist: 1, larg: 0.3, prof: 0.2 })`; sala apertada com `esticar` (móvel que não cabe some, o
  resto fica, caminho continua livre); desfazer traz tudo de volta.
- `node passeio.test.js [real]` — ganhou: escada nova (pé, 1º lance, leque, 2º lance, descer pelo meio sem travar na mesinha), lista de
  itens, caminho livre com cada modelo de sofá e sem sofá, 25 trocas de sofá sem vazar geometria nem textura.
- `node ver.js` — imprime itens, luminárias e o hall da escada do estado montado.
- `HUD=0 node capturas.js …` esconde os botões (só para comparar com as fotos); vistas `escada_inteira`, `escada_comeco`, `escada_fim`.

## Números da etapa 1 (sem GPU, Chromium com SwiftShader; duas medições de cada)
| | 1280 × 800 | 400 × 820 |
|---|---|---|
| montagem da casa | 15,2 e 18,1 s | 12,3 e 13,7 s |
| pior espera da página durante a montagem | 80 e 139 ms | 198 e 341 ms |
| clique fora do 3D, parado (refinando) | 32 a 101 ms | 31 a 87 ms |
| clique fora do 3D, andando | 30 a 52 ms | 28 a 65 ms |
| `fechar()` | 1 a 2 ms | 1 ms |
- A pior fatia é sempre a compilação de um material ("Acendendo as luzes… 85%", 79 a 138 ms): é uma chamada só do navegador, não dá para fatiar.
  A espera de 341 ms apareceu numa das duas medições, durante a montagem (tela de espera), não com o passeio aberto.
- `integra.js` (o `index.html` de verdade): aba 3D pronta em 11,1 s (400 × 747) e 13,9 s (1280 × 800); voltar ao Croqui 61 e 99 ms.
- `tests/mocks-c/tresd-pc.js` (da coordenação): dois quadros em 12 a 52 ms; clique em "Croqui" em 66 ms; 0 erros.
- Sem GPU o passeio continua no degrau mais leve (400 × 250 ou 221 × 453 pontos); as capturas foram tiradas com a qualidade forçada.
- **Não medido**: desempenho em celular de verdade; `tests/e2e.js` (da equipe D) não foi rodado por mim nesta fase (grava fora da minha pasta).
- `passeio.test.js real`: 8 execuções certas em 9 na versão final; uma falhou numa verificação que não consegui repetir nem identificar
  (não guardei a saída daquela execução; as 7 seguintes, com a saída guardada, passaram todas).

## Capturas da etapa 1 (`tests/mocks-e/saida/`)
- Celular 400 × 820 (qualidade alta): `cel-<vista>-dia-400.png` e `cel-<vista>-noite-400.png`; sofás: `cel-sala_sofas-…` (cinza),
  `cel-bege-sala_sofas-…`, `cel-couro-sala_sofas-…`.
- Computador 1280 × 800 (qualidade média): `pc-<vista>-dia-1280.png`, `pc-<vista>-noite-1280.png`, `pc-bege-…`, `pc-couro-…`.
- Vistas: `sala_sofas`, `sala_cima_sofa`, `varanda_conj`, `terraco`, `escada_inteira`, `escada_comeco`, `escada_fim`, `cozinha_fundo`,
  `cozinha_foto`, `quarto2`, `banho_social`, `banho_social_dentro` (de noite: sem `escada_comeco`, `escada_fim`, `cozinha_foto` e `banho_social_dentro`).
- Escada nos três pontos de vista das fotos, sem os botões: `foto-pc-escada_{inteira,comeco,fim}-dia-1280.png` e `foto-cel-…-dia-400.png`.
- Degrau mais leve forçado (árvores, móveis e texturas continuam lá): `baixa-terraco_mata-dia-400.png`, `baixa-varanda_conj-dia-400.png`,
  `baixa-sala_sofas-dia-400.png`, `baixa-terraco_mata-dia-1280.png`.
- Folhas de contato: `folha-cel-dia.png`, `folha-cel-noite.png`, `folha-pc-dia.png`, `folha-pc-noite.png`, `folha-foto-escada.png`,
  `folha-cel-escada.png`, `folha-baixa.png`.

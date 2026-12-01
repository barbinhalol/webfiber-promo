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


---

# FASE 2 — ETAPA 2 (pintar paredes, catálogo de móveis, decoração salva em `estado.deco`)

## O que a pessoa vê
- **Pintar** (botão do rolo): liga o modo. Um toque curto numa parede abre a folha de baixo com 24 cores de nome genérico (brancos, areia,
  amarelos, terrosos, cinzas, **grafite e preto**, verdes, azuis), "Só esta parede" / "O cômodo todo" (na fachada: "A fachada toda") e
  "Voltar à cor original". Fora do modo, tocar e arrastar continua sendo só olhar e andar. Azulejo, piso e teto não se pintam (aviso curto).
  Fachada e paredes de fora da varanda/terraço são pintáveis; as muretas mudam junto com "A fachada toda".
- **Móveis** (botão do sofá): catálogo por categoria (Sala, Quarto, Jantar e cozinha, Varanda e terraço, Enfeites). Tocar numa peça a põe no
  cômodo onde a pessoa está, à frente dela, já selecionada. Tocar num móvel (inclusive os originais das fotos) seleciona: contorno laranja e
  os botões **Girar**, **Modelo** (quando há), **Remover**, **Pronto**; arrastar o móvel selecionado pelo chão muda o lugar (para em parede,
  em outro móvel, na frente de porta e na escada; escorrega ao longo da parede). "Sofás: …" (o antigo botão Sofás) e "Móveis originais"
  (volta aos móveis originais) ficam no pé do catálogo.
- Peças novas: poltrona (3 modelos), mesa de centro, rack com TV, estante, luminária de piso, mesa de jantar com 4 cadeiras, cadeira,
  cama de casal e de solteiro (3 colchas), criado-mudo, guarda-roupa, escrivaninha, espreguiçadeira, ombrelone. Com as 13 da etapa 1: 27.
- **Tela estreita (até 520 px)**: os 6 botões viram só ícones, em duas colunas debaixo do mapa (96 px de largura; o nome continua no rótulo
  de acessibilidade). A folha fica baixa (paleta em duas fileiras que rolam de lado; catálogo em duas linhas que rolam) e o manche sobe
  para cima dela. No computador a folha fica no canto de baixo à direita e os botões continuam com texto.
- Fecham a folha: o X, Esc, o próprio botão do modo, ou um toque curto fora (em piso, teto ou céu).

## `estado.deco` (formato `v: 1`; opaco para o app)
```
{ v: 1, sofa: 0..3,
  cores:  [ { a: andar ('*' = todos), r: cômodo ('#fora' = fachada), t: 1, c: cor }      // o cômodo todo
          | { a, r, n: [nx, ny], p: [x, y], L: comprimento, c: cor } ],                  // uma parede
  moveis: null | [ { k: peça, a: andar, r: cômodo, x, y, g: giro, w?, d?, m?: modelo } ] }
```
- `c` é o id da paleta (`''` = cor original, usado quando o cômodo todo tem cor e uma parede volta ao original).
- **Parede**: guardada por cômodo + direção (`n`) + meio da parede (`p`, medido a partir do canto de menor x e y do cômodo) + comprimento.
  Nunca pelo índice do lado. Ao abrir, cada entrada procura a parede de mesma direção que se sobrepõe àquele trecho (até 80 cm de
  afastamento). As faces viram **grupos**: trechos na mesma linha (separados por coluna ou por outra parede até 66 cm) são uma parede só,
  e as faces de uma coluna entram no grupo da parede de onde ela sai. O trecho pintado por cima do 2º lance da escada faz parte da parede
  do fundo da sala. Entrada que não acha parede (cômodo que sumiu) fica guardada e sem efeito.
- **Móveis**: `null` = os originais, pelas regras da tabela `MOBILIA` (seguem a planta). Na primeira mudança a lista vira explícita, com
  `x, y` relativos ao canto do cômodo. Ao abrir, móvel que ficou dentro de parede é empurrado até 1,2 m para o lugar livre mais perto; se
  não há lugar, continua na lista e não é desenhado (volta quando a planta voltar).
- Limites: 300 cores, 80 móveis (cabe com folga em `Planta.modelo.MAX_DECO`). Lixo, `v` desconhecido, peça ou cômodo que não existe,
  número inválido: descartado em silêncio (`lerDecoE`).
- **Sofá**: `deco.sofa` manda; `localStorage['planta.tresd.sofa']` só vale quando não há deco. Móvel com `m` próprio não segue o modelo geral.
- Evento `{ tipo: 'deco', deco }` ao escolher cor, pôr, soltar depois de arrastar, girar, trocar modelo, remover, trocar sofás e voltar aos
  originais. Nunca a cada quadro, nem ao abrir.
- `atualizar(estado)`: compara só `estado.andares` com a planta montada. Igual → no máximo aplica o deco novo (cor e móveis), sem remontar.
  Diferente → remonta e reaplica o deco. `abrir()` com a casa já pronta também confere o deco.

## Como é feito
- **Cor**: `pint`, `pext` e `mureta` têm cor por vértice (`vertexColors`); cada face de parede guarda o intervalo de vértices dela
  (`casa.tintas`). Pintar reescreve esses vértices (cor escolhida ÷ cor de base do material): o relevo, a luz e a sombra da tinta ficam.
- **Toque**: raio da câmera contra as faces de parede em planta (portas e janelas deixam passar; azulejo barra) e contra a caixa de cada móvel.
- **Móveis**: `S3.itens` (posições absolutas) → `construirItens()` refaz só o grupo dos móveis e a barreira deles; o selecionado é
  desenhado num grupo à parte enquanto é arrastado.
- Arquivos novos em `tests/mocks-e/src/`: `36-catalogo.js` (peças e categorias) e `80-deco.js` (paleta, validação, grupos de parede, toque,
  regras de lugar, modos). Mexidos: `30-casa.js` (unidades de pintura, porta), `34-sofas.js`, `50-motor.js` (grupos avulsos),
  `70-interface.js` (botões, folha, gestos), `90-api.js`.

## Acertos da etapa 1
- **Porta do lavabo**: folha aberta que ficaria na frente de outra porta tenta as outras posições e, em último caso, fica entreaberta (20°).
  Com a planta de hoje só a do lavabo mudou: fica encostada na parede (172°) e não tapa mais a porta de entrada. As outras continuam iguais.
- **Falha intermitente do `passeio.test.js real`**: era a contagem de TEXTURAS dos dois testes de vazamento (geometrias sempre iguais). O
  orçamento de quadro cria e solta alvos de desenho conforme o degrau de qualidade, e a contagem variava de 2 ou 3. O teste passou a
  contar sempre no mesmo degrau. Não era vazamento.
- **Pior espera da montagem**: no Chromium SEM as opções de vídeo dos meus testes (é assim que roda o `tests/mocks-c/tresd-pc.js`) havia
  uma pausa de ~2,4 s no fim da montagem, quando saía o primeiro quadro inteiro. Ela já existia na etapa 1; não aparecia porque aquele
  roteiro clica aos 9,3 s e a pausa vinha depois. Na etapa 2 a montagem mudou de duração e o clique caiu em cima dela (2,5 a 3,3 s).
  Causa: o aquecimento desenhava cada malha num alvo de formato diferente do alvo da cena, então o primeiro quadro de verdade preparava
  tudo de novo, de uma vez. Corrigido em `50-motor.js`: (1) aquecimento no mesmo formato da cena; (2) o primeiro quadro sai no degrau
  mais leve; (3) a sombra do sol e uma passada da cena inteira num alvo minúsculo ganham fatias próprias (fora da tela não seguram a
  página). Ficou em ~0,24 s, que é o custo de um quadro nesse modo.
- **O que sobrou nesse modo**: com a casa pronta, cada quadro mostrado segura a página ~0,2 s (mesmo no degrau mais leve). Com as opções
  de vídeo dos meus testes isso não acontece (cliques em 30 a 90 ms). Não achei jeito barato de baixar.

## Testes novos
- `node deco.test.js [larg alt]` (com `js/dados.js` e `js/modelo.js`): botões e folhas (44 px, compactos, sem encostar no manche); pintar só
  no modo; parede, cômodo todo, fachada, azulejo; ida e volta do deco (cores e móveis); `atualizar` com o mesmo deco não remonta e com deco
  diferente aplica sem remontar; coluna nova, parede esticada e Reiniciar com deco presente; catálogo, pôr, arrastar, parede barra, girar,
  modelo, remover móvel original, caminho livre; deco inválido; 30 pinturas e 20 móveis sem aumentar geometrias nem texturas.
- `node capturas2.js <larg> <alt> <qualidade> [prefixo]`: as capturas da etapa 2. `bash todos.sh`: todos os testes em sequência.
- `teste.html` passou a guardar o deco como o app faz (`estado.deco`) e a ler `sessionStorage.decoTeste` para simular o que estava salvo.

## O que NÃO funciona ou não foi verificado
- **Dedo de verdade**: os toques foram testados com o mouse e com o toque emulado do Playwright; arrastar móvel com o dedo num celular
  real não foi testado. Desempenho em celular real continua sem medir.
- **Mudar móvel de cômodo arrastando**: não passa pela porta (o móvel tem de caber inteiro num cômodo). É remover e pôr de novo no outro.
- **Pintar parede de outro andar**: só as paredes do andar onde a pessoa está (do 1º andar não se pinta a parede vista pelo vão da escada).
- **Não se pintam**: teto, azulejo, a faixa branca em dente de serra da escada e o fechamento debaixo dela, rodapé e roda-teto. A mureta
  só muda com "A fachada toda".
- **Folha no celular** cobre a parte de baixo da tela: para tocar numa parede ou num móvel é preciso que ele apareça acima dela (olhar
  para cima ou para baixo arrastando). Numa tela de 360 × 640 sobra pouco.
- **Peças de parede** (painel de TV, espelho apoiado) ficam soltas no ar se a pessoa as afasta da parede; nada as prende.
- **Móvel novo** cai a ~1 m à frente, no giro de 90° mais perto de "de frente para a pessoa"; não há giro livre nem ajuste fino de posição.
- **Cor muito escura** no cômodo todo escurece a luz rebatida só no olho: a "luz em planta" não recalcula com a cor da parede.
- **`tests/e2e.js` e `tests/novidades.e2e.js`**: não rodei (são da coordenação).

## Tela cheia e celular deitado (acréscimo à etapa 2; ADENDO 3 do contrato)
- **`Planta.tresd.foco(ligado)`**: ligado, o contêiner ganha a classe `p3d-foco` e somem `.p3d-topo`, `.p3d-lado` (mapa e botões),
  `.p3d-dica`, `.p3d-lista`, `.p3d-folha` (paleta, catálogo, controles do móvel) e a barrinha de refino. Ficam a imagem, o manche e a tela
  de espera (com o texto empurrado para baixo de 76 px, para o canto de cima à direita ficar livre). Sai do modo Pintar/Móveis e solta a
  parede ou o móvel selecionado; em tela cheia não se entra em modo nenhum e um toque na tela só olha. Desligado, os botões voltam; **o
  modo que estava ligado não é religado** (a seleção foi solta de propósito). Não emite evento. Pode ser chamado antes do `abrir`
  (fica guardado) e quantas vezes for.
- **Celular deitado sem tela cheia** (janela com até 520 px de altura): os 6 botões ficam só com ícone (com `aria-label` e `title`), em
  duas colunas finas debaixo de um mapa de 72 px, no canto de cima à direita (104 px de largura, até 224 px de altura: cabe em 640 × 320);
  manche de 104 px; a dica vai para baixo, no meio, mais estreita; a paleta e o catálogo abrem como **painel de lado** (à esquerda da
  coluna de botões, da altura da tela), sem cobrir o manche. Uma coluna só de 6 botões não cabe em 320 px de altura, por isso são duas.
- Teste: `node foco.test.js` (abrir já em tela cheia; foco no meio do modo Pintar e do modo Móveis; toque não pinta; 40 × liga/desliga sem
  vazar nem emitir; fechar e abrir em tela cheia; deitado em 844 × 390, 740 × 360 e 640 × 320: botões, dica, paleta, catálogo e tela cheia).
- Capturas: `node capturas3.js` → `saida/e3-deitado-<LxA>.png`, `e3-deitado-pintar-…`, `e3-deitado-moveis-…`, `e3-deitado-tela-cheia-…`
  (844 × 390 e 640 × 320), `e3-em-pe-tela-cheia-400x820.png`, `e3-em-pe-400x820.png`; folhas `folha-e3-844.png` e `folha-e3-640.png`.
- **Não verificado**: o botão "Mostrar botões" é do app e não existe na minha página de teste; conferi só que nada meu ocupa o canto de
  180 × 64 px. `tests/tela-cheia.e2e.js` é da coordenação.

## Números da etapa 2 (sem GPU; versão final)
| | 1280 × 800 | 400 × 820 |
|---|---|---|
| montagem da casa | 15,5 s (outras medições: 16,2 a 20,5 s) | 12,4 s (outras: 12,2 a 15,6 s) |
| pior espera da página durante a montagem | 94 ms (outras: 70 a 114) | **342 ms** (outras: 105, 295, 456) |
| clique fora do 3D, parado (refinando) | 30 a 77 ms | 31 a 66 ms |
| clique fora do 3D, andando | 30 a 47 ms | 31 a 48 ms |
| `fechar()` | 1 ms | 2 ms |
- Com as opções de vídeo dos meus testes a pior espera do tamanho de celular NÃO ficou sempre abaixo de 300 ms (4 medições: 105, 295, 342
  e 456 ms; a de 456 foi com a máquina ocupada). É durante a tela de espera da montagem.
- No modo do `tests/mocks-c/tresd-pc.js` (Chromium sem opções de vídeo): a pausa do fim da montagem caiu de ~2,4 s para ~0,22 s; o clique
  em "Croqui" voltou a 58 a 79 ms (3 execuções). `tests/tela-cheia.e2e.js` (só leitura): 13 de 13.
- `integra.js`: aba 3D pronta em 13,9 s (400 × 747) e 11,5 s (1280 × 800); voltar ao Croqui 68 e 87 ms.
- O deco das capturas (duas paredes grafite, um quarto pintado, 4 móveis postos) tem 1.646 caracteres.
- `passeio.test.js real`: 10 execuções seguidas, 10 certas (57 verificações cada); saídas em `tests/mocks-e/saida/t-passeio-real-N.txt`.
  As três falhas da rodada anterior (antes de fixar o degrau na contagem) estão em `saida/falhas-antes/`.
- Os testes de "nada vaza" contam geometrias e texturas com a imagem parada e num degrau fixo: alvos de desenho e texturas de material só
  são criados na primeira vez em que um quadro os usa, e contar no meio disso dava diferenças de 2 a 8 texturas que não eram vazamento.

## Capturas da etapa 2 (`tests/mocks-e/saida/`)
- Celular 400 × 820 (alta): `e2-cel-<n>-<nome>-400.png`; computador 1280 × 800 (média): `e2-pc-<n>-<nome>-1280.png`; tela pequena
  360 × 640 (leve): `e2-360-…-360.png`.
- `1-pintar-paleta` (modo Pintar com a folha de cores), `2-escada-grafite` (parede do fundo e do lado da escada), `3-quarto-pintado`
  (Quarto Letícia azul, com cama e guarda-roupa), `4-catalogo`, `5-movel-selecionado` (poltrona com os controles), `6-terraco-moveis`
  (espreguiçadeira e ombrelone), `6b-sala-jantar`, `7-reaberto-escada` e `8-reaberto-quarto` (página recarregada só com o deco salvo).
- Folhas de contato: `folha-e2-cel.png`, `folha-e2-pc.png`, `folha-e2-360.png`.


---

# FASE 2 — ETAPA 3, PARTE A (pôr, tirar e mover como no `quarto3d`)

Li de `/home/user/webfiber-promo/quarto3d/js/40-app.js` (só leitura): toque longo de 240 ms com `navigator.vibrate(12)`, o deslocamento
guardado de onde o móvel foi pego, a etiqueta que acompanha o móvel (`showMark`), o empurrão de 1 cm no eixo mais perto de para onde se
olha (`nudge`), duplicar ao lado com alternativas (`duplicateSel`). A ideia veio de lá; o código é o do `tresd.js`, adaptado à planta.

## O que a pessoa vê
1. **Toque longo** (~240 ms) num móvel já o pega para arrastar, com um tremidinho onde o aparelho deixa. Vale fora de qualquer modo (entra
   no modo Móveis com ele selecionado) e no modo Móveis; não vale em Pintar nem em tela cheia. Deslize rápido continua sendo olhar em
   volta; toque curto continua selecionando (no modo Móveis); móvel já selecionado pega na hora. O móvel anda o mesmo que o dedo.
2. **Etiqueta** junto do móvel durante o arraste: o cômodo onde ele está ("Sala") ou em que encostou ("Encostou na parede", "Encostou em
   outro móvel", "Encostou num móvel fixo", "Na frente da porta não pode", "Na escada não pode", "Não passa por essa porta"). O contorno
   laranja (base, topo e cantos) acompanha o móvel.
3. **Giro livre**: botões ↺ ↻ de 15° e régua de −180° a 180°, de 5 em 5. Sem espaço: aviso curto e o móvel não gira (não é mais empurrado
   para caber, como o giro de 90° da etapa 2 fazia).
4. **Setas de 1 cm** (Esquerda, Afastar, Aproximar, Direita), no eixo da casa mais perto de para onde a pessoa olha; segurando, repetem.
   Param em parede e em móvel, com aviso.
5. **Duplicar**: outro igual ao lado (direita, esquerda, frente, atrás; senão o lugar livre mais perto, até 2,2 m), já selecionado.
6. **Desfazer e Refazer** (↶ ↷ no cabeçalho das três folhas): pilha de até 40 estados do deco inteiro (pintura, móveis e modelo dos
   sofás). Cada desfazer/refazer emite `deco`. Deco que chega de fora diferente do atual zera a pilha.
7. **Levar para…**: lista os outros cômodos e áreas do mesmo andar; põe o móvel no lugar livre mais perto do meio do cômodo (tenta também
   girado 90°) e leva a pessoa para lá, olhando para ele. **Arrastar pela porta**: quando o dedo já está em outro cômodo e existe porta
   entre os dois com vão maior que o lado menor do móvel, ele passa para lá (encaixa até 60 cm do dedo).
8. **Toque duplo no chão**: a pessoa vai até lá com a mesma colisão de quem anda (para em parede e em móvel); qualquer comando cancela.
   Não vale em Pintar nem com móvel selecionado, nem se o toque foi numa parede ou num móvel. **Vale em tela cheia** (é só andar).

## Como é feito
- `podeFicar` passou a dizer o motivo (`S3.motivo`); `moverSel` concentra a regra do arraste (lugar pedido → outro cômodo pela porta →
  escorregar num eixo). `emitirDeco` empilha o estado anterior; `voltarDeco` desfaz/refaz e reaplica com `aplicarDeco`.
- `P.destino` no passeio (toque duplo). Gestos novos em `GESTO`: `longo`, `duplo`, `ocupado`.
- O deco continua `v: 1`: giro livre já cabia em `g` (graus inteiros).

## Testes e capturas
- `node mover.test.js [larg alt]`: 30 verificações (toque duplo; toque longo, deslize, etiqueta, deslocamento do dedo; giro por botão e
  régua, sem espaço; 1 cm; alvos de 44 px; duplicar; desfazer/refazer de móvel e de pintura, limite de 40; levar para; porta; caminho livre).
- `node capturas4.js <larg> <alt> <qualidade>` → `saida/e4-cel-*` e `e4-pc-*`: `1-arrastando-com-marca`, `2-giro-pela-regua`, `3-desfazer`,
  `4-levar-para`.

## Números da parte A (sem GPU; versão final)
| | 1280 × 800 | 400 × 820 |
|---|---|---|
| montagem da casa | 14,3 s | 10,9 s |
| pior espera da página durante a montagem | 91 ms | 187 ms |
| clique fora do 3D, parado (refinando) | 28 a 67 ms | 35 a 97 ms |
| clique fora do 3D, andando | 33 a 46 ms | 37 a 53 ms |
| `fechar()` | 2 ms | 1 ms |
- Uma medição de cada tamanho. `integra.js`: aba 3D pronta em 12,5 s e 9,5 s; voltar ao Croqui 85 e 94 ms.
- No modo do `tests/mocks-c/tresd-pc.js` o clique em "Croqui" chegou a levar 767 ms numa execução: caiu logo depois de a casa ficar pronta,
  quando a imagem refina e, nesse modo, cada quadro mostrado segura a página ~0,2 s. Passei a dar, enquanto a imagem refina parada, uma
  folga do tamanho do próprio quadro entre um quadro e outro (`50-motor.js`): 266, 62, 72 e 68 ms nas quatro execuções seguintes. O
  refino da imagem parada fica mais lento nos aparelhos em que o quadro custa mais de 45 ms.
- Teste de "nada vaza" do `deco.test.js`: passou a comparar a 2ª volta do mesmo esforço com a 1ª (a 1ª serve de aquecimento). `vaza.js`
  repete o esforço 4 vezes: as contagens ficam paradas (110 geometrias, 90 texturas).
- Ao pôr, duplicar ou levar um móvel, a pessoa é virada para ele e ele fica na metade de cima da tela (no celular a folha do móvel
  selecionado ficou mais alta e cobria o móvel recém-posto).

## O que NÃO foi feito ou verificado na parte A
- **Dedo e vibração de verdade**: toque longo, arraste e toque duplo foram testados com mouse (o Playwright não segura um dedo parado);
  a vibração não dá para conferir aqui.
- **Arrastar pela porta com o dedo na tela**: testado pela mesma função do arraste (`moverSel`), não por um arraste de ponta a ponta.
- **Marca no chão**: é o contorno do móvel no lugar onde ele fica (ele se move junto com o dedo); não há uma "sombra" separada do destino.
- **Móvel que fecha passagem**: nada impede a pessoa de fechar um corredor com um móvel (só frente de porta e escada são protegidas).
- **Parte B** (peças em cima de outras, peças de parede, miniaturas, peças novas, cor da peça): não começada.


---

# FASE 2 — ETAPA 3, PARTE B, 1ª LEVA (itens 9, 10 e 11 + dois ajustes)

Do `quarto3d` vieram as ideias de `tops` (superfícies de apoio com folga de altura), `mount: 'wall'`, dependentes que andam com o apoio e
caem para o piso quando ele é removido, e a miniatura de cada peça. O código é o do `tresd.js`.

## O que a pessoa vê
- **Peças em cima de outras (9)**: peça pequena (`pequeno`: abajur, livros, porta-retrato) arrastada por cima de um tampo encaixa nele; o
  rótulo diz "Em cima: criado-mudo". Apoios: criado-mudo, mesa de centro, mesa de jantar, escrivaninha, aparador, rack (dos lados da TV),
  mesinha, prateleira do painel de TV, mesinha de fibra, prateleira de parede, as 4 prateleiras da estante (folga de 30 cm) e o tampo de
  madeira da **bancada da cozinha**. Duas peças não ocupam o mesmo lugar do tampo. Mover ou girar o apoio leva junto o que está em cima;
  remover o apoio põe as peças no chão ali perto. Peça pequena posta pelo catálogo já nasce em cima do apoio que estiver à frente, se couber.
- **Peças de parede (10)**: quadro, espelho de parede, TV de parede e prateleira de parede. Nascem na parede para onde a pessoa olha
  (centro a 1,5 m; TV 1,3 m; prateleira 1,4 m). Arrastar leva ao longo da parede, na mesma altura; ← → andam 1 cm e ↑ ↓ sobem e descem
  1 cm. Param em porta, janela, canto e outra peça de parede. Se o dedo passa para outra parede, a peça só muda de parede se couber
  inteira lá; senão para no canto. Sem giro, duplicar nem "levar para".
- **Miniaturas (11)**: cada peça do catálogo tem um desenho próprio (os triângulos da peça pintados do mais longe para o mais perto, com
  a cor média do material e luz simples, num canvas 2D), feito um por vez, primeiro os da categoria aberta, guardado em memória. Tela
  estreita (até 520 px): uma fileira de cartões (miniatura + nome) que rola de lado, para a folha não passar de ~35% da tela; nas outras,
  grade que rola para baixo. Categoria nova "Parede".
- **Ajustes pedidos**: a etiqueta do arraste desvia da coluna de botões; durante o arraste aparece a base do móvel, clara, no piso (ou no
  tampo) onde ele assenta.

## Deco `v: 2` (o `v: 1` salvo continua sendo lido)
- **O deco só sai como `v: 2` quando tem peça em cima de outra ou de parede** (o que um leitor de `v: 1` não entende). Sem isso continua
  saindo `v: 1`, agora com `id` em cada móvel (campo a mais, ignorado por quem lê `v: 1`).
- Cada móvel ganhou `id` (`m1`, `m2`, …). Em cima de outra peça: `z` (altura da base) e `em` (id do apoio), ou `ef: 1` (bancada fixa).
  De parede: `pa: 1`, `n` (direção da parede) e `z`; `x, y` continuam relativos ao canto do cômodo (`'#fora'` = fachada).
- Ao abrir: peça de parede procura a face de mesma direção mais perto (até 80 cm) e assenta nela (segue a parede que andou); sem parede,
  fica guardada e some. Peça em cima de apoio vai com o apoio (inclusive se ele foi empurrado); sem o apoio, desce para o chão.
- Limite de móveis subiu de 80 para 150. O maior deco possível (150 móveis com todos os campos + 300 cores) é conferido no teste contra
  `Planta.modelo.MAX_DECO`.

## Testes e capturas
- `node apoio.test.js [larg alt]`: abajur no criado-mudo, lugar ocupado, apoio leva junto (mover e girar), remover apoio, Desfazer, bancada
  da cozinha; quadro na parede, setas, arraste, canto, vão de porta, caminho livre; v: 2 ida e volta, esticar + coluna + reiniciar, v: 1
  antigo, maior deco; miniaturas, grade que rola, etiqueta fora dos botões.
- `node capturas5.js <larg> <alt> <qualidade>` → `saida/e5-cel-*` e `e5-pc-*`: `1-catalogo-miniaturas`, `2-abajur-no-criado-mudo`,
  `3-quadro-na-parede`, `4-arrastando-com-base-clara`.

## O que NÃO foi feito ou verificado nesta leva
- **2ª leva inteira** (itens 12, 13 e 14): as outras peças novas (só entraram abajur, livros, porta-retrato, quadro, espelho de parede, TV
  de parede e prateleira de parede), neon, cor da peça e a checagem do GRAFICOS.md.
- **Espelho de parede** não reflete (é cromo liso; o espelho de verdade do banheiro usa um plano de reflexo por parede).
- **Peças em cima**: só as marcadas como pequenas sobem; não se empilha peça pequena sobre peça pequena; duplicar e "levar para" valem só
  para peças no chão. Peça em cima de um apoio que ficou sem lugar (some) desce para o chão.
- **Miniaturas** são desenho chapado (sem textura nem sombra) e não mostram o modelo/cor escolhido.
- **Dedo de verdade** continua sem teste (mouse e toque emulado).

**Conferência da 1ª leva (registro):** a coordenação conferiu e publicou a 1ª leva (PR #12); a cópia de base é `rev/tresd.etapa3b1.js`.
Rodou `apoio.test.js` (400×820 e 1280×800), `mover`, `deco`, `foco`, `coluna`, `moveis` e `robustez`, todos "TUDO CERTO", e os roteiros
do editor: e2e 48/48, novidades 9/9, tela-cheia 13/13 e decoracao 7/7 (com um passo novo: abajur no criado-mudo e quadro na parede, deco
`v: 2` salvo e igual ao recarregar). As capturas `e5-*` foram aprovadas.


---

# FASE 2 — ETAPA 3, PARTE B, 2ª LEVA (itens 12, 13 e 14)

## O que a pessoa vê
- **Peças novas (12)**, na mesma linha do `quarto3d`, sem boneco de coleção, sem marca nem logotipo:
  - Enfeites (pequenas, sobem em tampos): **luminária globo**, **lanterna decorativa**, **coleção de livros**, **jiboia pendente**;
    de chão: **espada-de-são-jorge**.
  - Sala: **pufe**, **tapete redondo** (o retangular já existia), **caixa de som**, **videogame** (console genérico, pequeno),
    **estante iluminada** (a estante com fita de luz debaixo de cada prateleira; tem os mesmos apoios).
  - Quarto: **computador de mesa** (uma peça só: gabinete, monitor, teclado, mouse e mousepad; pequeno, sobe na escrivaninha) e
    **cadeira gamer**.
  - Parede: **neon de parede**, com 6 desenhos pelo botão "Modelo" (coração, estrela, raio, lua, "OI", "LAR") e 3 cores.
  Todas têm miniatura no catálogo (o clarão do neon não entra no desenho; luz própria aparece com o tom dela).
- **Cor da peça (13)**: com um móvel selecionado, a folha mostra uma fileira de amostras (botões de 44 px, `data-corpeca`,
  `aria-pressed`). Tocar aplica na hora; tocar de novo na mesma amostra volta à cor original.
  - **Tecido** (cinza, bege, grafite, azul, verde, terracota): sofás de 2 e 3 lugares, poltrona, pufe e cadeira gamer.
  - **Madeira** (clara, média, escura): mesa de centro, estante, estante iluminada e criado-mudo no modelo de madeira; rack, painel de TV,
    mesa de jantar, cadeira, escrivaninha (tampo), prateleira de parede, camas (estrutura) e guarda-roupa no modelo de madeira.
  - **Laca** (branca, preta): mesa de centro, estante, estante iluminada e criado-mudo no modelo branco; guarda-roupa no modelo branco.
  - **Neon** (rosa, azul, amarelo).
  A paleta acompanha o modelo: trocar de "madeira" para "branca" troca as amostras e tira a cor que não vale mais. Nos sofás, com
  outra cor escolhida o botão de modelo passa a falar da forma ("reto", "retrátil", "baixo") em vez de "cinza/bege/couro".
  Duplicar leva a cor; Desfazer e Refazer valem; "Móveis originais" tira as cores.
- **Computador em cima da mesa**: peça pequena maior que 36 cm só assenta se couber inteira no tampo, e o centro é puxado para dentro
  (não fica pendurada). O computador se alinha ao móvel de apoio (mesmo giro, ou o quarto de volta mais perto em que caiba); em cima da
  mesa ele gira de 90 em 90°, e se girado não couber, fica como estava, com aviso. Duas peças no mesmo tampo agora são comparadas pelo
  retângulo de cada uma (antes era por um círculo).
- **Jiboia**: perto da borda da frente de um tampo (até 27 cm), os ramos passam pela borda e caem até 70 cm; no meio de uma mesa ou no
  chão ficam curtos, em volta do vaso (não atravessam o tampo).
- **Tapetes** agora podem nascer debaixo dos pés (antes só a 1,6 m à frente; num quarto pequeno não cabiam).
- **Celular deitado**: com a folha aberta, o aviso vai para o lado livre (debaixo do nome do cômodo) e não cobre mais o fim da folha.

## Deco (continua `v: 1` quando só há cor)
- Cada móvel pode ter **`c`** (id da cor: `azul`, `clara`, `preta`, …). Só é aceito se existir na paleta daquela peça naquele modelo;
  qualquer outra coisa é ignorada em silêncio. Leitor antigo ignora o campo (a lista de campos lidos é fechada).
- `m` (modelo) aceita até o número de modelos da peça (o neon tem 6).
- O deco **não** vira `v: 2` por causa de cor ou de peça nova; `v: 2` continua só para peça em cima de outra ou de parede.

## Como é feito
- **Materiais novos** (`25-materiais.js`): `tecAzul`, `tecVerde`, `tecTerra` (mesma trama, com `sheen`), `madClara` (a madeira com
  multiplicador claro e verniz); `tecEscuro` ganhou `sheen`. Luz própria: `luzSuave`, `luzNeonR/A/Y` (`MeshBasicMaterial`, sem sombra);
  a cada quadro em que a exposição muda, `compensarEmissivos()` multiplica a cor por `0,85 ÷ exposição` (entre 0,3 e 1,4), para o brilho
  aparente não mudar com o dia e a noite. Clarão: `luzHalo`, `luzHaloR/A/Y` = mancha redonda (textura de 32 px) somada por cima
  (`AdditiveBlending`, sem escrever profundidade, camada 1, fora do passe de oclusão); é luz "pintada" na parede e no fundo da estante,
  não entra na compensação.
- **Cor** (`34-sofas.js`): `CORES_PECA` (paletas), `TROCA_COR` (que materiais do desenho dão lugar ao escolhido), `paletaDe(pc, m)` e
  `corDaPeca(pc, m, id)`. `construirItens` embrulha os acessos `B(ch)`/`A(ch)` da peça e troca o material; nenhuma peça precisou ser
  redesenhada. No catálogo, `cores: 'tecido'` ou `cores: ['madeira', 'laca']` (por modelo).
- **Apoio** (`80-deco.js`): `topoDe` devolve também `x, y, g` (centro puxado para dentro e giro alinhado); `cabeNoApoio` confere o giro;
  `retSobre` compara dois retângulos girados. Ao reabrir um deco salvo vale a regra antiga (folgada), para nada mudar de lugar.
- `depurar.pegar(id)` (o mesmo que tocar na peça) e `c` em `depurar.estado().moveis`, para os testes.

## Checagem da seção 3 do GRAFICOS.md nas peças novas (14)
- **Bisel**: caixas visíveis usam `bloco` (aresta chanfrada) ou `almofada` (cantos redondos): gabinete, monitor, teclado, caixa de som,
  videogame, livros, braços da cadeira, pufe. Ficaram de aresta viva só peças finas (postes da lanterna, haste do monitor, fitas de luz).
- **Nem branco nem preto puros**: "preto" é `#161618`, "laca" `#f3f1eb`. Os cones da caixa de som saíram de `tela` (`#050506`) para
  borracha fosca. Ficou como estava: a tela do monitor usa o `tela` das TVs (`#050506`, vidro brilhante) e os vasos usam `louca`
  (`#f6f6f3`), os dois um pouco além do que o guia sugere (`#111113` e `#f0f0ec`).
- **Aspereza variada**: tecido 0,92–0,95, laca 0,36 + verniz, louça 0,16, cromo 0,12, borracha 0,8, madeira pelo mapa.
- **Sheen nos tecidos**: os seis tecidos das amostras têm; **verniz (clearcoat)** nas três madeiras.
- **Emissivo compensado pela exposição**: sim, nas luzes novas. As luzes antigas (plafons, lâmpadas) não foram mexidas.

## O que estava errado no caminho e foi corrigido
- O computador nascia atravessado na escrivaninha, com o mousepad para fora → alinhamento e "cabe inteiro".
- O tapete redondo não cabia em quarto pequeno → nasce debaixo dos pés.
- A 1ª jiboia tinha folhas deitadas soltas no ar e atravessava a prateleira → ramos com haste que passam pela borda da frente.
- O clarão do neon não aparecia (fraco demais para a parede iluminada) → medido e acertado; a cor do tubo lavava para branco → menos forte.
- O desenho do neon saía **espelhado** ("LAR" ao contrário) → espelhado de volta.
- "Modelo: cinza" num sofá terracota → o botão fala da forma.
- "Madeira clara" saía quase igual à média → multiplicador acertado (as três ficaram bem diferentes).
- Celular deitado: o aviso caía em cima da fileira de amostras → mudou de lugar.

## Testes e capturas da 2ª leva
- **`node pecas.test.js [larg alt]`** (novo, 54 conferências): as 13 peças no catálogo e com miniatura; nenhum nome de marca; cada uma
  é posta; neon na parede (3 cores, 6 desenhos, clarão sem sombra e fora do passe de oclusão); computador na escrivaninha (assenta,
  alinha, não fica pendurado, não gira de lado, vai junto com a mesa, não cabe no criado-mudo, lugar ocupado); cor (sofá: 6 amostras
  de 44 px, um evento deco, tocar de novo desfaz, Desfazer/Refazer; madeira e laca seguindo o modelo; Duplicar; peça sem paleta);
  guardar e reabrir, coluna nova, Reiniciar, lixo no deco (cor inexistente, cor em peça sem paleta, cor de madeira em modelo de laca,
  modelo fora da lista), `v` continua 1; jiboia (cai na prateleira, não atravessa a mesa); tapete não barra o caminho; brilho
  compensado pela exposição de dia e de noite; console sem erros.
- `apoio.test.js`: a espera pelas miniaturas contava "10 prontas" e a sala passou a ter 15 peças; agora espera a categoria aberta
  inteira. (E as miniaturas passaram a sair na ordem em que os cartões aparecem; antes a categoria aberta saía de trás para a frente.)
- `passeio.test.js`: a conferência de vazamento falhou 1 vez em 5 no modo `real` (texturas 73 → 83; nas outras quatro, 83 → 83):
  a 1ª contagem era tirada antes de a imagem assentar, e texturas que só sobem no 1º uso entravam na conta depois. O teste agora
  espera a imagem assentar antes de cada contagem (109 geometrias e 75 texturas antes e depois, em 2 rodadas). Não é vazamento.
- `node deitado6.js`: celular deitado 844×390, folha do sofá com as amostras (rola, alvos de 44 px, aviso fora da folha).
- `bash lote6.sh` → `node capturas6.js <larg> <alt> <qualidade> [nomes]` → `saida/e6-cel-*-400.png` e `saida/e6-pc-*-1280.png`:
  `0-pecas-de-perto`, `1-escritorio-dia`, `2-escritorio-noite`, `3-sala-cores`, `4-folha-cor-do-sofa`, `5-jiboia-na-prateleira`,
  `6-catalogo-enfeites`, `7-catalogo-quarto`, `9-neon-texto-azul`, `10-madeiras-e-laca`, `11-catalogo-sala`, `12-catalogo-parede`;
  e `saida/e6-deitado-folha-cor-844.png`.
- `bash final.sh`: a passada inteira (agora com `pecas.test.js` nos dois tamanhos).
- `node olhar.js "andar,x,y,rumo,incl;…"`: olhadas rápidas sem esperar o refino (ferramenta).

## Números da 2ª leva (sem GPU; `js/tresd.js` com 459.582 bytes, 5.137 linhas; antes 436.010)
- Montagem em 1280×800: 13,2 a 14,7 s (4 medidas); a versão publicada, na mesma máquina e hora: 13,7 a 14,3 s. Pior espera da página
  durante a montagem: 85 a 95 ms (antes 40 a 92 ms). Cliques fora do 3D: 31 a 79 ms. `fechar()`: 4 ms.
- Montagem em 400×820: 10,7 a 12,2 s (6 medidas); publicada: 10,5 a 11,2 s (3 medidas). **Pior espera durante a montagem: instável**:
  244, 270, 313, 1126, 1988 e 3122 ms nas 6 medidas da versão nova; 252, 363 e 2264 ms nas 3 da publicada. Ou seja, o tranco
  ocasional de 1 a 3 s na montagem em tela de celular sem placa **já existia** e eu tinha relatado só o valor bom (249 ms).
- `tests/mocks-c/tresd-pc.js` (clique em "Croqui" aos 9,3 s, que cai no último segundo da montagem): 198, 228, 487, 491 e 644 ms com
  a versão nova; 48, 72 e 798 ms com a publicada (troquei o arquivo, medi e voltei). O mesmo clique medido pelo `pc-espera.js 9200`
  deu 71, 79 e 72 ms. É loteria de onde o clique cai: nessa hora o motor desenha quadros de calibração seguidos (170 a 480 ms cada sem
  placa, igual nas duas versões: `cenaMini` 397–484 ms na publicada e 372–464 ms na nova). Não achei causa na 2ª leva, mas também
  não consegui baixar.

## Resultado da passada no arquivo final
`coluna` 40, `pecas` 54 (400×820 e 1280×800), `apoio` 27 (os dois tamanhos), `mover` 30 (os dois), `foco` 35, `deco` 48 (400×820,
360×640 e 1280×800), `passeio` 57 (mock e real), `moveis` 13, `robustez` 12, `integra` sem erros (os dois tamanhos); dos roteiros da
coordenação que só leio: `tela-cheia.e2e.js` 13/13 e `decoracao.e2e.js` 7/7. Não rodei `tests/e2e.js` nem `novidades.e2e.js`.

## O que NÃO foi feito ou verificado na 2ª leva
- **As peças novas não iluminam o cômodo.** Luminária globo, lanterna, fita da estante e neon têm brilho próprio e clarão pintado
  (neon na parede, estante no fundo e na tábua de baixo); nenhuma é fonte de luz de verdade. De noite, com a luz do cômodo acesa, o
  clarão fica discreto. O espelho de parede continua sem refletir.
- **Texto do neon**: só "OI" e "LAR" prontos. A pessoa não digita um texto (precisaria de um campo na folha e de um alfabeto de tubos).
- **Cor**: troca só o material principal. No sofá, a base e os pés ficam como no modelo; nas camas a amostra muda a madeira (a colcha
  continua pelo "Modelo"); quadro, espelho, tapete, rack (portas), cadeira (assento) e poltrona de fibra não têm amostras. As
  miniaturas do catálogo não mostram a cor nem o modelo escolhidos.
- **Computador de mesa é uma peça só**: não dá para mover o mouse ou o teclado separados, nem trocar o monitor de lado.
- **Aparelho com versão antiga em cache**: um `tresd.js` anterior a esta leva ignora o campo `c` (certo), mas também **descarta
  peças que não conhece** (pufe, neon…) e, se a pessoa mexer na decoração nele, o deco salvo sai sem elas.
- **Checagem do GRAFICOS.md**: ficou de fora o que exigiria redesenhar peça antiga (estante: caixas de aresta viva) e os dois
  materiais antigos além do guia (`tela` e `louca`).
- **Dedo de verdade, vibração e placa de vídeo de verdade**: como antes, nada disso foi testado; capturas com qualidade forçada.
- **Loteria do clique no fim da montagem** (acima): medida e explicada, não resolvida.


---

# ETAPA 4, PARTE 1 — o 3D na planta oficial (base 3)

A 2ª leva da etapa 3 foi conferida e publicada pela coordenação (PR #13; cópia em `rev/tresd.etapa3b2.js`). Esta parte adapta o
`tresd.js` à base 3 (`js/dados.js` reescrito pelas plantas oficiais; paredes de 10 cm) e à regra da pessoa: **fotos e vídeo valem mais
que a planta** (a planta manda nas medidas das paredes; o formato das coisas vem das fotos).

## O que mudou no `tresd.js`
- **Escada** (`10-planta.js`, `30-casa.js`): usa `escadas[0].inteira` quando existe. A escada já não encosta na parede do fundo; o
  "cômodo da escada" (`esc.cm`) passou a ser o do lado aberto do 2º lance (a sala) e o código descobre, pela geometria, que cômodos
  passam **por baixo** dela (`esc.sob`): o banheiro (debaixo do leque e do começo do lance) e o lavabo.
  - Parede atrás do lance e do leque (y = 0,54), do degrau ao teto: é a "parede dos quadros" da foto; pinta-se como parede da sala.
    O lado do leque (x = 3,0) fecha onde a parede da sala acaba; o papel de parede segue por ele até o canto. No fim do lance, o vão
    debaixo dele fecha de frente para o hall (a quina branca da foto).
  - As paredes dos cômodos de baixo que ficam dentro da pegada da escada param no forro do lance; a parede sul da sala (y = 1,03), que
    na planta atravessa a escada, deixou de ser desenhada (ficava em pé no meio dos degraus) e de ser parede de pintar.
  - **Banheiro e lavabo**: debaixo do lance ganham o forro inclinado do próprio lance e, por cima dele, a parede até o teto; debaixo do
    leque (de 0,4 a 0,95 m de altura) fica fechado do chão ao teto. A pessoa só entra debaixo do lance onde há 1,80 m de altura
    (`ESCADA.alturaLivre`); o resto barra. Nada da escada aparece dentro deles e nada deles aparece na escada.
  - As barreiras de luz dos cômodos de baixo não valem dentro da pegada da escada (senão metade dos degraus ficava sem a luz da sala).
  - **Hall**: o forro rebaixado com o spot continua nascendo da geometria; agora cobre o recanto da entrada e a faixa em frente a ele
    (x de -0,52 a 0,45; y de -0,25 a 1,42), a 2,20 m.
- **2º andar**: o vão é o retângulo do lance + leque; guarda-corpo como nas fotos (`ESCADA.guardaSup`: montantes com sapata preta,
  corrimão branco largo e chato, duas barras intermediárias); **forro rebaixado** por cima do vão e do corredor de 79 cm
  (`ESCADA.forroSup`: `queda` 0,20 m, `alem` 0 = até a borda norte do vão, 4 spots redondos a 0,38 m da testeira). Os 4 spots são
  desenhados; a luz é uma fonte só, no meio (o limite é de 24 fontes e a casa usa 22).
- **Vão sem folha** (`vao: true`): só o requadro e a soleira; passa-se por ele; o papel de parede encosta nele sem guarnição.
- **Balanço**: onde o 2º andar passa do 1º (cerca de 0,9 m a oeste e sobre o corredor do prédio a sul), a fachada de cima desce até
  cobrir a borda da laje e a laje ganha o lado de baixo.
- **Parede de madeira da sala de cima**: quando o painel do croqui ocupa a parede toda, a TV fica por cima do rack, com uma peça
  preta alta ao lado e três arandelas pequenas no alto (fotos); o rack ficou baixo e comprido, com um friso claro.
- **Ponta da varanda**: a base 3 dá 1,86 m para a ponta fechada (era 1,20); continua parede cheia com as arandelas, como nas fotos
  (o limite para "ponta curta" passou de 1,70 para 2,00 m).

## Arrumação padrão ("Móveis originais")
- **Sala do 1º andar** (fotos antigas): papel na parede leste; painel de TV na parede oeste do trecho estreito; sofá de 2 lugares na
  parede da varanda e o de 3 de frente para a TV, encostado no papel; tapete entre eles; o **aparador do café** no lugar do `m_console`
  do croqui (debaixo da escada; o croqui não desenha mais um console à parte); mesinha vermelha logo depois do vão da circulação;
  lanterna no canto por cima do leque; pendente de globo.
  - A sala oficial tem 2,34 m de largura nesse trecho (eram 3,00). O sofá de 3 fica a 1,00 m do painel (a regra aceitava 1,20; passou a
    0,95) e desce um pouco para deixar 45 cm até o sofá de 2 (regra nova `passagem`), senão a porta da varanda ficava fechada.
- **Sala do 2º andar** (três fotos novas): sofá grande (2,15 m, modelo retrátil) de **camurça caramelo** na parede norte (cor nova
  `caramelo`, a 7ª amostra de tecido), tapete felpudo claro em frente à porta de correr, **lâmpada no fio** no lugar do plafon, espelho
  de moldura branca no fundo do corredor (reflete de verdade, como os dos banheiros).
- **Cozinha**: geladeira logo depois da porta; máquina de lavar ao lado do tanque. **Quartos**: só o que já havia (persiana, pendente
  e espelho no Quarto Letícia); a decoração deles é a parte 2.
- Itens de fábrica agora guardam modelo e cor próprios (`m0`, `c0`): "Móveis originais" devolve o sofá caramelo.

## Onde a base 3 contradiz uma foto (para a coordenação decidir)
1. **Foto `f6cc9195` (escada vista da sala)**: a parede do papel aparece inteira ao lado do 1º degrau, com a mesinha vermelha encostada
   nela a meio metro do degrau. A base 3 põe ali o **vão da circulação** (y de 1,79 a 2,85, colado ao 1º degrau). Segui a base (sem o
   vão não se chega aos quartos) e a mesinha foi para depois dele (y de 2,92 a 3,47).
2. **Parede inclinada**: o chanfro da suíte e a parede inclinada do banho da suíte têm 1° de diferença em `dados.js`; as duas faces de
   fora se encontram com um degrau de 5 a 10 mm na fachada. Não é fresta; `coluna.test.js` passou a aceitar ponta de face que encosta
   noutra face a menos de 12 mm.
3. **Largura da sala do 1º andar**: 2,34 m no trecho da TV. Nas fotos antigas os dois sofás e o painel cabem com folga; aqui cabem
   justos (1,00 m entre o sofá e o painel).

## Testes atualizados para a base 3 (o que mudou e por quê)
A cópia de teste `tests/mocks-e/dados-mock.js` passou a ser a base 3 (a base 2 ficou em `saida/dados-mock.base2.js`). Nenhuma
verificação foi afrouxada sem motivo; onde a expectativa mudou, o motivo é a geometria nova:
- `passeio.test.js` (mock e real): todos os percursos reescritos (recanto da entrada, vão da circulação, portas, escada em y de 2,02
  a 0,54, deck e terraço com as bordas novas). **Verificações novas**: passa pelo vão sem folha; entra no lavabo; `esc.sob` (a
  escada é da sala e passa por cima do banheiro e do lavabo; no lavabo só o trecho com menos de 1,80 m é fechado); não se entra
  debaixo do trecho baixo do lance nem debaixo do leque pelo banheiro; guarda-corpo do vão pelos dois lados; o corredor de 79 cm dá
  passagem e leva ao corredor dos quartos. De 57 passou a 65 conferências. Esticar: o lado 3 da sala agora é a parede da varanda (2,22 m).
- `moveis.test.js`: lista padrão (sofá de 3 e tapete na sala de cima, aparador do café); a coluna do Quarto Letícia fica em x = 3,88;
  o aperto da sala é 1,80 m no lado 3.
- `mover.test.js`: o chão livre da sala fica entre o aparador e o painel de TV; o sofá de 2 lugares é levado para lá antes de ser
  arrastado (na parede da varanda ele não tem para onde ir); câmera mais inclinada no computador.
- `apoio.test.js`: bancada em x de -2,70 a -2,10; fim da parede do papel no pilar (y = 6,31); TV de parede na parede oeste; o deco
  `v: 1` de teste usa uma parede que existe (recanto da entrada).
- `deco.test.js` e `foco.test.js`: o toque na "parede do fundo da escada" vai para y = 0,54; ela agora é um plano só (antes eram a
  parede do fundo e o trecho por cima do lance, duas faces no mesmo grupo), por isso `faces >= 1` e comprimento 2,54 m.
- `pecas.test.js`: 7 amostras de tecido (entrou caramelo); a mesa de jantar do teste da jiboia vai para a suíte (não cabe mais na sala).
- `coluna.test.js`: ver "parede inclinada" acima (ponta que encosta noutra face a menos de 12 mm não é ponta solta).
- `capturas5.js` e `capturas6.js` (etapa 3) usam coordenadas da base 2 e ficaram só como registro. As desta parte: `capturas7.js`.

## Capturas (`saida/e7-cel-*-400.png` e `saida/e7-pc-*-1280.png`)
`01-sala-para-a-escada`, `02-recanto-da-entrada`, `02b-porta-do-lavabo`, `03a-lavabo-para-a-escada`, `03b-banheiro-para-a-escada`,
`04a-circulacao-para-o-norte`, `04b-circulacao-para-o-sul`, `05-no-meio-do-2o-lance`, `06-chegada-ao-2o-andar`,
`07-do-sofa-para-o-vao`, `08-da-escada-para-o-sofa`, `09-corredor-do-2o-andar`, `10-terraco-deck-piscina`, `11a-fachada-oeste` (o balanço do 2º andar), `11b-fachada-nordeste`, `11c-fachada-sudoeste`,
`12a-cozinha`, `12b-area-de-servico`, `13a` a `13d` (um por quarto).

### O que ainda está diferente das fotos
- **Sala de cima × `dee4370f` / `0e1f03f7`**: o sofá da foto é maior e tem chaise (o nosso é o retrátil de 3 lugares, 2,15 m); a
  madeira da parede é de réguas largas e mais clara; o ar-condicionado da foto é um split comprido (o nosso é o aparelho de janela
  bege da etapa 1; o split entra na parte 2); falta o quadro de luz cinza ao lado do espelho.
- **`f7ee6deb`**: o rebaixo, os 4 spots, o guarda-corpo em U e o corredor estão lá; na foto o rebaixo parece um pouco mais raso
  (por isso `queda` e `alem` são parâmetros).
- **Escada do 1º andar × `6783a060`**: a parede atrás do lance é branca (na foto está pintada de preto, com os quadros); pinta-se
  pelo modo Pintar. Os quadros "AMIGOS / FAMÍLIA" não foram feitos.
- **Banheiro e lavabo**: não há foto; a parte debaixo da escada é suposição (forro inclinado e caixa fechada debaixo do leque).

## O que NÃO foi feito ou verificado
- **Decoração dos quartos, split, acabamento "ultra realista"**: parte 2.
- **Luz debaixo da escada no lavabo**: a barreira de luz é em planta; o nicho debaixo do lance recebe a luz da sala, não a do lavabo.
- **Fachada sul e oeste**: dão para dentro do prédio (corredor); vistas de fora mostram a porta de entrada numa parede amarela, como antes.
- **Minimapa**: desenha os cômodos e a escada do croqui (`caixas`), sem o trecho que passa por cima dos banheiros.
- **Aparelho de verdade, dedo, placa de vídeo**: como antes, nada disso foi testado; capturas com qualidade forçada.

## Resultado dos testes no arquivo final (`js/tresd.js` com 487.291 bytes, 5.382 linhas)
`coluna` 40 (os 10 casos, nenhum pulado), `passeio` 65 (mock) e 65 (real), `moveis` 13, `robustez` 12, `foco` 35, `deco` 48 em
360×640, 400×820 e 1280×800, `mover` 30 nos dois tamanhos, `apoio` 27 nos dois, `pecas` 54 nos dois, `integra` sem erros nos dois;
dos roteiros da coordenação que só leio: `tela-cheia.e2e.js` 13/13 e `mocks-c/tresd-pc.js` (clique em "Croqui" em 60 ms, sem erros).
Não rodei `decoracao.e2e.js` nem `entrada.e2e.js` (usam coordenadas da base 2; a coordenação ajusta), nem `e2e.js`/`novidades.e2e.js`.
`bash final.sh` refaz tudo; `bash mock.sh` refaz a cópia de teste da planta quando o `js/dados.js` mudar (mudou uma vez durante
este trabalho: a porta de correr do Quarto Letícia e dois rótulos).

## Números (sem placa de vídeo; três medidas de cada)
- Montagem em 1280×800: 17,4 / 18,2 / 18,2 s; pior espera da página: 111 / 86 / 120 ms. Em 400×820: 14,1 / 14,8 / 14,8 s; pior
  espera: 119 / 158 / 441 ms. Cliques fora do 3D: 29 a 98 ms. `fechar()`: 1 ms.
- A montagem ficou uns 4 s mais longa que a medida da etapa 3 (13 a 14 s e 11 a 12 s). Medi as duas versões na mesma hora (com as
  capturas rodando ao lado): `tresd` publicado + base 2 = 22,6 e 21,6 s; `tresd` novo + base 3 = 21,6 e 22,6 s. Ou seja, a
  diferença é da máquina de hoje, não da base 3 nem do código novo.
- Fontes de luz: 22 de 24.

---

# ETAPA 4, PARTE 2 — os três quartos decorados, split e acabamento

Pedido: decorar o Quarto Vovô e Vovó, o Quarto Pai e Mãe e o Quarto Letícia pelas imagens de referência (conjunto de peças,
materiais e clima; as imagens são mais largas que os cômodos de verdade), split nos três quartos e na sala de cima, o que ficou da
parte 1 (sofá com chaise, parede da TV em réguas claras, quadro de luz, parede preta da escada com molduras) e acabamento melhor
dentro do orçamento do celular. Tudo entra como peça do catálogo (move, gira, troca de cor, duplica, remove) e a arrumação é a de
"Móveis originais". Os dados mudaram antes de eu começar (vão da circulação com 65 cm; parede inclinada a 45°): a passada da
coordenação com o `tresd.js` da parte 1 deu tudo certo, então não houve conserto por causa disso; a mesinha vermelha continua 7 cm
ao norte do vão, sem fechar a passagem (captura `e8-*-08-sala-mesinha-e-vao-da-circulacao`).

## Arrumação de fábrica, cômodo por cômodo (tabela `MOBILIA`, em `src/33-mobilia.js`)
- **Quarto Vovô e Vovó (`suite`)**: `cama_ponte` modelo 1 (torres de ripas, ponte com dois aéreos, nichos com enfeites, roupa de
  cama off-white, fronhas cinza-claras, manta de tricô) na parede leste, entre a porta do banho e o chanfro, com 2,30 × 2,00 m
  (sobram 72 cm entre o pé da cama e a parede da TV); na parede oeste, de frente para a cama, `painel_ripado` de 1,80 m e
  `tv_parede` por cima; na parede sul, duas `prateleira_fotos` e o `espelho_corpo`; na parede inclinada, uma `prateleira_fotos` e o
  `split` (a unidade de fora fica na varanda, do outro lado dessa parede); plafon de LED no teto.
  **Não entrou: o guarda-roupa de correr.** O quarto tem 2,72 m de largura; com a cama (2,00 m) sobram 72 cm, e um guarda-roupa de
  58 cm na parede oeste fecharia o caminho da porta até a porta de correr. No canto noroeste (único trecho da parede oeste que não
  fica de frente para a cama) ele ficaria a 14 cm do canto da cama; na parede sul deixaria 26 cm para chegar ao banheiro. Só
  caberia com uma cama de 1,90 m de largura (colchão de 1,18 m) e um guarda-roupa de 1,20 m na parede sul, o que foge da referência;
  não fiz. Os três modelos de correr estão no catálogo.
- **Quarto Pai e Mãe (`quarto_sup`)**: `roupeiro_abrir5` sob medida (5 portas de 32 cm no vão de 1,68 m entre o pilar e a porta;
  no catálogo a peça continua nascendo com 2,15 m) na parede sul; `cama_ponte` modelo 2 (uma porta alta de cada lado, peseira bege) na parede oeste,
  com 2,20 × 1,95 m, para não ficar na frente da metade que abre da porta de correr; `tijolinho` por cima do guarda-roupa
  (1,68 × 0,26 m) e dobrando o canto na parede oeste até a cama (0,70 × 2,50 m), com duas `prateleira_fotos` modelo "Folhagem";
  parede leste com `painel_ripado` de 2,40 m (do fim da folha da porta até o canto), `tv_parede` de frente para a cama,
  `espelho_corpo` entre a TV e a porta e duas `prateleira_fotos` do lado da porta de correr; `split` na parede norte, ao lado da
  porta de correr (unidade de fora no terraço); plafon de LED.
- **Quarto Letícia (`quarto2`)**: `cama_solteiro` modelo "Azul-marinho" de lado na parede sul, cabeceira para o lado da porta de
  correr, com a `pelucia` branca em cima; quatro `poster` (silhueta, estrela, raio, cidade) em dois por dois por cima da cama;
  `tapete` azul-marinho ao lado; na parede oeste, `escrivaninha` branca com o `pc_mesa` claro de luz azul em cima, `cadeira_gamer`
  branca e duas `prateleira_led`; na parede norte, depois da folha da porta, `comoda` branca com `tv_parede` de tela azul e
  `luminaria_estrela`; `split` na parede sul (parede sem varanda atrás: sem unidade de fora); pendente azul-marinho como luz do
  quarto; persiana da parte 1.
  **Não entraram: o guarda-roupa de espelho e a estante.** O quarto tem 3,11 × 2,62 m: a parede sul fica toda com a cama, a oeste
  com a mesa e a porta, a norte com a folha da porta e a cômoda (sobra 1,07 m, que é a passagem da metade que abre da porta de
  correr) e a leste é janela e porta de correr. Pela ordem de prioridade do roteiro, ficam de fora; estão no catálogo. Saiu também
  o espelho de chão encostado da parte 1 (o lugar dele é a cabeceira da cama).
- **Sala de cima (`sala_sup`)**: `sofa_chaise` caramelo (2,15 × 1,62 m) na parede norte; `split` na parede norte no lugar do ar de
  janela (o de janela só é desenhado onde a tabela não põe split); parede da TV em carvalho claro de réguas largas deitadas, com
  as juntas desencontradas; forro rebaixado com 15 cm (era 20); quadro de luz cinza ao lado do espelho do corredor.
- **Escada**: a parede de trás do lance e a do lado do leque nascem pretas (`padrao: 'preto'` na unidade de pintura; continuam
  pintáveis e, tirando a cor, voltam ao preto); três conjuntos de seis molduras brancas com as palavras "AMIGOS", "FAMILIA",
  "AMIGOS" em letra de traço; nas molduras, flores e figuras sem rosto.

Se uma parede mudar (coluna nova, parede mais curta), cada peça só entra se couber; a escrivaninha tem uma segunda parede para
tentar (`ou:` na tabela) e as prateleiras de LED seguem a parede em que ela ficou (`paredeDe`).

## Peças novas (19; `src/37-quartos.js`)
Quarto: `cama_ponte` (2 modelos), `roupeiro_correr2`, `roupeiro_correr3`, `roupeiro_espelho`, `roupeiro_abrir4`, `roupeiro_abrir5`,
`comoda`. Sala: `sofa_chaise`. Enfeites: `pelucia`, `luminaria_estrela`, `plafon_led` (teto), `pendente` (teto; 3 cores pelo
"Modelo"). Parede: `split`, `painel_ripado`, `tijolinho`, `prateleira_fotos` (3 modelos), `prateleira_led`, `poster` (5 desenhos),
`espelho_corpo`. Modelos novos em peças antigas: cama "Azul-marinho", escrivaninha "Branca", computador "Claro com luz azul", TV de
parede "Tela azul". Cores novas: tecido branco e azul-marinho (9 tecidos), tapete bege/azul-marinho/cinza, fita de LED
azul/rosa/amarela, e a paleta "marcenaria" (carvalho mel de fábrica, clara, média, escura) para cama-ponte, guarda-roupas, ripado,
prateleira e espelho; cômoda e guarda-roupa de espelho em laca branca ou preta.
- **Tijolinho: escolhi peça de parede, não acabamento do "Pintar".** O relevo é de verdade (um bloco por tijolo, com a face um
  pouco mais para fora ou para dentro), a peça tem largura e altura próprias (`w`, `h` no deco) e outras peças de parede ficam por
  cima dela (as prateleirinhas). Como acabamento de pintura cobriria a parede inteira e não dobraria o canto só até a cama.
- Peça de parede por cima de revestimento (ripado, tijolinho) é desenhada a espessura dele para fora (o espelho do Quarto Pai e
  Mãe fica por cima do ripado).
- Peças de teto (`teto: true`): nascem no teto, um passo à frente; arrastam e giram como as de chão; não caem.
- **Duplicar** agora existe para toda peça: de parede (outra igual ao lado, na mesma parede e altura), de teto, e em cima de tampo
  (outra ao lado, no mesmo tampo; sem espaço, no chão perto).

## Luz
- Plafon redondo de LED nos dois quartos de casal (mesma fonte de luz de antes, peça nova).
- Quarto Letícia: o pendente azul-marinho passou a ser a luz do cômodo, com 16% da força de um plafon; a fita de LED é uma fonte de
  luz azul de verdade (a 23ª de 24), acesa só de noite e só enquanto houver `prateleira_led` no quarto; a cor acompanha a da fita
  (azul, rosa, amarela). Junto da fita, a parede tem também o clarão pintado. Medido no teste: de noite a parede oeste fica com
  mais azul que vermelho (149, 152, 179); tirando as duas prateleiras, volta à cor da lâmpada (134, 118, 99).
- TV de tela azul, computador e luminária de estrela são luz pintada (não iluminam o cômodo).

## Acabamento
- Carvalho mel envernizado (`madMel`, com verniz mais forte) na marcenaria dos quartos; carvalho claro de réguas (`madCarvalho`) na
  parede da TV de cima.
- Laca brilhante que reflete o ambiente (`lacaBrilho`) nas folhas dos guarda-roupas de correr.
- Roupa de cama: `tecBranco` mais claro e com brilho de pano (vale para todas as camas, antigas e novas); fronhas `tecGelo`;
  manta de tricô com relevo de verdade (gomos em espinha); colcha azul-marinho matelassê; tapete felpudo azul.
- Sombra de contato: mancha escura e macia no piso debaixo de todo móvel de chão (`sombraChao`, fora do passe de oclusão).
- Ripado: fundo branco aparecendo nas frestas e régua de arremate em cima.

## Erros meus achados no caminho
- Peça de parede guardada sumia quando a planta mudava ou no Desfazer: ao refazer a lista, cada peça era comparada com a própria
  cópia da lista antiga e "não cabia". Vinha da etapa 3 (o teste aceitava "ou some"); corrigido: a lista é montada aos poucos.
- `w`/`d` de peça de parede fina (menos de 10 cm) não eram lidos de volta do deco; corrigido (mínimo de 1,5 cm para peça de parede).
- "Móveis originais" não devolvia ao lugar uma peça de fábrica que tinha sido movida antes de qualquer outra mudança; corrigido
  (cada item de fábrica guarda a posição de origem).
- `atualizar(estado)` com a mesma decoração apagava a pilha do Desfazer sempre que havia peça de parede ou em cima de tampo: o
  que o app devolvia era comparado letra por letra com o que tinha sido avisado, e os campos saíam em outra ordem (e com `v: 1` em
  vez de `v: 2`). Vinha da etapa 3 e só apareceu agora porque a arrumação de fábrica passou a ter peças de parede. Corrigido:
  `entradaDe` escreve os campos na ordem de `lerDecoE`, que agora devolve `v: 2` quando há peça de parede ou de apoio.

## Deco: o que mudou no formato (continua `v: 1` ou `v: 2`; o `v: 1` salvo continua sendo lido)
- Campo novo e opcional `h` (altura própria), só para peça com `altoLivre` (o tijolinho). Leitor antigo ignora.
- `w`/`d` passam a ser guardados também para peça de parede fina.
- Cores novas de peça (`c`): `branco`, `marinho` (tecido); `bege`, `marinho`, `cinza` (tapete); `azul`, `rosa`, `amarelo` (fita de
  LED); `mel`, `clara`, `media`, `escura` (marcenaria). Cor que não é da paleta da peça continua sendo ignorada em silêncio.
- A arrumação de fábrica dos quartos, quando a pessoa mexe em qualquer móvel, vira lista explícita como antes: 52 itens,
  5.396 bytes no teste (limite `MAX_DECO` do modelo respeitado; o teste confere).

## Testes
Novo: `tests/mocks-e/quartos.test.js` (400×820 e 1280×800), 60 conferências: catálogo (19 peças novas, miniaturas, nomes e código
sem os termos da lista de marcas, estúdios e personagens que fica no próprio teste); arrumação de fábrica de cada quarto e da
sala de cima; parede preta da escada (nasce preta, pinta, volta ao preto); `depurar.conferir()` (nenhuma peça de parede fora da
parede, passando do teto ou em cima de porta/janela, nenhuma no ar, nenhum móvel alto na frente de janela baixa) e
`depurar.cabem()`; caminhadas de verdade da porta ao pé da cama e, pela metade que abre da porta de correr, até a varanda ou o
terraço (e da porta do Quarto Vovô e Vovó ao banheiro); luz azul de noite medida na imagem, com e sem as prateleiras de LED; cada
peça nova posta, pega, movida, girada (as de parede não giram: seguem a parede), com cor e modelo trocados, duplicada e removida;
guardar e reabrir igual; "Móveis originais".

Testes antigos mudados (cada mudança tem o motivo escrito no próprio teste):
- `apoio.test.js`: peça de parede agora TEM o botão Duplicar; "a TV não entra em cima do vão" passa a contar as TVs (os quartos
  já nascem com TV de parede).
- `pecas.test.js`: 9 amostras de tecido (eram 7); o neon "é rosa" e o sofá "volta à cor" comparam com a contagem de antes (a cena
  de fábrica já tem fita azul e enfeites de tecido azul); a mesa de jantar é posta no quarto depois de tirar a cama.
- `moveis.test.js`: lista esperada com as peças novas (sai `espelho_apoiado@quarto2` e `sofa3@sala_sup`); "um em cima do outro"
  não vale para peça de parede nem de apoio; as duas caminhadas até a coluna nova do Quarto Letícia são feitas sem móveis.
- `passeio.test.js`: `sofa_chaise@sala_sup` no lugar de `sofa3@sala_sup`.
- `deco.test.js`: peça de parede com menos de 6 cm é conferida pelo meio dela.
`final.sh` roda tudo, mede o arquivo de agora e o da parte 1 intercalados (`saida/ab/tresd.parte1.js`) e tira as capturas e8.

## Capturas (`saida/e8-<cel|pc|deitado>-<cena>-<dia|noite>-<largura>.png`; roteiro `capturas8.js`)
Três vistas por quarto, nos pontos de vista das referências (da porta de correr, a parede da TV vista da cama, da porta), mais
a sala de cima, a escada com a parede preta, o corredor com o espelho e o quadro de luz, o terraço com as unidades de fora dos
splits e a sala com a mesinha ao lado do vão. De dia e de noite, em 400×820 e 1280×800; as três vistas "da porta de correr"
também com o celular deitado (820×400).

Nas vistas de câmera solta (`01b`, `02b`, `03c`) de noite a imagem sai clara demais e a TV ganha um halo: a câmera solta usa
exposição fixa; andando pelo quarto (as outras vistas) a exposição se ajusta sozinha. É defeito da captura, não do passeio.

### Quarto por quarto: o que está diferente da referência, e por quê
- **Vovô e Vovó** (`7242f556`, `d1b3a3e3`, `9ba681e5`). Igual: cama embutida com cabeceira de madeira, nichos com enfeites, dois
  aéreos off-white de puxador de madeira, laterais ripadas, roupa de cama off-white, fronhas cinza, manta de tricô; TV de frente
  para a cama com ripado de meia altura; prateleiras com porta-retratos e jiboia; espelho de moldura de madeira; plafon redondo.
  Diferente: **sem o guarda-roupa de correr** (não cabe; ver acima), que na referência ocupa metade da parede da TV; o quarto de
  verdade é mais estreito que o da imagem (72 cm entre a cama e a TV, contra uns 2 m na imagem); as portas ficam onde a planta
  manda (porta do quarto no canto sudoeste, banho no canto sudeste), não onde a imagem as pôs; o split fica na parede inclinada
  (a imagem não mostra nenhum); as torres laterais têm 42 cm e as ripas ficam por cima da porta branca; os porta-retratos têm
  figuras sem rosto.
- **Pai e Mãe** (`26b61a33`). Igual: guarda-roupa off-white de moldura e puxadores de madeira na parede do fundo, tijolinho branco
  por cima dele e dobrando o canto com duas prateleirinhas de folhagem, cama com ponte e porta alta de cada lado, roupa de cama
  branca com peseira bege, parede da TV com ripado na metade de baixo, duas prateleiras com porta-retratos e jiboia, espelho de
  moldura clara, split, guarda-roupa de 5 portas. Diferente: as 5 folhas são mais estreitas (32 cm, no vão de 1,68 m entre o pilar
  e a porta); o tijolinho ao lado do guarda-roupa é só
  a faixa de 70 cm do canto (não há parede sobrando ao lado dele); o espelho fica entre a TV e a porta, por cima do ripado, e as
  prateleiras do lado da porta de correr (na imagem é o contrário, mas ali a folha da porta aberta cobre a parede); a cama tem
  1,95 m de profundidade para não ficar na frente da metade que abre da porta de correr.
- **Letícia** (`fd45a535`). Igual: branco e azul-marinho, pendente azul-marinho, escrivaninha branca na parede do fundo com
  computador claro de luz azul e cadeira gamer branca, duas prateleiras flutuantes com fita de LED azul e livros/plantas, cama de
  colcha azul-marinho com manta azul-clara e pelúcia branca, pôsteres azuis, tapete felpudo azul-marinho, cômoda branca com TV de
  tela azul e luminária de estrela; de noite o quarto fica azulado. Diferente: **sem o guarda-roupa de espelho e sem a estante**
  (não cabem); nada de logotipo, personagem ou boneco: os pôsteres são silhueta, estrela, raio e cidade, a tela da TV é um azul
  com faixas claras, a pelúcia é um bichinho branco sem ser de ninguém, e nas prateleiras só há livros, vasinhos e caixas; a
  cadeira fica de lado para a cama (o quarto tem 3,11 m; na imagem parece ter 5); a referência é mais roxa e mais escura que a
  minha noite (a lâmpada do pendente ainda dá um pouco de luz quente).
- **Sala de cima** (fotos `dee4370f`, `0e1f03f7`, `f7ee6deb`): sofá com chaise, parede de réguas claras, split no lugar do ar de
  janela (pedido do roteiro; a foto mostra o de janela), quadro de luz ao lado do espelho; o forro rebaixado ficou com 15 cm.

## Pôr peça em cômodo apertado (`porPeca`)
O roteiro `decoracao.e2e.js` da coordenação põe uma poltrona estando no meio da sala, olhando para o norte. Com o `tresd` da parte 1
isso "passava" porque a poltrona nascia do outro lado da parede, no Quarto Vovô e Vovó, que estava vazio; com o quarto mobiliado
passou a dizer "Não coube aqui", embora haja lugar na sala 90 cm à frente. Mudei a procura: primeiro só no cômodo em que a pessoa
está, incluindo distâncias menores que as de antes (até a peça quase encostar nos pés); só depois, como antes, onde couber por
perto. A poltrona agora nasce na sala, em (1,60; 5,53).

## O que NÃO foi feito ou verificado
- **Guarda-roupa de correr no Quarto Vovô e Vovó; guarda-roupa de espelho e estante no Quarto Letícia**: não cabem (contas acima);
  ficam no catálogo. A laca brilhante das folhas de correr, por isso, não aparece em nenhuma arrumação de fábrica.
- **Unidade de fora do split**: só é desenhada quando há varanda ou terraço logo atrás da parede (Vovô e Vovó, Pai e Mãe, sala de
  cima). O split do Quarto Letícia fica numa parede sem área atrás: sem unidade de fora.
- **Luz de verdade da fita de LED**: só a do Quarto Letícia (uma fonte; cabem 24 e agora há 23). Prateleira de LED posta em outro
  cômodo só tem o clarão pintado; se a pessoa mudar as prateleiras de parede dentro do quarto, a fonte azul fica onde nasceu; some
  quando não há mais prateleira de LED no quarto. TV de tela azul, computador, luminária de estrela, `plafon_led` e `pendente` do
  catálogo não iluminam o cômodo.
- **Revisão das peças antigas**: só a roupa de cama (todas as camas) e a sombra de contato (todo móvel de chão). Sofás antigos,
  mesas, estantes e louças ficaram como estavam.
- **Pelúcia, luminária de estrela, split, tijolinho, pôster, plafon e pendente** não têm "cor da peça" (pôster e pendente trocam
  pelo "Modelo").
- **Página montada `planta-editor.html`**: é de 29/11 (montagem da coordenação); o passo do `entrada.e2e.js` que a abre estourou os
  180 s. Não é o meu arquivo e não mexi.
- **Aparelho de verdade, dedo, placa de vídeo**: nada disso foi testado, como nas outras etapas; tudo em Chromium sem GPU, e as
  capturas com qualidade forçada.

## Resultado dos testes no arquivo final (`js/tresd.js` com 543.756 bytes, 5.822 linhas; `bash final.sh`)
`coluna` 40; `passeio` 65 (mock) e 65 (real); `moveis` 13; `robustez` 12; `foco` 35; `deco` 48 em 360×640, 400×820 e 1280×800;
`mover` 30 nos dois tamanhos; `apoio` 27 nos dois; `pecas` 54 nos dois; `quartos` 61 nos dois; `integra` sem erros nos dois.
Roteiros da coordenação (só rodei): `decoracao.e2e.js` 8/8, `tela-cheia.e2e.js` 13/13, `novidades.e2e.js` 9/9, `livres.e2e.js`
35/35, `e2e.js` 48/48, `mocks-c/tresd-pc.js` (clique em "Croqui" em 54 ms, sem erros), `entrada.e2e.js` 8 de 9 (o que falha é a
página montada de 29/11, acima).

## Números (sem placa de vídeo; parte 1 e parte 2 medidas intercaladas, três vezes cada)
- Montagem em 1280×800: antes 19,1 / 18,7 / 19,6 s; agora 19,8 / 20,0 / 19,5 s (média +3%). Pior espera da página: antes
  116 / 89 / 136 ms; agora 123 / 136 / 136 ms.
- Montagem em 400×820: antes 15,5 / 13,7 / 15,0 s; agora 15,4 / 16,7 / 15,3 s (média +7%). Pior espera: antes 40 / 446 / 124 ms;
  agora 150 / 129 / 151 ms.
- Custo de um quadro no nível mais baixo (a medida que mais oscila; juntando as duas rodadas de hoje, cinco medidas de cada):
  1280×800 mediana 297 → 331 ms (+11%); 400×820 mediana 248 → 264 ms (+7%).
- Cliques fora do 3D: 29 a 134 ms (antes 29 a 58 ms; o de 134 foi um só); depois de fechar, 37 a 42 ms.
- Cena inteira: 63.085 → 101.317 triângulos (+61%), 99 → 123 malhas, 76 → 77 texturas, 16 → 52 itens de fábrica, 22 → 23 fontes
  de luz. O que mais pesa: a manta de tricô (uns 7 mil triângulos), as almofadas e roupas de cama das três camas, os livros e
  enfeites das prateleiras e as molduras.

## Ajuste depois da entrega (pedido da coordenação; `js/tresd.js` com 544.704 bytes, 5.831 linhas)
- **Quarto Pai e Mãe: guarda-roupa de 5 portas.** A peça de fábrica passou de `roupeiro_abrir4` para `roupeiro_abrir5` com
  `larg: 1.68` (5 folhas de 32 cm; moldura de 4 cm de cada lado). Os puxadores já saíam como na referência `26b61a33`: um sozinho
  na 1ª folha (da esquerda de quem olha) e dois pares, nas folhas 2-3 e 4-5; cada par fica a 6 cm um do outro, sem encavalar. O
  tijolinho de cima continua alinhado com ele (a regra é "na frente do roupeiro"). No catálogo, `roupeiro_abrir5` continua com
  2,15 m e `roupeiro_abrir4` continua existindo.
- **Pendente: cúpula funda.** O cone raso virou uma cúpula de sino torneada (`geoCupula`, em `src/37-quartos.js`): boca de 38 cm,
  21 cm de fundo, gargalo de 5 cm, branca por dentro, com a lâmpada aparecendo 4 cm abaixo da boca. Vale para o pendente de
  fábrica do Quarto Letícia (a boca continua a 82 cm do teto; a fonte de luz não mudou de lugar nem de força) e para os três
  modelos da peça `pendente` do catálogo.
- Testes mudados: `quartos.test.js` (espera `roupeiro_abrir5` com 1,68 m e nenhum `roupeiro_abrir4` no quarto) e a lista de
  `moveis.test.js`.

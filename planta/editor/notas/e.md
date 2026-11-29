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

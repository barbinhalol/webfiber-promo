# Base 3 — a planta pelos desenhos oficiais (`js/dados.js`, `Planta.BASE.versao = 3`)

A pessoa mandou as duas **plantas oficiais** (1º andar e cobertura, feitas num programa de planta baixa, com cotas) e três
fotos da sala do 2º andar. A base 2 vinha de vídeos e de uma foto aérea; a base 3 troca tudo pelos números oficiais.

## De onde saiu cada número
- As duas imagens estão em escala: 1º andar a **96,9 px/m** (9,87 m ↔ 957 px; 7,38 m ↔ 714 px), cobertura a **93,0 px/m**
  (13,61 m ↔ 1268 px; 5,06 m ↔ 470 px). Medi a posição das paredes pretas nas imagens (faixas escuras por linha e por coluna)
  e conferi com as cotas impressas. As cotas em corrente (por fora) são **vãos livres**; várias cotas de dentro são de eixo a
  eixo (9 a 10 cm maiores). Diferença típica entre o que medi e o que está impresso: até 6 cm.
- **Paredes de 10 cm** (`T: 0.1`), como no desenho oficial. Os cômodos são os polígonos das faces de dentro, afastados 10 cm.
  Com isso os totais batem: 9,89 m de largura (oficial 9,87) e 7,38 m de fundo (oficial 7,38) no 1º andar.
- **Sistema de coordenadas**: o mesmo de antes (x = leste, y = norte, metros). A planta oficial é desenhada **girada 180°**
  (lá a varanda fica à esquerda e embaixo). Conversão: 1º andar `x = 3,0 − (X − 744,5)/96,9`, `y = −0,25 + (Y − 105,5)/96,9`;
  cobertura `x = 3,0 − (X − 796,5)/93`, `y = −0,25 + (Y − 125,5)/93`. Os dois andares estão amarrados na face leste da sala
  (x = 3,0) e na face de dentro da parede do fundo (y = −0,25).

## Regra dada pela pessoa: fotos e vídeo valem mais que a planta
Onde a planta oficial desenha uma coisa e as fotos ou o vídeo mostram outra, **vale o que é real**. A planta manda nas
MEDIDAS das paredes; o formato das coisas vem das fotos. Aplicado assim:
- **Piscina, deck e degraus**: como já estavam (vistos na foto aérea e no vídeo): deck de 3,1 × 2,6 m, piscina retangular
  de 2,45 × 1,85 m, três degraus de tábua do lado norte do deck. A planta oficial desenha outra piscina; não foi usada.
- **Banho da suíte**: vai até a fachada inclinada, com a janela do box nessa parede (vídeo). A planta oficial pinta esse
  canto de preto.
- **Terraço**: a borda leste e o chanfro acompanham o contorno do prédio de baixo (x = 8,85). A planta oficial da cobertura
  estica esse lado 1 m além da varanda, o que não fecha com o 1º andar.
- Cozinha, guarda-corpos, janelinha alta e ar-condicionado da sala de cima, escada: já vinham das fotos e continuam.

## O que mudou em relação à base 2
- **1º andar**: sala com 3,52 m de largura (era 4,10) e em L; **banheiro e lavabo lado a lado** numa faixa de 1,18 m junto da
  parede do fundo (o lavabo deixou de ser `interno`); **circulação** dos quartos virou cômodo próprio (`circulacao`, 0,68 ×
  1,82 m), ligada à sala por um **vão sem porta** de 0,65 m; quarto Letícia 3,11 × 2,62 m; suíte 2,72 × 3,98 m com o canto chanfrado
  de 1,13 m e o banho comprido (1,07 m de largura, fundo inclinado); cozinha 2,08 m de largura, área de serviço 1,33 m;
  quarto de serviço 1,83 × 3,02 m; a entrada fica na parede oeste, no canto do fundo (0,93 m).
- **Colunas** que tiram parede útil entraram nos polígonos: pilar no canto nordeste da sala (12 × 62 cm), pilar de canto e
  pilar de parede na cozinha, coluna no canto do quarto de serviço, pilar no canto do quarto de cima.
- **2º andar**: a sala é **uma peça só de 3,73 × 4,87 m**; o corredor de 79 cm atrás do vão da escada faz parte dela e leva,
  por um vão sem porta no canto sudoeste, ao `hall_sup` ("Corredor", 0,80 × 1,51 m), que dá no banheiro e no quarto. A
  **parede de madeira da TV é a oeste** (a que divide a sala do quarto); o sofá encosta na parede norte (janelinha alta e
  ar-condicionado); a porta de correr para o terraço é na parede leste, logo depois do vão da escada.
- **Terraço**: 7,75 m de fundo (oficial) e 5,75 m para leste da sala (contorno do prédio de baixo; a cota oficial de 6,87
  não fecha com o 1º andar), com o canto a 45°. Deck, piscina e degraus como nas fotos (ver a regra acima).

## Escada (a parte que mais exigiu suposição)
- O desenho é o mesmo das fotos e da base 2: **2 degraus + 4 em leque + 8 degraus**, subindo primeiro para o sul junto da
  parede dos quartos e depois para o oeste. A planta oficial do 1º andar confirma a contagem (7 linhas no 2º lance, 3 no leque).
- **Posição**: no 2º andar as cotas são 0,79 m (corredor atrás do vão) + 3,20 m (do vão até a parede norte), numa sala de
  4,87 m: sobra **0,88 m para o vão**. A borda do lance do lado da sala cai a 1,67 m da parede do fundo; no 1º andar a planta
  oficial desenha a borda da escada a 1,68 m. Os dois desenhos concordam.
- **Consequência**: no 1º andar o lance (y de 0,54 a 1,42) passa **por cima** de 40 cm do banheiro e do lavabo (a faixa deles
  vai até y = 0,93, parede até 1,03). Por isso a planta oficial só desenha 40 cm de escada. No croqui, `caixas` é a parte
  que aparece (y ≥ 1,03) e as linhas por cima dos banheiros são tracejadas; **`inteira`** (campo novo da escada do 1º andar)
  traz as três caixas completas, na mesma ordem: 1º lance, leque, 2º lance. O 3D deve usar `inteira` quando existir.
- No 2º andar o vão é o retângulo do leque + 2º lance (x 0,46..2,97; y 0,54..1,42). O 1º lance (2 degraus) fica debaixo da
  laje. O guarda-corpo (`corrimao`) contorna três lados; a saída é pelo lado oeste (x = 0,46), de frente para a parede da TV.
- Não confirmado por foto: a altura livre dentro do banheiro e do lavabo debaixo do lance, e o que há entre a parede dos
  banheiros (y = 1,03) e a parede branca debaixo da escada (y = 1,42).

## Campos novos nos dados (opcionais para quem lê)
- `aberturas[].vao === true` numa `porta`: passagem aberta, sem folha (`v_circulacao` no 1º andar, `p_sala_sup` no 2º).
- `escadas[].inteira`: ver acima.
- Medidas anotadas e decoração do 3D são **da base em que foram feitas**: ao salvar, cada medida leva `b` e a decoração leva
  `base` (a versão da base); ao abrir, o que for de outra base fica de fora. As observações continuam por cômodo.

## Correções depois da primeira passada (conferidas contra a planta e o vídeo)
- **Vão da sala para a circulação**: é de **0,65 m** (y de 2,20 a 2,85), logo depois do 1º degrau; entre o degrau e o vão
  sobra um toco de parede de 18 cm. Na primeira medição ele tinha saído com 1,06 m (y de 1,79 a 2,85): a etiqueta da cota
  "1.94 m" da planta oficial tapa um pedaço da parede e a leitura automática das faixas pretas parou ali. O vídeo do
  apartamento vazio mostra o mesmo: a parede da suíte acaba numa quina, vem a passagem e logo o montante do corrimão.
- **Parede inclinada**: o chanfro da suíte e o fundo do banho da suíte eram dois trechos com 1° de diferença; agora os dois
  estão na mesma reta a 45° (x + y = 11,95 na face de dentro), como a fachada. A parede de cima da suíte ficou com 1,92 m
  (a cota oficial impressa é 1,92) e o chanfro com 1,13 m. A janela do box e a borda da varanda acompanham.

## O que foi suposto (sem cota nem foto)
- Posição exata de portas e janelas dentro de cada parede: medida na imagem (± 5 cm).
- Louças dos banheiros e móveis fixos da cozinha: posição aproximada (a planta oficial mostra só símbolos).
- Guarda-corpos de vidro e muretas: mantidos nos mesmos trechos da base 2, ajustados ao novo contorno.
- Janelinha alta e ar-condicionado da sala do 2º andar: pelas fotos (a planta oficial não mostra).

## Cotas oficiais que NÃO fecham com o desenho (ficou o desenho)
- Quarto de cima, parede oeste: 2,96 m no desenho; a cota impressa diz 2,85.
- Parede inclinada da varanda: a cota impressa diz 3,25; no desenho a fachada inclinada tem 2,88 e a borda de fora 5,09.
- Terraço: a cota oficial diz 6,87 m para leste da sala; ficou 5,75 (ver a regra das fotos).

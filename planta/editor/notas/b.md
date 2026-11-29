# Notas do agente B (`js/desenho.js`)

## 1. O que o arquivo entrega

`Planta.desenho.criar(svg, opcoes)` devolve a `vista` do contrato: `definir`, `enquadrar`, `modo`, `selecionar`,
`selecionarLado`, `previa`, `on`, `zoom`, `destruir`. Eventos: `toque`, `segurar`, `medida`, `arrastar`.

Extras (fora do contrato, todos opcionais para quem chama):

| Extra | Para quê |
|---|---|
| `opcoes.margem` e `vista.margem(m)` | px reservados nas bordas para o que flutua por cima da planta; número ou `{ topo, dir, base, esq }` (padrão 12). O `enquadrar()` respeita. |
| `vista.off(evento, fn)` | tira um ouvinte. `vista.on()` devolve a própria `vista` (dá para encadear). |
| `vista.escala()` | px por metro agora. |
| `vista.centrar(x, y, pxPorMetro?)` | põe um ponto da planta no meio da tela (ex.: focar um cômodo escolhido numa lista). |
| `vista.paraMundo(clientX, clientY)` / `vista.paraTela(x, y)` | conversão tela ↔ metros (ex.: posicionar um balão). |
| `modo()` sem argumento | devolve o modo atual. |
| campos a mais nos eventos | `toque` leva também `x, y, clientX, clientY`; `arrastar` leva `cancelado: true` quando o sistema cancelou o gesto (aí `delta` é 0 e `fim` é true). |

## 2. O que assumi onde o contrato não dizia

Gestos
- **Segurar** vale para dedo, caneta **e mouse parado 500 ms** (além do duplo clique). Só arma em cima de um cômodo/área:
  fora deles o dedo parado continua sendo arraste normal. Tolerância 10 px (mouse: 5 px).
- **Duplo clique**: o 1º clique emite `toque`, o 2º é engolido e o `dblclick` emite `segurar`. Toque duplo com o dedo não
  vira `segurar` (só mouse/caneta).
- **`toque`**: quando um cômodo está dentro de outro (lavabo dentro da sala) ganha o de dentro (o de menor área).
  `i` = lado a menos de 0,25 m, como no contrato; **no modo `paredes` a folga é maior** (o maior entre 0,25 m e 22 px),
  um toque em cima da parede do cômodo já selecionado continua nele, e um toque no miolo de uma parede (fora de todo
  polígono) escolhe o lado mais próximo. Nos outros modos, toque fora de tudo = `{ regiaoId: null, i: null }`.
- **Segurar em cima de uma etiqueta** abre as observações do cômodo (toque curto na etiqueta = `medida`).
- **`arrastar`**: o arraste só começa depois de 6 px (mouse 3 px) e o `delta` conta a partir daí (começa em 0, sem pulo).
  Um toque na alça sem arrastar não emite nada. `fim: true` sai uma vez, ao soltar. Se o app não limpar a prévia depois
  do `fim`, a vista limpa sozinha. Durante o arraste a alça segue o dedo (e mostra `+12 cm`), mesmo que o modelo recuse.
- **Lado inclinado** selecionado: só o destaque, sem alça (o modelo não move lado inclinado).
- O `<svg>` perde o `viewBox` se tiver (a vista trabalha em px do elemento) e ganha `touch-action: none` etc. em linha;
  `destruir()` devolve tudo.

Etiquetas de medida
- Ficam **viradas ao longo do lado** (nas paredes verticais, lidas de baixo para cima), do lado de dentro, com tamanho
  fixo na tela (pílula de 20 px de altura, área de toque ≥ 40 × 28 px).
- Três estados, seguindo o `Planta.modelo.medida()` do A (quando ele existe; na prévia do arraste uso a mesma regra
  com o comprimento provisório):
  - **estimada**: `≈` + `formatar(comp)` (sem espaço), discreta;
  - **confirmada** (`medidas[chave].confirmada`): `formatar(valor)` **anotado** + ✓. Num lado inclinado é o valor
    anotado que aparece, mesmo que o desenho tenha outro comprimento (pedido do A);
  - **desatualizada** (`medidas[chave].desatualizada`): `≈` + comprimento do desenho, com contorno e um "!" na cor de
    aviso (`--pl-alerta`). Rede de segurança: lado reto "confirmado" cujo valor difere mais de 3 cm do desenho também
    aparece assim.
- Sobreposição: prioridade para o cômodo selecionado, depois confirmadas, desatualizadas e lados maiores; cada uma
  tenta deslizar ao longo do lado; some se o lado é menor que ela na tela ou se não há espaço, e reaparece ao
  aproximar. O nome do cômodo conta como obstáculo, mas onde há etiquetas ele primeiro tenta caber fora da faixa
  delas (junto às paredes de cima e de baixo).
- **No modo `paredes`** as etiquetas do cômodo selecionado aparecem também, só para leitura (não emitem `medida`), para
  a pessoa ver os comprimentos mudando enquanto arrasta. Há bolinhas no meio dos lados do cômodo selecionado.

Desenho
- **Nomes** em `--pl-fonte`, negrito 700, caixa alta com 0,04 em de espaçamento; área com 1 casa (`12,4 m²`) em
  `--pl-fonte-num`; selo = balãozinho com o número (até `99+`). **O nome sempre cabe dentro do polígono do cômodo**:
  a cada mudança de zoom (sem redesenhar o andar) a caixa do texto é testada contra as bordas do cômodo e de quem
  fica dentro dele, e o nome escolhe, nesta ordem: uma linha → duas linhas (ou uma palavra por linha) → fonte menor,
  até 9 px na tela → sem a linha da área → **sigla** (iniciais: `QS`, `BS`, `Q2`; palavra só: `LAV.`, `BAN.`) → só o
  selo das observações, se houver → escondido até aproximar. Fica no `centro()`; se ali não couber bem, vai para o
  "meio gordo" do cômodo (só quando isso rende um texto ≥ 8 % maior).
- **Rótulos soltos** acompanham o zoom mas nunca ficam menores que 8,5 px; somem até aproximar quando teriam de
  crescer demais, quando cruzariam uma parede (dentro de um cômodo valem as bordas dele; fora, todas, com a
  espessura da parede) ou quando cairiam em cima de um nome ou de outro rótulo (palavras antes de setas, negrito
  antes, maiores antes). `rot` positivo = horário na tela, como o `rotate()` do SVG.
- **Rótulos com `de:`** (repetem o nome de uma área: `VARANDA` × 2, `TERRAÇO` × 1) só aparecem a pelo menos 170 px do
  nome gerado e das outras repetições: no celular enquadrado fica um nome por área (mais uma repetição na ponta de
  uma varanda comprida); no PC aparecem todos.
- **`enquadrar()`** mostra a caixa da PLANTA (tudo que tem `pts`, mais a parede de fora) com a `margem` (12 px por
  padrão); a folha de papel passa 0,5 m da planta e pode sangrar para fora da tela.
- **Arco da porta** centrado na dobradiça (abertura de 90° correta). No croqui de referência o arco sai espelhado
  (sinal trocado por causa do y invertido); a folha e o vão estão no mesmo lugar.
- **Paredes**: além do traço 2T + piso por cima (igual aos scripts), calculo as faixas de parede de verdade (com a quina
  em ponta do traço) e **recorto os vãos** de portas e janelas, num caminho só; é ele que recebe o cheio escuro e a
  sombra. Conferido contra os PNG de `ref/` (seção 5). Abertura que não cai sobre nenhuma parede é desenhada por cima,
  como no croqui.
- **Escada**: degradê mais escuro embaixo e mais claro em cima. O sentido vem da seta: no 1º andar da lista a seta sobe,
  nos outros desce (croqui: "desce para o 1º andar"). Se um dia precisar, `escada.sentido: 'sobe' | 'desce'` força.
- **Lajotas do terraço** (alinhadas) começam no canto de baixo à esquerda da área (bate com o croqui v3); varanda a 45°
  e cômodos (origem em (0; 0,9)) como nos scripts.
- **Extensões do `dados.js`** (notas/d.md) entendidas, todas opcionais: `interno` (sem ele eu mesmo detecto cômodo dentro
  de outro), `estilo` das caixas (`branco`, `escuro`, `tracejado`, `papel`, `espelho`, `torneira`, `base`), boxe com 3+
  pontos. `tests/mocks-b/dados-mock.js` é a mesma planta SEM essas extensões, para provar que o contrato puro funciona.
- A planta fica sobre uma **folha de papel** (retângulo com sombra, grade técnica de 1 m e 5 m bem leve) e tem um
  **indicador de norte** pequeno no canto de cima à esquerda da planta. A folha esconde o quadriculado da mesa
  (`.palco`) só debaixo dela, então os dois não se misturam.
- Se `Planta.modelo` faltar ou uma função dele lançar erro, o desenho usa cálculos próprios equivalentes (lados, área,
  centro, contém, normal de fora, formatar, chave, regiões, contar observações).

## 3. Variáveis CSS

Todas as do contrato, sempre com valor reserva. **Novas e opcionais** (as que o `style.css` já define, usei exatamente
com o sentido que estão lá):

| Variável | Uso | Como entra | Reserva |
|---|---|---|---|
| `--pl-sombra` | sombra de paredes, móveis, guardas, etiquetas | cor **já com a transparência** (paredes a 100 % dela e uma 2ª cópia a 50 %; o resto a 40–90 %) | `rgba(20, 20, 28, .2)` |
| `--pl-pedra-piso` | 2º tom das lajes de pedra (varanda, terraço) | misturado ao `--pl-ext` laje a laje, até 45 % | `#e2d2a6` |
| `--pl-madeira-2` | 2º tom das réguas do deck, frestas e emendas | réguas: até 80 % sobre `--pl-madeira`; frestas: cheio | `#57432f` |
| `--pl-agua-2` | lado fundo do degradê da piscina | cheio | `#4aa6c8` |
| `--pl-piso-2` | variação de tom entre lajotas do porcelanato | até 15 % sobre `--pl-piso` | `--pl-grade` |
| `--pl-banho-2` | variação de tom do revestimento dos banheiros | até 18 % sobre `--pl-banho` | `--pl-grade` |
| `--pl-louca` | louças, folha de porta, peitoril de janela, degraus | cheio | `--pl-piso` |
| `--pl-brilho` | reflexos da água, friso claro da mureta e do rack | até 50 % | `#ffffff` |
| `--pl-folha` | a folha de papel sob a planta | cheio | `--pl-papel`, depois `#fbfaf7` |
| `--pl-fundo-grade` | grade técnica da folha (1 m e 5 m) | 9 % e 13 % | `--pl-apagado` |
| `--pl-alerta` | etiqueta de medida desatualizada (contorno e "!") | cheio; é a variável de aviso que a interface já tem | `#b26a00` |

As que não estiverem no `style.css` caem em variáveis que já existem nos dois temas (ou num valor fixo).
Para o C, se quiser afinar: `--pl-louca` branca no tema escuro deixa as louças "acesas"; do jeito que está elas ficam
só no contorno (combina com a cópia heliográfica). `--pl-tinta` clara no escuro faz o rack (`estilo: 'escuro'`) ficar claro.

## 4. Ganchos no SVG (estáveis; o `tests/e2e.js` do D já usa os três primeiros)

- etiqueta: `g.pl-etq[data-regiao][data-lado]` (+ `.pl-etq-ok` confirmada / `.pl-etq-est` estimada / `.pl-etq-desat`
  desatualizada; `.pl-etq-visto` = ✓; `.pl-etq-aviso` = "!"; escondida = `style.display: none`)
- alça: `g.pl-alca[data-regiao][data-lado]`; lado em destaque: `.pl-lado-sel`; plaquinha do arraste: `.pl-alca-delta`
- nome: `g.pl-nome[data-regiao]` (escondido = `style.display: none`); selo: `g.pl-selo[data-obs="n"]` dentro dele;
  área: `text.pl-area`; sigla: `g.pl-sigla`; rótulo que repete nome de área: `g[data-de="<id>"]`
- piso de cada região: `polygon[data-regiao]` com os mesmos pontos do estado (em metros, y invertido)
- seleção: `.pl-sel-contorno`; anel do segurar: `.pl-anel`; folha de papel: `rect.pl-folha`; norte: `.pl-norte`;
  paredes: `path.pl-parede`; folha de porta: `polygon.pl-porta-folha`
- camadas: `.pl-mundo` (o único transform de zoom/arraste) > `.pl-fundo`, `.pl-base`, `.pl-selecao`, `.pl-textos`,
  `.pl-etiquetas`, `.pl-alcas`; `.pl-sobre` fica em px de tela

## 5. Testes (tudo em `tests/mocks-b/`, abrindo `teste.html` por `file://`, sem servidor)

`teste.html?dados=mock|real&modelo=mock|real|nenhum&andar=a1|a2&modo=…&tema=escuro&css=real&demo=1&barra=0`
(`css=real` carrega as variáveis do `style.css` e as fontes do `index.html`; `modelo=nenhum` usa a geometria de reserva do desenho.)

| Comando | O que faz | Resultado em 29/11 |
|---|---|---|
| `node gestos.test.js mock` · `real` · `real nenhum` | toque, arraste, segurar (anel, 600 ms, tolerância, cancelamento), pinça por toque real (CDP), roda, duplo clique, menu de contexto, etiquetas (contagem, ≥ 40 × 28 px, tamanho fixo no zoom, sem sobreposição em 3 zooms, ≈/✓, toque → `medida`), nomes/área/selo, texto como texto (sem HTML), seleção, alça (≥ 44 px, `delta` a 0,01 m, `fim`, prévia), `zoom`, `enquadrar`, troca de andar, `destruir`; e que arraste só mexe no `transform` e zoom não cria nem remove elementos | 77/77 · 77/77 · 75/75 |
| `node robustez.test.js` | svg escondido ao criar, dados mínimos e estragados, duas vistas na página, chamadas fora de ordem, ouvinte que lança erro | 14/14 |
| `node nomes.test.js real css` · `mock` | em 400 × 820 e 1280 × 800, dois andares, 4 zooms, modos ver e medidas: nenhum nome cruza parede, nenhum texto sobre outro, nenhum nome abaixo de 9 px, repetição de nome de área só a ≥ 170 px, de perto todos os nomes inteiros; `enquadrar()` com 12 px de margem e a folha sangrando; fontes do nome e da área; etiqueta estimada / confirmada / desatualizada e valor anotado em lado inclinado; nome com selo e etiqueta confirmada no mesmo cômodo | 140/140 · 136/136 |
| `node comparar-ref.js real && python3 comparar-ref.py` | desenha a 100 px/m na posição dos PNG de `ref/` e compara as paredes pixel a pixel | a1: 99,3 % das minhas paredes estão no croqui e 97,7 % das dele nas minhas; a2 (v3): 98,8 % e 96,3 % (o que sobra são textos, folhas de porta e a escala do croqui; `saida/dif-a?.png`) |
| `node capturas.js mock|real claro|escuro [prefixo] [css]` | 400 × 820 (toque) e 1280 × 800, três modos, dois andares | 72 capturas em `saida/`, sem erro de página |
| `node detalhes.js real claro|escuro [modo] [css]` | capturas aproximadas (banheiros, entrada, cozinha, varanda, piscina, escada, terraço) | — |
| `node desempenho.js real` | tempo de quadro com a CPU 4× mais lenta | arraste 60 q/s; pinça 20–60 q/s; alça com prévia 15–30 q/s (medido com a máquina ocupada pelos outros agentes); `definir` ≈ 5–8 ms; ajuste de zoom ≈ 2–3 ms; ~950 elementos no a1 em modo medidas |
| `node e2e-integrado.js --sem-3d` | roda o `tests/e2e.js` do D na página de verdade, com as capturas em `saida/e2e/` (não escreve na pasta dele) | 37 passaram, 0 falharam, 0 avisos |

## 6. Limitações conhecidas

- Só testei no Chromium do Playwright (toque emulado). Em iPhone/Android de verdade não testei; usei apenas recursos
  comuns (Pointer Events, `touch-action`, `vector-effect`, `<pattern>`, variáveis CSS). Nenhum filtro SVG.
- A prévia do arraste da alça redesenha o andar inteiro a cada passo de 1 cm (no máximo uma vez por quadro). Num
  aparelho lento isso dá uns 20–30 quadros por segundo no 1º andar; o arraste da planta e a pinça não redesenham nada.
- Rótulos soltos do `dados.js` não desviam das etiquetas de medida (a etiqueta fica por cima).
- No celular enquadrado alguns cômodos pequenos aparecem em sigla (`BS` nos dois banheiros, `QS`, `BAN.`) ou só com o
  selo (lavabo), e o hall do 2º andar fica sem nome; os nomes inteiros voltam ao aproximar.
- A textura da parede de pedra acompanha a parede só quando ela é horizontal ou vertical.
- No celular enquadrado (≈ 29 px por metro) aparecem umas 10 das 49 etiquetas do 1º andar; as outras surgem ao aproximar.
- A sombra das paredes é uma cópia deslocada do desenho das paredes: não distingue altura (mureta, pilar e parede dão a
  mesma sombra curta).

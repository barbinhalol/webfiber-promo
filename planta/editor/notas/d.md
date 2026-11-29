# Notas do agente D (dados, build, e2e)

## 1. `js/dados.js` — de onde veio

- `a1` (1º andar) = `ref/planta_1andar.py`.
- `a2` (2º andar) = `ref/planta_2andar_v3.py` (versão 3; v1 e v2 foram descartados).
- Conferido por `node tests/mocks-d/verificar.js` (formato, ids, polígonos, aberturas sobre parede, JSON de `ref/` e
  comparação **primitiva por primitiva** com `ref/planta_1andar.svg` e `ref/planta_2andar_v3.svg`) e, no olho, por
  `node tests/mocks-d/png.js` (grava `tests/mocks-d/saida/a1-lado.png`, `a2-lado.png`, `a1-dif.png`, `a2-dif.png`).

Contagem:

| andar | comodos | areas | aberturas | guardas | escadas | moveis | rotulos |
|---|---|---|---|---|---|---|---|
| a1 | 8 | 1 | 17 (8 portas, 3 de correr, 6 janelas) | 4 | 1 | 15 | 22 |
| a2 | 4 | 1 | 6 (3 portas, 2 de correr, 1 janela) | 6 | 1 | 15 | 21 |

## 2. Convenções que o contrato deixava em aberto

- **Sentido dos polígonos**: todos horários (com y para cima), como o `rect()` dos scripts. Cantos de caixa sempre
  `[[x0,y0],[x1,y1]]` com `x0<x1` e `y0<y1`. No `boxe`, a diagonal desenhada vai de `pts[0]` a `pts[1]`.
- **Nomes** de cômodos/áreas em caixa normal (`Sala`, `Banho suíte`, `Quarto de cima`…), para ficarem bons nas folhas e
  listas. Se o desenho quiser como no croqui, basta `toUpperCase()`.
- **`rotulo.pts`** de cada região = a posição do nome nos scripts (meio da linha de base). Todos caem dentro do polígono.
- **`rotulos[]`**: `pts[0]` = meio da linha de base da 1ª linha (texto centralizado, como o `txt()` dos scripts);
  `tam` = px do croqui a 100 px/m (tam 12 = 0,12 m); `rot` em graus, positivo = horário na tela (−90 lê-se de baixo para
  cima); `'\n'` no texto = quebra de linha (1,2 × tam).
- **`vaso.ang`**: 0 = caixa acoplada para o norte; positivo = horário na tela (90 = caixa para o leste), como o
  `rotate()` do SVG nos scripts.
- **Aberturas que não são porta** (`correr`, `janela`): `dob: null, lado: null`.
- **Ids** únicos nos dois andares juntos (não só por andar). Prefixos: `p_` porta, `c_` correr, `j_` janela, `g_` guarda,
  `m_` móvel, `r_` rótulo.
- `dados.js` também carrega em Node: `require('./js/dados.js')` devolve `Planta.BASE` (o arquivo é embrulhado numa função
  que recebe `window` ou `globalThis`; a 1ª instrução é `window.Planta = window.Planta || {};`).

## 3. Extensões mínimas ao formato (tudo opcional para quem lê)

| O quê | Onde | Para quê | Se o leitor ignorar |
|---|---|---|---|
| `interno: true` | `comodos[]` (só o `lavabo`) | o lavabo fica DENTRO do polígono da sala; parede e piso dele são desenhados por último (`INTERNOS` no script). Vem por último na lista. | a parede do lavabo some debaixo do piso da sala |
| `pts` com 3 pontos | `moveis[]`, `tipo: 'boxe'` (`m_boxe_banho_suite`) | boxe triangular = polígono | — (precisa tratar `pts.length >= 3`) |
| `estilo` | `moveis[]`, só em `tipo: 'caixa'` | variação visual: `branco` (tanque), `escuro` (rack), `tracejado` (telhadinho: contorno tracejado, fora do apartamento), `papel` (faixa fina = linha roxa tracejada do papel de parede), `espelho` (faixa fina = espelho na parede), `torneira` (quadradinho de 10 cm = ponto azul) | vira caixa cinza comum, no lugar certo |
| `de: '<id da região>'` | `rotulos[]` | marca os rótulos que REPETEM o nome de uma área em outro trecho dela (`VARANDA` × 2 no a1, `TERRAÇO` × 1 no a2); o nome principal o desenho gera | aparecem como rótulo comum (igual ao croqui) |

Trocas em relação ao croqui (para caber nos tipos do contrato, sem inventar tipo novo):

- **Seta da ENTRADA** (linha com ponta, de x=−2,00 a −1,32 em y=0,22): virou o rótulo `r_seta_entrada` com o texto `→`.
- **Degraus do deck** (uma caixa com duas linhas): viraram três móveis `deck` empilhados (`m_degrau_deck_1..3`).
- **Papel de parede** e **espelho** (eram `linha(...)` finas): caixas finas com `estilo` (acima).
- **Torneira** (círculo de raio 5 cm): caixa de 10 × 10 cm com `estilo: 'torneira'`.
- **"papel de parede"** (texto roxo): `cor: 'apagado'` (não há roxo no contrato).
- **"piso de pedra · descoberto"** (a2): no croqui fica logo abaixo do nome TERRAÇO (y=5,64); desci uma linha (y=5,38)
  para não cair em cima da área em m² que o desenho escreve ali.
- **"parede alta"** (a2): no croqui o texto começa em x=−2,05 (alinhado à esquerda); como todo rótulo é centralizado, o
  ponto foi para o meio do texto (x=−1,78).
- Os textos dos móveis ("bancada", "armário", "tanque", "console", "PISCINA"…) estão em `rotulos[]`, na posição exata do
  croqui. Por isso **nenhum móvel usa `texto`** (evita texto em dobro).

Ficou de fora, como combinado: nomes dos cômodos, textos de medida, números vermelhos de dúvida, título, legenda e escala.
Entraram como rótulo, por não serem nome de cômodo do modelo: `HALL` e `circulação` (pedaços da sala), `ÁREA DE SERVIÇO`
(pedaço da cozinha), `ESCADA`, as vistas e as legendas dos guarda-corpos.

## 4. `build.py`

`python3 build.py` lê `index.html` e grava `planta-editor.html` (fragmento sem doctype/html/head/body):
`<title>`, `<meta name="claude:viewport-fit-sides" content="cover">`, `<link>` do Google Fonts, `<style>` com o CSS
local, o conteúdo do `<body>` e cada `<script src>` LOCAL embutido na mesma posição e ordem do `index.html`
(vale para qualquer quantidade: `js/tresd.js` entra sem mudar nada). Tags de CDN (`https://…`) ficam como estão; se
tiverem `defer`/`async`, o atributo sai, para rodarem em ordem antes dos embutidos que vêm depois.

- Aborta (código 1, sem gravar): JS local com `</script`; CSS com `</style`; arquivo local citado que não existe
  (`--faltando avisar` monta sem ele); folha de estilo externa que não seja `fonts.googleapis.com`; caminho que sai da pasta.
- Avisa (stderr) sem abortar: `alert/confirm/prompt`, `<!--` em JS, `100vh`, `url()` local no CSS, atributos de
  `<body>`/`<html>` (se perdem), título diferente do contrato, script do contrato fora do `index.html`, endereços externos
  citados no código, CDN fora da lista aceita ou sem versão exata.
- `--previa ARQ` grava também uma página completa (com doctype) para abrir no navegador.
- Teste: `python3 tests/mocks-d/testar_build.py` (43 conferências com páginas de mentira, inclusive rodando o resultado
  no Chromium para conferir a ordem de execução).

## 5. `tests/e2e.js`

`node tests/e2e.js` — sem `PORTA`, sobe o próprio servidor (`bash tests/servir.sh`) numa porta livre e o derruba no fim
(não depende do que estiver na 8765 nem atrapalha); com `PORTA=8765`, usa o servidor que já estiver lá.
Opções: `--alvo index|artifact|ambos`, `--so celular|pc`, `--sem-3d`, `--pagina /caminho.html`.
Três passadas: `index.html` no celular (400 × 820, dedo de verdade pelo protocolo do Chromium), `index.html` no PC
(1280 × 800, mouse) e `planta-editor.html` embrulhado numa página (passada curta; completa com `--alvo artifact`).
Capturas de tela de cada etapa em `tests/mocks-d/saida/e2e-*.png`. Código de saída 1 se algum passo falhar.

O que cada passada confere:

1. abre, título, dica da primeira visita aparece e some;
2. os dois andares desenham: cada cômodo/área no lugar (erro em px entre o polígono do SVG e a geometria), nomes escritos,
   o andar cabe na tela; sem rolagem horizontal a 400 e a 380 px;
3. toque num cômodo abre a folha (nome, área, lados, "Observações (0)");
4. toque numa etiqueta de medida (≥ 40 × 28 px no celular, com ≈) → diálogo com os padrões ligados e `inputmode="decimal"`
   → digita estimado + 10 cm → `Salvar medida` → valor confirmado no `localStorage`, lado com o novo comprimento, etiqueta sem ≈;
5. **sonda do clique fantasma** (celular): toca em cada etiqueta à vista e confere que o mesmo toque não mexeu em nada
   dentro do diálogo que ele abriu (nem o fechou);
6. dedo parado 600 ms (celular) / duplo clique (PC) abre as observações do cômodo certo; cria uma nota; nota na lista e salva;
7. arrastar o dedo move a planta e não abre folha; `Enquadrar` volta (PC: roda do mouse e botões + / −);
8. modo Paredes: toque num lado, `+5 cm`, `Desfazer`, `Refazer`, arraste da alça (anda de 1 em 1 cm, na direção certa);
   parede inclinada mostra o aviso em vez dos botões;
9. recarrega: geometria e anotações iguais, desenho bate com o salvo, medida continua confirmada, nota na lista geral,
   a dica não volta; o 2º andar acompanhou;
10. aba `Croqui 3D`: `<canvas>` dentro de `#vista3d`, sem evento de erro, imagem com mais de um tom; volta para `Croqui`;
11. nenhum `console.error`/exceção/HTTP ≥ 400; nenhum pedido a endereço externo.

### Ids de que o teste depende

São os do `index.html` do C; se algum mudar, o passo correspondente falha dizendo qual.

- Página: `#app`, `#planta` (o `<svg>`), `#carregando`, `#falha`, `#dica`, `#btn-dica-fechar`, `#aviso`, `#btn-aviso-fechar`
- Abas: `#aba-croqui`, `#aba-3d`, `#painel-croqui`, `#vista3d`; andares `#aba-a1`, `#aba-a2` (com `aria-selected`)
- Barra de baixo: `#modo-ver`, `#modo-medidas`, `#modo-paredes`, `#btn-desfazer`, `#btn-refazer`, `#btn-observacoes`,
  `#obs-total`, `#btn-enquadrar`, `#btn-zoom-mais`, `#btn-zoom-menos`
- Folha do cômodo: `#folha-comodo`, `#comodo-nome`, `#comodo-area`, `#comodo-lados`, `#btn-comodo-obs`, `#btn-comodo-fechar`
- Diálogo de medida: `#dialogo-medida` (um `<dialog>`; aberto = atributo `open`), `#medida-valor`, `#medida-erro`,
  `#medida-modo-empurrar`, `#medida-ambos`, `#medida-ponta`, `#medida-ponta-auto`, `#medida-opcoes`,
  `#btn-medida-salvar`, `#btn-medida-cancelar`
- Observações: `#folha-obs`, `#obs-titulo`, `#obs-nova-texto`, `#btn-obs-adicionar`, `#obs-lista`, `#btn-obs-fechar`;
  lista geral `#folha-lista`, `#lista-obs`, `#btn-lista-fechar`
- Paredes: `#folha-parede`, `#parede-controles`, `#parede-inclinada`, `#parede-erro`, `#btn-parede-mais5`, `#btn-parede-fechar`

Do desenho (B) o teste usa, quando existem: `[data-regiao][data-lado]` com classe contendo `etq` (etiqueta de medida),
`[data-regiao][data-lado]` com classe contendo `alca` (alça), `[data-obs]` dentro de `[data-regiao]` (selo). Sem eles,
cai para: etiqueta = `<text>` com o número mais perto do meio do lado; alça = meio do lado.
A posição de cada cômodo na tela é descoberta lendo os `<polygon>`/`<path>` de `#planta` (ajuste metros → pixels por
mínimos quadrados), sem depender de função do desenho.

Como o teste lê o que foi salvo: varre o `localStorage` atrás de um objeto com `andares` (geometria) e outro com
`medidas` + `obs` (anotações), em qualquer chave e até 4 níveis de profundidade.

Rede no teste: nada sai da máquina. Google Fonts recebe um CSS vazio; `three@0.147.0` da jsDelivr é atendido por
`tests/mocks-d/vendor/three.min.js` (r147, UMD); qualquer outro endereço externo é barrado e faz o teste falhar.

3D: o navegador sobe com `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`.
"Pronto" = evento `{tipo:'pronto'}` do `Planta.tresd` (o teste só grava o que chega aos ouvintes que o app registra em
`aoEvento`, sem registrar ouvinte próprio) ou, se nenhum evento aparecer, `<canvas>` presente e estável por 3 s; limite 20 s.

## 6. O que há em `tests/mocks-d/`

| Arquivo | Para quê |
|---|---|
| `verificar.js` | autoverificação de `js/dados.js` (seção 1) |
| `desenhar.js` | redesenha um andar como os scripts de `ref/` fazem (usado por `verificar.js` e `png.js`) |
| `png.js` | PNG dos dados, recorte do croqui, diferença pixel a pixel e lado a lado, em `saida/` |
| `testar_build.py`, `rodar_previa.js` | testes do `build.py` com páginas de mentira |
| `imitacoes/app.js`, `imitacoes/tresd.js` | imitações mínimas do app e do 3D (só para testar o e2e sem os de verdade) |
| `montar_site.sh` | monta `site/` com os arquivos de verdade + imitações do que faltar (`FORCAR="app tresd"` força as imitações); depois `node tests/e2e.js --pagina /tests/mocks-d/site/index.html` |
| `vendor/three.min.js` | three.js r147 (UMD), cópia local para o teste do 3D rodar sem rede |
| `saida/` | resultados: `base.json`, SVG/PNG de conferência, capturas do e2e, `previa-artifact.html` |

## 7. Achados ao rodar o e2e com os arquivos de verdade (29/11)

- **Clique fantasma no celular** (visto às 15:20, sumiu depois que o `app.js` ganhou a guarda `dedoNaPlanta`): o toque que
  abria o diálogo de medida também mandava um `click` para o que estivesse sob o dedo dentro do diálogo — desmarcava
  "Aplicar nos dois andares", trocava "Para que lado cresce" ou fechava o diálogo na hora (click no fundo). O passo
  "sonda em todas as etiquetas" cobre isso.
- **Duplo clique no PC abria as observações do cômodo errado** (visto às 15:20, corrigido no `app.js`): o 1º clique abria a
  folha e a planta deslizava ~209 px; o 2º caía em outro cômodo.
- **Aviso passageiro ("Desfeito."/"Refeito.") cobria a alça da parede** no celular logo depois de desfazer (15:25); nas
  últimas rodadas não cobriu mais. O teste fecha o aviso no ✕ e relata quando acontece.
- **Mover uma parede muda o comprimento dos lados vizinhos**, e a etiqueta de um lado já confirmado volta a mostrar `≈` com o
  novo comprimento. Por isso o teste mexe numa parede paralela ao lado medido.
- **3D**: até 15:40 o `js/tresd.js` só definia `Planta.tresd._interno` (sem `abrir`), então a aba mostra "O passeio 3D
  ainda não está disponível" e o passo do 3D falha com essa explicação. Com `tests/mocks-d/imitacoes/tresd.js`
  (`FORCAR=tresd bash tests/mocks-d/montar_site.sh`) o passo passa: evento `pronto`, `<canvas>` de 400 × 747 px.

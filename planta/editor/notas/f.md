# Notas do agente F — base 3: testes do modelo, parede livre (medida útil) e acabamento do croqui

Arquivos mexidos: `js/modelo.js`, `js/desenho.js`, `js/app.js`, `style.css`, `index.html`, `tests/modelo.test.js`,
`tests/anotada.test.js`, `tests/e2e.js`; novos: `tests/livres.test.js`, `tests/livres.e2e.js` (capturas em `tests/saida-f/`).
Não mexi em `js/dados.js`, `js/tresd.js`, `js/armazenamento.js`, `build.py`, `CONTRATO.md`.

## 1. Parede livre — `Planta.modelo.livres(estado, andarId, regiaoId, i)`

Devolve, para o lado `i` (de `pts[i]` a `pts[i+1]`), com distâncias em metros a partir de `pts[i]`:

```js
{ total,                                   // comprimento do lado no desenho
  livre, maior,                            // soma dos trechos livres e o maior deles
  trechos: [{ de, ate, tam }],             // o que sobra para encostar móvel, em ordem
  vaos:    [{ id, tipo, nome, de, ate, tam }],   // aberturas NESTA parede; tipo 'porta' | 'correr' | 'vao' | 'janela'
  folhas:  [{ id, nome, de, ate, tam }] }  // portas de outra parede cuja folha, aberta, encosta neste lado
```
`null` se o andar, o cômodo ou o lado não existem. Regras (constantes no começo do bloco, em `modelo.js`):

- **Abertura nesta parede**: corre junto com o lado (seno do ângulo ≤ 0,05), o eixo dela fica na espessura da parede (de 3 cm
  para dentro até `T` + 3 cm para fora da linha do lado) e a projeção cobre pelo menos 5 cm do lado. Porta, porta de
  correr e vão (`vao: true`) tiram parede; **janela entra em `vaos` mas não tira** (móvel baixo cabe debaixo).
- **Folha encostada**: porta com folha, numa parede vizinha, com a dobradiça (`pts[dob]`) no canto deste lado (até `T` + 2 cm
  além do canto), cuja folha aberta a 90° (direção dada por `lado`, mesma convenção do desenho) fica ao longo deste lado, a
  no máximo 15 cm dele (`CANTO_FOLHA`), do lado de dentro DESTE cômodo. Toma, a partir do canto, um trecho do tamanho da
  folha. É o "com a porta aberta perde 80 cm".
- Folha que, aberta, não fica junto de parede nenhuma (porta do quarto de serviço: abre para o meio do quarto) não entra em
  lado nenhum: não chuta.
- Trecho livre com menos de 5 cm não conta. Lado inclinado funciona igual.
- Tudo sai do **desenho**. Medida anotada (`so: true`) não entra na conta; quem mostra avisa ("Livre pelo desenho").
- **Não entram na conta**: escada e móveis fixos encostados na parede (bancada, armários, louças). Exemplo: a parede sul da
  sala (2,55 m) aparece inteira livre, mas é a parede da escada. Ficou assim porque o pedido fala de portas; se for para
  descontar a escada, o dado existe (`escadas[].caixas`).

## 2. Como aparece

- **Planta (`desenho.js`)**: com um cômodo escolhido, nos modos `ver` e `medidas` (nunca em `paredes` nem durante a prévia
  de arraste), cada lado em que algo tira parede ganha, por trecho livre, um grupo `.pl-livre` (`data-regiao`, `data-lado`,
  `data-de`, `data-tam`, `data-texto`) com: um fio verde ao longo da parede, por dentro (`.pl-livre-fio`), e a etiqueta
  `livre 1,82` (`.pl-livre-etq`), em letra de 8 px (as medidas têm 9). A etiqueta tem duas formas (uma linha; ou "livre" em
  cima do número, para trecho curto); entra depois de todas as medidas, na fileira delas ou na de trás, desliza ao longo do
  trecho e nunca fica em cima de medida, bolinha, nome de cômodo, texto solto ou outra etiqueta; se não couber, fica só o
  fio (a frase continua na folha). A camada `.pl-livres` tem `pointer-events: none`. Cor: `--pl-livre` (reserva `--pl-ok`).
  Lado inteiro livre não ganha nada (é a própria medida).
- **Folha do cômodo e diálogo de medida (`app.js`)**: `.lado-livre` em cada linha e `#medida-livre` no diálogo, por exemplo
  `Livre: 2,50 m · porta do banho suíte (0,67 m)`, `Livre: 2,31 m · a porta do quarto Letícia abre encostada aqui (0,80 m)`,
  `Livre: 0,92 m e 0,05 m · porta de correr (1,65 m) · janela (0,47 m)`, `Sem parede livre · porta da suíte (0,66 m)`.
  Lado só com janela: `Tem janela (0,50 m)`. Lado sem nada: sem linha. Com medida anotada diferente do desenho:
  `Livre pelo desenho: …`. O artigo ("do banho", "da cozinha") sai de uma lista curta de nomes femininos em `app.js`
  (`NOME_FEMININO`); nome novo de abertura no feminino precisa entrar nela.

## 3. Acabamento do croqui com a base 3 (`desenho.js`)

- **Vão sem porta**: um tracinho em cada ombreira (passa 5,5 cm das duas faces) e as duas faces da parede seguindo
  tracejadas por cima (a viga); grupo `.pl-vao` (`data-id`). Sem folha nem arco.
- **Nomes**: antes de cair na sigla o nome inteiro é tentado **em pé** (girado −90°, `data-giro="1"`) e também sem reservar
  a faixa das etiquetas. "CIR." virou "CIRCULAÇÃO" em pé; "COR." só aparece quando o corredor não comporta "CORREDOR" nem em
  pé. Ordem: deitado com faixa → em pé com faixa → deitado sem faixa → em pé sem faixa → sigla → só o selo.
- **Texto solto × medidas**: a etiqueta de medida agora desvia dos textos soltos ("ESCADA", "HALL", "bancada"): primeiro de
  todos, depois só dos de destaque (peso ≥ 600), e só então fica onde couber; o texto solto que ficar debaixo dela some.
  Antes "ESCADA" e "HALL" apareciam cortados pela medida de 2,55 e de 1,28.
- **Escada no 1º andar**: os degraus tracejados que passam por cima de outro cômodo (fora das `caixas`: banheiro e lavabo)
  ficaram bem mais leves (`.pl-escada-por-cima`), para não se confundirem com as louças.
- **Contorno do cômodo escolhido**: um terço da parede (era 5 cm fixos, metade de uma parede de 10 cm).
- Sobreposição de etiquetas: varri 540 situações (2 telas × 2 andares × nenhum/cada cômodo escolhido × 9 escalas de 28 a
  320 px/m) medindo pílulas de medida, bolinhas, etiquetas "livre" e nomes: nenhuma sobreposição. Lado pequeno demais vira
  bolinha, como antes; perto de um pilar ficam 3 bolinhas juntas (a área de toque de 30 px delas se cruza: aproximar resolve).

## 4. `app.js`: duplo clique no PC

Com o mouse, a aproximação do cômodo (`focarSelecao`) agora espera o tempo de um duplo clique (460 ms). Antes, o 1º clique
já movia a planta e o 2º caía em outro cômodo: dois cliques na sala abriam as observações do quarto de serviço (o
`tests/e2e.js` pegou isso na base 3, em que a sala deixou de encher a tela). No toque nada mudou.

## 5. `modelo.js`: três defeitos que a base 3 expôs (detalhe no relatório)

1. **Corte recuado em dente de pilar** (`esticar`, modo empurrar): no canto reentrante o corte recua `T` para levar a
   parede de trás; num lado de até `T` + 2 cm (dente de 11 cm com parede de 10) o recuo pegava também a ponta parada e a
   medida não mudava (`invalido/nao-atingiu`). Agora, se o recuo alcançaria a outra ponta, o corte fica na própria ponta.
2. **Porta de canto**: abertura numa parede perpendicular com a ponta a até 6 cm (`ENCOSTO`) da parede que anda agora
   acompanha essa parede (como os móveis encostados), em vez de ficar e ser empurrada. Na base 3 quase toda porta está a
   0–3 cm do canto: mover a parede 5 cm e voltar deixava a porta 3 cm fora do lugar. Porta longe do canto continua como
   era (fica; só é empurrada se a parede passaria por cima).
3. **Mesma parede no outro andar** (`so-parede`): passou a exigir sobreposição de MAIS da metade de `T` (era "metade ou
   mais"). Com `T` = 10 cm e passo de 5 cm a metade exata acontece: a parede oeste da sala de cima ia sozinha e, na volta,
   levava junto a face do pilar da cozinha.

## 6. O que pedi para o `js/dados.js` (não mexi)

Está no relatório final; resumo: `r_hall` uns 12 cm para a esquerda; texto de `r_escada_sobe` mais curto; conferir a
dobradiça de `p_quarto_servico` (aberta, a folha fica no meio do quarto).

## 7. Testes

- `node tests/livres.test.js` (Node): números conferidos à mão pelo `dados.js`, com a conta no comentário de cada caso.
- `node tests/livres.e2e.js [--so cel|pc|deitado]` (navegador, sem rede, sem 3D): suíte, quarto Letícia, quarto e sala de
  cima; capturas em `tests/saida-f/livres-<tela>-<n>-*.png`.
- `tests/modelo.test.js` e `tests/anotada.test.js`: índices de lado e números da planta antiga trocados pelos da base 3;
  o teste de `restaurar` com outra base agora cobra o comportamento novo (medidas e decoração de outra base ficam de fora,
  observações ficam); o teste da porta em parede perpendicular foi reescrito para as duas situações (longe do canto / de canto).
- `tests/e2e.js`: pontos de piso livre e lados candidatos da base 3; a sonda dos padrões do diálogo de medida passou a
  esperar "Só esta parede" em parede com menos de 60 cm (regra que o app já tinha; a base 3 tem pilares à vista).
- `planta-editor.html` na pasta é de 29/11 (base antiga): o passo "página montada" do `tests/entrada.e2e.js` só passa
  depois de `python3 build.py` (numa cópia da pasta, com o arquivo remontado, passou).

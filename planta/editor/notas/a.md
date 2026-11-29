# Notas do agente A (`js/modelo.js`, `tests/modelo.test.js`)

`Planta.modelo` tem a API do contrato, sem tirar nada. Aqui está o que decidi onde o contrato não dizia, o que
acrescentei e os limites que conheço. Testes: `node tests/modelo.test.js` (75 testes, ~4 s; inclui bateria nos dados
reais de `js/dados.js`). Conferência no olho: `node tests/mocks-a/ver.js` grava PNGs de antes/depois em
`tests/mocks-a/saida/`; `node tests/mocks-a/tabela.js so-parede|empurrar` lista o que cada lado mexe.

## 1. Extras (tudo opcional para quem usa)

| O quê | Para quê |
|---|---|
| `motivoTexto(codigo)` | frase em português para `'inclinado' \| 'muito-curto' \| 'invalido' \| 'nao-encontrado'` (e uma frase geral para código desconhecido) |
| resultado de recusa `{ ok:false, motivo, texto, detalhe?, delta:0 }` | `texto` já vem pronto para a tela e é mais específico que o código (ex.: "dois cômodos ficariam um por cima do outro"); `detalhe` = `curto \| virou \| cruzou \| sobreposto \| numero` |
| resultado de sucesso `{ ok:true, delta, ponta?, desconfirmadas:[chaves] }` | `ponta` = a que andou de fato; `desconfirmadas` = medidas que estavam confirmadas e esta operação desmentiu (ver 4) |
| `pontaAuto(estado, andarId, regiaoId, i)` → `'a'\|'b'` | para a tela dizer para que lado o "automático" cresce |
| `alternativas(estado, andarId, regiaoId, i, novoComp)` | experimenta em cópias os jeitos de aplicar a medida (modo × ponta × um/dois andares) e devolve do que menos desmente medidas confirmadas para o que mais desmente: `[{ modo, ponta, ambos, ok, delta, desconfirmadas, n }]`. Não altera o estado. **Vale a pena a tela usar** (ver 7) |
| `medida(estado, andarId, regiaoId, i)` → `{ comp, valor, confirmada, eixo, texto }` | o que mostrar num lado: a medida confirmada, ou `≈` + comprimento do desenho |
| `formatarArea(m2)` → `'12,4 m²'`, `lerChave('a1:sala:3')`, constantes `T`, `TOL`, `MIN_LADO`, `FOLGA_MEDIDA` | utilidades |
| `cadaPonto(andar, fn)` chama `fn(ponto, dono, info)` | `dono` = objeto que guarda aquele `pts` (como nas imitações de B e C); `info = { grupo, item, pts, k }`, `item` = o cômodo/abertura/escada… do andar |

O estado ganhou dois campos além do contrato: `estado.T` (cópia de `base.T`) e `estado.ancora` (cópia de `base.ancora`,
que **anda junto** quando um corte leva o canto dela; por isso vai também em `serializar().geometria.ancora`).
`medidas[chave]` pode ganhar `desatualizada: true` (ver 4).

## 2. `'empurrar'` — onde passa o corte

- `esticar`: o corte passa na ponta móvel; anda tudo com coordenada `>= corte − 0,02` (ou `<= corte + 0,02`).
  `ponta: 'auto'` = a ponta mais longe de `estado.ancora` (empate: `b`). `moverParede`: o corte passa na linha do lado e
  anda tudo que está do lado de fora dele.
- **Canto reentrante** (ex.: o lado de 1,10 m da sala que encosta na parede do quarto de serviço): a parede em que a ponta
  encosta fica *atrás* da ponta. Aí o corte passa pela outra face dessa parede (recua `T`), para a parede andar inteira e
  não engrossar. Consequência: o cômodo de trás é "atravessado" e estica.
- **O corte não rasga parede**: se a linha cair dentro da espessura de uma parede de um andar (duas faces que se olham, a
  até `T` uma da outra, uma de cada lado da linha), ela recua para a face de cá e a parede anda inteira. Acontece porque
  as paredes do 2º andar não estão exatamente em cima das do 1º (ex.: beirada do terraço em y = 7,25 e parede da fachada
  de baixo de 7,20 a 7,35).
- `ambos`: **padrão ligado** (só `ambos: false` deixa o outro andar parado). É o mesmo corte nos dois andares.
- Lados inclinados atravessados pelo corte mudam de ângulo (os pontos são mexidos um a um, como manda o contrato). A janela
  que mora numa parede inclinada (`j_boxe`) é reencaixada na parede depois, com o mesmo comprimento.

## 3. `'so-parede'` — o que é "aquela linha de parede"

- A linha = a face do cômodo e a outra face, até `T + 0,02` **para fora** do cômodo (não para os dois lados).
- "Paredes coladas": lados de outras regiões nessa linha que compartilham um trecho (mais de 2 cm) com o lado escolhido, e
  assim por diante. Na prática anda **a parede reta inteira**: mexer na parede norte da sala leva junto a do quarto de
  serviço e a da suíte, que são a mesma fachada (e a borda da varanda do outro lado). Só andam cantos de lados inteiros,
  então nenhum lado reto entorta.
- Outro andar (`ambos`): andam as paredes cuja espessura se sobrepõe à da parede movida em metade de `T` ou mais **e**
  que ficam, em mais da metade do comprimento, em cima do trecho movido; depois vale a regra das coladas naquele andar.
- `esticar` em `'so-parede'` = mover a parede perpendicular que fica na ponta móvel. Se a ponta encosta num lado inclinado
  (não há parede reta para andar): com `ponta: 'auto'` o modelo usa a outra ponta, se ela tiver; com ponta escolhida, anda
  só o canto (e o canto correspondente da outra face da parede), e o lado inclinado muda de ângulo.
- Parede dupla (30 cm entre sala e banho social): só anda a face do cômodo escolhido, até as duas ficarem a `T`; daí em
  diante andam juntas.

## 4. Medidas confirmadas

- `esticar` grava `{ valor, confirmada: true }` com o comprimento que ficou (pedir a medida que o lado já tem só confirma).
- Se uma operação posterior muda um lado reto confirmado em mais de **2 cm** (`FOLGA_MEDIDA`; trena nunca fecha exato,
  e paredes opostas de um cômodo reto saem com 1 cm de diferença), a medida vira `{ valor: <o que a pessoa mediu>,
  confirmada: false, desatualizada: true }` e a chave sai em `resultado.desconfirmadas`. O valor medido nunca é apagado.
  Dentro da folga a medida segue confirmada com o valor digitado (o desenho pode estar até 2 cm diferente).
- Lado inclinado: `definirMedida` só anota, e a anotação nunca é desmentida por edições.
- `restaurar` aplica a mesma regra: medida confirmada de lado reto que não bate com o desenho (por exemplo, porque a
  geometria salva não serve mais) volta para não confirmada, com `desatualizada: true`.

## 5. Validação (reversão total)

Depois de mexer, confere todas as regiões dos andares tocados; se falhar, cada ponto volta ao valor exato de antes
(os testes comparam o JSON do estado inteiro). Recusa quando:
- algum lado fica menor que 0,30 m **e** ficou menor do que era (lado que já nasceu curto não trava nada) → `'muito-curto'`;
- um lado vira ao contrário, a área troca de sinal ou zera, o contorno passa a se cruzar → `'invalido'`;
- dois **cômodos** que não se sobrepunham passam a se sobrepor → `'invalido'`. Área externa não entra nessa conta: um
  cômodo pode avançar sobre a varanda (ela é o que sobra em volta), e o lavabo já nasce dentro da sala.
- medida fora de 0–60 m, não numérica → `'invalido'`; andar/cômodo/lado inexistente → `'nao-encontrado'`.

## 6. O que não muda de tamanho

Aberturas, móveis (menos `boxe` e `deck`, que esticam) e escadas são corpos rígidos:
- do lado de lá do corte: andam; do lado de cá: ficam; atravessados: decide o meio do corpo;
- móvel ou escada **encostado** (até 6 cm) numa parede que anda acompanha a parede (a escada continua colada na parede
  leste e na do fundo; os armários continuam a 5 cm da parede deles);
- o que ficaria atravessado por uma parede que avança é **empurrado** só o necessário (porta numa parede perpendicular,
  pia a 15 cm da parede…);
- a escada é decidida olhando os dois andares juntos, para continuar coincidindo;
- `boxe`/`deck` de dois cantos nunca viram do avesso nem ficam com menos de 10 cm: aí andam inteiros.

Por causa do "encostado acompanha", ida e volta de uma parede (+5 cm, −5 cm) devolve paredes, portas, janelas, guardas e
escadas exatamente, mas pode deixar um móvel ou uma legenda alguns centímetros fora do lugar. O Desfazer volta exato.

## 7. Limites que conheço (e o que ajuda)

- **Medidas que brigam.** No padrão (empurrar, automático, dois andares) cada medida corta a planta inteira, nos dois
  andares. Simulei alguém digitando a medida verdadeira de todos os 68 lados retos: quando o erro do croqui é do tipo
  "este cômodo é maior/menor" no 1º andar, fecha numa passada, sem desmentir nada. Quando o 2º andar não acompanha o 1º,
  ou o erro é numa parede interna, o padrão sozinho fica num vai e vem (uma medida desmente a outra). Escolhendo sempre
  `alternativas(...)[0]`, dois dos três casos difíceis fecham numa passada e o terceiro quase. **Sugestão para a tela:**
  antes de salvar, chamar `alternativas`; se o jeito escolhido tem `n > 0` e existe outro com `n === 0`, oferecer
  ("Assim muda a medida X que você confirmou. Quer que só esta parede ande?").
- **Lavabo** (`interno: true`): em `'empurrar'` o corte atravessa a casa inteira (a sala estica). Para cômodo interno o
  natural é `'so-parede'`; a tela poderia abrir o diálogo já nesse modo quando `regiao.interno`.
- **Etiqueta de lado inclinado**: o contrato manda o desenho escrever `formatar(comp)`. Num lado inclinado com medida
  anotada o certo é escrever `medidas[chave].valor` (o desenho não muda). `Planta.modelo.medida(...)` devolve isso pronto.
- **Paredes inclinadas** não têm medida editável e mudam de ângulo quando um corte as atravessa; a varanda pode ficar com
  largura levemente diferente ao longo do chanfro.
- A tolerância de 2 cm do corte faz duas linhas de parede que cheguem a menos de 2 cm uma da outra andarem juntas dali em
  diante (inclusive de andares diferentes).

## 8. Histórico

`Historico(limite)` guarda cópias. Desfazer/refazer devolvem a **planta** (andares, medidas, âncora) guardada com as
**observações do estado atual**: um "Desfazer" de parede nunca apaga um texto escrito depois. Cópias iguais ao que já está
na tela (guardadas antes de uma operação recusada) são puladas, para não gastar um toque à toa. `podeDesfazer()` pode
dizer `true` e `desfazer()` devolver `null` nesse caso raro.

## 9. `restaurar`

Só aceita a geometria salva se `versaoBase === base.versao` e ela tiver os mesmos andares e as mesmas regiões, com o mesmo
número de cantos, da base; senão abre a base. As observações entram sempre (mesmo de cômodo que não existe mais; nota sem
`id` ganha um; nota antiga em texto puro vira nota). Coordenadas são arredondadas a 0,001.

## 10. `ler`

Além do contrato (`'3,4'`, `'3.40'`, `'3,40 m'`, `'340'`, `'340 cm'`): `'3m40'`, `'3400 mm'`, `'3,4 metros'`, `',85'`,
`'≈ 3,40 m'`. Número sem unidade maior que 20 = centímetros (`'21'` → 0,21 m; `'20'` → 20 m). Lixo, zero e negativo → `null`.

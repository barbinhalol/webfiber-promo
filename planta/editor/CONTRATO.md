# Editor de planta — contrato entre os módulos

Página única (vai virar um Artifact privado no claude.ai) onde o dono do apartamento, quase sempre no CELULAR,
abre o croqui dos dois andares e:
1. toca numa medida e digita o valor real (a planta se ajusta);
2. aumenta ou diminui uma parede arrastando ou com botões de ±1 cm / ±5 cm;
3. segura o dedo num cômodo (celular) ou dá dois cliques (PC) e escreve observações daquele espaço;
4. tudo fica salvo e eu (Claude) consigo ler depois.

Interface em português do Brasil, texto simples, sem jargão. Sem frameworks: JavaScript puro, SVG, um arquivo CSS.
Nada de `alert/confirm/prompt` (não funcionam no Artifact). Nada de rede externa, exceto Google Fonts no CSS.
A planta é de uma casa real: não envie estes dados a nenhum serviço externo e não escreva nada dentro de
`/home/user/webfiber-promo` (repositório público).

## Arquivos e donos (cada agente só escreve nos SEUS arquivos)

| Arquivo | Dono | Conteúdo |
|---|---|---|
| `js/dados.js` | D | `Planta.BASE`: os dois andares convertidos dos croquis em `ref/` |
| `build.py`, `tests/e2e.js`, `tests/servir.sh` | D | junta tudo num arquivo só; teste de ponta a ponta |
| `js/modelo.js`, `tests/modelo.test.js` | A | lógica pura (sem DOM): lados, esticar, mover parede, observações, desfazer |
| `js/desenho.js` | B | desenho em SVG, zoom, gestos, etiquetas de medida, alças |
| `index.html`, `style.css`, `js/app.js`, `js/armazenamento.js` | C | casca da página, painéis, diálogos, salvamento |

Ordem de carga no `index.html`: `dados.js`, `modelo.js`, `desenho.js`, `armazenamento.js`, `app.js` (scripts comuns, sem módulos ES).
Todos começam com `window.Planta = window.Planta || {};`. Se precisar de algo fora do contrato, NÃO edite arquivo de outro
agente: escreva em `notas/<sua-letra>.md` o que assumiu e siga em frente. Para testar isolado, crie imitações (mocks) em
`tests/mocks-<sua-letra>/`.

## Coordenadas

Metros, `x` cresce para o leste (direita na tela), `y` cresce para o norte (para CIMA na tela: o desenho inverte o y).
Os dois andares usam o mesmo sistema (a escada coincide). Parede: espessura `T = 0.15`, desenhada por FORA do polígono
interno de cada cômodo (traço de largura `2T` centrado na borda do polígono, com o piso pintado por cima), exatamente
como fazem os scripts de `ref/` (leia `ref/planta_1andar.py`; os PNG em `ref/` são o resultado esperado).

REGRA DE OURO: toda coordenada mora num array `pts` (`[[x,y], ...]`). Assim uma função só percorre a planta inteira.

## Dados: `Planta.BASE` (D)

```js
Planta.BASE = {
  versao: 1, T: 0.15, ancora: [-1.1, -0.25],        // âncora: canto da entrada/escada; a planta cresce para longe dela
  andares: [ Andar /* id 'a1', nome '1º andar' */, Andar /* id 'a2', nome '2º andar' */ ]
};
Andar = {
  id, nome,
  comodos:   [{ id, nome, piso: 40|30|0, pts, rotulo: {pts:[[x,y]]} }],     // polígono interno, sem repetir o 1º ponto. piso 0 = banheiro (liso)
  areas:     [{ id, nome, tipo: 'varanda'|'terraco', pts, rotulo: {pts:[[x,y]]} }],   // áreas externas (também recebem observações)
  aberturas: [{ id, tipo: 'porta'|'correr'|'janela', pts: [[x0,y0],[x1,y1]], dob: 'a'|'b', lado: 1|-1, nome }],
  guardas:   [{ id, tipo: 'mureta'|'vidro'|'pedra'|'parede', pts }],        // polilinhas de guarda-corpo/muro
  escadas:   [{ id, caixas: [{pts:[[x0,y0],[x1,y1]]}], linhas: [{pts:[[x0,y0],[x1,y1]], trac: bool}], seta: {pts}, corrimao: {pts}|null }],
  moveis:    [{ id, tipo: 'caixa'|'vaso'|'pia'|'boxe'|'deck'|'piscina'|'painel'|'pilar', pts, ang?, texto? }],  // caixa/pia/boxe/deck/piscina/painel/pilar: pts = [[x0,y0],[x1,y1]] (cantos); vaso: pts = [[x,y]] + ang (graus, 0 = caixa acoplada para o norte)
  rotulos:   [{ id, pts: [[x,y]], texto, tam, peso, rot, cor: 'tinta'|'apagado'|'azul'|'ocre'|'pedra' }]        // textos soltos (ex.: "ENTRADA", "vista: avenida")
};
```
`id` de cômodo/área: minúsculas sem acento (`sala`, `suite`, `quarto2`, `cozinha`, `varanda`, `sala_sup`, `terraco`...).
Portas: `pts[0]` = ponta "a", `pts[1]` = ponta "b" no eixo da parede; `dob` = ponta da dobradiça; `lado` = para que lado a folha abre
(mesma convenção de `ref/planta_1andar.py`: parede horizontal → folha vai para `y + lado*L`; vertical → `x + lado*L`).
Os NOMES dos cômodos e as medidas dos lados NÃO entram em `rotulos`: o desenho gera.

## Estado (o que é editado e salvo)

```js
estado = {
  versaoBase: 1,
  andares: [ ...cópia profunda de BASE.andares, já com as edições... ],
  medidas: { 'a1:sala:3': { valor: 3.42, confirmada: true } },     // chave = andarId:regiaoId:índiceDoLado
  obs:     { 'a1:quarto2': [ { id: 'n1700000000000', texto: '...', criada: ISO, editada: ISO|null } ] }
};
```
"Região" = cômodo ou área. Lado `i` = de `pts[i]` até `pts[(i+1) % n]`.

## `Planta.modelo` (A) — lógica pura, funciona em Node (`module.exports = Planta.modelo` quando houver `module`)

```js
novoEstado(base)                    -> estado (cópia profunda, medidas {} e obs {})
clonar(estado)                      -> cópia profunda
andar(estado, andarId)              -> Andar
regiao(andar, regiaoId)             -> cômodo ou área (ou null)
regioes(andar)                      -> [...comodos, ...areas]
lados(regiao)                       -> [{ i, a:[x,y], b:[x,y], comp, eixo: 'x'|'y'|null, fixo }]
                                       // eixo = eixo ao longo do qual o lado corre ('x' = parede horizontal); null = inclinado
                                       // fixo = a coordenada constante do lado (y se eixo 'x'; x se eixo 'y')
area(regiao)                        -> m² (número positivo)
centro(regiao)                      -> [x,y] ponto DENTRO do polígono, bom para o nome (usa regiao.rotulo.pts[0] se existir e estiver dentro)
contem(regiao, x, y)                -> bool
caixa(andar)                        -> { x0, y0, x1, y1 } de tudo que tem pts
cadaPonto(andar, fn)                -> chama fn(ponto, dono) para TODO ponto de todo pts (mutável)
chave(andarId, regiaoId, i)         -> 'a1:sala:3'
normalFora(regiao, i)               -> [nx, ny] unitário apontando para fora do polígono

esticar(estado, andarId, regiaoId, i, novoComp, opts) -> { ok, motivo?, delta }
   // muda o comprimento do lado i (só lados com eixo 'x' ou 'y'; inclinado -> {ok:false, motivo:'inclinado'})
   // opts = { modo: 'empurrar'|'so-parede' (padrão 'empurrar'), ponta: 'auto'|'a'|'b' (qual ponta se move; 'auto' = a mais longe da âncora),
   //          ambos: true (aplica o mesmo deslocamento no outro andar, que fica em cima) }
   // 'empurrar': tudo que está do lado de lá da ponta móvel (>= corte - 0.02, ou <= corte + 0.02 se cresce para o negativo) desloca junto;
   //             os outros cômodos mantêm o tamanho, só os atravessados pelo corte esticam.
   // 'so-parede': só os pontos sobre aquela linha de parede se movem (tolerância T + 0.02, para levar as duas faces da parede),
   //             limitados à extensão do lado e das paredes coladas nele; aberturas dessa parede vão junto.
moverParede(estado, andarId, regiaoId, i, delta, opts) -> { ok, motivo?, delta }
   // desloca o lado i ao longo da sua normal de fora (delta > 0 = cômodo cresce). Mesmos modos e opts.ambos. Lado inclinado -> motivo 'inclinado'.
   // Recusa (ok:false, estado intacto) se algum lado de qualquer região ficar menor que 0.30 m ou um polígono se inverter.
definirMedida(estado, chave, { valor, confirmada })   // só anota; esticar() já chama isto com confirmada:true
obsAdicionar(estado, andarId, regiaoId, texto) -> nota ; obsEditar(estado, andarId, regiaoId, notaId, texto) ; obsRemover(estado, andarId, regiaoId, notaId)
obsListar(estado, andarId?, regiaoId?) -> [{ andarId, regiaoId, nomeRegiao, nota }] (mais recentes primeiro)
obsContar(estado, andarId, regiaoId) -> n
Historico(limite = 60) -> { guardar(estado), desfazer(estadoAtual) -> estado|null, refazer(estadoAtual) -> estado|null, podeDesfazer(), podeRefazer() }
serializar(estado) -> { geometria: { versaoBase, andares }, anotacoes: { medidas, obs } }   // dois objetos JSON simples
restaurar(base, geometria|null, anotacoes|null) -> estado   // nunca perde observações; se geometria.versaoBase != base.versao usa a base e mantém anotações
formatar(m) -> '3,40 m' ; ler(texto) -> metros | null   // aceita '3,4', '3.40', '3,40 m', '340' e '340 cm' (número > 20 sem unidade = centímetros)
```
Depois de `esticar/moverParede`, as chaves em `medidas` continuam valendo (os índices dos lados não mudam). Arredonde coordenadas a 0,001.

## `Planta.desenho` (B)

```js
const vista = Planta.desenho.criar(svgElement, { T: 0.15 });
vista.definir(estado, andarId)          // (re)desenha o andar inteiro a partir do estado; mantém zoom/posição
vista.enquadrar()                       // mostra o andar inteiro
vista.modo('ver'|'medidas'|'paredes')   // 'ver': só nomes e áreas; 'medidas': etiqueta com o comprimento em cada lado; 'paredes': alça de arrastar no lado selecionado
vista.selecionar(regiaoId|null) ; vista.selecionarLado(regiaoId, i) ou (null)
vista.previa(andarProvisorio|null)      // desenha uma prévia leve por cima durante o arraste (pode simplesmente redesenhar)
vista.on(evento, fn)
   // 'toque'    { regiaoId|null, i|null }            toque curto num cômodo/área (i = lado mais próximo se o toque foi a < 0,25 m dele)
   // 'segurar'  { regiaoId, x, y, clientX, clientY } dedo parado 500 ms (tolerância 10 px) OU duplo clique do mouse -> abre observações
   // 'medida'   { regiaoId, i }                      toque numa etiqueta de medida
   // 'arrastar' { regiaoId, i, delta, fim }          arraste da alça de parede; delta em metros ao longo da normal de fora, já arredondado a 0,01
```
- Zoom: pinça, roda do mouse, botões + e − (o app chama `vista.zoom(fator)`); arrastar com um dedo move a planta. Um dedo parado 500 ms NÃO move: vira 'segurar'
  (vibre com `navigator.vibrate?.(15)` e mostre um círculo crescendo sob o dedo enquanto conta o tempo). O menu de contexto do navegador fica bloqueado no SVG.
- Etiqueta de medida: retângulo arredondado no meio de cada lado, virada para dentro do cômodo, com `Planta.modelo.formatar(comp)`.
  Estimada: prefixo `≈` e aparência discreta. Confirmada (`estado.medidas[chave].confirmada`): sem `≈`, em destaque, com ✓. Área de toque mínima 40 × 28 px na tela
  em qualquer zoom (etiquetas não encolhem com o zoom). Lados menores que 0,35 m não ganham etiqueta. Evite etiquetas sobrepostas.
- Cômodo com observações: selo com o número perto do nome. Nome do cômodo + área (`12,4 m²`) no `centro()`.
- Cores só por variáveis CSS (com valor reserva): `--pl-parede, --pl-piso, --pl-grade, --pl-banho, --pl-ext, --pl-ext-grade, --pl-tinta, --pl-apagado, --pl-azul,
  --pl-ocre, --pl-pedra, --pl-madeira, --pl-agua, --pl-sel, --pl-chip-bg, --pl-chip-fg, --pl-chip-borda, --pl-ok, --pl-alca`. O dono do tema é o C.
- Use `Planta.modelo` para lados/centro/contem/formatar. Desenhe portas (folha + arco), janelas, portas de correr, guardas, escadas, móveis e rótulos como nos PNG de `ref/`.

## `Planta.arm` (C) — salvamento

```js
Planta.arm.iniciar() -> Promise<{ geometria|null, anotacoes|null, onde: 'nuvem'|'aparelho', podeEscrever: bool }>
Planta.arm.salvar('geometria'|'anotacoes', objeto)   // junta rajadas (1 s), uma escrita por vez por documento, só quando mudou
Planta.arm.aoMudar(fn)      // fn({ parte, objeto }) quando chega mudança de outro aparelho
Planta.arm.aoEstado(fn)     // fn('salvando'|'salvo'|'erro'|'sem-conexao')
```
Nuvem = capacidade `db` do Artifact: `const db = await window.claude?.use?.('db')` (pode ser `null` ou `window.claude` não existir: aí usa `localStorage`
com try/catch e mostra "Salvo só neste aparelho"). Documentos: `planta/geometria` e `planta/anotacoes` (`db.doc(caminho).get()/set()/onSnapshot()`).
Regras: `set` grava o documento inteiro; uma escrita por vez por documento (espere a anterior); nunca escreva dentro do callback de snapshot nem ao carregar;
ignore snapshots com `metadata.hasPendingWrites`; ponha um limite de 10 s no carregamento (se estourar, abra com a base e avise). Documento máx. 256 KiB.
Se `set` rejeitar com `invalid_argument`, a pessoa não pode escrever: vire somente leitura e avise. Sem banco, a página abre com `Planta.BASE`.

## Página (C)

- Tela inteira (`height:100%` em html e body, nunca `100vh`), planta ocupa tudo, barra de cima fina (título "Planta do apartamento", abas `1º andar | 2º andar`,
  estado do salvamento) e barra de baixo com 3 modos grandes: `Ver`, `Medidas`, `Paredes`, mais `Desfazer`/`Refazer`, `Observações` (lista de todas) e `Enquadrar`.
- Toque num cômodo: seleciona e abre uma folha de baixo com nome, área, lista dos lados com as medidas (toque para editar) e o botão `Observações (n)`.
- Segurar / duplo clique: abre direto a folha de observações daquele espaço: lista de notas (data, editar, apagar com confirmação na própria folha) e campo para nova.
- Toque numa medida: diálogo próprio com campo numérico (`inputmode="decimal"`), o valor estimado, escolha `A planta toda acompanha` (empurrar, padrão) ou
  `Só esta parede`, de que lado cresce quando fizer sentido, `Aplicar nos dois andares` (ligado), botões `Salvar medida` e `Cancelar`. Mostre o erro do modelo em português.
- Modo Paredes: toque num lado seleciona; arraste a alça ou use `−5 cm, −1 cm, +1 cm, +5 cm`; mostra o novo comprimento dos lados vizinhos enquanto arrasta.
- Primeira visita: uma dica curta e dispensável ("Segure o dedo num cômodo para anotar · toque numa medida para corrigir").
- Formato de Artifact: o `index.html` de desenvolvimento é uma página HTML normal; o `build.py` (D) gera `planta-editor.html` SEM doctype/html/head/body,
  começando por `<title>Planta do apartamento</title>`, `<meta name="claude:viewport-fit-sides" content="cover">`, o `<link>` do Google Fonts, `<style>`, o corpo e os scripts em linha.
  Por isso o `index.html` deve ter: tudo que é corpo dentro de `<div id="app">…</div>`, o CSS só em `style.css`, os scripts só nos 5 `<script src>` do fim.
- Tema claro e escuro por tokens: tudo em `:root`, depois `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {…; color-scheme: dark} }` e
  `:root[data-theme="dark"] {…; color-scheme: dark}`; `body` com `background` explícito. Margem lateral `padding-left: max(16px, env(safe-area-inset-left, 0px))` (idem direita)
  nas barras; coisas fixas embaixo somam `env(safe-area-inset-bottom, 0px)`. Funciona a 380 px de largura sem rolagem horizontal. Todo controle com `id` estável e foco visível.

## Teste local

`bash tests/servir.sh` sobe `python3 -m http.server 8765` na pasta do editor. Navegador de teste: Playwright já instalado (`require('playwright')`,
`chromium.launch()` sem opções; NÃO rode `playwright install`). Celular: viewport 400 × 820, `hasTouch: true`.

---

# ADENDO 1 — aba "Croqui 3D" (vale para C, D e o novo agente E)

O dono pediu uma segunda aba, `Croqui 3D`: passeio em primeira pessoa por todo o apartamento (os dois andares e o terraço),
gerado a partir do MESMO `estado` do croqui, com o melhor visual possível no navegador.

## Arquivos e donos

| Arquivo | Dono | Conteúdo |
|---|---|---|
| `js/tresd.js` (um arquivo só) | E | `Planta.tresd`: monta a cena 3D a partir do estado, motor gráfico, passeio |
| `index.html`, `style.css`, `js/app.js` | C | duas abas principais `Croqui` e `Croqui 3D`; contêiner `#vista3d`; chama `Planta.tresd` |
| `build.py`, `tests/e2e.js` | D | o build mantém o `<script src>` do three.js (CDN) e embute `js/tresd.js`; o e2e abre a aba 3D e confere que não há erro |

Ordem de carga no fim do `index.html`: `dados.js`, `modelo.js`, `desenho.js`, `armazenamento.js`, `app.js`, depois
`<script src="https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js"></script>` e `js/tresd.js`.
(O three.js é o único script externo permitido; versão fixa 0.147.0, build UMD que define `THREE` global.)

## `Planta.tresd` (E)

```js
Planta.tresd.abrir(containerEl, estado, { andarId })  // 1ª vez: cria tudo dentro do contêiner (que ocupa a área toda); depois só mostra e retoma. Começa no andar pedido, perto da entrada/escada
Planta.tresd.atualizar(estado)                        // a planta mudou: reconstrói a geometria (mantém a posição da pessoa se ainda for válida)
Planta.tresd.fechar()                                 // pausa o desenho, solta o ponteiro e o som; NÃO destrói
Planta.tresd.aoEvento(fn)                             // fn({ tipo: 'pronto'|'erro'|'andar'|'comodo', ... })
```
- Nada pesado antes do primeiro `abrir` (a aba Croqui tem de continuar leve). Se o WebGL faltar ou `THREE` não carregar: mensagem clara dentro do contêiner, sem quebrar a página.
- Os controles do passeio (botão de andar, subir/descer, qualidade, dia/noite, lista de cômodos) ficam DENTRO do contêiner e são do agente E;
  a barra de abas de cima é do C. O E usa as variáveis de tema `--pl-*` e as fontes `--pl-fonte`/`--pl-fonte-num` com valor reserva.
- O C chama `abrir` ao entrar na aba 3D (passando o andar atual), `fechar` ao sair, e `atualizar` quando o estado mudar e a aba 3D estiver aberta
  (ou marca "precisa atualizar" e chama ao voltar para ela). Abas por `id`: `aba-croqui`, `aba-3d`; painéis `painel-croqui`, `vista3d`.

## Alturas (não estão no croqui 2D; valores padrão do 3D)

Pé-direito 2,60 m; laje 0,15 m; piso do 2º andar em z = 2,75 m. Portas 2,10 m; portas de correr 2,10 m com vidro; janelas comuns de 1,10 a 2,10 m;
janelinhas altas (largura < 0,7 m) de 1,60 a 2,10 m. Mureta 1,10 m; guarda de vidro 1,10 m; parede de pedra e "parede" alta 2,40 m.
Deck da piscina 0,90 m de altura com a água 0,10 m abaixo da borda. O 2º andar fechado (sala, quarto, hall e banheiro de cima) tem teto; o terraço é a céu aberto.

---

## ADENDO 2 — colunas, mínimo de 5 cm, nomes e decoração do 3D

Mudanças feitas depois da primeira publicação. Onde este adendo contradiz o texto acima, vale o adendo.

- **Mínimo de lado**: `Planta.modelo.MIN_LADO` passou de 0,30 m para 0,05 m. Lados curtos (dente de pilar) são normais.
- **Colunas**: `Planta.modelo.inserirColuna(estado, andarId, regiaoId, i, { larg, prof, dist, de })` insere um dente
  retangular para dentro do cômodo no lado `i` (reto). Número = metros; texto sem unidade = centímetros. `dist` é medida
  a partir do canto `de` (`'a'` = começo do lado, `'b'` = fim); 0 encosta no canto. Devolve `{ ok, face, lados }` ou
  `{ ok: false, motivo, detalhe, texto }` sem mexer em nada. As medidas dos lados que mudam de índice acompanham.
  Consequência para todos os módulos: **o número de pontos de um cômodo pode mudar**; nada pode depender do índice de um
  lado continuar o mesmo depois de uma edição.
- **Nomes**: `restaurar()` copia os nomes de andares e cômodos de `Planta.BASE` por cima do que estava salvo.
- **Versão da base**: `Planta.BASE.versao` é 2 (escada corrigida). Geometria salva com outra versão é descartada ao abrir;
  medidas anotadas e observações ficam.
- **Desenho**: `vista.focar(regiaoId)` aproxima a planta numa região e `vista.desfocar()` volta ao enquadramento; no modo
  `medidas` todo lado tem etiqueta ou, quando ela não cabe, um ponto de toque (`.pl-etq-ponto`) que emite o mesmo evento
  `medida`. No modo `ver`, as etiquetas da região selecionada aparecem e respondem ao toque.
- **Decoração do 3D** (`estado.deco`): objeto JSON opaco para o app, definido pelo `Planta.tresd` (cores de parede, móveis),
  com no máximo `Planta.modelo.MAX_DECO` caracteres. Vai salvo dentro do documento das anotações (`anotacoes.deco`, só
  quando existe). O `Planta.tresd` recebe `estado.deco` em `abrir`/`atualizar` e avisa mudanças com o evento
  `{ tipo: 'deco', deco }`; o app guarda e salva sem chamar `atualizar` de volta. O Desfazer do croqui não mexe na decoração,
  e o Reiniciar também não.
- **Medida anotada**: uma medida pode trazer `so: true` (só anotada: é o número da pessoa para aquela parede; o desenho
  não muda nem precisa bater com ela, e nenhuma edição a desmente) e `nota` (texto de até `Planta.modelo.MAX_NOTA`
  caracteres). É o que a interface grava por padrão; `esticar` continua existindo para quem marca "Mudar também o
  desenho". `Planta.modelo.reiniciar(estado, base)` volta a geometria à base e mantém as medidas digitadas como anotação
  (menos as de cômodo que tinha coluna). O desenho não escreve mais a área dos cômodos.

## ADENDO 3 — tela cheia e celular deitado

- **Quem manda é o app.** O botão "Tela cheia" fica no topo (`#btn-tela-cheia`) e serve às duas abas. Ligado, o app põe a
  classe `foco` em `#app`, esconde topo, barras, folhas, dica e avisos, e mostra só `#btn-foco-sair` ("Mostrar botões"),
  fixo no canto de cima à direita (44 px de altura, até ~160 px de largura nos primeiros 3 s, depois só o ícone).
  Onde o navegador deixa, o botão também pede a tela cheia de verdade; sair dela pelo navegador desliga a nossa.
- **Celular deitado** (giro do aparelho por `screen.orientation`/`orientationchange`, tela com toque, janela com até
  540 px de altura) liga a tela cheia sozinho; ficar de pé desliga só se foi o giro que ligou. Esc desliga.
- **3D:** se `Planta.tresd.foco` existir, o app chama `foco(true|false)` ao ligar/desligar e logo depois de cada
  `abrir`. Em tela cheia o passeio mostra só a imagem, o controle de andar e a tela de espera; tudo o mais (rótulo do
  cômodo, minimapa, botões, dicas, listas, paleta, catálogo, seleção de móvel) some, e o canto de cima à direita
  (180 × 64 px) fica livre para o botão do app. Enquanto o `tresd` não tiver o próprio modo, o `style.css` esconde
  `.p3d-topo`, `.p3d-lado`, `.p3d-dica` e `.p3d-lista` com `#app.foco`; o contêiner `#vista3d` cresce para a janela
  toda e o `tresd` acompanha pelo `ResizeObserver` que já tem.
- `Planta.app.situacao()` ganhou `telaCheia` e `telaCheiaAuto`; `Planta.app.telaCheia(true|false)` liga e desliga.
- Teste: `node tests/tela-cheia.e2e.js`.

## ADENDO 4 — a página abre direto no passeio 3D

- **Aba de entrada:** sem nada no endereço, a página abre na aba "Croqui 3D". `?aba=croqui` (ou `#aba=croqui`) abre na
  planta; `?aba=3d` é o padrão escrito por extenso. A escolha não fica guardada: cada abertura vale pelo endereço.
- **Sem piscar:** o `app.js` roda antes do three.js e do `tresd.js`. Depois de carregar o que estava salvo ele mantém o
  véu "Abrindo…" (`#app.carregando`) e espera `Planta.tresd.abrir` e `window.THREE` existirem; aí tira o véu e chama
  `irPara('3d')`. A aba do 3D já nasce marcada.
- **Quando o passeio não vem:** se a página terminar de carregar sem `tresd` ou sem three.js, fica na planta. Se a
  espera passar de 10 s, a planta aparece e o passeio só abre sozinho se a pessoa ainda não tocou em nada. Com aviso de
  falha ao abrir o que estava salvo, também fica na planta (trocar de aba apagaria o aviso).
- **Explicação do croqui:** a dica grande da primeira visita e o aviso curto das medidas esperam a primeira vez que a
  aba Croqui aparece.
- `Planta.app.situacao()` ganhou `entrando` (verdadeiro enquanto espera o passeio).
- Os testes que partem do croqui abrem `index.html?aba=croqui`. Teste da entrada: `node tests/entrada.e2e.js`.

## ADENDO 5 — base 3 (plantas oficiais)

- `Planta.BASE.versao = 3`, `T = 0.1`. Geometria salva de outra versão é descartada (já era assim); **medidas anotadas e
  decoração de outra base também** (`medidas[k].b` e `deco.base` guardam a versão; `Planta.modelo.restaurar` filtra).
- Ids novos ou mudados: `circulacao` (cômodo novo no 1º andar); `lavabo` e `banho_social` são cômodos comuns (nada de
  `interno`); `hall_sup` chama-se "Corredor"; `sala_sup` chama-se "Sala 2º andar".
- `aberturas[].vao === true` (numa `porta`): passagem sem folha. O croqui desenha só a soleira; o 3D não põe folha.
- `escadas[0].inteira` no 1º andar: as caixas completas da escada (1º lance, leque, 2º lance); `caixas` é só o que aparece
  no croqui. No 2º andar `caixas` = [2º lance, leque] (o vão) e `corrimao` contorna três lados.
- De onde saiu cada número e o que foi suposto: `notas/base3.md`.

## ADENDO 6 — parede livre (medida útil)

- `Planta.modelo.livres(estado, andarId, regiaoId, i)` → `{ total, livre, maior, trechos, vaos, folhas, escadas }`, com
  distâncias ao longo do lado a partir de `pts[i]`. Tiram parede: portas, portas de correr e vãos que estão naquela parede;
  a folha de porta de outra parede que abre encostada nela; e a escada encostada por dentro do cômodo. Janela aparece em
  `vaos` mas não tira (móvel baixo cabe debaixo). Trecho com menos de 5 cm não conta. A conta sai do DESENHO.
- Croqui: com o cômodo escolhido (modos Ver e Medidas), cada trecho livre ganha um fio verde por dentro da parede e a
  etiqueta `livre 2,50`; não recebe toque e some se não couber. No modo Paredes não aparece.
- Folha do cômodo e diálogo de medida: uma linha por lado, por exemplo `Livre: 2,50 m · porta do banho suíte (0,67 m)`,
  `Livre: 2,31 m · a porta do quarto Letícia abre encostada aqui (0,80 m)`, `Sem parede livre · a escada encosta aqui
  (2,51 m)`. Se a medida anotada difere do desenho: `Livre pelo desenho: …`. Lado só com janela: `Tem janela (0,50 m)`.
- Vão sem porta: tracinho em cada ombreira e as faces tracejadas; sem folha nem arco.
- Edição de paredes (modo Paredes): abertura a até 6 cm do canto acompanha a parede que anda; a mesma parede no outro
  andar só anda junto se a sobreposição passar da metade da espessura; num dente de pilar o corte não recua além da ponta.
- Com mouse, a aproximação da planta no primeiro clique espera 460 ms, para o duplo clique cair no mesmo cômodo.
- Testes: `node tests/livres.test.js`, `node tests/livres.e2e.js`. Notas: `notas/f.md`.

# Notas do agente C (casca da página, interação, salvamento)

Arquivos meus: `index.html`, `style.css`, `js/app.js`, `js/armazenamento.js`, `tests/mocks-c/*`, este arquivo.

## 1. Como a página está montada

```
#app  (data-modo = ver|medidas|paredes · data-aba = croqui|3d · data-folha = comodo|parede|obs|lista quando há folha · classes: carregando, leitura)
├─ header#barra-topo      título, estado do salvamento, abas principais (Croqui | Croqui 3D)
├─ #painel-croqui         tudo do editor 2D
│   ├─ p#faixa-leitura    só aparece em somente leitura
│   ├─ main#palco         svg#planta + o que flutua por cima: #barra-andar (andares e zoom), #aviso, #dica,
│   │                     #painel-vazio (só em tela larga) e as quatro folhas
│   └─ nav#barra-baixo    Desfazer, Refazer, Observações, Enquadrar · modos Ver | Medidas | Paredes
├─ #vista3d               contêiner VAZIO do passeio 3D (hidden fora da aba 3D)
└─ dialog#dialogo-medida  diálogo modal de medida
```
No celular em pé as folhas sobem da base do `#palco` (as de observações cobrem o palco inteiro; as outras podem ser puxadas
pelo cabeçalho: para cima abrem inteiras, para baixo fecham). A partir de 860 px de largura, ou com o celular deitado
(≥ 600 px de largura e ≤ 540 px de altura), viram um painel fixo à direita e as barras ficam numa linha só. Selecionado = classe `ativa` + `aria-selected="true"` (abas) ou `aria-pressed="true"` (modos).
`[hidden]` é o único jeito de esconder (nada de `style.display`).

## 2. Ids (estáveis)

**Moldura**: `app`, `barra-topo`, `titulo`, `estado-salvamento` (`data-estado` = `abrindo|salvando|salvo|sem-conexao|erro|leitura`,
`data-onde` = `nuvem|aparelho`), `estado-texto`, `abas`, `aba-croqui`, `aba-3d`, `painel-croqui`, `vista3d`,
`vista3d-indisponivel` (o `<p>` criado dentro de `#vista3d` quando `Planta.tresd` não existe ou falha ao abrir).

**Palco**: `palco`, `planta` (o `<svg>`), `carregando`, `falha`, `barra-andar`, `abas-andar`, `aba-a1`, `aba-a2`
(`data-andar`), `btn-zoom-menos`, `btn-zoom-mais`, `aviso` (`data-tipo` = `info|erro`), `aviso-texto`, `btn-aviso-fechar`,
`dica`, `dica-texto`, `btn-dica-fechar`, `faixa-leitura`, `painel-vazio`, `vazio-titulo`, `vazio-1`, `vazio-2`, `vazio-3`.

**Barra de baixo**: `barra-baixo`, `btn-desfazer`, `btn-refazer`, `btn-observacoes`, `obs-total`, `btn-enquadrar`,
`modo-ver`, `modo-medidas`, `modo-paredes` (`data-modo`).

**Folha do cômodo** `folha-comodo`: `comodo-andar`, `comodo-nome`, `comodo-area`, `btn-comodo-fechar`, `btn-comodo-obs`,
`comodo-obs-texto` ("Observações (n)"), `comodo-lados` (lista; cada lado é `button#lado-<i>.lado[data-i]`, com a classe
`lado--ok` quando a medida está confirmada).

**Folha de paredes** `folha-parede`: `parede-comodo`, `parede-titulo`, `parede-comp`, `btn-parede-fechar`, `parede-vazio`
(nada escolhido), `parede-escolha` + `parede-lados` (cômodo escolhido sem lado: `button#parede-lado-<i>.ficha[data-i]`),
`parede-inclinada` + `btn-parede-anotar`, `parede-controles`, `btn-parede-menos5`, `btn-parede-menos1`, `btn-parede-mais1`,
`btn-parede-mais5` (`data-delta` em metros), `parede-ajuda`, `parede-erro`, `parede-vizinhos`, `parede-modo`,
`parede-modo-empurrar`, `parede-modo-so-parede`, `parede-ambos`, `btn-parede-trocar`.

**Folha de observações** `folha-obs`: `obs-andar`, `obs-titulo` (nome do cômodo), `btn-obs-fechar`, `obs-nova-texto`,
`btn-obs-adicionar`, `obs-vazio`, `obs-lista`, `btn-obs-comodo`. Cada nota é `li#nota-<id>.nota[data-nota="<id>"]` com
`.nota-data`, `.nota-texto` e os botões `#nota-<id>-editar` (`.nota-editar`), `#nota-<id>-apagar` (`.nota-apagar`);
apagando: `#nota-<id>-confirmar` (`.nota-confirmar`) e `#nota-<id>-manter` (`.nota-manter`); editando:
`textarea#nota-<id>-texto.nota-campo`, `#nota-<id>-salvar` (`.nota-salvar`), `#nota-<id>-cancelar` (`.nota-cancelar`).

**Lista geral** `folha-lista`: `lista-titulo`, `btn-lista-fechar`, `lista-vazia`, `lista-obs` (dentro:
`section.lista-andar[data-andar]` > `div.lista-comodo[data-regiao]` > `button#lista-nota-<id>.lista-item[data-andar][data-regiao][data-nota]`).

**Diálogo de medida** `dialogo-medida` (`<dialog>`, aberto = atributo `open`), `form-medida`: `medida-mini`, `medida-comodo`,
`medida-titulo`, `btn-medida-fechar`, `medida-atual`, `medida-valor` (`inputmode="decimal"`), `medida-leitura`, `medida-erro`,
`medida-inclinado`, `medida-acoes` (a linha dos dois botões), `btn-medida-salvar`, `btn-medida-cancelar`, `medida-oferta` +
`medida-oferta-texto` + `btn-medida-trocar` + `btn-medida-manter` (ver abaixo), `medida-opcoes` (escondido em lado inclinado), `medida-modo`,
`medida-modo-empurrar`, `medida-modo-so-parede`, `medida-modo-ajuda`, `medida-ponta`, `medida-ponta-auto`, `medida-ponta-a`,
`medida-ponta-b` (+ `-texto` de cada um), `medida-ponta-ajuda`, `medida-ambos`.
Os botões Salvar/Cancelar ficam logo abaixo do campo, ANTES dos ajustes, de propósito: assim continuam à vista com o teclado
do celular aberto. Os ajustes voltam ao padrão a cada abertura (planta toda acompanha · automático · dois andares); em cômodo
com `interno: true` (lavabo) o padrão é "Só esta parede" (no diálogo e na folha de paredes).
**Oferta de troca** (sugestão do A): ao salvar, simulo o jeito escolhido numa cópia; se ele desmente medida confirmada e
`Planta.modelo.alternativas(...)` tem um jeito que não desmente nenhuma, o diálogo NÃO aplica: mostra `#medida-oferta`
("Desse jeito, uma medida que você confirmou deixa de bater: … Dá para evitar.") no lugar de `#medida-acoes`, com
`#btn-medida-trocar` (rótulo conforme a alternativa: "Ajustar só esta parede", "Crescer para a esquerda", "Mexer só neste
andar"…) e `#btn-medida-manter` ("Salvar do meu jeito"). Mexer no número ou nos ajustes desfaz a oferta. Quando não há
alternativa limpa, aplica direto e o aviso diz quais medidas conferir de novo (também depois de mover parede).
Outra parada possível antes de aplicar: número 2,5× maior ou menor que o desenho (erro de unidade) pede um segundo toque em
"Salvar medida", com a explicação em `#medida-erro`.

Para teste e leitura (só leitura): `Planta.app.estado()`, `Planta.app.situacao()` →
`{ pronto, andarId, modo, folha, aba, podeEscrever, salvamento, onde, selecionado }`, `Planta.app.vista()`.

## 3. O que usei além do contrato (tudo opcional: se não existir, a página segue)

- **A (`modelo`)**: `alternativas` (oferta de troca no diálogo de medida) e `regiao.interno` (acima); `resultado.texto` das recusas (senão `motivoTexto(codigo)`, senão um texto meu); `resultado.desconfirmadas`
  (aviso "uma medida que você tinha confirmado mudou"); `medidas[chave].desatualizada` (linha "você tinha medido 3,42 m");
  `formatarArea`; `pontaAuto` (para dizer para onde o "Automático" cresce). O `Historico` do A não desfaz observações, então
  só chamo `guardar` em mudança de planta (medida/parede); observações não entram no desfazer.
- **B (`desenho`)**: `vista.margem({topo, dir, base, esq})` para a planta se enquadrar fora do que flutua por cima
  (72 px em cima para andares/zoom; no celular a altura da folha aberta; no PC 426 px fixos à direita, onde fica o painel).
  `vista.zoom(fator)` nos botões + e −. Não chamo `definir`, `selecionar*` nem `margem` durante um arraste de alça.
- **E (`tresd`)**: registro um ouvinte em `aoEvento` na 1ª entrada na aba 3D; se vier `{ tipo: 'andar', andarId }`, ao voltar
  para o Croqui abro esse andar. `abrir` na entrada (e `atualizar` logo depois, se o estado mudou enquanto a aba estava
  fechada), `atualizar` a cada mudança com a aba aberta, `fechar` na saída.
- **Clique fantasma**: depois de um toque com o dedo o navegador manda um `click` para o que estiver sob o dedo naquele
  instante (ou para o botão mais perto). Como o toque na planta abre folha/diálogo na hora, esse click caía em botões de
  dentro. Barro no `window` (captura): click de ponteiro cujo aperto começou em `#planta` não vale fora de `#planta`.

## 4. `Planta.arm` — decisões

- Documentos `planta/geometria` e `planta/anotacoes`, gravados inteiros com `set`, exatamente os dois objetos de `serializar()`.
- Espelho no `localStorage` (sempre com try/catch): chaves `planta-editor:v1:geometria` e `planta-editor:v1:anotacoes`, valor
  `{ v: 1, dados: <o objeto>, pendente: bool, base: <marca da nuvem>, em: ISO }`. `pendente` = mudança que ainda não chegou à nuvem.
  Outras chaves minhas: `planta-editor:prefs` (`{dica, andar}`) e `planta-editor:rascunhos` (texto de observação ainda não guardado).
- `salvar()` compara pelo texto canônico (chaves em ordem), junta 1 s, uma escrita por vez por documento, confere o tamanho
  (250 KiB). Página indo para o fundo (`visibilitychange`/`pagehide`): envia já o que estava esperando.
- Snapshots: ignoro `hasPendingWrites` e `fromCache`; o eco das minhas escritas não vira "mudança de outro aparelho".
  Leio uma vez (`get`) e assino (`onSnapshot`) cada documento; o que chegar primeiro vale como carga.
- Limite de 10 s: abre com o espelho do aparelho (ou a base) e avisa; `iniciar()` devolve `estourou: true` (campo extra).
  Enquanto a nuvem não responde, nada é escrito por cima dela; se responder depois, a tela se atualiza por `aoMudar`.
- **Única escrita que não nasce de um gesto da visita atual**: mudança `pendente` de uma visita anterior (feita sem conexão ou
  sem banco) sobe depois de carregar. Observações: junto as dos dois lados por id (nunca perde nota). Geometria: sobe se a
  nuvem ainda está como estava quando a mudança foi feita; senão vale a da nuvem.
- `set` recusado com `invalid_argument`: `podeEscrever = false`, a tela volta ao que está salvo, estado `erro` com
  `motivo: 'somente-leitura'`. Também consulto `use('user').can('data.write')` (espera no máximo 1,5 s): se vier `false`,
  já abre em somente leitura e nunca tenta escrever.
- Extras da interface: `aoEstado(fn)` chama `fn(estado, { onde, podeEscrever, motivo })`; `aoMudar(fn)` manda
  `{ parte, objeto, motivo }` e `objeto` pode ser `null` (documento apagado: volta à base); `Planta.arm.descarregar()`,
  `Planta.arm.situacao()`; `Planta.armConfig = { juntarMs, limiteCargaMs, limiteEscritaMs }` antes de carregar (só para teste).
- Sem banco (`use('db')` → `null`, ou sem `window.claude`): tudo no espelho, estado "Salvo só neste aparelho"; outra aba do
  mesmo aparelho avisa por `storage`.
- NÃO testado com o banco de verdade (só com `tests/mocks-c/claude-db.js`). Ponto a conferir na publicação: a geometria tem
  listas dentro de listas (`pts: [[x,y],…]`); se o banco recusar esse formato com `invalid_argument`, a página vai entrar em
  somente leitura logo na primeira mudança (o sintoma é esse). Na publicação: `capabilities: { db: {} }`.

## 5. Tema

Todas as variáveis `--pl-*` do contrato estão em `:root` (claro) e redefinidas nos dois blocos escuros
(`@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }` e `:root[data-theme="dark"]`), com `color-scheme: dark`.
Extras do desenho humanizado, definidos nos dois temas: `--pl-sombra` (já com transparência), `--pl-piso-2`, `--pl-banho-2`,
`--pl-pedra-piso`, `--pl-madeira-2`, `--pl-agua-2`, `--pl-louca`, `--pl-brilho`, `--pl-folha`, `--pl-fundo-grade`.
Da interface (minhas): `--pl-mesa`, `--pl-mesa-grade`, `--pl-papel`, `--pl-papel-2`, `--pl-papel-3`, `--pl-linha`, `--pl-borda`,
`--pl-inverso`, `--pl-sobre-sel`, `--pl-foco`, `--pl-erro`, `--pl-erro-bg`, `--pl-ok-bg`, `--pl-alerta`, `--pl-veu`,
`--pl-fundo-dialogo`, `--pl-ui-sombra-1/2/3`, `--pl-raio`, `--pl-raio-p`, `--pl-raio-folha`, `--pl-margem-e/d`, `--pl-rapido`.
Atenção: `--pl-sombra` é do DESENHO (sombra das paredes); as sombras da interface são `--pl-ui-sombra-*`.

Fontes: no `<head>` do `index.html` (o build copia):
`<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&amp;family=IBM+Plex+Sans:wght@400;500;600;700&amp;display=swap">`
(não há `@import` no CSS).

Recuos: as barras ficam no fluxo (não são `position: fixed`), então o recuo de cima/baixo vem do `:root` do esqueleto do
Artifact; as laterais usam `max(16px, env(safe-area-inset-*))`. O `<dialog>` (camada de cima) soma os `env()` ele mesmo.
`html` tem `box-sizing: border-box` e `height: 100%`, para caber dentro do recuo do `:root`. Nada usa `100vh`.

## 6. Testes meus (`tests/mocks-c/`)

Sobem um servidor próprio na porta 8771 (`servidor.js`), não mexem na 8765 do `tests/servir.sh`. Fora `fumaca.js`, todos
rodam com os módulos de verdade de `js/` (o 3D fica de fora por rota; a nuvem é o banco de mentira `claude-db.js`).

| Comando | O que confere | Em 29/11 |
|---|---|---|
| `node tests/mocks-c/fumaca.js` | a casca com as IMITAÇÕES desta pasta (`dados.js`, `modelo.js`, `desenho.js`): medida, lado inclinado, paredes (passos e arraste), observações, lista, recarregar, aba 3D sem módulo | 34 ok |
| `node tests/mocks-c/nuvem.js [mock]` | salvamento: nada escrito ao carregar, rajada de 6 passos = no máximo 2 escritas, uma por vez por documento, desfazer salva, dois "aparelhos" (nota, edição em andamento e número no diálogo preservados), escrita recusada, `can('data.write') = false`, limite de carga, banco fora do ar, nuvem que responde atrasada, pendência de outra visita | 33 ok |
| `node tests/mocks-c/toque.js` | toque de verdade (CDP): clique fantasma, puxar a folha, segurar, larguras 380/360/320 (nada transborda, botões ≥ 44 px) | 19 ok |
| `node tests/mocks-c/oferta.js` | oferta de troca (`alternativas`), "Salvar do meu jeito", aviso com o nome da medida, cômodo interno em "Só esta parede" (celular e PC) | 20 ok |
| `node tests/mocks-c/aba3d.js` | chamadas ao `Planta.tresd` com uma imitação (`tresd.js` desta pasta): `aoEvento` + `abrir`, `fechar`, `atualizar` ao voltar e na hora, evento `andar` | 10 ok |
| `node tests/mocks-c/deitado.js` | celular deitado 820×400 e 667×375 | 8 ok |
| `node tests/mocks-c/capturas.js real|mock [prefixo] [--sem3d]`, `andar2.js`, `confirmada.js` | capturas em `saida/` (400×820 com toque e 1280×800, claro e escuro) | sem erro de console |

`node tests/e2e.js` (do D), rodado por mim:
- com o `js/tresd.js` ainda incompleto (15h50): 45 passaram, 3 falharam (só o passo da aba 3D, nas três passadas);
- com o `js/tresd.js` de verdade (16h00): 44 passaram, 4 falharam. Três são o passo da aba 3D (ver seção 7). A quarta,
  "recarrega e continua tudo salvo — a medida a1:quarto2:1 deveria continuar 3,50 m confirmada; etiqueta: null", só no
  celular: `naPaginaEtiqueta` devolve `null` quando a etiqueta existe mas está com `display: none`. Refiz o caminho à mão
  (`3,50` no lado 1 do Quarto 2, nota no cômodo, parede da suíte +0,85 m, recarregar, modo Medidas): o estado salvo traz
  `{"valor":3.5,"confirmada":true}` e a etiqueta aparece (`pl-etq-ok`, "3,50 m"). O `js/desenho.js` foi regravado durante
  aquela passada (16h03), então pode ter sido só isso; se voltar, é a regra de sobreposição de etiquetas do desenho contra
  a expectativa do teste, não a casca.

## 7. Pendências e o que depende de outros

- **E (`js/tresd.js`)**: ficou pronto no fim do meu trabalho (16h04). Com ele de verdade, em 400 × 820 a aba abre, cria o
  `<canvas>` e os controles dele, e voltar para o Croqui funciona (`tests/mocks-c/tresd-real.js`; captura
  `saida/3d-real-cel.png`). Em 1280 × 800, neste navegador sem placa de vídeo (desenho por software), cada quadro leva uns
  4 s e a página deixa de responder enquanto a aba 3D está aberta: medi 2 quadros em ~8 s e o clique em "Croqui" levou 56 s
  para ser atendido (`tests/mocks-c/tresd-pc.js`). É por isso que o passo 3D do `tests/e2e.js` estoura o tempo
  ("locator.screenshot: Timeout"). Não é da casca (ela só chama `abrir`/`fechar`); sugestão para o E: baixar a qualidade
  sozinho quando o quadro passar de ~100 ms e não emendar um quadro no outro. Num aparelho com placa de vídeo não medi.
  A terceira passada do e2e (`planta-editor.html`) ainda dizia "Planta.tresd.abrir ainda não existe": o arquivo montado
  era de antes de o `tresd.js` ficar pronto.
- **Banco de verdade**: não testei `window.claude.use('db')` real (ver o fim da seção 4).
- **B**: nada pendente. Observação: o `click` que o navegador manda depois de um toque não é cancelado pelo desenho (seria
  um `preventDefault()` no `touchend`); resolvi do meu lado (seção 3), então não precisa mudar.
- Aparelhos de verdade: tudo foi visto só no Chromium do Playwright (toque emulado). O teclado do celular por cima do
  diálogo de medida foi tratado por posição (campo e botões no alto), não medido num aparelho.

# Gráficos do Quarto 3D: o que foi feito e como reproduzir

Este guia explica, técnica por técnica, como o simulador `quarto3d/` chega à aparência das imagens abaixo. Ele foi escrito para outro agente de código (e para quem for revisar) poder repetir ou superar o resultado em outro projeto.

Ponto importante: **aqui não há nenhuma textura, foto ou modelo baixado**. Madeira, piso, tecidos e móveis são gerados por código. A qualidade vem da luz e da renderização, não de assets caros. Se um projeto com assets reais está parecendo mais fraco do que isto, o problema quase sempre está nas técnicas das seções 2 e 3, não nos modelos.

Stack: three.js r147 pelo jsDelivr, JavaScript sem bundler, WebGL2. Código em `js/` (resumo de cada arquivo no `README.md`).

## 1. Resultado

Todas as imagens saíram da versão atual, renderizadas sem GPU (Chromium com SwiftShader), em 1280×800, depois de 11 a 29 passadas de refinamento.

| | |
|---|---|
| ![Luz acesa](docs/img/01_luz_acesa.jpg) Luz do teto acesa | ![Neon](docs/img/02_neon.jpg) Cena neon: só fitas de LED |
| ![Dia](docs/img/03_dia_janela.jpg) Dia: sol e céu pela janela | ![Bancada](docs/img/04_bancada.jpg) Bancada, madeira e reflexo no piso |
| ![TV e estante](docs/img/05_tv_e_estante.jpg) Rack, TV e estante com LED nos nichos | ![Deitado](docs/img/06_deitado_tv_aberta.jpg) Vista de quem está deitado, TV aberta com filme |
| ![Neon deitado](docs/img/07_neon_deitado.jpg) A tela ilumina o quarto no escuro | ![Cadeira](docs/img/08_cadeira.jpg) Cadeira facetada (casca com relevo e aberturas) |
| ![Maquete](docs/img/09_maquete.jpg) Vista de maquete | ![Miniaturas](docs/img/10_miniaturas.jpg) Miniaturas do catálogo (render próprio de cada objeto) |

## 2. As técnicas, por ordem de impacto

### 2.1 Refinamento progressivo: antialias, sombra suave e AO sem ruído
**Sem isso:** serrilhado, sombras duras e granuladas, oclusão com ruído. É a diferença mais visível entre "jogo" e "foto".
**Como:** enquanto a câmera se move, renderiza um quadro por vez com resolução dinâmica (pode cair até 80% da largura e da altura se o quadro passa de 70 ms). Quando para, cada novo quadro desloca a câmera em subpixel (sequência de Halton nas bases 2 e 3) e move a lâmpada por pontos de um disco de 7,5 cm (o sol, de 7 cm), também em sequência de Halton (bases 5 e 7). O resultado é somado numa média acumulada com peso `1/(n+1)`. São 36 passadas na qualidade Alta, 72 na Ultra e 12 na Leve.
**Onde:** `js/30-engine.js`, funções `renderFrame` e `loop` (`accMat`, `halton`).

### 2.2 Luz indireta tirada do próprio quarto
**Sem isso:** tudo chapado, cantos sem profundidade, a madeira não tinge a parede e o teto fica cinza. `AmbientLight` ou `HemisphereLight` constantes são a causa número um de 3D "sem vida".
**Como:** uma `CubeCamera` de 128 px no centro do quarto renderiza a cena, o `PMREMGenerator` converte, e o resultado vira `scene.environment`. Cada material passa a receber a luz que realmente rebate das paredes, do piso e da madeira. A captura se repete algumas vezes quando muda luz ou pintura (cada repetição soma mais um rebote).
**Onde:** `js/30-engine.js`, `captureEnv` (contador `envDirty`).

### 2.3 HDR, exposição automática e tone mapping
**Sem isso:** brancos estourados perto da luz, cena escura demais no neon, LEDs e telas sem brilho.
**Como:**
- render em alvos `HalfFloat` com MSAA 4×, com recuo automático se o aparelho não suportar;
- exposição calculada pela luminância média do cubo do item 2.2: `exposição = 0,55 / L^0,72`, limitada entre 0,35 e 14;
- materiais emissivos (telas, LEDs, neon) são multiplicados por `1/exposição`, para manterem o brilho aparente quando a cena escurece ou clareia;
- passe final: ACES (aproximação ajustada), conversão para sRGB, vinheta de 0,32 e dither de 1/255 contra faixas de cor.

**Onde:** `js/30-engine.js` (`updateExposure`, `lumMat`, `finalMat`, `blitMat`) e `js/00-core.js` (`Q.mEmis`, `Q.refreshEmis`).

### 2.4 Fitas de LED como luz linear analítica
**Sem isso:** a fita vira uma fileira de pontos de luz ou uma luz retangular pesada demais para o celular.
**Como:** até 24 segmentos de luz são injetados no shader do `MeshStandardMaterial` via `onBeforeCompile`. A parte difusa usa a irradiância exata de um segmento (fórmula fechada). O brilho especular usa o ponto do segmento mais próximo do reflexo, com GGX e rugosidade alargada pelo comprimento. Há também um lobo de emissão (a fita ilumina para onde aponta) e um alcance com queda suave.
**Onde:** `js/00-core.js`, bloco `Q.LL`; quem cadastra as fitas é `syncLines` em `js/40-app.js`.

### 2.5 Luminária de teto que não estoura o forro
**Sem isso:** uma luz pontual a 11 cm do teto deixa um círculo branco chapado em cima e o resto escuro.
**Como:** a luz do teto usa `decay = 2.001` como marcador, e um trecho do shader limita a emissão dela para baixo (`smoothstep` no ângulo com a vertical). Sombra de 1024 px com PCF raio 2,2, mais o jitter do item 2.1.
**Onde:** `js/00-core.js` (primeiro bloco) e `js/10-room.js` (`lamp`).

### 2.6 Reflexo planar no piso
**Sem isso:** porcelanato parece papel fosco.
**Como:** uma câmera espelhada no plano do piso, com plano de corte oblíquo, renderiza em meia resolução com mipmaps. O shader do piso lê esse reflexo com desfoque proporcional à rugosidade, e o rejunte é mais áspero que a peça (mapa de rugosidade), então a reflexão some nas juntas.
**Onde:** `js/30-engine.js`, `renderReflection` e `Q.M.floor.onBeforeCompile`.

### 2.7 Oclusão de ambiente (SSAO)
**Sem isso:** móveis "flutuam", sem sombra de contato com o piso e com as paredes.
**Como:** passe de normais e profundidade (o vidro fica fora, na layer 1), 16 amostras num hemisfério de raio 0,28 m, ruído girado a cada quadro (o refinamento do item 2.1 limpa o ruído), desfoque bilateral 4×4 respeitando a profundidade e curva `ao^1,35`.
**Onde:** `js/30-engine.js`, `aoMat`, `blurMat`, `compMat`.

### 2.8 Texturas em escala real
**Sem isso:** veio esticado, repetição evidente, piso com peças do tamanho errado.
- **Mogno:** textura de 2048×1024 gerada com ruído (figura listrada, veio fino, poros e manchas). O UV é em metros (uma repetição a cada 0,64 × 1,28 m), a direção do veio é escolhida por peça e cada peça tem deslocamento aleatório. Verniz com `clearcoat` 0,55 e rugosidade 0,13 na camada de verniz (a madeira embaixo fica em 0,4).
- **Piso:** lajotas de 80 cm com rejunte, leve variação de tom entre peças, veios e mapa de rugosidade. A origem das juntas é a medida nas fotos.
- **Tecidos:** `sheen` 0,6 e mapa de normais de ruído; a colcha tem relevo matelassê em losangos.

**Onde:** `js/00-core.js` (`makeWoodTexture`, `makeFloorTextures`, `makeNoiseNormal`, `makeQuiltNormal`) e `js/10-room.js` (`woodUV`).

### 2.9 Bordas arredondadas e relevo
**Sem isso:** arestas de 90° perfeitas denunciam computação gráfica, porque não pegam brilho.
**Como:** `RoundedBoxGeometry` em quase todo objeto, molduras octogonais das portas com `ExtrudeGeometry` e bisel, e casca da cadeira em facetas (`flatShading`) triangulada a partir de um contorno com furos.
**Onde:** `js/10-room.js` (`molding`, `Run.prototype.door`) e `js/20-objects.js` (cadeira).

### 2.10 Bloom contido e temperatura de cor
**Sem isso:** ou nada brilha, ou tudo fica embaçado.
**Como:** bloom com força 0,36 e raio 0,6, com limiar de `1,7/exposição`, para só o que é emissivo de verdade (tela, LED, neon) brilhar. A lâmpada tem três temperaturas (quente, neutra, fria) e as cenas misturam quente e frio: LED azul no teto contra âmbar nas prateleiras.
**Onde:** `js/30-engine.js` (`bloom`) e `js/40-app.js` (`TEMPS`, `setScene`).

### Extras
- **Vidro:** mistura pré-multiplicada (`OneFactor`, `OneMinusSrcAlpha`), para o reflexo somar luz enquanto o vidro continua transparente.
- **Filme na TV:** canvas de 480×270 redesenhado a cerca de 15 quadros por segundo. Com o filme ligado, o refinamento passa a misturar quadros com peso mínimo de 0,3, e a cor média da imagem vira a cor da luz que a tela joga no quarto.
- **Desempenho:** malhas fundidas por material em cada objeto (`Q.optimize`), sombras atualizadas só quando algo muda e passadas de refinamento só com a câmera parada.

## 3. Checklist para auditar um projeto que está "fraco"

Confira nesta ordem. Cada item diz o que olhar numa captura.

1. **Cor em sRGB, cálculo em linear.** Texturas de cor com `sRGBEncoding` (ou `SRGBColorSpace` nas versões novas) e mapas de rugosidade e normais em linear. *Sintoma:* cores lavadas ou contraste errado.
2. **Tone mapping uma vez só,** no final. *Sintoma:* branco estourado perto da luz, ou imagem acinzentada (aplicado duas vezes).
3. **Luz indireta de verdade** (item 2.2), nunca só `AmbientLight`. *Sintoma:* parede branca com o mesmo tom no canto e perto da luz.
4. **Sombras suaves e sem serrilhado** (itens 2.1 e 2.5). *Sintoma:* escada nas bordas das sombras.
5. **Sombra de contato** (item 2.7). *Sintoma:* pé de cama e de cadeira parecendo flutuar.
6. **Escala real das texturas** (item 2.8). *Sintoma:* veio largo demais, lajota do tamanho errado.
7. **Bisel nas arestas** (item 2.9). *Sintoma:* móvel com cara de caixa de papelão.
8. **Nada branco puro (1,0) nem preto puro.** Branco de parede por volta de `#f0f0ec`, preto de plástico por volta de `#111113`.
9. **Rugosidade variada:** parede 0,93, laca 0,38, verniz com clearcoat, plástico 0,45, metal 0,3. *Sintoma:* tudo com o mesmo brilho de plástico.
10. **Emissivo forte e bloom fraco** (itens 2.3 e 2.10).
11. **Resolução:** pixel ratio de até 2 e antialias, ou o refinamento do item 2.1.
12. **Campo de visão:** passeio entre 60° e 92° (conforme a tela), maquete por volta de 56°.

## 4. Como medir antes e depois

- Os scripts em `.claude/skills/decoracao/scripts/` (branch `ccr-a6c7cd5f-r7frxd`) abrem a página sem GPU, executam um passo e salvam a captura (`shots.js`). Geram também as miniaturas do catálogo (`thumbs.js` e `contact_sheet.py`) e fazem um teste rápido de uma URL no tamanho de celular (`smoke.js`).
- Compare sempre as mesmas vistas, com o mesmo número de passadas, lado a lado. Antes de mudar código, registre o tempo de quadro em movimento.
- Sem GPU, cada captura leva de 5 s a 2 min. Num celular real, meça antes de prometer desempenho.

## 5. O que dá para fazer melhor que isto

Não testado aqui. Confira as versões nas documentações antes de usar.

- **Texturas e HDRI reais de licença livre (CC0)**, como ambientCG e Poly Haven, em 2K, com UV em metros. Registre a origem de cada arquivo.
- **three.js atual:** as versões recentes trazem tone mapping AgX e passes de oclusão (GTAO) mais limpos que o SSAO daqui.
- **"Foto" com path tracing** no navegador (por exemplo `three-gpu-pathtracer`) usando a mesma cena: luz física de verdade, sem IA, e fiel às medidas.
- **Luz pré-calculada (lightmaps)** para arquitetura estática: mais qualidade com menos custo em tempo real.

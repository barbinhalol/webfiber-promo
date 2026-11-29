# Planta do apartamento (croquis)

Croquis dos dois andares, montados a partir de vídeos e fotos. As medidas são estimativas pela contagem das
lajotas (40 cm; 30 cm na cozinha) e por uma foto aérea; as medidas reais entram depois pelo editor.

| Arquivo | O que é |
|---|---|
| `croquis/planta_1andar.png` | 1º andar, versão oficial |
| `croquis/planta_2andar.png` | 2º andar (sala de cima, quarto, banheiro, terraço com piscina), versão 3 |
| `croquis/*.py` | scripts que geram o `.svg` e o `.json` de cada andar (`python3 planta_1andar.py`) |
| `croquis/*.json` | geometria em metros (x = leste, y = norte), mesma origem nos dois andares |
| `croquis/render.js` | converte o SVG em PNG com Playwright: `node render.js planta_1andar.svg saida.png 2` |

## Editor (`editor/`)

Página para corrigir as medidas, ajustar paredes e anotar observações por cômodo nos dois andares.

- `editor/index.html` abre direto no navegador (sem servidor de aplicação; os dados ficam no aparelho).
- A versão publicada como Artifact no claude.ai guarda tudo na nuvem; ela é gerada por `python3 build.py`.
- `editor/CONTRATO.md` descreve os módulos: `js/dados.js` (as duas plantas), `js/modelo.js` (medidas e paredes),
  `js/desenho.js` (desenho em SVG e gestos), `js/armazenamento.js` e `js/app.js` (interface e salvamento).
- Testes: `node tests/modelo.test.js` e `node tests/e2e.js --sem-3d` (Playwright).
- A aba "Croqui 3D" (`js/tresd.js`) ainda está em construção e não está neste diretório.

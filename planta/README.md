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

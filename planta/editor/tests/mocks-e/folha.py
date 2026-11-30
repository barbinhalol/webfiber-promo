# folha de contato: python3 folha.py saida.png colunas larguraCelula a.png b.png ...   (para conferir várias capturas de uma vez)
import sys
from PIL import Image
out, cols, cw = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); arqs = sys.argv[4:]
ims = [Image.open(a).convert('RGB') for a in arqs]
ch = max(int(im.height * cw / im.width) for im in ims); rows = (len(ims) + cols - 1) // cols
folha = Image.new('RGB', (cols * cw, rows * ch), (30, 30, 30))
for k, im in enumerate(ims):
    im = im.resize((cw, int(im.height * cw / im.width)), Image.LANCZOS); folha.paste(im, ((k % cols) * cw, (k // cols) * ch))
folha.save(out); print(out, folha.size)

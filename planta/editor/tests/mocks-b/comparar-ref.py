#!/usr/bin/env python3
"""Mede a coincidência das PAREDES entre o desenho (saida/cmp-a?.png, gerado por comparar-ref.js) e os croquis de ref/.
Parede = pixel perto da cor #2c2c34. Imprime quanto das paredes do croqui aparece no desenho e vice-versa (tolerância de 1 px)
e salva saida/dif-a?.png (cinza = igual, vermelho = só no croqui, azul = só no desenho)."""
import os, sys
from PIL import Image, ImageChops, ImageFilter
AQUI = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(AQUI, '..', '..', 'ref')
def mascara(im):
    r, g, b = im.convert('RGB').split()
    perto = lambda c, v: c.point(lambda x: 255 if abs(x - v) <= 16 else 0)
    return ImageChops.multiply(ImageChops.multiply(perto(r, 44), perto(g, 44)), perto(b, 52)).convert('L')
def conta(m): return sum(1 for v in m.getdata() if v)
for andar, ref, plano_h in (('a1', 'planta_1andar.png', 1055), ('a2', 'planta_2andar_v3.png', 970)):
    meu = Image.open(os.path.join(AQUI, 'saida', 'cmp-%s.png' % andar))
    r = Image.open(os.path.join(REF, ref)).convert('RGB').resize(meu.size, Image.LANCZOS)
    caixa = (40, 110, meu.size[0] - 40, 110 + plano_h)             # só a área da planta (sem título nem legenda)
    mm, mr = mascara(meu).crop(caixa), mascara(r).crop(caixa)
    mm_g, mr_g = mm.filter(ImageFilter.MaxFilter(3)), mr.filter(ImageFilter.MaxFilter(3))
    so_ref = ImageChops.subtract(mr, mm_g); so_meu = ImageChops.subtract(mm, mr_g)
    nr, nm, a, c = conta(mr), conta(mm), conta(so_ref), conta(so_meu)
    print('%s: paredes do croqui presentes no desenho: %.1f %%   paredes do desenho presentes no croqui: %.1f %%   (px: croqui %d, desenho %d)' % (andar, 100 * (1 - a / nr), 100 * (1 - c / nm), nr, nm))
    dif = Image.merge('RGB', (ImageChops.lighter(so_ref, ImageChops.multiply(mr, mm).point(lambda v: 150 if v else 0)),
                              ImageChops.multiply(mr, mm).point(lambda v: 150 if v else 0),
                              ImageChops.lighter(so_meu, ImageChops.multiply(mr, mm).point(lambda v: 150 if v else 0))))
    dif.save(os.path.join(AQUI, 'saida', 'dif-%s.png' % andar))

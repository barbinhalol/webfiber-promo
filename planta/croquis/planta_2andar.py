#!/usr/bin/env python3
"""Croqui do 2º andar (v1), a partir do vídeo e das fotos. Mesmo sistema de coordenadas do 1º andar
(metros, x = leste, y = norte), para a escada e as paredes coincidirem. Gera croqui2.svg e planta2.json."""
import json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
S = 100
XMIN, XMAX, YMIN, YMAX = -4.75, 9.7, -1.5, 8.2
MX, MT = 40, 110
W = int((XMAX - XMIN) * S + 2 * MX)
PLAN_H = int((YMAX - YMIN) * S)
H = MT + PLAN_H + 400
T = 0.15
WALL, INK, MUTED, BLUE, OCHRE, RED, STONE = '#2c2c34', '#1d1d22', '#6b6b78', '#3a8fc9', '#c9a24a', '#c0392b', '#8a6a48'

def X(x): return round((x - XMIN) * S + MX, 1)
def Y(y): return round((YMAX - y) * S + MT, 1)
def pts(p): return ' '.join('%s,%s' % (X(a), Y(b)) for a, b in p)
def rect(x0, y0, x1, y1): return [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]

ROOMS = {
    'sala_sup': dict(nome='SALA DE CIMA', piso=40, poly=rect(-0.6, -0.25, 3.0, 4.2)),
    'hall_sup': dict(nome='HALL', piso=40, poly=rect(-1.55, -0.25, -0.75, 1.3)),
    'banho_sup': dict(nome='BANHEIRO', piso=0, poly=rect(-3.35, -0.25, -1.7, 1.3)),
    'quarto_sup': dict(nome='QUARTO PAI E MÃE', piso=40, poly=rect(-3.35, 1.45, -0.75, 4.2)),
}
# terraço em L (foto aérea): faixa na frente do bloco + área do lado da avenida, com um canto chanfrado a 45°
TERRACO = [(-2.3, 4.35), (-2.3, 6.45), (-0.8, 6.45), (-0.8, 7.25), (5.3, 7.25), (8.5, 4.05), (8.5, -0.25), (3.15, -0.25), (3.15, 4.35)]
OPEN = [
    ('porta', -0.675, 0.3, -0.675, 1.1, ('a', -1), 'sala de cima → hall'),
    ('porta', -1.5, 1.375, -0.8, 1.375, ('b', +1), 'quarto de cima'),
    ('porta', -1.625, 0.3, -1.625, 1.0, ('b', -1), 'banheiro'),
    ('correr', -1.95, 4.275, -0.85, 4.275, None, 'quarto de cima → terraço'),
    ('correr', 3.075, 1.4, 3.075, 2.95, None, 'sala de cima → terraço'),
    ('janela', -0.45, 4.275, 0.15, 4.275, None, 'janelinha alta da sala de cima'),
]

o = []; A = o.append
A('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" font-family="Inter, Segoe UI, Helvetica, Arial, sans-serif">' % (W, H, W, H))
A('<defs>')
p = 0.4 * S
A('<pattern id="g40" width="%s" height="%s" patternUnits="userSpaceOnUse" x="%s" y="%s"><path d="M %s 0 L 0 0 0 %s" fill="none" stroke="#c9c9d2" stroke-width="1"/></pattern>' % (p, p, X(0), Y(0.9), p, p))
A('<pattern id="gt" width="%s" height="%s" patternUnits="userSpaceOnUse" x="%s" y="%s"><path d="M %s 0 L 0 0 0 %s" fill="none" stroke="#d3c9a8" stroke-width="1"/></pattern>' % (p, p, X(3.15), Y(-0.25), p, p))
A('<pattern id="dk" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="#6f5846"/><line x1="0" y1="0" x2="0" y2="14" stroke="#4d3c2f" stroke-width="2"/></pattern>')
A('<marker id="seta" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="%s"/></marker>' % INK)
A('</defs>')
A('<rect width="%d" height="%d" fill="#fbfaf7"/>' % (W, H))
A('<text x="%d" y="46" font-size="30" font-weight="700" fill="%s">Croqui da planta · 2º andar · versão 3</text>' % (MX, INK))
A('<text x="%d" y="78" font-size="16" fill="%s">Montado a partir do vídeo, das fotos e da foto aérea, na mesma posição do 1º andar. Medidas aproximadas (lajotas de 40 cm). Números em vermelho: pontos a confirmar.</text>' % (MX, MUTED))

# terraço
A('<polygon points="%s" fill="#f1ead8"/>' % pts(TERRACO))
A('<polygon points="%s" fill="url(#gt)"/>' % pts(TERRACO))
for r in ROOMS.values(): A('<polygon points="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linejoin="miter"/>' % (pts(r['poly']), WALL, 2 * T * S))
for r in ROOMS.values():
    A('<polygon points="%s" fill="#ffffff"/>' % pts(r['poly']))
    A('<polygon points="%s" fill="%s"/>' % (pts(r['poly']), 'url(#g40)' if r['piso'] else '#eef1f3'))

def linha(pp, cor, w, dash=None):
    A('<polyline points="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round"%s/>' % (pts(pp), cor, w, ' stroke-dasharray="%s"' % dash if dash else ''))
A('<rect x="%s" y="%s" width="%s" height="%s" fill="#efe9dc" stroke="#b9a98a" stroke-width="1.5" stroke-dasharray="6 5"/>' % (X(-3.5), Y(6.45), 1.05 * S, 1.95 * S))   # telhadinho visto na foto aérea
linha([(-2.3, 4.3), (-2.3, 6.45)], WALL, 14)                                      # parede alta no fim do terraço (torneira)
linha([(-2.3, 6.45), (-0.8, 6.45), (-0.8, 7.25), (1.1, 7.25)], OCHRE, 9)          # mureta
linha([(1.1, 7.25), (2.7, 7.25)], BLUE, 4)                                        # trecho de vidro
linha([(2.7, 7.25), (5.3, 7.25), (8.5, 4.05), (8.5, 1.4)], OCHRE, 9)
linha([(8.5, 1.4), (8.5, -0.25)], BLUE, 4)
linha([(8.5, -0.25), (3.1, -0.25)], STONE, 13)                                    # parede alta revestida de pedra

for tipo, x0, y0, x1, y1, extra, _ in OPEN:
    horiz = abs(y1 - y0) < 1e-6; half = 0.1
    if horiz: A('<rect x="%s" y="%s" width="%s" height="%s" fill="#ffffff"/>' % (X(x0), Y(y0 + half), (x1 - x0) * S, 2 * half * S))
    else: A('<rect x="%s" y="%s" width="%s" height="%s" fill="#ffffff"/>' % (X(x0 - half), Y(y1), 2 * half * S, (y1 - y0) * S))
    if tipo == 'porta':
        hinge, side = extra
        hx, hy = (x0, y0) if hinge == 'a' else (x1, y1)
        ex, ey = (x1, y1) if hinge == 'a' else (x0, y0)
        L = math.hypot(x1 - x0, y1 - y0)
        lx, ly = (hx, hy + side * L) if horiz else (hx + side * L, hy)
        A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="3"/>' % (X(hx), Y(hy), X(lx), Y(ly), INK))
        cross = (ex - hx) * (ly - hy) - (ey - hy) * (lx - hx)
        A('<path d="M %s %s A %s %s 0 0 %d %s %s" fill="none" stroke="%s" stroke-width="1.3" stroke-dasharray="4 4"/>' % (X(ex), Y(ey), L * S, L * S, 1 if cross > 0 else 0, X(lx), Y(ly), MUTED))
    else:
        A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="%d"/>' % (X(x0), Y(y0), X(x1), Y(y1), BLUE, 7 if tipo == 'correr' else 5))
        if tipo == 'correr':
            if horiz: A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="#ffffff" stroke-width="2"/>' % (X(x0), Y(y0), X((x0 + x1) / 2), Y(y0)))
            else: A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="#ffffff" stroke-width="2"/>' % (X(x0), Y(y0), X(x0), Y((y0 + y1) / 2)))

def box(x0, y0, x1, y1, fill='#e4e2dc', stroke='#8b8b95', dash=None, rx=3, sw=1.5):
    A('<rect x="%s" y="%s" width="%s" height="%s" rx="%d" fill="%s" stroke="%s" stroke-width="%s"%s/>' % (X(x0), Y(y1), (x1 - x0) * S, (y1 - y0) * S, rx, fill, stroke, sw, ' stroke-dasharray="%s"' % dash if dash else ''))
def txt(x, y, s, size=13, cor=MUTED, weight=400, anchor='middle', rot=0):
    for k, line in enumerate(s.split('\n')):
        A('<text x="%s" y="%s" font-size="%d" font-weight="%d" fill="%s" text-anchor="%s" paint-order="stroke" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"%s>%s</text>' % (X(x), Y(y) + k * size * 1.2, size, weight, cor, anchor, ' transform="rotate(%d %s %s)"' % (rot, X(x), Y(y)) if rot else '', line))
def vaso(x, y, ang=0):
    A('<g transform="translate(%s %s) rotate(%d)"><rect x="-17" y="-30" width="34" height="14" rx="3" fill="#fff" stroke="#8b8b95" stroke-width="1.5"/><ellipse cx="0" cy="2" rx="15" ry="20" fill="#fff" stroke="#8b8b95" stroke-width="1.5"/></g>' % (X(x), Y(y), ang))
def pia(x, y, w=0.5, d=0.4):
    box(x - w / 2, y - d / 2, x + w / 2, y + d / 2, '#fff')
    A('<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="#eef1f3" stroke="#8b8b95" stroke-width="1.2"/>' % (X(x), Y(y), w * S * 0.3, d * S * 0.3))
ST = '#8b8b95'
def seg(x0, y0, x1, y1, dash=None, op=1.0, w=1.3, cor=ST):
    A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="%s" stroke-opacity="%s"%s/>' % (X(x0), Y(y0), X(x1), Y(y1), cor, w, op, ' stroke-dasharray="%s"' % dash if dash else ''))

# vão da escada (visto de cima): lance encostado na parede do fundo, canto em leque e começo do 1º lance
box(0.3, -0.23, 2.1, 0.85, '#f1efe9', ST, None, 0)
for k in range(1, 8): seg(0.3 + k * 0.225, -0.23, 0.3 + k * 0.225, 0.85)
box(2.1, -0.23, 2.98, 0.85, '#f1efe9', ST, None, 0)
seg(2.1, 0.85, 2.98, 0.486); seg(2.1, 0.85, 2.98, -0.03); seg(2.1, 0.85, 2.547, -0.23)
box(2.1, 0.85, 2.98, 1.39, '#e9e7e0', ST, None, 0)
seg(2.1, 1.12, 2.98, 1.12)
linha([(0.3, 0.85), (2.1, 0.85), (2.1, 1.39), (2.98, 1.39)], '#5d6d7e', 4)       # guarda-corpo branco
A('<path d="M %s %s L %s %s L %s %s" fill="none" stroke="%s" stroke-width="2" marker-end="url(#seta)"/>' % (X(0.45), Y(0.31), X(2.55), Y(0.31), X(2.55), Y(1.3), INK))
txt(0.95, 1.12, 'ESCADA · desce para o 1º andar', 11, INK, 700)
txt(1.15, 0.5, 'guarda-corpo', 10, MUTED, 500)

# sala de cima
box(-0.6, 1.5, -0.53, 4.05, '#b08a5a', '#8a6a48', None, 0)                      # painel de madeira
box(-0.52, 1.9, -0.1, 3.95, '#3a3531', '#1d1d22', None, 2)                      # rack e armário preto
txt(0.12, 2.95, 'painel de TV e rack', 11, MUTED, 400, 'middle', -90)
box(2.2, 4.02, 2.45, 4.2, WALL, WALL, None, 0)                                  # pilar na parede do fundo
txt(1.45, 3.93, 'ar-cond.', 11); txt(0.6, 3.93, 'janelinha alta', 10)
# banheiro
box(-3.35, -0.25, -2.55, 0.55, '#dfe9ee', BLUE, '5 4', 0); seg(-3.35, -0.25, -2.55, 0.55, None, 1, 1, BLUE)
vaso(-2.08, 0.1, 180); pia(-2.35, 1.08, 0.5, 0.38)
# quarto de cima
linha([(-0.77, 2.35), (-0.77, 3.35)], '#9aa7b1', 5); txt(-1.0, 2.85, 'espelho', 10, MUTED, 400, 'middle', -90)
box(-3.35, 3.3, -3.21, 3.75, WALL, WALL, None, 0)
txt(-2.75, 3.97, 'ar-cond.', 10)
# terraço: deck e piscina (foto aérea), torneira
A('<rect x="%s" y="%s" width="%s" height="%s" fill="url(#dk)" stroke="#4d3c2f" stroke-width="2"/>' % (X(4.35), Y(2.35), 3.1 * S, 2.6 * S))
A('<rect x="%s" y="%s" width="%s" height="%s" rx="14" fill="#8fd0c0" stroke="#2f9fd0" stroke-width="7"/>' % (X(4.9), Y(1.8), 2.45 * S, 1.85 * S))
A('<rect x="%s" y="%s" width="%s" height="%s" fill="url(#dk)" stroke="#4d3c2f" stroke-width="2"/>' % (X(6.65), Y(3.15), 0.8 * S, 0.8 * S))
seg(6.65, 2.62, 7.45, 2.62, None, 1, 1.5, '#2a211a'); seg(6.65, 2.88, 7.45, 2.88, None, 1, 1.5, '#2a211a')
txt(6.12, 0.85, 'PISCINA', 12, INK, 700); txt(5.4, 2.55, 'deck de madeira', 11); txt(7.95, 2.75, 'degraus', 10)
A('<circle cx="%s" cy="%s" r="5" fill="%s"/>' % (X(-2.18), Y(5.7), BLUE)); txt(-1.75, 5.65, 'torneira', 10)
txt(-2.97, 5.5, 'telhadinho', 10, MUTED, 500, 'middle', -90)

def nome(x, y, a, b, size=17):
    txt(x, y, a, size, INK, 700)
    if b: txt(x, y - 0.24 * (a.count('\n') + 1) - 0.02, b, 13, MUTED, 500)
nome(1.45, 2.95, 'SALA DE CIMA', '≈ 3,6 × 3,35 m + vão da escada', 17)
nome(-2.1, 3.1, 'QUARTO\nPAI E MÃE', '≈ 2,6 × 2,75 m', 13)
txt(-2.75, 0.75, 'BANHEIRO', 9, INK, 700, 'middle'); txt(-1.15, 0.62, 'HALL', 10, INK, 700)
nome(1.6, 5.9, 'TERRAÇO', 'piso de pedra · descoberto', 20)
txt(5.6, 4.3, 'TERRAÇO', 15, INK, 700)
txt(1.9, 7.4, 'trecho de vidro', 11, BLUE); txt(4.0, 7.4, 'mureta', 11, '#8a6d1f')
txt(5.8, -0.55, 'parede alta revestida de pedra', 11, STONE, 600)
txt(8.72, 0.55, 'vidro', 11, BLUE, 400, 'middle', -90)
txt(2.0, 7.8, '↑ vista: árvores e a casa antiga', 12, MUTED, 500)
txt(9.05, 2.9, 'vista: avenida e posto →', 12, MUTED, 500, 'middle', -90)
txt(-2.05, 4.75, 'parede alta', 10, MUTED, 500, 'start')

def duvida(n, x, y):
    A('<circle cx="%s" cy="%s" r="15" fill="%s"/>' % (X(x), Y(y), RED))
    A('<text x="%s" y="%s" font-size="17" font-weight="700" fill="#fff" text-anchor="middle">%d</text>' % (X(x), Y(y) + 6, n))
duvida(1, -2.9, 2.0); duvida(2, -3.0, 6.75); duvida(3, 7.9, 3.75)

bx, by = 6.2, -1.0
for k in range(3): A('<rect x="%s" y="%s" width="%s" height="10" fill="%s" stroke="%s" stroke-width="1"/>' % (X(bx + k), Y(by), S, INK if k % 2 == 0 else '#fff', INK))
for k in range(4): txt(bx + k, by - 0.28, '%d m' % k if k else '0', 12, INK, 500)
txt(bx + 1.5, by + 0.14, 'escala aproximada', 11)

ly = MT + PLAN_H + 26
A('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="#d9d6cd" stroke-width="1.5"/>' % (MX, ly - 16, W - MX, ly - 16))
A('<text x="%d" y="%d" font-size="19" font-weight="700" fill="%s">Pontos a confirmar</text>' % (MX, ly + 14, INK))
dv = ['Quarto Pai e Mãe ao lado da sala de cima, com a porta de correr na mesma parede da janelinha; banheiro e hall entre o quarto e o fundo. É assim?',
      'Fim do terraço, depois da porta do quarto: parede alta com a torneira. Na foto aérea aparece um telhadinho logo depois dela. Ele é de vocês? O que tem ali?',
      'Piscina e deck medidos na foto aérea: deck ≈ 3,1 × 2,6 m, piscina ≈ 2,5 × 1,9 m, a uns 3 pisos da porta da sala de cima.']
for k, t in enumerate(dv):
    yy = ly + 50 + k * 34
    A('<circle cx="%d" cy="%d" r="13" fill="%s"/><text x="%d" y="%d" font-size="15" font-weight="700" fill="#fff" text-anchor="middle">%d</text>' % (MX + 13, yy - 5, RED, MX + 13, yy, k + 1))
    A('<text x="%d" y="%d" font-size="15.5" fill="%s">%s</text>' % (MX + 38, yy, INK, t))
ty = ly + 50 + 3 * 34 + 26
A('<text x="%d" y="%d" font-size="19" font-weight="700" fill="%s">Medidas estimadas pelas lajotas</text>' % (MX, ty, INK))
tab = [('Sala de cima', '≈ 9 × 8½ lajotas de 40', '≈ 3,6 × 3,35 m, mais o vão da escada'), ('Quarto Pai e Mãe', '≈ 6½ × 7 de 40', '≈ 2,6 × 2,75 m'),
       ('Banheiro e hall', 'estimado', 'banheiro ≈ 1,65 × 1,55 m · hall ≈ 0,8 × 1,55 m'), ('Terraço', 'foto aérea', 'faixa da frente ≈ 2,9 m de fundo · lado da avenida ≈ 5,3 × 7,5 m'),
       ('Deck e piscina', 'foto aérea', 'deck ≈ 3,1 × 2,6 m · piscina ≈ 2,5 × 1,9 m'), ('Bloco fechado', 'foto aérea', '≈ 6,5 × 4,7 m por fora')]
colw = (W - 2 * MX) / 2
for k, (a, b, c) in enumerate(tab):
    cx = MX + (k % 2) * colw; cy = ty + 32 + (k // 2) * 28
    A('<text x="%d" y="%d" font-size="15" fill="%s"><tspan font-weight="700">%s</tspan><tspan fill="%s">  ·  %s  ·  </tspan><tspan font-weight="600">%s</tspan></text>' % (cx, cy, INK, a, MUTED, b, c))
A('<text x="%d" y="%d" font-size="14" fill="%s">A contagem foi feita em quadros de vídeo e em fotos com lente aberta, então cada medida pode variar em 1 ou 2 lajotas (40 a 80 cm). As medidas reais substituem estas.</text>' % (MX, ty + 32 + 3 * 28 + 14, MUTED))
A('</svg>')
open(os.path.join(HERE, 'planta_2andar.svg'), 'w', encoding='utf-8').write('\n'.join(o))
json.dump({'unidade': 'm', 'versao': 3, 'andar': 2, 'aproximado': True, 'parede': T,
           'comodos': {k: {'nome': v['nome'], 'lajota_cm': v['piso'] or None, 'contorno': v['poly']} for k, v in ROOMS.items()},
           'terraco': TERRACO, 'deck': [4.35, -0.25, 7.45, 2.35], 'piscina': [4.9, -0.05, 7.35, 1.8], 'degraus': [6.65, 2.35, 7.45, 3.15],
           'aberturas': [{'tipo': t, 'de': [x0, y0], 'ate': [x1, y1], 'nome': nm} for t, x0, y0, x1, y1, _, nm in OPEN]},
          open(os.path.join(HERE, 'planta_2andar.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok', W, H)

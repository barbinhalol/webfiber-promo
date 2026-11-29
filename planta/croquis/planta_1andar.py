#!/usr/bin/env python3
"""Croqui da planta do apartamento (v1), a partir do vídeo. Medidas em metros, aproximadas pela contagem de lajotas.
Gera croqui.svg e planta.json (geometria para reaproveitar no 3D)."""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
S = 100                      # px por metro
XMIN, XMAX, YMIN, YMAX = -3.9, 10.2, -1.3, 9.25
MX, MT = 40, 110             # margens
W = int((XMAX - XMIN) * S + 2 * MX)
PLAN_H = int((YMAX - YMIN) * S)
H = MT + PLAN_H + 400
T = 0.15                     # espessura de parede

WALL, INK, MUTED, BLUE, OCHRE, RED = '#2c2c34', '#1d1d22', '#6b6b78', '#3a8fc9', '#c9a24a', '#c0392b'


def X(x): return round((x - XMIN) * S + MX, 1)
def Y(y): return round((YMAX - y) * S + MT, 1)
def pts(p): return ' '.join('%s,%s' % (X(a), Y(b)) for a, b in p)


def rect(x0, y0, x1, y1): return [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]


# ---------------- cômodos (polígonos internos) ----------------
ROOMS = {
    'sala': dict(nome='SALA', piso=40, poly=[(-1.1, -0.25), (-1.1, 4.55), (0, 4.55), (0, 7.2), (3.0, 7.2), (3.0, 3.65), (4.45, 3.65), (4.45, 2.5), (3.0, 2.5), (3.0, -0.25)]),
    'suite': dict(nome='QUARTO VOVÔ\nE VOVÓ', piso=40, poly=[(3.15, 3.8), (3.15, 7.2), (5.0, 7.2), (5.95, 6.25), (5.95, 3.8)]),
    'banho_suite': dict(nome='BANHO\nSUÍTE', piso=0, poly=[(6.1, 3.8), (6.1, 6.1), (8.0, 4.2), (8.0, 3.8)]),
    'quarto2': dict(nome='QUARTO\nLETÍCIA', piso=40, poly=rect(4.6, 0.9, 8.0, 3.65)),
    'banho_social': dict(nome='BANHO\nSOCIAL', piso=0, poly=rect(3.3, 0.6, 4.45, 2.35)),
    'cozinha': dict(nome='COZINHA', piso=30, poly=[(-3.2, 0.9), (-3.2, 7.2), (-2.05, 7.2), (-2.05, 4.55), (-1.25, 4.55), (-1.25, 0.9)]),
    'quarto_servico': dict(nome='QUARTO DE\nSERVIÇO', piso=40, poly=rect(-1.9, 4.7, -0.15, 7.2)),
    'lavabo': dict(nome='LAVABO', piso=0, poly=rect(0.05, -0.25, 1.3, 0.7)),
}
VARANDA = [(-1.75, 7.35), (-0.55, 8.55), (5.559, 8.55), (9.35, 4.759), (9.35, 0.75), (8.15, 0.75), (8.15, 4.262), (5.062, 7.35)]

# aberturas: (tipo, x0, y0, x1, y1, extra) no eixo da parede
#   porta: extra = (dobradiça 'a'|'b', lado da folha +1|-1)   janela / correr: extra = None
OPEN = [
    ('porta', -1.175, -0.2, -1.175, 0.65, ('a', +1), 'entrada'),
    ('porta', -0.025, -0.13, -0.025, 0.57, ('b', -1), 'lavabo'),
    ('porta', -1.175, 1.2, -1.175, 2.0, ('a', -1), 'cozinha'),
    ('porta', -1.975, 4.9, -1.975, 5.6, ('a', +1), 'quarto de serviço'),
    ('porta', 3.3, 3.725, 4.1, 3.725, ('a', +1), 'suíte'),
    ('porta', 6.025, 4.0, 6.025, 4.7, ('a', +1), 'banho suíte'),
    ('porta', 4.525, 2.8, 4.525, 3.55, ('b', +1), 'quarto 2'),
    ('porta', 3.5, 2.425, 4.2, 2.425, ('b', -1), 'banho social'),
    ('correr', 1.5, 7.275, 2.85, 7.275, None, 'sala → varanda'),
    ('correr', 3.6, 7.275, 4.8, 7.275, None, 'suíte → varanda'),
    ('correr', 8.075, 2.0, 8.075, 3.5, None, 'quarto 2 → varanda'),
    ('janela', 0.35, 7.275, 0.85, 7.275, None, 'janelinha sala'),
    ('janela', -1.7, 7.275, -0.85, 7.275, None, 'janela quarto de serviço'),
    ('janela', -0.6, 7.275, -0.3, 7.275, None, 'janelinha quarto de serviço'),
    ('janela', -3.0, 7.275, -2.25, 7.275, None, 'janela área de serviço'),
    ('janela', 8.075, 1.1, 8.075, 1.6, None, 'janelinha quarto 2'),
    ('janela', 6.5, 5.806, 6.95, 5.356, None, 'janela do box'),
]

o = []
A = o.append
A('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" font-family="Inter, Segoe UI, Helvetica, Arial, sans-serif">' % (W, H, W, H))
A('<defs>')
for n, sz in (('g40', 0.4), ('g30', 0.3)):
    p = sz * S
    A('<pattern id="%s" width="%s" height="%s" patternUnits="userSpaceOnUse" x="%s" y="%s"><path d="M %s 0 L 0 0 0 %s" fill="none" stroke="#c9c9d2" stroke-width="1"/></pattern>' % (n, p, p, X(0), Y(0.9), p, p))
A('<pattern id="gv" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M 30 0 L 0 0 0 30" fill="none" stroke="#dccfa8" stroke-width="1"/></pattern>')
A('<marker id="seta" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="%s"/></marker>' % INK)
A('</defs>')
A('<rect width="%d" height="%d" fill="#fbfaf7"/>' % (W, H))

# título
A('<text x="%d" y="46" font-size="30" font-weight="700" fill="%s">Croqui da planta · 1º andar · versão oficial</text>' % (MX, INK))
A('<text x="%d" y="78" font-size="16" fill="%s">Montado a partir dos vídeos e das fotos. Medidas aproximadas, pela contagem das lajotas (40 cm; 30 cm na cozinha). As medidas reais entram depois.</text>' % (MX, MUTED))

# varanda
A('<polygon points="%s" fill="#f4ecd6"/>' % pts(VARANDA))
A('<polygon points="%s" fill="url(#gv)"/>' % pts(VARANDA))

# paredes: contorno espesso por fora de cada cômodo, depois o piso por cima
def parede(r): A('<polygon points="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linejoin="miter"/>' % (pts(r['poly']), WALL, 2 * T * S))
def piso(r):
    A('<polygon points="%s" fill="#ffffff"/>' % pts(r['poly']))
    A('<polygon points="%s" fill="%s"/>' % (pts(r['poly']), 'url(#g%d)' % r['piso'] if r['piso'] else '#eef1f3'))
INTERNOS = ('lavabo',)
for k, r in ROOMS.items():
    if k not in INTERNOS: parede(r)
for k, r in ROOMS.items():
    if k not in INTERNOS: piso(r)
for k in INTERNOS: parede(ROOMS[k]); piso(ROOMS[k])

# guarda-corpos das varandas (vidro = azul fino, alvenaria = ocre grosso)
def linha(p, cor, w, dash=None):
    A('<polyline points="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round"%s/>' % (pts(p), cor, w, ' stroke-dasharray="%s"' % dash if dash else ''))
linha([(-1.75, 7.35), (-0.55, 8.55), (0.1, 8.55)], OCHRE, 9)
linha([(0.1, 8.55), (3.0, 8.55)], BLUE, 4)
linha([(3.0, 8.55), (5.559, 8.55), (9.35, 4.759), (9.35, 2.9)], OCHRE, 9)
linha([(9.35, 2.9), (9.35, 0.75), (8.15, 0.75)], BLUE, 4)

# aberturas
for tipo, x0, y0, x1, y1, extra, _ in OPEN:
    horiz = abs(y1 - y0) < 1e-6
    half = 0.1
    if not horiz and abs(x1 - x0) > 1e-6:          # abertura em parede inclinada
        A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="#ffffff" stroke-width="%s"/>' % (X(x0), Y(y0), X(x1), Y(y1), 2 * half * S))
        A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="5"/>' % (X(x0), Y(y0), X(x1), Y(y1), BLUE))
        continue
    if horiz: A('<rect x="%s" y="%s" width="%s" height="%s" fill="#ffffff"/>' % (X(x0), Y(y0 + half), (x1 - x0) * S, 2 * half * S))
    else: A('<rect x="%s" y="%s" width="%s" height="%s" fill="#ffffff"/>' % (X(x0 - half), Y(y1), 2 * half * S, (y1 - y0) * S))
    if tipo == 'porta':
        hinge, side = extra
        hx, hy = (x0, y0) if hinge == 'a' else (x1, y1)
        ex, ey = (x1, y1) if hinge == 'a' else (x0, y0)
        L = math.hypot(x1 - x0, y1 - y0)
        lx, ly = (hx, hy + side * L) if horiz else (hx + side * L, hy)      # ponta da folha aberta a 90°
        A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="3"/>' % (X(hx), Y(hy), X(lx), Y(ly), INK))
        cross = (ex - hx) * (ly - hy) - (ey - hy) * (lx - hx)               # sentido do arco na tela (y invertido)
        A('<path d="M %s %s A %s %s 0 0 %d %s %s" fill="none" stroke="%s" stroke-width="1.3" stroke-dasharray="4 4"/>' % (X(ex), Y(ey), L * S, L * S, 1 if cross > 0 else 0, X(lx), Y(ly), MUTED))
    else:
        cor = BLUE
        w = 7 if tipo == 'correr' else 5
        A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="%d"/>' % (X(x0), Y(y0), X(x1), Y(y1), cor, w))
        if tipo == 'correr':   # duas folhas
            if horiz: A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="#ffffff" stroke-width="2"/>' % (X(x0), Y(y0), X((x0 + x1) / 2), Y(y0)))
            else: A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="#ffffff" stroke-width="2"/>' % (X(x0), Y(y0), X(x0), Y((y0 + y1) / 2)))

# mobiliário fixo e louças
def box(x0, y0, x1, y1, fill='#e4e2dc', stroke='#8b8b95', dash=None, rx=3):
    A('<rect x="%s" y="%s" width="%s" height="%s" rx="%d" fill="%s" stroke="%s" stroke-width="1.5"%s/>' % (X(x0), Y(y1), (x1 - x0) * S, (y1 - y0) * S, rx, fill, stroke, ' stroke-dasharray="%s"' % dash if dash else ''))
def txt(x, y, s, size=13, cor=MUTED, weight=400, anchor='middle', rot=0):
    for k, line in enumerate(s.split('\n')):
        A('<text x="%s" y="%s" font-size="%d" font-weight="%d" fill="%s" text-anchor="%s" paint-order="stroke" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"%s>%s</text>' % (X(x), Y(y) + k * size * 1.2, size, weight, cor, anchor, ' transform="rotate(%d %s %s)"' % (rot, X(x), Y(y)) if rot else '', line))
def vaso(x, y, ang=0):
    A('<g transform="translate(%s %s) rotate(%d)"><rect x="-17" y="-30" width="34" height="14" rx="3" fill="#fff" stroke="#8b8b95" stroke-width="1.5"/><ellipse cx="0" cy="2" rx="15" ry="20" fill="#fff" stroke="#8b8b95" stroke-width="1.5"/></g>' % (X(x), Y(y), ang))
def pia(x, y, w=0.5, d=0.4):
    box(x - w / 2, y - d / 2, x + w / 2, y + d / 2, '#fff')
    A('<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="#eef1f3" stroke="#8b8b95" stroke-width="1.2"/>' % (X(x), Y(y), w * S * 0.3, d * S * 0.3))
def boxe(x0, y0, x1, y1):
    box(x0, y0, x1, y1, '#dfe9ee', BLUE, '5 4', 0)
    A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="1"/>' % (X(x0), Y(y0), X(x1), Y(y1), BLUE))

# cozinha
box(-3.2, 1.5, -2.6, 4.5); pia(-2.9, 3.6, 0.42, 0.5); txt(-2.9, 2.5, 'bancada', 11, MUTED, 400, 'middle', -90)
box(-3.2, 0.9, -1.95, 1.5); txt(-2.55, 1.15, 'armário', 11)
box(-2.95, 6.75, -2.4, 7.15, '#fff'); txt(-2.67, 6.5, 'tanque', 11)
txt(-2.62, 5.9, 'ÁREA DE\nSERVIÇO', 12, INK, 600)
# quarto de serviço
box(-0.75, 4.75, -0.2, 7.15); txt(-0.47, 5.95, 'armários', 11, MUTED, 400, 'middle', -90)
# lavabo
vaso(0.62, 0.38, 0); pia(1.12, 0.02, 0.3, 0.36)
# banho social
pia(3.58, 1.42, 0.46, 0.4); vaso(4.14, 1.38, 90); boxe(3.3, 0.6, 4.45, 1.05)
# banho suíte
pia(7.55, 4.03, 0.5, 0.4); vaso(6.85, 4.14, 180)
A('<polygon points="%s" fill="#dfe9ee" stroke="%s" stroke-width="1.5" stroke-dasharray="5 4"/>' % (pts([(6.1, 5.0), (6.1, 6.1), (7.2, 5.0)]), BLUE))
# sala: console, luminária do jantar
box(2.72, 6.2, 3.0, 6.85); txt(2.3, 6.55, 'console', 11)
# suíte: ar-condicionado na parede inclinada
txt(5.2, 6.55, 'ar-cond.', 11, MUTED, 400, 'middle', 45)
# quarto 2: parede com papel de parede
linha([(4.7, 3.6), (7.9, 3.6)], '#8e44ad', 3, '2 5'); txt(6.3, 3.36, 'papel de parede', 11, '#8e44ad')

# escada em L (foto da sala + vídeo): 1º lance encostado na parede dos quartos, vira no canto e sobe para o oeste
# encostada na parede do fundo, por cima do lavabo e do hall de entrada
ST = '#8b8b95'
def seg(x0, y0, x1, y1, dash=None, op=1.0, w=1.3):
    A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="%s" stroke-opacity="%s"%s/>' % (X(x0), Y(y0), X(x1), Y(y1), ST, w, op, ' stroke-dasharray="%s"' % dash if dash else ''))
box(2.1, 0.85, 2.98, 2.45, '#f1efe9', ST, None, 0)                 # 1º lance
for k in range(1, 5): seg(2.1, 2.45 - k * 0.32, 2.98, 2.45 - k * 0.32)
box(2.1, -0.23, 2.98, 0.85, '#f1efe9', ST, None, 0)                # canto em leque
seg(2.1, 0.85, 2.98, 0.3); seg(2.1, 0.85, 2.55, -0.23)
box(1.45, -0.23, 2.1, 0.85, '#f1efe9', ST, None, 0)                # começo do 2º lance
seg(1.775, -0.23, 1.775, 0.85)
for k in range(1, 9): seg(1.45 - k * 0.29, -0.23, 1.45 - k * 0.29, 0.83, '4 5', 0.6, 1.1)   # degraus por cima do lavabo e do hall
seg(-0.1, 0.85, -1.08, 0.85, '6 5', 0.8, 1.4)                                               # borda da escada sobre o hall
A('<path d="M %s %s L %s %s L %s %s" fill="none" stroke="%s" stroke-width="2" marker-end="url(#seta)"/>' % (X(2.55), Y(2.36), X(2.55), Y(0.31), X(1.55), Y(0.31), INK))
txt(0.85, 1.5, 'ESCADA', 12, INK, 700)
txt(0.85, 1.3, 'sobe em L, por cima do lavabo e do hall', 11, MUTED, 500)

# nomes e medidas
def nome(x, y, a, b, size=17):
    txt(x, y, a, size, INK, 700)
    if b: txt(x, y - 0.24 * (a.count('\n') + 1) - 0.02, b, 13, MUTED, 500)
nome(1.2, 4.0, 'SALA', '≈ 7,4 m de comprimento', 20)
txt(1.2, 3.52, '4,1 m no fundo · 3,0 m na frente', 12, MUTED, 500)
txt(-0.6, 1.08, 'HALL', 11, INK, 700)
txt(3.72, 3.12, 'circulação', 11, MUTED, 500)
nome(4.5, 5.6, 'QUARTO VOVÔ\nE VOVÓ', '≈ 2,8 × 3,4 m', 13)
txt(6.75, 4.78, 'BANHO SUÍTE', 10, INK, 700)
nome(6.3, 2.35, 'QUARTO\nLETÍCIA', '≈ 3,4 × 2,8 m', 15)
txt(3.87, 2.12, 'BANHO SOCIAL', 10, INK, 700)
nome(-1.95, 3.1, 'COZINHA', '≈ 2,0 × 3,7 m', 15)
nome(-1.35, 6.2, 'QUARTO DE\nSERVIÇO', '≈ 1,8 × 2,5 m', 12)
txt(0.45, -0.1, 'LAVABO', 9, INK, 700)
txt(0.65, -0.62, 'lavabo embaixo da escada, de frente para a porta de entrada', 11, MUTED, 500)
txt(1.5, 7.92, 'VARANDA', 14, INK, 700)
txt(8.72, 2.3, 'VARANDA', 13, INK, 700, 'middle', -90)
txt(7.35, 6.0, 'VARANDA', 13, INK, 700, 'middle', 45)
txt(-2.45, 0.37, 'ENTRADA', 12, INK, 700)
txt(-2.45, -0.02, 'corredor do prédio', 11, MUTED, 500)
A('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="2" marker-end="url(#seta)"/>' % (X(-2.0), Y(0.22), X(-1.32), Y(0.22), INK))
txt(1.55, 8.67, 'guarda-corpo de vidro', 11, BLUE)
txt(4.2, 8.67, 'mureta', 11, '#8a6d1f')
txt(1.9, 9.0, '↑ vista: árvores e a casa antiga', 12, MUTED, 500)
txt(9.75, 2.3, 'vista: avenida e posto →', 12, MUTED, 500, 'middle', -90)

# pontos a confirmar
def duvida(n, x, y):
    A('<circle cx="%s" cy="%s" r="15" fill="%s"/>' % (X(x), Y(y), RED))
    A('<text x="%s" y="%s" font-size="17" font-weight="700" fill="#fff" text-anchor="middle">%d</text>' % (X(x), Y(y) + 6, n))
duvida(1, -1.2, 5.3)
duvida(2, -0.55, 3.9)
duvida(3, 8.25, 5.05)

# escala gráfica
bx, by = 6.6, -0.7
for k in range(3):
    A('<rect x="%s" y="%s" width="%s" height="10" fill="%s" stroke="%s" stroke-width="1"/>' % (X(bx + k), Y(by), S, INK if k % 2 == 0 else '#fff', INK))
for k in range(4): txt(bx + k, by - 0.28, '%d m' % k if k else '0', 12, INK, 500)
txt(bx + 1.5, by + 0.14, 'escala aproximada', 11)

# legenda
ly = MT + PLAN_H + 26
A('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="#d9d6cd" stroke-width="1.5"/>' % (MX, ly - 16, W - MX, ly - 16))
A('<text x="%d" y="%d" font-size="19" font-weight="700" fill="%s">Pontos a confirmar</text>' % (MX, ly + 14, INK))
dv = ['Quarto de serviço (com armários): no vídeo a entrada é pela área de serviço. Ele tem outra porta? A janela dele dá para a varanda?',
      'Sala: pela foto ela é mais larga no fundo, do lado da TV (≈ 4,1 m), e mais estreita perto da varanda (≈ 3,0 m), por causa do quarto de serviço. É isso?',
      'Varanda: faixa única, com três faces e a mesma largura, dá para andar da sala até o Quarto Letícia. O ângulo dos cantos eu ajusto quando chegar a foto de fora.']
for k, t in enumerate(dv):
    yy = ly + 50 + k * 34
    A('<circle cx="%d" cy="%d" r="13" fill="%s"/><text x="%d" y="%d" font-size="15" font-weight="700" fill="#fff" text-anchor="middle">%d</text>' % (MX + 13, yy - 5, RED, MX + 13, yy, k + 1))
    A('<text x="%d" y="%d" font-size="15.5" fill="%s">%s</text>' % (MX + 38, yy, INK, t))
ty = ly + 50 + 3 * 34 + 26
A('<text x="%d" y="%d" font-size="19" font-weight="700" fill="%s">Medidas estimadas pelas lajotas</text>' % (MX, ty, INK))
tab = [('Sala', 'foto e vídeo', '≈ 7,4 m de comprimento; 4,1 m no fundo e 3,0 m na frente'), ('Quarto Vovô e Vovó (suíte)', '7 × 8½ lajotas de 40', '≈ 2,8 × 3,4 m'),
       ('Quarto Letícia', '8½ × 7 de 40', '≈ 3,4 × 2,8 m'), ('Cozinha', '6½ × 12 de 30', '≈ 2,0 × 3,7 m'),
       ('Área de serviço', '4 × 8½ de 30', '≈ 1,2 × 2,6 m'), ('Quarto de serviço', '4½ × 6 de 40', '≈ 1,8 × 2,5 m'),
       ('Hall e lavabo', 'estimado', 'hall ≈ 1,0 × 1,1 m · lavabo ≈ 1,25 × 0,95 m'), ('Varanda', 'estimada', '≈ 1,2 m de largura em toda a volta')]
colw = (W - 2 * MX) / 2
for k, (a, b, c) in enumerate(tab):
    cx = MX + (k % 2) * colw; cy = ty + 32 + (k // 2) * 28
    A('<text x="%d" y="%d" font-size="15" fill="%s"><tspan font-weight="700">%s</tspan><tspan fill="%s">  ·  %s  ·  </tspan><tspan font-weight="600">%s</tspan></text>' % (cx, cy, INK, a, MUTED, b, c))
A('<text x="%d" y="%d" font-size="14" fill="%s">A contagem foi feita em quadros de vídeo em movimento, então cada medida pode variar em 1 ou 2 lajotas (40 a 80 cm). As medidas reais substituem estas.</text>' % (MX, ty + 32 + 4 * 28 + 14, MUTED))
A('</svg>')

open(os.path.join(HERE, 'planta_1andar.svg'), 'w', encoding='utf-8').write('\n'.join(o))
json.dump({'unidade': 'm', 'versao': 3, 'andar': 1, 'oficial': True, 'aproximado': True, 'parede': T,
           'comodos': {k: {'nome': v['nome'].replace('\n', ' '), 'lajota_cm': v['piso'] or None, 'contorno': v['poly']} for k, v in ROOMS.items()},
           'varanda': VARANDA,
           'aberturas': [{'tipo': t, 'de': [x0, y0], 'ate': [x1, y1], 'nome': nm} for t, x0, y0, x1, y1, _, nm in OPEN]},
          open(os.path.join(HERE, 'planta_1andar.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok', W, H)

"""Exporta a geometria da logo em partes separadas (para animar), um arquivo por formato:
geometria_16x9.json (1920x1080) e geometria_9x16.json (1080x1920, Reels e Stories).

Usa as mesmas funções de chapa-florescer/fonte/brand.py que geram a logo oficial,
com o layout de lockup_v, para o quadro final ser idêntico à assinatura vertical.
"""
import json
import math
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, '..'))
import brand as B  # noqa: E402
import mock  # noqa: E402
from brand import f, P, pol  # noqa: E402

# W, H: quadro (px). SW: largura do símbolo no quadro final (px).
# SUBIR: quanto o bloco (assinatura + slogan) fica acima do centro, longe da legenda e dos botões do Instagram.
FORMATOS = {
    '16x9': dict(W=1920, H=1080, SW=380, SUBIR=0),
    '9x16': dict(W=1080, H=1920, SW=520, SUBIR=70),
}


def qlen(p0, c, p1, n=200):
    L = 0
    prev = p0
    for k in range(1, n + 1):
        t = k / n
        x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0]
        y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]
        L += math.hypot(x - prev[0], y - prev[1])
        prev = (x, y)
    return L


def circle_d(cx, cy, r):
    return 'M%s %sa%s %s 0 1 0 %s 0a%s %s 0 1 0 %s 0Z' % (f(cx - r), f(cy), f(r), f(r), f(2 * r), f(r), f(r), f(-2 * r))


# --- tépalas (pétalas): uma por vez, cada uma com as suas pintas (furos, evenodd) ---
tepals = []
for k, th in enumerate(B.ANG):
    outer = (k % 2 == 0)
    d, spots = B.tepal(th + 3, 55 if outer else 50, 14 if outer else 11.5, spots=True)
    for (c, r) in spots:
        d += circle_d(c[0], c[1], r)
    tepals.append({'d': d, 'ang': th + 3, 'outer': outer})

# --- estames: curva + antera, e o miolo; com as formas de recorte (máscara) ---
stamens = []
center = None
for it in B.stamen_paths(True):
    if it[0] == 'curve':
        p0, c, p1 = it[1], it[2], it[3]
        stamens.append({'d': 'M%sQ%s %s' % (P(p0), P(c), P(p1)), 'len': qlen(p0, c, p1),
                        'tip': [p1[0], p1[1]]})
    elif it[0] == 'anther':
        stamens[-1]['anther'] = {'cx': it[1], 'cy': it[2], 'rot': it[3] + 62}
    else:
        center = {'r': it[3]}

# --- as seis pessoas: corpo + cabeça, cada uma separada ---
figures = []
for th in B.ANG:
    hx, hy = B.head(th)
    figures.append({'ang': th, 'body': B.body_path(th), 'head': [hx, hy, B.HEAD_R]})


# --- letras: cada glifo separado, já na posição final (px) ---
def glyphs(txt, key, size, x, y, anchor='start', track=0):
    ft = B.font(key)
    cmap = ft.getBestCmap()
    gs = ft.getGlyphSet()
    hm = ft['hmtx']
    upm = ft['head'].unitsPerEm
    sc = size / upm
    wtot = B.text_width(txt, key, size, track)
    if anchor == 'middle':
        x -= wtot / 2
    elif anchor == 'end':
        x -= wtot
    out = []
    for ch in txt:
        g = cmap.get(ord(ch)) or cmap.get(32)
        adv = hm[g][0] * sc
        if ch != ' ':
            pen = B.SVGPathPen(gs, ntos=lambda v: ('%.2f' % v).rstrip('0').rstrip('.'))
            tp = B.TransformPen(pen, (sc, 0, 0, -sc, x, y))
            gs[g].draw(tp)
            out.append({'ch': ch, 'd': pen.getCommands(), 'x': x, 'adv': adv, 'base': y, 'size': size})
        x += adv + track
    return out


def exportar(nome, W, H, SW, SUBIR):
    k = SW / 380                       # o slogan cresce junto com a assinatura
    SLOGAN_GAP = 98 * k                # da linha de base de "Florescer" à linha de base do slogan
    SLOGAN_SIZE = 45 * k
    total = SW * 1.38 + SLOGAN_GAP
    TOP = (H - total) / 2 - SUBIR
    CX = W / 2
    SYM_CY = TOP + SW / 2
    SCALE = SW / 224                   # unidades do símbolo -> px

    chapa = glyphs('CHAPA', 'ar600', SW * 0.068, CX, TOP + SW * 1.10, 'middle', SW * 0.032)
    florescer = glyphs('Florescer', 'fr900i', SW * 1.38 * 0 + SW * 0.27, CX, TOP + SW * 1.38, 'middle', 0)

    # slogan no padrão do adesivo da marca: JUNTOS A GENTE (Archivo condensada) + floresce. (Fraunces itálica, pólen)
    s1, s2 = 'JUNTOS A GENTE', 'floresce.'
    k1, k2 = 'arc800', 'fr900i'
    tr1 = 2.0 * k
    w1 = B.text_width(s1, k1, SLOGAN_SIZE, tr1)
    w2 = B.text_width(s2, k2, SLOGAN_SIZE * 1.05)
    gap = SLOGAN_SIZE * 0.32
    x0 = CX - (w1 + gap + w2) / 2
    sy = TOP + SW * 1.38 + SLOGAN_GAP
    slogan = ([dict(g, color='cream') for g in glyphs(s1, k1, SLOGAN_SIZE, x0, sy, 'start', tr1)] +
              [dict(g, color='pollen') for g in glyphs(s2, k2, SLOGAN_SIZE * 1.05, x0 + w1 + gap, sy, 'start', 0)])

    geo = {
        'W': W, 'H': H, 'symbol': {'cx': CX, 'cy': SYM_CY, 'scale': SCALE, 'w': SW},
        'colors': {'red': B.RED, 'wine': B.WINE, 'cream': B.CREAM, 'pollen': B.POLLEN, 'rose': B.ROSE},
        'tepals': tepals, 'stamens': stamens, 'center': center, 'figures': figures,
        'chapa': chapa, 'florescer': florescer, 'slogan': slogan,
        'slogan_line': {'x0': x0, 'x1': x0 + w1 + gap + w2, 'base': sy},
    }
    json.dump(geo, open(os.path.join(AQUI, 'geometria_%s.json' % nome), 'w'))

    # referência: a assinatura oficial no mesmo layout, para conferir o quadro final
    ref = '<rect width="%d" height="%d" fill="%s"/>' % (W, H, B.RED) + mock.lockup_v(CX, TOP, SW, B.CREAM, B.POLLEN)
    open(os.path.join(AQUI, 'referencia_%s.svg' % nome), 'w').write(B.svg(W, H, ref))
    print(nome, 'ok', len(tepals), len(stamens), len(figures), len(chapa), len(florescer), len(slogan),
          'top', round(TOP, 1), 'sym_cy', round(SYM_CY, 1), 'slogan base', round(sy, 1),
          'slogan x', round(x0, 1), '-', round(x0 + w1 + gap + w2, 1))


for nome, fm in FORMATOS.items():
    exportar(nome, **fm)

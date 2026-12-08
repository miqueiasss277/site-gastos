"""Peças da versão 2 da coleção: adesivos e cartela, copos, leques e fundos com os grafismos.

Cada função devolve um SVG bruto (pode ter máscaras e contornos);
arte_final.py achata, recorta e grava a arte-final.
"""
import math
import random

import mock as mk
from brand import f, text_el, arc_text, pol, ring_paths, text_width

RED, CREAM, WINE, POLLEN, ROSE = mk.RED, mk.CREAM, mk.WINE, mk.POLLEN, mk.ROSE
OFF = '#F3ECDD'
MAGENTA = '#FF00FF'   # cor de exibição das linhas de corte (CutContour / faca)


def svg_mm(wmm, hmm, vb, body, title=''):
    t = '<title>%s</title>' % title if title else ''
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" '
            'width="%smm" height="%smm" viewBox="%s">%s%s</svg>\n' % (f(wmm), f(hmm), vb, t, body))


# ------------------------------------------------------------------ adesivos
# unidade = 0,2 mm (cada adesivo na sua própria caixa)

def circ(cx, cy, r):
    return 'M%s %sa%s %s 0 1 0 %s 0a%s %s 0 1 0 %s 0Z' % (f(cx - r), f(cy), f(r), f(r), f(2 * r), f(r), f(r), f(-2 * r))


def border(d, w):
    """borda branca de 2 mm por fora da forma (traço de 4 mm centrado)."""
    return '<path d="%s" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="%s" stroke-linejoin="round"/>' % (d, f(w))


def seal(cx, cy, R, bg, fg, acc):
    s = '<circle cx="%s" cy="%s" r="%s" fill="%s"/>' % (f(cx), f(cy), f(R), bg)
    s += '<g transform="translate(%s %s)">' % (f(cx), f(cy))
    s += '<circle r="%s" fill="none" stroke="%s" stroke-width="%s"/>' % (f(R * 0.9), fg, f(R * 0.025))
    s += arc_text('CHAPA FLORESCER', 'ar800', R * 0.15, R * 0.70, -90, fg, R * 0.035)
    s += arc_text('GRÊMIO ESTUDANTIL', 'ar600', R * 0.11, R * 0.70 + R * 0.11 * 0.72, 90, fg, R * 0.03, outside=False)
    for a in (180, 0):
        x, y = pol(R * 0.74, a)
        s += '<circle cx="%s" cy="%s" r="%s" fill="%s"/>' % (f(x), f(y), f(R * 0.03), acc)
    s += mk.symbol(0, 0, R * 1.05, fg, acc) + '</g>'
    return s


def stickers():
    """[(nome, largura, altura, marcação)] em unidades de 0,2 mm."""
    out = []
    B = 10
    out.append(('simbolo', 240, 240, border(circ(120, 120, 105), B * 2) +
                '<circle cx="120" cy="120" r="105" fill="%s"/>' % RED + mk.symbol(120, 120, 190, CREAM, POLLEN)))
    pill = 'M75 15 H295 a55 55 0 0 1 0 110 H75 a55 55 0 0 1 0 -110Z'
    out.append(('florescer', 370, 140, border(pill, B * 2) + '<path d="%s" fill="%s"/>' % (pill, RED) +
                mk.wordmark(185, 92, 64, CREAM)))
    lil = mk.lily(135, 135, 230, POLLEN, RED, rotate=-6)
    lsil = mk.lily(135, 135, 230, '#000', rotate=-6, detail=False).replace(
        'fill="#000"', 'fill="#FFFFFF" stroke="#FFFFFF" stroke-width="%s" stroke-linejoin="round"' % f(16 / 2.05 * 1.25))
    out.append(('lirio-polen', 270, 270, lsil + lil))
    bub = 'M48 15 H258 a28 28 0 0 1 28 28 V125 a28 28 0 0 1 -28 28 H108 L68 190 L76 153 H48 a28 28 0 0 1 -28 -28 V43 a28 28 0 0 1 28 -28Z'
    out.append(('eu-floresco', 306, 205, border(bub, B * 2) + '<path d="%s" fill="%s"/>' % (bub, CREAM) +
                text_el('eu floresço!', 'fr900i', 44, 153, 98, RED, 'middle') +
                text_el('CHAPA FLORESCER', 'ar600', 10, 153, 130, RED, 'middle', 3)))
    out.append(('selo', 220, 220, border(circ(110, 110, 95), B * 2) + seal(110, 110, 95, CREAM, RED, POLLEN)))
    rr = 'M49 15 H151 a34 34 0 0 1 34 34 V161 a34 34 0 0 1 -34 34 H49 a34 34 0 0 1 -34 -34 V49 a34 34 0 0 1 34 -34Z'
    out.append(('lirio-rosa', 200, 210, border(rr, B * 2) + '<path d="%s" fill="%s"/>' % (rr, ROSE) +
                mk.lily(100, 105, 150, RED, POLLEN, rotate=8)))
    rect = 'M25 15 H425 a10 10 0 0 1 10 10 V125 a10 10 0 0 1 -10 10 H25 a10 10 0 0 1 -10 -10 V25 a10 10 0 0 1 10 -10Z'
    out.append(('slogan', 450, 150, border(rect, B * 2) + '<path d="%s" fill="%s"/>' % (rect, WINE) +
                text_el('JUNTOS A GENTE', 'arc800', 46, 225, 70, CREAM, 'middle', 2) +
                text_el('floresce.', 'fr900i', 46, 225, 117, POLLEN, 'middle')))
    sc = 190 / 224
    rsil = ('<g transform="translate(115 115) scale(%s)"><path fill-rule="evenodd" d="%s" fill="#FFFFFF" '
            'stroke="#FFFFFF" stroke-width="%s" stroke-linejoin="round"/></g>' % (f(sc), ring_paths(), f(20 / sc)))
    out.append(('roda', 230, 230, rsil + mk.ring_only(115, 115, 190, RED)))
    return out


# posição de cada adesivo na cartela de 900 x 750 unidades (180 x 150 mm)
POS = {'simbolo': (25, 25), 'florescer': (285, 75), 'selo': (670, 35), 'eu-floresco': (25, 290),
       'lirio-polen': (345, 255), 'lirio-rosa': (660, 290), 'slogan': (25, 565), 'roda': (580, 520)}


def sticker_svg(name, w, h, body):
    return svg_mm(w * 0.2, h * 0.2, '0 0 %s %s' % (w, h), body)


def cartela_bruta(title):
    body = ''
    for name, w, h, m in stickers():
        x, y = POS[name]
        body += '<g transform="translate(%s %s) scale(0.2)">%s</g>' % (f(x * 0.2), f(y * 0.2), m)
    return svg_mm(180, 150, '0 0 180 150', body, title)


# ------------------------------------------------------------------ copos
# unidade = 1 mm; prancheta folgada, arte_final.py recorta no limite da arte

def copo_bruto(kind, title):
    if kind == 'vermelho':
        # símbolo reduzido: silk em superfície curva não segura os estames finos
        b = mk.symbol(75, 22, 34, CREAM, None, detail=False)
        fs = 19
        tw = text_width('FLORESCER', 'arc800', fs, 1.2)
        b += '<g transform="translate(75 %s) rotate(-90)">%s</g>' % (
            f(48 + tw / 2 + 2), text_el('FLORESCER', 'arc800', fs, 0, fs * 0.36, CREAM, 'middle', 1.2))
        return svg_mm(150, 160, '0 0 150 160', b, title)
    b = mk.lily(75, 26, 40, RED, None)
    for i, l in enumerate(['Juntos', 'a gente', 'floresce.']):
        b += text_el(l, 'fr900i', 11.5, 75, 62 + i * 12.5, RED, 'middle', 0)
    b += ''.join('<circle cx="%s" cy="104" r="0.9" fill="%s"/>' % (f(66 + i * 3.6), RED) for i in range(6))
    return svg_mm(150, 120, '0 0 150 120', b, title)


# ------------------------------------------------------------------ leques
# unidade = 1 mm, origem no eixo (pino) do leque

FA0, FA1 = -165, -15
FR0, FR1 = 88, 232
CORTE = (FR0, FR1 + 6, FA0 - 1, FA1 + 1)            # formato do tecido: 88 a 238 mm, -166° a -14°
SANGRIA = (FR0 - 3, FR1 + 6 + 3, FA0 - 1 - 2.1, FA1 + 1 + 2.1)   # 3 mm para fora em toda a volta


def sector(r0, r1, a0, a1):
    p0 = pol(r1, a0)
    p1 = pol(r1, a1)
    q1 = pol(r0, a1)
    q0 = pol(r0, a0)
    large = 1 if (a1 - a0) > 180 else 0
    return 'M%s %sA%s %s 0 %d 1 %s %sL%s %sA%s %s 0 %d 0 %s %sZ' % (
        f(p0[0]), f(p0[1]), f(r1), f(r1), large, f(p1[0]), f(p1[1]), f(q1[0]), f(q1[1]),
        f(r0), f(r0), large, f(q0[0]), f(q0[1]))


def sector_bounds(r0, r1, a0, a1):
    pts = []
    for k in range(361):
        a = a0 + (a1 - a0) * k / 360
        pts += [pol(r0, a), pol(r1, a)]
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def leque_bruto(kind, title):
    d_bleed = sector(*SANGRIA)
    if kind == 'creme':
        o = '<path d="%s" fill="%s"/>' % (d_bleed, OFF)
        o += mk.lily(0, -168, 112, RED, POLLEN, rotate=0)
        o += text_el('Florescer', 'fr900i', 30, 0, -102, RED, 'middle', 0)
        for k in range(60):
            a = FA0 + 4 + k * (FA1 - FA0 - 8) / 59
            x, y = pol(FR1 - 12, a)
            o += '<circle cx="%s" cy="%s" r="1.3" fill="%s"/>' % (f(x), f(y), POLLEN)
    else:
        o = '<path d="%s" fill="%s"/>' % (d_bleed, RED)
        o += arc_text('JUNTOS A GENTE FLORESCE', 'fr900i', 27, 190, -90, CREAM, 0.6)
        o += arc_text('CHAPA FLORESCER · GRÊMIO ESTUDANTIL', 'ar600', 8.5, 108, -90, POLLEN, 1.6)
        for a in range(-150, -25, 18):
            x, y = pol(150, a)
            o += mk.figure(x, y, 26, CREAM, rotate=a + 90)
        rnd = random.Random(3)
        for k in range(40):
            a = rnd.uniform(FA0 + 5, FA1 - 5)
            r = rnd.uniform(120, 175)
            x, y = pol(r, a)
            o += '<circle cx="%s" cy="%s" r="%s" fill="%s"/>' % (f(x), f(y), f(rnd.choice([1.2, 1.7, 2.2])), POLLEN)
    x0, y0, x1, y1 = sector_bounds(*SANGRIA)
    body = '<defs><clipPath id="sangria"><path d="%s"/></clipPath></defs><g clip-path="url(#sangria)">%s</g>' % (d_bleed, o)
    body += '<g id="faca"><path fill="none" stroke="%s" stroke-width="0.25" d="%s"/></g>' % (MAGENTA, sector(*CORTE))
    vb = '%s %s %s %s' % (f(x0), f(y0), f(x1 - x0), f(y1 - y0))
    return svg_mm(x1 - x0, y1 - y0, vb, body, title)


# ------------------------------------------------------------------ grafismos
# fundos 1080 x 1920 px (formato story; recortar para post 4:5 ou 1:1 no Canva).
# Mesmas regras das amostras do slide de grafismos, ampliadas 1,6875x.

GW, GH = 1080, 1920
GS = GW / 640


def grafismo_bruto(nome, title):
    s = GS
    if nome == 'multidao':
        bg, o = RED, ''
        for j in range(-1, int(GH / (80 * s)) + 2):
            for i in range(-1, 9):
                x = 40 * s + i * 80 * s + (40 * s if j % 2 else 0)
                y = 40 * s + j * 80 * s
                o += mk.figure(x, y, 52 * s, CREAM, rotate=(i * 60 + j * 30) % 360)
    elif nome == 'jardim':
        bg, o = OFF, ''
        for j in range(-1, int(GH / (100 * s)) + 2):
            for i in range(-1, 7):
                x = 50 * s + i * 110 * s + (55 * s if j % 2 else 0)
                y = 50 * s + j * 100 * s
                o += mk.lily(x, y, 86 * s, RED, POLLEN, rotate=(i * 23 + j * 41) % 60)
    elif nome == 'polen':
        bg, o = WINE, ''
        rnd = random.Random(6)
        for k in range(int(260 * GW * GH / (640 * 400) / s ** 2)):
            x, y = rnd.uniform(-10, GW + 10), rnd.uniform(-10, GH + 10)
            r = rnd.choice([2.2, 3, 3.8, 5]) * s
            o += '<circle cx="%s" cy="%s" r="%s" fill="%s"/>' % (f(x), f(y), f(r), rnd.choice([POLLEN, POLLEN, CREAM]))
    elif nome == 'recorte':
        bg = POLLEN
        o = mk.symbol(800, 1480, 1250, RED) + mk.symbol(150, 260, 640, RED)
    else:
        raise ValueError(nome)
    body = ('<defs><clipPath id="quadro"><rect width="%d" height="%d"/></clipPath></defs>'
            '<g clip-path="url(#quadro)"><rect width="%d" height="%d" fill="%s"/>%s</g>' % (GW, GH, GW, GH, bg, o))
    t = '<title>%s</title>' % title if title else ''
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" '
            'width="%d" height="%d" viewBox="0 0 %d %d">%s%s</svg>\n' % (GW, GH, GW, GH, t, body))

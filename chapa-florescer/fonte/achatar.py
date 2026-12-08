#!/usr/bin/env python3
"""Achata um SVG da Chapa Florescer para arte-final.

O que faz:
  - converte máscaras, recortes (clip-path), contornos (stroke) e tracejados
    em formas preenchidas;
  - junta tudo o que tem a mesma cor em uma única forma composta;
  - vaza as cores umas das outras (knockout): nenhuma cor fica por baixo de outra;
  - resolve transparência sobre cor chapada (ex.: linha creme a 35% sobre vinho
    vira uma cor sólida);
  - remove guias (#00AEEF) e efeitos de filtro (sombras, granulado), que não
    são impressos.

O resultado abre igual no Illustrator, Corel, Inkscape e Canva, com um grupo
(camada) por cor. Medidas físicas (width/height em mm) e viewBox são mantidas.

Grupos com id "CutContour" ou "faca" são copiados sem alteração: são linhas de
corte e precisam continuar como contorno fino.

Uso:
  python3 achatar.py entrada.svg saida.svg
  python3 achatar.py --no-lugar arquivo1.svg arquivo2.svg ...

Requer: skia-pathops e fontTools (pip install skia-pathops fonttools).
"""
import sys
import re
import math
import copy
import xml.etree.ElementTree as ET

import pathops
from pathops import Path, PathOp, FillType, LineCap, LineJoin
from fontTools.svgLib.path import parse_path
from fontTools.pens.svgPathPen import SVGPathPen

NS = 'http://www.w3.org/2000/svg'
GUIDE = '#00AEEF'
PASSTHROUGH = ('CutContour', 'faca')
NOMES = {
    '#7A0A12': 'vermelho', '#3D0408': 'vinho', '#E9DAB0': 'creme',
    '#F2A23A': 'polen', '#F1C9C1': 'rosa', '#F3ECDD': 'off-white',
    '#EADFC9': 'papel', '#C8641E': 'polen-escuro', '#FFFFFF': 'branco',
    '#000000': 'preto',
}
NAMED = {'white': '#FFFFFF', 'black': '#000000', 'red': '#FF0000',
         'none': None, 'transparent': None}

# ---------------------------------------------------------------- helpers

def tag(el):
    return el.tag.split('}')[-1]


def mul(a, b):
    """SVG matrix product a·b (a applied after b)."""
    a0, a1, a2, a3, a4, a5 = a
    b0, b1, b2, b3, b4, b5 = b
    return (a0 * b0 + a2 * b1, a1 * b0 + a3 * b1,
            a0 * b2 + a2 * b3, a1 * b2 + a3 * b3,
            a0 * b4 + a2 * b5 + a4, a1 * b4 + a3 * b5 + a5)


IDENT = (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)


def parse_transform(s):
    m = IDENT
    for name, args in re.findall(r'([a-zA-Z]+)\s*\(([^)]*)\)', s or ''):
        v = [float(x) for x in re.split(r'[\s,]+', args.strip()) if x]
        if name == 'translate':
            t = (1, 0, 0, 1, v[0], v[1] if len(v) > 1 else 0)
        elif name == 'scale':
            t = (v[0], 0, 0, v[1] if len(v) > 1 else v[0], 0, 0)
        elif name == 'rotate':
            a = math.radians(v[0])
            c, s_ = math.cos(a), math.sin(a)
            t = (c, s_, -s_, c, 0, 0)
            if len(v) == 3:
                t = mul(mul((1, 0, 0, 1, v[1], v[2]), t), (1, 0, 0, 1, -v[1], -v[2]))
        elif name == 'matrix':
            t = tuple(v)
        elif name == 'skewX':
            t = (1, 0, math.tan(math.radians(v[0])), 1, 0, 0)
        elif name == 'skewY':
            t = (1, math.tan(math.radians(v[0])), 0, 1, 0, 0)
        else:
            raise ValueError('transform desconhecido: ' + name)
        m = mul(m, t)
    return m


def color(v):
    if v is None:
        return None
    v = v.strip()
    if v in NAMED:
        return NAMED[v]
    if v.startswith('url('):
        raise ValueError('degradê/padrão não suportado: ' + v)
    if v.startswith('#'):
        h = v[1:]
        if len(h) == 3:
            h = ''.join(c * 2 for c in h)
        return '#' + h.upper()
    m = re.match(r'rgb\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)\s*\)', v)
    if m:
        return '#%02X%02X%02X' % tuple(int(x) for x in m.groups())
    raise ValueError('cor desconhecida: ' + v)


def blend(top, bottom, a):
    t = [int(top[i:i + 2], 16) for i in (1, 3, 5)]
    b = [int(bottom[i:i + 2], 16) for i in (1, 3, 5)]
    return '#%02X%02X%02X' % tuple(round(a * x + (1 - a) * y) for x, y in zip(t, b))


def luminance(c):
    r, g, b = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


INHERITED = ('fill', 'fill-rule', 'fill-opacity', 'stroke', 'stroke-width',
             'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit',
             'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity',
             'clip-rule', 'visibility')


def own_style(el):
    st = dict(el.attrib)
    if 'style' in st:
        for decl in st.pop('style').split(';'):
            if ':' in decl:
                k, v = decl.split(':', 1)
                st[k.strip()] = v.strip()
    return st


def num(v, default=0.0):
    if v is None:
        return default
    return float(re.sub(r'(px|mm)$', '', str(v).strip()))


def is_empty(p):
    return p is None or len(list(p.verbs)) == 0


class ClosingPen:
    """Repassa para outro pen fechando subcaminhos abertos (preenchimento)."""

    def __init__(self, pen, close):
        self.pen, self.close = pen, close
        self.open = False

    def moveTo(self, p):
        if self.open:
            self._end()
        self.pen.moveTo(p)
        self.open = True

    def lineTo(self, p):
        self.pen.lineTo(p)

    def curveTo(self, *pts):
        self.pen.curveTo(*pts)

    def qCurveTo(self, *pts):
        self.pen.qCurveTo(*pts)

    def _end(self):
        if self.close:
            self.pen.closePath()
        else:
            self.pen.endPath()
        self.open = False

    def closePath(self):
        self.pen.closePath()
        self.open = False

    def endPath(self):
        if self.open:
            self._end()

    def finish(self):
        if self.open:
            self._end()


def outline(el, close):
    """Geometria local do elemento como Path (sem transformação)."""
    t = tag(el)
    a = el.attrib
    if t == 'path':
        d = a.get('d', '')
    elif t == 'rect':
        x, y = num(a.get('x')), num(a.get('y'))
        w, h = num(a.get('width')), num(a.get('height'))
        if w <= 0 or h <= 0:
            return None
        rx = a.get('rx')
        ry = a.get('ry')
        rx = num(rx) if rx is not None else (num(ry) if ry is not None else 0)
        ry = num(ry) if ry is not None else rx
        rx, ry = min(rx, w / 2), min(ry, h / 2)
        if rx > 0 and ry > 0:
            d = ('M%r %rH%rA%r %r 0 0 1 %r %rV%rA%r %r 0 0 1 %r %rH%rA%r %r 0 0 1 %r %rV%rA%r %r 0 0 1 %r %rZ'
                 % (x + rx, y, x + w - rx, rx, ry, x + w, y + ry, y + h - ry, rx, ry, x + w - rx, y + h,
                    x + rx, rx, ry, x, y + h - ry, y + ry, rx, ry, x + rx, y))
        else:
            d = 'M%r %rH%rV%rH%rZ' % (x, y, x + w, y + h, x)
    elif t in ('circle', 'ellipse'):
        cx, cy = num(a.get('cx')), num(a.get('cy'))
        if t == 'circle':
            rx = ry = num(a.get('r'))
        else:
            rx, ry = num(a.get('rx')), num(a.get('ry'))
        if rx <= 0 or ry <= 0:
            return None
        d = ('M%r %rA%r %r 0 1 0 %r %rA%r %r 0 1 0 %r %rZ'
             % (cx - rx, cy, rx, ry, cx + rx, cy, rx, ry, cx - rx, cy))
    elif t == 'line':
        d = 'M%r %rL%r %r' % (num(a.get('x1')), num(a.get('y1')), num(a.get('x2')), num(a.get('y2')))
    elif t in ('polyline', 'polygon'):
        pts = [float(v) for v in re.split(r'[\s,]+', a.get('points', '').strip()) if v]
        if len(pts) < 4:
            return None
        d = 'M' + ' '.join('%r %r' % (pts[i], pts[i + 1]) for i in range(0, len(pts) - 1, 2))
        if t == 'polygon':
            d += 'Z'
    else:
        return None
    p = Path()
    pen = ClosingPen(p.getPen(), close)
    parse_path(d, pen)
    pen.finish()
    return p


def simplified(p, evenodd=False):
    if is_empty(p):
        return None
    p.fillType = FillType.EVEN_ODD if evenodd else FillType.WINDING
    p.simplify(fix_winding=True, keep_starting_points=False)
    return None if is_empty(p) else p


def op(a, b, kind):
    if is_empty(a):
        return None if kind in (PathOp.INTERSECTION, PathOp.DIFFERENCE) else b
    if is_empty(b):
        return None if kind == PathOp.INTERSECTION else a
    r = pathops.op(a, b, kind, fix_winding=True, keep_starting_points=False)
    return None if is_empty(r) else r


def union_all(paths):
    paths = [p for p in paths if not is_empty(p)]
    if not paths:
        return None
    acc = Path()
    for p in paths:
        acc.addPath(p)
    return simplified(acc)


CAPS = {'butt': LineCap.BUTT_CAP, 'round': LineCap.ROUND_CAP, 'square': LineCap.SQUARE_CAP}
JOINS = {'miter': LineJoin.MITER_JOIN, 'round': LineJoin.ROUND_JOIN, 'bevel': LineJoin.BEVEL_JOIN}

# ---------------------------------------------------------------- flattener


class Flattener:
    def __init__(self, root, drop_guides=True):
        self.root = root
        self.ids = {e.get('id'): e for e in root.iter() if e.get('id')}
        self.drop_guides = drop_guides
        self.layers = []          # [cor, Path], disjuntas entre si
        self.pending = None       # (cor, [paths]) aguardando para juntar
        self.passthrough = []
        self.warnings = []

    # ---------- planar map
    def _flush(self):
        if not self.pending:
            return
        c, paths = self.pending
        self.pending = None
        g = union_all(paths)
        if is_empty(g):
            return
        for L in self.layers:
            if L[0] != c:
                L[1] = op(L[1], g, PathOp.DIFFERENCE)
        for L in self.layers:
            if L[0] == c:
                L[1] = op(L[1], g, PathOp.UNION)
                break
        else:
            self.layers.append([c, g])
        self.layers = [L for L in self.layers if not is_empty(L[1])]

    def paint(self, c, g, alpha):
        if is_empty(g) or alpha <= 0.001:
            return
        if alpha >= 0.999:
            if self.pending and self.pending[0] == c:
                self.pending[1].append(g)
            else:
                self._flush()
                self.pending = (c, [g])
            return
        self._flush()
        rest = g
        pieces = []
        for L in self.layers:
            piece = op(L[1], g, PathOp.INTERSECTION)
            if is_empty(piece):
                continue
            pieces.append((blend(c, L[0], alpha), piece))
            rest = op(rest, piece, PathOp.DIFFERENCE)
        if not is_empty(rest):
            pieces.append((blend(c, '#FFFFFF', alpha), rest))   # sobre o papel
            self.warnings.append('transparência sobre área vazia combinada com branco (papel)')
        for pc, pg in pieces:
            self.pending = (pc, [pg])
            self._flush()

    # ---------- geometry of one element, in global coordinates
    def geometry(self, el, st, ctm, want):
        """want: 'fill' | 'stroke' | 'both' -> list of (color, Path, alpha, kind)."""
        out = []
        fill = color(st.get('fill', '#000000'))
        stroke = color(st.get('stroke', 'none'))
        if want in ('fill', 'both') and fill:
            p = outline(el, close=True)
            if p is not None:
                p = p.transform(*ctm)
                p = simplified(p, st.get('fill-rule', st.get('clip-rule', 'nonzero')) == 'evenodd')
                out.append((fill, p, num(st.get('fill-opacity'), 1.0), 'fill'))
        if want in ('stroke', 'both') and stroke:
            w = num(st.get('stroke-width'), 1.0)
            if w > 0:
                p = outline(el, close=False)
                if p is not None:
                    dash = st.get('stroke-dasharray')
                    dash_arr = None
                    if dash and dash != 'none':
                        dash_arr = [float(v) for v in re.split(r'[\s,]+', dash.strip()) if v]
                        if len(dash_arr) % 2:
                            dash_arr = dash_arr * 2
                        if sum(dash_arr) <= 0:
                            dash_arr = None
                    kw = {}
                    if dash_arr:
                        kw = {'dash_array': dash_arr, 'dash_offset': num(st.get('stroke-dashoffset'), 0.0)}
                    p.stroke(w, CAPS[st.get('stroke-linecap', 'butt')],
                             JOINS[st.get('stroke-linejoin', 'miter')],
                             num(st.get('stroke-miterlimit'), 4.0), **kw)
                    p.convertConicsToQuads(min(0.01, w * 0.002))
                    p = simplified(p.transform(*ctm))
                    out.append((stroke, p, num(st.get('stroke-opacity'), 1.0), 'stroke'))
        return out

    # ---------- masks and clips -> region (global coords)
    def ref(self, v):
        m = re.match(r'url\(#([^)]+)\)', v or '')
        if not m or m.group(1) not in self.ids:
            raise ValueError('referência não encontrada: %r' % v)
        return self.ids[m.group(1)]

    def region_rect(self, el, ctm):
        if el.get('x') is None:
            return None
        r = ET.Element('rect', {'x': el.get('x'), 'y': el.get('y'),
                                'width': el.get('width'), 'height': el.get('height')})
        p = outline(r, True)
        return simplified(p.transform(*ctm))

    def mask_region(self, m, ctm):
        if m.get('maskUnits', 'objectBoundingBox') != 'userSpaceOnUse':
            raise ValueError('máscara em objectBoundingBox não suportada')
        region = None

        def walk(node, st, mctm):
            nonlocal region
            for ch in node:
                t = tag(ch)
                if t in ('title', 'desc', 'defs'):
                    continue
                cst = dict((k, v) for k, v in st.items() if k in INHERITED)
                cst.update(own_style(ch))
                cm = mul(mctm, parse_transform(ch.get('transform')))
                if t == 'g':
                    walk(ch, cst, cm)
                    continue
                for c, g, a, kind in self.geometry(ch, cst, cm, 'both'):
                    if is_empty(g):
                        continue
                    if luminance(c) >= 0.5:
                        region = g if region is None else op(region, g, PathOp.UNION)
                    else:
                        region = op(region, g, PathOp.DIFFERENCE)
                    if 0.02 < luminance(c) < 0.98 or a < 0.999:
                        self.warnings.append('máscara com cinza/transparência tratada como binária')
        walk(m, {}, ctm)
        rr = self.region_rect(m, ctm)
        if rr is not None:
            region = op(region, rr, PathOp.INTERSECTION)
        return region if region is not None else Path()

    def clip_region(self, cp, ctm):
        if cp.get('clipPathUnits', 'userSpaceOnUse') != 'userSpaceOnUse':
            raise ValueError('clipPath em objectBoundingBox não suportado')
        ctm = mul(ctm, parse_transform(cp.get('transform')))
        parts = []
        for ch in cp.iter():
            if ch is cp or tag(ch) in ('g', 'title', 'desc'):
                continue
            st = own_style(ch)
            st['fill'] = '#000000'
            st['stroke'] = 'none'
            if 'clip-rule' in st:
                st['fill-rule'] = st['clip-rule']
            for c, g, a, kind in self.geometry(ch, st, mul(ctm, parse_transform(ch.get('transform'))), 'fill'):
                parts.append(g)
        return union_all(parts) or Path()

    # ---------- tree walk
    def walk(self, node, st, ctm, clip, alpha):
        for ch in node:
            t = tag(ch)
            if t in ('defs', 'title', 'desc', 'metadata', 'mask', 'clipPath', 'filter',
                     'linearGradient', 'radialGradient', 'pattern', 'symbol', 'style'):
                continue
            a = ch.attrib
            if a.get('id') in PASSTHROUGH:
                self._flush()
                self.passthrough.append(ch)
                continue
            if a.get('filter'):
                self.warnings.append('elemento com filtro removido (%s)' % a.get('filter'))
                continue
            if a.get('display') == 'none' or a.get('visibility') == 'hidden':
                continue
            cst = dict((k, v) for k, v in st.items() if k in INHERITED)
            cst.update(own_style(ch))
            cm = mul(ctm, parse_transform(a.get('transform')))
            cclip = clip
            if a.get('clip-path'):
                r = self.clip_region(self.ref(a['clip-path']), cm)
                cclip = r if cclip is None else op(cclip, r, PathOp.INTERSECTION)
            if a.get('mask'):
                r = self.mask_region(self.ref(a['mask']), cm)
                cclip = r if cclip is None else op(cclip, r, PathOp.INTERSECTION)
            calpha = alpha * num(a.get('opacity'), 1.0)
            if t in ('g', 'svg', 'a'):
                self.walk(ch, cst, cm, cclip, calpha)
                continue
            if t in ('image', 'text', 'use', 'foreignObject'):
                raise ValueError('elemento não suportado na arte-final: <%s>' % t)
            for c, g, ga, kind in self.geometry(ch, cst, cm, 'both'):
                if self.drop_guides and c == GUIDE:
                    continue
                if cclip is not None:
                    g = op(g, cclip, PathOp.INTERSECTION)
                self.paint(c, g, calpha * ga)

    def run(self):
        self.walk(self.root, {}, IDENT, None, 1.0)
        self._flush()
        return self.layers


def fmt(v):
    s = ('%.3f' % v).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def path_d(p):
    p = Path(p)  # cópia
    p.convertConicsToQuads(0.01)
    pen = SVGPathPen(None, ntos=fmt)
    p.draw(pen)
    return pen.getCommands()


def layers_of(src_text):
    """Achata e devolve (raiz XML, Flattener já executado)."""
    ET.register_namespace('', NS)
    root = ET.fromstring(src_text)
    fl = Flattener(root)
    fl.run()
    return root, fl


def bounds_of(paths):
    bs = [p.bounds for p in paths if not is_empty(p)]
    return (min(b[0] for b in bs), min(b[1] for b in bs),
            max(b[2] for b in bs), max(b[3] for b in bs))


def flatten_svg(src_text, label_extra='', title=None, crop=False, width_mm=None,
                margin=0.0, extra=''):
    """Achata um SVG. crop=True recorta a prancheta no limite da arte (mais margin,
    em unidades do viewBox); width_mm fixa a largura física, mantendo a proporção.
    extra: marcação SVG acrescentada no fim (ex.: camada CutContour)."""
    root, fl = layers_of(src_text)
    layers = fl.layers
    vb = root.get('viewBox')
    w_attr, h_attr = root.get('width'), root.get('height')
    info = {}
    if crop or width_mm:
        vx, vy, vw, vh = [float(v) for v in vb.split()]
        unit = num(w_attr) / vw if w_attr and w_attr.endswith('mm') else 1.0
        if crop:
            x0, y0, x1, y1 = bounds_of([g for c, g in layers])
            vx, vy, vw, vh = x0 - margin, y0 - margin, (x1 - x0) + 2 * margin, (y1 - y0) + 2 * margin
        wmm = width_mm if width_mm else vw * unit
        hmm = vh * wmm / vw
        vb = '%s %s %s %s' % (fmt(vx), fmt(vy), fmt(vw), fmt(vh))
        w_attr, h_attr = fmt(wmm) + 'mm', fmt(hmm) + 'mm'
        info = {'width_mm': wmm, 'height_mm': hmm}
    attrs = ['xmlns="%s"' % NS]
    for k, v in (('width', w_attr), ('height', h_attr), ('viewBox', vb)):
        if v:
            attrs.append('%s="%s"' % (k, v))
    if title is None:
        t = root.find('{%s}title' % NS)
        title = t.text if t is not None else None
    parts = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<svg %s>' % ' '.join(attrs)]
    if title:
        parts.append('<title>%s</title>' % escape(title))
    desc = ('Arte-final achatada: uma forma composta por cor, sem máscaras, sem contornos '
            'e sem sobreposição entre cores. Textos em curvas.' + label_extra)
    parts.append('<desc>%s</desc>' % escape(desc))
    used = {}
    for c, g in layers:
        name = NOMES.get(c, 'cor-' + c[1:].lower())
        used[name] = used.get(name, 0) + 1
        gid = name if used[name] == 1 else '%s-%d' % (name, used[name])
        parts.append('<g id="%s"><path fill="%s" d="%s"/></g>' % (gid, c, path_d(g)))
    for el in fl.passthrough:
        parts.append(ET.tostring(el, encoding='unicode').replace(' xmlns="%s"' % NS, ''))
    if extra:
        parts.append(extra)
    parts.append('</svg>')
    return '\n'.join(parts) + '\n', fl.warnings, [c for c, g in layers], info


def escape(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def main(argv):
    if len(argv) >= 2 and argv[0] == '--no-lugar':
        pairs = [(f, f) for f in argv[1:]]
    elif len(argv) == 2:
        pairs = [(argv[0], argv[1])]
    else:
        print(__doc__)
        return 1
    for src, dst in pairs:
        text = open(src, encoding='utf-8').read()
        out, warns, cores, _ = flatten_svg(text)
        open(dst, 'w', encoding='utf-8').write(out)
        msg = '%s -> %s · cores: %s' % (src, dst, ', '.join(cores))
        if warns:
            msg += ' · avisos: ' + '; '.join(sorted(set(warns)))
        print(msg)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

"""Campanha vertical da Camisa Raiz: 9:16, 2160 x 3840, 24 qps, 35 s.

uso: python campanha3d.py <modelo.blend> <vento.pc2> <saida.blend>
Reaproveita de cena3d.py o acabamento, os materiais e o estúdio. O tecido ao vento (vento.py) chega
como cache de posições por quadro (PC2) da mesma malha acabada; as estampas seguem o atributo
'repouso', então acompanham o pano quando ele se mexe.

Roteiro (96 bpm: um tempo = 15 quadros; todo corte cai num tempo):
  tempos  plano
   0-8    surge     do escuro: o contorno acende, depois a chave e a parede; a câmera chega de frente
   8-10   malha     macro da malha de meia com luz rasante
  10-13   gola      a câmera contorna a ribana da gola
  13-16   ombro     desce pela costura do ombro até a cava
  16-19   manga     contorna a manga lendo GRÊMIO ESTUDANTIL, com o pesponto da barra
  19-21   barra     a barra de baixo: pesponto duplo e a espessura do tecido
  21-24   estampa   aproxima devagar do símbolo até o miolo da flor
  24-36   giro      360° contínuo: frente, lado direito, costas, lado esquerdo, frente
  36-40   volta     a camisa vira para as costas enquanto a câmera recua: costas inteiras
  40-44   costas    aproxima da assinatura das costas
  44-48   brisa     o tecido se move com o vento: comprimento, mangas e caimento
  48-56   final     camisa centralizada, de frente; o título entra na pós-produção
"""
import json
import math
import os
import sys

import bpy  # noqa: I001
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cena3d as base  # noqa: E402
from cena3d import (ANG_TEXTO, ARO, DM, E1M, E2M, LUZ, P0M, PAREDE, T_TEXTO, Z_BARRA,  # noqa: E402
                    camera, clamp, ease, lerp, luz_area, orientar, suave)

FPS = 24
TEMPO = 15                       # quadros por tempo (96 bpm a 24 qps)
PLANOS = [('surge', 8), ('malha', 2), ('gola', 3), ('ombro', 3), ('manga', 3), ('barra', 2),
          ('estampa', 3), ('giro', 12), ('volta', 4), ('costas', 4), ('brisa', 4), ('final', 8)]
MACRO = ('malha', 'gola', 'ombro', 'manga', 'barra', 'estampa', 'costas')
W, H = 2160, 3840
INI, FIM = {}, {}
_q = 1
for _nome, _tempos in PLANOS:
    INI[_nome] = _q
    _q += _tempos * TEMPO
    FIM[_nome] = _q              # primeiro quadro do plano seguinte
NQ = _q - 1
Z = Vector((0, 0, 1))

# a camisa nas texturas de 4K: estampas maiores (rasteriza.js) com interpolação linear e fio de pesponto fino
base.INTERP_PLANA = 'Linear'
base.PESPONTO_MEIA = 0.00026
base.PESPONTO_BORDA = 0.00012


def plano_de(q):
    return next(n for n, _ in PLANOS if INI[n] <= q < FIM[n])


def progresso(q, nome):
    """0 no primeiro quadro do plano, 1 no primeiro quadro do seguinte (contínuo, sem travar no fim)."""
    return clamp((q - INI[nome]) / (FIM[nome] - INI[nome]))


# ---------------------------------------------------------------- geometria da peça acabada
class Peca:
    """posição, normal e repouso de cada vértice da camisa acabada (coordenadas da camisa)."""

    def __init__(self, ob, idx_ribana):
        me = ob.data
        n = len(me.vertices)

        def arr(colecao, attr):
            a = np.empty(n * 3, np.float32)
            colecao.foreach_get(attr, a)
            return a.reshape(n, 3).astype(np.float64)
        self.co = arr(me.vertices, 'co')
        self.nor = arr(me.vertex_normals, 'vector')
        self.rep = arr(me.attributes['repouso'].data, 'vector')
        # gola: vértices das faces de ribana, em volta do centro do decote
        nf = len(me.polygons)
        mi = np.empty(nf, np.int32)
        me.polygons.foreach_get('material_index', mi)
        ls = np.empty(nf, np.int32)
        me.polygons.foreach_get('loop_start', ls)
        lt = np.empty(nf, np.int32)
        me.polygons.foreach_get('loop_total', lt)
        lv = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', lv)
        sel = np.repeat(mi == idx_ribana, lt)
        g = np.unique(lv[sel])
        c = self.rep[g, :2].mean(0)
        self.gola_v = g
        self.gola_phi = np.arctan2(self.rep[g, 1] - c[1], self.rep[g, 0] - c[0])

    def media(self, idx, w):
        p = (self.co[idx] * w[:, None]).sum(0) / w.sum()
        nn = (self.nor[idx] * w[:, None]).sum(0)
        return Vector(p), Vector(nn / np.linalg.norm(nn))

    def ponto(self, alvo, k=16):
        d = np.linalg.norm(self.rep - np.asarray(alvo, float), axis=1)
        idx = np.argpartition(d, k)[:k]
        return self.media(idx, 1.0 / (d[idx] + 0.002))

    def ponto_lado(self, x, z, lado_y, k=16):
        """ponto da superfície de frente (lado_y=-1) ou de costas (+1) cujo repouso está em (x, z)."""
        m = np.where(self.rep[:, 1] * lado_y > 0)[0]
        dd = (self.rep[m, 0] - x) ** 2 + (self.rep[m, 2] - z) ** 2
        return self.ponto(self.rep[m[np.argmin(dd)]], k)

    def gola_em(self, graus):
        """meio da ribana no ângulo dado em volta do decote (-90 = centro da frente)."""
        dphi = np.angle(np.exp(1j * (self.gola_phi - math.radians(graus))))
        w = np.exp(-(dphi / 0.05) ** 2)
        return self.media(self.gola_v, w + 1e-12)

    def linha_ombro(self, lado):
        """costura do ombro (repouso y ~ 9,5 mm, z > 1,40): polinômios da posição e da normal em s = |x|."""
        r = self.rep
        m = np.where((abs(r[:, 1] - 0.0095) < 0.0025) & (r[:, 2] > 1.40)
                     & (r[:, 0] * lado > 0.06) & (r[:, 0] * lado < 0.25))[0]
        s = r[m, 0] * lado
        cp = np.polyfit(s, self.co[m], 3)
        cn = np.polyfit(s, self.nor[m], 3)

        def em(si):
            p = Vector(np.polyval(cp, si))
            n = Vector(np.polyval(cn, si)).normalized()
            t = (Vector(np.polyval(cp, si + 0.002)) - Vector(np.polyval(cp, si - 0.002))).normalized()
            return p, n, t
        return em


def base_local(n):
    """referencial na superfície: para cima ao longo do pano e para a direita de quem olha de fora."""
    u = (Z - n * Z.dot(n)).normalized()
    return u, u.cross(n).normalized()


# ---------------------------------------------------------------- cena
def main(MOD, PC2, SAIDA):
    bpy.ops.wm.open_mainfile(filepath=MOD)
    bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
    sc = bpy.context.scene
    camisa = bpy.data.objects['camisa']
    corpo = bpy.data.objects.get('corpo')
    if corpo:
        bpy.data.objects.remove(corpo, do_unlink=True)
    camisa.rotation_euler = (0, 0, 0)

    base.acabamento(camisa)
    raio = base.raio_da_manga(camisa)
    recursos = base.classificar_faces(camisa, raio)
    combos = sorted({r for r in recursos if r is not None}, key=lambda r: (len(r), r))
    me = camisa.data
    me.materials.clear()
    for r in combos:
        me.materials.append(base.material_malha('malha ' + ' '.join(r), raio, r))
    me.materials.append(base.material_ribana())
    me.materials.append(base.material_avesso())
    idx = {r: i for i, r in enumerate(combos)}
    me.polygons.foreach_set('material_index', [len(combos) if r is None else idx[r] for r in recursos])
    so = camisa.modifiers['espessura']
    so.material_offset = so.material_offset_rim = len(me.materials)
    # espessura constante ao longo da normal: o 'even offset' divide pelo cosseno do ângulo das faces e,
    # numa dobra aguda do pano ao vento, joga vértices longe (espinhos). Na peça parada a diferença é < 0,1 mm.
    so.use_even_offset = False
    peca = Peca(camisa, len(combos))

    # tecido ao vento: cache de posições da malha acabada (vento.py), antes da espessura. A amostra 0 é o
    # quadro anterior à brisa, com o pano já em movimento; até o corte o cache fica desligado (influência 0)
    # e a peça é a parada. As chaves ficam entre os quadros, fora do intervalo do obturador dos dois lados.
    if PC2 and os.path.exists(PC2):
        mc = camisa.modifiers.new('vento', 'MESH_CACHE')
        mc.cache_format = 'PC2'
        mc.filepath = os.path.abspath(PC2)
        mc.time_mode = 'FRAME'
        mc.play_mode = 'SCENE'
        mc.frame_start = INI['brisa'] - 1
        mc.interpolation = 'LINEAR'
        camisa.modifiers.move(len(camisa.modifiers) - 1, 0)
        for fq, fator in ((INI['brisa'] - 0.7, 0.0), (INI['brisa'] - 0.3, 1.0)):
            mc.factor = fator
            camisa.keyframe_insert('modifiers["vento"].factor', frame=fq)
        # quando o vento morre, o pano volta devagar à pose parada (a mesma de todos os outros planos),
        # enquanto o título entra: a assinatura final mostra a peça exatamente como ela é
        a, b = INI['final'] + 27, INI['final'] + 75
        for fq in range(a, b + 1):
            mc.factor = 1 - ease((fq - a) / (b - a))
            camisa.keyframe_insert('modifiers["vento"].factor', frame=fq)

    # ---------------- pontos da peça para mirar câmeras e luzes
    peito_p, peito_n = peca.ponto_lado(base.ALVO_PEITO.x, base.ALVO_PEITO.z, -1)
    costas_p, costas_n = peca.ponto_lado(base.ALVO_COSTAS.x, base.ALVO_COSTAS.z, +1)
    malha_p, malha_n = peca.ponto_lado(0.12, 0.97, -1)
    barra_p, barra_n = peca.ponto_lado(0.07, Z_BARRA + 0.012, -1)
    ombro = peca.linha_ombro(-1)

    def rp(a, dt=0.0):
        return P0M + DM * (T_TEXTO + dt) + (E1M * math.cos(a) + E2M * math.sin(a)) * raio
    angs = np.linspace(0.15, 1.65, 31)
    am = []
    for a in angs:
        p, n = peca.ponto(rp(a, 0.008), 10)
        pa, _ = peca.ponto(rp(a, -0.014), 10)
        pb, _ = peca.ponto(rp(a, 0.014), 10)
        am.append(list(p) + list(n) + list(pa - pb))
    coef = np.polyfit(angs, np.array(am), 3)

    def manga_em(a):
        v = np.polyval(coef, a)
        return Vector(v[0:3]), Vector(v[3:6]).normalized(), Vector(v[6:9]).normalized()

    # ---------------- mundo, parede e luzes do estúdio (as mesmas do filme 16:9)
    w = bpy.data.worlds.new('estudio')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.016, 0.013, 0.010, 1)
    par = base.parede()
    chave_l = luz_area('chave', (-1.9, -2.2, 2.3), (0, 0, 1.2), 1.6, 1, (1.0, 0.95, 0.88))
    preench = luz_area('preenchimento', (2.3, -2.3, 1.2), (0, 0, 1.15), 2.4, 1, (0.95, 0.96, 1.0))
    topo = luz_area('topo', (0, -0.4, 3.0), (0, 0, 1.3), 1.2, 1, (1.0, 0.97, 0.93))
    contorno_e = luz_area('contorno_e', (-1.5, 1.3, 1.55), (0, 0, 1.2), 0.25, 1, (1.0, 0.78, 0.5), tam_y=1.8)
    contorno_d = luz_area('contorno_d', (1.5, 1.3, 1.6), (0, 0, 1.2), 0.25, 1, (1.0, 0.78, 0.5), tam_y=1.8)
    so_camisa = bpy.data.collections.new('recebe_contorno')
    sc.collection.children.link(so_camisa)
    so_camisa.objects.link(camisa)
    for luz in (contorno_e, contorno_d):
        luz.light_linking.receiver_collection = so_camisa
    luz_parede = luz_area('luz_parede', (0, 0.85, 0.45), (0, 1.7, 1.35), 0.8, 1, (1.0, 0.93, 0.82), forma='DISK')
    col = bpy.data.collections.new('recebe_luz_parede')
    sc.collection.children.link(col)
    col.objects.link(par)
    luz_parede.light_linking.receiver_collection = col
    estudio = {'chave': (chave_l, 420 * LUZ), 'preench': (preench, 90 * LUZ), 'topo': (topo, 70 * LUZ),
               'aro': [(contorno_e, 260 * ARO), (contorno_d, 260 * ARO)], 'parede': (luz_parede, PAREDE)}

    # luzes rasantes presas à camisa, uma por detalhe (mesma irradiância da rasante do peito do filme 16:9)
    QUENTE = (1.0, 0.9, 0.78)

    def rasante(nome, de, alvo, tam=0.12, ganho=1.0):
        d = (Vector(de) - Vector(alvo)).length
        return luz_area(nome, de, alvo, tam, 0, QUENTE, pai=camisa), 18 * LUZ * (d / 0.83) ** 2 * ganho
    u_m, r_m = base_local(malha_n)
    u_b, r_b = base_local(barra_n)
    u_c, r_c = base_local(costas_n)
    g_c, g_n = peca.gola_em(-57)
    o_p, o_n, o_t = ombro(0.15)
    pc, nc, cc = manga_em(ANG_TEXTO)
    tang = (-nc).cross(cc).normalized()
    ras = {
        'malha': rasante('ras_malha', malha_p + r_m * 0.38 + malha_n * 0.10 + u_m * 0.10, malha_p, 0.12, 4.0),
        'gola': rasante('ras_gola', g_c + Z * 0.30 + g_n * 0.10 + Vector((0.08, 0, 0)), g_c, 0.15, 2.5),
        'ombro': rasante('ras_ombro', o_p + Vector((0, -0.32, 0.08)), o_p, 0.15, 3.0),
        'manga': rasante('ras_manga', pc + tang * 0.55 + nc * 0.10 + cc * 0.12, pc, 0.12, 1.45),
        'barra': rasante('ras_barra', barra_p + r_b * 0.40 + barra_n * 0.10 - u_b * 0.03, barra_p, 0.12, 4.0),
        'estampa': rasante('ras_peito', Vector((0.9, -0.55, 1.42)), Vector((0.09, -0.16, 1.31)), 0.18),
        'costas': rasante('ras_costas', costas_p - r_c * 0.6 + costas_n * 0.3 + u_c * 0.12, costas_p, 0.2),
    }

    # quanto de cada luz do estúdio em cada plano (o resto do tempo a rasante faz o desenho)
    NIVEIS = {
        'malha': dict(chave=0.55, preench=0.35, topo=0.5, aro=0.5, parede=0.7),
        'gola': dict(chave=0.7, preench=0.45, topo=0.9, aro=0.6, parede=1.0),
        'ombro': dict(chave=0.8, preench=0.45, topo=1.0, aro=0.6, parede=1.0),
        'manga': dict(chave=0.6, preench=1.0, topo=1.0, aro=1.0, parede=1.0),
        'barra': dict(chave=0.75, preench=0.5, topo=0.7, aro=0.5, parede=1.0),
        'estampa': dict(chave=0.8, preench=1.0, topo=1.0, aro=1.0, parede=1.0),
    }

    def niveis(nome, x):
        t = x * (FIM[nome] - INI[nome]) / FPS
        if nome == 'surge':           # do escuro: contorno, depois chave, depois o resto e a parede
            return dict(aro=ease((t - 0.3) / 1.5), chave=ease((t - 1.0) / 2.2),
                        preench=ease((t - 1.8) / 2.2), topo=ease((t - 1.8) / 2.2), parede=ease((t - 2.2) / 2.4))
        return NIVEIS.get(nome, dict(chave=1.0, preench=1.0, topo=1.0, aro=1.0, parede=1.0))

    # ---------------- câmeras: uma por plano (as dos detalhes presas à camisa)
    lentes = dict(surge=70, malha=100, gola=85, ombro=85, manga=85, barra=100, estampa=100,
                  giro=70, volta=70, costas=85, brisa=70, final=70)
    presas = ('malha', 'gola', 'ombro', 'manga', 'barra', 'estampa', 'costas')
    cams = {n: camera('cam_' + n, lentes[n], 5.6, pai=camisa if n in presas else None) for n, _ in PLANOS}
    sc.timeline_markers.clear()
    for n, _ in PLANOS:
        mk = sc.timeline_markers.new(n, frame=INI[n])
        mk.camera = cams[n]
    sc.camera = cams['surge']

    def mundo(dist, az, alt, alvo):
        a = math.radians(az)
        return Vector((alvo.x + math.sin(a) * dist, alvo.y - math.cos(a) * dist, alt))

    def enquadra(nome, x):
        """(posição, direção, cima, rolagem, foco, f) da câmera do plano no progresso x."""
        e = ease(x)
        if nome == 'surge':
            alvo = Vector((0, 0, 1.17))
            loc = mundo(lerp(4.3, 3.05, e), lerp(-7, 0, e), lerp(0.95, 1.17, e), alvo)
            return loc, alvo - loc, Z, 0, (loc - Vector((0, -0.13, 1.2))).length, 4.0
        if nome == 'malha':
            u, r = base_local(malha_n)
            p = malha_p + r * lerp(-0.003, 0.003, x) + u * lerp(0.001, -0.001, x)
            v = (malha_n - r * 0.35 - u * 0.45).normalized()
            d = lerp(0.118, 0.106, e)
            return p + v * d, -v, u, lerp(-4, -1, x), d, 11.0
        if nome == 'gola':
            c, nb = peca.gola_em(lerp(-38, -76, suave(x)))
            loc = c + nb * 0.15 + Z * 0.075
            return loc, c - loc, Z, 0, (c - loc).length, 8.0
        if nome == 'ombro':
            p, n, t = ombro(lerp(0.095, 0.205, suave(x)))
            loc = p + n * 0.20 + Vector((0, -0.08, 0))
            return loc, p - loc, -t, 0, (p - loc).length, 11.0
        if nome == 'manga':
            p, n, cima = manga_em(lerp(0.74, 1.06, suave(x)))
            p = p + cima * 0.03                 # o texto fica no terço de baixo, com a manga acima
            return p + n * 0.56, -n, cima, 0, 0.56, 8.0
        if nome == 'barra':
            u, r = base_local(barra_n)
            p = barra_p + r * lerp(-0.005, 0.005, x)
            v = (barra_n - u * 0.42).normalized()
            return p + v * 0.135, -v, u, 0, 0.135, 8.0
        if nome == 'estampa':
            u, r = base_local(peito_n)
            d = lerp(0.56, 0.17, e)
            v = (peito_n + r * 0.08 * (1 - e)).normalized()
            return peito_p + v * d, -v, u, lerp(-3, 0, e), d, lerp(5.6, 8.0, e)
        if nome == 'giro':
            alvo = Vector((0, 0, 1.18))
            loc = mundo(lerp(2.95, 2.80, e), lerp(-2, 2, x), 1.18, alvo)
            return loc, alvo - loc, Z, 0, (loc - alvo).length - 0.05, 5.6
        if nome == 'volta':
            alvo = Vector((0, 0, lerp(1.26, 1.18, e)))
            loc = mundo(lerp(2.05, 2.95, e), lerp(8, 0, e), lerp(1.30, 1.18, e), alvo)
            return loc, alvo - loc, Z, 0, (loc - alvo).length - 0.08, 5.6
        if nome == 'costas':
            u, r = base_local(costas_n)
            alvo = costas_p + u * lerp(0.0, 0.05, e)
            v = (costas_n + r * lerp(0.10, 0.03, x)).normalized()
            d = lerp(1.40, 0.70, e)
            return alvo + v * d, -v, u, 0, d, 5.6
        if nome == 'brisa':
            alvo = Vector((0, 0, 1.17))
            loc = mundo(lerp(3.0, 2.86, x), lerp(-5, 1, x), 1.17, alvo)
            return loc, alvo - loc, Z, 0, (loc - alvo).length - 0.08, 5.6
        # final: camisa centralizada e alta no quadro, espaço embaixo para o título
        d = lerp(3.32, 3.22, e)
        loc = Vector((0, -d, 0.98))
        return loc, Vector((0, 1, 0)), Z, 0, d - 0.1, 5.6

    def giro_camisa(nome, x):
        if nome == 'surge':
            return 24 * (1 - ease((x - 0.08) / 0.92))
        if nome == 'giro':                     # velocidade quase constante, sem arranque nem freada bruscos
            return 360 * (x - 0.35 * math.sin(2 * math.pi * x) / (2 * math.pi))
        if nome == 'volta':
            return lerp(-30, -180, ease(x))
        if nome == 'costas':
            return lerp(-183, -179, x)
        if nome == 'brisa':
            return lerp(30, 36, x)
        if nome == 'final':
            return lerp(-8, 0, 1 - (1 - x) ** 3)
        return 0.0

    OBTURADOR = dict(surge=0.35, giro=0.4, volta=0.4, brisa=0.4, final=0.35)

    sc.frame_start, sc.frame_end = 1, NQ
    sc.render.fps = FPS
    for q in range(1, NQ + 1):
        sc.frame_set(q)
        nome = plano_de(q)
        x = progresso(q, nome)
        camisa.rotation_euler = (0, 0, math.radians(giro_camisa(nome, x)))
        camisa.keyframe_insert('rotation_euler')
        if q == INI[nome] and q > 1:           # chaves de guarda: o borrão de movimento não atravessa o corte
            ant = plano_de(q - 1)
            for dq, nn, xx in ((-0.3, nome, 0.0), (-0.7, ant, 1.0)):
                camisa.rotation_euler = (0, 0, math.radians(giro_camisa(nn, xx)))
                camisa.keyframe_insert('rotation_euler', frame=q + dq)
            camisa.rotation_euler = (0, 0, math.radians(giro_camisa(nome, x)))

        nv = niveis(nome, x)
        for chave_n, item in estudio.items():
            for luz, e0 in (item if isinstance(item, list) else [item]):
                luz.data.energy = e0 * nv.get(chave_n, 1.0)
                luz.data.keyframe_insert('energy')
        for n_r, (luz, e0) in ras.items():
            if n_r == nome:
                luz.data.energy = e0 * (ease(x / 0.35) if nome == 'estampa' else 1.0)
            else:
                luz.data.energy = 0.0
            luz.data.keyframe_insert('energy')
        sc.render.motion_blur_shutter = OBTURADOR.get(nome, 0.25)
        sc.render.keyframe_insert('motion_blur_shutter')

        for n, cam in cams.items():
            loc, frente, cima, rolar, foco, f = enquadra(n, progresso(q, n))
            orientar(cam, loc, frente, cima, rolar)
            cam.data.dof.focus_distance = foco
            cam.data.dof.aperture_fstop = f
            cam.keyframe_insert('location')
            cam.keyframe_insert('rotation_euler')
            cam.data.dof.keyframe_insert('focus_distance')
            cam.data.dof.keyframe_insert('aperture_fstop')

    # ---------------- render: 4K vertical; o denoise caprichado fica nos closes (render_campanha.py)
    r = sc.render
    r.engine = 'CYCLES'
    r.resolution_x, r.resolution_y = W, H
    r.resolution_percentage = 100
    r.use_motion_blur = True
    r.use_persistent_data = True
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_depth = '8'
    r.image_settings.compression = 15
    cy = sc.cycles
    cy.device = 'CPU'
    cy.samples = 6
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.08
    cy.adaptive_min_samples = 3
    cy.use_denoising = True
    cy.denoiser = 'OPENIMAGEDENOISE'
    cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    cy.denoising_prefilter = 'FAST'
    cy.max_bounces = 4
    cy.diffuse_bounces = 2
    cy.glossy_bounces = 1
    cy.transmission_bounces = 0
    cy.volume_bounces = 0
    cy.transparent_max_bounces = 4
    cy.caustics_reflective = False
    cy.caustics_refractive = False
    cy.sample_clamp_indirect = 4.0
    vs = sc.view_settings
    for nome_vt in ('Khronos PBR Neutral', 'AgX', 'Standard'):
        try:
            vs.view_transform = nome_vt
            break
        except TypeError:
            continue
    vs.look = 'None'
    vs.exposure = 0.0
    sc['planos'] = json.dumps([[n, INI[n], FIM[n] - 1] for n, _ in PLANOS])
    sc['macro'] = json.dumps(list(MACRO))
    sc.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=SAIDA)
    print('ok', SAIDA, 'quadros', NQ, {n: (INI[n], FIM[n] - 1) for n, _ in PLANOS})


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3])

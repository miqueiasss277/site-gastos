"""Filme 3D da camisa Raiz: acabamento, materiais, estúdio, câmeras e animação.

uso: python cena3d.py <modelo.blend> <saida.blend>
Também serve de módulo: campanha3d.py e vento.py reaproveitam o acabamento, os materiais e o estúdio.
A camisa (modelo.py) chega simulada, com a posição de repouso de cada vértice no atributo
'repouso'. Estampas, malha e pespontos são projetados no repouso, então acompanham as dobras.

Roteiro (96 bpm, compasso de 2,5 s; todo corte cai num tempo forte):
  0,0-2,5    peito       macro no miolo da flor, abre até o símbolo inteiro; a luz rasante acende
  2,5-5,0    manga       a câmera contorna a manga lendo GRÊMIO ESTUDANTIL
  5,0-7,5    costas      aproxima da assinatura grande
  7,5-12,5   giro        plano geral: das costas para a frente, passando pela manga
  12,5-17,5  assinatura  camisa no terço direito; o título entra na pós-produção
"""
import math
import os
import sys

import bpy  # noqa: I001  (bpy antes de bmesh)
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

AQUI = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(AQUI, 'tex')
FPS = 24
CORTES = [0.0, 2.5, 5.0, 7.5, 12.5, 17.5]     # peito, manga, costas, giro, assinatura
DUR = CORTES[-1]
NQ = int(round(DUR * FPS))
NP = len(CORTES) - 1
LUZ = 0.27        # escala das luzes, calibrada para o tecido iluminado sair no vermelho #7A0A12
ARO = 0.35        # escala das luzes de contorno
PAREDE = 60       # W da luz que faz o halo na parede creme
INTERP_PLANA = 'Cubic'    # interpolação das estampas (a campanha em 4K usa texturas maiores e 'Linear')
PESPONTO_MEIA = 0.0008    # meia largura do fio do pesponto (m) e borda suave
PESPONTO_BORDA = 0.0003

# mesmas medidas de modelo.py
ANG_BRACO = math.radians(45)
OMBRO, Z_OMBRO, Z_BARRA, MANGA = 0.172, 1.395, 0.86, 0.215


def lin(c):
    """sRGB (0-255) -> linear."""
    def f(v):
        v = v / 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (f(c[0]), f(c[1]), f(c[2]), 1.0)


VERMELHO = lin((0x7A, 0x0A, 0x12))
CREME = lin((0xE9, 0xDA, 0xB0))


def dir_braco(lado):
    return Vector((lado * math.cos(ANG_BRACO), 0, -math.sin(ANG_BRACO)))


# manga direita de quem veste (lado -x): eixo, "alto" (linha do ombro) e frente
P0M = Vector((-OMBRO, 0.004, Z_OMBRO))
DM = dir_braco(-1)
E1M = Vector((-math.sin(ANG_BRACO), 0, math.cos(ANG_BRACO)))
E2M = Vector((0, -1, 0))
ALVO_PEITO = Vector((0.095, -0.15, 1.315))     # centros das estampas no repouso (projeção em y)
ALVO_COSTAS = Vector((0.0, 0.15, 1.255))
T_TEXTO = 0.178      # centro do texto ao longo do braço (a borda da barra fica em 0,215)
ANG_TEXTO = 0.9      # em volta da manga: 0 = alto, pi/2 = frente


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def ease(x):                      # suave nas duas pontas
    x = clamp(x)
    return x * x * x * (x * (x * 6 - 15) + 10)


def lerp(a, b, t):
    return a + (b - a) * t


def suave(x):                     # meio linear, meio ease: movimento contínuo sem arranque
    return 0.5 * clamp(x) + 0.5 * ease(x)


# ---------------------------------------------------------------- acabamento da peça
def lacos_de_borda(bm):
    borda = {e for e in bm.edges if e.is_boundary}
    lacos = []
    while borda:
        e0 = min(borda, key=lambda e: e.index)       # determinístico (um set de BMEdge muda a cada execução)
        borda.discard(e0)
        laco = [e0.verts[0], e0.verts[1]]
        atual = e0.verts[1]
        while True:
            prox = [e for e in atual.link_edges if e in borda]
            if not prox:
                break
            borda.discard(prox[0])
            atual = prox[0].other_vert(atual)
            if atual is laco[0]:
                break
            laco.append(atual)
        lacos.append(laco)
    return lacos


def acabamento(ob, inicio_gola=None):
    """suaviza, cria a gola, subdivide e dá espessura. Devolve o índice do vértice onde a costura
    da ribana começa; passando esse índice de volta, outra pose da mesma malha sai com a mesma topologia."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    rep = bm.verts.layers.float_vector.get('repouso')
    # tira o ruído miúdo da simulação sem desmanchar as dobras
    inter = [v for v in bm.verts if not v.is_boundary]
    antes = {v: v.co.copy() for v in inter}
    bm.normal_update()
    normais = {v: v.normal.copy() for v in inter}
    for _ in range(2):
        bmesh.ops.smooth_laplacian_vert(bm, verts=inter, lambda_factor=0.3, lambda_border=0.0,
                                        use_x=True, use_y=True, use_z=True, preserve_volume=True)
    for v in inter:               # só na direção da normal: o tecido não escorrega sob a estampa
        d = v.co - antes[v]
        v.co = antes[v] + normais[v] * d.dot(normais[v])
    bm.normal_update()
    # gola em ribana: faixa de 1,8 cm continuando o tecido a partir da borda do decote
    lacos = lacos_de_borda(bm)
    gola = max(lacos, key=lambda L: sum(v.co.z for v in L) / len(L))
    if inicio_gola is None:
        k0 = max(range(len(gola)), key=lambda i: gola[i].co.y)   # a costura da ribana fica no meio das costas
    else:
        k0 = next(i for i, v in enumerate(gola) if v.index == inicio_gola)
    inicio = gola[k0].index
    gola = gola[k0:] + gola[:k0]
    n = len(gola)
    uv = bm.loops.layers.uv.new('gola')
    novos, comp = [], [0.0]
    for i, v in enumerate(gola):
        a, b = gola[i - 1].co, gola[(i + 1) % n].co
        t = (b - a).normalized()
        c = sum((f.calc_center_median() for f in v.link_faces), Vector()) / max(1, len(v.link_faces))
        o = t.cross(v.normal).normalized()
        if o.dot(v.co - c) < 0:
            o = -o
        nv = bm.verts.new(v.co + o * 0.018 + v.normal * 0.0012)
        nv[rep] = v[rep] + o * 0.018
        novos.append(nv)
        if i:
            comp.append(comp[-1] + (v.co - gola[i - 1].co).length)
    bm.verts.ensure_lookup_table()
    faces = []
    for i in range(n):
        j = (i + 1) % n
        try:
            f = bm.faces.new((gola[i], gola[j], novos[j], novos[i]))
        except ValueError:
            continue
        f.material_index = 1
        faces.append((f, i, j))
    total = comp[-1] + (gola[0].co - gola[-1].co).length
    for f, i, j in faces:
        uj = comp[j] if j else total
        for lp, (u, v) in zip(f.loops, ((comp[i], 0), (uj, 0), (uj, 1), (comp[i], 1))):
            lp[uv].uv = (u, v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    me.update()
    subdividir_com_repouso(ob, 2)
    ob.data.shade_smooth()
    so = ob.modifiers.new('espessura', 'SOLIDIFY')
    so.thickness = 0.0018
    so.offset = -1.0
    so.use_even_offset = True
    so.use_quality_normals = True
    so.use_rim = True
    return inicio



def subdividir_com_repouso(ob, niveis):
    """Catmull-Clark aplicado à malha simulada E a uma cópia com as posições de repouso.
    O modificador sozinho interpola o atributo 'repouso' de outro jeito que as posições, e a
    diferença (sub-milimétrica, mas na escala das letras) entorta as estampas pequenas."""
    if niveis <= 0:
        return
    sc = bpy.context.scene
    me = ob.data
    me_r = me.copy()
    rep = me.attributes['repouso'].data
    for i, v in enumerate(me_r.vertices):
        v.co = rep[i].vector
    ob_r = bpy.data.objects.new('repouso_tmp', me_r)
    sc.collection.objects.link(ob_r)
    novas = []
    for o in (ob, ob_r):
        m = o.modifiers.new('sub', 'SUBSURF')
        m.levels = m.render_levels = niveis
        dg = bpy.context.evaluated_depsgraph_get()
        novas.append(bpy.data.meshes.new_from_object(o.evaluated_get(dg)))
        o.modifiers.remove(m)
    sim, ref = novas
    assert len(sim.vertices) == len(ref.vertices)
    co = np.empty(len(ref.vertices) * 3, dtype=np.float32)
    ref.vertices.foreach_get('co', co)
    if 'repouso' in sim.attributes:
        sim.attributes.remove(sim.attributes['repouso'])
    at = sim.attributes.new('repouso', 'FLOAT_VECTOR', 'POINT')
    at.data.foreach_set('vector', co)
    velha = ob.data
    ob.data = sim
    sim.name = 'camisa'
    bpy.data.objects.remove(ob_r, do_unlink=True)
    for m_ in (velha, me_r, ref):
        if m_.users == 0:
            bpy.data.meshes.remove(m_)


# ---------------------------------------------------------------- nós
class Nos:
    def __init__(self, mat):
        mat.use_nodes = True
        self.nt = mat.node_tree
        self.nt.nodes.clear()
        self.x = 0

    def no(self, tipo, **props):
        n = self.nt.nodes.new(tipo)
        n.location = (self.x, 0)
        self.x += 40
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def liga(self, a, b):
        self.nt.links.new(a, b)

    def m(self, op, a, b=None, clamp_=False):
        n = self.no('ShaderNodeMath', operation=op, use_clamp=clamp_)
        for k, val in enumerate((a, b)):
            if val is None:
                continue
            if isinstance(val, (int, float)):
                n.inputs[k].default_value = val
            else:
                self.liga(val, n.inputs[k])
        return n.outputs[0]

    def vm(self, op, a, b=None):
        n = self.no('ShaderNodeVectorMath', operation=op)
        for k, val in enumerate((a, b)):
            if val is None:
                continue
            if isinstance(val, (tuple, list, Vector)):
                n.inputs[k].default_value = tuple(val)
            else:
                self.liga(val, n.inputs[k])
        return n.outputs['Value'] if op in ('DOT_PRODUCT', 'LENGTH', 'DISTANCE') else n.outputs['Vector']

    def sep(self, v):
        n = self.no('ShaderNodeSeparateXYZ')
        self.liga(v, n.inputs[0])
        return n.outputs['X'], n.outputs['Y'], n.outputs['Z']

    def comb(self, x, y, z=0.0):
        n = self.no('ShaderNodeCombineXYZ')
        for k, val in enumerate((x, y, z)):
            if isinstance(val, (int, float)):
                n.inputs[k].default_value = val
            else:
                self.liga(val, n.inputs[k])
        return n.outputs[0]

    def faixa(self, x, a, b, suave=0.0004):
        """1 entre a e b, com bordas suaves."""
        s1 = self.m('DIVIDE', self.m('SUBTRACT', x, a), suave, True)
        s2 = self.m('DIVIDE', self.m('SUBTRACT', b, x), suave, True)
        return self.m('MULTIPLY', s1, s2)

    def imagem(self, arq, vetor, cor=True, extensao='CLIP', projecao='FLAT'):
        img = bpy.data.images.load(os.path.join(TEX, arq), check_existing=True)
        if not cor:
            img.colorspace_settings.name = 'Non-Color'
        n = self.no('ShaderNodeTexImage', image=img, extension=extensao,
                    interpolation='Linear' if projecao == 'BOX' else INTERP_PLANA, projection=projecao)
        if projecao == 'BOX':
            n.projection_blend = 0.3
        self.liga(vetor, n.inputs['Vector'])
        return n


def decal(N, R, arq, centro, eu, ev, larg, alt, mascara):
    d = N.vm('SUBTRACT', R, centro)
    u = N.m('ADD', N.m('DIVIDE', N.vm('DOT_PRODUCT', d, eu), larg), 0.5)
    v = N.m('ADD', N.m('DIVIDE', N.vm('DOT_PRODUCT', d, ev), alt), 0.5)
    img = N.imagem(arq, N.comb(u, v, 0.0))
    return N.m('MULTIPLY', img.outputs['Alpha'], mascara)


def pesponto(N, ao_longo, distancia, linhas, passo=0.0028):
    """costura tracejada: linhas (distâncias da borda, m) com pontos ao longo da borda."""
    traco = N.m('LESS_THAN', N.m('FRACT', N.m('DIVIDE', ao_longo, passo)), 0.62)
    alt = None
    for d0 in linhas:
        f = N.faixa(distancia, d0 - PESPONTO_MEIA, d0 + PESPONTO_MEIA, PESPONTO_BORDA)
        alt = f if alt is None else N.m('MAXIMUM', alt, f)
    return N.m('MULTIPLY', alt, traco)


def material_malha(nome, raio_manga, rec):
    """Tecido só com o que a região precisa. O SVM do Cycles avalia todos os nós em todo ponto
    (e o relevo, 3 vezes), então cada pedaço da camisa ganha um material com os seus detalhes:
    rec = malha 'caixa' / 'manga-1' / 'manga+1', estampas 'peito' / 'costas' / 'texto',
    pespontos 'barra' / 'barra-1' / 'barra+1', costuras 'cava-1' / 'cava+1' / 'ombro'."""
    mat = bpy.data.materials.new(nome)
    N = Nos(mat)
    R = N.no('ShaderNodeAttribute', attribute_name='repouso', attribute_type='GEOMETRY').outputs['Vector']
    rx, ry, rz = N.sep(R)
    geo = {}

    def manga(lado):
        if lado not in geo:
            q0 = Vector((lado * OMBRO, 0.004, Z_OMBRO))
            cima = Vector((lado * math.sin(ANG_BRACO), 0, math.cos(ANG_BRACO)))
            rel = N.vm('SUBTRACT', R, q0)
            t = N.vm('DOT_PRODUCT', rel, dir_braco(lado))
            c1 = N.vm('DOT_PRODUCT', rel, cima)
            c2 = N.vm('DOT_PRODUCT', rel, (0, -1, 0))
            radial = N.m('SQRT', N.m('ADD', N.m('MULTIPLY', c1, c1), N.m('MULTIPLY', c2, c2)))
            ang = N.m('ARCTAN2', c2, c1)
            lado_ok = N.m('GREATER_THAN', N.m('MULTIPLY', rx, float(lado)), 0.05)
            geo[lado] = (t, radial, ang, lado_ok)
        return geo[lado]

    # estampas (medidas reais das artes-finais)
    tintas = []
    if 'peito' in rec:
        tintas.append(decal(N, R, 'peito.png', ALVO_PEITO, (1, 0, 0), (0, 0, 1), 0.090, 0.090,
                            N.m('LESS_THAN', ry, 0.0)))
    if 'costas' in rec:
        tintas.append(decal(N, R, 'costas.png', ALVO_COSTAS, (-1, 0, 0), (0, 0, 1), 0.260, 0.2579,
                            N.m('GREATER_THAN', ry, 0.0)))
    if 'texto' in rec:
        # o texto enrola no tubo pelo comprimento de arco, como a tinta assenta no tecido
        t, radial, ang, lado_ok = manga(-1)
        u = N.m('ADD', N.m('DIVIDE', N.m('MULTIPLY', N.m('SUBTRACT', ang, ANG_TEXTO), raio_manga), 0.090), 0.5)
        v = N.m('ADD', N.m('DIVIDE', N.m('SUBTRACT', T_TEXTO, t), 0.008), 0.5)
        m = N.m('MULTIPLY', lado_ok, N.m('MULTIPLY', N.faixa(t, 0.12, 0.215, 0.002),
                                          N.m('LESS_THAN', radial, raio_manga + 0.03)))
        tintas.append(N.m('MULTIPLY', N.imagem('manga.png', N.comb(u, v, 0.0)).outputs['Alpha'], m))
    tinta = None
    for x in tintas:
        tinta = x if tinta is None else N.m('MAXIMUM', tinta, x)

    # malha de meia (altura): caixa no corpo; nas mangas as colunas descem do ombro à barra,
    # e a troca de direção acontece na costura da cava, como numa camisa de verdade
    malha = None
    if 'caixa' in rec:
        esc = N.vm('MULTIPLY', R, (1 / 0.0090, 1 / 0.0090, 1 / 0.0096))
        malha = N.sep(N.imagem('malha_altura.png', esc, cor=False, extensao='REPEAT', projecao='BOX').outputs['Color'])[0]
    for lado in (-1, 1):
        if f'manga{lado:+d}' not in rec:
            continue
        t, radial, ang, lado_ok = manga(lado)
        uv = N.comb(N.m('MULTIPLY', ang, raio_manga / 0.0090), N.m('DIVIDE', t, -0.0096), 0.0)
        mm = N.sep(N.imagem('malha_altura.png', uv, cor=False, extensao='REPEAT').outputs['Color'])[0]
        if malha is None:
            malha = mm
            continue
        na_manga = N.m('MULTIPLY', lado_ok, N.m('MULTIPLY', N.m('LESS_THAN', radial, 0.11),
                                                 N.m('GREATER_THAN', t, 0.0293)))
        mix = N.no('ShaderNodeMix', data_type='FLOAT')
        N.liga(na_manga, mix.inputs[0])
        N.liga(malha, mix.inputs[2])
        N.liga(mm, mix.inputs[3])
        malha = mix.outputs[0]

    # pespontos (relevo positivo) e costuras (sulcos)
    pos, neg = [], []
    if 'barra' in rec:
        arco = N.m('MULTIPLY', N.m('ARCTAN2', ry, rx), 0.175)
        pos.append(pesponto(N, arco, N.m('SUBTRACT', rz, Z_BARRA), (0.0155, 0.0215)))
        pos.append(N.m('MULTIPLY', N.faixa(N.m('SUBTRACT', rz, Z_BARRA), -0.01, 0.025, 0.0012), 0.35))
    for lado in (-1, 1):
        if f'barra{lado:+d}' in rec:
            t, radial, ang, lado_ok = manga(lado)
            ok = N.m('MULTIPLY', lado_ok, N.m('LESS_THAN', radial, 0.12))
            dist = N.m('SUBTRACT', MANGA, t)
            pos.append(N.m('MULTIPLY', pesponto(N, N.m('MULTIPLY', ang, 0.075), dist, (0.012, 0.018)), ok))
            pos.append(N.m('MULTIPLY', N.faixa(dist, -0.01, 0.022, 0.001), N.m('MULTIPLY', ok, 0.3)))
        if f'cava{lado:+d}' in rec:
            t, radial, ang, lado_ok = manga(lado)
            ok = N.m('MULTIPLY', lado_ok, N.m('LESS_THAN', radial, 0.13))
            neg.append(N.m('MULTIPLY', N.faixa(t, 0.028, 0.0305, 0.0006), N.m('MULTIPLY', ok, 0.6)))
    if 'ombro' in rec:
        neg.append(N.m('MULTIPLY', N.faixa(ry, 0.0085, 0.0105, 0.0005),
                       N.m('MULTIPLY', N.m('GREATER_THAN', rz, 1.43), 0.5)))
    altura = N.m('MULTIPLY', malha, 0.4 if tinta is None else N.m('SUBTRACT', 0.4, N.m('MULTIPLY', tinta, 0.28)))
    if tinta is not None:
        altura = N.m('ADD', altura, N.m('MULTIPLY', tinta, 0.5))
    if pos:
        p = pos[0]
        for x in pos[1:]:
            p = N.m('MAXIMUM', p, x)
        altura = N.m('ADD', altura, p)
    for x in neg:
        altura = N.m('SUBTRACT', altura, x)
    bump = N.no('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.7
    bump.inputs['Distance'].default_value = 0.0005
    N.liga(altura, bump.inputs['Height'])

    # um BSDF só: tecido e tinta diferem só nos parâmetros
    bsdf = N.no('ShaderNodeBsdfPrincipled')
    params = (('Roughness', 0.86, 0.55), ('Specular IOR Level', 0.25, 0.45), ('Sheen Weight', 0.4, 0.15))
    if tinta is None:
        bsdf.inputs['Base Color'].default_value = VERMELHO
        for nome_p, v_tecido, _ in params:
            bsdf.inputs[nome_p].default_value = v_tecido
    else:
        cor = N.no('ShaderNodeMix', data_type='RGBA')
        N.liga(tinta, cor.inputs[0])
        cor.inputs[6].default_value = VERMELHO
        cor.inputs[7].default_value = CREME
        N.liga(cor.outputs[2], bsdf.inputs['Base Color'])
        for nome_p, v_tecido, v_tinta in params:
            N.liga(N.m('ADD', v_tecido, N.m('MULTIPLY', tinta, v_tinta - v_tecido)), bsdf.inputs[nome_p])
    bsdf.inputs['Sheen Roughness'].default_value = 0.5
    bsdf.inputs['Sheen Tint'].default_value = (1.0, 0.8, 0.78, 1)
    N.liga(bump.outputs['Normal'], bsdf.inputs['Normal'])
    out = N.no('ShaderNodeOutputMaterial')
    N.liga(bsdf.outputs[0], out.inputs['Surface'])
    return mat


def material_avesso():
    """lado de dentro e borda da espessura: malha simples, um pouco mais escura."""
    mat = bpy.data.materials.new('avesso')
    N = Nos(mat)
    R = N.no('ShaderNodeAttribute', attribute_name='repouso', attribute_type='GEOMETRY').outputs['Vector']
    esc = N.vm('MULTIPLY', R, (1 / 0.0090, 1 / 0.0090, 1 / 0.0096))
    malha = N.sep(N.imagem('malha_altura.png', esc, cor=False, extensao='REPEAT', projecao='BOX').outputs['Color'])[0]
    bump = N.no('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.5
    bump.inputs['Distance'].default_value = 0.0005
    N.liga(malha, bump.inputs['Height'])
    b = N.no('ShaderNodeBsdfPrincipled')
    b.inputs['Base Color'].default_value = tuple(c * 0.85 for c in VERMELHO[:3]) + (1,)
    b.inputs['Roughness'].default_value = 0.9
    b.inputs['Specular IOR Level'].default_value = 0.2
    b.inputs['Sheen Weight'].default_value = 0.4
    b.inputs['Sheen Roughness'].default_value = 0.5
    N.liga(bump.outputs['Normal'], b.inputs['Normal'])
    out = N.no('ShaderNodeOutputMaterial')
    N.liga(b.outputs[0], out.inputs['Surface'])
    return mat


def classificar_faces(ob, raio_manga):
    """o que cada face (no repouso) precisa: retorna uma tupla de recursos por face, ou None (gola)."""
    me = ob.data
    nf = len(me.polygons)
    rep = np.empty(len(me.vertices) * 3, np.float32)
    me.attributes['repouso'].data.foreach_get('vector', rep)
    rep = rep.reshape(-1, 3).astype(np.float64)
    lv = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', lv)
    ls = np.empty(nf, np.int32)
    me.polygons.foreach_get('loop_start', ls)
    lt = np.empty(nf, np.int32)
    me.polygons.foreach_get('loop_total', lt)
    mi = np.empty(nf, np.int32)
    me.polygons.foreach_get('material_index', mi)
    pos = rep[lv]
    c = np.add.reduceat(pos, ls) / lt[:, None]
    face_de = np.repeat(np.arange(nf), lt)
    raio = np.maximum.reduceat(np.linalg.norm(pos - c[face_de], axis=1), ls)
    m = raio + 0.003
    x, y, z = c[:, 0], c[:, 1], c[:, 2]
    tem = {
        'peito': (y < 0) & (abs(x - ALVO_PEITO.x) < 0.045 + m) & (abs(z - ALVO_PEITO.z) < 0.045 + m),
        'costas': (y > 0) & (abs(x - ALVO_COSTAS.x) < 0.13 + m) & (abs(z - ALVO_COSTAS.z) < 0.129 + m),
        'barra': z < Z_BARRA + 0.025 + m,
        'ombro': (abs(y - 0.0095) < 0.001 + m) & (z > 1.43 - m),
    }
    so_manga = np.zeros(nf, bool)
    for lado in (-1, 1):
        q0 = np.array((lado * OMBRO, 0.004, Z_OMBRO))
        d = np.array(dir_braco(lado))
        cima = np.array((lado * math.sin(ANG_BRACO), 0, math.cos(ANG_BRACO)))
        rel = c - q0
        t = rel @ d
        c1, c2 = rel @ cima, -rel[:, 1]
        radial = np.hypot(c1, c2)
        ang = np.arctan2(c2, c1)
        lado_ok = x * lado > 0.05 - m
        tem[f'manga{lado:+d}'] = lado_ok & (radial < 0.11 + m) & (t > 0.0293 - m)
        so_manga |= (x * lado > 0.05 + m) & (radial < 0.11 - m) & (t > 0.0293 + m)
        tem[f'barra{lado:+d}'] = lado_ok & (radial < 0.12 + m) & (MANGA - t > -0.01 - m) & (MANGA - t < 0.022 + m)
        tem[f'cava{lado:+d}'] = lado_ok & (radial < 0.13 + m) & (t > 0.028 - m) & (t < 0.0305 + m)
        if lado == -1:
            meia = 0.045 / raio_manga
            tem['texto'] = (lado_ok & (radial < raio_manga + 0.03 + m) & (abs(t - T_TEXTO) < 0.004 + m)
                            & (abs(ang - ANG_TEXTO) < meia + m / raio_manga))
    tem['caixa'] = ~so_manga
    nomes = list(tem)
    recursos = []
    for f in range(nf):
        if mi[f] == 1:
            recursos.append(None)
        else:
            recursos.append(tuple(n for n in nomes if tem[n][f]))
    return recursos


def material_ribana():
    mat = bpy.data.materials.new('ribana')
    N = Nos(mat)
    uvn = N.no('ShaderNodeUVMap', uv_map='gola')
    u, v, _ = N.sep(uvn.outputs['UV'])
    # ribana 1x1: cordões perpendiculares à borda, a cada 1,5 mm
    onda = N.m('SINE', N.m('MULTIPLY', u, 2 * math.pi / 0.0015))
    alt = N.m('MULTIPLY', N.m('ADD', onda, 1.0), 0.5)
    costura = N.faixa(v, 0.06, 0.10, 0.01)
    alt = N.m('SUBTRACT', alt, N.m('MULTIPLY', costura, 0.8))
    bump = N.no('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.5
    bump.inputs['Distance'].default_value = 0.0004
    N.liga(alt, bump.inputs['Height'])
    b = N.no('ShaderNodeBsdfPrincipled')
    b.inputs['Base Color'].default_value = tuple(c * 0.92 for c in VERMELHO[:3]) + (1,)
    b.inputs['Roughness'].default_value = 0.85
    b.inputs['Specular IOR Level'].default_value = 0.25
    b.inputs['Sheen Weight'].default_value = 0.4
    b.inputs['Sheen Roughness'].default_value = 0.5
    b.inputs['Sheen Tint'].default_value = (1.0, 0.8, 0.78, 1)
    N.liga(bump.outputs['Normal'], b.inputs['Normal'])
    out = N.no('ShaderNodeOutputMaterial')
    N.liga(b.outputs[0], out.inputs['Surface'])
    return mat


def arvore_repouso(ob):
    me = ob.data
    rep = me.attributes['repouso'].data
    kd = KDTree(len(me.vertices))
    for i in range(len(me.vertices)):
        kd.insert(Vector(rep[i].vector), i)
    kd.balance()
    return kd


def na_peca(ob, kd, alvo, lado_y=None, k=10):
    """posição e normal simuladas do ponto da peça cujo repouso é 'alvo' (média dos k vizinhos).
    Com lado_y, o alvo é só (x, z): acha primeiro a superfície de repouso daquele lado."""
    me = ob.data
    if lado_y is not None:
        rep = me.attributes['repouso'].data
        melhor, dmin = None, 1e9
        for i in range(len(me.vertices)):
            r = rep[i].vector
            if r[1] * lado_y <= 0:
                continue
            dd = (r[0] - alvo.x) ** 2 + (r[2] - alvo.z) ** 2
            if dd < dmin:
                dmin, melhor = dd, Vector(r)
        alvo = melhor
    pos, nor, tot = Vector(), Vector(), 0.0
    for _, i, dist in kd.find_n(alvo, k):
        w = 1.0 / (dist + 0.002)
        pos += me.vertices[i].co * w
        nor += me.vertices[i].normal * w
        tot += w
    return pos / tot, nor.normalized()


def raio_da_manga(ob):
    """raio do tubo da manga no repouso, na altura do texto."""
    rep = ob.data.attributes['repouso'].data
    rs = []
    for i in range(len(ob.data.vertices)):
        rel = Vector(rep[i].vector) - P0M
        t = rel.dot(DM)
        if abs(t - T_TEXTO) < 0.008 and rep[i].vector[0] < -0.12:
            a = math.atan2(rel.dot(E2M), rel.dot(E1M))
            if 0.2 < a < 1.6:
                rs.append(math.hypot(rel.dot(E1M), rel.dot(E2M)))
    return float(np.median(rs))


# ---------------------------------------------------------------- estúdio
def luz_area(nome, loc, alvo, tam, energia, cor=(1, 1, 1), forma='RECTANGLE', tam_y=None, pai=None):
    ld = bpy.data.lights.new(nome, 'AREA')
    ld.shape = forma
    ld.size = tam
    if tam_y:
        ld.size_y = tam_y
    ld.energy = energia
    ld.color = cor
    ob = bpy.data.objects.new(nome, ld)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(alvo) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    ob.visible_camera = False
    if pai:
        ob.parent = pai
    return ob


def parede():
    """parede creme de estúdio atrás da camisa (recebe a sombra e um halo de luz própria)."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 1.7, 1.2), rotation=(math.radians(90), 0, 0))
    ob = bpy.context.object
    ob.name = 'parede'
    ob.scale = (10, 6, 1)
    mat = bpy.data.materials.new('parede')
    N = Nos(mat)
    b = N.no('ShaderNodeBsdfPrincipled')
    b.inputs['Base Color'].default_value = tuple(c * 0.86 for c in CREME[:3]) + (1,)
    b.inputs['Roughness'].default_value = 1.0
    b.inputs['Specular IOR Level'].default_value = 0.0
    out = N.no('ShaderNodeOutputMaterial')
    N.liga(b.outputs[0], out.inputs['Surface'])
    ob.data.materials.append(mat)
    ob.visible_shadow = False
    return ob


def camera(nome, lente, abertura=None, pai=None):
    cd = bpy.data.cameras.new(nome)
    cd.lens = lente
    cd.sensor_width = 36
    cd.clip_start = 0.02
    if abertura:
        cd.dof.use_dof = True
        cd.dof.aperture_fstop = abertura
        cd.dof.aperture_blades = 7
    ob = bpy.data.objects.new(nome, cd)
    bpy.context.scene.collection.objects.link(ob)
    if pai:
        ob.parent = pai
    return ob


_EULER = {}


def orientar(ob, loc, frente, cima=Vector((0, 0, 1)), rolar=0.0):
    """posiciona a câmera olhando para 'frente', com 'cima' para cima (girada 'rolar' graus)."""
    f = Vector(frente).normalized()
    r = f.cross(Vector(cima)).normalized()
    u = r.cross(f)
    if rolar:
        a = math.radians(rolar)
        r, u = r * math.cos(a) + u * math.sin(a), u * math.cos(a) - r * math.sin(a)
    m = Matrix((r, u, -f)).transposed()
    ob.location = loc
    e = m.to_euler('XYZ', _EULER[ob.name]) if ob.name in _EULER else m.to_euler('XYZ')
    ob.rotation_euler = e
    _EULER[ob.name] = e.copy()


def plano_de(t):
    return max(k for k in range(NP) if CORTES[k] <= t + 1e-9)


def rotacao(t, k):
    """giro da camisa (graus) no plano k: sempre no mesmo sentido, de corte em corte."""
    x = clamp((t - CORTES[k]) / (CORTES[k + 1] - CORTES[k]))
    if k == 0:
        return lerp(6, -6, x)
    if k == 1:
        return lerp(38, 30, x)
    if k == 2:
        return lerp(188, 181, x)
    if k == 3:
        return lerp(180, 8, 0.35 * x + 0.65 * ease(x))
    return lerp(-16, -26, 1 - (1 - x) ** 2)


def chave(ob, *props):
    for p in props:
        ob.keyframe_insert(p)


def main(MOD, SAIDA):
    bpy.ops.wm.open_mainfile(filepath=MOD)
    bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
    sc = bpy.context.scene
    camisa = bpy.data.objects['camisa']
    corpo = bpy.data.objects.get('corpo')
    if corpo:
        bpy.data.objects.remove(corpo, do_unlink=True)
    camisa.rotation_euler = (0, 0, 0)

    # centros das estampas no repouso (a projeção é em y; só x e z importam)
    alvos = {'peito': ALVO_PEITO, 'costas': ALVO_COSTAS}
    acabamento(camisa)
    raio = raio_da_manga(camisa)
    recursos = classificar_faces(camisa, raio)
    combos = sorted({r for r in recursos if r is not None}, key=lambda r: (len(r), r))
    me = camisa.data
    me.materials.clear()
    for r in combos:
        me.materials.append(material_malha('malha ' + ' '.join(r), raio, r))
    me.materials.append(material_ribana())
    me.materials.append(material_avesso())           # último: o solidify joga o avesso e a borda aqui
    idx = {r: i for i, r in enumerate(combos)}
    me.polygons.foreach_set('material_index', [len(combos) if r is None else idx[r] for r in recursos])
    so = camisa.modifiers['espessura']
    so.material_offset = so.material_offset_rim = len(me.materials)
    print('materiais:', len(combos), '| faces por material:',
          {' '.join(r): sum(1 for x in recursos if x == r) for r in combos})

    # pontos da peça simulada para mirar as câmeras (coordenadas da camisa)
    kd = arvore_repouso(camisa)
    peito_p, peito_n = na_peca(camisa, kd, alvos['peito'], lado_y=-1)
    costas_p, costas_n = na_peca(camisa, kd, alvos['costas'], lado_y=+1)

    def rp(a, dt=0.0):
        return P0M + DM * (T_TEXTO + dt) + (E1M * math.cos(a) + E2M * math.sin(a)) * raio
    angs = np.linspace(0.15, 1.65, 31)
    am = []
    for a in angs:
        p, n = na_peca(camisa, kd, rp(a, 0.008))
        pa, _ = na_peca(camisa, kd, rp(a, -0.014))
        pb, _ = na_peca(camisa, kd, rp(a, 0.014))
        am.append(list(p) + list(n) + list(pa - pb))
    coef = np.polyfit(angs, np.array(am), 3)

    def manga_em(a):
        v = np.polyval(coef, a)
        return Vector(v[0:3]), Vector(v[3:6]).normalized(), Vector(v[6:9]).normalized()

    # ---------------- mundo e luz
    w = bpy.data.worlds.new('estudio')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Strength'].default_value = 1.0
    bg.inputs['Color'].default_value = (0.016, 0.013, 0.010, 1)
    par = parede()
    chave_l = luz_area('chave', (-1.9, -2.2, 2.3), (0, 0, 1.2), 1.6, 1, (1.0, 0.95, 0.88))
    preench = luz_area('preenchimento', (2.3, -2.3, 1.2), (0, 0, 1.15), 2.4, 1, (0.95, 0.96, 1.0))
    topo = luz_area('topo', (0, -0.4, 3.0), (0, 0, 1.3), 1.2, 1, (1.0, 0.97, 0.93))
    contorno_e = luz_area('contorno_e', (-1.5, 1.3, 1.55), (0, 0, 1.2), 0.25, 1, (1.0, 0.78, 0.5), tam_y=1.8)
    contorno_d = luz_area('contorno_d', (1.5, 1.3, 1.6), (0, 0, 1.2), 0.25, 1, (1.0, 0.78, 0.5), tam_y=1.8)
    base = {chave_l: 420 * LUZ, preench: 90 * LUZ, topo: 70 * LUZ,
            contorno_e: 260 * ARO, contorno_d: 260 * ARO}
    so_camisa = bpy.data.collections.new('recebe_contorno')
    sc.collection.children.link(so_camisa)
    so_camisa.objects.link(camisa)
    for luz in (contorno_e, contorno_d):
        luz.light_linking.receiver_collection = so_camisa
    luz_parede = luz_area('luz_parede', (0, 0.85, 0.45), (0, 1.7, 1.35), 0.8, 1, (1.0, 0.93, 0.82), forma='DISK')
    col = bpy.data.collections.new('recebe_luz_parede')     # o halo só acende a parede
    sc.collection.children.link(col)
    col.objects.link(par)
    luz_parede.light_linking.receiver_collection = col
    base[luz_parede] = PAREDE
    # luzes rasantes presas à camisa: uma atravessa o peito, outra corre rente à manga
    rasante = luz_area('rasante', (0.9, -0.55, 1.42), (0.09, -0.16, 1.31), 0.18, 0, (1.0, 0.9, 0.78), pai=camisa)
    pc, nc, cc = manga_em(ANG_TEXTO)
    tang = (-nc).cross(cc).normalized()
    rasante_m = luz_area('rasante_manga', pc + tang * 0.55 + nc * 0.10 + cc * 0.12, pc, 0.12, 0,
                         (1.0, 0.9, 0.78), pai=camisa)
    E_RAS, E_RASM = 18 * LUZ, 26 * LUZ

    # ---------------- câmeras (uma por plano) e marcadores de corte
    c_peito = camera('cam_peito', 85, 2.8, pai=camisa)
    c_manga = camera('cam_manga', 85, 5.6, pai=camisa)
    c_costas = camera('cam_costas', 70, 4.0, pai=camisa)
    c_giro = camera('cam_giro', 50, 5.6)
    c_assin = camera('cam_assinatura', 65, 5.6)
    cams = [c_peito, c_manga, c_costas, c_giro, c_assin]
    sc.timeline_markers.clear()
    for k, cm in enumerate(cams):
        mk = sc.timeline_markers.new(cm.name, frame=int(round(CORTES[k] * FPS)) + 1)
        mk.camera = cm
    sc.camera = c_peito
    Z = Vector((0, 0, 1))
    alvo_giro = Vector((0, 0, 1.13))

    sc.frame_start, sc.frame_end = 1, NQ
    sc.render.fps = FPS
    for q in range(1, NQ + 1):
        t = (q - 1) / FPS
        sc.frame_set(q)
        k = plano_de(t)
        # rotação da camisa (com chaves de guarda no corte: o borrão de movimento não atravessa o corte)
        camisa.rotation_euler = (0, 0, math.radians(rotacao(t, k)))
        chave(camisa, 'rotation_euler')
        if k > 0 and q == int(round(CORTES[k] * FPS)) + 1:
            for dq, kk in ((-0.3, k), (-0.7, k - 1)):
                camisa.rotation_euler = (0, 0, math.radians(rotacao(t + dq / FPS, kk)))
                camisa.keyframe_insert('rotation_euler', frame=q + dq)
            camisa.rotation_euler = (0, 0, math.radians(rotacao(t, k)))

        # luzes: no primeiro plano o estúdio acende devagar, depois da rasante
        geral = ease((t - 0.25) / 1.6) if k == 0 else (0.6 if k == 1 else 1.0)
        for luz, e in base.items():
            aro = luz in (contorno_e, contorno_d)
            if luz is luz_parede:
                luz.data.energy = e * (0.15 + 0.85 * geral if k == 0 else 1.0)
            else:
                luz.data.energy = e * ((0.4 + 0.6 * geral) if aro else (0.15 + 0.85 * geral))
            luz.data.keyframe_insert('energy')
        rasante.data.energy = E_RAS * ease(t / 1.1) if k == 0 else 0.0
        rasante.data.keyframe_insert('energy')
        rasante_m.data.energy = E_RASM if k == 1 else 0.0
        rasante_m.data.keyframe_insert('energy')
        # obturador: fechado nos closes (estampa e malha nítidas), mais aberto no giro
        sc.render.motion_blur_shutter = 0.25 if k <= 2 else 0.45
        sc.render.keyframe_insert('motion_blur_shutter')

        # 1. peito: macro no miolo da flor, abre até o símbolo inteiro
        x = clamp(t / CORTES[1])
        dist = lerp(0.27, 0.52, ease(x))
        u0 = (Z - peito_n * Z.dot(peito_n)).normalized()
        r0 = (-peito_n).cross(u0)
        alvo = peito_p + r0 * lerp(-0.004, 0.0, ease(x)) + u0 * lerp(0.003, 0.0, ease(x))
        orientar(c_peito, alvo + peito_n * dist, -peito_n, u0, rolar=lerp(-5, 0, ease(x)))
        c_peito.data.dof.focus_distance = dist
        c_peito.data.dof.aperture_fstop = lerp(2.8, 5.6, x)
        chave(c_peito, 'location', 'rotation_euler')
        c_peito.data.dof.keyframe_insert('focus_distance')
        c_peito.data.dof.keyframe_insert('aperture_fstop')

        # 2. manga: contorna o tubo lendo o texto (o foco acompanha a letra)
        x = clamp((t - CORTES[1]) / (CORTES[2] - CORTES[1]))
        p, n, cima = manga_em(lerp(0.55, 1.25, suave(x)))
        orientar(c_manga, p + n * 0.27, -n, cima)
        c_manga.data.dof.focus_distance = 0.27
        chave(c_manga, 'location', 'rotation_euler')
        c_manga.data.dof.keyframe_insert('focus_distance')

        # 3. costas: aproxima da assinatura em arco suave
        x = clamp((t - CORTES[2]) / (CORTES[3] - CORTES[2]))
        dist = lerp(1.5, 1.24, ease(x))
        d = Matrix.Rotation(math.radians(lerp(9, 2, x)), 3, 'Z') @ Vector((costas_n.x, costas_n.y, 0)).normalized()
        loc = costas_p + d * dist + Vector((0, 0, lerp(0.08, 0.03, x)))
        orientar(c_costas, loc, costas_p - loc)
        c_costas.data.dof.focus_distance = (costas_p - loc).length
        chave(c_costas, 'location', 'rotation_euler')
        c_costas.data.dof.keyframe_insert('focus_distance')

        # 4. giro: plano geral, aproxima devagar
        x = clamp((t - CORTES[3]) / (CORTES[4] - CORTES[3]))
        dist = lerp(2.45, 2.25, ease(x))
        a = math.radians(lerp(-6, 4, x))
        loc = alvo_giro + Vector((math.sin(a) * dist, -math.cos(a) * dist, 0.12))
        orientar(c_giro, loc, alvo_giro - loc)
        c_giro.data.dof.focus_distance = dist
        chave(c_giro, 'location', 'rotation_euler')
        c_giro.data.dof.keyframe_insert('focus_distance')

        # 5. assinatura: camisa no terço direito, espaço para o título à esquerda
        x = clamp((t - CORTES[4]) / (CORTES[5] - CORTES[4]))
        dist = lerp(3.3, 3.12, ease(x))
        alvo4 = Vector((-0.30, 0, 1.14))
        loc = alvo4 + Vector((0.0, -dist, 0.06))
        orientar(c_assin, loc, alvo4 - loc)
        c_assin.data.dof.focus_distance = (Vector((0, 0, 1.14)) - loc).length
        chave(c_assin, 'location', 'rotation_euler')
        c_assin.data.dof.keyframe_insert('focus_distance')

    # ---------------- render
    r = sc.render
    r.engine = 'CYCLES'
    r.resolution_x, r.resolution_y = 1920, 1080
    r.resolution_percentage = 100
    r.use_motion_blur = True
    r.use_persistent_data = True
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_depth = '8'
    cy = sc.cycles
    cy.device = 'CPU'
    cy.samples = 16
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.04
    cy.adaptive_min_samples = 8
    cy.use_denoising = True
    cy.denoiser = 'OPENIMAGEDENOISE'
    cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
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
    for nome in ('Khronos PBR Neutral', 'AgX', 'Standard'):
        try:
            vs.view_transform = nome
            break
        except TypeError:
            continue
    vs.look = 'None'
    vs.exposure = 0.0
    sc.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=SAIDA)
    print('ok', SAIDA, 'quadros', NQ, 'raio da manga %.4f' % raio,
          'peito', tuple(round(c, 3) for c in peito_p), tuple(round(c, 2) for c in peito_n),
          'costas', tuple(round(c, 3) for c in costas_p), tuple(round(c, 2) for c in costas_n))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])

"""Tecido ao vento da campanha (planos 'brisa' e 'final').

A camisa de modelo.py volta a ser tecido, com o mesmo manequim de colisão e os mesmos parâmetros,
e recebe um vento em rajadas. Cada quadro da simulação passa pelo acabamento de cena3d.py
(suavização, ribana da gola, subdivisão) com a topologia da peça parada e vira uma amostra de um
cache de posições PC2, que campanha3d.py lê com o modificador Mesh Cache. As estampas seguem o
atributo 'repouso', então acompanham o pano.

uso: python vento.py <camisa_simulada.blend> <saida.pc2>
     FORCA, AZ e ELEV ajustam o vento; AMOSTRAS=n grava só as n primeiras amostras (teste);
     BAIXA=arquivo.npy guarda também as posições da malha simulada, para medir o movimento.

Tempo: a amostra 0 do cache é o quadro 660 da campanha, o último antes da brisa. A simulação começa
PRE quadros antes, com o vento subindo do zero, para o pano já estar em movimento no corte; o vento
sopra em rajadas durante a brisa e morre no começo do plano final, e o pano assenta.
"""
import math
import os
import struct
import sys
import time

import bpy  # noqa: I001
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cena3d as base  # noqa: E402
from campanha3d import FPS, INI, NQ  # noqa: E402

E = os.environ.get
FORCA = float(E('FORCA', 30000))   # intensidade do campo (a massa por vértice da simulação é alta)
AZ = float(E('AZ', 20))            # para onde o vento sopra, no mundo, com a camisa girada como na brisa
                                   # (0 = para a direita do quadro, 90 = para o fundo)
ELEV = float(E('ELEV', 10))        # graus acima da horizontal
GIRO_BRISA = 33.0                  # rotação da camisa no meio da brisa (campanha3d: 30 -> 36)
PRE = 36                           # quadros de pré-rolagem
Q0 = INI['brisa'] - 1              # quadro da campanha da amostra 0
NAMOSTRAS = int(E('AMOSTRAS', NQ + 2 - Q0))   # até um quadro depois do fim, para o borrão de movimento


def quadro_da_campanha(f):
    """quadro f da simulação (começa em 1) -> quadro da campanha."""
    return Q0 - PRE + f - 1


def envelope(q):
    """intensidade relativa do vento no quadro q da campanha: sobe na pré-rolagem, rajadas na brisa,
    morre no começo do plano final."""
    sobe = base.ease((q - (Q0 - PRE)) / 24)
    desce = 1 - base.ease((q - (INI['final'] - 4)) / 40)
    t = q / FPS
    rajada = (0.75 + 0.25 * math.sin(2 * math.pi * t / 1.9 + 0.4)
              + 0.15 * math.sin(2 * math.pi * t / 0.83 + 1.3)
              + 0.08 * math.sin(2 * math.pi * t / 0.41 + 2.1))
    return sobe * desce * rajada


def direcao(q):
    """direção do vento nas coordenadas da camisa: oscila devagar em volta da direção principal."""
    t = q / FPS
    az = math.radians(AZ + 10 * math.sin(2 * math.pi * t / 2.7 + 0.7) - GIRO_BRISA)
    el = math.radians(ELEV + 6 * math.sin(2 * math.pi * t / 1.6))
    return Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))


class PC2:
    """cache de posições no formato PC2: cabeçalho de 32 bytes e as amostras em float32."""

    def __init__(self, caminho, npontos, inicio):
        self.f = open(caminho, 'wb')
        self.npontos = npontos
        self.n = 0
        self.f.write(struct.pack('<12siiffi', b'POINTCACHE2\0', 1, npontos, float(inicio), 1.0, 0))

    def grava(self, co):
        assert co.shape == (self.npontos, 3)
        self.f.write(np.ascontiguousarray(co, dtype='<f4').tobytes())
        self.n += 1

    def fecha(self):
        self.f.seek(28)
        self.f.write(struct.pack('<i', self.n))
        self.f.close()


def acabar(me0, co, inicio):
    """acabamento de uma pose: devolve o início da gola, as posições da malha acabada e a ordem
    dos vértices nas faces (para conferir que a topologia é a mesma em todos os quadros)."""
    me = me0.copy()
    if co is not None:
        me.vertices.foreach_set('co', np.ascontiguousarray(co, np.float32).ravel())
        me.update()
    ob = bpy.data.objects.new('quadro', me)
    bpy.context.scene.collection.objects.link(ob)
    ini = base.acabamento(ob, inicio)
    m = ob.data
    n = len(m.vertices)
    out = np.empty(n * 3, np.float32)
    m.vertices.foreach_get('co', out)
    lv = np.empty(len(m.loops), np.int32)
    m.loops.foreach_get('vertex_index', lv)
    bpy.data.objects.remove(ob, do_unlink=True)
    if m.users == 0:
        bpy.data.meshes.remove(m)
    return ini, out.reshape(n, 3), lv


def main(MOD, SAIDA):
    t0 = time.time()
    bpy.ops.wm.open_mainfile(filepath=MOD)
    bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
    sc = bpy.context.scene
    camisa = bpy.data.objects['camisa']
    corpo = bpy.data.objects['corpo']
    me0 = camisa.data.copy()                   # molde de cada quadro: a malha parada, sem chaves de forma
    me0.name = 'molde'
    nv = len(me0.vertices)
    parada = np.empty(nv * 3, np.float32)
    me0.vertices.foreach_get('co', parada)
    parada = parada.reshape(nv, 3)

    # a peça parada acabada fixa o início da costura da gola e, com ele, a topologia de todos os quadros
    inicio, co_ref, lv_ref = acabar(me0, None, None)
    print('peça acabada: %d vértices, gola começa no vértice %d (%.1fs)' % (len(co_ref), inicio, time.time() - t0),
          flush=True)

    # comprimento de repouso das molas: a casca antes da simulação (atributo 'repouso'), como em modelo.py,
    # então a pose assentada já está em equilíbrio e o pano não cede sozinho
    camisa.shape_key_add(name='base', from_mix=False)
    chave = camisa.shape_key_add(name='repouso', from_mix=False)
    rep = np.empty(nv * 3, np.float32)
    camisa.data.attributes['repouso'].data.foreach_get('vector', rep)
    chave.data.foreach_set('co', rep)
    chave.value = 0.0

    col = corpo.modifiers.new('colisao', 'COLLISION')
    cs = corpo.collision
    cs.thickness_outer = 0.004
    cs.thickness_inner = 0.02
    cs.cloth_friction = 6
    cs.damping = 0.6

    cl = camisa.modifiers.new('tecido', 'CLOTH')
    s = cl.settings
    s.quality = 10
    s.mass = 0.08
    s.air_damping = 1.0
    s.tension_stiffness = 15
    s.compression_stiffness = 15
    s.shear_stiffness = 6
    s.bending_stiffness = 1.2
    s.tension_damping = 6
    s.compression_damping = 6
    s.shear_damping = 6
    s.bending_damping = 0.6
    s.shrink_min = 0.0
    if E('REPOUSO', '1') == '1':
        s.rest_shape_key = chave
    c = cl.collision_settings
    c.collision_quality = 4
    c.distance_min = 0.004
    c.use_self_collision = False
    s.effector_weights.wind = 1.0

    # vento: um campo uniforme, com intensidade e direção animadas quadro a quadro
    bpy.ops.object.effector_add(type='WIND')
    vento = bpy.context.object
    vento.name = 'vento'
    vento.field.shape = 'PLANE'
    vento.field.flow = 0.0
    vento.field.noise = 0.0
    nsim = PRE + NAMOSTRAS
    ant = None
    for f in range(1, nsim + 1):
        q = quadro_da_campanha(f)
        d = direcao(q)
        vento.location = Vector((0, 0, 1.15)) - d * 1.5
        vento.rotation_euler = d.to_track_quat('Z', 'Y').to_euler('XYZ', ant) if ant else \
            d.to_track_quat('Z', 'Y').to_euler()
        ant = vento.rotation_euler.copy()
        vento.field.strength = FORCA * envelope(q)
        vento.keyframe_insert('location', frame=f)
        vento.keyframe_insert('rotation_euler', frame=f)
        vento.keyframe_insert('field.strength', frame=f)

    cl.point_cache.frame_start = 1
    cl.point_cache.frame_end = nsim
    sc.frame_start, sc.frame_end = 1, nsim
    baixa = np.empty((NAMOSTRAS, nv, 3), np.float32)
    buf = np.empty(nv * 3, np.float32)
    t1 = time.time()
    for f in range(1, nsim + 1):
        sc.frame_set(f)
        k = f - PRE - 1
        if k >= 0:
            ev = camisa.evaluated_get(bpy.context.evaluated_depsgraph_get())
            m = ev.to_mesh()
            m.vertices.foreach_get('co', buf)
            ev.to_mesh_clear()
            baixa[k] = buf.reshape(nv, 3)
        if f % 12 == 0 or f == nsim:
            ev = camisa.evaluated_get(bpy.context.evaluated_depsgraph_get())
            m = ev.to_mesh()
            m.vertices.foreach_get('co', buf)
            ev.to_mesh_clear()
            desl = np.linalg.norm(buf.reshape(nv, 3) - parada, axis=1)
            print('  simulação %d/%d (quadro %d)  vento %.0f  desloc. médio %.1f mm, máx %.1f mm  %.0fs'
                  % (f, nsim, quadro_da_campanha(f), vento.field.strength, desl.mean() * 1000,
                     desl.max() * 1000, time.time() - t1), flush=True)
    if E('BAIXA'):
        np.save(E('BAIXA'), baixa)

    # tira a simulação de cena antes do acabamento quadro a quadro
    camisa.modifiers.remove(cl)
    corpo.modifiers.remove(col)
    bpy.data.objects.remove(vento, do_unlink=True)
    sc.frame_set(1)

    pc2 = PC2(SAIDA, len(co_ref), Q0)
    t2 = time.time()
    for k in range(NAMOSTRAS):
        _, co, lv = acabar(me0, baixa[k], inicio)
        if len(co) != len(co_ref) or not np.array_equal(lv, lv_ref):
            raise SystemExit('quadro %d: a malha acabada mudou de topologia' % k)
        pc2.grava(co)
        if k % 20 == 0 or k == NAMOSTRAS - 1:
            print('  acabamento %d/%d  %.0fs' % (k + 1, NAMOSTRAS, time.time() - t2), flush=True)
    pc2.fecha()
    print('ok', SAIDA, '%d amostras de %d vértices a partir do quadro %d, %.0fs'
          % (pc2.n, len(co_ref), Q0, time.time() - t0))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])

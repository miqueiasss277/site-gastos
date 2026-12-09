"""Modelo 3D da camisa: manequim invisível + camisa simulada como tecido.

Etapas: corpo (colisão) -> casca da camisa no formato vestido -> aberturas (barra, mangas, gola)
-> simulação de tecido (gravidade, colisão, leve folga) -> grava modelo.blend.
Unidades em metros. A camisa olha para -Y (câmera em -Y); o lado esquerdo de quem veste fica em +X.
uso: python modelo.py <saida.blend> [quadros_de_simulacao]
"""
import math
import os
import sys
import time

import bpy  # noqa: I001  (bpy antes de bmesh)
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SAIDA = sys.argv[1] if len(sys.argv) > 1 else 'modelo.blend'
NSIM = int(sys.argv[2]) if len(sys.argv) > 2 else 36

ANG_BRACO = math.radians(45)          # braços 45° abaixo da horizontal
OMBRO = 0.172                         # x da articulação do ombro
Z_OMBRO = 1.395
Z_BARRA = 0.86                        # altura da barra (63 cm abaixo do ombro, junto à gola)
MANGA = 0.215                         # comprimento da manga a partir da articulação


def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def ativar(ob):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)


def aplicar(ob, mod):
    ativar(ob)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def superelipse(a, b, n, ang):
    c, s = math.cos(ang), math.sin(ang)
    return a * math.copysign(abs(c) ** (2 / n), c), b * math.copysign(abs(s) ** (2 / n), s)


def novo_objeto(nome, bm):
    me = bpy.data.meshes.new(nome)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(nome, me)
    bpy.context.collection.objects.link(ob)
    return ob


def loft(nome, secoes, seg=72, n=2.0):
    """secoes: (z, meia-largura, meia-profundidade, deslocamento y). Fecha em cima e embaixo."""
    bm = bmesh.new()
    aneis = []
    for (z, a, b, dy) in secoes:
        aneis.append([bm.verts.new((*(lambda p: (p[0], p[1] + dy))(superelipse(a, b, n, 2 * math.pi * i / seg)), z))
                      for i in range(seg)])
    for A, B in zip(aneis, aneis[1:]):
        for i in range(seg):
            bm.faces.new((A[i], A[(i + 1) % seg], B[(i + 1) % seg], B[i]))
    bm.faces.new(list(reversed(aneis[0])))
    bm.faces.new(aneis[-1])
    return novo_objeto(nome, bm)


def tubo(nome, p0, d, raios, seg=48):
    """tubo fechado ao longo de d a partir de p0; raios: lista (distância, raio)."""
    d = Vector(d).normalized()
    u = d.cross(Vector((0, 1, 0))).normalized()
    v = d.cross(u).normalized()
    bm = bmesh.new()
    aneis = []
    for (t, r) in raios:
        c = Vector(p0) + d * t
        aneis.append([bm.verts.new(c + (u * math.cos(2 * math.pi * i / seg) + v * math.sin(2 * math.pi * i / seg)) * r)
                      for i in range(seg)])
    for A, B in zip(aneis, aneis[1:]):
        for i in range(seg):
            bm.faces.new((A[i], A[(i + 1) % seg], B[(i + 1) % seg], B[i]))
    bm.faces.new(list(reversed(aneis[0])))
    bm.faces.new(aneis[-1])
    return novo_objeto(nome, bm)


def esfera(nome, c, r):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=48, ring_count=24, location=c)
    ob = bpy.context.object
    ob.name = nome
    ob.scale = r if isinstance(r, tuple) else (r, r, r)
    bpy.ops.object.transform_apply(scale=True)
    return ob


def unir(nome, obs, voxel, suavizar=8):
    ativar(obs[0])
    for o in obs[1:]:
        o.select_set(True)
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = nome
    m = ob.modifiers.new('remesh', 'REMESH')
    m.mode = 'VOXEL'
    m.voxel_size = voxel
    aplicar(ob, m)
    if suavizar:
        s = ob.modifiers.new('suave', 'LAPLACIANSMOOTH')
        s.iterations = suavizar
        s.lambda_factor = 0.6
        s.use_volume_preserve = True
        aplicar(ob, s)
    return ob


def dir_braco(lado):
    return Vector((lado * math.cos(ANG_BRACO), 0, -math.sin(ANG_BRACO)))


# ---------------------------------------------------------------- manequim (só colisão, não aparece)
def corpo():
    tronco = loft('tronco', [
        (0.70, 0.165, 0.112, 0.0), (0.85, 0.166, 0.112, 0.0), (0.95, 0.162, 0.108, 0.0), (1.06, 0.150, 0.100, 0.0),
        (1.16, 0.160, 0.106, -0.004), (1.26, 0.174, 0.116, -0.008), (1.34, 0.180, 0.114, -0.006),
        (1.41, 0.182, 0.100, 0.0), (1.455, 0.160, 0.084, 0.006), (1.49, 0.095, 0.066, 0.01),
        (1.53, 0.058, 0.055, 0.012), (1.64, 0.054, 0.050, 0.014)], n=2.4)
    obs = [tronco]
    for lado in (-1, 1):
        p0 = Vector((lado * OMBRO, 0.004, Z_OMBRO))
        obs.append(tubo('braco', p0, dir_braco(lado), [(-0.02, 0.05), (0.10, 0.049), (0.22, 0.045), (0.32, 0.040)]))
        obs.append(esfera('deltoide', p0 + Vector((lado * 0.006, 0, 0.004)), (0.058, 0.056, 0.058)))
    return unir('corpo', obs, 0.006, suavizar=10)


# ---------------------------------------------------------------- casca da camisa (formato vestido, com folga)
def casca():
    tronco = loft('camisa_tronco', [
        (0.80, 0.212, 0.142, 0.0), (1.10, 0.212, 0.142, 0.0), (1.24, 0.210, 0.142, -0.004),
        (1.33, 0.205, 0.136, -0.004), (1.405, 0.198, 0.122, 0.0), (1.445, 0.172, 0.100, 0.006),
        (1.48, 0.120, 0.080, 0.01), (1.50, 0.085, 0.068, 0.012)], n=2.6)
    obs = [tronco]
    for lado in (-1, 1):
        p0 = Vector((lado * (OMBRO - 0.004), 0.004, Z_OMBRO - 0.004))
        obs.append(tubo('manga', p0, dir_braco(lado), [(-0.03, 0.078), (0.06, 0.077), (0.16, 0.072), (MANGA + 0.06, 0.068)]))
        obs.append(esfera('cava', p0 + Vector((-lado * 0.006, 0, -0.006)), (0.064, 0.076, 0.058)))
    return unir('camisa', obs, 0.0105, suavizar=10)


def abrir(ob):
    """recorta barra, mangas e gola; deixa as bordas lisas."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    # barra
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, Z_BARRA),
                           plane_no=(0, 0, 1), clear_inner=True)
    # mangas: só a geometria perto do eixo de cada braço
    for lado in (-1, 1):
        p0 = Vector((lado * OMBRO, 0.004, Z_OMBRO))
        d = dir_braco(lado)
        sel = [v for v in bm.verts if (v.co - p0).dot(d) > 0.08 and ((v.co - p0) - d * (v.co - p0).dot(d)).length < 0.14]
        faces = list({f for v in sel for f in v.link_faces})
        edges = list({e for f in faces for e in f.edges})
        verts = list({v for f in faces for v in f.verts})
        bmesh.ops.bisect_plane(bm, geom=verts + edges + faces, plane_co=p0 + d * MANGA, plane_no=d, clear_outer=True)
    # gola: região elíptica acima de um plano inclinado (frente mais funda que as costas)
    rx, ry, yc = 0.088, 0.078, -0.004

    def na_gola(c):
        dentro = (c.x / rx) ** 2 + ((c.y - yc) / ry) ** 2 < 1.0
        plano = 1.465 + 0.45 * (c.y - yc)          # mais baixo na frente (y negativo)
        return dentro and c.z > plano and c.z > 1.38

    bmesh.ops.delete(bm, geom=[f for f in bm.faces if na_gola(f.calc_center_median())], context='FACES')
    # limpa vértices soltos e suaviza as bordas ao longo de cada contorno
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    borda = [v for v in bm.verts if v.is_boundary]
    for _ in range(12):
        novos = {}
        for v in borda:
            viz = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
            if len(viz) == 2:
                novos[v] = v.co * 0.5 + (viz[0].co + viz[1].co) * 0.25
        for v, c in novos.items():
            v.co = c
    bm.to_mesh(me)
    bm.free()
    me.update()


def afastar(camisa, corpo_ob, folga=0.012, passos=4):
    """garante que a camisa comece fora do corpo, com uma folga mínima (sem isso a colisão amassa o tecido)."""
    dg = bpy.context.evaluated_depsgraph_get()
    arvore = BVHTree.FromObject(corpo_ob, dg)
    me = camisa.data
    for _ in range(passos):
        movidos = 0
        for v in me.vertices:
            loc, nor, _i, dist = arvore.find_nearest(v.co)
            if loc is None:
                continue
            lado = (v.co - loc).dot(nor)
            if lado < folga:
                v.co = loc + nor * folga
                movidos += 1
        bm = bmesh.new()
        bm.from_mesh(me)
        interior = [v for v in bm.verts if not v.is_boundary]
        bmesh.ops.smooth_laplacian_vert(bm, verts=interior, lambda_factor=0.4, lambda_border=0.0,
                                        use_x=True, use_y=True, use_z=True, preserve_volume=True)
        bm.to_mesh(me)
        bm.free()
    me.update()
    print('  afastar: %d vértices empurrados na última passada' % movidos, flush=True)


# ---------------------------------------------------------------- simulação
def simular(camisa, corpo_ob, n):
    col = corpo_ob.modifiers.new('colisao', 'COLLISION')
    cs = corpo_ob.collision
    cs.thickness_outer = 0.004
    cs.thickness_inner = 0.02
    cs.cloth_friction = 6
    cs.damping = 0.6

    # posição de repouso guardada para as estampas e a malha acompanharem o tecido
    me = camisa.data
    at = me.attributes.new('repouso', 'FLOAT_VECTOR', 'POINT')
    for i, v in enumerate(me.vertices):
        at.data[i].vector = v.co

    cl = camisa.modifiers.new('tecido', 'CLOTH')
    s = cl.settings
    E = os.environ.get
    s.quality = int(E('Q', 10))
    s.mass = float(E('MASSA', 0.08))
    s.air_damping = 1.0
    s.tension_stiffness = 15
    s.compression_stiffness = 15
    s.shear_stiffness = 6
    s.bending_stiffness = float(E('DOBRA', 1.2))
    s.tension_damping = 6
    s.compression_damping = 6
    s.shear_damping = 6
    s.bending_damping = 0.6
    s.shrink_min = 0.0
    c = cl.collision_settings
    c.collision_quality = 4
    c.distance_min = 0.004
    c.use_self_collision = E('AUTO', '0') == '1'   # autocolisão amassa o tecido nesta malha
    c.self_distance_min = 0.003
    c.self_friction = 6
    cl.point_cache.frame_start = 1
    cl.point_cache.frame_end = n
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, n
    t0 = time.time()
    for f in range(1, n + 1):
        sc.frame_set(f)
        if f % 10 == 0:
            print('  quadro %d/%d  %.0fs' % (f, n, time.time() - t0), flush=True)
    aplicar(camisa, cl)
    corpo_ob.modifiers.remove(col)


def main():
    limpar()
    t = time.time()
    c = corpo()
    k = casca()
    abrir(k)
    afastar(k, c)
    print('corpo %d vértices, camisa %d vértices, %.1fs' % (len(c.data.vertices), len(k.data.vertices), time.time() - t), flush=True)
    if NSIM > 0:
        simular(k, c, NSIM)
    k.data.shade_smooth()
    c.hide_render = True
    bpy.ops.wm.save_as_mainfile(filepath=SAIDA)
    print('ok', SAIDA, '%.0fs' % (time.time() - t))


main()

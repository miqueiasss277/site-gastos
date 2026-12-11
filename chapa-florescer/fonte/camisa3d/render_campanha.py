"""Render da campanha vertical (cena de campanha3d.py), quadro a quadro, retomável.

uso: python render_campanha.py <cena.blend> <pasta> [<ini>-<fim> ...]      (padrão: todos os quadros)
     PCT=25 python render_campanha.py ...    prévia em resolução reduzida
Pula os quadros que já existem; cada quadro é gravado num .tmp.png e só então renomeado, então uma
interrupção nunca deixa um PNG pela metade. Nos planos de detalhe (macro) o denoise usa o pré-filtro
'ACCURATE', que preserva a malha do tecido; nos outros, o 'FAST', bem mais rápido e igual a olho nu.
"""
import json
import os
import sys
import time

import bpy

blend, pasta = sys.argv[1], sys.argv[2]
bpy.ops.wm.open_mainfile(filepath=blend)
sc = bpy.context.scene
planos = json.loads(sc['planos'])
macro = set(json.loads(sc['macro']))
faixas = [tuple(int(v) for v in f.split('-')) for f in sys.argv[3:]] or [(sc.frame_start, sc.frame_end)]
if os.environ.get('PCT'):
    sc.render.resolution_percentage = int(os.environ['PCT'])
os.makedirs(pasta, exist_ok=True)


def plano(q):
    return next(n for n, a, b in planos if a <= q <= b)


t_inicio, feitos = time.time(), 0
for ini, fim in faixas:
    for q in range(ini, fim + 1):
        out = os.path.join(pasta, f'q{q:04d}.png')
        if os.path.exists(out):
            continue
        t0 = time.time()
        nome = plano(q)
        sc.cycles.denoising_prefilter = 'ACCURATE' if nome in macro else 'FAST'
        sc.frame_set(q)
        tmp = os.path.join(pasta, f'q{q:04d}.tmp.png')
        sc.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        os.replace(tmp, out)
        feitos += 1
        print(f'PRONTO {q} {nome} {time.time() - t0:.1f}s', flush=True)
print(f'FIM {feitos} quadros em {time.time() - t_inicio:.0f}s', flush=True)

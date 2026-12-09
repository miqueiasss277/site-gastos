# python render_filme.py <blend> <pasta> <ini>-<fim> [<ini>-<fim> ...]   (retoma: pula quadros prontos)
import os, sys, time
import bpy
blend, pasta = sys.argv[1], sys.argv[2]
faixas = [tuple(int(v) for v in f.split('-')) for f in sys.argv[3:]]
bpy.ops.wm.open_mainfile(filepath=blend)
sc = bpy.context.scene
os.makedirs(pasta, exist_ok=True)
for ini, fim in faixas:
    for q in range(ini, fim + 1):
        out = os.path.join(pasta, f'q{q:04d}.png')
        if os.path.exists(out):
            continue
        t0 = time.time()
        sc.frame_set(q)
        tmp = os.path.join(pasta, f'q{q:04d}.tmp.png')
        sc.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        os.replace(tmp, out)
        print(f'PRONTO {q} {time.time() - t0:.1f}s', flush=True)
print('FIM', flush=True)

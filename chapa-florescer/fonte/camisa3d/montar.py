"""Monta o MP4 final: quadros do Cycles + camada do título + trilha.

uso: python3 montar.py <pasta_quadros> <pasta_titulo> <som.wav> <saida.mp4>
Cada quadro qNNNN.png recebe por cima a camada tNNNN.png (se existir) e segue cru para o ffmpeg:
H.264 em cores BT.709 (como a abertura), AAC 256 kb/s.
"""
import os
import subprocess
import sys

from PIL import Image

QUADROS, TITULO, SOM, SAIDA = sys.argv[1:5]
W, H, FPS = 1920, 1080, 24
nq = len([f for f in os.listdir(QUADROS) if f.startswith('q') and f.endswith('.png') and '.tmp' not in f])
cmd = ['ffmpeg', '-hide_banner', '-v', 'error', '-y',
       '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-framerate', str(FPS), '-i', '-',
       '-i', SOM, '-map', '0:v', '-map', '1:a',
       '-vf', f'setpts=N/{FPS}/TB,scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p',
       '-r', str(FPS), '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.1', '-preset', 'slow', '-crf', '16',
       '-g', str(2 * FPS), '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
       '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-movflags', '+faststart', '-shortest',
       '-metadata', 'title=Chapa Florescer: Camisa Raiz em 3D', SAIDA]
ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
for q in range(1, nq + 1):
    im = Image.open(os.path.join(QUADROS, f'q{q:04d}.png')).convert('RGB')
    camada = os.path.join(TITULO, f't{q:04d}.png')
    if os.path.exists(camada):
        base = im.convert('RGBA')
        base.alpha_composite(Image.open(camada).convert('RGBA'))
        im = base.convert('RGB')
    ff.stdin.write(im.tobytes())
ff.stdin.close()
sys.exit(ff.wait())

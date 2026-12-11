"""Monta os MP4 da campanha vertical: quadros do Cycles + camada do título + trilha.

uso: python3 montar_campanha.py <pasta_quadros> <pasta_titulo> <som.wav> <pasta_saida>
Gera, em H.264 com cores BT.709 e AAC 256 kb/s:
  camisa-raiz-campanha_4k.mp4         2160 x 3840, duas passadas, abaixo de 95 MB (cabe no GitHub)
  camisa-raiz-campanha_1080x1920.mp4  a resolução de publicação dos Reels, TikTok e Stories
Com PREVIA=1, grava só camisa-raiz-campanha_previa.mp4, no tamanho dos quadros (para conferir a prévia).
Os quadros com título (tNNNN.png) são compostos uma vez numa pasta de montagem; os outros entram
como links para o render, sem cópia.
"""
import os
import subprocess
import sys

from PIL import Image

QUADROS, TITULO, SOM, SAIDA = sys.argv[1:5]
FPS = 24
LIMITE = 95_000_000            # bytes: o GitHub recusa arquivos acima de 100 MB
AUDIO_K = 256
os.makedirs(SAIDA, exist_ok=True)
MONT = os.path.abspath(QUADROS).rstrip('/') + '_montagem'
os.makedirs(MONT, exist_ok=True)

nq = len([f for f in os.listdir(QUADROS) if f.startswith('q') and f.endswith('.png') and '.tmp' not in f])
for q in range(1, nq + 1):
    if not os.path.exists(os.path.join(QUADROS, f'q{q:04d}.png')):
        raise SystemExit(f'falta o quadro {q}')
W, H = Image.open(os.path.join(QUADROS, 'q0001.png')).size
dur = nq / FPS
print(f'{nq} quadros {W}x{H}, {dur:.2f} s', flush=True)

for q in range(1, nq + 1):
    dst = os.path.join(MONT, f'f{q:04d}.png')
    src = os.path.abspath(os.path.join(QUADROS, f'q{q:04d}.png'))
    camada = os.path.join(TITULO, f't{q:04d}.png')
    if os.path.lexists(dst):
        os.remove(dst)
    if os.path.exists(camada):
        im = Image.open(src).convert('RGBA')
        tit = Image.open(camada).convert('RGBA')
        if tit.size != im.size:
            tit = tit.resize(im.size, Image.LANCZOS)
        im.alpha_composite(tit)
        im.convert('RGB').save(dst, compress_level=1)
    else:
        os.symlink(src, dst)

ENTRADA = ['-framerate', str(FPS), '-i', os.path.join(MONT, 'f%04d.png')]
COR = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709']
AUDIO = ['-c:a', 'aac', '-b:a', f'{AUDIO_K}k', '-ar', '48000']
META = ['-metadata', 'title=Chapa Florescer: Camisa Raiz, campanha vertical', '-movflags', '+faststart']


def vf(w, h):
    esc = '' if (w, h) == (W, H) else f'scale={w}:{h}:flags=lanczos+accurate_rnd+full_chroma_int,'
    return f'{esc}scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p'


def ffmpeg(*args):
    subprocess.run(['ffmpeg', '-hide_banner', '-v', 'error', '-y', *args], check=True)


if os.environ.get('PREVIA') == '1':
    previa = os.path.join(SAIDA, 'camisa-raiz-campanha_previa.mp4')
    ffmpeg(*ENTRADA, '-i', SOM, '-map', '0:v', '-map', '1:a', '-vf', vf(W, H), '-c:v', 'libx264', '-preset', 'medium',
           '-profile:v', 'high', '-crf', '18', *COR, *AUDIO, '-shortest', *META, previa)
    print('ok', previa, f'{os.path.getsize(previa) / 1e6:.1f} MB', flush=True)
    sys.exit(0)

# 4K em duas passadas, com a taxa calculada para caber no limite
final4k = os.path.join(SAIDA, 'camisa-raiz-campanha_4k.mp4')
log = os.path.join(MONT, 'x264_2pass')
alvo = 0.97 * LIMITE
while True:
    video_k = int(alvo * 8 / dur / 1000 - AUDIO_K)
    x264 = ['-c:v', 'libx264', '-preset', 'slower', '-profile:v', 'high', '-level', '5.1', '-b:v', f'{video_k}k',
            '-maxrate', f'{int(video_k * 2)}k', '-bufsize', f'{int(video_k * 3)}k', '-g', str(2 * FPS),
            '-x264-params', 'aq-mode=3', '-passlogfile', log]
    print(f'4K: vídeo a {video_k} kb/s', flush=True)
    ffmpeg(*ENTRADA, '-vf', vf(W, H), *x264, '-pass', '1', '-an', '-f', 'mp4', os.devnull)
    ffmpeg(*ENTRADA, '-i', SOM, '-map', '0:v', '-map', '1:a', '-vf', vf(W, H), *x264, '-pass', '2', *COR, *AUDIO,
           '-shortest', *META, final4k)
    tam = os.path.getsize(final4k)
    print(f'  {tam / 1e6:.1f} MB', flush=True)
    if tam <= LIMITE:
        break
    alvo *= 0.95 * LIMITE / tam

# 1080 x 1920 para publicar
w2, h2 = W // 2, H // 2
final_social = os.path.join(SAIDA, f'camisa-raiz-campanha_{w2}x{h2}.mp4')
ffmpeg(*ENTRADA, '-i', SOM, '-map', '0:v', '-map', '1:a', '-vf', vf(w2, h2),
       '-c:v', 'libx264', '-preset', 'slower', '-profile:v', 'high', '-level', '4.2', '-crf', '16',
       '-maxrate', '16M', '-bufsize', '32M', '-g', str(2 * FPS), '-x264-params', 'aq-mode=3',
       *COR, *AUDIO, '-shortest', *META, final_social)
print('ok', final4k, final_social, f'{os.path.getsize(final_social) / 1e6:.1f} MB', flush=True)
for f in os.listdir(MONT):
    if f.startswith('x264_2pass'):
        os.remove(os.path.join(MONT, f))

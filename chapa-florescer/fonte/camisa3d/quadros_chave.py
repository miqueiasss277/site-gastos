"""Folha de quadros-chave do filme da camisa, no mesmo desenho do storyboard da abertura.

uso: python3 quadros_chave.py <pasta_quadros> <pasta_titulo> <saida.jpg> [capa.jpg]
Com o quarto argumento, grava também a capa do vídeo: o último quadro, com o título, em 1920 x 1080.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

QUADROS, TITULO, SAIDA = sys.argv[1:4]
TIPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tipografia')
VINHO, POLEN, CREME = (61, 4, 8), (242, 162, 58), (233, 218, 176)
FPS = 24
CENAS = [(58, 'A luz revela o símbolo'), (92, 'O nome na manga'), (172, 'A assinatura nas costas'),
         (222, 'A camisa gira'), (282, 'E chega de frente'), (420, 'Camisa Raiz')]
W, M, G, FW, FH, LEG = 2016, 24, 24, 640, 360, 76

indice = ImageFont.truetype(os.path.join(TIPO, 'archivo-latin-700-normal.ttf'), 15)
legenda = ImageFont.truetype(os.path.join(TIPO, 'fraunces-latin-600-italic.ttf'), 27)
folha = Image.new('RGB', (W, M + 2 * (FH + LEG)), VINHO)
d = ImageDraw.Draw(folha)


def quadro(q):
    im = Image.open(os.path.join(QUADROS, f'q{q:04d}.png')).convert('RGBA')
    camada = os.path.join(TITULO, f't{q:04d}.png')
    if os.path.exists(camada):
        im.alpha_composite(Image.open(camada).convert('RGBA'))
    return im


for k, (q, texto) in enumerate(CENAS):
    im = quadro(q)
    x = M + (k % 3) * (FW + G)
    y = M + (k // 3) * (FH + LEG)
    folha.paste(im.convert('RGB').resize((FW, FH), Image.LANCZOS), (x, y))
    t = f'{(q - 1) / FPS:.2f}'.replace('.', ',')
    d.text((x, y + FH + 30), f'{k + 1:02d}  ·  {t} s', font=indice, fill=POLEN, anchor='ls')
    d.text((x + 139, y + FH + 32), texto, font=legenda, fill=CREME, anchor='ls')
folha.save(SAIDA, quality=90, optimize=True)
print('ok', SAIDA, folha.size)
if len(sys.argv) > 4:
    ultimo = max(int(f[1:5]) for f in os.listdir(QUADROS) if f.startswith('q') and f.endswith('.png') and '.tmp' not in f)
    quadro(ultimo).convert('RGB').save(sys.argv[4], quality=92, optimize=True)
    print('ok', sys.argv[4])

"""Folha de quadros-chave e capa da campanha vertical, no desenho da folha do filme 16:9.

uso: python3 quadros_campanha.py <pasta_quadros> <pasta_titulo> <saida.jpg> [capa.jpg]
A folha tem um quadro de cada plano, em duas linhas de seis. Com o quarto argumento, grava também a
capa: o último quadro, com o título, em 1080 x 1920 (a capa do Reels e a miniatura do TikTok).
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

QUADROS, TITULO, SAIDA = sys.argv[1:4]
TIPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tipografia')
VINHO, POLEN, CREME = (61, 4, 8), (242, 162, 58), (233, 218, 176)
FPS = 24
CENAS = [(100, 'A luz revela'), (140, 'A malha'), (180, 'A gola em ribana'), (226, 'O ombro'),
         (270, 'A manga'), (305, 'A barra'), (350, 'O símbolo'), (450, 'O giro de 360°'),
         (595, 'As costas'), (655, 'A assinatura'), (700, 'O caimento'), (840, 'Camisa Raiz')]
COLS, M, G, FW, FH, LEG = 6, 24, 20, 300, 533, 92
W = 2 * M + COLS * FW + (COLS - 1) * G

indice = ImageFont.truetype(os.path.join(TIPO, 'archivo-latin-700-normal.ttf'), 15)
legenda = ImageFont.truetype(os.path.join(TIPO, 'fraunces-latin-600-italic.ttf'), 25)
linhas = (len(CENAS) + COLS - 1) // COLS
folha = Image.new('RGB', (W, M + linhas * (FH + LEG)), VINHO)
d = ImageDraw.Draw(folha)


def quadro(q):
    im = Image.open(os.path.join(QUADROS, f'q{q:04d}.png')).convert('RGBA')
    camada = os.path.join(TITULO, f't{q:04d}.png')
    if os.path.exists(camada):
        tit = Image.open(camada).convert('RGBA')
        if tit.size != im.size:
            tit = tit.resize(im.size, Image.LANCZOS)
        im.alpha_composite(tit)
    return im


for k, (q, texto) in enumerate(CENAS):
    im = quadro(q)
    x = M + (k % COLS) * (FW + G)
    y = M + (k // COLS) * (FH + LEG)
    folha.paste(im.convert('RGB').resize((FW, FH), Image.LANCZOS), (x, y))
    t = f'{(q - 1) / FPS:.1f}'.replace('.', ',')
    d.text((x, y + FH + 30), f'{k + 1:02d}  ·  {t} s', font=indice, fill=POLEN, anchor='ls')
    d.text((x, y + FH + 64), texto, font=legenda, fill=CREME, anchor='ls')
folha.save(SAIDA, quality=90, optimize=True)
print('ok', SAIDA, folha.size)
if len(sys.argv) > 4:
    ultimo = max(int(f[1:5]) for f in os.listdir(QUADROS) if f.startswith('q') and f.endswith('.png') and '.tmp' not in f)
    quadro(ultimo).convert('RGB').resize((1080, 1920), Image.LANCZOS).save(sys.argv[4], quality=92, optimize=True)
    print('ok', sys.argv[4])

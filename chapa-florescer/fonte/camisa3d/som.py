"""Trilha do filme 3D da Camisa Raiz (17,5 s, 48 kHz, estéreo), sincronizada com cena3d.py.

Mesma identidade sonora da abertura: Ré maior pentatônica, marimba, sinos, piano e pad.
96 bpm, compasso de 2,5 s: todo corte do filme cai num tempo forte.
  c.1  peito      as luzes acendem: brilho subindo e o pad abrindo
  c.2  manga      entra o groove (bumbo, shaker, baixo) e a marimba em colcheias
  c.3  costas     o acorde muda (Si menor)
  c.4-5 giro      palmas nos tempos 2 e 4; no fim, subida até a assinatura
  c.6-7 assinatura impacto + acorde da marca; sinos acompanham o título
"""
import math
import os
import sys

import numpy as np
from scipy import signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from instrumentos import (NOTE, SR, Bus, baixo, bell, boom, impulse, kick, marimba, nota,  # noqa: E402
                          noise_sweep, pad, palma, piano, pluck, shaker, tt)

BPM = 96
B = 60 / BPM                 # um tempo = 0,625 s
BAR = 4 * B                  # um compasso = 2,5 s
DUR = 7 * BAR
N = int(SR * DUR)
AQUI = os.path.dirname(os.path.abspath(__file__))
t_all = np.arange(N) / SR
TITULO = {'nome': 12.5 + B, 'subtitulo': 12.5 + 2 * B, 'simbolo': 12.5 + 3 * B}   # mesmo de titulo.js

dry, wet = Bus(N), Bus(N)    # wet vai para o reverb


def both(sig, t0, db, pan=0.0, send=0.3):
    dry.add(sig, t0, db, pan)
    if send > 0:
        wet.add(sig, t0, db + 20 * math.log10(send), pan)


# ---------------------------------------------------------------- partitura
ACORDES = [   # (pad, baixo, colcheias da marimba) por compasso
    (['D3', 'A3', 'E4', 'F#4', 'A4'], None, None),
    (['D3', 'A3', 'E4', 'F#4', 'A4'], 'D2', ['D5', 'A4', 'F#5', 'A4', 'E5', 'A4', 'F#5', 'A5']),
    (['B2', 'F#3', 'A3', 'D4', 'F#4'], 'B1', ['B4', 'F#4', 'D5', 'F#4', 'E5', 'F#4', 'D5', 'B4']),
    (['G2', 'D3', 'A3', 'B3', 'F#4'], 'G1', ['B4', 'D5', 'A4', 'D5', 'B4', 'D5', 'A5', 'D5']),
    (['A2', 'E3', 'A3', 'D4', 'E4'], 'A1', ['A4', 'E5', 'D5', 'E5', 'A4', 'E5', 'B4', 'E5']),
    (['D3', 'A3', 'E4', 'F#4', 'A4'], None, None),
    (['D3', 'A3', 'E4', 'F#4', 'A4'], None, None),
]

# 1. ar de fundo e pads (um por compasso, cruzando)
air = noise_sweep(DUR, 700, 1500, width=1.6, seed=1)
air_env = np.minimum(1, t_all / 1.2) * np.clip((DUR - t_all) / 2.0, 0, 1)
both(air * air_env, 0, -44, send=0.2)
for c, (notas, _, _) in enumerate(ACORDES[:5]):
    d = BAR + 0.9
    pt = tt(d)
    brilho = 0.7 + 2.4 * np.clip((c * BAR + pt) / 6.0, 0, 1)
    pd = pad([nota(n) for n in notas], d, 0.9 if c == 0 else 0.25, 0.8, brilho)
    if c == 0:
        pd *= np.clip(pt / 2.2, 0, 1) ** 1.5           # abre junto com as luzes
    both(np.stack([pd, np.roll(pd, 480)]), c * BAR, -24, send=0.3)

# 2. compasso 1: as luzes acendem (luz rasante varre o peito)
sw = noise_sweep(2.2, 260, 4200, width=0.6, seed=2, env=lambda x: np.clip(x / 2.2, 0, 1) ** 2.2)
both(np.stack([sw, np.roll(sw, 300)]), 0.3, -28, send=0.4)
for k, (n, tk) in enumerate([('D6', 0.25), ('A5', 0.25 + 2 * B), ('F#6', 0.25 + 3 * B)]):
    both(bell(nota(n), 2.4, 0.9, 0.6), tk, -29 + 2 * k, pan=(-0.3, 0.3, 0.0)[k], send=0.7)

# 3. groove dos compassos 2 a 5
for c in range(1, 5):
    t0 = c * BAR
    _, raiz, colcheias = ACORDES[c]
    for b in (0, 2):
        both(kick(), t0 + b * B, -14, send=0.03)
    if c >= 3:
        for b in (1, 3):
            both(palma(), t0 + b * B, -24, pan=0.1, send=0.25)
    for s16 in range(16):
        acento = (0.55, 0.25, 1.0, 0.3)[s16 % 4]
        both(shaker(), t0 + s16 * B / 4, -33 + 20 * math.log10(acento), pan=0.35, send=0.15)
    both(baixo(nota(raiz), 3 * B - 0.02), t0, -17, send=0.0)
    both(baixo(nota(raiz), B / 2 - 0.02), t0 + 3.5 * B, -19, send=0.0)
    for i, n in enumerate(colcheias):
        both(marimba(nota(n), 0.9), t0 + i * B / 2, -22 if i % 2 else -18, pan=(-0.35, 0.35)[i % 2], send=0.3)

# 4. cortes: sopro que chega no corte + sino no tempo forte
for tc in (2.5, 5.0, 7.5):
    d = 0.45
    w = noise_sweep(d, 900, 5200, width=0.5, seed=int(tc * 10), env=lambda x: (np.clip(x / d, 0, 1)) ** 2.5)
    both(np.stack([w, np.roll(w, 220)]), tc - d + 0.02, -28, send=0.3)
both(bell(nota('A6'), 1.6, 0.6, 0.5), 2.5, -33, pan=-0.25, send=0.6)
both(bell(nota('F#6'), 1.6, 0.6, 0.5), 5.0, -33, pan=0.25, send=0.6)
both(bell(nota('D6'), 1.8, 0.7, 0.5), 7.5, -32, send=0.6)

# 5. subida até a assinatura (últimos dois tempos do compasso 5) e impacto
ri = 2 * B
rs = noise_sweep(ri, 500, 6500, width=0.65, seed=30, env=lambda x: np.clip(x / ri, 0, 1) ** 3)
both(np.stack([rs, np.roll(rs, 200)]), 12.5 - ri, -23, send=0.3)
for j in range(8):                                  # rufar de palmas acelerando
    tj = 12.5 - ri + ri * (1 - (1 - j / 8) ** 1.6)
    both(palma(0.12), tj, -32 + j, pan=0.1, send=0.25)
both(boom(), 12.5, -10, send=0.08)
both(kick(), 12.5, -15, send=0.03)
for n in ['D4', 'F#4', 'A4', 'D5', 'E5']:
    both(piano(nota(n), 4.5, 2.4), 12.5 + 0.004, -21, pan=(NOTE[n] - 68) / 30, send=0.4)
both(bell(nota('D6'), 3.5, 1.5), 12.51, -27, pan=-0.2, send=0.6)
both(bell(nota('A6'), 3.5, 1.3), 12.52, -30, pan=0.2, send=0.6)
pd = pad([nota(n) for n in ACORDES[5][0]], DUR - 12.5, 0.6, 2.4, 3.5)
both(np.stack([pd, np.roll(pd, 480)]), 12.5, -23, send=0.35)
both(baixo(nota('D2'), DUR - 12.5 - 0.3) * np.exp(-tt(DUR - 12.5 - 0.3) / 1.6), 12.5, -18, send=0.0)

# 6. título: o motivo da marca sobe com o nome, sinos com o subtítulo e o símbolo
for j, n in enumerate(['D5', 'E5', 'F#5', 'A5', 'B5', 'D6']):
    both(marimba(nota(n), 1.2), TITULO['nome'] + j * 0.055, -22, pan=(j - 2.5) * 0.12, send=0.45)
for j in range(5):
    both(pluck(nota('A6'), 0.25, 0.04, 0.25), TITULO['subtitulo'] + 0.05 * j, -38, pan=(j - 2) * 0.2, send=0.5)
for n, db, pn in [('D5', -26, -0.25), ('F#5', -28, 0.25), ('A5', -29, 0.0)]:
    both(bell(nota(n), 3.6, 1.6, 0.7), TITULO['simbolo'], db, pan=pn, send=0.65)

# ---------------------------------------------------------------- reverb e master
ir = impulse()
wl = signal.fftconvolve(wet.L, ir[0])[:N]
wr = signal.fftconvolve(wet.R, ir[1])[:N]
L = dry.L + wl * 0.9
R = dry.R + wr * 0.9
hp = signal.butter(2, 28, 'high', fs=SR, output='sos')
L, R = signal.sosfilt(hp, L), signal.sosfilt(hp, R)
fade = np.clip((DUR - t_all) / 0.6, 0, 1)                 # termina em silêncio
L, R = L * fade, R * fade
peak = max(np.abs(L).max(), np.abs(R).max())
L, R = L / peak, R / peak
drive = 1.4
L, R = np.tanh(L * drive) / np.tanh(drive), np.tanh(R * drive) / np.tanh(drive)
g = 10 ** (-1.5 / 20) / max(np.abs(L).max(), np.abs(R).max())
L, R = L * g, R * g
rms = math.sqrt(((L ** 2 + R ** 2) / 2).mean())
pcm = (np.stack([L, R], 1) * 32767).astype('<i2')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(AQUI, 'som.wav')
import wave  # noqa: E402
with wave.open(out, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('ok', out, 'RMS %.1f dBFS' % (20 * math.log10(rms)), 'pico -1,5 dBFS')

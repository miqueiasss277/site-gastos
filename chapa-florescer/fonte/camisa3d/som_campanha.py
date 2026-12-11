"""Trilha da campanha vertical da Camisa Raiz (35 s, 48 kHz, estéreo), no roteiro de campanha3d.py.

Mesma identidade sonora da abertura e do filme 16:9: Ré maior, marimba, sinos, piano e pad, 96 bpm.
Cada plano dura um número inteiro de tempos, então todo corte cai num tempo; cada corte ganha um
sopro que chega nele e um sino. 14 compassos de 2,5 s:
  c.1-2   surge     as luzes acendem: brilho subindo, o pad abre, sinos esparsos e um arpejo que sobe
  c.3-6   detalhes  entra o groove (bumbo, shaker, baixo) e a marimba em colcheias: Ré, Si m, Sol, Lá
  c.7-9   giro      palmas nos tempos 2 e 4 e a melodia dos sinos sobre o 360°
  c.10    volta     Lá
  c.11    costas    Si menor
  c.12    brisa     respiro: a bateria sai, fica o ar (o vento) sobre Sol, e a subida até o final
  c.13-14 final     impacto em Ré; o motivo da marca acompanha o título (titulo_campanha.js)
Master: loudness integrado de -14 LUFS, pico verdadeiro abaixo de -1 dBTP.
uso: python3 som_campanha.py <saida.wav>
"""
import ast
import math
import os
import sys
import wave

import numpy as np
from scipy import ndimage, signal

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from instrumentos import (NOTE, SR, Bus, baixo, bell, boom, impulse, kick, lufs, marimba, nota,  # noqa: E402
                          noise_sweep, pad, palma, pico_verdadeiro, piano, pluck, shaker, tt)

BPM = 96
B = 60 / BPM                 # um tempo = 0,625 s (15 quadros a 24 qps)
BAR = 4 * B


def roteiro():
    """lê os planos de campanha3d.py (nome, tempos) sem importar o Blender."""
    arvore = ast.parse(open(os.path.join(AQUI, 'campanha3d.py'), encoding='utf-8').read())
    for no in arvore.body:
        if isinstance(no, ast.Assign) and any(getattr(a, 'id', '') == 'PLANOS' for a in no.targets):
            return ast.literal_eval(no.value)
    raise SystemExit('PLANOS não encontrado em campanha3d.py')


PLANOS = roteiro()
INI, t = {}, 0.0
for _nome, _tempos in PLANOS:
    INI[_nome] = t
    t += _tempos * B
DUR = t
assert abs(DUR - 14 * BAR) < 1e-9, DUR
N = int(round(SR * DUR))
t_all = np.arange(N) / SR
TITULO = {'nome': INI['final'] + B, 'conector': INI['final'] + 2 * B, 'assinatura': INI['final'] + 3 * B}

dry, wet = Bus(N), Bus(N)    # wet vai para o reverb


def both(sig, t0, db, pan=0.0, send=0.3):
    dry.add(sig, t0, db, pan)
    if send > 0:
        wet.add(sig, t0, db + 20 * math.log10(send), pan)


def estereo(sig, atraso=480):
    return np.stack([sig, np.roll(sig, atraso)])


# ---------------------------------------------------------------- harmonia
D = (['D3', 'A3', 'E4', 'F#4', 'A4'], 'D2', ['D5', 'A4', 'F#5', 'A4', 'E5', 'A4', 'F#5', 'A5'])
BM = (['B2', 'F#3', 'A3', 'D4', 'F#4'], 'B1', ['B4', 'F#4', 'D5', 'F#4', 'E5', 'F#4', 'D5', 'B4'])
G = (['G2', 'D3', 'A3', 'B3', 'F#4'], 'G1', ['B4', 'D5', 'A4', 'D5', 'B4', 'D5', 'A5', 'D5'])
A = (['A2', 'E3', 'A3', 'D4', 'E4'], 'A1', ['A4', 'E5', 'D5', 'E5', 'A4', 'E5', 'B4', 'E5'])
COMPASSOS = [D, D, D, BM, G, A, D, BM, G, A, BM, G, D, D]
GROOVE = range(2, 11)        # compassos com bateria: dos detalhes até as costas
C_BRISA, C_FINAL = 11, 12

# ---------------------------------------------------------------- 1. ar e pads
air = noise_sweep(DUR, 700, 1500, width=1.6, seed=1)
air_env = np.minimum(1, t_all / 1.2) * np.clip((DUR - t_all) / 2.0, 0, 1)
both(air * air_env, 0, -44, send=0.2)
for c in range(C_FINAL):
    notas = COMPASSOS[c][0]
    d = BAR + 0.9
    pt = tt(d)
    brilho = 0.7 + 2.4 * np.clip((c * BAR + pt) / 7.0, 0, 1)
    pd = pad([nota(n) for n in notas], d, 1.4 if c == 0 else 0.25, 0.8, brilho)
    if c == 0:
        pd *= np.clip(pt / 3.0, 0, 1) ** 1.5             # abre junto com a luz chave
    db = -23 if c == C_BRISA else -24
    both(estereo(pd), c * BAR, db, send=0.3 if c != C_BRISA else 0.45)

# ---------------------------------------------------------------- 2. surge: as luzes acendem
sw = noise_sweep(2.4, 260, 4200, width=0.6, seed=2, env=lambda x: np.clip(x / 2.4, 0, 1) ** 2.2)
both(estereo(sw, 300), 0.3, -28, send=0.4)              # o contorno acende
for k, (n, tk) in enumerate([('D6', 0.3), ('A5', 0.3 + 2 * B), ('F#6', 0.3 + 3 * B), ('E6', BAR + B), ('A6', BAR + 2.5 * B)]):
    both(bell(nota(n), 2.6, 0.9, 0.6), tk, -30 + k, pan=(-0.3, 0.3, 0.0, -0.2, 0.2)[k], send=0.7)
for j, n in enumerate(['D4', 'F#4', 'A4', 'D5', 'E5', 'F#5', 'A5', 'D6']):  # arpejo que sobe até o groove
    tj = BAR + 2 * B + j * (2 * B / 8)
    both(pluck(nota(n), 0.7, 0.3, 0.6), tj, -31 + 0.6 * j, pan=(j - 3.5) * 0.08, send=0.5)

# ---------------------------------------------------------------- 3. groove
for c in GROOVE:
    t0 = c * BAR
    _, raiz, colcheias = COMPASSOS[c]
    for b in (0, 2):
        both(kick(), t0 + b * B, -14, send=0.03)
    if c >= 6:                                          # no giro, um bumbo a mais no contratempo do 3
        both(kick(), t0 + 2.5 * B, -19, send=0.03)
    if c >= 4:
        for b in (1, 3):
            both(palma(), t0 + b * B, -24 if c >= 6 else -26, pan=0.1, send=0.25)
    for s16 in range(16):
        acento = (0.55, 0.25, 1.0, 0.3)[s16 % 4]
        both(shaker(), t0 + s16 * B / 4, -33 + 20 * math.log10(acento), pan=0.35, send=0.15)
    both(baixo(nota(raiz), 3 * B - 0.02), t0, -17, send=0.0)
    both(baixo(nota(raiz), B / 2 - 0.02), t0 + 3.5 * B, -19, send=0.0)
    for i, n in enumerate(colcheias):
        both(marimba(nota(n), 0.9), t0 + i * B / 2, -22 if i % 2 else -18, pan=(-0.35, 0.35)[i % 2], send=0.3)

# melodia dos sinos no giro (um compasso de pergunta, um de resposta, um que sobe)
MELODIA = {6: [('F#6', 0), ('A6', 1.5), ('E6', 2), ('D6', 3)],
           7: [('D6', 0), ('F#6', 1.5), ('B5', 2), ('A5', 3)],
           8: [('B5', 0), ('D6', 1), ('E6', 2), ('F#6', 2.5), ('A6', 3)],
           9: [('A6', 0), ('E6', 2)]}
for c, frase in MELODIA.items():
    for n, b in frase:
        both(bell(nota(n), 2.2, 0.8, 0.55), c * BAR + b * B, -30, pan=-0.15 if b < 2 else 0.15, send=0.6)

# ---------------------------------------------------------------- 4. cortes: sopro que chega no corte + sino
CORTES = [INI[n] for n, _ in PLANOS][1:]
SINO = ['A6', 'B5', 'D6', 'E6', 'F#6', 'A6', 'D6', 'F#6', 'E6', 'A6', 'D6']
for k, tc in enumerate(CORTES):
    d = 0.45
    w = noise_sweep(d, 900, 5200, width=0.5, seed=int(tc * 10), env=lambda x: (np.clip(x / d, 0, 1)) ** 2.5)
    both(estereo(w, 220), tc - d + 0.02, -28, send=0.3)
    if tc not in (INI['final'],):
        both(bell(nota(SINO[k % len(SINO)]), 1.6, 0.6, 0.5), tc, -33, pan=(-0.25, 0.25)[k % 2], send=0.6)
# entrada do groove (primeiro detalhe) e do giro: um tempo forte a mais
for tc in (INI['malha'], INI['giro']):
    both(boom(1.2) * 0.5, tc, -16, send=0.05)
# subida até o giro, durante a aproximação da estampa
ri = 2 * B
rs = noise_sweep(ri, 500, 6000, width=0.6, seed=21, env=lambda x: np.clip(x / ri, 0, 1) ** 3)
both(estereo(rs, 200), INI['giro'] - ri, -27, send=0.3)

# ---------------------------------------------------------------- 5. brisa: o vento, e a subida até o final
tb = INI['brisa']
vento = noise_sweep(BAR + 0.6, 380, 900, width=1.1, seed=40,
                    env=lambda x: np.sin(np.pi * np.clip(x / (BAR + 0.6), 0, 1)) ** 1.5)
both(estereo(vento, 900), tb - 0.3, -27, send=0.5)
for n, b in [('B4', 0), ('D5', 1.5), ('F#5', 2.5)]:
    both(piano(nota(n), 3.0, 1.8), tb + b * B, -27, pan=(NOTE[n] - 68) / 30, send=0.5)
for s16 in range(8):                                    # o shaker some aos poucos
    both(shaker(), tb + s16 * B / 4, -36 - 1.5 * s16, pan=0.35, send=0.2)
ri = 2 * B
rs = noise_sweep(ri, 500, 6500, width=0.65, seed=30, env=lambda x: np.clip(x / ri, 0, 1) ** 3)
both(estereo(rs, 200), INI['final'] - ri, -23, send=0.3)
for j in range(8):                                      # rufar de palmas acelerando
    tj = INI['final'] - ri + ri * (1 - (1 - j / 8) ** 1.6)
    both(palma(0.12), tj, -32 + j, pan=0.1, send=0.25)

# ---------------------------------------------------------------- 6. final: impacto e o motivo da marca
tf = INI['final']
resto = DUR - tf
both(boom(), tf, -10, send=0.08)
both(kick(), tf, -15, send=0.03)
for n in ['D4', 'F#4', 'A4', 'D5', 'E5']:
    both(piano(nota(n), resto, 2.6), tf + 0.004, -21, pan=(NOTE[n] - 68) / 30, send=0.4)
both(bell(nota('D6'), 3.5, 1.5), tf + 0.01, -27, pan=-0.2, send=0.6)
both(bell(nota('A6'), 3.5, 1.3), tf + 0.02, -30, pan=0.2, send=0.6)
pd = pad([nota(n) for n in D[0]], resto, 0.6, 2.6, 3.5)
both(estereo(pd), tf, -23, send=0.35)
both(baixo(nota('D2'), resto - 0.3) * np.exp(-tt(resto - 0.3) / 1.6), tf, -18, send=0.0)
for j, n in enumerate(['D5', 'E5', 'F#5', 'A5', 'B5', 'D6']):
    both(marimba(nota(n), 1.2), TITULO['nome'] + j * 0.055, -22, pan=(j - 2.5) * 0.12, send=0.45)
for j in range(5):
    both(pluck(nota('A6'), 0.25, 0.04, 0.25), TITULO['conector'] + 0.05 * j, -38, pan=(j - 2) * 0.2, send=0.5)
for n, db, pn in [('D5', -26, -0.25), ('F#5', -28, 0.25), ('A5', -29, 0.0)]:
    both(bell(nota(n), 3.2, 1.5, 0.7), TITULO['assinatura'], db, pan=pn, send=0.65)

# ---------------------------------------------------------------- reverb e master
ir = impulse()
L = dry.L + signal.fftconvolve(wet.L, ir[0])[:N] * 0.9
R = dry.R + signal.fftconvolve(wet.R, ir[1])[:N] * 0.9
hp = signal.butter(2, 28, 'high', fs=SR, output='sos')
L, R = signal.sosfilt(hp, L), signal.sosfilt(hp, R)
fade = np.clip((DUR - t_all) / 1.4, 0, 1) ** 1.5         # o acorde final se apaga com o último quadro
L, R = L * fade, R * fade
pk = max(np.abs(L).max(), np.abs(R).max())
L, R = L / pk, R / pk
drive = 1.4                                              # cola leve, como no filme
L, R = np.tanh(L * drive) / np.tanh(drive), np.tanh(R * drive) / np.tanh(drive)


def limitar(L, R, teto_db=-1.3):
    """limitador de pico com antecipação de 1,5 ms e liberação de 80 ms, medido em 4x."""
    teto = 10 ** (teto_db / 20)
    env = np.maximum(np.abs(signal.resample_poly(L, 4, 1)), np.abs(signal.resample_poly(R, 4, 1)))
    env = env[:4 * len(L)].reshape(-1, 4).max(1)
    g = np.minimum(1.0, teto / np.maximum(env, 1e-9))
    w = int(0.0015 * SR)
    g = ndimage.minimum_filter1d(g, 2 * w + 1)
    g = ndimage.uniform_filter1d(g, w + 1)              # a redução chega em rampa até o pico
    rel = math.exp(-1 / (0.08 * SR))
    out = np.empty_like(g)
    a = 1.0
    for i, gi in enumerate(g):
        a = gi if gi < a else rel * a + (1 - rel) * gi
        out[i] = a
    return L * out, R * out


ALVO = -14.0
for _ in range(4):
    ganho = 10 ** ((ALVO - lufs(L, R)) / 20)
    L, R = limitar(L * ganho, R * ganho)
lu, tp = lufs(L, R), pico_verdadeiro(L, R)
pcm = (np.clip(np.stack([L, R], 1), -1, 1) * 32767).astype('<i2')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(AQUI, 'som_campanha.wav')
with wave.open(out, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('ok', out, '%.2f s' % DUR, 'loudness %.1f LUFS' % lu, 'pico verdadeiro %.1f dBTP' % tp)

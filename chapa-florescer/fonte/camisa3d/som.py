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

SR = 48000
BPM = 96
B = 60 / BPM                 # um tempo = 0,625 s
BAR = 4 * B                  # um compasso = 2,5 s
DUR = 7 * BAR
N = int(SR * DUR)
AQUI = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(11)
t_all = np.arange(N) / SR
TITULO = {'nome': 12.5 + B, 'subtitulo': 12.5 + 2 * B, 'simbolo': 12.5 + 3 * B}   # mesmo de titulo.js


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


NOMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
NOTE = {f'{n}{o}': 12 * (o + 1) + i for o in range(0, 9) for i, n in enumerate(NOMES)}
hz = {k: midi(v) for k, v in NOTE.items()}


class Bus:
    def __init__(self):
        self.L = np.zeros(N)
        self.R = np.zeros(N)

    def add(self, sig, t0, gain_db=0.0, pan=0.0):
        """pan: -1 esquerda .. 1 direita (potência constante)."""
        i0 = int(round(t0 * SR))
        if i0 >= N:
            return
        g = 10 ** (gain_db / 20)
        a = (pan + 1) * math.pi / 4
        if sig.ndim == 1:
            sl, sr = sig * math.cos(a), sig * math.sin(a)
        else:
            sl, sr = sig[0], sig[1]
        j0 = max(0, i0)
        k0 = j0 - i0
        n = min(N - j0, len(sl) - k0)
        if n <= 0:
            return
        self.L[j0:j0 + n] += sl[k0:k0 + n] * g
        self.R[j0:j0 + n] += sr[k0:k0 + n] * g


dry, wet = Bus(), Bus()      # wet vai para o reverb


def both(sig, t0, db, pan=0.0, send=0.3):
    dry.add(sig, t0, db, pan)
    if send > 0:
        wet.add(sig, t0, db + 20 * math.log10(send), pan)


def tt(d):
    return np.arange(int(d * SR)) / SR


# ---------------------------------------------------------------- instrumentos
def pluck(f, d=0.6, decay=0.22, bright=1.0):
    t = tt(d)
    s = np.zeros_like(t)
    for k, (r, a) in enumerate([(1, 1), (2, .45 * bright), (3, .18 * bright), (4.2, .08 * bright)]):
        s += a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / (decay / (1 + k * 0.8)))
    s *= np.minimum(1, t / 0.003)
    return s


def marimba(f, d=1.4):
    t = tt(d)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.42)
    s += 0.32 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t / 0.07)
    s += 0.10 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t / 0.018)
    click = rng.standard_normal(len(t)) * np.exp(-t / 0.0025) * 0.12
    s = (s + click) * np.minimum(1, t / 0.0015)
    return s


def bell(f, d=3.0, decay=1.6, amp_hi=1.0):
    t = tt(d)
    parts = [(1, 1, 1), (2.0, .5, .65), (2.76, .32 * amp_hi, .5), (5.4, .16 * amp_hi, .3), (8.93, .07 * amp_hi, .16)]
    s = sum(a * np.sin(2 * np.pi * f * r * t + r) * np.exp(-t / (decay * dd)) for r, a, dd in parts)
    return s * np.minimum(1, t / 0.004)


def piano(f, d=3.5, decay=1.9):
    t = tt(d)
    s = np.zeros_like(t)
    for k in range(1, 9):
        fk = f * k * math.sqrt(1 + 0.0004 * k * k)          # leve inarmonicidade
        s += (1 / k ** 1.4) * np.sin(2 * np.pi * fk * t) * np.exp(-t * (1 / decay) * (1 + 0.35 * k))
    return s * np.minimum(1, t / 0.006)


def pad(notes, d, attack, release, bright_env=None):
    t = tt(d)
    s = np.zeros_like(t)
    for nf in notes:
        for det in (-0.07, 0.0, 0.065):                       # três vozes desafinadas (cents/100)
            f0 = nf * 2 ** (det / 12)
            ph = rng.uniform(0, 2 * np.pi)
            for k in range(1, 11):
                w = 1.0 / k
                if bright_env is not None:
                    w = w * np.exp(-(k - 1) / np.maximum(0.25, bright_env))
                s += w * np.sin(2 * np.pi * f0 * k * t + ph * k)
    env = np.minimum(1, t / attack) * np.clip((d - t) / release, 0, 1)
    s = s * env
    return s / (len(notes) * 3)


def noise_sweep(d, f0, f1, width=0.5, env=None, seed=0):
    """ruído com uma banda que viaja de f0 a f1 (Hz), largura em oitavas."""
    g = np.random.default_rng(seed)
    x = g.standard_normal(int(d * SR) + 2048)
    f, tseg, Z = signal.stft(x, SR, nperseg=1024, noverlap=768)
    tn = np.clip(tseg / d, 0, 1)
    fc = f0 * (f1 / f0) ** tn
    lf = np.log2(np.maximum(f, 20))[:, None]
    mask = np.exp(-0.5 * ((lf - np.log2(fc)[None, :]) / width) ** 2)
    _, y = signal.istft(Z * mask, SR, nperseg=1024, noverlap=768)
    y = y[:int(d * SR)]
    y /= (np.abs(y).max() + 1e-9)
    if env is not None:
        y *= env(np.arange(len(y)) / SR)
    return y


def boom(d=1.8):
    t = tt(d)
    f = 38 + 26 * np.exp(-t / 0.18)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t / 0.75) + 0.25 * np.sin(2 * ph) * np.exp(-t / 0.3)
    th = signal.sosfilt(signal.butter(2, 220, 'low', fs=SR, output='sos'), rng.standard_normal(len(t))) * np.exp(-t / 0.05) * 1.6
    return (s + th) * np.minimum(1, t / 0.004)


def drop(f0=620, f1=1500, d=0.4):
    t = tt(d)
    f = f1 - (f1 - f0) * np.exp(-t / 0.012)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t / 0.075) * np.minimum(1, t / 0.002)


def kick(d=0.4):
    t = tt(d)
    f = 44 + 80 * np.exp(-t / 0.028)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.17)
    clk = signal.sosfilt(signal.butter(2, 2500, 'low', fs=SR, output='sos'), rng.standard_normal(len(t)))
    return (s + clk * np.exp(-t / 0.003) * 0.25) * np.minimum(1, t / 0.0015)


def shaker(d=0.09):
    t = tt(d)
    x = signal.sosfilt(signal.butter(2, [5200, 11000], 'band', fs=SR, output='sos'), rng.standard_normal(len(t)))
    return x * np.minimum(1, t / 0.006) * np.exp(-t / 0.022)


def palma(d=0.3):
    t = tt(d)
    x = signal.sosfilt(signal.butter(2, [850, 2600], 'band', fs=SR, output='sos'), rng.standard_normal(len(t)))
    env = np.zeros_like(t)
    for k, a in enumerate((0.7, 0.85, 1.0)):            # três batidas quase juntas, como mãos de verdade
        tk = t - k * 0.009
        env += np.where(tk >= 0, a * np.exp(-np.clip(tk, 0, None) / (0.006 if k < 2 else 0.11)), 0)
    return x * env


def baixo(f, d):
    t = tt(d)
    s = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)
    s = np.tanh(1.6 * s) / np.tanh(1.6)
    env = np.minimum(1, t / 0.006) * (0.55 + 0.45 * np.exp(-t / 0.25)) * np.clip((d - t) / 0.05, 0, 1)
    return signal.sosfilt(signal.butter(2, 420, 'low', fs=SR, output='sos'), s * env)


# ---------------------------------------------------------------- partitura
def nota(n):
    return hz[n]


hz = {k: midi(v) for k, v in NOTE.items()}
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
def impulse(rt=2.3, d=2.8):
    t = tt(d)
    out = []
    for ch in range(2):
        g = np.random.default_rng(90 + ch)
        x = g.standard_normal(len(t))
        lo = signal.sosfilt(signal.butter(2, 900, 'low', fs=SR, output='sos'), x) * np.exp(-t * 6.9 / rt)
        mi = signal.sosfilt(signal.butter(2, [900, 4500], 'band', fs=SR, output='sos'), x) * np.exp(-t * 6.9 / (rt * 0.75))
        hi = signal.sosfilt(signal.butter(2, 4500, 'high', fs=SR, output='sos'), x) * np.exp(-t * 6.9 / (rt * 0.4))
        ir = lo + mi + hi
        ir[:int(0.018 * SR)] = 0                       # pré-atraso
        out.append(ir / np.sqrt((ir ** 2).sum()))
    return out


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

"""Desenho de som da abertura (10 s, 48 kHz, estéreo), sincronizado com cena.js.

Ré maior, pentatônica. Semente: gota. Lírio: brilho subindo e pad abrindo.
Cada pessoa que chega: um sopro e uma nota de marimba, subindo a escala, no lado da tela onde ela pousa.
A roda trava: impacto grave + acorde. Letras: brilhos. Slogan: acorde final de sinos.
"""
import json
import math
import os
import sys

import numpy as np
from scipy import signal

SR = 48000
DUR = 10.0
N = int(SR * DUR)
AQUI = os.path.dirname(os.path.abspath(__file__))
T = json.load(open(os.path.join(AQUI, 'tempos.json')))
rng = np.random.default_rng(5)
t_all = np.arange(N) / SR


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


NOTE = {'D2': 38, 'A2': 45, 'D3': 50, 'A3': 57, 'D4': 62, 'E4': 64, 'F#4': 66, 'A4': 69, 'B4': 71,
        'D5': 74, 'E5': 76, 'F#5': 78, 'A5': 81, 'B5': 83, 'D6': 86, 'E6': 88, 'F#6': 90, 'A6': 93,
        'B6': 95, 'D7': 98, 'E7': 100, 'F#7': 102, 'A7': 105}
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


# ---------------------------------------------------------------- partitura
# 1. ar e grave de fundo
air = noise_sweep(DUR, 900, 1400, width=1.6, seed=1)
air_env = np.minimum(1, t_all / 0.8) * (0.55 + 0.45 * np.clip((t_all - 1.0) / 1.2, 0, 1)) * np.clip((DUR - t_all) / 1.6, 0, 1)
both(air * air_env, 0, -43, send=0.2)
drone = (np.sin(2 * np.pi * hz['D2'] * t_all) + 0.6 * np.sin(2 * np.pi * hz['A2'] * t_all)) * (0.85 + 0.15 * np.sin(2 * np.pi * 0.23 * t_all))
drone *= np.minimum(1, t_all / 0.9) * np.clip((DUR - t_all) / 1.8, 0, 1)
both(drone, 0, -33, send=0.1)

# 2. semente caindo e pousando
glide_d = T['land'] - T['dropStart']
gt = tt(glide_d)
gf = 1900 * (0.62 ** (gt / glide_d))
glide = np.sin(2 * np.pi * np.cumsum(gf) / SR) * (np.minimum(1, gt / 0.08) * (gt / glide_d) ** 1.5) * np.clip((glide_d - gt) / 0.006, 0, 1)
both(glide, T['dropStart'], -40, send=0.4)
both(drop(), T['land'], -15, send=0.45)
both(pluck(hz['D6'], 1.2, 0.35, 0.6), T['land'] + 0.005, -24, send=0.6)
both(boom(0.5) * 0.6, T['land'], -24, send=0.05)
both(drop(820, 1900, 0.3), T['land'] + 0.16, -27, pan=0.15, send=0.6)

# 3. a cor floresce e o lírio abre
b0, bd = T['bloomStart'], T['bloomDur']
sw = noise_sweep(1.25, 280, 5200, width=0.55, seed=2, env=lambda x: np.sin(np.pi * np.clip(x / 1.25, 0, 1)) ** 1.6)
both(np.stack([sw, np.roll(sw, 240)]), b0 - 0.05, -25, send=0.35)
for k, nn in enumerate(['D6', 'F#6', 'A6', 'D7']):
    d = 3.2
    t = tt(d)
    vib = 1 + 0.003 * np.sin(2 * np.pi * (4.5 + k) * t)
    s = np.sin(2 * np.pi * np.cumsum(hz[nn] * vib) / SR) * np.minimum(1, t / (0.35 + 0.1 * k)) * np.exp(-t / 1.1)
    both(s, b0 + 0.04 * k, -33, pan=(-0.4, 0.4, -0.2, 0.25)[k], send=0.7)
pet_notes = ['A5', 'B5', 'D6', 'E6', 'F#6', 'A6']
for k, ts in enumerate(sorted(T['petal'])):
    both(pluck(hz[pet_notes[k]], 0.8, 0.16, 0.8), ts + 0.06, -30, pan=math.cos(math.radians(-120 + 60 * k)) * 0.5, send=0.55)
for i in range(6):
    ta = T['stamenStart'] + i * T['stamenStagger'] + T['stamenDur'] * 0.7
    both(pluck(hz[['D7', 'E7', 'F#7', 'A7', 'F#7', 'D7'][i]], 0.3, 0.05, 0.3), ta, -38, pan=(i - 2.5) * 0.15, send=0.6)

# pad: Ré com nona, abrindo com a flor e sustentando até o fim
pad_d = DUR - b0
pt = tt(pad_d)
bright = 0.6 + 3.2 * np.clip(pt / 1.4, 0, 1) + 1.2 * np.exp(-((pt - (T['lock'] - b0)) / 0.6) ** 2)
pd = pad([hz['D3'], hz['A3'], hz['E4'], hz['F#4'], hz['A4']], pad_d, 1.1, 1.5, bright)
both(np.stack([pd, np.roll(pd, 480)]), b0, -21, send=0.3)

# 4. as seis pessoas chegam: sopro + marimba subindo, no lado em que pousam
fig_notes = ['D5', 'E5', 'F#5', 'A5', 'B5', 'D6']
for i in range(6):
    t0 = T['figStart'] + i * T['figStagger']
    tl = t0 + T['figDur'] * 0.62
    th = -120 + 60 * i
    d = tl - t0 + 0.12
    w = noise_sweep(d, 3200, 700, width=0.45, seed=10 + i,
                    env=lambda x, d=d: np.clip(x / (d - 0.12), 0, 1) ** 2.2 * np.exp(-np.clip(x - (d - 0.12), 0, None) / 0.035))
    p0, p1 = math.cos(math.radians(th - 62)), math.cos(math.radians(th))
    pan_curve = np.linspace(p0, p1, len(w))
    a = (pan_curve + 1) * math.pi / 4
    both(np.stack([w * np.cos(a), w * np.sin(a)]), t0, -27, send=0.25)
    both(marimba(hz[fig_notes[i]]), tl, -15, pan=p1 * 0.6, send=0.35)
    both(pluck(hz[fig_notes[i]] * 2, 0.5, 0.09, 0.4), tl + 0.003, -30, pan=p1 * 0.6, send=0.5)

# 5. a roda trava
lk = T['lock']
rd = 0.5
rs = noise_sweep(rd, 600, 4500, width=0.7, seed=30, env=lambda x: (np.clip(x / rd, 0, 1)) ** 3)
both(np.stack([rs, np.roll(rs, 200)]), lk - rd, -24, send=0.3)
both(boom(), lk, -9, send=0.08)
for nn in ['D4', 'F#4', 'A4', 'D5', 'E5']:
    both(piano(hz[nn]), lk + 0.004, -21, pan=(NOTE[nn] - 68) / 30, send=0.4)
both(bell(hz['D6'], 3.0, 1.4), lk + 0.01, -27, pan=-0.2, send=0.6)
both(bell(hz['A6'], 3.0, 1.2), lk + 0.02, -30, pan=0.2, send=0.6)

# 6. o símbolo sobe, o nome aparece
mv = noise_sweep(1.0, 500, 2800, width=0.6, seed=40, env=lambda x: np.sin(np.pi * np.clip(x / 1.0, 0, 1)) ** 2)
both(np.stack([mv, np.roll(mv, 300)]), T['moveStart'], -32, send=0.3)
for j, nn in enumerate(['A5', 'B5', 'D6', 'E6', 'F#6', 'A6', 'B6', 'D7', 'E7']):
    both(bell(hz[nn], 1.2, 0.35, 0.5), T['flor'] + j * T['florStagger'] + 0.26, -34, pan=(j - 4) * 0.1, send=0.6)
for j in range(5):
    both(pluck(hz['A6'], 0.2, 0.03, 0.2), T['chapa'] + 0.06 * j, -42, pan=(j - 2) * 0.2, send=0.5)

# 7. slogan e acorde final
sl = T['slogan']
sw2 = noise_sweep(0.7, 900, 3500, width=0.6, seed=50, env=lambda x: np.sin(np.pi * np.clip(x / 0.7, 0, 1)) ** 2)
both(sw2, sl, -36, send=0.3)
fin = sl + 0.62
for nn, db, pn in [('D5', -25, -0.25), ('F#5', -27, 0.25), ('A5', -28, 0.0)]:
    both(bell(hz[nn], 3.4, 1.5, 0.7), fin, db, pan=pn, send=0.65)
both(piano(hz['D3'], 3.4, 2.2), fin, -24, send=0.3)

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
fade = np.clip((DUR - t_all) / 0.35, 0, 1)                # termina em silêncio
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

"""Instrumentos sintetizados da identidade sonora da Chapa Florescer (48 kHz), usados pelas trilhas
som.py (filme 16:9) e som_campanha.py (campanha vertical). Tudo determinístico: o ruído sai de um
gerador com semente fixa, consumido na ordem em que a partitura chama os instrumentos.
Inclui também o reverb e a medição de loudness (ITU-R BS.1770: LUFS integrado e pico verdadeiro).
"""
import math

import numpy as np
from scipy import signal

SR = 48000
rng = np.random.default_rng(11)


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


NOMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
NOTE = {f'{n}{o}': 12 * (o + 1) + i for o in range(0, 9) for i, n in enumerate(NOMES)}
hz = {k: midi(v) for k, v in NOTE.items()}


def nota(n):
    return hz[n]


class Bus:
    def __init__(self, n):
        self.N = n
        self.L = np.zeros(n)
        self.R = np.zeros(n)

    def add(self, sig, t0, gain_db=0.0, pan=0.0):
        """pan: -1 esquerda .. 1 direita (potência constante)."""
        N = self.N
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


# ---------------------------------------------------------------- reverb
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


# ---------------------------------------------------------------- medição (ITU-R BS.1770-4, 48 kHz)
_K1 = ([1.53512485958697, -2.69169618940638, 1.19839281085285], [1.0, -1.69065929318241, 0.73248077421585])
_K2 = ([1.0, -2.0, 1.0], [1.0, -1.99004745483398, 0.99007225036621])


def lufs(L, R):
    """loudness integrado (LUFS), com as portas absoluta (-70) e relativa (-10 LU)."""
    z = []
    for x in (L, R):
        y = signal.lfilter(*_K2, signal.lfilter(*_K1, x))
        bloco, passo = int(0.4 * SR), int(0.1 * SR)
        n = 1 + (len(y) - bloco) // passo
        idx = np.arange(bloco)[None, :] + passo * np.arange(n)[:, None]
        z.append((y[idx] ** 2).mean(1))
    zs = z[0] + z[1]
    lb = -0.691 + 10 * np.log10(np.maximum(zs, 1e-12))
    m = lb > -70
    rel = -0.691 + 10 * np.log10(zs[m].mean()) - 10
    m &= lb > rel
    return -0.691 + 10 * np.log10(zs[m].mean())


def pico_verdadeiro(L, R):
    """pico verdadeiro (dBTP) pela sobreamostragem em 4x."""
    p = max(np.abs(signal.resample_poly(x, 4, 1)).max() for x in (L, R))
    return 20 * np.log10(p)

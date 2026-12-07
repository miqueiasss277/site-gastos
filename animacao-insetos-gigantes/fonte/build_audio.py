# Trilha: pad ambiente + sinos + ambiência do pântano + efeitos sincronizados, com ducking sob a narração
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, lfilter

SR = 48000
TL = json.load(open('timeline.json'))
DUR = TL['duration']
N = int(DUR * SR) + SR
LN = TL['lines']
SC = {s['id']: s for s in TL['scenes']}
rng = np.random.default_rng(7)

def wt(i, sub):
    l = LN[i]; k = l['sub'].index(sub)
    return l['start'] + k / len(l['sub']) * (l['end'] - l['start'])

def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], btype='band', fs=SR, output='sos'), x)
def lp(x, f, order=2):
    return sosfilt(butter(order, f, btype='low', fs=SR, output='sos'), x)
def hp(x, f, order=2):
    return sosfilt(butter(order, f, btype='high', fs=SR, output='sos'), x)

L = np.zeros(N); R = np.zeros(N)
def add(sig, t0, gain=1.0, pan=0.0):
    """pan: escalar ou array (-1..1)"""
    s = int(t0 * SR)
    if s >= N: return
    sig = sig[:N - s] if s >= 0 else sig[-s:]
    s = max(s, 0)
    p = np.clip(pan if np.isscalar(pan) else pan[:len(sig)], -1, 1)
    gl = np.cos((p + 1) * np.pi / 4); gr = np.sin((p + 1) * np.pi / 4)
    L[s:s + len(sig)] += sig * gain * gl * 1.414
    R[s:s + len(sig)] += sig * gain * gr * 1.414

def env_adsr(n, a, r):
    e = np.ones(n); na = int(a * SR); nr = int(r * SR)
    if na: e[:na] = np.linspace(0, 1, na) ** 2
    if nr: e[-nr:] *= np.linspace(1, 0, nr) ** 2
    return e

# ---------------------------------------------------------------- pad harmônico
NOTE = lambda m: 440 * 2 ** ((m - 69) / 12)
chords = [  # (baixo, vozes) em MIDI — ré menor
    (38, [50, 53, 57, 60, 64]),   # Dm9
    (34, [50, 53, 57, 62, 65]),   # Bbmaj7 (Bb no baixo)
    (41, [53, 57, 60, 65, 67]),   # Fadd9
    (36, [48, 55, 60, 62, 64]),   # Csus2/add9
]
dark = [(43, [55, 58, 62, 65]), (39, [55, 58, 63, 67]), (38, [50, 53, 57, 62])]  # Gm, Eb, Dm
music = np.zeros((2, N))
def pad_chord(t0, dur, ch, gain):
    n = int((dur + 3.0) * SR); t = np.arange(n) / SR
    out = np.zeros((2, n))
    bass, voices = ch
    for vi, m in enumerate(voices):
        f = NOTE(m)
        for side, det in ((0, -0.0018), (1, 0.0018)):
            sig = np.zeros(n)
            for h in range(1, 7):
                sig += (1 / h ** 1.7) * np.sin(2 * np.pi * f * (1 + det * (1 + vi * 0.3)) * h * t + rng.uniform(0, 6.28))
            sig *= 1 + 0.25 * np.sin(2 * np.pi * (0.11 + vi * 0.03) * t + vi)
            out[side] += sig / len(voices)
    fb = NOTE(bass - 12)
    b = np.sin(2 * np.pi * fb * t) + 0.3 * np.sin(2 * np.pi * fb * 2 * t)
    out += b * 0.35
    e = env_adsr(n, 2.2, 3.2)
    out *= e
    out = np.stack([lp(out[0], 1500), lp(out[1], 1500)])
    s = int(t0 * SR); m = min(n, N - s)
    if m > 0: music[:, s:s + m] += out[:, :m] * gain

step = 7.0
t = 0.0; k = 0
dec0, dec1 = SC['decline']['start'], SC['outro']['start']
while t < DUR:
    if dec0 - 1 <= t < dec1 - 1:
        ch = dark[int((t - dec0 + 1) // step) % len(dark)]
    elif t >= dec1 - 1:
        ch = chords[0] if t < DUR - 6 else chords[0]
    else:
        ch = chords[k % 4]
    last = t + step >= DUR - 2
    pad_chord(t, (DUR - t + 1) if last else step + 1.5, ch, 0.22)
    if last: break
    t += step; k += 1

# sinos (pentatônica de ré menor), esparsos, com eco estéreo
pent = [74, 77, 79, 81, 84, 86]
def bell(f, dur=2.5):
    n = int(dur * SR); tt = np.arange(n) / SR
    s = np.sin(2 * np.pi * f * tt) * np.exp(-tt * 2.2) + 0.35 * np.sin(2 * np.pi * f * 2.01 * tt) * np.exp(-tt * 4) + 0.12 * np.sin(2 * np.pi * f * 3.98 * tt) * np.exp(-tt * 7)
    s[:200] *= np.linspace(0, 1, 200)
    return s
bt = 3.0
diagram = [(SC[i]['start'], SC[i]['end']) for i in ('scale', 'oxygen', 'trachea', 'diffusion')]
while bt < DUR - 4:
    m = pent[rng.integers(0, len(pent))]
    g = 0.05 if not any(a <= bt < b for a, b in diagram) else 0.065
    if dec0 <= bt < dec1: m -= 2
    b = bell(NOTE(m))
    for d, gg, pn in ((0, 1, rng.uniform(-0.5, 0.5)), (0.38, 0.45, -0.7), (0.76, 0.22, 0.7)):
        s = int((bt + d) * SR); n = min(len(b), N - s)
        if n > 0:
            p = pn; music[0, s:s + n] += b[:n] * g * gg * np.cos((p + 1) * np.pi / 4) * 1.4; music[1, s:s + n] += b[:n] * g * gg * np.sin((p + 1) * np.pi / 4) * 1.4
    bt += rng.choice([1.75, 3.5, 3.5, 5.25])

# ---------------------------------------------------------------- ambiência do pântano (mais alta nas cenas de floresta)
amb_gain_pts = []
for s in TL['scenes']:
    g = {'intro': 1, 'forest': 1, 'flyby': 0.8, 'question': 0.6, 'arthro': 0.9, 'outro': 0.8, 'decline': 0.5, 'coal': 0.45}.get(s['id'], 0.15)
    amb_gain_pts += [(s['start'] + 0.6, g), (s['end'] - 0.6, g)]
tt = np.arange(N) / SR
amb_g = np.interp(tt, [p[0] for p in amb_gain_pts], [p[1] for p in amb_gain_pts])
wn = rng.standard_normal((2, N))
brown = np.stack([lfilter([1], [1, -0.995], wn[i]) for i in range(2)]); brown /= np.abs(brown).max()
amb = np.stack([lp(brown[i], 700) for i in range(2)]) * 0.8
air = np.stack([bp(wn[i], 2500, 7000) for i in range(2)]) * 0.012 * (1 + 0.5 * np.sin(2 * np.pi * 0.07 * tt))
amb = (amb * (0.6 + 0.4 * np.sin(2 * np.pi * 0.05 * tt + np.array([[0], [1.3]]))) + air) * amb_g
amb *= 0.22
# gotas d'água
for _ in range(int(DUR * 0.9)):
    t0 = rng.uniform(0, DUR); f = rng.uniform(900, 2200); n = int(0.12 * SR); x = np.arange(n) / SR
    drop = np.sin(2 * np.pi * (f + 900 * x / 0.12) * x) * np.exp(-x * 45)
    g = np.interp(t0, tt[::SR // 10], amb_g[::SR // 10]) * 0.03
    add(drop, t0, g, rng.uniform(-0.8, 0.8))

# ---------------------------------------------------------------- efeitos
def buzz(dur, beat=21.0, seed=0):
    n = int(dur * SR); x = np.arange(n) / SR
    r = np.random.default_rng(seed)
    am = np.abs(np.sin(np.pi * beat * x)) ** 3
    noise = bp(r.standard_normal(n), 70, 900)
    tone = sum(np.sin(2 * np.pi * beat * h * x + h) / h for h in range(2, 9))
    s = (noise * 0.8 + lp(tone, 500) * 0.35) * (0.35 + am)
    return s / (np.abs(s).max() + 1e-9)

# sombra que passa (esq. → dir.)
ts = wt(2, 'uma sombra') - 0.1
d = 2.0; n = int(d * SR); x = np.linspace(0, 1, n)
envp = np.exp(-((x - 0.42) / 0.2) ** 2)
add(buzz(d, 17, 1) * envp, ts - 0.2, 0.55, np.linspace(-0.9, 0.9, n))
wh = bp(rng.standard_normal(n), 150, 1200) * np.exp(-((x - 0.45) / 0.18) ** 2)
add(wh / np.abs(wh).max(), ts - 0.2, 0.25, np.linspace(-0.9, 0.9, n))
add(lp(rng.standard_normal(int(0.9 * SR)), 90) * np.exp(-np.arange(int(0.9 * SR)) / SR * 4) * 3, ts + 0.6, 0.35)
# Meganeura chegando e pairando
T0, T1 = LN[3]['start'] - 1.1, LN[3]['start'] + 0.7
fe = SC['flyby']['end']
d = fe - T0 + 0.5; n = int(d * SR); x = np.arange(n) / SR + T0
g = np.clip((x - T0) / (T1 - T0), 0, 1) ** 1.5
glide = np.clip((x - (T1 + 0.4)) / 1.0, 0, 1)
g = g * (1 - 0.75 * glide) * (1 - np.clip((x - (fe - 0.4)) / 0.6, 0, 1))
add(buzz(d, 19, 2) * g, T0, 0.42, np.sin(x * 0.7) * 0.15)
# pairando na cena da pergunta
q = SC['question']; d = q['end'] - q['start']; n = int(d * SR)
add(buzz(d, 20, 3) * env_adsr(n, 0.6, 0.8), q['start'], 0.16, -0.25)
# inseto da comparação de escala / difusão: nada. Ave no declínio:
tA = wt(12, 'surgiram as aves') - 0.3
for k in range(8):
    tf = tA + 0.5 + k / 2.2; n = int(0.35 * SR); x = np.arange(n) / SR
    fl = bp(rng.standard_normal(n), 200, 2500) * np.sin(np.pi * x / 0.35) ** 2
    add(fl, tf, 0.10 * np.sin(np.pi * (k + 1) / 9), 0.8 - k * 0.2)
# zumbido distante no declínio e no fim
for scn, gg in (('decline', 0.07), ('outro', 0.06)):
    s = SC[scn]; d = s['end'] - s['start']; n = int(d * SR)
    add(buzz(d, 22, 5) * env_adsr(n, 1, 2.5), s['start'], gg, 0.1)
# quedas de árvores e afundamento
tb = wt(9, 'e muita madeira') - 0.2
for k in range(5):
    tf = tb + k * 0.22 + 0.8; n = int(1.2 * SR); x = np.arange(n) / SR
    thud = (np.sin(2 * np.pi * (55 - 20 * x) * x) * np.exp(-x * 5) + lp(rng.standard_normal(n), 400) * np.exp(-x * 7) * 2)
    add(thud / np.abs(thud).max(), tf, 0.28, -0.7 + k * 0.35)
    cr = bp(rng.standard_normal(int(0.5 * SR)), 1500, 6000) * np.exp(-np.arange(int(0.5 * SR)) / SR * 9)
    add(cr, tf - 0.35, 0.05, -0.7 + k * 0.35)
d = 3.2; n = int(d * SR); x = np.arange(n) / SR
rum = lp(rng.standard_normal(n), 120) * np.sin(np.pi * x / d) ** 2
add(rum / np.abs(rum).max(), tb + 1.3, 0.22)
# brilho do carvão
tC = LN[10]['start'] - 0.2
add(sum(bell(NOTE(m), 3.0) for m in (86, 91, 93)) / 3, tC + 0.7, 0.07, 0.3)
# patinhas da Arthropleura
a = SC['arthro']; tStop = wt(11, 'com mais de 2') - 0.2
t0 = a['start']
while t0 < tStop + 0.8:
    n = int(0.03 * SR); click = hp(rng.standard_normal(n), 2000) * np.exp(-np.arange(n) / SR * 160)
    sp = 1 - min(1, max(0, (t0 - a['start']) / (tStop + 0.8 - a['start']))) ** 3 * 0.85
    add(click, t0, 0.05 * sp, rng.uniform(-0.6, 0.6))
    t0 += rng.uniform(0.03, 0.09) / max(sp, 0.2)
# whooshes nas transições
for s in TL['scenes'][1:]:
    d = 1.1; n = int(d * SR); x = np.linspace(0, 1, n)
    w = bp(rng.standard_normal(n), 300, 3000) * np.sin(np.pi * x) ** 3
    add(w / np.abs(w).max(), s['start'] - 0.55, 0.045, np.linspace(-0.4, 0.4, n))
# impactos dos títulos
for t0, gg in ((0.45, 0.35), (LN[14]['end'] + 0.3, 0.3)):
    n = int(3 * SR); x = np.arange(n) / SR
    boom = np.sin(2 * np.pi * 45 * x) * np.exp(-x * 1.6) + lp(rng.standard_normal(n), 200) * np.exp(-x * 3) * 0.6
    add(boom / np.abs(boom).max(), t0, gg)

# ---------------------------------------------------------------- mixagem com ducking
nar, sr = sf.read('narration.wav'); assert sr == SR
nar = np.pad(nar, (0, max(0, N - len(nar))))[:N]
env = np.sqrt(lp(nar ** 2, 8, 1).clip(0))
env = env / env.max()
# ataque rápido, release lento
win = int(0.35 * SR)
from scipy.ndimage import maximum_filter1d
env = maximum_filter1d(env, win)
env = lp(env, 3, 1)
duck = 1 - 0.5 * np.clip(env * 3, 0, 1)
bg = (music + amb) * duck
L2 = L * (1 - 0.3 * np.clip(env * 3, 0, 1)); R2 = R * (1 - 0.3 * np.clip(env * 3, 0, 1))
mixL = nar * 1.0 + bg[0] + L2
mixR = nar * 1.0 + bg[1] + R2
# fade final
fo = int(1.5 * SR); end = int(DUR * SR)
for m in (mixL, mixR):
    m[end - fo:end] *= np.linspace(1, 0, fo); m[end:] = 0
mix = np.stack([mixL, mixR], 1)[:end]
mix /= np.abs(mix).max() / 0.95
sf.write('mix.wav', mix.astype(np.float32), SR, subtype='FLOAT')
print('ok', mix.shape[0] / SR)

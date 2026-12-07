import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly, fftconvolve
P = "/tmp/claude-0/s/425985053441/scratchpad/proj/"
T = json.load(open(P + "timing.json"))
SC = {s["name"]: s["start"] for s in T["scenes"]}
SR = 48000
DUR = T["total"]
N = int(DUR * SR) + SR
rng = np.random.default_rng(7)
t = np.arange(N) / SR
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
def mtof(m): return 440 * 2 ** ((m - 69) / 12)
def add(buf, x, at, gain=1.0):
    i = int(at * SR); j = min(len(buf), i + len(x))
    if i < 0 or i >= len(buf): return
    buf[i:j] += x[:j - i] * gain
def smooth(a, b, x): return np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))

BOOM = SC["boom"] + 5.3
# ---------- pad ----------
chords = [[45, 52, 57, 60, 64], [41, 48, 57, 60, 64], [48, 55, 60, 64, 67], [43, 50, 55, 59, 62]]  # Am9 Fmaj7 C G
CH = 6.0
pad = np.zeros(N)
nch = int(np.ceil(DUR / CH)) + 1
for k in range(nch):
    st = k * CH - 1.5; L = CH + 3.0
    n = int(L * SR); tt = np.arange(n) / SR
    env = np.sin(np.pi * np.clip(tt / L, 0, 1)) ** 1.5
    sig = np.zeros(n)
    for m in chords[k % 4]:
        f = mtof(m)
        for det in (-0.12, 0.0, 0.11):
            ff = f * 2 ** (det / 12)
            ph = rng.uniform(0, 6.28)
            for h, a in ((1, 1.0), (2, 0.35), (3, 0.15), (4, 0.06)):
                sig += a * np.sin(2 * np.pi * ff * h * tt + ph * h)
    add(pad, sig * env, st)
pad = lp(pad, 1800)
pad *= 0.6 + 0.4 * smooth(BOOM - 1, BOOM + 1, t)          # darker/quieter before the explosion
pad *= (1 - 0.25 * (0.5 + 0.5 * np.sin(2 * np.pi * t / 7.0)))  # slow movement
pad /= np.abs(pad).max()

# ---------- arpeggio (after explosion) ----------
arp = np.zeros(N)
bpm = 100; step = 60 / bpm / 2
pattern = [0, 2, 3, 4, 3, 2, 1, 2]
tt = np.arange(int(0.9 * SR)) / SR
def pluck(f):
    e = np.exp(-tt * 6.5)
    return (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(2 * np.pi * 2 * f * tt) * np.exp(-tt * 12) + 0.1 * np.sin(2 * np.pi * 3.01 * f * tt) * np.exp(-tt * 20)) * e * (1 - np.exp(-tt * 400))
x = BOOM + 0.6; i = 0
while x < DUR - 1.5:
    k = int((x + 1.5) // CH) % 4
    m = chords[k][pattern[i % 8]] + 12
    if (i % 16) in (7, 15): m += 12
    add(arp, pluck(mtof(m)), x, 0.9 if i % 2 == 0 else 0.6)
    x += step; i += 1
arp = lp(arp, 5000)
arp /= np.abs(arp).max()
# tension: muted bass pulse in predator & race scenes
pulse = np.zeros(N)
tk = np.arange(int(0.35 * SR)) / SR
kick = np.sin(2 * np.pi * (55 * tk + 40 * (1 - np.exp(-tk * 30)) / 30)) * np.exp(-tk * 9)
for a, b in ((SC["predator"] + 1.0, SC["armor"] + 0.2), (SC["race"], SC["causes"] + 0.3)):
    x = a
    while x < b: add(pulse, kick, x, 1.0); x += 60 / bpm
pulse /= max(1e-9, np.abs(pulse).max())

music = 0.55 * pad + 0.32 * arp + 0.35 * pulse
music *= smooth(0, 2.0, t) * (1 - smooth(DUR - 2.2, DUR - 0.1, t))

# ---------- reverb ----------
irn = int(1.8 * SR); ir = rng.standard_normal(irn) * np.exp(-np.arange(irn) / SR * 3.2); ir = lp(ir, 6000); ir /= np.sqrt((ir ** 2).sum())
wet = fftconvolve(music, ir)[:N]
music = 0.75 * music + 0.35 * wet

# ---------- SFX ----------
sfx = np.zeros(N)
def noise(sec): return rng.standard_normal(int(sec * SR))
def env_ar(n, a, r):
    tt = np.arange(n) / SR; return np.minimum(1, tt / max(a, 1e-4)) * np.exp(-np.maximum(0, tt - a) * r)
# intro whoosh during zoom
w = noise(2.0); tw = np.arange(len(w)) / SR
w = bp(w, 300, 3000) * np.sin(np.pi * np.clip(tw / 2.0, 0, 1)) ** 2
add(sfx, w, SC["intro"] + 3.3, 0.35)
# explosion: riser + thump + shimmer
r = noise(1.2); tr = np.arange(len(r)) / SR; r = hp(r, 800) * (tr / 1.2) ** 3
add(sfx, r, BOOM - 1.2, 0.35)
tb = np.arange(int(1.6 * SR)) / SR
thump = np.sin(2 * np.pi * (35 * tb + 110 * (1 - np.exp(-tb * 8)) / 8)) * np.exp(-tb * 3.5)
add(sfx, thump, BOOM, 0.9)
add(sfx, lp(noise(1.6), 900) * np.exp(-tb * 4), BOOM, 0.35)
sh = np.zeros(int(2.5 * SR)); ts_ = np.arange(len(sh)) / SR
for m in (76, 79, 83, 86, 88, 91):
    sh += np.sin(2 * np.pi * mtof(m) * ts_) * np.exp(-ts_ * 2.2) * np.minimum(1, ts_ / 0.02)
add(sfx, sh / 6, BOOM + 0.05, 0.5)
# bubble blips as creatures appear (reef appear delays)
delays = [0.3,0.1,0.6,0.8,0.2,0.5,0.9,0.4,0.7,1.0,0.3,0.6,0.5,1.2,1.6,1.9,2.1,0.2,0.5,0.9,0.1,1.1,0.7,0.4,1.3,0.3,1.5,1.0,0.6,0.4]
tbl = np.arange(int(0.12 * SR)) / SR
for j, d in enumerate(sorted(delays)):
    f0 = 500 + 400 * rng.random()
    blip = np.sin(2 * np.pi * (f0 * tbl + 1800 * tbl ** 2)) * np.exp(-tbl * 40) * np.minimum(1, tbl / 0.003)
    add(sfx, blip, BOOM + 0.1 + d * 1.5, 0.22)
# pops for badges / labels
def popsnd(f0=700):
    tp = np.arange(int(0.15 * SR)) / SR
    return np.sin(2 * np.pi * (f0 * tp + 2500 * tp ** 2)) * np.exp(-tp * 30) * np.minimum(1, tp / 0.002)
for d in (2.7, 3.25, 3.8, 4.4): add(sfx, popsnd(650 + d * 60), SC["armor"] + d, 0.35)
for d in (0.6, 1.8, 3.3): add(sfx, popsnd(600 + d * 80), SC["causes"] + d, 0.35)
for d in (0.7,): add(sfx, popsnd(500), SC["race"] + d, 0.4)
# predator swoosh + alarm
w = noise(2.6); tw = np.arange(len(w)) / SR; w = lp(w, 500) * np.sin(np.pi * np.clip(tw / 2.6, 0, 1)) ** 2
add(sfx, w, SC["predator"] + 1.0, 0.6)
for i in range(3): add(sfx, popsnd(1200), SC["predator"] + 1.9 + 0.12 * i, 0.22)
# TOC knock
tk2 = np.arange(int(0.3 * SR)) / SR
knock = (np.sin(2 * np.pi * 820 * tk2) * 0.7 + np.sin(2 * np.pi * 1340 * tk2) * 0.4) * np.exp(-tk2 * 28) + bp(noise(0.3), 1500, 4000) * np.exp(-tk2 * 60) * 0.6
add(sfx, knock, SC["armor"] + 7.25, 0.8)
# small burst in causes
add(sfx, thump * 0.6, SC["causes"] + 5.65, 0.6); add(sfx, sh / 6, SC["causes"] + 5.7, 0.4)
# ambient bubbles throughout
for k in range(70):
    at = rng.uniform(0.5, DUR - 1); f0 = rng.uniform(300, 900)
    b = np.sin(2 * np.pi * (f0 * tbl + 3000 * tbl ** 2)) * np.exp(-tbl * 50)
    add(sfx, b, at, 0.05 + 0.05 * rng.random())

# ---------- narration + ducking ----------
nar, nsr = sf.read(P + "narration.wav", dtype='float64')
nar = resample_poly(nar, SR, nsr)
narr = np.zeros(N); narr[:min(N, len(nar))] = nar[:N]
env = np.sqrt(np.maximum(0, lp(narr ** 2, 8)))
env = np.clip(env / 0.05, 0, 1)
# attack/release smoothing
g = np.zeros(N); a_att = np.exp(-1 / (0.05 * SR)); a_rel = np.exp(-1 / (0.35 * SR)); y = 0.0
step_ = 64
for i in range(0, N, step_):
    v = env[i]; y = (a_att if v > y else a_rel) ** step_ * y + (1 - (a_att if v > y else a_rel) ** step_) * v
    g[i:i + step_] = y
duck = 1 - 0.5 * g
mix_music = music * duck
mix = 0.95 * narr + 0.16 * mix_music + 0.5 * sfx * (1 - 0.3 * g)
mix = mix[:int(DUR * SR)]
peak = np.abs(mix).max(); mix = mix / peak * 0.93
stereo = np.stack([mix, mix], 1)
# slight stereo width on music/sfx
sf.write(P + "mix.wav", stereo.astype(np.float32), SR, subtype='FLOAT')
sf.write(P + "music_only.wav", (0.16 * music[:int(DUR*SR)] + 0.5 * sfx[:int(DUR*SR)]).astype(np.float32), SR, subtype='FLOAT')
print("mix ok", DUR, "peak", peak)

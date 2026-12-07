import json, subprocess, numpy as np, soundfile as sf
SR = 48000
lines = json.load(open('script.json'))
# gap BEFORE line i (seconds)
gaps = [2.6, 0.9, 1.3, 1.5, 1.1, 1.1, 1.1, 1.1, 0.9, 1.1, 0.7, 1.1, 1.1, 0.9, 1.3]
TAIL = 5.0
filt = ("silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,"
        "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,areverse,"
        "aresample=48000:resampler=soxr,highpass=f=75,lowpass=f=11000,"
        "equalizer=f=220:t=q:w=1.2:g=1.5,equalizer=f=3200:t=q:w=1.4:g=2.5,"
        "acompressor=threshold=-20dB:ratio=2.5:attack=6:release=90:makeup=2")
segs = []
for i in range(len(lines)):
    out = f'vo/p{i:02d}.wav'
    subprocess.run(['ffmpeg','-y','-v','error','-i',f'vo/l{i:02d}.wav','-af',filt,'-ac','1',out], check=True)
    a, sr = sf.read(out, dtype='float32'); assert sr == SR
    segs.append(a)
t = 0.0; tl = []
for i, l in enumerate(lines):
    t += gaps[i]
    d = len(segs[i]) / SR
    tl.append(dict(i=i, scene=l['scene'], sub=l['sub'], start=round(t,3), end=round(t+d,3)))
    t += d
total = t + TAIL
# scenes: boundary placed 0.45s before the first line of the new scene
scenes = []
for j, l in enumerate(tl):
    if j == 0 or l['scene'] != tl[j-1]['scene']:
        st = 0.0 if j == 0 else l['start'] - min(0.55, gaps[j]*0.55)
        if scenes: scenes[-1]['end'] = st
        scenes.append(dict(id=l['scene'], start=round(st,3)))
scenes[-1]['end'] = round(total,3)
for s in scenes: s['end'] = round(s['end'],3)
json.dump(dict(fps=30, duration=round(total,3), lines=tl, scenes=scenes), open('timeline.json','w'), indent=1, ensure_ascii=False)
# narration track with a touch of room
n = np.zeros(int(total*SR)+SR, dtype=np.float32)
for l, a in zip(tl, segs):
    s = int(l['start']*SR); n[s:s+len(a)] += a
rng = np.random.default_rng(3)
L = int(0.45*SR); tt = np.arange(L)/SR
ir = rng.standard_normal(L).astype(np.float32) * np.exp(-tt/0.09).astype(np.float32)
ir /= np.sqrt((ir**2).sum())
from numpy.fft import rfft, irfft
N = 1 << int(np.ceil(np.log2(len(n)+L)))
wet = irfft(rfft(n, N) * rfft(ir, N), N)[:len(n)].astype(np.float32)
n = n + 0.10*wet
n /= np.abs(n).max() / 0.89
sf.write('narration.wav', n, SR)
print('total', round(total,2))
for s in scenes: print(f"{s['id']:10s} {s['start']:7.2f} {s['end']:7.2f}")

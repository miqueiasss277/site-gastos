import json, re, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
D = "/tmp/claude-0/s/425985053441/scratchpad/"
k = Kokoro(D+"tts/kokoro.onnx", D+"tts/voices.bin")
VOICE, SPEED = "pm_alex", 1.0

# (scene, caption text, tts text or None)
LINES = [
 ("intro",   "Há cerca de 540 milhões de anos, algo extraordinário aconteceu nos oceanos da Terra.",
             "Há cerca de quinhentos e quarenta milhões de anos, algo extraordinário aconteceu nos oceanos da Terra."),
 ("before",  "Por mais de três bilhões de anos, a vida foi quase só micróbios e seres de corpo mole.", None),
 ("before",  "Eles flutuavam ou se arrastavam lentamente pelo fundo do mar.", None),
 ("boom",    "Então, em cerca de vinte milhões de anos, um piscar de olhos na escala geológica, a vida explodiu.", None),
 ("boom",    "Surgiram quase todos os grandes grupos de animais que existem até hoje.", None),
 ("eyes",    "Uma das grandes novidades foram os olhos.", None),
 ("eyes",    "Os trilobitas tinham olhos compostos, com centenas de lentes de mineral.", None),
 ("eyes",    "Pela primeira vez, animais podiam formar imagens do mundo ao redor.", None),
 ("predator","E quem enxerga, pode caçar. Surgiram os grandes predadores.", None),
 ("predator","O Anomalocaris era o terror dos mares, com garras espinhosas e uma boca redonda cheia de placas.",
             "O Anomalocáris era o terror dos mares, com garras espinhosas e uma boca redonda cheia de placas."),
 ("armor",   "Para sobreviver, as presas se armaram: cascos, conchas, carapaças e espinhos.", None),
 ("armor",   "O trilobita podia até se enrolar como uma bolinha blindada.", None),
 ("race",    "Começava uma corrida armamentista entre predadores e presas, que acelerou a evolução.", None),
 ("causes",  "Mais oxigênio, mares rasos e quentes e novos genes provavelmente ajudaram a acender essa explosão.", None),
 ("pikaia",  "Até nossos parentes distantes estavam lá: a Pikaia, um dos primeiros cordados, o grupo dos vertebrados.",
             "Até nossos parentes distantes estavam lá: a Pikáia, um dos primeiros cordados, o grupo dos vertebrados."),
 ("outro",   "A explosão cambriana desenhou o mundo animal que conhecemos até hoje.", None),
]

def trim(a, thr=0.004):
    idx = np.where(np.abs(a) > thr)[0]
    if len(idx) == 0: return a
    s, e = max(idx[0]-240, 0), min(idx[-1]+1200, len(a))
    return a[s:e]

def chunks(text, maxc=46):
    words = text.split()
    n = len(words)
    if len(text) <= maxc: return [text]
    # DP over break points: balanced chunks, prefer breaking after punctuation
    import math
    k = math.ceil(len(text)/maxc)
    target = len(text)/k
    best = {0: (0.0, [])}
    for i in range(1, n+1):
        cand = []
        for j in range(0, i):
            if j not in best: continue
            seg = " ".join(words[j:i]); L = len(seg)
            if L > maxc+8: continue
            c = best[j][0] + (L-target)**2
            if i < n and not re.search(r"[,:.;]$", seg): c += 160
            if L < 14: c += 400
            cand.append((c, best[j][1]+[seg]))
        if cand: best[i] = min(cand, key=lambda x: x[0])
    return best[n][1]

SR = 24000
LEAD = 1.2
audio = [np.zeros(int(LEAD*SR), np.float32)]
t = LEAD
sent = []
for i, (scene, cap, tts) in enumerate(LINES):
    s, sr = k.create(tts or cap, voice=VOICE, speed=SPEED, lang="pt-br")
    assert sr == SR
    s = trim(s.astype(np.float32))
    dur = len(s)/SR
    sent.append(dict(scene=scene, text=cap, start=round(t,3), end=round(t+dur,3)))
    audio.append(s); t += dur
    nxt = LINES[i+1][0] if i+1 < len(LINES) else None
    gap = 2.2 if nxt is None else (0.85 if nxt != scene else 0.4)
    if scene == "intro": gap = 1.4   # time for the title reveal
    if nxt == "boom": gap = 1.1
    audio.append(np.zeros(int(gap*SR), np.float32)); t += gap

wav = np.concatenate(audio)
wav = wav / max(1e-6, np.abs(wav).max()) * 0.89
sf.write(D+"proj/narration.wav", wav, SR)

# caption chunks, time split proportional to characters
caps = []
for s in sent:
    cs = chunks(s["text"]); tot = sum(len(c) for c in cs); t0 = s["start"]; L = s["end"]-s["start"]
    for c in cs:
        d = L*len(c)/tot
        caps.append(dict(text=c, start=round(t0,3), end=round(t0+d,3))); t0 += d

# scenes: start slightly before first sentence of the scene
scenes = []
for s in sent:
    if not scenes or scenes[-1]["name"] != s["scene"]:
        scenes.append(dict(name=s["scene"], start=0 if not scenes else round(s["start"]-0.45,3)))
total = round(len(wav)/SR, 3)
for i, sc in enumerate(scenes):
    sc["end"] = scenes[i+1]["start"] if i+1 < len(scenes) else total
json.dump(dict(total=total, sentences=sent, captions=caps, scenes=scenes), open(D+"proj/timing.json","w"), ensure_ascii=False, indent=1)

def ts(x):
    h=int(x//3600); m=int(x%3600//60); s=x%60
    return f"{h:02d}:{m:02d}:{int(s):02d},{int(round((s-int(s))*1000)):03d}"
with open(D+"proj/legendas.srt","w") as f:
    for i,c in enumerate(caps,1):
        f.write(f"{i}\n{ts(c['start'])} --> {ts(c['end'])}\n{c['text']}\n\n")
print("total", total)
for sc in scenes: print(sc)
for c in caps: print(f"{c['start']:6.2f}-{c['end']:6.2f} {c['text']}")

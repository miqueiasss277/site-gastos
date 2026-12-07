// Renderizador: node render.js still t1,t2 outdir | node render.js pipe f0 f1 | node render.js srt out.srt
const fs = require('fs');
const L = require('./lib');
const { W, H, clamp, prog, rng, cnv, rrect } = L;
const { S, TL, LN } = require('./scenes');
const FPS = TL.fps, DUR = TL.duration, XF = 0.8;

// ---------------------------------------------------------------- legendas
const meas = cnv(10, 10).getContext('2d');
const SUBFONT = '600 46px Inter', MAXW = 1500;
function wrap(text) {
  meas.font = SUBFONT;
  const words = text.split(' '), rows = []; let cur = '';
  for (const w of words) { const tst = cur ? cur + ' ' + w : w; if (meas.measureText(tst).width > MAXW && cur) { rows.push(cur); cur = w; } else cur = tst; }
  if (cur) rows.push(cur);
  if (rows.length === 2) { // equilibra as duas linhas
    const all = text.split(' '); let best = null;
    for (let k = 1; k < all.length; k++) {
      const a = all.slice(0, k).join(' '), b = all.slice(k).join(' ');
      const m = Math.max(meas.measureText(a).width, meas.measureText(b).width);
      if (m <= MAXW && (!best || m < best[0])) best = [m, a, b];
    }
    if (best) return [best[1], best[2]];
  }
  return rows;
}
function chunksOf(text) {
  // divide em blocos de no máximo 2 linhas, preferindo pontuação
  const words = text.split(' '), out = []; let cur = [];
  const fits = arr => wrap(arr.join(' ')).length <= 2;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!fits([...cur, w])) { out.push(cur.join(' ')); cur = [w]; continue; }
    cur.push(w);
    const len = cur.join(' ').length;
    if (/[.?!:]$/.test(w) && len > 30 && i < words.length - 1) { out.push(cur.join(' ')); cur = []; }
    else if (/[,;]$/.test(w) && len > 62 && i < words.length - 1) { out.push(cur.join(' ')); cur = []; }
  }
  if (cur.length) out.push(cur.join(' '));
  return out;
}
const SUBS = [];
for (const l of LN) {
  const ch = chunksOf(l.sub), tot = ch.reduce((a, c) => a + c.length, 0);
  let t = l.start;
  ch.forEach((c, i) => {
    const d = (l.end - l.start) * c.length / tot;
    SUBS.push({ text: c, start: t, end: i === ch.length - 1 ? l.end + 0.25 : t + d });
    t += d;
  });
}
function drawSub(ctx, t) {
  const s = SUBS.find(s => t >= s.start - 0.05 && t < s.end);
  if (!s) return;
  const a = Math.min(clamp((t - s.start + 0.05) / 0.12), clamp((s.end - t) / 0.12));
  const rows = wrap(s.text);
  ctx.save(); ctx.globalAlpha = a; ctx.font = SUBFONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lh = 60, bw = Math.max(...rows.map(r => ctx.measureText(r).width)) + 56, bh = rows.length * lh + 26;
  const by = H - 52 - bh;
  ctx.fillStyle = 'rgba(5,12,11,0.68)'; rrect(ctx, W / 2 - bw / 2, by, bw, bh, 16); ctx.fill();
  ctx.fillStyle = '#ffffff';
  rows.forEach((r, i) => ctx.fillText(r, W / 2, by + 13 + lh * (i + 0.5) + 2));
  ctx.restore();
}
function srtTime(x) {
  const ms = Math.round(x * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, r = ms % 1000;
  const p = (n, k = 2) => String(n).padStart(k, '0');
  return `${p(h)}:${p(m)}:${p(s)},${p(r, 3)}`;
}

// ---------------------------------------------------------------- pós-processamento
const VIG = cnv(W, H);
{ const x = VIG.getContext('2d'); const g = x.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 1.05); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
const GRAIN = [0, 1, 2, 3].map(k => {
  const c = cnv(W / 2, H / 2), x = c.getContext('2d'), id = x.createImageData(c.width, c.height), r = rng(1000 + k);
  for (let i = 0; i < id.data.length; i += 4) { const v = Math.floor(r() * 255); id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  x.putImageData(id, 0, 0); return c;
});

const MAIN = cnv(W, H), B2 = cnv(W, H);
function sceneAt(t) { return TL.scenes.findIndex(s => t >= s.start && t < s.end); }
function drawScene(ctx, i, t) {
  const sc = TL.scenes[i];
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  S[sc.id](ctx, t, sc);
  ctx.restore();
}
function frame(t) {
  const ctx = MAIN.getContext('2d');
  let i = sceneAt(t); if (i < 0) i = TL.scenes.length - 1;
  drawScene(ctx, i, t);
  // transição: dissolve no fim da cena i para a cena i+1
  const sc = TL.scenes[i];
  if (i < TL.scenes.length - 1 && t > sc.end - XF / 2) {
    const a = (t - (sc.end - XF / 2)) / XF;
    drawScene(B2.getContext('2d'), i + 1, t);
    ctx.save(); ctx.globalAlpha = L.ease.smooth(clamp(a)); ctx.drawImage(B2, 0, 0); ctx.restore();
  } else if (i > 0 && t < sc.start + XF / 2) {
    const a = 0.5 + (t - sc.start) / XF;
    drawScene(B2.getContext('2d'), i - 1, t);
    ctx.save(); ctx.globalAlpha = 1 - L.ease.smooth(clamp(a)); ctx.drawImage(B2, 0, 0); ctx.restore();
  }
  ctx.save();
  ctx.drawImage(VIG, 0, 0);
  ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.07;
  ctx.drawImage(GRAIN[Math.floor(t * FPS) % 4], 0, 0, W, H);
  ctx.restore();
  drawSub(ctx, t);
  // fade de entrada e saída
  const fa = Math.max(1 - clamp(t / 0.9), clamp((t - (DUR - 1.3)) / 1.2));
  if (fa > 0) { ctx.save(); ctx.fillStyle = `rgba(0,0,0,${fa})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  return MAIN;
}

const [, , mode, a1, a2] = process.argv;
if (mode === 'still') {
  const dir = a2 || '.'; fs.mkdirSync(dir, { recursive: true });
  for (const ts of a1.split(',')) { const t = parseFloat(ts); fs.writeFileSync(`${dir}/still_${t.toFixed(2).padStart(6, '0')}.png`, frame(t).toBuffer('image/png')); }
} else if (mode === 'pipe') {
  const f0 = parseInt(a1), f1 = Math.min(parseInt(a2), Math.round(DUR * FPS));
  (async () => {
    for (let f = f0; f < f1; f++) {
      const buf = frame(f / FPS).data();
      if (!process.stdout.write(Buffer.from(buf))) await new Promise(r => process.stdout.once('drain', r));
      if (f % 150 === 0) process.stderr.write(`[${f0}-${f1}] frame ${f}\n`);
    }
  })();
} else if (mode === 'srt') {
  fs.writeFileSync(a1, SUBS.map((s, i) => `${i + 1}\n${srtTime(s.start)} --> ${srtTime(s.end)}\n${s.text}\n`).join('\n'));
  console.log('frames', Math.round(DUR * FPS), 'subs', SUBS.length);
} else if (mode === 'bench') {
  const t0 = Date.now(); for (let k = 0; k < 20; k++) frame(parseFloat(a1) + k / FPS).data(); console.log('ms/frame', (Date.now() - t0) / 20);
}
module.exports = { frame, SUBS };

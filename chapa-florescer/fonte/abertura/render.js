// Renderiza a abertura: motion blur por sub-quadros + grão leve; envia RGB cru ao ffmpeg.
// uso: node render.js stills <pasta> t1 t2 ...       (PNG de conferência)
//      node render.js seg <q0> <q1> <saida.mkv>      (trecho de quadros, FFV1 sem perdas)
const { Resvg } = require('@resvg/resvg-js');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { scene, W, H } = require('./cena');

const FPS = 30, SUB = 8, SHUTTER = 0.5; // 180°
const GRAIN = 2.6;                        // amplitude do grão (0-255)

// textura de ruído fixa, deslocada a cada quadro
const NW = 512, NOISE = new Float32Array(NW * NW);
{ let s = 7; for (let i = 0; i < NOISE.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; NOISE[i] = (s / 4294967296 - 0.5) * 2; } }

// mais sub-quadros onde o movimento é rápido (pessoas chegando)
const subAt = t => (t >= 2.2 && t <= 4.35) ? 32 : (t >= 0.2 && t <= 2.2) || (t >= 4.35 && t <= 6.9) ? 14 : 8;
function frameAt(t, sub = subAt(t), grainSeed = 0) {
  const acc = new Float32Array(W * H * 3);
  for (let k = 0; k < sub; k++) {
    const tk = sub === 1 ? t : t + ((k + 0.5) / sub - 0.5) * SHUTTER / FPS;
    const px = new Resvg(scene(Math.max(0, tk)), { fitTo: { mode: 'original' } }).render().pixels;
    for (let i = 0, j = 0; i < px.length; i += 4, j += 3) { acc[j] += px[i]; acc[j + 1] += px[i + 1]; acc[j + 2] += px[i + 2]; }
  }
  const out = Buffer.alloc(W * H * 3);
  const ox = (grainSeed * 131) % NW, oy = (grainSeed * 71) % NW;
  for (let y = 0, j = 0; y < H; y++) {
    const row = ((y + oy) % NW) * NW;
    for (let x = 0; x < W; x++, j += 3) {
      const g = NOISE[row + (x + ox) % NW] * GRAIN;
      out[j] = Math.max(0, Math.min(255, Math.round(acc[j] / sub + g)));
      out[j + 1] = Math.max(0, Math.min(255, Math.round(acc[j + 1] / sub + g)));
      out[j + 2] = Math.max(0, Math.min(255, Math.round(acc[j + 2] / sub + g)));
    }
  }
  return out;
}

function ffmpeg(args) {
  const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-', ...args], { stdio: ['pipe', 'inherit', 'inherit'] });
  return p;
}
const write = (p, buf) => new Promise(res => { if (!p.stdin.write(buf)) p.stdin.once('drain', res); else res(); });
const done = p => new Promise((res, rej) => { p.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg ' + c))); p.stdin.end(); });

(async () => {
  const [mode, ...a] = process.argv.slice(2);
  if (mode === 'stills') {
    const dir = a[0]; fs.mkdirSync(dir, { recursive: true });
    for (const ts of a.slice(1)) {
      const t = parseFloat(ts);
      const p = ffmpeg(['-frames:v', '1', path.join(dir, `t_${t.toFixed(2)}.png`)]);
      await write(p, frameAt(t, subAt(t), Math.round(t * FPS))); await done(p);
      console.log('still', t);
    }
  } else if (mode === 'seg') {
    const q0 = +a[0], q1 = +a[1], out = a[2];
    const p = ffmpeg(['-c:v', 'ffv1', '-level', '3', '-pix_fmt', 'rgb24', out]);
    const t0 = Date.now();
    for (let q = q0; q < q1; q++) await write(p, frameAt(q / FPS, subAt(q / FPS), q));
    await done(p);
    console.log(`seg ${q0}-${q1} ok em ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
})();

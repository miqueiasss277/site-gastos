const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
(async () => {
  const [html, outDir, fpsS, nwS] = process.argv.slice(2);
  const fps = +fpsS, NW = +nwS;
  const T = JSON.parse(fs.readFileSync(outDir + '/timing.json'));
  const frames = Math.round(T.total * fps), per = Math.ceil(frames / NW);
  const browser = await chromium.launch();
  const t0 = Date.now();
  await Promise.all([...Array(NW)].map(async (_, w) => {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto('file://' + html);
    await page.evaluate(async () => { for (const x of [500, 600, 700]) await document.fonts.load(`${x} 40px Fredoka`); });
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', `${outDir}/seg${w}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
    const a = w * per, b = Math.min(frames, (w + 1) * per);
    for (let f = a; f < b; f++) {
      const b64 = await page.evaluate((t) => { render(t); return document.getElementById('c').toDataURL('image/jpeg', 0.95).slice(23); }, f / fps);
      if (!ff.stdin.write(Buffer.from(b64, 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
      if (w === 0 && (f - a) % 100 === 0) console.log(`w0 ${f - a}/${b - a} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
  }));
  await browser.close();
  fs.writeFileSync(outDir + '/segs.txt', [...Array(NW)].map((_, w) => `file 'seg${w}.mp4'`).join('\n') + '\n');
  console.log('done', frames, 'frames in', ((Date.now() - t0) / 1000).toFixed(0), 's');
})();

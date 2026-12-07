const { chromium } = require('playwright');
(async () => {
  const [html, out] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + html);
  await p.evaluate(async () => { for (const w of [500, 600, 700]) await document.fonts.load(`${w} 40px Fredoka`); renderThumb(); });
  await p.screenshot({ path: out, type: 'png' });
  if (errs.length) console.log(errs); await b.close();
})();

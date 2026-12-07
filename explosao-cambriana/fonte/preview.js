// usage: node preview.js anim.html outdir t1 t2 ...
const { chromium } = require('playwright');
(async () => {
  const [html, out, ...ts] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + html);
  await p.evaluate(async () => { for (const w of [500, 600, 700]) await document.fonts.load(`${w} 40px Fredoka`); });
  for (const t of ts) {
    const ok = await p.evaluate((t) => { try { render(+t); return 'ok'; } catch (e) { return String(e.stack); } }, t);
    if (ok !== 'ok') { console.log('ERR at', t, ok); continue; }
    await p.screenshot({ path: `${out}/t_${(+t).toFixed(2)}.jpg`, type: 'jpeg', quality: 80 });
  }
  if (errs.length) console.log('page errors:', errs.slice(0, 5));
  await b.close();
})();

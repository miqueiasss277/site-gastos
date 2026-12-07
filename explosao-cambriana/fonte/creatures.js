// ===== Utilities =====
const W = 1920, H = 1080;
const OUT = '#13283d';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const eob = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const eio = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const eo = (t) => 1 - Math.pow(1 - clamp(t), 3);
function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function pop(lt, t0, d = 0.5) { const p = clamp((lt - t0) / d); return p <= 0 ? 0 : eob(p); }
// in-out window: pops in at a, shrinks out at b
function win(lt, a, b, d = 0.45) { if (lt < a || lt > b + d) return 0; if (lt > b) return 1 - eio(clamp((lt - b) / d)); return pop(lt, a, d); }
const HC = {};
function hex(h) { if (HC[h]) return HC[h]; const n = parseInt(h.slice(1), 16); return (HC[h] = [n >> 16 & 255, n >> 8 & 255, n & 255]); }
function mix(a, b, t) { const A = hex(a), B = hex(b); t = clamp(t); return `rgb(${Math.round(A[0] + (B[0] - A[0]) * t)},${Math.round(A[1] + (B[1] - A[1]) * t)},${Math.round(A[2] + (B[2] - A[2]) * t)})`; }
function shade(h, a) { return a > 0 ? mix(h, '#ffffff', a) : mix(h, '#000000', -a); }
function setLW(c, s) { s = Math.abs(s); c.lineWidth = (2.2 + 2.6 * Math.sqrt(s)) / s; }
function prep(c, x, y, s, ang = 0, persp = 1) {
  c.save(); c.translate(x, y); if (persp !== 1) c.scale(1, persp); c.rotate(ang); c.scale(s, s);
  setLW(c, s); c.strokeStyle = OUT; c.lineJoin = 'round'; c.lineCap = 'round';
}

// ===== Environment =====
function ocean(c, t, o = {}) {
  const mood = o.mood ?? 1, camX = o.camX || 0;
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, mix('#6aa3ad', '#4fd0e6', mood));
  g.addColorStop(0.45, mix('#30697a', '#1d93c4', mood));
  g.addColorStop(1, mix('#173847', '#0c3f70', mood));
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // light rays
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const x = ((i * 330 - camX * 0.2 + Math.sin(t * 0.3 + i) * 50) % 2400 + 2400) % 2400 - 300;
    const w = 70 + hash(i) * 120, a = 0.05 + 0.035 * Math.sin(t * 0.7 + i * 2);
    const gr = c.createLinearGradient(0, 0, 0, H * 0.85);
    gr.addColorStop(0, `rgba(255,255,225,${a * (0.5 + mood * 0.6)})`); gr.addColorStop(1, 'rgba(255,255,225,0)');
    c.fillStyle = gr; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w, 0); c.lineTo(x + w * 2.2 + 220, H * 0.85); c.lineTo(x + w * 1.2 + 220, H * 0.85); c.closePath(); c.fill();
  }
  c.restore();
  if (o.hills !== false) {
    hills(c, 770, 0.25, camX, mix('#2f5f6e', '#1a6e98', mood), 70, 3);
    hills(c, 825, 0.5, camX, mix('#386b7b', '#2384ad', mood), 50, 7);
  }
  // marine snow
  for (let i = 0; i < 70; i++) {
    const span = W * 1.3;
    const px = ((hash(i) * span - camX * 0.6 + t * 9 * (hash(i + 5) - 0.3)) % span + span) % span - W * 0.15;
    const py = ((hash(i + 11) * H - t * (6 + hash(i + 3) * 10)) % H + H) % H;
    c.fillStyle = `rgba(255,255,255,${0.12 + hash(i + 7) * 0.25})`;
    c.beginPath(); c.arc(px, py, 1.5 + hash(i + 9) * 2.5, 0, 7); c.fill();
  }
  // bubbles
  for (let i = 0; i < 10; i++) {
    const per = 7 + hash(i + 40) * 6; const ph = ((t + hash(i + 41) * per) % per) / per;
    const bx = ((hash(i + 42) * W - camX * 0.8) % W + W) % W + Math.sin(t * 2 + i) * 12;
    const by = H * 0.95 - ph * H * 1.1; const r = 5 + hash(i + 43) * 9;
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2.5; c.beginPath(); c.arc(bx, by, r, 0, 7); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(bx - r * 0.35, by - r * 0.35, r * 0.25, 0, 7); c.fill();
  }
}
function hillY(x, y0, par, camX, amp, seed) { const X = x + camX * par; return y0 + Math.sin(X * 0.004 + seed) * amp * 0.6 + Math.sin(X * 0.011 + seed * 2) * amp * 0.4; }
function hills(c, y0, par, camX, col, amp, seed) {
  c.fillStyle = col; c.beginPath(); c.moveTo(0, H);
  for (let x = 0; x <= W; x += 20) c.lineTo(x, hillY(x, y0, par, camX, amp, seed));
  c.lineTo(W, H); c.closePath(); c.fill();
}
function floorY(x, camX, y0 = 885) { const X = x + camX; return y0 + Math.sin(X * 0.006) * 14 + Math.sin(X * 0.017 + 1) * 6; }
function seafloor(c, camX, mood = 1, y0 = 885) {
  const g = c.createLinearGradient(0, y0 - 40, 0, H);
  g.addColorStop(0, mix('#bba980', '#f2d69c', mood)); g.addColorStop(1, mix('#8b7c5c', '#c99b60', mood));
  c.fillStyle = g; c.beginPath(); c.moveTo(0, H);
  for (let x = 0; x <= W; x += 16) c.lineTo(x, floorY(x, camX, y0));
  c.lineTo(W, H); c.closePath(); c.fill();
  c.strokeStyle = OUT; c.lineWidth = 5; c.beginPath();
  for (let x = 0; x <= W; x += 16) { const y = floorY(x, camX, y0); x ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.stroke();
  for (let i = 0; i < 44; i++) {
    const px = ((hash(i + 100) * 2600 - camX) % 2600 + 2600) % 2600 - 300;
    const py = y0 + 34 + hash(i + 200) * (H - y0 - 40);
    c.fillStyle = mix('#9c8c6c', '#d9b77c', mood);
    c.beginPath(); c.ellipse(px, py, 6 + hash(i) * 14, 4 + hash(i + 1) * 6, 0, 0, 7); c.fill();
  }
}
function fog(c, a = 0.18) { c.fillStyle = `rgba(40,140,190,${a})`; c.fillRect(0, 0, W, H); }
function vignette(c, a = 0.45, col = '0,10,25') {
  const g = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(1, `rgba(${col},${a})`);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
}

// ===== Creatures =====
function trilobite(c, x, y, s, ang, o = {}) {
  const col = o.col || '#d68b4c', dark = o.dark || shade(col, -0.3), lt = o.t || 0;
  prep(c, x, y, s, ang, o.persp || 1);
  if (o.legs !== false) {
    for (let i = 0; i < 8; i++) {
      const yy = -30 + i * 11, w = Math.sin(lt * 10 + i * 0.9) * 5;
      for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * 55, yy); c.lineTo(sd * 74, yy + w + 4); c.stroke(); }
    }
  }
  c.beginPath(); c.moveTo(-12, -104); c.quadraticCurveTo(-32, -140 + Math.sin(lt * 3) * 5, -58, -152);
  c.moveTo(12, -104); c.quadraticCurveTo(32, -140 + Math.sin(lt * 3 + 1) * 5, 58, -152); c.stroke();
  c.fillStyle = dark;
  for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * 60, -50); c.quadraticCurveTo(sd * 80, -10, sd * 72, 34); c.quadraticCurveTo(sd * 62, -10, sd * 44, -42); c.closePath(); c.fill(); c.stroke(); }
  c.fillStyle = col; c.beginPath(); c.moveTo(-40, 50); c.quadraticCurveTo(-38, 90, 0, 94); c.quadraticCurveTo(38, 90, 40, 50); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = dark; c.beginPath(); c.moveTo(-12, 52); c.quadraticCurveTo(0, 92, 12, 52); c.closePath(); c.fill();
  for (let i = 7; i >= 0; i--) {
    const yy = -40 + i * 12, hw = 58 - i * 2.2;
    c.fillStyle = col; c.beginPath(); c.roundRect(-hw, yy - 2, hw * 2, 15, 7); c.fill(); c.stroke();
    c.fillStyle = dark; c.beginPath(); c.roundRect(-16 + i * 0.6, yy, 32 - i * 1.2, 11, 5); c.fill();
  }
  c.fillStyle = col; c.beginPath(); c.moveTo(-62, -40); c.quadraticCurveTo(-66, -110, 0, -112); c.quadraticCurveTo(66, -110, 62, -40); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = dark; c.beginPath(); c.ellipse(0, -74, 17, 30, 0, 0, 7); c.fill(); c.stroke();
  const glow = o.glow || 0;
  for (const sd of [-1, 1]) {
    if (glow > 0) {
      const gr = c.createRadialGradient(sd * 37, -68, 0, sd * 37, -68, 60);
      gr.addColorStop(0, `rgba(255,248,160,${0.85 * glow})`); gr.addColorStop(1, 'rgba(255,248,160,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(sd * 37, -68, 60, 0, 7); c.fill();
    }
    c.fillStyle = glow > 0 ? mix('#2b2340', '#ffd84a', glow * 0.85) : '#2b2340';
    c.beginPath(); c.ellipse(sd * 37, -68, 11, 16, sd * 0.35, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(sd * 37 - 3, -73, 4, 0, 7); c.fill();
  }
  c.fillStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.ellipse(-30, -92, 14, 6, -0.5, 0, 7); c.fill();
  c.restore();
}

function trilobiteBall(c, x, y, s, rot, o = {}) {
  const col = o.col || '#d68b4c', dark = o.dark || shade(col, -0.3);
  prep(c, x, y, s, rot);
  c.fillStyle = col; c.beginPath(); c.arc(0, 0, 80, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(0, 0, 80, 0, 7); c.clip();
  c.strokeStyle = dark; c.lineWidth *= 1.3;
  for (let i = -3; i <= 4; i++) { const xx = i * 21; c.beginPath(); c.moveTo(xx, -90); c.quadraticCurveTo(xx + 22 + i * 4, 0, xx, 90); c.stroke(); }
  c.fillStyle = col; c.strokeStyle = OUT; setLW(c, s);
  c.beginPath(); c.moveTo(-90, -70); c.quadraticCurveTo(-20, -10, -90, 70); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#2b2340'; c.beginPath(); c.ellipse(-62, -8, 9, 13, 0.2, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(-64, -12, 3.5, 0, 7); c.fill();
  c.restore();
  c.beginPath(); c.arc(0, 0, 80, 0, 7); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth *= 1.6; c.beginPath(); c.arc(0, 0, 62, -2.6, -1.7); c.stroke();
  c.restore();
}

function anomalocaris(c, x, y, s, ang, lt, o = {}) {
  const body = '#d9504b', flap = '#f2846f', dark = '#9e2f33';
  prep(c, x, y, s, ang);
  const N = 11;
  c.fillStyle = flap;
  for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
    c.save(); c.translate(-185, sd * 6); c.rotate(Math.PI + sd * (0.35 + k * 0.28) + Math.sin(lt * 3) * 0.05);
    c.beginPath(); c.ellipse(46, 0, 50, 12, 0, 0, 7); c.fill(); c.stroke(); c.restore();
  }
  for (let i = 0; i < N; i++) {
    const xx = -160 + i * 27, ph = Math.sin(lt * 5.5 - i * 0.65);
    const len = 50 + 22 * Math.sin(Math.PI * (i + 1) / (N + 1));
    for (const sd of [-1, 1]) {
      c.save(); c.translate(xx, sd * 28); c.rotate(sd * (Math.PI / 2 + 0.3 + ph * 0.22));
      c.fillStyle = i % 2 ? flap : shade(flap, -0.08); c.beginPath(); c.ellipse(len * 0.55, 0, len * 0.6, 17, 0, 0, 7); c.fill(); c.stroke();
      c.restore();
    }
  }
  c.fillStyle = body; c.beginPath(); c.ellipse(-25, 0, 178, 37, 0, 0, 7); c.fill(); c.stroke();
  c.strokeStyle = dark;
  for (let i = 1; i < N; i++) {
    const xx = -160 + i * 27 - 13; const hw = 37 * Math.sqrt(Math.max(0, 1 - ((xx + 25) / 178) ** 2));
    c.beginPath(); c.moveTo(xx, -hw * 0.85); c.quadraticCurveTo(xx + 7, 0, xx, hw * 0.85); c.stroke();
  }
  c.strokeStyle = OUT;
  c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.ellipse(-30, -16, 120, 8, 0, 0, 7); c.fill();
  // appendages
  const curl = o.curl ?? (0.55 + 0.2 * Math.sin(lt * 2));
  for (const sd of [-1, 1]) {
    let px = 172, py = sd * 16, a = sd * 0.18;
    for (let k = 0; k < 11; k++) {
      const segL = 17 - k * 0.6, wd = 14 - k * 0.8;
      c.save(); c.translate(px, py); c.rotate(a);
      if (k > 1) { c.fillStyle = '#f6d36b'; c.beginPath(); c.moveTo(segL * 0.25, -sd * wd / 2); c.lineTo(segL * 0.55, -sd * (wd / 2 + 15 - k * 0.6)); c.lineTo(segL * 0.85, -sd * wd / 2); c.closePath(); c.fill(); c.stroke(); }
      c.fillStyle = k % 2 ? '#e86d50' : '#c8473a'; c.beginPath(); c.roundRect(-2, -wd / 2, segL + 4, wd, wd / 2); c.fill(); c.stroke();
      c.restore();
      px += Math.cos(a) * segL; py += Math.sin(a) * segL; a -= sd * curl * 0.3;
    }
  }
  c.fillStyle = body; c.beginPath(); c.ellipse(140, 0, 46, 40, 0, 0, 7); c.fill(); c.stroke();
  for (const sd of [-1, 1]) {
    const sa = sd * 0.75;
    c.fillStyle = body; c.save(); c.translate(148, sd * 26); c.rotate(sa); c.beginPath(); c.roundRect(0, -8, 42, 16, 8); c.fill(); c.stroke(); c.restore();
    const ex = 148 + Math.cos(sa) * 46, ey = sd * 26 + Math.sin(sa) * 46;
    c.fillStyle = '#1b1b2f'; c.beginPath(); c.ellipse(ex, ey, 18, 14, sa, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + 4, ey - 4, 5, 0, 7); c.fill();
  }
  c.restore();
}

function oralCone(c, x, y, r, lt) {
  c.save(); c.translate(x, y); c.rotate(lt * 0.25); c.strokeStyle = OUT; c.lineWidth = 4; c.lineJoin = 'round';
  const open = 0.36 + 0.18 * (0.5 + 0.5 * Math.sin(lt * 4)); const n = 28;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, big = i % 7 === 0;
    const ro = r * (big ? 1.06 : 0.95), ri = r * open;
    c.fillStyle = big ? '#f4c86c' : (i % 2 ? '#eba55d' : '#d98848');
    c.beginPath(); c.arc(0, 0, ro, a0, a1); c.arc(0, 0, ri, a1, a0, true); c.closePath(); c.fill(); c.stroke();
  }
  c.fillStyle = '#2a0f1a'; c.beginPath(); c.arc(0, 0, r * open, 0, 7); c.fill();
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, am = (a0 + a1) / 2, ri = r * open;
    c.fillStyle = '#fff6d5'; c.beginPath(); c.moveTo(Math.cos(a0) * ri, Math.sin(a0) * ri); c.lineTo(Math.cos(am) * ri * 0.62, Math.sin(am) * ri * 0.62); c.lineTo(Math.cos(a1) * ri, Math.sin(a1) * ri); c.closePath(); c.fill(); c.stroke();
  }
  c.restore();
}

function opabinia(c, x, y, s, ang, lt, o = {}) {
  const col = '#7fc06a', flap = '#b2e08f';
  prep(c, x, y, s, ang);
  c.fillStyle = '#ef7a52';
  for (let k = 0; k < 3; k++) for (const sd of [-1, 1]) { c.save(); c.translate(-150, 0); c.rotate(Math.PI + sd * (0.22 + k * 0.22) + Math.sin(lt * 4) * 0.06); c.beginPath(); c.ellipse(30, 0, 33, 8, 0, 0, 7); c.fill(); c.stroke(); c.restore(); }
  for (let i = 0; i < 12; i++) { const xx = -138 + i * 20, ph = Math.sin(lt * 6 - i * 0.7); c.save(); c.translate(xx, 14); c.rotate(0.3 + ph * 0.28); c.fillStyle = flap; c.beginPath(); c.ellipse(4, 15, 9, 19, 0, 0, 7); c.fill(); c.stroke(); c.restore(); }
  c.fillStyle = col; c.beginPath(); c.ellipse(-30, 0, 126, 25, 0, 0, 7); c.fill(); c.stroke();
  c.strokeStyle = shade(col, -0.3); for (let i = 1; i < 12; i++) { const xx = -140 + i * 20; c.beginPath(); c.moveTo(xx, -20); c.quadraticCurveTo(xx + 5, 0, xx, 20); c.stroke(); }
  c.strokeStyle = OUT;
  // proboscis
  const sw = Math.sin(lt * 2.2) * 0.5;
  const P = [[104, 12], [150, 46 + sw * 25], [205, 30 + sw * 35], [228, -4 + sw * 30]];
  c.lineWidth *= 3.4; c.beginPath(); c.moveTo(...P[0]); c.bezierCurveTo(...P[1], ...P[2], ...P[3]); c.stroke();
  setLW(c, s); c.strokeStyle = col; c.lineWidth *= 1.9; c.beginPath(); c.moveTo(...P[0]); c.bezierCurveTo(...P[1], ...P[2], ...P[3]); c.stroke();
  setLW(c, s); c.strokeStyle = OUT; c.fillStyle = '#f6d36b';
  const [cx, cy] = P[3]; const op = 0.35 + 0.25 * Math.sin(lt * 5);
  for (const sd of [-1, 1]) { c.save(); c.translate(cx, cy); c.rotate(-0.9 + sd * op); c.beginPath(); c.moveTo(0, -5); c.quadraticCurveTo(20, -8, 26, sd * 6); c.quadraticCurveTo(14, 2, 0, 5); c.closePath(); c.fill(); c.stroke(); c.restore(); }
  c.fillStyle = col; c.beginPath(); c.ellipse(92, -2, 32, 25, 0, 0, 7); c.fill(); c.stroke();
  // five stalked eyes
  for (let k = 0; k < 5; k++) {
    const bx = 76 + k * 8, by = -20; const a = -Math.PI / 2 + (k - 2) * 0.36 + Math.sin(lt * 3 + k) * 0.13;
    const len = 34 + (k === 2 ? 8 : 0); const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len;
    c.lineWidth *= 2.2; c.beginPath(); c.moveTo(bx, by); c.lineTo(ex, ey); c.stroke(); setLW(c, s);
    c.strokeStyle = col; c.lineWidth *= 1.0; c.beginPath(); c.moveTo(bx, by); c.lineTo(ex, ey); c.stroke(); setLW(c, s); c.strokeStyle = OUT;
    const blink = Math.sin(lt * 1.7 + k * 2.1) > 0.96 ? 0.2 : 1;
    c.fillStyle = '#1b1b2f'; c.beginPath(); c.ellipse(ex, ey, 9, 11 * blink, a + Math.PI / 2, 0, 7); c.fill(); c.stroke();
    if (blink > 0.5) { c.fillStyle = '#fff'; c.beginPath(); c.arc(ex - 2, ey - 3, 3, 0, 7); c.fill(); }
  }
  c.restore();
}

function sponge(c, x, y, s, col, lt = 0, seed = 0) {
  prep(c, x, y, s);
  const sw = Math.sin(lt * 1.1 + seed) * 4, dk = shade(col, -0.25), li = shade(col, 0.3);
  c.fillStyle = col; c.beginPath(); c.moveTo(-22, 0); c.bezierCurveTo(-30, -50, -48 + sw * 0.5, -100, -44 + sw, -150); c.quadraticCurveTo(sw, -160, 44 + sw, -150); c.bezierCurveTo(48 + sw * 0.5, -100, 30, -50, 22, 0); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = dk; c.beginPath(); c.ellipse(sw, -151, 42, 11, 0, 0, 7); c.fill(); c.stroke();
  for (let i = 0; i < 9; i++) { const py = -22 - hash(i * 3 + seed) * 112; const px = (hash(i + seed * 13) - 0.5) * (30 + (-py) * 0.3) + sw * (-py / 150); c.beginPath(); c.ellipse(px, py, 4, 5.5, 0, 0, 7); c.fill(); }
  c.strokeStyle = li; c.lineWidth *= 1.3; c.beginPath(); c.moveTo(-26, -30); c.quadraticCurveTo(-36, -90, -34 + sw, -128); c.stroke();
  c.restore();
}
function algae(c, x, y, s, col, lt = 0, seed = 0) {
  prep(c, x, y, s);
  for (let i = 0; i < 4; i++) {
    const h = 110 + hash(i + seed * 7) * 90, bx = (i - 1.5) * 14, sw = Math.sin(lt * 1.3 + i + seed) * 18;
    c.fillStyle = i % 2 ? col : shade(col, -0.15);
    c.beginPath(); c.moveTo(bx - 7, 0); c.bezierCurveTo(bx - 14 + sw * 0.3, -h * 0.4, bx - 6 + sw * 0.8, -h * 0.75, bx + sw, -h); c.bezierCurveTo(bx + 8 + sw * 0.8, -h * 0.7, bx + 10 + sw * 0.3, -h * 0.35, bx + 7, 0); c.closePath(); c.fill(); c.stroke();
  }
  c.restore();
}
function brachiopod(c, x, y, s, col, lt = 0, seed = 0) {
  prep(c, x, y, s, Math.sin(lt * 0.8 + seed) * 0.05);
  c.fillStyle = shade(col, -0.3); c.beginPath(); c.roundRect(-5, -34, 10, 34, 5); c.fill(); c.stroke();
  c.translate(0, -30);
  c.fillStyle = col; c.beginPath(); c.moveTo(-12, 0); c.bezierCurveTo(-70, -10, -66, -95, 0, -100); c.bezierCurveTo(66, -95, 70, -10, 12, 0); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = shade(col, -0.28);
  for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 2, -6); c.quadraticCurveTo(i * 12, -50, i * 17, -92 + Math.abs(i) * 4); c.stroke(); }
  c.beginPath(); c.ellipse(0, -30, 40, 26, 0, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.38)'; c.beginPath(); c.ellipse(-22, -70, 8, 14, -0.4, 0, 7); c.fill();
  c.restore();
}
function wiwaxia(c, x, y, s, lt = 0) {
  prep(c, x, y, s);
  const crawl = Math.sin(lt * 3) * 2;
  for (let r = 0; r < 2; r++) for (let k = 0; k < 7; k++) {
    const bx = -48 + k * 16 + r * 8, by = -40 + Math.abs(k - 3) * 2.5, hg = 68 + (3 - Math.abs(k - 3)) * 10, lean = -0.3 + k * 0.1;
    c.fillStyle = r ? '#cfaef0' : '#a982d0';
    c.beginPath(); c.moveTo(bx - 6, by); c.quadraticCurveTo(bx - 6 + lean * 30, by - hg * 0.6, bx + lean * hg, by - hg); c.quadraticCurveTo(bx + 6 + lean * 20, by - hg * 0.5, bx + 6, by); c.closePath(); c.fill(); c.stroke();
  }
  c.fillStyle = '#8e6fb0'; c.beginPath(); c.moveTo(-72 + crawl, 0); c.bezierCurveTo(-75, -56, 75, -56, 72 + crawl, 0); c.closePath(); c.fill(); c.stroke();
  for (let row = 0; row < 3; row++) for (let k = 0; k < 9 - row * 2; k++) {
    const sx = -56 + row * 14 + k * 14, sy = -9 - row * 11;
    c.fillStyle = (k + row) % 2 ? '#b896dc' : '#7c5aa6'; c.beginPath(); c.ellipse(sx, sy, 8, 6, 0.4, 0, 7); c.fill(); c.stroke();
  }
  c.restore();
}
function hallucigenia(c, x, y, s, lt = 0, dir = 1) {
  c.save(); c.translate(x, y); c.scale(s * dir, s); c.lineCap = 'round'; c.lineJoin = 'round';
  const base = (2.2 + 2.6 * Math.sqrt(s)) / s, N = 7;
  for (let i = 0; i < N; i++) {
    const lx = -60 + i * 18, ph = lt * 6 + i * 0.9, sw = Math.sin(ph) * 8, lift = Math.max(0, Math.cos(ph)) * 6;
    c.strokeStyle = OUT; c.lineWidth = base * 2.6; c.beginPath(); c.moveTo(lx, -40); c.lineTo(lx + sw, -lift); c.stroke();
    c.strokeStyle = '#f7b8cf'; c.lineWidth = base * 1.1; c.beginPath(); c.moveTo(lx, -40); c.lineTo(lx + sw, -lift); c.stroke();
  }
  c.lineWidth = base; c.strokeStyle = OUT;
  for (let i = 0; i < N; i++) { const sx = -58 + i * 18; c.fillStyle = '#fde3a7'; c.beginPath(); c.moveTo(sx - 5, -50); c.lineTo(sx + 2, -108 + Math.abs(i - 3) * 5); c.lineTo(sx + 5, -50); c.closePath(); c.fill(); c.stroke(); }
  c.fillStyle = '#f48fb1';
  c.beginPath(); c.moveTo(-80, -50); c.quadraticCurveTo(-102, -40, -96, -28); c.quadraticCurveTo(-88, -40, -76, -40); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.roundRect(-82, -57, 152, 21, 10); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(78, -44, 17, 13, 0.2, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#222'; c.beginPath(); c.arc(85, -48, 3, 0, 7); c.fill();
  c.restore();
}
function marrella(c, x, y, s, ang, lt = 0, persp = 1) {
  prep(c, x, y, s, ang, persp);
  c.beginPath(); c.moveTo(-6, -42); c.quadraticCurveTo(-42, -110 + Math.sin(lt * 4) * 8, -30, -172); c.moveTo(6, -42); c.quadraticCurveTo(42, -110 + Math.sin(lt * 4 + 1) * 8, 30, -172); c.stroke();
  for (let i = 0; i < 12; i++) { const yy = -15 + i * 7, w = Math.sin(lt * 9 - i * 0.8) * 6; for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * 10, yy); c.lineTo(sd * (36 - i * 1.5), yy + w); c.stroke(); } }
  c.fillStyle = '#8fd3d6'; c.beginPath(); c.ellipse(0, 25, 12, 50, 0, 0, 7); c.fill(); c.stroke();
  for (const sd of [-1, 1]) {
    c.fillStyle = '#bfeff0'; c.beginPath(); c.moveTo(sd * 10, -38); c.quadraticCurveTo(sd * 72, -30, sd * 60, 92); c.quadraticCurveTo(sd * 50, -10, sd * 8, -26); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#e2fbff'; c.beginPath(); c.moveTo(sd * 8, -36); c.quadraticCurveTo(sd * 42, -20, sd * 32, 72); c.quadraticCurveTo(sd * 26, -6, sd * 6, -24); c.closePath(); c.fill(); c.stroke();
  }
  c.fillStyle = '#7cc6cb'; c.beginPath(); c.ellipse(0, -34, 16, 14, 0, 0, 7); c.fill(); c.stroke();
  c.lineWidth *= 0.9; c.strokeStyle = 'rgba(255,110,220,0.7)'; c.beginPath(); c.moveTo(-52, 0); c.quadraticCurveTo(-57, 40, -55, 75); c.stroke();
  c.strokeStyle = 'rgba(110,255,200,0.7)'; c.beginPath(); c.moveTo(52, 0); c.quadraticCurveTo(57, 40, 55, 75); c.stroke();
  c.restore();
}
function pikaia(c, x, y, s, lt = 0, dir = 1) {
  c.save(); c.translate(x, y); c.scale(s * dir, s); setLW(c, s); c.strokeStyle = OUT; c.lineJoin = 'round'; c.lineCap = 'round';
  const N = 28, L = 240, top = [], bot = [], mid = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, xx = L / 2 - u * L, amp = 4 + u * 22, yy = Math.sin(u * 5.5 - lt * 7) * amp;
    const w = u < 0.12 ? 9 + u / 0.12 * 8 : 17 * (1 - Math.pow((u - 0.12) / 0.88, 1.6)) + 2;
    mid.push([xx, yy]); top.push([xx, yy - w]); bot.push([xx, yy + w]);
  }
  c.fillStyle = 'rgba(210,255,225,0.45)'; c.beginPath();
  top.forEach((p, i) => { const f = i > N * 0.35 ? 11 * (i / N) : 0; i ? c.lineTo(p[0], p[1] - f) : c.moveTo(p[0], p[1] - f); });
  for (let i = N; i >= 0; i--) { const p = bot[i], f = i > N * 0.35 ? 11 * (i / N) : 0; c.lineTo(p[0], p[1] + f); }
  c.closePath(); c.fill();
  c.fillStyle = '#9edc9a'; c.beginPath(); top.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); for (let i = N; i >= 0; i--) c.lineTo(bot[i][0], bot[i][1]); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = '#5a9c5a';
  for (let i = 4; i < N - 2; i += 2) { const p = mid[i], q = top[i], r = bot[i]; c.beginPath(); c.moveTo(q[0] + 2, q[1] + 3); c.lineTo(p[0] - 5, p[1]); c.lineTo(r[0] + 2, r[1] - 3); c.stroke(); }
  c.strokeStyle = OUT; const h = mid[0];
  c.beginPath(); c.moveTo(h[0], h[1] - 6); c.quadraticCurveTo(h[0] + 16, h[1] - 20, h[0] + 24, h[1] - 26); c.moveTo(h[0] + 2, h[1] - 2); c.quadraticCurveTo(h[0] + 18, h[1] - 10, h[0] + 28, h[1] - 12); c.stroke();
  c.fillStyle = '#223'; c.beginPath(); c.arc(h[0] - 6, h[1] - 3, 2.8, 0, 7); c.fill();
  c.restore();
}
function dickinsonia(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s * 0.42); setLW(c, s); c.strokeStyle = OUT;
  c.fillStyle = '#e7b49b'; c.beginPath(); c.ellipse(0, 0, 90, 62, 0, 0, 7); c.fill(); c.stroke();
  c.strokeStyle = '#b9826a';
  for (let i = -6; i <= 6; i++) { const xx = i * 13, hh = 62 * Math.sqrt(1 - (xx / 90) ** 2); c.beginPath(); c.moveTo(xx, -hh * 0.92); c.quadraticCurveTo(xx + 5, 0, xx, hh * 0.92); c.stroke(); }
  c.beginPath(); c.moveTo(-85, 0); c.lineTo(85, 0); c.stroke();
  c.restore();
}
function charnia(c, x, y, s, lt = 0, seed = 0) {
  c.save(); c.translate(x, y); c.rotate(Math.sin(lt * 0.9 + seed) * 0.07); c.scale(s, s); setLW(c, s); c.strokeStyle = OUT; c.lineJoin = 'round'; c.lineCap = 'round';
  c.fillStyle = '#9a8f74'; c.beginPath(); c.ellipse(0, 0, 22, 8, 0, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#a9c79a'; c.beginPath(); c.moveTo(-4, 0); c.lineTo(-4, -30); c.bezierCurveTo(-42, -80, -32, -190, 0, -240); c.bezierCurveTo(32, -190, 42, -80, 4, -30); c.lineTo(4, 0); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = '#6f9466';
  for (let i = 0; i < 10; i++) { const yy = -52 - i * 18, ww = 24 * Math.sin(Math.PI * (i + 1) / 11) + 4; c.beginPath(); c.moveTo(-ww, yy + 8); c.lineTo(0, yy - 4); c.lineTo(ww, yy + 8); c.stroke(); }
  c.beginPath(); c.moveTo(0, -30); c.lineTo(0, -232); c.stroke();
  c.restore();
}
function stromatolite(c, x, y, s) {
  prep(c, x, y, s);
  c.fillStyle = '#8f8a63'; c.beginPath(); c.moveTo(-70, 0); c.bezierCurveTo(-70, -72, 70, -72, 70, 0); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = '#6d6a4a'; for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(-70 + k * 13, 0); c.bezierCurveTo(-70 + k * 13, -72 + k * 17, 70 - k * 13, -72 + k * 17, 70 - k * 13, 0); c.stroke(); }
  c.fillStyle = '#5f9a5a'; c.beginPath(); c.moveTo(-62, -20); c.bezierCurveTo(-58, -60, 58, -60, 62, -20); c.bezierCurveTo(42, -46, -42, -46, -62, -20); c.fill();
  c.restore();
}
function jelly(c, x, y, s, lt = 0, seed = 0) {
  prep(c, x, y, s);
  const p = Math.sin(lt * 2 + seed);
  c.strokeStyle = 'rgba(235,240,255,0.75)';
  for (let i = 0; i < 5; i++) { const tx = -24 + i * 12; c.beginPath(); c.moveTo(tx, 0); c.bezierCurveTo(tx + Math.sin(lt * 2 + i) * 8, 30, tx - Math.sin(lt * 2 + i) * 8, 60, tx + Math.sin(lt * 2.5 + i) * 6, 92); c.stroke(); }
  c.strokeStyle = OUT; c.fillStyle = 'rgba(225,205,255,0.7)';
  c.beginPath(); c.moveTo(-40 - p * 4, 0); c.bezierCurveTo(-40 - p * 4, -56, 40 + p * 4, -56, 40 + p * 4, 0); c.quadraticCurveTo(0, 10, -40 - p * 4, 0); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(-14, -26, 8, 12, -0.4, 0, 7); c.fill();
  c.restore();
}
function fishIcon(c, x, y, s, col = '#5fb6e8') {
  prep(c, x, y, s);
  c.fillStyle = shade(col, -0.15); c.beginPath(); c.moveTo(-45, 0); c.lineTo(-80, -30); c.lineTo(-74, 0); c.lineTo(-80, 30); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = col; c.beginPath(); c.ellipse(0, 0, 58, 30, 0, 0, 7); c.fill(); c.stroke();
  c.fillStyle = shade(col, -0.15); c.beginPath(); c.moveTo(-8, -28); c.quadraticCurveTo(6, -52, 22, -26); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(32, -6, 9, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#222'; c.beginPath(); c.arc(34, -6, 4, 0, 7); c.fill();
  c.restore();
}
function humanIcon(c, x, y, s, col = '#f2b880') {
  prep(c, x, y, s);
  c.fillStyle = '#5b7bd6';
  c.beginPath(); c.roundRect(-34, -10, 68, 78, 26); c.fill(); c.stroke();
  c.fillStyle = col; c.beginPath(); c.arc(0, -42, 30, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#222'; c.beginPath(); c.arc(-10, -44, 3.5, 0, 7); c.arc(10, -44, 3.5, 0, 7); c.fill();
  c.lineWidth *= 0.8; c.beginPath(); c.arc(0, -36, 10, 0.3, Math.PI - 0.3); c.stroke();
  c.restore();
}

// ===== UI helpers =====
function label(c, txt, x, y, o = {}) {
  const k = o.k ?? 1; if (k <= 0.001) return;
  const size = o.size || 38;
  c.save(); c.font = `600 ${size}px Fredoka`;
  const w = c.measureText(txt).width + size * 1.1, h = size * 1.6;
  if (o.to) {
    c.globalAlpha = clamp(k); c.strokeStyle = o.line || '#fff8e6'; c.lineWidth = 4; c.setLineDash([10, 8]);
    c.beginPath(); c.moveTo(x, y); c.lineTo(o.to[0], o.to[1]); c.stroke(); c.setLineDash([]);
    c.fillStyle = o.line || '#fff8e6'; c.beginPath(); c.arc(o.to[0], o.to[1], 8, 0, 7); c.fill(); c.strokeStyle = OUT; c.lineWidth = 3; c.stroke();
    c.globalAlpha = 1;
  }
  c.translate(x, y); c.scale(k, k);
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.roundRect(-w / 2 + 4, -h / 2 + 6, w, h, h / 2); c.fill();
  c.fillStyle = o.bg || '#fff8e6'; c.strokeStyle = OUT; c.lineWidth = 4; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, h / 2); c.fill(); c.stroke();
  c.fillStyle = o.fg || OUT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 0, size * 0.06);
  c.restore();
}
function bigText(c, txt, x, y, size, o = {}) {
  const k = o.k ?? 1; if (k <= 0.001) return;
  c.save(); c.translate(x, y); c.scale(k, k); c.rotate(o.rot || 0);
  c.font = `700 ${size}px Fredoka`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillText(txt, size * 0.04, size * 0.09);
  c.strokeStyle = o.stroke || OUT; c.lineWidth = size * 0.16; c.strokeText(txt, 0, 0);
  if (o.grad) { const g = c.createLinearGradient(0, -size / 2, 0, size / 2); g.addColorStop(0, o.grad[0]); g.addColorStop(1, o.grad[1]); c.fillStyle = g; } else c.fillStyle = o.fill || '#fff';
  c.fillText(txt, 0, 0);
  c.restore();
}
function lens(c, cx, cy, r, k, inside, o = {}) {
  if (k <= 0.001) return;
  c.save(); c.translate(cx, cy); c.scale(k, k);
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.arc(8, 12, r + 16, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(0, 0, r, 0, 7); c.clip(); c.translate(-cx, -cy); inside(c); c.restore();
  c.strokeStyle = OUT; c.lineWidth = 26; c.beginPath(); c.arc(0, 0, r + 9, 0, 7); c.stroke();
  c.strokeStyle = o.ring || '#ffd166'; c.lineWidth = 16; c.beginPath(); c.arc(0, 0, r + 9, 0, 7); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 14; c.beginPath(); c.arc(0, 0, r - 26, -2.5, -1.6); c.stroke();
  c.restore();
}
function starBurst(c, x, y, r, n, col, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = col; c.strokeStyle = OUT; c.lineWidth = 5; c.lineJoin = 'round';
  c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2, rr = i % 2 ? r * 0.55 : r; i ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  c.closePath(); c.fill(); c.stroke(); c.restore();
}
function arrow(c, x1, y1, x2, y2, col = '#fff8e6', w = 10) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  c.save(); c.lineCap = 'round'; c.strokeStyle = OUT; c.lineWidth = w + 8; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2 - Math.cos(a) * 20, y2 - Math.sin(a) * 20); c.stroke();
  c.strokeStyle = col; c.lineWidth = w; c.stroke();
  c.translate(x2, y2); c.rotate(a); c.fillStyle = col; c.strokeStyle = OUT; c.lineWidth = 5; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(6, 0); c.lineTo(-30, -22); c.lineTo(-30, 22); c.closePath(); c.fill(); c.stroke();
  c.restore();
}

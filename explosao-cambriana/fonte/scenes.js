// ===== Reef community =====
const REEF = [
  { id: 'b1', L: 0, type: 'sponge', x: 120, s: 0.55, col: '#e8a33d', d: 0.3 },
  { id: 'b2', L: 0, type: 'algae', x: 300, s: 0.7, col: '#4caf7a', d: 0.1 },
  { id: 'b3', L: 0, type: 'sponge', x: 520, s: 0.45, col: '#d9667a', d: 0.6 },
  { id: 'b4', L: 0, type: 'brach', x: 700, s: 0.5, col: '#c9b28a', d: 0.8 },
  { id: 'b5', L: 0, type: 'algae', x: 880, s: 0.8, col: '#3e9e8f', d: 0.2 },
  { id: 'b6', L: 0, type: 'sponge', x: 1100, s: 0.6, col: '#f0c24b', d: 0.5 },
  { id: 'b7', L: 0, type: 'wiwax', x: 1320, s: 0.45, d: 0.9 },
  { id: 'b8', L: 0, type: 'algae', x: 1500, s: 0.7, col: '#c0584e', d: 0.4 },
  { id: 'b9', L: 0, type: 'sponge', x: 1700, s: 0.5, col: '#9b6fd0', d: 0.7 },
  { id: 'b10', L: 0, type: 'hallu', x: 1900, s: 0.45, d: 1.0 },
  { id: 'b11', L: 0, type: 'algae', x: 2100, s: 0.75, col: '#4caf7a', d: 0.3 },
  { id: 'b12', L: 0, type: 'sponge', x: 2350, s: 0.55, col: '#e8a33d', d: 0.6 },
  { id: 'b13', L: 0, type: 'brach', x: 2600, s: 0.5, col: '#c9b28a', d: 0.5 },
  { id: 'm1', L: 1, type: 'marrella', x: 500, y: 540, s: 0.5, d: 1.2, dir: 1, v: 30 },
  { id: 'm2', L: 1, type: 'marrella', x: 1700, y: 430, s: 0.4, d: 1.6, dir: -1, v: 26 },
  { id: 'm3', L: 1, type: 'pikaia', x: 1150, y: 360, s: 0.55, d: 1.9, dir: 1, v: 40 },
  { id: 'm4', L: 1, type: 'opab', x: 2150, y: 560, s: 0.55, d: 2.1, dir: -1, v: 22 },
  { id: 'f1', L: 2, type: 'sponge', x: 80, s: 1.0, col: '#f08a3c', d: 0.2 },
  { id: 'f2', L: 2, type: 'trilo', x: 330, s: 0.55, d: 0.5, dir: 1, v: 14 },
  { id: 'f3', L: 2, type: 'brach', x: 560, s: 0.8, col: '#d8c08f', d: 0.9 },
  { id: 'f4', L: 2, type: 'algae', x: 760, s: 1.1, col: '#3fae6a', d: 0.1 },
  { id: 'f5', L: 2, type: 'hallu', x: 930, s: 0.8, d: 1.1, dir: 1, v: 6 },
  { id: 'f6', L: 2, type: 'trilo', x: 1150, s: 0.65, d: 0.7, col: '#c9763f', dir: 1, v: 12 },
  { id: 'f7', L: 2, type: 'sponge', x: 1390, s: 0.85, col: '#e05f7a', d: 0.4 },
  { id: 'f8', L: 2, type: 'wiwax', x: 1600, s: 0.8, d: 1.3 },
  { id: 'f9', L: 2, type: 'algae', x: 1820, s: 1.0, col: '#c0584e', d: 0.3 },
  { id: 'f10', L: 2, type: 'trilo', x: 2000, s: 0.5, d: 1.5, col: '#b8864a', dir: -1, v: 10 },
  { id: 'f11', L: 2, type: 'brach', x: 2200, s: 0.75, col: '#cdb48a', d: 1.0 },
  { id: 'f12', L: 2, type: 'sponge', x: 2450, s: 0.95, col: '#f0c24b', d: 0.6 },
  { id: 'f13', L: 2, type: 'algae', x: 2650, s: 1.0, col: '#3fae6a', d: 0.4 },
];
const REEF_BY = Object.fromEntries(REEF.map(e => [e.id, e]));
function entryPos(e, lt, camX) {
  const mv = (e.v || 0) * (e.dir || 1) * lt;
  if (e.L === 0) { const sx = e.x - camX * 0.5; return [sx, hillY(sx, 825, 0.5, camX, 50, 7) + 12]; }
  if (e.L === 1) { const sx = e.x - camX * 0.75 + mv; return [sx, e.y + Math.sin(lt * 1.3 + e.x) * 14]; }
  const sx = e.x - camX + mv; return [sx, floorY(sx, camX) + 6];
}
function flip(c, x, y, dir, fn) { c.save(); c.translate(x, y); c.scale(dir, 1); fn(); c.restore(); }
function drawE(c, e, x, y, k, lt) {
  const s = e.s * k * (e.L === 2 ? 1.2 : e.L === 0 ? 1.1 : 1), seed = hash(e.x) * 10, dir = e.dir || 1;
  switch (e.type) {
    case 'sponge': sponge(c, x, y, s, e.col, lt, seed); break;
    case 'algae': algae(c, x, y, s, e.col, lt, seed); break;
    case 'brach': brachiopod(c, x, y, s, e.col, lt, seed); break;
    case 'wiwax': wiwaxia(c, x, y, s, lt); break;
    case 'hallu': hallucigenia(c, x, y, s, lt + seed, dir); break;
    case 'trilo': trilobite(c, x, y - 30 * s, s, dir * Math.PI / 2, { persp: 0.55, t: lt + seed, col: e.col }); break;
    case 'marrella': marrella(c, x, y, s, dir * Math.PI / 2, lt + seed, 0.6); break;
    case 'pikaia': pikaia(c, x, y, s, lt + seed, dir); break;
    case 'opab': flip(c, x, y, dir, () => opabinia(c, 0, 0, s, 0, lt + seed)); break;
  }
}
function reef(c, lt, camX, o = {}) {
  const K = (e) => (o.appear ? o.appear(e) : 1);
  const skip = o.skip || [];
  const layer = (L) => {
    for (const e of REEF) {
      if (e.L !== L || skip.includes(e.type) || skip.includes(e.id)) continue;
      const [sx, sy] = entryPos(e, lt, camX); if (sx < -300 || sx > W + 300) continue;
      const k = K(e); if (k <= 0.01) continue; drawE(c, e, sx, sy, k, lt);
    }
  };
  layer(0);
  if (o.back) o.back();
  fog(c, 0.16);
  if (o.mid !== false) layer(1);
  if (o.midExtra) o.midExtra();
  seafloor(c, camX, o.mood ?? 1);
  if (o.front !== false) layer(2);
}

// ===== Earth =====
const LANDS = [[-40, 150, 150, 1.2], [130, 50, 60, 2.5], [-170, -40, 55, 4.1], [20, -170, 45, 5.7], [220, -100, 40, 0.7], [-130, 240, 90, 3.3]];
function blobPath(c, cx, cy, r, seed) {
  c.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = i / 48 * Math.PI * 2;
    const rr = r * (1 + 0.22 * Math.sin(3 * a + seed) + 0.12 * Math.sin(5 * a + seed * 2.3) + 0.07 * Math.sin(9 * a + seed * 1.7));
    const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.85; i ? c.lineTo(px, py) : c.moveTo(px, py);
  }
  c.closePath();
}
function earth(c, x, y, R, rot) {
  c.save(); c.translate(x, y);
  const gl = c.createRadialGradient(0, 0, R * 0.92, 0, 0, R * 1.25); gl.addColorStop(0, 'rgba(120,200,255,0.5)'); gl.addColorStop(1, 'rgba(120,200,255,0)');
  c.fillStyle = gl; c.beginPath(); c.arc(0, 0, R * 1.25, 0, 7); c.fill();
  const g = c.createRadialGradient(-R * 0.35, -R * 0.35, R * 0.1, 0, 0, R); g.addColorStop(0, '#62c8f4'); g.addColorStop(1, '#1a5aa8');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(0, 0, R, 0, 7); c.clip(); c.scale(R / 300, R / 300);
  for (const [lx, ly, lr, sd] of LANDS) {
    const xx = ((lx + rot + 400) % 800 + 800) % 800 - 400;
    c.fillStyle = '#c98b5a'; blobPath(c, xx, ly, lr, sd); c.fill(); c.strokeStyle = OUT; c.lineWidth = 4; c.stroke();
    c.fillStyle = '#a8683f'; blobPath(c, xx + lr * 0.15, ly + lr * 0.1, lr * 0.45, sd + 1); c.fill();
  }
  c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineCap = 'round'; c.lineWidth = 14;
  for (let i = 0; i < 6; i++) { const cx = ((i * 150 + rot * 1.4 + 400) % 800 + 800) % 800 - 400, cy = -220 + i * 85; c.beginPath(); c.moveTo(cx - 60, cy); c.quadraticCurveTo(cx, cy - 25, cx + 70, cy + 5); c.stroke(); }
  const sh = c.createLinearGradient(-300, -300, 300, 300); sh.addColorStop(0.45, 'rgba(0,0,30,0)'); sh.addColorStop(1, 'rgba(0,0,30,0.55)');
  c.fillStyle = sh; c.fillRect(-300, -300, 600, 600);
  c.restore();
  c.strokeStyle = OUT; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, R, 0, 7); c.stroke();
  c.restore();
}

// ===== Scenes =====
function sIntro(c, lt, D, t) {
  const g = c.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, H); g.addColorStop(0, '#16224d'); g.addColorStop(1, '#04060f');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 170; i++) {
    const x = hash(i + 500) * W, y = hash(i + 900) * H, tw = 0.5 + 0.5 * Math.sin(lt * 3 + i);
    c.fillStyle = `rgba(255,255,255,${0.25 + 0.6 * tw * hash(i + 77)})`; c.beginPath(); c.arc(x, y, 0.8 + hash(i + 33) * 1.8, 0, 7); c.fill();
  }
  const zp = ss(3.5, 5.2, lt), z = 1 + Math.pow(zp, 2.4) * 16;
  const fx = 40, fy = -70;
  const Fx = lerp(960 + fx, 960, zp), Fy = lerp(610 + fy, 540, zp);
  const kE = eo(ss(0, 0.8, lt));
  earth(c, Fx - fx * z, Fy - fy * z, 300 * z * (0.85 + 0.15 * kE), lt * 10);
  // warp streaks during zoom
  const ws = ss(3.5, 4.1, lt) * (1 - ss(4.6, 5.0, lt));
  if (ws > 0) {
    c.save(); c.globalAlpha = ws * 0.7; c.strokeStyle = '#ffffff'; c.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const a = hash(i + 300) * Math.PI * 2, r0 = 200 + ((hash(i + 301) * 900 + lt * 2200) % 900), len = 80 + hash(i + 302) * 160;
      c.lineWidth = 2 + hash(i + 303) * 4; c.beginPath(); c.moveTo(960 + Math.cos(a) * r0, 540 + Math.sin(a) * r0); c.lineTo(960 + Math.cos(a) * (r0 + len), 540 + Math.sin(a) * (r0 + len)); c.stroke();
    }
    c.restore();
  }
  // counter
  const kc = (1 - ss(3.2, 3.7, lt)) * pop(lt, 0.4, 0.6);
  if (kc > 0.01) {
    const n = Math.round(540 * eio(ss(0.6, 3.0, lt)));
    bigText(c, String(n), 960, 135, 130, { k: kc, grad: ['#fff6c2', '#ffb347'] });
    label(c, 'milhões de anos atrás', 960, 245, { k: kc, size: 40 });
  }
  const ao = ss(4.3, 5.1, lt);
  if (ao > 0) { c.save(); c.globalAlpha = ao; ocean(c, t, { camX: 0 }); seafloor(c, 0); c.restore(); }
  bigText(c, 'A EXPLOSÃO', 960, 360, 140, { k: pop(lt, 5.25, 0.6), grad: ['#fff6c2', '#ffb347'], rot: -0.03 });
  bigText(c, 'CAMBRIANA', 960, 520, 165, { k: pop(lt, 5.45, 0.6), grad: ['#ffe17a', '#ff7b54'], rot: 0.02 });
  label(c, '~540 milhões de anos atrás', 960, 670, { k: pop(lt, 5.9), size: 44, bg: '#ffe08a' });
}

function microbes(c, cx, cy, lt) {
  const g = c.createRadialGradient(cx, cy, 20, cx, cy, 240); g.addColorStop(0, '#e6f7d2'); g.addColorStop(1, '#a9d79a');
  c.fillStyle = g; c.fillRect(cx - 260, cy - 260, 520, 520);
  c.strokeStyle = OUT; c.lineWidth = 3.5; c.lineJoin = 'round';
  for (let i = 0; i < 26; i++) {
    const px = cx + (hash(i + 600) - 0.5) * 420 + Math.sin(lt * 1.3 + i) * 10, py = cy + (hash(i + 601) - 0.5) * 420 + Math.cos(lt * 1.1 + i * 2) * 10;
    const ty = i % 3, col = ['#5fae6b', '#3f9f9a', '#8cc152'][ty];
    c.save(); c.translate(px, py); c.rotate(hash(i + 602) * 6 + lt * 0.3 * (hash(i) - 0.5));
    c.fillStyle = col;
    if (ty === 0) { c.beginPath(); c.roundRect(-26, -10, 52, 20, 10); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.roundRect(-18, -6, 20, 5, 2.5); c.fill(); }
    else if (ty === 1) { for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(-36 + k * 18, Math.sin(k + lt * 2) * 4, 9, 0, 7); c.fill(); c.stroke(); } }
    else { c.beginPath(); c.arc(0, 0, 13, 0, 7); c.fill(); c.stroke(); c.fillStyle = shade('#8cc152', -0.3); c.beginPath(); c.arc(3, 2, 4, 0, 7); c.fill(); }
    c.restore();
  }
}
function sBefore(c, lt, D, t) {
  const camX = 200 + lt * 22;
  ocean(c, t, { mood: 0.12, camX });
  for (const [wx, s] of [[300, 0.5], [900, 0.6], [1500, 0.45], [2100, 0.55]]) { const sx = wx - camX * 0.5; stromatolite(c, sx, hillY(sx, 825, 0.5, camX, 50, 7) + 16, s); }
  fog(c, 0.14);
  for (let i = 0; i < 3; i++) { const jx = ((300 + i * 700 - camX * 0.75 + lt * 16) % 2200 + 2200) % 2200 - 150, jy = 300 + i * 80 + Math.sin(lt * 0.9 + i) * 25; jelly(c, jx, jy, 0.75 + i * 0.12, lt, i); }
  seafloor(c, camX, 0.12);
  const items = [['str', 380, 0.9], ['cha', 640, 1.0], ['dick', 880, 1.0], ['cha', 1120, 0.85], ['str', 1400, 0.7], ['dick', 1640, 0.85], ['cha', 1880, 1.1], ['dick', 2160, 0.9], ['str', 2420, 0.8]];
  let chaPos = null, dickPos = null;
  for (const [ty, wx, s] of items) {
    const crawl = ty === 'dick' ? lt * 4 : 0; const sx = wx - camX + crawl; if (sx < -250 || sx > W + 250) continue;
    const fy = floorY(sx, camX) + 8;
    if (ty === 'str') stromatolite(c, sx, fy + 6, s);
    else if (ty === 'cha') { charnia(c, sx, fy, s, lt, wx); if (wx === 1120) chaPos = [sx, fy - 150 * s]; }
    else { dickinsonia(c, sx, fy + 10, s); if (wx === 1640) dickPos = [sx, fy + 8]; }
  }
  label(c, 'Antes do Cambriano', 250, 90, { k: pop(lt, 0.3), size: 40, bg: '#ffe08a' });
  const km = win(lt, 0.6, 5.5);
  lens(c, 1400, 390, 215, km, (cc) => microbes(cc, 1400, 390, lt));
  label(c, 'micróbios', 1400, 665, { k: win(lt, 1.6, 5.5), size: 40 });
  if (chaPos) label(c, 'Charnia', chaPos[0] - 10, chaPos[1] - 170, { k: win(lt, 6.2, 11), to: chaPos, size: 36 });
  if (dickPos) label(c, 'Dickinsonia', dickPos[0] + 40, dickPos[1] - 150, { k: win(lt, 6.9, 11), to: dickPos, size: 36 });
}

function eyeIcon(c, x, y, s, lt, blinkT) {
  c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = OUT; c.lineWidth = 5; c.lineJoin = 'round';
  const b = blinkT;
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-50, 0); c.quadraticCurveTo(0, -42 * b, 50, 0); c.quadraticCurveTo(0, 42 * b, -50, 0); c.closePath(); c.fill(); c.stroke();
  if (b > 0.2) { c.save(); c.clip(); c.fillStyle = '#3a8fd6'; c.beginPath(); c.arc(0, 0, 19, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#111'; c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(-6, -6, 4, 0, 7); c.fill(); c.restore(); }
  c.restore();
}
function timelinePanel(c, lt, k) {
  c.save(); c.translate(960, 330); c.scale(k, k);
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.roundRect(-790, -184, 1580, 380, 40); c.fill();
  c.fillStyle = '#fff8e6'; c.strokeStyle = OUT; c.lineWidth = 6; c.beginPath(); c.roundRect(-800, -195, 1600, 380, 40); c.fill(); c.stroke();
  c.font = '600 44px Fredoka'; c.fillStyle = OUT; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('História da Terra: 4,6 bilhões de anos', 0, -140);
  const X = (ma) => 700 - ma / 4600 * 1400;
  const eons = [[4600, 4000, '#8e6cc9'], [4000, 2500, '#6577c7'], [2500, 539, '#3aa99b'], [539, 0, '#ffb74d']];
  c.save(); c.beginPath(); c.roundRect(-700, -82, 1400, 48, 24); c.clip();
  for (const [a, b, col] of eons) { c.fillStyle = col; c.fillRect(X(a), -82, X(b) - X(a) + 1, 48); }
  c.restore();
  c.lineWidth = 5; c.beginPath(); c.roundRect(-700, -82, 1400, 48, 24); c.stroke();
  c.font = '500 30px Fredoka'; c.fillStyle = OUT;
  c.textAlign = 'left'; c.fillText('Formação da Terra', -700, -5); c.textAlign = 'right'; c.fillText('Hoje', 700, -5);
  // highlight the Cambrian sliver
  const hx = X(530), hk = ss(1.2, 1.6, lt);
  if (hk > 0) {
    const pulse = 1 + 0.25 * Math.sin(lt * 8);
    c.strokeStyle = '#ff4f6d'; c.lineWidth = 6; c.globalAlpha = hk;
    c.beginPath(); c.arc(hx, -58, 34 * pulse, 0, 7); c.stroke();
    c.fillStyle = '#ff4f6d'; c.fillRect(hx - 3, -82, 6, 48);
    c.globalAlpha = 1;
  }
  const zk = ss(2.0, 2.6, lt);
  if (zk > 0) {
    c.globalAlpha = zk; c.strokeStyle = '#ff4f6d'; c.lineWidth = 4; c.setLineDash([10, 8]);
    c.beginPath(); c.moveTo(hx - 4, -24); c.lineTo(-240, 50); c.moveTo(hx + 4, -24); c.lineTo(560, 50); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#ffe3e8'; c.strokeStyle = OUT; c.lineWidth = 5; c.beginPath(); c.roundRect(-240, 50, 800, 110, 30); c.fill(); c.stroke();
    c.font = '600 40px Fredoka'; c.fillStyle = OUT; c.textAlign = 'center';
    c.fillText('~20 milhões de anos', 160, 82);
    c.font = '500 34px Fredoka'; c.fillStyle = '#c2304f'; c.fillText('= um piscar de olhos!', 160, 128);
    c.globalAlpha = 1;
    const ph = (lt * 1.4) % 1, b = ph > 0.85 ? Math.abs(Math.cos((ph - 0.85) / 0.15 * Math.PI)) : 1;
    eyeIcon(c, -470, 105, pop(lt, 2.8) * 1.1, lt, b);
  }
  c.restore();
}
function flash(c, f) {
  if (f < -0.1 || f > 1.4) return;
  const a = f < 0.08 ? clamp(f / 0.08) : Math.max(0, 1 - (f - 0.08) / 1.0);
  c.save();
  const g = c.createRadialGradient(960, 560, 0, 960, 560, 1200); g.addColorStop(0, `rgba(255,255,240,${a})`); g.addColorStop(0.5, `rgba(255,240,200,${a * 0.7})`); g.addColorStop(1, `rgba(255,220,150,${a * 0.2})`);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter'; c.globalAlpha = a * 0.22; c.fillStyle = '#fff3c4';
  for (let i = 0; i < 18; i++) { const an = i / 18 * Math.PI * 2 + f * 0.6; c.beginPath(); c.moveTo(960, 560); c.lineTo(960 + Math.cos(an - 0.05) * 1600, 560 + Math.sin(an - 0.05) * 1600); c.lineTo(960 + Math.cos(an + 0.05) * 1600, 560 + Math.sin(an + 0.05) * 1600); c.closePath(); c.fill(); }
  c.globalCompositeOperation = 'source-over';
  if (f > 0) { c.globalAlpha = Math.max(0, 1 - f / 1.2); c.strokeStyle = '#ffffff'; c.lineWidth = 36 * (1 - f / 1.4); c.beginPath(); c.arc(960, 560, f * 1500, 0, 7); c.stroke(); }
  c.restore();
}
function sBoom(c, lt, D, t) {
  const fl = 5.3, m = ss(fl, fl + 0.7, lt), camX = 300 + lt * 18;
  const shake = lt > fl && lt < fl + 0.6 ? (1 - (lt - fl) / 0.6) * 14 : 0;
  c.save(); c.translate(Math.sin(lt * 90) * shake, Math.cos(lt * 77) * shake);
  ocean(c, t, { mood: 0.12 + 0.88 * m, camX });
  reef(c, lt, camX, { mood: 0.12 + 0.88 * m, appear: (e) => pop(lt, fl + 0.1 + e.d * 1.5, 0.55) });
  c.restore();
  const kt = win(lt, 0.3, 4.7, 0.4); if (kt > 0) timelinePanel(c, lt, kt);
  flash(c, lt - fl);
  const lab = (id, txt, t0, dx, dy) => {
    const e = REEF_BY[id], [sx, sy] = entryPos(e, lt, camX);
    const top = e.L === 1 ? sy - 40 : sy - (e.type === 'trilo' ? 60 : e.type === 'sponge' ? 120 * e.s : 90 * e.s);
    label(c, txt, sx + dx, top + dy, { k: win(lt, t0, 11.6), to: [sx, top + 10], size: 36 });
  };
  lab('f6', 'artrópodes', 7.9, -40, -170);
  lab('f7', 'esponjas', 8.6, 60, -230);
  lab('f11', 'braquiópodes', 9.3, -30, -190);
  lab('m3', 'cordados', 10.0, 0, -150);
}

function compoundEye(c, cx, cy, r, lt) {
  c.fillStyle = '#3a2614'; c.fillRect(cx - r - 20, cy - r - 20, 2 * r + 40, 2 * r + 40);
  const hr = 26, dx = hr * Math.sqrt(3), dy = hr * 1.5;
  const wave = (lt - 4.0) * 230;
  for (let row = -12; row <= 12; row++) for (let col = -10; col <= 10; col++) {
    const x = cx + col * dx + (row % 2 ? dx / 2 : 0), y = cy + row * dy;
    const d = Math.hypot(x - cx, y - cy); if (d > r + hr) continue;
    const lit = ss(0, 120, wave - (x - (cx - r)));
    c.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; const px = x + Math.cos(a) * hr, py = y + Math.sin(a) * hr; k ? c.lineTo(px, py) : c.moveTo(px, py); } c.closePath();
    c.fillStyle = mix('#5a3a1f', '#7a4f26', hash(row * 31 + col)); c.fill(); c.strokeStyle = '#1e120a'; c.lineWidth = 3; c.stroke();
    const g = c.createRadialGradient(x - 6, y - 6, 2, x, y, hr * 0.8);
    g.addColorStop(0, mix('#d9c6a0', '#fffbe0', lit)); g.addColorStop(0.6, mix('#6b4a2a', '#ffd84a', lit)); g.addColorStop(1, mix('#2c1a0d', '#c98a1a', lit));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, hr * 0.78, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.arc(x - 7, y - 7, 4, 0, 7); c.fill();
  }
}
function sEyes(c, lt, D, t) {
  const camX = 900 + lt * 6;
  ocean(c, t, { camX });
  reef(c, lt, camX, { front: false, mid: false });
  for (const [wx, ty, s, col] of [[150, 'sponge', 1.0, '#f08a3c'], [1780, 'algae', 1.1, '#3fae6a'], [1900, 'sponge', 0.9, '#e05f7a'], [60, 'algae', 1.0, '#c0584e']]) {
    const fy = floorY(wx, camX) + 6; ty === 'sponge' ? sponge(c, wx, fy, s, col, lt, wx) : algae(c, wx, fy, s, col, lt, wx);
  }
  const mv = ss(7.6, 8.6, lt);
  const tx = lerp(700, 470, mv), ty = lerp(650, 760, mv), ts = lerp(2.3, 1.4, mv);
  const glow = ss(0.9, 2.2, lt) * (0.75 + 0.25 * Math.sin(lt * 4));
  trilobite(c, tx, ty, ts, 0, { t: lt * 0.5, glow, persp: 0.8 });
  const kl = win(lt, 3.3, 7.5);
  if (kl > 0) {
    const ex = tx + 37 * ts, ey = ty - 68 * ts * 0.8;
    c.save(); c.globalAlpha = clamp(kl); c.strokeStyle = '#fff8e6'; c.lineWidth = 5; c.setLineDash([12, 10]);
    c.beginPath(); c.moveTo(ex, ey); c.lineTo(1360 - 200, 430 - 150); c.moveTo(ex, ey); c.lineTo(1360 - 160, 430 + 190); c.stroke(); c.setLineDash([]); c.restore();
    c.save(); c.globalAlpha = clamp(kl); c.strokeStyle = '#ffd166'; c.lineWidth = 6; c.beginPath(); c.arc(ex, ey, 24, 0, 7); c.stroke(); c.restore();
  }
  lens(c, 1360, 430, 250, kl, (cc) => compoundEye(cc, 1360, 430, 250, lt));
  label(c, 'olho composto', 1360, 760, { k: win(lt, 3.9, 7.5), size: 40 });
  label(c, 'lentes de calcita (um mineral)', 1360, 105, { k: win(lt, 5.4, 7.5), size: 38, bg: '#ffe08a' });
  label(c, 'Uma grande novidade: olhos!', 560, 110, { k: win(lt, 0.6, 7.4), size: 40, bg: '#ffe08a' });
  if (lt > 7.9) {
    const ox = lerp(2250, 1250, eo(ss(8.0, 10.4, lt))) - (lt > 10.4 ? (lt - 10.4) * 20 : 0), oy = 420 + Math.sin(lt * 1.5) * 16;
    flip(c, ox, oy, -1, () => opabinia(c, 0, 0, 1.55, 0.05 * Math.sin(lt), lt));
    label(c, 'Opabinia: 5 olhos!', ox - 20, 175, { k: pop(lt, 9.3), size: 40 });
  }
}

function sPredator(c, lt, D, t) {
  const camX = 1300 + lt * 10;
  ocean(c, t, { camX });
  const ax = lerp(-520, 760, eo(ss(0.8, 4.3, lt))), ay = 430 + Math.sin(lt * 1.4) * 14;
  reef(c, lt, camX, { skip: ['trilo'], mid: false });
  // shadow
  c.fillStyle = 'rgba(10,30,50,0.25)'; c.beginPath(); c.ellipse(ax, floorY(ax, camX) + 30, 260, 26, 0, 0, 7); c.fill();
  // fleeing trilobites
  const run = Math.max(0, lt - 2.0);
  for (let i = 0; i < 3; i++) {
    const bx = 900 + i * 300 + lt * 12 + run * run * 55 * (0.8 + i * 0.15); if (bx > W + 200) continue;
    const fy = floorY(bx, camX) + 6;
    trilobite(c, bx, fy - 25, 0.6, Math.PI / 2, { persp: 0.55, t: lt * (run > 0 ? 3 : 1) + i, col: ['#d68b4c', '#c9763f', '#b8864a'][i] });
    const kx = win(lt, 1.9 + i * 0.12, 3.6, 0.3);
    if (kx > 0) bigText(c, '!', bx, fy - 120, 70, { k: kx, fill: '#ffde59' });
    if (run > 0.2) { c.save(); c.globalAlpha = clamp(run - 0.2); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 5; c.lineCap = 'round'; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(bx - 90 - k * 10, fy - 40 + k * 16); c.lineTo(bx - 150 - k * 10, fy - 40 + k * 16); c.stroke(); } c.restore(); }
  }
  vignette(c, 0.45 * ss(1.0, 3.0, lt), '110,0,20');
  const grab = win(lt, 6.4, 8.0, 0.5);
  anomalocaris(c, ax, ay, 1.3, Math.sin(lt * 1.2) * 0.04, lt, { curl: 0.38 + 0.12 * Math.sin(lt * 2) + grab * 0.3 * (0.5 + 0.5 * Math.sin(lt * 9)) });
  label(c, 'Anomalocaris', ax - 60, 165, { k: pop(lt, 4.6), size: 46, bg: '#ffd0c8' });
  label(c, 'garras espinhosas', ax + 360, 720, { k: win(lt, 6.4, 11), to: [ax + 380, ay + 40], size: 38 });
  const ko = pop(lt, 8.3, 0.55);
  lens(c, 1540, 390, 185, ko, (cc) => { cc.fillStyle = '#5a1f2a'; cc.fillRect(1300, 150, 480, 480); oralCone(cc, 1540, 390, 150, lt); }, { ring: '#ff9e8a' });
  label(c, 'boca redonda com placas', 1540, 640, { k: pop(lt, 8.7), size: 38 });
}

function shieldIcon(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = OUT; c.lineWidth = 8; c.lineJoin = 'round';
  c.fillStyle = '#4fa3e0'; c.beginPath(); c.moveTo(0, -110); c.quadraticCurveTo(60, -80, 95, -85); c.quadraticCurveTo(100, 40, 0, 115); c.quadraticCurveTo(-100, 40, -95, -85); c.quadraticCurveTo(-60, -80, 0, -110); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#ffd166'; c.beginPath(); c.moveTo(0, -70); c.quadraticCurveTo(35, -52, 58, -55); c.quadraticCurveTo(60, 25, 0, 72); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(-45, -40, 14, 34, 0.3, 0, 7); c.fill();
  c.restore();
}
function badge(c, x, y, r, k, ring, inner) {
  if (k <= 0.01) return;
  c.save(); c.translate(x, y); c.scale(k, k);
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.arc(8, 12, r + 12, 0, 7); c.fill();
  c.fillStyle = '#e9f6ff'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(0, 0, r, 0, 7); c.clip(); c.translate(-x, -y); inner(); c.restore();
  c.strokeStyle = OUT; c.lineWidth = 22; c.beginPath(); c.arc(0, 0, r + 6, 0, 7); c.stroke();
  c.strokeStyle = ring; c.lineWidth = 12; c.beginPath(); c.arc(0, 0, r + 6, 0, 7); c.stroke();
  c.restore();
}
function sArmor(c, lt, D, t) {
  const camX = 2000 + lt * 8;
  ocean(c, t, { camX });
  reef(c, lt, camX, { skip: ['trilo', 'f8', 'f7'], mid: false });
  const dark = 0.45 * (1 - ss(4.9, 5.5, lt));
  if (dark > 0) { c.fillStyle = `rgba(5,22,40,${dark})`; c.fillRect(0, 0, W, H); }
  // part A: defenses
  const sm = ss(2.1, 2.7, lt), ksh = win(lt, 0.45, 4.9);
  shieldIcon(c, lerp(960, 690, sm), lerp(450, 150, sm), lerp(1.6, 0.55, sm) * ksh);
  bigText(c, 'DEFESAS!', lerp(960, 960, sm) + 40 * sm, lerp(660, 150, sm), lerp(90, 72, sm), { k: win(lt, 0.8, 4.9), grad: ['#ffffff', '#bfe6ff'] });
  const B = [
    [390, 'cascos', 2.7, '#ffb74d', () => trilobite(c, 390, 545, 0.82, 0, { t: lt })],
    [770, 'conchas', 3.25, '#f48fb1', () => brachiopod(c, 770, 615, 1.2, '#e8cfa0', lt)],
    [1150, 'carapaças', 3.8, '#b39ddb', () => wiwaxia(c, 1150, 585, 1.05, lt)],
    [1530, 'espinhos', 4.4, '#ffd54f', () => hallucigenia(c, 1530, 585, 1.1, lt)],
  ];
  for (const [bx, txt, t0, ring, fn] of B) {
    const k = win(lt, t0, 4.95, 0.4);
    badge(c, bx, 510, 150, k, ring, fn);
    label(c, txt, bx, 725, { k, size: 42 });
  }
  // part B: enrolment
  if (lt > 4.9) {
    const p = ss(6.0, 6.7, lt), hit = 7.25;
    const slide = 60 * eo(ss(hit, hit + 0.6, lt));
    const bx = 900 + Math.min(lt - 4.9, 1.1) * 30 - slide, fy = floorY(bx, camX) + 6;
    const kin = pop(lt, 4.95, 0.5);
    if (p < 0.5) {
      const q = p / 0.5;
      trilobite(c, bx, fy - 48, 1.35 * (1 - 0.55 * q) * kin, Math.PI / 2 + q * 1.2, { persp: 0.55, t: lt * (q > 0 ? 0 : 1) });
      if (lt > 5.5 && lt < 6.1) bigText(c, '!', bx, fy - 190, 80, { k: win(lt, 5.5, 5.95, 0.15), fill: '#ffde59' });
    } else {
      const q = (p - 0.5) / 0.5, wob = lt > hit ? Math.sin((lt - hit) * 18) * Math.exp(-(lt - hit) * 3) * 0.5 : 0;
      trilobiteBall(c, bx, fy - 90, 1.15 * eob(q), q * 0.6 + wob - slide * 0.02);
    }
    if (p > 0.3 && p < 1) { c.save(); c.globalAlpha = 1 - p; c.fillStyle = '#ffffff'; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; c.beginPath(); c.arc(bx + Math.cos(a) * 130 * p, fy - 90 + Math.sin(a) * 90 * p, 14, 0, 7); c.fill(); } c.restore(); }
    let ax = 2450;
    if (lt > 5.3) ax = lerp(2450, 1660, eo(ss(5.3, 6.6, lt)));
    if (lt > 6.6) ax = lerp(1660, 1385, eio(ss(6.6, hit, lt)));
    if (lt > hit) ax = lerp(1385, 1660, eo(ss(hit, hit + 0.5, lt)));
    if (lt > 7.9) ax = lerp(1660, 2600, eio(ss(7.9, 9.3, lt)));
    anomalocaris(c, ax, 700, 1.1, Math.PI, lt, { curl: lt > 6.6 && lt < hit + 0.3 ? 0.3 : 0.6 + 0.15 * Math.sin(lt * 2) });
    const kt = win(lt, hit - 0.02, hit + 0.55, 0.25);
    if (kt > 0) { starBurst(c, bx + 150, fy - 230, 110 * kt, 10, '#ffe066', lt); bigText(c, 'TOC!', bx + 150, fy - 230, 62, { k: kt, fill: '#ff6b4a' }); }
    label(c, 'bolinha blindada', bx - 120, fy - 300, { k: pop(lt, 7.6), size: 42, bg: '#ffe08a' });
  }
}

function curvedArrow(c, x1, y1, cx, cy, x2, y2, prog, col) {
  if (prog <= 0) return;
  const P = (u) => [(1 - u) * (1 - u) * x1 + 2 * (1 - u) * u * cx + u * u * x2, (1 - u) * (1 - u) * y1 + 2 * (1 - u) * u * cy + u * u * y2];
  const n = 40, end = clamp(prog);
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [lw, cl] of [[30, OUT], [18, col]]) {
    c.strokeStyle = cl; c.lineWidth = lw; c.beginPath();
    for (let i = 0; i <= n; i++) { const u = (i / n) * end * 0.94; const [px, py] = P(u); i ? c.lineTo(px, py) : c.moveTo(px, py); }
    c.stroke();
  }
  const [hx, hy] = P(end), [qx, qy] = P(Math.max(0, end - 0.03)); const a = Math.atan2(hy - qy, hx - qx);
  c.translate(hx, hy); c.rotate(a); c.fillStyle = col; c.strokeStyle = OUT; c.lineWidth = 6;
  c.beginPath(); c.moveTo(14, 0); c.lineTo(-34, -30); c.lineTo(-34, 30); c.closePath(); c.fill(); c.stroke();
  c.restore();
}
function sRace(c, lt, D, t) {
  const sl = eo(ss(0, 0.6, lt));
  const gr = c.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#f06a5c'); gr.addColorStop(1, '#a52f45'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
  const off = (1 - sl) * 1300, gb = c.createLinearGradient(W, 0, 0, H); gb.addColorStop(0, '#5cc4ec'); gb.addColorStop(1, '#2a63b0');
  c.fillStyle = gb; c.beginPath(); c.moveTo(1080 + off, 0); c.lineTo(W + 10, 0); c.lineTo(W + 10, H); c.lineTo(840 + off, H); c.closePath(); c.fill();
  c.strokeStyle = OUT; c.lineWidth = 12; c.beginPath(); c.moveTo(1080 + off, 0); c.lineTo(840 + off, H); c.stroke();
  c.save(); c.globalAlpha = 0.12; c.fillStyle = '#fff';
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + lt * 0.2; c.beginPath(); c.moveTo(960, 520); c.lineTo(960 + Math.cos(a - 0.04) * 1500, 520 + Math.sin(a - 0.04) * 1500); c.lineTo(960 + Math.cos(a + 0.04) * 1500, 520 + Math.sin(a + 0.04) * 1500); c.closePath(); c.fill(); }
  c.restore();
  const grow = 1 + 0.16 * ss(1.4, 5.2, lt) + 0.03 * Math.sin(lt * 6);
  anomalocaris(c, 450, 520, 0.88 * grow * pop(lt, 0.25, 0.6), Math.sin(lt * 1.5) * 0.05, lt);
  trilobite(c, 1450, 560, 1.4 * grow * pop(lt, 0.45, 0.6), Math.sin(lt * 1.3) * 0.05, { t: lt });
  curvedArrow(c, 700, 330, 960, 170, 1230, 330, ss(1.3, 2.1, lt), '#ffd166');
  curvedArrow(c, 1230, 730, 960, 890, 700, 730, ss(2.1, 2.9, lt), '#ffd166');
  label(c, 'garras maiores', 960, 245, { k: pop(lt, 1.6), size: 38 });
  label(c, 'armaduras mais fortes', 960, 815, { k: pop(lt, 2.4), size: 38 });
  bigText(c, 'VS', 960, 530, 150, { k: pop(lt, 0.7, 0.5), grad: ['#fff6c2', '#ffb347'], rot: -0.08 });
  const kb = pop(lt, 3.7, 0.55);
  if (kb > 0.01) {
    bigText(c, 'EVOLUÇÃO ACELERADA', 900, 95, 76, { k: kb, grad: ['#ffffff', '#ffe08a'] });
    c.save(); c.translate(900 + 470 * kb, 95); c.scale(kb, kb); c.fillStyle = '#ffd166'; c.strokeStyle = OUT; c.lineWidth = 6; c.lineJoin = 'round';
    const sh = (lt * 3) % 1;
    for (let i = 0; i < 2; i++) { const xx = i * 46 + sh * 10; c.beginPath(); c.moveTo(xx - 20, -30); c.lineTo(xx + 26, 0); c.lineTo(xx - 20, 30); c.closePath(); c.fill(); c.stroke(); }
    c.restore();
  }
}

function iconO2(c, x, y, r, lt) {
  const g = c.createLinearGradient(0, y - r, 0, y + r); g.addColorStop(0, '#bff0ff'); g.addColorStop(1, '#3fa6d9'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  for (let i = 0; i < 9; i++) {
    const per = 3 + hash(i + 80) * 2, ph = ((lt + hash(i + 81) * per) % per) / per, bx = x + (hash(i + 82) - 0.5) * 230 + Math.sin(lt * 2 + i) * 10, by = y + r + 30 - ph * (2 * r + 60), br = 10 + hash(i + 83) * 16;
    c.strokeStyle = '#ffffff'; c.lineWidth = 4; c.beginPath(); c.arc(bx, by, br, 0, 7); c.stroke();
  }
  c.fillStyle = '#ffffff'; c.strokeStyle = OUT; c.lineWidth = 6; c.beginPath(); c.arc(x, y, 78 + Math.sin(lt * 3) * 4, 0, 7); c.fill(); c.stroke();
  c.fillStyle = OUT; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '700 74px Fredoka'; c.fillText('O', x - 10, y + 2); c.font = '700 40px Fredoka'; c.fillText('2', x + 30, y + 26);
}
function iconSea(c, x, y, r, lt) {
  const g = c.createLinearGradient(0, y - r, 0, y); g.addColorStop(0, '#ffcf6b'); g.addColorStop(1, '#ffeab0'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.save(); c.translate(x - 50, y - 70); c.rotate(lt * 0.6); c.fillStyle = '#ffb703'; c.strokeStyle = OUT; c.lineWidth = 5;
  for (let i = 0; i < 10; i++) { c.rotate(Math.PI / 5); c.beginPath(); c.moveTo(48, -8); c.lineTo(70, 0); c.lineTo(48, 8); c.closePath(); c.fill(); c.stroke(); }
  c.beginPath(); c.arc(0, 0, 40, 0, 7); c.fill(); c.stroke(); c.restore();
  c.fillStyle = '#35b6d8'; c.strokeStyle = OUT; c.lineWidth = 5; c.beginPath(); c.moveTo(x - r, y + 10);
  for (let xx = -r; xx <= r; xx += 10) c.lineTo(x + xx, y + 10 + Math.sin(xx * 0.06 + lt * 3) * 8);
  c.lineTo(x + r, y + r); c.lineTo(x - r, y + r); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#f2d69c'; c.beginPath(); c.moveTo(x - r, y + 100); c.quadraticCurveTo(x, y + 80, x + r, y + 105); c.lineTo(x + r, y + r); c.lineTo(x - r, y + r); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(x + 55, y - 95, 30, 120, 15); c.fill(); c.stroke();
  const lvl = 60 + Math.sin(lt * 2) * 8; c.fillStyle = '#ef476f'; c.beginPath(); c.roundRect(x + 63, y + 15 - lvl, 14, lvl, 7); c.fill();
  c.beginPath(); c.arc(x + 70, y + 35, 24, 0, 7); c.fill(); c.stroke();
}
function iconDNA(c, x, y, r, lt) {
  const g = c.createLinearGradient(0, y - r, 0, y + r); g.addColorStop(0, '#e6d4ff'); g.addColorStop(1, '#9b7be0'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  const N = 14, pts = [];
  for (let i = 0; i <= N; i++) { const yy = y - 130 + i * (260 / N), ph = i * 0.55 + lt * 2.2; pts.push([yy, Math.sin(ph) * 60, Math.cos(ph)]); }
  c.lineCap = 'round';
  for (const [yy, xo, z] of pts) { c.strokeStyle = OUT; c.lineWidth = 12; c.beginPath(); c.moveTo(x - xo, yy); c.lineTo(x + xo, yy); c.stroke(); c.strokeStyle = z > 0 ? '#ffd166' : '#ef476f'; c.lineWidth = 6; c.stroke(); }
  for (const [sgn, col] of [[1, '#4f8fe0'], [-1, '#2ec4b6']]) {
    for (const [lw, cl] of [[18, OUT], [10, col]]) { c.strokeStyle = cl; c.lineWidth = lw; c.beginPath(); pts.forEach(([yy, xo], i) => (i ? c.lineTo(x + sgn * xo, yy) : c.moveTo(x + sgn * xo, yy))); c.stroke(); }
  }
}
function sCauses(c, lt, D, t) {
  const camX = 600 + lt * 10;
  ocean(c, t, { camX }); reef(c, lt, camX, { mid: false });
  c.fillStyle = 'rgba(5,22,40,0.42)'; c.fillRect(0, 0, W, H);
  label(c, 'Por que aconteceu? (hipóteses)', 960, 110, { k: pop(lt, 0.2), size: 44, bg: '#ffe08a' });
  const conv = eio(ss(5.0, 5.6, lt)), hideL = 1 - ss(4.9, 5.2, lt);
  const IC = [[480, 0.6, 'mais oxigênio', '#7fd3f7', iconO2], [960, 1.8, 'mares rasos e quentes', '#ffcf6b', iconSea], [1440, 3.3, 'novos genes', '#b39ddb', iconDNA]];
  const burst = 5.65;
  if (lt < burst + 0.1) for (const [x0, t0, txt, ring, fn] of IC) {
    const x = lerp(x0, 960, conv), k = pop(lt, t0, 0.5) * (1 - 0.75 * conv);
    badge(c, x, 470, 150, k, ring, () => fn(c, x, 470, 150, lt));
    label(c, txt, x0, 690, { k: pop(lt, t0 + 0.2) * hideL, size: 40 });
  }
  const f = lt - burst;
  if (f > -0.05) {
    const a = Math.max(0, 1 - f / 1.2);
    c.save(); c.globalAlpha = a; c.strokeStyle = '#fff6c2'; c.lineWidth = 30 * a; c.beginPath(); c.arc(960, 470, 40 + f * 900, 0, 7); c.stroke(); c.restore();
    starBurst(c, 960, 470, 230 * eob(clamp(f / 0.5)), 14, '#ffd166', f * 0.4);
    for (let i = 0; i < 26; i++) {
      const an = hash(i + 700) * Math.PI * 2, sp = 500 + hash(i + 701) * 600, px = 960 + Math.cos(an) * sp * eo(clamp(f / 1.4)), py = 470 + Math.sin(an) * sp * eo(clamp(f / 1.4)) + f * f * 60;
      c.save(); c.translate(px, py); c.rotate(f * 4 + i); c.fillStyle = ['#ef476f', '#ffd166', '#06d6a0', '#4fc3f7', '#b39ddb'][i % 5]; c.strokeStyle = OUT; c.lineWidth = 4;
      c.beginPath(); i % 2 ? c.arc(0, 0, 14, 0, 7) : c.rect(-12, -12, 24, 24); c.fill(); c.stroke(); c.restore();
    }
    bigText(c, 'EXPLOSÃO DA VIDA!', 960, 480, 96, { k: pop(lt, burst + 0.15, 0.5), grad: ['#ffffff', '#ffe08a'], rot: -0.03 });
  }
}

function sPikaia(c, lt, D, t) {
  const camX = 2200 + lt * 14;
  ocean(c, t, { camX });
  reef(c, lt, camX, { mid: false });
  const px = lerp(-320, 900, eo(ss(0.2, 3.6, lt))) + Math.max(0, lt - 3.6) * 22, py = 500 + Math.sin(lt * 1.6) * 20;
  pikaia(c, px, py, 1.8, lt, 1);
  label(c, 'Pikaia', px, 345, { k: pop(lt, 2.9), size: 46, bg: '#d6f5d0' });
  label(c, 'um dos primeiros cordados', px, 650, { k: pop(lt, 3.8), size: 38 });
  const kp = pop(lt, 4.5, 0.5);
  if (kp > 0.01) {
    c.save(); c.translate(960, 150); c.scale(kp, kp);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.roundRect(-552, -78, 1110, 170, 40); c.fill();
    c.fillStyle = '#fff8e6'; c.strokeStyle = OUT; c.lineWidth = 6; c.beginPath(); c.roundRect(-560, -85, 1110, 170, 40); c.fill(); c.stroke();
    c.restore();
    const it = (t0) => pop(lt, t0, 0.45) * kp;
    pikaia(c, 520, 150, 0.6 * it(4.7), lt, 1);
    arrow(c, 640, 150, 720, 150, '#ffd166', 10);
    fishIcon(c, 830, 150, 0.85 * it(5.15));
    arrow(c, 940, 150, 1020, 150, '#ffd166', 10);
    bigText(c, '...', 1090, 140, 60, { k: it(5.45) });
    arrow(c, 1150, 150, 1230, 150, '#ffd166', 10);
    humanIcon(c, 1320, 160, 0.95 * it(5.8));
    label(c, 'nós!', 1440, 105, { k: it(6.0), size: 34, bg: '#ffe08a' });
  }
}

function sOutro(c, lt, D, t) {
  const z = lerp(1.18, 1.0, eio(ss(0, 6.0, lt)));
  c.save(); c.translate(W / 2, H / 2); c.scale(z, z); c.translate(-W / 2, -H / 2);
  const camX = 700 + lt * 16;
  ocean(c, t, { camX });
  reef(c, lt, camX, {
    back: () => anomalocaris(c, lerp(-250, 820, lt / D), 470 + Math.sin(lt) * 10, 0.5, 0.05, lt),
  });
  c.restore();
  bigText(c, 'A EXPLOSÃO CAMBRIANA', 960, 190, 112, { k: pop(lt, 3.0, 0.6), grad: ['#fff6c2', '#ffb347'] });
  label(c, '~540 milhões de anos atrás', 960, 310, { k: pop(lt, 3.4), size: 42, bg: '#ffe08a' });
  const fo = ss(D - 1.0, D - 0.05, lt); if (fo > 0) { c.fillStyle = `rgba(0,0,0,${fo})`; c.fillRect(0, 0, W, H); }
}

const SCENES = { intro: sIntro, before: sBefore, boom: sBoom, eyes: sEyes, predator: sPredator, armor: sArmor, race: sRace, causes: sCauses, pikaia: sPikaia, outro: sOutro };

// ===== Captions =====
function drawCaptions(c, t) {
  const cs = T.captions; let cap = null, i;
  for (i = 0; i < cs.length; i++) { const nx = cs[i + 1]; const endT = Math.min(cs[i].end + 0.3, nx ? nx.start : 1e9); if (t >= cs[i].start && t < endT) { cap = cs[i]; break; } }
  if (!cap) return;
  const a = ss(cap.start, cap.start + 0.12, t);
  c.save(); c.globalAlpha = a; c.font = '600 54px Fredoka';
  const w = c.measureText(cap.text).width + 70, h = 88, y = H - 92;
  c.fillStyle = 'rgba(8,18,32,0.78)'; c.beginPath(); c.roundRect(W / 2 - w / 2, y - h / 2, w, h, 26); c.fill();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.strokeStyle = '#08121f'; c.lineWidth = 6; c.strokeText(cap.text, W / 2, y + 3);
  c.fillStyle = '#ffffff'; c.fillText(cap.text, W / 2, y + 3);
  c.restore();
}

// ===== Render =====
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const off = document.createElement('canvas'); off.width = W; off.height = H; const octx = off.getContext('2d');
function drawScene(c, s, t) { c.save(); SCENES[s.name](c, t - s.start, s.end - s.start, t); c.restore(); }
function render(t, opts = {}) {
  const sc = T.scenes; let i = sc.findIndex(s => t >= s.start && t < s.end); if (i < 0) i = sc.length - 1;
  const s = sc[i], XF = 0.5;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  drawScene(ctx, s, t);
  if (i > 0 && t - s.start < XF) {
    const a = 1 - eio((t - s.start) / XF);
    octx.setTransform(1, 0, 0, 1, 0, 0); drawScene(octx, sc[i - 1], t);
    ctx.globalAlpha = a; ctx.drawImage(off, 0, 0); ctx.globalAlpha = 1;
  }
  if (opts.captions !== false) drawCaptions(ctx, t);
  const fi = 1 - ss(0, 0.6, t); if (fi > 0) { ctx.fillStyle = `rgba(0,0,0,${fi})`; ctx.fillRect(0, 0, W, H); }
}
window.render = render;

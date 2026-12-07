// Biblioteca de desenho 2D: utilidades, plantas do Carbonífero, Meganeura, Arthropleura, ave, UI
const { createCanvas } = require('@napi-rs/canvas');
const W = 1920, H = 1080;
const TAU = Math.PI * 2;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = {
  inOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  out: t => 1 - Math.pow(1 - t, 3),
  in: t => t * t * t,
  outBack: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  smooth: t => t * t * (3 - 2 * t),
};
function hex2rgb(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function rgba(h, a) { const c = hex2rgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
function mixc(a, b, t) {
  const A = hex2rgb(a), B = hex2rgb(b);
  const f = i => Math.round(lerp(A[i], B[i], t)).toString(16).padStart(2, '0');
  return '#' + f(0) + f(1) + f(2);
}
function cnv(w, h) { return createCanvas(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))); }

// ---------------------------------------------------------------- plantas
function lepido(ctx, x, gy, h, w, col, r, o = {}) {
  const topY = gy - h * 0.7, tw = w * 0.6;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x - w * 1.05, gy + 4);
  ctx.quadraticCurveTo(x - w * 0.55, gy - w * 0.3, x - w * 0.5, gy - w * 1.5);
  ctx.lineTo(x - tw / 2, topY);
  ctx.lineTo(x + tw / 2, topY);
  ctx.lineTo(x + w * 0.5, gy - w * 1.5);
  ctx.quadraticCurveTo(x + w * 0.55, gy - w * 0.3, x + w * 1.05, gy + 4);
  ctx.closePath();
  ctx.fill();
  if (o.bark) {
    ctx.save(); ctx.clip();
    ctx.strokeStyle = o.bark; ctx.lineWidth = Math.max(0.8, w * 0.05);
    const s = Math.max(4, w * 0.3), dy = gy - topY;
    ctx.beginPath();
    for (let k = -60; k < 60; k++) {
      const x0 = x - w + k * s;
      ctx.moveTo(x0, gy); ctx.lineTo(x0 + dy * 0.3, topY);
      ctx.moveTo(x0, gy); ctx.lineTo(x0 - dy * 0.3, topY);
    }
    ctx.stroke();
    // luz lateral
    const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.25)'); g.addColorStop(0.6, 'rgba(255,255,255,0.0)'); g.addColorStop(1, 'rgba(255,230,170,0.12)');
    ctx.fillStyle = g; ctx.fillRect(x - w * 1.2, topY, w * 2.4, dy + 10);
    ctx.restore();
    ctx.fillStyle = col;
  }
  const tuft = (ex, ey, a, len, bw) => {
    ctx.lineWidth = Math.max(0.7, bw * 0.42);
    ctx.beginPath();
    const n = o.leaves ?? 20;
    for (let k = 0; k < n; k++) {
      const aa = a + (r() - 0.5) * 2.8;
      const l = len * (0.35 + r() * 0.5);
      const lx = ex + Math.cos(aa) * l, ly = ey + Math.sin(aa) * l + l * 0.3;
      ctx.moveTo(ex, ey);
      ctx.quadraticCurveTo(ex + Math.cos(aa) * l * 0.6, ey + Math.sin(aa) * l * 0.6, lx, ly);
    }
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(ex, ey + len * 0.06, len * 0.38, len * 0.26, a, 0, TAU); ctx.fill();
  };
  const branch = (bx, by, a, len, bw, d) => {
    const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len;
    ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = bw;
    ctx.beginPath(); ctx.moveTo(bx, by);
    ctx.quadraticCurveTo((bx + ex) / 2 + (r() - 0.5) * len * 0.18, (by + ey) / 2, ex, ey);
    ctx.stroke();
    if (d === 0) { tuft(ex, ey, a, len, bw); return; }
    const sp = 0.3 + r() * 0.22, bias = (r() - 0.5) * 0.16;
    branch(ex, ey, a - sp + bias, len * (0.74 + r() * 0.1), bw * 0.68, d - 1);
    branch(ex, ey, a + sp + bias, len * (0.74 + r() * 0.1), bw * 0.68, d - 1);
  };
  branch(x, topY + 2, -Math.PI / 2 + (r() - 0.5) * 0.1, h * 0.1, tw * 0.95, o.depth ?? 4);
  return { topY, crownY: topY - h * 0.22 };
}

function sigillaria(ctx, x, gy, h, w, col, r, o = {}) {
  const topY = gy - h * 0.84;
  ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.95, gy + 4);
  ctx.quadraticCurveTo(x - w * 0.5, gy - w * 0.2, x - w * 0.5, gy - w * 1.2);
  ctx.lineTo(x - w * 0.4, topY); ctx.lineTo(x + w * 0.4, topY);
  ctx.lineTo(x + w * 0.5, gy - w * 1.2);
  ctx.quadraticCurveTo(x + w * 0.5, gy - w * 0.2, x + w * 0.95, gy + 4);
  ctx.closePath(); ctx.fill();
  if (o.bark) {
    ctx.save(); ctx.clip();
    ctx.strokeStyle = o.bark; ctx.lineWidth = Math.max(0.8, w * 0.045);
    ctx.beginPath();
    const nr = 7;
    for (let k = 0; k <= nr; k++) { const xx = x - w * 0.5 + w * k / nr; ctx.moveTo(xx, gy); ctx.lineTo(xx, topY); }
    for (let yy = gy - 6; yy > topY; yy -= w * 0.28) for (let k = 0; k < nr; k++) {
      const xx = x - w * 0.5 + w * (k + 0.5) / nr; ctx.moveTo(xx - w * 0.03, yy); ctx.lineTo(xx + w * 0.03, yy);
    }
    ctx.stroke();
    const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.25)'); g.addColorStop(1, 'rgba(255,230,170,0.1)');
    ctx.fillStyle = g; ctx.fillRect(x - w, topY, w * 2, gy - topY + 6);
    ctx.restore(); ctx.fillStyle = col; ctx.strokeStyle = col;
  }
  const tuft = (tx, ty) => {
    ctx.lineWidth = Math.max(0.8, w * 0.07);
    ctx.beginPath();
    for (let k = 0; k < 44; k++) {
      const a = -Math.PI - 0.35 + r() * (Math.PI + 0.7);
      const L = h * 0.13 * (0.6 + 0.4 * r());
      const ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L + L * 0.45 * Math.abs(Math.cos(a));
      ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + Math.cos(a) * L * 0.6, ty + Math.sin(a) * L * 0.6, ex, ey);
    }
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(tx, ty, w * 0.9, w * 0.6, 0, 0, TAU); ctx.fill();
  };
  if (o.fork) {
    for (const s of [-1, 1]) {
      const ex = x + s * w * 1.8, ey = gy - h * 0.95;
      ctx.lineWidth = w * 0.55;
      ctx.beginPath(); ctx.moveTo(x, topY + 4); ctx.quadraticCurveTo(x + s * w * 0.4, ey + h * 0.04, ex, ey); ctx.stroke();
      tuft(ex, ey);
    }
  } else tuft(x, topY);
}

function calamites(ctx, x, gy, h, w, col, r, o = {}) {
  const N = 13;
  ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - w / 2, gy + 4); ctx.lineTo(x - w * 0.1, gy - h); ctx.lineTo(x + w * 0.1, gy - h); ctx.lineTo(x + w / 2, gy + 4);
  ctx.closePath(); ctx.fill();
  if (o.bark) {
    ctx.strokeStyle = o.bark; ctx.lineWidth = Math.max(0.8, w * 0.08);
    ctx.beginPath();
    for (let i = 1; i < N; i++) {
      const y = gy - h * i / N, hw = lerp(w / 2, w * 0.1, i / N);
      ctx.moveTo(x - hw, y); ctx.lineTo(x + hw, y);
    }
    ctx.stroke(); ctx.strokeStyle = col;
  }
  for (let i = 3; i <= N; i++) {
    const y = gy - h * i / N, f = i / N;
    const bl = h * (0.04 + 0.15 * Math.pow(1 - f, 0.8));
    const bw = Math.max(0.8, w * 0.13 * (1 - f * 0.6));
    const sides = [-1, 1, -0.35, 0.35];
    for (const side of sides) {
      const a = -Math.PI / 2 + side * (0.8 + r() * 0.25);
      const len = bl * (Math.abs(side) < 1 ? 0.6 : 1);
      const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
      ctx.lineWidth = bw; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.lineWidth = Math.max(0.6, bw * 0.5); ctx.beginPath();
      for (let s = 0.3; s <= 1.0; s += 0.17) {
        const px = lerp(x, ex, s), py = lerp(y, ey, s), ll = bl * 0.09;
        for (let k = 0; k < 6; k++) { const aa = k / 6 * TAU; ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(aa) * ll, py + Math.sin(aa) * ll * 0.6); }
      }
      ctx.stroke();
    }
  }
}

function frond(ctx, sx, sy, a, L, w, r, droop = 0.35) {
  const cx = sx + Math.cos(a) * L * 0.55, cy = sy + Math.sin(a) * L * 0.55 - L * 0.12;
  const ex = sx + Math.cos(a) * L, ey = sy + Math.sin(a) * L + L * droop;
  ctx.lineWidth = Math.max(0.8, w * 0.12);
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(cx, cy, ex, ey); ctx.stroke();
  ctx.lineWidth = Math.max(0.7, w * 0.07);
  ctx.beginPath();
  const n = 22;
  for (let k = 2; k < n; k++) {
    const t = k / n, it = 1 - t;
    const px = it * it * sx + 2 * it * t * cx + t * t * ex, py = it * it * sy + 2 * it * t * cy + t * t * ey;
    let tx = 2 * it * (cx - sx) + 2 * t * (ex - cx), ty = 2 * it * (cy - sy) + 2 * t * (ey - cy);
    const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const pl = L * 0.15 * (1 - t * 0.75);
    for (const s of [-1, 1]) {
      ctx.moveTo(px, py);
      ctx.lineTo(px + (-ty * s) * pl + tx * pl * 0.4, py + (tx * s) * pl + ty * pl * 0.4 + pl * 0.15);
    }
  }
  ctx.stroke();
}

function treefern(ctx, x, gy, h, w, col, r, o = {}) {
  const lean = (r() - 0.5) * w * 1.5;
  const tx = x + lean, ty = gy - h * 0.66;
  ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.9, gy + 4);
  ctx.quadraticCurveTo(x - w * 0.5, gy - h * 0.3, tx - w * 0.38, ty);
  ctx.lineTo(tx + w * 0.38, ty);
  ctx.quadraticCurveTo(x + w * 0.5, gy - h * 0.3, x + w * 0.9, gy + 4);
  ctx.closePath(); ctx.fill();
  if (o.bark) {
    ctx.save(); ctx.clip(); ctx.strokeStyle = o.bark; ctx.lineWidth = Math.max(0.8, w * 0.06); ctx.beginPath();
    for (let yy = gy; yy > ty; yy -= w * 0.25) { ctx.moveTo(x - w, yy); ctx.quadraticCurveTo(x, yy + w * 0.12, x + w, yy); }
    ctx.stroke(); ctx.restore(); ctx.strokeStyle = col;
  }
  const n = 11;
  for (let k = 0; k < n; k++) {
    const a = -Math.PI / 2 + (k / (n - 1) - 0.5) * 2 * 1.75 + (r() - 0.5) * 0.15;
    frond(ctx, tx, ty, a, h * (0.36 + r() * 0.1), w, r, 0.4);
  }
  return { tx, ty };
}

function fernClump(ctx, x, gy, s, col, r, n = 7) {
  ctx.strokeStyle = col; ctx.lineCap = 'round';
  for (let k = 0; k < n; k++) {
    const a = -Math.PI / 2 + (k / (n - 1) - 0.5) * 2.6 + (r() - 0.5) * 0.25;
    frond(ctx, x + (r() - 0.5) * s * 0.1, gy, a, s * (0.75 + r() * 0.35), s * 0.09, r, 0.45);
  }
}

// ---------------------------------------------------------------- Meganeura / libélula (vista dorsal)
function makeWingTex(hind, style) {
  const L = 760, C = 170, pad = 12;
  const c = cnv(L + pad * 2, C * 2 + pad * 2), x = c.getContext('2d');
  const oy = C + pad, ox = pad;
  const prof = u => {
    let p = hind ? 0.32 + 1.0 * sstep(0, 0.14, u) - 0.42 * sstep(0.14, 0.55, u) : 0.3 + 0.62 * sstep(0, 0.3, u) - 0.1 * sstep(0.4, 0.9, u);
    return p;
  };
  const LEf = u => -C * (0.06 + 0.26 * sstep(0, 0.25, u));
  const edges = u => {
    let le = LEf(u), te = le + C * prof(u);
    if (u > 0.86) { const s = Math.sqrt(Math.max(0, 1 - ((u - 0.86) / 0.14) ** 2)); const m = (le + te) / 2 - C * 0.05 * (u - 0.86) / 0.14; le = m + (le - m) * s; te = m + (te - m) * s; }
    return [le, te];
  };
  const N = 140;
  const path = () => {
    x.beginPath();
    for (let i = 0; i <= N; i++) { const u = i / N, [le] = edges(u); i ? x.lineTo(ox + u * L, oy + le) : x.moveTo(ox + u * L, oy + le); }
    for (let i = N; i >= 0; i--) { const u = i / N, [, te] = edges(u); x.lineTo(ox + u * L, oy + te); }
    x.closePath();
  };
  const tex = {};
  // membrana colorida
  path();
  const g = x.createLinearGradient(ox, 0, ox + L, 0);
  if (style === 'modern') { g.addColorStop(0, 'rgba(220,240,255,0.30)'); g.addColorStop(1, 'rgba(230,245,255,0.20)'); }
  else { g.addColorStop(0, 'rgba(255,214,140,0.42)'); g.addColorStop(0.6, 'rgba(250,226,170,0.26)'); g.addColorStop(1, 'rgba(160,120,70,0.38)'); }
  x.fillStyle = g; x.fill();
  x.save(); path(); x.clip();
  const vein = style === 'modern' ? 'rgba(30,40,55,0.75)' : 'rgba(70,42,18,0.8)';
  const fr = [0.0, 0.07, 0.15, 0.25, 0.37, 0.5, 0.63, 0.76, 0.88, 1.0];
  const vy = (u, f) => { const [le, te] = edges(u); return le + (te - le) * f; };
  x.strokeStyle = vein;
  const rr = rng(hind ? 77 : 33);
  for (let k = 1; k < fr.length - 1; k++) {
    x.lineWidth = k < 3 ? 2.6 : 1.6; x.beginPath();
    for (let i = 1; i <= N; i++) { const u = i / N * 0.985, y = vy(u, fr[k]); i === 1 ? x.moveTo(ox + u * L, oy + y) : x.lineTo(ox + u * L, oy + y); }
    x.stroke();
  }
  x.lineWidth = 0.9; x.beginPath();
  for (let k = 0; k < fr.length - 1; k++) {
    for (let u = 0.03; u < 0.98; u += 0.0085 + rr() * 0.004) {
      const j = (rr() - 0.5) * 0.006;
      x.moveTo(ox + (u) * L, oy + vy(u, fr[k])); x.lineTo(ox + (u + j) * L, oy + vy(u + j, fr[k + 1]));
    }
  }
  x.stroke();
  if (style === 'modern') { // pterostigma
    x.fillStyle = 'rgba(20,25,35,0.9)'; x.beginPath();
    const u0 = 0.82, u1 = 0.89; x.moveTo(ox + u0 * L, oy + vy(u0, 0)); x.lineTo(ox + u1 * L, oy + vy(u1, 0)); x.lineTo(ox + u1 * L, oy + vy(u1, 0.12)); x.lineTo(ox + u0 * L, oy + vy(u0, 0.12)); x.fill();
  }
  // brilho
  const g2 = x.createLinearGradient(0, oy - C * 0.4, 0, oy + C * 0.6);
  g2.addColorStop(0, 'rgba(255,255,255,0.18)'); g2.addColorStop(0.4, 'rgba(255,255,255,0)');
  x.fillStyle = g2; x.fillRect(0, 0, c.width, c.height);
  x.restore();
  path(); x.lineWidth = 3; x.strokeStyle = vein; x.stroke();
  tex.color = c;
  // silhueta
  const s = cnv(c.width, c.height), sx = s.getContext('2d');
  const xs = x; // reuse path fn with other ctx
  sx.beginPath();
  for (let i = 0; i <= N; i++) { const u = i / N, [le] = edges(u); i ? sx.lineTo(ox + u * L, oy + le) : sx.moveTo(ox + u * L, oy + le); }
  for (let i = N; i >= 0; i--) { const u = i / N, [, te] = edges(u); sx.lineTo(ox + u * L, oy + te); }
  sx.closePath(); sx.fillStyle = '#000'; sx.fill();
  tex.sil = s;
  // brilho branco (glint)
  const gl = cnv(c.width, c.height), gx = gl.getContext('2d');
  gx.drawImage(s, 0, 0); gx.globalCompositeOperation = 'source-in';
  const g3 = gx.createLinearGradient(ox, 0, ox + L, 0); g3.addColorStop(0, 'rgba(255,255,255,0.1)'); g3.addColorStop(0.7, 'rgba(255,250,230,0.85)'); g3.addColorStop(1, 'rgba(255,255,255,0.3)');
  gx.fillStyle = g3; gx.fillRect(0, 0, gl.width, gl.height);
  tex.glint = gl;
  tex.L = L; tex.ox = ox; tex.oy = oy;
  void xs;
  return tex;
}
const WINGS = {
  mega: { fore: makeWingTex(false, 'mega'), hind: makeWingTex(true, 'mega') },
  modern: { fore: makeWingTex(false, 'modern'), hind: makeWingTex(true, 'modern') },
};

const TINT = new Map();
function tinted(tex, col) {
  const k = col; if (!tex._t) tex._t = new Map();
  if (tex._t.has(k)) return tex._t.get(k);
  const c = cnv(tex.sil.width, tex.sil.height), x = c.getContext('2d');
  x.drawImage(tex.sil, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
  // nervuras sutis na silhueta
  x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.25; x.drawImage(tex.color, 0, 0);
  tex._t.set(k, c); return c;
}
void TINT;
// o: {x,y,ang,s,t,flap,amp,style,mode:'color'|'sil',sil:'#000',alpha,wingAlpha}
function drawFly(ctx, o) {
  const style = o.style || 'mega', mode = o.mode || 'color';
  const W2 = WINGS[style];
  ctx.save();
  const A0 = ctx.globalAlpha * (o.alpha ?? 1);
  ctx.translate(o.x, o.y); ctx.rotate(o.ang || 0); ctx.scale(o.s, o.s);
  ctx.globalAlpha = A0;
  const ph = TAU * (o.flap ?? 3.2) * (o.t ?? 0);
  const amp = o.amp ?? 0.6;
  const wings = [
    { rx: 8, len: 95, fore: true, sweep: -0.1, off: 0 },
    { rx: -5, len: 91, fore: false, sweep: 0.09, off: 1.9 },
  ];
  for (const wg of wings) {
    const tex = wg.fore ? W2.fore : W2.hind;
    const th = amp * Math.sin(ph + wg.off);
    const fs = Math.max(0.25, Math.cos(th));
    const k = wg.len / tex.L;
    for (const side of [1, -1]) {
      ctx.save();
      ctx.translate(wg.rx, side * 2.2);
      ctx.rotate(side * (Math.PI / 2) + side * wg.sweep);
      ctx.scale(fs * k, side * k);
      if (mode === 'sil') {
        ctx.globalAlpha = A0 * (o.wingAlpha ?? 0.8);
        ctx.drawImage(tinted(tex, o.sil || '#000'), -tex.ox, -tex.oy);
      } else {
        ctx.globalAlpha = A0 * (o.wingAlpha ?? 1);
        ctx.drawImage(tex.color, -tex.ox, -tex.oy);
        const gA = Math.max(0, Math.sin(th)) * 0.55 * A0;
        if (gA > 0.01) { ctx.globalAlpha = gA; ctx.drawImage(tex.glint, -tex.ox, -tex.oy); }
      }
      ctx.restore();
    }
  }
  ctx.globalAlpha = A0;
  drawFlyBody(ctx, style, mode, o.sil || '#000');
  ctx.restore();
}

function drawFlyBody(ctx, style, mode, silc) {
  const sil = mode === 'sil';
  const C = style === 'modern'
    ? { a: '#1f6fae', a2: '#6cc4ff', ring: '#0b1a26', th: '#2a5d3a', th2: '#7bd17f', eye: ['#7fe0ff', '#0c4a63'] }
    : { a: '#3a2c1a', a2: '#8a7a3c', ring: '#1c140b', th: '#3d3420', th2: '#9a8a4a', eye: ['#9fe6c8', '#16473e'] };
  // pernas
  ctx.strokeStyle = sil ? silc : '#1a120a'; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
  ctx.beginPath();
  for (const s of [1, -1]) for (let k = 0; k < 3; k++) {
    const bx = 1 + k * 3.5; ctx.moveTo(bx, s * 4); ctx.lineTo(bx + 2 + k, s * (9.5 + k * 0.6)); ctx.lineTo(bx + 5 + k * 1.5, s * (10 + k * 0.4));
  }
  ctx.stroke();
  // abdômen
  const N = 10;
  for (let i = N - 1; i >= 0; i--) {
    const x0 = -3 - i * 5.8, hw = lerp(3.3, 1.9, i / (N - 1));
    ctx.beginPath(); ctx.ellipse(x0 - 2.9, 0, 3.4, hw, 0, 0, TAU);
    if (sil) ctx.fillStyle = silc;
    else { const g = ctx.createLinearGradient(0, -hw, 0, hw); g.addColorStop(0, C.ring); g.addColorStop(0.5, i % 2 ? C.a : C.a2); g.addColorStop(1, C.ring); ctx.fillStyle = g; }
    ctx.fill();
  }
  // cercos
  ctx.strokeStyle = sil ? silc : C.ring; ctx.lineWidth = 0.8; ctx.beginPath();
  ctx.moveTo(-60, 0.6); ctx.lineTo(-65, 2.2); ctx.moveTo(-60, -0.6); ctx.lineTo(-65, -2.2); ctx.stroke();
  // tórax
  ctx.beginPath(); ctx.ellipse(5, 0, 10.5, 7.2, 0, 0, TAU);
  if (sil) ctx.fillStyle = silc; else { const g = ctx.createRadialGradient(7, -2, 1, 5, 0, 11); g.addColorStop(0, C.th2); g.addColorStop(1, C.th); ctx.fillStyle = g; }
  ctx.fill();
  if (!sil) {
    ctx.strokeStyle = 'rgba(15,10,5,0.55)'; ctx.lineWidth = 1.2; ctx.beginPath();
    ctx.moveTo(-3, -3.6); ctx.quadraticCurveTo(5, -5.5, 13, -2.5); ctx.moveTo(-3, 3.6); ctx.quadraticCurveTo(5, 5.5, 13, 2.5); ctx.stroke();
  }
  // cabeça e olhos
  ctx.beginPath(); ctx.ellipse(17, 0, 4.6, 7.4, 0, 0, TAU);
  ctx.fillStyle = sil ? silc : C.ring; ctx.fill();
  for (const s of [1, -1]) {
    ctx.beginPath(); ctx.arc(18, s * 4, 4.4, 0, TAU);
    if (sil) ctx.fillStyle = silc; else { const g = ctx.createRadialGradient(19, s * 3, 0.5, 18, s * 4, 4.6); g.addColorStop(0, C.eye[0]); g.addColorStop(1, C.eye[1]); ctx.fillStyle = g; }
    ctx.fill();
    if (!sil) { ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(19.5, s * 3 - 1, 0.9, 0, TAU); ctx.fill(); }
  }
}

// sombra desfocada barata (renderiza em baixa resolução e amplia)
const SH = { c: cnv(480, 270) };
function flyShadow(ctx, o, alpha = 0.35) {
  const k = 0.25, c = SH.c, x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height);
  x.save(); x.scale(k, k);
  drawFly(x, { ...o, mode: 'sil', sil: '#000', alpha: 1, wingAlpha: 0.75 });
  x.restore();
  ctx.save(); ctx.globalAlpha = alpha; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c, 0, 0, c.width / k, c.height / k);
  ctx.restore();
}

// ---------------------------------------------------------------- Arthropleura (vista lateral)
function drawArthro(ctx, hx, gy, len, t, speed, o = {}) {
  const N = 28, sl = len / N, h = len * 0.075;
  const om = 7.5 * speed;
  const col = o.col || '#5a4a32', col2 = o.col2 || '#8c7650', dark = o.dark || '#241a10';
  // pernas
  ctx.lineCap = 'round';
  for (let i = N - 1; i >= 0; i--) {
    const sx = hx - (i + 0.5) * sl;
    for (let k = 0; k < 2; k++) {
      const lx = sx + (k - 0.5) * sl * 0.45;
      const p = om * t - i * 0.55 - k * 0.9;
      const sw = Math.sin(p) * 0.5, lift = Math.max(0, Math.cos(p)) * h * 0.12 * Math.min(1, speed * 3);
      const fx = lx + Math.sin(sw) * h * 0.7, fy = gy - lift;
      const kx = lx + Math.sin(sw) * h * 0.25 + h * 0.18, ky = gy - h * 0.38 - lift * 0.5;
      ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.2, len * 0.0032);
      ctx.beginPath(); ctx.moveTo(lx, gy - h * 0.42); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    }
  }
  // segmentos (de trás para frente)
  for (let i = N - 1; i >= 0; i--) {
    const sx = hx - (i + 0.5) * sl;
    const taper = i < 2 ? 0.85 : i > N - 5 ? lerp(1, 0.55, (i - (N - 5)) / 4) : 1;
    const hh = h * taper, bob = Math.sin(om * t * 0.5 - i * 0.4) * h * 0.02;
    const top = gy - h * 0.4 - hh * 0.95 + bob, bot = gy - h * 0.36 + bob;
    const x0 = sx - sl * 0.62, x1 = sx + sl * 0.62;
    const g = ctx.createLinearGradient(0, top, 0, bot);
    g.addColorStop(0, col2); g.addColorStop(0.55, col); g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, bot);
    ctx.bezierCurveTo(x0, top + hh * 0.25, x0 + sl * 0.2, top, sx, top);
    ctx.bezierCurveTo(x1 - sl * 0.2, top, x1, top + hh * 0.25, x1, bot);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1, len * 0.002); ctx.stroke();
    // flange lateral (paranoto) com tubérculos
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(sx, bot - hh * 0.12, sl * 0.6, hh * 0.2, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(20,12,6,0.6)'; ctx.stroke();
    ctx.fillStyle = 'rgba(230,210,160,0.35)';
    for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.arc(sx + k * sl * 0.28, top + hh * 0.35, Math.max(1, sl * 0.06), 0, TAU); ctx.fill(); }
  }
  // cabeça e antenas
  const hxh = hx + sl * 0.15, top = gy - h * 0.4 - h * 0.7;
  ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(hxh, gy - h * 0.62, sl * 0.6, h * 0.36, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = dark; ctx.stroke();
  ctx.lineWidth = Math.max(1.2, len * 0.003);
  for (const k of [0, 1]) {
    const wig = Math.sin(t * 4 + k * 2) * 0.12;
    const a = -0.5 - k * 0.25 + wig, L = h * 1.3;
    ctx.beginPath(); ctx.moveTo(hxh + sl * 0.4, gy - h * 0.7);
    ctx.quadraticCurveTo(hxh + sl * 0.4 + Math.cos(a) * L * 0.6, gy - h * 0.7 + Math.sin(a) * L * 0.7, hxh + sl * 0.4 + Math.cos(a + 0.4) * L, gy - h * 0.7 + Math.sin(a + 0.4) * L * 0.6);
    ctx.stroke();
  }
  void top;
}

// ---------------------------------------------------------------- ave (silhueta)
function drawBird(ctx, x, y, s, t, col, dir = -1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s * dir, s);
  const f = Math.sin(t * TAU * 2.2);
  ctx.fillStyle = col;
  // corpo
  ctx.beginPath(); ctx.ellipse(0, 0, 26, 7, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(24, -3, 6, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(29, -4); ctx.lineTo(38, -2); ctx.lineTo(29, -1); ctx.fill(); // bico
  // cauda longa
  ctx.beginPath(); ctx.moveTo(-20, -2); ctx.lineTo(-58, -8); ctx.lineTo(-60, 2); ctx.lineTo(-56, 8); ctx.lineTo(-20, 3); ctx.fill();
  // asas
  for (const k of [0, 1]) {
    const yy = f * 34 * (k ? 0.8 : 1);
    ctx.globalAlpha = k ? 0.75 : 1;
    ctx.beginPath(); ctx.moveTo(8, -2);
    ctx.quadraticCurveTo(-4, yy * 0.5 - 18, -18 + k * 6, yy - 30);
    ctx.lineTo(-30 + k * 6, yy - 26);
    ctx.quadraticCurveTo(-14, yy * 0.4 - 6, -10, 1);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- UI
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
// chip: rótulo com barra de destaque
function chip(ctx, x, y, text, a, o = {}) {
  if (a <= 0.001) return;
  const size = o.size || 34, sub = o.sub, accent = o.accent || '#ffcc4d';
  ctx.save(); ctx.globalAlpha = a;
  const dy = (1 - ease.out(clamp(a))) * 14;
  ctx.font = `${o.italic ? 'italic ' : ''}700 ${size}px Inter`;
  const tw = ctx.measureText(text).width;
  let sw = 0; if (sub) { ctx.font = `500 ${Math.round(size * 0.62)}px Inter`; sw = ctx.measureText(sub).width; }
  const bw = Math.max(tw, sw) + 44, bh = sub ? size * 1.95 + 18 : size + 26;
  const bx = o.align === 'right' ? x - bw : o.align === 'center' ? x - bw / 2 : x;
  ctx.fillStyle = o.bg || 'rgba(6,18,16,0.72)';
  rrect(ctx, bx, y + dy, bw, bh, 12); ctx.fill();
  ctx.fillStyle = accent; rrect(ctx, bx, y + dy, 8, bh, 4); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'top';
  ctx.font = `${o.italic ? 'italic ' : ''}700 ${size}px Inter`;
  ctx.fillText(text, bx + 26, y + dy + 12);
  if (sub) { ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.font = `500 ${Math.round(size * 0.62)}px Inter`; ctx.fillText(sub, bx + 26, y + dy + size + 20); }
  ctx.restore();
}
function arrowHead(ctx, x, y, a, s) {
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(a - 0.45) * s, y - Math.sin(a - 0.45) * s);
  ctx.lineTo(x - Math.cos(a + 0.45) * s, y - Math.sin(a + 0.45) * s); ctx.closePath(); ctx.fill();
}
// linha de cota horizontal (cresce do centro)
function dimH(ctx, x0, x1, y, label, a, p = 1, col = '#ffcc4d', o = {}) {
  if (a <= 0.001) return;
  ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = o.lw || 4;
  const cx = (x0 + x1) / 2, hw = (x1 - x0) / 2 * ease.out(p);
  ctx.beginPath(); ctx.moveTo(cx - hw, y); ctx.lineTo(cx + hw, y); ctx.stroke();
  if (p > 0.05) {
    arrowHead(ctx, cx - hw, y, Math.PI, 18); arrowHead(ctx, cx + hw, y, 0, 18);
    ctx.beginPath(); ctx.moveTo(cx - hw, y - 18); ctx.lineTo(cx - hw, y + 18); ctx.moveTo(cx + hw, y - 18); ctx.lineTo(cx + hw, y + 18); ctx.stroke();
  }
  if (label && p > 0.5) {
    const la = (p - 0.5) * 2;
    ctx.globalAlpha = a * la;
    ctx.font = `800 ${o.size || 52}px Inter Display`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(6,18,16,0.75)'; rrect(ctx, cx - tw / 2 - 18, y - (o.size || 52) - 26, tw + 36, (o.size || 52) + 16, 10); ctx.fill();
    ctx.fillStyle = col; ctx.fillText(label, cx, y - 16);
  }
  ctx.restore();
}
function dimV(ctx, x, y0, y1, label, a, p = 1, col = '#ffcc4d') {
  if (a <= 0.001) return;
  ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 4;
  const yb = y1, yt = lerp(y1, y0, ease.out(p));
  ctx.beginPath(); ctx.moveTo(x, yb); ctx.lineTo(x, yt); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 16, yb); ctx.lineTo(x + 16, yb); ctx.moveTo(x - 16, yt); ctx.lineTo(x + 16, yt); ctx.stroke();
  arrowHead(ctx, x, yt, -Math.PI / 2, 18); arrowHead(ctx, x, yb, Math.PI / 2, 18);
  if (label && p > 0.5) {
    ctx.globalAlpha = a * (p - 0.5) * 2;
    ctx.font = '800 54px Inter Display'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width, ly = (yt + yb) / 2;
    ctx.fillStyle = 'rgba(6,18,16,0.75)'; rrect(ctx, x + 22, ly - 40, tw + 36, 80, 10); ctx.fill();
    ctx.fillStyle = col; ctx.fillText(label, x + 40, ly + 2);
  }
  ctx.restore();
}
function o2mol(ctx, x, y, r, a, col = '#6fd6ff') {
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(x - r * 0.55, y, r, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(x + r * 0.55, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.arc(x - r * 0.75, y - r * 0.35, r * 0.28, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(x + r * 0.35, y - r * 0.35, r * 0.28, 0, TAU); ctx.fill();
  ctx.restore();
}

module.exports = {
  W, H, TAU, rng, clamp, lerp, prog, sstep, ease, rgba, mixc, hex2rgb, cnv,
  lepido, sigillaria, calamites, treefern, fernClump, frond,
  drawFly, flyShadow, drawArthro, drawBird,
  rrect, chip, dimH, dimV, arrowHead, o2mol,
};

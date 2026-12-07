// Cenas da animação "Insetos gigantes"
const L = require('./lib');
const { W, H, TAU, rng, clamp, lerp, prog, ease, rgba, cnv, chip, dimH, dimV, o2mol, rrect, arrowHead } = L;
const fs = require('fs');
const TL = JSON.parse(fs.readFileSync(process.env.TL || __dirname + '/../proj/timeline.json', 'utf8'));
const LN = TL.lines;
const ls = i => LN[i].start, le = i => LN[i].end;
const wt = (i, s) => {
  const l = LN[i], k = l.sub.indexOf(s);
  if (k < 0) throw new Error('wt: "' + s + '" não está na fala ' + i);
  return l.start + (k / l.sub.length) * (l.end - l.start);
};
const fadeIO = (t, a, b, fi = 0.4, fo = 0.4) => Math.min(prog(t, a, a + fi), 1 - prog(t, b - fo, b));

// ---------------------------------------------------------------- paletas
const PAL = {
  dawn: {
    sky: ['#0b2c37', '#2e6c69', '#dcc58b'], sun: '#fff0c2', sunPos: [1460, 430], rayO: [1650, -120], rayCol: '#fff3cf',
    fog: '#cfe0c0', fogA: [0.42, 0.32, 0.2, 0],
    layers: ['#7aa18d', '#527f6d', '#2c5446', '#11281f'], bark: [null, null, '#3d6a58', '#203d32'],
    water: '#0e2c2a', glint: '#ffe7a8', spore: '#fff4d2',
  },
  sunset: {
    sky: ['#1a1235', '#7b3a5d', '#f4a24e'], sun: '#ffe1a0', sunPos: [1240, 690], rayO: [1240, 690], rayCol: '#ffd59a',
    fog: '#f09a78', fogA: [0.4, 0.3, 0.18, 0],
    layers: ['#9b5b6f', '#6b3b56', '#3e2243', '#170c1c'], bark: [null, null, '#52305a', '#28152d'],
    water: '#1c0f22', glint: '#ffc27a', spore: '#ffd9b0',
  },
};

function spores(ctx, t, n, seed, a = 1, col = '#fff4d2', area = [0, 0, W, H]) {
  const r = rng(seed);
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const bx = r() * area[2], by = r() * area[3], sp = 8 + r() * 22, ph = r() * TAU, sz = 1 + r() * 3.2, al = 0.25 + r() * 0.5;
    const aw = area[2] + 40, ah = area[3];
    let x = (((bx + t * sp * 0.6 + Math.sin(t * 0.7 + ph) * 30) % aw) + aw) % aw - 20 + area[0];
    let y = (((by - t * sp * 0.25 + Math.cos(t * 0.5 + ph) * 20) % ah) + ah) % ah + area[1];
    ctx.globalAlpha = clamp(al * a * (0.6 + 0.4 * Math.sin(t * 2 + ph)));
    ctx.beginPath(); ctx.arc(x, y, sz, 0, TAU); ctx.fill();
    if (sz > 3) { ctx.globalAlpha *= 0.25; ctx.beginPath(); ctx.arc(x, y, sz * 3, 0, TAU); ctx.fill(); }
  }
  ctx.restore();
}
function rays(ctx, t, ox, oy, a, col, base = 1.98) {
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (let k = 0; k < 6; k++) {
    const ang = base + k * 0.085 + Math.sin(t * 0.2 + k) * 0.012;
    const len = 2000, w0 = 18, w1 = 120 + k * 30;
    const al = a * (0.05 + 0.035 * Math.sin(t * 0.5 + k * 1.7));
    const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
    const g = ctx.createLinearGradient(ox, oy, ox + dx * len, oy + dy * len);
    g.addColorStop(0, rgba(col, clamp(al))); g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(ox + nx * w0, oy + ny * w0); ctx.lineTo(ox - nx * w0, oy - ny * w0);
    ctx.lineTo(ox + dx * len - nx * w1, oy + dy * len - ny * w1); ctx.lineTo(ox + dx * len + nx * w1, oy + dy * len + ny * w1);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- floresta em camadas (vista lateral)
const BUF = cnv(W, H);
class Forest {
  constructor(pal, seed, pan = 800, heroes = {}) {
    this.pal = pal; this.pan = pan; this.waterY = 815; this.hero = {};
    const r = rng(seed);
    const defs = [
      { depth: 0.15, gy: 742, h: [210, 340], n: 34, w: [7, 11], blur: 2.4, types: 'LLSC', fern: 0 },
      { depth: 0.35, gy: 775, h: [340, 540], n: 20, w: [11, 16], blur: 1.3, types: 'LLSCF', fern: 10 },
      { depth: 0.6, gy: 805, h: [560, 820], n: 10, w: [18, 26], blur: 0.4, types: 'LSCF', fern: 12 },
      { depth: 1.0, gy: 835, h: [950, 1250], n: 6, w: [34, 46], blur: 0, types: 'LSC', fern: 8 },
    ];
    this.layers = defs.map((d, i) => {
      const lw = W + pan * d.depth + 260;
      const raw = cnv(lw, H), x = raw.getContext('2d');
      const col = pal.layers[i], bark = pal.bark[i];
      x.fillStyle = col; x.beginPath(); x.moveTo(0, H); x.lineTo(0, d.gy);
      for (let xx = 0; xx <= lw + 40; xx += 40) x.lineTo(xx, d.gy - 4 - Math.sin(xx * 0.011 + i) * 6 - r() * 6);
      x.lineTo(lw, H); x.closePath(); x.fill();
      const plant = (ty, tx, h, w, o) => {
        if (ty === 'L') return L.lepido(x, tx, d.gy, h, w, col, r, { ...o, depth: i >= 2 ? 5 : 4 });
        if (ty === 'S') return L.sigillaria(x, tx, d.gy, h * 0.82, w, col, r, { ...o, fork: r() < 0.4 });
        if (ty === 'C') return L.calamites(x, tx, d.gy, h * 0.62, w * 0.8, col, r, o);
        return L.treefern(x, tx, d.gy, h * 0.48, w * 0.85, col, r, o);
      };
      for (let k = 0; k < d.n; k++) {
        const tx = (k + 0.15 + r() * 0.7) / d.n * lw;
        plant(d.types[Math.floor(r() * d.types.length)], tx, lerp(d.h[0], d.h[1], r()), lerp(d.w[0], d.w[1], r()), { bark: d.blur < 1 ? bark : null });
      }
      for (let k = 0; k < d.fern; k++) L.fernClump(x, r() * lw, d.gy + 6, lerp(40, 95, r()) * (0.5 + d.depth), col, r);
      for (const hz of (heroes[i] || [])) {
        const res = plant(hz.type, hz.x, hz.h, hz.w, { bark });
        this.hero[hz.id] = { x: hz.x, gy: d.gy, h: hz.h, depth: d.depth, res };
      }
      let out = raw;
      if (d.blur > 0) { out = cnv(lw, H); const ox = out.getContext('2d'); ox.filter = `blur(${d.blur}px)`; ox.drawImage(raw, 0, 0); }
      return { ...d, c: out };
    });
  }
  // desenha céu+camadas+água em BUF e devolve BUF
  render(camX, t, o = {}) {
    const p = this.pal, x = BUF.getContext('2d'), wy = this.waterY;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    const g = x.createLinearGradient(0, 0, 0, wy);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.55, p.sky[1]); g.addColorStop(1, p.sky[2]);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const [sx, sy] = p.sunPos, scx = sx - camX * 0.05;
    const sg = x.createRadialGradient(scx, sy, 10, scx, sy, 700);
    sg.addColorStop(0, rgba(p.sun, 0.75)); sg.addColorStop(0.25, rgba(p.sun, 0.28)); sg.addColorStop(1, rgba(p.sun, 0));
    x.fillStyle = sg; x.fillRect(0, 0, W, H);
    if (o.sunDisk) { x.fillStyle = rgba(p.sun, 0.95); x.beginPath(); x.arc(scx, sy, o.sunDisk, 0, TAU); x.fill(); }
    if (o.extraSky) o.extraSky(x);
    this.layers.forEach((Ly, i) => {
      x.drawImage(Ly.c, -camX * Ly.depth - 100, 0);
      const fa = p.fogA[i] * (o.fog ?? 1) * (0.9 + 0.1 * Math.sin(t * 0.4 + i));
      if (fa > 0) {
        const fg = x.createLinearGradient(0, Ly.gy - 300, 0, Ly.gy + 10);
        fg.addColorStop(0, rgba(p.fog, 0)); fg.addColorStop(1, rgba(p.fog, fa));
        x.fillStyle = fg; x.fillRect(0, Ly.gy - 300, W, 320);
      }
      if (o.afterLayer) o.afterLayer(x, i);
    });
    if (o.rays !== false) rays(x, t, p.rayO[0] - camX * 0.05, p.rayO[1], o.rayA ?? 1, p.rayCol, o.rayBase ?? 1.98);
    if (o.water !== false) this.water(x, t, scx);
    return BUF;
  }
  water(x, t, sunX) {
    const p = this.pal, wy = this.waterY;
    for (let d = 0; d < H - wy; d += 3) {
      const srcY = wy - d * 0.92 - 3;
      const off = Math.sin(d * 0.07 + t * 1.6) * (0.6 + d * 0.011) + Math.sin(d * 0.23 - t * 2.3) * 0.5;
      if (srcY < 0) break;
      x.drawImage(BUF, 0, srcY, W, 3, off, wy + d, W, 3);
    }
    const g = x.createLinearGradient(0, wy, 0, H);
    g.addColorStop(0, rgba(p.water, 0.45)); g.addColorStop(1, rgba(p.water, 0.85));
    x.fillStyle = g; x.fillRect(0, wy, W, H - wy);
    x.fillStyle = rgba(p.glint, 1);
    const r = rng(91);
    for (let k = 0; k < 70; k++) {
      const d = Math.pow(r(), 1.6) * (H - wy), spread = 120 + d * 1.8;
      const gx = sunX + (r() - 0.5) * spread * 2, gw = 8 + r() * 40 * (1 + d / 200);
      x.globalAlpha = clamp((0.15 + 0.5 * Math.sin(t * (1.5 + r() * 2) + k)) * (1 - d / (H - wy)) * 0.8);
      x.fillRect(gx - gw / 2, wy + d, gw, 2);
    }
    x.globalAlpha = 1;
    x.fillStyle = 'rgba(255,255,255,0.10)'; x.fillRect(0, wy, W, 2);
  }
}

// ---------------------------------------------------------------- pântano visto de cima
class Swamp {
  constructor(seed) {
    const r = rng(seed); this.th = 1500;
    const th = this.th;
    const base = cnv(W, th), b = base.getContext('2d');
    b.fillStyle = '#2a6157'; b.fillRect(0, 0, W, th);
    const wrap = (fn) => { fn(0); fn(-th); fn(th); };
    for (let k = 0; k < 40; k++) {
      const x = r() * W, y = r() * th, rad = 120 + r() * 380, light = r() < 0.5;
      wrap(o => { const g = b.createRadialGradient(x, y + o, 0, x, y + o, rad); g.addColorStop(0, light ? 'rgba(110,170,140,0.28)' : 'rgba(0,20,18,0.30)'); g.addColorStop(1, 'rgba(0,0,0,0)'); b.fillStyle = g; b.fillRect(x - rad, y + o - rad, rad * 2, rad * 2); });
    }
    // detritos e folhas boiando
    for (let k = 0; k < 260; k++) {
      const x = r() * W, y = r() * th, l = 4 + r() * 14, a = r() * TAU;
      const col = ['#3f5634', '#4c5a36', '#35503a', '#55583a'][Math.floor(r() * 4)];
      wrap(o => { b.save(); b.translate(x, y + o); b.rotate(a); b.fillStyle = col; b.globalAlpha = 0.45 + r() * 0.3; b.beginPath(); b.ellipse(0, 0, l, l * 0.18, 0, 0, TAU); b.fill(); b.restore(); });
    }
    for (let k = 0; k < 18; k++) { // folhas de samambaia caídas
      const x = r() * W, y = r() * th, a = r() * TAU, s = 60 + r() * 90;
      wrap(o => { b.save(); b.globalAlpha = 0.5; b.strokeStyle = '#4d6a3a'; L.frond(b, x, y + o, a, s, s * 0.08, r, 0); b.restore(); });
    }
    this.base = base;
    // vegetação das margens (perto da câmera)
    const edge = cnv(W, th), e = edge.getContext('2d');
    const crown = (cx, cy, rad, col) => {
      e.strokeStyle = col; e.fillStyle = col; e.lineCap = 'round';
      for (let k = 0; k < 9; k++) { // ramos dicotômicos vistos de cima
        const a = k / 9 * TAU + r() * 0.3;
        const br = (x0, y0, aa, len, w, d) => {
          const x1 = x0 + Math.cos(aa) * len, y1 = y0 + Math.sin(aa) * len;
          e.lineWidth = w; e.beginPath(); e.moveTo(x0, y0); e.lineTo(x1, y1); e.stroke();
          if (d === 0) { e.lineWidth = Math.max(1, w * 0.5); e.beginPath(); for (let j = 0; j < 14; j++) { const q = aa + (r() - 0.5) * 2.6, ll = len * (0.5 + r() * 0.6); e.moveTo(x1, y1); e.lineTo(x1 + Math.cos(q) * ll, y1 + Math.sin(q) * ll); } e.stroke(); return; }
          br(x1, y1, aa - 0.35, len * 0.8, w * 0.7, d - 1); br(x1, y1, aa + 0.35, len * 0.8, w * 0.7, d - 1);
        };
        br(cx, cy, a, rad * 0.32, rad * 0.06, 2);
      }
      e.beginPath(); e.arc(cx, cy, rad * 0.12, 0, TAU); e.fill();
    };
    const whorl = (cx, cy, rad, col) => {
      e.strokeStyle = col; e.lineWidth = 3;
      e.beginPath();
      for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; e.moveTo(cx, cy); e.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); }
      e.stroke(); e.fillStyle = col; e.beginPath(); e.arc(cx, cy, 8, 0, TAU); e.fill();
    };
    const items = [];
    for (let k = 0; k < 9; k++) items.push(['c', -60 + r() * 260, (k + r() * 0.5) / 9 * th, 260 + r() * 160]);
    for (let k = 0; k < 9; k++) items.push(['c', W + 60 - r() * 260, (k + r() * 0.5) / 9 * th, 260 + r() * 160]);
    for (let k = 0; k < 10; k++) items.push(['w', r() < 0.5 ? 120 + r() * 250 : W - 120 - r() * 250, r() * th, 50 + r() * 50]);
    for (let k = 0; k < 14; k++) items.push(['f', r() < 0.5 ? r() * 200 : W - r() * 200, r() * th, 180 + r() * 140]);
    for (const it of items) {
      const col = ['#0b201a', '#10291f', '#0d241c'][Math.floor(r() * 3)];
      wrapDraw(th, o => {
        if (it[0] === 'c') crown(it[1], it[2] + o, it[3], col);
        else if (it[0] === 'w') whorl(it[1], it[2] + o, it[3], col);
        else { e.strokeStyle = col; L.frond(e, it[1], it[2] + o, it[1] < W / 2 ? r() * 1.2 - 0.6 : Math.PI + r() * 1.2 - 0.6, it[3], it[3] * 0.09, r, 0.05); }
      });
    }
    const edgeB = cnv(W, th), eb = edgeB.getContext('2d'); eb.filter = 'blur(2.5px)'; eb.drawImage(edge, 0, 0);
    this.edge = edgeB;
    const sh = cnv(W, th), shx = sh.getContext('2d'); shx.filter = 'blur(10px) brightness(0)'; shx.drawImage(edge, 0, 0);
    this.edgeShadow = sh;
  }
  water(ctx, scroll, t, dark = 0) {
    const th = this.th, y0 = ((scroll * 0.55) % th + th) % th;
    ctx.drawImage(this.base, 0, y0 - th); ctx.drawImage(this.base, 0, y0);
    // manchas de luz (cáusticas)
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    const r = rng(5);
    for (let k = 0; k < 7; k++) {
      const x = r() * W + Math.sin(t * 0.3 + k) * 80, y = (((r() * th + scroll * 0.55) % th) + th) % th - 200, rad = 200 + r() * 200;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, `rgba(255,230,160,${0.06 + 0.03 * Math.sin(t + k)})`); g.addColorStop(1, 'rgba(255,230,160,0)');
      ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    ctx.restore();
    // ondinhas
    const rr = rng(8);
    ctx.save(); ctx.strokeStyle = 'rgba(200,240,220,0.35)';
    for (let k = 0; k < 10; k++) {
      const per = 3 + rr() * 3, ph = rr() * per, lt = ((t + ph) % per) / per;
      const x = 300 + rr() * (W - 600), y = (((rr() * th + scroll * 0.55) % th) + th) % th - 200;
      ctx.globalAlpha = (1 - lt) * 0.6; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, y, 10 + lt * 90, (10 + lt * 90) * 0.8, 0, 0, TAU); ctx.stroke();
    }
    ctx.restore();
    if (dark > 0) { ctx.fillStyle = `rgba(0,8,8,${dark})`; ctx.fillRect(0, 0, W, H); }
  }
  edges(ctx, scroll, a = 1) {
    const th = this.th, y0 = ((scroll) % th + th) % th;
    ctx.save(); ctx.globalAlpha = 0.45 * a;
    ctx.drawImage(this.edgeShadow, 50, y0 - th + 40); ctx.drawImage(this.edgeShadow, 50, y0 + 40);
    ctx.globalAlpha = a;
    ctx.drawImage(this.edge, 0, y0 - th); ctx.drawImage(this.edge, 0, y0);
    ctx.restore();
  }
}
function wrapDraw(th, fn) { fn(0); fn(-th); fn(th); }

// ---------------------------------------------------------------- recursos pré-renderizados
const forestDawn = new Forest(PAL.dawn, 11, 900, {
  2: [{ type: 'L', x: 1560, h: 760, w: 26, id: 'lepi' }],
  1: [{ type: 'F', x: 2050, h: 600, w: 16, id: 'fern' }],
});
const forestSunset = new Forest(PAL.sunset, 23, 600);
const swamp = new Swamp(4);

function grid(ctx, col = 'rgba(255,255,255,0.045)', step = 48) {
  ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = 0; x <= W; x += step) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
  for (let y = 0; y <= H; y += step) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
  ctx.stroke();
}
function panelBg(ctx, c0 = '#12322f', c1 = '#071513') {
  const g = ctx.createRadialGradient(W / 2, H * 0.42, 50, W / 2, H / 2, 1250);
  g.addColorStop(0, c0); g.addColorStop(1, c1);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  grid(ctx);
}
function bigText(ctx, text, x, y, size, a, o = {}) {
  if (a <= 0.001) return;
  ctx.save(); ctx.globalAlpha = a;
  ctx.font = `${o.weight || 900} ${size}px Inter Display`; ctx.textAlign = o.align || 'center'; ctx.textBaseline = 'middle';
  if (o.spacing) ctx.letterSpacing = o.spacing + 'px';
  ctx.shadowColor = o.shadow || 'rgba(0,0,0,0.55)'; ctx.shadowBlur = o.blur ?? 30; ctx.shadowOffsetY = 4;
  ctx.fillStyle = o.col || '#fff'; ctx.fillText(text, x, y);
  ctx.restore();
}

// ================================================================= CENAS
const S = {};

// 1. Abertura
S.intro = (ctx, t, sc) => {
  const lt = t - sc.start;
  const camX = 60 + lt * 14;
  const buf = forestDawn.render(camX, t, {});
  const z = lerp(1.07, 1.0, ease.out(prog(lt, 0, sc.end - sc.start)));
  ctx.save(); ctx.translate(W / 2, H * 0.45); ctx.scale(z, z); ctx.translate(-W / 2, -H * 0.45);
  ctx.drawImage(buf, 0, 0);
  // Meganeura distante cruzando o céu
  const fp = prog(t, 3.2, 7.6);
  if (fp > 0 && fp < 1) {
    const fx = lerp(-80, W + 80, fp), fy = 300 - Math.sin(fp * Math.PI) * 90;
    L.drawFly(ctx, { x: fx, y: fy, ang: -0.15 + Math.cos(fp * Math.PI) * 0.25, s: 0.42, t, flap: 4, amp: 0.7, mode: 'sil', sil: '#0b1d1a', wingAlpha: 0.6 });
  }
  ctx.restore();
  spores(ctx, t, 90, 1, 1, PAL.dawn.spore);
  // título
  const ta = fadeIO(t, 0.5, 6.9, 1.0, 0.7);
  const sp = lerp(30, 6, ease.out(prog(t, 0.5, 2.6)));
  ctx.save(); const vg = ctx.createLinearGradient(0, 160, 0, 560); vg.addColorStop(0, `rgba(4,16,16,${0.5 * ta})`); vg.addColorStop(1, 'rgba(4,16,16,0)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, 560); ctx.restore();
  bigText(ctx, 'INSETOS GIGANTES', W / 2, 330, 148, ta, { spacing: sp, col: '#fff8e6' });
  const sa = fadeIO(t, 1.5, 6.9, 0.8, 0.7);
  ctx.save(); ctx.globalAlpha = sa; ctx.fillStyle = '#ffcc4d'; ctx.fillRect(W / 2 - 120 * ease.out(prog(t, 1.5, 2.4)), 425, 240 * ease.out(prog(t, 1.5, 2.4)), 5); ctx.restore();
  bigText(ctx, 'Carbonífero  ·  há cerca de 300 milhões de anos', W / 2, 482, 46, sa, { weight: 600, col: '#f3ead2', blur: 16 });
};

// 2. Floresta do Carbonífero
S.forest = (ctx, t, sc) => {
  const lt = t - sc.start, dur = sc.end - sc.start;
  const camX = lerp(160, 760, ease.inOut(prog(lt, 0, dur + 0.6)));
  ctx.drawImage(forestDawn.render(camX, t, {}), 0, 0);
  spores(ctx, t, 80, 2, 1, PAL.dawn.spore);
  const a0 = fadeIO(t, wt(1, 'período') - 0.3, sc.end + 0.2, 0.5, 0.5);
  chip(ctx, 80, 80, 'PERÍODO CARBONÍFERO', a0, { size: 40, sub: 'de 359 a 299 milhões de anos atrás' });
  const hz = forestDawn.hero.lepi, hx = hz.x - camX * hz.depth - 100;
  const t30 = wt(1, 'passam dos 30');
  const topY = hz.res.crownY - 10;
  dimV(ctx, hx + 150, topY, hz.gy, 'mais de 30 m', fadeIO(t, t30 - 0.3, sc.end + 0.2, 0.3, 0.4), prog(t, t30 - 0.3, t30 + 0.9));
  const fz = forestDawn.hero.fern, fx = fz.x - camX * fz.depth - 100;
  const tf = wt(1, 'samambaias');
  const fa = fadeIO(t, tf - 0.2, sc.end + 0.2, 0.4, 0.4);
  if (fa > 0) {
    ctx.save(); ctx.globalAlpha = fa; ctx.strokeStyle = '#ffcc4d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(fx, fz.gy - fz.h * 0.48 * 0.7); ctx.lineTo(fx - 30, 420); ctx.stroke();
    ctx.fillStyle = '#ffcc4d'; ctx.beginPath(); ctx.arc(fx, fz.gy - fz.h * 0.48 * 0.7, 7, 0, TAU); ctx.fill(); ctx.restore();
    chip(ctx, fx - 30, 330, 'samambaias gigantes', fa, { size: 34, align: 'center' });
  }
};

// 3. Sobrevoo da Meganeura (vista de cima)
S.flyby = (ctx, t, sc) => {
  const lt = t - sc.start;
  const scroll = lt * 150;
  const ts = wt(2, 'uma sombra') - 0.1, T0 = ls(3) - 1.1, T1 = ls(3) + 0.7;
  // chacoalhar de câmera após a sombra
  const sh = Math.max(0, 1 - Math.abs(t - (ts + 0.9)) / 0.7);
  const shx = Math.sin(t * 47) * 7 * sh, shy = Math.cos(t * 39) * 6 * sh;
  ctx.save(); ctx.translate(shx, shy);
  swamp.water(ctx, scroll, t);
  // sombra passando
  const sp = prog(t, ts, ts + 1.6);
  if (sp > 0 && sp < 1) {
    const x = lerp(150, 1850, ease.inOut(sp)), y = lerp(1350, -350, ease.inOut(sp));
    L.flyShadow(ctx, { x, y, ang: Math.atan2(-1700, 1700), s: 6.2, t, flap: 2.6, amp: 0.6 }, 0.5);
  }
  // Meganeura
  let fx = 960, fy = 600;
  const ep = ease.out(prog(t, T0, T1));
  fy = lerp(1600, 600, ep) + Math.sin(t * 0.9) * 14;
  fx = 960 + Math.sin(t * 0.7) * 22 + (1 - ep) * 120;
  const tDim = wt(3, 'asas de até');
  const glide = prog(t, T1 + 0.4, T1 + 1.4) * (1 - prog(t, sc.end - 1.5, sc.end));
  const amp = lerp(0.65, 0.07, glide) + (t > tDim - 0.5 ? 0 : 0);
  const fo = { x: fx, y: fy, ang: -Math.PI / 2 + Math.sin(t * 1.1) * 0.05, s: 4.3, t, flap: 2.8, amp };
  if (t > T0) {
    L.flyShadow(ctx, { ...fo, x: fx + 110, y: fy + 90, s: 4.1 }, 0.32);
  }
  swamp.edges(ctx, scroll);
  if (t > T0) L.drawFly(ctx, fo);
  ctx.restore();
  // rótulos
  const tn = wt(3, 'Meganeura') - 0.1;
  chip(ctx, 90, 90, 'Meganeura monyi', fadeIO(t, tn, sc.end + 0.2, 0.4, 0.4), { size: 46, italic: true, sub: 'grupo extinto, parente das libélulas' });
  const da = fadeIO(t, tDim - 0.2, sc.end + 0.2, 0.3, 0.4);
  dimH(ctx, fx - 97 * 4.3, fx + 97 * 4.3, fy - 40 * 4.3, 'até 70 cm', da, prog(t, tDim - 0.2, tDim + 0.8));
};

// 4. Comparação de escala
function ruler(ctx, x0, x1, y, cm, a) {
  if (a <= 0) return;
  const pxcm = (x1 - x0) / cm;
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = '#e9d9a8'; rrect(ctx, x0 - 30, y, x1 - x0 + 60, 70, 8); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x0 - 30, y + 58, x1 - x0 + 60, 12);
  ctx.strokeStyle = '#3a2c18'; ctx.fillStyle = '#3a2c18'; ctx.lineWidth = 2;
  ctx.font = '700 24px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.beginPath();
  for (let c = 0; c <= cm; c++) {
    const x = x0 + c * pxcm, l = c % 10 === 0 ? 30 : c % 5 === 0 ? 20 : 11;
    ctx.moveTo(x, y); ctx.lineTo(x, y + l);
  }
  ctx.stroke();
  for (let c = 0; c <= cm; c += 10) ctx.fillText(String(c), x0 + c * pxcm, y + 34);
  ctx.textAlign = 'right'; ctx.font = '700 22px Inter'; ctx.fillText('cm', x1 + 24, y + 6);
  ctx.restore();
}
S.scale = (ctx, t, sc) => {
  const lt = t - sc.start;
  panelBg(ctx, '#16403a', '#06110f');
  const x0 = 170, x1 = 1750, cm = 100, pxcm = (x1 - x0) / cm, ry = 770;
  ruler(ctx, x0, x1, ry, cm, ease.out(prog(lt, 0.0, 0.6)));
  const span = 195;
  const mS = 70 * pxcm / span, mX = x0 + 35 * pxcm, mY = 380;
  const ma = ease.out(prog(lt, 0.1, 0.8));
  L.drawFly(ctx, { x: mX, y: mY + (1 - ma) * 40, ang: -Math.PI / 2, s: mS, t, flap: 0.6, amp: 0.05, alpha: ma });
  const dashed = (x, y0, y1, a) => { ctx.save(); ctx.globalAlpha = a; ctx.setLineDash([10, 10]); ctx.strokeStyle = 'rgba(255,204,77,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.restore(); };
  const d1 = prog(lt, 0.6, 1.4);
  dashed(x0, 180, ry, d1 * ma); dashed(x0 + 70 * pxcm, 180, ry, d1 * ma);
  dimH(ctx, x0, x0 + 70 * pxcm, 180, '70 cm', ma, d1);
  const tm = wt(4, 'a maior libélula') - 0.2;
  const pa = prog(t, tm, tm + 0.6), ps = ease.outBack(pa);
  const nS = 20 * pxcm / span, nX = x0 + 85 * pxcm;
  if (pa > 0) L.drawFly(ctx, { x: nX, y: mY, ang: -Math.PI / 2, s: nS * Math.max(0.01, ps), t, flap: 1, amp: 0.08, style: 'modern', alpha: clamp(pa * 2) });
  const d2 = prog(t, wt(4, 'mal chega') - 0.3, wt(4, 'mal chega') + 0.5);
  dashed(x0 + 75 * pxcm, 300, ry, d2); dashed(x0 + 95 * pxcm, 300, ry, d2);
  dimH(ctx, x0 + 75 * pxcm, x0 + 95 * pxcm, 300, '~20 cm', clamp(pa * 2), d2, '#7fd6ff', { size: 40, lw: 3 });
  chip(ctx, nX, 470, 'maior libélula atual', fadeIO(t, tm + 0.3, sc.end + 0.3, 0.4, 0.3), { size: 28, align: 'center', accent: '#7fd6ff' });
  chip(ctx, 80, 72, 'Meganeura', ma * (1 - prog(lt, 30, 31)), { size: 34, italic: true, sub: 'há ~300 milhões de anos' });
};

// 5. A pergunta
S.question = (ctx, t, sc) => {
  const lt = t - sc.start;
  const scroll = 1800 + lt * 60;
  swamp.water(ctx, scroll, t, 0.25);
  const fx = 720 + Math.sin(t * 0.6) * 20, fy = 560 + Math.sin(t * 0.9) * 16;
  const fo = { x: fx, y: fy, ang: -Math.PI / 2 + Math.sin(t * 0.5) * 0.12, s: 4.0, t, flap: 3, amp: 0.55 };
  L.flyShadow(ctx, { ...fo, x: fx + 100, y: fy + 80 }, 0.3);
  swamp.edges(ctx, scroll * 1.6);
  L.drawFly(ctx, fo);
  ctx.fillStyle = 'rgba(0,10,10,0.25)'; ctx.fillRect(0, 0, W, H);
  const tq = wt(5, 'Mas como') + 0.4, tair = wt(5, 'próprio ar') - 0.4;
  const qa = fadeIO(t, tq, tair + 0.5, 0.5, 0.6);
  const bob = Math.sin(t * 2.2) * 10;
  bigText(ctx, '?', 1440, 470 + bob, 420 * (0.85 + 0.15 * ease.outBack(prog(t, tq, tq + 0.6))), qa, { col: '#ffcc4d', blur: 50, shadow: 'rgba(255,170,40,0.45)' });
  const oa = prog(t, tair, tair + 0.8);
  if (oa > 0) {
    const r = rng(12);
    for (let k = 0; k < 46; k++) {
      const x = (r() * W + t * (20 + r() * 30)) % W, y = r() * H + Math.sin(t + k) * 20, rad = 7 + r() * 8;
      o2mol(ctx, x, y, rad, oa * (0.35 + r() * 0.4));
    }
    bigText(ctx, 'O₂', 1440, 470 + bob, 260 * (0.8 + 0.2 * ease.outBack(oa)), oa, { col: '#7fe0ff', blur: 60, shadow: 'rgba(80,200,255,0.6)' });
  }
};

// 6. Oxigênio: Carbonífero x hoje
function gauge(ctx, cx, cy, R, pct, col, label, sub, a, shown) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 48;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
  if (pct > 0.001) {
    ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 30;
    ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + TAU * pct / 100); ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 150px Inter Display'; ctx.fillText(`${Math.round(shown)}%`, cx, cy - 12);
  ctx.font = '600 34px Inter'; ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillText(sub, cx, cy + 78);
  ctx.font = '800 50px Inter Display'; ctx.fillStyle = col; ctx.fillText(label, cx, cy - R - 92);
  ctx.restore();
}
S.oxygen = (ctx, t, sc) => {
  const lt = t - sc.start;
  panelBg(ctx, '#123632', '#050f0e');
  const lg = ctx.createLinearGradient(0, 0, W, 0); lg.addColorStop(0, 'rgba(255,170,60,0.10)'); lg.addColorStop(0.5, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(80,200,255,0.10)');
  ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(W / 2, 120); ctx.lineTo(W / 2, 880); ctx.stroke();
  const r = rng(31);
  const mols = (n, xa, xb, a) => { for (let k = 0; k < n; k++) { const bx = r(), by = r(), ph = r() * TAU, s = 9 + r() * 6; const x = lerp(xa, xb, (bx + 0.03 * Math.sin(t * 0.6 + ph)) % 1), y = lerp(80, 900, (by + t * 0.01 * (1 + bx)) % 1); o2mol(ctx, x, y, s, a * (0.22 + 0.25 * by)); } };
  const tl = wt(6, 'pode ter chegado') - 0.2, tr = wt(6, 'Hoje') - 0.2;
  mols(35, 40, W / 2 - 40, ease.out(prog(t, tl, tl + 1.2)));
  mols(21, W / 2 + 40, W - 40, ease.out(prog(t, tr, tr + 1.0)));
  const a = ease.out(prog(lt, 0, 0.6));
  const pl = 35 * ease.inOut(prog(t, tl, tl + 1.8)), pr = 21 * ease.inOut(prog(t, tr, tr + 1.4));
  gauge(ctx, 560, 500, 230, pl, '#ffb547', 'CARBONÍFERO', 'de oxigênio no ar', a, pl);
  gauge(ctx, 1360, 500, 230, pr, '#5fd0ff', 'HOJE', 'de oxigênio no ar', a * (0.45 + 0.55 * prog(t, tr - 0.4, tr + 0.2)), pr);
  bigText(ctx, '(estimativa)', 560, 820, 26, a * prog(t, tl + 1.2, tl + 2), { weight: 500, col: 'rgba(255,255,255,0.6)', blur: 0 });
};

// 7. Traqueias
const TRACH = (() => {
  const seg = 10, paths = [], tubes = [];
  const hw = i => lerp(3.3, 1.9, i / 9);
  // troncos principais
  for (const s of [1, -1]) tubes.push([[-60, s * 1.1], [-30, s * 1.5], [0, s * 2.2], [8, s * 2.6], [15, s * 1.6], [19, s * 3.5]]);
  // ramos dos espiráculos
  const spir = [];
  for (let i = 0; i < 8; i++) {
    const x = -3 - (i + 0.5) * 5.8;
    for (const s of [1, -1]) { const y = s * (hw(i) - 0.5); spir.push([x, y]); tubes.push([[x, y], [x + 0.6, s * 1.3]]); paths.push([[x - 2, s * (hw(i) + 5)], [x, y], [x + 0.6, s * 1.3], [x + 0.6 + (Math.random() < 0.5 ? 6 : -6), s * 1.3]]); }
  }
  for (const [x, sy] of [[1, 6.8], [9, 6.3]]) for (const s of [1, -1]) { spir.push([x, s * sy]); tubes.push([[x, s * sy], [x + 1, s * 2.4]]); paths.push([[x - 2, s * (sy + 6)], [x, s * sy], [x + 1, s * 2.4], [x + 6, s * 2.4]]); }
  // traqueíolas
  const tr = rng(4), twigs = [];
  for (let k = 0; k < 90; k++) {
    const x = lerp(-58, 14, tr()), s = tr() < 0.5 ? 1 : -1, y0 = s * (x > -3 ? 2.4 : 1.3);
    const lim = x > -3 ? 6 : lerp(3.1, 1.8, clamp((-3 - x) / 55)) - 0.4;
    const y1 = s * lerp(Math.abs(y0), lim, 0.5 + tr() * 0.5);
    twigs.push([[x, y0], [x + (tr() - 0.5) * 3, y1]]);
  }
  return { paths, tubes, spir, twigs, hw };
})();
function bodyOutline(ctx) {
  ctx.beginPath();
  for (let i = 9; i >= 0; i--) { const x0 = -3 - i * 5.8, hw = TRACH.hw(i); ctx.moveTo(x0 - 2.9 + 3.4, 0); ctx.ellipse(x0 - 2.9, 0, 3.4, hw, 0, 0, TAU); }
  ctx.moveTo(15.5, 0); ctx.ellipse(5, 0, 10.5, 7.2, 0, 0, TAU);
  ctx.moveTo(21.6, 0); ctx.ellipse(17, 0, 4.6, 7.4, 0, 0, TAU);
}
S.trachea = (ctx, t, sc) => {
  const lt = t - sc.start;
  panelBg(ctx, '#0f2e33', '#040c0e');
  const t2 = wt(7, 'Eles respiram') - 0.3;
  // fase 1: sem pulmões
  const p1 = 1 - prog(t, t2 - 0.2, t2 + 0.4);
  if (p1 > 0) {
    ctx.save(); ctx.globalAlpha = p1 * ease.out(prog(lt, 0, 0.5));
    ctx.translate(W / 2, 470); ctx.scale(1.25, 1.25);
    ctx.strokeStyle = '#ff9aa8'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(255,120,140,0.15)';
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(s * 30, -120);
      ctx.bezierCurveTo(s * 150, -150, s * 200, 60, s * 170, 140);
      ctx.bezierCurveTo(s * 140, 190, s * 40, 170, s * 30, 100); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, -230); ctx.lineTo(0, -140); ctx.moveTo(0, -140); ctx.lineTo(-30, -110); ctx.moveTo(0, -140); ctx.lineTo(30, -110); ctx.stroke();
    const xp = ease.out(prog(lt, 0.6, 1.2));
    ctx.strokeStyle = '#ff4d4d'; ctx.lineWidth = 22;
    ctx.beginPath(); ctx.moveTo(-230, -230); ctx.lineTo(-230 + 460 * xp, -230 + 460 * xp); ctx.stroke();
    const xp2 = ease.out(prog(lt, 0.9, 1.5));
    ctx.beginPath(); ctx.moveTo(230, -230); ctx.lineTo(230 - 460 * xp2, -230 + 460 * xp2); ctx.stroke();
    ctx.restore();
    bigText(ctx, 'insetos não têm pulmões', W / 2, 830, 54, p1 * prog(lt, 0.8, 1.3), { weight: 800, col: '#ffd2d8' });
  }
  // fase 2: raio-x
  const p2 = prog(t, t2, t2 + 0.7);
  if (p2 > 0) {
    const S0 = 13.5, cx = 1060, cy = 500;
    ctx.save(); ctx.globalAlpha = p2;
    ctx.translate(cx, cy); ctx.scale(S0, S0);
    // asas fantasmas
    ctx.save(); ctx.globalAlpha = p2 * 0.13; ctx.scale(1 / S0, 1 / S0);
    L.drawFly(ctx, { x: 0, y: 0, ang: 0, s: S0, t: 0, amp: 0, mode: 'sil', wingAlpha: 1, sil: '#8fe8d8' });
    ctx.restore();
    bodyOutline(ctx); ctx.fillStyle = 'rgba(20,70,70,0.55)'; ctx.fill();
    ctx.lineWidth = 0.22; ctx.strokeStyle = 'rgba(150,255,235,0.55)'; ctx.stroke();
    const draw = (pl, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); pl.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); };
    const gp = prog(t, t2 + 0.2, wt(7, 'as traqueias') + 0.6);
    ctx.save();
    ctx.beginPath(); ctx.rect(-70, -40, 90 * gp + 1, 80); ctx.clip();
    for (const tw of TRACH.twigs) draw(tw, 0.18, 'rgba(120,230,255,0.55)');
    for (const tb of TRACH.tubes) draw(tb, 0.55, '#7fe6ff');
    ctx.restore();
    for (const [x, y] of TRACH.spir) { ctx.fillStyle = '#ffcc4d'; ctx.beginPath(); ctx.arc(x, y, 0.75, 0, TAU); ctx.fill(); ctx.fillStyle = '#3a2a00'; ctx.beginPath(); ctx.arc(x, y, 0.35, 0, TAU); ctx.fill(); }
    // fluxo de oxigênio
    const fa = prog(t, t2 + 0.6, t2 + 1.4);
    if (fa > 0) {
      const r = rng(9);
      for (let k = 0; k < 70; k++) {
        const pth = TRACH.paths[Math.floor(r() * TRACH.paths.length)];
        const segL = []; let tot = 0; for (let i = 1; i < pth.length; i++) { const d = Math.hypot(pth[i][0] - pth[i - 1][0], pth[i][1] - pth[i - 1][1]); segL.push(d); tot += d; }
        const u = ((t * 0.32 + r()) % 1), dd = u * tot;
        let acc = 0, px = pth[0][0], py = pth[0][1];
        for (let i = 0; i < segL.length; i++) { if (dd <= acc + segL[i]) { const f = (dd - acc) / segL[i]; px = lerp(pth[i][0], pth[i + 1][0], f); py = lerp(pth[i][1], pth[i + 1][1], f); break; } acc += segL[i]; }
        ctx.globalAlpha = p2 * fa * Math.min(1, u * 6) * (1 - Math.pow(u, 4));
        ctx.fillStyle = '#bff3ff'; ctx.beginPath(); ctx.arc(px, py, 0.42, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = p2;
    }
    ctx.restore();
    // rótulos
    const sp = TRACH.spir[6];
    const lx = cx + sp[0] * S0, ly = cy + sp[1] * S0;
    const ta = fadeIO(t, wt(7, 'Eles respiram'), sc.end + 0.3, 0.4, 0.4);
    if (ta > 0) { ctx.save(); ctx.globalAlpha = ta; ctx.strokeStyle = '#ffcc4d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx - 60, ly + 150); ctx.stroke(); ctx.restore(); }
    chip(ctx, lx - 60, ly + 150, 'espiráculos', ta, { size: 32, align: 'center', sub: 'entradas de ar' });
    const tt = wt(7, 'as traqueias') - 0.1, ta2 = fadeIO(t, tt, sc.end + 0.3, 0.4, 0.4);
    const qx = cx + (-20) * S0, qy = cy + (-1.4) * S0;
    if (ta2 > 0) { ctx.save(); ctx.globalAlpha = ta2; ctx.strokeStyle = '#7fe6ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(qx + 40, 230); ctx.stroke(); ctx.restore(); }
    chip(ctx, qx + 40, 150, 'traqueias', ta2, { size: 34, align: 'center', accent: '#7fe6ff', sub: 'tubos que levam o ar' });
  }
};

// 8. Difusão: alcance do oxigênio
S.diffusion = (ctx, t, sc) => {
  const lt = t - sc.start;
  panelBg(ctx, '#10302f', '#040d0c');
  const rows = [
    { y: 330, pct: '21%', name: 'Ar de hoje', reach: 0.4, col: '#5fd0ff', s: 1.05, delay: 0.4 },
    { y: 680, pct: '35%', name: 'Ar do Carbonífero', reach: 0.86, col: '#ffb547', s: 2.25, delay: 1.0 },
  ];
  const x0 = 200, x1 = 1300, th = 54;
  for (const rw of rows) {
    const a = ease.out(prog(lt, rw.delay - 0.4, rw.delay + 0.2));
    if (a <= 0) continue;
    const gr = ease.inOut(prog(lt, rw.delay, rw.delay + 2.2));
    const rx = x0 + (x1 - x0) * rw.reach * gr;
    ctx.save(); ctx.globalAlpha = a;
    ctx.font = '800 44px Inter Display'; ctx.fillStyle = rw.col; ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
    ctx.fillText(`${rw.name} · ${rw.pct} de O₂`, x0, rw.y - th / 2 - 22);
    // tubo
    rrect(ctx, x0, rw.y - th / 2, x1 - x0, th, th / 2); ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
    ctx.save(); rrect(ctx, x0, rw.y - th / 2, x1 - x0, th, th / 2); ctx.clip();
    const g = ctx.createLinearGradient(x0, 0, rx + 1, 0); g.addColorStop(0, rgba(rw.col, 0.95)); g.addColorStop(0.75, rgba(rw.col, 0.45)); g.addColorStop(1, rgba(rw.col, 0));
    ctx.fillStyle = g; ctx.fillRect(x0, rw.y - th / 2, rx - x0 + 1, th);
    const r = rng(rw.y);
    for (let k = 0; k < 40; k++) {
      const u = (t * (0.25 + r() * 0.2) + r()) % 1, px = x0 + (rx - x0 + 40) * u, py = rw.y + (r() - 0.5) * th * 0.7;
      if (px > rx + 20) continue;
      o2mol(ctx, px, py, 6, (1 - u) * 0.9, '#ffffff');
    }
    ctx.restore();
    // marcador de alcance
    ctx.strokeStyle = rw.col; ctx.lineWidth = 4; ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.moveTo(rx, rw.y - th); ctx.lineTo(rx, rw.y + th); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = '600 28px Inter'; ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    if (gr > 0.6) ctx.fillText('alcance do O₂', rx, rw.y + th + 6);
    ctx.restore();
    // inseto proporcional
    const ip = ease.outBack(prog(lt, rw.delay + 1.6, rw.delay + 2.4));
    if (ip > 0) L.drawFly(ctx, { x: 1620, y: rw.y + 10, ang: -Math.PI / 2, s: rw.s * ip, t, flap: 2.5, amp: 0.35, alpha: a });
  }
  const tb = wt(8, 'maior o corpo') - 0.2;
  chip(ctx, 1620, 870, 'mais O₂ = corpo maior', fadeIO(t, tb, sc.end + 0.3, 0.4, 0.3), { size: 32, align: 'center' });
};

// 9. Florestas, oxigênio e carvão
const COALDEFS = [['L', 400, 20], ['C', 330, 18], ['S', 370, 18], ['L', 430, 21], ['F', 290, 16]];
function coalTree(ctx, k, x, gy, col, bark) {
  const r = rng(100 + k);
  const defs = COALDEFS;
  const [ty, h, w] = defs[k];
  if (ty === 'L') L.lepido(ctx, x, gy, h, w, col, r, { bark, depth: 4 });
  else if (ty === 'C') L.calamites(ctx, x, gy, h, w, col, r, { bark });
  else if (ty === 'S') L.sigillaria(ctx, x, gy, h, w, col, r, { bark, fork: true });
  else L.treefern(ctx, x, gy, h, w, col, r, { bark });
  return h;
}
S.coal = (ctx, t, sc) => {
  const lt = t - sc.start, gy = 600;
  const tb = wt(9, 'e muita madeira') - 0.2, tC = ls(10) - 0.2;
  // céu
  const g = ctx.createLinearGradient(0, 0, 0, gy); g.addColorStop(0, '#1a5560'); g.addColorStop(0.7, '#9fb79a'); g.addColorStop(1, '#efcf8c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, gy);
  const sg = ctx.createRadialGradient(1650, 120, 10, 1650, 120, 500); sg.addColorStop(0, 'rgba(255,240,190,0.9)'); sg.addColorStop(0.2, 'rgba(255,240,190,0.3)'); sg.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = sg; ctx.fillRect(0, 0, W, gy);
  ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(1650, 120, 46, 0, TAU); ctx.fill();
  // subsolo
  const sink = ease.inOut(prog(t, tb + 1.3, tb + 4.2));
  const comp = ease.inOut(prog(t, tC, tC + 2.2));
  const peatTop = lerp(gy + 8, 765, sink), peatH = lerp(80, 40, comp);
  const ug = ctx.createLinearGradient(0, gy, 0, H); ug.addColorStop(0, '#4a3624'); ug.addColorStop(1, '#1f150c');
  ctx.fillStyle = ug; ctx.fillRect(0, gy, W, H - gy);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2;
  for (let y = 880; y < H; y += 46) { ctx.beginPath(); for (let x = 0; x <= W; x += 60) ctx.lineTo(x, y + Math.sin(x * 0.006 + y) * 6); ctx.stroke(); }
  // sedimentos acima da turfa
  if (sink > 0) {
    const cols = ['#b49866', '#9a7c50', '#c2a674', '#8d6e46', '#a88a5c'];
    const n = 5, top = gy + 6, hgt = peatTop - top;
    for (let i = 0; i < n; i++) {
      const y0 = top + hgt * i / n, y1 = top + hgt * (i + 1) / n;
      ctx.fillStyle = cols[i]; ctx.beginPath(); ctx.moveTo(0, y1);
      for (let x = 0; x <= W; x += 80) ctx.lineTo(x, y0 + Math.sin(x * 0.004 + i * 2) * 4);
      ctx.lineTo(W, y1); ctx.closePath(); ctx.fill();
    }
  }
  // camada de turfa → carvão
  const fallDone = prog(t, tb + 0.9, tb + 1.6);
  if (fallDone > 0) {
    const pc = comp;
    const pg = ctx.createLinearGradient(0, peatTop, 0, peatTop + peatH);
    pg.addColorStop(0, L.mixc('#6b4a2a', '#1a1a1c', pc)); pg.addColorStop(1, L.mixc('#3d2914', '#050506', pc));
    ctx.globalAlpha = fallDone; ctx.fillStyle = pg; ctx.fillRect(0, peatTop, W, peatH);
    // troncos dentro da turfa
    if (pc < 1) {
      ctx.globalAlpha = fallDone * (1 - pc);
      const r = rng(55);
      for (let k = 0; k < 16; k++) {
        const x = r() * W, l = 160 + r() * 260, hh = peatH * (0.25 + r() * 0.25), y = peatTop + peatH * (0.2 + r() * 0.6);
        ctx.fillStyle = r() < 0.5 ? '#7a5532' : '#5a3c20'; rrect(ctx, x - l / 2, y - hh / 2, l, hh, hh / 2); ctx.fill();
        ctx.strokeStyle = 'rgba(30,18,8,0.6)'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    if (pc > 0.3) { // brilho do carvão
      ctx.globalAlpha = (pc - 0.3) / 0.7;
      const r = rng(66);
      for (let k = 0; k < 60; k++) { const x = r() * W, y = peatTop + r() * peatH; ctx.fillStyle = `rgba(200,210,230,${0.25 + 0.5 * Math.max(0, Math.sin(t * 3 + k))})`; ctx.fillRect(x, y, 8 + r() * 20, 2); }
    }
    ctx.globalAlpha = 1;
  }
  // superfície (lâmina d'água do pântano)
  ctx.fillStyle = '#1f4a45'; ctx.fillRect(0, gy - 6, W, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(0, gy - 6, W, 2);
  // árvores
  const xs = [330, 690, 1030, 1360, 1660];
  const col = '#1d3a2f', bark = '#2f5747';
  for (let k = 0; k < 5; k++) {
    const tf = tb + k * 0.22, fp = ease.in(prog(t, tf, tf + 0.85));
    const vanish = prog(t, tb + 1.0 + k * 0.1, tb + 1.6 + k * 0.1);
    if (vanish >= 1) continue;
    ctx.save(); ctx.globalAlpha = 1 - vanish;
    ctx.translate(xs[k], gy); ctx.rotate((k % 2 ? -1 : 1) * fp * 1.5); ctx.translate(-xs[k], -gy);
    coalTree(ctx, k, xs[k], gy, col, bark);
    ctx.restore();
  }
  // brotos novos voltando a crescer
  const regrow = ease.out(prog(t, tC + 0.8, tC + 3.0));
  if (regrow > 0) {
    const r = rng(77);
    for (let k = 0; k < 9; k++) { ctx.save(); ctx.globalAlpha = regrow; L.fernClump(ctx, 120 + k * 210 + r() * 60, gy - 4, 70 * regrow + 20, col, r, 6); ctx.restore(); }
  }
  // bolhas de O₂ saindo das copas
  const oa = fadeIO(t, ls(9) + 0.8, tb + 1.0, 0.5, 0.6);
  if (oa > 0) {
    const r = rng(21);
    for (let k = 0; k < 40; k++) {
      const tree = k % 5, per = 2.6, u = ((t * 0.5 + r() * per) % per) / per;
      const bx = xs[tree] + (r() - 0.5) * 170, by = gy - COALDEFS[tree][1] * (0.72 + r() * 0.2) - u * 170;
      ctx.save(); ctx.globalAlpha = oa * Math.sin(u * Math.PI) * 0.95;
      ctx.fillStyle = 'rgba(120,225,255,0.25)'; ctx.strokeStyle = '#bff3ff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(bx, by, 22, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8fbff'; ctx.font = '800 20px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('O₂', bx, by + 1);
      ctx.restore();
    }
  }
  chip(ctx, 80, 70, 'plantas liberam oxigênio', fadeIO(t, wt(9, 'As plantas') - 0.2, tb + 1.2, 0.4, 0.4), { size: 36, accent: '#7fe0ff' });
  chip(ctx, 80, 70, 'madeira soterrada', fadeIO(t, wt(9, 'soterrada') - 0.4, tC + 0.2, 0.4, 0.4), { size: 36, sub: 'o carbono fica preso no subsolo', accent: '#c2a674' });
  // rótulo carvão
  const ca = fadeIO(t, tC + 0.6, sc.end + 0.3, 0.4, 0.4);
  if (ca > 0) {
    const yy = peatTop + peatH / 2;
    ctx.save(); ctx.globalAlpha = ca; ctx.strokeStyle = '#ffcc4d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(1300, yy); ctx.lineTo(1400, peatTop - 52); ctx.stroke();
    ctx.fillStyle = '#ffcc4d'; ctx.beginPath(); ctx.arc(1300, yy, 7, 0, TAU); ctx.fill(); ctx.restore();
    chip(ctx, 1400, peatTop - 122, 'CARVÃO MINERAL', ca, { size: 38 });
  }
  const tn = wt(10, 'que deu nome') - 0.3, na = fadeIO(t, tn, sc.end + 0.3, 0.5, 0.4);
  if (na > 0) {
    ctx.save(); ctx.globalAlpha = na;
    ctx.fillStyle = 'rgba(6,18,16,0.72)'; rrect(ctx, W / 2 - 430, 58, 860, 200, 18); ctx.fill();
    ctx.font = '900 104px Inter Display'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const w1 = ctx.measureText('CARBON').width, w2 = ctx.measureText('ÍFERO').width, x0 = W / 2 - (w1 + w2) / 2;
    ctx.fillStyle = '#ffcc4d'; ctx.fillText('CARBON', x0, 140);
    ctx.fillStyle = '#ffffff'; ctx.fillText('ÍFERO', x0 + w1, 140);
    ctx.font = '600 32px Inter'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('“que contém carvão” (do latim carbo, carvão)', W / 2, 222);
    ctx.restore();
  }
};

// 10. Arthropleura
S.arthro = (ctx, t, sc) => {
  const lt = t - sc.start, dur = sc.end - sc.start;
  const camX = 420 + lt * 10;
  ctx.drawImage(forestDawn.render(camX, t, { water: false, fog: 0.75, rayA: 0.6 }), 0, 0);
  const dk = ctx.createLinearGradient(0, 300, 0, 760); dk.addColorStop(0, 'rgba(6,20,16,0)'); dk.addColorStop(1, 'rgba(6,20,16,0.45)'); ctx.fillStyle = dk; ctx.fillRect(0, 300, W, 460);
  // chão da floresta
  const gy = 772;
  const g = ctx.createLinearGradient(0, 700, 0, H); g.addColorStop(0, '#1d2f22'); g.addColorStop(1, '#0d1610');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, 722);
  for (let x = 0; x <= W; x += 60) ctx.lineTo(x, 722 + Math.sin(x * 0.01) * 10); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  const lp = ctx.createRadialGradient(980, 770, 50, 980, 770, 800); lp.addColorStop(0, 'rgba(255,230,160,0.20)'); lp.addColorStop(1, 'rgba(255,230,160,0)');
  ctx.fillStyle = lp; ctx.fillRect(0, 500, W, 580);
  const r = rng(13);
  ctx.strokeStyle = '#2c4430';
  for (let k = 0; k < 7; k++) L.fernClump(ctx, ((r() * W - camX * 1.0) % W + W) % W, 745 + r() * 20, 90 + r() * 60, '#2a4230', r, 6);
  ctx.fillStyle = '#3b2c1c'; rrect(ctx, 1250 - camX * 0.2, 738, 520, 34, 17); ctx.fill(); // tronco caído
  // Arthropleura
  const tStop = wt(11, 'com mais de 2') - 0.2;
  const mv = prog(t, sc.start, tStop + 0.8);
  const len = 1150;
  const hx = lerp(380, 1530, ease.out(mv));
  const speed = 1 - ease.in(clamp(mv)) * 0.85;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(hx - len / 2, gy + 6, len * 0.55, 16, 0, 0, TAU); ctx.fill();
  L.drawArthro(ctx, hx, gy, len, t, speed);
  // primeiro plano
  ctx.save(); ctx.globalAlpha = 0.95;
  const r2 = rng(14);
  L.fernClump(ctx, 60 - camX * 0.3 + 300, H + 40, 320, '#08130e', r2, 8);
  L.fernClump(ctx, W - 80, H + 60, 360, '#08130e', r2, 8);
  ctx.restore();
  spores(ctx, t, 50, 6, 0.8, PAL.dawn.spore);
  chip(ctx, 80, 80, 'Arthropleura', fadeIO(t, wt(11, 'Arthropleura') - 0.2, sc.end + 0.3, 0.4, 0.4), { size: 46, italic: true, sub: 'miriápode, parente dos piolhos-de-cobra' });
  dimH(ctx, hx - len, hx + 20, gy - 175, 'mais de 2 m', fadeIO(t, tStop - 0.1, sc.end + 0.3, 0.3, 0.4), prog(t, tStop - 0.1, tStop + 0.9));
  void dur;
};

// 11. Declínio
S.decline = (ctx, t, sc) => {
  const lt = t - sc.start;
  ctx.drawImage(forestSunset.render(200 + lt * 12, t, { sunDisk: 70, rayBase: -2.6, rayA: 0.6 }), 0, 0);
  ctx.fillStyle = 'rgba(20,8,30,0.25)'; ctx.fillRect(0, 0, W, H);
  // linha do tempo
  const ta = ease.out(prog(lt, 0.1, 0.7));
  const lx0 = 220, lx1 = 1500, ly = 110;
  const tAves = wt(12, 'surgiram as aves') - 0.3;
  const cur = lt < 0 ? 0 : t < tAves ? lerp(0, 0.5, ease.inOut(prog(t, sc.start + 0.4, tAves))) : lerp(0.5, 1, ease.inOut(prog(t, ls(13), sc.end - 1)));
  ctx.save(); ctx.globalAlpha = ta;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(lx0, ly); ctx.lineTo(lx1, ly); ctx.stroke();
  ctx.strokeStyle = '#ffcc4d'; ctx.beginPath(); ctx.moveTo(lx0, ly); ctx.lineTo(lerp(lx0, lx1, cur), ly); ctx.stroke();
  ctx.font = '700 28px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#fff';
  [[0, '300 milhões de anos'], [0.5, '~150 milhões'], [1, 'hoje']].forEach(([u, s]) => {
    const x = lerp(lx0, lx1, u); ctx.fillStyle = cur >= u - 0.001 ? '#ffcc4d' : 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.arc(x, ly, 12, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(s, x, ly + 26);
  });
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(lerp(lx0, lx1, cur), ly, 16, 0, TAU); ctx.fill();
  ctx.restore();
  // medidor de O2
  const gx = 1730, gTop = 260, gBot = 760, pct = lerp(35, 21, ease.inOut(prog(t, ls(12) + 0.2, wt(12, 'Milhões') + 0.3)));
  const yOf = p => lerp(gBot, gTop, p / 40);
  ctx.save(); ctx.globalAlpha = ta;
  ctx.fillStyle = 'rgba(10,4,20,0.6)'; rrect(ctx, gx - 50, gTop - 70, 100, gBot - gTop + 100, 20); ctx.fill();
  rrect(ctx, gx - 22, gTop, 44, gBot - gTop, 22); ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill();
  const fg = ctx.createLinearGradient(0, gBot, 0, gTop); fg.addColorStop(0, '#2a8fd0'); fg.addColorStop(1, '#8fe6ff');
  ctx.save(); rrect(ctx, gx - 22, gTop, 44, gBot - gTop, 22); ctx.clip(); ctx.fillStyle = fg; ctx.fillRect(gx - 22, yOf(pct), 44, gBot - yOf(pct)); ctx.restore();
  ctx.font = '800 34px Inter Display'; ctx.textAlign = 'center'; ctx.fillStyle = '#bff3ff'; ctx.textBaseline = 'bottom'; ctx.fillText('O₂', gx, gTop - 18);
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.font = '800 40px Inter Display'; ctx.fillStyle = '#fff';
  ctx.fillText(`${Math.round(pct)}%`, gx - 66, yOf(pct));
  ctx.restore();
  // Meganeura encolhendo
  const shrink = ease.inOut(prog(t, ls(13) - 0.2, le(13) + 0.3));
  const fx = 760 + Math.sin(t * 0.8) * 60, fy = 520 + Math.sin(t * 1.3) * 30;
  const s = lerp(2.5, 0.75, shrink);
  L.drawFly(ctx, { x: fx, y: fy, ang: -0.25 + Math.sin(t * 0.8) * 0.15, s, t, flap: 3.4, amp: 0.6, mode: 'sil', sil: '#120818', wingAlpha: 0.78 });
  // ave
  const bp = prog(t, tAves, tAves + 3.4);
  if (bp > 0 && bp < 1) {
    const bx = lerp(2150, -250, bp), by = 420 + Math.sin(bp * Math.PI) * 120;
    drawBirdShadowless(ctx, bx, by, 2.3, t);
  }
  chip(ctx, 960, 190, 'primeiras aves', fadeIO(t, tAves, ls(13), 0.4, 0.4), { size: 32, align: 'center', sub: 'há ~150 milhões de anos' });
};
function drawBirdShadowless(ctx, x, y, s, t) { L.drawBird(ctx, x, y, s, t, '#120818', 1); }

// 12. Encerramento
S.outro = (ctx, t, sc) => {
  const lt = t - sc.start;
  ctx.drawImage(forestSunset.render(120 + lt * 8, t, { sunDisk: 85, rayBase: -2.6, rayA: 0.7 }), 0, 0);
  const fp = prog(t, sc.start, le(14) + 0.8);
  if (fp < 1) {
    const e = ease.inOut(fp);
    const fx = lerp(260, 1235, e), fy = lerp(820, 660, e) - Math.sin(e * Math.PI) * 220;
    L.drawFly(ctx, { x: fx, y: fy, ang: -0.6 + e * 0.5, s: lerp(2.6, 0.12, ease.in(fp)), t, flap: 3.2, amp: 0.65, mode: 'sil', sil: '#140a1a', wingAlpha: 0.78 });
  }
  spores(ctx, t, 60, 9, 0.8, PAL.sunset.spore);
  const tt = le(14) + 0.3;
  const ta = ease.out(prog(t, tt, tt + 1.0));
  ctx.save(); ctx.fillStyle = `rgba(10,4,16,${0.45 * ta})`; ctx.fillRect(0, 0, W, H); ctx.restore();
  bigText(ctx, 'INSETOS GIGANTES', W / 2, 440, 150, ta, { spacing: lerp(24, 6, ta), col: '#fff3dc' });
  ctx.save(); ctx.globalAlpha = ta; ctx.fillStyle = '#ffcc4d'; ctx.fillRect(W / 2 - 140, 535, 280, 6); ctx.restore();
  bigText(ctx, 'Carbonífero  ·  há cerca de 300 milhões de anos', W / 2, 598, 44, ease.out(prog(t, tt + 0.4, tt + 1.3)), { weight: 600, col: '#f6e7cf', blur: 14 });
};

module.exports = { S, TL, LN, ls, le, wt };

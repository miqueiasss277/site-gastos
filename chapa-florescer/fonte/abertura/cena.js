// Abertura 2D da Chapa Florescer: descreve o quadro no instante t (segundos) como SVG.
// semente cai -> a cor floresce -> o lírio abre -> seis pessoas formam a roda -> assinatura -> slogan.
// FORMATO=16x9 (padrão, 1920x1080) ou FORMATO=9x16 (1080x1920, para Reels e Stories)
const FORMATO = process.env.FORMATO || '16x9';
const G = require(`./geometria_${FORMATO}.json`);
const C = G.colors;
const W = G.W, H = G.H;
const DUR = 10.0;
// câmera por formato: escala do lírio abrindo, escala da roda, altura da queda da semente,
// tamanho e posição da roda fantasma no fundo
const F = {
  '16x9': { zoom: 3.4, big: 560 / 224, drop: 150, ghost: 1900, ghostY: 20 },
  '9x16': { zoom: 4.2, big: 3.3, drop: 220, ghost: 1800, ghostY: 0 },
}[FORMATO];
const KS = G.symbol.w / 380;      // deslocamentos dos textos, proporcionais à assinatura

// ---------------------------------------------------------------- utilidades
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const prog = (t, t0, d) => clamp((t - t0) / d);
const eOutCubic = x => 1 - Math.pow(1 - x, 3);
const eOutQuart = x => 1 - Math.pow(1 - x, 4);
const eOutQuint = x => 1 - Math.pow(1 - x, 5);
const eInQuad = x => x * x;
const eInOutCubic = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eInOutSine = x => -(Math.cos(Math.PI * x) - 1) / 2;
const eOutBack = (x, s = 1.70158) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
const n = v => (Math.round(v * 100) / 100).toString();
const circleD = (cx, cy, r) => `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
function hex2rgb(h) { const v = parseInt(h.slice(1), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; }
function mix(a, b, t) {
  const A = hex2rgb(a), B = hex2rgb(b);
  return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join('');
}
function rng(seed) { // mulberry32
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// mola amortecida: 0 -> 1 com um pequeno balanço
const springRaw = (x, k, z) => 1 - Math.exp(-z * k * x * 1.6) * Math.cos(k * x * 1.6 * Math.sqrt(1 - z * z));
// termina exatamente em 1 quando x = 1 (o quadro final tem de ser a assinatura oficial)
const spring = (x, k = 7.5, z = 0.42) => x <= 0 ? 0 : x >= 1 ? 1 : lerp(springRaw(x, k, z), 1, eInOutCubic(clamp((x - 0.82) / 0.18)));

// ---------------------------------------------------------------- tempos
const T = {
  dropStart: 0.25, land: 0.85,
  bloomStart: 1.0, bloomDur: 1.15,
  petal: [1.05, 1.32, 1.10, 1.37, 1.15, 1.42], petalDur: 0.8,
  stamenStart: 1.62, stamenStagger: 0.045, stamenDur: 0.5,
  figStart: 2.3, figStagger: 0.24, figDur: 0.85,
  lock: 4.42,
  moveStart: 4.8, moveDur: 0.95,
  chapa: 5.3, flor: 5.42, florStagger: 0.05, florDur: 0.62,
  slogan: 6.4,
};
const figLand = i => T.figStart + i * T.figStagger + T.figDur * 0.62;

// ---------------------------------------------------------------- partículas de pólen no ar
const DUST = (() => {
  const r = rng(11); const out = [];
  for (let k = 0; k < 70; k++) out.push({ x: r() * W, y: r() * H, s: 1.4 + r() * 3.4, v: 8 + r() * 22, ph: r() * 6.28, a: .12 + r() * .35, c: r() < .75 ? C.pollen : C.cream });
  return out;
})();

// ---------------------------------------------------------------- símbolo
const S_ZOOM = F.zoom;            // lírio grande enquanto abre
const S_BIG = F.big;              // escala do símbolo quando a roda se forma
const S_END = G.symbol.scale;     // escala final (assinatura)

function symbolPose(t) {
  const m = eInOutCubic(prog(t, T.moveStart, T.moveDur));
  const z = eInOutCubic(prog(t, 2.05, 1.6));
  let s = lerp(lerp(S_ZOOM, S_BIG, z), S_END, m);
  // pulso quando a roda trava
  const pl = prog(t, T.lock, 0.42);
  s *= 1 + 0.035 * Math.sin(Math.PI * pl) * (1 - pl * 0.3);
  return { x: W / 2, y: lerp(H / 2, G.symbol.cy, m), s };
}

function lily(t) {
  let o = '';
  // máscara: o vão em volta dos estames cresce junto com eles
  let ko = '', st = '';
  G.stamens.forEach((sm, i) => {
    const p = eOutCubic(prog(t, T.stamenStart + i * T.stamenStagger, T.stamenDur));
    if (p <= 0) return;
    const L = sm.len + 0.5;
    const dash = `stroke-dasharray="${n(L)} ${n(L)}" stroke-dashoffset="${n(L * (1 - p))}"`;
    ko += `<path d="${sm.d}" stroke="#000" stroke-width="5.6" stroke-linecap="round" fill="none" ${dash}/>`;
    st += `<path d="${sm.d}" stroke="${C.pollen}" stroke-width="2" stroke-linecap="round" fill="none" ${dash}/>`;
    const pa = eOutBack(prog(t, T.stamenStart + i * T.stamenStagger + T.stamenDur * 0.7, 0.32), 2.2);
    if (pa > 0) {
      const a = sm.anther;
      const tr = `transform="translate(${n(a.cx)} ${n(a.cy)}) rotate(${n(a.rot)}) scale(${n(pa)})"`;
      ko += `<ellipse rx="7" ry="4" fill="#000" ${tr}/>`;
      st += `<ellipse rx="5.2" ry="2.3" fill="${C.pollen}" ${tr}/>`;
    }
  });
  // miolo (a semente): cai, quica, encolhe para o tamanho do miolo quando o lírio abre
  const land = T.land;
  let seedY = 0, sx = 1, sy = 1;
  if (t < land) {
    const p = prog(t, T.dropStart, land - T.dropStart);
    seedY = lerp(-F.drop, 0, eInQuad(p));
  } else {
    const q = t - land; // amassa e volta
    const sq = Math.exp(-q * 9) * Math.cos(q * 26);
    sx = 1 + 0.32 * sq; sy = 1 - 0.30 * sq;
  }
  const grow = lerp(2.4, 1, eInOutCubic(prog(t, T.bloomStart + 0.05, 0.75)));
  const seedOn = t >= T.dropStart ? clamp((t - T.dropStart) / 0.12) : 0;
  const cr = G.center.r;
  if (seedOn > 0) {
    const tr = `transform="translate(0 ${n(seedY)}) scale(${n(sx * grow)} ${n(sy * grow)})"`;
    if (t >= T.stamenStart) ko += `<circle r="${n(cr + 2.2)}" fill="#000"/>`;
    st += `<circle r="${n(cr)}" fill="${C.pollen}" opacity="${n(seedOn)}" ${tr}/>`;
  }
  // tépalas: crescem a partir do centro, girando
  let tp = '';
  G.tepals.forEach((te, k) => {
    const x = prog(t, T.petal[k], T.petalDur);
    if (x <= 0) return;
    const s = spring(x);
    const rot = lerp(-38, 0, eOutQuart(x));
    tp += `<path d="${te.d}" fill="${C.cream}" fill-rule="evenodd" transform="rotate(${n(rot)}) scale(${n(Math.max(0.001, s))})"/>`;
  });
  o += `<mask id="ko" maskUnits="userSpaceOnUse" x="-130" y="-130" width="260" height="260"><rect x="-130" y="-130" width="260" height="260" fill="#fff"/>${ko}</mask>`;
  o += `<g mask="url(#ko)">${tp}</g>${st}`;
  return o;
}

function ring(t, pose) {
  let o = '', fx = '';
  const R = lerp(-34, 0, eOutCubic(prog(t, T.figStart, T.lock - T.figStart)));
  G.figures.forEach((fg, i) => {
    const t0 = T.figStart + i * T.figStagger;
    const x = prog(t, t0, T.figDur);
    if (x <= 0) return;
    const pr = spring(x, 6.8, 0.5);        // aproximação radial com assentamento
    const pa = eOutQuint(x);                       // giro em órbita
    const th = fg.ang * Math.PI / 180;
    const dr = (1 - pr) * 330;
    const dth = (1 - pa) * -62;
    const k = 1 + (1 - eOutCubic(x)) * 0.7;
    const c = [Math.cos(th) * 84, Math.sin(th) * 84];
    const op = clamp(x / 0.12);
    const tr = `rotate(${n(R + dth)}) translate(${n(Math.cos(th) * dr)} ${n(Math.sin(th) * dr)}) translate(${n(c[0])} ${n(c[1])}) scale(${n(k)}) translate(${n(-c[0])} ${n(-c[1])})`;
    const [hx, hy, hr] = fg.head;
    o += `<g transform="${tr}" opacity="${n(op)}"><path fill="${C.cream}" fill-rule="evenodd" d="${fg.body}${circleD(hx, hy, hr)}"/></g>`;
    // pólen que espirra quando a pessoa chega
    const tl = figLand(i);
    const b = prog(t, tl, 0.7);
    if (b > 0 && b < 1) {
      const r = rng(100 + i);
      const ang0 = (fg.ang + R) * Math.PI / 180;
      const hxR = Math.cos(ang0) * 99.5, hyR = Math.sin(ang0) * 99.5;
      for (let j = 0; j < 6; j++) {
        const a = ang0 + (r() - .5) * 1.9;
        const dist = 15 + eOutCubic(b) * (16 + r() * 22);
        const rad = (1.3 + r() * 1.4) * (1 - b);
        fx += `<circle cx="${n(hxR + Math.cos(a) * dist)}" cy="${n(hyR + Math.sin(a) * dist)}" r="${n(rad)}" fill="${j % 3 ? C.pollen : C.cream}" opacity="${n(1 - b * b)}"/>`;
      }
    }
  });
  // onda quando a roda trava
  const w = prog(t, T.lock, 0.8);
  if (w > 0 && w < 1) {
    const e = eOutCubic(w);
    fx += `<circle r="${n(lerp(112, 210, e))}" fill="none" stroke="${C.cream}" stroke-width="${n(lerp(2.4, 0.2, e))}" opacity="${n((1 - w) * 0.55)}"/>`;
    fx += `<circle r="${n(lerp(112, 165, eOutCubic(clamp(w * 1.3))))}" fill="none" stroke="${C.pollen}" stroke-width="${n(lerp(1.6, 0.1, e))}" opacity="${n((1 - w) * 0.6)}"/>`;
  }
  return o + fx;
}

// ---------------------------------------------------------------- textos
function chapa(t) {
  const x = prog(t, T.chapa, 0.75);
  if (x <= 0) return '';
  const e = eOutQuart(x);
  return G.chapa.map((g, i) => {
    const cx = g.x + g.adv / 2 - W / 2;
    const dx = cx * (1 - e) * 1.6;
    const dy = (1 - e) * 10 * KS;
    const op = clamp(x * 1.8 - i * 0.06);
    return `<path d="${g.d}" fill="${C.cream}" opacity="${n(op)}" transform="translate(${n(dx)} ${n(dy)})"/>`;
  }).join('');
}

function florescer(t) {
  let o = '';
  const base = G.florescer[0].base, size = G.florescer[0].size;
  G.florescer.forEach((g, j) => {
    const x = prog(t, T.flor + j * T.florStagger, T.florDur);
    if (x <= 0) return;
    const e = eOutBack(x, 1.2);
    const dy = (1 - e) * size * 1.05;
    o += `<path d="${g.d}" fill="${C.cream}" transform="translate(0 ${n(dy)})"/>`;
  });
  if (!o) return '';
  return `<clipPath id="linha"><rect x="0" y="0" width="${W}" height="${n(base + 6 * KS)}"/></clipPath><g clip-path="url(#linha)">${o}</g>`;
}

function slogan(t) {
  let o = '';
  const base = G.slogan_line.base;
  G.slogan.forEach((g, j) => {
    const isFl = g.color === 'pollen';
    const t0 = T.slogan + (isFl ? 0.42 + (j - 12) * 0.03 : j * 0.022);
    const x = prog(t, t0, isFl ? 0.6 : 0.5);
    if (x <= 0) return;
    const e = isFl ? eOutBack(x, 1.4) : eOutCubic(x);
    const dy = (1 - e) * g.size * 0.9;
    o += `<path d="${g.d}" fill="${isFl ? C.pollen : C.cream}" opacity="${n(clamp(x * 2.2))}" transform="translate(0 ${n(dy)})"/>`;
  });
  if (!o) return '';
  return `<clipPath id="linha2"><rect x="0" y="${n(base - 80 * KS)}" width="${W}" height="${n((80 + 14) * KS)}"/></clipPath><g clip-path="url(#linha2)">${o}</g>`;
}

// ---------------------------------------------------------------- fundo
function background(t) {
  let o = `<defs>
    <radialGradient id="bgw" cx="50%" cy="50%" r="75%"><stop offset="0" stop-color="#4A070C"/><stop offset="1" stop-color="#220204"/></radialGradient>
    <radialGradient id="bgr" cx="50%" cy="46%" r="72%"><stop offset="0" stop-color="#8C121B"/><stop offset=".6" stop-color="#7A0A12"/><stop offset="1" stop-color="#58060B"/></radialGradient>
    <radialGradient id="vig" cx="50%" cy="50%" r="72%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></radialGradient>
  </defs>`;
  o += `<rect width="${W}" height="${H}" fill="url(#bgw)"/>`;
  const b = prog(t, T.bloomStart, T.bloomDur);
  if (b > 0) {
    const e = eOutCubic(b);
    const R = lerp(0, 1180, e);
    o += `<clipPath id="flor"><circle cx="${W / 2}" cy="${H / 2}" r="${n(R)}"/></clipPath>`;
    o += `<rect width="${W}" height="${H}" fill="url(#bgr)" clip-path="url(#flor)"/>`;
    if (b < 1) o += `<circle cx="${W / 2}" cy="${H / 2}" r="${n(R)}" fill="none" stroke="${C.pollen}" stroke-width="${n(lerp(10, 1, e))}" opacity="${n(1 - e)}"/>`;
  }
  // ondas da semente caindo
  [[T.land, 1], [T.land + 0.16, 0.6]].forEach(([t0, a]) => {
    const w = prog(t, t0, 0.9);
    if (w > 0 && w < 1) {
      const e = eOutCubic(w);
      o += `<circle cx="${W / 2}" cy="${H / 2}" r="${n(lerp(14, 150, e) * a)}" fill="none" stroke="${C.pollen}" stroke-width="${n(lerp(3, 0.4, e))}" opacity="${n((1 - w) * 0.8 * a)}"/>`;
    }
  });
  return o;
}

function ghost(t) {
  // símbolo gigante em vermelho quase do fundo, girando devagar atrás da assinatura
  const a = eInOutSine(prog(t, 4.9, 1.7));
  if (a <= 0) return '';
  const rot = (t - 4.9) * 2.4;
  const s = F.ghost / 224;
  const fill = mix(C.red, C.cream, 0.045);
  const figs = G.figures.map(fg => `<path fill-rule="evenodd" d="${fg.body}${circleD(...fg.head)}"/>`).join('');
  return `<g opacity="${n(a)}" fill="${fill}" transform="translate(${W / 2} ${n(H / 2 + F.ghostY)}) rotate(${n(rot)}) scale(${n(s)})">${figs}</g>`;
}

function dust(t) {
  const a = 0.25 + 0.75 * eInOutSine(prog(t, 1.0, 2.0));
  return DUST.map(d => {
    const y = ((d.y - d.v * t) % H + H) % H;
    const x = d.x + Math.sin(t * 0.6 + d.ph) * 14;
    return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(d.s)}" fill="${d.c}" opacity="${n(d.a * a)}"/>`;
  }).join('');
}

// ---------------------------------------------------------------- quadro
function scene(t, clean = false) {
  const p = symbolPose(t);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  if (clean) s += `<rect width="${W}" height="${H}" fill="${C.red}"/>`;
  else s += background(t) + ghost(t) + dust(t);
  s += `<g transform="translate(${n(p.x)} ${n(p.y)}) scale(${n(p.s)})">${ring(t, p)}${lily(t)}</g>`;
  s += chapa(t) + florescer(t);
  if (!clean) s += slogan(t) + `<rect width="${W}" height="${H}" fill="url(#vig)"/>`;
  return s + '</svg>';
}

module.exports = { scene, DUR, W, H, T, FORMATO };

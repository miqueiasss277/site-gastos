const cv = document.getElementById('c'), c = cv.getContext('2d');
function renderThumb() {
  const cx = 1280, cy = 600;
  const g = c.createRadialGradient(cx, cy, 30, cx, cy, 1300);
  g.addColorStop(0, '#fff7c2'); g.addColorStop(0.12, '#7ff0ff'); g.addColorStop(0.45, '#1d97d6'); g.addColorStop(1, '#082f5e');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.save(); c.globalAlpha = 0.16; c.fillStyle = '#ffffff';
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a - 0.045) * 2200, cy + Math.sin(a - 0.045) * 2200); c.lineTo(cx + Math.cos(a + 0.045) * 2200, cy + Math.sin(a + 0.045) * 2200); c.closePath(); c.fill(); }
  c.restore();
  // particles / confetti-like life bursting out
  for (let i = 0; i < 40; i++) { const a = hash(i + 10) * Math.PI * 2, r = 250 + hash(i + 11) * 900; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.8;
    c.fillStyle = `rgba(255,255,255,${0.25 + hash(i + 12) * 0.4})`; c.beginPath(); c.arc(x, y, 3 + hash(i + 13) * 7, 0, 7); c.fill(); }
  // seafloor + reef
  c.fillStyle = '#f2d69c'; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 16) c.lineTo(x, 945 + Math.sin(x * 0.006) * 14 + Math.sin(x * 0.017 + 1) * 6); c.lineTo(W, H); c.closePath(); c.fill();
  c.strokeStyle = OUT; c.lineWidth = 6; c.beginPath(); for (let x = 0; x <= W; x += 16) { const y = 945 + Math.sin(x * 0.006) * 14 + Math.sin(x * 0.017 + 1) * 6; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
  sponge(c, 1820, 960, 1.25, '#f0c24b', 0, 3); algae(c, 1700, 965, 1.3, '#3fae6a', 0.5, 2); sponge(c, 980, 965, 0.9, '#e05f7a', 0, 1); algae(c, 880, 968, 1.0, '#c0584e', 1.2, 5);
  brachiopod(c, 1600, 975, 0.9, '#e8cfa0', 0);
  // prey
  trilobite(c, 1230, 770, 1.75, 0.42, { glow: 1, t: 0.3 });
  // predator
  anomalocaris(c, 1560, 300, 1.55, Math.PI - 0.55, 0.8, { curl: 0.45 });
  bigText(c, '!', 1470, 600, 160, { fill: '#ffde59', rot: 0.18 });
  // title
  bigText(c, 'EXPLOSÃO', 555, 255, 186, { grad: ['#fff6c2', '#ffb347'], rot: -0.05 });
  bigText(c, 'CAMBRIANA', 555, 455, 170, { grad: ['#ffe17a', '#ff7b54'], rot: -0.05 });
  c.save(); c.translate(540, 660); c.rotate(-0.05);
  label(c, '540 MILHÕES DE ANOS', 0, 0, { size: 64, bg: '#ffe08a' });
  c.restore();
  c.save(); c.translate(540, 795); c.rotate(-0.05);
  label(c, 'olhos • cascos • predadores', 0, 0, { size: 46, bg: '#fff8e6' });
  c.restore();
  vignette(c, 0.45);
}
window.renderThumb = renderThumb;

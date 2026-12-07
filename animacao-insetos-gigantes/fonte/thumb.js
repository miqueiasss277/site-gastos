// Thumbnail 1920x1080 (exportada também em 1280x720)
const fs = require('fs');
const L = require('./lib');
const { W, H, rrect, rgba } = L;
process.env.TL = process.env.TL || __dirname + '/../proj/timeline.json';
const Sc = require('./scenes');
void Sc;
// reaproveita a floresta da animação
const { S } = Sc;
const c = L.cnv(W, H), x = c.getContext('2d');
// fundo: floresta ao amanhecer
S.forest(x, 8.0, { start: 7.73, end: 17.72 }); // instante antes dos rótulos
// escurece à esquerda para o texto
const g = x.createLinearGradient(0, 0, W * 0.75, 0);
g.addColorStop(0, 'rgba(3,14,12,0.88)'); g.addColorStop(0.55, 'rgba(3,14,12,0.45)'); g.addColorStop(1, 'rgba(3,14,12,0)');
x.fillStyle = g; x.fillRect(0, 0, W, H);
const v = x.createRadialGradient(W * 0.62, H * 0.5, 200, W * 0.62, H * 0.5, 1300);
v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)');
x.fillStyle = v; x.fillRect(0, 0, W, H);
// brilho atrás do inseto
const gl = x.createRadialGradient(1290, 520, 50, 1290, 520, 700);
gl.addColorStop(0, 'rgba(255,214,120,0.35)'); gl.addColorStop(1, 'rgba(255,214,120,0)');
x.fillStyle = gl; x.fillRect(0, 0, W, H);
// Meganeura gigante
const mg = { x: 1330, y: 545, ang: -Math.PI / 2 + 0.32, s: 7.9, t: 0.06, flap: 1, amp: 0.35 };
x.save(); x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 40; x.shadowOffsetY = 20;
L.drawFly(x, mg);
x.restore();
// libélula atual (escala 20/70)
L.drawFly(x, { x: 640, y: 860, ang: -Math.PI / 2 + 0.2, s: 7.9 * 20 / 70, t: 0.1, amp: 0.3, style: 'modern' });
x.save();
x.font = '800 40px Inter'; x.fillStyle = '#bfefff'; x.textAlign = 'center';
x.shadowColor = 'rgba(0,0,0,0.8)'; x.shadowBlur = 12;
x.fillText('hoje', 640, 975);
x.restore();
// título
const txt = (s, X, Y, size, col, stroke = 14) => {
  x.save(); x.font = `900 ${size}px Inter Display`; x.textBaseline = 'alphabetic'; x.lineJoin = 'round';
  x.shadowColor = 'rgba(0,0,0,0.7)'; x.shadowBlur = 30; x.shadowOffsetY = 8;
  x.lineWidth = stroke; x.strokeStyle = '#06100e'; x.strokeText(s, X, Y);
  x.shadowBlur = 0; x.shadowOffsetY = 0; x.fillStyle = col; x.fillText(s, X, Y);
  x.restore();
};
txt('INSETOS', 80, 250, 190, '#ffffff');
txt('GIGANTES', 80, 440, 190, '#ffcc33');
// selo 70 cm
x.save();
x.translate(96, 500); x.rotate(-0.035);
x.fillStyle = '#ffcc33'; rrect(x, 0, 0, 640, 128, 22); x.fill();
x.fillStyle = '#0a1412'; x.font = '900 86px Inter Display'; x.textBaseline = 'middle';
x.fillText('70 cm', 34, 68);
x.font = '800 40px Inter'; x.fillText('de asa a asa', 318, 70);
x.restore();
// data
x.save(); x.fillStyle = 'rgba(6,18,16,0.8)'; rrect(x, 96, 670, 560, 72, 14); x.fill();
x.fillStyle = '#f3ead2'; x.font = '700 38px Inter'; x.textBaseline = 'middle'; x.fillText('há 300 milhões de anos', 124, 707);
x.restore();
const out = process.argv[2] || __dirname + '/../out';
fs.writeFileSync(out + '/thumb_1920.png', c.toBuffer('image/png'));
const s = L.cnv(1280, 720), sx = s.getContext('2d'); sx.imageSmoothingQuality = 'high'; sx.drawImage(c, 0, 0, 1280, 720);
fs.writeFileSync(out + '/thumbnail.png', s.toBuffer('image/png'));
fs.writeFileSync(out + '/thumbnail.jpg', s.toBuffer('image/jpeg', 92));
void rgba;

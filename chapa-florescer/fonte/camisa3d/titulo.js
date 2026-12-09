// Título do plano final (assinatura) do filme da camisa: camadas RGBA para compor sobre o render.
// uso: node titulo.js <pasta_saida> [quadro_ini quadro_fim]     (padrão: 301 420)
//      node titulo.js --still <saida.png> <t>                  (um instante, para conferir)
// Os tempos batem com a trilha (som.py): nome no 2º tempo do compasso 6, conector no 3º, assinatura no 4º.
const { Resvg } = require('@resvg/resvg-js');
const fs = require('fs');
const path = require('path');

const W = 1920, H = 1080, FPS = 24, SUB = 4, SHUTTER = 0.5;
const RAIZ = path.resolve(__dirname, '..', '..');
const TIPO = path.join(RAIZ, 'tipografia');
const VERMELHO = '#7A0A12', VINHO = '#3D0408';
const B = 60 / 96;
const T = { nome: 12.5 + B, conector: 12.5 + 2 * B, assinatura: 12.5 + 3 * B };

const lockup = fs.readFileSync(path.join(RAIZ, 'logo', 'assinatura-horizontal_vermelho.svg'), 'utf8');
const vb = lockup.match(/viewBox="([\d.\s]+)"/)[1].split(/\s+/).map(Number);
const miolo = lockup.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
  .replace(/<title>[\s\S]*?<\/title>/, '').replace(/<desc>[\s\S]*?<\/desc>/, '');

const clamp = x => Math.max(0, Math.min(1, x));
const saida = x => 1 - Math.pow(1 - clamp(x), 3);           // ease-out cúbico

// diagramação (px): bloco à esquerda, camisa no terço direito
const X0 = 150, TAM = 160, Y1 = 445, Y2 = Y1 + Math.round(0.86 * TAM);
const Y3 = Y2 + 70, LOCK_H = 100, LOCK_Y = Y3 + 20;

function linha(texto, y, t0, t) {
  // a palavra sobe de trás de uma linha invisível (máscara) e acende
  const p = saida((t - t0) / 0.62);
  if (p <= 0) return '';
  const dy = (1 - p) * TAM * 0.62;
  const id = 'm' + y;
  return `<clipPath id="${id}"><rect x="0" y="${y - TAM}" width="${W}" height="${TAM * 1.3}"/></clipPath>` +
    `<g clip-path="url(#${id})"><text x="${X0}" y="${(y + dy).toFixed(2)}" font-family="Fraunces" font-style="italic" ` +
    `font-weight="900" font-size="${TAM}" fill="${VERMELHO}" opacity="${clamp(p * 1.6).toFixed(3)}">${texto}</text></g>`;
}

function cena(t) {
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  s += linha('Camisa', Y1, T.nome, t);
  s += linha('Raiz', Y2, T.nome + 0.09, t);
  const pc = saida((t - T.conector) / 0.5);
  if (pc > 0) {
    s += `<text x="${X0 + 3}" y="${(Y3 + (1 - pc) * 12).toFixed(2)}" font-family="Archivo SemiBold" font-weight="600" font-size="22" ` +
      `letter-spacing="6.2" fill="${VINHO}" opacity="${pc.toFixed(3)}">A CAMISA OFICIAL DA</text>`;
  }
  const pa = saida((t - T.assinatura) / 0.7);
  if (pa > 0) {
    const esc = (LOCK_H / vb[3]) * (0.94 + 0.06 * pa);
    s += `<g opacity="${pa.toFixed(3)}" transform="translate(${X0} ${LOCK_Y + LOCK_H / 2}) scale(${esc.toFixed(5)}) translate(0 ${-vb[3] / 2})">${miolo}</g>`;
  }
  return s + '</svg>';
}

const OPC = { fitTo: { mode: 'original' }, background: 'rgba(0,0,0,0)',
  font: { loadSystemFonts: false, defaultFontFamily: 'Archivo SemiBold',
    fontFiles: [path.join(TIPO, 'fraunces-latin-900-italic.ttf'), path.join(TIPO, 'archivo-latin-600-normal.ttf')] } };

function quadro(t) {
  // borrão de movimento: média de sub-quadros (alfa pré-multiplicado para não escurecer as bordas)
  const acc = new Float32Array(W * H * 4);
  for (let k = 0; k < SUB; k++) {
    const tk = t + ((k + 0.5) / SUB - 0.5) * SHUTTER / FPS;
    const px = new Resvg(cena(tk), OPC).render().pixels;
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3] / 255;
      acc[i] += px[i] * a; acc[i + 1] += px[i + 1] * a; acc[i + 2] += px[i + 2] * a; acc[i + 3] += a;
    }
  }
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < acc.length; i += 4) {
    const a = acc[i + 3] / SUB;
    if (a <= 0) continue;
    out[i] = Math.round(acc[i] / SUB / a); out[i + 1] = Math.round(acc[i + 1] / SUB / a);
    out[i + 2] = Math.round(acc[i + 2] / SUB / a); out[i + 3] = Math.round(a * 255);
  }
  return out;
}

function png(rgba, arq) {
  // PNG RGBA mínimo (zlib do Node), sem dependência extra
  const zlib = require('zlib');
  const linhas = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) { linhas[y * (W * 4 + 1)] = 0; rgba.copy(linhas, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4); }
  const crc = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return b => { let c = -1; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }; })();
  const bloco = (tipo, dados) => { const b = Buffer.alloc(12 + dados.length); b.writeUInt32BE(dados.length, 0); b.write(tipo, 4); dados.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + dados.length)), 8 + dados.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6;
  fs.writeFileSync(arq, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', ihdr),
    bloco('IDAT', zlib.deflateSync(linhas, { level: 6 })), bloco('IEND', Buffer.alloc(0))]));
}

const a = process.argv.slice(2);
if (a[0] === '--still') {
  png(quadro(Number(a[2])), a[1]);
} else {
  const pasta = a[0], q0 = Number(a[1] || 301), q1 = Number(a[2] || 420);
  fs.mkdirSync(pasta, { recursive: true });
  for (let q = q0; q <= q1; q++) {
    const t = (q - 1) / FPS;
    if (t + SHUTTER / FPS < T.nome) continue;                 // antes do título: nada a compor
    png(quadro(t), path.join(pasta, `t${String(q).padStart(4, '0')}.png`));
  }
}

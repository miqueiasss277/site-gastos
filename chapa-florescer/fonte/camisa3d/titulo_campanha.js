// Título do plano final da campanha vertical (2160 x 3840): camadas RGBA para compor sobre o render.
// uso: node --expose-gc titulo_campanha.js <pasta_saida> [quadro_ini quadro_fim]   (padrão: 721 840)
//      node titulo_campanha.js --still <saida.png> <t>                             (um instante, para conferir)
// (--expose-gc deixa o script liberar a memória das imagens de 4K a cada quadro)
// Mesma tipografia e mesma entrada do título do filme 16:9 (titulo.js), centralizada embaixo da camisa,
// dentro da área segura dos Reels/TikTok (nada nos 25% de baixo nem na coluna de botões à direita).
// Os tempos batem com a trilha (som_campanha.py): o plano final corta em 30 s; nome no 2º tempo,
// conector no 3º e assinatura no 4º.
const { Resvg } = require('@resvg/resvg-js');
const fs = require('fs');
const path = require('path');

const W = 2160, H = 3840, FPS = 24, SUB = 4, SHUTTER = 0.5;
const RAIZ = path.resolve(__dirname, '..', '..');
const TIPO = path.join(RAIZ, 'tipografia');
const VERMELHO = '#7A0A12', VINHO = '#3D0408';
const B = 60 / 96;
const T0 = 30.0;
const T = { nome: T0 + B, conector: T0 + 2 * B, assinatura: T0 + 3 * B };
const FIM_ANIM = T.assinatura + 0.7 + SHUTTER / FPS;          // depois disso a camada fica parada

const lockup = fs.readFileSync(path.join(RAIZ, 'logo', 'assinatura-horizontal_vermelho.svg'), 'utf8');
const vb = lockup.match(/viewBox="([\d.\s]+)"/)[1].split(/\s+/).map(Number);
const miolo = lockup.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
  .replace(/<title>[\s\S]*?<\/title>/, '').replace(/<desc>[\s\S]*?<\/desc>/, '');

const clamp = x => Math.max(0, Math.min(1, x));
const saida = x => 1 - Math.pow(1 - clamp(x), 3);           // ease-out cúbico

// diagramação (px), tudo centralizado em x = W/2. A camisa ocupa de 19% a 57% da altura.
const CX = W / 2;
const TAM = 232, Y1 = 2500;                 // nome: Fraunces 900 itálico, linha de base
const CON = 44, ESP = 13, Y2 = Y1 + 126;    // conector: Archivo SemiBold, caixa alta espaçada
const LOCK_H = 210, LOCK_Y = Y2 + 56;       // assinatura horizontal (topo); termina em ~75% da altura

const OPC = { fitTo: { mode: 'original' }, background: 'rgba(0,0,0,0)',
  font: { loadSystemFonts: false, defaultFontFamily: 'Archivo SemiBold',
    fontFiles: [path.join(TIPO, 'fraunces-latin-900-italic.ttf'), path.join(TIPO, 'archivo-latin-600-normal.ttf')] } };

const nomeSvg = (extra = '') => `<text x="${CX}" y="${Y1}" text-anchor="middle" font-family="Fraunces" font-style="italic" ` +
  `font-weight="900" font-size="${TAM}" fill="${VERMELHO}"${extra}>Camisa Raiz</text>`;

// onde termina "Camisa" e começa "Raiz", medido na tinta: as duas palavras sobem separadas
function tinta(svgInterno) {
  const px = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${svgInterno}</svg>`, OPC).render().pixels;
  const cols = new Uint8Array(W);
  for (let y = Y1 - TAM; y < Y1 + TAM * 0.3; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 8) cols[x] = 1;
  return cols;
}
const colsNome = tinta(nomeSvg());
let corte = CX;
{
  // o maior vão sem tinta perto do meio da linha é o espaço entre as palavras
  let melhor = 0, ini = -1;
  for (let x = Math.round(CX - TAM * 2.5); x < CX + TAM * 2.5; x++) {
    if (!colsNome[x]) { if (ini < 0) ini = x; }
    else if (ini >= 0) { if (x - ini > melhor) { melhor = x - ini; corte = Math.round((ini + x) / 2); } ini = -1; }
  }
}

function palavra(id, x0, x1, t0, t) {
  // a palavra sobe de trás de uma linha invisível (máscara) e acende
  const p = saida((t - t0) / 0.62);
  if (p <= 0) return '';
  const dy = (1 - p) * TAM * 0.62;
  return `<clipPath id="${id}"><rect x="${x0}" y="${Y1 - TAM * 1.1}" width="${x1 - x0}" height="${TAM * 1.4}"/></clipPath>` +
    `<g clip-path="url(#${id})"><g transform="translate(0 ${dy.toFixed(2)})" opacity="${clamp(p * 1.6).toFixed(3)}">${nomeSvg()}</g></g>`;
}

function cena(t) {
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  s += palavra('camisa', 0, corte, T.nome, t);
  s += palavra('raiz', corte, W, T.nome + 0.09, t);
  const pc = saida((t - T.conector) / 0.5);
  if (pc > 0) {
    // letter-spacing também entra depois da última letra: meio espaço para a direita recentra a linha
    s += `<text x="${CX + ESP / 2}" y="${(Y2 + (1 - pc) * 24).toFixed(2)}" text-anchor="middle" font-family="Archivo SemiBold" ` +
      `font-weight="600" font-size="${CON}" letter-spacing="${ESP}" fill="${VINHO}" opacity="${pc.toFixed(3)}">A CAMISA OFICIAL DA</text>`;
  }
  const pa = saida((t - T.assinatura) / 0.7);
  if (pa > 0) {
    const esc = (LOCK_H / vb[3]) * (0.94 + 0.06 * pa);
    s += `<g opacity="${pa.toFixed(3)}" transform="translate(${CX} ${LOCK_Y + LOCK_H / 2}) scale(${esc.toFixed(5)}) ` +
      `translate(${-vb[2] / 2} ${-vb[3] / 2})">${miolo}</g>`;
  }
  return s + '</svg>';
}

// buffers de 4K reaproveitados: alocar a cada quadro estoura a memória antes de o coletor de lixo agir
const acc = new Float32Array(W * H * 4);
const out = Buffer.alloc(W * H * 4);
const linhas = Buffer.alloc((W * 4 + 1) * H);
const coletar = () => { if (global.gc) global.gc(); };

function quadro(t) {
  // borrão de movimento: média de sub-quadros (alfa pré-multiplicado para não escurecer as bordas)
  acc.fill(0);
  out.fill(0);
  for (let k = 0; k < SUB; k++) {
    const tk = t + ((k + 0.5) / SUB - 0.5) * SHUTTER / FPS;
    let px = new Resvg(cena(tk), OPC).render().pixels;
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3] / 255;
      if (a === 0) continue;
      acc[i] += px[i] * a; acc[i + 1] += px[i + 1] * a; acc[i + 2] += px[i + 2] * a; acc[i + 3] += a;
    }
    px = null;
    coletar();
  }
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
  for (let y = 0; y < H; y++) { linhas[y * (W * 4 + 1)] = 0; rgba.copy(linhas, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4); }
  const crc = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return b => { let c = -1; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }; })();
  const bloco = (tipo, dados) => { const b = Buffer.alloc(12 + dados.length); b.writeUInt32BE(dados.length, 0); b.write(tipo, 4); dados.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + dados.length)), 8 + dados.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6;
  fs.writeFileSync(arq, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', ihdr),
    bloco('IDAT', zlib.deflateSync(linhas, { level: 6 })), bloco('IEND', Buffer.alloc(0))]));
}

// os finalizadores do resvg (que devolvem a memória nativa) só rodam quando o laço cede a vez ao Node
const ceder = () => new Promise(r => setImmediate(r));

async function principal() {
  const a = process.argv.slice(2);
  if (a[0] === '--still') {
    png(quadro(Number(a[2])), a[1]);
    return;
  }
  const pasta = a[0], q0 = Number(a[1] || 721), q1 = Number(a[2] || 840);
  fs.mkdirSync(pasta, { recursive: true });
  let parado = null;
  for (let q = q0; q <= q1; q++) {
    const t = (q - 1) / FPS;
    if (t + SHUTTER / FPS < T.nome) continue;                 // antes do título: nada a compor
    const arq = path.join(pasta, `t${String(q).padStart(4, '0')}.png`);
    if (t - SHUTTER / FPS > FIM_ANIM) {                       // camada parada: grava uma vez e copia
      if (!parado) { parado = arq; png(quadro(t), arq); } else fs.copyFileSync(parado, arq);
    } else {
      png(quadro(t), arq);
    }
    coletar();
    await ceder();
  }
}

principal();

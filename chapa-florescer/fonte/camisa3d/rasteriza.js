// Rasteriza as artes-finais da Camisa Raiz (SVG em mm) em PNG com fundo transparente, para as estampas do 3D.
// uso: node rasteriza.js        (grava tex/peito.png, tex/costas.png e tex/manga.png; ~68 px/mm no peito e na manga, para os closes em 4K)
const fs = require('fs');
const path = require('path');
const { Resvg } = require('@resvg/resvg-js');

const ARTES = path.resolve(__dirname, '..', '..', 'artes', 'camisas');
const TEX = path.join(__dirname, 'tex');
fs.mkdirSync(TEX, { recursive: true });
for (const [arq, nome, larg] of [['A-raiz_frente-peito_90mm_creme.svg', 'peito', 6144],
                                  ['A-raiz_costas_260mm_creme.svg', 'costas', 8192],
                                  ['A-raiz_manga_90mm_creme.svg', 'manga', 6144]]) {
  const svg = fs.readFileSync(path.join(ARTES, arq), 'utf8');
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: larg }, background: 'rgba(0,0,0,0)' }).render();
  fs.writeFileSync(path.join(TEX, `${nome}.png`), r.asPng());
  console.log(nome, r.width, 'x', r.height);
}

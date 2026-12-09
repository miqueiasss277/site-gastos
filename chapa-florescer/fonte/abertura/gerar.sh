#!/usr/bin/env bash
# Gera a abertura animada da Chapa Florescer (10 s, 1920x1080, 30 fps, com som)
# em chapa-florescer/abertura/abertura-chapa-florescer_1080p.mp4.
#
# Precisa de Python 3 com numpy e scipy, Node 18 ou mais novo e ffmpeg com libx264.
# Demora alguns minutos: cada quadro soma de 8 a 32 renderizações, para o desfoque de movimento.
set -euo pipefail
cd "$(dirname "$0")"
[ -d node_modules ] || npm install --no-audit --no-fund

# 1. A logo em partes separadas, com a geometria oficial de fonte/brand.py
python3 geometria.py
# 2. Tempos da animação, para o som sair sincronizado
node -e "require('fs').writeFileSync('tempos.json', JSON.stringify(require('./cena').T))"

# 3. Quadros sem perdas, em 4 trechos de custo parecido, renderizados em paralelo
mkdir -p seg
B=(0 76 113 176 300)
pids=()
for k in 0 1 2 3; do
  node render.js seg "${B[$k]}" "${B[$((k + 1))]}" "seg/s$k.mkv" & pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done
printf "file 's%d.mkv'\n" 0 1 2 3 > seg/lista.txt

# 4. Som sintetizado, sincronizado com os tempos da animação
python3 som.py som.wav

# 5. MP4 final: H.264 em cores BT.709, AAC 256 kb/s
OUT=../../abertura/abertura-chapa-florescer_1080p.mp4
ffmpeg -hide_banner -v error -y -f concat -safe 0 -i seg/lista.txt -i som.wav -map 0:v -map 1:a \
  -vf "setpts=N/30/TB,scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p" -r 30 \
  -c:v libx264 -profile:v high -level 4.1 -preset slow -crf 16 -g 60 \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -c:a aac -b:a 256k -ar 48000 -movflags +faststart -shortest \
  -metadata title="Chapa Florescer: abertura" "$OUT"
echo "ok: $OUT"

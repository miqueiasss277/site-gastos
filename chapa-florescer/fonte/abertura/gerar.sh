#!/usr/bin/env bash
# Gera a abertura animada da Chapa Florescer (10 s, 30 fps, com som) em chapa-florescer/abertura/:
#   abertura-chapa-florescer_1080p.mp4      16:9, 1920x1080, para apresentação e telão
#   abertura-chapa-florescer_vertical.mp4   9:16, 1080x1920, para Reels e Stories
#
# Uso: bash gerar.sh            gera os dois formatos
#      bash gerar.sh 9x16       gera só um (16x9 ou 9x16)
#
# Precisa de Python 3 com numpy e scipy, Node 18 ou mais novo e ffmpeg com libx264.
# Demora alguns minutos por formato: cada quadro soma de 8 a 32 renderizações, para o desfoque de movimento.
set -euo pipefail
cd "$(dirname "$0")"
[ -d node_modules ] || npm install --no-audit --no-fund

# 1. A logo em partes separadas, com a geometria oficial de fonte/brand.py (um arquivo por formato)
python3 geometria.py
# 2. Tempos da animação, iguais nos dois formatos, para o som sair sincronizado
node -e "require('fs').writeFileSync('tempos.json', JSON.stringify(require('./cena').T))"
# 3. Som sintetizado nos mesmos tempos
python3 som.py som.wav

gerar() {
  local fmt=$1 out=$2 titulo=$3
  # 4. Quadros sem perdas, em 4 trechos de custo parecido, renderizados em paralelo
  rm -rf seg && mkdir -p seg
  local B=(0 76 113 176 300) pids=()
  for k in 0 1 2 3; do
    FORMATO=$fmt node render.js seg "${B[$k]}" "${B[$((k + 1))]}" "seg/s$k.mkv" & pids+=($!)
  done
  for p in "${pids[@]}"; do wait "$p"; done
  printf "file 's%d.mkv'\n" 0 1 2 3 > seg/lista.txt
  # 5. MP4 final: H.264 em cores BT.709, AAC 256 kb/s
  ffmpeg -hide_banner -v error -y -f concat -safe 0 -i seg/lista.txt -i som.wav -map 0:v -map 1:a \
    -vf "setpts=N/30/TB,scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p" -r 30 \
    -c:v libx264 -profile:v high -level 4.1 -preset slow -crf 16 -g 60 \
    -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
    -c:a aac -b:a 256k -ar 48000 -movflags +faststart -shortest \
    -metadata title="$titulo" "$out"
  rm -rf seg
  echo "ok: $out"
}

for fmt in ${1:-16x9 9x16}; do
  case $fmt in
    16x9) gerar 16x9 ../../abertura/abertura-chapa-florescer_1080p.mp4 "Chapa Florescer: abertura" ;;
    9x16) gerar 9x16 ../../abertura/abertura-chapa-florescer_vertical.mp4 "Chapa Florescer: abertura (vertical)" ;;
    *) echo "formato desconhecido: $fmt (use 16x9 ou 9x16)"; exit 1 ;;
  esac
done

#!/usr/bin/env bash
# Gera a campanha vertical da Camisa Raiz (35 s, 24 fps, 2160 x 3840, com som) em chapa-florescer/camisa-3d/.
#
# Uso: PY=/caminho/python bash gerar_campanha.sh     python com o módulo do Blender (pip install bpy)
#      PCT=20 bash gerar_campanha.sh                  prévia em 20% da resolução, em trabalho/campanha/
#
# Precisa de Python 3.13 com bpy 5.x (o 3D), Python 3 com numpy, scipy e Pillow (trilha e montagem),
# Node 18 ou mais novo e ffmpeg com libx264.
# Em 4K, cada quadro leva de 50 s (planos abertos) a 1 min e meio (closes) num processador de 4 núcleos:
# umas 15 h para os 840 quadros. Pode ser interrompido: rodando de novo, os quadros prontos são pulados.
# O tecido ao vento fica guardado em trabalho/campanha/vento.pc2; apague o arquivo para simular de novo.
set -euo pipefail
cd "$(dirname "$0")"
PY=${PY:-python3}
TRAB=${TRAB:-trabalho/campanha}
DEST=../../camisa-3d
mkdir -p "$TRAB" "$DEST"
[ -d node_modules ] || npm install --no-audit --no-fund

# 1. As artes-finais da camisa viram texturas das estampas (na resolução dos closes em 4K)
node rasteriza.js
# 2. Tecido ao vento: a camisa simulada recebe a brisa e cada quadro passa pelo acabamento (uns 15 min)
[ -f "$TRAB/vento.pc2" ] || "$PY" vento.py camisa_simulada.blend "$TRAB/vento.pc2"
# 3. Cena: acabamento, materiais, estúdio, câmeras, luzes e animação dos 12 planos
"$PY" campanha3d.py camisa_simulada.blend "$TRAB/vento.pc2" "$TRAB/cena.blend"
# 4. Título do plano final e trilha, nos mesmos tempos
node --expose-gc titulo_campanha.js "$TRAB/titulo"
python3 som_campanha.py "$TRAB/som.wav"
# 5. Render e montagem
if [ -n "${PCT:-}" ]; then
  PCT="$PCT" "$PY" render_campanha.py "$TRAB/cena.blend" "$TRAB/previa_$PCT"
  PREVIA=1 python3 montar_campanha.py "$TRAB/previa_$PCT" "$TRAB/titulo" "$TRAB/som.wav" "$TRAB"
  echo "ok: $TRAB/camisa-raiz-campanha_previa.mp4"
  exit 0
fi
"$PY" render_campanha.py "$TRAB/cena.blend" "$TRAB/quadros"
python3 montar_campanha.py "$TRAB/quadros" "$TRAB/titulo" "$TRAB/som.wav" "$DEST"
python3 quadros_campanha.py "$TRAB/quadros" "$TRAB/titulo" "$DEST/campanha-quadros-chave.jpg" "$DEST/campanha-capa.jpg"
echo "ok: $DEST/camisa-raiz-campanha_4k.mp4 e $DEST/camisa-raiz-campanha_1080x1920.mp4"

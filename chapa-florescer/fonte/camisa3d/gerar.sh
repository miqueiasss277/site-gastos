#!/usr/bin/env bash
# Gera o filme 3D da Camisa Raiz (17,5 s, 24 fps, 1920x1080, com som) em chapa-florescer/camisa-3d/.
#
# Uso: bash gerar.sh
#      PY=/caminho/python bash gerar.sh    python com o módulo do Blender (pip install bpy)
#      SIMULAR=1 bash gerar.sh             refaz a simulação do tecido em vez de usar camisa_simulada.blend
#
# Precisa de Python 3.13 com bpy 5.x (o 3D), Python 3 com numpy, scipy e Pillow (trilha e montagem),
# Node 18 ou mais novo e ffmpeg com libx264.
# O render no Cycles leva de 15 a 30 s por quadro num processador de 4 núcleos (umas 2,5 h no total).
# Pode ser interrompido: rodando de novo, os quadros prontos são pulados.
set -euo pipefail
cd "$(dirname "$0")"
PY=${PY:-python3}
TRAB=${TRAB:-trabalho}
SAIDA=../../camisa-3d/camisa-raiz-3d_1080p.mp4
mkdir -p "$TRAB" ../../camisa-3d
[ -d node_modules ] || npm install --no-audit --no-fund

# 1. As artes-finais da camisa viram texturas das estampas
node rasteriza.js
# 2. Camisa simulada como tecido (o arquivo já vem pronto; SIMULAR=1 refaz)
MODELO=camisa_simulada.blend
if [ "${SIMULAR:-0}" = 1 ]; then
  "$PY" modelo.py "$TRAB/camisa_simulada.blend" 36
  MODELO="$TRAB/camisa_simulada.blend"
fi
# 3. Cena: acabamento, materiais, estúdio, câmeras e animação
"$PY" cena3d.py "$MODELO" "$TRAB/cena.blend"
# 4. Render dos 420 quadros
"$PY" render_filme.py "$TRAB/cena.blend" "$TRAB/quadros" 1-420
# 5. Título do plano final e trilha, nos mesmos tempos
node titulo.js "$TRAB/titulo"
python3 som.py "$TRAB/som.wav"
# 6. MP4 final
python3 montar.py "$TRAB/quadros" "$TRAB/titulo" "$TRAB/som.wav" "$SAIDA"
python3 quadros_chave.py "$TRAB/quadros" "$TRAB/titulo" ../../camisa-3d/quadros-chave.jpg ../../camisa-3d/capa.jpg
echo "ok: $SAIDA"

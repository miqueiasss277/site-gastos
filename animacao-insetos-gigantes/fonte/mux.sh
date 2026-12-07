#!/bin/bash
set -e
cd /tmp/claude-0/s/872844489080/scratchpad/out
J=$(ffmpeg -hide_banner -i ../proj/mix.wav -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
g() { echo "$J" | python3 -c "import json,sys;print(json.load(sys.stdin)['$1'])"; }
AF="loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset):linear=true"
ffmpeg -y -v error -i video_noaudio.mp4 -i ../proj/mix.wav -map 0:v -map 1:a -c:v copy -af "$AF,aresample=48000" -c:a aac -b:a 192k -shortest -movflags +faststart \
  -metadata title="Insetos Gigantes — Carbonífero" -metadata language=por insetos_gigantes.mp4
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,r_frame_rate -of compact insetos_gigantes.mp4
ffmpeg -hide_banner -i insetos_gigantes.mp4 -af ebur128=peak=true -f null - 2>&1 | grep -A14 Summary | grep -E "I:|Peak:"

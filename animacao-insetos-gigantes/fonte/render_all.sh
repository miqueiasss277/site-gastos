#!/bin/bash
set -e
cd /tmp/claude-0/s/872844489080/scratchpad/anim
TOT=$(node -e "const t=require('../proj/timeline.json');console.log(Math.round(t.duration*t.fps))")
Q=$(( (TOT + 3) / 4 ))
for k in 0 1 2 3; do
  f0=$((k*Q)); f1=$(( (k+1)*Q )); [ $f1 -gt $TOT ] && f1=$TOT
  ( node render.js pipe $f0 $f1 | ffmpeg -y -v error -f rawvideo -pix_fmt rgba -s 1920x1080 -r 30 -i - -c:v libx264 -preset medium -crf 17 -pix_fmt yuv420p -threads 1 ../out/seg_$k.mp4 ) 2> ../out/log_$k.txt &
done
wait
cd ../out && printf "file 'seg_0.mp4'\nfile 'seg_1.mp4'\nfile 'seg_2.mp4'\nfile 'seg_3.mp4'\n" > list.txt
ffmpeg -y -v error -f concat -safe 0 -i list.txt -c copy video_noaudio.mp4
echo DONE $TOT

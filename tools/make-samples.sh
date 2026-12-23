#!/bin/sh
# Makes clearly labelled SAMPLE clips in every shape for testing. Needs ffmpeg.
set -e
OUT="${1:-tests/fixtures}"; mkdir -p "$OUT"
FONT=$(fc-match -f '%{file}' 'sans:bold')
clip() { # name width height seconds colours seed extra-args
  ffmpeg -v error -y -f lavfi -i "gradients=s=$2x$3:d=$4:r=30:$5:seed=$6:speed=0.02:n=4" -f lavfi -i "sine=frequency=220:duration=$4" \
    -vf "drawtext=fontfile=$FONT:text='SAMPLE':fontcolor=white:fontsize=w/7:x=(w-tw)/2:y=(h-th)/2,drawtext=fontfile=$FONT:text='%{pts\:hms}':fontcolor=white:fontsize=w/16:x=(w-tw)/2:y=(h+w/5)/2" \
    -pix_fmt yuv420p -shortest $7 "$OUT/$1"
}
X="-c:v libx264 -preset ultrafast -c:a aac"
clip "SAMPLE vertical ad.mp4" 720 1280 6 "c0=0x0b3d91:c1=0xff6b35:c2=0xf7c59f:c3=0x1a936f" 3 "$X" &
clip "SAMPLE skincare UGC.mp4" 720 900 5 "c0=0xd7263d:c1=0xf46036:c2=0x2e294e:c3=0x1b998b" 7 "$X" &
clip "SAMPLE square promo.mp4" 720 720 4 "c0=0x3a0ca3:c1=0x4cc9f0:c2=0xf72585:c3=0x06d6a0" 11 "$X" &
clip "SAMPLE wide VSL.mp4" 1280 720 8 "c0=0x264653:c1=0xe9c46a:c2=0xe76f51:c3=0x2a9d8f" 5 "$X" &
clip "SAMPLE web clip.webm" 640 360 3 "c0=0x003049:c1=0xd62828:c2=0xfcbf49:c3=0xeae2b7" 9 "-c:v libvpx -b:v 1M -deadline realtime -cpu-used 8 -c:a libopus" &
wait
# A phone held upright: stored sideways (1280x720) with a "rotate me" note.
ffmpeg -v error -y -i "$OUT/SAMPLE wide VSL.mp4" -t 4 -c copy "$OUT/tmp.mp4"
ffmpeg -v error -y -display_rotation 90 -i "$OUT/tmp.mp4" -c copy "$OUT/SAMPLE phone clip.mov"; rm "$OUT/tmp.mp4"
ffmpeg -v error -y -f lavfi -i "gradients=s=1600x900:n=3:seed=4" -frames:v 1 "$OUT/SAMPLE wide picture.jpg"

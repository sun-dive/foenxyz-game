#!/bin/bash
# © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
# Measures a clip: each stream's length, the sound's segments, and the picture's flashes.
f="$1"; d=$(dirname "$0")
echo "== lengths"; ffprobe -v error -show_entries stream=codec_type,codec_name,duration -of csv=p=0 "$f"
ffmpeg -v error -y -i "$f" -vn -ac 1 -ar 48000 -f f32le "$f.f32"
echo "== sound segments"; node "$d/segments.mjs" "$f.f32"; rm -f "$f.f32"
echo "== flashes (mean brightness jumps)"
ffprobe -v error -f lavfi -i "movie='$f',signalstats" -show_entries frame=pts_time:frame_tags=lavfi.signalstats.YAVG -of csv=p=0 2>/dev/null |
  awk -F, '{t=$1; y=$2; if (NR>1 && y-py>4) printf "  %.1f -> %.1f at %.2f s\n", py, y, t; py=y}'

#!/bin/bash
# Renders -> the pictures the app loads. Usage: export.sh <render dir> <public/book>
set -e
R=$1; P=$2; T=$R/tmp; mkdir -p "$T"
# a soft, deep shadow under the book, so it stands clear of the grass
under() {
  local size w h; size=$(magick identify -format '%wx%h' "$R/$1.png"); w=${size%x*}; h=${size#*x}
  # the renderer leaves a faint veil over the whole frame: cut it away and fade the edges
  magick "$R/$1.png" -channel A -level 9%,100% +channel "$T/clean.png"
  magick -size "$size" xc:black -fill white -draw "rectangle 40,40 $((w-40)),$((h-40))" -blur 0x14 "$T/edge.png"
  magick "$T/clean.png" \( +clone -alpha extract "$T/edge.png" -compose multiply -composite \) -compose copy_opacity -composite "$T/clean.png"
  # then a deeper, soft shadow of the book itself, so it stands clear of the grass
  magick "$T/clean.png" -alpha extract -threshold 92% -blur 0x34 "$T/soft.png"
  magick -size "$size" xc:black "$T/soft.png" -compose copy_opacity -composite -channel A -evaluate multiply 0.62 +channel -roll +18+26 \
    "$T/clean.png" -compose over -composite "$T/$1.png"; }
for n in open closed; do [ -f "$R/$n.png" ] && under $n && cwebp -quiet -q 86 -alpha_q 92 "$T/$n.png" -o "$P/$n.webp"; done
# the card keeps its own small shadow; only the renderer's faint veil is cut
if [ -f "$R/card.png" ]; then
  magick "$R/card.png" -channel A -level 9%,100% +channel -modulate 94,100,100 "$T/clean.png"
  # a soft shadow on the grass, down and to the right like the book's
  size=$(magick identify -format '%wx%h' "$R/card.png")
  magick "$T/clean.png" -alpha extract -threshold 92% -blur 0x12 "$T/soft.png"
  magick -size "$size" xc:black "$T/soft.png" -compose copy_opacity -composite -channel A -evaluate multiply 0.7 +channel -roll +16+22 \
    "$T/clean.png" -compose over -composite "$T/card.png"
  cwebp -quiet -q 90 -alpha_q 95 "$T/card.png" -o "$P/card.webp"
fi
# the icon's book, cleaned of the renderer's veil; scripts/gen-icons.mjs sets it on the lawn
[ -f "$R/icon_book.png" ] && magick "$R/icon_book.png" -channel A -level 9%,100% +channel -strip "$(dirname "$0")/icon-book.png"
for n in cover endpaper; do [ -f "$R/$n.png" ] && cwebp -quiet -q 86 -alpha_q 92 "$R/$n.png" -o "$P/$n.webp"; done
if [ -f "$R/grass.png" ]; then
  magick "$R/grass.png" -modulate 90,100,100 \( -size 2720x1768 radial-gradient:white-'#808080' \) -compose multiply -composite "$T/grass.png"
  cwebp -quiet -q 80 "$T/grass.png" -o "$P/grass.webp"
fi
ls -l "$P"

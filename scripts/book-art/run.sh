#!/bin/bash
# Renders the book's pictures into public/book. Needs Blender, ImageMagick and cwebp.
#   ./run.sh                      everything
#   ./run.sh closed cover         just those
# Bump VERSION in public/sw.js afterwards: the app keeps the old pictures by address.
set -e
cd "$(dirname "$0")"
BLENDER=${BLENDER:-"/Applications/Blender 5.2.app/Contents/MacOS/Blender"}
A=$PWD/.assets
python3 fetch.py "$A"
[ -f "$A/marble.jpg" ] || magick "$A/marble_full.jpg" -gravity center -crop 84%x86%+0+0 +repage -resize 1600x2000^ -gravity center -extent 1600x2000 "$A/marble.jpg"
[ $# -gt 0 ] || set -- closed cover open endpaper grass card icon
rm -rf .out
SAMPLES=${SAMPLES:-160} "$BLENDER" -b --factory-startup --disable-autoexec -P book.py -- "$A" "$PWD/.out" "$@" | grep -E "^DONE|Error|Traceback"
./export.sh "$PWD/.out" ../../public/book

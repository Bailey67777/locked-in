#!/bin/sh
# Renders the pictures of the book in public/book: ./run.sh grass open closed cover endpaper
# -> out/<name>.(jpg|webp). grass.jpg is then turned into public/book/grass.webp with `cwebp -q 80`.
# The photos it is made from are public domain (CC0) and fetched on the first run.
cd "$(dirname "$0")" && mkdir -p out
P=https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/fabric_leather_01/fabric_leather_01
[ -f leather.jpg ] || curl -sfL -o leather.jpg "${P}_diff_2k.jpg"
[ -f leather_n.jpg ] || curl -sfL -o leather_n.jpg "${P}_nor_gl_2k.jpg"
if [ ! -f grass.jpg ]; then
  curl -sfL -o grass.zip "https://ambientcg.com/get?file=Grass001_2K-JPG.zip" && unzip -oq grass.zip "*Color.jpg" "*NormalGL.jpg" &&
  mv Grass001_2K-JPG_Color.jpg grass.jpg && mv Grass001_2K-JPG_NormalGL.jpg grass_n.jpg && rm grass.zip
fi
for n in "$@"; do
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --allow-file-access-from-files --virtual-time-budget=60000 --user-data-dir="$PWD/profile-$n" --dump-dom "file://$PWD/render.html#$n" 2>/dev/null > out/$n.dom
  python3 -I - "$n" <<'P'
import sys,re,base64
n=sys.argv[1]; s=open(f'out/{n}.dom').read()
m=re.search(r'<pre id="out">data:image/(\w+);base64,([^<]+)</pre>',s)
if not m: print(n,'FAILED',s[-1500:]); sys.exit(1)
ext={'jpeg':'jpg'}.get(m.group(1),m.group(1))
b=base64.b64decode(m.group(2)); open(f'out/{n}.{ext}','wb').write(b); print(n,ext,len(b)//1024,'KB')
P
  rm -f out/$n.dom
done

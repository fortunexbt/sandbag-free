#!/bin/sh
# Renders site/bags/1..14.webp, the sandbags on the page. About 20 seconds each on an Apple GPU.
#   sh art/bags.sh
# Needs Blender (made with 5.3), ImageMagick, cwebp, and python3 with fonttools, brotli and pillow. Set BLENDER if it isn't in /Applications.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
blender=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fonttools varLib.instancer "$here/../site/fonts/archivo.woff2" wdth=75 wght=800 -o "$tmp/font.ttf"
python3 "$here/labels.py" "$tmp/font.ttf" "$tmp"
i=1
while [ "$i" -le 14 ]; do
  "$blender" -b --factory-startup -P "$here/bag.py" -- "$i" "$tmp/b$i.png" 900 64 "$tmp/l$i.png" > /dev/null
  # Fill the frame, then a soft shadow under it.
  magick "$tmp/b$i.png" -trim +repage -resize '640x228!' -background none -gravity north -extent 640x240 \
    \( +clone -background black -shadow 45x5+0+6 \) +swap -background none -layers merge +repage -gravity center -crop 640x240+0+0 +repage "$tmp/t$i.png"
  cwebp -quiet -q 80 -alpha_q 85 "$tmp/t$i.png" -o "$here/../site/bags/$i.webp"
  i=$((i + 1))
done

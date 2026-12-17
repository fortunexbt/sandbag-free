#!/bin/sh
# art/xqc.png (the cut-out) -> site/face.txt, the pixels xqc draws in the terminal and the page draws on canvas.
# One line per pixel row, six hex digits per pixel, ------ where it is transparent. Needs ImageMagick; run it
# after changing the art, then node scripts/sync.mjs.
set -eu
cd "$(dirname "$0")/.."
w=34 h=36
magick art/xqc.png -resize "${w}x${h}!" -modulate 100,130 -sigmoidal-contrast 2x50% -depth 8 rgba:- |
  od -An -v -tu1 | tr -s ' \n' '\n\n' | grep . |
  awk -v w="$w" '
    { v[++n] = $1 }
    END {
      for (i = 1; i <= n; i += 4) {
        line = line (v[i + 3] < 128 ? "------" : sprintf("%02x%02x%02x", v[i], v[i + 1], v[i + 2]))
        if (++x == w) { print line; line = ""; x = 0 }
      }
    }' > site/face.txt
echo "wrote site/face.txt ($(awk 'END { print NR }' site/face.txt) rows)"

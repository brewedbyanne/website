#!/bin/bash
# Makes the site's favicon files from glasses.js (classic: white glasses on black):
#   resources/img/favicon.svg             the vector drawing, sharp at any size (modern browsers)
#   resources/img/favicon.ico             16px (hand-placed pixels), 32px and 48px, for older browsers
#   resources/img/apple-touch-icon.png    180px, for iPhone and iPad home screens
# Run it after changing glasses.js: tools/favicon/make.sh
set -e
cd "$(dirname "$0")"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
page="file://$PWD/render.html"
img="../../resources/img"
work="$(mktemp -d)"

shot() { # what size output
    "$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
        --default-background-color=00000000 --window-size="$2,$2" --virtual-time-budget=2000 \
        --screenshot="$3" "$page?what=$1&size=$2" >/dev/null 2>&1
}

node -e "global.window = {}; require('./glasses.js'); console.log(window.Glasses.glassesSvg('classic').replace(/ width=\"32\" height=\"32\"/, '').replace(/\n\s*/g, ''))" > "$img/favicon.svg"
shot pixels 16 "$work/16.png"
shot drawing 32 "$work/32.png"
shot drawing 48 "$work/48.png"
shot square 180 "$img/apple-touch-icon.png"

# An .ico is a short header, a list of sizes, then each size's picture (PNGs, which every browser
# that reads .ico files understands)
python3 - "$work" "$img/favicon.ico" <<'PY'
import struct, sys
work, out = sys.argv[1], sys.argv[2]
pictures = [(size, open(f'{work}/{size}.png', 'rb').read()) for size in (16, 32, 48)]
data = struct.pack('<HHH', 0, 1, len(pictures))
offset = 6 + 16 * len(pictures)
for size, png in pictures:
    data += struct.pack('<BBBBHHII', size, size, 0, 0, 1, 32, len(png), offset)
    offset += len(png)
data += b''.join(png for _, png in pictures)
open(out, 'wb').write(data)
PY
rm -rf "$work"
ls -l "$img"/favicon* "$img/apple-touch-icon.png"

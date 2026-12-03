#!/bin/bash
# Saves Car Coder's Home Screen icon (drawn by icon.html) as PNGs, in headless Chrome:
#   resources/img/car-coder-icon-{180,192,512}.png
# Run it from anywhere after changing icon.html: tools/car-coder-art/render.sh
set -e
cd "$(dirname "$0")"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
img=../../resources/img
"$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --default-background-color=ffffffff --window-size=512,512 --virtual-time-budget=2000 \
    --screenshot="$img/car-coder-icon-512.png" "file://$PWD/icon.html" >/dev/null 2>&1
sips -z 192 192 "$img/car-coder-icon-512.png" --out "$img/car-coder-icon-192.png" >/dev/null
sips -z 180 180 "$img/car-coder-icon-512.png" --out "$img/car-coder-icon-180.png" >/dev/null
echo "icons saved"

#!/bin/bash
# Saves Monster Maze's pictures as PNGs, drawn by render.html in headless Chrome:
#   resources/img/monster-maze/<monster>.png and box.png   512px, used by the game
#   resources/img/monster-maze-icon-{180,192,512}.png       the Home Screen icon
#   tools/monster-maze-art/png/                             1024px copies and a sheet per series (sheet-<series>.png), for using elsewhere
# Run it from anywhere after changing art.js: tools/monster-maze-art/render.sh
set -e
cd "$(dirname "$0")"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
page="file://$PWD/render.html"
game="../../resources/img/monster-maze"
mkdir -p "$game" png

shot() { # what size width height output [background]
    "$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
        --default-background-color="${6:-00000000}" --window-size="$3,$4" --virtual-time-budget=3000 \
        --screenshot="$5" "$page?what=$1&size=$2" >/dev/null 2>&1
}

ids=$(grep -o "id: '[a-z]*', series" ../../resources/js/monster-maze-monsters.js | cut -d"'" -f2)
for id in $ids box; do
    shot "$id" 512 512 512 "$game/$id.png"
    shot "$id" 1024 1024 1024 "png/$id.png"
    echo "$id"
done
shot icon 512 512 512 ../../resources/img/monster-maze-icon-512.png ffffffff
sips -z 192 192 ../../resources/img/monster-maze-icon-512.png --out ../../resources/img/monster-maze-icon-192.png >/dev/null
sips -z 180 180 ../../resources/img/monster-maze-icon-512.png --out ../../resources/img/monster-maze-icon-180.png >/dev/null
# One sheet per series, as tall as its rows of four need (sheet.png is Candy Forest, as before)
for series in $(grep -o "{ id: '[a-z]*', name:" ../../resources/js/monster-maze-monsters.js | cut -d"'" -f2); do
    count=$(grep -c "series: '$series'" ../../resources/js/monster-maze-monsters.js)
    "$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --default-background-color=ffffffff \
        --window-size="1280,$((140 + (count + 3) / 4 * 395))" --virtual-time-budget=3000 \
        --screenshot="png/sheet-$series.png" "$page?what=sheet&series=$series" >/dev/null 2>&1
done
cp png/sheet-candy.png png/sheet.png
echo "icons and sheets"

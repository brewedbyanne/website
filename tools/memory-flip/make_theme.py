#!/usr/bin/env python3
"""
Builds a picture theme for Memory Flip (memory-flip.html).

    python3 tools/memory-flip/make_theme.py cars

A theme is one file, tools/memory-flip/themes/<theme>.json, plus a folder of pictures. This trims
the empty edges off every picture, shrinks it to a small .webp and saves the lot, with the theme's
details, in resources/memory-flip/<theme>/. It also lists the theme in
resources/memory-flip/themes.json, which is where the game looks. With two or more themes in that
list, a Theme button shows up in the game by itself. No game code changes.

The smallest theme that works:

    {
        "id": "dinosaurs",
        "name": "Dinosaurs",
        "one": "dinosaur", "many": "dinosaurs",
        "pictures": "~/Pictures/dinosaurs"
    }

Every .png, .jpg, .webp or .svg in the folder becomes a card, named after its file
(triceratops.png is "Triceratops"). It needs at least 24 pictures to fill the biggest board.
Everything else is optional:

    "colors"   page, shade, ink, accent and back (the back of the cards)
    "back"     a picture for the card backs (an .svg next to the theme's file); a "?" without one
    "credit"   a line about where the pictures came from, on the welcome and grown-ups panels
    "items"    the cards, to say more than a file name can: id (the file's name), name, tier
               (1 = everyone knows it, 2 = some people do, 3 = obscure; boards mix them), about
               (a short fact shown on a match) and say (how to pronounce it, for make_voices.py)
    "skip"     pictures to leave out, and why
    "apart"    groups that look too much alike to be fair, so they never share a board
    "sets"     special boards where everything has something in common: id, name, line (said out
               loud) and either items (a list of ids) or about (what their facts start with)

Afterwards, check it with  node tools/memory-flip-check.js  and record the names with
tools/voices/make_voices.py. Needs cwebp and dwebp (brew install webp).
"""
import json
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'resources' / 'memory-flip'
KINDS = ['.svg', '.png', '.webp', '.jpg', '.jpeg']
WIDEST, TALLEST = 360, 300  # px: sharp on an iPad at the biggest card size, and still small to load
COLORS = {'page': '#7cc6fe', 'shade': '#4aa8ee', 'ink': '#1b1d24', 'accent': '#d62839', 'back': '#2b3a67'}


def pixels(path):
    """(width, height, RGBA bytes), by way of the webp tools"""
    with tempfile.TemporaryDirectory() as folder:
        copy = Path(folder) / 'copy.webp'
        subprocess.run(['cwebp', '-quiet', '-lossless', '-exact', '-z', '0', str(path), '-o', str(copy)], check=True)
        raw = subprocess.run(['dwebp', '-quiet', '-pam', str(copy), '-o', '-'], check=True, capture_output=True).stdout
    head, body = raw.split(b'ENDHDR\n', 1)
    size = dict(line.split(None, 1) for line in head.decode().split('\n') if ' ' in line)
    return int(size['WIDTH']), int(size['HEIGHT']), body


def picture_box(path):
    """Where the picture really is: x, y, width and height without the empty edges, whether those
    are see-through or white"""
    w, h, body = pixels(path)
    red, green, blue, alpha = (body[i::4] for i in range(4))
    ink = bytes(a if a > 25 and (r < 244 or g < 244 or b < 244) else 0 for r, g, b, a in zip(red, green, blue, alpha))
    rows = [y for y in range(h) if any(ink[y * w:(y + 1) * w])]
    cols = [x for x in range(w) if any(ink[x::w])]
    if not rows:  # white on nothing: go by what isn't see-through
        return 0, 0, w, h
    return cols[0], rows[0], cols[-1] - cols[0] + 1, rows[-1] - rows[0] + 1


def shrink(job):
    source, target = job
    if source.suffix == '.svg':
        shutil.copy(source, target)
        return target.stat().st_size
    x, y, w, h = picture_box(source)
    scale = min(WIDEST / w, TALLEST / h, 1)
    subprocess.run(['cwebp', '-quiet', '-q', '86', '-alpha_q', '95', '-m', '6', '-crop', str(x), str(y), str(w), str(h),
                    '-resize', str(max(1, round(w * scale))), str(max(1, round(h * scale))), str(source), '-o', str(target)], check=True)
    return target.stat().st_size


def main(theme_id):
    config = json.loads((HERE / 'themes' / f'{theme_id}.json').read_text())
    assert config['id'] == theme_id, f'"id" should be "{theme_id}", like the file name'
    folder = Path(config['pictures']).expanduser()
    if not folder.is_absolute():
        folder = HERE / folder
    files = {}
    for path in sorted(folder.iterdir()):
        if path.suffix.lower() in KINDS and path.stem not in files:
            files[path.stem] = path
    skip = config.get('skip', {})
    items = config.get('items') or [{'id': stem, 'name': stem.replace('-', ' ').replace('_', ' ').capitalize()} for stem in files]
    items = [item for item in items if item['id'] not in skip]
    missing = [item['id'] for item in items if item['id'] not in files]
    assert not missing, f'no picture for: {", ".join(missing)}'

    # Pictures nobody's named yet are easy to miss, so say so
    named = {item['id'] for item in items} | set(skip)
    extra = [stem for stem in files if stem not in named]
    if extra:
        print(f'not used (add them to items or skip): {", ".join(extra)}')

    out = OUT / theme_id
    if out.exists():
        shutil.rmtree(out)  # everything in it is made here
    out.mkdir(parents=True)
    jobs = []
    for item in items:
        source = files[item['id']]
        item['file'] = item['id'] + ('.svg' if source.suffix == '.svg' else '.webp')
        jobs.append((source, out / item['file']))
    with ProcessPoolExecutor(6) as pool:
        sizes = list(pool.map(shrink, jobs, chunksize=8))

    sets = []
    for group in config.get('sets', []):
        ids = group.get('items') or [item['id'] for item in items if item.get('about', '').startswith(group['about'])]
        sets.append({'id': group['id'], 'name': group['name'], 'line': group['line'], 'items': [i for i in ids if i not in skip]})

    theme = {key: config[key] for key in ('id', 'name', 'one', 'many')}
    theme['colors'] = {**COLORS, **config.get('colors', {})}
    back = config.get('back')
    if back:
        shutil.copy(HERE / 'themes' / back, out / 'back.svg')
        theme['back'] = 'back.svg'
    if config.get('credit'):
        theme['credit'] = config['credit']
    theme.update(apart=config.get('apart', []), sets=sets, items=items)
    (out / 'theme.json').write_text(json.dumps(theme, ensure_ascii=False, separators=(',', ':')) + '\n')

    # The list the game reads. A new theme goes at the end; the first one is where everyone starts.
    index = OUT / 'themes.json'
    themes = json.loads(index.read_text()) if index.exists() else []
    themes = [t for t in themes if (OUT / t['id']).is_dir()]  # a theme whose folder was deleted is gone
    entry = {'id': theme_id, 'name': config['name'], 'cover': [item['file'] for item in sorted(items, key=lambda i: i.get('tier', 1))[:4]]}
    themes = [entry if t['id'] == theme_id else t for t in themes]
    if entry not in themes:
        themes.append(entry)
    index.write_text(json.dumps(themes, ensure_ascii=False, indent=4) + '\n')
    print(f'{theme_id}: {len(items)} cards, {sum(sizes) / 1e6:.1f} MB of pictures, {len(sets)} special boards')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])

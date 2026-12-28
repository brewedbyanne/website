"""
Records everything Word Mine, Monster Maze, Car Coder, Story Bot, Switching Yard and Memory Flip say, with Kokoro (a free, open-source voice:
https://huggingface.co/hexgrad/Kokoro-82M, Apache 2.0 license), so the games play a natural
voice instead of the iPad's robotic one.

    tools/voices/.venv/bin/python tools/voices/make_voices.py samples   # a few voices to choose from
    tools/voices/.venv/bin/python tools/voices/make_voices.py all       # record every game
    tools/voices/.venv/bin/python tools/voices/make_voices.py all memory-flip       # just one
    tools/voices/.venv/bin/python tools/voices/make_voices.py all memory-flip 1/4   # a quarter of it

A lot of new lines record faster in parts, each in its own process at the same time.

Each line is saved as resources/audio/<game>/<slug>-<hash>.m4a, where the hash comes from the
exact words (see clipName in the games' code, which works it out the same way). So a changed
sentence just gets a new file, and the game falls back to the iPad's voice until it's recorded.
Lines already recorded are skipped; delete a game's folder to record it all again (after
changing VOICE, say).

Setup (once): python3.12 -m venv tools/voices/.venv && tools/voices/.venv/bin/pip install "kokoro>=0.9" soundfile
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro import KPipeline

SITE = Path(__file__).resolve().parents[2]
AUDIO = SITE / 'resources' / 'audio'
SAMPLES = Path(__file__).resolve().parent / 'samples'
RATE = 24000  # Kokoro's sample rate

# The voice, and how fast it talks (1 is normal). Word Mine is a little slow, so he can follow
# a spelling; Monster Maze and Car Coder are a little quick, which sounds excited. Story Bot
# talks at normal speed, since its lines are longer.
VOICE = 'af_heart'
SPEED = {'word-mine': 0.9, 'monster-maze': 1.1, 'car-coder': 1.1, 'story-bot': 1.0, 'switching-yard': 1.05, 'memory-flip': 1.0}


def clip_name(text):
    """slug-hash, matching clipName() in resources/js/word-mine.js, monster-maze.js, car-coder.js, story-bot.js, switching-yard.js and memory-flip.js."""
    h = 0x811C9DC5  # 32-bit FNV-1a over the UTF-8 bytes
    for byte in text.encode('utf-8'):
        h ^= byte
        h = (h * 0x01000193) & 0xFFFFFFFF
    slug = re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')[:32].strip('-')
    return f'{slug}-{h:08x}'


def load_js(path, name):
    """Read a window.<name> = {...} data file with node."""
    code = f"global.window = {{}}; require({json.dumps(str(path))}); console.log(JSON.stringify(window.{name}))"
    return json.loads(subprocess.check_output(['node', '-e', code]))


def memory_flip_themes():
    folder = SITE / 'resources/memory-flip'
    return [json.loads((folder / t['id'] / 'theme.json').read_text()) for t in json.loads((folder / 'themes.json').read_text())]


def how_to_say():
    """Names the voice would get wrong, spelled out in Kokoro's sounds ("say" in a Memory Flip
    theme): {'Peugeot': 'pˈuʒO'}"""
    return {item['name']: item['say'] for theme in memory_flip_themes() for item in theme['items'] if item.get('say')}


def lines_for_games():
    words = load_js(SITE / 'resources/js/word-mine-words.js', 'WORD_MINE_WORDS')
    monsters = load_js(SITE / 'resources/js/monster-maze-monsters.js', 'MONSTER_MAZE_MONSTERS')
    shop = load_js(SITE / 'resources/js/monster-maze-shop.js', 'MONSTER_MAZE_SHOP')
    word_mine = set()
    lone_words = set()
    for level in words['levels']:
        for word, sentence, *_ in level['words']:
            word_mine.update([word, sentence])
            lone_words.add(word)
    # What Monster Maze says when a box opens (see openBox in monster-maze.js)
    monster_maze = set()
    for m in monsters['monsters']:
        shine = {'secret': 'SECRET monster! ', 'rare': 'Rare monster! '}.get(m['rarity'], '')
        monster_maze.update([f"Wow! {shine}You found {m['name']}!", f"Yay! {shine}{m['name']} again!"])
    # A box of coins (openCoins), and a new maze from the Shop (buyTheme)
    # (the biggest box gets a "Wow!", and so does the first coin box, which holds the price of the
    # cheapest maze: FIRST_COINS and BIGGEST_COIN_BOX in monster-maze.js)
    biggest = max(box['coins'] for box in shop['coinBoxes'])
    first = min(theme['price'] for theme in shop['themes'] if theme['price'])
    for coins in [box['coins'] for box in shop['coinBoxes']] + [first]:
        monster_maze.add(f"{'Wow' if coins >= biggest else 'Yay'}! {coins} coins!")
    for theme in shop['themes']:
        if theme['price']:
            monster_maze.add(f"Yay! You got the {theme['name']} maze!")
    # Car Coder: card names as they're tapped, and cheers at the flag (car-coder-lines.js)
    car = load_js(SITE / 'resources/js/car-coder-lines.js', 'CAR_CODER_LINES')
    car_coder = set(car['cards'].values()) | set(car['cheers']) | {car['shortest']}
    # Story Bot: every line it says is in story-bot-lines.js (the stories themselves aren't read aloud)
    story_bot = set()

    def every_line(value):
        if isinstance(value, str):
            story_bot.add(value)
        elif isinstance(value, dict):
            for item in value.values():
                every_line(item)
        else:
            for item in value:
                every_line(item)

    every_line(load_js(SITE / 'resources/js/story-bot-lines.js', 'STORY_BOT_LINES'))
    # Switching Yard: everything in switching-yard-lines.js, plus every word a train can spell,
    # said as "Cat!" (wordLine in switching-yard.js)
    yard = load_js(SITE / 'resources/js/switching-yard-lines.js', 'SWITCHING_YARD_LINES')
    switching_yard = set()

    def every_yard_line(value):
        if isinstance(value, str):
            if value:
                switching_yard.add(value)
        elif isinstance(value, dict):
            for item in value.values():
                every_yard_line(item)
        else:
            for item in value:
                every_yard_line(item)

    every_yard_line(yard)
    yard_words = load_js(SITE / 'resources/js/switching-yard-words.js', 'SWITCHING_YARD_WORDS')
    for tiers in yard_words.values():
        for words_list in tiers.values():
            switching_yard.update(word[0].upper() + word[1:] + '!' for word in words_list)
    # Memory Flip: memory-flip-lines.js, plus the name of every picture and the line for every
    # special board, in every theme
    flip = load_js(SITE / 'resources/js/memory-flip-lines.js', 'MEMORY_FLIP_LINES')
    memory_flip = set()
    for value in flip.values():
        memory_flip.update([value] if isinstance(value, str) else value)
    for theme in memory_flip_themes():
        memory_flip.update(item['name'] for item in theme['items'])
        memory_flip.update(group['line'] for group in theme['sets'])
    return {'word-mine': sorted(word_mine), 'monster-maze': sorted(monster_maze), 'car-coder': sorted(car_coder),
            'story-bot': sorted(story_bot), 'switching-yard': sorted(switching_yard), 'memory-flip': sorted(memory_flip)}, lone_words


pipelines = {}


def speak(text, voice=VOICE, speed=1.0):
    lang = voice[0]  # a = American English, b = British English
    if lang not in pipelines:
        pipelines[lang] = KPipeline(lang_code=lang, repo_id='hexgrad/Kokoro-82M')
    # A lone word reads better as a sentence of its own
    said = text if re.search(r'[.!?]$', text) else text + '.'
    audio = [chunk.audio.numpy() for chunk in pipelines[lang](said, voice=voice, speed=speed) if chunk.audio is not None]
    return np.concatenate(audio)


def trim(audio):
    """Cut the silence Kokoro leaves at each end (about half a second), so the games control
    the gaps. The threshold is low and a little is kept, so quiet endings like a final t stay."""
    loud = np.where(np.abs(audio) > 0.004)[0]
    if not len(loud):
        return audio
    keep = int(RATE * 0.04)
    return audio[max(0, loud[0] - keep):loud[-1] + keep]


def speak_word(word, speed, sounds=None):
    """A word on its own. Said cold, the voice slips a little "uh" in front of it, so it says
    "The word is, <word>." and keeps just the word, from where Kokoro says it starts. (The
    comma's little pause gave the nicest-sounding word of the lead-ins tried.)"""
    if 'a' not in pipelines:
        pipelines['a'] = KPipeline(lang_code='a', repo_id='hexgrad/Kokoro-82M')
    said = f'[{word}](/{sounds}/)' if sounds else word
    for result in pipelines['a'](f'The word is, {said}.', voice=VOICE, speed=speed):
        # (a lone capital letter comes back as one token with its period: "A.")
        found = [t for t in (result.tokens or []) if t.text.lower().rstrip('.!?') == word.lower()]
        if found and found[-1].start_ts is not None:
            audio = result.audio.numpy()[int(found[-1].start_ts * RATE):].copy()
            fade = int(RATE * 0.012)  # a quick fade in, so the cut doesn't click
            audio[:fade] *= np.linspace(0, 1, fade)
            return audio
    return speak(said, speed=speed)  # couldn't find where it starts: just say it


def save(audio, path):
    """Save as a small .m4a (AAC), which every browser plays, with macOS's own converter."""
    path.parent.mkdir(parents=True, exist_ok=True)
    wav = path.with_suffix('.wav')
    # A short cushion at each end, so the first sound isn't clipped on the iPad
    pad = np.zeros(int(RATE * 0.06), dtype=np.float32)
    sf.write(wav, np.concatenate([pad, trim(audio), pad]), RATE)
    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '64000', str(wav), str(path)], check=True)
    wav.unlink()


def samples():
    voices = [
        ('af_heart', 'Heart'), ('af_bella', 'Bella'), ('af_nicole', 'Nicole'), ('af_sarah', 'Sarah'),
        ('am_michael', 'Michael'), ('am_puck', 'Puck'), ('am_echo', 'Echo'), ('bf_emma', 'Emma (British)'),
    ]
    lines = ['Think. I think it will rain today. Think.', 'Rare monster! You found Twinkle!']
    rows = []
    for voice, label in voices:
        players = []
        for i, line in enumerate(lines):
            name = f'{voice}-{i}.m4a'
            save(speak(line, voice), SAMPLES / name)
            players.append(f'<p>“{line}”<br><audio controls preload="none" src="{name}"></audio></p>')
        rows.append(f'<section><h2>{label}</h2>{"".join(players)}</section>')
        print(voice)
    (SAMPLES / 'index.html').write_text(f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Voice samples</title>
<style>body{{font:18px system-ui;margin:2rem;background:#fff8ec;color:#4a2b5e}}
main{{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:1rem}}
section{{background:#fff;border-radius:16px;padding:.5rem 1.25rem;box-shadow:0 3px 0 #e8d8c4}}
h2{{margin:.5rem 0 0}}audio{{width:100%}}</style></head>
<body><h1>Voice samples</h1><main>{''.join(rows)}</main></body></html>""")


def record_all(only=None, part='1/1'):
    games, lone_words = lines_for_games()
    sounds = how_to_say()
    which, parts = map(int, part.split('/'))
    for game, lines in games.items():
        if only and game != only:
            continue
        folder = AUDIO / game
        done = 0
        for line in lines[which - 1::parts]:
            path = folder / (clip_name(line) + '.m4a')
            if not path.exists():
                if game == 'memory-flip' and line in sounds:
                    save(speak_word(line, SPEED[game], sounds[line]), path)
                elif game == 'word-mine' and line in lone_words:
                    save(speak_word(line, SPEED[game]), path)
                elif ' ' not in line.strip():
                    # A single word ("Forward!") gets the same lead-in trick, so there's no "uh"
                    save(speak_word(line.strip('!?.'), SPEED[game]), path)
                else:
                    save(speak(line, speed=SPEED[game]), path)
                done += 1
        print(f'{game}: {len(lines[which - 1::parts])} lines, {done} newly recorded')


if __name__ == '__main__':
    command = sys.argv[1] if len(sys.argv) > 1 else 'samples'
    if command == 'all':
        record_all(*sys.argv[2:4])
    else:
        samples()

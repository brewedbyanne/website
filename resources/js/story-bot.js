/*
 * Story Bot: a reading game. He reads fast but doesn't hold on to what he reads, so every round
 * is a short story with a job that only works if he really took the words in, and every miss
 * sends him back to the story instead of just "try again".
 *
 * Four kinds of round take turns:
 *   Scene Builder  read a story, then put the props where it says (on, under, the red one...)
 *   Spot the Liar  tap the animal who's fibbing, then the sentence that proves it
 *   Beat the Trap  read a room's rules and pick the way past (wrong picks get silly results)
 *   Fix the Glitch drag the cards back in order; the one left over is the bug that sneaked in
 *
 * The stories are in story-bot-stories.js, the pictures in story-bot-art.js and the spoken lines
 * in story-bot-lines.js. The grown-ups panel (hold the title for 2 seconds) keeps a report of
 * how each story went, to find his level.
 *
 * Kept separate from the other games: its own look, its own save, and no coins or shop.
 */
(function () {
    'use strict';

    // Opened at www: one-address.js is taking this game (and its save) to annelwhitman.com
    if (window.gameMoving) {
        return;
    }

    const STORIES = window.STORY_BOT_STORIES;
    const LINES = window.STORY_BOT_LINES;
    const ART = window.STORY_BOT_ART;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const KINDS = ['scene', 'liar', 'trap', 'glitch'];
    const KIND_NAMES = { scene: 'Scene Builder', liar: 'Spot the Liar', trap: 'Beat the Trap', glitch: 'Fix the Glitch' };
    const KIND_HOW = {
        scene: 'Read the story. Then drag each thing to the spot where the story says it goes. Tap Done when your scene matches the story.',
        liar: 'Read the case. One animal is fibbing! Tap the fibber. Then tap the sentence in the story that proves it.',
        trap: 'Read the rules for each room. Then pick the way to get past. Pick wrong and something silly happens!',
        glitch: 'A bug sneaked into my story and mixed up the cards. Drag each card to the spot where it goes. One card doesn\'t belong, so leave it out!',
    };
    const KIND_ICONS = { scene: '🏠', liar: '🔍', trap: '🗝️', glitch: '🐛' };
    const TIER_NAMES = { 1: 'like a Level 2 reader', 2: '2nd grade', 3: '3rd grade', 4: '4th grade' };
    const PROP = 84; // how big a prop stands in a room, on the room's 800 x 500 grid

    // ---------- Saved progress (kept on this device only) ----------
    //
    // One object in localStorage under storyBot.save, with a version number. If its shape ever
    // has to change, bump SAVE_VERSION and add a step to UPGRADES; the old save is copied to
    // storyBot.backup.v<old version> first. A new field with a default doesn't need that.

    const SAVE_KEY = 'storyBot.save';
    const SAVE_VERSION = 1;
    const UPGRADES = {};

    function storageGet(key) {
        try {
            return localStorage.getItem(key);
        } catch (e) {
            return null;
        }
    }

    function storageSet(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch (e) { }
    }

    function loadSave() {
        let save = null;
        try {
            save = JSON.parse(storageGet(SAVE_KEY));
        } catch (e) { }
        if (!save || typeof save !== 'object' || Array.isArray(save)) {
            save = { version: SAVE_VERSION };
        }
        if (!Number.isInteger(save.version) || save.version < 1) {
            save.version = 1;
        }
        while (save.version < SAVE_VERSION) {
            const backupKey = 'storyBot.backup.v' + save.version;
            if (storageGet(backupKey) === null) {
                storageSet(backupKey, JSON.stringify(save));
            }
            save = { ...UPGRADES[save.version](save), version: save.version + 1 };
            storageSet(SAVE_KEY, JSON.stringify(save));
        }
        return save;
    }

    const saved = loadSave();
    const isCount = n => Number.isInteger(n) && n >= 0;
    const strings = list => Array.isArray(list) ? list.filter(item => typeof item === 'string') : [];

    // How each story went the first time he played it: the grown-ups report
    function cleanResults(results) {
        const clean = {};
        if (results && typeof results === 'object') {
            Object.entries(results).forEach(([id, r]) => {
                if (r && typeof r === 'object') {
                    clean[id] = {
                        misses: isCount(r.misses) ? r.misses : 0,
                        hints: isCount(r.hints) ? r.hints : 0,
                        secs: isCount(r.secs) ? r.secs : null,
                        peeks: isCount(r.peeks) ? r.peeks : 0,
                        marks: isCount(r.marks) ? r.marks : 0,
                        date: typeof r.date === 'string' ? r.date.slice(0, 10) : '',
                    };
                }
            });
        }
        return clean;
    }

    const state = {
        name: typeof saved.name === 'string' ? saved.name.slice(0, 16) : '',
        muted: saved.muted === true,
        started: saved.started === true,
        seen: strings(saved.seen),
        round: isCount(saved.round) ? saved.round : 0, // rounds finished
        played: strings(saved.played), // stories done this time through
        results: cleanResults(saved.results),
        // 'show': the story stays up. 'peek': it hides when he taps Ready, with a Peek button.
        storyMode: saved.storyMode === 'peek' ? 'peek' : 'show',
        pick: null, // a story the grown-ups chose to play next
    };

    function saveProgress() {
        storageSet(SAVE_KEY, JSON.stringify({
            version: SAVE_VERSION,
            name: state.name,
            muted: state.muted,
            started: state.started,
            seen: state.seen,
            round: state.round,
            played: state.played,
            results: state.results,
            storyMode: state.storyMode,
        }));
    }
    saveProgress();

    // ---------- Sounds ----------

    const sound = (function () {
        let audio = null;

        function context() {
            if (!audio) {
                const AudioContext = window.AudioContext || window.webkitAudioContext;
                if (!AudioContext) {
                    return null;
                }
                audio = new AudioContext();
            }
            if (audio.state === 'suspended') {
                audio.resume();
            }
            return audio;
        }

        function tone({ freq, to, dur = 0.15, type = 'sine', vol = 0.1, delay = 0 }) {
            const a = !state.muted && context();
            if (!a) {
                return;
            }
            const t = a.currentTime + delay;
            const osc = a.createOscillator();
            const gain = a.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, t);
            if (to) {
                osc.frequency.exponentialRampToValueAtTime(to, t + dur);
            }
            gain.gain.setValueAtTime(vol, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
            osc.connect(gain).connect(a.destination);
            osc.start(t);
            osc.stop(t + dur + 0.05);
        }

        return {
            wake: context,
            click() {
                tone({ freq: 880, dur: 0.05, type: 'triangle', vol: 0.06 });
            },
            // Coloring a word with the highlighter
            mark() {
                tone({ freq: 1320, to: 1760, dur: 0.06, type: 'sine', vol: 0.05 });
            },
            pick() {
                tone({ freq: 520, to: 780, dur: 0.1, type: 'triangle', vol: 0.07 });
            },
            drop() {
                tone({ freq: 700, to: 440, dur: 0.1, type: 'triangle', vol: 0.08 });
            },
            nope() {
                tone({ freq: 196, dur: 0.16, type: 'square', vol: 0.04 });
            },
            yes() {
                [659, 988].forEach((freq, i) => tone({ freq, dur: 0.14, type: 'triangle', vol: 0.09, delay: i * 0.09 }));
            },
            glow() {
                tone({ freq: 523, to: 1047, dur: 0.4, type: 'sine', vol: 0.05 });
            },
            zap() {
                tone({ freq: 1400, to: 120, dur: 0.35, type: 'sawtooth', vol: 0.05 });
                tone({ freq: 900, to: 300, dur: 0.2, type: 'square', vol: 0.03, delay: 0.05 });
            },
            stamp() {
                tone({ freq: 110, to: 70, dur: 0.14, type: 'square', vol: 0.09 });
                tone({ freq: 880, dur: 0.12, type: 'triangle', vol: 0.06, delay: 0.12 });
            },
            fx(kind) {
                if (kind === 'bounce') {
                    tone({ freq: 160, to: 640, dur: 0.16, type: 'sine', vol: 0.12 });
                    tone({ freq: 640, to: 150, dur: 0.3, type: 'sine', vol: 0.1, delay: 0.15 });
                } else if (kind === 'splash') {
                    tone({ freq: 1200, to: 180, dur: 0.45, type: 'triangle', vol: 0.06 });
                } else if (kind === 'sneeze') {
                    tone({ freq: 500, to: 900, dur: 0.25, type: 'triangle', vol: 0.06 });
                    tone({ freq: 1400, to: 200, dur: 0.25, type: 'sawtooth', vol: 0.04, delay: 0.25 });
                } else if (kind === 'clank') {
                    tone({ freq: 220, dur: 0.12, type: 'square', vol: 0.06 });
                    tone({ freq: 233, dur: 0.18, type: 'square', vol: 0.05, delay: 0.1 });
                } else {
                    // splat: slime, paint and slobbery hugs
                    tone({ freq: 320, to: 55, dur: 0.32, type: 'sawtooth', vol: 0.07 });
                }
            },
            walk() {
                [392, 440, 494, 523].forEach((freq, i) => tone({ freq, dur: 0.08, type: 'triangle', vol: 0.06, delay: i * 0.11 }));
            },
            win() {
                [523, 659, 784, 1047].forEach((freq, i) => tone({ freq, dur: 0.2, type: 'triangle', vol: 0.1, delay: i * 0.1 }));
                [0.55, 0.68].forEach(delay => tone({ freq: 1568, dur: 0.1, type: 'sine', vol: 0.05, delay }));
            },
        };
    })();

    // Saying things out loud. Each line is recorded in a natural voice
    // (resources/audio/story-bot, made by tools/voices/make_voices.py from story-bot-lines.js);
    // a line that hasn't been recorded yet is read by the device's own voice instead.

    // The recording's file name: the words made into a slug, then a hash of them. This has to
    // match clip_name in tools/voices/make_voices.py.
    function clipName(text) {
        let hash = 0x811c9dc5; // 32-bit FNV-1a over the UTF-8 bytes
        new TextEncoder().encode(text).forEach(byte => {
            hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
        });
        const slug = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '');
        return slug + '-' + hash.toString(16).padStart(8, '0');
    }

    function speakWithDevice(text) {
        if (!window.speechSynthesis) {
            return;
        }
        speechSynthesis.cancel();
        const words = new SpeechSynthesisUtterance(text);
        const voice = speechSynthesis.getVoices().find(v => /en-US/i.test(v.lang) && /Samantha|Google US|Ava|Allison/i.test(v.name)) ||
            speechSynthesis.getVoices().find(v => /^en/i.test(v.lang));
        if (voice) {
            words.voice = voice;
        }
        words.rate = 1;
        words.pitch = 1.1;
        speechSynthesis.speak(words);
    }

    const recordings = new Map();
    let latest = null; // the line asked for most recently
    let playing = null; // the recording playing now

    function loadRecording(text, audio) {
        if (!recordings.has(text)) {
            recordings.set(text, fetch(`resources/audio/story-bot/${clipName(text)}.m4a`)
                .then(response => response.ok ? response.arrayBuffer() : Promise.reject(new Error(response.status)))
                .then(data => new Promise((ok, fail) => audio.decodeAudioData(data, ok, fail)))
                .catch(error => {
                    recordings.delete(text);
                    throw error;
                }));
        }
        return recordings.get(text);
    }

    function speak(text) {
        if (state.muted || !text) {
            return;
        }
        const audio = sound.wake();
        if (!audio) {
            speakWithDevice(text);
            return;
        }
        const asked = {};
        latest = asked;
        loadRecording(text, audio).then(recording => {
            if (latest !== asked) {
                return; // something newer was said while this one loaded
            }
            if (playing) {
                try {
                    playing.stop();
                } catch (e) { }
            }
            playing = audio.createBufferSource();
            playing.buffer = recording;
            playing.connect(audio.destination);
            playing.start();
        }).catch(() => {
            if (latest === asked) {
                speakWithDevice(text);
            }
        });
    }

    // ---------- Words ----------

    function escapeHtml(text) {
        return String(text).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
    }

    const plural = (n, word, many = word + 's') => `${n} ${n === 1 ? word : many}`;
    const pickOne = list => list[Math.floor(Math.random() * list.length)];
    const withName = text => text.replace('{, name}', state.name ? ', ' + state.name : '');

    // The words of some text, the way the key words are matched (same as story-bot-check.js)
    const words = text => (String(text).toLowerCase().match(/[a-z0-9']+/g) || []).map(w => w.replace(/^'+|'+$/g, ''));

    // Text with every word in its own span, so it can be colored or made to glow
    const wordsHtml = text => String(text).split(/(\s+)/).map(part =>
        !part ? '' : /^\s+$/.test(part) ? ' ' : `<span class="sb-w">${escapeHtml(part)}</span>`).join('');

    // A little seeded shuffle, so a story's cards come out the same way each time it's played
    function seeded(text) {
        let h = 2166136261;
        for (let i = 0; i < text.length; i++) {
            h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
        }
        return () => {
            h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
            return h / 4294967296;
        };
    }

    function shuffle(list, random) {
        const out = list.slice();
        for (let i = out.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
    }

    // ---------- The page ----------

    const root = document.getElementById('story-bot');
    root.innerHTML = `
        <header class="sb-bar">
            <h1 class="sb-title">Story Bot</h1>
            <span class="sb-round"></span>
            <div class="sb-buttons">
                <button type="button" class="sb-button sb-hint" data-action="hint">Hint</button>
                <button type="button" class="sb-button sb-sound" data-action="sound"></button>
            </div>
        </header>
        <main class="sb-main">
            <section class="sb-page" aria-label="The story">
                <div class="sb-page-top">
                    <h2 class="sb-story-title"></h2>
                    <button type="button" class="sb-hide" data-action="hide" hidden>Hide</button>
                </div>
                <div class="sb-story"></div>
                <p class="sb-tip"></p>
                <div class="sb-cover" hidden>
                    <p>The story is hiding!</p>
                    <button type="button" class="sb-button sb-peek" data-action="peek">Peek</button>
                </div>
            </section>
            <section class="sb-play">
                <div class="sb-talk">
                    <div class="sb-bot"></div>
                    <div class="sb-bubble" aria-live="polite"><p class="sb-say"></p><p class="sb-say-more"></p></div>
                </div>
                <div class="sb-stage"></div>
                <div class="sb-actions"></div>
                <div class="sb-fx" hidden><b></b></div>
            </section>
        </main>
        <section class="sb-done" hidden></section>
        <div class="sb-overlay" hidden>
            <div class="sb-panel" role="dialog" aria-modal="true" aria-labelledby="sb-panel-title"></div>
        </div>
    `;

    const el = {
        title: root.querySelector('.sb-title'),
        round: root.querySelector('.sb-round'),
        hint: root.querySelector('.sb-hint'),
        sound: root.querySelector('.sb-sound'),
        main: root.querySelector('.sb-main'),
        page: root.querySelector('.sb-page'),
        storyTitle: root.querySelector('.sb-story-title'),
        hide: root.querySelector('.sb-hide'),
        story: root.querySelector('.sb-story'),
        tip: root.querySelector('.sb-tip'),
        cover: root.querySelector('.sb-cover'),
        play: root.querySelector('.sb-play'),
        bot: root.querySelector('.sb-bot'),
        say: root.querySelector('.sb-say'),
        sayMore: root.querySelector('.sb-say-more'),
        stage: root.querySelector('.sb-stage'),
        actions: root.querySelector('.sb-actions'),
        fx: root.querySelector('.sb-fx'),
        done: root.querySelector('.sb-done'),
        overlay: root.querySelector('.sb-overlay'),
        panel: root.querySelector('.sb-panel'),
    };

    // What Story Bot says, in his speech bubble (and a smaller second line under it)
    function say(text, more = '') {
        el.say.textContent = text;
        el.sayMore.textContent = more;
        el.sayMore.hidden = !more;
        if (!reduceMotion && el.say.parentNode.animate) {
            el.say.parentNode.animate([{ transform: 'scale(.96)' }, { transform: 'scale(1)' }], { duration: 180, easing: 'ease-out' });
        }
    }

    let moodTimer = 0;
    function mood(face, ms = 0) {
        clearTimeout(moodTimer);
        el.bot.innerHTML = ART.bot(face, r ? r.story.kind : 'none');
        if (ms) {
            moodTimer = setTimeout(() => mood('plain'), ms);
        }
    }

    function updateBar() {
        el.round.textContent = r ? `Round ${state.round + 1} · ${KIND_NAMES[r.story.kind]}` : '';
        el.round.hidden = !r;
        el.hint.hidden = !r;
        el.sound.textContent = state.muted ? '🔇' : '🔊';
        el.sound.setAttribute('aria-label', state.muted ? 'Sound off' : 'Sound on');
    }

    function bump(node) {
        if (node && !reduceMotion && node.animate) {
            node.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
        }
    }

    function wiggle(node) {
        if (node && !reduceMotion && node.animate) {
            node.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(-2deg)' }, { transform: 'rotate(0)' }],
                { duration: 500, easing: 'ease-in-out' });
        }
    }

    // ---------- The story page ----------

    function renderStory(title, sentences, tip = true) {
        el.storyTitle.textContent = title;
        el.story.innerHTML = sentences.map((text, i) => `<span class="sb-s" data-s="${i}">${wordsHtml(text)}</span>`).join(' ');
        el.tip.textContent = tip ? 'Tap a word to color it yellow.' : '';
        el.tip.hidden = !tip;
        el.page.scrollTop = 0;
    }

    function sentenceEl(i) {
        return el.story.querySelector(`.sb-s[data-s="${i}"]`);
    }

    function clearGlow() {
        root.querySelectorAll('.sb-s--glow, .sb-s--wrong, .sb-s--right').forEach(node => node.classList.remove('sb-s--glow', 'sb-s--wrong', 'sb-s--right'));
        root.querySelectorAll('.sb-w--key').forEach(node => node.classList.remove('sb-w--key'));
        el.page.classList.remove('sb-page--pulse');
    }

    // Makes the words of a phrase glow wherever they appear, in order, inside a node
    function glowPhrase(node, phrase) {
        const spans = [...node.querySelectorAll('.sb-w')];
        const flat = []; // one entry per word: the span it's in ("prize-winning" is two words)
        spans.forEach(span => words(span.textContent).forEach(word => flat.push({ word, span })));
        const want = words(phrase);
        for (let i = 0; i + want.length <= flat.length; i++) {
            if (want.every((w, j) => flat[i + j].word === w)) {
                for (let j = 0; j < want.length; j++) {
                    flat[i + j].span.classList.add('sb-w--key');
                }
                return true;
            }
        }
        return false;
    }

    function showStory() {
        if (r && r.covered) {
            r.covered = false;
            el.cover.hidden = true;
            el.page.classList.remove('sb-page--covered');
            el.hide.hidden = !(r.ready && state.storyMode === 'peek');
        }
    }

    // The look-back ladder: 1) the story pulses, 2) the sentence that answers it glows,
    // 3) its key words glow too. Returns the line to say.
    function lookBack(step, sentence, keys) {
        clearGlow();
        showStory();
        if (step <= 1) {
            el.page.classList.remove('sb-page--pulse');
            void el.page.offsetWidth;
            el.page.classList.add('sb-page--pulse');
            return LINES.lookBack;
        }
        const node = sentenceEl(sentence);
        if (node) {
            node.classList.add('sb-s--glow');
            if (node.scrollIntoView) {
                node.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
            }
            if (step >= 3) {
                keys.forEach(key => glowPhrase(node, key));
            }
        }
        sound.glow();
        return step >= 3 ? LINES.keys : LINES.sentence;
    }

    // Tapping words: the highlighter, or picking a sentence in Spot the Liar
    el.story.addEventListener('click', ev => {
        if (!r || r.finished) {
            return;
        }
        sound.wake();
        const sentence = ev.target.closest('.sb-s');
        if (r.picking && sentence) {
            modes.liar.picked(+sentence.dataset.s);
            return;
        }
        const word = ev.target.closest('.sb-w');
        if (word && r.story.kind !== 'glitch') {
            const on = word.classList.toggle('sb-w--hl');
            if (on) {
                r.marks++;
            }
            sound.mark();
        }
    });

    // ---------- Panels ----------

    function showPanel(html, kind = '') {
        el.panel.innerHTML = html;
        el.panel.dataset.kind = kind;
        el.overlay.hidden = false;
        const go = el.panel.querySelector('.sb-go');
        if (go) {
            go.focus({ preventScroll: true });
        }
    }

    function hidePanel() {
        el.overlay.hidden = true;
        el.panel.dataset.kind = '';
    }

    function confetti() {
        if (reduceMotion) {
            return;
        }
        const colors = ['#27b5a6', '#ff6b5e', '#ffd23f', '#7cf5d9', '#9b6bff', '#fff', '#2f7cf6'];
        const layer = document.createElement('div');
        layer.className = 'sb-confetti';
        for (let i = 0; i < 70; i++) {
            const bit = document.createElement('i');
            bit.style.left = Math.random() * 100 + '%';
            bit.style.background = colors[i % colors.length];
            bit.style.animationDelay = Math.random() * 0.5 + 's';
            bit.style.animationDuration = 1.6 + Math.random() * 1.2 + 's';
            bit.style.setProperty('--spin', (Math.random() * 720 - 360) + 'deg');
            bit.style.setProperty('--drift', (Math.random() * 120 - 60) + 'px');
            layer.append(bit);
        }
        root.append(layer);
        setTimeout(() => layer.remove(), 3500);
    }

    // ---------- Rounds ----------
    //
    // r is the round being played: the story, how it's going (misses, hints, how long he read
    // before his first answer) and whatever the kind of round keeps.

    let r = null;
    let timers = [];

    function later(fn, ms) {
        const round = r;
        timers.push(setTimeout(() => {
            if (r === round) {
                fn();
            }
        }, reduceMotion ? Math.min(ms, 400) : ms));
    }

    function clearTimers() {
        timers.forEach(clearTimeout);
        timers = [];
    }

    const storyById = id => STORIES.find(story => story.id === id);

    // The next story: the next kind in turn, at the lowest tier not played yet
    function nextStory() {
        if (state.pick) {
            const chosen = storyById(state.pick);
            if (chosen) {
                return chosen;
            }
        }
        for (let k = 0; k < KINDS.length; k++) {
            const kind = KINDS[(state.round + k) % KINDS.length];
            const story = STORIES.filter(s => s.kind === kind).sort((a, b) => a.tier - b.tier).find(s => !state.played.includes(s.id));
            if (story) {
                return story;
            }
        }
        return null;
    }

    function nextRound() {
        clearTimers();
        hidePanel();
        const story = nextStory();
        if (!story) {
            r = null;
            showAllDone();
            return;
        }
        el.done.hidden = true;
        el.main.hidden = false;
        r = {
            story,
            misses: 0,
            hints: 0,
            peeks: 0,
            marks: 0,
            secs: null,
            t0: 0,
            finished: false,
            picking: false,
            covered: false,
            ready: true,
        };
        root.dataset.kind = story.kind;
        root.classList.remove('sb-picking', 'sb-holding');
        el.cover.hidden = true;
        el.hide.hidden = true;
        el.page.classList.remove('sb-page--covered', 'sb-page--pulse');
        el.stage.classList.remove('sb-stage--waiting');
        el.fx.hidden = true;
        updateBar();
        mood('plain');
        el.hint.classList.remove('sb-hint--glow');
        el.actions.innerHTML = '';
        clearGlow();
        modes[story.kind].start(story);
        if (state.started) {
            showRoundPanel();
        }
    }

    function showRoundPanel() {
        const kind = r.story.kind;
        const first = !state.seen.includes(kind);
        const tip = !state.seen.includes('highlighter') && kind !== 'glitch';
        showPanel(`
            ${first ? '<p class="sb-new">New!</p>' : ''}
            <p class="sb-panel-round">Round ${state.round + 1}</p>
            <h2 id="sb-panel-title" class="sb-panel-title">${KIND_NAMES[kind]}</h2>
            <div class="sb-panel-bot" aria-hidden="true">${ART.bot('happy', kind)}</div>
            <p class="sb-big">${escapeHtml(KIND_HOW[kind])}</p>
            ${tip ? '<p class="sb-panel-tip"><span class="sb-hl-sample">Tip:</span> tap any word in the story to color it yellow. It helps you remember!</p>' : ''}
            <button type="button" class="sb-button sb-go" data-action="go">Let's go!</button>
        `, 'round');
        speak(LINES.rounds[kind]);
    }

    // The round really starts when the panel closes: that's when the reading clock starts
    function beginRound() {
        const kind = r.story.kind;
        if (!state.seen.includes(kind)) {
            state.seen.push(kind);
        }
        if (kind !== 'glitch' && !state.seen.includes('highlighter')) {
            state.seen.push('highlighter');
        }
        saveProgress();
        hidePanel();
        r.t0 = Date.now();
        if (state.storyMode === 'peek' && kind !== 'glitch') {
            waitForReady();
        }
    }

    // Peek mode: read first, tap Ready, and the story hides (Peek brings it back)
    function waitForReady() {
        r.ready = false;
        el.stage.classList.add('sb-stage--waiting');
        const ready = document.createElement('button');
        ready.type = 'button';
        ready.className = 'sb-button sb-ready';
        ready.dataset.action = 'ready';
        ready.textContent = 'I read it! Ready!';
        el.actions.prepend(ready);
        say('Read the story carefully. Then tap Ready!', 'The story will hide, so try to remember it.');
    }

    function ready() {
        r.ready = true;
        el.stage.classList.remove('sb-stage--waiting');
        const button = el.actions.querySelector('.sb-ready');
        if (button) {
            button.remove();
        }
        r.covered = true;
        el.cover.hidden = false;
        el.hide.hidden = true;
        el.page.classList.add('sb-page--covered');
        modes[r.story.kind].ready();
    }

    function peek() {
        r.peeks++;
        sound.pick();
        showStory();
    }

    function hideStory() {
        if (r && r.ready && state.storyMode === 'peek' && !r.picking) {
            r.covered = true;
            el.cover.hidden = false;
            el.hide.hidden = true;
            el.page.classList.add('sb-page--covered');
        }
    }

    // His first answer: how long he read before it is in the report (a few seconds = skimmed)
    function answered() {
        if (r.secs === null) {
            r.secs = Math.max(0, Math.round((Date.now() - r.t0) / 1000));
        }
    }

    function missed() {
        r.misses++;
        if (r.misses >= 2) {
            el.hint.classList.add('sb-hint--glow');
        }
    }

    function finishRound() {
        if (r.finished) {
            return;
        }
        r.finished = true;
        r.picking = false;
        root.classList.remove('sb-picking');
        const story = r.story;
        if (!state.results[story.id]) {
            state.results[story.id] = {
                misses: r.misses,
                hints: r.hints,
                secs: r.secs,
                peeks: r.peeks,
                marks: r.marks,
                date: new Date().toISOString().slice(0, 10),
            };
        }
        if (!state.played.includes(story.id)) {
            state.played.push(story.id);
        }
        if (state.pick === story.id) {
            state.pick = null;
        }
        state.round++;
        saveProgress();
        // Counted on /stats, with how it went, to see his level from the server logs too
        if (window.wave) {
            window.wave('level', { game: 'story-bot', n: state.round, s: story.id, m: r.misses, h: r.hints, t: r.secs });
        }
        el.hint.classList.remove('sb-hint--glow');
        mood('wow');
        sound.win();
        confetti();
        const cheer = pickOne(LINES.cheers);
        speak(cheer);
        const firstTry = r.misses === 0 && r.hints === 0;
        later(() => {
            const praise = firstTry ? LINES.firstTry : LINES.lookedBack;
            showPanel(`
                <h2 id="sb-panel-title" class="sb-panel-title">${escapeHtml(withName(cheer.replace(/!$/, '{, name}!')))}</h2>
                <div class="sb-panel-bot" aria-hidden="true">${ART.bot('happy', story.kind)}</div>
                <p class="sb-big">${escapeHtml(praise)}</p>
                <p class="sb-note">You finished “${escapeHtml(story.title)}.”</p>
                <button type="button" class="sb-button sb-go" data-action="next">Next round</button>
            `, 'win');
            speak(praise);
        }, 1700);
    }

    // Out of stories: a big screen that says to go and tell a grown-up
    function showAllDone() {
        root.dataset.kind = 'done';
        updateBar();
        el.main.hidden = true;
        el.done.hidden = false;
        el.done.innerHTML = `
            <div class="sb-done-bot" aria-hidden="true">${ART.bot('wow', 'none')}</div>
            <h2 class="sb-done-title">You read every story${state.name ? ', ' + escapeHtml(state.name) : ''}!</h2>
            <p class="sb-done-text">Go tell a grown-up, so Story Bot can write more!</p>
            <p class="sb-done-small">${plural(state.played.length, 'story', 'stories')} read. Wow!</p>
        `;
        if (state.started) {
            confetti();
            speak(LINES.allDone);
        }
    }

    // ---------- Hints ----------

    function hint() {
        if (!r || r.finished || !r.ready || !el.overlay.hidden) {
            return;
        }
        r.hints++;
        el.hint.classList.remove('sb-hint--glow');
        modes[r.story.kind].hint();
    }

    // ---------- Scene Builder ----------
    //
    // A room with spots (on the bed, under the bed, in the toy box...) and a tray of props. Drag
    // a prop to a spot, or tap it and then tap a spot. Done checks it against the story.

    const scene = {
        start(story) {
            const room = ART.ROOMS[story.room];
            Object.assign(r, {
                room,
                where: {}, // prop -> spot
                held: null, // a prop tapped, waiting for a spot
                ladder: {}, // goal -> how far up the look-back ladder
                drag: null,
            });
            renderStory(story.title, story.story);
            const pct = (n, of) => (n / of * 100).toFixed(3) + '%';
            el.stage.innerHTML = `
                <div class="sb-scene">
                    <div class="sb-room-wrap"><div class="sb-room">
                        <svg class="sb-room-back" viewBox="0 0 800 500" aria-hidden="true">${room.back}</svg>
                        <div class="sb-spots">${room.spots.map(spot => `<div class="sb-spot" data-spot="${spot.id}"
                            style="left:${pct(spot.x, 800)};top:${pct(spot.y, 500)};width:${pct(spot.w, 800)};height:${pct(spot.h, 500)}"></div>`).join('')}</div>
                        <div class="sb-placed"></div>
                        <svg class="sb-room-front" viewBox="0 0 800 500" aria-hidden="true">${room.front}</svg>
                    </div></div>
                    <div class="sb-tray" aria-label="Things to put in the ${escapeHtml(room.name)}"></div>
                </div>`;
            el.actions.innerHTML = '<button type="button" class="sb-button sb-check" data-action="check">Done!</button>';
            this.render();
            this.fit();
            say('Read the story. Then put everything where the story says.', 'Drag things into the room, or tap one and then tap a spot.');
        },

        ready() {
            say('Now build the scene! Put everything where the story said.', 'Tap Peek if you need to look back.');
        },

        // The room keeps its 8 x 5 shape, as big as fits
        fit() {
            const wrap = el.stage.querySelector('.sb-room-wrap');
            const room = el.stage.querySelector('.sb-room');
            if (!wrap || !room) {
                return;
            }
            const width = Math.max(200, Math.min(wrap.clientWidth, wrap.clientHeight * 1.6));
            room.style.width = width + 'px';
            room.style.height = width / 1.6 + 'px';
        },

        spot(id) {
            return r.room.spots.find(spot => spot.id === id);
        },

        render() {
            const story = r.story;
            const placed = el.stage.querySelector('.sb-placed');
            const tray = el.stage.querySelector('.sb-tray');
            placed.innerHTML = Object.entries(r.where).map(([prop, spotId]) => {
                const info = ART.propInfo(prop);
                const spot = this.spot(spotId);
                const size = Math.min(PROP * info.scale, spot.fit || Infinity);
                const left = spot.x + spot.w / 2 - size / 2;
                const top = spot.hang ? spot.y : spot.y + spot.h - size;
                return `<button type="button" class="sb-prop sb-prop--placed${r.held === prop ? ' sb-prop--held' : ''}" data-prop="${prop}"
                    aria-label="${escapeHtml(info.label)}, ${escapeHtml(spot.label)}"
                    style="left:${left / 8}%;top:${top / 5}%;width:${size / 8}%;height:${size / 5}%">${info.svg}</button>`;
            }).join('');
            tray.innerHTML = story.tray.filter(prop => !r.where[prop]).map(prop => {
                const info = ART.propInfo(prop);
                return `<button type="button" class="sb-prop sb-prop--tray${r.held === prop ? ' sb-prop--held' : ''}" data-prop="${prop}"
                    aria-label="${escapeHtml(info.label)}" style="--s:${Math.min(1, info.scale / 0.95).toFixed(2)}">${info.svg}</button>`;
            }).join('') || '<p class="sb-tray-empty">Everything is in the room!</p>';
            root.classList.toggle('sb-holding', !!r.held);
        },

        place(prop, spotId) {
            const taken = Object.keys(r.where).find(other => r.where[other] === spotId);
            if (taken && taken !== prop) {
                delete r.where[taken]; // what was there goes back to the tray
            }
            r.where[prop] = spotId;
            r.held = null;
            answered();
            sound.drop();
            this.unmark();
            this.render();
        },

        toTray(prop) {
            delete r.where[prop];
            r.held = null;
            sound.pick();
            this.unmark();
            this.render();
        },

        unmark() {
            el.stage.querySelectorAll('.sb-prop--wrong').forEach(node => node.classList.remove('sb-prop--wrong'));
        },

        tapped(prop) {
            if (r.held === prop) {
                r.held = null;
                sound.click();
            } else if (r.held && r.where[prop]) {
                this.place(r.held, r.where[prop]); // swap with what's there
                return;
            } else {
                r.held = prop;
                sound.pick();
            }
            this.render();
        },

        // The spot under a point on the screen (a little generous at the edges)
        spotAt(x, y) {
            let best = null;
            let bestArea = Infinity;
            el.stage.querySelectorAll('.sb-spot').forEach(node => {
                const box = node.getBoundingClientRect();
                const pad = 10;
                if (x >= box.left - pad && x <= box.right + pad && y >= box.top - pad && y <= box.bottom + pad) {
                    const area = box.width * box.height;
                    if (area < bestArea) {
                        best = node.dataset.spot;
                        bestArea = area;
                    }
                }
            });
            return best;
        },

        // Checking the scene against the story, goal by goal in the story's order
        problem() {
            const goals = r.story.goals;
            const kindOf = prop => ART.parseProp(prop).kind;
            for (let g = 0; g < goals.length; g++) {
                const at = r.where[goals[g].prop];
                if (at && !goals[g].spots.includes(at)) {
                    return { goal: g, kind: 'wrong', prop: goals[g].prop };
                }
            }
            const extra = Object.keys(r.where).find(prop => !goals.some(goal => goal.prop === prop));
            if (extra) {
                const g = goals.findIndex(goal => kindOf(goal.prop) === kindOf(extra));
                return { goal: g >= 0 ? g : null, kind: 'extra', prop: extra, lookalike: g >= 0 };
            }
            const missing = goals.findIndex(goal => !r.where[goal.prop]);
            if (missing >= 0) {
                return { goal: missing, kind: 'missing', prop: goals[missing].prop };
            }
            return null;
        },

        check() {
            if (!r.ready || r.finished) {
                return;
            }
            answered();
            const problem = this.problem();
            if (!problem) {
                this.won();
                return;
            }
            missed();
            sound.nope();
            mood('oops', 1800);
            const info = ART.propInfo(problem.prop);
            let words = '';
            if (problem.kind === 'wrong') {
                words = `In your scene, ${info.label} is ${this.spot(r.where[problem.prop]).label}. What does the story say?`;
                speak(LINES.scene.wrong);
            } else if (problem.kind === 'extra') {
                words = problem.lookalike ? `Look at ${info.label}. Is that the one in the story?` : `Is ${info.label} in the story?`;
                speak(LINES.scene.extra);
            } else {
                words = 'Something from the story is missing!';
                speak(LINES.scene.missing);
            }
            const node = el.stage.querySelector(`.sb-prop--placed[data-prop="${problem.prop}"]`);
            if (node) {
                node.classList.add('sb-prop--wrong');
            }
            if (problem.goal === null) {
                lookBack(1);
                say(words, 'Look back at the story!');
                return;
            }
            const goal = r.story.goals[problem.goal];
            const step = r.ladder[problem.goal] = (r.ladder[problem.goal] || 0) + 1;
            const cue = lookBack(Math.min(step, 3), goal.proof, goal.keys);
            say(words, cue);
        },

        hint() {
            const problem = this.problem();
            if (!problem) {
                say('Your scene matches the story! Tap Done.');
                bump(el.actions.querySelector('.sb-check'));
                return;
            }
            if (problem.goal === null) {
                const info = ART.propInfo(problem.prop);
                say(`Is ${info.label} in the story? If not, drag it back to the tray.`);
                wiggle(el.stage.querySelector(`[data-prop="${problem.prop}"]`));
                return;
            }
            const goal = r.story.goals[problem.goal];
            const step = r.ladder[problem.goal] = (r.ladder[problem.goal] || 0) + 1;
            const info = ART.propInfo(goal.prop);
            if (step >= 4) {
                // Story Bot does it
                this.place(goal.prop, goal.spots[0]);
                lookBack(3, goal.proof, goal.keys);
                say(`Here! ${info.label[0].toUpperCase() + info.label.slice(1)} goes ${this.spot(goal.spots[0]).label}.`, 'Read the glowing words to see why.');
                return;
            }
            const cue = lookBack(step, goal.proof, goal.keys);
            say(step === 1 ? `Where does ${info.label} go? Look back at the story!` : `Where does ${info.label} go?`, step === 1 ? '' : cue);
            speak(cue);
            wiggle(el.stage.querySelector(`[data-prop="${goal.prop}"]`));
        },

        won() {
            clearGlow();
            el.stage.querySelector('.sb-room').classList.add('sb-room--done');
            say('Beep boop! It matches the story!', `“${r.story.title}” is built.`);
            speak(LINES.scene.right);
            later(finishRound, 900);
        },
    };

    // Dragging props, with a copy of the prop following the finger
    el.stage.addEventListener('pointerdown', ev => {
        if (!r || r.story.kind !== 'scene' || r.finished || !r.ready) {
            return;
        }
        const node = ev.target.closest('.sb-prop');
        if (!node) {
            return;
        }
        sound.wake();
        ev.preventDefault();
        r.drag = { prop: node.dataset.prop, x0: ev.clientX, y0: ev.clientY, id: ev.pointerId, moving: false, node };
    });

    window.addEventListener('pointermove', ev => {
        const d = r && r.drag;
        if (!d || ev.pointerId !== d.id) {
            return;
        }
        if (!d.moving && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) > 8) {
            d.moving = true;
            const info = ART.propInfo(d.prop);
            const room = el.stage.querySelector('.sb-room');
            const size = Math.max(54, room.clientWidth / 800 * PROP * info.scale);
            d.ghost = document.createElement('div');
            d.ghost.className = 'sb-ghost';
            d.ghost.innerHTML = info.svg;
            d.ghost.style.width = d.ghost.style.height = size + 'px';
            root.append(d.ghost);
            d.node.classList.add('sb-prop--lifted');
            root.classList.add('sb-holding');
            r.held = null;
            sound.pick();
        }
        if (d.moving) {
            d.ghost.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px) translate(-50%, -50%)`;
            const over = scene.spotAt(ev.clientX, ev.clientY);
            el.stage.querySelectorAll('.sb-spot').forEach(node => node.classList.toggle('sb-spot--over', node.dataset.spot === over));
        }
    });

    function endDrag(ev, cancelled) {
        const d = r && r.drag;
        if (!d || ev.pointerId !== d.id) {
            return;
        }
        r.drag = null;
        el.stage.querySelectorAll('.sb-spot--over').forEach(node => node.classList.remove('sb-spot--over'));
        if (!d.moving) {
            if (!cancelled) {
                scene.tapped(d.prop);
            }
            return;
        }
        d.ghost.remove();
        root.classList.remove('sb-holding');
        const spot = cancelled ? null : scene.spotAt(ev.clientX, ev.clientY);
        if (spot) {
            scene.place(d.prop, spot);
        } else if (r.where[d.prop]) {
            scene.toTray(d.prop);
        } else {
            scene.render();
        }
    }

    window.addEventListener('pointerup', ev => endDrag(ev, false));
    window.addEventListener('pointercancel', ev => endDrag(ev, true));

    // Tapping a spot (with a prop held), or the tray (to put a room prop back)
    el.stage.addEventListener('click', ev => {
        if (!r || r.story.kind !== 'scene' || r.finished || !r.held || ev.target.closest('.sb-prop')) {
            return;
        }
        const spot = ev.target.closest('.sb-spot');
        if (spot) {
            scene.place(r.held, spot.dataset.spot);
        } else if (ev.target.closest('.sb-tray') && r.where[r.held]) {
            scene.toTray(r.held);
        }
    });

    // ---------- Spot the Liar ----------

    const liar = {
        start(story) {
            Object.assign(r, { step: 'pick', ladder: 0, cleared: [] });
            renderStory(story.title, story.story);
            el.stage.innerHTML = `<div class="sb-suspects">${story.suspects.map((s, i) => {
                const who = ART.SUSPECTS[s.who];
                return `<button type="button" class="sb-suspect" data-i="${i}" style="--c:${who.color}">
                    <span class="sb-face" aria-hidden="true">${who.face}</span>
                    <b class="sb-suspect-name">${escapeHtml(who.name)}</b>
                    <span class="sb-says">“${escapeHtml(s.says)}”</span>
                    <span class="sb-badge" aria-hidden="true"></span>
                </button>`;
            }).join('')}</div>`;
            say('Read the case. Then read what each animal says.', 'Who is fibbing? Tap them.');
        },

        ready() {
            say('Who is fibbing? Tap them.', 'Tap Peek if you need to look back.');
        },

        name: i => ART.SUSPECTS[r.story.suspects[i].who].name,
        card: i => el.stage.querySelector(`.sb-suspect[data-i="${i}"]`),

        tapped(i) {
            if (r.step !== 'pick' || r.cleared.includes(i)) {
                return;
            }
            answered();
            const story = r.story;
            if (i === story.liar) {
                sound.yes();
                clearGlow();
                r.step = 'prove';
                r.ladder = 0;
                r.picking = true;
                root.classList.add('sb-picking');
                showStory();
                el.hide.hidden = true;
                el.tip.textContent = 'Tap a sentence to pick it.';
                this.card(i).classList.add('sb-suspect--caught');
                mood('think');
                say(`You think ${this.name(i)} is fibbing? Prove it!`, 'Tap the sentence in the story that shows the fib.');
                speak(LINES.liar.prove);
                return;
            }
            // A truth-teller: show the sentence that backs them up, and cross them off
            missed();
            r.ladder++;
            sound.nope();
            mood('oops', 1600);
            r.cleared.push(i);
            const card = this.card(i);
            card.classList.add('sb-suspect--true');
            card.querySelector('.sb-badge').textContent = 'True!';
            clearGlow();
            showStory();
            const backs = sentenceEl(story.suspects[i].backs);
            if (backs) {
                backs.classList.add('sb-s--right');
            }
            say(`${this.name(i)} is telling the truth. The green sentence shows it!`, 'Who else could be fibbing?');
            speak(LINES.liar.truth);
        },

        picked(i) {
            const story = r.story;
            if (story.proof.includes(i)) {
                r.picking = false;
                root.classList.remove('sb-picking');
                clearGlow();
                sentenceEl(i).classList.add('sb-s--right');
                const card = this.card(story.liar);
                card.classList.add('sb-suspect--busted');
                card.querySelector('.sb-badge').textContent = 'BUSTED!';
                sound.stamp();
                say('Busted!', story.why);
                speak(LINES.liar.busted);
                later(finishRound, 2600);
                return;
            }
            missed();
            r.ladder++;
            sound.nope();
            mood('oops', 1600);
            clearGlow();
            const node = sentenceEl(i);
            node.classList.add('sb-s--wrong');
            const truthful = story.suspects.findIndex((s, k) => k !== story.liar && s.backs === i);
            const words = truthful >= 0
                ? `That sentence shows ${this.name(truthful)} told the truth. Which one shows ${this.name(story.liar)}'s fib?`
                : `That's in the story. But does it show ${this.name(story.liar)}'s fib?`;
            speak(LINES.liar.notProof);
            later(() => {
                node.classList.remove('sb-s--wrong');
                const cue = r.ladder >= 2 ? lookBack(Math.min(r.ladder, 3), story.proof[0], story.keys) : '';
                say(words, cue || `${this.name(story.liar)} said: “${story.suspects[story.liar].says}”`);
            }, 700);
            say(words, `${this.name(story.liar)} said: “${story.suspects[story.liar].says}”`);
        },

        hint() {
            const story = r.story;
            r.ladder++;
            if (r.step === 'pick') {
                if (r.ladder >= 4) {
                    wiggle(this.card(story.liar));
                    lookBack(3, story.proof[0], story.keys);
                    say(`Look at ${this.name(story.liar)}! Does the story say the same thing?`);
                    return;
                }
                const cue = lookBack(r.ladder, story.proof[0], story.keys);
                say(r.ladder === 1 ? 'Read what each animal says. Then find it in the story. Is it the same?' : 'This sentence shows who is fibbing!', r.ladder === 1 ? '' : cue);
                speak(cue);
                return;
            }
            const cue = lookBack(Math.min(r.ladder + 1, 3), story.proof[0], story.keys);
            say(r.ladder >= 2 ? 'Tap the glowing sentence. Does it show the fib?' : `Find the sentence that shows ${this.name(story.liar)}'s words aren't true.`, cue);
            speak(cue);
        },
    };

    el.stage.addEventListener('click', ev => {
        const card = ev.target.closest('.sb-suspect');
        if (card && r && r.story.kind === 'liar' && !r.finished && r.ready) {
            sound.wake();
            liar.tapped(+card.dataset.i);
        }
    });

    // ---------- Beat the Trap ----------

    const trap = {
        start(story) {
            Object.assign(r, { room: 0 });
            this.showRoom();
        },

        showRoom() {
            const story = r.story;
            const room = story.rooms[r.room];
            const art = ART.TRAPS[room.art];
            r.ladder = 0;
            r.tried = [];
            clearGlow();
            renderStory(`${story.title}: ${room.name}`, room.story);
            el.stage.innerHTML = `
                <div class="sb-trap">
                    <div class="sb-trap-scene" style="--sky:${art.sky};--ground:${art.ground}">
                        <span class="sb-trap-bot" aria-hidden="true">${ART.bot('think', 'trap')}</span>
                        <span class="sb-trap-face" aria-hidden="true">${art.face}</span>
                        <span class="sb-trap-extra" aria-hidden="true">${art.extra}</span>
                        <span class="sb-trap-rooms">Room ${r.room + 1} of ${story.rooms.length}</span>
                    </div>
                    <p class="sb-ask">${escapeHtml(room.ask)}</p>
                    <div class="sb-choices">${room.choices.map((c, i) =>
                        `<button type="button" class="sb-choice" data-i="${i}">${escapeHtml(c.text)}</button>`).join('')}</div>
                </div>`;
            say(r.room === 0 ? 'Read the rules in the story. Then pick how to get past!' : 'A new room! Read the story to learn its rules.', room.ask);
        },

        ready() {
            say('How do you get past?', 'Tap Peek if you need to look back.');
        },

        chose(i) {
            const room = r.story.rooms[r.room];
            const choice = room.choices[i];
            if (r.tried.includes(i) || r.busy) {
                return;
            }
            answered();
            const button = el.stage.querySelector(`.sb-choice[data-i="${i}"]`);
            if (choice.ok) {
                r.busy = true;
                button.classList.add('sb-choice--right');
                clearGlow();
                sound.yes();
                mood('happy');
                say(room.win, 'You made it past!');
                speak(LINES.trap.made);
                el.stage.querySelector('.sb-trap-scene').classList.add('sb-trap-scene--past');
                later(() => sound.walk(), 300);
                later(() => {
                    r.busy = false;
                    if (r.room + 1 < r.story.rooms.length) {
                        r.room++;
                        this.showRoom();
                        if (state.storyMode === 'peek') {
                            r.covered = false;
                            el.cover.hidden = true;
                            el.page.classList.remove('sb-page--covered');
                            waitForReady();
                        }
                    } else {
                        finishRound();
                    }
                }, 2600);
                return;
            }
            missed();
            r.ladder++;
            r.tried.push(i);
            button.classList.add('sb-choice--wrong');
            button.disabled = true;
            mood('oops', 2000);
            this.fx(choice.fx);
            sound.fx(choice.fx);
            speak(LINES.trap.fx[choice.fx]);
            say(choice.oops);
            later(() => {
                const cue = lookBack(Math.min(r.ladder, 3), room.proof, room.keys);
                say(choice.oops, cue);
            }, 1300);
        },

        // Something silly happens: slime, a splash, a bounce...
        fx(kind) {
            const word = { slime: 'SPLAT!', bounce: 'BOING!', splash: 'SPLASH!', sneeze: 'ACHOO!', hug: 'SLURP!', clank: 'CLANK!', 'paint-purple': 'SPLAT!', 'paint-orange': 'SPLAT!' }[kind] || 'OOPS!';
            el.fx.className = 'sb-fx sb-fx--' + kind;
            el.fx.querySelector('b').textContent = word;
            el.fx.hidden = false;
            if (kind === 'bounce' || kind === 'clank') {
                const sceneBox = el.stage.querySelector('.sb-trap-scene');
                if (sceneBox && !reduceMotion && sceneBox.animate) {
                    sceneBox.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-14px)' }, { transform: 'translateX(12px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(0)' }], { duration: 450 });
                }
            }
            clearTimeout(this.fxTimer);
            this.fxTimer = setTimeout(() => {
                el.fx.hidden = true;
            }, reduceMotion ? 600 : 1500);
        },

        hint() {
            const room = r.story.rooms[r.room];
            r.ladder++;
            if (r.ladder >= 4) {
                const right = room.choices.findIndex(c => c.ok);
                wiggle(el.stage.querySelector(`.sb-choice[data-i="${right}"]`));
                lookBack(3, room.proof, room.keys);
                say('Read the glowing words. Which choice follows the rule?');
                return;
            }
            const cue = lookBack(r.ladder, room.proof, room.keys);
            say(r.ladder === 1 ? 'What are the rules of this room? Look back at the story!' : 'This sentence has the rule you need.', r.ladder === 1 ? '' : cue);
            speak(cue);
        },
    };

    el.stage.addEventListener('click', ev => {
        const choice = ev.target.closest('.sb-choice');
        if (choice && !choice.disabled && r && r.story.kind === 'trap' && !r.finished && r.ready) {
            sound.wake();
            trap.chose(+choice.dataset.i);
        }
    });

    // ---------- Fix the Glitch ----------
    //
    // The story page holds numbered slots and the stage holds the scrambled cards, with the bug
    // among them. Drag a card to a slot (or tap a card, then a slot). The right slot locks it in
    // green; a wrong one wiggles it red and sends it back. When every slot is full, the card left
    // over is the bug, and Story Bot zaps it. There's no Check button.

    const glitch = {
        start(story) {
            const random = seeded(story.id);
            let order;
            do {
                order = shuffle([...story.cards.map((text, i) => ({ text, i })), { text: story.bug, bug: true }], random);
            } while (order.filter(c => !c.bug).every((c, k) => c.i === k));
            Object.assign(r, {
                ladder: 0,
                cards: order, // the pile, in the order shown
                slots: story.cards.map(() => null), // the card (index into r.cards) locked in each slot
                held: null, // a tapped card, waiting for a slot
                bounce: null, // { card, slot } while a wrong card wiggles in a slot
                fixing: false, // every slot is full and the bug is being zapped
                cardDrag: null,
                dragEnd: 0,
            });
            el.storyTitle.textContent = story.title;
            el.tip.hidden = true;
            el.page.scrollTop = 0;
            el.actions.innerHTML = '';
            this.render();
            say('Oh no! A bug mixed up my story.', 'Drag each card to its spot. One card doesn\'t belong, so leave it out!');
        },

        ready() { },

        render() {
            const bounce = r.bounce;
            el.story.innerHTML = `<ol class="sb-slots${r.held !== null ? ' sb-slots--open' : ''}">${r.slots.map((c, k) => {
                const shown = c !== null ? c : bounce && bounce.slot === k ? bounce.card : null;
                return `<li class="sb-slot${c !== null ? ' sb-slot--locked' : ''}" data-slot="${k}">
                    <span class="sb-slot-n">${k + 1}</span>
                    ${shown !== null ? `<div class="sb-card sb-card--in${c === null ? ' sb-card--wrong' : ''}">${wordsHtml(r.cards[shown].text)}</div>`
                        : '<span class="sb-slot-empty"></span>'}
                </li>`;
            }).join('')}</ol>`;
            el.stage.innerHTML = `<div class="sb-pile">${r.cards.map((card, c) => {
                if (r.slots.includes(c) || (bounce && bounce.card === c)) {
                    return '';
                }
                return `<button type="button" class="sb-card${r.held === c ? ' sb-card--held' : ''}" data-card="${c}">${wordsHtml(card.text)}</button>`;
            }).join('')}</div>`;
        },

        // The empty slot under the finger (a little forgiving at the edges, so a drop on the gap
        // between two slots still finds the empty one)
        slotAt(x, y) {
            const pad = 12;
            const node = [...el.story.querySelectorAll('.sb-slot')].find(n => {
                const b = n.getBoundingClientRect();
                return r.slots[+n.dataset.slot] === null
                    && x >= b.left - pad && x <= b.right + pad && y >= b.top - pad && y <= b.bottom + pad;
            });
            return node ? +node.dataset.slot : null;
        },

        tapped(c) {
            if (r.bounce || r.fixing) {
                return;
            }
            r.held = r.held === c ? null : c;
            sound.pick();
            this.render();
            if (r.held !== null) {
                say('Now tap the spot where it goes.', 'Or drag the card there.');
            }
        },

        drop(c, k) {
            if (r.bounce || r.fixing || r.slots[k] !== null || r.slots.includes(c)) {
                this.render();
                return;
            }
            answered();
            r.held = null;
            const card = r.cards[c];
            if (!card.bug && card.i === k) {
                r.slots[k] = c;
                sound.yes();
                this.render();
                bump(el.story.querySelector(`.sb-slot[data-slot="${k}"] .sb-card`));
                const left = r.slots.filter(s => s === null).length;
                if (!left) {
                    this.won();
                    return;
                }
                say('Yes! That\'s the right spot.', left === 1 ? 'One more spot to fill!' : 'Which card goes in another spot?');
                return;
            }
            // Wrong: it lands, wiggles red, and goes back to the pile
            missed();
            r.ladder++;
            r.bounce = { card: c, slot: k };
            sound.nope();
            mood('oops', 1600);
            this.render();
            wiggle(el.story.querySelector(`.sb-slot[data-slot="${k}"] .sb-card`));
            speak(card.bug ? LINES.glitch.bug : LINES.glitch.wrongSpot);
            say(card.bug ? 'That card isn\'t part of the story!' : 'Hmm, not that spot.', '');
            later(() => {
                r.bounce = null;
                this.render();
                this.cue(card.bug);
            }, 800);
        },

        // The ladder: what the story's about and what comes first, then the time words glow (the
        // bug has none), then Story Bot puts the next card in for him
        cue(bugMiss) {
            const story = r.story;
            if (r.ladder >= 3) {
                this.putNext();
                return;
            }
            if (r.ladder === 2) {
                el.stage.querySelectorAll('.sb-card').forEach(node => {
                    const card = r.cards[+node.dataset.card];
                    if (!card.bug) {
                        story.clues[card.i].forEach(clue => glowPhrase(node, clue));
                    }
                });
                say('Look at the glowing words. They show what happens when.', 'The card with no glowing words is the bug.');
                return;
            }
            if (bugMiss === true) {
                say(`Is that card about ${story.topic}?`, 'It\'s the bug. Leave it out!');
            } else if (bugMiss === false) {
                say('Not that spot. Read the card again.', 'What happens first? What happens next?');
            } else {
                say(`This story is about ${story.topic}.`, 'What happens first? Put that card in spot 1.');
            }
        },

        putNext() {
            const k = r.slots.indexOf(null);
            const c = r.cards.findIndex(card => card.i === k);
            if (k < 0 || c < 0) {
                return;
            }
            r.held = null;
            r.slots[k] = c;
            r.ladder = 1; // the next miss starts the glow again
            this.render();
            const node = el.story.querySelector(`.sb-slot[data-slot="${k}"] .sb-card`);
            r.story.clues[k].forEach(clue => glowPhrase(node, clue));
            sound.drop();
            say(`I put card ${k + 1} in for you.`, 'The glowing words show why it goes there.');
            if (!r.slots.includes(null)) {
                later(() => this.won(), 1200);
            }
        },

        // Every slot is full: the card left over is the bug
        won() {
            r.fixing = true;
            r.held = null;
            this.render();
            clearGlow();
            const bug = r.cards.findIndex(c => c.bug);
            say('All the cards are in! The one left over is the bug.', 'Zap!');
            later(() => {
                const node = el.stage.querySelector(`.sb-card[data-card="${bug}"]`);
                if (node) {
                    node.classList.add('sb-card--zap');
                }
                sound.zap();
                mood('happy', 1500);
                speak(LINES.glitch.fixed);
                say('Zap! The bug is gone.', 'Story fixed! It makes sense again.');
                later(finishRound, 1300);
            }, 900);
        },

        hint() {
            if (r.bounce || r.fixing) {
                return;
            }
            r.ladder++;
            this.cue(null);
        },
    };

    function glitchTap(ev) {
        if (!r || r.story.kind !== 'glitch' || r.finished || r.fixing || Date.now() - r.dragEnd < 350) {
            return;
        }
        const card = ev.target.closest('.sb-pile .sb-card');
        if (card) {
            sound.wake();
            glitch.tapped(+card.dataset.card);
            return;
        }
        const slot = ev.target.closest('.sb-slot');
        if (slot && r.held !== null) {
            glitch.drop(r.held, +slot.dataset.slot);
        }
    }
    el.stage.addEventListener('click', glitchTap);
    el.story.addEventListener('click', glitchTap);

    // Dragging cards, with a copy of the card following the finger and the slot under it lit up
    el.stage.addEventListener('pointerdown', ev => {
        if (!r || r.story.kind !== 'glitch' || r.finished || r.fixing || r.bounce) {
            return;
        }
        const node = ev.target.closest('.sb-pile .sb-card');
        if (!node) {
            return;
        }
        sound.wake();
        ev.preventDefault();
        r.cardDrag = { card: +node.dataset.card, x0: ev.clientX, y0: ev.clientY, t0: Date.now(), id: ev.pointerId, moving: false, node, scroller: scrollerOf(node) };
    });

    // The pile (or the column holding it) when it's too long to fit, as on a phone: a finger on a
    // card can't scroll it, since cards are for dragging, so a quick swipe up or down scrolls it
    // by hand. On the iPad everything fits and this is null.
    function scrollerOf(node) {
        for (let n = node.parentElement; n && n !== root; n = n.parentElement) {
            const y = getComputedStyle(n).overflowY;
            if ((y === 'auto' || y === 'scroll') && n.scrollHeight > n.clientHeight + 2) {
                return n;
            }
        }
        return null;
    }

    window.addEventListener('pointermove', ev => {
        const d = r && r.cardDrag;
        if (!d || ev.pointerId !== d.id) {
            return;
        }
        if (d.scrolling) {
            d.scroller.scrollTop = d.top - (ev.clientY - d.y0);
            return;
        }
        if (!d.moving && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) > 8) {
            // A quick swipe up or down on a pile that scrolls is a scroll; press and hold a
            // moment (or move sideways) to drag instead
            if (d.scroller && Math.abs(ev.clientY - d.y0) > Math.abs(ev.clientX - d.x0) && Date.now() - d.t0 < 250) {
                d.scrolling = true;
                d.top = d.scroller.scrollTop;
                return;
            }
            d.moving = true;
            const box = d.node.getBoundingClientRect();
            d.dx = d.x0 - box.left;
            d.dy = d.y0 - box.top;
            d.ghost = d.node.cloneNode(true);
            d.ghost.classList.remove('sb-card--held');
            d.ghost.classList.add('sb-ghost', 'sb-ghost--card');
            d.ghost.removeAttribute('data-card');
            d.ghost.style.width = box.width + 'px';
            root.append(d.ghost);
            if (r.held !== null) {
                r.held = null;
                glitch.render();
                d.node = el.stage.querySelector(`.sb-card[data-card="${d.card}"]`);
            }
            d.node.classList.add('sb-card--lifted');
            root.classList.add('sb-holding');
            sound.pick();
        }
        if (d.moving) {
            d.ghost.style.transform = `translate(${ev.clientX - d.dx}px, ${ev.clientY - d.dy}px)`;
            const over = glitch.slotAt(ev.clientX, ev.clientY);
            el.story.querySelectorAll('.sb-slot').forEach(node => node.classList.toggle('sb-slot--over', +node.dataset.slot === over));
        }
    });

    function endCardDrag(ev, cancelled) {
        const d = r && r.cardDrag;
        if (!d || ev.pointerId !== d.id) {
            return;
        }
        r.cardDrag = null;
        if (d.scrolling) {
            r.dragEnd = Date.now(); // a scroll, not a tap
            return;
        }
        if (!d.moving) {
            return; // a tap: the click that follows handles it
        }
        r.dragEnd = Date.now(); // so the click after a drag isn't taken as a tap
        d.ghost.remove();
        root.classList.remove('sb-holding');
        const k = cancelled ? null : glitch.slotAt(ev.clientX, ev.clientY);
        if (k !== null) {
            glitch.drop(d.card, k);
        } else {
            glitch.render();
        }
    }

    window.addEventListener('pointerup', ev => endCardDrag(ev, false));
    window.addEventListener('pointercancel', ev => endCardDrag(ev, true));

    const modes = { scene, liar, trap, glitch };

    // ---------- Grown-ups: hold down the title for 2 seconds ----------

    function resultWords(res) {
        if (!res) {
            return '<span class="sb-report-none">not yet</span>';
        }
        const parts = [];
        const misses = `${res.misses} ${res.misses === 1 ? 'miss' : 'misses'}`;
        parts.push(res.misses === 0 && res.hints === 0 ? '<b class="sb-report-first">First try</b>' : `${misses}${res.hints ? ', ' + plural(res.hints, 'hint') : ''}`);
        if (res.secs !== null) {
            parts.push(`read ${res.secs < 90 ? res.secs + ' s' : Math.round(res.secs / 60) + ' min'}`);
        }
        if (res.peeks) {
            parts.push(plural(res.peeks, 'peek'));
        }
        if (res.marks) {
            parts.push(`${res.marks} highlighted`);
        }
        return parts.join(' · ');
    }

    function showGrownUps() {
        if (r && (r.drag || r.cardDrag)) {
            return;
        }
        const rows = [1, 2, 3, 4].map(tier => {
            const stories = STORIES.filter(s => s.tier === tier).sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
            if (!stories.length) {
                return '';
            }
            return `<tr class="sb-report-tier"><th colspan="3">Tier ${tier} (${TIER_NAMES[tier]})</th></tr>` + stories.map(s => `
                <tr>
                    <td>${KIND_ICONS[s.kind]} ${escapeHtml(s.title)}${state.results[s.id] && !state.played.includes(s.id) ? ' <small>(comes up again)</small>' : ''}</td>
                    <td>${resultWords(state.results[s.id])}</td>
                    <td><button type="button" class="sb-button sb-small" data-action="play" data-id="${s.id}">Play</button></td>
                </tr>`).join('');
        }).join('');
        showPanel(`
            <h2 id="sb-panel-title" class="sb-panel-title">Grown-ups</h2>
            <p class="sb-note">A reading game for kids who read fast but don't hold on to it. Four kinds of round take turns:
                Scene Builder (details like on/under and colors), Spot the Liar (finding the sentence that proves something),
                Beat the Trap (cause and effect) and Fix the Glitch (order and main idea). Each wrong answer sends him back
                to the story: first the story pulses, then the sentence with the answer glows, then its key words.
                The Hint button climbs the same ladder, and after that it shows the answer.</p>
            <p class="sb-note">The first batch was 4 stories of each kind at 4 levels, played easiest first, to find his level.
                Tier 2 was the sweet spot, so the second batch adds 4 more of each kind at tier 2, played next.
                Below is how each went the first time: misses, hints and how long he read before his first answer
                (a few seconds means he skimmed).</p>
            <table class="sb-report">${rows}</table>
            <p class="sb-note">The story: <button type="button" class="sb-button sb-small" data-action="story-mode">${state.storyMode === 'peek' ? 'Hides after he taps Ready (Peek to look)' : 'Always showing'}</button></p>
            <p class="sb-note">${plural(state.round, 'round')} played. <button type="button" class="sb-button sb-small" data-action="again">Play every story again</button>
                <button type="button" class="sb-button sb-small" data-action="forget">Clear the report</button></p>
            <button type="button" class="sb-button sb-go" data-action="close-grown-ups">Done</button>
        `, 'grown-ups');
    }

    let holdTimer = 0;
    el.title.addEventListener('pointerdown', () => {
        clearTimeout(holdTimer);
        holdTimer = setTimeout(showGrownUps, 2000);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(type => {
        el.title.addEventListener(type, () => clearTimeout(holdTimer));
    });
    el.title.addEventListener('contextmenu', ev => ev.preventDefault());

    // ---------- Welcome ----------

    function showWelcome() {
        showPanel(`
            <div class="sb-panel-bot sb-panel-bot--big" aria-hidden="true">${ART.bot('happy', 'none')}</div>
            <h2 id="sb-panel-title" class="sb-panel-title">Hi! I'm Story Bot.</h2>
            <p class="sb-big">I love stories, but I do exactly what the words say. So I need a great reader to help me get them right!</p>
            <label class="sb-name">
                <span>What's your name?</span>
                <input type="text" maxlength="16" autocomplete="off" value="${escapeHtml(state.name)}">
            </label>
            <button type="button" class="sb-button sb-go" data-action="start">Let's read!</button>
        `, 'welcome');
        speak(LINES.hello);
    }

    // ---------- Buttons ----------

    let forgetArmed = false;
    el.panel.addEventListener('click', ev => {
        const button = ev.target.closest('button');
        if (!button || !button.dataset.action) {
            return;
        }
        sound.wake();
        sound.click();
        const action = button.dataset.action;
        if (action === 'start') {
            state.name = el.panel.querySelector('input').value.trim().replace(/[<>&"]/g, '').slice(0, 16);
            state.started = true;
            saveProgress();
            if (r) {
                showRoundPanel();
            } else {
                hidePanel();
                showAllDone();
            }
        } else if (action === 'go') {
            beginRound();
        } else if (action === 'next') {
            nextRound();
        } else if (action === 'close-grown-ups') {
            hidePanel();
            if (!state.started) {
                showWelcome();
            } else if (state.pick || (!r && nextStory())) {
                nextRound();
            } else if (r && !r.t0) {
                showRoundPanel();
            }
        } else if (action === 'play') {
            state.pick = button.dataset.id;
            nextRound();
        } else if (action === 'story-mode') {
            state.storyMode = state.storyMode === 'peek' ? 'show' : 'peek';
            saveProgress();
            showGrownUps();
        } else if (action === 'again') {
            state.played = [];
            saveProgress();
            nextRound();
        } else if (action === 'forget') {
            if (!forgetArmed) {
                forgetArmed = true;
                button.textContent = 'Sure? Tap again';
                setTimeout(() => {
                    forgetArmed = false;
                }, 3000);
                return;
            }
            forgetArmed = false;
            state.results = {};
            saveProgress();
            showGrownUps();
        }
    });

    el.panel.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' && ev.target.matches('input')) {
            el.panel.querySelector('[data-action="start"]').click();
        }
    });

    root.querySelector('.sb-buttons').addEventListener('click', ev => {
        const button = ev.target.closest('[data-action]');
        if (!button) {
            return;
        }
        sound.wake();
        if (button.dataset.action === 'sound') {
            state.muted = !state.muted;
            saveProgress();
            updateBar();
        } else if (button.dataset.action === 'hint') {
            sound.click();
            hint();
        }
    });

    el.actions.addEventListener('click', ev => {
        const button = ev.target.closest('button');
        if (!button || button.disabled || !r || r.finished) {
            return;
        }
        sound.wake();
        if (button.dataset.action === 'ready') {
            sound.click();
            ready();
        } else if (button.dataset.action === 'check') {
            modes[r.story.kind].check();
        }
    });

    el.page.addEventListener('click', ev => {
        const button = ev.target.closest('[data-action]');
        if (!button || !r) {
            return;
        }
        if (button.dataset.action === 'peek') {
            peek();
            el.hide.hidden = r.picking;
        } else if (button.dataset.action === 'hide') {
            sound.click();
            hideStory();
        }
    });

    new ResizeObserver(() => {
        if (r && r.story.kind === 'scene') {
            scene.fit();
        }
    }).observe(el.stage);

    // ---------- Off we go ----------

    updateBar();
    nextRound();
    if (!state.started) {
        showWelcome();
    }

    // For poking at in the browser console
    window.StoryBot = { state, get round() { return r; }, modes, nextRound, hint, stories: STORIES };
})();

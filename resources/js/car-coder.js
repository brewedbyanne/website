/*
 * Car Coder: a coding puzzle. Lay down cards (Forward, Left, Right and later Repeat), press
 * Drive and the toy car follows them, square by square, to the checkered flag. If it bumps
 * into something or the cards run out, the car goes back to the start and the cards stay, so
 * fixing a plan is part of the fun.
 *
 * The boards come from car-coder-engine.js, which also checks every level can be finished.
 * Levels add one idea at a time: Forward only, then turns, then things in the way, stars to
 * collect, Repeat cards (with too few spots to manage without them) and ramps over rivers.
 *
 * Kept separate from the other games: its own look, its own save, and no coins or shop.
 */
(function () {
    'use strict';

    // Opened at www: one-address.js is taking this game (and its save) to annelwhitman.com
    if (window.gameMoving) {
        return;
    }

    const E = window.CarCoderEngine;
    const LINES = window.CAR_CODER_LINES;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // A computer with a mouse: the arrow keys add cards there (they work everywhere)
    const KEYBOARD = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    const CARD_NAMES = { F: 'Forward', L: 'Left', R: 'Right', rep: 'Repeat' };
    // How long each move takes, in milliseconds
    const MOVE_MS = reduceMotion ? 180 : 430;
    const TURN_MS = reduceMotion ? 140 : 340;
    const JUMP_MS = reduceMotion ? 300 : 760;
    const PAUSE_MS = reduceMotion ? 40 : 90;
    // The L and R on the car, until he's used to which way is which (grown-ups can change it)
    const TAGS_UNTIL = 15;
    const MOST_REPEATS = 9;
    const FRAME = 14; // px of orange track around the board (see .cc-board in car-coder.css)

    const RAINBOW = ['#ff4f6d', '#ff9a3c', '#ffd23f', '#3cc36b', '#3a8dff', '#9b6bff'];
    const CARS = [
        { id: 'red', name: 'Red Racer', body: '#ef3b3b', stripe: '#fff' },
        { id: 'blue', name: 'Blue Bolt', body: '#2f7cf6', stripe: '#fff' },
        { id: 'green', name: 'Green Gecko', body: '#25b865', stripe: '#fff' },
        { id: 'yellow', name: 'Yellow Zip', body: '#ffd23f', stripe: '#1b2a59' },
        { id: 'orange', name: 'Orange Rocket', body: '#ff7a1a', stripe: '#fff' },
        { id: 'purple', name: 'Purple Zoom', body: '#8b5cf6', stripe: '#ffd23f' },
        { id: 'pink', name: 'Pink Flash', body: '#ff6fb5', stripe: '#fff' },
        { id: 'midnight', name: 'Midnight', body: '#2b3150', stripe: '#ffd23f' },
        { id: 'rainbow', name: 'Rainbow Racer', body: RAINBOW[0], stripe: '#fff', rainbow: true },
    ];
    const CAR_BY_ID = Object.fromEntries(CARS.map(car => [car.id, car]));

    // ---------- Saved progress (kept on this device only) ----------
    //
    // One object in localStorage under carCoder.save, with a version number. If its shape ever
    // has to change, bump SAVE_VERSION and add a step to UPGRADES; the old save is copied to
    // carCoder.backup.v<old version> first. A new field with a default doesn't need that.

    const SAVE_KEY = 'carCoder.save';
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
            const backupKey = 'carCoder.backup.v' + save.version;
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

    const state = {
        name: typeof saved.name === 'string' ? saved.name.slice(0, 16) : '',
        muted: saved.muted === true,
        started: saved.started === true,
        level: Number.isInteger(saved.level) && saved.level >= 1 ? saved.level : 1,
        car: CAR_BY_ID[saved.car] ? saved.car : 'red',
        // The new ideas he's already been shown (see INTROS)
        seen: Array.isArray(saved.seen) ? saved.seen.filter(kind => typeof kind === 'string') : [],
        solved: isCount(saved.solved) ? saved.solved : 0, // levels finished
        shortest: isCount(saved.shortest) ? saved.shortest : 0, // ...with no wasted moves
        // His own random number, so his boards are his own (and the same level stays the same)
        salt: isCount(saved.salt) && saved.salt > 0 ? saved.salt : 1 + Math.floor(Math.random() * 1e9),
        tags: ['auto', 'on', 'off'].includes(saved.tags) ? saved.tags : 'auto',

        board: null,
        program: [],
        cursor: { rep: null, at: 0 }, // where the next card goes: in the list, or inside a Repeat
        running: false,
        done: false, // made it to the flag: nothing to tap but Next
        runId: 0,
        pose: { x: 0, y: 0, angle: 0 },
        cell: 60,
        fails: 0,
        routeShown: false,
        hints: 0,
        introQueue: [],
        afterIntros: null,
    };

    function saveProgress() {
        storageSet(SAVE_KEY, JSON.stringify({
            version: SAVE_VERSION,
            name: state.name,
            muted: state.muted,
            started: state.started,
            level: state.level,
            car: state.car,
            seen: state.seen,
            solved: state.solved,
            shortest: state.shortest,
            salt: state.salt,
            tags: state.tags,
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
            add(card) {
                tone({ freq: { F: 660, L: 523, R: 784, rep: 587 }[card], dur: 0.09, type: 'triangle', vol: 0.08 });
            },
            erase() {
                tone({ freq: 520, to: 260, dur: 0.12, type: 'triangle', vol: 0.07 });
            },
            nope() {
                tone({ freq: 196, dur: 0.16, type: 'square', vol: 0.04 });
            },
            vroom() {
                tone({ freq: 70, to: 170, dur: 0.6, type: 'sawtooth', vol: 0.05 });
                tone({ freq: 140, to: 340, dur: 0.6, type: 'sawtooth', vol: 0.02 });
            },
            move() {
                tone({ freq: 110, to: 150, dur: 0.2, type: 'sawtooth', vol: 0.03 });
            },
            blink() {
                tone({ freq: 1500, dur: 0.03, type: 'square', vol: 0.03 });
                tone({ freq: 1100, dur: 0.03, type: 'square', vol: 0.03, delay: 0.17 });
            },
            jump() {
                tone({ freq: 250, to: 900, dur: 0.35, type: 'sine', vol: 0.1 });
                tone({ freq: 140, to: 70, dur: 0.15, type: 'triangle', vol: 0.12, delay: JUMP_MS / 1000 - 0.1 });
            },
            star() {
                [1319, 1760].forEach((freq, i) => tone({ freq, dur: 0.16, type: 'triangle', vol: 0.09, delay: i * 0.08 }));
            },
            open() {
                tone({ freq: 392, to: 784, dur: 0.35, type: 'triangle', vol: 0.09 });
            },
            bonk() {
                tone({ freq: 160, to: 90, dur: 0.18, type: 'triangle', vol: 0.14 });
            },
            out() {
                [392, 330].forEach((freq, i) => tone({ freq, dur: 0.18, type: 'triangle', vol: 0.07, delay: i * 0.15 }));
            },
            // A little fanfare, then beep beep!
            win() {
                [523, 659, 784, 1047].forEach((freq, i) => tone({ freq, dur: 0.2, type: 'triangle', vol: 0.1, delay: i * 0.1 }));
                [0.55, 0.78].forEach(delay => {
                    tone({ freq: 440, dur: 0.15, type: 'square', vol: 0.035, delay });
                    tone({ freq: 554, dur: 0.15, type: 'square', vol: 0.035, delay });
                });
            },
        };
    })();

    // Saying things out loud. Each line is recorded in a natural voice
    // (resources/audio/car-coder, made by tools/voices/make_voices.py from car-coder-lines.js);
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

    // Recordings are kept once loaded, since card names are said over and over. A new line
    // cuts off the one before, so quick tapping doesn't pile them up.
    const recordings = new Map();
    let latest = null; // the line asked for most recently
    let playing = null; // the recording playing now

    function loadRecording(text, audio) {
        if (!recordings.has(text)) {
            recordings.set(text, fetch(`resources/audio/car-coder/${clipName(text)}.m4a`)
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
        if (state.muted) {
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

    function withName(text) {
        return text.replace('{, name}', state.name ? ', ' + state.name : '');
    }

    function escapeHtml(text) {
        return String(text).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
    }

    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

    // ---------- Pictures drawn in code ----------

    const INK = '#1b2a59';

    const ICONS = {
        F: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 34V9M10 18l10-10 10 10"/></svg>',
        L: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M27 34V21q0-9-9-9H10M16 5l-7 7 7 7"/></svg>',
        R: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M13 34V21q0-9 9-9h8M24 5l7 7-7 7"/></svg>',
        rep: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 19a12 12 0 0 1 21-8M32 21a12 12 0 0 1-21 8"/><path d="M30 4v8h-8M10 36v-8h8"/></svg>',
        erase: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M15 9h17a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H15L5 20z"/><path d="M19 15l9 10M28 15l-9 10"/></svg>',
    };

    let paintCount = 0;
    function carSvg(car = CAR_BY_ID[state.car]) {
        const id = 'cc-paint-' + (paintCount++);
        const fill = car.rainbow ? `url(#${id})` : car.body;
        const defs = car.rainbow ? `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${RAINBOW.map((color, i) =>
            `<stop offset="${(i / (RAINBOW.length - 1)).toFixed(2)}" stop-color="${color}"/>`).join('')}</linearGradient></defs>` : '';
        const wheel = (x, y) => `<rect x="${x}" y="${y}" width="5.6" height="9" rx="2.3" fill="#22252f"/>`;
        return `<svg class="cc-car-svg" viewBox="0 0 40 40" aria-hidden="true">${defs}
            <ellipse cx="20.5" cy="22" rx="12.5" ry="17" fill="rgba(0,0,0,.18)"/>
            ${wheel(6.8, 8)}${wheel(27.6, 8)}${wheel(6.8, 24.5)}${wheel(27.6, 24.5)}
            <path d="M20 3.5c6 0 9.6 3 9.6 8.6v17c0 5.4-3.6 8-9.6 8s-9.6-2.6-9.6-8v-17c0-5.6 3.6-8.6 9.6-8.6z" fill="${fill}" stroke="${INK}" stroke-width="1.6"/>
            <rect x="17.6" y="4.2" width="4.8" height="32.2" fill="${car.stripe}" opacity=".9"/>
            <path d="M13.4 14.6q6.6-3.6 13.2 0l-1.2 5.1q-5.4-2-10.8 0z" fill="#a9e8ff" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
            <path d="M14.2 28.4q5.8 1.8 11.6 0l.5 3.2q-6.3 2.7-12.6 0z" fill="#a9e8ff" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>
            <circle cx="14.3" cy="6.7" r="1.7" fill="#fff7b0"/><circle cx="25.7" cy="6.7" r="1.7" fill="#fff7b0"/>
            <circle class="cc-blinker cc-blinker--l" cx="11.5" cy="10.6" r="1.5"/><circle class="cc-blinker cc-blinker--l" cx="11.7" cy="33.2" r="1.5"/>
            <circle class="cc-blinker cc-blinker--r" cx="28.5" cy="10.6" r="1.5"/><circle class="cc-blinker cc-blinker--r" cx="28.3" cy="33.2" r="1.5"/>
        </svg>`;
    }

    const SHADOW = (cy, rx) => `<ellipse cx="20" cy="${cy}" rx="${rx}" ry="3.5" fill="rgba(0,0,0,.16)"/>`;
    const ROOFS = ['#ef4b4b', '#2f7cf6', '#8b5cf6', '#ff7a1a', '#25b865'];
    const WALLS = ['#fff3d6', '#ffe0ec', '#e3f4ff', '#f0ffe0'];
    const THING_SVGS = {
        tree: () => `${SHADOW(33, 12)}<circle cx="20" cy="19" r="13" fill="#2b9a52" stroke="#1d6e3a" stroke-width="1.4"/>
            <circle cx="15" cy="15" r="7" fill="#43bb69"/><circle cx="25.5" cy="13.5" r="5" fill="#5fd383"/><circle cx="23" cy="24" r="4" fill="#37aa5e"/>`,
        house: v => `${SHADOW(35, 14)}<rect x="8" y="17" width="24" height="17" rx="1.5" fill="${WALLS[v % WALLS.length]}" stroke="${INK}" stroke-width="1.5"/>
            <path d="M5 18.5L20 5l15 13.5z" fill="${ROOFS[v % ROOFS.length]}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
            <rect x="17" y="24" width="6" height="10" rx="1" fill="#9a6a45" stroke="${INK}" stroke-width="1.2"/>
            <rect x="10.5" y="21" width="5" height="5" fill="#a9e8ff" stroke="${INK}" stroke-width="1.2"/>
            <rect x="24.5" y="21" width="5" height="5" fill="#a9e8ff" stroke="${INK}" stroke-width="1.2"/>`,
        cone: () => `${SHADOW(34, 12)}<rect x="8" y="30" width="24" height="4.5" rx="1.5" fill="#ff7a1a" stroke="${INK}" stroke-width="1.4"/>
            <path d="M16.5 7h7l5.5 23H11z" fill="#ff7a1a" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
            <path d="M14.9 14h10.2l1.3 5.6H13.6z" fill="#fff"/>`,
        rock: () => `${SHADOW(32, 14)}<path d="M7 29c-1.5-7 4-14 11-15 3-4 10-3.5 12 2 5 2 6.5 9 3 13z" fill="#a3abbd" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
            <path d="M12 22.5c2-3 5-4.5 8-4.5" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".6"/>`,
        blocks: () => `${SHADOW(35, 15)}${[['#ef4b4b', 5, 20, 'A'], ['#2f7cf6', 21, 20, 'B'], ['#ffd23f', 13, 6, 'C']].map(([color, x, y, letter]) =>
            `<rect x="${x}" y="${y}" width="14" height="14" rx="2.2" fill="${color}" stroke="${INK}" stroke-width="1.4"/>
            <text x="${x + 7}" y="${y + 11}" text-anchor="middle" font-family="Lilita One, sans-serif" font-size="11" fill="#fff" stroke="${INK}" stroke-width=".6">${letter}</text>`).join('')}`,
        pond: () => `<path d="M5 22c0-8 7-13 15-12.5 8.5 0 14 5 14 11.5S28 32 20 32 5 29 5 22z" fill="#5ab8f5" stroke="#2a78b8" stroke-width="1.5"/>
            <path d="M11 19.5c3-3 7-4 11-3" stroke="#c7ecff" stroke-width="2" fill="none" stroke-linecap="round"/>
            <ellipse cx="24.5" cy="24.5" rx="4" ry="3" fill="#ffd23f" stroke="${INK}" stroke-width="1"/>
            <circle cx="27.6" cy="20.8" r="2.4" fill="#ffd23f" stroke="${INK}" stroke-width="1"/>
            <path d="M29.8 20.6l2.4.5-2.4.9z" fill="#ff7a1a"/>`,
    };
    const thingSvg = (kind, v) => `<svg viewBox="0 0 40 40" aria-hidden="true">${THING_SVGS[kind](v)}</svg>`;

    // Orange track with arrows, pointing up (turned to face the way it goes)
    const RAMP_SVG = `<svg viewBox="0 0 40 40" aria-hidden="true">
        <rect x="6" y="4" width="28" height="34" rx="3" fill="#ff7a1a" stroke="${INK}" stroke-width="1.6"/>
        <rect x="7" y="5" width="4" height="32" fill="#e05f00"/><rect x="29" y="5" width="4" height="32" fill="#e05f00"/>
        <path d="M13 23l7-7 7 7M13 32l7-7 7 7" stroke="#fff" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="5" y="2" width="30" height="5" rx="2" fill="#ffd23f" stroke="${INK}" stroke-width="1.3"/></svg>`;

    const STAR_SVG = `<svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M20 4.5l4.6 9.4 10.4 1.5-7.5 7.3 1.8 10.3L20 28.1l-9.3 4.9 1.8-10.3L5 15.4l10.4-1.5z" fill="#ffd23f" stroke="#c98a00" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M14.8 15.6l3-1" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".75"/></svg>`;

    // A checkered flag on a pole
    function flagSvg() {
        let checks = '';
        for (let y = 0; y < 3; y++) {
            for (let x = 0; x < 4; x++) {
                checks += `<rect x="${14 + x * 4.5}" y="${7 + y * 4.5}" width="4.5" height="4.5" fill="${(x + y) % 2 ? '#fff' : INK}"/>`;
            }
        }
        return `<svg viewBox="0 0 40 40" aria-hidden="true">${SHADOW(35, 8)}
            <rect x="11.5" y="5" width="2.6" height="30" rx="1.2" fill="${INK}"/>${checks}
            <rect x="14" y="7" width="18" height="13.5" fill="none" stroke="${INK}" stroke-width="1.2"/></svg>`;
    }

    // ---------- The page ----------

    const root = document.getElementById('car-coder');
    root.innerHTML = `
        <header class="cc-bar">
            <h1 class="cc-title">Car Coder</h1>
            <span class="cc-level"></span>
            <div class="cc-buttons">
                <button type="button" class="cc-button cc-hint" data-action="hint">Hint</button>
                <button type="button" class="cc-button cc-car-button" data-action="cars" aria-label="Pick your car"></button>
                <button type="button" class="cc-button cc-sound" data-action="sound"></button>
            </div>
        </header>
        <main class="cc-main">
            <section class="cc-stage">
                <div class="cc-board-wrap"><div class="cc-board"></div></div>
                <p class="cc-message" aria-live="polite"></p>
            </section>
            <section class="cc-code" aria-label="Your cards">
                <div class="cc-code-top">
                    <h2 class="cc-code-title">Your cards</h2>
                    <span class="cc-count"></span>
                </div>
                <div class="cc-program"></div>
                <div class="cc-palette"></div>
                <div class="cc-run">
                    <button type="button" class="cc-clear" data-action="clear">Clear</button>
                    <button type="button" class="cc-drive" data-action="drive"></button>
                </div>
            </section>
        </main>
        <div class="cc-overlay" hidden>
            <div class="cc-panel" role="dialog" aria-modal="true" aria-labelledby="cc-panel-title"></div>
        </div>
    `;

    const el = {
        title: root.querySelector('.cc-title'),
        level: root.querySelector('.cc-level'),
        hint: root.querySelector('.cc-hint'),
        carButton: root.querySelector('.cc-car-button'),
        sound: root.querySelector('.cc-sound'),
        stage: root.querySelector('.cc-stage'),
        wrap: root.querySelector('.cc-board-wrap'),
        board: root.querySelector('.cc-board'),
        message: root.querySelector('.cc-message'),
        count: root.querySelector('.cc-count'),
        program: root.querySelector('.cc-program'),
        palette: root.querySelector('.cc-palette'),
        clear: root.querySelector('.cc-clear'),
        drive: root.querySelector('.cc-drive'),
        overlay: root.querySelector('.cc-overlay'),
        panel: root.querySelector('.cc-panel'),
    };

    function say(text) {
        el.message.textContent = text;
    }

    function updateBar() {
        el.level.textContent = 'Level ' + state.level;
        el.carButton.innerHTML = carSvg();
        el.sound.textContent = state.muted ? '🔇' : '🔊';
        el.sound.setAttribute('aria-label', state.muted ? 'Sound off' : 'Sound on');
    }

    const showTags = () => state.tags === 'on' || (state.tags === 'auto' && state.level < TAGS_UNTIL);

    // ---------- Drawing the board ----------

    const cellX = cell => cell % state.board.cols;
    const cellY = cell => Math.floor(cell / state.board.cols);
    const at = cell => `--x:${cellX(cell)};--y:${cellY(cell)}`;

    function renderBoard() {
        const b = state.board;
        el.board.style.setProperty('--cell', state.cell + 'px');
        el.board.style.width = b.cols * state.cell + 'px';
        el.board.style.height = b.rows * state.cell + 'px';
        let squares = '';
        for (let cell = 0; cell < b.cols * b.rows; cell++) {
            const water = b.blocks[cell] === 'water';
            squares += `<div class="cc-sq${(cellX(cell) + cellY(cell)) % 2 ? ' cc-sq--alt' : ''}${water ? ' cc-sq--water' : ''}${cell === b.goal ? ' cc-sq--goal' : ''}"></div>`;
        }
        let things = '';
        Object.entries(b.blocks).forEach(([cell, kind]) => {
            if (kind !== 'water') {
                things += `<div class="cc-thing cc-thing--${kind}" data-cell="${cell}" style="${at(+cell)}">${thingSvg(kind, +cell * 7 + b.level)}</div>`;
            }
        });
        Object.entries(b.ramps).forEach(([cell, dir]) => {
            things += `<div class="cc-thing cc-ramp" data-cell="${cell}" style="${at(+cell)};--turn:${dir * 90}deg">${RAMP_SVG}</div>`;
        });
        b.stars.forEach((cell, i) => {
            things += `<div class="cc-star" data-star="${i}" style="${at(cell)}">${STAR_SVG}</div>`;
        });
        const stars = b.stars.length;
        things += `<div class="cc-flag${stars ? ' cc-flag--locked' : ''}" data-cell="${b.goal}" style="${at(b.goal)}">${flagSvg()}
            ${stars ? `<span class="cc-gate" aria-hidden="true"></span><span class="cc-flag-count">${STAR_SVG}<b>0/${stars}</b></span>` : ''}</div>`;
        el.board.innerHTML = `<div class="cc-mat" style="grid-template-columns:repeat(${b.cols}, 1fr)">${squares}</div>
            <svg class="cc-lines" viewBox="0 0 ${b.cols} ${b.rows}" aria-hidden="true"><path class="cc-trail" d=""/><g class="cc-route"></g></svg>
            ${things}
            <div class="cc-car"><div class="cc-car-hop"><div class="cc-car-spin">${carSvg()}</div></div>
                <div class="cc-tags" ${showTags() ? '' : 'hidden'}><span class="cc-tag cc-tag--l">L</span><span class="cc-tag cc-tag--r">R</span></div></div>`;
        el.car = el.board.querySelector('.cc-car');
        el.hop = el.board.querySelector('.cc-car-hop');
        el.spin = el.board.querySelector('.cc-car-spin');
        el.tags = el.board.querySelector('.cc-tags');
        el.trail = el.board.querySelector('.cc-trail');
        el.route = el.board.querySelector('.cc-route');
        placeCar();
        if (state.trailD) {
            el.trail.setAttribute('d', state.trailD);
            el.trail.classList.add('cc-trail--old');
        }
        if (state.routeShown) {
            drawRoute();
        }
    }

    const translate = (x, y) => `translate(${x * state.cell}px, ${y * state.cell}px)`;

    function placeCar() {
        const { x, y, angle } = state.pose;
        el.car.style.transform = translate(x, y);
        el.spin.style.transform = `rotate(${angle}deg)`;
        el.tags.dataset.dir = ((Math.round(angle / 90) % 4) + 4) % 4;
    }

    function layout() {
        if (!state.board) {
            return;
        }
        if (state.running) {
            state.relayout = true;
            return;
        }
        const b = state.board;
        // (less the orange frame around the board, which is drawn outside it)
        const width = el.wrap.clientWidth - 2 * FRAME;
        const height = el.wrap.clientHeight - 2 * FRAME - 8;
        state.cell = Math.max(30, Math.min(96, Math.floor(Math.min(width / b.cols, height / b.rows))));
        renderBoard();
    }

    let layoutFrame = 0;
    new ResizeObserver(() => {
        cancelAnimationFrame(layoutFrame);
        layoutFrame = requestAnimationFrame(layout);
    }).observe(el.wrap);

    // The trail of the last drive, through the middle of each square
    const middle = cell => `${cellX(cell) + 0.5} ${cellY(cell) + 0.5}`;

    function drawRoute() {
        const b = state.board;
        const cells = E.routeCells(b, b.route);
        el.route.innerHTML = cells.slice(1).map((cell, i) =>
            `<circle class="cc-dot" cx="${cellX(cell) + 0.5}" cy="${cellY(cell) + 0.5}" r="${cell === b.goal ? 0.2 : 0.12}" style="animation-delay:${i * 60}ms"/>`).join('');
    }

    // ---------- Cards ----------

    const cardList = () => state.cursor.rep === null ? state.program : state.program[state.cursor.rep].body;
    const used = () => E.slots(state.program);
    const room = () => state.board.limit || E.MAX_CARDS;

    function cardHtml(card, ref, picked) {
        return `<button type="button" class="cc-card cc-card--${card.t}${picked ? ' cc-card--picked' : ''}" data-ref="${ref}" aria-label="${CARD_NAMES[card.t]}">${ICONS[card.t]}<span>${CARD_NAMES[card.t]}</span></button>`;
    }

    // The card just before the cursor (the one Erase takes away)
    function pickedRef() {
        const c = state.cursor;
        if (c.rep !== null) {
            return c.at > 0 ? c.rep + '-' + (c.at - 1) : null;
        }
        return c.at > 0 ? String(c.at - 1) : null;
    }

    function renderProgram() {
        const c = state.cursor;
        const cursor = '<span class="cc-cursor" aria-hidden="true"></span>';
        const picked = pickedRef();
        let html = '';
        state.program.forEach((card, i) => {
            if (c.rep === null && c.at === i) {
                html += cursor;
            }
            if (card.t !== 'rep') {
                html += cardHtml(card, String(i), picked === String(i));
                return;
            }
            const inside = c.rep === i;
            let body = '';
            card.body.forEach((inner, j) => {
                if (inside && c.at === j) {
                    body += cursor;
                }
                body += cardHtml(inner, i + '-' + j, picked === i + '-' + j);
            });
            if (inside && c.at === card.body.length) {
                body += cursor;
            }
            if (!card.body.length && !inside) {
                body += '<span class="cc-rep-empty">empty</span>';
            }
            html += `<div class="cc-rep${inside ? ' cc-rep--open' : ''}${picked === String(i) ? ' cc-rep--picked' : ''}" data-rep="${i}">
                <button type="button" class="cc-rep-head" data-count="${i}" aria-label="Repeat ${card.n} times. Tap to change the number.">
                    ${ICONS.rep}<b>${card.n}</b><small>times</small></button>
                <div class="cc-rep-body" data-body="${i}">${body}</div>
                ${inside ? `<button type="button" class="cc-rep-done" data-done="${i}">Done</button>` : ''}
            </div>`;
        });
        if (c.rep === null && c.at === state.program.length) {
            html += cursor;
        }
        if (!state.program.length) {
            html += `<span class="cc-program-empty">Tap a card below to add it here.</span>`;
        }
        el.program.innerHTML = html;
        const mark = el.program.querySelector('.cc-cursor');
        if (mark && mark.scrollIntoView) {
            mark.scrollIntoView({ block: 'nearest' });
        }
        updateCount();
    }

    function updateCount() {
        const n = used();
        const limit = state.board.limit;
        el.count.innerHTML = limit
            ? `<span>${n} of ${limit} spots</span><span class="cc-pips">${Array.from({ length: limit }, (_, i) => `<i${i < n ? ' class="cc-pip--used"' : ''}></i>`).join('')}</span>`
            : `<span>${plural(n, 'card')}</span>`;
        el.count.classList.toggle('cc-count--full', n >= room());
        const full = n >= room();
        const busy = state.running || state.done;
        el.palette.querySelectorAll('[data-card]').forEach(button => {
            const card = button.dataset.card;
            button.disabled = busy || full || (card === 'rep' && state.cursor.rep !== null);
        });
        el.palette.querySelector('[data-action="erase"]').disabled = busy || !n;
        el.clear.disabled = busy || !n;
        el.drive.disabled = state.done;
        el.drive.innerHTML = state.running ? 'Stop' : `<span>Drive!</span>${ICONS.F}`;
        el.drive.classList.toggle('cc-drive--stop', state.running);
    }

    function renderPalette() {
        el.palette.innerHTML = state.board.cards.map(card =>
            `<button type="button" class="cc-card cc-card--${card} cc-pal" data-card="${card}" aria-label="Add ${CARD_NAMES[card]}">${ICONS[card]}<span>${CARD_NAMES[card]}</span></button>`).join('') +
            `<button type="button" class="cc-card cc-card--erase cc-pal" data-action="erase" aria-label="Erase the card before the cursor">${ICONS.erase}<span>Erase</span></button>`;
    }

    // Something about the cards changed: the old marks and the "are you sure" on Clear go
    function edited() {
        el.program.querySelectorAll('.cc-card--oops, .cc-card--hint').forEach(card => card.classList.remove('cc-card--oops', 'cc-card--hint'));
        disarmClear();
        renderProgram();
    }

    function addCard(t) {
        if (state.running || state.done) {
            return;
        }
        if (used() >= room()) {
            sound.nope();
            bump(el.count);
            say(state.board.limit ? `Only ${state.board.limit} spots! Can a Repeat card help?` : 'That\'s all the cards that fit!');
            return;
        }
        if (t === 'rep') {
            if (state.cursor.rep !== null) {
                return;
            }
            state.program.splice(state.cursor.at, 0, { t: 'rep', n: 2, body: [] });
            state.cursor = { rep: state.cursor.at, at: 0 };
        } else {
            cardList().splice(state.cursor.at, 0, { t });
            state.cursor.at++;
        }
        sound.add(t);
        speak(LINES.cards[t]);
        edited();
        if (t === 'rep') {
            say('Now tap the cards to go inside the Repeat. Tap its number to change how many times.');
        }
    }

    // Like backspace: takes away the card just before the cursor. Backing into a Repeat steps
    // inside it first, so its cards go one at a time.
    function erase() {
        if (state.running || state.done) {
            return;
        }
        const c = state.cursor;
        const p = state.program;
        if (c.rep !== null) {
            const rep = p[c.rep];
            if (c.at > 0) {
                rep.body.splice(c.at - 1, 1);
                c.at--;
            } else if (!rep.body.length) {
                p.splice(c.rep, 1);
                state.cursor = { rep: null, at: c.rep };
            } else {
                state.cursor = { rep: null, at: c.rep };
            }
        } else if (c.at > 0) {
            const before = p[c.at - 1];
            if (before.t === 'rep' && before.body.length) {
                state.cursor = { rep: c.at - 1, at: before.body.length };
            } else {
                p.splice(c.at - 1, 1);
                c.at--;
            }
        } else {
            sound.nope();
            return;
        }
        sound.erase();
        edited();
    }

    // Clear needs a second tap, so one bump doesn't wipe out a long plan
    let clearTimer = 0;
    function disarmClear() {
        clearTimeout(clearTimer);
        el.clear.classList.remove('cc-clear--sure');
        el.clear.textContent = 'Clear';
    }

    function clearTapped() {
        if (state.running || state.done || !state.program.length) {
            return;
        }
        if (!el.clear.classList.contains('cc-clear--sure')) {
            sound.click();
            el.clear.classList.add('cc-clear--sure');
            el.clear.textContent = 'Sure?';
            clearTimer = setTimeout(disarmClear, 2500);
            return;
        }
        state.program = [];
        state.cursor = { rep: null, at: 0 };
        sound.erase();
        edited();
        say('All clear! Tap a card to start again.');
    }

    function bump(node) {
        if (!reduceMotion && node.animate) {
            node.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
        }
    }

    function wiggle(node) {
        if (node && !reduceMotion && node.animate) {
            node.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-6deg)' }, { transform: 'rotate(6deg)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(0)' }],
                { duration: 500, easing: 'ease-in-out' });
        }
    }

    el.program.addEventListener('click', ev => {
        if (state.running || state.done) {
            return;
        }
        sound.wake();
        const p = state.program;
        const count = ev.target.closest('[data-count]');
        const done = ev.target.closest('[data-done]');
        const card = ev.target.closest('.cc-card');
        const body = ev.target.closest('[data-body]');
        if (count) {
            const rep = p[+count.dataset.count];
            rep.n = rep.n >= MOST_REPEATS ? 2 : rep.n + 1;
            sound.add('rep');
            say(`Repeat ${rep.n} times.`);
        } else if (done) {
            state.cursor = { rep: null, at: +done.dataset.done + 1 };
            sound.click();
        } else if (card) {
            const [i, j] = card.dataset.ref.split('-').map(Number);
            state.cursor = Number.isNaN(j) || j === undefined ? { rep: null, at: i + 1 } : { rep: i, at: j + 1 };
            sound.click();
        } else if (body) {
            const i = +body.dataset.body;
            state.cursor = { rep: i, at: p[i].body.length };
            sound.click();
        } else {
            state.cursor = { rep: null, at: p.length };
        }
        edited();
    });

    el.palette.addEventListener('click', ev => {
        const button = ev.target.closest('button');
        if (!button || button.disabled) {
            return;
        }
        sound.wake();
        if (button.dataset.card) {
            addCard(button.dataset.card);
        } else if (button.dataset.action === 'erase') {
            erase();
        }
    });

    el.clear.addEventListener('click', () => {
        sound.wake();
        clearTapped();
    });

    el.drive.addEventListener('click', () => {
        sound.wake();
        if (state.running) {
            stop();
        } else if (!state.done) {
            drive();
        }
    });

    // ---------- Driving ----------

    const wait = ms => new Promise(done => setTimeout(done, ms));

    function animate(node, frames, ms, easing = 'ease-in-out') {
        return new Promise(done => {
            const last = frames[frames.length - 1];
            if (!node.animate || ms <= 0) {
                Object.assign(node.style, last);
                done();
                return;
            }
            const a = node.animate(frames, { duration: ms, easing });
            Object.assign(node.style, last);
            a.onfinish = done;
            a.oncancel = done;
        });
    }

    function cardEl(ref) {
        return el.program.querySelector(`[data-ref="${ref}"]`);
    }

    function setRunning(on) {
        state.running = on;
        root.classList.toggle('cc-running', on);
        el.tags.hidden = on || !showTags();
        updateCount();
    }

    function resetCarState() {
        const b = state.board;
        const dir = b.dir;
        state.pose = { x: b.start % b.cols, y: Math.floor(b.start / b.cols), angle: dir * 90 };
        el.board.querySelectorAll('.cc-star--got').forEach(star => star.classList.remove('cc-star--got'));
        const flag = el.board.querySelector('.cc-flag');
        if (b.stars.length) {
            flag.classList.add('cc-flag--locked');
            flag.querySelector('.cc-flag-count b').textContent = `0/${b.stars.length}`;
        }
        placeCar();
    }

    // Back to the start: a quick fade out and in, leaving the trail to look at
    async function returnCar() {
        await animate(el.car, [{ opacity: 1 }, { opacity: 0 }], reduceMotion ? 0 : 200);
        resetCarState();
        await animate(el.car, [{ opacity: 0 }, { opacity: 1 }], reduceMotion ? 0 : 220);
    }

    function stop() {
        state.runId++;
    }

    function trailPoint(cell) {
        state.trailD += ` L${middle(cell)}`;
        el.trail.setAttribute('d', state.trailD);
    }

    async function drive() {
        const b = state.board;
        if (!used()) {
            sound.nope();
            say('Add some cards first! Tap Forward.');
            wiggle(el.palette.querySelector('[data-card="F"]'));
            return;
        }
        const id = ++state.runId;
        setRunning(true);
        edited();
        if (state.pose.x !== b.start % b.cols || state.pose.y !== Math.floor(b.start / b.cols) || state.pose.angle !== b.dir * 90) {
            await returnCar();
        }
        state.routeShown = false;
        el.route.innerHTML = '';
        state.trailD = `M${middle(b.start)}`;
        el.trail.setAttribute('d', state.trailD);
        el.trail.classList.remove('cc-trail--old');
        say('Vroom!');
        sound.vroom();
        await wait(reduceMotion ? 50 : 350);

        const result = E.run(b, state.program);
        let stopped = false;
        for (const step of result.trace) {
            if (id !== state.runId) {
                stopped = true;
                break;
            }
            const node = cardEl(step.ref);
            if (node) {
                node.classList.add('cc-card--now');
                if (node.scrollIntoView) {
                    node.scrollIntoView({ block: 'nearest' });
                }
            }
            if (step.rep !== undefined) {
                const head = el.program.querySelector(`[data-count="${step.rep}"] small`);
                if (head) {
                    head.textContent = `${step.iter + 1} of ${state.program[step.rep].n}`;
                }
            }
            await play(step);
            if (node) {
                node.classList.remove('cc-card--now');
            }
            await wait(PAUSE_MS);
        }
        el.program.querySelectorAll('.cc-rep-head small').forEach(small => {
            small.textContent = 'times';
        });
        if (stopped) {
            say('Stopped. Change your cards and press Drive again.');
            await returnCar();
            setRunning(false);
            return;
        }
        if (result.end === 'win') {
            state.done = true;
            setRunning(false);
            el.tags.hidden = true;
            won(result);
            return;
        }
        state.fails++;
        if (result.end === 'crash') {
            say(crashWords(result.crash));
            const node = cardEl(result.step.ref);
            const [i, j] = result.step.ref.split('-').map(Number);
            state.cursor = j === undefined ? { rep: null, at: i + 1 } : { rep: i, at: j + 1 };
            renderProgram();
            const marked = cardEl(result.step.ref) || node;
            if (marked) {
                marked.classList.add('cc-card--oops');
            }
        } else {
            sound.out();
            const missing = b.stars.length - countBits(result.st.got);
            say(missing ? `Out of cards! Don't forget the ${missing === 1 ? 'star' : 'stars'}.` : 'Out of cards before the flag! What comes next?');
        }
        if (state.fails >= 2) {
            el.hint.classList.add('cc-hint--glow');
        }
        await wait(reduceMotion ? 300 : 1300);
        await returnCar();
        setRunning(false);
        if (state.relayout) {
            state.relayout = false;
            layout();
        }
    }

    const countBits = n => n.toString(2).split('').filter(bit => bit === '1').length;

    const CRASH_WORDS = {
        edge: 'Whoa! That\'s the edge of the mat.',
        tree: 'Bonk! A tree is in the way.',
        house: 'Bonk! A house is in the way.',
        cone: 'Bonk! A cone is in the way.',
        rock: 'Bonk! A rock is in the way.',
        blocks: 'Bonk! Toy blocks are in the way.',
        pond: 'Splash! A pond is in the way.',
        water: 'The car can\'t swim! Find a ramp to jump the water.',
        ramp: 'Ramps only go one way. Drive up them the way the arrows point.',
        landing: 'Something is in the way on the other side!',
        locked: 'The flag is closed! Get all the stars first.',
    };
    const crashWords = kind => CRASH_WORDS[kind] || 'Bonk! Something is in the way.';

    async function play(step) {
        const from = step.from;
        const fx = cellX(from.cell), fy = cellY(from.cell);
        if (step.t === 'L' || step.t === 'R') {
            const side = step.t === 'L' ? 'l' : 'r';
            el.car.classList.add('cc-blink-' + side);
            sound.blink();
            const angle = state.pose.angle + (step.t === 'L' ? -90 : 90);
            await animate(el.spin, [{ transform: `rotate(${state.pose.angle}deg)` }, { transform: `rotate(${angle}deg)` }], TURN_MS);
            state.pose.angle = angle;
            el.car.classList.remove('cc-blink-' + side);
            return;
        }
        if (step.crash) {
            // Rolls toward what's in the way, bonks and bounces back
            const dir = from.dir;
            const nx = fx + E.DX[dir] * 0.32, ny = fy + E.DY[dir] * 0.32;
            await animate(el.car, [{ transform: translate(fx, fy) }, { transform: translate(nx, ny) }], MOVE_MS * 0.45, 'ease-in');
            sound.bonk();
            const thing = step.at !== undefined && el.board.querySelector(`[data-cell="${step.at}"]`);
            if (thing) {
                thing.classList.remove('cc-wobble');
                void thing.offsetWidth;
                thing.classList.add('cc-wobble');
            }
            await animate(el.car, [{ transform: translate(nx, ny) }, { transform: translate(fx, fy) }], MOVE_MS * 0.55, 'ease-out');
            wiggle(el.hop);
            return;
        }
        const to = step.to;
        const tx = cellX(to.cell), ty = cellY(to.cell);
        if (step.how === 'jump') {
            sound.jump();
            await Promise.all([
                animate(el.car, [{ transform: translate(fx, fy) }, { transform: translate(tx, ty) }], JUMP_MS, 'ease-in-out'),
                animate(el.hop, [{ transform: 'scale(1)' }, { transform: 'scale(1.45)', offset: 0.5 }, { transform: 'scale(1)' }], JUMP_MS, 'ease-in-out'),
            ]);
            state.trailD += ` M${middle(to.cell)}`;
            el.trail.setAttribute('d', state.trailD);
        } else {
            sound.move();
            await animate(el.car, [{ transform: translate(fx, fy) }, { transform: translate(tx, ty) }], MOVE_MS);
            trailPoint(to.cell);
        }
        state.pose.x = tx;
        state.pose.y = ty;
        if (step.star >= 0) {
            gotStar(step.star, to.got);
        }
    }

    function gotStar(i, got) {
        const b = state.board;
        const star = el.board.querySelector(`[data-star="${i}"]`);
        if (star) {
            star.classList.add('cc-star--got');
        }
        sound.star();
        const have = countBits(got);
        const flag = el.board.querySelector('.cc-flag');
        flag.querySelector('.cc-flag-count b').textContent = `${have}/${b.stars.length}`;
        if (have === b.stars.length) {
            flag.classList.remove('cc-flag--locked');
            setTimeout(() => sound.open(), 180);
        }
    }

    // ---------- Made it! ----------

    function confetti() {
        if (reduceMotion) {
            return;
        }
        const colors = ['#ff7a1a', '#ffd23f', '#2f7cf6', '#ef4b7d', '#25b865', '#fff', INK];
        const layer = document.createElement('div');
        layer.className = 'cc-confetti';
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

    function won(result) {
        const b = state.board;
        // No wasted moves: on a Repeat level, no more card spots than the way it was made
        const shortest = b.kind === 'repeat' ? used() <= b.bestSlots : result.moves <= b.best;
        state.solved++;
        if (shortest) {
            state.shortest++;
        }
        const finished = state.level;
        state.level++;
        saveProgress();
        if (window.wave) window.wave('level', { game: 'car-coder', n: finished }); // counted on /stats
        el.car.classList.add('cc-car--win');
        el.board.querySelector('.cc-flag').classList.add('cc-flag--wave');
        sound.win();
        confetti();
        const cheer = LINES.cheers[Math.floor(Math.random() * LINES.cheers.length)];
        speak(cheer);
        say(withName('You did it{, name}!'));
        if (shortest) {
            setTimeout(() => speak(LINES.shortest), 1800);
        }
        setTimeout(() => {
            showPanel(`
                <p class="cc-checks" aria-hidden="true"></p>
                <h2 id="cc-panel-title" class="cc-panel-title">Level ${finished} done!</h2>
                <div class="cc-win-car" aria-hidden="true">${carSvg()}</div>
                <p class="cc-big">${escapeHtml(withName(cheer.replace(/!$/, '{, name}!')))}</p>
                <p class="cc-note">You used ${plural(used(), 'card')}.${shortest ? ` ${b.kind === 'repeat' ? 'That\'s the fewest cards!' : 'That\'s the shortest way!'} ⭐` : ''}</p>
                <button type="button" class="cc-button cc-go" data-action="next">Next level</button>
            `, 'win');
        }, reduceMotion ? 400 : 1400);
    }

    // ---------- Hints ----------
    //
    // First a trail of dots shows the way. After that, Hint looks at the cards and points at
    // the first one that goes the wrong way (or says which card comes next).

    function hint() {
        if (state.running || state.done || !el.overlay.hidden) {
            return;
        }
        const b = state.board;
        el.hint.classList.remove('cc-hint--glow');
        state.hints++;
        if (!state.routeShown) {
            state.routeShown = true;
            drawRoute();
            say(b.stars.length ? 'Follow the dots! They go past every star to the flag.' : 'Follow the dots to the flag! Which cards make the car go that way?');
            return;
        }
        edited();
        const program = state.program;
        const hasRepeat = program.some(card => card.t === 'rep');
        if (b.kind === 'repeat' && !hasRepeat) {
            if (state.hints >= 4) {
                say(`Try this: ${patternWords(b.intended)}`);
            } else {
                say('Not enough spots? Use a Repeat card! Which cards happen again and again?');
                wiggle(el.palette.querySelector('[data-card="rep"]'));
            }
            return;
        }
        const wrong = E.firstWrong(b, program);
        const steps = E.unroll(program);
        if (!wrong || !wrong.should) {
            say(steps.length ? 'Your cards look right! Press Drive!' : 'Tap a card to start.');
            bump(el.drive);
            return;
        }
        const name = CARD_NAMES[wrong.should];
        if (wrong.index < steps.length) {
            const step = wrong.step;
            if (step.rep !== undefined && step.iter > 0) {
                say('Check the Repeat\'s number! Does it go round too many times?');
                wiggle(el.program.querySelector(`[data-count="${step.rep}"]`));
                return;
            }
            const node = cardEl(step.ref);
            if (node) {
                node.classList.add('cc-card--hint');
                const [i, j] = step.ref.split('-').map(Number);
                state.cursor = j === undefined ? { rep: null, at: i + 1 } : { rep: i, at: j + 1 };
                renderProgram();
                const again = cardEl(step.ref);
                if (again) {
                    again.classList.add('cc-card--hint');
                }
            }
            say(`Look at the wiggly card. It should be ${name}! Tap Erase, then add ${name}.`);
            return;
        }
        // Everything so far is right. On a Repeat level, maybe the Repeat should go round more.
        if (b.kind === 'repeat' && hasRepeat) {
            const more = program.findIndex(card => card.t === 'rep' && card.body.length);
            if (more >= 0) {
                const tried = program.map((card, i) => i === more ? Object.assign({}, card, { n: card.n + 1 }) : card);
                const longer = E.unroll(tried).map(step => step.t);
                if (longer.length > steps.length && longer.every((t, k) => k >= b.route.length || t === b.route[k])) {
                    say('So far so good! Does the Repeat need to go round more times? Tap its number.');
                    wiggle(el.program.querySelector(`[data-count="${more}"]`));
                    return;
                }
            }
        }
        say(steps.length ? `So far so good! Next card: ${name}.` : `Start with ${name}!`);
        wiggle(el.palette.querySelector(`[data-card="${wrong.should}"]`));
    }

    function patternWords(program) {
        return program.map(card => card.t === 'rep'
            ? `Repeat ${card.n} times: ${card.body.map(inner => CARD_NAMES[inner.t]).join(', ')}.`
            : CARD_NAMES[card.t] + ',').join(' ').replace(/,$/, '.');
    }

    // ---------- Panels ----------

    function showPanel(html, kind = '') {
        el.panel.innerHTML = html;
        el.panel.dataset.kind = kind;
        el.overlay.hidden = false;
        const go = el.panel.querySelector('.cc-go');
        if (go) {
            go.focus({ preventScroll: true });
        }
    }

    function hidePanel() {
        el.overlay.hidden = true;
        el.panel.dataset.kind = '';
    }

    const carChoices = () => `<div class="cc-car-pick">${CARS.map(car =>
        `<button type="button" class="cc-car-choice${car.id === state.car ? ' cc-car-choice--on' : ''}" data-car="${car.id}" aria-label="${car.name}" aria-pressed="${car.id === state.car}">
            ${carSvg(car)}</button>`).join('')}</div><p class="cc-car-name">${CAR_BY_ID[state.car].name}</p>`;

    function showWelcome() {
        showPanel(`
            <div class="cc-welcome-car" aria-hidden="true">${carSvg()}</div>
            <h2 id="cc-panel-title" class="cc-panel-title">Car Coder</h2>
            <p class="cc-big">Tell the car where to go with cards. Then press Drive and watch it go!</p>
            <label class="cc-name">
                <span>What's your name?</span>
                <input type="text" maxlength="16" autocomplete="off" value="${escapeHtml(state.name)}">
            </label>
            <p class="cc-pick-title">Pick your car</p>
            ${carChoices()}
            <button type="button" class="cc-button cc-go" data-action="start">Start your engine!</button>
        `, 'welcome');
    }

    function showCars() {
        showPanel(`
            <h2 id="cc-panel-title" class="cc-panel-title">Pick your car</h2>
            ${carChoices()}
            <button type="button" class="cc-button cc-go" data-action="close">Done</button>
        `, 'cars');
    }

    function pickCar(id) {
        state.car = id;
        saveProgress();
        updateBar();
        el.panel.querySelectorAll('.cc-car-choice').forEach(button => {
            const on = button.dataset.car === id;
            button.classList.toggle('cc-car-choice--on', on);
            button.setAttribute('aria-pressed', on);
        });
        el.panel.querySelector('.cc-car-name').textContent = CAR_BY_ID[id].name;
        el.spin.innerHTML = carSvg();
        const welcome = el.panel.querySelector('.cc-welcome-car');
        if (welcome) {
            welcome.innerHTML = carSvg();
        }
    }

    // ---------- New ideas, shown the first time they turn up ----------

    const bigCard = t => `<span class="cc-card cc-card--${t} cc-card--big">${ICONS[t]}<span>${CARD_NAMES[t]}</span></span>`;

    const INTROS = {
        forward: {
            title: 'Forward card',
            art: () => bigCard('F'),
            text: () => 'Each Forward card drives the car one square. How many squares to the flag? Add that many Forward cards, then press Drive!',
        },
        turns: {
            title: 'Turn cards!',
            art: () => bigCard('L') + bigCard('R'),
            text: () => 'Left and Right turn the car where it is. It turns to its own left or right, like you\'re sitting in the driver\'s seat. The L and R next to the car show which way is which!',
        },
        stars: {
            title: 'Stars!',
            art: () => `<span class="cc-intro-star">${STAR_SVG}</span>`,
            text: () => 'Drive over every star, then go to the flag. The flag stays closed until you have them all.',
        },
        repeat: {
            title: 'Repeat card!',
            art: () => bigCard('rep'),
            text: () => 'Not enough spots for all your cards? Put cards inside a Repeat and the car does them again and again. Tap the number to change how many times, and tap Done when it\'s finished.',
        },
        ramps: {
            title: 'Ramps!',
            art: () => `<span class="cc-intro-ramp">${RAMP_SVG}</span>`,
            text: () => 'Drive up a ramp to jump right over the water, all with one Forward card. Ramps only go one way, so follow the arrows.',
        },
    };

    function newIdeas(b) {
        const ideas = [];
        if (b.level === 1) {
            ideas.push('forward');
        }
        if (b.cards.includes('L')) {
            ideas.push('turns');
        }
        if (b.stars.length) {
            ideas.push('stars');
        }
        if (b.cards.includes('rep')) {
            ideas.push('repeat');
        }
        if (Object.keys(b.ramps).length) {
            ideas.push('ramps');
        }
        return ideas.filter(idea => !state.seen.includes(idea));
    }

    function showIntro(kind) {
        state.seen.push(kind);
        saveProgress();
        const intro = INTROS[kind];
        showPanel(`
            <p class="cc-new">New!</p>
            <h2 id="cc-panel-title" class="cc-panel-title">${intro.title}</h2>
            <div class="cc-intro-art" aria-hidden="true">${intro.art()}</div>
            <p class="cc-big">${escapeHtml(intro.text())}</p>
            <button type="button" class="cc-button cc-go" data-action="close">Got it!</button>
        `, 'intro');
    }

    // ---------- Grown-ups: hold down the title for 2 seconds ----------

    function showGrownUps() {
        if (state.running) {
            return;
        }
        const tags = { auto: `Until level ${TAGS_UNTIL}`, on: 'Always', off: 'Never' }[state.tags];
        showPanel(`
            <h2 id="cc-panel-title" class="cc-panel-title">Grown-ups</h2>
            <p class="cc-note">A first coding puzzle. He lays down cards and presses Drive; the car follows them one at a time.
                If it bumps into something or the cards run out, it goes back to the start and the cards stay, ready to fix.
                Levels 1-2 are Forward only; turns start at 3 (level 5 has the car facing down, where its left is the screen's right).
                Things get in the way from 6, stars to collect from 10, and from 15 there's a Repeat card with too few card spots
                to manage without it (levels 15-17, then every third level). Rivers with ramps to jump them start at 22.
                Boards grow from 4×4 to 8×8 and get harder until about level 45.</p>
            <p class="cc-note">Hint first shows a trail of dots, then points at the first card that goes wrong (or the next card to add).
                The Hint button glows after two tries that didn't make it. On a computer, the arrow keys add cards,
                Backspace erases and Enter drives.</p>
            <div class="cc-level-pick">
                <button type="button" class="cc-button" data-action="level" data-change="-5">−5</button>
                <button type="button" class="cc-button" data-action="level" data-change="-1">−1</button>
                <span class="cc-level-now">Level ${state.level}</span>
                <button type="button" class="cc-button" data-action="level" data-change="1">+1</button>
                <button type="button" class="cc-button" data-action="level" data-change="5">+5</button>
            </div>
            <p class="cc-note">L and R next to the car: <button type="button" class="cc-button cc-tags-button" data-action="tags">${tags}</button></p>
            <p class="cc-note">Levels finished: ${state.solved}, with no wasted moves: ${state.shortest}.</p>
            <button type="button" class="cc-button cc-go" data-action="close-grown-ups">Done</button>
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

    // ---------- Levels ----------

    const START_WORDS = [
        'Get the car to the flag!',
        'Where should the car go? Lay down the cards!',
        'Plan the way to the flag!',
    ];

    function startLevel() {
        const b = E.makeLevel(state.level, state.salt);
        state.board = b;
        state.program = [];
        state.cursor = { rep: null, at: 0 };
        state.done = false;
        state.fails = 0;
        state.hints = 0;
        state.routeShown = false;
        state.trailD = '';
        state.pose = { x: b.start % b.cols, y: Math.floor(b.start / b.cols), angle: b.dir * 90 };
        el.hint.classList.remove('cc-hint--glow');
        updateBar();
        renderPalette();
        renderProgram();
        layout();
        say(b.level === 1 ? `How many squares to the flag? Tap Forward${KEYBOARD ? ' (or press ↑)' : ''} that many times.`
            : b.limit ? `Only ${b.limit} card spots! Use a Repeat card.`
                : b.stars.length ? 'Grab every star, then drive to the flag!'
                    : START_WORDS[b.level % START_WORDS.length]);
        state.introQueue = newIdeas(b);
        if (state.introQueue.length && state.started) {
            showIntro(state.introQueue.shift());
        }
    }

    // ---------- Buttons ----------

    el.panel.addEventListener('click', ev => {
        const button = ev.target.closest('button');
        if (!button) {
            return;
        }
        sound.wake();
        if (button.dataset.car) {
            sound.click();
            pickCar(button.dataset.car);
            return;
        }
        const action = button.dataset.action;
        if (!action) {
            return;
        }
        sound.click();
        if (action === 'start') {
            const input = el.panel.querySelector('input');
            state.name = input.value.trim().slice(0, 16);
            state.started = true;
            saveProgress();
            hidePanel();
            if (state.introQueue.length) {
                showIntro(state.introQueue.shift());
            }
        } else if (action === 'next') {
            hidePanel();
            startLevel();
        } else if (action === 'close' && el.panel.dataset.kind === 'intro' && state.introQueue.length) {
            showIntro(state.introQueue.shift());
        } else if (action === 'close' || action === 'close-grown-ups') {
            hidePanel();
            if (action === 'close-grown-ups' && state.board && state.board.level !== state.level) {
                startLevel();
            } else if (action === 'close-grown-ups') {
                el.tags.hidden = !showTags();
            }
        } else if (action === 'level') {
            state.level = Math.max(1, state.level + Number(button.dataset.change));
            saveProgress();
            updateBar();
            el.panel.querySelector('.cc-level-now').textContent = 'Level ' + state.level;
        } else if (action === 'tags') {
            state.tags = { auto: 'on', on: 'off', off: 'auto' }[state.tags];
            saveProgress();
            showGrownUps();
        }
    });

    el.panel.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' && ev.target.matches('input')) {
            el.panel.querySelector('[data-action="start"]').click();
        }
    });

    root.querySelector('.cc-buttons').addEventListener('click', ev => {
        const button = ev.target.closest('[data-action]');
        if (!button) {
            return;
        }
        sound.wake();
        const action = button.dataset.action;
        if (action === 'sound') {
            state.muted = !state.muted;
            saveProgress();
            updateBar();
        } else if (action === 'hint') {
            sound.click();
            hint();
        } else if (action === 'cars' && !state.running) {
            sound.click();
            showCars();
        }
    });

    // ---------- Keys, for playing on a computer ----------

    const KEY_CARDS = { ArrowUp: 'F', ArrowLeft: 'L', ArrowRight: 'R' };
    document.addEventListener('keydown', ev => {
        if (!el.overlay.hidden || ev.metaKey || ev.ctrlKey || ev.altKey || ev.target.matches('input, textarea')) {
            return;
        }
        const card = KEY_CARDS[ev.key];
        if (card && state.board.cards.includes(card)) {
            ev.preventDefault();
            sound.wake();
            addCard(card);
        } else if (ev.key === 'Backspace' || ev.key === 'Delete') {
            ev.preventDefault();
            erase();
        } else if (ev.key === 'Enter' && !ev.target.matches('button')) {
            ev.preventDefault();
            sound.wake();
            if (state.running) {
                stop();
            } else if (!state.done) {
                drive();
            }
        }
    });

    // ---------- Off we go ----------

    updateBar();
    // Wait a moment so the stage has its size before the first board is fitted to it: the next
    // frame, or a short timer in case frames are paused (a page opened in a background tab)
    let begun = false;
    function begin() {
        if (begun) {
            return;
        }
        begun = true;
        startLevel();
        if (!state.started) {
            showWelcome();
        }
    }
    requestAnimationFrame(begin);
    setTimeout(begin, 150);

    // For poking at in the browser console
    window.CarCoder = { state, engine: E, startLevel, hint };
})();

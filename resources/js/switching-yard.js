/*
 * Switching Yard: a model railroad puzzle. A little steam engine works a yard of tracks. Tap a
 * track to set the switches, hold ▶ to drive in (the engine couples up when it bumps a car),
 * tap a hook to leave cars behind and hold ◀ to drive back. Make the train on the order card
 * on the station track: numbers in order, counting by 2s, 5s and 10s, rainbow colors or a word.
 * It's a real model railroad puzzle called a shunting puzzle (the Inglenook is the famous one).
 *
 * The yards come from switching-yard-engine.js, which also finds the fewest trips (for the
 * hints) and does the driving one car length at a time, so the screen and the puzzle always
 * agree. tools/switching-yard-check.js plays thousands of levels through.
 *
 * Kept separate from the other games: its own look, its own save, and no coins or shop.
 */
(function () {
    'use strict';

    const E = window.SwitchingYardEngine;
    const LINES = window.SWITCHING_YARD_LINES;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // A computer with a mouse: the arrow keys drive there (they work everywhere)
    const KEYBOARD = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    const STEP_MS = reduceMotion ? 90 : 230; // one car length of driving
    const GHOSTS_UNTIL = 11; // faint outlines on the station track of where each car goes

    // The yard picture's own units: one car length is 100
    const SLOT = 100;
    const ROW = 128; // from one track to the next
    const X0 = 80; // where the long track starts
    const TOP = 196; // the station track's height, with the platform above it
    const BOTTOM = 84;
    const RIGHT = 178; // room for the buildings past the bumpers
    const INK = '#1d2433';

    const COLORS = {
        red: '#e8443a', orange: '#f39a1e', yellow: '#f7d038', green: '#36b25a', blue: '#2f7cf6', purple: '#8b5cf6',
        pink: '#f37ab8', brown: '#8a5a35', black: '#2a2a33', white: '#f7f4ec',
    };

    // ---------- Saved progress (kept on this device only) ----------
    //
    // One object in localStorage under switchingYard.save, with a version number. If its shape
    // ever has to change, bump SAVE_VERSION and add a step to UPGRADES; the old save is copied
    // to switchingYard.backup.v<old version> first. A new field with a default doesn't need that.

    const SAVE_KEY = 'switchingYard.save';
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
            const backupKey = 'switchingYard.backup.v' + save.version;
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
        // The new ideas he's already been shown (see INTROS)
        seen: Array.isArray(saved.seen) ? saved.seen.filter(kind => typeof kind === 'string') : [],
        solved: isCount(saved.solved) ? saved.solved : 0, // levels finished
        shortest: isCount(saved.shortest) ? saved.shortest : 0, // ...in the fewest trips
        // His own random number, so his yards are his own (and the same level stays the same)
        salt: isCount(saved.salt) && saved.salt > 0 ? saved.salt : 1 + Math.floor(Math.random() * 1e9),
        ghosts: ['auto', 'on', 'off'].includes(saved.ghosts) ? saved.ghosts : 'auto',
        resume: saved.board && typeof saved.board === 'object' ? saved.board : null, // a yard in progress

        board: null, // the level (from the engine)
        yard: null, // where the engine and cars are now
        geo: null, // where things are drawn
        trips: 0,
        lastKey: '', // the yard the last time the engine was back on the long track
        lastDist: 0, // ...and the fewest trips from there
        stuck: 0, // trips in a row that didn't get any closer
        undo: [],
        driving: null, // { dir, held } while a drive button is down
        busy: false, // the game is driving for him (a hint)
        done: false, // the train is made: nothing to tap but Next
        guide: null, // the trip a hint is walking him through
        introQueue: [],
    };

    function saveProgress() {
        const y = state.yard;
        storageSet(SAVE_KEY, JSON.stringify({
            version: SAVE_VERSION,
            name: state.name,
            muted: state.muted,
            started: state.started,
            level: state.level,
            seen: state.seen,
            solved: state.solved,
            shortest: state.shortest,
            salt: state.salt,
            ghosts: state.ghosts,
            board: y && !state.done ? { level: state.board.level, sw: y.sw, p: y.p, train: y.train, parked: y.parked, trips: state.trips } : null,
        }));
    }
    saveProgress();

    // ---------- Sounds ----------

    const sound = (function () {
        // One audio context for the whole page, which game-audio.js keeps working on iPads
        // (they stop it whenever the app goes to the background or the screen locks)
        const shared = window.gameAudio || { get: () => null, wake: () => null };
        const context = shared.get;
        let noise = null;

        function tone({ freq, to, dur = 0.15, hold = 0, type = 'sine', vol = 0.1, delay = 0 }) {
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
            gain.gain.setValueAtTime(vol, t + hold);
            gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
            osc.connect(gain).connect(a.destination);
            osc.start(t);
            osc.stop(t + dur + 0.05);
        }

        // A puff of steam: a burst of noise through a filter
        function hiss({ dur = 0.14, vol = 0.14, freq = 700, q = 0.9, delay = 0 }) {
            const a = !state.muted && context();
            if (!a) {
                return;
            }
            if (!noise || noise.sampleRate !== a.sampleRate) {
                noise = a.createBuffer(1, Math.floor(a.sampleRate * 0.6), a.sampleRate);
                const data = noise.getChannelData(0);
                for (let i = 0; i < data.length; i++) {
                    data[i] = Math.random() * 2 - 1;
                }
            }
            const t = a.currentTime + delay;
            const source = a.createBufferSource();
            source.buffer = noise;
            const filter = a.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.value = freq;
            filter.Q.value = q;
            const gain = a.createGain();
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.exponentialRampToValueAtTime(vol, t + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            source.connect(filter).connect(gain).connect(a.destination);
            source.start(t);
            source.stop(t + dur + 0.05);
        }

        return {
            wake: shared.wake,
            click() {
                tone({ freq: 880, dur: 0.05, type: 'triangle', vol: 0.06 });
            },
            chuff() {
                hiss({ dur: 0.13, vol: 0.15, freq: 650 });
            },
            clunk() {
                tone({ freq: 150, to: 70, dur: 0.15, type: 'triangle', vol: 0.2 });
                tone({ freq: 1300, dur: 0.03, type: 'square', vol: 0.03 });
            },
            unhook() {
                tone({ freq: 950, to: 520, dur: 0.08, type: 'square', vol: 0.04 });
                tone({ freq: 170, to: 90, dur: 0.13, type: 'triangle', vol: 0.14, delay: 0.05 });
            },
            points() {
                [0, 0.1].forEach(delay => tone({ freq: 1500, dur: 0.035, type: 'square', vol: 0.035, delay }));
                tone({ freq: 320, to: 230, dur: 0.12, type: 'triangle', vol: 0.09, delay: 0.1 });
            },
            bump() {
                tone({ freq: 110, to: 60, dur: 0.2, type: 'triangle', vol: 0.18 });
            },
            nope() {
                tone({ freq: 196, dur: 0.16, type: 'square', vol: 0.04 });
            },
            // Two notes at once, the way a steam whistle sounds
            whistle(delay = 0) {
                tone({ freq: 587, dur: 0.62, hold: 0.45, type: 'triangle', vol: 0.07, delay });
                tone({ freq: 740, dur: 0.62, hold: 0.45, type: 'triangle', vol: 0.06, delay });
                tone({ freq: 880, dur: 0.62, hold: 0.45, type: 'sine', vol: 0.03, delay });
                hiss({ dur: 0.6, vol: 0.03, freq: 2600, q: 2, delay });
            },
            win() {
                [523, 659, 784, 1047].forEach((freq, i) => tone({ freq, dur: 0.2, type: 'triangle', vol: 0.1, delay: i * 0.1 }));
                this.whistle(0.5);
            },
        };
    })();

    // Saying things out loud. Each line is recorded in a natural voice
    // (resources/audio/switching-yard, made by tools/voices/make_voices.py from
    // switching-yard-lines.js); a line that hasn't been recorded yet is read by the device's
    // own voice instead.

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
        words.pitch = 1.1;
        speechSynthesis.speak(words);
    }

    // Recordings are kept once loaded. Something new to say cuts off what was being said.
    const recordings = new Map();
    let latest = null; // what was asked for most recently
    let playing = null; // the recording playing now

    function loadRecording(text, audio) {
        if (!recordings.has(text)) {
            recordings.set(text, fetch(`resources/audio/switching-yard/${clipName(text)}.m4a`)
                .then(response => response.ok ? response.arrayBuffer() : Promise.reject(new Error(response.status)))
                .then(data => new Promise((ok, fail) => audio.decodeAudioData(data, ok, fail)))
                .catch(error => {
                    recordings.delete(text);
                    throw error;
                }));
        }
        return recordings.get(text);
    }

    // Says lines one after another (an order card is a clip per car)
    function speakAll(lines, gap = 120) {
        if (state.muted || !lines.length) {
            return;
        }
        const audio = sound.wake();
        if (!audio) {
            speakWithDevice(lines.join(' '));
            return;
        }
        const asked = {};
        latest = asked;
        Promise.all(lines.map(text => loadRecording(text, audio).catch(() => null))).then(clips => {
            if (latest !== asked) {
                return;
            }
            if (clips.some(clip => !clip)) {
                speakWithDevice(lines.join(' '));
                return;
            }
            let i = 0;
            const next = () => {
                if (latest !== asked || i >= clips.length) {
                    return;
                }
                if (playing) {
                    try {
                        playing.stop();
                    } catch (e) { }
                }
                const source = audio.createBufferSource();
                source.buffer = clips[i++];
                source.connect(audio.destination);
                source.onended = () => {
                    if (playing === source) {
                        playing = null;
                        setTimeout(next, gap);
                    }
                };
                playing = source;
                source.start();
            };
            next();
        });
    }

    const speak = text => speakAll([text]);

    // ---------- Words ----------

    function withName(text) {
        return text.replace('{, name}', state.name ? ', ' + state.name : '');
    }

    function escapeHtml(text) {
        return String(text).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
    }

    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
    const trackName = t => E.TRACKS[t].name;
    const cap = word => word[0].toUpperCase() + word.slice(1);

    // What a car says when the order card is read, and what's printed on its roof
    function labelLine(order, label) {
        return order.kind === 'word' ? LINES.letters[label] : order.kind === 'color' ? LINES.colors[label] : LINES.numbers[Number(label)];
    }

    const roofText = (order, label) => order.kind === 'color' ? '' : order.kind === 'word' ? label.toUpperCase() : label;
    const wordLine = word => cap(word) + '!';

    function orderLines(order) {
        return [LINES.make].concat(order.labels.map(label => labelLine(order, label)), order.word ? [wordLine(order.word)] : []);
    }

    // ---------- Pictures drawn in code ----------

    function shade(hex, amount) {
        const n = parseInt(hex.slice(1), 16);
        const mix = c => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount);
        return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(mix).map(c => c.toString(16).padStart(2, '0')).join('');
    }

    const bodyColor = car => COLORS[car.body] || car.body;

    // A car seen from above, pointing right, 90 long and 58 wide, centered on 0,0
    function carArt(car, order) {
        const body = bodyColor(car);
        const dark = shade(body, -0.3);
        const light = shade(body, 0.25);
        const text = roofText(order, car.label);
        const couplers = `<rect x="-50" y="-5" width="7" height="10" rx="2" fill="${INK}"/><rect x="43" y="-5" width="7" height="10" rx="2" fill="${INK}"/>`;
        const plate = text ? `<circle r="22" fill="#fffaf0" stroke="${INK}" stroke-width="3"/>
            <text y="${text.length > 1 ? 9 : 11}" text-anchor="middle" class="sy-roof-text" font-size="${text.length > 1 ? 25 : 31}">${escapeHtml(text)}</text>` : '';
        if (car.look === 'tank') {
            return `${couplers}<rect x="-45" y="-27" width="90" height="54" rx="27" fill="${body}" stroke="${INK}" stroke-width="3"/>
                <rect x="-36" y="-19" width="72" height="9" rx="4.5" fill="${light}" opacity=".7"/>
                ${text ? '' : `<circle r="12" fill="${dark}" stroke="${INK}" stroke-width="2.5"/>`}${plate}`;
        }
        if (car.look === 'hopper') {
            const bays = [-27, 0, 27].map(x => `<rect x="${x - 11}" y="-19" width="22" height="38" rx="3" fill="#4b4036"/>
                <path d="M${x - 8} -13q8 -7 16 0" stroke="#6d5f52" stroke-width="3" fill="none"/>`).join('');
            return `${couplers}<rect x="-45" y="-29" width="90" height="58" rx="4" fill="${body}" stroke="${INK}" stroke-width="3"/>
                ${bays}${plate}`;
        }
        return `${couplers}<rect x="-45" y="-29" width="90" height="58" rx="5" fill="${body}" stroke="${INK}" stroke-width="3"/>
            <rect x="-40" y="-24" width="80" height="48" rx="3" fill="${light}" opacity=".35"/>
            <rect x="-40" y="-4" width="80" height="8" fill="${dark}" opacity=".55"/>${plate}`;
    }

    // The little tank engine from above, facing right: cab at the back, boiler in front
    function engineArt() {
        return `<rect x="-50" y="-5" width="7" height="10" rx="2" fill="${INK}"/>
            <rect x="-46" y="-28" width="92" height="56" rx="8" fill="#2c3140" stroke="${INK}" stroke-width="3"/>
            <rect x="-44" y="-25" width="35" height="50" rx="5" fill="#c8372d" stroke="${INK}" stroke-width="2.5"/>
            <rect x="-39" y="-19" width="25" height="38" rx="3" fill="#e2564c"/>
            <rect x="-8" y="-24" width="44" height="10" rx="3" fill="#3d7a4f" stroke="${INK}" stroke-width="2"/>
            <rect x="-8" y="14" width="44" height="10" rx="3" fill="#3d7a4f" stroke="${INK}" stroke-width="2"/>
            <rect x="-10" y="-15" width="52" height="30" rx="15" fill="#20252f" stroke="${INK}" stroke-width="2"/>
            <rect x="4" y="-15" width="4" height="30" fill="#e3b341"/><rect x="24" y="-15" width="4" height="30" fill="#e3b341"/>
            <circle cx="14" cy="0" r="8" fill="#e3b341" stroke="${INK}" stroke-width="2"/>
            <circle cx="34" cy="0" r="9.5" fill="#111319" stroke="#4a5266" stroke-width="3"/>
            <rect x="44" y="-26" width="6" height="52" rx="2" fill="#c8372d" stroke="${INK}" stroke-width="2"/>
            <circle cx="47" cy="-14" r="4" fill="#fff3b0" stroke="${INK}" stroke-width="1.5"/>
            <circle cx="47" cy="14" r="4" fill="#fff3b0" stroke="${INK}" stroke-width="1.5"/>`;
    }

    // An open chain: two links pulled apart (a shape, not a letter, since cars carry letters)
    const HOOK_ICON = '<g stroke="#fff" stroke-width="4" fill="none"><rect x="-16" y="-6" width="14" height="12" rx="6" transform="rotate(-24 -9 0)"/>' +
        '<rect x="2" y="-6" width="14" height="12" rx="6" transform="rotate(-24 9 0)"/></g>';

    // The buildings at the end of each track (seen from the front, like a toy layout)
    function buildingArt(t, x, y) {
        const sign = (text, sx, sy) => `<g class="sy-sign"><rect x="${sx - 52}" y="${sy}" width="104" height="24" rx="5" fill="#fff4dc" stroke="${INK}" stroke-width="2"/>
            <text x="${sx}" y="${sy + 17}" text-anchor="middle">${text}</text></g>`;
        if (t === 0) {
            return `<g transform="translate(${x} ${y})">
                <rect x="6" y="-62" width="118" height="78" rx="4" fill="#f6e3c0" stroke="${INK}" stroke-width="3"/>
                <path d="M-4 -58L65 -104L134 -58z" fill="#b8322a" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
                <circle cx="65" cy="-74" r="13" fill="#fff" stroke="${INK}" stroke-width="2.5"/>
                <path d="M65 -82v8h6" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
                <rect x="52" y="-26" width="26" height="42" rx="3" fill="#7a4a2a" stroke="${INK}" stroke-width="2"/>
                <rect x="18" y="-44" width="24" height="22" rx="2" fill="#a9e2ff" stroke="${INK}" stroke-width="2"/>
                <rect x="88" y="-44" width="24" height="22" rx="2" fill="#a9e2ff" stroke="${INK}" stroke-width="2"/>
                ${sign('Station', 65, 22)}</g>`;
        }
        if (t === 1) {
            return `<g transform="translate(${x} ${y}) scale(.8)">
                <path d="M14 -40L64 -74L114 -40V20H14z" fill="#c4382e" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
                <path d="M14 -40L64 -74L114 -40" stroke="#fff" stroke-width="4" fill="none"/>
                <rect x="40" y="-22" width="48" height="42" fill="#9e2a22" stroke="#fff" stroke-width="3.5"/>
                <path d="M40 -22L88 20M88 -22L40 20" stroke="#fff" stroke-width="3"/>
                <rect x="56" y="-52" width="16" height="14" fill="#fff4dc" stroke="${INK}" stroke-width="2"/>
                ${sign('Barn', 64, 28)}</g>`;
        }
        if (t === 2) {
            return `<g transform="translate(${x} ${y}) scale(.8)">
                <path d="M38 20L46 -18M90 20L82 -18M38 20L82 -18M90 20L46 -18" stroke="#6b4b31" stroke-width="5" stroke-linecap="round"/>
                <rect x="34" y="-64" width="60" height="48" rx="8" fill="#8a5a35" stroke="${INK}" stroke-width="3"/>
                <path d="M34 -52h60M34 -40h60M34 -28h60" stroke="#6b4223" stroke-width="2.5"/>
                <path d="M28 -64Q64 -92 100 -64z" fill="#5d6a78" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
                <path d="M34 -30h-18v14" stroke="#5d6a78" stroke-width="6" fill="none" stroke-linecap="round"/>
                ${sign('Water tower', 64, 28)}</g>`;
        }
        return `<g transform="translate(${x} ${y}) scale(.8)">
            <rect x="16" y="-44" width="96" height="64" fill="#59606e" stroke="${INK}" stroke-width="3"/>
            <path d="M8 -42L64 -66L120 -42z" fill="#3c4250" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M30 20q14 -30 30 -26q14 -16 30 0q14 2 16 26z" fill="#1d1f26" stroke="${INK}" stroke-width="2.5"/>
            <circle cx="52" cy="2" r="4" fill="#3a3d47"/><circle cx="74" cy="-6" r="4" fill="#3a3d47"/>
            ${sign('Coal shed', 64, 28)}</g>`;
    }

    function treeArt(x, y, r) {
        return `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#2f8a4a" stroke="#1e6335" stroke-width="3"/>
            <circle cx="${-r * 0.3}" cy="${-r * 0.3}" r="${r * 0.5}" fill="#45a862"/></g>`;
    }

    // ---------- The page ----------

    const ARROW = dir => `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="${dir < 0 ? 'M27 7L11 20l16 13' : 'M13 7l16 13-16 13'}"/></svg>`;

    const root = document.getElementById('switching-yard');
    root.innerHTML = `
        <header class="sy-bar">
            <h1 class="sy-title">Switching Yard</h1>
            <span class="sy-level"></span>
            <div class="sy-buttons">
                <button type="button" class="sy-button sy-hint" data-action="hint">Hint</button>
                <button type="button" class="sy-button sy-sound" data-action="sound"></button>
            </div>
        </header>
        <main class="sy-main">
            <section class="sy-top">
                <button type="button" class="sy-order" data-action="order" aria-label="The order card. Tap to hear it.">
                    <span class="sy-order-title">Make this train</span>
                    <span class="sy-order-cars"></span>
                </button>
                <div class="sy-tools">
                    <span class="sy-trips" aria-live="polite"></span>
                    <button type="button" class="sy-button" data-action="undo">Undo</button>
                    <button type="button" class="sy-button sy-restart" data-action="restart">Start over</button>
                </div>
            </section>
            <section class="sy-yard-wrap">
                <p class="sy-turn">Turn your phone sideways for a bigger yard.</p>
                <svg class="sy-yard" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" aria-label="The yard"></svg>
            </section>
            <section class="sy-drive">
                <button type="button" class="sy-go" data-dir="-1" aria-label="Drive left">${ARROW(-1)}</button>
                <p class="sy-message" aria-live="polite"></p>
                <button type="button" class="sy-go" data-dir="1" aria-label="Drive right">${ARROW(1)}</button>
            </section>
        </main>
        <div class="sy-overlay" hidden>
            <div class="sy-panel" role="dialog" aria-modal="true" aria-labelledby="sy-panel-title"></div>
        </div>
    `;

    const el = {
        title: root.querySelector('.sy-title'),
        level: root.querySelector('.sy-level'),
        hint: root.querySelector('.sy-hint'),
        sound: root.querySelector('.sy-sound'),
        order: root.querySelector('.sy-order'),
        orderCars: root.querySelector('.sy-order-cars'),
        trips: root.querySelector('.sy-trips'),
        undo: root.querySelector('[data-action="undo"]'),
        restart: root.querySelector('.sy-restart'),
        svg: root.querySelector('.sy-yard'),
        left: root.querySelector('.sy-go[data-dir="-1"]'),
        right: root.querySelector('.sy-go[data-dir="1"]'),
        message: root.querySelector('.sy-message'),
        overlay: root.querySelector('.sy-overlay'),
        panel: root.querySelector('.sy-panel'),
    };
    const carNodes = [];
    let layers = {};

    function say(text) {
        el.message.textContent = text;
    }

    function updateBar() {
        el.level.textContent = 'Level ' + state.level;
        el.sound.textContent = state.muted ? '🔇' : '🔊';
        el.sound.setAttribute('aria-label', state.muted ? 'Sound off' : 'Sound on');
    }

    const showGhosts = () => state.ghosts === 'on' || (state.ghosts === 'auto' && state.board.level < GHOSTS_UNTIL);

    // ---------- Where things go in the picture ----------

    // An S-bend from the long track to a track, measured along its length so cars keep their
    // spacing as they go round it
    function makeCurve(x0, y0, x1, y1) {
        const mid = (x0 + x1) / 2;
        const point = u => {
            const v = 1 - u;
            return [v * v * v * x0 + 3 * v * v * u * mid + 3 * v * u * u * mid + u * u * u * x1,
                v * v * v * y0 + 3 * v * v * u * y0 + 3 * v * u * u * y1 + u * u * u * y1];
        };
        const samples = [point(0)];
        const lengths = [0];
        for (let i = 1; i <= 48; i++) {
            samples.push(point(i / 48));
            const [ax, ay] = samples[i - 1];
            const [bx, by] = samples[i];
            lengths.push(lengths[i - 1] + Math.hypot(bx - ax, by - ay));
        }
        const total = lengths[48];
        return {
            d: `M${x0} ${y0}C${mid} ${y0} ${mid} ${y1} ${x1} ${y1}`,
            at(fraction) {
                const want = Math.max(0, Math.min(1, fraction)) * total;
                let i = 1;
                while (i < 48 && lengths[i] < want) {
                    i++;
                }
                const k = (want - lengths[i - 1]) / Math.max(1e-6, lengths[i] - lengths[i - 1]);
                const [ax, ay] = samples[i - 1];
                const [bx, by] = samples[i];
                return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, a: Math.atan2(by - ay, bx - ax) * 180 / Math.PI };
            },
        };
    }

    // The middle of a car standing at slot s (it can be part way between two) on the way to
    // track t
    function posOn(t, s) {
        const g = state.geo;
        const d = (s + 0.5) * SLOT;
        if (d <= g.long * SLOT) {
            return { x: X0 + d, y: g.longY, a: 0 };
        }
        if (d >= (g.long + E.THROAT) * SLOT) {
            return { x: X0 + d, y: g.rowY(t), a: 0 };
        }
        return g.curves[t].at((d - g.long * SLOT) / (E.THROAT * SLOT));
    }

    // Where the coupling is between the engine (or a car) and the next car
    const couplerOn = (t, slot) => posOn(t, slot - 0.5);

    // ---------- Drawing the yard ----------

    function railLayers(d, cls = '') {
        return `<g class="sy-rail ${cls}"><path class="sy-bed" d="${d}"/><path class="sy-ties" d="${d}"/>
            <path class="sy-steel" d="${d}"/><path class="sy-gap" d="${d}"/><path class="sy-ties sy-ties--inner" d="${d}"/></g>`;
    }

    function buildYard() {
        const b = state.board;
        const caps = b.yard.caps;
        const n = caps.length;
        const long = E.longTrack(b);
        const rowY = t => TOP + t * ROW;
        const longY = TOP + (n - 1) * ROW / 2;
        const startX = X0 + (long + E.THROAT) * SLOT;
        const endX = t => X0 + (long + E.THROAT + caps[t]) * SLOT;
        const width = Math.max(...caps.map((_, t) => endX(t))) + RIGHT;
        const height = rowY(n - 1) + BOTTOM;
        const curves = caps.map((_, t) => makeCurve(X0 + long * SLOT, longY, startX, rowY(t)));
        state.geo = { long, n, rowY, longY, startX, endX, curves, width, height };

        // A few trees above and below the long track, the same ones every time for this level
        const rand = E.seeded(E.hash('trees', b.level, state.salt));
        let trees = '';
        for (let i = 0; i < 6; i++) {
            const x = 34 + rand() * Math.max(20, X0 + long * SLOT - 80);
            const above = [40, longY - 72];
            const below = [longY + 72, height - 36];
            const [lo, hi] = i % 2 ? above : below;
            if (hi > lo) {
                trees += treeArt(x.toFixed(0), (lo + rand() * (hi - lo)).toFixed(0), (16 + rand() * 12).toFixed(0));
            }
        }

        let rails = railLayers(`M${X0 - 34} ${longY}H${X0 + long * SLOT}`);
        let ends = `<rect class="sy-bumper" x="${X0 - 40}" y="${longY - 32}" width="18" height="64" rx="4"/>`;
        let lamps = '';
        let picks = '';
        let buildings = '';
        caps.forEach((cap, t) => {
            rails += railLayers(curves[t].d, `sy-throat" data-track="${t}`);
            rails += railLayers(`M${startX} ${rowY(t)}H${endX(t) + 16}`);
            ends += `<rect class="sy-bumper" x="${endX(t) + 6}" y="${rowY(t) - 32}" width="18" height="64" rx="4"/>`;
            buildings += buildingArt(t, endX(t) + 32, rowY(t));
            lamps += `<g class="sy-lamp" data-track="${t}" transform="translate(${startX + 34} ${rowY(t) - 46})">
                <rect x="-3" y="0" width="6" height="22" fill="${INK}"/><circle class="sy-lamp-light" r="13" stroke="${INK}" stroke-width="3"/></g>`;
            picks += `<rect class="sy-pick" data-track="${t}" role="button" tabindex="0" aria-label="The ${trackName(t)} track"
                x="${startX - 10}" y="${rowY(t) - ROW / 2 + 6}" width="${endX(t) - startX + 170}" height="${ROW - 12}" rx="14"/>`;
        });
        // The platform along the station track
        const platform = `<rect class="sy-platform" x="${startX + 70}" y="${rowY(0) - 76}" width="${endX(0) - startX - 70}" height="36" rx="4"/>
            <rect class="sy-platform-edge" x="${startX + 70}" y="${rowY(0) - 44}" width="${endX(0) - startX - 70}" height="5"/>`;

        el.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        el.svg.innerHTML = `
            <rect class="sy-grass" width="${width}" height="${height}" rx="24"/>
            <g class="sy-trees">${trees}</g>
            <g class="sy-buildings">${platform}${buildings}</g>
            <g class="sy-rails">${rails}${ends}</g>
            <g class="sy-picks">${picks}</g>
            <g class="sy-lamps">${lamps}</g>
            <g class="sy-ghosts"></g>
            <g class="sy-cars"></g>
            <g class="sy-steam"></g>
            <g class="sy-hooks"></g>`;
        layers = {
            ghosts: el.svg.querySelector('.sy-ghosts'),
            cars: el.svg.querySelector('.sy-cars'),
            steam: el.svg.querySelector('.sy-steam'),
            hooks: el.svg.querySelector('.sy-hooks'),
        };
        carNodes.length = 0;
        b.cars.forEach(car => {
            const node = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            node.setAttribute('class', 'sy-car');
            node.innerHTML = `<g class="sy-body">${carArt(car, b.order)}<rect class="sy-mark" x="-54" y="-38" width="108" height="76" rx="12"/></g>`;
            layers.cars.append(node);
            carNodes[car.id] = node;
        });
        const engine = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        engine.setAttribute('class', 'sy-engine');
        engine.innerHTML = `<g class="sy-body">${engineArt()}</g>`;
        layers.cars.append(engine);
        el.engine = engine;
        drawGhosts();
    }

    // Faint outlines where the order card's cars end up on the station track
    function drawGhosts() {
        const b = state.board;
        if (!showGhosts()) {
            layers.ghosts.innerHTML = '';
            return;
        }
        const n = b.order.labels.length;
        const bumper = E.bumperSlot(b, E.STATION);
        layers.ghosts.innerHTML = b.order.labels.map((label, i) => {
            const at = posOn(E.STATION, bumper - (n - 1 - i));
            const text = roofText(b.order, label);
            const fill = b.order.kind === 'color' ? COLORS[label] : 'none';
            return `<g transform="translate(${at.x} ${at.y})"><rect class="sy-ghost" x="-45" y="-29" width="90" height="58" rx="6" style="fill:${fill}"/>
                ${text ? `<text class="sy-ghost-text" y="11" text-anchor="middle">${escapeHtml(text)}</text>` : ''}</g>`;
        }).join('');
    }

    function placeNode(node, at) {
        node.setAttribute('transform', `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)}) rotate(${at.a.toFixed(2)})`);
    }

    // Puts every car where it is (the engine can be part way along: p)
    function placeAll(p = state.yard.p) {
        const b = state.board;
        const y = state.yard;
        placeNode(el.engine, posOn(y.sw, p));
        y.train.forEach((id, k) => placeNode(carNodes[id], posOn(y.sw, p + 1 + k)));
        y.parked.forEach((ids, t) => {
            const bumper = E.bumperSlot(b, t);
            ids.forEach((id, i) => placeNode(carNodes[id], posOn(t, bumper - (ids.length - 1 - i))));
        });
    }

    // The switches, the lamps, the hooks and the buttons, after anything happens
    function update() {
        const b = state.board;
        const y = state.yard;
        el.svg.querySelectorAll('.sy-throat').forEach(node => node.classList.toggle('sy-throat--on', Number(node.dataset.track) === y.sw));
        el.svg.querySelectorAll('.sy-lamp').forEach(node => node.classList.toggle('sy-lamp--on', Number(node.dataset.track) === y.sw));
        const hooks = state.done || state.busy ? [] : E.hooks(b, y);
        layers.hooks.innerHTML = hooks.map(keep => {
            const at = couplerOn(y.sw, y.p + 1 + keep);
            return `<g class="sy-hook" data-keep="${keep}" role="button" tabindex="0" aria-label="Uncouple ${plural(y.train.length - keep, 'car')}"
                transform="translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})"><circle class="sy-hook-hit" r="46"/><circle class="sy-hook-ring" r="27"/><circle class="sy-hook-bg" r="21"/>${HOOK_ICON}</g>`;
        }).join('');
        el.trips.textContent = plural(state.trips, 'trip');
        el.undo.disabled = !state.undo.length || state.done;
        el.restart.disabled = state.done;
        glow();
    }

    function renderOrder() {
        const order = state.board.order;
        el.orderCars.innerHTML = order.labels.map(label => {
            const color = order.kind === 'color' ? COLORS[label] : '#fffaf0';
            const text = roofText(order, label);
            return `<span class="sy-mini${order.kind === 'color' ? ' sy-mini--color' : ''}" style="--body:${color}">${escapeHtml(text)}</span>`;
        }).join('') + '<span class="sy-mini-bumper" aria-hidden="true"></span>';
        const spoken = order.labels.map(label => labelLine(order, label)).join(', ') + (order.word ? `: ${order.word}` : '');
        el.order.setAttribute('aria-label', `The order card: ${spoken}. Tap to hear it.`);
    }

    function puff() {
        if (reduceMotion) {
            return;
        }
        const y = state.yard;
        const at = posOn(y.sw, y.p);
        const rad = at.a * Math.PI / 180;
        const x = at.x + Math.cos(rad) * 34;
        const yy = at.y + Math.sin(rad) * 34;
        const node = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        node.setAttribute('class', 'sy-puff');
        node.setAttribute('cx', x.toFixed(1));
        node.setAttribute('cy', yy.toFixed(1));
        node.setAttribute('r', '12');
        layers.steam.append(node);
        setTimeout(() => node.remove(), 1300);
    }

    // A quick jiggle, for coupling up and uncoupling
    function shake(ids, cls = 'sy-car--shake') {
        ids.forEach(id => {
            const node = id === 'engine' ? el.engine : carNodes[id];
            node.classList.remove(cls);
            void node.getBoundingClientRect();
            node.classList.add(cls);
            setTimeout(() => node.classList.remove(cls), 700);
        });
    }

    // ---------- Driving ----------

    const modelKey = () => E.modelOf(state.board, state.yard).join('/');
    const wait = ms => new Promise(done => setTimeout(done, ms));

    function animateTo(from, to) {
        return new Promise(done => {
            let finished = false;
            const end = () => {
                if (!finished) {
                    finished = true;
                    placeAll(to);
                    done();
                }
            };
            const t0 = performance.now();
            const frame = now => {
                if (finished) {
                    return;
                }
                const k = Math.min(1, (now - t0) / STEP_MS);
                placeAll(from + (to - from) * k);
                if (k < 1) {
                    requestAnimationFrame(frame);
                } else {
                    end();
                }
            };
            requestAnimationFrame(frame);
            setTimeout(end, STEP_MS + 400); // frames can pause in a background tab
        });
    }

    function pushUndo() {
        state.undo.push({
            yard: E.copyYard(state.yard), trips: state.trips, lastKey: state.lastKey, lastDist: state.lastDist, stuck: state.stuck,
        });
        if (state.undo.length > 200) {
            state.undo.shift();
        }
    }

    // One car length (dir 1 is right). Moves the picture first, then the cars couple up.
    async function stepOnce(dir) {
        const b = state.board;
        const next = E.copyYard(state.yard);
        const result = dir > 0 ? E.driveRight(b, next) : E.driveLeft(b, next);
        if (result.moved) {
            sound.chuff();
            puff();
            await animateTo(state.yard.p, next.p);
        }
        const before = state.yard.train.length;
        state.yard = next;
        placeAll();
        if (result.coupled) {
            sound.clunk();
            shake(next.train.slice(before).concat('engine'));
        }
        return result;
    }

    // One press of a drive button: keeps going while it's held, and stops by itself at a
    // bumper, when it couples up, and back on the long track
    async function drive(dir) {
        if (state.driving || state.busy || state.done || !el.overlay.hidden) {
            return;
        }
        sound.wake();
        const b = state.board;
        state.driving = { dir, held: true };
        (dir > 0 ? el.right : el.left).classList.add('sy-go--down');
        const before = modelKey() + state.yard.p;
        pushUndo();
        const wasClear = E.clear(b, state.yard);
        let result;
        let moved = 0;
        for (; ;) {
            result = await stepOnce(dir);
            moved += result.moved ? 1 : 0;
            if (dir > 0 && (result.coupled || result.bumper || !result.moved)) {
                break;
            }
            if (dir < 0 && (!result.moved || (result.clear && !wasClear))) {
                break;
            }
            if (!state.driving.held) {
                break;
            }
        }
        state.driving = null;
        el.left.classList.remove('sy-go--down');
        el.right.classList.remove('sy-go--down');
        if (modelKey() + state.yard.p === before) {
            state.undo.pop(); // nothing changed
        }
        if (dir > 0) {
            arrivedRight(result, moved);
        } else {
            arrivedLeft(result);
        }
        update();
    }

    function stopDriving() {
        if (state.driving) {
            state.driving.held = false;
        }
    }

    function arrivedRight(result, moved) {
        const b = state.board;
        const y = state.yard;
        if (!E.atBumper(b, y)) {
            say('Keep holding ▶ to drive in.');
            return;
        }
        if (!moved && !result.coupled) {
            sound.bump();
        }
        const capHere = b.yard.caps[y.sw];
        if (y.train.length > capHere) {
            speak(LINES.full);
            say(`This track holds only ${NUMBER_WORDS[capHere]}. Tap a hook to leave ${capHere === 1 ? 'a car' : 'some'} here, or hold ◀ to back out.`);
        } else if (result.coupled) {
            say(`Coupled! Tap a hook to leave cars on the ${trackName(y.sw)} track, or hold ◀ to take them.`);
        } else if (y.train.length) {
            say(`Tap a hook to leave cars on the ${trackName(y.sw)} track.`);
        } else {
            say('Nothing here! Hold ◀ to drive back.');
        }
        saveProgress();
    }

    function arrivedLeft(result) {
        const b = state.board;
        const y = state.yard;
        if (E.clear(b, y)) {
            parked();
            if (!state.guide) {
                say('Back on the long track. Tap a track to set the switches.');
            }
            return;
        }
        if (!result.moved) {
            speak(LINES.pull[b.yard.pull]);
            say(`Too many cars! The engine can only pull ${NUMBER_WORDS[b.yard.pull]}. Drive back in and leave some.`);
            sound.nope();
        }
    }

    // The engine is back on the long track: count the trip if anything changed
    function parked() {
        const b = state.board;
        const key = modelKey();
        if (key === state.lastKey) {
            return;
        }
        state.trips++;
        state.lastKey = key;
        const way = E.solve(b.yard, E.modelOf(b, state.yard), b.goal);
        const dist = way ? way.length : 99;
        state.stuck = dist >= state.lastDist ? state.stuck + 1 : 0;
        state.lastDist = dist;
        if (state.stuck >= 2) {
            el.hint.classList.add('sy-hint--glow');
        }
        saveProgress();
    }

    function pickTrack(t) {
        const b = state.board;
        const y = state.yard;
        if (state.driving || state.busy || state.done || !el.overlay.hidden || t >= b.yard.caps.length) {
            return;
        }
        sound.wake();
        if (y.sw === t && E.clear(b, y)) {
            sound.click();
            say(`The switches already point to the ${trackName(t)} track. Hold ▶ to drive in!`);
            return;
        }
        if (!E.clear(b, y)) {
            sound.nope();
            speak(LINES.back);
            say('Drive back to the long track first, then the switches can move.');
            flash(el.left);
            return;
        }
        pushUndo();
        E.setSwitch(b, y, t);
        sound.points();
        placeAll();
        say(`Switches set for the ${trackName(t)} track. Hold ▶ to drive in!`);
        update();
    }

    function uncoupleAt(keep, { auto = false } = {}) {
        const b = state.board;
        const y = state.yard;
        if (state.done || (!auto && (state.driving || state.busy))) {
            return;
        }
        if (!auto) {
            pushUndo();
        }
        const left = y.train.slice(keep);
        if (!E.uncouple(b, y, keep)) {
            if (!auto) {
                state.undo.pop();
            }
            return;
        }
        sound.unhook();
        shake(left);
        if (E.won(b, y)) {
            won();
            return;
        }
        say(`Uncoupled ${plural(left.length, 'car')}. Hold ◀ to drive back.`);
        saveProgress();
        update();
    }

    function flash(node) {
        node.classList.remove('sy-flash');
        void node.offsetWidth;
        node.classList.add('sy-flash');
        setTimeout(() => node.classList.remove('sy-flash'), 1300);
    }

    // ---------- Made it! ----------

    function confetti() {
        if (reduceMotion) {
            return;
        }
        const colors = Object.values(COLORS).concat(['#f2b632', '#fff']);
        const layer = document.createElement('div');
        layer.className = 'sy-confetti';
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

    function won() {
        const b = state.board;
        state.done = true;
        state.trips++;
        state.guide = null;
        markCars([]);
        const fewest = state.trips <= b.best;
        state.solved++;
        if (fewest) {
            state.shortest++;
        }
        const finished = state.level;
        state.level++;
        saveProgress();
        if (window.wave) window.wave('level', { game: 'switching-yard', n: finished }); // counted on /stats
        update();
        sound.whistle();
        say(withName('You made the train{, name}!'));
        // Each car hops as the card is read out
        const ids = state.yard.parked[E.STATION];
        const gap = reduceMotion ? 150 : 520;
        speakAll(orderLines(b.order).slice(1), 140);
        ids.forEach((id, i) => setTimeout(() => shake([id], 'sy-car--hop'), 250 + i * gap));
        const cheer = LINES.cheers[Math.floor(Math.random() * LINES.cheers.length)];
        setTimeout(() => {
            sound.win();
            confetti();
            el.engine.classList.add('sy-engine--win');
            speak(cheer);
            if (fewest) {
                setTimeout(() => speak(LINES.fewest), 2000);
            }
        }, 400 + ids.length * gap + (b.order.word ? 700 : 0));
        setTimeout(() => {
            showPanel(`
                <h2 id="sy-panel-title" class="sy-panel-title">Level ${finished} done!</h2>
                <div class="sy-win-train" aria-hidden="true">${miniTrain(b)}</div>
                <p class="sy-big">${escapeHtml(withName(cheer.replace(/!$/, '{, name}!')))}</p>
                <p class="sy-note">You made the train in ${plural(state.trips, 'trip')}.
                    ${fewest ? 'That\'s the fewest! ⭐' : `It can be done in ${b.best}. Can you find the quicker way next time?`}</p>
                <button type="button" class="sy-button sy-go-on" data-action="next">Next level</button>
            `, 'win');
        }, (reduceMotion ? 900 : 2600) + ids.length * gap);
    }

    // The engine pulling the finished train, for the win panel
    function miniTrain(b) {
        const cars = state.yard.parked[E.STATION].map(id => b.cars[id]);
        const width = (cars.length + 1) * 100;
        return `<svg viewBox="-50 -40 ${width} 80">${cars.slice().reverse().map((car, i) =>
            `<g transform="translate(${(i + 1) * 100} 0)">${carArt(car, b.order)}</g>`).join('')}
            <g transform="rotate(180)">${engineArt()}</g></svg>`;
    }

    // ---------- Hints ----------
    //
    // A hint works out the next trip on a quickest way. The first press outlines the cars to
    // move and says where ("Take two cars from the barn track"). The second makes the next
    // thing to tap glow, and keeps it glowing as he goes. The third drives the trip for him.

    function plannedKeys(trip) {
        const from = E.modelOf(state.board, state.yard);
        const both = from[0] + from[1 + trip.track];
        const coupled = from.slice();
        coupled[0] = both;
        coupled[1 + trip.track] = '';
        const expect = from.slice();
        expect[0] = both.slice(0, trip.keep);
        expect[1 + trip.track] = both.slice(trip.keep);
        return { from: from.join('/'), coupled: coupled.join('/'), expect: expect.join('/') };
    }

    // How far along the hinted trip he is: 'track', 'right', 'hook', 'left' or 'done', or
    // null if he's gone another way
    function guideStep() {
        const g = state.guide;
        if (!g) {
            return null;
        }
        const b = state.board;
        const y = state.yard;
        const key = modelKey();
        const clear = E.clear(b, y);
        if (key === g.expect) {
            return clear ? 'done' : 'left';
        }
        if (y.sw === g.track && key === g.coupled && E.atBumper(b, y)) {
            return 'hook';
        }
        if (key === g.from || key === g.coupled) {
            return y.sw !== g.track ? (clear ? 'track' : null) : 'right';
        }
        return null;
    }

    function markCars(ids) {
        carNodes.forEach((node, id) => node.classList.toggle('sy-car--hint', ids.includes(id)));
    }

    // Makes the next control glow while a hint is walking him through a trip
    function glow() {
        root.querySelectorAll('.sy-glow').forEach(node => node.classList.remove('sy-glow'));
        if (!state.guide) {
            return;
        }
        const step = guideStep();
        if (step === 'done' || step === null) {
            state.guide = null;
            markCars([]);
            return;
        }
        if (state.guide.level < 2 || state.driving || state.busy) {
            return;
        }
        const g = state.guide;
        const nodes = {
            track: () => el.svg.querySelectorAll(`.sy-lamp[data-track="${g.track}"], .sy-pick[data-track="${g.track}"]`),
            right: () => [el.right],
            left: () => [el.left],
            hook: () => el.svg.querySelectorAll(`.sy-hook[data-keep="${g.keep}"]`),
        }[step]();
        nodes.forEach(node => node.classList.add('sy-glow'));
    }

    const STEP_WORDS = {
        track: g => `Tap the ${trackName(g.track)} track.`,
        right: () => 'Hold ▶ to drive in.',
        hook: () => 'Tap the glowing hook.',
        left: () => 'Hold ◀ to drive back.',
    };

    function hint() {
        if (state.busy || state.driving || state.done || !el.overlay.hidden) {
            return;
        }
        const b = state.board;
        const y = state.yard;
        el.hint.classList.remove('sy-hint--glow');
        state.stuck = 0;
        const step = guideStep();
        if (step === 'done' || step === null) {
            state.guide = null;
            markCars([]);
        }
        if (!state.guide) {
            if (!E.clear(b, y)) {
                speak(LINES.back);
                say('Drive back to the long track first. Then ask again!');
                flash(el.left);
                return;
            }
            const trip = E.nextTrip(b, y);
            if (!trip) {
                return;
            }
            const has = y.train.length;
            state.guide = Object.assign({ track: trip.track, keep: trip.keep, level: 1 }, plannedKeys(trip));
            markCars(trip.keep > has ? y.parked[trip.track].slice(0, trip.keep - has) : y.train.slice(trip.keep));
            const line = trip.keep > has ? LINES.take[trip.track][trip.keep - has] : LINES.leave[trip.track][has - trip.keep];
            speak(line);
            say(`${line} (The dotted ${trip.keep - has === 1 || has - trip.keep === 1 ? 'car' : 'cars'}.) ${trip.left === 1 ? 'Then the train is made!' : ''}`);
            return;
        }
        if (state.guide.level === 1) {
            state.guide.level = 2;
            say(STEP_WORDS[guideStep()](state.guide));
            update();
            return;
        }
        driveTripForHim();
    }

    // The third hint: the game does the trip
    async function driveTripForHim() {
        const b = state.board;
        const g = state.guide;
        state.busy = true;
        pushUndo();
        update();
        say('Watch the engine!');
        let step = guideStep();
        if (step === 'track') {
            E.setSwitch(b, state.yard, g.track);
            sound.points();
            update();
            await wait(450);
            step = guideStep();
        }
        while (step === 'right') {
            const result = await stepOnce(1);
            if (!result.moved && !result.coupled) {
                break;
            }
            step = guideStep();
        }
        await wait(300);
        if (guideStep() === 'hook') {
            uncoupleAt(g.keep, { auto: true });
            if (state.done) {
                state.busy = false;
                return;
            }
            await wait(350);
        }
        while (!E.clear(b, state.yard)) {
            if (!(await stepOnce(-1)).moved) {
                break;
            }
        }
        state.busy = false;
        state.guide = null;
        markCars([]);
        parked();
        say('Your turn! Tap Hint again if you need it.');
        update();
    }

    // ---------- Panels ----------

    function showPanel(html, kind = '') {
        el.panel.innerHTML = html;
        el.panel.dataset.kind = kind;
        el.overlay.hidden = false;
        const go = el.panel.querySelector('.sy-go-on');
        if (go) {
            go.focus({ preventScroll: true });
        }
    }

    function hidePanel() {
        el.overlay.hidden = true;
        el.panel.dataset.kind = '';
    }

    const engineIcon = () => `<svg viewBox="-56 -36 112 72" aria-hidden="true">${engineArt()}</svg>`;

    function showWelcome() {
        showPanel(`
            <div class="sy-welcome-engine">${engineIcon()}</div>
            <h2 id="sy-panel-title" class="sy-panel-title">Switching Yard</h2>
            <p class="sy-big">Drive the little engine around the yard and put the cars in order to make the train on the card!</p>
            <label class="sy-name">
                <span>What's your name?</span>
                <input type="text" maxlength="16" autocomplete="off" value="${escapeHtml(state.name)}">
            </label>
            <button type="button" class="sy-button sy-go-on" data-action="start">All aboard!</button>
        `, 'welcome');
    }

    // ---------- New ideas, shown the first time they turn up ----------

    const demoCar = (label, kind = 'word') => carArt({ label, look: 'box', body: kind === 'color' ? label : '#2f7cf6' }, { kind });
    const demo = parts => `<svg viewBox="-56 -40 ${parts.length * 104} 80" class="sy-intro-svg">${parts.map((part, i) =>
        `<g transform="translate(${i * 104} 0)">${part}</g>`).join('')}</svg>`;

    const INTROS = {
        drive: {
            title: 'Drive the engine',
            art: () => demo([engineArt(), demoCar('1', 'number')]),
            text: () => 'Tap a track to point the switches at it. Hold ▶ to drive in: the engine couples up by itself when it bumps into a car. Hold ◀ to drive back.',
        },
        hooks: {
            title: 'Hooks',
            art: () => `<span class="sy-intro-hook"><svg viewBox="-30 -30 60 60"><circle r="24" fill="#b8322a"/>${HOOK_ICON}</svg></span>`,
            text: () => 'At the end of a track, tap a hook to leave cars there. Put cars on the station track so they match the order card!',
        },
        first: {
            title: 'The last car goes in first!',
            art: () => demo([demoCar('1', 'number'), demoCar('2', 'number')]),
            text: () => 'Cars roll all the way to the bumper. So the car at the END of the order card has to go onto the station track FIRST.',
        },
        pull: {
            title: 'The engine can only pull two',
            art: () => demo([engineArt(), demoCar('1', 'number'), demoCar('2', 'number')]),
            text: () => 'The long track only has room for the engine and two cars. Leave the others behind with a hook, and come back for them.',
        },
        word: {
            title: 'Spell a word!',
            art: () => demo(['c', 'a', 't'].map(ch => demoCar(ch))),
            text: () => 'These cars have letters on them. Put them in order on the station track to spell the word on the card.',
        },
        full: {
            title: 'Tracks fill up!',
            art: () => demo([demoCar('1', 'number'), demoCar('2', 'number')]),
            text: () => 'Some tracks only hold two cars. Count the spots before you push more cars in.',
        },
        countdown: {
            title: 'Count down!',
            art: () => demo(['3', '2', '1'].map(n => demoCar(n, 'number'))),
            text: () => 'This card counts down, so the biggest number comes first. 3, 2, 1, blast off!',
        },
        spare: {
            title: 'Spare cars!',
            art: () => demo([demoCar('1', 'number'), demoCar('7', 'number')]),
            text: () => 'Some cars aren\'t on the order card. Park them out of the way, anywhere but the station track.',
        },
        by2: {
            title: 'Count by twos!',
            art: () => demo(['2', '4', '6'].map(n => demoCar(n, 'number'))),
            text: () => '2, 4, 6, 8: skip a number each time.',
        },
        by10: {
            title: 'Count by tens!',
            art: () => demo(['10', '20', '30'].map(n => demoCar(n, 'number'))),
            text: () => '10, 20, 30, 40: add ten each time.',
        },
        by5: {
            title: 'Count by fives!',
            art: () => demo(['5', '10', '15'].map(n => demoCar(n, 'number'))),
            text: () => '5, 10, 15, 20: add five each time.',
        },
        inglenook: {
            title: 'The big yard!',
            art: () => demo([engineArt(), demoCar('1', 'number'), demoCar('2', 'number'), demoCar('3', 'number')]),
            text: () => 'Eight cars and a long station track. This is a real model railroad puzzle, called the Inglenook. Take your time!',
        },
    };

    function newIdeas(b) {
        const ideas = [];
        if (b.level === 1) {
            ideas.push('drive', 'hooks');
        }
        if (b.order.labels.length > 1) {
            ideas.push('first');
        }
        if (b.cars.length > b.yard.pull) {
            ideas.push('pull');
        }
        if (b.order.kind === 'word') {
            ideas.push('word');
        }
        if (b.level >= 11 && b.yard.caps.length >= 4) {
            ideas.push('full');
        }
        if (['countdown', 'by2', 'by5', 'by10'].includes(b.order.kind)) {
            ideas.push(b.order.kind);
        }
        if (b.cars.length > b.order.labels.length) {
            ideas.push('spare');
        }
        if (b.level >= 26) {
            ideas.push('inglenook');
        }
        return ideas.filter(idea => !state.seen.includes(idea));
    }

    function showIntro(kind) {
        state.seen.push(kind);
        saveProgress();
        const intro = INTROS[kind];
        showPanel(`
            <p class="sy-new">New!</p>
            <h2 id="sy-panel-title" class="sy-panel-title">${intro.title}</h2>
            <div class="sy-intro-art" aria-hidden="true">${intro.art()}</div>
            <p class="sy-big">${escapeHtml(intro.text())}</p>
            <button type="button" class="sy-button sy-go-on" data-action="close">Got it!</button>
        `, 'intro');
    }

    // ---------- Grown-ups: hold down the title for 2 seconds ----------

    function showGrownUps() {
        if (state.driving || state.busy) {
            return;
        }
        const ghosts = { auto: `Until level ${GHOSTS_UNTIL}`, on: 'Always', off: 'Never' }[state.ghosts];
        showPanel(`
            <h2 id="sy-panel-title" class="sy-panel-title">Grown-ups</h2>
            <p class="sy-note">A shunting puzzle, the model railroad kind. He sets the switches by tapping a track, drives in and out
                with ◀ and ▶ and uncouples with the hooks, to make the train on the order card on the station track. Cars stay in
                order, so the car at the end of the card has to go in first.</p>
            <p class="sy-note">Levels 1-2 have one car; 3-5 two; from 6 three, with words to spell; from 11 four tracks, some
                holding only two cars, and counting down; from 16 spare cars and counting by 2s, 5s and 10s; from 26 the
                Inglenook (eight cars, five on the card). Words start easy and get harder, and he sees every word in a list
                before any comes back. Hint outlines the cars to move, then makes the next thing to tap glow, then drives the trip.</p>
            <div class="sy-level-pick">
                <button type="button" class="sy-button" data-action="level" data-change="-5">−5</button>
                <button type="button" class="sy-button" data-action="level" data-change="-1">−1</button>
                <span class="sy-level-now">Level ${state.level}</span>
                <button type="button" class="sy-button" data-action="level" data-change="1">+1</button>
                <button type="button" class="sy-button" data-action="level" data-change="5">+5</button>
            </div>
            <p class="sy-note">Outlines on the station track: <button type="button" class="sy-button sy-ghosts-button" data-action="ghosts">${ghosts}</button></p>
            <p class="sy-note">Levels finished: ${state.solved}, in the fewest trips: ${state.shortest}.${KEYBOARD ? ' Keys: ← → drive, H hint, Backspace undo.' : ''}</p>
            <button type="button" class="sy-button sy-go-on" data-action="close-grown-ups">Done</button>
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

    // A saved yard in progress, if it still fits this level
    function resumeYard(b) {
        const r = state.resume;
        state.resume = null;
        if (!r || r.level !== b.level || !Array.isArray(r.train) || !Array.isArray(r.parked) || r.parked.length !== b.yard.caps.length) {
            return null;
        }
        const ids = r.train.concat(...r.parked);
        const all = b.cars.map(car => car.id);
        if (ids.length !== all.length || !all.every(id => ids.includes(id)) || !Number.isInteger(r.sw) || !Number.isInteger(r.p)) {
            return null;
        }
        const y = { sw: r.sw, p: r.p, train: r.train.slice(), parked: r.parked.map(list => list.slice()) };
        if (y.sw < 0 || y.sw >= b.yard.caps.length || y.p < 0 || y.parked.some((list, t) => list.length > b.yard.caps[t]) ||
            E.front(y) > E.bumperSlot(b, y.sw) - y.parked[y.sw].length) {
            return null;
        }
        state.trips = isCount(r.trips) ? r.trips : 0;
        return y;
    }

    function readCard() {
        speakAll(orderLines(state.board.order), 140);
    }

    function startLevel() {
        const b = E.makeLevel(state.level, state.salt);
        state.board = b;
        state.trips = 0;
        state.yard = resumeYard(b) || E.startYard(b);
        state.undo = [];
        state.done = false;
        state.guide = null;
        state.stuck = 0;
        state.lastKey = modelKey();
        const way = E.solve(b.yard, E.modelOf(b, state.yard), b.goal);
        state.lastDist = way ? way.length : 0;
        el.hint.classList.remove('sy-hint--glow');
        buildYard();
        renderOrder();
        updateBar();
        placeAll();
        update();
        say(b.level === 1 ? 'Tap the barn track to point the switches at it. Then hold ▶ to drive in!'
            : b.level === 2 ? 'Bring the car to the station track!'
                : `Make the train on the card. It can be done in ${plural(b.best, 'trip')}!`);
        saveProgress();
        state.introQueue = newIdeas(b);
        if (!state.started) {
            return;
        }
        if (state.introQueue.length) {
            showIntro(state.introQueue.shift());
        } else {
            setTimeout(readCard, 400);
        }
    }

    function restart() {
        if (state.driving || state.busy || state.done) {
            return;
        }
        if (!el.restart.classList.contains('sy-restart--sure')) {
            el.restart.classList.add('sy-restart--sure');
            el.restart.textContent = 'Sure?';
            setTimeout(() => {
                el.restart.classList.remove('sy-restart--sure');
                el.restart.textContent = 'Start over';
            }, 3000);
            return;
        }
        el.restart.classList.remove('sy-restart--sure');
        el.restart.textContent = 'Start over';
        pushUndo();
        state.yard = E.startYard(state.board);
        state.trips = 0;
        state.guide = null;
        state.stuck = 0;
        state.lastKey = modelKey();
        state.lastDist = state.board.best;
        markCars([]);
        placeAll();
        say('Back to the start!');
        saveProgress();
        update();
    }

    function undo() {
        if (state.driving || state.busy || state.done || !state.undo.length) {
            return;
        }
        const last = state.undo.pop();
        state.yard = last.yard;
        state.trips = last.trips;
        state.lastKey = last.lastKey;
        state.lastDist = last.lastDist;
        state.stuck = last.stuck;
        sound.click();
        placeAll();
        say('Undone.');
        saveProgress();
        update();
    }

    // ---------- Buttons ----------

    el.panel.addEventListener('click', ev => {
        const button = ev.target.closest('button');
        if (!button || !button.dataset.action) {
            return;
        }
        sound.wake();
        sound.click();
        const action = button.dataset.action;
        if (action === 'start') {
            const input = el.panel.querySelector('input');
            state.name = input.value.trim().slice(0, 16);
            state.started = true;
            saveProgress();
            hidePanel();
            speak(LINES.welcome);
            if (state.introQueue.length) {
                showIntro(state.introQueue.shift());
            } else {
                setTimeout(readCard, 1600);
            }
        } else if (action === 'next') {
            hidePanel();
            el.engine.classList.remove('sy-engine--win');
            startLevel();
        } else if (action === 'close' && el.panel.dataset.kind === 'intro' && state.introQueue.length) {
            showIntro(state.introQueue.shift());
        } else if (action === 'close') {
            hidePanel();
            readCard();
        } else if (action === 'close-grown-ups') {
            hidePanel();
            if (state.board && state.board.level !== state.level) {
                startLevel();
            } else {
                drawGhosts();
            }
        } else if (action === 'level') {
            state.level = Math.max(1, state.level + Number(button.dataset.change));
            saveProgress();
            updateBar();
            el.panel.querySelector('.sy-level-now').textContent = 'Level ' + state.level;
        } else if (action === 'ghosts') {
            state.ghosts = { auto: 'on', on: 'off', off: 'auto' }[state.ghosts];
            saveProgress();
            showGrownUps();
        }
    });

    el.panel.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' && ev.target.matches('input')) {
            el.panel.querySelector('[data-action="start"]').click();
        }
    });

    root.querySelector('.sy-buttons').addEventListener('click', ev => {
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

    root.querySelector('.sy-top').addEventListener('click', ev => {
        const button = ev.target.closest('[data-action]');
        if (!button) {
            return;
        }
        sound.wake();
        const action = button.dataset.action;
        if (action === 'order') {
            readCard();
        } else if (action === 'undo') {
            undo();
        } else if (action === 'restart') {
            restart();
        }
    });

    // The yard: tap a track (or its lamp or building) to set the switches, or a hook
    el.svg.addEventListener('click', ev => {
        const hook = ev.target.closest('.sy-hook');
        if (hook) {
            sound.wake();
            uncoupleAt(Number(hook.dataset.keep));
            return;
        }
        const track = ev.target.closest('[data-track]');
        if (track) {
            pickTrack(Number(track.dataset.track));
        }
    });
    el.svg.addEventListener('keydown', ev => {
        if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.closest('.sy-hook, .sy-pick')) {
            ev.preventDefault();
            ev.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }
    });

    // Drive buttons: hold to keep going
    [el.left, el.right].forEach(button => {
        const dir = Number(button.dataset.dir);
        button.addEventListener('pointerdown', ev => {
            ev.preventDefault();
            if (button.setPointerCapture) {
                try {
                    button.setPointerCapture(ev.pointerId);
                } catch (e) { }
            }
            drive(dir);
        });
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => button.addEventListener(type, stopDriving));
        button.addEventListener('contextmenu', ev => ev.preventDefault());
        // A keyboard press of the focused button: one car length
        button.addEventListener('click', ev => {
            if (ev.detail === 0) {
                drive(dir).then(stopDriving);
                stopDriving();
            }
        });
    });

    // ---------- Keys, for playing on a computer ----------

    document.addEventListener('keydown', ev => {
        if (!el.overlay.hidden || ev.metaKey || ev.ctrlKey || ev.altKey || ev.target.matches('input, textarea')) {
            return;
        }
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
            ev.preventDefault();
            if (!ev.repeat) {
                drive(ev.key === 'ArrowRight' ? 1 : -1);
            }
        } else if (ev.key === 'Backspace') {
            ev.preventDefault();
            undo();
        } else if (ev.key === 'h' || ev.key === 'H') {
            hint();
        }
    });
    document.addEventListener('keyup', ev => {
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
            stopDriving();
        }
    });
    window.addEventListener('blur', stopDriving);

    // ---------- Off we go ----------

    updateBar();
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
    window.SwitchingYard = { state, engine: E, startLevel, hint };
})();

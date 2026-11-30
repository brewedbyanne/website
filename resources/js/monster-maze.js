/*
 * Monster Maze: drag your buddy through a maze to the mystery box, and see which monster is
 * inside. Every box goes into the collection (monster-maze-monsters.js lists them all).
 *
 * The buddy follows your finger along the paths. Walls stop it rather than ending anything,
 * so a slip just means picking the buddy back up. Dragging back over the trail rubs it out.
 * Mazes grow slowly and gain side paths, and from level 6 every maze has a challenge or two:
 * locked doors with keys tucked away in side paths, dark caves, portals across a wall, and
 * slimes sliding back and forth across the way.
 *
 * Kept separate from Make Way! and Word Mine: its own look, its own save, its own rewards.
 */
(function () {
    'use strict';

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { monsters, series } = window.MONSTER_MAZE_MONSTERS;
    const BY_ID = Object.fromEntries(monsters.map(m => [m.id, m]));
    const picture = id => `resources/img/monster-maze/${id}.png`;

    // How often each rarity turns up in a box. Monsters he hasn't found yet turn up MISSING_BOOST
    // times as often, so the collection keeps growing without anything to buy.
    const WEIGHT = { common: 10, rare: 4, secret: 1.5 };
    const MISSING_BOOST = 3;
    // The first few boxes are always a new everyday monster, so the collection gets going
    const SURE_NEW = 6;
    // How often a slime slides one square
    const SLIME_STEP_MS = 750;

    const MIN_CELL = 46; // a maze is never made with squares smaller than a fingertip
    // A computer with a mouse, where the arrow keys are mentioned (they work everywhere)
    const KEYBOARD = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const KEYS = [
        { name: 'gold', color: '#ffc928', dark: '#a86b00' },
        { name: 'blue', color: '#4dc3ff', dark: '#1a6c9c' },
    ];

    // ---------- Saved progress (kept on this device only) ----------
    //
    // One object in localStorage under monsterMaze.save, with a version number. If its shape ever
    // has to change, bump SAVE_VERSION and add a step to UPGRADES; the old save is copied to
    // monsterMaze.backup.v<old version> first. A new field with a default doesn't need that.

    const SAVE_KEY = 'monsterMaze.save';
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
            const backupKey = 'monsterMaze.backup.v' + save.version;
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
    // Monsters this version doesn't know (from a later series, say) are kept as they are
    const found = saved.found && typeof saved.found === 'object' && !Array.isArray(saved.found) ? { ...saved.found } : {};
    Object.keys(found).forEach(id => {
        if (!isCount(found[id])) {
            delete found[id];
        }
    });

    const state = {
        name: typeof saved.name === 'string' ? saved.name.slice(0, 16) : '',
        muted: saved.muted === true,
        started: saved.started === true,
        level: Number.isInteger(saved.level) && saved.level >= 1 ? saved.level : 1,
        found,
        // The challenges he's already been shown how to beat (see INTROS)
        seen: Array.isArray(saved.seen) ? saved.seen.filter(kind => typeof kind === 'string') : [],
        boxes: isCount(saved.boxes) ? saved.boxes : 0,
        buddy: BY_ID[saved.buddy] && found[saved.buddy] ? saved.buddy : null,
        maze: null,
        trail: [],
        dragging: false,
        hintTimer: null,
        lastBump: 0,
        lastStep: 0,
        busy: false, // the level's done and the box is opening
        slimeTimer: null,
        lastBoop: 0,
    };

    function saveProgress() {
        Object.assign(saved, {
            version: SAVE_VERSION,
            name: state.name,
            muted: state.muted,
            started: state.started,
            level: state.level,
            found: state.found,
            seen: state.seen,
            boxes: state.boxes,
            buddy: state.buddy,
        });
        storageSet(SAVE_KEY, JSON.stringify(saved));
    }

    if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().catch(() => { });
    }

    // ---------- Making mazes ----------

    const N = 1, E = 2, S = 4, W = 8;
    const STEPS = [
        { bit: N, back: S, dx: 0, dy: -1 },
        { bit: E, back: W, dx: 1, dy: 0 },
        { bit: S, back: N, dx: 0, dy: 1 },
        { bit: W, back: E, dx: -1, dy: 0 },
    ];

    function randomInt(min, max) {
        return min + Math.floor(Math.random() * (max - min + 1));
    }

    function randomItem(list) {
        return list[Math.floor(Math.random() * list.length)];
    }

    // How big a level is (before fitting it to the screen), how many side paths it has, and its
    // challenges. Mazes grow slowly; challenges start one at a time and then mix together:
    // doors from level 6, dark caves from 8, portals from 10 and slimes from 12.
    function levelShape(level) {
        const short = Math.min(12, 3 + Math.ceil(level / 3));
        const portal = level >= 10 && level % 4 === 2; // 10, 14, 18...
        return {
            short,
            long: short + Math.ceil(short * 0.45),
            // 0 makes long winding corridors; higher makes more forks and dead ends
            branchy: level <= 3 ? 0 : Math.min(0.5, 0.1 + level * 0.025),
            portal,
            doors: portal ? 0 : level >= 14 ? 2 : level >= 6 ? 1 : 0,
            dark: level >= 8 && level % 3 === 2, // 8, 11, 14...
            slimes: level >= 21 && level % 3 === 0 ? 2 : level >= 12 && level % 3 === 0 ? 1 : 0, // 12, 15, 18...
        };
    }

    // Carve a maze with one way through ("growing tree"): walls[i] holds the walls still standing
    // around square i
    function carve(cols, rows, branchy) {
        const walls = new Array(cols * rows).fill(N | E | S | W);
        const seen = new Array(cols * rows).fill(false);
        const start = randomInt(0, cols * rows - 1);
        const active = [start];
        seen[start] = true;
        while (active.length) {
            const pick = Math.random() < branchy ? randomInt(0, active.length - 1) : active.length - 1;
            const cell = active[pick];
            const x = cell % cols, y = Math.floor(cell / cols);
            const options = STEPS.filter(s => {
                const nx = x + s.dx, ny = y + s.dy;
                return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny * cols + nx];
            });
            if (!options.length) {
                active.splice(pick, 1);
                continue;
            }
            const step = randomItem(options);
            const next = (y + step.dy) * cols + x + step.dx;
            walls[cell] &= ~step.bit;
            walls[next] &= ~step.back;
            seen[next] = true;
            active.push(next);
        }
        return walls;
    }

    function neighbor(maze, cell, step) {
        const x = cell % maze.cols + step.dx, y = Math.floor(cell / maze.cols) + step.dy;
        return x < 0 || y < 0 || x >= maze.cols || y >= maze.rows ? -1 : y * maze.cols + x;
    }

    const edgeKey = (a, b) => Math.min(a, b) + '-' + Math.max(a, b);

    // Can you get from cell through its `step` side? Not through a wall, nor a door still locked.
    function canPass(maze, cell, step) {
        if (maze.walls[cell] & step.bit) {
            return false;
        }
        const door = maze.doors.find(d => d.edge === edgeKey(cell, neighbor(maze, cell, step)));
        return !door || door.open;
    }

    // Distances from `from` through open passages (ignoring doors), and how each square was reached
    function explore(maze, from, ignoreDoors = true) {
        const dist = new Array(maze.walls.length).fill(-1);
        const parent = new Array(maze.walls.length).fill(-1);
        const queue = [from];
        dist[from] = 0;
        while (queue.length) {
            const cell = queue.shift();
            STEPS.forEach(step => {
                const next = neighbor(maze, cell, step);
                const open = ignoreDoors ? !(maze.walls[cell] & step.bit) : canPass(maze, cell, step);
                if (next >= 0 && open && dist[next] < 0) {
                    dist[next] = dist[cell] + 1;
                    parent[next] = cell;
                    queue.push(next);
                }
            });
        }
        return { dist, parent };
    }

    function pathTo(parent, to) {
        const path = [];
        for (let cell = to; cell >= 0; cell = parent[cell]) {
            path.unshift(cell);
        }
        return path;
    }

    function makeMaze(level, cols, rows) {
        const shape = levelShape(level);
        const maze = {
            cols, rows, walls: carve(cols, rows, shape.branchy),
            doors: [], keys: [], portals: [], slimes: [], dark: shape.dark,
        };

        // Start in a corner (always the top left at first), and put the box as far away as it gets
        const corners = [0, cols - 1, (rows - 1) * cols, rows * cols - 1];
        maze.start = level <= 5 ? 0 : randomItem(corners);
        const { dist, parent } = explore(maze, maze.start);
        maze.goal = dist.indexOf(Math.max(...dist));
        const route = pathTo(parent, maze.goal);

        // The squares he can't avoid on the way to the box (slimes go somewhere along them)
        let mustCross = route;
        if (shape.portal) {
            mustCross = addPortals(maze, route) || route;
        } else if (shape.doors) {
            addDoors(maze, route, shape.doors);
        }
        addSlimes(maze, mustCross, shape.slimes);
        return maze;
    }

    // Locked doors across the way to the box, each with its key in a side path before it. Every
    // square off the route hangs off some square on it; a key goes as deep as it can into a side
    // path that hangs off the route before its door.
    function addDoors(maze, route, count) {
        const size = maze.cols * maze.rows;
        const onRoute = new Map(route.map((cell, i) => [cell, i]));
        const hangsOff = new Array(size).fill(-1), depth = new Array(size).fill(0);
        const queue = [...route];
        route.forEach((cell, i) => { hangsOff[cell] = i; });
        while (queue.length) {
            const cell = queue.shift();
            STEPS.forEach(step => {
                const next = neighbor(maze, cell, step);
                if (next >= 0 && !(maze.walls[cell] & step.bit) && hangsOff[next] < 0) {
                    hangsOff[next] = hangsOff[cell];
                    depth[next] = depth[cell] + 1;
                    queue.push(next);
                }
            });
        }
        const spots = count === 2 ? [0.4, 0.75] : [0.55];
        let after = 0;
        spots.forEach(spot => {
            const at = Math.max(2, Math.floor((route.length - 1) * spot));
            const candidates = hangsOff
                .map((hang, cell) => ({ cell, hang, depth: depth[cell] }))
                .filter(c => !onRoute.has(c.cell) && c.hang >= after && c.hang <= at && c.depth >= 1);
            if (at >= route.length - 1 || !candidates.length) {
                return;
            }
            const deepest = Math.max(...candidates.map(c => c.depth));
            const keyCell = randomItem(candidates.filter(c => c.depth === deepest)).cell;
            const key = KEYS[maze.doors.length];
            maze.doors.push({ edge: edgeKey(route[at], route[at + 1]), a: route[at], b: route[at + 1], key, open: false });
            maze.keys.push({ cell: keyCell, key, got: false });
            after = at + 1;
        });
    }

    // Wall off the way to the box halfway along, so the only way across is through a portal: one
    // tucked away on the start's side, its twin somewhere on the box's side. Returns the squares
    // he'll have to cross: start to portal, then twin to box.
    function addPortals(maze, route) {
        if (route.length < 6) {
            return null;
        }
        const at = Math.floor((route.length - 1) / 2);
        const a = route[at], b = route[at + 1];
        const step = STEPS.find(s => neighbor(maze, a, s) === b);
        maze.walls[a] |= step.bit;
        maze.walls[b] |= step.back;
        const nearSide = explore(maze, maze.start), farSide = explore(maze, maze.goal);
        // Somewhere well away from where he arrives, so there's still some maze to do
        const spot = dist => {
            const reach = dist.map((d, cell) => ({ d, cell })).filter(c => c.d > 0);
            const most = Math.max(...reach.map(c => c.d));
            return randomItem(reach.filter(c => c.d >= most * 0.6)).cell;
        };
        const into = spot(nearSide.dist), out = spot(farSide.dist);
        maze.portals = [into, out];
        return [...pathTo(nearSide.parent, into), ...pathTo(farSide.parent, out).reverse()];
    }

    // Slimes guard a crossing. Each hides in a side path and slides out onto one square of the
    // way to the box, then back in. (Sliding along the way itself would block a hallway one
    // square wide for good.) He waits beside that square until the slime slides back into
    // hiding, then hurries across. Nothing he needs is ever down a slime's side path.
    function addSlimes(maze, path, count) {
        if (!count) {
            return;
        }
        const onPath = new Set(path);
        const needed = new Set([maze.start, maze.goal, ...maze.portals, ...maze.keys.map(k => k.cell), ...maze.doors.flatMap(d => [d.a, d.b])]);
        const openNeighbors = cell => STEPS.filter(s => !(maze.walls[cell] & s.bit)).map(s => neighbor(maze, cell, s)).filter(n => n >= 0);
        // Every square down a side path, from its first square, without going back through `from`
        const sidePath = (first, from) => {
            const seen = new Set([from, first]);
            const queue = [first];
            while (queue.length) {
                openNeighbors(queue.shift()).forEach(n => {
                    if (!seen.has(n)) {
                        seen.add(n);
                        queue.push(n);
                    }
                });
            }
            seen.delete(from);
            return seen;
        };
        const spots = [];
        path.forEach((crossing, i) => {
            if (i < 2 || needed.has(crossing)) {
                return;
            }
            openNeighbors(crossing).filter(side => !onPath.has(side)).forEach(side => {
                const hidden = sidePath(side, crossing);
                if ([...hidden].some(cell => needed.has(cell) || onPath.has(cell))) {
                    return;
                }
                // Up to 3 squares into the side path (the first way on at any fork)
                const cells = [crossing, side];
                while (cells.length < 4) {
                    const on = openNeighbors(cells[cells.length - 1]).filter(n => n !== cells[cells.length - 2]);
                    if (!on.length) {
                        break;
                    }
                    cells.push(on[0]);
                }
                // At least two squares to hide in, so the crossing is clear most of the time
                if (cells.length >= 3) {
                    spots.push(cells);
                }
            });
        });
        // The deepest hiding spots first, otherwise in no particular order, and never two slimes
        // sharing squares or crossings right next to each other
        spots.sort(() => Math.random() - 0.5).sort((a, b) => b.length - a.length);
        const taken = new Set();
        spots.forEach(cells => {
            if (maze.slimes.length >= count || cells.some(cell => taken.has(cell))) {
                return;
            }
            cells.forEach(cell => taken.add(cell));
            openNeighbors(cells[0]).forEach(n => taken.add(n));
            // Start hidden at the far end, sliding out
            maze.slimes.push({ cells, i: cells.length - 1, dir: -1 });
        });
    }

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
            step() {
                tone({ freq: 660 + Math.random() * 120, dur: 0.04, type: 'triangle', vol: 0.04 });
            },
            bump() {
                tone({ freq: 160, to: 90, dur: 0.14, type: 'triangle', vol: 0.12 });
            },
            key() {
                [988, 1319, 1568].forEach((freq, i) => tone({ freq, dur: 0.12, type: 'triangle', vol: 0.09, delay: i * 0.08 }));
            },
            door() {
                tone({ freq: 392, to: 784, dur: 0.35, type: 'triangle', vol: 0.09 });
            },
            shake(i) {
                tone({ freq: 220 + i * 60, dur: 0.08, type: 'square', vol: 0.05 });
            },
            reveal(rarity) {
                const notes = rarity === 'common' ? [523, 659, 784, 1047] : [523, 659, 784, 1047, 1319, 1568];
                notes.forEach((freq, i) => tone({ freq, dur: 0.18, type: 'triangle', vol: 0.1, delay: i * 0.09 }));
            },
            click() {
                tone({ freq: 880, dur: 0.05, type: 'triangle', vol: 0.06 });
            },
            portal() {
                tone({ freq: 300, to: 1200, dur: 0.35, type: 'sine', vol: 0.1 });
                tone({ freq: 1200, to: 400, dur: 0.3, type: 'triangle', vol: 0.06, delay: 0.3 });
            },
            boop() {
                tone({ freq: 240, to: 120, dur: 0.25, type: 'sine', vol: 0.14 });
                tone({ freq: 180, to: 90, dur: 0.2, type: 'triangle', vol: 0.08, delay: 0.1 });
            },
        };
    })();

    // Saying a monster's name out loud when it's found. Each line is recorded in a natural voice
    // (resources/audio/monster-maze, made by tools/voices/make_voices.py); a line that hasn't
    // been recorded yet is read by the iPad's own voice instead.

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
        words.rate = 0.9;
        words.pitch = 1.1;
        speechSynthesis.speak(words);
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
        fetch(`resources/audio/monster-maze/${clipName(text)}.m4a`)
            .then(response => response.ok ? response.arrayBuffer() : Promise.reject(new Error(response.status)))
            .then(data => new Promise((ok, fail) => audio.decodeAudioData(data, ok, fail)))
            .then(recording => {
                const source = audio.createBufferSource();
                source.buffer = recording;
                source.connect(audio.destination);
                source.start();
            })
            .catch(() => speakWithDevice(text));
    }

    // ---------- Words ----------

    function withName(text) {
        return text.replace('{, name}', state.name ? ', ' + state.name : '');
    }

    function escapeHtml(text) {
        return String(text).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
    }

    const buddyName = () => state.buddy ? BY_ID[state.buddy].name : 'your buddy';

    // ---------- The page ----------

    const root = document.getElementById('monster-maze');
    root.innerHTML = `
        <header class="mm-bar">
            <h1 class="mm-title">Monster Maze</h1>
            <div class="mm-status">
                <span class="mm-level"></span>
            </div>
            <div class="mm-buttons">
                <button type="button" class="mm-button" data-action="hint">Hint</button>
                <button type="button" class="mm-button mm-button--pink" data-action="collection"></button>
                <button type="button" class="mm-button mm-sound" data-action="sound"></button>
            </div>
        </header>
        <main class="mm-stage">
            <div class="mm-maze"></div>
        </main>
        <p class="mm-message" aria-live="polite"></p>
        <div class="mm-overlay" hidden>
            <div class="mm-panel" role="dialog" aria-modal="true" aria-labelledby="mm-panel-title"></div>
        </div>
    `;

    const el = {
        title: root.querySelector('.mm-title'),
        level: root.querySelector('.mm-level'),
        collection: root.querySelector('[data-action="collection"]'),
        sound: root.querySelector('.mm-sound'),
        stage: root.querySelector('.mm-stage'),
        maze: root.querySelector('.mm-maze'),
        message: root.querySelector('.mm-message'),
        overlay: root.querySelector('.mm-overlay'),
        panel: root.querySelector('.mm-panel'),
    };

    function say(text) {
        el.message.textContent = text;
    }

    function foundCount() {
        return monsters.filter(m => state.found[m.id]).length;
    }

    function updateBar() {
        el.level.textContent = 'Level ' + state.level;
        el.collection.textContent = `My Monsters ${foundCount()}/${monsters.length}`;
        el.sound.textContent = state.muted ? '🔇' : '🔊';
        el.sound.setAttribute('aria-label', state.muted ? 'Sound off' : 'Sound on');
    }

    // ---------- Drawing the maze ----------

    const keySvg = key => `<svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="13" cy="20" r="9" fill="${key.color}" stroke="${key.dark}" stroke-width="3"/>
        <circle cx="13" cy="20" r="3.5" fill="#fff8ec" stroke="${key.dark}" stroke-width="2"/>
        <path d="M21,18 H36 V22 H33 V27 H29 V22 H21 Z" fill="${key.color}" stroke="${key.dark}" stroke-width="2.5" stroke-linejoin="round"/>
    </svg>`;

    // A slime: an original little green blob
    const SLIME_SVG = `<svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M5,33 C5,17 12,8 20,8 C28,8 35,17 35,33 Q35,37 31,37 L9,37 Q5,37 5,33 Z" fill="#7ed957" stroke="#2e7d32" stroke-width="3"/>
        <ellipse cx="14" cy="16" rx="4" ry="2.5" fill="#fff" opacity=".6"/>
        <circle cx="15" cy="24" r="3" fill="#1b3a1b"/><circle cx="25" cy="24" r="3" fill="#1b3a1b"/>
        <path d="M16,30 Q20,33 24,30" fill="none" stroke="#1b3a1b" stroke-width="2" stroke-linecap="round"/>
    </svg>`;

    function renderMaze() {
        const m = state.maze;
        const { cols, rows } = m;
        // Every wall once: the top and left side of each square, plus the far bottom and right
        let d = '';
        for (let cell = 0; cell < cols * rows; cell++) {
            const x = cell % cols, y = Math.floor(cell / cols);
            if (m.walls[cell] & N) {
                d += `M${x},${y}H${x + 1}`;
            }
            if (m.walls[cell] & W) {
                d += `M${x},${y}V${y + 1}`;
            }
            if (y === rows - 1 && m.walls[cell] & S) {
                d += `M${x},${y + 1}H${x + 1}`;
            }
            if (x === cols - 1 && m.walls[cell] & E) {
                d += `M${x + 1},${y}V${y + 1}`;
            }
        }
        const at = cell => ({ x: cell % cols, y: Math.floor(cell / cols) });
        const start = at(m.start), goal = at(m.goal);
        el.maze.style.setProperty('--cols', cols);
        el.maze.style.setProperty('--rows', rows);
        el.maze.innerHTML = `
            <svg class="mm-svg" viewBox="-0.1 -0.1 ${cols + 0.2} ${rows + 0.2}" preserveAspectRatio="none" aria-hidden="true">
                <rect class="mm-floor" x="0" y="0" width="${cols}" height="${rows}" rx="0.25"/>
                <circle class="mm-start" cx="${start.x + 0.5}" cy="${start.y + 0.5}" r="0.32"/>
                <g class="mm-hints"></g>
                <path class="mm-trail" d=""/>
                <path class="mm-walls-shadow" d="${d}"/>
                <path class="mm-walls" d="${d}"/>
            </svg>
            ${m.doors.map((door, i) => {
                const a = at(door.a), b = at(door.b);
                const vertical = a.y === b.y; // the door stands between two squares side by side
                return `<span class="mm-door mm-door--${vertical ? 'v' : 'h'}" data-door="${i}"
                    style="--x: ${Math.max(a.x, b.x)}; --y: ${Math.max(a.y, b.y)}; --mid-x: ${Math.min(a.x, b.x)}; --mid-y: ${Math.min(a.y, b.y)}; --color: ${door.key.color}; --dark: ${door.key.dark}"></span>`;
            }).join('')}
            ${m.dark ? '<span class="mm-dark" aria-hidden="true"></span>' : ''}
            ${m.keys.map((k, i) => `<span class="mm-key" data-key="${i}" style="--x: ${at(k.cell).x}; --y: ${at(k.cell).y}">${keySvg(k.key)}</span>`).join('')}
            ${m.portals.map(cell => `<span class="mm-portal" style="--x: ${at(cell).x}; --y: ${at(cell).y}"></span>`).join('')}
            ${m.slimes.map((slime, i) => `<span class="mm-slime" data-slime="${i}" style="--x: ${at(slime.cells[0]).x}; --y: ${at(slime.cells[0]).y}">${SLIME_SVG}</span>`).join('')}
            <img class="mm-box" src="${picture('box')}" alt="Mystery box" style="--x: ${goal.x}; --y: ${goal.y}">
            <span class="mm-buddy"><img src="${picture(state.buddy || 'bloop')}" alt=""></span>
        `;
        drawTrail();
    }

    function drawTrail() {
        const cols = state.maze.cols;
        // A line through the middle of each square, starting afresh after a jump through a portal
        let d = '';
        state.trail.forEach((cell, i) => {
            const prev = state.trail[i - 1];
            const joined = i > 0 && (Math.abs(cell - prev) === cols || (Math.abs(cell - prev) === 1 && Math.floor(cell / cols) === Math.floor(prev / cols)));
            d += (joined ? 'L' : 'M') + `${cell % cols + 0.5},${Math.floor(cell / cols) + 0.5}`;
        });
        el.maze.querySelector('.mm-trail').setAttribute('d', d);
        const h = head(), x = h % cols, y = Math.floor(h / cols);
        const buddy = el.maze.querySelector('.mm-buddy');
        buddy.style.setProperty('--x', x);
        buddy.style.setProperty('--y', y);
        // In a dark cave, the light goes where the buddy goes
        const dark = el.maze.querySelector('.mm-dark');
        if (dark) {
            dark.style.setProperty('--x', x);
            dark.style.setProperty('--y', y);
        }
    }

    // Fit the maze into the space between the bar and the message (measured, so the iPad's
    // status bar and home bar are already left out), and again whenever that space changes
    function layout() {
        if (!state.maze) {
            return;
        }
        const style = getComputedStyle(el.stage);
        const width = el.stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const height = el.stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
        const cell = Math.max(30, Math.floor(Math.min(width / state.maze.cols, height / state.maze.rows, 110)));
        el.maze.style.setProperty('--cell', cell + 'px');
    }

    if (window.ResizeObserver) {
        new ResizeObserver(layout).observe(el.stage);
    } else {
        window.addEventListener('resize', layout);
    }

    // ---------- Playing ----------

    function startLevel() {
        state.busy = false;
        const shape = levelShape(state.level);
        const style = getComputedStyle(el.stage);
        const width = el.stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const height = el.stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
        const landscape = width >= height;
        // The long way across a sideways screen, and never smaller squares than a fingertip
        const cols = Math.max(3, Math.min(landscape ? shape.long : shape.short, Math.floor(width / MIN_CELL)));
        const rows = Math.max(3, Math.min(landscape ? shape.short : shape.long, Math.floor(height / MIN_CELL)));
        state.maze = makeMaze(state.level, cols, rows);
        state.maze.level = state.level; // so changing the level on the grown-ups panel makes a new maze
        state.trail = [state.maze.start];
        renderMaze();
        layout();
        updateBar();
        say(levelMessage(state.maze));
        startSlimes();
        restartHintTimer();
        // The first time a challenge turns up, a quick word on how it works
        const m = state.maze;
        const challenges = [m.doors.length && 'doors', m.dark && 'dark', m.portals.length && 'portal', m.slimes.length && 'slime'];
        const fresh = challenges.find(kind => kind && !state.seen.includes(kind));
        if (fresh && state.started && state.buddy) {
            showIntro(fresh);
        }
    }

    function levelMessage(m) {
        if (m.portals.length) {
            return 'A wall is in the way! Find the swirly portal.';
        }
        if (m.dark) {
            return withName('It\'s dark in here{, name}! Look for the glowing box.');
        }
        if (m.slimes.length) {
            return `Watch out for the slime${m.slimes.length > 1 ? 's' : ''}!`;
        }
        if (m.keys.length) {
            return withName(`Grab the key${m.keys.length > 1 ? 's' : ''}, then find the box{, name}!`);
        }
        if (state.level === 1) {
            return KEYBOARD ? `Drag ${buddyName()} to the mystery box, or use the arrow keys!` : `Drag ${buddyName()} to the mystery box!`;
        }
        return withName(randomItem(['Find the mystery box{, name}!', 'Which way to the box?', `Let's go, ${buddyName()}!`]));
    }

    function cellAt(ev) {
        const rect = el.maze.getBoundingClientRect();
        const { cols, rows } = state.maze;
        const x = Math.floor((ev.clientX - rect.left) / rect.width * cols);
        const y = Math.floor((ev.clientY - rect.top) / rect.height * rows);
        return { x: Math.max(0, Math.min(cols - 1, x)), y: Math.max(0, Math.min(rows - 1, y)), inside: x >= 0 && y >= 0 && x < cols && y < rows };
    }

    const head = () => state.trail[state.trail.length - 1];

    // Move the buddy toward the square under the finger, one square at a time along open
    // paths. It stops at a wall (or a locked door) until the finger comes back.
    function walkToward(target) {
        const m = state.maze;
        for (let guard = 0; guard < m.cols * m.rows && head() !== target; guard++) {
            const back = state.trail.indexOf(target);
            if (back >= 0) {
                state.trail.length = back + 1; // dragged back over the trail: rub it out
                break;
            }
            const h = head();
            const dx = target % m.cols - h % m.cols, dy = Math.floor(target / m.cols) - Math.floor(h / m.cols);
            const wanted = STEPS.filter(s => (s.dx && Math.sign(s.dx) === Math.sign(dx)) || (s.dy && Math.sign(s.dy) === Math.sign(dy)))
                .sort((a, b) => (Math.abs(b.dx * dx) + Math.abs(b.dy * dy)) - (Math.abs(a.dx * dx) + Math.abs(a.dy * dy)));
            const step = wanted.find(s => canPass(m, h, s));
            if (!step) {
                bumped(h, wanted[0]);
                break;
            }
            const next = neighbor(m, h, step);
            const already = state.trail.indexOf(next);
            if (already >= 0) {
                state.trail.length = already + 1;
            } else {
                state.trail.push(next);
                stepped(next);
            }
            // The box, a portal or a slime ends the drag
            if (state.busy || !state.dragging) {
                break;
            }
        }
        drawTrail();
    }

    function stepped(cell) {
        const now = performance.now();
        if (now - state.lastStep > 45) {
            sound.step();
            state.lastStep = now;
        }
        const m = state.maze;
        m.keys.forEach((k, i) => {
            if (!k.got && k.cell === cell) {
                getKey(i);
            }
        });
        if (cell === m.goal) {
            reachedBox();
            return;
        }
        const portal = m.portals.indexOf(cell);
        if (portal >= 0) {
            teleport(m.portals[1 - portal]);
        } else if (m.slimes.some(slime => slime.cells[slime.i] === cell)) {
            booped();
        }
    }

    // Through the portal and out its twin. He picks the buddy up again from there.
    function teleport(to) {
        const back = state.trail.indexOf(to);
        if (back >= 0) {
            state.trail.length = back + 1;
        } else {
            state.trail.push(to);
        }
        state.dragging = false;
        sound.portal();
        const buddy = el.maze.querySelector('.mm-buddy');
        buddy.classList.add('mm-buddy--zap'); // jump straight there instead of sliding across
        drawTrail();
        setTimeout(() => buddy.classList.remove('mm-buddy--zap'), 60);
        if (!reduceMotion) {
            buddy.animate([{ scale: '0' }, { scale: '1.25' }, { scale: '1' }], { duration: 450, easing: 'ease-out' });
        }
        say(`Whoosh! Through the portal! Pick ${buddyName()} up and keep going.`);
    }

    // ---------- Slimes ----------

    function startSlimes() {
        clearInterval(state.slimeTimer);
        if (!state.maze.slimes.length) {
            return;
        }
        state.slimeTimer = setInterval(() => {
            // They wait while a panel is open or the box is opening
            if (state.busy || !el.overlay.hidden) {
                return;
            }
            const cols = state.maze.cols;
            state.maze.slimes.forEach((slime, i) => {
                if (slime.i + slime.dir < 0 || slime.i + slime.dir >= slime.cells.length) {
                    slime.dir *= -1;
                }
                slime.i += slime.dir;
                const node = el.maze.querySelector(`[data-slime="${i}"]`);
                node.style.setProperty('--x', slime.cells[slime.i] % cols);
                node.style.setProperty('--y', Math.floor(slime.cells[slime.i] / cols));
            });
            if (state.maze.slimes.some(slime => slime.cells[slime.i] === head())) {
                booped();
            }
        }, SLIME_STEP_MS);
    }

    // A slime bumped the buddy: back a few squares, and let go
    function booped() {
        const now = performance.now();
        if (now - state.lastBoop < 800) {
            return;
        }
        state.lastBoop = now;
        const slimeCells = state.maze.slimes.map(slime => slime.cells[slime.i]);
        state.trail.length = Math.max(1, state.trail.length - 3);
        while (state.trail.length > 1 && slimeCells.includes(head())) {
            state.trail.pop();
        }
        state.dragging = false;
        sound.boop();
        drawTrail();
        say(`Boop! The slime bumped ${buddyName()} back. Wait for it to slide away!`);
        const buddy = el.maze.querySelector('.mm-buddy img');
        if (buddy && !reduceMotion) {
            buddy.animate([{ rotate: '0deg' }, { rotate: '-15deg' }, { rotate: '15deg' }, { rotate: '0deg' }], { duration: 400 });
        }
    }

    function bumped(cell, step) {
        const now = performance.now();
        if (now - state.lastBump < 500) {
            return;
        }
        state.lastBump = now;
        sound.bump();
        const m = state.maze;
        const door = step && m.doors.find(d => !d.open && d.edge === edgeKey(cell, neighbor(m, cell, step)));
        if (door) {
            say(`It's locked! Find the ${door.key.name} key.`);
            const node = el.maze.querySelector(`[data-door="${m.doors.indexOf(door)}"]`);
            if (node && !reduceMotion) {
                node.animate([{ translate: '0 0' }, { translate: '3px 0' }, { translate: '-3px 0' }, { translate: '0 0' }], { duration: 250 });
            }
        }
        const buddy = el.maze.querySelector('.mm-buddy img');
        if (buddy && !reduceMotion) {
            buddy.animate([{ transform: 'scale(1)' }, { transform: 'scale(.85, 1.1)' }, { transform: 'scale(1)' }], { duration: 220 });
        }
    }

    function getKey(i) {
        const m = state.maze;
        const k = m.keys[i];
        k.got = true;
        sound.key();
        const node = el.maze.querySelector(`[data-key="${i}"]`);
        node.classList.add('mm-key--got');
        // The door it opens swings away
        const door = m.doors.find(d => d.key === k.key);
        door.open = true;
        setTimeout(() => {
            sound.door();
            el.maze.querySelector(`[data-door="${m.doors.indexOf(door)}"]`).classList.add('mm-door--open');
        }, 350);
        const left = m.keys.filter(other => !other.got);
        say(left.length ? `You got the ${k.key.name} key! The ${k.key.name} door is open. Now the ${left[0].key.name} key!` :
            `You got the ${k.key.name} key! The door is open. Now find the box!`);
    }

    function reachedBox() {
        state.busy = true;
        state.dragging = false;
        clearInterval(state.slimeTimer);
        clearTimeout(state.hintTimer);
        clearHints();
        const box = el.maze.querySelector('.mm-box');
        box.classList.add('mm-box--bounce');
        say(withName('You made it{, name}! What\'s inside?'));
        setTimeout(() => openBox(drawMonster(), 'level'), reduceMotion ? 200 : 700);
    }

    // Which monster is in the box
    function drawMonster() {
        const missing = monsters.filter(m => !state.found[m.id]);
        let pool = monsters;
        if (monsters.length - missing.length < SURE_NEW && missing.some(m => m.rarity === 'common')) {
            pool = missing.filter(m => m.rarity === 'common');
        }
        const weight = m => WEIGHT[m.rarity] * (state.found[m.id] ? 1 : MISSING_BOOST);
        let roll = Math.random() * pool.reduce((sum, m) => sum + weight(m), 0);
        return pool.find(m => (roll -= weight(m)) < 0) || pool[pool.length - 1];
    }

    // ---------- Dragging ----------

    el.maze.addEventListener('pointerdown', ev => {
        if (state.busy || !state.maze) {
            return;
        }
        sound.wake();
        const { x, y } = cellAt(ev);
        const cell = y * state.maze.cols + x;
        const onTrail = state.trail.indexOf(cell);
        const h = head();
        const nextTo = STEPS.some(s => neighbor(state.maze, h, s) === cell && canPass(state.maze, h, s));
        if (onTrail < 0 && !nextTo) {
            // Too far from the buddy to pick it up
            say(KEYBOARD ? `Start from ${buddyName()}! Drag ${buddyName()}, or use the arrow keys.`
                : `Start from ${buddyName()}! Put your finger on ${buddyName()} and drag.`);
            const buddy = el.maze.querySelector('.mm-buddy');
            if (!reduceMotion) {
                buddy.animate([{ scale: '1' }, { scale: '1.35' }, { scale: '1' }], { duration: 400 });
            }
            return;
        }
        ev.preventDefault();
        el.maze.setPointerCapture(ev.pointerId);
        state.dragging = true;
        clearHints();
        restartHintTimer();
        walkToward(cell);
    });

    el.maze.addEventListener('pointermove', ev => {
        if (!state.dragging || state.busy) {
            return;
        }
        const { x, y } = cellAt(ev);
        walkToward(y * state.maze.cols + x);
        restartHintTimer();
    });

    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => {
        el.maze.addEventListener(type, () => {
            state.dragging = false;
        });
    });

    // ---------- Arrow keys (or W, A, S and D), for playing on a computer ----------
    //
    // Each press moves the buddy one square; holding a key down walks it along. Going back the
    // way it came rubs out the trail, just like dragging back.

    const KEY_STEPS = {
        ArrowUp: STEPS[0], ArrowRight: STEPS[1], ArrowDown: STEPS[2], ArrowLeft: STEPS[3],
        w: STEPS[0], d: STEPS[1], s: STEPS[2], a: STEPS[3],
    };
    let lastKeyStep = 0;

    document.addEventListener('keydown', ev => {
        const step = KEY_STEPS[ev.key.length === 1 ? ev.key.toLowerCase() : ev.key];
        // Not while a panel is open (the name box needs its letters), or with a shortcut key held
        if (!step || !state.maze || state.busy || !el.overlay.hidden || ev.metaKey || ev.ctrlKey || ev.altKey) {
            return;
        }
        ev.preventDefault(); // the arrow keys would otherwise scroll
        // A key held down repeats very fast: keep it to a steady walk the buddy can keep up with
        const now = performance.now();
        if (now - lastKeyStep < 90) {
            return;
        }
        lastKeyStep = now;
        sound.wake();
        clearHints();
        restartHintTimer();
        const m = state.maze, h = head();
        if (!canPass(m, h, step)) {
            bumped(h, step);
            return;
        }
        const next = neighbor(m, h, step);
        const back = state.trail.indexOf(next);
        if (back >= 0) {
            state.trail.length = back + 1;
        } else {
            state.trail.push(next);
            stepped(next);
        }
        drawTrail();
    });

    // ---------- Hints: a sparkly trail shows the next few steps ----------

    function clearHints() {
        const hints = el.maze.querySelector('.mm-hints');
        if (hints) {
            hints.innerHTML = '';
        }
        el.maze.classList.remove('mm-maze--lit');
    }

    function showHint() {
        const m = state.maze;
        if (!m || state.busy) {
            return;
        }
        // Head for the next key if a door is still in the way, otherwise the box
        const key = m.keys.find(k => !k.got);
        let target = key ? key.cell : m.goal;
        const { parent, dist } = explore(m, head(), false);
        // Still on the start's side of a portal: show the way to it
        if (dist[target] < 0 && m.portals.length) {
            target = m.portals.find(cell => dist[cell] >= 0) ?? target;
        }
        const path = pathTo(parent, target).slice(1, 9);
        el.maze.classList.add('mm-maze--lit');
        const cols = m.cols;
        m.hintShown = true;
        el.maze.querySelector('.mm-hints').innerHTML = path.map((cell, i) =>
            `<circle class="mm-hint" cx="${cell % cols + 0.5}" cy="${Math.floor(cell / cols) + 0.5}" r="0.13" style="animation-delay: ${i * 0.12}s"/>`).join('');
        clearTimeout(m.hintFade);
        m.hintFade = setTimeout(clearHints, 4000);
    }

    function restartHintTimer() {
        clearTimeout(state.hintTimer);
        state.hintTimer = setTimeout(showHint, state.level <= 10 ? 12000 : 20000);
    }

    // ---------- Opening a box ----------

    function confetti() {
        if (reduceMotion) {
            return;
        }
        const colors = ['#ff7eb6', '#4da3ff', '#ffd84a', '#5cc76a', '#a98bff', '#ff9a3c', '#3cc7c0'];
        for (let i = 0; i < 70; i++) {
            const bit = document.createElement('span');
            bit.className = 'mm-confetti';
            bit.style.left = Math.random() * 100 + 'vw';
            bit.style.background = randomItem(colors);
            root.append(bit);
            bit.animate([
                { transform: 'translate(0, -10vh) rotate(0)' },
                { transform: `translate(${(Math.random() - 0.5) * 200}px, 110vh) rotate(${randomInt(180, 720)}deg)` },
            ], { duration: randomInt(1600, 3000), delay: randomInt(0, 400), easing: 'ease-in' }).finished.then(() => bit.remove());
        }
    }

    // `how` is 'level' (found at the end of a maze) or 'first' (the very first box)
    function openBox(monster, how) {
        clearTimeout(state.hintTimer);
        const isNew = !state.found[monster.id];
        state.found[monster.id] = (state.found[monster.id] || 0) + 1;
        state.boxes++;
        if (how === 'level') {
            state.level++;
        }
        if (!state.buddy) {
            state.buddy = monster.id;
        }
        saveProgress();
        updateBar();

        const shine = monster.rarity === 'secret' ? 'SECRET monster!' : monster.rarity === 'rare' ? 'Rare monster!' : '';
        const title = isNew ? `You found ${monster.name}!` : `${monster.name} again!`;
        showPanel(`
            <div class="mm-reveal mm-reveal--${monster.rarity}">
                <div class="mm-rays" aria-hidden="true"></div>
                <img class="mm-reveal-box" src="${picture('box')}" alt="">
                <img class="mm-reveal-monster" src="${picture(monster.id)}" alt="${escapeHtml(monster.name)}">
            </div>
            <div class="mm-reveal-words">
                ${shine ? `<p class="mm-rarity mm-rarity--${monster.rarity}">${shine}</p>` : ''}
                <h2 id="mm-panel-title" class="mm-panel-title">${escapeHtml(title)}</h2>
                <p class="mm-note">${isNew ? `<span class="mm-new">New!</span> ${escapeHtml(monster.about)}`
                    : escapeHtml(`You have ${state.found[monster.id]} of them now. Who will be in the next box?`)}</p>
                <div class="mm-panel-buttons">
                    ${isNew && how === 'level' && state.buddy !== monster.id
                        ? `<button type="button" class="mm-button mm-button--pink" data-action="buddy" data-id="${monster.id}">Make ${escapeHtml(monster.name)} my buddy</button>` : ''}
                    <button type="button" class="mm-button mm-go" data-action="next">${how === 'first' ? 'Let\'s play!' : 'Next maze'}</button>
                </div>
            </div>
        `, 'reveal');

        // Shake, shake, shake... pop!
        const reveal = el.panel.querySelector('.mm-reveal');
        const words = el.panel.querySelector('.mm-reveal-words');
        const shakes = reduceMotion ? 0 : 3;
        for (let i = 0; i < shakes; i++) {
            setTimeout(() => sound.shake(i), 250 + i * 380);
        }
        const img = new Image();
        img.src = picture(monster.id);
        const ready = img.decode ? img.decode().catch(() => { }) : Promise.resolve();
        ready.then(() => setTimeout(() => {
            reveal.classList.add('mm-reveal--open');
            words.classList.add('mm-reveal-words--shown');
            sound.reveal(monster.rarity);
            confetti();
            // Said with a cheer in front, which the voice says with more excitement
            speak((isNew ? 'Wow! ' : 'Yay! ') + (shine ? shine + ' ' : '') + title);
            el.panel.querySelector('.mm-go').focus();
        }, shakes ? 1300 : 150));
    }

    // ---------- Panels ----------

    function showPanel(html, kind = '') {
        el.panel.innerHTML = html;
        el.panel.dataset.kind = kind;
        el.overlay.hidden = false;
        const go = el.panel.querySelector('.mm-go');
        if (go) {
            go.focus();
        }
    }

    function hidePanel() {
        el.overlay.hidden = true;
        el.panel.dataset.kind = '';
    }

    function showWelcome() {
        showPanel(`
            <img class="mm-welcome-box" src="${picture('box')}" alt="">
            <h2 id="mm-panel-title" class="mm-panel-title">Monster Maze</h2>
            <p class="mm-big">Find the mystery box at the end of every maze. There's a monster inside!</p>
            <label class="mm-name">
                <span>What's your name?</span>
                <input type="text" maxlength="16" autocomplete="off" value="${escapeHtml(state.name)}">
            </label>
            <button type="button" class="mm-button mm-go" data-action="first-box">Open your first box!</button>
        `, 'welcome');
    }

    function showCollection() {
        clearTimeout(state.hintTimer);
        const cards = monsters.map(m => {
            const count = state.found[m.id] || 0;
            if (!count) {
                return `
                    <button type="button" class="mm-card mm-card--missing${m.rarity === 'secret' ? ' mm-card--secret' : ''}" data-action="missing">
                        ${m.rarity === 'secret' ? '<span class="mm-card-mystery">?</span>' : `<img src="${picture(m.id)}" alt="">`}
                        <span class="mm-card-name">???</span>
                    </button>`;
            }
            return `
                <button type="button" class="mm-card mm-card--${m.rarity}${state.buddy === m.id ? ' mm-card--buddy' : ''}" data-action="monster" data-id="${m.id}">
                    <img src="${picture(m.id)}" alt="">
                    <span class="mm-card-name">${escapeHtml(m.name)}</span>
                    ${count > 1 ? `<span class="mm-card-count">×${count}</span>` : ''}
                    ${state.buddy === m.id ? '<span class="mm-card-buddy">Buddy</span>' : ''}
                </button>`;
        }).join('');
        const all = foundCount() === monsters.length;
        showPanel(`
            <h2 id="mm-panel-title" class="mm-panel-title">My Monsters</h2>
            <p class="mm-note">${series}: ${foundCount()} of ${monsters.length} found. ${all ? 'You found them all! 🎉'
                : 'Every maze ends with a mystery box. Who will be next?'}</p>
            <div class="mm-cards">${cards}</div>
            <button type="button" class="mm-button mm-go" data-action="close">Back to the maze</button>
        `, 'collection');
    }

    function showMonster(id) {
        const m = BY_ID[id];
        const label = m.rarity === 'secret' ? 'Secret' : m.rarity === 'rare' ? 'Rare' : '';
        showPanel(`
            <img class="mm-big-monster" src="${picture(id)}" alt="">
            ${label ? `<p class="mm-rarity mm-rarity--${m.rarity}">${label}</p>` : ''}
            <h2 id="mm-panel-title" class="mm-panel-title">${escapeHtml(m.name)}</h2>
            <p class="mm-big">${escapeHtml(m.about)}</p>
            <p class="mm-note">Found ${state.found[id]} ${state.found[id] === 1 ? 'time' : 'times'}.</p>
            <div class="mm-panel-buttons">
                <button type="button" class="mm-button" data-action="collection">Back</button>
                ${state.buddy === id ? `<span class="mm-note">${escapeHtml(m.name)} is your buddy!</span>`
                    : `<button type="button" class="mm-button mm-go" data-action="buddy" data-id="${id}">Make ${escapeHtml(m.name)} my buddy</button>`}
            </div>
        `, 'monster');
    }

    // How each challenge works, shown the first time it turns up
    const INTROS = {
        doors: { title: 'Locked door!', art: () => keySvg(KEYS[0]), text: () => 'A door is in the way! Find the key that matches its color, and the door will open.' },
        dark: { title: 'Dark cave!', art: () => '<span class="mm-intro-dark"></span>', text: () => `It's dark in here! ${buddyName()} has a little light. Look for the glowing box. Hint lights up the cave for a moment.` },
        portal: { title: 'Magic portals!', art: () => '<span class="mm-portal mm-portal--big"></span>', text: () => 'A wall blocks the way to the box. Find the swirly portal and step in. Whoosh, out the other one!' },
        slime: { title: 'Slimes!', art: () => SLIME_SVG, text: () => `Slimes hide in side paths and slide out onto the path. If one bumps ${buddyName()}, back you go! Wait until it slides back into hiding, then hurry past.` },
    };

    function showIntro(kind) {
        state.seen.push(kind);
        saveProgress();
        clearTimeout(state.hintTimer);
        const intro = INTROS[kind];
        showPanel(`
            <p class="mm-rarity mm-rarity--rare">New!</p>
            <h2 id="mm-panel-title" class="mm-panel-title">${intro.title}</h2>
            <div class="mm-intro-art" aria-hidden="true">${intro.art()}</div>
            <p class="mm-big">${escapeHtml(intro.text())}</p>
            <button type="button" class="mm-button mm-go" data-action="close">Got it!</button>
        `, 'intro');
    }

    function setBuddy(id) {
        state.buddy = id;
        saveProgress();
        const img = el.maze.querySelector('.mm-buddy img');
        if (img) {
            img.src = picture(id);
        }
    }

    // ---------- Grown-ups: hold down the title for 2 seconds ----------

    function showGrownUps() {
        clearTimeout(state.hintTimer);
        showPanel(`
            <h2 id="mm-panel-title" class="mm-panel-title">Grown-ups</h2>
            <p class="mm-note">Mazes grow a little every few levels and get more side paths. Challenges start one at a time and then mix:
                locked doors with keys hidden in side paths (level 6), dark caves (8), portals (10) and slimes that slide out of side paths onto the way (12).
                If he's stuck, a sparkly trail shows the way after a little while, or right away with Hint.
                On a computer, the arrow keys (or W, A, S and D) move the buddy too.</p>
            <div class="mm-level-pick">
                <button type="button" class="mm-button" data-action="level" data-change="-5">−5</button>
                <button type="button" class="mm-button" data-action="level" data-change="-1">−1</button>
                <span class="mm-level-now">Level ${state.level}</span>
                <button type="button" class="mm-button" data-action="level" data-change="1">+1</button>
                <button type="button" class="mm-button" data-action="level" data-change="5">+5</button>
            </div>
            <p class="mm-note">Boxes opened: ${state.boxes}. Monsters found: ${foundCount()} of ${monsters.length}.
                Ones he hasn't found yet turn up more often, so the collection keeps growing.</p>
            <button type="button" class="mm-button mm-go" data-action="close-grown-ups">Done</button>
        `, 'grown-ups');
    }

    let holdTimer = null;
    el.title.addEventListener('pointerdown', () => {
        clearTimeout(holdTimer);
        holdTimer = setTimeout(showGrownUps, 2000);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(type => {
        el.title.addEventListener(type, () => clearTimeout(holdTimer));
    });

    // ---------- Buttons ----------

    el.panel.addEventListener('click', ev => {
        const button = ev.target.closest('[data-action]');
        if (!button) {
            return;
        }
        sound.wake();
        sound.click();
        const action = button.dataset.action;
        if (action === 'first-box') {
            const input = el.panel.querySelector('input');
            state.name = input.value.trim().slice(0, 16);
            state.started = true;
            saveProgress();
            openBox(drawMonster(), 'first');
        } else if (action === 'next') {
            hidePanel();
            startLevel();
        } else if (action === 'collection') {
            showCollection();
        } else if (action === 'monster') {
            showMonster(button.dataset.id);
        } else if (action === 'missing') {
            el.panel.querySelector('.mm-note').textContent = 'Not found yet! Keep going, and maybe the next box has it.';
        } else if (action === 'buddy') {
            setBuddy(button.dataset.id);
            if (el.panel.dataset.kind === 'reveal') {
                button.replaceWith(Object.assign(document.createElement('span'), {
                    className: 'mm-note', textContent: `${BY_ID[button.dataset.id].name} is your buddy now!`,
                }));
            } else {
                showMonster(button.dataset.id);
            }
        } else if (action === 'close' || action === 'close-grown-ups') {
            hidePanel();
            if (action === 'close-grown-ups' && state.maze && state.maze.level !== state.level) {
                startLevel();
            }
            restartHintTimer();
        } else if (action === 'level') {
            state.level = Math.max(1, state.level + Number(button.dataset.change));
            saveProgress();
            updateBar();
            el.panel.querySelector('.mm-level-now').textContent = 'Level ' + state.level;
        }
    });

    el.panel.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' && ev.target.matches('input')) {
            el.panel.querySelector('[data-action="first-box"]').click();
        }
    });

    root.querySelector('.mm-buttons').addEventListener('click', ev => {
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
            showHint();
            restartHintTimer();
        } else if (action === 'collection' && !state.busy) {
            sound.click();
            showCollection();
        }
    });

    // ---------- Off we go ----------

    updateBar();
    // Wait a moment so the stage has its size before the first maze is fitted to it: the next
    // frame, or a short timer in case frames are paused (a page opened in a background tab)
    let begun = false;
    function begin() {
        if (begun) {
            return;
        }
        begun = true;
        startLevel();
        if (!state.started || !state.buddy) {
            clearTimeout(state.hintTimer);
            showWelcome();
        }
    }
    requestAnimationFrame(begin);
    setTimeout(begin, 150);

    // For poking at in the browser console
    window.MonsterMaze = { makeMaze, levelShape, explore, monsters, state };
})();

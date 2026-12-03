/*
 * Car Coder's puzzles (the game itself is car-coder.js): making the boards, driving the car one
 * card at a time, and a solver that finds the fewest cards from the start to the flag.
 *
 * There's no page code in here, so the same file runs in node, where
 * tools/car-coder-check.js makes thousands of levels and checks every one can be finished.
 *
 * A board is a grid of squares numbered across then down (cell = y * cols + x). The car faces
 * up, right, down or left (0 to 3). Cards: F drives one square forward, L and R turn the car
 * where it is (its own left and right), and a Repeat card does the cards inside it n times.
 */
(function (global) {
    'use strict';

    const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
    const DX = [0, 1, 0, -1];
    const DY = [-1, 0, 1, 0];
    const ACTIONS = ['F', 'L', 'R'];
    const MAX_STARS = 3; // the solver keeps track of which stars are collected in 3 bits
    const MAX_CARDS = 40; // room on the screen, when a level doesn't have its own limit

    // What blocks a square (water too, but a ramp can jump it), with how often each turns up
    const THINGS = [['tree', 4], ['house', 3], ['cone', 2], ['rock', 2], ['blocks', 2], ['pond', 1]];

    // ---------- Random numbers that come out the same for the same level ----------

    function seeded(seed) {
        let a = seed >>> 0;
        return function () { // mulberry32
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function hash(...parts) {
        let h = 0x811c9dc5;
        String(parts.join('|')).split('').forEach(ch => {
            h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
        });
        return h;
    }

    const randomInt = (rand, min, max) => min + Math.floor(rand() * (max - min + 1));
    const pick = (rand, list) => list[Math.floor(rand() * list.length)];

    function pickThing(rand) {
        const total = THINGS.reduce((sum, [, w]) => sum + w, 0);
        let roll = rand() * total;
        for (const [kind, w] of THINGS) {
            roll -= w;
            if (roll < 0) {
                return kind;
            }
        }
        return 'tree';
    }

    // ---------- Squares ----------

    function emptyBoard(cols, rows) {
        return { cols, rows, start: 0, dir: UP, goal: -1, blocks: {}, ramps: {}, stars: [], limit: null };
    }

    const xOf = (b, cell) => cell % b.cols;
    const yOf = (b, cell) => Math.floor(cell / b.cols);

    // The square n steps ahead in a direction, or -1 off the edge of the mat
    function ahead(b, cell, dir, n = 1) {
        const x = xOf(b, cell) + DX[dir] * n;
        const y = yOf(b, cell) + DY[dir] * n;
        return x >= 0 && y >= 0 && x < b.cols && y < b.rows ? y * b.cols + x : -1;
    }

    const distance = (b, a, c) => Math.abs(xOf(b, a) - xOf(b, c)) + Math.abs(yOf(b, a) - yOf(b, c));

    // ---------- Driving ----------
    //
    // The car's state: the square it's on, the way it faces, and the stars it has (bits).

    const startState = b => ({ cell: b.start, dir: b.dir, got: 0 });
    const allStars = b => (1 << b.stars.length) - 1;
    const turnLeft = dir => (dir + 3) % 4;
    const turnRight = dir => (dir + 1) % 4;

    // Rolling onto a square: picking up a star, or finishing at the flag (which stays closed
    // until every star is collected)
    function arrive(b, st, cell, how) {
        if (cell === b.goal) {
            if (st.got !== allStars(b)) {
                return { st, crash: 'locked', at: cell };
            }
            return { st: { cell, dir: st.dir, got: st.got }, how, win: true };
        }
        const i = b.stars.indexOf(cell);
        const star = i >= 0 && !(st.got & (1 << i)) ? i : -1;
        return { st: { cell, dir: st.dir, got: star >= 0 ? st.got | (1 << star) : st.got }, how, star };
    }

    // One card. A crash leaves the car where it was; `at` is what it bumped into.
    function drive(b, st, card) {
        if (card === 'L') {
            return { st: { cell: st.cell, dir: turnLeft(st.dir), got: st.got }, how: 'turn' };
        }
        if (card === 'R') {
            return { st: { cell: st.cell, dir: turnRight(st.dir), got: st.got }, how: 'turn' };
        }
        const next = ahead(b, st.cell, st.dir);
        if (next < 0) {
            return { st, crash: 'edge' };
        }
        if (b.ramps[next] !== undefined) {
            // Up the ramp, over the water and down on the far side, all in one card. Ramps only
            // work one way.
            if (b.ramps[next] !== st.dir) {
                return { st, crash: 'ramp', at: next };
            }
            const land = ahead(b, next, st.dir, 2);
            if (land < 0 || b.blocks[land] || b.ramps[land] !== undefined) {
                return { st, crash: 'landing', at: next };
            }
            return arrive(b, st, land, 'jump');
        }
        if (b.blocks[next]) {
            return { st, crash: b.blocks[next], at: next };
        }
        return arrive(b, st, next, 'move');
    }

    // ---------- Cards ----------
    //
    // A program is a list of cards: { t: 'F' | 'L' | 'R' } or { t: 'rep', n, body: [cards] }.
    // Repeats don't go inside repeats.

    function unroll(program) {
        const steps = [];
        program.forEach((card, i) => {
            if (card.t === 'rep') {
                for (let k = 0; k < card.n; k++) {
                    card.body.forEach((inner, j) => steps.push({ t: inner.t, ref: i + '-' + j, rep: i, iter: k }));
                }
            } else {
                steps.push({ t: card.t, ref: String(i) });
            }
        });
        return steps;
    }

    // How many card spots a program takes: a Repeat card is one, plus the cards inside it
    const slots = program => program.reduce((sum, card) => sum + 1 + (card.t === 'rep' ? card.body.length : 0), 0);

    const fromText = text => text.split('').map(t => ({ t }));

    // Everything that happens when the cards run, one entry per card
    function run(b, program) {
        const trace = [];
        let st = startState(b);
        for (const step of unroll(program)) {
            const r = drive(b, st, step.t);
            trace.push(Object.assign({}, step, { from: st, to: r.st, how: r.how, star: r.star, crash: r.crash, at: r.at, win: r.win }));
            if (r.crash) {
                return { trace, end: 'crash', crash: r.crash, at: r.at, step };
            }
            st = r.st;
            if (r.win) {
                return { trace, end: 'win', moves: trace.length };
            }
        }
        return { trace, end: 'out', st };
    }

    // ---------- Solving: the fewest cards (with no repeats) from a state to the flag ----------

    function solve(b, from = startState(b)) {
        const code = st => (st.cell * 4 + st.dir) * 8 + st.got;
        const prev = new Int32Array(b.cols * b.rows * 32).fill(-2);
        const how = new Uint8Array(prev.length);
        const states = [];
        const first = code(from);
        prev[first] = -1;
        states[first] = from;
        const queue = [first];
        for (let qi = 0; qi < queue.length; qi++) {
            const k = queue[qi];
            for (let a = 0; a < 3; a++) {
                const r = drive(b, states[k], ACTIONS[a]);
                if (r.crash) {
                    continue;
                }
                if (r.win) {
                    const path = [ACTIONS[a]];
                    for (let c = k; prev[c] !== -1; c = prev[c]) {
                        path.push(ACTIONS[how[c]]);
                    }
                    return path.reverse();
                }
                const n = code(r.st);
                if (prev[n] === -2) {
                    prev[n] = k;
                    how[n] = a;
                    states[n] = r.st;
                    queue.push(n);
                }
            }
        }
        return null;
    }

    const turnsIn = path => path.filter(t => t !== 'F').length;

    // For a hint: the first card that goes off the way to the flag, and the card that should
    // be there. With no wrong cards, `index` is the end of the program and `should` is the next
    // card to add. Any shortest way counts on an open board; on a Repeat level the cards are
    // checked against the way the level was made (b.route), since the shortest way there
    // needs too many cards.
    function firstWrong(b, program) {
        const steps = unroll(program);
        let st = startState(b);
        if (b.kind === 'repeat') {
            for (let i = 0; i < steps.length; i++) {
                if (i >= b.route.length) {
                    return null;
                }
                if (steps[i].t !== b.route[i]) {
                    return { index: i, step: steps[i], should: b.route[i] };
                }
                const r = drive(b, st, steps[i].t);
                if (r.win) {
                    return null;
                }
                st = r.st;
            }
            return { index: steps.length, should: b.route[steps.length] || null };
        }
        let way = solve(b, st);
        for (let i = 0; i < steps.length; i++) {
            if (!way) {
                return null;
            }
            const r = drive(b, st, steps[i].t);
            if (r.win) {
                return null;
            }
            const rest = r.crash ? null : solve(b, r.st);
            if (!rest || rest.length !== way.length - 1) {
                return { index: i, step: steps[i], should: way[0] };
            }
            st = r.st;
            way = rest;
        }
        return way ? { index: steps.length, should: way[0] } : null;
    }

    // The squares the car passes through along a list of cards (for drawing the hint route)
    function routeCells(b, cards) {
        const cells = [b.start];
        let st = startState(b);
        for (const t of cards) {
            const r = drive(b, st, t);
            if (r.crash) {
                break;
            }
            if (r.st.cell !== st.cell) {
                cells.push(r.st.cell);
            }
            st = r.st;
            if (r.win) {
                break;
            }
        }
        return cells;
    }

    // ---------- What each level is like ----------
    //
    //  1-2   Forward only, straight to the flag
    //  3-5   one turn (right, then left, then with the car facing down, where its left is
    //        on the screen's right)
    //  6+    open boards with more turns and things in the way; stars from 10
    //  15    Repeat cards, with too few card spots to do it without one. Levels 15-17 and
    //        then every third level are made from a repeating pattern.
    //  22    rivers, crossed by jumping off a ramp, on about 2 in 5 levels after that
    //
    // The mat grows from 4×4 to 8×8 by level 31; things get harder until about level 45.

    function plan(level, rand) {
        const cards = level <= 2 ? ['F'] : level < 15 ? ['F', 'L', 'R'] : ['F', 'L', 'R', 'rep'];
        if (level <= 2) {
            return { kind: 'straight', cards, cols: level + 3, rows: level + 3, len: level + 2 };
        }
        if (level <= 5) {
            return { kind: 'turn', cards, cols: 5, rows: 5, dir: [UP, UP, DOWN][level - 3], turn: ['R', 'L', null][level - 3] };
        }
        const t = Math.min(level, 45);
        const cols = level < 9 ? 5 : level < 14 ? 6 : level < 31 ? 7 : 8;
        const rows = level < 9 ? 5 : level < 14 ? 6 : level < 21 ? 6 : level < 31 ? 7 : 8;
        if (level >= 15 && (level <= 17 || level % 3 === 2)) {
            return {
                kind: 'repeat', cards, cols, rows,
                patterns: PATTERNS.filter(p => p.from <= level && (!p.to || level <= p.to) && (level !== 15 || p.body === 'F')),
                prefix: level >= 20, suffix: level >= 23,
                stars: level >= 20 ? randomInt(rand, 0, 3) : 0,
                fill: level <= 17 ? 0.3 : 0.45, // enough in the way that plain cards don't fit
            };
        }
        const low = Math.min(4 + Math.floor((t - 6) / 2), 18);
        return {
            kind: 'plain', cards, cols, rows,
            len: [low, low + 4],
            turns: t < 9 ? [2, 2] : t < 13 ? [2, 3] : t < 21 ? [3, 4] : t < 31 ? [3, 6] : [4, 8],
            stars: t < 10 ? 0 : t < 13 ? 1 : t < 20 ? randomInt(rand, 1, 2) : randomInt(rand, 2, 3),
            fill: Math.min(0.15 + (t - 6) * 0.006, 0.3),
            river: level === 22 || (level > 22 && rand() < 0.4),
        };
    }

    // Patterns for Repeat levels: the cards inside the Repeat, how many times, and the levels
    const PATTERNS = [
        { body: 'F', n: [4, 7], from: 15, to: 17 }, // straight: just for learning the card
        { body: 'FLFR', n: [2, 4], from: 16 }, // stairs
        { body: 'FRFL', n: [2, 4], from: 16 },
        { body: 'FFFR', n: [2, 3], from: 17 }, // around the sides of a square
        { body: 'FFFL', n: [2, 3], from: 17 },
        { body: 'FFR', n: [3, 3], from: 20 },
        { body: 'FFL', n: [3, 3], from: 20 },
        { body: 'FFLFFR', n: [2, 3], from: 23 }, // big stairs
        { body: 'FFRFFL', n: [2, 3], from: 23 },
        { body: 'FRFFL', n: [2, 3], from: 26 },
        { body: 'FLFFR', n: [2, 3], from: 26 },
    ];

    // ---------- Making levels ----------

    function fillThings(b, rand, rate, keep) {
        for (let cell = 0; cell < b.cols * b.rows; cell++) {
            if (!keep.has(cell) && !b.blocks[cell] && b.ramps[cell] === undefined && rand() < rate) {
                b.blocks[cell] = pickThing(rand);
            }
        }
    }

    const freeCells = (b, avoid) => {
        const cells = [];
        for (let cell = 0; cell < b.cols * b.rows; cell++) {
            if (!b.blocks[cell] && b.ramps[cell] === undefined && !avoid.has(cell)) {
                cells.push(cell);
            }
        }
        return cells;
    };

    // Walks a list of cards from the start on an empty board: the squares it crosses (never
    // the same one twice), or null if it leaves the mat or crosses itself
    function trace(b, cards, start, dir) {
        const cells = [start];
        let cell = start;
        for (const t of cards) {
            if (t === 'L') {
                dir = turnLeft(dir);
            } else if (t === 'R') {
                dir = turnRight(dir);
            } else {
                cell = ahead(b, cell, dir);
                if (cell < 0 || cells.includes(cell)) {
                    return null;
                }
                cells.push(cell);
            }
        }
        return cells;
    }

    function makeStraight(p, rand) {
        const b = emptyBoard(p.cols, p.rows);
        b.dir = p.len === 3 ? UP : randomInt(rand, 0, 3);
        const across = randomInt(rand, 0, (b.dir % 2 ? p.rows : p.cols) - 1);
        const back = [p.rows - 1, 0, 0, p.cols - 1][b.dir]; // the edge the car starts from
        b.start = b.dir % 2 ? across * b.cols + back : back * b.cols + across;
        b.goal = ahead(b, b.start, b.dir, p.len);
        const cells = trace(b, 'F'.repeat(p.len), b.start, b.dir);
        fillThings(b, rand, 0.12, new Set(cells));
        return b;
    }

    function makeTurn(p, rand) {
        for (let tries = 0; tries < 500; tries++) {
            const b = emptyBoard(p.cols, p.rows);
            b.dir = p.dir;
            const a = randomInt(rand, 1, 3), c = randomInt(rand, 1, 3);
            const cards = 'F'.repeat(a) + (p.turn || pick(rand, ['L', 'R'])) + 'F'.repeat(c);
            b.start = randomInt(rand, 0, b.cols * b.rows - 1);
            const cells = trace(b, cards, b.start, b.dir);
            if (!cells) {
                continue;
            }
            b.goal = cells[cells.length - 1];
            fillThings(b, rand, 0.15, new Set(cells));
            const way = solve(b);
            if (way && way.length === cards.length) {
                return b;
            }
        }
        return null;
    }

    // A river right across the mat, with a ramp or two to jump it. Squares that have to stay
    // clear (the run-up to each ramp and where it lands) go in `keep`.
    function addRiver(b, rand, keep) {
        const vertical = rand() < 0.5;
        const across = vertical ? b.cols : b.rows;
        const along = vertical ? b.rows : b.cols;
        if (across < 5) {
            return false;
        }
        const c = randomInt(rand, 2, across - 3);
        const at = (i, j) => vertical ? j * b.cols + i : i * b.cols + j;
        for (let j = 0; j < along; j++) {
            b.blocks[at(c, j)] = 'water';
        }
        const forward = vertical ? RIGHT : DOWN, backward = vertical ? LEFT : UP;
        const used = [];
        const count = rand() < 0.5 ? 1 : 2;
        let firstWay = rand() < 0.5;
        for (let k = 0; k < count; k++) {
            const options = [];
            for (let j = 0; j < along; j++) {
                if (used.every(u => Math.abs(u - j) >= 2)) {
                    options.push(j);
                }
            }
            if (!options.length) {
                break;
            }
            const j = pick(rand, options);
            used.push(j);
            const goesForward = k === 0 ? firstWay : rand() < 0.75 ? !firstWay : firstWay;
            if (goesForward) {
                b.ramps[at(c - 1, j)] = forward;
                keep.add(at(c - 2, j)).add(at(c + 1, j));
            } else {
                b.ramps[at(c + 1, j)] = backward;
                keep.add(at(c + 2, j)).add(at(c - 1, j));
            }
        }
        return true;
    }

    function makePlain(p, rand, slack) {
        const len = [p.len[0] - slack, p.len[1] + slack];
        const turns = [p.turns[0] - (slack ? 1 : 0), p.turns[1] + (slack ? 1 : 0)];
        for (let tries = 0; tries < 1500; tries++) {
            const b = emptyBoard(p.cols, p.rows);
            const keep = new Set();
            if (p.river && !addRiver(b, rand, keep)) {
                return null;
            }
            const open = freeCells(b, keep);
            b.start = pick(rand, open);
            b.dir = randomInt(rand, 0, 3);
            const far = open.filter(cell => distance(b, cell, b.start) >= Math.min(3, len[0]));
            if (!far.length) {
                continue;
            }
            b.goal = pick(rand, far);
            keep.add(b.start).add(b.goal);
            fillThings(b, rand, p.fill, keep);
            const spots = freeCells(b, keep).filter(cell => distance(b, cell, b.start) >= 2);
            for (let i = 0; i < p.stars && spots.length; i++) {
                b.stars.push(spots.splice(Math.floor(rand() * spots.length), 1)[0]);
            }
            const way = solve(b);
            if (!way || way.length < len[0] || way.length > len[1]) {
                continue;
            }
            const n = turnsIn(way);
            if (n < turns[0] || n > turns[1]) {
                continue;
            }
            if (p.river && !run(b, fromText(way.join(''))).trace.some(step => step.how === 'jump')) {
                continue;
            }
            return b;
        }
        return null;
    }

    function makeRepeat(p, rand) {
        for (let tries = 0; tries < 3000; tries++) {
            const pattern = pick(rand, p.patterns);
            const n = randomInt(rand, pattern.n[0], pattern.n[1]);
            const prefix = p.prefix && rand() < 0.5 ? pick(rand, ['F', 'R', 'L', 'FR', 'FL', 'RF', 'LF']) : '';
            const suffix = p.suffix && rand() < 0.5 ? pick(rand, ['F', 'FF', 'RF', 'LF']) : '';
            const program = [...fromText(prefix), { t: 'rep', n, body: fromText(pattern.body) }, ...fromText(suffix)];
            const b = emptyBoard(p.cols, p.rows);
            b.start = randomInt(rand, 0, b.cols * b.rows - 1);
            b.dir = randomInt(rand, 0, 3);
            const cards = unroll(program).map(step => step.t);
            const cells = trace(b, cards, b.start, b.dir);
            if (!cells || cells.length < 4) {
                continue;
            }
            b.goal = cells[cells.length - 1];
            // Stars where each round of the pattern ends, so they show the pattern
            if (p.stars) {
                const ends = [];
                let cell = b.start, dir = b.dir;
                fromText(prefix).forEach(card => {
                    const r = drive(b, { cell, dir, got: 0 }, card.t);
                    cell = r.st.cell;
                    dir = r.st.dir;
                });
                for (let k = 0; k < n - 1; k++) {
                    pattern.body.split('').forEach(t => {
                        if (t === 'L') {
                            dir = turnLeft(dir);
                        } else if (t === 'R') {
                            dir = turnRight(dir);
                        } else {
                            cell = ahead(b, cell, dir);
                        }
                    });
                    if (cell !== b.start && cell !== b.goal && !ends.includes(cell)) {
                        ends.push(cell);
                    }
                }
                b.stars = ends.slice(0, Math.min(p.stars, MAX_STARS));
            }
            fillThings(b, rand, p.fill, new Set(cells));
            b.limit = slots(program) + 1;
            const way = solve(b);
            if (!way || way.length <= b.limit) {
                continue; // plain cards would fit: no need for a Repeat
            }
            if (run(b, program).end !== 'win') {
                continue;
            }
            b.intended = program;
            b.route = cards;
            return b;
        }
        return null;
    }

    // Level `level` for a player (salt: a random number saved on the device, so each player
    // gets their own boards, but the same level always comes out the same for them)
    function makeLevel(level, salt = 0) {
        const rand = seeded(hash('car-coder', level, salt));
        const p = plan(level, rand);
        let b = null;
        if (p.kind === 'straight') {
            b = makeStraight(p, rand);
        } else if (p.kind === 'turn') {
            b = makeTurn(p, rand);
        } else if (p.kind === 'repeat') {
            b = makeRepeat(p, rand);
        } else {
            for (let slack = 0; !b && slack <= 3; slack++) {
                b = makePlain(p, rand, slack);
            }
            if (!b && p.river) {
                b = makePlain(Object.assign({}, p, { river: false }), rand, 2);
            }
        }
        if (!b) {
            // Nothing fit (never seen in testing): a simpler level so there's always one
            return Object.assign(makeLevel(Math.max(6, Math.min(level - 1, 14)), salt + 1), { level, fallback: true });
        }
        const best = solve(b);
        return Object.assign(b, {
            level,
            kind: p.kind,
            cards: p.cards,
            limit: b.limit || null,
            best: best.length, // fewest cards with no repeats
            route: b.route || best, // the way the hints show
            bestSlots: b.intended ? slots(b.intended) : best.length,
        });
    }

    global.CarCoderEngine = {
        UP, RIGHT, DOWN, LEFT, DX, DY, MAX_CARDS, MAX_STARS, PATTERNS,
        seeded, hash, ahead, startState, allStars, drive, unroll, slots, fromText, run, solve, turnsIn,
        firstWrong, routeCells, plan, makeLevel,
    };
})(typeof window !== 'undefined' ? window : globalThis);

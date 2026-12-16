/*
 * Switching Yard's puzzles (the game itself is switching-yard.js): the yard, the order cards,
 * a solver that finds the fewest trips, and the "physics" the game drives with, one car length
 * at a time.
 *
 * There's no page code in here, so the same file runs in node, where
 * tools/switching-yard-check.js makes thousands of levels and plays every one through.
 *
 * THE YARD. The engine lives on the long track on the left. A fan of switches leads from it to
 * the tracks on the right, each ending at a bumper; track 0 is the station. The engine pushes
 * its cars ahead of it (to the right), and couples up by itself when it bumps into a car. The
 * long track holds the engine plus `pull` cars, which is as many as it can take back clear of
 * the switches.
 *
 * THE MODEL. Whenever the engine is back on the long track, the yard is a list of strings, one
 * character per car: [train, track 0, track 1, ...]. The train is read from the engine outward
 * and each track from the switches to the bumper, so both read left to right on the screen. A
 * trip into a track joins the train and the track's cars into one line, and the engine keeps
 * the first `keep` of them: keep fewer than it brought to leave cars, more to take some. Cars
 * on the order card get a letter each (A, B, C, ... by label, so two cars with the same label
 * are interchangeable) and spare cars are all '.', since it never matters which spare is where.
 */
(function (global) {
    'use strict';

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

    function shuffle(rand, list) {
        const out = list.slice();
        for (let i = out.length - 1; i > 0; i--) {
            const j = Math.floor(rand() * (i + 1));
            [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
    }

    // ---------- The tracks ----------

    // Each track has a building at its far end, which is what hints call it ("the barn track")
    const TRACKS = [
        { id: 'station', name: 'station' },
        { id: 'barn', name: 'barn' },
        { id: 'tower', name: 'water tower' },
        { id: 'shed', name: 'coal shed' },
    ];
    const STATION = 0;
    const THROAT = 3; // car lengths of switches between the long track and the tracks

    // ---------- The level ladder ----------
    //
    // to: the last level of the step. caps: how many cars each track holds, station first.
    // pull: cars the engine can pull. cars: cars in the yard. order: cars on the order card.
    // band: the fewest trips a level may take [min, max] (from, to over the step's levels).

    const LADDER = [
        { to: 2, caps: [2, 2], pull: 1, cars: 1, order: 1, band: [[2, 2], [2, 2]], emptyStation: true },
        { to: 5, caps: [2, 2, 2], pull: 2, cars: 2, order: 2, band: [[3, 3], [3, 4]], emptyStation: true },
        { to: 10, caps: [3, 3, 2], pull: 2, cars: 3, order: 3, band: [[3, 5], [4, 6]], emptyStation: true },
        { to: 15, caps: [4, 2, 2, 2], pull: 2, cars: 'order', order: [3, 4], band: [[4, 6], [5, 8]] },
        { to: 25, caps: [4, 3, 3, 2], pull: 3, cars: [5, 6], order: [3, 4], band: [[5, 8], [6, 10]] },
        // The Inglenook: a classic model railroad puzzle. Five of eight cars make the train.
        { to: 40, caps: [5, 3, 3], pull: 3, cars: [7, 8], order: [4, 5], band: [[6, 10], [8, 13]] },
        { to: Infinity, caps: [5, 3, 3], pull: 3, cars: 8, order: 5, band: [[8, 14], [8, 14]] },
    ];

    // Order cards from that level on, and how often each turns up. A new kind gets its first
    // level on purpose (FIRST), so its "New!" panel turns up on time.
    const KINDS = [
        { from: 1, weights: { color: 1, number: 1 } },
        { from: 6, weights: { word: 9, number: 6, color: 4 } },
        { from: 11, weights: { word: 9, number: 4, countdown: 3, color: 4 } },
        { from: 16, weights: { word: 8, number: 2, countdown: 2, by2: 2, by5: 2, by10: 2, color: 3 } },
    ];
    const FIRST = { 1: 'color', 2: 'number', 3: 'number', 4: 'color', 6: 'word', 7: 'number', 11: 'countdown', 16: 'by2', 19: 'by10', 22: 'by5' };
    // Word cards use the easy list for that length until this level, then the harder one
    const HARD_FROM = { 3: 14, 4: 21, 5: 41 };

    function stepFor(level) {
        return LADDER.find(step => level <= step.to);
    }

    // What a level will be like: worked out from the level and the player alone, quickly, so a
    // word card can count how many word levels came before it (see wordFor)
    function planFor(level, salt) {
        const rand = seeded(hash('plan', level, salt));
        const step = stepFor(level);
        const index = LADDER.indexOf(step);
        const first = index ? LADDER[index - 1].to + 1 : 1;
        const along = step.to === Infinity ? 1 : (level - first) / Math.max(1, step.to - first);
        const choose = value => Array.isArray(value) ? randomInt(rand, value[0], value[value.length - 1]) : value;
        const order = choose(step.order);
        const cars = step.cars === 'order' ? order : Math.max(order, choose(step.cars));
        const band = [0, 1].map(k => Math.round(step.band[0][k] + (step.band[1][k] - step.band[0][k]) * along));
        let kind = FIRST[level];
        if (!kind) {
            const weights = KINDS.filter(k => k.from <= level).pop().weights;
            const total = Object.values(weights).reduce((a, b) => a + b, 0);
            let roll = rand() * total;
            kind = Object.keys(weights).find(k => (roll -= weights[k]) < 0) || 'number';
        }
        // A word needs a real word that long; counting by 10s up to 90 is fine for 5 cars
        if (kind === 'word' && order < 3) {
            kind = 'number';
        }
        return { level, caps: step.caps, pull: step.pull, cars, order, band, kind, emptyStation: !!step.emptyStation };
    }

    // ---------- Order cards ----------

    const RAINBOW = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];
    const OTHER_COLORS = ['pink', 'brown', 'black', 'white'];
    const COUNTING = { number: [1, 9, 1], countdown: [1, 9, 1], by2: [2, 20, 2], by5: [5, 50, 5], by10: [10, 90, 10] };
    const SPARE_LETTERS = 'bcdfghjklmnprstvwz';

    function wordsFor(length, level) {
        const lists = (global.SWITCHING_YARD_WORDS || {})[length];
        const tier = level >= HARD_FROM[length] ? 'hard' : 'easy';
        return { tier, list: lists ? lists[tier] : [] };
    }

    // A player sees every word in a list once, in their own shuffled order, before any repeats
    function wordFor(plan, salt) {
        const { tier, list } = wordsFor(plan.order, plan.level);
        let before = 0;
        for (let m = 1; m < plan.level; m++) {
            const p = planFor(m, salt);
            if (p.kind === 'word' && p.order === plan.order && wordsFor(p.order, m).tier === tier) {
                before++;
            }
        }
        const deck = shuffle(seeded(hash('deck', plan.order, tier, salt)), list);
        const round = Math.floor(before / deck.length);
        // Each time round the deck, a new shuffle (so the same word doesn't come right after)
        const order = round ? shuffle(seeded(hash('deck', plan.order, tier, salt, round)), list) : deck;
        return order[before % order.length];
    }

    function makeOrder(plan, salt, rand) {
        const n = plan.order;
        if (plan.kind === 'word') {
            const word = wordFor(plan, salt);
            if (word) {
                return { kind: 'word', labels: word.split(''), word };
            }
        }
        if (plan.kind === 'color') {
            const start = randomInt(rand, 0, RAINBOW.length - n);
            return { kind: 'color', labels: RAINBOW.slice(start, start + n) };
        }
        const kind = COUNTING[plan.kind] ? plan.kind : 'number';
        const [lo, hi, by] = COUNTING[kind];
        const steps = (hi - lo) / by + 1;
        const start = randomInt(rand, 0, steps - n);
        let labels = Array.from({ length: n }, (_, i) => String(lo + (start + i) * by));
        if (kind === 'countdown') {
            labels = labels.reverse();
        }
        return { kind, labels };
    }

    function sparesFor(order, count, rand) {
        let pool;
        if (order.kind === 'word') {
            pool = SPARE_LETTERS.split('').filter(ch => !order.labels.includes(ch));
        } else if (order.kind === 'color') {
            pool = RAINBOW.concat(OTHER_COLORS).filter(c => !order.labels.includes(c));
        } else {
            const [lo, hi, by] = COUNTING[order.kind];
            pool = [];
            for (let v = lo; v <= hi; v += by) {
                if (!order.labels.includes(String(v))) {
                    pool.push(String(v));
                }
            }
        }
        return shuffle(rand, pool).slice(0, count);
    }

    // Letters shuffled into the tracks can't be allowed to spell something rude by chance
    const RUDE = ['ass', 'sex', 'fuk', 'fuc', 'fck', 'sht', 'shit', 'cum', 'tit', 'dic', 'dik', 'cok', 'cnt',
        'fag', 'nig', 'kkk', 'pis', 'pee', 'poo', 'die', 'kil', 'rap', 'hoe', 'gay', 'jiz', 'wtf', 'bum', 'fat',
        'xxx', 'dam', 'hel', 'crap', 'slut', 'whor', 'bich', 'btch', 'porn', 'nazi', 'twat', 'wank', 'dumb',
        'ugly', 'turd', 'puke', 'barf', 'gun', 'kys', 'butt', 'pen1s', 'boob', 'hate', 'stfu', 'suk', 'suck'];
    const rude = text => RUDE.some(word => text.includes(word));

    // ---------- The solver ----------

    // Every trip from a yard (the engine on the long track): which track, and how many cars
    // the engine keeps of the train plus that track's cars
    function trips(yard, state) {
        const out = [];
        const train = state[0];
        yard.caps.forEach((cap, t) => {
            const both = train + state[1 + t];
            for (let keep = Math.max(0, both.length - cap); keep <= Math.min(yard.pull, both.length); keep++) {
                if (keep !== train.length) {
                    const next = state.slice();
                    next[0] = both.slice(0, keep);
                    next[1 + t] = both.slice(keep);
                    out.push({ track: t, keep, next });
                }
            }
        });
        return out;
    }

    // Yards one trip away, as keys ("train/track 0/track 1/...")
    function neighbours(yard, key, out) {
        const parts = key.split('/');
        const train = parts[0];
        for (let t = 0; t < yard.caps.length; t++) {
            const was = parts[1 + t];
            const both = train + was;
            const hi = Math.min(yard.pull, both.length);
            for (let keep = Math.max(0, both.length - yard.caps[t]); keep <= hi; keep++) {
                if (keep !== train.length) {
                    parts[0] = both.slice(0, keep);
                    parts[1 + t] = both.slice(keep);
                    out.push(parts.join('/'));
                }
            }
            parts[0] = train;
            parts[1 + t] = was;
        }
        return out;
    }

    // Every finished yard: the order card on the station track, and the spare cars (the only
    // ones left, all '.') anywhere else they fit
    function finishedYards(yard, start, goal) {
        const spares = start.join('').split('.').length - 1;
        const room = [yard.pull].concat(yard.caps.map((cap, t) => t === STATION ? 0 : cap));
        const out = [];
        (function place(i, left, parts) {
            if (i === room.length) {
                if (!left) {
                    const done = parts.slice();
                    done[1 + STATION] = goal;
                    out.push(done.join('/'));
                }
                return;
            }
            for (let k = 0; k <= Math.min(left, room[i]); k++) {
                parts.push('.'.repeat(k));
                place(i + 1, left - k, parts);
                parts.pop();
            }
        })(0, spares, []);
        return out;
    }

    // The trip that turns one yard into the next (they differ in the train and one track)
    function tripBetween(a, b) {
        const from = a.split('/');
        const to = b.split('/');
        const track = from.findIndex((part, i) => i > 0 && part !== to[i]) - 1;
        return { track, keep: to[0].length };
    }

    // The fewest trips from a yard to the order card on the station track. It searches out
    // from the start and back from every finished yard at once, a ring of trips at a time,
    // until the two meet (every trip can be undone by another, so that works). Returns
    // { length, path: [{ track, keep }] }, or null if it can't be done.
    function solve(yard, start, goal, maxStates = 400000) {
        if (start[1 + STATION] === goal) {
            return { length: 0, path: [] };
        }
        const startKey = start.join('/');
        const ends = finishedYards(yard, start, goal);
        // key -> the key it was reached from, one ring closer to its own side
        const sides = [new Map([[startKey, null]]), new Map(ends.map(key => [key, null]))];
        const depth = [new Map([[startKey, 0]]), new Map(ends.map(key => [key, 0]))];
        const rings = [[startKey], ends];
        while (rings[0].length && rings[1].length) {
            const s = rings[0].length <= rings[1].length ? 0 : 1;
            const mine = sides[s];
            const theirs = sides[1 - s];
            const next = [];
            let meet = null;
            for (const key of rings[s]) {
                const d = depth[s].get(key) + 1;
                for (const near of neighbours(yard, key, [])) {
                    if (mine.has(near)) {
                        continue;
                    }
                    mine.set(near, key);
                    depth[s].set(near, d);
                    next.push(near);
                    if (theirs.has(near)) {
                        const total = d + depth[1 - s].get(near);
                        if (!meet || total < meet.total) {
                            meet = { key: near, total };
                        }
                    }
                }
            }
            if (meet) {
                const keys = [];
                for (let k = meet.key; k !== null; k = sides[0].get(k)) {
                    keys.unshift(k);
                }
                for (let k = sides[1].get(meet.key); k !== null; k = sides[1].get(k)) {
                    keys.push(k);
                }
                const path = keys.slice(1).map((key, i) => tripBetween(keys[i], key));
                return { length: path.length, path };
            }
            rings[s] = next;
            if (sides[0].size + sides[1].size > maxStates) {
                return null;
            }
        }
        return null;
    }

    // ---------- Making a level ----------

    const LOOKS = ['box', 'hopper', 'tank'];
    const BODIES = ['#e8443a', '#2f7cf6', '#25a55f', '#f39a1e', '#8b5cf6', '#e2559b', '#14a3a8', '#c8862a'];

    function makeLevel(level, salt) {
        const plan = planFor(level, salt);
        const rand = seeded(hash('level', level, salt));
        const order = makeOrder(plan, salt, rand);
        const n = order.labels.length;
        const spares = sparesFor(order, plan.cars - n, rand);
        const symbols = {};
        order.labels.forEach(label => {
            if (!(label in symbols)) {
                symbols[label] = String.fromCharCode(65 + Object.keys(symbols).length);
            }
        });
        const bodies = shuffle(rand, BODIES);
        const cars = order.labels.concat(spares).map((label, id) => ({
            id,
            label,
            sym: id < n ? symbols[label] : '.',
            spare: id >= n,
            look: pick(rand, LOOKS),
            body: order.kind === 'color' ? label : bodies[id % bodies.length],
        }));
        const goal = order.labels.map(label => symbols[label]).join('');
        const yard = { caps: plan.caps, pull: plan.pull };
        const syms = ids => ids.map(id => cars[id].sym).join('');

        let best = null;
        const miss = found => found < plan.band[0] ? plan.band[0] - found : found > plan.band[1] ? found - plan.band[1] : 0;
        for (let tries = 0; tries < 80; tries++) {
            // Shuffle the cars into the tracks, as full as each one allows
            const tracks = plan.caps.map(() => []);
            for (const car of shuffle(rand, cars)) {
                const room = plan.caps.map((cap, t) => t === STATION && plan.emptyStation ? 0 : cap - tracks[t].length);
                const total = room.reduce((a, b) => a + b, 0);
                let roll = rand() * total;
                const t = room.findIndex(r => (roll -= r) < 0);
                tracks[t].push(car.id);
            }
            if (order.kind === 'word' && tracks.some(ids => rude(ids.map(id => cars[id].label).join('')))) {
                continue;
            }
            const start = [''].concat(tracks.map(syms));
            if (start[1 + STATION] === goal) {
                continue;
            }
            const way = solve(yard, start, goal);
            if (!way) {
                continue;
            }
            if (!best || miss(way.length) < miss(best.way.length)) {
                best = { tracks, way };
            }
            if (!miss(way.length)) {
                break;
            }
        }
        return {
            level,
            plan,
            order,
            cars,
            goal,
            yard,
            start: best.tracks,
            best: best.way.length,
            way: best.way.path,
            inBand: !miss(best.way.length),
        };
    }

    // ---------- The physics: driving one car length at a time ----------
    //
    // With the switches set to track t, the engine's path is the long track (slots 0 to
    // long-1), then the switches (THROAT slots), then track t (its cap slots, ending at the
    // bumper). The engine is at slot p and its cars are at p+1, p+2, ... The cars left in a
    // track are always packed up against its bumper, because the engine can only uncouple
    // once it has pushed everything right up to the bumper.

    const longTrack = board => board.yard.pull + 1;
    const bumperSlot = (board, t) => longTrack(board) + THROAT + board.yard.caps[t] - 1;

    function startYard(board) {
        return { sw: STATION, p: 0, train: [], parked: board.start.map(ids => ids.slice()) };
    }

    const copyYard = y => ({ sw: y.sw, p: y.p, train: y.train.slice(), parked: y.parked.map(ids => ids.slice()) });
    const front = y => y.p + y.train.length;
    // Everything is on the long track, clear of the switches
    const clear = (board, y) => front(y) <= longTrack(board) - 1;
    const lastFree = (board, y) => bumperSlot(board, y.sw) - y.parked[y.sw].length;

    function setSwitch(board, y, t) {
        if (!clear(board, y) || t < 0 || t >= board.yard.caps.length) {
            return false;
        }
        y.sw = t;
        return true;
    }

    // One car length to the right. Couples up when it bumps into cars in the track.
    function driveRight(board, y) {
        const parked = y.parked[y.sw];
        if (front(y) < lastFree(board, y)) {
            y.p++;
            if (front(y) === lastFree(board, y) && parked.length) {
                y.train = y.train.concat(parked);
                y.parked[y.sw] = [];
                return { moved: true, coupled: true };
            }
            return { moved: true, bumper: front(y) === bumperSlot(board, y.sw) };
        }
        if (parked.length) {
            // Already touching the cars it just left: bump them and couple up again
            y.train = y.train.concat(parked);
            y.parked[y.sw] = [];
            return { moved: false, coupled: true };
        }
        return { moved: false, bumper: true };
    }

    // One car length to the left, until the engine reaches the end of the long track
    function driveLeft(board, y) {
        if (y.p > 0) {
            y.p--;
            return { moved: true, clear: clear(board, y) };
        }
        return { moved: false, clear: clear(board, y) };
    }

    const atBumper = (board, y) => !y.parked[y.sw].length && front(y) === bumperSlot(board, y.sw);

    // Where the train can be uncoupled: the number of cars the engine keeps. Only once it's up
    // against the bumper, and only where the cars left behind fit inside the track.
    function hooks(board, y) {
        if (!atBumper(board, y)) {
            return [];
        }
        const n = y.train.length;
        const out = [];
        for (let keep = Math.max(0, n - board.yard.caps[y.sw]); keep < n; keep++) {
            out.push(keep);
        }
        return out;
    }

    function uncouple(board, y, keep) {
        if (!hooks(board, y).includes(keep)) {
            return false;
        }
        y.parked[y.sw] = y.train.slice(keep);
        y.train = y.train.slice(0, keep);
        return true;
    }

    const modelOf = (board, y) => [y.train.map(id => board.cars[id].sym).join('')]
        .concat(y.parked.map(ids => ids.map(id => board.cars[id].sym).join('')));
    const won = (board, y) => y.parked[STATION].map(id => board.cars[id].sym).join('') === board.goal;

    // The next trip on a shortest way from here (the engine has to be on the long track)
    function nextTrip(board, y) {
        if (won(board, y)) {
            return null;
        }
        const way = solve(board.yard, modelOf(board, y), board.goal);
        return way && way.path.length ? Object.assign({ left: way.length }, way.path[0]) : null;
    }

    // Plays one trip with the game's own controls, for the checker and for the "do it for
    // me" hint: set the switch, drive in to the bumper, uncouple, drive back. Returns the
    // steps it took, or null if the physics wouldn't allow it.
    function playTrip(board, y, trip) {
        const steps = [];
        while (!clear(board, y)) {
            if (!driveLeft(board, y).moved) {
                return null;
            }
            steps.push('left');
        }
        if (y.sw !== trip.track) {
            setSwitch(board, y, trip.track);
            steps.push('switch');
        }
        while (driveRight(board, y).moved) {
            steps.push('right');
        }
        if (!atBumper(board, y)) {
            return null;
        }
        if (trip.keep < y.train.length) {
            if (!uncouple(board, y, trip.keep)) {
                return null;
            }
            steps.push('uncouple');
        }
        if (won(board, y)) {
            return steps;
        }
        while (driveLeft(board, y).moved) {
            steps.push('left');
        }
        return clear(board, y) ? steps : null;
    }

    global.SwitchingYardEngine = {
        TRACKS, STATION, THROAT, LADDER, RAINBOW, OTHER_COLORS, HARD_FROM, FIRST,
        seeded, hash, planFor, wordFor, makeOrder, rude, trips, solve, makeLevel,
        longTrack, bumperSlot, startYard, copyYard, front, clear, setSwitch, driveRight, driveLeft,
        atBumper, hooks, uncouple, modelOf, won, nextTrip, playTrip,
    };
})(typeof window !== 'undefined' ? window : globalThis);

// Makes thousands of Switching Yard levels and plays every one: run it after changing
// resources/js/switching-yard-engine.js or switching-yard-words.js with
//     node tools/switching-yard-check.js [levels] [players]
// For each level it prints the fewest trips, how many landed outside their band and how long
// levels take to make, and it exits with an error if any level can't be played to the end
// with the game's own controls, or a word list has a problem.
global.window = globalThis;
require('../resources/js/switching-yard-words.js');
require('../resources/js/switching-yard-engine.js');
const E = globalThis.SwitchingYardEngine;
const WORDS = globalThis.SWITCHING_YARD_WORDS;

const LEVELS = Number(process.argv[2]) || 50;
const PLAYERS = Number(process.argv[3]) || 100;
let problems = 0;
const fail = (where, why) => {
    problems++;
    if (problems <= 25) {
        console.log(`${where}: ${why}`);
    }
};

// ---------- The word lists ----------
const everyWord = new Map();
for (const [length, tiers] of Object.entries(WORDS)) {
    for (const [tier, list] of Object.entries(tiers)) {
        list.forEach(word => {
            if (word.length !== Number(length) || !/^[a-z]+$/.test(word)) {
                fail(`words ${length} ${tier}`, `"${word}" doesn't belong`);
            }
            if (everyWord.has(word)) {
                fail(`words ${length} ${tier}`, `"${word}" is also in ${everyWord.get(word)}`);
            }
            everyWord.set(word, `${length} ${tier}`);
        });
        console.log(`words ${length} ${tier}: ${list.length}`);
    }
}

// ---------- The levels ----------
const seenWords = {};
for (let level = 1; level <= LEVELS; level++) {
    const stats = { ms: 0, slowest: 0, best: [], outside: 0, kinds: {} };
    for (let salt = 1; salt <= PLAYERS; salt++) {
        const where = `level ${level} player ${salt}`;
        const t0 = process.hrtime.bigint();
        const b = E.makeLevel(level, salt);
        const ms = Number(process.hrtime.bigint() - t0) / 1e6;
        stats.ms += ms;
        stats.slowest = Math.max(stats.slowest, ms);
        stats.best.push(b.best);
        stats.kinds[b.order.kind] = (stats.kinds[b.order.kind] || 0) + 1;
        if (!b.inBand) {
            stats.outside++;
        }
        if (b.order.labels.length !== b.plan.order || b.cars.length !== b.plan.cars) {
            fail(where, 'wrong number of cars');
        }
        if (b.order.labels.length > b.yard.caps[E.STATION]) {
            fail(where, 'the order card is longer than the station track');
        }
        if (b.order.kind === 'word') {
            if (!everyWord.has(b.order.word)) {
                fail(where, `"${b.order.word}" isn't in a word list`);
            }
            const key = `${salt} ${b.order.word}`;
            seenWords[key] = (seenWords[key] || 0) + 1;
            if (b.start.some(ids => E.rude(ids.map(id => b.cars[id].label).join('')))) {
                fail(where, 'rude letters in a track');
            }
        }
        if (b.start.some((ids, t) => ids.length > b.yard.caps[t])) {
            fail(where, 'a track starts too full');
        }
        let y = E.startYard(b);
        if (E.won(b, y)) {
            fail(where, 'already done at the start');
            continue;
        }
        // The hint's first trip is on a shortest way
        const first = E.nextTrip(b, y);
        if (!first || first.left !== b.best) {
            fail(where, 'the hint disagrees with the fewest trips');
        }
        // Play the shortest way with the game's controls, checking the yard against the model
        let model = E.modelOf(b, y);
        for (let i = 0; i < b.way.length; i++) {
            const trip = b.way[i];
            const steps = E.playTrip(b, y, trip);
            if (!steps) {
                fail(where, `trip ${i + 1} (track ${trip.track}, keep ${trip.keep}) can't be driven`);
                break;
            }
            const both = model[0] + model[1 + trip.track];
            const expected = model.slice();
            expected[0] = both.slice(0, trip.keep);
            expected[1 + trip.track] = both.slice(trip.keep);
            model = E.modelOf(b, y);
            if (model.join('/') !== expected.join('/')) {
                fail(where, `trip ${i + 1} left the yard as ${model.join('/')}, not ${expected.join('/')}`);
                break;
            }
            if (y.parked.some((ids, t) => ids.length > b.yard.caps[t]) || y.train.length > b.yard.pull) {
                fail(where, `trip ${i + 1} overfilled something`);
            }
            if (E.won(b, y) !== (i === b.way.length - 1)) {
                fail(where, `trip ${i + 1}: won ${E.won(b, y)}`);
                break;
            }
        }
        // And the "do it for me" hint can finish the level from the start
        y = E.startYard(b);
        let guard = 0;
        while (!E.won(b, y) && guard++ < 40) {
            const trip = E.nextTrip(b, y);
            if (!trip || !E.playTrip(b, y, trip)) {
                fail(where, 'the hints got stuck');
                break;
            }
        }
        if (guard !== b.best) {
            fail(where, `the hints took ${guard} trips, not ${b.best}`);
        }
    }
    const avg = list => (list.reduce((a, b) => a + b, 0) / list.length).toFixed(1);
    const b = E.makeLevel(level, 1);
    console.log(`L${String(level).padStart(2)} band ${b.plan.band.join('-').padEnd(5)} trips ${Math.min(...stats.best)}-${Math.max(...stats.best)} (avg ${avg(stats.best)})` +
        `  outside ${String(stats.outside).padStart(3)}  ms avg ${(stats.ms / PLAYERS).toFixed(1)} max ${stats.slowest.toFixed(0)}  ` +
        Object.entries(stats.kinds).map(([k, n]) => `${k}:${n}`).join(' '));
}
const repeats = Object.values(seenWords).filter(n => n > 1).length;
console.log(`word repeats for a player within ${LEVELS} levels: ${repeats}`);
if (repeats) {
    fail('words', 'a player saw the same word twice');
}
console.log(problems ? `${problems} problems` : 'all levels OK');
process.exit(problems ? 1 : 0);

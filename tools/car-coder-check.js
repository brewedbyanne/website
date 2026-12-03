// Makes thousands of Car Coder levels and checks every one: run it after changing
// resources/js/car-coder-engine.js with   node tools/car-coder-check.js [levels] [players]
// It prints how long levels take to make and what they're like, and exits with an error if
// any level can't be finished the way it's meant to be.
require('../resources/js/car-coder-engine.js');
const E = globalThis.CarCoderEngine;

const LEVELS = Number(process.argv[2]) || 60;
const PLAYERS = Number(process.argv[3]) || 200;
let problems = 0;
const fail = (level, salt, why) => {
    problems++;
    if (problems <= 20) {
        console.log(`level ${level} player ${salt}: ${why}`);
    }
};

for (let level = 1; level <= LEVELS; level++) {
    const stats = { ms: 0, slowest: 0, best: [], turns: [], stars: 0, river: 0, fallback: 0, kinds: {} };
    for (let salt = 0; salt < PLAYERS; salt++) {
        const t0 = process.hrtime.bigint();
        const b = E.makeLevel(level, salt);
        const ms = Number(process.hrtime.bigint() - t0) / 1e6;
        stats.ms += ms;
        stats.slowest = Math.max(stats.slowest, ms);
        stats.kinds[b.kind] = (stats.kinds[b.kind] || 0) + 1;
        if (b.fallback) {
            stats.fallback++;
        }
        const way = E.solve(b);
        if (!way) {
            fail(level, salt, 'no way to the flag');
            continue;
        }
        if (b.blocks[b.start] || b.blocks[b.goal] || b.start === b.goal || b.ramps[b.start] !== undefined || b.ramps[b.goal] !== undefined) {
            fail(level, salt, 'start or flag on something');
        }
        if (b.stars.length > E.MAX_STARS || b.stars.some(c => b.blocks[c] || c === b.goal || c === b.start || b.ramps[c] !== undefined)) {
            fail(level, salt, 'bad star');
        }
        // The shortest way works when it's played as cards
        if (E.run(b, E.fromText(way.join(''))).end !== 'win') {
            fail(level, salt, 'shortest way does not win when run');
        }
        if (E.run(b, E.fromText(b.route.join(''))).end !== 'win') {
            fail(level, salt, 'hint route does not win');
        }
        if (b.kind === 'repeat') {
            if (E.run(b, b.intended).end !== 'win') {
                fail(level, salt, 'intended repeat program does not win');
            }
            if (E.slots(b.intended) > b.limit) {
                fail(level, salt, 'intended program too long for the limit');
            }
            if (way.length <= b.limit) {
                fail(level, salt, 'plain cards fit: repeat not needed');
            }
        } else if (b.best > E.MAX_CARDS) {
            fail(level, salt, 'needs more cards than fit');
        }
        // A hint on an empty program says what card to start with
        const hint = E.firstWrong(b, []);
        if (!hint || !hint.should) {
            fail(level, salt, 'no first-card hint');
        }
        if (b.kind !== 'repeat' && E.firstWrong(b, E.fromText(way.join(''))) !== null) {
            fail(level, salt, 'hint finds fault with the shortest way');
        }
        stats.best.push(b.best);
        stats.turns.push(E.turnsIn(way));
        stats.stars += b.stars.length;
        if (Object.keys(b.ramps).length) {
            stats.river++;
        }
    }
    const avg = list => (list.reduce((a, b) => a + b, 0) / list.length).toFixed(1);
    const range = list => `${Math.min(...list)}-${Math.max(...list)}`;
    console.log(`L${String(level).padStart(2)} ${Object.entries(stats.kinds).map(([k, n]) => k + (n < PLAYERS ? ':' + n : '')).join(',').padEnd(10)}` +
        ` cards ${range(stats.best).padStart(5)} (avg ${avg(stats.best).padStart(4)})  turns ${range(stats.turns).padStart(4)}` +
        `  stars/lvl ${(stats.stars / PLAYERS).toFixed(1)}  river ${String(stats.river).padStart(3)}  fallback ${stats.fallback}` +
        `  ms avg ${(stats.ms / PLAYERS).toFixed(1)} max ${stats.slowest.toFixed(0)}`);
}
console.log(problems ? `${problems} problems` : 'all levels OK');
process.exit(problems ? 1 : 0);

#!/usr/bin/env node
/*
 * Checks Dial It In's coffee: the sweet spot is the only perfect setting for every bag, a
 * careful player following the barista notes on the page finishes inside six shots, and a
 * perfect player (on a sample of bags) needs only a few. Also checks a run of daily and
 * practice bags read properly.
 *
 *     node tools/dial-it-in-check.js [days]
 */
const path = require("path");
const E = require(path.join(__dirname, "../resources/js/dial-it-in-engine.js"));

const DAYS = Number(process.argv[2]) || 1000;
const problems = [];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const START = { g: E.GRIND.start, d: E.DOSE.start, t: E.TEMP.start };

// Every sweet spot a bag can have (see ROASTS and makeBag in the engine)
const targets = [];
Object.values(E.ROASTS).forEach((roast) => {
    for (let g = roast.grind[0]; g <= roast.grind[1]; g++)
        for (let d = 2; d <= 10; d++)
            for (let t = roast.temp[0]; t <= roast.temp[1]; t++)
                E.SECONDS_PER_STEP.forEach((k) => targets.push({ g, d, t, k }));
});

const ALL = [];
for (let g = E.GRIND.min; g <= E.GRIND.max; g++)
    for (let d = E.DOSE.min; d <= E.DOSE.max; d++)
        for (let t = E.TEMP.min; t <= E.TEMP.max; t++) ALL.push({ g, d, t });

// 1. Only the sweet spot is perfect, and it reads "28 s · balanced · body just right"
targets.forEach((target) => {
    const bag = { target };
    let perfect = 0;
    ALL.forEach((s) => {
        const shot = E.pull(bag, s);
        const looksPerfect = shot.time === E.TARGET_TIME && shot.taste.level === 0 && shot.body.level === 0;
        if (looksPerfect !== shot.perfect) problems.push(`target ${JSON.stringify(target)}: ${JSON.stringify(s)} looks perfect but isn't (or the other way)`);
        if (shot.perfect) perfect++;
    });
    if (perfect !== 1) problems.push(`target ${JSON.stringify(target)}: ${perfect} perfect settings`);
});

// 2. A careful player: fix the body with the dose, the time with the grind (assuming 3 seconds a
//    step until two shots show the real number), then the taste with the water.
const GUESS = [0, 1.5, 3, 6]; // how many notches each word level probably means
function careful(target) {
    const bag = { target };
    let s = { ...START };
    let perStep = 3;
    let prev = null;
    for (let n = 1; n <= 15; n++) {
        const shot = E.pull(bag, s);
        if (shot.perfect) return n;
        if (prev && prev.s.g !== s.g && prev.s.d === s.d && shot.time !== prev.shot.time) {
            perStep = clamp(Math.abs((shot.time - prev.shot.time) / (s.g - prev.s.g)), 1, 5);
        }
        const side = (w) => (w.side === "high" ? 1 : -1);
        const dd = shot.body.level ? Math.round(-side(shot.body) * GUESS[shot.body.level]) : 0;
        const dg = Math.round((shot.time + 1.5 * dd - E.TARGET_TIME) / perStep);
        const tasteGuess = shot.taste.level ? side(shot.taste) * GUESS[shot.taste.level] : 0;
        const dt = Math.round(-(tasteGuess - dg));
        prev = { s, shot };
        s = {
            g: clamp(s.g + dg, E.GRIND.min, E.GRIND.max),
            d: clamp(s.d + dd, E.DOSE.min, E.DOSE.max),
            t: clamp(s.t + dt, E.TEMP.min, E.TEMP.max),
        };
    }
    return 99;
}

// 3. A perfect player: always picks the shot that leaves the fewest possible sweet spots in the
//    worst case. Slow, so it plays a sample of the bags.
const key = (shot) => `${shot.time}|${shot.taste.word}|${shot.body.word}`;
function perfect(target) {
    const bag = { target };
    let left = targets.slice();
    let s = { ...START };
    for (let n = 1; n <= 15; n++) {
        const shot = E.pull(bag, s);
        if (shot.perfect) return n;
        left = left.filter((c) => key(E.pull({ target: c }, s)) === key(shot));
        const spots = new Set(left.map((c) => `${c.g},${c.d},${c.t}`));
        if (spots.size === 1) {
            s = { g: left[0].g, d: left[0].d, t: left[0].t };
            continue;
        }
        let choice = null, worst = Infinity;
        for (const option of ALL) {
            const groups = {};
            let w = 0;
            for (const c of left) {
                const k = key(E.pull({ target: c }, option));
                groups[k] = (groups[k] || 0) + 1;
                w = Math.max(w, groups[k]);
            }
            const isSpot = spots.has(`${option.g},${option.d},${option.t}`);
            if (w < worst || (w === worst && isSpot)) {
                worst = w;
                choice = option;
            }
        }
        s = choice;
    }
    return 99;
}

const tally = (list, fn) => {
    const counts = {};
    list.forEach((target) => {
        const n = fn(target);
        counts[n] = (counts[n] || 0) + 1;
    });
    return counts;
};
const show = (counts) => Object.entries(counts).sort((a, b) => a[0] - b[0]).map(([n, c]) => `${n === "99" ? "never" : n}: ${c}`).join(", ");
const avg = (counts) => {
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    return (Object.entries(counts).reduce((sum, [n, c]) => sum + Number(n) * c, 0) / total).toFixed(2);
};

const carefulCounts = tally(targets, careful);
const sample = targets.filter((_, i) => i % 25 === 0);
const perfectCounts = tally(sample, perfect);
console.log(`${targets.length} possible bags (sweet spot × seconds per grind step)`);
console.log(`careful player shots → ${show(carefulCounts)} (average ${avg(carefulCounts)})`);
console.log(`perfect player shots → ${show(perfectCounts)} (average ${avg(perfectCounts)}, ${sample.length} bags)`);
Object.entries(carefulCounts).forEach(([n, c]) => {
    if (Number(n) > E.SHOTS) problems.push(`a careful player needs ${n} shots for ${c} bags`);
});

// 4. Bags read properly, stay the same and keep their sweet spot off the edges of the dials
for (let n = 1; n <= DAYS; n++) {
    [E.makeDay(n), E.makePractice(n)].forEach((bag) => {
        const text = [bag.name, bag.origin, bag.roastName, bag.notes.join(", "), bag.tip].join(" | ");
        if (/undefined|NaN|null/.test(text)) problems.push(`${bag.id}: bad text ${text}`);
        const { g, d, t } = bag.target;
        if (g <= E.GRIND.min || g >= E.GRIND.max || d <= E.DOSE.min || d >= E.DOSE.max || t <= E.TEMP.min || t >= E.TEMP.max) {
            problems.push(`${bag.id}: sweet spot at an edge`);
        }
    });
    if (JSON.stringify(E.makeDay(n)) !== JSON.stringify(E.makeDay(n))) problems.push(`day ${n}: not repeatable`);
}

if (problems.length) {
    console.log(`\n${problems.length} problems:`);
    problems.slice(0, 30).forEach((p) => console.log("  " + p));
    process.exit(1);
}
console.log("all bags OK");

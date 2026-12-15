#!/usr/bin/env node
/*
 * Checks Dial It In's coffee: the sweet spot is the only perfect setting for every bag, a player
 * who just follows the barista's tip after every shot (E.advise, the same one the page shows)
 * finishes inside six shots, and a perfect player (on a sample of bags) needs only a few. Also
 * checks every tip reads properly, and that a run of daily and practice bags read properly.
 *
 *     node tools/dial-it-in-check.js [days]
 */
const path = require("path");
const E = require(path.join(__dirname, "../resources/js/dial-it-in-engine.js"));

const DAYS = Number(process.argv[2]) || 1000;
const problems = [];
const START = { g: E.GRIND.start, d: E.DOSE.start, t: E.TEMP.start };

// Every sweet spot a bag can have (see ROASTS and makeBag in the engine)
const targets = [];
Object.values(E.ROASTS).forEach((roast) => {
    for (let g = roast.grind[0]; g <= roast.grind[1]; g++)
        for (let d = E.DOSE_RANGE[0]; d <= E.DOSE_RANGE[1]; d++)
            for (let t = roast.temp[0]; t <= roast.temp[1]; t++)
                E.SECONDS_PER_STEP.forEach((k) => targets.push({ g, d, t, k, roast }));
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

// 2. Following the barista's tip after every shot, starting from the middle of every dial, or
//    from the middle of the ranges the bag card gives. Every tip must read properly and move at
//    least one dial.
const fromBagCard = ({ roast }) => ({
    g: Math.round((roast.grind[0] + roast.grind[1]) / 2),
    d: E.DOSE.start,
    t: Math.round((roast.temp[0] + roast.temp[1]) / 2),
});
const name = ({ g, d, t, k }) => `{g:${g},d:${d},t:${t},k:${k}}`;
function followTips(target, start) {
    const bag = { target };
    const shots = [];
    let s = { ...start };
    for (let n = 1; n <= 15; n++) {
        const shot = E.pull(bag, s);
        if (shot.perfect) return n;
        shots.push(shot);
        const tip = E.advise(shots);
        const text = tip.lines.map((l) => l.text).join(" ") + " " + tip.summary;
        if (/undefined|NaN|null|\$\{|\b1 (clicks|steps|degrees|notches)\b/.test(text)) problems.push(`tip for ${name(target)}: bad text ${text}`);
        const { g, d, t } = tip.next;
        if (g === s.g && d === s.d && t === s.t) {
            problems.push(`tip for ${name(target)} says change nothing at ${JSON.stringify(s)}`);
            return 99;
        }
        s = tip.next;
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

const middleCounts = tally(targets, (target) => followTips(target, START));
const cardCounts = tally(targets, (target) => followTips(target, fromBagCard(target)));
const sample = targets.filter((_, i) => i % 25 === 0);
const perfectCounts = tally(sample, perfect);
console.log(`${targets.length} possible bags (sweet spot × seconds per grind step)`);
console.log(`following the tips from the middle      → ${show(middleCounts)} (average ${avg(middleCounts)})`);
console.log(`following the tips from the bag's ranges → ${show(cardCounts)} (average ${avg(cardCounts)})`);
console.log(`perfect player                          → ${show(perfectCounts)} (average ${avg(perfectCounts)}, ${sample.length} bags)`);
[middleCounts, cardCounts].forEach((counts) => Object.entries(counts).forEach(([n, c]) => {
    if (Number(n) > E.SHOTS) problems.push(`following the tips needs ${n === "99" ? "forever" : n + " shots"} for ${c} bags`);
}));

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

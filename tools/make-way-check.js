// Makes lots of Make Way! boards and checks every one can be cleared: run it after changing the
// level code in resources/js/make-way.js with   node tools/make-way-check.js [boards per level]
// It prints how long boards take to make and how tricky they are, and exits with an error if
// any board gets stuck. The level code lives inside the game's page script, so this lifts the
// part between the "Levels" and "Pixel art" headings out of the file and runs it on its own.
const fs = require('fs');
const path = require('path');

const source = fs.readFileSync(path.join(__dirname, '../resources/js/make-way.js'), 'utf8');
const from = source.indexOf('// ---------- Levels ----------');
const to = source.indexOf('// ---------- Pixel art');
const dirs = source.match(/const DIRS = .*;/)[0];
if (from < 0 || to < 0) {
    throw new Error('Couldn\'t find the level code: did its headings change?');
}
const MW = new Function(dirs + '\n' + source.slice(from, to) +
    '\nreturn { levelConfig, generateLevel, solvable, blockerOf, emptyGrid, occupy, TIGHT_MAX };')();

const BOARDS = Number(process.argv[2]) || 40;
let problems = 0;

// What a player sees: how many rides are free at the start, how many are free on average as he
// clears the board picking any free one, and how many waves it takes if all free ones go at once
function measure(cols, rows, pieces) {
    const grid = MW.emptyGrid(cols, rows);
    pieces.forEach(p => MW.occupy(grid, p, p));
    const freeNow = left => left.filter(p => !MW.blockerOf(p, grid));
    let left = pieces.slice();
    const startFree = freeNow(left).length;
    let freeSum = 0, taps = 0;
    while (left.length) {
        const free = freeNow(left);
        if (!free.length) {
            return null;
        }
        freeSum += free.length;
        taps++;
        const p = free[Math.floor(Math.random() * free.length)];
        MW.occupy(grid, p, null);
        left = left.filter(q => q !== p);
    }
    return { startFree, avgFree: freeSum / taps };
}

const average = list => list.reduce((a, b) => a + b, 0) / list.length;
const fixed = (n, places = 1) => n.toFixed(places).padStart(5);

// The levels where something changes, then every trickiness step at full size (as he meets
// them: one notch per level finished, from wherever he is)
const runs = [1, 3, 10, 21, 60, 100, 141].map(level => ({ level, maxTight: Infinity }));
for (let tight = 1; tight <= MW.TIGHT_MAX; tight++) {
    runs.push({ level: 244, maxTight: tight });
}

console.log('level  tight  board  rides  free at start  avg free  ms avg  ms worst');
for (const { level, maxTight } of runs) {
    const { cols, rows, count, tight } = MW.levelConfig(level, false, Infinity, maxTight);
    const starts = [], avgs = [], sizes = [], times = [];
    for (let b = 0; b < BOARDS; b++) {
        const started = Date.now();
        const pieces = MW.generateLevel(cols, rows, count, level, tight);
        times.push(Date.now() - started);
        const seen = measure(cols, rows, pieces);
        if (!seen || !MW.solvable(cols, rows, pieces)) {
            problems++;
            console.log(`level ${level} tight ${tight}: a board got stuck`);
            continue;
        }
        if (pieces.some(p => p.cells.some(([x, y]) => x < 0 || y < 0 || x >= cols || y >= rows))) {
            problems++;
            console.log(`level ${level} tight ${tight}: a ride is off the board`);
        }
        starts.push(seen.startFree);
        avgs.push(seen.avgFree);
        sizes.push(pieces.length);
    }
    console.log(`${String(level).padStart(5)}  ${String(tight).padStart(5)}  ${(cols + 'x' + rows).padStart(5)}  ` +
        `${fixed(average(sizes))}  ${fixed(average(starts)).padStart(13)}  ${fixed(average(avgs), 2).padStart(8)}  ` +
        `${fixed(average(times), 0).padStart(6)}  ${String(Math.max(...times)).padStart(8)}`);
}

if (problems) {
    console.log(`\n${problems} problem(s)`);
    process.exit(1);
}
console.log('\nEvery board can be cleared.');

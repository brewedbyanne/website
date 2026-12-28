/*
 * Checks Memory Flip: every theme's files, and every level for a lot of players.
 *     node tools/memory-flip-check.js [levels] [players]
 */
const fs = require('fs');
const path = require('path');
const E = require('../resources/js/memory-flip-engine.js');

const LEVELS = Number(process.argv[2]) || 60;
const PLAYERS = Number(process.argv[3]) || 40;
const ROOT = path.join(__dirname, '../resources/memory-flip');
const problems = [];
const check = (ok, message) => ok || problems.push(message);

// Plays a board with someone who remembers the last `memory` cards they saw
function playThrough(cards, memory, rand) {
    const game = E.newGame(cards);
    let seen = []; // [card number, picture], newest last
    const look = i => {
        seen = seen.filter(s => s[0] !== i).concat([[i, cards[i]]]).slice(-memory);
    };
    while (!E.isWon(game) && game.turns < 2000) {
        const open = cards.map((_, i) => i).filter(i => !E.isFound(game, i));
        const known = seen.filter(s => !E.isFound(game, s[0]));
        const pair = known.find(s => known.some(t => t[0] !== s[0] && t[1] === s[1]));
        const fresh = open.filter(i => !known.some(s => s[0] === i));
        const pick = list => list[Math.floor(rand() * list.length)];
        const first = pair ? pair[0] : pick(fresh.length ? fresh : open);
        E.flip(game, first);
        const twin = known.find(s => s[0] !== first && s[1] === cards[first]);
        look(first);
        const rest = open.filter(i => i !== first);
        const others = rest.filter(i => !known.some(s => s[0] === i));
        const second = twin ? twin[0] : pick(others.length ? others : rest);
        const result = E.flip(game, second);
        check(result && (result.what === 'match') === (cards[first] === cards[second]), 'a flip said the wrong thing');
        look(second);
    }
    return game;
}

const themes = JSON.parse(fs.readFileSync(path.join(ROOT, 'themes.json')));
check(themes.length > 0, 'no themes in themes.json');
themes.forEach(({ id, cover }) => {
    const folder = path.join(ROOT, id);
    const theme = JSON.parse(fs.readFileSync(path.join(folder, 'theme.json')));
    const ids = theme.items.map(item => item.id);
    check(theme.id === id, `${id}: theme.json says it's ${theme.id}`);
    check(new Set(ids).size === ids.length, `${id}: an id is used twice`);
    check(new Set(theme.items.map(item => item.name)).size === ids.length, `${id}: a name is used twice`);
    check(ids.length >= E.pairsFor(1e6), `${id}: only ${ids.length} pictures, and the biggest board needs ${E.pairsFor(1e6)}`);
    theme.items.forEach(item => {
        const file = path.join(folder, item.file);
        check(fs.existsSync(file) && fs.statSync(file).size > 50, `${id}: no picture for ${item.id}`);
        check(item.name && item.name.trim() === item.name, `${id}: bad name for ${item.id}`);
    });
    cover.concat(theme.back || []).forEach(file => check(fs.existsSync(path.join(folder, file)), `${id}: missing ${file}`));
    theme.sets.forEach(set => set.items.concat().forEach(i => check(ids.includes(i), `${id}: ${set.id} has ${i}, which isn't a card`)));
    theme.apart.flat().forEach(i => check(ids.includes(i), `${id}: "apart" has ${i}, which isn't a card`));

    const sets = {};
    const seenAll = [];
    for (let player = 1; player <= PLAYERS; player++) {
        const salt = player * 7919;
        const deal = E.dealer(theme, salt);
        const again = E.dealer(theme, salt)(LEVELS); // straight to the last level: the same board
        const seen = new Set();
        let all = 0;
        for (let level = 1; level <= LEVELS; level++) {
            const board = deal(level);
            const where = `${id} level ${level} player ${player}`;
            check(board.items.length === E.pairsFor(level), `${where}: ${board.items.length} pairs, not ${E.pairsFor(level)}`);
            check(new Set(board.items).size === board.items.length, `${where}: the same picture is two pairs`);
            theme.apart.forEach(group => check(group.filter(i => board.items.includes(i)).length < 2, `${where}: ${group} together`));
            if (board.set) {
                sets[board.set.id] = (sets[board.set.id] || 0) + 1;
                const set = theme.sets.find(s => s.id === board.set.id);
                check(board.items.every(i => set.items.includes(i)), `${where}: something isn't ${set.name}`);
            }
            const cards = E.dealCards(board, salt, 0);
            check(cards.length === board.items.length * 2 && board.items.every(i => cards.filter(c => c === i).length === 2), `${where}: cards aren't in twos`);
            board.items.forEach(i => seen.add(i));
            all = !all && seen.size === ids.length ? level : all;
            if (player <= 5) {
                check(E.isWon(playThrough(cards, 8, E.seeded(level * player))), `${where}: couldn't be finished`);
            }
            if (level === LEVELS) {
                check(JSON.stringify(again) === JSON.stringify(board), `${where}: a different board when jumping straight there`);
            }
        }
        seenAll.push(all || Infinity);
    }
    seenAll.sort((a, b) => a - b);
    console.log(`${id}: ${ids.length} pictures. Every one has been seen by level ${seenAll[Math.floor(PLAYERS / 2)]} (typical)`);
    console.log('  special boards:', Object.entries(sets).map(([k, n]) => `${k} ${n}`).join(', ') || 'none');
});

console.log('\npairs  goal   average turns (and how often the goal is beaten), remembering the last...');
[...new Set(E.LADDER.map(step => step.pairs))].forEach(pairs => {
    const cells = [5, 8, 12, 99].map(memory => {
        const rand = E.seeded(pairs * 100 + memory);
        const cards = Array.from({ length: pairs * 2 }, (_, i) => i >> 1);
        const turns = Array.from({ length: 300 }, () => playThrough(E.shuffle(cards, rand), memory, rand).turns);
        const average = turns.reduce((a, b) => a + b) / turns.length;
        return `${memory === 99 ? 'all' : memory}: ${average.toFixed(1)} (${Math.round(turns.filter(t => t <= E.goalFor(pairs)).length / 3)}%)`;
    });
    console.log(String(pairs).padStart(5), String(E.goalFor(pairs)).padStart(5), '  ', cells.join('   '));
});

// Cards always fit, and are big enough to tap
[[1180, 620, 'iPad'], [800, 960, 'iPad upright'], [370, 640, 'phone'], [700, 260, 'phone sideways']].forEach(([w, h, name]) => {
    const sizes = E.LADDER.map(step => {
        const box = E.layout(step.pairs * 2, w, h, name.includes('phone') ? 5 : 10, 1.12);
        check(box.width * box.cols <= w && box.height * box.rows <= h, `${name}: ${step.pairs} pairs don't fit`);
        check(box.width >= 40, `${name}: ${step.pairs} pairs are only ${box.width}px wide`);
        return `${step.pairs * 2}: ${box.cols}×${box.rows} ${box.width}px`;
    });
    console.log(`${name.padEnd(15)} ${sizes.join('  ')}`);
});

console.log(problems.length ? `\n${problems.length} PROBLEMS\n` + [...new Set(problems)].slice(0, 20).join('\n') : '\nall OK');
process.exitCode = problems.length ? 1 : 0;

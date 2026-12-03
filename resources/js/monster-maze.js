/*
 * Monster Maze: drag your buddy through a maze to the mystery box, and see what's inside: one
 * of the monsters (monster-maze-monsters.js lists them all), or coins, which buy new mazes in
 * the Shop (monster-maze-shop.js). Every maze has its own series of monsters, and a box holds
 * monsters from the maze being played, so a new maze means new monsters to find.
 *
 * The buddy follows your finger along the paths. Walls stop it rather than ending anything,
 * so a slip just means picking the buddy back up. Dragging back over the trail rubs it out.
 * Mazes grow slowly and gain side paths, and from level 6 every maze has a challenge or two:
 * locked gates with keys tucked away in side paths, dark caves lit up by lightning, portals
 * (across a wall, into a walled-off pocket with a key in it, or just there to fool you) and
 * slimes sliding back and forth across the way. Coins wait at the ends of side paths.
 *
 * Kept separate from Make Way! and Word Mine: its own look, its own save, its own rewards.
 */
(function () {
    'use strict';

    // Opened at www: one-address.js is taking this game (and its save) to annelwhitman.com
    if (window.gameMoving) {
        return;
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { monsters, series } = window.MONSTER_MAZE_MONSTERS;
    const { coinBoxes, themes, pathCoins, treasure } = window.MONSTER_MAZE_SHOP;
    const BY_ID = Object.fromEntries(monsters.map(m => [m.id, m]));
    const SERIES_BY_ID = Object.fromEntries(series.map(s => [s.id, s]));
    const THEME_BY_ID = Object.fromEntries(themes.map(t => [t.id, t]));
    const picture = id => `resources/img/monster-maze/${id}.png`;
    // Every maze has its own series of monsters (a series' id is its maze's id)
    const seriesMonsters = id => SERIES_BY_ID[id] ? monsters.filter(m => m.series === id) : monsters.filter(m => m.series === series[0].id);

    // How often each rarity turns up in a box. Monsters he hasn't found yet turn up MISSING_BOOST
    // times as often, so the collection keeps growing. The first half of each series always
    // comes as new everyday monsters, so a new maze gets going quickly (see drawMonster).
    const WEIGHT = { common: 10, rare: 4, secret: 1.5 };
    const MISSING_BOOST = 3;
    // Half the boxes at the end of a maze hold a monster and half hold coins, but never more than
    // two coin boxes in a row. Once he has found every monster that goes with the maze he's in,
    // most boxes hold coins instead, toward the next maze. Coins only start once he has a few
    // monsters, and the very first coin box pays for the cheapest maze in the Shop. (How many
    // coins, and what things cost, is all in monster-maze-shop.js.)
    const MONSTER_CHANCE = 0.5;
    const MONSTER_CHANCE_WHEN_FOUND_ALL = 0.25;
    const MOST_COIN_BOXES_IN_A_ROW = 2;
    const MONSTERS_BEFORE_COINS = 3;
    const FIRST_COINS = Math.min(...themes.filter(t => t.price).map(t => t.price));
    const BIGGEST_COIN_BOX = Math.max(...coinBoxes.map(box => box.coins));
    // A pile of coins in a secret room behind a portal (the coins at the ends of paths are 1 each)
    const TREASURE = treasure;
    // How often a slime slides one square
    const SLIME_STEP_MS = 750;
    // Lightning in a dark cave: how long the cave stays lit, and the wait from one flash to the next
    const LIGHTNING_MS = 1800;
    const LIGHTNING_EVERY_MS = [4000, 5500];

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
    // The same goes for mazes from the Shop. Everyone has Candy Forest.
    const ownedThemes = Array.isArray(saved.themes) ? saved.themes.filter(id => typeof id === 'string') : [];
    if (!ownedThemes.includes('candy')) {
        ownedThemes.unshift('candy');
    }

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
        coins: isCount(saved.coins) ? saved.coins : 0,
        coinBoxes: isCount(saved.coinBoxes) ? saved.coinBoxes : 0, // how many boxes have held coins
        coinStreak: isCount(saved.coinStreak) ? saved.coinStreak : 0, // coin boxes in a row, just now
        themes: ownedThemes,
        theme: THEME_BY_ID[saved.theme] && ownedThemes.includes(saved.theme) ? saved.theme : 'candy',
        maze: null,
        trail: [],
        dragging: false,
        fingerCell: -1, // the square the dragging finger is over (see cellAt)
        hintTimer: null,
        lastBump: 0,
        lastStep: 0,
        busy: false, // the level's done and the box is opening
        slimeTimer: null,
        lastBoop: 0,
        lightningTimer: null,
        flashTimer: null,
        introQueue: [], // more challenges to explain once he closes this one
        shopAfter: 'close', // what leaving the Shop does: 'close' it, or start the 'next' maze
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
            coins: state.coins,
            coinBoxes: state.coinBoxes,
            coinStreak: state.coinStreak,
            themes: state.themes,
            theme: state.theme,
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

    function shuffled(list) {
        const copy = [...list];
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    }

    // How big a level is (before fitting it to the screen), how many side paths it has, and its
    // challenges. Mazes grow slowly; challenges start one at a time and then mix together:
    // gates from level 6, dark caves from 8, portals from 10 and slimes from 12.
    function levelShape(level) {
        const short = Math.min(12, 3 + Math.ceil(level / 3));
        // From level 10, every other maze needs a portal. One kind walls the maze in two, with a
        // portal across (10, 14, 18...); the other hides a gate's key in a walled-off pocket that
        // only a portal gets into (12, 16, 20...).
        const portal = level < 10 ? null : level % 4 === 2 ? 'split' : level % 4 === 0 ? 'pocket' : null;
        return {
            short,
            long: short + Math.ceil(short * 0.45),
            // 0 makes long winding corridors; higher makes more forks and dead ends
            branchy: level <= 3 ? 0 : Math.min(0.5, 0.1 + level * 0.025),
            portal,
            doors: portal === 'split' ? 0 : level >= 14 ? 2 : level >= 6 ? 1 : 0,
            // The chance of an extra pair of portals that isn't needed, so a portal isn't always
            // the answer: a shortcut, or a secret room with treasure in it
            extraPortals: level < 11 ? 0 : portal === 'split' ? (level >= 18 ? 0.5 : 0) : portal === 'pocket' ? (level >= 16 ? 0.4 : 0) : 0.5,
            dark: level >= 8 && level % 3 === 2, // 8, 11, 14...
            slimes: level >= 21 && level % 3 === 0 ? 2 : level >= 12 && level % 3 === 0 ? 1 : 0, // 12, 15, 18...
            coins: level < 2 ? 0 : level < 6 ? Math.min(1, pathCoins) : pathCoins,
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
    // How far apart two squares are on the grid, walls or not
    const apart = (maze, a, b) => Math.abs(a % maze.cols - b % maze.cols) + Math.abs(Math.floor(a / maze.cols) - Math.floor(b / maze.cols));
    const isDeadEnd = (maze, cell) => STEPS.filter(s => !(maze.walls[cell] & s.bit)).length === 1;

    // Put up (or take down) the wall between two squares side by side
    function setWall(maze, a, b, up) {
        const step = STEPS.find(s => neighbor(maze, a, s) === b);
        if (up) {
            maze.walls[a] |= step.bit;
            maze.walls[b] |= step.back;
        } else {
            maze.walls[a] &= ~step.bit;
            maze.walls[b] &= ~step.back;
        }
    }

    // Can you get from cell through its `step` side? Not through a wall, nor a gate still locked.
    function canPass(maze, cell, step) {
        if (maze.walls[cell] & step.bit) {
            return false;
        }
        const door = maze.doors.find(d => d.edge === edgeKey(cell, neighbor(maze, cell, step)));
        return !door || door.open;
    }

    // Where a portal takes you (the other one of its pair), or -1 if there's no portal here
    function portalTwin(maze, cell) {
        for (const pair of maze.portals) {
            if (pair.a === cell) {
                return pair.b;
            }
            if (pair.b === cell) {
                return pair.a;
            }
        }
        return -1;
    }

    const portalCells = maze => maze.portals.flatMap(pair => [pair.a, pair.b]);

    // The squares something already stands on
    const takenCells = maze => new Set([maze.start, maze.goal, ...portalCells(maze), ...maze.keys.map(k => k.cell),
        ...maze.coins.map(c => c.cell), ...maze.doors.flatMap(d => [d.a, d.b])]);

    // Distances from `from` through open passages (ignoring gates unless told otherwise, and
    // walking over portals as if they weren't there), and how each square was reached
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

    // Everything he can really get to from `from`, and the shortest way to the box, the way the
    // game plays: a gate opens once its key is picked up, and stepping onto a portal lands you on
    // its twin. Keys already picked up and gates already open count. `path` lists every square
    // in order, the portal and then its twin for a jump (null if the box can't be reached).
    function search(maze, from) {
        const size = maze.cols * maze.rows;
        const keyBits = new Array(size).fill(0);
        maze.keys.forEach((k, i) => {
            if (!k.got) {
                keyBits[k.cell] |= 1 << i;
            }
        });
        const doorBits = new Map(maze.doors.filter(d => !d.open).map(d => [d.edge, 1 << maze.keys.findIndex(k => k.key === d.key)]));
        // A state is a square plus the keys held on the way there
        const first = keyBits[from];
        const came = new Map([[first * size + from, null]]);
        const queue = [[from, first]];
        const reached = new Set([from]);
        let end = -1;
        for (let q = 0; q < queue.length; q++) {
            const [cell, keys] = queue[q];
            if (cell === maze.goal) {
                if (end < 0) {
                    end = keys * size + cell;
                }
                continue; // the level's over here
            }
            STEPS.forEach(step => {
                const next = neighbor(maze, cell, step);
                if (next < 0 || maze.walls[cell] & step.bit) {
                    return;
                }
                const needs = doorBits.get(edgeKey(cell, next));
                if (needs && !(keys & needs)) {
                    return;
                }
                const twin = portalTwin(maze, next);
                const land = twin >= 0 ? twin : next;
                const held = keys | keyBits[land];
                reached.add(next);
                reached.add(land);
                const id = held * size + land;
                if (!came.has(id)) {
                    came.set(id, [keys * size + cell, twin >= 0 ? [next, land] : [next]]);
                    queue.push([land, held]);
                }
            });
        }
        let path = null;
        if (end >= 0) {
            path = [];
            for (let id = end; came.get(id); id = came.get(id)[0]) {
                path.unshift(...came.get(id)[1]);
            }
            path.unshift(from);
        }
        return { path, reached };
    }

    // Every square off the way to the box hangs off some square on it, down a side path. For
    // each square: which square of `route` it hangs off (its index, or -1 if it's walled off),
    // how deep down the side path it is, the square before it on the way back, and how many
    // squares the side path holds from there on (`below`, counting itself).
    function sideTrees(maze, route) {
        const size = maze.cols * maze.rows;
        const hangsOff = new Array(size).fill(-1), depth = new Array(size).fill(0), parent = new Array(size).fill(-1);
        const order = [];
        const queue = [...route];
        route.forEach((cell, i) => { hangsOff[cell] = i; });
        while (queue.length) {
            const cell = queue.shift();
            order.push(cell);
            STEPS.forEach(step => {
                const next = neighbor(maze, cell, step);
                if (next >= 0 && !(maze.walls[cell] & step.bit) && hangsOff[next] < 0) {
                    hangsOff[next] = hangsOff[cell];
                    depth[next] = depth[cell] + 1;
                    parent[next] = cell;
                    queue.push(next);
                }
            });
        }
        const below = new Array(size).fill(1);
        for (let i = order.length - 1; i >= 0; i--) {
            if (parent[order[i]] >= 0) {
                below[parent[order[i]]] += below[order[i]];
            }
        }
        return { hangsOff, depth, parent, below };
    }

    // The squares of a side path from `root` on: root and everything past it
    function sidePathFrom(root, trees) {
        const inside = new Set([root]);
        trees.depth.map((d, cell) => ({ d, cell }))
            .filter(c => c.d > trees.depth[root] && trees.hangsOff[c.cell] === trees.hangsOff[root])
            .sort((a, b) => a.d - b.d)
            .forEach(({ cell }) => {
                if (inside.has(trees.parent[cell])) {
                    inside.add(cell);
                }
            });
        return inside;
    }

    function makeMaze(level, cols, rows) {
        const shape = levelShape(level);
        // A maze where something doesn't fit (too small for a pocket, say) is made again, and
        // after a few goes with fewer extras
        for (let attempt = 0; ; attempt++) {
            const maze = buildMaze(level, cols, rows, shape, {
                extras: attempt < 8,
                portal: attempt < 16 ? shape.portal : null,
                check: attempt < 24,
            });
            if (maze) {
                return maze;
            }
        }
    }

    function buildMaze(level, cols, rows, shape, allow) {
        const maze = {
            level, cols, rows, walls: carve(cols, rows, shape.branchy),
            doors: [], keys: [], portals: [], coins: [], slimes: [], dark: shape.dark, split: false, pocket: false,
        };

        // Start in a corner (always the top left at first), and put the box as far away as it gets
        const corners = [0, cols - 1, (rows - 1) * cols, rows * cols - 1];
        maze.start = level <= 5 ? 0 : randomItem(corners);
        const { dist, parent } = explore(maze, maze.start);
        maze.goal = dist.indexOf(Math.max(...dist));
        const route = pathTo(parent, maze.goal);

        // Each pair of portals has its own colors; which pair gets which is up to chance
        const colors = shuffled([0, 1]);
        if (allow.portal === 'split') {
            maze.split = addSplit(maze, route, colors[0]);
            if (!maze.split && allow.check) {
                return null;
            }
        } else {
            addDoors(maze, route, shape.doors);
            if (allow.portal === 'pocket') {
                maze.pocket = addKeyPocket(maze, route, colors[0]);
                if (!maze.pocket && allow.check) {
                    return null;
                }
            }
        }
        if (allow.extras && Math.random() < shape.extraPortals) {
            addExtraPortals(maze, route, colors[maze.portals.length]);
        }

        // Make sure it can be done, and that nothing he'd want is out of reach
        const { path, reached } = search(maze, maze.start);
        if (!path || (allow.check && maze.coins.some(c => !reached.has(c.cell)))) {
            return null;
        }
        addSlimes(maze, path, shape.slimes);
        addCoins(maze, route, reached, shape.coins);
        return maze;
    }

    // Locked gates across the way to the box, each with its key as deep as it goes in a side
    // path before it. Each gate remembers the stretch of the route between it and the gate
    // before (from..at), whose side paths are where its key can go.
    function addDoors(maze, route, count) {
        const { hangsOff, depth } = sideTrees(maze, route);
        const onRoute = new Set(route);
        const spots = count === 2 ? [0.4, 0.75] : count === 1 ? [0.55] : [];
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
            maze.doors.push({ edge: edgeKey(route[at], route[at + 1]), a: route[at], b: route[at + 1], key, open: false, from: after, at });
            maze.keys.push({ cell: keyCell, key, got: false, pocket: false });
            after = at + 1;
        });
    }

    // Wall off the way to the box halfway along, so the only way across is through a portal:
    // one tucked away on the start's side, its twin somewhere on the box's side
    function addSplit(maze, route, color) {
        if (route.length < 6) {
            return false;
        }
        const at = Math.floor((route.length - 1) / 2);
        const a = route[at], b = route[at + 1];
        setWall(maze, a, b, true);
        const into = farSpot(maze, explore(maze, maze.start).dist, [maze.start, a]);
        // Not right beside the first one, just across the wall: that would give it away
        const out = into < 0 ? -1 : farSpot(maze, explore(maze, maze.goal).dist, [maze.goal, b], cell => apart(maze, cell, into) >= 3);
        if (into < 0 || out < 0) {
            setWall(maze, a, b, false);
            return false;
        }
        maze.portals.push({ a: into, b: out, color });
        return true;
    }

    // Somewhere well away from where `dist` was measured from, so there's still some maze to do.
    // A dead end if there is one, so a portal never stands in the way of anything past it.
    function farSpot(maze, dist, avoid, ok = () => true) {
        const reach = dist.map((d, cell) => ({ d, cell })).filter(c => c.d > 0 && !avoid.includes(c.cell) && ok(c.cell));
        if (!reach.length) {
            return -1;
        }
        const most = Math.max(...reach.map(c => c.d));
        const far = reach.filter(c => c.d >= most * 0.6);
        const ends = far.filter(c => isDeadEnd(maze, c.cell));
        return randomItem(ends.length ? ends : far).cell;
    }

    // Hide a gate's key in a pocket that's walled off from everything else, with a portal into
    // it: in through the portal, grab the key, back out through the portal, and on through the
    // gate. The pocket is a side path from the stretch before the gate, walled off where it
    // starts, with the portal just inside; its twin goes in a dead end elsewhere in that stretch.
    // The last gate's key is tried first.
    function addKeyPocket(maze, route, color) {
        const onRoute = new Set(route);
        for (let d = maze.doors.length - 1; d >= 0; d--) {
            const door = maze.doors[d];
            const item = maze.keys.find(k => k.key === door.key);
            const trees = sideTrees(maze, route);
            const stretch = trees.hangsOff.map((hang, cell) => hang >= door.from && hang <= door.at ? cell : -1).filter(cell => cell >= 0);
            // 3 to 12 squares (or 2, if that's all there is), and not most of the stretch
            const most = Math.min(12, Math.max(3, Math.floor(stretch.length * 0.4)));
            const roots = [3, 2].flatMap(least => shuffled(stretch.filter(c => trees.depth[c] >= 1 &&
                trees.below[c] <= most && (least === 3 ? trees.below[c] >= 3 : trees.below[c] === 2))));
            for (const root of roots) {
                const inside = sidePathFrom(root, trees);
                const outside = trees.parent[root];
                setWall(maze, root, outside, true);
                const taken = new Set([maze.start, maze.goal, door.a, door.b, ...maze.keys.filter(k => k !== item).map(k => k.cell)]);
                const spots = stretch.filter(c => !inside.has(c) && !onRoute.has(c) && !taken.has(c) && isDeadEnd(maze, c) && apart(maze, c, root) >= 3);
                if (!spots.length) {
                    setWall(maze, root, outside, false);
                    continue;
                }
                // The portal's twin: one of the farther dead ends, so it takes some finding
                const { dist } = explore(maze, outside);
                const far = Math.max(...spots.map(c => dist[c]));
                const into = randomItem(spots.filter(c => dist[c] >= far * 0.5));
                // The key: as deep into the pocket as it goes
                const cells = [...inside].filter(c => c !== root);
                const deepest = Math.max(...cells.map(c => trees.depth[c]));
                item.cell = randomItem(cells.filter(c => trees.depth[c] === deepest));
                item.pocket = true;
                maze.portals.push({ a: into, b: root, color });
                return true;
            }
        }
        return false;
    }

    // An extra pair of portals nobody needs: a shortcut between two dead ends, or a secret room
    // with a pile of coins in it. Both ends go somewhere he can walk to from the start (or from
    // the box) without going through a gate or another portal, so it never lets him skip anything.
    function addExtraPortals(maze, route, color) {
        const regions = shuffled([maze.start, maze.goal].map(from =>
            explore(maze, from, false).dist.map((d, cell) => d >= 0 ? cell : -1).filter(cell => cell >= 0)));
        const kinds = shuffled([addTreasureRoom, addShortcut]);
        return kinds.some(add => regions.some(region => add(maze, route, region, color)));
    }

    function addShortcut(maze, route, region, color) {
        const onRoute = new Set(route);
        const taken = takenCells(maze);
        const ends = shuffled(region.filter(c => !taken.has(c) && !onRoute.has(c) && isDeadEnd(maze, c)));
        for (const a of ends) {
            const { dist } = explore(maze, a);
            const far = ends.filter(c => dist[c] >= 6 && apart(maze, a, c) >= 3);
            if (far.length) {
                maze.portals.push({ a, b: randomItem(far), color, extra: true });
                return true;
            }
        }
        return false;
    }

    // A short side path walled off where it starts, with a portal just inside and the treasure at
    // the far end; the portal's twin waits in a dead end somewhere else
    function addTreasureRoom(maze, route, region, color) {
        const trees = sideTrees(maze, route);
        const onRoute = new Set(route);
        const taken = takenCells(maze);
        const roots = shuffled(region.filter(c => trees.depth[c] >= 1 && trees.below[c] >= 2 && trees.below[c] <= 6));
        for (const root of roots) {
            const inside = sidePathFrom(root, trees);
            if ([...inside].some(c => taken.has(c))) {
                continue;
            }
            const outside = trees.parent[root];
            setWall(maze, root, outside, true);
            const spots = region.filter(c => !inside.has(c) && !onRoute.has(c) && !taken.has(c) && isDeadEnd(maze, c) && apart(maze, c, root) >= 3);
            if (!spots.length) {
                setWall(maze, root, outside, false);
                continue;
            }
            const cells = [...inside].filter(c => c !== root);
            const deepest = Math.max(...cells.map(c => trees.depth[c]));
            maze.portals.push({ a: randomItem(spots), b: root, color, extra: true });
            maze.coins.push({ cell: randomItem(cells.filter(c => trees.depth[c] === deepest)), value: TREASURE, got: false });
            return true;
        }
        return false;
    }

    // Coins at the ends of side paths (the deeper ones first), for exploring. Never next to each
    // other, and never where a slime hides.
    function addCoins(maze, route, reached, count) {
        const { depth } = sideTrees(maze, route);
        const taken = takenCells(maze);
        const ends = shuffled([...reached].filter(c => !taken.has(c) && !maze.slimeZone.has(c) && isDeadEnd(maze, c)))
            .sort((a, b) => Math.min(depth[b], 3) - Math.min(depth[a], 3));
        let placed = 0;
        for (const cell of ends) {
            if (placed >= count) {
                break;
            }
            if (maze.coins.some(c => apart(maze, c.cell, cell) < 2)) {
                continue;
            }
            maze.coins.push({ cell, value: 1, got: false });
            placed++;
        }
    }

    // Slimes guard a crossing. Each hides in a side path and slides out onto one square of the
    // way to the box, then back in. (Sliding along the way itself would block a hallway one
    // square wide for good.) He waits beside that square until the slime slides back into
    // hiding, then hurries across. Nothing he needs is ever down a slime's side path, and no
    // coins go there either (maze.slimeZone).
    function addSlimes(maze, path, count) {
        maze.slimeZone = new Set();
        if (!count) {
            return;
        }
        const onPath = new Set(path);
        const needed = takenCells(maze);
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
                    spots.push({ cells, hidden });
                }
            });
        });
        // The deepest hiding spots first, otherwise in no particular order, and never two slimes
        // sharing squares or crossings right next to each other
        const order = shuffled(spots).sort((a, b) => b.cells.length - a.cells.length);
        const taken = new Set();
        order.forEach(({ cells, hidden }) => {
            if (maze.slimes.length >= count || cells.some(cell => taken.has(cell))) {
                return;
            }
            cells.forEach(cell => taken.add(cell));
            openNeighbors(cells[0]).forEach(n => taken.add(n));
            hidden.forEach(cell => maze.slimeZone.add(cell));
            // Start hidden at the far end, sliding out
            maze.slimes.push({ cells, i: cells.length - 1, dir: -1 });
        });
    }

    // ---------- Sounds ----------

    const sound = (function () {
        let audio = null;
        let rumble = null; // a second and a half of low noise, made once, for thunder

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
            // Ba-ding! (and a little run up for a pile of treasure)
            coin(pile) {
                const notes = pile ? [988, 1175, 1319, 1568, 1976] : [988, 1319];
                notes.forEach((freq, i) => tone({ freq, dur: i === notes.length - 1 ? 0.3 : 0.08, type: 'square', vol: 0.045, delay: i * 0.07 }));
            },
            // A shower of coins out of a box
            coins(count) {
                for (let i = 0; i < count; i++) {
                    tone({ freq: 988 + (i % 3) * 165, dur: 0.07, type: 'square', vol: 0.04, delay: i * 0.08 });
                    tone({ freq: 1319 + (i % 3) * 220, dur: 0.18, type: 'square', vol: 0.04, delay: i * 0.08 + 0.06 });
                }
            },
            // A soft, faraway rumble after the lightning: nothing scary
            thunder() {
                const a = !state.muted && context();
                if (!a) {
                    return;
                }
                if (!rumble) {
                    rumble = a.createBuffer(1, Math.floor(a.sampleRate * 1.6), a.sampleRate);
                    const data = rumble.getChannelData(0);
                    let last = 0;
                    for (let i = 0; i < data.length; i++) {
                        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; // brown noise: deep, like far-off thunder
                        data[i] = last * 3.5;
                    }
                }
                const t = a.currentTime + 0.3;
                const source = a.createBufferSource();
                const filter = a.createBiquadFilter();
                const gain = a.createGain();
                source.buffer = rumble;
                filter.type = 'lowpass';
                filter.frequency.value = 380;
                gain.gain.setValueAtTime(0.0001, t);
                gain.gain.exponentialRampToValueAtTime(0.6, t + 0.2);
                gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
                source.connect(filter).connect(gain).connect(a.destination);
                source.start(t);
                source.stop(t + 1.6);
            },
        };
    })();

    // Saying a monster's name out loud when it's found (and coins, and a new maze). Each line is
    // recorded in a natural voice (resources/audio/monster-maze, made by
    // tools/voices/make_voices.py); a line that hasn't been recorded yet is read by the iPad's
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

    // ---------- Pictures drawn in code ----------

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

    // A gold coin with a star on it, and a pile of three for treasure
    const coinShape = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffd23f" stroke="#c98a00" stroke-width="${r / 5.5}"/>
        <circle cx="${cx}" cy="${cy}" r="${r * 0.7}" fill="none" stroke="#fff0a0" stroke-width="${r / 8}"/>`;
    const COIN_SVG = `<svg class="mm-coin-svg" viewBox="0 0 40 40" aria-hidden="true">${coinShape(20, 20, 16.5)}
        <path d="M20,12.5 L21.94,17.33 L27.13,17.68 L23.14,21.02 L24.41,26.07 L20,23.3 L15.59,26.07 L16.86,21.02 L12.87,17.68 L18.06,17.33 Z" fill="#e0a000"/>
    </svg>`;
    const PILE_SVG = `<svg viewBox="0 0 52 46" aria-hidden="true">${coinShape(26, 16, 12)}${coinShape(14, 31, 12)}${coinShape(38, 31, 12)}
        <path d="M45,2 L46.6,6.4 L51,8 L46.6,9.6 L45,14 L43.4,9.6 L39,8 L43.4,6.4 Z" fill="#fff" stroke="#e0a000" stroke-width="1"/>
    </svg>`;

    const BOLT_SVG = `<svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M24,3 L9,22 H18.5 L14,37 L31,15 H21.5 Z" fill="#ffe14d" stroke="#c98a00" stroke-width="2.5" stroke-linejoin="round"/>
    </svg>`;

    // The rainbow maze's walls and trail are gradients: SVG paints with their own ids in each
    // picture. The walls' rainbow runs corner to corner; the trail's runs left to right across
    // the whole maze (cols squares wide), so it changes color as the buddy goes.
    const RAINBOW = ['#ff5f8f', '#ffa53c', '#ffd83c', '#5cc76a', '#4da3ff', '#a98bff'];
    let paintCount = 0;
    function themePaint(themeId, cols) {
        if (!THEME_BY_ID[themeId] || !THEME_BY_ID[themeId].rainbow) {
            return { defs: '', walls: '', trail: '' };
        }
        const id = 'mm-rainbow-' + (++paintCount);
        const stops = RAINBOW.map((color, i) => `<stop offset="${i / (RAINBOW.length - 1)}" stop-color="${color}"/>`).join('');
        return {
            defs: `<defs>
                <linearGradient id="${id}-walls" x1="0" y1="0" x2="1" y2="1">${stops}</linearGradient>
                <linearGradient id="${id}-trail" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${cols}" y2="0">${stops}</linearGradient>
            </defs>`,
            walls: ` style="stroke: url(#${id}-walls)"`,
            trail: ` style="stroke: url(#${id}-trail)"`,
        };
    }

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
                <button type="button" class="mm-button mm-button--gold mm-coins" data-action="shop">${COIN_SVG}<span class="mm-coin-count"></span></button>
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
        coins: root.querySelector('.mm-coins'),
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

    function foundCount(list = monsters) {
        return list.filter(m => state.found[m.id]).length;
    }

    const foundAllIn = id => seriesMonsters(id).every(m => state.found[m.id]);

    // Where to look for monsters he hasn't found yet, once the maze he's in has none left
    function moreMonstersHint() {
        const elsewhere = themes.find(t => state.themes.includes(t.id) && t.id !== state.theme && !foundAllIn(t.id));
        if (elsewhere) {
            return `Play in ${elsewhere.name} (in the Shop) to find more!`;
        }
        return cheapestLeft() ? 'New mazes in the Shop have new monsters!' : '';
    }

    // Mazes in the Shop he hasn't bought yet: the cheapest one, and the ones he can afford now
    const cheapestLeft = () => themes.find(t => !state.themes.includes(t.id));
    const canBuySomething = () => themes.some(t => !state.themes.includes(t.id) && t.price <= state.coins);

    function updateBar() {
        el.level.textContent = 'Level ' + state.level;
        el.coins.querySelector('.mm-coin-count').textContent = state.coins;
        el.coins.setAttribute('aria-label', `Shop: ${state.coins} coins`);
        // A little dot when there's a new maze he can afford
        el.coins.classList.toggle('mm-coins--new', canBuySomething());
        el.collection.textContent = `My Monsters ${foundCount()}/${monsters.length}`;
        el.sound.textContent = state.muted ? '🔇' : '🔊';
        el.sound.setAttribute('aria-label', state.muted ? 'Sound off' : 'Sound on');
    }

    function bumpCoins() {
        if (!reduceMotion) {
            el.coins.animate([{ scale: '1' }, { scale: '1.25' }, { scale: '1' }], { duration: 350, easing: 'ease-out' });
        }
    }

    // ---------- Drawing the maze ----------

    // Draws the maze as it is now, so it can be drawn again partway through (for a new theme)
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
        const place = cell => `--x: ${at(cell).x}; --y: ${at(cell).y}`;
        const start = at(m.start);
        const paint = themePaint(state.theme, cols);
        el.maze.style.setProperty('--cols', cols);
        el.maze.style.setProperty('--rows', rows);
        // The trail is two lines along the same path: a wide band, and on top a thin line or a
        // row of dots, in the colors of the maze's theme (see --trail in monster-maze.css)
        el.maze.innerHTML = `
            <svg class="mm-svg" viewBox="-0.1 -0.1 ${cols + 0.2} ${rows + 0.2}" preserveAspectRatio="none" aria-hidden="true">
                ${paint.defs}
                <circle class="mm-start" cx="${start.x + 0.5}" cy="${start.y + 0.5}" r="0.32"/>
                <g class="mm-hints"></g>
                <path class="mm-trail" d=""${paint.trail}/>
                <path class="mm-trail-top" d=""/>
                <path class="mm-walls-shadow" d="${d}"/>
                <path class="mm-walls" d="${d}"${paint.walls}/>
            </svg>
            ${m.coins.map((c, i) => c.got ? '' : `<span class="mm-coin${c.value > 1 ? ' mm-coin--pile' : ''}" data-coin="${i}" style="${place(c.cell)}">${c.value > 1 ? PILE_SVG : COIN_SVG}</span>`).join('')}
            ${m.doors.map((door, i) => {
                const a = at(door.a), b = at(door.b);
                const vertical = a.y === b.y; // the gate stands between two squares side by side
                // Two halves that swing open, and stay that way once its key is found. They swing
                // toward the box's side (b), to the right or down (1) or to the left or up (-1).
                return `<span class="mm-door mm-door--${vertical ? 'v' : 'h'}${door.open ? ' mm-door--open' : ''}" data-door="${i}"
                    style="--x: ${Math.max(a.x, b.x)}; --y: ${Math.max(a.y, b.y)}; --swing: ${door.b > door.a ? 1 : -1}; --color: ${door.key.color}; --dark: ${door.key.dark}"><i></i><i></i></span>`;
            }).join('')}
            ${m.dark ? '<span class="mm-dark" aria-hidden="true"></span>' : ''}
            ${m.keys.map((k, i) => k.got ? '' : `<span class="mm-key" data-key="${i}" style="${place(k.cell)}">${keySvg(k.key)}</span>`).join('')}
            ${m.portals.map(pair => [pair.a, pair.b].map(cell => `<span class="mm-portal mm-portal--${pair.color}" style="${place(cell)}"></span>`).join('')).join('')}
            ${m.slimes.map((slime, i) => `<span class="mm-slime" data-slime="${i}" style="${place(slime.cells[slime.i])}">${SLIME_SVG}</span>`).join('')}
            <img class="mm-box" src="${picture('box')}" alt="Mystery box" style="${place(m.goal)}">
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
        el.maze.querySelectorAll('.mm-trail, .mm-trail-top').forEach(line => line.setAttribute('d', d));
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

    // "+1" floating up from a square
    function floatText(cell, text) {
        const label = document.createElement('span');
        label.className = 'mm-float';
        label.textContent = text;
        label.style.setProperty('--x', cell % state.maze.cols);
        label.style.setProperty('--y', Math.floor(cell / state.maze.cols));
        el.maze.append(label);
        setTimeout(() => label.remove(), 900);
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
        state.maze = makeMaze(state.level, cols, rows); // maze.level lets the grown-ups panel tell when the level changed
        state.trail = [state.maze.start];
        renderMaze();
        layout();
        updateBar();
        say(levelMessage(state.maze));
        startSlimes();
        startLightning();
        restartHintTimer();
        // The first time a challenge turns up, a quick word on how it works (one after another
        // if there's more than one new thing)
        const m = state.maze;
        const challenges = [
            m.doors.length && 'doors',
            m.dark && 'storm',
            m.portals.length && 'portal',
            m.pocket && 'pocket',
            m.portals.length > 1 && 'portals2',
            m.slimes.length && 'slime',
            m.coins.length && 'coins',
        ];
        const fresh = challenges.filter(kind => kind && !state.seen.includes(kind));
        if (fresh.length && state.started && state.buddy) {
            state.introQueue = fresh.slice(1);
            showIntro(fresh[0]);
        }
    }

    function levelMessage(m) {
        if (m.split) {
            return m.portals.length > 1 ? 'A wall is in the way! Which portal gets you across?' : 'A wall is in the way! Find a portal to get across.';
        }
        if (m.pocket) {
            return withName('A key is stuck behind a wall{, name}! Find a portal to get it.');
        }
        if (m.dark) {
            return withName('It\'s dark in here{, name}! Watch for the lightning.');
        }
        if (m.slimes.length) {
            return `Watch out for the slime${m.slimes.length > 1 ? 's' : ''}!`;
        }
        if (m.keys.length) {
            return withName(`Grab the key${m.keys.length > 1 ? 's' : ''}, then find the box{, name}!`);
        }
        if (m.portals.length) {
            return withName('Portals! Where do they go{, name}?');
        }
        if (state.level === 1) {
            return KEYBOARD ? `Drag ${buddyName()} to the mystery box, or use the arrow keys!` : `Drag ${buddyName()} to the mystery box!`;
        }
        return withName(randomItem(['Find the mystery box{, name}!', 'Which way to the box?', `Let's go, ${buddyName()}!`]));
    }

    // The square under the finger. While dragging it has a little give: the finger counts as
    // still over the square it was over until it's STICKY of a square past that square's edge, so
    // a finger wobbling on a line doesn't flick the buddy back and forth.
    const STICKY = 0.2;
    function cellAt(ev, sticky = -1) {
        const rect = el.maze.getBoundingClientRect();
        const { cols, rows } = state.maze;
        const gx = (ev.clientX - rect.left) / rect.width * cols;
        const gy = (ev.clientY - rect.top) / rect.height * rows;
        if (sticky >= 0) {
            const sx = sticky % cols, sy = Math.floor(sticky / cols);
            if (gx >= sx - STICKY && gx < sx + 1 + STICKY && gy >= sy - STICKY && gy < sy + 1 + STICKY) {
                return sticky;
            }
        }
        return Math.max(0, Math.min(rows - 1, Math.floor(gy))) * cols + Math.max(0, Math.min(cols - 1, Math.floor(gx)));
    }

    const head = () => state.trail[state.trail.length - 1];

    // Move the buddy toward the square under the finger, one square at a time along open
    // paths. It stops at a wall (or a locked gate) until the finger comes back. Going back the
    // way it came rubs out the trail, a square at a time: the finger landing on the trail
    // somewhere else (across a wall, say) doesn't jump the buddy back there, since that's
    // nearly always a slip.
    function walkToward(target) {
        const m = state.maze;
        for (let guard = 0; guard < m.cols * m.rows && head() !== target; guard++) {
            const h = head();
            const dx = target % m.cols - h % m.cols, dy = Math.floor(target / m.cols) - Math.floor(h / m.cols);
            const wanted = STEPS.filter(s => (s.dx && Math.sign(s.dx) === Math.sign(dx)) || (s.dy && Math.sign(s.dy) === Math.sign(dy)))
                .sort((a, b) => (Math.abs(b.dx * dx) + Math.abs(b.dy * dy)) - (Math.abs(a.dx * dx) + Math.abs(a.dy * dy)));
            const step = wanted.find(s => canPass(m, h, s));
            if (!step) {
                bumped(h, wanted[0]);
                break;
            }
            stepTo(neighbor(m, h, step));
            // The box, a portal or a slime ends the drag
            if (state.busy || !state.dragging) {
                break;
            }
        }
        drawTrail();
    }

    // One square on: onto a new square, or back onto the trail (rubbing out the rest of it)
    function stepTo(next) {
        const back = state.trail.indexOf(next);
        if (back >= 0) {
            rewindTo(back);
        } else {
            state.trail.push(next);
            stepped(next);
        }
    }

    // Back along the trail to trail[i], rubbing out the rest. Coming back onto the portal he came
    // out of takes him back through it, to the one he went in by. That's how he gets back out of
    // a pocket with a key in it: the way back is along his own trail.
    function rewindTo(i) {
        state.trail.length = i + 1;
        if (state.trail.length > 1 && portalTwin(state.maze, head()) === state.trail[state.trail.length - 2]) {
            state.trail.pop();
            whoosh('Whoosh! Back through the portal!');
        }
    }

    // A new square: keys, coins, the box, portals and slimes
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
        m.coins.forEach((c, i) => {
            if (!c.got && c.cell === cell) {
                getCoin(i);
            }
        });
        if (cell === m.goal) {
            reachedBox();
            return;
        }
        const twin = portalTwin(m, cell);
        if (twin >= 0) {
            teleport(twin);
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
        whoosh(`Whoosh! Through the portal! Pick ${buddyName()} up and keep going.`);
    }

    function whoosh(words) {
        state.dragging = false;
        sound.portal();
        const buddy = el.maze.querySelector('.mm-buddy');
        buddy.classList.add('mm-buddy--zap'); // jump straight there instead of sliding across
        drawTrail();
        setTimeout(() => buddy.classList.remove('mm-buddy--zap'), 60);
        if (!reduceMotion) {
            buddy.animate([{ scale: '0' }, { scale: '1.25' }, { scale: '1' }], { duration: 450, easing: 'ease-out' });
        }
        say(words);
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

    // ---------- Lightning in dark caves ----------
    //
    // Every few seconds a flash lights up the whole cave for a moment, so he can see the way
    // (and any coins), then it goes dark again. It waits while a panel is open.

    function startLightning() {
        clearTimeout(state.lightningTimer);
        clearTimeout(state.flashTimer);
        el.maze.classList.remove('mm-maze--flash');
        if (!state.maze.dark) {
            return;
        }
        const strike = () => {
            if (state.busy) {
                return;
            }
            if (!el.overlay.hidden) {
                state.lightningTimer = setTimeout(strike, 700);
                return;
            }
            // Not while a hint has the cave lit up already
            if (!el.maze.classList.contains('mm-maze--lit')) {
                flash();
            }
            state.lightningTimer = setTimeout(strike, randomInt(...LIGHTNING_EVERY_MS));
        };
        state.lightningTimer = setTimeout(strike, 1200);
    }

    function flash() {
        el.maze.classList.remove('mm-maze--flash');
        void el.maze.offsetWidth; // so the animation starts over
        el.maze.classList.add('mm-maze--flash');
        clearTimeout(state.flashTimer);
        state.flashTimer = setTimeout(() => el.maze.classList.remove('mm-maze--flash'), LIGHTNING_MS);
        sound.thunder();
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
            const key = m.keys.find(k => k.key === door.key);
            say(key && key.pocket ? `It's locked! The ${door.key.name} key is behind a wall. Find a portal!` : `It's locked! Find the ${door.key.name} key.`);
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
        // The gate it opens swings open (and stays that way, so he can see where to go)
        const door = m.doors.find(d => d.key === k.key);
        door.open = true;
        setTimeout(() => {
            sound.door();
            const gate = el.maze.querySelector(`[data-door="${m.doors.indexOf(door)}"]`);
            if (gate) {
                gate.classList.add('mm-door--open');
            }
        }, 350);
        const left = m.keys.filter(other => !other.got);
        const name = k.key.name;
        say(k.pocket ? `You got the ${name} key! The ${name} gate is open. Now back through the portal!`
            : left.length ? `You got the ${name} key! The ${name} gate is open. Now the ${left[0].key.name} key!`
                : `You got the ${name} key! The gate is open. Now find the box!`);
    }

    function getCoin(i) {
        const coin = state.maze.coins[i];
        coin.got = true;
        state.coins += coin.value;
        saveProgress();
        sound.coin(coin.value > 1);
        const node = el.maze.querySelector(`[data-coin="${i}"]`);
        if (node) {
            node.classList.add('mm-coin--got');
        }
        floatText(coin.cell, '+' + coin.value);
        updateBar();
        bumpCoins();
        if (coin.value > 1) {
            say(`Treasure! ${coin.value} coins!`);
        }
    }

    function reachedBox() {
        state.busy = true;
        state.dragging = false;
        clearInterval(state.slimeTimer);
        clearTimeout(state.lightningTimer);
        clearTimeout(state.hintTimer);
        clearHints();
        const box = el.maze.querySelector('.mm-box');
        box.classList.add('mm-box--bounce');
        say(withName('You made it{, name}! What\'s inside?'));
        setTimeout(() => {
            const prize = drawPrize();
            if (prize.monster) {
                openBox(prize.monster, 'level');
            } else {
                openCoins(prize.coins);
            }
        }, reduceMotion ? 200 : 700);
    }

    // What's in the box at the end of a maze: a monster or coins
    function drawPrize() {
        const coinsYet = foundCount() >= MONSTERS_BEFORE_COINS;
        if (coinsYet && !state.coinBoxes) {
            return { coins: FIRST_COINS };
        }
        const foundAll = foundAllIn(state.theme);
        const monsterChance = foundAll ? MONSTER_CHANCE_WHEN_FOUND_ALL : MONSTER_CHANCE;
        if (!coinsYet || (!foundAll && state.coinStreak >= MOST_COIN_BOXES_IN_A_ROW) || Math.random() < monsterChance) {
            return { monster: drawMonster() };
        }
        let roll = Math.random() * coinBoxes.reduce((sum, box) => sum + box.weight, 0);
        return { coins: (coinBoxes.find(box => (roll -= box.weight) < 0) || coinBoxes[0]).coins };
    }

    // Which monster is in the box: one from the series that goes with the maze he's playing in
    function drawMonster() {
        const all = seriesMonsters(state.theme);
        const missing = all.filter(m => !state.found[m.id]);
        let pool = all;
        if (all.length - missing.length < Math.floor(all.length / 2) && missing.some(m => m.rarity === 'common')) {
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
        const cell = cellAt(ev);
        const h = head();
        const nextTo = STEPS.some(s => neighbor(state.maze, h, s) === cell && canPass(state.maze, h, s));
        // Pick the buddy up on its own square or right beside it (not anywhere along the trail,
        // which used to rub the trail out back to there)
        if (cell !== h && !nextTo) {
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
        state.fingerCell = cell;
        clearHints();
        restartHintTimer();
        // A tap just ahead takes a step; a finger put down just behind only picks the buddy up
        if (state.trail.indexOf(cell) < 0) {
            walkToward(cell);
        } else {
            state.fingerCell = h;
        }
    });

    el.maze.addEventListener('pointermove', ev => {
        if (!state.dragging || state.busy) {
            return;
        }
        const cell = cellAt(ev, state.fingerCell);
        if (cell === state.fingerCell) {
            return; // still over the same square (give or take a wobble)
        }
        state.fingerCell = cell;
        walkToward(cell);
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
        stepTo(neighbor(m, h, step));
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
        // The way to the box from here, keys and portals and all: the next few steps of it, as far
        // as the next portal (where the way jumps across the maze)
        const { path } = search(m, head());
        if (!path) {
            return;
        }
        const steps = [];
        for (let i = 1; i < path.length && steps.length < 8; i++) {
            steps.push(path[i]);
            if (portalTwin(m, path[i]) === path[i + 1]) {
                break;
            }
        }
        el.maze.classList.add('mm-maze--lit');
        const cols = m.cols;
        el.maze.querySelector('.mm-hints').innerHTML = steps.map((cell, i) =>
            `<circle class="mm-hint" cx="${cell % cols + 0.5}" cy="${Math.floor(cell / cols) + 0.5}" r="0.13" style="animation-delay: ${i * 0.12}s"/>`).join('');
        clearTimeout(m.hintFade);
        m.hintFade = setTimeout(clearHints, 4000);
    }

    function restartHintTimer() {
        clearTimeout(state.hintTimer);
        state.hintTimer = setTimeout(showHint, state.level <= 10 ? 12000 : 20000);
    }

    // ---------- Opening a box ----------

    function confetti(colors = ['#ff7eb6', '#4da3ff', '#ffd84a', '#5cc76a', '#a98bff', '#ff9a3c', '#3cc7c0']) {
        if (reduceMotion) {
            return;
        }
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

    // Shake, shake, shake... pop! Then `open` shows what was inside (once `image`, if any, has loaded).
    function shakeThenOpen(image, open) {
        const shakes = reduceMotion ? 0 : 3;
        for (let i = 0; i < shakes; i++) {
            setTimeout(() => sound.shake(i), 250 + i * 380);
        }
        const ready = image && image.decode ? image.decode().catch(() => { }) : Promise.resolve();
        ready.then(() => setTimeout(() => {
            el.panel.querySelector('.mm-reveal').classList.add('mm-reveal--open');
            el.panel.querySelector('.mm-reveal-words').classList.add('mm-reveal-words--shown');
            open();
            el.panel.querySelector('.mm-go').focus();
        }, shakes ? 1300 : 150));
    }

    // `how` is 'level' (found at the end of a maze) or 'first' (the very first box)
    function openBox(monster, how) {
        clearTimeout(state.hintTimer);
        const isNew = !state.found[monster.id];
        state.found[monster.id] = (state.found[monster.id] || 0) + 1;
        state.boxes++;
        if (how === 'level') {
            state.level++;
            state.coinStreak = 0;
            if (window.wave) window.wave('level', { game: 'monster-maze', n: state.level - 1 }); // counted on /stats
        }
        if (!state.buddy) {
            state.buddy = monster.id;
        }
        saveProgress();
        updateBar();

        const shine = monster.rarity === 'secret' ? 'SECRET monster!' : monster.rarity === 'rare' ? 'Rare monster!' : '';
        const title = isNew ? `You found ${monster.name}!` : `${monster.name} again!`;
        const seriesName = SERIES_BY_ID[monster.series].name;
        const allNow = foundAllIn(monster.series);
        const note = isNew ? (allNow ? `${monster.about} That's every ${seriesName} monster! 🎉` : monster.about)
            : allNow ? `You've found every ${seriesName} monster! ${moreMonstersHint()}`
                : `You have ${state.found[monster.id]} of them now. Who will be in the next box?`;
        showPanel(`
            <div class="mm-reveal mm-reveal--${monster.rarity}">
                <div class="mm-rays" aria-hidden="true"></div>
                <img class="mm-reveal-box" src="${picture('box')}" alt="">
                <img class="mm-reveal-monster" src="${picture(monster.id)}" alt="${escapeHtml(monster.name)}">
            </div>
            <div class="mm-reveal-words">
                ${shine ? `<p class="mm-rarity mm-rarity--${monster.rarity}">${shine}</p>` : ''}
                <h2 id="mm-panel-title" class="mm-panel-title">${escapeHtml(title)}</h2>
                <p class="mm-note">${isNew ? '<span class="mm-new">New!</span> ' : ''}${escapeHtml(note)}</p>
                <div class="mm-panel-buttons">
                    ${isNew && how === 'level' && state.buddy !== monster.id
                        ? `<button type="button" class="mm-button mm-button--pink" data-action="buddy" data-id="${monster.id}">Make ${escapeHtml(monster.name)} my buddy</button>` : ''}
                    <button type="button" class="mm-button mm-go" data-action="next">${how === 'first' ? 'Let\'s play!' : 'Next maze'}</button>
                </div>
            </div>
        `, 'reveal');

        const img = new Image();
        img.src = picture(monster.id);
        shakeThenOpen(img, () => {
            sound.reveal(monster.rarity);
            confetti();
            // Said with a cheer in front, which the voice says with more excitement
            speak((isNew ? 'Wow! ' : 'Yay! ') + (shine ? shine + ' ' : '') + title);
        });
    }

    // A box full of coins bursts open. The very first one says what coins are for.
    function openCoins(amount) {
        clearTimeout(state.hintTimer);
        const first = !state.coinBoxes;
        state.coins += amount;
        state.coinBoxes++;
        state.coinStreak++;
        state.boxes++;
        state.level++;
        saveProgress();
        if (window.wave) window.wave('level', { game: 'monster-maze', n: state.level - 1 }); // counted on /stats

        const shown = Math.min(12, Math.max(4, amount)); // a coin flying out for each one (up to 12)
        const burst = Array.from({ length: shown }, (_, i) => {
            const angle = i / shown * Math.PI * 2 + Math.random() * 0.4;
            const reach = 90 + Math.random() * 40;
            return `<span class="mm-burst-coin" style="--dx: ${Math.round(Math.cos(angle) * reach)}px; --dy: ${Math.round(Math.sin(angle) * reach * 0.75 - 10)}px;
                --spin: ${randomInt(-40, 40)}deg; --delay: ${(i * 0.04).toFixed(2)}s">${COIN_SVG}</span>`;
        }).join('');
        const canBuy = canBuySomething();
        const next = cheapestLeft();
        // Every new maze comes with its own monsters, so that's what the coins are really for
        const note = (first ? 'Coins! Save them up to buy new mazes, with new monsters in them, in the Shop. ' : '') + `You have ${state.coins} coins. ` +
            (canBuy ? (first ? 'That\'s enough for a new maze right now!' : 'You can buy a new maze with new monsters in the Shop!')
                : next ? `${next.price - state.coins} more for ${next.name} and its monsters!` : '').trim();
        showPanel(`
            <div class="mm-reveal mm-reveal--coins">
                <div class="mm-rays" aria-hidden="true"></div>
                <img class="mm-reveal-box" src="${picture('box')}" alt="">
                <div class="mm-burst" aria-hidden="true">${burst}</div>
                <p class="mm-reveal-amount" aria-hidden="true">+${amount}</p>
            </div>
            <div class="mm-reveal-words">
                <h2 id="mm-panel-title" class="mm-panel-title">${amount} coins!</h2>
                <p class="mm-note">${escapeHtml(note)}</p>
                <div class="mm-panel-buttons">
                    ${canBuy ? `<button type="button" class="mm-button mm-button--gold" data-action="shop" data-after="next">${COIN_SVG} Shop</button>` : ''}
                    <button type="button" class="mm-button mm-go" data-action="next">Next maze</button>
                </div>
            </div>
        `, 'reveal');

        shakeThenOpen(null, () => {
            sound.coins(Math.min(6, shown));
            confetti(['#ffd23f', '#ffe98a', '#ffb800', '#fff3c4', '#ff9a3c']);
            speak((amount >= BIGGEST_COIN_BOX ? 'Wow! ' : 'Yay! ') + amount + ' coins!'); // must match make_voices.py
            updateBar();
            bumpCoins();
        });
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
            <p class="mm-big">Find the mystery box at the end of every maze. What's inside? A monster, or coins!</p>
            <label class="mm-name">
                <span>What's your name?</span>
                <input type="text" maxlength="16" autocomplete="off" value="${escapeHtml(state.name)}">
            </label>
            <button type="button" class="mm-button mm-go" data-action="first-box">Open your first box!</button>
        `, 'welcome');
    }

    // One series at a time, with a tab for each (showing one of its monsters, or its shadow until
    // he's found one). It opens on the series that goes with the maze he's playing in.
    function showCollection(seriesId = state.theme) {
        clearTimeout(state.hintTimer);
        const shown = SERIES_BY_ID[seriesId] || series[0];
        const list = seriesMonsters(shown.id);
        const tabs = series.map(s => {
            const members = seriesMonsters(s.id);
            const face = members.find(m => state.found[m.id] && m.rarity === 'common') || members.find(m => state.found[m.id]);
            return `<button type="button" class="mm-tab${s.id === shown.id ? ' mm-tab--on' : ''}" data-action="collection" data-series="${s.id}"
                aria-label="${escapeHtml(s.name)}, ${foundCount(members)} of ${members.length} found"${s.id === shown.id ? ' aria-current="true"' : ''}>
                <img src="${picture((face || members[0]).id)}" alt=""${face ? '' : ' class="mm-tab-shadow"'}>
                <span>${foundCount(members)}/${members.length}</span>
            </button>`;
        }).join('');
        const cards = list.map(m => {
            const count = state.found[m.id] || 0;
            if (!count) {
                return `
                    <button type="button" class="mm-card mm-card--missing${m.rarity === 'secret' ? ' mm-card--secret' : ''}" data-action="missing" data-series="${m.series}">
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
        const owned = state.themes.includes(shown.id) || !THEME_BY_ID[shown.id];
        const note = !owned ? `Buy the ${shown.name} maze in the Shop, and its mystery boxes will have these monsters in them!`
            : foundAllIn(shown.id) ? 'You found them all! 🎉'
                : state.theme === shown.id ? 'The mystery boxes in this maze have these monsters. Who will be next?'
                    : `Play in the ${shown.name} maze (in the Shop) to find these monsters.`;
        showPanel(`
            <h2 id="mm-panel-title" class="mm-panel-title">My Monsters</h2>
            <div class="mm-tabs" role="group" aria-label="Monster series">${tabs}</div>
            <p class="mm-note"><strong>${escapeHtml(shown.name)}: ${foundCount(list)} of ${list.length} found.</strong> ${escapeHtml(note)}</p>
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
                <button type="button" class="mm-button" data-action="collection" data-series="${m.series}">Back</button>
                ${state.buddy === id ? `<span class="mm-note">${escapeHtml(m.name)} is your buddy!</span>`
                    : `<button type="button" class="mm-button mm-go" data-action="buddy" data-id="${id}">Make ${escapeHtml(m.name)} my buddy</button>`}
            </div>
        `, 'monster');
    }

    // ---------- The Shop: new looks for the maze, bought with coins ----------

    // A little maze in a theme's colors, with one of its monsters partway along (the buddy, if
    // the buddy comes from there) and the box at the end
    function themePreview(theme) {
        const walls = 'M0,0H5V3H0Z M1,0V2 M2,1V3 M3,0V2 M4,1V3';
        const trail = 'M0.5,0.5 V2.5 H1.5 V0.5 H2.5 V1.5';
        const paint = themePaint(theme.id, 5);
        const resident = BY_ID[state.buddy] && BY_ID[state.buddy].series === theme.id ? state.buddy : seriesMonsters(theme.id)[0].id;
        return `<span class="mm-theme-maze" aria-hidden="true">
            <svg viewBox="-0.1 -0.1 5.2 3.2" preserveAspectRatio="none">
                ${paint.defs}
                <path class="mm-trail" d="${trail}"${paint.trail}/>
                <path class="mm-trail-top" d="${trail}"/>
                <path class="mm-walls-shadow" d="${walls}"/>
                <path class="mm-walls" d="${walls}"${paint.walls}/>
            </svg>
            <img class="mm-theme-buddy" src="${picture(resident)}" alt="">
            <img class="mm-theme-box" src="${picture('box')}" alt="">
        </span>`;
    }

    function themeCard(theme) {
        const owned = state.themes.includes(theme.id), using = state.theme === theme.id;
        const tag = using ? '<span class="mm-theme-tag mm-theme-tag--using">Playing ✓</span>'
            : owned ? '<span class="mm-theme-tag">Play</span>'
                : `<span class="mm-theme-tag mm-theme-tag--price">${COIN_SVG}${theme.price}</span>`;
        const label = using ? 'playing now' : owned ? 'tap to play' : `${theme.price} coins`;
        const members = seriesMonsters(theme.id);
        const found = foundCount(members);
        const monstersLine = !owned ? `${members.length} new monsters!` : found === members.length ? `All ${found} found ✓` : `${found} of ${members.length} monsters`;
        return `
            <button type="button" class="mm-theme${using ? ' mm-theme--using' : ''}" data-action="theme" data-id="${theme.id}" data-theme="${theme.id}"
                aria-label="${escapeHtml(theme.name)}, ${label}, ${monstersLine}">
                ${themePreview(theme)}
                <span class="mm-theme-name">${escapeHtml(theme.name)}</span>
                <span class="mm-theme-monsters">${monstersLine}</span>
                ${tag}
            </button>`;
    }

    function shopNote() {
        const next = cheapestLeft();
        if (!next) {
            return 'You have every maze! Tap one to play in it.';
        }
        if (canBuySomething()) {
            return 'Tap a maze to buy it!';
        }
        return `Find coins in mystery boxes and at the ends of paths. ${next.price - state.coins} more for ${next.name}!`;
    }

    // `after` is what the done button does: 'close' the Shop, or start the 'next' maze
    function showShop(after) {
        clearTimeout(state.hintTimer);
        state.shopAfter = after;
        showPanel(`
            <h2 id="mm-panel-title" class="mm-panel-title">Maze Shop</h2>
            <p class="mm-shop-coins">${COIN_SVG}<span>${state.coins}</span></p>
            <p class="mm-note mm-shop-note">${escapeHtml(shopNote())}</p>
            <div class="mm-themes">${themes.map(themeCard).join('')}</div>
            <button type="button" class="mm-button mm-go" data-action="shop-done">${after === 'next' ? 'Next maze' : 'Back to the maze'}</button>
        `, 'shop');
    }

    function themeTapped(id, card) {
        const theme = THEME_BY_ID[id];
        const note = el.panel.querySelector('.mm-shop-note');
        if (state.theme === id) {
            note.textContent = `You're playing in ${theme.name}!`;
        } else if (state.themes.includes(id)) {
            applyTheme(id);
            saveProgress();
            el.panel.querySelector('.mm-themes').innerHTML = themes.map(themeCard).join('');
            note.textContent = `Now you're playing in ${theme.name}!`;
        } else if (theme.price <= state.coins) {
            showBuy(theme);
        } else {
            note.textContent = `You need ${theme.price - state.coins} more coins for ${theme.name}. Keep going!`;
            if (!reduceMotion) {
                card.animate([{ rotate: '0deg' }, { rotate: '-3deg' }, { rotate: '3deg' }, { rotate: '0deg' }], { duration: 300 });
            }
        }
    }

    function showBuy(theme) {
        showPanel(`
            <div class="mm-theme mm-theme--big" data-theme="${theme.id}">${themePreview(theme)}</div>
            <h2 id="mm-panel-title" class="mm-panel-title">Buy ${escapeHtml(theme.name)}?</h2>
            <p class="mm-big">It costs <span class="mm-price">${COIN_SVG}${theme.price}</span>. You have ${state.coins} coins.</p>
            <div class="mm-panel-buttons">
                <button type="button" class="mm-button" data-action="shop-back">Not now</button>
                <button type="button" class="mm-button mm-go" data-action="buy" data-id="${theme.id}">Buy it!</button>
            </div>
        `, 'buy');
    }

    function buyTheme(id) {
        const theme = THEME_BY_ID[id];
        if (state.themes.includes(id) || theme.price > state.coins) {
            showShop(state.shopAfter);
            return;
        }
        state.coins -= theme.price;
        state.themes.push(id);
        applyTheme(id);
        saveProgress();
        updateBar();
        showPanel(`
            <div class="mm-theme mm-theme--big mm-theme--new" data-theme="${theme.id}">${themePreview(theme)}</div>
            <p class="mm-rarity mm-rarity--rare">New maze!</p>
            <h2 id="mm-panel-title" class="mm-panel-title">${escapeHtml(theme.name)}!</h2>
            <p class="mm-note">Your mazes look like this now, and the mystery boxes have ${seriesMonsters(id).length} new monsters to find!
                You can switch back any time in the Shop.</p>
            <div class="mm-panel-buttons">
                <button type="button" class="mm-button" data-action="shop-back">Back to the Shop</button>
                <button type="button" class="mm-button mm-go" data-action="shop-done">${state.shopAfter === 'next' ? 'Next maze' : 'Let\'s play!'}</button>
            </div>
        `, 'bought');
        sound.reveal('rare');
        confetti();
        speak(`Yay! You got the ${theme.name} maze!`);
    }

    // The theme's colors are CSS (see monster-maze.css); only the rainbow walls need the maze drawn again
    function applyTheme(id) {
        state.theme = id;
        document.body.dataset.theme = id;
        if (state.maze) {
            renderMaze();
        }
    }

    // ---------- How each challenge works, shown the first time it turns up ----------

    const INTROS = {
        doors: { title: 'Locked gate!', art: () => keySvg(KEYS[0]), text: () => 'A gate is in the way! Find the key that matches its color, and the gate will swing open.' },
        storm: { title: 'Lightning cave!', art: () => `<span class="mm-intro-dark">${BOLT_SVG}</span>`, text: () => `It's dark in here, but lightning flashes every few seconds! Look quick and remember the way. ${buddyName()} has a little light too.` },
        portal: { title: 'Magic portals!', art: () => '<span class="mm-portal mm-portal--big"></span>', text: () => 'Step into a swirly portal. Whoosh, out the other one! Sometimes a portal is the only way past a wall.' },
        pocket: { title: 'Key behind a wall!', art: () => `${keySvg(KEYS[0])}<span class="mm-portal mm-portal--big"></span>`, text: () => 'The key is stuck behind a wall! Find a portal to get to it. Then step back into the portal to come back out and open the gate.' },
        portals2: { title: 'Two kinds of portals!', art: () => '<span class="mm-portal mm-portal--big mm-portal--0"></span><span class="mm-portal mm-portal--big mm-portal--1"></span>', text: () => 'Each portal takes you to the one with the same colors. Some help you get to the box. Some go somewhere else... maybe even to treasure!' },
        slime: { title: 'Slimes!', art: () => SLIME_SVG, text: () => `Slimes hide in side paths and slide out onto the path. If one bumps ${buddyName()}, back you go! Wait until it slides back into hiding, then hurry past.` },
        coins: { title: 'Coins!', art: () => COIN_SVG, text: () => 'Grab the coins at the ends of the paths! Mystery boxes have coins sometimes too. Save them up to buy new mazes in the Shop.' },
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
                locked gates with keys hidden in side paths (level 6), dark caves with lightning every few seconds (8), portals (10)
                and slimes that slide out of side paths onto the way (12). From level 10 every other maze needs a portal: either a wall
                cuts the maze in two, or a gate's key sits in a walled-off pocket that only a portal gets into. Extra portals turn up too,
                as shortcuts or secret rooms with treasure, so a portal isn't always the answer.</p>
            <p class="mm-note">Boxes hold a monster or coins, half and half (never three coin boxes in a row). Coins also sit at the ends of
                side paths, and buy new mazes in the Shop (the coin button). Every maze has its own monsters (12 in Candy Forest, 6 in each
                of the others), and boxes hold monsters from the maze he's playing in. Once he's found them all, its boxes are mostly coins.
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
                Coins: ${state.coins}. Mazes: ${state.themes.filter(id => THEME_BY_ID[id]).length} of ${themes.length}.</p>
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
            showCollection(button.dataset.series);
        } else if (action === 'monster') {
            showMonster(button.dataset.id);
        } else if (action === 'missing') {
            const where = SERIES_BY_ID[button.dataset.series];
            el.panel.querySelector('.mm-note').textContent = !state.themes.includes(where.id) && THEME_BY_ID[where.id]
                ? `Not found yet! It's in the mystery boxes of the ${where.name} maze, from the Shop.`
                : state.theme === where.id ? 'Not found yet! Keep going, and maybe the next box has it.'
                    : `Not found yet! Play in the ${where.name} maze to find it.`;
        } else if (action === 'buddy') {
            setBuddy(button.dataset.id);
            if (el.panel.dataset.kind === 'reveal') {
                button.replaceWith(Object.assign(document.createElement('span'), {
                    className: 'mm-note', textContent: `${BY_ID[button.dataset.id].name} is your buddy now!`,
                }));
            } else {
                showMonster(button.dataset.id);
            }
        } else if (action === 'close' && el.panel.dataset.kind === 'intro' && state.introQueue.length) {
            showIntro(state.introQueue.shift());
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
        } else if (action === 'shop') {
            showShop(button.dataset.after || 'close');
        } else if (action === 'shop-back') {
            showShop(state.shopAfter);
        } else if (action === 'theme') {
            themeTapped(button.dataset.id, button);
        } else if (action === 'buy') {
            buyTheme(button.dataset.id);
        } else if (action === 'shop-done') {
            hidePanel();
            if (state.shopAfter === 'next') {
                startLevel();
            } else {
                restartHintTimer();
            }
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
        } else if (action === 'shop' && !state.busy) {
            sound.click();
            showShop('close');
        }
    });

    // ---------- Off we go ----------

    document.body.dataset.theme = state.theme;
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
    window.MonsterMaze = { makeMaze, levelShape, explore, search, portalTwin, drawPrize, monsters, themes, state };
})();

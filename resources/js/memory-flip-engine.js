/*
 * The rules of Memory Flip, with nothing about how it looks: which pictures are on each level's
 * board, where the cards go, and what happens when one is flipped. memory-flip.js draws it, and
 * tools/memory-flip-check.js runs it in node to test every level of every theme.
 *
 * A theme (resources/memory-flip/<theme>/theme.json) is a list of items with an id, a name and
 * maybe a tier: 1 = everyone knows it, 2 = some people do, 3 = obscure.
 */
(function (root) {
    // How many pairs a board has, up to each level, and the number of turns to beat (a turn is two
    // cards). The goal is about what someone gets who remembers the last ten cards they saw, which
    // tools/memory-flip-check.js works out by playing each size a lot.
    const LADDER = [
        { to: 1, pairs: 4, goal: 7 },
        { to: 3, pairs: 6, goal: 11 },
        { to: 5, pairs: 8, goal: 15 },
        { to: 7, pairs: 10, goal: 19 },
        { to: 10, pairs: 12, goal: 24 },
        { to: 14, pairs: 14, goal: 29 },
        { to: 19, pairs: 15, goal: 32 },
        { to: 26, pairs: 18, goal: 41 },
        { to: 35, pairs: 20, goal: 47 },
        { to: Infinity, pairs: 24, goal: 60 },
    ];
    const pairsFor = level => LADDER.find(step => level <= step.to).pairs;

    // Special boards, where everything has something in common, start here and come every third level
    const SETS_FROM = 5;
    const SETS_EVERY = 3;

    // How much of a board is famous, known and obscure. There's something obscure from the start.
    const MIX = [
        { to: 3, share: [0.6, 0.15, 0.25] },
        { to: 7, share: [0.4, 0.25, 0.35] },
        { to: 14, share: [0.3, 0.25, 0.45] },
        { to: Infinity, share: [0.2, 0.2, 0.6] },
    ];

    const goalFor = pairs => (LADDER.find(step => pairs <= step.pairs) || LADDER[LADDER.length - 1]).goal;

    // ---------- Random, but the same every time for the same player ----------

    function hash(...parts) {
        let h = 0x811c9dc5;
        for (const ch of parts.join('|')) {
            h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
        }
        return h;
    }

    function seeded(seed) {
        let a = seed >>> 0;
        return () => {
            a = (a + 0x6d2b79f5) >>> 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function shuffle(list, rand) {
        const out = list.slice();
        for (let i = out.length - 1; i > 0; i--) {
            const j = Math.floor(rand() * (i + 1));
            [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
    }

    // ---------- Which pictures a level has ----------

    // Pictures are dealt from shuffled decks (one per tier and one per special board), so he sees
    // every one before any comes around again. That means working up from level 1 each time, which
    // is quick, and the work so far is kept.
    function dealer(theme, salt) {
        const tierOf = item => item.tier || 1;
        const all = theme.items.map(item => item.id);
        const known = new Set(all);
        const pools = { all };
        [1, 2, 3].forEach(tier => {
            pools['tier' + tier] = theme.items.filter(item => tierOf(item) === tier).map(item => item.id);
        });
        const sets = (theme.sets || []).map(set => ({ ...set, items: set.items.filter(id => known.has(id)) }));
        sets.forEach(set => {
            pools['set-' + set.id] = set.items;
        });
        const enemies = new Map();
        (theme.apart || []).forEach(group => group.forEach(id =>
            enemies.set(id, (enemies.get(id) || []).concat(group.filter(other => other !== id)))));

        const decks = {};
        const rounds = {};
        const boards = [null];
        let setTurn = 0;
        const setOrder = shuffle(sets, seeded(hash('sets', theme.id, salt)));

        // The next picture in a deck that can go on this board, or null if none can
        function draw(name, board) {
            const fits = id => !board.includes(id) && !(enemies.get(id) || []).some(other => board.includes(other));
            for (let tries = 0; tries < 2; tries++) {
                const deck = decks[name] || [];
                const at = deck.findIndex(fits);
                if (at >= 0) {
                    return deck.splice(at, 1)[0];
                }
                if (!pools[name].some(fits)) {
                    return null;
                }
                rounds[name] = (rounds[name] || 0) + 1;
                decks[name] = deck.concat(shuffle(pools[name].filter(id => !deck.includes(id)), seeded(hash(name, theme.id, salt, rounds[name]))));
            }
            return null;
        }

        function build(level) {
            const pairs = Math.min(pairsFor(level), all.length);
            const board = [];
            let set = null;
            if (level >= SETS_FROM && (level - SETS_FROM) % SETS_EVERY === 0 && setOrder.length) {
                for (let i = 0; i < setOrder.length && !set; i++) {
                    const next = setOrder[(setTurn + i) % setOrder.length];
                    if (next.items.length >= pairs + 1) {
                        set = next;
                        setTurn += i + 1;
                    }
                }
            }
            if (set) {
                while (board.length < pairs) {
                    const id = draw('set-' + set.id, board);
                    if (!id) {
                        break;
                    }
                    board.push(id);
                }
            } else {
                const share = MIX.find(step => level <= step.to).share;
                const counts = share.map(part => Math.round(part * pairs));
                counts[0] += pairs - counts[0] - counts[1] - counts[2];
                counts.forEach((count, i) => {
                    for (let n = 0; n < count; n++) {
                        const id = draw('tier' + (i + 1), board);
                        if (id) {
                            board.push(id);
                        }
                    }
                });
            }
            // A theme with few tiers (or none) fills the rest from everything
            while (board.length < pairs) {
                const id = draw('all', board);
                if (!id) {
                    break;
                }
                board.push(id);
            }
            return { level, pairs: board.length, goal: goalFor(board.length), items: board, set: set ? { id: set.id, name: set.name, line: set.line } : null };
        }

        return level => {
            while (boards.length <= level) {
                boards.push(build(boards.length));
            }
            return boards[level];
        };
    }

    // Two cards of each picture, shuffled. `deal` changes when the same level is played again.
    function dealCards(board, salt, deal) {
        return shuffle(board.items.concat(board.items), seeded(hash('cards', board.level, salt, deal)));
    }

    // ---------- How the cards fit the screen ----------

    // Columns and card size for `count` cards in a w × h space. Even rows look best, so a layout
    // with gaps in its last row has to make the cards a good bit bigger to win.
    function layout(count, w, h, gap, ratio) {
        let best = null;
        for (let cols = 2; cols <= count; cols++) {
            const rows = Math.ceil(count / cols);
            const width = Math.min((w - gap * (cols - 1)) / cols, ((h - gap * (rows - 1)) / rows) * ratio);
            const score = width * (count % cols ? 0.72 : 1);
            if (width > 0 && (!best || score > best.score)) {
                best = { cols, rows, width: Math.floor(width), height: Math.floor(width / ratio), score };
            }
        }
        return best;
    }

    // ---------- Playing ----------

    function newGame(cards, players = 1) {
        return { cards, players, player: 0, scores: Array(players).fill(0), turns: 0, up: [], found: [] };
    }

    const isFound = (game, i) => game.found.includes(game.cards[i]);
    const isWon = game => game.found.length * 2 === game.cards.length;

    // Turns the last two cards back over, if they didn't match
    function settle(game) {
        const back = game.up.length === 2 ? game.up : [];
        if (back.length) {
            game.up = [];
        }
        return back;
    }

    // Flips card i. Says what happened: 'first', 'match', 'miss', or null if it can't be flipped.
    // Two cards that didn't match are turned back over first, so a fast player never waits.
    function flip(game, i) {
        if (!(i >= 0 && i < game.cards.length) || isFound(game, i) || (game.up.length === 1 && game.up[0] === i)) {
            return null;
        }
        const back = settle(game);
        game.up.push(i);
        if (game.up.length === 1) {
            return { what: 'first', back };
        }
        game.turns++;
        const [a, b] = game.up;
        if (game.cards[a] === game.cards[b]) {
            game.found.push(game.cards[a]);
            game.scores[game.player]++;
            game.up = [];
            return { what: 'match', id: game.cards[a], cards: [a, b], back, won: isWon(game) };
        }
        // No match: the next player's turn (a match means going again)
        game.player = (game.player + 1) % game.players;
        return { what: 'miss', cards: [a, b], back };
    }

    const api = {
        LADDER, SETS_FROM, SETS_EVERY, pairsFor, goalFor, hash, seeded, shuffle, dealer, dealCards, layout,
        newGame, flip, settle, isFound, isWon,
    };
    root.MemoryFlipEngine = api;
    if (typeof module !== 'undefined') {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);

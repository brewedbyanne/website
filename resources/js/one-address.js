/*
 * One address for the games. The site answers at both annelwhitman.com and www.annelwhitman.com,
 * and a browser keeps a separate save for each address, so opening a game at the other one
 * looked like its progress was gone. (The server logs showed the same devices using both.)
 *
 * Now a game opened at www in a browser tab hands every game's save over to annelwhitman.com
 * and goes there instead. That page merges each save with the one it already has (see MERGE:
 * monsters found on either side are kept, the higher level wins and so on), and keeps a copy
 * of both as they were, under <key>.fromWww and <key>.beforeMerge, just in case. Nothing is
 * deleted at www, and a save is handed over again only if it has changed since.
 *
 * A game added to a Home Screen from www stays put: it always opens at that address, so its
 * save is safe there, and going to another address would take it out of the app.
 *
 * Loaded first on each game page, before the game reads its save. While it hands over, it
 * sets window.gameMoving so the game itself doesn't start at www.
 */
(function () {
    'use strict';

    const HOME = 'annelwhitman.com';
    const SAVES = ['makeWay.save', 'wordMine.save', 'monsterMaze.save', 'carCoder.save', 'storyBot.save'];

    function get(key) {
        try {
            return localStorage.getItem(key);
        } catch (e) {
            return null;
        }
    }

    function set(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch (e) { }
    }

    function parse(text) {
        try {
            return JSON.parse(text);
        } catch (e) {
            return null;
        }
    }

    const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
    const count = n => Number.isInteger(n) && n >= 0 ? n : 0;
    const union = (a, b) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])];

    // How far along a save is, to tell which of two is the one to build on
    const PROGRESS = {
        'makeWay.save': save => count(save.level) * 10000 + count(save.coins),
        'wordMine.save': save => count(save.spelled) + count(save.found),
        'monsterMaze.save': save => count(save.boxes) * 1000 + count(save.level),
        'carCoder.save': save => count(save.solved) * 1000 + count(save.level),
        'storyBot.save': save => count(save.round),
    };

    // Anything the other save has that the one further along doesn't: rides and mazes bought,
    // monsters found, challenges already explained, and the most coins
    const MERGE = {
        'makeWay.save': (best, other) => Object.assign(best, {
            owned: union(best.owned, other.owned),
            coins: Math.max(count(best.coins), count(other.coins)),
        }),
        'wordMine.save': best => best,
        'monsterMaze.save': (best, other) => {
            const found = Object.assign({}, isObject(other.found) ? other.found : {}, isObject(best.found) ? best.found : {});
            Object.keys(found).forEach(id => {
                found[id] = Math.max(count(isObject(best.found) ? best.found[id] : 0), count(isObject(other.found) ? other.found[id] : 0));
            });
            return Object.assign(best, {
                found,
                seen: union(best.seen, other.seen),
                themes: union(best.themes, other.themes),
                level: Math.max(count(best.level), count(other.level)) || 1,
                boxes: Math.max(count(best.boxes), count(other.boxes)),
                coins: Math.max(count(best.coins), count(other.coins)),
                coinBoxes: Math.max(count(best.coinBoxes), count(other.coinBoxes)),
                started: best.started === true || other.started === true,
                name: best.name || other.name || '',
                buddy: best.buddy || other.buddy,
            });
        },
        // Car Coder: the higher level, and new ideas already explained on either side
        'carCoder.save': (best, other) => Object.assign(best, {
            seen: union(best.seen, other.seen),
            level: Math.max(count(best.level), count(other.level)) || 1,
            solved: Math.max(count(best.solved), count(other.solved)),
            shortest: Math.max(count(best.shortest), count(other.shortest)),
            started: best.started === true || other.started === true,
            name: best.name || other.name || '',
        }),
        // Story Bot: stories read on either side, and each story's first try (the earlier one)
        'storyBot.save': (best, other) => {
            const mine = isObject(best.results) ? best.results : {};
            const theirs = isObject(other.results) ? other.results : {};
            const results = Object.assign({}, theirs, mine);
            Object.keys(theirs).forEach(id => {
                if (isObject(mine[id]) && isObject(theirs[id]) && String(theirs[id].date || '') < String(mine[id].date || '')) {
                    results[id] = theirs[id];
                }
            });
            return Object.assign(best, {
                results,
                played: union(best.played, other.played),
                seen: union(best.seen, other.seen),
                round: Math.max(count(best.round), count(other.round)),
                started: best.started === true || other.started === true,
                name: best.name || other.name || '',
            });
        },
    };

    function merge(key, mine, theirs) {
        if (!isObject(theirs)) {
            return mine;
        }
        if (!isObject(mine)) {
            return theirs;
        }
        const [best, other] = PROGRESS[key](theirs) > PROGRESS[key](mine) ? [theirs, mine] : [mine, theirs];
        // Saves from different versions of a game are only picked between, never mixed: the game
        // brings an older one up to date itself when it loads it
        if (best.version !== other.version) {
            return best;
        }
        return MERGE[key](Object.assign({}, best), other);
    }

    // At www in a browser tab: where to go instead, carrying the saves that haven't gone yet
    function handOffUrl(host = location.hostname) {
        if (host !== 'www.' + HOME) {
            return null;
        }
        const standalone = navigator.standalone === true ||
            window.matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches;
        if (standalone) {
            return null;
        }
        const carried = {};
        SAVES.forEach(key => {
            const text = get(key);
            if (text !== null && get(key + '.handedOver') !== text) {
                carried[key] = text;
                set(key + '.handedOver', text);
            }
        });
        const hash = Object.keys(carried).length ? '#carry=' + encodeURIComponent(JSON.stringify(carried)) : '';
        return 'https://' + HOME + location.pathname + location.search + hash;
    }

    // At annelwhitman.com, arriving from www with saves: merge them in. (Not checked against
    // where it came from, which a browser may not say, so a merge never silently fails. A made-up
    // link could at most add game progress; names lose anything that could be HTML.)
    function receive() {
        const match = /^#carry=(.+)$/.exec(location.hash);
        if (!match) {
            return;
        }
        history.replaceState(null, '', location.pathname + location.search); // tidy up the address bar
        let carried = null;
        try {
            carried = JSON.parse(decodeURIComponent(match[1]));
        } catch (e) { }
        if (!isObject(carried)) {
            return;
        }
        SAVES.forEach(key => {
            const theirs = typeof carried[key] === 'string' ? parse(carried[key]) : null;
            if (!isObject(theirs)) {
                return;
            }
            if (typeof theirs.name === 'string') {
                theirs.name = theirs.name.replace(/[<>&"']/g, '').slice(0, 16);
            }
            const mineText = get(key);
            set(key + '.fromWww', carried[key]);
            if (mineText !== null) {
                set(key + '.beforeMerge', mineText);
            }
            set(key, JSON.stringify(merge(key, parse(mineText), theirs)));
        });
    }

    const url = handOffUrl();
    if (url) {
        window.gameMoving = true;
        location.replace(url);
    } else {
        receive();
    }

    // For checking in the browser console
    window.OneAddress = { merge, handOffUrl, receive };
})();

/*
 * Moving the site from annelwhitman.com to anne.whitman.page without losing anyone's progress.
 *
 * A browser keeps saves (game progress, puzzle streaks, the theme you picked) separately for
 * each address, so a plain redirect would leave them all behind at the old one. Instead:
 *
 *   - In a browser tab, every page at the old address (with or without www) goes by moving.html
 *     there (see .htaccess). It packs the saves into the link to moved.html at the new address,
 *     which merges them with anything already there and goes on to the page you asked for. It
 *     takes a blink and needs no buttons.
 *   - An app added to a Home Screen can't follow a link out of itself, and its saves are walled
 *     off from the browser's. So moving.html sends that app's saves to the server
 *     (api/move.php) and explains how to add the game from the new address. The new app picks
 *     them up by itself when it's opened on the same Wi-Fi, or with the short code the old app
 *     shows if the Wi-Fi's address changed in between.
 *
 * Merging never loses progress: the further-along save wins, and anything only the other one
 * has (rides bought, monsters found and so on, see MERGE) is added to it. What was there before
 * is kept under <key>.beforeMove, just in case.
 *
 * Loaded on moving.html, moved.html and first on each game page, before the game reads its save.
 * (Before the move, this file sent games at www to annelwhitman.com the same way.)
 */
(function () {
    'use strict';

    // ---------- Where things are ----------

    const HOME = 'anne.whitman.page';
    const OLD = ['annelwhitman.com', 'www.annelwhitman.com'];
    // New Home Screen apps stop asking the server for saves after this; api/move.php is gone by then
    const ASK_UNTIL = '2027-02-28';

    // On a laptop (php -S with tools/dev/php-router.php), 127.0.0.1 plays the old address and
    // localhost the new one, and ?standalone=1 pretends to be a Home Screen app
    const host = location.hostname;
    const local = host === '127.0.0.1' || host === 'localhost';
    const atOld = local ? host === '127.0.0.1' : OLD.indexOf(host) >= 0;
    const atHome = local ? host === 'localhost' : host === HOME;
    const homeOrigin = local ? 'http://localhost:' + location.port : 'https://' + HOME;
    // Every game's manifest asks for standalone. Don't also check display-mode: fullscreen, which a
    // plain browser window in full screen matches too (Chrome on a Mac), sending it down the app path.
    const standalone = navigator.standalone === true ||
        window.matchMedia('(display-mode: standalone)').matches ||
        (local && /[?&]standalone=1(&|$)/.test(location.search));

    // ---------- What moves ----------

    const GAMES = {
        'make-way': ['makeWay.save', 'Make Way!'],
        'word-mine': ['wordMine.save', 'Word Mine'],
        'monster-maze': ['monsterMaze.save', 'Monster Maze'],
        'car-coder': ['carCoder.save', 'Car Coder'],
        'story-bot': ['storyBot.save', 'Story Bot'],
        'switching-yard': ['switchingYard.save', 'Switching Yard'],
        'memory-flip': ['memoryFlip.save', 'Memory Flip'],
    };
    const GAME_SAVES = Object.keys(GAMES).map(slug => GAMES[slug][0]);
    // The same list is in api/move.php. Not the books page's copy of a Goodreads export: it can be
    // big, and uploading the export again at the new address brings it back.
    const KEYS = GAME_SAVES.concat([
        'qotd.save', 'shipIt.save', 'dialItIn.save', 'bugSquashBest',
        'theme', 'wave-ignore', 'guestbook.mine',
    ]);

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
        'switchingYard.save': save => count(save.solved) * 1000 + count(save.level),
        'memoryFlip.save': save => count(save.solved) * 1000 + count(save.level),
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
        // Switching Yard: the higher level, and new ideas already explained on either side. A yard
        // half done stays with the save further along.
        'switchingYard.save': (best, other) => Object.assign(best, {
            seen: union(best.seen, other.seen),
            level: Math.max(count(best.level), count(other.level)) || 1,
            solved: Math.max(count(best.solved), count(other.solved)),
            shortest: Math.max(count(best.shortest), count(other.shortest)),
            started: best.started === true || other.started === true,
            name: best.name || other.name || '',
        }),
        // Memory Flip: the higher level. A board half done stays with the save further along, and so
        // does the number his boards are dealt from.
        'memoryFlip.save': (best, other) => Object.assign(best, {
            level: Math.max(count(best.level), count(other.level)) || 1,
            solved: Math.max(count(best.solved), count(other.solved)),
            goals: Math.max(count(best.goals), count(other.goals)),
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

    function mergeGame(key, mine, theirs) {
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

    // One key: what to keep, given the text here (or null) and the text that arrived
    function combine(key, mine, theirs) {
        if (GAME_SAVES.indexOf(key) >= 0) {
            const save = parse(theirs);
            if (!isObject(save)) {
                return mine;
            }
            // Names come from a link anyone could make, so they lose anything that could be HTML
            if (typeof save.name === 'string') {
                save.name = save.name.replace(/[<>&"']/g, '').slice(0, 16);
            }
            return JSON.stringify(mergeGame(key, parse(mine), save));
        }
        if (key === 'bugSquashBest') {
            return String(Math.max(Number(mine) || 0, Number(theirs) || 0));
        }
        // Everything else (puzzle streaks, the theme, "don't count my visits") stays as it is here
        // if it's here already
        return mine !== null ? mine : theirs;
    }

    // Takes in { key: text } from the old address. Returns whether anything changed.
    function absorb(carried) {
        if (!isObject(carried)) {
            return false;
        }
        let changed = false;
        KEYS.forEach(key => {
            if (typeof carried[key] !== 'string') {
                return;
            }
            const mine = get(key);
            const next = combine(key, mine, carried[key]);
            if (next !== null && next !== mine) {
                if (mine !== null) {
                    set(key + '.beforeMove', mine);
                }
                set(key, next);
                changed = true;
            }
        });
        return changed;
    }

    function collect() {
        const saves = {};
        KEYS.forEach(key => {
            const text = get(key);
            if (text !== null) {
                saves[key] = text;
            }
        });
        return saves;
    }

    // A path on this site, never a link to somewhere else (// and /\ would leave it)
    const isPath = to => typeof to === 'string' && /^\/(?![/\\])/.test(to);

    // ---------- At the old address: moving.html ----------

    function leave() {
        const params = new URLSearchParams(location.search);
        let to = params.get('to');
        params.delete('to');
        params.delete('standalone');
        to = (isPath(to) ? to : '/') + (params.toString() ? '?' + params : '') + location.hash;

        if (standalone) {
            packForApp(to);
            return;
        }
        const saves = collect();
        location.replace(Object.keys(saves).length
            ? homeOrigin + '/moved.html#' + encodeURIComponent(JSON.stringify({ to, saves }))
            : homeOrigin + to);
    }

    // In a Home Screen app: send its saves to the server and say how to get the new one
    function packForApp(to) {
        const $ = selector => document.querySelector(selector);
        const page = to.replace(/[?#].*$/, '');
        const game = GAMES[page.replace(/^\//, '').replace(/\.html$/, '')];
        const address = homeOrigin.replace(/^https?:\/\//, '') + (page === '/' ? '' : page);

        $('.mv-tab').hidden = true;
        $('.mv-app').hidden = false;
        $('.mv-name').textContent = game ? game[1] : 'This page';
        $('.mv-link').href = homeOrigin + page;
        $('.mv-link').textContent = address;

        const saves = collect();
        if (!Object.keys(saves).length) {
            return;
        }
        $('.mv-packing').hidden = false;
        fetch('/api/move.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ saves }),
        })
            .then(r => r.json())
            .then(result => {
                if (!result.ok || !result.code) {
                    throw new Error(result.error);
                }
                $('.mv-code').textContent = result.code.slice(0, 3) + ' ' + result.code.slice(3);
                $('.mv-packed').hidden = false;
            })
            .catch(() => {
                $('.mv-failed').hidden = false;
            })
            .finally(() => {
                $('.mv-packing').hidden = true;
            });
    }

    // ---------- At the new address: moved.html ----------

    function arrive() {
        let carried = null;
        try {
            carried = JSON.parse(decodeURIComponent(location.hash.slice(1)));
        } catch (e) { }
        if (isObject(carried)) {
            absorb(carried.saves);
        }
        location.replace(carried && isPath(carried.to) ? carried.to : '/');
    }

    // ---------- At the new address, in a Home Screen app: collect from the server ----------

    function ask(url) {
        return fetch(url, { cache: 'no-store' })
            .then(r => r.json())
            .then(result => {
                if (!result.ok || !Array.isArray(result.found) || !result.found.length) {
                    return null;
                }
                let changed = false;
                result.found.forEach(sent => {
                    changed = absorb(sent.saves) || changed;
                });
                set('move.collected', new Date().toISOString());
                return changed;
            });
    }

    // Starts the game again so it reads the merged save. Some browsers don't keep what a page stores,
    // and then every load looks like the first one: collect, reload, collect, reload, several times
    // a second. So this needs the "collected" mark to have stuck, and leaves a note in window.name,
    // which lasts through a reload even when storage doesn't. Returns whether it's reloading.
    const RELOADED = 'move.reloaded';

    function startAgain() {
        if (!get('move.collected')) {
            return false;
        }
        window.name = RELOADED;
        location.reload();
        return true;
    }

    function collectForApp() {
        if (window.name === RELOADED) {
            return; // just did this
        }
        const game = GAMES[location.pathname.split('/').pop().replace(/\.html$/, '')];
        const today = new Date().toISOString().slice(0, 10);
        if (!game || get('move.collected') || today > ASK_UNTIL) {
            return;
        }
        ask('/api/move.php')
            .then(changed => {
                if (changed) {
                    startAgain(); // the game read its save already
                } else if (changed === null && !get('move.noCode')) {
                    const save = parse(get(game[0]));
                    if (!isObject(save) || PROGRESS[game[0]](save) === 0) {
                        offerCode();
                    }
                }
            })
            .catch(() => { /* offline or the server's gone: nothing to collect */ });
    }

    // Nothing came from this Wi-Fi and the game hasn't been played here yet: maybe the old app
    // was opened somewhere else. Offer the code it showed, in a strip along the bottom.
    function offerCode() {
        const bar = document.createElement('form');
        bar.setAttribute('aria-label', 'Bring progress from the old app');
        bar.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;display:flex;flex-wrap:wrap;' +
            'align-items:center;gap:8px;padding:10px 12px;border-radius:14px;background:#1f2430;color:#fff;' +
            'font:15px/1.3 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)';
        bar.innerHTML =
            '<label for="mv-code" style="flex:1 1 220px">Moving from the old app? Type the code it showed you.</label>' +
            '<input id="mv-code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="8" ' +
            'style="width:7.5em;padding:8px 10px;border:0;border-radius:8px;font:inherit;letter-spacing:.1em;text-transform:uppercase">' +
            '<button style="padding:8px 14px;border:0;border-radius:999px;background:#ffd84d;color:#1f2430;font:inherit;font-weight:700">Bring it</button>' +
            '<button type="button" aria-label="No thanks" style="padding:8px 10px;border:0;background:none;color:#fff;font:inherit">✕</button>' +
            '<p role="status" style="flex-basis:100%;margin:0;font-size:13px" hidden></p>';
        const say = bar.querySelector('p');
        bar.querySelector('button[type=button]').addEventListener('click', () => {
            set('move.noCode', '1');
            bar.remove();
        });
        bar.addEventListener('submit', event => {
            event.preventDefault();
            const code = bar.querySelector('input').value.replace(/[^a-z0-9]/gi, '');
            if (code.length !== 6) {
                say.textContent = 'The code is 6 letters and numbers.';
                say.hidden = false;
                return;
            }
            ask('/api/move.php?code=' + encodeURIComponent(code))
                .then(changed => {
                    if (changed && startAgain()) {
                        return;
                    }
                    say.textContent = changed ? 'This app isn\'t keeping saves right now. Close it, open it again and retry.' :
                        changed === false ? 'That progress is already here!' : 'That code didn\'t match. Check it on the old app.';
                    say.hidden = false;
                })
                .catch(() => {
                    say.textContent = 'Couldn\'t reach the site. Check the Wi-Fi and try again.';
                    say.hidden = false;
                });
        });
        document.body.append(bar);
    }

    // ---------- Off we go ----------

    const page = location.pathname.split('/').pop();
    if (atOld && page === 'moving.html') {
        leave();
    } else if (atHome && page === 'moved.html') {
        arrive();
    } else if (atHome && standalone) {
        if (document.body) {
            collectForApp();
        } else {
            document.addEventListener('DOMContentLoaded', collectForApp);
        }
    }

    // For checking in the browser console
    window.OneAddress = { mergeGame, absorb, collect, offerCode };
})();

/*
 * Memory Flip: turn over two cards at a time and find the matches. The boards get bigger, famous
 * pictures are mixed with obscure ones, and every third level is a special board where everything
 * has something in common (all wings, all from Italy).
 *
 * What's on the cards is a theme: a folder in resources/memory-flip with a theme.json and its
 * pictures. Nothing here knows about any one theme. tools/memory-flip/make_theme.py makes a new
 * one from a folder of pictures, and a Theme button shows up once there are two.
 *
 * The rules are in memory-flip-engine.js, which also checks every level.
 */
(function () {
    const E = window.MemoryFlipEngine;
    const LINES = window.MEMORY_FLIP_LINES;
    const THEMES = 'resources/memory-flip/';
    const RATIO = 1.12; // a card's width for its height
    const MISS_TIME = 1300; // ms two cards that don't match stay up (tapping another card is quicker)

    // ---------- Saved progress (kept on this device only) ----------
    //
    // One object in localStorage under memoryFlip.save, with a version number. If its shape ever
    // has to change, bump SAVE_VERSION and add a step to UPGRADES; the old save is copied to
    // memoryFlip.backup.v<old version> first. A new field with a default doesn't need that.

    const SAVE_KEY = 'memoryFlip.save';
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
            const backupKey = 'memoryFlip.backup.v' + save.version;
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

    const state = {
        name: typeof saved.name === 'string' ? saved.name.slice(0, 16) : '',
        muted: saved.muted === true,
        started: saved.started === true,
        level: isCount(saved.level) && saved.level >= 1 ? saved.level : 1,
        solved: isCount(saved.solved) ? saved.solved : 0, // boards finished
        goals: isCount(saved.goals) ? saved.goals : 0, // ...without going over the goal
        players: saved.players === 2 ? 2 : 1,
        themeId: typeof saved.theme === 'string' ? saved.theme : '',
        // His own random number, so his boards are his own (and the same level stays the same)
        salt: isCount(saved.salt) && saved.salt > 0 ? saved.salt : 1 + Math.floor(Math.random() * 1e9),
        resume: saved.board && typeof saved.board === 'object' ? saved.board : null, // a board in progress

        themes: [], // what there is to pick from
        theme: null, // the one in use
        items: new Map(), // its pictures by id
        dealer: null,
        board: null, // which pictures are on this level (from the engine)
        game: null, // the cards, and what's been flipped
        deal: 0, // goes up when the same level is played again, so the cards move
        peeked: false,
        busy: true, // nothing to tap yet (loading, peeking or finished)
        missTimer: 0,
    };

    function saveProgress() {
        const g = state.game;
        storageSet(SAVE_KEY, JSON.stringify({
            version: SAVE_VERSION,
            name: state.name,
            muted: state.muted,
            started: state.started,
            level: state.level,
            solved: state.solved,
            goals: state.goals,
            players: state.players,
            theme: state.themeId,
            salt: state.salt,
            board: g && !E.isWon(g) ? {
                theme: state.theme.id, level: state.board.level, deal: state.deal, players: g.players, cards: g.cards,
                found: g.found, turns: g.turns, player: g.player, scores: g.scores, peeked: state.peeked,
            } : state.resume,
        }));
    }

    // ---------- Sounds ----------

    const sound = (function () {
        // One audio context for the whole page, which game-audio.js keeps working on iPads
        // (they stop it whenever the app goes to the background or the screen locks)
        const shared = window.gameAudio || { get: () => null, wake: () => null };

        function tone({ freq, to, dur = 0.15, type = 'sine', vol = 0.1, delay = 0 }) {
            const a = !state.muted && shared.get();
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
            wake: shared.wake,
            click: () => tone({ freq: 880, dur: 0.05, type: 'triangle', vol: 0.06 }),
            flip: () => tone({ freq: 420, to: 760, dur: 0.08, type: 'triangle', vol: 0.09 }),
            back: () => tone({ freq: 420, to: 260, dur: 0.1, type: 'triangle', vol: 0.06 }),
            match: () => [660, 990].forEach((freq, i) => tone({ freq, dur: 0.22, type: 'triangle', vol: 0.11, delay: i * 0.09 })),
            win: () => [523, 659, 784, 1047, 1319].forEach((freq, i) => tone({ freq, dur: 0.25, type: 'triangle', vol: 0.1, delay: i * 0.1 })),
        };
    })();

    // Saying things out loud. Each line is recorded in a natural voice (resources/audio/memory-flip,
    // made by tools/voices/make_voices.py); a line that hasn't been recorded yet is read by the
    // device's own voice instead.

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
        speechSynthesis.speak(words);
    }

    // Recordings are kept once loaded. Something new to say cuts off what was being said.
    const recordings = new Map();
    let latest = null;
    let playing = null;

    function loadRecording(text, audio) {
        if (!recordings.has(text)) {
            recordings.set(text, fetch(`resources/audio/memory-flip/${clipName(text)}.m4a`)
                .then(response => response.ok ? response.arrayBuffer() : Promise.reject(new Error(response.status)))
                .then(data => new Promise((ok, fail) => audio.decodeAudioData(data, ok, fail)))
                .catch(error => {
                    recordings.delete(text);
                    throw error;
                }));
        }
        return recordings.get(text);
    }

    function speak(text) {
        if (state.muted || !text) {
            return;
        }
        const audio = sound.wake();
        if (!audio) {
            speakWithDevice(text);
            return;
        }
        const asked = {};
        latest = asked;
        loadRecording(text, audio).then(clip => {
            if (latest !== asked) {
                return;
            }
            if (playing) {
                try {
                    playing.stop();
                } catch (e) { }
            }
            playing = audio.createBufferSource();
            playing.buffer = clip;
            playing.connect(audio.destination);
            playing.start();
        }, () => {
            if (latest === asked) {
                speakWithDevice(text);
            }
        });
    }

    // ---------- The page ----------

    const root = document.getElementById('memory-flip');
    root.innerHTML = `
        <header class="mf-bar">
            <h1 class="mf-title">Memory Flip</h1>
            <span class="mf-level"></span>
            <div class="mf-buttons">
                <button type="button" class="mf-button" data-action="themes" hidden>Theme</button>
                <button type="button" class="mf-button" data-action="players"></button>
                <button type="button" class="mf-button" data-action="peek">Peek</button>
                <button type="button" class="mf-button mf-sound" data-action="sound"></button>
            </div>
        </header>
        <main class="mf-main">
            <div class="mf-board" role="group" aria-label="The cards"></div>
        </main>
        <footer class="mf-foot">
            <div class="mf-score"></div>
            <p class="mf-message" aria-live="polite"></p>
        </footer>
        <div class="mf-overlay" hidden>
            <div class="mf-panel" role="dialog" aria-modal="true" aria-labelledby="mf-panel-title"></div>
        </div>`;

    const find = selector => root.querySelector(selector);
    const el = {
        title: find('.mf-title'), level: find('.mf-level'), main: find('.mf-main'), board: find('.mf-board'),
        score: find('.mf-score'), message: find('.mf-message'), overlay: find('.mf-overlay'), panel: find('.mf-panel'),
        themes: find('[data-action="themes"]'), players: find('[data-action="players"]'),
        peek: find('[data-action="peek"]'), sound: find('[data-action="sound"]'),
    };

    const escapeHtml = text => String(text).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    const pick = list => list[Math.floor(Math.random() * list.length)];
    const pictureUrl = item => `${THEMES}${state.theme.id}/${item.file}`;
    const playerName = i => i === 0 && state.name ? state.name : `Player ${i + 1}`;

    // A line under the board: a picture's name and something about it, or what to do
    function say(text, about = '') {
        el.message.innerHTML = about || about === null ? `<b>${escapeHtml(text)}</b>${about ? ` <span>${escapeHtml(about)}</span>` : ''}` : escapeHtml(text);
    }

    const sayItem = item => say(item.name, item.about || null);

    // ---------- The cards ----------

    const cardEls = () => [...el.board.children];
    const isUp = i => state.game.up.includes(i) || E.isFound(state.game, i);

    function buildCards() {
        el.board.innerHTML = state.game.cards.map((id, i) => `
            <button type="button" class="mf-card" data-card="${i}" style="--wait: ${Math.min(i * 22, 600)}ms">
                <span class="mf-inner">
                    <span class="mf-back"></span>
                    <span class="mf-face"><img src="${escapeHtml(pictureUrl(state.items.get(id)))}" alt="" draggable="false"></span>
                </span>
            </button>`).join('');
        fit();
        cardEls().forEach((_, i) => paint(i));
    }

    // Shows card i the way the game has it. The name is only in the label once it's face up.
    function paint(i) {
        const card = el.board.children[i];
        const found = E.isFound(state.game, i);
        const up = isUp(i);
        card.classList.toggle('mf-card--up', up);
        card.classList.toggle('mf-card--found', found);
        card.setAttribute('aria-label', up ? state.items.get(state.game.cards[i]).name + (found ? ', matched' : '') : `Card ${i + 1}, face down`);
    }

    function fit() {
        if (!state.game) {
            return;
        }
        const box = el.main.getBoundingClientRect();
        const style = getComputedStyle(el.main);
        const w = box.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const h = box.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
        const gap = Math.min(w, h) < 520 ? 5 : 10;
        const best = E.layout(state.game.cards.length, w, h, gap, RATIO);
        // A few cards on a big screen don't need to be huge
        const width = Math.min(best.width, 260);
        state.cols = best.cols;
        el.board.style.setProperty('--cols', best.cols);
        el.board.style.setProperty('--card', width + 'px');
        el.board.style.setProperty('--tall', Math.floor(width / RATIO) + 'px');
        el.board.style.setProperty('--gap', gap + 'px');
    }

    function update() {
        const g = state.game;
        el.level.textContent = `Level ${state.board.level}` + (state.board.set ? `: ${state.board.set.name}` : '');
        el.sound.textContent = state.muted ? '🔇' : '🔊';
        el.sound.setAttribute('aria-label', state.muted ? 'Sound off' : 'Sound on');
        el.players.textContent = state.players === 2 ? '2 players' : '1 player';
        el.peek.disabled = state.peeked || state.busy;
        el.themes.hidden = state.themes.length < 2;
        el.score.innerHTML = g.players === 1 ?
            `<span class="mf-turns"><b>${g.turns}</b> of ${state.board.goal} turns</span>` :
            g.scores.map((score, i) => `<span class="mf-player mf-player--${i + 1}${g.player === i && !E.isWon(g) ? ' mf-player--on' : ''}">${escapeHtml(playerName(i))} <b>${score}</b></span>`).join('');
    }

    // ---------- Playing ----------

    function tapCard(i) {
        const g = state.game;
        if (state.busy) {
            return;
        }
        sound.wake();
        // A matched card says its name again
        if (E.isFound(g, i)) {
            const item = state.items.get(g.cards[i]);
            sayItem(item);
            speak(item.name);
            return;
        }
        clearTimeout(state.missTimer);
        const result = E.flip(g, i);
        if (!result) {
            return;
        }
        sound.flip();
        result.back.forEach(paint);
        if (result.what === 'first') {
            paint(i);
        } else {
            result.cards.forEach(paint);
        }
        if (result.what === 'match') {
            const item = state.items.get(result.id);
            result.cards.forEach(n => el.board.children[n].classList.add('mf-card--cheer'));
            sound.match();
            sayItem(item);
            speak(item.name);
            if (result.won) {
                won();
            }
        } else if (result.what === 'miss') {
            state.missTimer = setTimeout(turnBack, MISS_TIME);
        }
        update();
        saveProgress();
    }

    function turnBack() {
        const back = E.settle(state.game);
        if (back.length) {
            sound.back();
            back.forEach(paint);
        }
    }

    // Shows every card for a moment, once a board
    function peek() {
        if (state.busy || state.peeked) {
            return;
        }
        clearTimeout(state.missTimer);
        turnBack();
        state.game.up = []; // one card already up goes back too
        state.peeked = true;
        state.busy = true;
        const cards = cardEls();
        cards.forEach(card => card.classList.add('mf-card--up'));
        sound.flip();
        speak(LINES.peek);
        say(LINES.peek);
        update();
        const game = state.game;
        setTimeout(() => {
            if (state.game !== game) {
                return;
            }
            state.busy = false;
            cards.forEach((_, i) => paint(i));
            sound.back();
            update();
            saveProgress();
        }, 1500 + cards.length * 45);
    }

    function won() {
        const g = state.game;
        const beat = g.players === 1 && g.turns <= state.board.goal;
        const finished = state.board.level;
        state.busy = true;
        state.solved++;
        state.goals += beat ? 1 : 0;
        state.level = Math.max(state.level, finished + 1);
        state.resume = null;
        if (window.wave) {
            window.wave('level', { game: 'memory-flip', n: finished }); // counted on /stats
        }
        setTimeout(() => {
            if (state.game !== g) {
                return;
            }
            const best = Math.max(...g.scores);
            const winner = g.scores.filter(score => score === best).length > 1 ? -1 : g.scores.indexOf(best);
            sound.win();
            confetti();
            setTimeout(() => speak(g.players === 2 ? winner < 0 ? LINES.tie : LINES.wins[winner] : beat ? LINES.goal : pick(LINES.cheers)), 600);
            showWin(beat, winner);
        }, 1500); // time to hear the last one's name
    }

    function startBoard(resume) {
        clearTimeout(state.missTimer);
        state.board = state.dealer(state.level);
        state.peeked = false;
        state.game = E.newGame(E.dealCards(state.board, state.salt, state.deal), state.players);
        if (resume) {
            Object.assign(state.game, resume);
        }
        state.resume = null;
        state.busy = false;
        buildCards();
        update();
        const set = state.board.set;
        if (set) {
            say(set.line, null);
        } else {
            say(state.players === 2 ? 'Find a match and you go again!' : `Find all ${state.board.pairs} pairs. Try to do it in ${state.board.goal} turns!`);
        }
        saveProgress();
    }

    // The board that was being played when the page closed, if it still makes sense
    function savedBoard() {
        const r = state.resume;
        const list = value => Array.isArray(value) ? value : [];
        if (!r || r.theme !== state.theme.id || r.level !== state.level) {
            return null;
        }
        const wanted = state.dealer(state.level).items.slice().sort().join();
        const cards = list(r.cards);
        const players = r.players === 2 ? 2 : 1;
        if ([...new Set(cards)].sort().join() !== wanted || !cards.every(id => cards.filter(c => c === id).length === 2) ||
            players !== state.players || list(r.scores).length !== players || !list(r.scores).every(isCount) || !isCount(r.turns)) {
            return null;
        }
        const found = [...new Set(list(r.found))].filter(id => cards.includes(id));
        if (found.length * 2 >= cards.length) {
            return null;
        }
        state.deal = isCount(r.deal) ? r.deal : 0;
        return { game: { cards, found, turns: r.turns, scores: r.scores, player: r.player === 1 && players === 2 ? 1 : 0 }, peeked: r.peeked === true };
    }

    // ---------- Themes ----------

    async function loadTheme(id) {
        const theme = await fetch(`${THEMES}${id}/theme.json`).then(r => r.ok ? r.json() : Promise.reject(new Error(r.status)));
        state.theme = theme;
        state.themeId = id;
        state.items = new Map(theme.items.map(item => [item.id, item]));
        state.dealer = E.dealer(theme, state.salt);
        Object.entries(theme.colors || {}).forEach(([key, color]) => document.documentElement.style.setProperty('--' + key, color));
        if (theme.back) {
            document.documentElement.style.setProperty('--back-picture', `url("${new URL(`${THEMES}${id}/${theme.back}`, location.href)}")`);
        } else {
            document.documentElement.style.removeProperty('--back-picture'); // the stylesheet has a plain one
        }
        const bar = document.querySelector('meta[name="theme-color"]');
        if (bar && theme.colors) {
            bar.content = theme.colors.page;
        }
    }

    async function changeTheme(id) {
        hidePanel();
        if (id === state.theme.id) {
            return;
        }
        state.busy = true;
        try {
            await loadTheme(id);
            state.deal = 0;
            startBoard();
        } catch (e) {
            state.busy = false;
            say('That theme didn\'t load. Check the internet and try again.');
        }
    }

    // ---------- Panels ----------

    function showPanel(html, kind) {
        el.panel.innerHTML = html;
        el.panel.dataset.kind = kind;
        el.overlay.hidden = false;
        el.panel.scrollTop = 0;
        const go = el.panel.querySelector('.mf-go');
        if (go) {
            go.focus({ preventScroll: true });
        }
    }

    function hidePanel() {
        el.overlay.hidden = true;
        el.panel.dataset.kind = '';
    }

    const credit = () => state.theme.credit ? `<p class="mf-credit">${escapeHtml(state.theme.credit)}</p>` : '';
    const pictureOf = id => `<img src="${escapeHtml(pictureUrl(state.items.get(id)))}" alt="">`;

    function showWelcome() {
        const four = state.board.items.slice(0, 3);
        showPanel(`
            <div class="mf-samples">${four.concat(four[0]).map(id => `<span>${pictureOf(id)}</span>`).join('')}</div>
            <h2 id="mf-panel-title" class="mf-panel-title">Memory Flip</h2>
            <p class="mf-big">Flip two cards at a time. If they match, they stay up. Remember where everything is and find them all!</p>
            <label class="mf-name">
                <span>What's your name?</span>
                <input type="text" maxlength="16" autocomplete="off" value="${escapeHtml(state.name)}">
            </label>
            <button type="button" class="mf-button mf-go" data-action="start">Let's play!</button>
            ${credit()}`, 'welcome');
    }

    function showWin(beat, winner) {
        const g = state.game;
        const title = g.players === 1 ? `Level ${state.board.level} done!` : winner < 0 ? 'It\'s a tie!' : `${playerName(winner)} wins!`;
        const text = g.players === 2 ? `${g.scores[0]} to ${g.scores[1]}` :
            beat ? `You did it in ${plural(g.turns, 'turn')}, and the goal was ${state.board.goal}. What a memory! ⭐` :
                `You did it in ${plural(g.turns, 'turn')}. The goal is ${state.board.goal}.`;
        showPanel(`
            <h2 id="mf-panel-title" class="mf-panel-title">${escapeHtml(title)}</h2>
            <p class="mf-big">${escapeHtml(text)}</p>
            <div class="mf-choices">
                <button type="button" class="mf-button mf-go" data-action="next">Next level</button>
                <button type="button" class="mf-button" data-action="again">Play it again</button>
            </div>
            <ul class="mf-found">${g.found.map(id => {
                const item = state.items.get(id);
                return `<li><button type="button" data-name="${escapeHtml(id)}">${pictureOf(id)}<b>${escapeHtml(item.name)}</b>${item.about ? `<small>${escapeHtml(item.about)}</small>` : ''}</button></li>`;
            }).join('')}</ul>`, 'win');
    }

    function showThemes() {
        showPanel(`
            <h2 id="mf-panel-title" class="mf-panel-title">Pick a theme</h2>
            <div class="mf-themes">${state.themes.map(theme => `
                <button type="button" class="mf-theme${theme.id === state.theme.id ? ' mf-theme--on' : ''}" data-theme="${escapeHtml(theme.id)}">
                    <span class="mf-samples">${theme.cover.map(file => `<span><img src="${THEMES}${escapeHtml(theme.id)}/${escapeHtml(file)}" alt=""></span>`).join('')}</span>
                    <b>${escapeHtml(theme.name)}</b>
                </button>`).join('')}</div>
            <button type="button" class="mf-button" data-action="close">Close</button>`, 'themes');
    }

    function showGrownUps() {
        showPanel(`
            <h2 id="mf-panel-title" class="mf-panel-title">For grown-ups</h2>
            <div class="mf-level-pick">
                <button type="button" class="mf-button" data-jump="-5" aria-label="Back five levels">−5</button>
                <button type="button" class="mf-button" data-jump="-1" aria-label="Back one level">−1</button>
                <b>Level ${state.level}</b>
                <button type="button" class="mf-button" data-jump="1" aria-label="Forward one level">+1</button>
                <button type="button" class="mf-button" data-jump="5" aria-label="Forward five levels">+5</button>
            </div>
            <p class="mf-note">${E.pairsFor(state.level) * 2} cards on this level. Boards finished: ${state.solved}. Goals beaten: ${state.goals}.</p>
            <p class="mf-note">${escapeHtml(state.theme.name)}: ${state.items.size} pictures. Everything is saved on this device only.</p>
            <button type="button" class="mf-button mf-go" data-action="done">Done</button>
            ${credit()}`, 'grown-ups');
    }

    function confetti() {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }
        const colors = ['var(--accent)', 'var(--back)', '#fff', '#2f7cf6', '#35b36b'];
        const layer = document.createElement('div');
        layer.className = 'mf-confetti';
        layer.innerHTML = Array.from({ length: 60 }, () => `<i style="left:${Math.random() * 100}%;background:${pick(colors)};` +
            `--drift:${(Math.random() * 160 - 80).toFixed(0)}px;--spin:${(Math.random() * 900 - 450).toFixed(0)}deg;` +
            `animation-duration:${(1.8 + Math.random() * 1.6).toFixed(2)}s;animation-delay:${(Math.random() * 0.5).toFixed(2)}s"></i>`).join('');
        document.body.append(layer);
        setTimeout(() => layer.remove(), 4200);
    }

    // ---------- Taps and keys ----------

    let shownLevel = 0; // the level when the grown-ups panel opened

    const actions = {
        start() {
            state.name = el.panel.querySelector('.mf-name input').value.trim().slice(0, 16);
            state.started = true;
            hidePanel();
            speak(LINES.welcome);
            update();
            saveProgress();
        },
        next() {
            hidePanel();
            state.level = state.board.level + 1;
            state.deal = 0;
            startBoard();
            if (state.board.set) {
                speak(state.board.set.line);
            }
        },
        again() {
            hidePanel();
            state.level = state.board.level;
            state.deal++;
            startBoard();
        },
        done() {
            hidePanel();
            if (state.level !== shownLevel) {
                state.deal = 0;
                startBoard();
            }
        },
        close: hidePanel,
        themes: showThemes,
        peek,
        players() {
            // Changing who's playing deals the cards again, so it asks first if a board is under way
            if (state.game.turns && !E.isWon(state.game) && el.players.dataset.sure !== 'yes') {
                el.players.dataset.sure = 'yes';
                el.players.textContent = 'Start over?';
                setTimeout(() => {
                    delete el.players.dataset.sure;
                    update();
                }, 2500);
                return;
            }
            delete el.players.dataset.sure;
            state.players = state.players === 1 ? 2 : 1;
            state.deal++;
            startBoard();
        },
        sound() {
            state.muted = !state.muted;
            if (state.muted) {
                latest = null;
                if (playing) {
                    try {
                        playing.stop();
                    } catch (e) { }
                }
                if (window.speechSynthesis) {
                    speechSynthesis.cancel();
                }
            }
            update();
            saveProgress();
        },
    };

    root.addEventListener('click', ev => {
        const button = ev.target.closest('button');
        if (!button || button.disabled || !state.game) {
            return;
        }
        if (button.dataset.card) {
            tapCard(Number(button.dataset.card));
        } else if (button.dataset.theme) {
            sound.click();
            changeTheme(button.dataset.theme);
        } else if (button.dataset.name) {
            sound.wake();
            speak(state.items.get(button.dataset.name).name);
        } else if (button.dataset.jump) {
            state.level = Math.max(1, Math.min(999, state.level + Number(button.dataset.jump)));
            showGrownUps();
        } else if (button.dataset.action) {
            sound.wake();
            sound.click();
            actions[button.dataset.action]();
        }
    });

    el.panel.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' && ev.target.matches('.mf-name input')) {
            actions.start();
        }
    });

    // Arrow keys move around the board
    el.board.addEventListener('keydown', ev => {
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -state.cols, ArrowDown: state.cols }[ev.key];
        const card = ev.target.closest('.mf-card');
        const next = step && card && el.board.children[Number(card.dataset.card) + step];
        if (next) {
            ev.preventDefault();
            next.focus();
        }
    });

    // Holding the title for two seconds opens the grown-ups panel
    let holdTimer = 0;
    el.title.addEventListener('pointerdown', () => {
        holdTimer = setTimeout(() => {
            if (state.game && el.overlay.hidden) {
                shownLevel = state.level;
                showGrownUps();
            }
        }, 2000);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(type => el.title.addEventListener(type, () => clearTimeout(holdTimer)));
    root.addEventListener('contextmenu', ev => ev.preventDefault());

    new ResizeObserver(fit).observe(el.main);

    // ---------- Starting up ----------

    async function begin() {
        state.themes = await fetch(THEMES + 'themes.json').then(r => r.ok ? r.json() : Promise.reject(new Error(r.status)));
        const asked = new URLSearchParams(location.search).get('theme');
        const known = id => state.themes.some(theme => theme.id === id);
        await loadTheme([asked, state.themeId].find(known) || state.themes[0].id);
        const resume = savedBoard();
        startBoard(resume && resume.game);
        if (resume) {
            state.peeked = resume.peeked;
            update();
            saveProgress();
        }
        if (!state.started) {
            showWelcome();
        }
    }

    begin().catch(() => {
        say('The cards didn\'t load. Check the internet and open the game again.');
    });

    window.MemoryFlip = { state, tapCard, startBoard, update }; // for testing
})();

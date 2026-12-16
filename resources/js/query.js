/*
 * Query of the Day: a daily SQL puzzle about The Night Owl café and bookshop.
 *
 * - The data is resources/js/qotd-data.js (made by tools/query/make_data.py) and the puzzles
 *   are resources/js/qotd-puzzles.js (checked by tools/query/check.py).
 * - SQLite runs in a Web Worker (sql.js from cdnjs), so a runaway query can be stopped
 *   without freezing the page. The worker keeps two copies of the café: one the player can
 *   mess with (put back automatically if they change anything) and one only the reference
 *   answers ever touch.
 * - An answer is right when it returns the same rows as the puzzle's own solution: same
 *   number of columns and rows, values matching (letter case and rounding under a cent
 *   ignored), in any order unless the puzzle asks for one.
 * - Today's puzzle depends on the date in New York: puzzle #1 was December 2, 2026. Each
 *   weekday has its own set of puzzles (Monday's are easiest), taken in turn.
 * - Progress lives in this browser's localStorage under qotd.save.
 */
(() => {
    const SQLJS = "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.13.0/";
    const EPOCH = "2026-12-02";
    const TZ = "America/New_York";
    const SAVE_KEY = "qotd.save";
    const MAX_ROWS = 2000;   // more than any answer has, so a bigger result is wrong anyway
    const SHOW_ROWS = 50;
    const TIMEOUT = 6000;    // ms before a query is stopped
    const GIVE_UP_AFTER = 3; // wrong tries before "Show me the answer" appears

    const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    const DAY_NAMES = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" };
    const CUPS = { mon: 1, tue: 2, wed: 3, thu: 3, fri: 4, sat: 5, sun: 4 };
    const TRY_MARKS = { shape: "🟥", values: "🟨", order: "🟨", solved: "🟩" };
    const TRY_WORDS = { shape: "wrong shape", values: "right shape, wrong values", order: "right rows, wrong order", solved: "solved" };
    const TABLE_NOTES = {
        menu: "Everything the café sells. Prices are in dollars, and the seasonal drinks are very seasonal.",
        baristas: "Who's behind the counter, and since when.",
        customers: "People with a loyalty card. Walk-ins don't have one.",
        orders: "One row per order. `customer_id` is empty for walk-ins, and `ordered_at` looks like `2026-04-21 21:47`.",
        order_items: "What was in each order, and how many of each.",
        books: "The bookshop's shelves.",
        book_sales: "One row per copy sold. `customer_id` is empty when nobody gave a name.",
        events: "Open mic nights, trivia nights and the book club.",
        reviews: "Star ratings, from 1 to 5, that customers gave things on the menu.",
        deliveries: "What the suppliers dropped off, how much of it (in `kg`) and what it cost.",
        lost_and_found: "Things people left behind. `claimed_by` stays empty until the owner comes back for it.",
        book_club_picks: "Which book each book club meeting read.",
    };

    const $ = (selector) => document.querySelector(selector);
    const fmt = (n) => n.toLocaleString("en-US");
    const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? "" : "s"}`;

    function h(tag, attrs, ...children) {
        const node = document.createElement(tag);
        Object.entries(attrs || {}).forEach(([key, value]) => {
            if (value == null || value === false) return;
            if (key === "class") node.className = value;
            else node.setAttribute(key, value === true ? "" : value);
        });
        children.flat(Infinity).forEach((child) => {
            if (child != null && child !== false) node.append(child);
        });
        return node;
    }

    // "Return `name` and `price`" → text with <code> for the backticked parts
    const withCode = (text) => text.split("`").map((part, i) => (i % 2 ? h("code", null, part) : part));

    // ---------- The database, in a worker ----------

    const WORKER = `
        let SQL, answers, play, bytes;
        const one = (db, sql) => db.exec(sql)[0].values[0][0];
        function run(db, sql, maxRows) {
            let last = null;
            for (const stmt of db.iterateStatements(sql)) {
                const columns = stmt.getColumnNames();
                const rows = [];
                let more = false;
                while (stmt.step()) {
                    if (rows.length >= maxRows) { more = true; break; }
                    rows.push(stmt.get());
                }
                if (columns.length) last = { columns, rows, more };
            }
            return last || { columns: [], rows: [], more: false };
        }
        self.onmessage = async (e) => {
            const { id, type } = e.data;
            try {
                if (type === "init") {
                    importScripts(e.data.base + "sql-wasm.js");
                    SQL = await initSqlJs({ locateFile: (file) => e.data.base + file });
                    answers = new SQL.Database();
                    answers.exec(e.data.sql);
                    bytes = answers.export();
                    play = new SQL.Database(bytes);
                    self.postMessage({ id, ok: true, version: one(answers, "SELECT sqlite_version()") });
                } else if (type === "run") {
                    const db = e.data.answers ? answers : play;
                    const schema = one(db, "PRAGMA schema_version");
                    let result, error = null;
                    try {
                        result = run(db, e.data.sql, e.data.maxRows);
                    } catch (err) {
                        error = String(err.message || err);
                    }
                    // Put the café back if the player changed anything
                    let reset = false;
                    if (!e.data.answers) {
                        try { play.exec("ROLLBACK"); } catch (_) { }
                        if (one(play, "SELECT total_changes()") > 0 || one(play, "PRAGMA schema_version") !== schema) {
                            play.close();
                            play = new SQL.Database(bytes);
                            reset = true;
                        }
                    }
                    self.postMessage({ id, ok: true, result, error, reset });
                }
            } catch (err) {
                self.postMessage({ id, ok: false, error: String(err.message || err) });
            }
        };
    `;

    let worker = null;
    let ready = null;
    let seq = 0;
    const pending = new Map();

    function startWorker() {
        const url = URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" }));
        worker = new Worker(url);
        worker.onmessage = (e) => {
            const job = pending.get(e.data.id);
            if (!job) return;
            pending.delete(e.data.id);
            clearTimeout(job.timer);
            if (e.data.ok) job.resolve(e.data);
            else job.reject(new Error(e.data.error));
        };
        ready = call({ type: "init", base: SQLJS, sql: window.QOTD_SQL }, 30000);
        return ready;
    }

    function call(message, timeout = TIMEOUT) {
        return new Promise((resolve, reject) => {
            const id = ++seq;
            const timer = setTimeout(() => {
                pending.delete(id);
                reject(Object.assign(new Error("timeout"), { timeout: true }));
                restartWorker();
            }, timeout);
            pending.set(id, { resolve, reject, timer });
            worker.postMessage({ ...message, id });
        });
    }

    // A query ran too long: throw the worker away and start a fresh one
    function restartWorker() {
        worker.terminate();
        pending.forEach((job) => {
            clearTimeout(job.timer);
            job.reject(new Error("restarted"));
        });
        pending.clear();
        startWorker();
    }

    async function query(sql, { answers = false } = {}) {
        await ready;
        return call({ type: "run", sql, answers, maxRows: MAX_ROWS });
    }

    // ---------- Which puzzle is which day ----------

    const byDay = {};
    window.QOTD_PUZZLES.forEach((p) => (byDay[p.day] = byDay[p.day] || []).push(p));

    const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const utc = (iso) => Date.parse(`${iso}T00:00:00Z`);
    const numberOn = (iso) => Math.max(1, Math.round((utc(iso) - utc(EPOCH)) / 864e5) + 1);
    const isoOf = (n) => new Date(utc(EPOCH) + (n - 1) * 864e5).toISOString().slice(0, 10);
    const prettyDate = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

    function puzzleNumber(n) {
        const iso = isoOf(n);
        const day = DAYS[new Date(utc(iso)).getUTCDay()];
        const pool = byDay[day];
        return { n, iso, day, puzzle: pool[Math.floor((n - 1) / 7) % pool.length] };
    }

    // ---------- Saved progress ----------

    function load() {
        try {
            const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
            if (saved && saved.v === 1) return saved;
        } catch (e) { }
        return { v: 1, puzzles: {} };
    }
    const save = load();
    function store() {
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* just not remembered */ }
    }
    function progress(n) {
        const id = puzzleNumber(n).puzzle.id;
        const p = save.puzzles[n];
        if (!p || p.id !== id) save.puzzles[n] = { id, tries: [], hint: false, gaveUp: false, solvedOn: null, query: "" };
        return save.puzzles[n];
    }
    const isDone = (p) => p.solvedOn || p.gaveUp;

    // ---------- Checking an answer ----------

    function norm(v) {
        if (v === null || v === undefined) return null;
        if (typeof v === "number") return v;
        if (typeof v !== "string") return "[blob]";
        const s = v.trim();
        return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : s.toLowerCase();
    }
    function same(a, b) {
        if (typeof a === "number" && typeof b === "number") {
            return Number.isInteger(a) && Number.isInteger(b) ? a === b : Math.abs(a - b) < 0.006;
        }
        return a === b;
    }
    const sameRow = (x, y) => x.length === y.length && x.every((v, i) => same(v, y[i]));

    function matchesInAnyOrder(mine, theirs) {
        const used = new Array(theirs.length).fill(false);
        return mine.every((row) => {
            const i = theirs.findIndex((other, j) => !used[j] && sameRow(row, other));
            if (i < 0) return false;
            used[i] = true;
            return true;
        });
    }

    // → { kind: "solved" | "shape" | "values" | "order", message }
    function judge(mine, answer, ordered) {
        const cols = answer.columns.length;
        const rows = answer.rows.length;
        if (mine.more) return { kind: "shape", message: `Not quite: that's more than ${fmt(MAX_ROWS)} rows, and the answer has ${plural(rows, "row")}.` };
        if (mine.columns.length !== cols) return { kind: "shape", message: `Not quite: the answer has ${plural(cols, "column")} and yours has ${mine.columns.length}.` };
        if (mine.rows.length !== rows) return { kind: "shape", message: `Not quite: the answer has ${plural(rows, "row")} and yours has ${fmt(mine.rows.length)}.` };
        const A = mine.rows.map((r) => r.map(norm));
        const B = answer.rows.map((r) => r.map(norm));
        if (ordered) {
            if (A.every((r, i) => sameRow(r, B[i]))) return { kind: "solved" };
            if (matchesInAnyOrder(A, B)) return { kind: "order", message: "So close: the right rows, in the wrong order." };
        } else if (matchesInAnyOrder(A, B)) {
            return { kind: "solved" };
        }
        return { kind: "values", message: `Warmer: the right shape (${plural(rows, "row")} × ${plural(cols, "column")}), but some values are off.` };
    }

    // ---------- Drawing ----------

    let current = null;          // puzzleNumber() of the puzzle on screen
    const answerCache = {};      // puzzle id → its solution's result
    let busy = false;

    function cups(day) {
        const n = CUPS[day];
        return day === "sun" ? `${"☕".repeat(n)} mystery` : "☕".repeat(n);
    }

    function show(n) {
        const today = numberOn(todayIso());
        n = Math.min(Math.max(1, n), today);
        current = puzzleNumber(n);
        const p = progress(n);
        const { puzzle, day, iso } = current;

        $("#qotd-number").textContent = `#${n}`;
        $("#qotd-weekday").textContent = n === today ? `${DAY_NAMES[day]}, today` : `${DAY_NAMES[day]}, ${prettyDate(iso)}`;
        $("#qotd-cups").textContent = cups(day);
        $("#qotd-cups").setAttribute("aria-label", `Difficulty ${CUPS[day]} out of 5`);
        $("#qotd-title").textContent = puzzle.title;
        $("#qotd-prompt").replaceChildren(...withCode(puzzle.prompt));
        $("#qotd-hint").replaceChildren(h("b", null, "Hint: "), ...withCode(puzzle.hint));
        $("#qotd-hint").hidden = !p.hint;
        $("#qotd-sql").value = p.query || "";
        $("#qotd-feedback").textContent = "";
        $("#qotd-results").replaceChildren();
        drawTries();
        drawDone();
        drawArchive();
        drawStats();
        if (location.hash !== `#${n}` && n !== today) history.replaceState(null, "", `#${n}`);
        if (n === today && location.hash) history.replaceState(null, "", location.pathname);
    }

    function drawTries() {
        const p = progress(current.n);
        $("#qotd-tries").replaceChildren(...p.tries.map((t, i) =>
            h("span", { class: `qotd-try is-${t}`, title: `Try ${i + 1}: ${TRY_WORDS[t]}`, "aria-label": `Try ${i + 1}: ${TRY_WORDS[t]}` })));
        const wrong = p.tries.filter((t) => t !== "solved").length;
        $("#qotd-give-up").hidden = isDone(p) || wrong < GIVE_UP_AFTER;
        $("#qotd-hint-button").hidden = p.hint || !!isDone(p);
        $("#qotd-submit").disabled = !!isDone(p);
    }

    function drawDone() {
        const p = progress(current.n);
        const box = $("#qotd-solved");
        box.hidden = !isDone(p);
        if (!isDone(p)) return;
        const tries = p.tries.length;
        if (p.solvedOn) {
            $("#qotd-solved-title").textContent = tries === 1 ? "Solved on the first try!" : `Solved in ${tries} tries.`;
            $("#qotd-solved-text").textContent = current.n === numberOn(todayIso())
                ? "Come back tomorrow for the next one."
                : "That one's from the archive, so it doesn't count toward your streak.";
        } else {
            $("#qotd-solved-title").textContent = "Here's one way to get it.";
            $("#qotd-solved-text").textContent = "Run it to see the answer, then try tomorrow's.";
        }
        $("#qotd-solution").hidden = false;
        $("#qotd-solution-sql").textContent = prettySql(current.puzzle.solution);
    }

    // Line breaks before the big keywords, so a one-line solution reads like a query
    function prettySql(sql) {
        return sql.replace(/\s+(FROM|JOIN|LEFT JOIN|WHERE|GROUP BY|HAVING|ORDER BY|LIMIT|UNION)\b/g, "\n$1")
            .replace(/\nLEFT\nJOIN/g, "\nLEFT JOIN")
            .replace(/\), (\w+) AS \(/g, "),\n$1 AS (");
    }

    function drawResults(result, note) {
        const box = $("#qotd-results");
        if (!result || !result.columns.length) {
            box.replaceChildren(h("p", { class: "qotd-muted" }, note || "That ran, but it didn't return any rows or columns."));
            return;
        }
        const shown = result.rows.slice(0, SHOW_ROWS);
        const count = result.more ? `more than ${fmt(MAX_ROWS)} rows` : plural(result.rows.length, "row");
        const caption = result.rows.length > SHOW_ROWS ? `Showing ${SHOW_ROWS} of ${count}` : count;
        // (replaceChildren would print a null as the word "null", so leave it out instead)
        box.replaceChildren(...[
            note ? h("p", { class: "qotd-note" }, note) : null,
            h("p", { class: "qotd-muted qotd-count" }, caption),
            tableOf(result.columns, shown),
        ].filter(Boolean));
    }

    // A scrolling table of query results (NULLs shown as NULL)
    function tableOf(columns, rows) {
        const cell = (v) => (v === null ? h("td", { class: "qotd-null" }, "NULL") : h("td", null, String(v)));
        return h("div", { class: "qotd-table-scroll" },
            h("table", { class: "qotd-table" },
                h("thead", null, h("tr", null, columns.map((c) => h("th", { scope: "col" }, c)))),
                h("tbody", null, rows.map((row) => h("tr", null, row.map(cell))))));
    }

    function drawArchive() {
        const today = numberOn(todayIso());
        const items = [];
        for (let n = today; n >= 1; n--) {
            const { puzzle, day } = puzzleNumber(n);
            const p = save.puzzles[n] && save.puzzles[n].id === puzzle.id ? save.puzzles[n] : null;
            const state = p && p.solvedOn ? "solved" : p && p.gaveUp ? "gave-up" : p && p.tries.length ? "tried" : "new";
            const label = { solved: "solved", "gave-up": "answer shown", tried: "in progress", new: "not tried" }[state];
            items.push(h("li", null,
                h("a", {
                    href: n === today ? "query.html" : `#${n}`,
                    class: `qotd-archive-item is-${state}${current && current.n === n ? " is-current" : ""}`,
                    "data-n": n,
                    "aria-label": `Puzzle ${n}, ${puzzle.title}, ${DAY_NAMES[day]}: ${label}`,
                }, h("span", { class: "qotd-archive-n" }, `#${n}`), h("span", null, puzzle.title))));
        }
        $("#qotd-archive").replaceChildren(...items);
    }

    function streaks() {
        const today = numberOn(todayIso());
        const onTime = (n) => {
            const p = save.puzzles[n];
            return p && p.id === puzzleNumber(n).puzzle.id && p.solvedOn === isoOf(n);
        };
        let best = 0, run = 0;
        for (let n = 1; n <= today; n++) {
            run = onTime(n) ? run + 1 : 0;
            best = Math.max(best, run);
        }
        let now = 0;
        for (let n = onTime(today) ? today : today - 1; n >= 1 && onTime(n); n--) now++;
        return { now, best };
    }

    function drawStats() {
        const all = Object.values(save.puzzles);
        const played = all.filter((p) => p.tries.length || p.gaveUp).length;
        const solved = all.filter((p) => p.solvedOn).length;
        const { now, best } = streaks();
        const tile = (label, value) => h("div", { class: "qotd-tile" },
            h("p", { class: "qotd-tile-value" }, fmt(value)), h("p", { class: "qotd-tile-label" }, label));
        $("#qotd-stats").replaceChildren(tile("Played", played), tile("Solved", solved), tile("Streak", now), tile("Best streak", best));
    }

    // ---------- Actions ----------

    function setBusy(on) {
        busy = on;
        ["#qotd-run", "#qotd-submit"].forEach((s) => $(s).classList.toggle("is-busy", on));
    }

    function feedback(text, kind) {
        const el = $("#qotd-feedback");
        el.textContent = text;
        el.className = `qotd-feedback${kind ? " is-" + kind : ""}`;
    }

    async function runMine() {
        const sql = $("#qotd-sql").value.trim();
        if (!sql) {
            feedback("Write a query first.");
            return null;
        }
        try {
            const r = await query(sql);
            if (r.error) {
                feedback(`SQLite says: ${r.error}`, "error");
                $("#qotd-results").replaceChildren();
                return null;
            }
            const note = r.reset ? "That changed the café's data, so I put everything back the way it was." : null;
            drawResults(r.result, note);
            return r.result;
        } catch (err) {
            feedback(err.timeout
                ? `That took longer than ${TIMEOUT / 1000} seconds, so I stopped it. (A join with no ON will do that.)`
                : "Something went wrong running that. Try again?", "error");
            return null;
        }
    }

    async function onRun() {
        if (busy) return;
        setBusy(true);
        feedback("");
        await runMine();
        setBusy(false);
    }

    async function expected(puzzle) {
        if (!answerCache[puzzle.id]) {
            const r = await query(puzzle.solution, { answers: true });
            if (r.error) throw new Error(r.error);
            answerCache[puzzle.id] = r.result;
        }
        return answerCache[puzzle.id];
    }

    async function onSubmit() {
        const p = progress(current.n);
        if (busy || isDone(p)) return;
        setBusy(true);
        feedback("");
        const mine = await runMine();
        if (mine) {
            const verdict = judge(mine, await expected(current.puzzle), !!current.puzzle.ordered);
            p.tries.push(verdict.kind);
            if (verdict.kind === "solved") {
                p.solvedOn = todayIso();
                feedback("Correct!", "solved");
                // Counted on /stats: just how many tries it took
                if (window.wave) window.wave("daily", { game: "query", n: p.tries.length });
            } else {
                feedback(verdict.message, verdict.kind === "shape" ? "error" : "close");
            }
            store();
            drawTries();
            drawDone();
            drawArchive();
            drawStats();
        }
        setBusy(false);
    }

    function onHint() {
        progress(current.n).hint = true;
        store();
        $("#qotd-hint").hidden = false;
        $("#qotd-hint-button").hidden = true;
    }

    function onGiveUp() {
        const p = progress(current.n);
        if (isDone(p)) return;
        p.gaveUp = true;
        if (window.wave) window.wave("daily", { game: "query", n: 0 }); // counted on /stats as an answer shown
        store();
        drawTries();
        drawDone();
        drawArchive();
        drawStats();
        feedback("");
    }

    function shareText() {
        const p = progress(current.n);
        const marks = p.tries.map((t) => TRY_MARKS[t]).join("") + (p.gaveUp ? "🏳️" : "") + (p.hint ? " 💡" : "");
        const late = p.solvedOn && p.solvedOn !== current.iso ? " (from the archive)" : "";
        return `Query of the Day #${current.n} ${cups(current.day)}${late}\n${marks}\n${location.host}/query`;
    }

    async function onShare() {
        const text = shareText();
        try {
            await navigator.clipboard.writeText(text);
        } catch (e) {
            const temp = h("textarea", { style: "position: fixed; opacity: 0" }, text);
            document.body.append(temp);
            temp.select();
            document.execCommand("copy");
            temp.remove();
        }
        $("#qotd-copied").hidden = false;
        setTimeout(() => ($("#qotd-copied").hidden = true), 2000);
    }

    // ---------- The tables ----------

    async function drawTables() {
        const names = (await query("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY rowid", { answers: true })).result.rows.map((r) => r[0]);
        const box = $("#qotd-tables");
        for (const name of names) {
            const info = (await query(`PRAGMA table_info(${name})`, { answers: true })).result.rows;
            const count = (await query(`SELECT COUNT(*) FROM ${name}`, { answers: true })).result.rows[0][0];
            const peek = h("div", { class: "qotd-peek" });
            const details = h("details", { class: "qotd-table-info" },
                h("summary", null, h("code", null, name), h("span", { class: "qotd-muted" }, ` ${plural(count, "row")}`)),
                h("p", { class: "qotd-muted" }, ...withCode(TABLE_NOTES[name] || "")),
                h("ul", { class: "qotd-columns" }, info.map((c) =>
                    h("li", null, h("code", null, c[1]), h("span", { class: "qotd-muted" }, ` ${String(c[2]).toLowerCase()}`)))),
                peek);
            details.addEventListener("toggle", async () => {
                if (!details.open || peek.childElementCount) return;
                const sample = (await query(`SELECT * FROM ${name} LIMIT 5`, { answers: true })).result;
                peek.replaceChildren(h("p", { class: "qotd-muted" }, "The first five rows:"), tableOf(sample.columns, sample.rows));
            });
            box.append(details);
        }
    }

    // ---------- Start ----------

    const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    $("#qotd-keys").textContent = isMac ? "⌘↵" : "Ctrl+Enter";
    $("#qotd-run").addEventListener("click", onRun);
    $("#qotd-submit").addEventListener("click", onSubmit);
    $("#qotd-hint-button").addEventListener("click", onHint);
    $("#qotd-give-up").addEventListener("click", onGiveUp);
    $("#qotd-share").addEventListener("click", onShare);
    $("#qotd-sql").addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) {
            ev.preventDefault();
            onRun();
        }
    });
    let draftTimer;
    $("#qotd-sql").addEventListener("input", () => {
        clearTimeout(draftTimer);
        draftTimer = setTimeout(() => {
            progress(current.n).query = $("#qotd-sql").value;
            store();
        }, 400);
    });
    $("#qotd-archive").addEventListener("click", (ev) => {
        const link = ev.target.closest("[data-n]");
        if (!link) return;
        ev.preventDefault();
        show(Number(link.dataset.n));
        $("#qotd-puzzle").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
    window.addEventListener("hashchange", () => show(Number(location.hash.slice(1)) || numberOn(todayIso())));

    startWorker().then(() => {
        $("#qotd-loading").hidden = true;
        $("#qotd-game").hidden = false;
        show(Number(location.hash.slice(1)) || numberOn(todayIso()));
        drawTables();
    }).catch(() => {
        $("#qotd-loading").hidden = true;
        $("#qotd-error").hidden = false;
    });
})();

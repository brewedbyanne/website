/*
 * Dial It In: a daily espresso puzzle. Find the bag's sweet spot in six shots.
 *
 * - The bags and the shot math are in resources/js/dial-it-in-engine.js (checked by
 *   tools/dial-it-in-check.js). Bags are seeded by name, so everyone gets the same one each day.
 * - Bag #1 was the day in EPOCH, counted in New York like Query of the Day.
 * - Practice bags come after the day's bag, as many as you like. They don't count in the stats.
 * - Progress lives in this browser's localStorage under dialItIn.save.
 */
(() => {
    const E = window.DialItInEngine;

    const EPOCH = "2026-12-15"; // the day it goes live (LAUNCHED in stats.js matches)
    const TZ = "America/New_York";
    const SAVE_KEY = "dialItIn.save";
    const SQUARES = ["🟩", "🟨", "🟥"];

    const $ = (selector) => document.querySelector(selector);
    const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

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

    // ---------- Dates ----------

    const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const utc = (iso) => Date.parse(`${iso}T00:00:00Z`);
    const numberOn = (iso) => Math.max(1, Math.round((utc(iso) - utc(EPOCH)) / 864e5) + 1);
    const isoOf = (n) => new Date(utc(EPOCH) + (n - 1) * 864e5).toISOString().slice(0, 10);
    const prettyDate = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

    // ---------- The dials ----------

    const DIALS = {
        g: { range: E.GRIND, show: (v) => String(v), say: (v) => `grind ${v}` },
        d: { range: E.DOSE, show: (v) => `${E.grams(v).toFixed(1)} g`, say: (v) => `${E.grams(v).toFixed(1)} g` },
        t: { range: E.TEMP, show: (v) => `${E.degrees(v)} °C`, say: (v) => `${E.degrees(v)} °C` },
    };
    const dials = { g: E.GRIND.start, d: E.DOSE.start, t: E.TEMP.start };

    function setDial(key, value) {
        const { range } = DIALS[key];
        dials[key] = Math.max(range.min, Math.min(range.max, value));
        $(`#di-${key}`).value = dials[key];
        $(`#di-${key}-value`).textContent = DIALS[key].show(dials[key]);
        $(`#di-${key}`).setAttribute("aria-valuetext", DIALS[key].show(dials[key]));
    }

    Object.entries(DIALS).forEach(([key, { range }]) => {
        const input = $(`#di-${key}`);
        input.min = range.min;
        input.max = range.max;
        input.step = 1;
        input.addEventListener("input", () => setDial(key, Number(input.value)));
    });
    document.querySelectorAll(".di-step").forEach((button) => {
        button.addEventListener("click", () => setDial(button.dataset.dial, dials[button.dataset.dial] + Number(button.dataset.by)));
    });

    // ---------- Saved progress ----------

    function load() {
        try {
            const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
            if (saved && saved.v === 1) return saved;
        } catch (e) { }
        return { v: 1, days: {}, practice: { n: 1, shots: [] } };
    }
    const save = load();
    function store() {
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* just not remembered */ }
    }

    // ---------- The bag being played ----------

    let round = null; // { mode, n, bag, shots (settings), pulled (shot results) }
    let pouring = false;

    function start(mode, n) {
        const record = mode === "day" ? (save.days[n] = save.days[n] || { shots: [], finishedOn: null, won: false }) : save.practice;
        const bag = mode === "day" ? E.makeDay(n) : E.makePractice(n);
        round = { mode, n, bag, record, pulled: record.shots.map((s) => E.pull(bag, s)) };
        const last = record.shots[record.shots.length - 1];
        const from = last || { g: E.GRIND.start, d: E.DOSE.start, t: E.TEMP.start };
        Object.keys(DIALS).forEach((key) => setDial(key, from[key]));
        draw();
    }

    function startPractice() {
        const p = save.practice;
        if (p.shots.length && isOver(p.shots.map((s) => E.pull(E.makePractice(p.n), s)))) {
            p.n += 1;
            p.shots = [];
            store();
        }
        start("practice", p.n);
        $("#di-game").scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth" });
    }

    const won = (pulled) => pulled.some((shot) => shot.perfect);
    const isOver = (pulled) => won(pulled) || pulled.length >= E.SHOTS;

    // ---------- Drawing ----------

    function draw() {
        const { bag, pulled, mode, n } = round;
        $("#di-round").textContent = mode === "day" ? `Bag #${n}` : `Practice bag ${n}`;
        $("#di-date").textContent = mode === "day" ? prettyDate(isoOf(n)) : "";
        drawCups();
        drawBag(bag);
        drawLog();
        const over = isOver(pulled);
        $("#di-pull").disabled = over || pouring;
        document.querySelectorAll(".di-step, .di-range").forEach((el) => (el.disabled = over));
        const last = pulled[pulled.length - 1];
        if (last) showTasting(last, pulled.length);
        else $("#di-tasting").textContent = "Set the dials and pull your first shot.";
        drawCup(last || null, last ? 1 : 0);
        $("#di-timer").textContent = last ? `${last.time} s` : "0 s";
        drawTip(last && !over && !pouring);
        $("#di-done").hidden = !over;
        if (over) drawDone();
        drawStats();
    }

    function drawCups() {
        const used = round.pulled.length;
        const cups = [];
        for (let i = 0; i < E.SHOTS; i++) {
            const shot = round.pulled[i];
            const state = !shot ? "full" : shot.perfect ? "perfect" : "used";
            cups.push(h("span", { class: `di-cup-dot is-${state}`, title: state === "full" ? "Shot left" : `Shot ${i + 1}` }));
        }
        $("#di-cups").replaceChildren(...cups);
        $("#di-cups").setAttribute("aria-label", `${E.SHOTS - used} of ${E.SHOTS} shots left`);
    }

    function drawBag(bag) {
        const roastDots = { light: 1, medium: 2, dark: 3 }[bag.roast];
        $("#di-bag").replaceChildren(
            h("p", { class: "di-bag-maker" }, "Copperline Roasters"),
            h("h3", { class: "di-bag-name" }, bag.name),
            h("p", { class: "di-bag-origin" }, bag.origin),
            h("p", { class: "di-bag-roast" },
                h("span", { class: "di-roast-dots", "aria-hidden": "true" },
                    [1, 2, 3].map((i) => h("span", { class: i <= roastDots ? "is-on" : null }))),
                bag.roastName),
            h("p", { class: "di-bag-notes" }, `Tastes like ${bag.notes[0]}, ${bag.notes[1]} and ${bag.notes[2]}.`),
            h("p", { class: "di-bag-tip" }, bag.tip));
    }

    const levelClass = (level) => `is-level-${Math.min(level, 2)}`;
    const timeLevel = (shot) => shot.timeLevel; // 0 on time, 1 within 3 s, 2 further

    function drawLog() {
        const rows = round.pulled.map((shot, i) => {
            const s = shot.setting;
            return h("tr", { class: shot.perfect ? "is-perfect" : null },
                h("th", { scope: "row" }, String(i + 1)),
                h("td", null, DIALS.g.show(s.g)),
                h("td", null, DIALS.d.show(s.d)),
                h("td", null, DIALS.t.show(s.t)),
                h("td", { class: levelClass(timeLevel(shot)) }, `${shot.time} s`),
                h("td", { class: levelClass(shot.taste.level) }, shot.taste.word),
                h("td", { class: levelClass(shot.body.level) }, shot.body.word));
        });
        $("#di-log-body").replaceChildren(...rows);
        $("#di-log").hidden = rows.length === 0;
    }

    // The barista reads the latest shot (see advise in the engine)
    function drawTip(show) {
        const tip = $("#di-tip");
        tip.hidden = !show;
        if (!show) return;
        tip.open = !!save.tipOpen;
        const advice = E.advise(round.pulled);
        $("#di-tip-list").replaceChildren(...advice.lines.map((line) =>
            h("li", { class: `di-tip-${line.dial}` }, h("strong", null, `${line.label}: `), line.text)));
        $("#di-tip-next").textContent = advice.summary;
    }

    $("#di-tip").addEventListener("toggle", () => {
        if (save.tipOpen === $("#di-tip").open) return;
        save.tipOpen = $("#di-tip").open;
        store();
    });

    function showTasting(shot, number) {
        const text = shot.perfect
            ? `Shot ${number}: ${E.describe(shot)}. That's the one.`
            : `Shot ${number}: ${E.describe(shot)}.`;
        $("#di-tasting").textContent = text;
        $("#di-tasting").classList.toggle("is-perfect", shot.perfect);
    }

    // The cup fills to `amount` (0 to 1). Sour shots are pale, bitter ones dark, and the crema
    // gets thicker with more body.
    const COLORS = { "-3": "#d6a865", "-2": "#c08a4a", "-1": "#9a6633", 0: "#6e3f1c", 1: "#4e2b14", 2: "#36200f", 3: "#21140a" };
    function drawCup(shot, amount) {
        const coffee = $("#di-coffee");
        const crema = $("#di-crema");
        if (!shot) {
            coffee.setAttribute("height", 0);
            crema.setAttribute("height", 0);
            return;
        }
        const tasteKey = shot.taste.level * (shot.taste.side === "low" ? -1 : 1);
        coffee.style.fill = COLORS[tasteKey] || COLORS[0];
        const full = 40;
        const level = full * amount;
        const bottom = 84;
        coffee.setAttribute("y", bottom - level);
        coffee.setAttribute("height", level);
        const bodyStep = shot.body.level * (shot.body.side === "low" ? -1 : 1);
        const cremaHeight = Math.max(1, 5 + bodyStep * 1.5) * amount;
        crema.setAttribute("y", bottom - level);
        crema.setAttribute("height", cremaHeight);
    }

    // ---------- Pulling a shot ----------

    function onPull() {
        if (pouring || isOver(round.pulled)) return;
        const setting = { ...dials };
        const shot = E.pull(round.bag, setting);
        round.record.shots.push(setting);
        round.pulled.push(shot);
        const over = isOver(round.pulled);
        if (round.mode === "day" && over) {
            round.record.finishedOn = todayIso();
            round.record.won = won(round.pulled);
            // Counted on /stats: the shot it was dialed in on, or 0 for out of beans
            if (window.wave) window.wave("daily", { game: "dial-it-in", n: round.record.won ? round.pulled.length : 0 });
        }
        store();

        const finish = () => {
            pouring = false;
            draw();
        };
        if (reduceMotion()) return finish();

        pouring = true;
        $("#di-pull").disabled = true;
        $("#di-tip").hidden = true;
        $("#di-tasting").textContent = "Pulling…";
        const duration = Math.min(1800, 500 + shot.time * 30);
        const began = performance.now();
        const step = (now) => {
            // the first frame's time can be a hair before `began`
            const f = Math.max(0, Math.min(1, (now - began) / duration));
            $("#di-timer").textContent = `${Math.round(shot.time * f)} s`;
            drawCup(shot, f);
            if (f < 1) requestAnimationFrame(step);
            else finish();
        };
        requestAnimationFrame(step);
    }

    // ---------- The end of a bag ----------

    function drawDone() {
        const { pulled, bag, mode } = round;
        const win = won(pulled);
        const shots = pulled.findIndex((s) => s.perfect) + 1;
        const spot = `grind ${bag.target.g}, ${E.grams(bag.target.d).toFixed(1)} g and ${E.degrees(bag.target.t)} °C`;
        const perStep = `each grind step was worth ${bag.target.k} seconds`;
        $("#di-done-title").textContent = win ? (shots === 1 ? "First shot. Show-off." : `Dialed in on shot ${shots}.`) : "Out of beans.";
        $("#di-done-text").textContent = `The sweet spot was ${spot}, and ${perStep}.${mode === "day" ? " A new bag tomorrow." : ""}`;
        $("#di-share").hidden = mode !== "day";
        $("#di-today").hidden = mode === "day";
        $("#di-done").classList.toggle("is-won", win);
    }

    function shareText() {
        const { pulled, n } = round;
        const win = won(pulled);
        const rows = pulled.map((shot) => [timeLevel(shot), shot.taste.level, shot.body.level].map((l) => SQUARES[Math.min(l, 2)]).join(""));
        const today = numberOn(todayIso());
        const late = n !== today ? " (from the archive)" : "";
        return `Dial It In #${n}${late} · ${win ? pulled.length : "X"}/${E.SHOTS}\n${rows.join("\n")}\n${location.host}/dial-it-in`;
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
        $("#di-copied").hidden = false;
        setTimeout(() => ($("#di-copied").hidden = true), 2000);
    }

    // ---------- Stats ----------

    function drawStats() {
        const today = numberOn(todayIso());
        const finished = Object.entries(save.days).filter(([, d]) => d.finishedOn);
        const wins = finished.filter(([, d]) => d.won);
        const onTime = (n) => save.days[n] && save.days[n].won && save.days[n].finishedOn === isoOf(n);
        let streak = 0;
        for (let n = onTime(today) ? today : today - 1; n >= 1 && onTime(n); n--) streak++;
        let best = 0, run = 0;
        for (let n = 1; n <= today; n++) {
            run = onTime(n) ? run + 1 : 0;
            best = Math.max(best, run);
        }
        const tile = (label, v) => h("div", { class: "di-tile" }, h("p", { class: "di-tile-value" }, String(v)), h("p", { class: "di-tile-label" }, label));
        const rate = finished.length ? `${Math.round((wins.length / finished.length) * 100)}%` : "–";
        $("#di-stats").replaceChildren(tile("Bags", finished.length), tile("Dialed in", rate), tile("Streak", streak), tile("Best streak", best));

        const counts = Array(E.SHOTS + 1).fill(0); // 1..6, then 0 for out of beans
        finished.forEach(([, d]) => {
            if (!d.won) return counts[0]++;
            counts[d.shots.length]++;
        });
        const most = Math.max(1, ...counts);
        const bar = (label, count, mine) => h("li", { class: `di-bar${mine ? " is-mine" : ""}` },
            h("span", { class: "di-bar-label" }, label),
            h("span", { class: "di-bar-track" }, h("span", { class: "di-bar-fill", style: `width: ${Math.max(4, (count / most) * 100)}%` })),
            h("span", { class: "di-bar-count" }, String(count)));
        const mine = round && round.mode === "day" && isOver(round.pulled) ? (won(round.pulled) ? round.pulled.length : 0) : -1;
        const bars = [];
        for (let i = 1; i <= E.SHOTS; i++) bars.push(bar(String(i), counts[i], mine === i));
        bars.push(bar("✗", counts[0], mine === 0));
        $("#di-bars").replaceChildren(...bars);
    }

    // ---------- Wiring ----------

    $("#di-pull").addEventListener("click", onPull);
    $("#di-share").addEventListener("click", onShare);
    $("#di-practice").addEventListener("click", startPractice);

    // dial-it-in.html#12 plays an earlier day's bag
    const fromHash = () => {
        const n = Number(location.hash.slice(1));
        const today = numberOn(todayIso());
        return n >= 1 && n <= today ? n : today;
    };
    window.addEventListener("hashchange", () => start("day", fromHash()));
    start("day", fromHash());
})();

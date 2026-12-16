/*
 * Ship It?: five made-up A/B tests a day from The Night Owl's website. Make the call on each.
 *
 * - The tests come from resources/js/ship-it-engine.js (checked by tools/ship-it-check.js).
 *   They're seeded by the round's name, so everyone gets the same five on the same day.
 * - Round #1 was the day in EPOCH, counted in New York like Query of the Day.
 * - Practice rounds come after the day's five, as many as you like, and only count toward
 *   "Traps you've met".
 * - Progress lives in this browser's localStorage under shipIt.save.
 */
(() => {
    const E = window.ShipItEngine;
    const { signed, fmt } = E.format;

    const EPOCH = "2026-12-15"; // the day it goes live (LAUNCHED in stats.js matches)
    const TZ = "America/New_York";
    const SAVE_KEY = "shipIt.save";
    const MARKS = { right: "✅", wrong: "❌" };

    const $ = (selector) => document.querySelector(selector);
    const pct = (x, digits = 2) => `${(x * 100).toFixed(digits)}%`;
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

    const SVG = "http://www.w3.org/2000/svg";
    function s(tag, attrs, ...children) {
        const node = document.createElementNS(SVG, tag);
        Object.entries(attrs || {}).forEach(([key, value]) => {
            if (value != null && value !== false) node.setAttribute(key, value);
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

    // ---------- Saved progress ----------

    function load() {
        try {
            const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
            if (saved && saved.v === 1) return saved;
        } catch (e) { }
        return { v: 1, days: {}, practice: { n: 1, picks: [] }, traps: {} };
    }
    const save = load();
    function store() {
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* just not remembered */ }
    }

    // ---------- The round being played ----------

    let round = null; // { mode: "day" | "practice", n, cards, picks }

    function startDay(n) {
        if (!save.days[n]) save.days[n] = { picks: [], finishedOn: null };
        round = { mode: "day", n, cards: E.makeDay(n), picks: save.days[n].picks };
        draw();
    }

    function startPractice() {
        const p = save.practice;
        if (p.picks.length >= 5) {
            p.n += 1;
            p.picks = [];
            store();
        }
        round = { mode: "practice", n: p.n, cards: E.makePractice(p.n), picks: p.picks };
        draw();
    }

    const at = () => Math.min(round.picks.length, round.cards.length - 1);
    const isRight = (i) => round.picks[i] === round.cards[i].answer;

    // ---------- Drawing ----------

    function draw() {
        const done = round.picks.length >= round.cards.length;
        $("#si-round").textContent = round.mode === "day" ? `Round #${round.n}` : `Practice round ${round.n}`;
        $("#si-date").textContent = round.mode === "day" ? prettyDate(isoOf(round.n)) : "";
        drawDots();
        $("#si-play").hidden = done;
        $("#si-done").hidden = !done;
        if (done) drawDone();
        else drawCard(at(), false);
        drawStats();
        drawTraps();
    }

    function drawDots() {
        const dots = round.cards.map((card, i) => {
            const state = i < round.picks.length ? (isRight(i) ? "right" : "wrong") : i === round.picks.length ? "now" : "todo";
            const label = { right: "right", wrong: "wrong", now: "this one", todo: "to come" }[state];
            return h("span", { class: `si-dot is-${state}`, title: `Test ${i + 1}: ${label}` });
        });
        $("#si-dots").replaceChildren(...dots);
    }

    function drawCard(i, revealed) {
        const card = round.cards[i];
        const sig = E.signals(card);
        const shown = card.days.slice(0, card.day);
        const tot = E.total(shown);
        const main = sig.main;
        const running = card.day < card.planned;

        const status = running
            ? `Day ${card.day} of ${card.planned} · still running`
            : `Day ${card.planned} of ${card.planned} · finished`;
        const split = card.ramp ? "B got 10% in week 1, then 50%" : "50 / 50";
        const shareB = tot.b.n / (tot.a.n + tot.b.n);

        const head = [
            h("p", { class: "si-kicker" }, `${round.mode === "day" ? "Test" : "Practice test"} ${i + 1} of ${round.cards.length}`),
            h("h3", { class: "si-title" }, card.title),
            h("p", { class: "si-change" }, card.change),
            h("dl", { class: "si-facts" },
                h("div", null, h("dt", null, "Deciding metric"), h("dd", null, card.metric)),
                h("div", null, h("dt", null, "Status"), h("dd", null, status)),
                h("div", null, h("dt", null, "Planned split"), h("dd", null, split))),
        ];

        const results = h("div", { class: "si-result" },
            h("table", { class: "si-table" },
                h("thead", null, h("tr", null,
                    h("th", { scope: "col" }, ""), h("th", { scope: "col" }, "Visitors"),
                    h("th", { scope: "col" }, card.unit[0].toUpperCase() + card.unit.slice(1)), h("th", { scope: "col" }, "Rate"))),
                h("tbody", null,
                    h("tr", null, h("th", { scope: "row" }, h("span", { class: "si-key is-a" }), "A (now)"), h("td", null, fmt(tot.a.n)), h("td", null, fmt(tot.a.c)), h("td", null, pct(main.ra))),
                    h("tr", null, h("th", { scope: "row" }, h("span", { class: "si-key is-b" }), "B (new)"), h("td", null, fmt(tot.b.n)), h("td", null, fmt(tot.b.c)), h("td", null, pct(main.rb))))),
            h("div", { class: "si-lift" },
                h("p", { class: "si-lift-label" }, "B vs A"),
                h("p", { class: "si-lift-value" }, signed(main.lift)),
                h("p", { class: "si-lift-range" }, `range ${signed(main.lo)} to ${signed(main.hi)}`),
                badge(E.verdict(main), { better: "B is better (95% sure)", worse: "B is worse (95% sure)", unclear: "Too close to call" }),
                rangeBar(main)),
            h("p", { class: "si-split" }, `Actual split: ${(100 - shareB * 100).toFixed(1)} / ${(shareB * 100).toFixed(1)}`));

        const parts = [...head, results, chart(card, revealed)];

        if (card.weeks.length) {
            parts.push(h("div", { class: "si-block" },
                h("p", { class: "si-block-title" }, "Week by week"),
                h("table", { class: "si-table si-small si-weeks" },
                    h("thead", null, h("tr", null, ["", "Split (A / B)", "A rate", "B rate", "B vs A"].map((x) => h("th", { scope: "col" }, x)))),
                    h("tbody", null, card.weeks.map((w, k) => {
                        const cmp = sig.weeks[k];
                        const b = w.shareB * 100;
                        return h("tr", null,
                            h("th", { scope: "row" }, w.label),
                            h("td", null, `${(100 - b).toFixed(0)} / ${b.toFixed(0)}`),
                            h("td", null, pct(cmp.ra)), h("td", null, pct(cmp.rb)),
                            h("td", null, `${signed(cmp.lift)} `, h("span", { class: "si-muted" }, `(${signed(cmp.lo)} to ${signed(cmp.hi)})`)));
                    })))));
        }

        if (card.guardrails.length) {
            parts.push(h("div", { class: "si-block" },
                h("p", { class: "si-block-title" }, "Guardrails"),
                h("table", { class: "si-table si-small si-guards" },
                    h("thead", null, h("tr", null, ["", "A", "B", "Change", ""].map((x) => h("th", { scope: "col" }, x)))),
                    h("tbody", null, card.guardrails.map((g) => {
                        const worse = g.worseIs === "up" ? g.lo > 0 : g.hi < 0;
                        const better = g.worseIs === "up" ? g.hi < 0 : g.lo > 0;
                        return h("tr", null,
                            h("th", { scope: "row" }, g.name),
                            h("td", null, value(g, g.a)), h("td", null, value(g, g.b)),
                            h("td", null, `${signed(g.lift)} `, h("span", { class: "si-muted" }, `(${signed(g.lo)} to ${signed(g.hi)})`)),
                            h("td", null, badge(worse ? "worse" : better ? "better" : "unclear", { worse: "Worse", better: "Better", unclear: "No clear change" })));
                    })))));
        }

        if (card.extras) {
            parts.push(h("details", { class: "si-block si-extras" },
                h("summary", null, `Other numbers the tool tracked (${card.extras.rows.length})`),
                h("table", { class: "si-table si-small" },
                    h("tbody", null, card.extras.rows.map((r) => h("tr", null,
                        h("th", { scope: "row" }, r.name),
                        h("td", null, `${signed(r.lift)} `, h("span", { class: "si-muted" }, `(${signed(r.lo)} to ${signed(r.hi)})`)),
                        h("td", null, badge(r.lo > 0 ? "better" : r.hi < 0 ? "worse" : "unclear", { better: "Up", worse: "Down", unclear: "No clear change" }))))))));
        }

        parts.push(h("blockquote", { class: "si-quote" },
            h("p", null, `“${card.quote.text}”`),
            h("footer", null, `${card.quote.who}, ${card.quote.role}`)));

        $("#si-card").replaceChildren(...parts);
        drawCalls(i, revealed);
    }

    function value(g, x) {
        if (g.format === "money") return `$${x.toFixed(2)}`;
        if (g.format === "seconds") return `${x.toFixed(2)} s`;
        return pct(x);
    }

    function badge(kind, words) {
        return h("span", { class: `si-badge is-${kind}` }, words[kind]);
    }

    // The 95% range as a bar on a line through zero
    function rangeBar(cmp) {
        const W = 300, H = 30, pad = 8;
        const reach = Math.max(Math.abs(cmp.lo), Math.abs(cmp.hi), 0.02) * 1.15;
        const x = (v) => pad + ((v + reach) / (2 * reach)) * (W - 2 * pad);
        const kind = E.verdict(cmp);
        return s("svg", { class: `si-range is-${kind}`, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Range from ${signed(cmp.lo)} to ${signed(cmp.hi)}` },
            s("line", { class: "si-range-axis", x1: pad, x2: W - pad, y1: 15, y2: 15 }),
            s("line", { class: "si-range-zero", x1: x(0), x2: x(0), y1: 4, y2: 26 }),
            s("rect", { class: "si-range-bar", x: x(cmp.lo), y: 10, width: Math.max(2, x(cmp.hi) - x(cmp.lo)), height: 10, rx: 3 }),
            s("circle", { class: "si-range-dot", cx: x(cmp.lift), cy: 15, r: 5 }),
            s("text", { class: "si-range-text", x: x(0), y: 30, "text-anchor": "middle" }, "0"));
    }

    // Conversion rate by day for A and B. A test still running shows its empty days; after the
    // reveal, the rest of the test is drawn dashed.
    function chart(card, revealed) {
        const W = 640, H = 230, L = 46, R = 14, T = 14, B = 30;
        const running = card.day < card.planned;
        const upto = revealed ? card.planned : card.day;
        const days = card.days.slice(0, upto);
        const rates = days.flatMap((d) => [d.a.c / d.a.n, d.b.c / d.b.n]);
        const top = Math.max(...rates) * 1.12;
        const step = top > 0.1 ? 0.02 : top > 0.05 ? 0.01 : 0.005;
        const yMax = Math.ceil(top / step) * step;
        const x = (i) => L + (card.planned === 1 ? 0 : (i / (card.planned - 1)) * (W - L - R));
        const y = (v) => T + (1 - v / yMax) * (H - T - B);

        const grid = [];
        for (let v = 0; v <= yMax + 1e-9; v += step) {
            grid.push(s("line", { class: "si-grid", x1: L, x2: W - R, y1: y(v), y2: y(v) }));
            grid.push(s("text", { class: "si-axis", x: L - 8, y: y(v) + 4, "text-anchor": "end" }, `${(v * 100).toFixed(step < 0.01 ? 1 : 0)}%`));
        }
        const ticks = [];
        for (let i = 0; i < card.planned; i++) {
            if (i === 0 || (i + 1) % 7 === 0 || i === card.planned - 1) {
                ticks.push(s("text", { class: "si-axis", x: x(i), y: H - 8, "text-anchor": "middle" }, `Day ${i + 1}`));
            }
        }

        const line = (key, from, to, extra) => {
            const pts = card.days.slice(from, to).map((d, k) => `${x(from + k).toFixed(1)},${y(d[key].c / d[key].n).toFixed(1)}`);
            return pts.length > 1 ? s("polyline", { class: `si-line is-${key}${extra || ""}`, points: pts.join(" ") }) : null;
        };

        const parts = [...grid, ...ticks];
        if (running && !revealed) {
            const x0 = x(card.day - 1) + (x(1) - x(0)) / 2;
            parts.push(s("rect", { class: "si-future", x: x0, y: T, width: W - R - x0, height: H - T - B }));
            parts.push(s("text", { class: "si-future-text", x: (x0 + W - R) / 2, y: T + (H - T - B) / 2, "text-anchor": "middle" }, "Not run yet"));
        }
        if (running && revealed) {
            parts.push(s("line", { class: "si-now", x1: x(card.day - 1), x2: x(card.day - 1), y1: T, y2: H - B }));
            parts.push(s("text", { class: "si-axis si-now-text", x: x(card.day - 1) + 6, y: T + 12 }, "You were here"));
            parts.push(line("a", card.day - 1, card.planned, " is-later"), line("b", card.day - 1, card.planned, " is-later"));
        }
        parts.push(line("a", 0, card.day), line("b", 0, card.day));
        // A single day can't make a line, so mark every shown day with a dot too
        card.days.slice(0, card.day).forEach((d, i) => {
            parts.push(s("circle", { class: "si-point is-a", cx: x(i), cy: y(d.a.c / d.a.n), r: 2.6 }));
            parts.push(s("circle", { class: "si-point is-b", cx: x(i), cy: y(d.b.c / d.b.n), r: 2.6 }));
        });

        const final = revealed && running ? E.finalOf(card) : null;
        return h("figure", { class: "si-chart" },
            h("figcaption", null,
                h("span", null, "Conversion rate by day"),
                h("span", { class: "si-legend" }, h("span", { class: "si-key is-a" }), "A", h("span", { class: "si-key is-b" }), "B")),
            s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Daily conversion rates for A and B over ${card.day} of ${card.planned} days` }, parts),
            final ? h("p", { class: "si-final" }, `Where it ended up on day ${card.planned}: B ${signed(final.lift)} (${signed(final.lo)} to ${signed(final.hi)}).`) : null);
    }

    function drawCalls(i, revealed) {
        const card = round.cards[i];
        const pick = round.picks[i];
        document.querySelectorAll(".si-call").forEach((button) => {
            const call = button.dataset.call;
            button.disabled = revealed;
            button.classList.toggle("is-picked", revealed && call === pick);
            button.classList.toggle("is-answer", revealed && call === card.answer);
            button.setAttribute("aria-pressed", revealed && call === pick ? "true" : "false");
        });
        $("#si-reveal").hidden = !revealed;
        if (!revealed) return;

        const right = pick === card.answer;
        $("#si-verdict").textContent = right ? "Right call." : `Not quite. The call was: ${E.ANSWER_NAMES[card.answer]}.`;
        $("#si-verdict").className = `si-verdict ${right ? "is-right" : "is-wrong"}`;
        $("#si-trap").textContent = `This one: ${E.TRAPS[card.kind].name}`;
        $("#si-explain").textContent = card.explain;
        $("#si-truth").textContent = `${card.truth} (It's made up, so we know.)`;
        $("#si-next").textContent = i + 1 < round.cards.length ? "Next test" : "See how you did";
    }

    // ---------- Making a call ----------

    function onCall(call) {
        const i = round.picks.length;
        if (i >= round.cards.length) return;
        round.picks.push(call);
        const kind = round.cards[i].kind;
        save.traps[kind] = (save.traps[kind] || 0) + 1;
        if (round.mode === "day" && round.picks.length === round.cards.length) {
            save.days[round.n].finishedOn = todayIso();
            save.days[round.n].score = score();
            if (window.wave) window.wave("daily", { game: "ship-it", n: score() }); // counted on /stats (just the score)
        }
        store();
        drawDots();
        drawCard(i, true);
        drawStats();
        drawTraps();
        const reveal = $("#si-reveal");
        reveal.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "nearest" });
        $("#si-next").focus({ preventScroll: true });
    }

    function onNext() {
        if (round.picks.length >= round.cards.length) {
            draw();
        } else {
            drawDots();
            drawCard(round.picks.length, false);
        }
        $("#si-game").scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth" });
    }

    // ---------- The end of a round ----------

    function score() {
        return round.cards.filter((_, i) => isRight(i)).length;
    }

    function drawDone() {
        const n = score();
        $("#si-score").textContent = `${n} of ${round.cards.length}`;
        $("#si-marks").textContent = round.cards.map((_, i) => (isRight(i) ? MARKS.right : MARKS.wrong)).join(" ");
        const words = [
            "Rough day at the office. The rules below are the whole trick.",
            "One good call. The rules below are the whole trick.",
            "Two good calls. The traps get easier once you've met them.",
            "Three of five. Not bad at all.",
            "Four of five. Ship it.",
            "All five. You'd make a great analyst.",
        ][n];
        const next = round.mode === "day" ? " Five new tests tomorrow." : "";
        $("#si-done-text").textContent = words + next;
        $("#si-share").hidden = round.mode !== "day";
        $("#si-today").hidden = round.mode === "day";
    }

    function shareText() {
        const marks = round.cards.map((_, i) => (isRight(i) ? MARKS.right : MARKS.wrong)).join("");
        const today = numberOn(todayIso());
        const late = round.n !== today ? " (from the archive)" : "";
        return `Ship It? #${round.n}${late} · ${score()}/5\n${marks}\n${location.host}/ship-it`;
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
        $("#si-copied").hidden = false;
        setTimeout(() => ($("#si-copied").hidden = true), 2000);
    }

    // ---------- Stats and traps ----------

    function drawStats() {
        const today = numberOn(todayIso());
        const finished = Object.entries(save.days).filter(([, d]) => d.picks.length >= 5);
        const scores = finished.map(([, d]) => d.score || 0);
        const average = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : "–";
        const perfect = scores.filter((x) => x === 5).length;
        const onTime = (n) => save.days[n] && save.days[n].finishedOn === isoOf(n);
        let streak = 0;
        for (let n = onTime(today) ? today : today - 1; n >= 1 && onTime(n); n--) streak++;
        const tile = (label, v) => h("div", { class: "si-tile" }, h("p", { class: "si-tile-value" }, String(v)), h("p", { class: "si-tile-label" }, label));
        $("#si-stats").replaceChildren(tile("Days played", finished.length), tile("Average", average), tile("Perfect days", perfect), tile("Streak", streak));
    }

    function drawTraps() {
        const items = Object.keys(E.TRAPS).map((kind) => {
            const met = save.traps[kind];
            const trap = E.TRAPS[kind];
            return met
                ? h("li", { class: "si-trap-item is-met" }, h("strong", null, trap.name), " ", h("span", { class: "si-muted" }, `×${met}`), h("span", { class: "si-trap-note" }, trap.note))
                : h("li", { class: "si-trap-item" }, h("strong", null, "Not met yet"), h("span", { class: "si-trap-note" }, "Keep playing."));
        });
        $("#si-traps").replaceChildren(...items);
    }

    // ---------- Wiring ----------

    document.querySelectorAll(".si-call").forEach((button) => button.addEventListener("click", () => onCall(button.dataset.call)));
    $("#si-next").addEventListener("click", onNext);
    $("#si-share").addEventListener("click", onShare);
    $("#si-practice").addEventListener("click", startPractice);

    // ship-it.html#12 plays an earlier day
    const fromHash = () => {
        const n = Number(location.hash.slice(1));
        const today = numberOn(todayIso());
        return n >= 1 && n <= today ? n : today;
    };
    window.addEventListener("hashchange", () => startDay(fromHash()));
    startDay(fromHash());
})();

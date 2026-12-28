/*
 * The /stats page: draws resources/data/stats.json, which tools/stats/rollup.py writes
 * on the server every hour from the access logs.
 *
 * Everything is drawn with plain DOM and SVG, in the current theme's colors (the --st-*
 * settings in stats.css). Every value in a chart is also in a label, a tile or a table.
 * Text from the data goes in with textContent, never as HTML.
 */
(() => {
    const $ = (selector) => document.querySelector(selector);
    const SVG_NS = "http://www.w3.org/2000/svg";
    const TZ = "America/New_York";

    const fmt = (n) => Math.round(n).toLocaleString("en-US");
    const plural = (n, word, words) => `${fmt(n)} ${Math.round(n) === 1 ? word : words || word + "s"}`;
    const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

    const PAGE_NAMES = {
        home: "Home", experience: "Experience", education: "Education", contact: "Contact Me",
        projects: "Projects (hidden)", games: "Games", books: "Books vs Pages", stats: "This page",
        "make-way": "Make Way!", "monster-maze": "Monster Maze", "word-mine": "Word Mine", "car-coder": "Car Coder",
        "story-bot": "Story Bot", "switching-yard": "Switching Yard", "memory-flip": "Memory Flip", query: "Query of the Day", "build-notes": "Build Notes", now: "Now",
        "ship-it": "Ship It?", "dial-it-in": "Dial It In", guestbook: "Guestbook",
        beer: "Brewery Passport",
    };
    const REF_NAMES = { Direct: "Typed it in, a bookmark or an app" };
    const THEME_NAMES = { default: "Default", journalistic: "Journalistic", "video-game": "Video Game", "upside-down": "Upside Down", terminal: "Terminal", beer: "Beer" };
    // When pages, themes and games went live, so something new with small numbers says so instead
    // of looking unloved. Anything older than the counting needs no date.
    const LAUNCHED = {
        games: "2026-11-23", books: "2026-12-01", stats: "2026-12-02", query: "2026-12-02", "build-notes": "2026-12-02",
        now: "2026-12-13", guestbook: "2026-12-15",
        "make-way": "2026-10-15", "word-mine": "2026-11-23", "monster-maze": "2026-11-29", "car-coder": "2026-12-02",
        "story-bot": "2026-12-08", "switching-yard": "2026-12-18", "memory-flip": "2026-12-28",
        // Same as EPOCH in ship-it.js and dial-it-in.js
        "ship-it": "2026-12-15", "dial-it-in": "2026-12-15",
        // The /beer page (same as EPOCH in beer.js) and the Beer theme, which shares its key
        beer: "2026-12-15",
        "bug-squash": "2026-10-14",
        // When the daily puzzles started reporting finished rounds
        daily: "2026-12-15",
        terminal: "2026-12-03",
    };
    const WEEKDAYS = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];

    // Makes an element: h("p", { class: "x" }, "some text", otherElement)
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

    function svg(tag, attrs, parent) {
        const node = document.createElementNS(SVG_NS, tag);
        Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
        if (parent) parent.appendChild(node);
        return node;
    }

    // "2026-12-01" as a date at noon, so no time zone can tip it into another day
    const day = (iso) => new Date(`${iso}T12:00:00`);
    const shortDate = (iso) => day(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const longDate = (iso) => day(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    const monthDay = (iso) => day(iso).toLocaleDateString("en-US", { month: "long", day: "numeric" });
    const hourName = (hour) => `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;

    // A chart label, plus "since Dec 2" when the thing came out after counting started on `from`
    function named(key, names, from) {
        const name = names[key] || key;
        const launched = LAUNCHED[key];
        return launched && launched > from ? [name, " ", h("small", { class: "st-bar-new" }, `since ${shortDate(launched)}`)] : name;
    }

    // The heat map covers 90 days, or all the history there is while that's shorter
    const heatRange = (data) => (data.daily.length < 90 ? `since ${monthDay(data.daily[0].d)}` : "last 90 days");

    // ---------- Loading ----------

    // wave.js is deferred, so wait for the page to finish loading before asking it anything
    const ready = new Promise((resolve) => {
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", resolve);
        else resolve();
    });

    Promise.all([
        fetch("resources/data/stats.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
        ready,
    ]).then(([data]) => {
        if (!data.since) throw new Error("no history yet");
        render(data);
    }).catch(() => {
        $("#stats-updated").hidden = true;
        $("#stats-error").hidden = false;
    });

    function render(data) {
        $("#stats-body").hidden = false;
        renderUpdated(data);
        renderSince(data);
        renderTiles(data);
        renderDaily(data);
        // Page views cover the last 30 days, so pages newer than that get a date
        const windowStart = data.daily[Math.max(0, data.daily.length - 30)].d;
        renderBars($("#chart-pages"), data.pages.map(([key, n]) => [named(key, PAGE_NAMES, windowStart), n]));
        renderBooksNote(data);
        renderBars($("#chart-refs"), data.refs.map(([key, n]) => [REF_NAMES[key] || key, n]));
        renderHeat(data);
        renderThemes(data);
        renderGames(data);
        renderBots(data);
        renderOptOut();
        renderTable(data);
    }

    function renderUpdated(data) {
        const when = new Date(data.generated);
        const time = when.toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
        const date = when.toLocaleDateString("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric" });
        $("#stats-updated").textContent = `Updated every hour, most recently at ${time} Eastern on ${date}.`;
    }

    // The two start dates: the server's logs and the beacon
    function renderSince(data) {
        const e = data.events;
        const note = $("#stats-since");
        note.replaceChildren(
            h("b", null, "When counting started. "),
            `Visits and page views go back to ${monthDay(data.since)}, as far as the server's logs reached when I built this. `,
            e.since
                ? `Games, themes and the other events come from the beacon, which went live on ${monthDay(e.since)}, ` +
                "so they only count from then. That's why the games show so few levels even though they've been " +
                "played for weeks."
                : "Games, themes and the other events come from the beacon, which only just started counting.");
        note.hidden = false;
    }

    // ---------- The headline numbers ----------

    function tile(label, value, note) {
        return h("div", { class: "stats-tile" },
            h("p", { class: "stats-tile-label" }, label),
            h("p", { class: "stats-tile-value" }, value),
            note ? h("p", { class: "stats-tile-note" }, note) : null);
    }

    // "▲ 12% vs the 30 days before", once the history reaches back that far
    function change(now, before) {
        if (!before) return null;
        if (!now && !before) return "Same as the 30 days before";
        const pct = before ? Math.round(((now - before) / before) * 100) : 100;
        if (pct === 0) return "Same as the 30 days before";
        return `${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}% vs the 30 days before`;
    }

    function renderTiles(data) {
        const { visits, views } = data.last30;
        const prev = data.prev30;
        const requests = data.bots.human + data.bots.bot;
        $("#stats-tiles").replaceChildren(
            tile("Visits", fmt(visits), change(visits, prev && prev.visits) || "One browser on one day"),
            tile("Page views", fmt(views), change(views, prev && prev.views) ||
                (visits ? `About ${(views / visits).toFixed(1)} a visit` : null)),
            tile("On a phone", `${percent(data.devices.phone, visits)}%`, "The rest on a computer or iPad"),
            tile("Bots", `${percent(data.bots.bot, requests)}%`, "Of all page requests. Ouch."),
        );
    }

    // ---------- Shared tooltip ----------

    // One tooltip per chart, placed beside the point so it never covers it
    function makeTip(container) {
        const tip = h("div", { class: "st-tip", role: "status", hidden: true });
        container.append(tip);
        return {
            show(x, y, width, title, line) {
                tip.replaceChildren(h("p", { class: "st-tip-value" }, line), h("p", { class: "st-tip-title" }, title));
                tip.hidden = false;
                const room = container.clientWidth;
                const left = x + width / 2 < room / 2
                    ? Math.min(x + width + 6, room - tip.offsetWidth)
                    : Math.max(x - 6 - tip.offsetWidth, 0);
                tip.style.left = `${left}px`;
                tip.style.top = `${Math.max(0, y)}px`;
            },
            hide() {
                tip.hidden = true;
            },
        };
    }

    // Arrow keys move through a chart's points, for anyone not using a mouse
    function arrowKeys(container, count, getIndex, setIndex, columns) {
        container.addEventListener("keydown", (ev) => {
            const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -(columns || count), ArrowDown: columns || count }[ev.key];
            let i = getIndex();
            if (step !== undefined) i += step;
            else if (ev.key === "Home") i = 0;
            else if (ev.key === "End") i = count - 1;
            else return;
            ev.preventDefault();
            setIndex(Math.max(0, Math.min(count - 1, i)));
        });
    }

    // ---------- Visits per day ----------

    let daily = null;

    // Round-number gridlines from 0 to just above `max`
    function niceTicks(max) {
        if (!(max > 0)) max = 1;
        const rough = max / 4;
        const power = Math.pow(10, Math.floor(Math.log10(rough)));
        const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough));
        const top = Math.ceil(max / step) * step;
        const ticks = [];
        for (let v = 0; v <= top; v += step) ticks.push(v);
        return { top, ticks };
    }

    // A column with rounded top corners and a square foot on the baseline
    function columnPath(x, y, w, ht, r) {
        r = Math.max(0, Math.min(r, w / 2, ht));
        return `M${x},${y + ht}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + ht}Z`;
    }

    function renderDaily(data) {
        daily = data;
        const days = data.daily;
        $("#daily-note").textContent = days.length > 1
            ? `${shortDate(days[0].d)} to today` + (days[0].d === data.since ? ", starting from the oldest server log" : "") +
            ". Today's column is still filling up."
            : "Today so far.";
        drawDaily();
        const redraw = () => {
            $("#chart-daily").lastWidth = 0;
            drawDaily();
        };
        new ResizeObserver(() => drawDaily()).observe($("#chart-daily"));
        // A new theme brings new fonts, which changes how much room the labels need
        new MutationObserver(redraw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
        if (document.fonts) document.fonts.ready.then(redraw);
    }

    function drawDaily() {
        const plot = $("#chart-daily");
        const days = daily.daily;
        const width = plot.clientWidth;
        if (!width || plot.lastWidth === width) return;
        plot.lastWidth = width;
        plot.replaceChildren();

        const style = getComputedStyle(plot);
        const height = plot.clientHeight || 200;
        const radiusSetting = parseFloat(style.getPropertyValue("--st-radius"));
        const radius = Number.isFinite(radiusSetting) ? radiusSetting : 4;
        const max = Math.max(...days.map((x) => x.visits));
        const { top, ticks } = niceTicks(max);

        const root = svg("svg", { width, height, viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true" }, plot);
        const probe = svg("text", { class: "st-label", x: -1000, y: -1000 }, root);
        const textWidth = (text) => {
            probe.textContent = text;
            return probe.getComputedTextLength();
        };
        const fontSize = parseFloat(getComputedStyle(probe).fontSize) || 12;

        const left = Math.ceil(Math.max(...ticks.map((v) => textWidth(fmt(v))))) + 8;
        const right = 2;
        const plotTop = Math.ceil(fontSize) + 8;
        const plotBottom = height - Math.ceil(fontSize) - 10;
        const plotHeight = plotBottom - plotTop;
        const band = (width - left - right) / days.length;
        const yFor = (v) => plotBottom - (v / top) * plotHeight;

        ticks.forEach((v) => {
            const y = Math.round(yFor(v)) + 0.5;
            svg("line", { class: v === 0 ? "st-axis" : "st-grid", x1: left, x2: width - right, y1: y, y2: y }, root);
            const label = svg("text", { class: "st-label", x: left - 8, y: y + fontSize * 0.35, "text-anchor": "end" }, root);
            label.textContent = fmt(v);
        });

        const highlight = svg("rect", { class: "st-highlight", x: 0, y: plotTop - 4, width: band, height: plotHeight + 4 }, root);

        // Columns, at most 24px wide, with a 2px gap between neighbors (1px when they're very thin)
        const gap = band >= 6 ? 2 : 1;
        const barWidth = Math.min(24, Math.max(1, band - gap));
        const peak = days.findIndex((x) => x.visits === max);
        days.forEach((x, i) => {
            if (!x.visits) return;
            const bx = left + i * band + (band - barWidth) / 2;
            const by = yFor(x.visits);
            const partial = i === days.length - 1;
            svg("path", { class: `st-bar${partial ? " st-partial" : ""}`, d: columnPath(bx, by, barWidth, plotBottom - by, radius) }, root);
            if (i === peak && max > 0) {
                const label = svg("text", { class: "st-value", x: Math.min(Math.max(bx + barWidth / 2, left + 8), width - 8), y: by - 6, "text-anchor": "middle" }, root);
                label.textContent = fmt(max);
            }
        });

        // Dates along the bottom, as often as they fit, counting back from today. Near the edges
        // a label is nudged inward, and any label that would then touch its neighbor is skipped.
        const labelWidth = textWidth("Nov 30") + 10;
        const every = [1, 2, 7, 14, 28, 56].find((k) => k * band >= labelWidth) || 56;
        let leftmost = Infinity;
        for (let i = days.length - 1; i >= 0; i -= every) {
            const text = shortDate(days[i].d);
            const w = textWidth(text);
            const cx = left + (i + 0.5) * band;
            const x0 = Math.min(Math.max(cx - w / 2, left), width - w);
            if (x0 + w + 8 > leftmost) continue;
            leftmost = x0;
            const label = svg("text", { class: "st-label", x: x0, y: plotBottom + fontSize + 6 }, root);
            label.textContent = text;
        }
        probe.remove();

        // Hover, tap or arrow keys for a day's numbers
        const tip = makeTip(plot);
        let current = -1;
        const show = (i) => {
            current = i;
            const x = days[i];
            highlight.setAttribute("x", left + i * band);
            highlight.classList.add("is-on");
            const today = i === days.length - 1 ? " (so far)" : "";
            tip.show(left + i * band, plotTop, band, longDate(x.d) + today,
                `${plural(x.visits, "visit")}, ${plural(x.views, "page view")}`);
        };
        const hide = () => {
            highlight.classList.remove("is-on");
            tip.hide();
        };
        days.forEach((x, i) => {
            const hit = svg("rect", { class: "st-hit", x: left + i * band, y: 0, width: band, height }, root);
            hit.addEventListener("pointerenter", () => show(i));
            hit.addEventListener("pointerdown", () => show(i));
            hit.addEventListener("pointerleave", (ev) => { if (ev.pointerType !== "touch") hide(); });
        });
        plot.tabIndex = 0;
        plot.setAttribute("role", "img");
        plot.setAttribute("aria-label", `Visits per day. The busiest day was ${longDate(days[peak].d)}, with ${plural(max, "visit")}. Use the arrow keys to read each day.`);
        plot.onfocus = () => show(current >= 0 ? current : days.length - 1);
        plot.onblur = hide;
        // The keys always drive the latest drawing (it's redrawn when the width or theme changes)
        plot.keyNav = { get: () => current, set: show };
        if (!plot.keysReady) {
            plot.keysReady = true;
            arrowKeys(plot, days.length, () => plot.keyNav.get(), (i) => plot.keyNav.set(i));
        }
        plot.hideTip = hide;
    }

    // ---------- Ranked bars ----------

    // rows: [[name, value], ...], largest first. show: how to write each value.
    function renderBars(list, rows, show = fmt, empty = "Nothing yet.") {
        const max = Math.max(1, ...rows.map(([, n]) => n));
        if (!rows.length) {
            list.replaceChildren(h("li", { class: "stats-muted" }, empty));
            return;
        }
        list.replaceChildren(...rows.map(([name, n]) =>
            h("li", { class: "st-bar-row" },
                h("span", { class: "st-bar-name" }, name),
                h("span", { class: "st-bar-track", "aria-hidden": "true" },
                    h("span", { class: "st-bar-fill", style: `width: ${Math.max(1, (n / max) * 100)}%` })),
                h("span", { class: "st-bar-value" }, show(n)))));
    }

    // ---------- When people visit ----------

    function renderHeat(data) {
        const grid = $("#chart-heat");
        const heat = data.heat;
        $("#heat-caption").textContent = `Page views by day and hour, ${heatRange(data)}, in Eastern time (mine).`;
        const max = Math.max(1, ...heat.flat());
        const cells = [];

        grid.replaceChildren(h("span", { class: "st-heat-corner" }));
        for (let hour = 0; hour < 24; hour++) {
            grid.append(h("span", { class: "st-heat-hour", "aria-hidden": "true" },
                hour % 3 === 0 ? `${hour % 12 || 12}${hour < 12 ? "a" : "p"}` : ""));
        }
        heat.forEach((row, weekday) => {
            grid.append(h("span", { class: "st-heat-day", "aria-hidden": "true" }, WEEKDAYS[weekday].slice(0, 3)));
            row.forEach((n, hour) => {
                const cell = h("span", {
                    class: `st-cell${n ? "" : " is-zero"}`,
                    style: n ? `--v: ${(0.18 + 0.82 * (n / max)).toFixed(3)}` : null,
                });
                cells.push({ cell, n, weekday, hour });
                grid.append(cell);
            });
        });

        // The busiest hour, in words, for screen readers and the summary line
        const busiest = cells.reduce((a, b) => (b.n > a.n ? b : a));
        $("#heat-note").textContent = busiest.n
            ? `Busiest: ${WEEKDAYS[busiest.weekday]} around ${hourName(busiest.hour)}, with ${plural(busiest.n, "page view")}.`
            : "";
        grid.setAttribute("role", "img");
        grid.setAttribute("aria-label", busiest.n
            ? `Page views by weekday and hour. Busiest: ${WEEKDAYS[busiest.weekday]} around ${hourName(busiest.hour)}. Use the arrow keys to read each hour.`
            : "No page views yet.");
        grid.tabIndex = 0;

        const wrap = grid.parentElement;
        const tip = makeTip(wrap);
        let current = -1;
        const show = (i) => {
            cells.forEach((c) => c.cell.classList.remove("is-on"));
            current = i;
            const c = cells[i];
            c.cell.classList.add("is-on");
            const box = c.cell.getBoundingClientRect();
            const outer = wrap.getBoundingClientRect();
            tip.show(box.left - outer.left + wrap.scrollLeft, box.top - outer.top - 4, box.width,
                `${WEEKDAYS[c.weekday]} at ${hourName(c.hour)}`, plural(c.n, "page view"));
        };
        const hide = () => {
            cells.forEach((c) => c.cell.classList.remove("is-on"));
            tip.hide();
        };
        cells.forEach((c, i) => {
            c.cell.addEventListener("pointerenter", () => show(i));
            c.cell.addEventListener("pointerdown", () => show(i));
            c.cell.addEventListener("pointerleave", (ev) => { if (ev.pointerType !== "touch") hide(); });
        });
        grid.onfocus = () => show(current >= 0 ? current : cells.indexOf(busiest));
        grid.onblur = hide;
        arrowKeys(grid, cells.length, () => current, show, 24);
        grid.hideTip = hide;
    }

    // ---------- Events: themes and games ----------

    function renderThemes(data) {
        const e = data.events;
        const intro = $("#themes-intro");
        if (!e.since) {
            intro.textContent = "These numbers come from the beacon, which only just started counting. Check back tomorrow.";
            $("#themes-charts").hidden = true;
            return;
        }
        intro.textContent = `Since ${monthDay(e.since)}, someone has opened “This site is ugly” ${plural(e.ugly, "time")}. ` +
            (e.ugly ? "Fair." : "Nobody's complained yet.");
        const totalRead = e.themesRead.reduce((sum, [, n]) => sum + n, 0);
        renderBars($("#chart-themes-read"), e.themesRead.map(([key, n]) => [named(key, THEME_NAMES, e.since), n]),
            (n) => `${percent(n, totalRead)}%`);
        renderBars($("#chart-themes-picked"), e.themePicks.map(([key, n]) => [named(key, THEME_NAMES, e.since), n]),
            fmt, `Nobody has switched themes since ${monthDay(e.since)}.`);
    }

    // ---------- Games ----------

    // A daily game's finished rounds by result: { "3": 2, "5": 1 } is two 3s and a 5
    const finished = (hist) => Object.values(hist || {}).reduce((sum, n) => sum + n, 0);
    const counted = (hist, test) => Object.entries(hist || {}).reduce((sum, [n, c]) => sum + (test(Number(n)) ? c : 0), 0);
    const meanOf = (hist) => Object.entries(hist || {}).reduce((sum, [n, c]) => sum + n * c, 0) / finished(hist);
    const NONE = "None yet";

    // The games page's three shelves. Each game gets three numbers: [label, value]
    function gameShelves(data) {
        const e = data.events;
        const opened = data.opened || {};
        const byGame = Object.fromEntries(e.levels.map((x) => [x.game, x]));
        const timesOpened = (key) => ["Opened", opened[key] ? fmt(opened[key]) : "Not yet"];
        const kid = (key, name, icon, beaten, furthestLabel) => {
            const x = byGame[key];
            return { key, name, icon: `${icon}-icon-180.png`, stats: [timesOpened(key),
                [beaten, x ? fmt(x.beaten) : NONE],
                [furthestLabel, x ? fmt(x.furthest) : NONE]] };
        };
        const daily = e.daily || {};
        const outOfFive = (hist) => (finished(hist) ? `${meanOf(hist).toFixed(1)} of 5` : NONE);
        const ofAll = (hist, test) => (finished(hist) ? `${fmt(counted(hist, test))} of ${fmt(finished(hist))}` : NONE);
        const s = e.squash;
        const query = daily.query, ship = daily["ship-it"], dial = daily["dial-it-in"], pour = daily["guess-the-pour"];
        const dailySince = LAUNCHED.daily > e.since ? LAUNCHED.daily : e.since;
        return [
            { title: "For kids", note: `Opened since ${shortDate(data.since)}, levels since ${shortDate(e.since)}`, games: [
                kid("make-way", "Make Way!", "make-way", "Levels beaten", "Furthest level"),
                kid("word-mine", "Word Mine", "word-mine", "Words spelled", "Most words"),
                kid("monster-maze", "Monster Maze", "monster-maze", "Mazes beaten", "Furthest level"),
                kid("car-coder", "Car Coder", "car-coder", "Levels beaten", "Furthest level"),
                kid("story-bot", "Story Bot", "story-bot", "Rounds", "Furthest level"),
                kid("switching-yard", "Switching Yard", "switching-yard", "Trains made", "Furthest level"),
                kid("memory-flip", "Memory Flip", "memory-flip", "Boards cleared", "Furthest level"),
            ] },
            { title: "For everyone", note: `Since ${shortDate(e.since)}`, games: [
                { key: "bug-squash", name: "Squash the Bugs", icon: "bug-squash-icon.svg", stats: [
                    ["Rounds", fmt(s.rounds)],
                    ["High score", s.rounds ? fmt(s.best) : NONE],
                    ["Average", s.rounds ? String(s.average) : NONE]] },
            ] },
            { title: "For grown-ups", note: `Finished puzzles since ${shortDate(dailySince)}`, games: [
                { key: "query", name: "Query of the Day", icon: "qotd-icon.svg", stats: [timesOpened("query"),
                    ["Solved", ofAll(query, (n) => n > 0)],
                    ["First try", finished(query) ? fmt(counted(query, (n) => n === 1)) : NONE]] },
                { key: "ship-it", name: "Ship It?", icon: "ship-it-icon.svg", stats: [timesOpened("ship-it"),
                    ["Rounds", fmt(finished(ship))],
                    ["Average", outOfFive(ship)]] },
                { key: "dial-it-in", name: "Dial It In", icon: "dial-it-in-icon.svg", stats: [timesOpened("dial-it-in"),
                    ["Bags", fmt(finished(dial))],
                    ["Dialed in", ofAll(dial, (n) => n > 0)]] },
                { key: "beer", name: "Guess the Pour", icon: "guess-the-pour-icon.svg", stats: [
                    ["Flights", fmt(finished(pour))],
                    ["Average", outOfFive(pour)],
                    ["Perfect", finished(pour) ? fmt(counted(pour, (n) => n === 5)) : NONE]] },
            ] },
        ];
    }

    function renderGames(data) {
        const e = data.events;
        const intro = $("#games-intro");
        const board = $("#games-board");
        if (!e.since) {
            intro.textContent = "Levels beaten and high scores start counting now, so this fills in as people play.";
            board.hidden = true;
            return;
        }
        intro.replaceChildren(
            h("b", null, "Two kinds of numbers. "),
            `Times opened comes from the server's logs, back to ${monthDay(data.since)}. Levels, scores and finished ` +
            "puzzles come from the beacon, so each one counts from the day its game started reporting, and starts " +
            "small. Most of the kids' games are played by my son, honestly. The furthest level comes from the " +
            "player's own save, so it can be far ahead of the levels counted.");
        board.replaceChildren(...gameShelves(data).map((shelf) =>
            h("section", { class: "st-game-shelf" },
                h("div", { class: "st-game-shelf-head" },
                    h("h4", null, shelf.title),
                    h("p", { class: "st-game-shelf-note" }, shelf.note)),
                h("ul", { class: "st-game-list" }, shelf.games.map((game) =>
                    h("li", { class: "st-game" },
                        h("div", { class: "st-game-name" },
                            h("img", { src: `resources/img/${game.icon}`, alt: "", width: 40, height: 40, loading: "lazy" }),
                            h("p", null, h("b", null, game.name),
                                h("small", { class: "stats-th-note" }, `out ${shortDate(LAUNCHED[game.key])}`))),
                        h("dl", { class: "st-game-stats" }, game.stats.map(([label, value]) =>
                            h("div", { class: value === NONE || value === "Not yet" ? "is-empty" : null },
                                h("dt", { class: "stats-tile-label" }, label),
                                h("dd", { class: "stats-tile-value" }, value))))))))));
    }

    // Under the page views: how often Books vs Pages has been used
    function renderBooksNote(data) {
        const e = data.events;
        if (!e.since) return;
        $("#books-note").textContent = `Books vs Pages has compared ${plural(e.books, "Goodreads export")} ` +
            `since ${monthDay(e.since)}, each one read right in the visitor's browser.`;
        $("#books-note").hidden = false;
    }

    // ---------- The robots ----------

    function renderBots(data) {
        const { human, bot } = data.bots;
        $("#bots-headline").textContent =
            `${percent(bot, human + bot)}% of page requests in the last 30 days came from bots: ${fmt(bot)} of them, against ${fmt(human)} from people.`;
        renderBars($("#chart-probes"), data.probes);
    }

    // ---------- Opting out ----------

    function renderOptOut() {
        const text = $("#optout-text");
        const button = $("#optout-button");
        const wave = window.wave;
        if (!wave) {
            text.textContent = "Your browser blocked the beacon, so you're already not counted in the events. Respect.";
            button.hidden = true;
            return;
        }
        if (wave.quiet) {
            text.textContent = "Your browser asks sites not to track it, so the beacon already stays quiet for you.";
            button.hidden = true;
            return;
        }
        const update = () => {
            const ignored = wave.ignored();
            text.textContent = ignored
                ? "This browser isn't counted. Its visits are left out from the next hourly update on."
                : "Visiting a lot? I click this on my own devices so I don't count myself.";
            button.textContent = ignored ? "Count my visits again" : "Don't count my visits";
        };
        button.addEventListener("click", () => {
            wave.setIgnored(!wave.ignored());
            update();
        });
        update();
    }

    // ---------- The numbers as a table ----------

    function renderTable(data) {
        $("#daily-table").replaceChildren(
            h("thead", null, h("tr", null,
                h("th", { scope: "col" }, "Day"),
                h("th", { scope: "col" }, "Visits"),
                h("th", { scope: "col" }, "Page views"))),
            h("tbody", null, data.daily.slice().reverse().map((x) =>
                h("tr", null,
                    h("th", { scope: "row" }, longDate(x.d)),
                    h("td", null, fmt(x.visits)),
                    h("td", null, fmt(x.views))))));

        const hours = Array.from({ length: 24 }, (_, hour) => hour);
        $("#hours-caption").textContent = `Page views by weekday and hour (Eastern), ${heatRange(data)}`;
        $("#hours-table").replaceChildren(
            h("thead", null, h("tr", null,
                h("th", { scope: "col" }, "Day"),
                hours.map((hour) => h("th", { scope: "col" }, `${hour % 12 || 12}${hour < 12 ? "a" : "p"}`)))),
            h("tbody", null, data.heat.map((row, weekday) =>
                h("tr", null,
                    h("th", { scope: "row" }, WEEKDAYS[weekday].slice(0, 3)),
                    row.map((n) => h("td", null, n ? fmt(n) : "·"))))));
    }

    // A tap anywhere outside a chart closes its tooltip
    document.addEventListener("pointerdown", (ev) => {
        if (ev.target.closest && ev.target.closest(".st-hit, .st-cell")) return;
        document.querySelectorAll("#chart-daily, #chart-heat").forEach((el) => el.hideTip && el.hideTip());
    });
})();

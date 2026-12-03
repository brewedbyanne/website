/*
 * The books page (books.html): books vs pages, year by year. It shows Anne's numbers
 * (baked into books-anne-data.js) and, once a visitor drops in their own Goodreads
 * export, theirs beside hers.
 *
 * The export is read right here in the browser by books-stats.js and never leaves the
 * visitor's device. A copy of the parsed read shelf is kept in localStorage so the page
 * remembers it on their next visit, until they press "Forget my file".
 */
(function () {
    "use strict";

    const BookStats = window.BookStats;
    const ANNE = window.ANNE_BOOKS;

    // localStorage keys
    const STORE_EXPORT = "booksMyExport"; // { asOf: "YYYY-MM-DD", books: [...] }, the visitor's read shelf
    const STORE_FIXES = "booksPageFixes"; // { bookId: pages } that the visitor typed in
    const STORE_GOALS = "booksChallengeGoals"; // { year: goal } for the visitor's Reading Challenge

    // The charts start at the first year someone read at least this many books, so a few
    // books logged long ago don't stretch them back over a decade of empty years
    const BUSY_YEAR = 3;

    const SVG_NS = "http://www.w3.org/2000/svg";
    const $ = (selector) => document.querySelector(selector);

    // localStorage can be missing, blocked or full (private windows); the page works without it
    const store = {
        get(key) {
            try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
        },
        set(key, value) {
            try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* just not remembered */ }
        },
        remove(key) {
            try { localStorage.removeItem(key); } catch (e) { /* nothing to forget */ }
        },
    };

    let mine = loadSavedExport();
    let fixes = store.get(STORE_FIXES) || {};
    let myGoals = store.get(STORE_GOALS) || {};
    let current = null; // what's on screen: { people, years, year }

    function loadSavedExport() {
        const saved = store.get(STORE_EXPORT);
        return saved && Array.isArray(saved.books) && /^\d{4}-\d\d-\d\d$/.test(saved.asOf) ? saved : null;
    }

    // ---------- Formatting ----------

    const fmt = (n) => Math.round(n).toLocaleString("en-US");
    // A rough number: 10,524 -> "10,500"
    const about = (n) => fmt(n >= 1000 ? Math.round(n / 100) * 100 : n);
    const plural = (n, word) => `${fmt(n)} ${word}${Math.round(n) === 1 ? "" : "s"}`;
    const percent = (part, whole) => `${Math.round(100 * part / whole)}%`;

    function isoToday() {
        const d = new Date();
        return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
    }

    function parseISO(iso) {
        const [y, m, d] = iso.split("-").map(Number);
        return new Date(y, m - 1, d);
    }

    const prettyDate = (date) => date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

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

    // ---------- The numbers ----------

    // Everyone on the page, the visitor first. Each person keeps the same color everywhere.
    function getPeople() {
        const people = [];
        if (mine) {
            const summary = BookStats.summarize(mine.books, fixes);
            people.push({
                key: "you", name: "You", years: summary.years, summary,
                asOf: parseISO(mine.asOf), goals: myGoals,
            });
        }
        people.push({ key: "anne", name: "Anne", years: ANNE.years, asOf: parseISO(ANNE.asOf), goals: ANNE.goals || {} });
        return people;
    }

    // A person's totals for a year, or null for a year after their export was made
    function yearOf(person, year) {
        if (year > person.asOf.getFullYear()) return null;
        return person.years[year] || { books: 0, pages: 0, withPages: 0 };
    }

    // The year the export was made in is only "so far", unless it was made on New Year's Eve
    function isPartial(person, year) {
        const d = person.asOf;
        return year === d.getFullYear() && !(d.getMonth() === 11 && d.getDate() === 31);
    }

    // The year's pages, counted in books of the year before's average length. Books with
    // no page count count as one book each.
    function worthInBooks(cur, prev) {
        const prevAverage = BookStats.averagePages(prev);
        if (!cur || !cur.books || !prevAverage) return null;
        return cur.pages / prevAverage + (cur.books - cur.withPages);
    }

    // The years to chart: from the first busy year (for anyone) to `year`, and always at
    // least two years so there's something to compare
    function chartYears(people, year) {
        const busy = people.flatMap((person) => Object.keys(person.years).map(Number)
            .filter((y) => person.years[y].books >= BUSY_YEAR));
        const start = Math.min(year - 1, ...busy);
        const years = [];
        for (let y = start; y <= year; y++) years.push(y);
        return years;
    }

    // ---------- The headline: the story in a few sentences ----------

    function headline(person, year) {
        const you = person.key === "you";
        const cur = yearOf(person, year);
        const prev = yearOf(person, year - 1);
        if (!cur || !cur.books) {
            return you ? `Your export doesn't have any books finished in ${year} yet.` : "";
        }

        const partial = isPartial(person, year);
        const trend = (a, b) => {
            if (Math.round(a) < Math.round(b)) return "down from";
            return Math.round(a) > Math.round(b) ? "up from" : "the same as";
        };
        const sentences = [];

        // What Goodreads counts
        let s = partial
            ? `So far in ${year} ${you ? "you've" : "I've"} read ${plural(cur.books, "book")}`
            : `In ${year} ${you ? "you" : "I"} read ${plural(cur.books, "book")}`;
        if (prev && prev.books) s += `, ${trend(cur.books, prev.books)} ${fmt(prev.books)} in ${year - 1}`;
        sentences.push(`${s}.`);

        // How long they were
        const average = BookStats.averagePages(cur);
        const prevAverage = BookStats.averagePages(prev);
        if (average) {
            const fewerButLonger = prev && cur.books < prev.books && prevAverage && average > prevAverage;
            s = `${fewerButLonger ? "But they" : "They"}${partial ? "'ve" : ""} averaged ${plural(average, "page")}`;
            if (prevAverage) s += `, ${trend(average, prevAverage)} ${fmt(prevAverage)}`;
            sentences.push(`${s}.`);
        }

        // Pages, and where the year is headed
        if (cur.pages) {
            const projected = partial ? BookStats.projectYear(cur.pages, person.asOf) : cur.pages;
            s = `That's ${plural(cur.pages, "page")}`;
            if (partial) s += `, on pace for about ${about(projected)} by New Year's`;
            if (prev && prev.pages) {
                const ratio = projected / prev.pages;
                const versus = ratio > 1.07 ? "ahead of" : ratio >= 0.93 ? "right around" : "short of";
                s += `, ${versus} ${year - 1}'s ${fmt(prev.pages)}`;
            }
            sentences.push(`${s}.`);
        }

        // The punchline
        const worth = worthInBooks(cur, prev);
        if (worth && Math.round(worth) !== cur.books) {
            sentences.push(`Counted in books of ${year - 1}'s average length, that's ${fmt(worth)}, not ${fmt(cur.books)}.`);
        }
        return sentences.join(" ");
    }

    // ---------- Upload ----------

    function readFile(file) {
        hideError();
        if (!file) return;
        if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") {
            showError("That isn't a CSV file. A Goodreads export is called something like goodreads_library_export.csv.");
            return;
        }
        file.text().then((text) => {
            const books = BookStats.readExport(text).filter((b) => b.shelf === "read");
            if (!books.length) throw new Error("That export doesn't have any books on its read shelf.");
            mine = { asOf: isoToday(), books };
            store.set(STORE_EXPORT, mine);
            if (window.wave) window.wave("books"); // counted on /stats (just that it happened, nothing from the file)
            renderAll();
            const motion = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
            $("#books-results").scrollIntoView({ behavior: motion, block: "start" });
        }).catch((err) => {
            showError(err && err.message ? err.message : "Sorry, that file couldn't be read.");
        });
    }

    function showError(message) {
        const el = $("#books-error");
        el.textContent = message;
        el.hidden = false;
    }

    function hideError() {
        $("#books-error").hidden = true;
    }

    function forgetMine() {
        mine = null;
        fixes = {};
        myGoals = {};
        [STORE_EXPORT, STORE_FIXES, STORE_GOALS].forEach(store.remove);
        hideError();
        renderAll();
    }

    function setUpUpload() {
        const input = $("#books-file");
        const drop = $("#books-drop");
        const choose = () => {
            input.value = "";
            input.click();
        };

        $("#books-choose").addEventListener("click", choose);
        $("#books-replace").addEventListener("click", choose);
        $("#books-forget").addEventListener("click", forgetMine);
        input.addEventListener("change", () => readFile(input.files[0]));

        drop.addEventListener("dragover", (ev) => {
            ev.preventDefault();
            drop.classList.add("is-dragging");
        });
        drop.addEventListener("dragleave", (ev) => {
            if (!drop.contains(ev.relatedTarget)) drop.classList.remove("is-dragging");
        });
        drop.addEventListener("drop", (ev) => {
            ev.preventDefault();
            drop.classList.remove("is-dragging");
            readFile(ev.dataTransfer.files[0]);
        });
        // A file dropped just outside the box shouldn't make the browser open it instead
        window.addEventListener("dragover", (ev) => ev.preventDefault());
        window.addEventListener("drop", (ev) => ev.preventDefault());
    }

    function renderUpload() {
        $("#books-drop").hidden = !!mine;
        $("#books-loaded").hidden = !mine;
        if (mine) {
            $("#books-loaded-text").textContent = `Showing your Goodreads export from ${prettyDate(parseISO(mine.asOf))}, `
                + `with ${plural(mine.books.length, "book")} on your read shelf.`;
        }
    }

    // ---------- This year's tiles ----------

    function renderLegend(people) {
        const legend = $("#books-legend");
        legend.textContent = "";
        legend.hidden = people.length < 2;
        people.forEach((p) => legend.append(h("li", null, h("span", { class: `books-swatch bk-${p.key}` }), p.name)));
    }

    function tile(label, value, unit, ...notes) {
        return h("div", { class: "books-tile" },
            h("p", { class: "books-tile-label" }, label),
            h("p", { class: "books-tile-value" }, value, unit ? h("span", { class: "books-tile-unit" }, ` ${unit}`) : null),
            notes.filter(Boolean).map((note) => h("p", { class: "books-tile-note" }, note)));
    }

    function goalText(person, year, goal) {
        const cur = yearOf(person, year);
        if (!cur || !(goal > 0)) return "";
        const you = person.key === "you";
        let s = `Goodreads has ${you ? "you" : "me"} at ${fmt(cur.books)} of ${plural(goal, "book")} (${percent(cur.books, goal)}).`;
        const worth = worthInBooks(cur, yearOf(person, year - 1));
        if (worth) {
            s += ` Counted in pages, ${you ? "you're" : "I'm"} at ${fmt(worth)} (${percent(worth, goal)}).`;
        }
        return s;
    }

    function renderTiles(people, year) {
        const wrap = $("#books-tiles");
        wrap.textContent = "";
        people.forEach((person) => {
            const cur = yearOf(person, year);
            const prev = yearOf(person, year - 1);
            const row = h("section", { class: "books-tile-row" },
                h("h4", { class: "books-who" }, h("span", { class: `books-swatch bk-${person.key}` }), person.name));

            if (!cur) {
                row.append(h("p", { class: "books-muted" },
                    `No numbers for ${year} yet. These are from ${prettyDate(person.asOf)}.`));
                wrap.append(row);
                return;
            }

            const partial = isPartial(person, year);
            const average = BookStats.averagePages(cur);
            const prevAverage = BookStats.averagePages(prev);
            const worth = worthInBooks(cur, prev);
            const last = (value) => (value && prev && prev.books ? `${value} in ${year - 1}` : null);

            row.append(h("div", { class: "books-tiles" },
                tile("Books", fmt(cur.books), null, last(prev && fmt(prev.books))),
                tile("Pages", fmt(cur.pages), null,
                    partial && cur.pages ? `on pace for ${about(BookStats.projectYear(cur.pages, person.asOf))}` : null,
                    last(prev && fmt(prev.pages))),
                tile("Average length", average ? fmt(average) : "–", average ? "pages" : null,
                    last(prevAverage && fmt(prevAverage))),
                tile("Counted in pages", worth ? fmt(worth) : "–", worth ? "books" : null,
                    worth ? `of ${year - 1}'s average length` : null)));

            // The Reading Challenge, counted both ways. The visitor can type their goal in.
            const goalLine = h("p", { class: "books-goal-text" }, goalText(person, year, person.goals[year]));
            if (person.key === "you") {
                const input = h("input", {
                    type: "number", min: "1", max: "9999", inputmode: "numeric",
                    id: "books-goal", value: person.goals[year] || null, placeholder: "goal",
                });
                input.addEventListener("input", () => {
                    const goal = parseInt(input.value, 10);
                    if (goal > 0) myGoals[year] = goal; else delete myGoals[year];
                    store.set(STORE_GOALS, myGoals);
                    goalLine.textContent = goalText(person, year, goal);
                });
                row.append(h("div", { class: "books-goal" },
                    h("label", { for: "books-goal" }, `Your ${year} Reading Challenge goal: `), input, " books", goalLine));
            } else if (goalLine.textContent) {
                row.append(h("div", { class: "books-goal" }, goalLine));
            }
            wrap.append(row);
        });
    }

    // ---------- Charts ----------

    const CHARTS = [
        { id: "chart-books", value: (t) => t.books, unit: "book" },
        { id: "chart-pages", value: (t) => t.pages, unit: "page" },
        { id: "chart-avg", value: (t) => BookStats.averagePages(t), unit: "page" },
    ];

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
    function columnPath(x, y, w, h, r) {
        r = Math.max(0, Math.min(r, w / 2, h));
        return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
    }

    // What a value says in words: "23 books", "9,659 pages", "420 pages a book"
    function describe(chart, total) {
        if (!total) return "no numbers yet";
        const value = chart.value(total);
        if (chart.id === "chart-avg") return value ? `${plural(value, "page")} a book` : "no page counts";
        let s = plural(value, chart.unit);
        if (chart.id === "chart-pages" && total.missingPages) {
            s += ` (+${plural(total.missingPages, "book")} without a page count)`;
        }
        return s;
    }

    function drawChart(chart, people, years) {
        const plot = document.querySelector(`#${chart.id} .bk-plot`);
        plot.textContent = "";
        const width = plot.clientWidth;
        if (!width) return;

        const style = getComputedStyle(plot);
        const height = plot.clientHeight || 200;
        const radiusSetting = parseFloat(style.getPropertyValue("--bk-radius"));
        const radius = Number.isFinite(radiusSetting) ? radiusSetting : 4;

        const series = people.map((person) => ({
            person,
            totals: years.map((y) => yearOf(person, y)),
        }));
        const values = series.flatMap((s) => s.totals.map((t) => (t ? chart.value(t) || 0 : 0)));
        const { top, ticks } = niceTicks(Math.max(...values));
        // One style per axis: 0, 5K, 10K... once it reaches 10,000, otherwise in full
        const tickText = (v) => (top >= 10000 && v ? `${+(v / 1000).toFixed(1)}K` : fmt(v));

        const root = svg("svg", { width, height, viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true" }, plot);

        // Measure text in the theme's own font
        const probe = svg("text", { class: "bk-label", x: -1000, y: -1000 }, root);
        const textWidth = (text) => {
            probe.textContent = text;
            return probe.getComputedTextLength();
        };
        const fontSize = parseFloat(getComputedStyle(probe).fontSize) || 12;

        const main = people[0];
        const partialYear = years.find((y) => isPartial(main, y));
        const left = Math.ceil(Math.max(...ticks.map((v) => textWidth(tickText(v))))) + 8;
        const right = 2;
        const plotTop = Math.ceil(fontSize) + 6;
        const plotBottom = height - Math.ceil(fontSize * (partialYear ? 2.4 : 1.3)) - 6;
        const plotHeight = plotBottom - plotTop;
        const band = (width - left - right) / years.length;
        const yFor = (v) => plotBottom - (v / top) * plotHeight;

        // Gridlines and their labels; the zero line is the baseline
        ticks.forEach((v) => {
            const y = Math.round(yFor(v)) + 0.5;
            svg("line", { class: v === 0 ? "bk-axis" : "bk-grid", x1: left, x2: width - right, y1: y, y2: y }, root);
            const label = svg("text", { class: "bk-label", x: left - 8, y: y + fontSize * 0.35, "text-anchor": "end" }, root);
            label.textContent = tickText(v);
        });

        // The highlight behind the year under the pointer
        const highlight = svg("rect", { class: "bk-highlight", x: 0, y: plotTop - 4, width: band, height: plotHeight + 4 }, root);

        // Columns: one per person per year, side by side with a 2px gap
        const gap = 2;
        const barWidth = Math.min(24, Math.max(3, (band * 0.7 - gap * (series.length - 1)) / series.length));
        const groupWidth = barWidth * series.length + gap * (series.length - 1);
        years.forEach((year, i) => {
            series.forEach((s, j) => {
                const total = s.totals[i];
                const value = total ? chart.value(total) : 0;
                if (!value) return;
                const x = left + i * band + (band - groupWidth) / 2 + j * (barWidth + gap);
                const y = yFor(value);
                svg("path", { class: `bk-bar bk-${s.person.key}`, d: columnPath(x, y, barWidth, plotBottom - y, radius) }, root);

                // With one person, label this year's column; with two, the tiles and tooltips have them
                if (series.length === 1 && year === years[years.length - 1]) {
                    const label = svg("text", { class: "bk-value", x: x + barWidth / 2, y: y - 6, "text-anchor": "middle" }, root);
                    label.textContent = fmt(value);
                }
            });
        });

        // Year labels, shortened to '24 when they'd crowd each other
        const short = textWidth("2026") + 8 > band;
        const sparse = short && textWidth("’26") + 6 > band;
        years.forEach((year, i) => {
            if (sparse && (years.length - 1 - i) % 2) return;
            const x = left + (i + 0.5) * band;
            const label = svg("text", { class: "bk-label", x, y: plotBottom + fontSize + 4, "text-anchor": "middle" }, root);
            label.textContent = short ? `’${String(year).slice(2)}` : year;
            if (year === partialYear && textWidth("so far") + 4 <= band) {
                const note = svg("text", { class: "bk-label bk-note", x, y: plotBottom + fontSize * 2.2 + 4, "text-anchor": "middle" }, root);
                note.textContent = "so far";
            }
        });
        probe.remove();

        // Hover (or tap) a year for its numbers
        const tip = h("div", { class: "bk-tip", hidden: true });
        plot.append(tip);
        const show = (i) => {
            highlight.setAttribute("x", left + i * band);
            highlight.classList.add("is-on");
            tip.textContent = "";
            tip.append(h("p", { class: "bk-tip-year" }, String(years[i]), years[i] === partialYear ? " so far" : ""));
            series.forEach((s) => tip.append(h("p", { class: "bk-tip-row" },
                h("span", { class: `books-swatch bk-${s.person.key}` }),
                series.length > 1 ? `${s.person.name}: ` : "",
                describe(chart, s.totals[i]))));
            tip.hidden = false;
            // Beside the year, on whichever side has more room, so it never covers the columns
            const center = left + (i + 0.5) * band;
            const x = center < width / 2
                ? Math.min(center + band / 2 + 4, width - tip.offsetWidth)
                : Math.max(center - band / 2 - 4 - tip.offsetWidth, 0);
            tip.style.left = `${x}px`;
            tip.style.top = `${plotTop}px`;
        };
        const hide = () => {
            highlight.classList.remove("is-on");
            tip.hidden = true;
        };
        years.forEach((year, i) => {
            const hit = svg("rect", { class: "bk-hit", x: left + i * band, y: 0, width: band, height }, root);
            hit.addEventListener("pointerenter", () => show(i));
            hit.addEventListener("pointerdown", () => show(i));
            // On a touch screen the finger lifting counts as leaving; keep the tooltip up until the next tap
            hit.addEventListener("pointerleave", (ev) => { if (ev.pointerType !== "touch") hide(); });
        });
        plot.hideTip = hide;
    }

    function drawCharts() {
        if (!current) return;
        CHARTS.forEach((chart) => drawChart(chart, current.people, current.years));
    }

    // A tap anywhere outside a chart's columns closes its tooltip
    document.addEventListener("pointerdown", (ev) => {
        if (ev.target.closest && ev.target.closest(".bk-hit")) return;
        document.querySelectorAll(".bk-plot").forEach((plot) => plot.hideTip && plot.hideTip());
    });

    // ---------- The numbers as a table ----------

    function renderTable(people, years) {
        const table = $("#books-table");
        table.textContent = "";
        const two = people.length > 1;
        const heads = ["Books", "Pages", "Avg pages"];

        const thead = h("thead");
        if (two) {
            thead.append(h("tr", null, h("td"), people.map((p) => h("th", { colspan: 3, scope: "colgroup" }, p.name))));
        }
        thead.append(h("tr", null, h("th", { scope: "col" }, "Year"),
            people.map(() => heads.map((label) => h("th", { scope: "col" }, label)))));

        const tbody = h("tbody");
        years.slice().reverse().forEach((year) => {
            tbody.append(h("tr", null,
                h("th", { scope: "row" }, String(year), isPartial(people[0], year) ? " (so far)" : ""),
                people.map((person) => {
                    const t = yearOf(person, year);
                    const average = BookStats.averagePages(t);
                    return t
                        ? [h("td", null, fmt(t.books)), h("td", null, fmt(t.pages)), h("td", null, average ? fmt(average) : "–")]
                        : [h("td", null, "–"), h("td", null, "–"), h("td", null, "–")];
                })));
        });
        table.append(thead, tbody);
    }

    // ---------- Fine print ----------

    function renderNotes(people, years) {
        const notes = $("#books-notes");
        notes.textContent = "";
        const add = (text) => notes.append(h("li", null, text));
        const onlyAnne = people.length === 1;

        // Books from before the charts start
        people.forEach((person) => {
            const early = Object.keys(person.years).map(Number).filter((y) => y < years[0])
                .reduce((sum, y) => sum + person.years[y].books, 0);
            if (!early) return;
            const whose = person.key === "you" ? "Your" : onlyAnne ? "My" : "Anne's";
            add(`${whose} ${plural(early, "book")} from before ${years[0]} ${early === 1 ? "isn't" : "aren't"} on the charts. `
                + `Those years have fewer than ${BUSY_YEAR} books each, which would mostly be empty space.`);
        });

        if (mine) {
            const you = people[0];
            const undated = you.summary.undated;
            if (undated.length) {
                const addedNow = undated.filter((b) => b.yearAdded === current.year).length;
                let s = `${plural(undated.length, "book")} on your read shelf ${undated.length === 1 ? "has" : "have"} no date read, `
                    + `so ${undated.length === 1 ? "it isn't" : "they aren't"} counted in any year.`;
                if (addedNow) {
                    const which = undated.length === 1 ? "it" : addedNow === 1 ? "one of them" : `${addedNow} of them`;
                    s += ` You added ${which} in ${current.year}. `
                        + `If you finished ${addedNow === 1 ? "it" : "them"} this year, add the date on Goodreads and `
                        + "drop in a new export.";
                }
                add(s);
            }
            const rereads = mine.books.filter((b) => b.yearRead && b.readCount > 1).length;
            if (rereads) {
                add(`You've read ${plural(rereads, "book")} more than once. Goodreads only keeps the latest date read, `
                    + `so each one counts once, in the year you last finished it.`);
            }
            const missing = you.summary.needPages.filter((b) => !(BookStats.pagesFor(b, fixes) > 0)).length;
            if (missing) {
                add(`${plural(missing, "book")} in your export ${missing === 1 ? "has" : "have"} no page count `
                    + `(audiobooks list their length instead), so ${missing === 1 ? "it counts as a book" : "they count as books"} `
                    + `but not pages. Fill in ${missing === 1 ? "its page count" : "page counts"} below to count `
                    + `${missing === 1 ? "it" : "them"}.`);
            }
        }

        const anneMissing = years.reduce((sum, y) => sum + ((ANNE.years[y] || {}).missingPages || 0), 0);
        if (anneMissing) {
            add(`${fmt(anneMissing)} of ${onlyAnne ? "my" : "Anne's"} books ${anneMissing === 1 ? "has" : "have"} no page count `
                + `(like audiobooks), so ${anneMissing === 1 ? "it counts as a book" : "they count as books"} but not pages.`);
        }
        add(`${onlyAnne ? "My" : "Anne's"} numbers are from ${onlyAnne ? "my" : "a"} Goodreads export on `
            + `${prettyDate(parseISO(ANNE.asOf))}. A year still in progress shows "so far", and its pace assumes `
            + "the rest of the year goes the same way.");
    }

    // The visitor's books with a missing (or audiobook) page count, to fill in by hand
    function renderFixes() {
        const wrap = $("#books-fixes");
        wrap.textContent = "";
        if (!mine) return;
        const books = BookStats.summarize(mine.books, fixes).needPages
            .sort((a, b) => b.dateRead.localeCompare(a.dateRead));
        if (!books.length) return;

        const list = h("ul");
        books.forEach((book) => {
            const id = `books-fix-${book.id}`;
            const input = h("input", {
                type: "number", min: "1", max: "20000", inputmode: "numeric", id,
                value: fixes[book.id] || null, placeholder: "pages",
            });
            input.addEventListener("change", () => {
                const pages = parseInt(input.value, 10);
                if (pages > 0) fixes[book.id] = pages; else delete fixes[book.id];
                store.set(STORE_FIXES, fixes);
                renderResults();
            });
            list.append(h("li", null,
                h("label", { for: id },
                    h("span", { class: "books-fix-title" }, book.title),
                    h("span", { class: "books-muted" }, ` ${book.author ? `by ${book.author}, ` : ""}read ${book.yearRead}`,
                        book.isAudio ? " (audiobook)" : "")),
                input));
        });
        wrap.append(h("details", null, h("summary", null, `Fill in page counts (${books.length})`), list));
    }

    // ---------- Putting it together ----------

    function renderResults() {
        const people = getPeople();
        const main = people[0];
        const year = main.asOf.getFullYear();
        const years = chartYears(people, year);
        current = { people, years, year };

        $("#books-year-heading").textContent = `${year}${isPartial(main, year) ? " so far" : ""}`;
        const story = headline(main, year);
        $("#books-headline").textContent = story;
        $("#books-headline").hidden = !story;
        renderLegend(people);
        renderTiles(people, year);
        drawCharts();
        renderTable(people, years);
        renderNotes(people, years);
    }

    function renderAll() {
        renderUpload();
        renderFixes();
        renderResults();
    }

    setUpUpload();
    renderAll();

    // Redraw the charts when their width changes, when the theme changes (new fonts and
    // corner shapes) and once the theme's web fonts have loaded
    let pending = 0;
    const redraw = () => {
        cancelAnimationFrame(pending);
        pending = requestAnimationFrame(drawCharts);
    };
    let lastWidth = 0;
    new ResizeObserver((entries) => {
        const width = Math.round(entries[0].contentRect.width);
        if (width !== lastWidth) {
            lastWidth = width;
            redraw();
        }
    }).observe($("#books-charts"));
    new MutationObserver(redraw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    if (document.fonts) document.fonts.ready.then(redraw);
}());

/*
 * Build Notes: draws the "At work" numbers from window.WORK (resources/js/work-data.js, made
 * by tools/work/pull_history.py). Every value is also in a tile, a label or a column's
 * accessible name. Text goes in with textContent, never as HTML.
 */
(() => {
    const W = window.WORK;
    const $ = (selector) => document.querySelector(selector);
    const fmt = (n) => Math.round(n).toLocaleString("en-US");
    const plural = (n, word) => `${fmt(n)} ${word}${Math.round(n) === 1 ? "" : "s"}`;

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

    if (!W || !W.totals) return;
    $("#work-numbers").hidden = false;

    // "2024-Q3" → "Q3 2024" (and "Q3 ’24" under the columns)
    const quarterName = (q) => `Q${q.slice(-1)} ${q.slice(0, 4)}`;
    const quarterShort = (q) => `Q${q.slice(-1)} ’${q.slice(2, 4)}`;
    const since = new Date(`${W.since}T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const asOf = new Date(`${W.asOf}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

    // ---------- Tiles ----------

    // `word` marks a value that's a word, not a number (some theme fonts need it smaller)
    const tile = (label, value, note, word) => h("div", { class: "notes-tile" },
        h("p", { class: "notes-tile-label" }, label),
        h("p", { class: `notes-tile-value${word ? " is-word" : ""}` }, value),
        note ? h("p", { class: "notes-tile-note" }, note) : null);

    const t = W.totals;
    const months = Math.max(1, (new Date(W.asOf) - new Date(W.since)) / (30.44 * 864e5));
    const mainLanguage = W.languages[0];
    $("#work-tiles").replaceChildren(
        tile("Pull requests merged", fmt(t.prs), `About ${Math.round(t.prs / months)} a month`),
        tile("Code reviews", fmt(t.reviews), "Teammates' pull requests I reviewed"),
        tile("Written in", mainLanguage[0], `${mainLanguage[1]}% of the code I worked in`, true),
        tile("Codebases", fmt(t.repos), "Two apps, an email service, deploy config and a secrets vault"),
    );

    // ---------- Pull requests by quarter ----------

    // Which product each quarter's work went to (public names, so they live here, not in the data)
    const SWITCH = "2026-Q2";
    const product = (q) => (q < SWITCH ? "Marketplace" : "QuickFrame AI");
    const quarters = W.quarters;
    const max = Math.max(1, ...quarters.map((x) => x.prs));
    const peak = quarters.findIndex((x) => x.prs === max);
    const chart = $("#work-chart");
    chart.replaceChildren(...quarters.map((x, i) => {
        const height = `${(x.prs / max) * 100}%`;
        const partial = i === quarters.length - 1;
        const words = `${quarterName(x.q)}${partial ? " so far" : ""}, ${product(x.q)}: ${plural(x.prs, "pull request")} merged, ${plural(x.reviews, "review")}`;
        return h("li", { class: `bn-col${x.q === SWITCH ? " bn-switch" : ""}`, tabindex: "0", "aria-label": words, style: `--h: ${height}` },
            h("span", { class: "bn-col-fill", style: `height: ${height}${partial ? "; opacity: .6" : ""}` }),
            i === peak || partial ? h("span", { class: "bn-col-value", "aria-hidden": "true" }, fmt(x.prs)) : null,
            h("span", { class: "bn-col-tip", "aria-hidden": "true" },
                h("b", null, plural(x.prs, "PR") + " merged"),
                `${plural(x.reviews, "review")} · ${quarterName(x.q)}${partial ? " so far" : ""}`,
                h("br"), product(x.q)));
    }));
    // Quarter names under the columns, as many as fit at this width (counting back from the
    // latest), redone when the chart's width or the theme's font changes
    const axis = h("ol", { class: "bn-axis-labels", "aria-hidden": "true" });
    chart.after(axis);
    const labelAxis = () => {
        const probe = h("li", { style: "position: absolute; visibility: hidden; flex: none" }, quarterShort(quarters[0].q));
        axis.replaceChildren(probe);
        const need = probe.getBoundingClientRect().width + 10;
        const slot = chart.clientWidth / quarters.length;
        const every = [1, 2, 3, 4, 6].find((k) => k * slot >= need) || 8;
        axis.replaceChildren(...quarters.map((x, i) => h("li", null, (quarters.length - 1 - i) % every ? "" : quarterShort(x.q))));
    };
    labelAxis();
    new ResizeObserver(labelAxis).observe(chart);
    new MutationObserver(labelAxis).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    if (document.fonts) document.fonts.ready.then(labelAxis);
    $("#work-chart-note").textContent =
        `Since ${since}. The dashed line is my move from Marketplace to QuickFrame AI, which is also when I stopped writing code by hand. ` +
        `The busiest quarter was ${quarterName(quarters[peak].q)}, with ${fmt(max)}, and the last column is still going.`;

    $("#work-fineprint").textContent =
        `Counted from my GitHub history on ${asOf} by a script that keeps the numbers and leaves the code where it belongs.`;
})();

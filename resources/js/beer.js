/*
 * /beer, the Brewery Passport (beer.html):
 *
 * - My stamps: the breweries Anne has been to, from api/beer.php (she sorts them on her phone in
 *   guestbook-admin/beer.php), drawn on a map of New Jersey and listed by region with what she
 *   orders. Breweries come from beer-breweries.js plus any she added on the server.
 * - Your turn: a swipe deck of her stamps (beer-deck.js). A visitor's answers stay in this
 *   browser's localStorage under beer.mine, and the page compares them with hers.
 * - Recommend one: a note about any brewery. It waits for Anne's approval like a guestbook entry.
 * - Guess the Pour: five beer styles a day (beer-styles.js). Flight #1 was EPOCH, counted in
 *   New York like the site's other daily games. Each day's styles, numbers and wrong answers
 *   come from a generator seeded by the flight number, so everyone gets the same flight.
 *   Progress lives in localStorage under pour.save.
 */
(function () {
    "use strict";

    const API = "api/beer.php";
    const MINE_KEY = "beer.mine";
    const REGIONS = { N: "North Jersey", C: "Central Jersey", S: "South Jersey" };
    const REGION_ORDER = ["N", "C", "S"];
    const NS = "http://www.w3.org/2000/svg";
    const $ = (id) => document.getElementById(id);

    // Makes an element: h("p", { class: "x" }, "some text", otherElement)
    function h(tag, attrs, ...kids) {
        const node = tag.startsWith("svg:") ? document.createElementNS(NS, tag.slice(4)) : document.createElement(tag);
        Object.entries(attrs || {}).forEach(([key, value]) => {
            if (value === false || value == null) return;
            if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
            else node.setAttribute(key === "className" ? "class" : key, value === true ? "" : value);
        });
        kids.flat().forEach((kid) => { if (kid != null && kid !== false) node.append(kid); });
        return node;
    }
    const svg = (tag, attrs, ...kids) => h("svg:" + tag, attrs, ...kids);

    function load(key, fallback) {
        try {
            const value = JSON.parse(localStorage.getItem(key));
            return value && typeof value === "object" ? value : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function keep(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* just not remembered */ }
    }

    // ================================================================
    // The map of New Jersey
    // ================================================================

    // The state's outline as [longitude, latitude], clockwise from the corner where it meets New
    // York and Pennsylvania. Rough on purpose: it's a hand-drawn map, not a survey.
    const OUTLINE = [
        [-74.694, 41.357], [-73.909, 40.996], [-73.93, 40.94], [-73.96, 40.87], [-73.99, 40.81], [-74.02, 40.76],
        [-74.03, 40.73], [-74.04, 40.70], [-74.06, 40.67], [-74.07, 40.648], [-74.13, 40.643], [-74.19, 40.635],
        [-74.21, 40.59], [-74.25, 40.54], [-74.27, 40.50], [-74.22, 40.47], [-74.17, 40.45], [-74.12, 40.45],
        [-74.07, 40.42], [-74.03, 40.415], [-74.01, 40.44], [-74.005, 40.475], [-73.99, 40.45], [-73.978, 40.40],
        [-73.98, 40.33], [-73.99, 40.27], [-74.00, 40.22], [-74.02, 40.15], [-74.035, 40.10], [-74.05, 40.04],
        [-74.07, 39.95], [-74.09, 39.85], [-74.10, 39.76], [-74.14, 39.68], [-74.21, 39.60], [-74.26, 39.54],
        [-74.33, 39.47], [-74.39, 39.40], [-74.44, 39.35], [-74.52, 39.31], [-74.58, 39.27], [-74.65, 39.20],
        [-74.71, 39.13], [-74.78, 39.04], [-74.84, 38.97], [-74.90, 38.93], [-74.96, 38.93], [-74.95, 38.98],
        [-74.93, 39.05], [-74.90, 39.12], [-74.90, 39.18], [-75.03, 39.21], [-75.17, 39.24], [-75.30, 39.30],
        [-75.40, 39.38], [-75.47, 39.44], [-75.55, 39.50], [-75.53, 39.58], [-75.52, 39.65], [-75.47, 39.73],
        [-75.35, 39.80], [-75.24, 39.84], [-75.14, 39.89], [-75.13, 39.95], [-75.06, 39.99], [-75.00, 40.02],
        [-74.92, 40.06], [-74.86, 40.08], [-74.79, 40.12], [-74.72, 40.15], [-74.76, 40.20], [-74.84, 40.26],
        [-74.90, 40.32], [-74.95, 40.37], [-75.01, 40.43], [-75.06, 40.53], [-75.10, 40.57], [-75.19, 40.60],
        [-75.19, 40.69], [-75.14, 40.75], [-75.09, 40.83], [-75.12, 40.92], [-75.13, 40.97], [-75.07, 41.03],
        [-74.98, 41.09], [-74.92, 41.15], [-74.87, 41.22], [-74.79, 41.30],
    ];
    const WEST = -75.62;
    const NORTH = 41.40;
    const SCALE = 200;
    const SQUASH = Math.cos((40.15 * Math.PI) / 180); // a degree of longitude is shorter this far north
    const PAD = 10;
    const W = Math.round(PAD * 2 + (75.62 - 73.86) * SQUASH * SCALE);
    const H = Math.round(PAD * 2 + (NORTH - 38.88) * SCALE);
    const px = (lon) => +(PAD + (lon - WEST) * SQUASH * SCALE).toFixed(1);
    const py = (lat) => +(PAD + (NORTH - lat) * SCALE).toFixed(1);

    let breweries = (window.NJ_BREWERIES || []).slice();
    let byId = new Map(breweries.map((b) => [b.id, b]));
    let stamps = new Map(); // brewery id -> Anne's stamp (been only)
    let notes = [];
    let token = null;
    let region = "";
    let picked = null;
    // The regions folded open in the list, so a redraw leaves them as they were
    const openRegions = new Set();
    let mine = load(MINE_KEY, {});

    function drawMap() {
        const land = "M" + OUTLINE.map(([lon, lat]) => px(lon) + " " + py(lat)).join(" L") + " Z";
        const label = (text, lon, lat, cls, extra) => svg("text", Object.assign({ x: px(lon), y: py(lat), class: cls }, extra), text);
        const faint = breweries.filter((b) => !stamps.has(b.id) && b.lat != null);
        const mapped = [...stamps.keys()].map((id) => byId.get(id)).filter((b) => b && b.lat != null);
        // Southern stamps last, so a stamp is drawn over the one just north of it
        mapped.sort((a, b) => b.lat - a.lat);

        const map = svg("svg", {
            viewBox: `0 0 ${W} ${H}`,
            class: "bp-svg",
            role: "group",
            "aria-label": `Map of New Jersey with ${mapped.length} brewery stamps`,
        },
            svg("defs", null,
                // The Default theme draws the coastline with a slightly shaky pen
                svg("filter", { id: "bp-wobble" },
                    svg("feTurbulence", { type: "fractalNoise", baseFrequency: "0.04", numOctaves: "2", seed: "7" }),
                    svg("feDisplacementMap", { in: "SourceGraphic", scale: "3" }))),
            svg("g", { class: "bp-water", "aria-hidden": "true" },
                label("Atlantic", -74.08, 39.32, "bp-water-label"),
                label("Ocean", -74.08, 39.25, "bp-water-label"),
                label("Delaware", -75.32, 39.16, "bp-water-label"),
                label("Bay", -75.32, 39.09, "bp-water-label"),
                label("PA", -75.45, 40.45, "bp-state-label"),
                label("NY", -74.15, 41.30, "bp-state-label")),
            svg("path", { class: "bp-land", d: land }),
            svg("g", { class: "bp-regions", "aria-hidden": "true" },
                label("NORTH", -74.52, 41.0, "bp-region-label"),
                label("CENTRAL", -74.43, 40.32, "bp-region-label"),
                label("(it exists)", -74.43, 40.255, "bp-region-aside"),
                label("SOUTH", -74.80, 39.62, "bp-region-label")),
            svg("g", { class: "bp-faint", "aria-hidden": "true" },
                faint.map((b) => svg("circle", { cx: px(b.lon), cy: py(b.lat), r: 2.2, "data-region": b.region }))),
            svg("g", { class: "bp-stamps" }, mapped.map(stampNode)),
            svg("g", { class: "bp-tag", id: "bp-tag", "aria-hidden": "true", visibility: "hidden" },
                svg("rect", { class: "bp-tag-box", rx: 4, height: 18 }),
                svg("text", { class: "bp-tag-text", y: 12.5 })));
        $("bp-map").replaceChildren(map);
        applyRegion();
        if (picked) pick(picked, true);
    }

    function stampNode(b) {
        const s = stamps.get(b.id);
        const node = svg("g", {
            class: "bp-stamp" + (s.fav ? " is-fav" : ""),
            transform: `translate(${px(b.lon)} ${py(b.lat)})`,
            tabindex: "0",
            role: "button",
            "aria-pressed": "false",
            "aria-label": `${b.name}, ${b.town}${s.fav ? ", a go-to" : ""}`,
            "data-id": b.id,
            "data-region": b.region,
        },
            svg("circle", { class: "bp-ring", r: 10 }),
            svg("circle", { class: "bp-dot", r: 5.5 }),
            svg("rect", { class: "bp-pixel", x: -5, y: -5, width: 10, height: 10 }));
        node.addEventListener("click", () => pick(b.id));
        node.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter" || ev.key === " ") {
                ev.preventDefault();
                pick(b.id);
            }
        });
        return node;
    }

    // Show one brewery: its name on the map, its line under the map and its entry in the list
    function pick(id, fromList) {
        picked = picked === id && !fromList ? null : id;
        document.querySelectorAll(".bp-stamp").forEach((n) => {
            n.setAttribute("aria-pressed", String(n.dataset.id === picked));
            n.classList.toggle("is-picked", n.dataset.id === picked);
        });
        document.querySelectorAll(".bp-entry").forEach((n) => n.classList.toggle("is-picked", n.dataset.id === picked));
        const tag = $("bp-tag");
        const caption = $("bp-picked");
        if (!picked) {
            tag.setAttribute("visibility", "hidden");
            caption.textContent = "Tap a stamp to see what I'd order.";
            return;
        }
        const b = byId.get(picked);
        const s = stamps.get(picked);
        caption.replaceChildren(h("strong", null, b.name), `, ${b.town}`,
            s.pour ? `. I order: ${s.pour}` : "", s.fav ? " (a go-to)" : "", ".");

        // The name tag sits beside the stamp, on whichever side has room
        if (b.lat != null) {
            const text = tag.querySelector("text");
            const box = tag.querySelector("rect");
            text.textContent = b.name;
            const width = text.getComputedTextLength() + 12;
            const x = px(b.lon);
            const left = x + 14 + width > W ? x - 14 - width : x + 14;
            tag.setAttribute("transform", `translate(${Math.max(2, left).toFixed(1)} ${(py(b.lat) - 9).toFixed(1)})`);
            box.setAttribute("width", width.toFixed(1));
            text.setAttribute("x", 6);
            tag.setAttribute("visibility", "visible");
        } else {
            tag.setAttribute("visibility", "hidden");
        }

        // Beside the map, open its region and bring the entry into view; on phones the line under
        // the map says it all
        const entry = document.querySelector(`.bp-entry[data-id="${CSS.escape(picked)}"]`);
        if (entry && !fromList && window.matchMedia("(min-width: 860px)").matches) {
            entry.closest("details").open = true;
            entry.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
    }

    // ================================================================
    // The list of stamps, by region
    // ================================================================

    function drawList() {
        const list = $("bp-list");
        const been = [...stamps.values()].map((s) => ({ s, b: byId.get(s.brewery) })).filter((x) => x.b);
        if (!been.length) {
            list.replaceChildren(h("p", { class: "bp-loading" }, "No stamps yet. Check back after the weekend."));
            return;
        }
        const notesFor = (id) => notes.filter((n) => n.brewery === id);
        list.replaceChildren(...REGION_ORDER.map((r) => {
            const here = been.filter((x) => x.b.region === r)
                .sort((x, y) => (y.s.fav - x.s.fav) || x.b.name.localeCompare(y.b.name));
            if (!here.length) return null;
            // Each region folds up, so a long list doesn't stand between the map and the game
            const group = h("details", {
                class: "bp-group",
                "data-region": r,
                open: openRegions.has(r),
                ontoggle: () => (group.open ? openRegions.add(r) : openRegions.delete(r)),
            },
                h("summary", null, h("h4", null, REGIONS[r], " ", h("span", { class: "bp-count" }, String(here.length)))),
                h("ul", null, here.map(({ s, b }) => h("li", { class: "bp-entry" + (s.fav ? " is-fav" : ""), "data-id": b.id },
                    h("button", { type: "button", class: "bp-entry-head", onclick: () => pick(b.id, true) },
                        h("span", { class: "bp-entry-name" }, b.name),
                        s.fav ? h("span", { class: "bp-badge" }, "Go-to") : null,
                        h("span", { class: "bp-entry-town" }, b.town)),
                    s.pour ? h("p", { class: "bp-entry-order" }, h("span", null, "Order: "), s.pour) : null,
                    s.note ? h("p", { class: "bp-entry-note" }, s.note) : null,
                    mine[b.id] === "been" ? h("p", { class: "bp-entry-you" }, "You've been too") : null,
                    notesFor(b.id).map((n) => h("blockquote", { class: "bp-visitor-note" },
                        h("p", null, n.message), h("footer", null, `${n.name}`, n.pour ? `, who orders ${n.pour}` : ""))),
                    b.url ? h("p", { class: "bp-entry-link" }, h("a", { href: b.url, target: "_blank", rel: "noopener" }, "Their website")) : null))));
            return group;
        }).filter(Boolean));
        applyRegion();
        if (picked) pick(picked, true);
    }

    function tally() {
        const been = [...stamps.keys()].filter((id) => byId.has(id));
        const favs = been.filter((id) => stamps.get(id).fav).length;
        $$(".bp-tally").forEach((node) => {
            node.replaceChildren(
                h("strong", null, String(been.length)), been.length === 1 ? " stamp" : " stamps",
                ` so far, out of ${breweries.length} New Jersey breweries on the list`,
                favs ? `. ${favs === 1 ? "One is a go-to" : favs + " are go-tos"}.` : ".");
        });
    }

    function $$(selector) {
        return document.querySelectorAll(selector);
    }

    function applyRegion() {
        $$(".bp-filters button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.region === region)));
        $$(".bp-stamp, .bp-faint circle").forEach((n) => n.classList.toggle("is-dim", !!region && n.dataset.region !== region));
        $$(".bp-group").forEach((g) => {
            g.hidden = !!region && g.dataset.region !== region;
            // Picking a region opens its list
            if (region && g.dataset.region === region) g.open = true;
        });
    }

    $$(".bp-filters button").forEach((button) => button.addEventListener("click", () => {
        region = button.dataset.region;
        applyRegion();
    }));

    // ================================================================
    // Your turn: the visitor's own deck
    // ================================================================

    let deck = null;

    function deckCards() {
        return [...stamps.values()]
            .map((s) => byId.get(s.brewery))
            .filter((b) => b && !mine[b.id])
            .sort((a, b) => a.name.localeCompare(b.name));
    }

    function drawDeck() {
        if (!stamps.size) {
            $("bp-deck").replaceChildren(h("p", { class: "bp-loading" }, "The deck is still in the fridge. Try again in a bit."));
            return;
        }
        deck = BeerDeck($("bp-deck"), {
            cards: deckCards(),
            yes: "Been",
            no: "Not yet",
            render: (b) => {
                const s = stamps.get(b.id);
                return h("div", { class: "bp-card" },
                    h("p", { class: "bp-card-town" }, `${b.town} · ${REGIONS[b.region]}`),
                    h("p", { class: "bp-card-name" }, b.name),
                    s.pour ? h("p", { class: "bp-card-order" }, "I order: ", h("strong", null, s.pour)) : null,
                    s.fav ? h("p", { class: "bp-card-fav" }, "One of my go-tos") : null);
            },
            onAnswer: (b, kind) => {
                mine[b.id] = kind === "yes" ? "been" : "not";
                keep(MINE_KEY, mine);
                if (kind === "yes") offerNote(b);
                compare();
                drawList();
            },
            onEmpty: compare,
        });
        compare();
    }

    // After a yes, a quick way to leave a note about that brewery
    function offerNote(b) {
        let after = $("bp-deck-after");
        if (!after) {
            after = h("p", { class: "bp-deck-after", id: "bp-deck-after" });
            $("bp-deck").after(after);
        }
        after.replaceChildren(h("button", {
            type: "button",
            class: "bp-link-button",
            onclick: () => {
                setPlace(b);
                $("bp-message").focus();
                $("recommend").scrollIntoView({ behavior: "smooth", block: "start" });
            },
        }, `Leave a note about ${b.name}`));
    }

    function compare() {
        const box = $("bp-compare");
        const anne = [...stamps.keys()].filter((id) => byId.has(id));
        const answered = anne.filter((id) => mine[id]);
        if (!answered.length) {
            box.hidden = true;
            return;
        }
        const both = anne.filter((id) => mine[id] === "been");
        const toTry = anne.filter((id) => mine[id] === "not" && stamps.get(id).fav).map((id) => byId.get(id).name);
        const done = answered.length === anne.length;
        box.hidden = false;
        const everywhere = done && both.length === anne.length;
        box.replaceChildren(...[
            h("p", { class: "bp-compare-big" }, everywhere
                ? ["You've been everywhere I have. ", h("strong", null, "Cheers!")]
                : [h("strong", null, String(both.length)), ` of my ${anne.length} stamps ${both.length === 1 ? "is" : "are"} on your passport too.`]),
            toTry.length ? h("p", null, "My go-tos you haven't tried: ", h("strong", null, listWords(toTry)), ".") : null,
            done ? h("p", null, "That's every stamp. Know one I'm missing? ", h("a", { href: "#recommend" }, "Recommend it"), ".")
                : h("p", { class: "bp-compare-left" }, `${anne.length - answered.length} left to swipe.`),
            h("button", {
                type: "button",
                class: "bp-link-button",
                onclick: () => {
                    mine = {};
                    keep(MINE_KEY, mine);
                    const after = $("bp-deck-after");
                    if (after) after.remove();
                    drawDeck();
                    drawList();
                },
            }, "Start over")].filter(Boolean));
    }

    // "a, b and c" (no serial comma)
    function listWords(words) {
        return words.length < 2 ? words.join("") : words.slice(0, -1).join(", ") + " and " + words[words.length - 1];
    }

    // ================================================================
    // Recommend one: notes that wait for Anne's OK
    // ================================================================

    const placeLabel = (b) => `${b.name} (${b.town})`;
    let placeIndex = new Map();

    function drawPlaces() {
        placeIndex = new Map(breweries.map((b) => [placeLabel(b).toLowerCase(), b]));
        $("bp-places").replaceChildren(...breweries.map((b) => h("option", { value: placeLabel(b) })));
    }

    function setPlace(b) {
        $("bp-place").value = placeLabel(b);
    }

    function drawRecs() {
        const others = notes.filter((n) => !stamps.has(n.brewery));
        $("bp-recs").hidden = !others.length;
        $("bp-rec-list").replaceChildren(...others.map((n) => h("li", null,
            h("p", { class: "bp-rec-place" }, h("strong", null, n.place), n.town ? `, ${n.town}` : ""),
            h("p", { class: "bp-rec-message" }, n.message),
            h("p", { class: "bp-rec-by" }, `${n.name}`, n.pour ? `, who orders ${n.pour}` : ""))));
    }

    $("bp-form").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const form = ev.target;
        const status = $("bp-status");
        const typed = form.place.value.trim();
        const b = placeIndex.get(typed.toLowerCase());
        const missing = !typed ? "Which brewery? Pick one or type its name."
            : !form.name.value.trim() ? "Add your name (a nickname is fine)."
                : !form.message.value.trim() ? "Write a note first." : "";
        status.classList.remove("is-good");
        if (missing) {
            status.textContent = missing;
            return;
        }
        if (!token) {
            status.textContent = "The note box can't reach the server right now. Try again later.";
            return;
        }
        const button = form.querySelector("button[type=submit]");
        button.disabled = true;
        status.textContent = "Sending…";
        try {
            const res = await fetch(API, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    brewery: b ? b.id : "",
                    place: b ? b.name : typed,
                    town: b ? b.town : "",
                    name: form.name.value,
                    message: form.message.value,
                    pour: form.pour.value,
                    website: form.website.value,
                    token,
                }),
            });
            const json = await res.json().catch(() => ({ ok: false }));
            if (!json.ok) throw new Error(json.error || "That didn't go through. Try again.");
            form.place.value = "";
            form.pour.value = "";
            form.message.value = "";
            status.textContent = "Thanks! It'll show up here once I've read it.";
            status.classList.add("is-good");
        } catch (err) {
            status.textContent = err.message;
        } finally {
            button.disabled = false;
        }
    });

    // ================================================================
    // Loading Anne's stamps
    // ================================================================

    async function start() {
        drawPlaces();
        try {
            const res = await fetch(API, { cache: "no-store" });
            const data = await res.json();
            if (!data.ok) throw new Error(data.error);
            data.added.forEach((b) => { if (!byId.has(b.id)) breweries.push(b); });
            byId = new Map(breweries.map((b) => [b.id, b]));
            stamps = new Map(data.stamps.filter((s) => byId.has(s.brewery)).map((s) => [s.brewery, s]));
            notes = data.notes;
            token = data.token;
            drawPlaces();
        } catch (e) {
            $("bp-list").replaceChildren(h("p", { class: "bp-loading" }, "Couldn't reach the taproom. Try reloading in a minute."));
        }
        drawMap();
        if (stamps.size) drawList();
        tally();
        drawDeck();
        drawRecs();
    }

    start();

    // ================================================================
    // Guess the Pour
    // ================================================================

    const EPOCH = "2026-12-15"; // flight #1; LAUNCHED in stats.js matches
    const TZ = "America/New_York";
    const SAVE_KEY = "pour.save";
    const PER_FLIGHT = 5;
    const STYLES = window.POUR_STYLES || [];

    // The usual SRM color chart, 1 to 40
    const SRM = ["#FFE699", "#FFD878", "#FFCA5A", "#FFBF42", "#FBB123", "#F8A600", "#F39C00", "#EA8F00", "#E58500", "#DE7C00",
        "#D77200", "#CF6900", "#CB6200", "#C35900", "#BB5100", "#B54C00", "#B04500", "#A63E00", "#A13700", "#9B3200",
        "#952D00", "#8E2900", "#882300", "#821E00", "#7B1A00", "#771900", "#701400", "#6A0E00", "#660D00", "#5E0B00",
        "#5A0A02", "#600903", "#520907", "#4C0505", "#470606", "#440607", "#3F0708", "#3B0607", "#3A070B", "#36080A"];

    function srmColor(srm) {
        const at = Math.min(39, Math.max(0, srm - 1));
        const lo = Math.floor(at);
        const hi = Math.min(39, lo + 1);
        const mix = at - lo;
        const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        const [a, b] = [rgb(SRM[lo]), rgb(SRM[hi])];
        return "rgb(" + a.map((v, i) => Math.round(v + (b[i] - v) * mix)).join(" ") + ")";
    }

    const COLOR_NAMES = [[2.5, "Pale straw"], [4, "Straw"], [6, "Gold"], [9, "Deep gold"], [12, "Amber"], [15, "Deep amber"],
        [18, "Copper"], [22, "Brown"], [28, "Dark brown"], [35, "Very dark brown"], [Infinity, "Black"]];
    const colorName = (srm) => COLOR_NAMES.find(([max]) => srm < max)[1];

    // Glass shapes on a 100 by 160 grid: the outline (also what the beer is cut to), where the beer
    // starts, how deep the foam is, and the solid bits (stem, foot) or a handle
    const GLASSES = {
        pint: { name: "A pint glass", d: "M20 10 L80 10 L72 152 L28 152 Z", top: 10, foam: 14 },
        pilsner: { name: "A tall pilsner glass", d: "M28 8 L72 8 L57 134 L43 134 Z", top: 8, foam: 14, solid: "M43 134 L57 134 L61 150 L39 150 Z" },
        weizen: {
            name: "A tall wheat beer vase",
            d: "M30 6 C26 30 38 56 41 88 C43 112 38 134 40 152 L60 152 C62 134 57 112 59 88 C62 56 74 30 70 6 Z",
            top: 6, foam: 18,
        },
        tulip: {
            name: "A tulip glass", d: "M27 10 C23 30 18 52 29 70 C36 81 64 81 71 70 C82 52 77 30 73 10 Z", top: 12, foam: 12,
            solid: "M47 79 L53 79 L52 140 L48 140 Z M32 150 C32 141 68 141 68 150 Z",
        },
        snifter: {
            name: "A snifter", d: "M35 30 C14 46 15 86 50 90 C85 86 86 46 65 30 Z", top: 52, foam: 6,
            solid: "M47 89 L53 89 L52 140 L48 140 Z M32 150 C32 141 68 141 68 150 Z",
        },
        mug: { name: "A big mug", d: "M22 16 L70 16 L70 152 L22 152 Z", top: 16, foam: 16, handle: "M70 46 C93 46 93 114 70 114" },
        stange: { name: "A skinny straight glass", d: "M35 6 L65 6 L65 152 L35 152 Z", top: 6, foam: 12 },
    };

    const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const utc = (iso) => Date.parse(iso + "T00:00:00Z");
    const numberOn = (iso) => Math.max(1, Math.round((utc(iso) - utc(EPOCH)) / 864e5) + 1);

    // mulberry32: a small generator that gives the same numbers for the same seed
    function seeded(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function shuffle(items, rand) {
        const out = items.slice();
        for (let i = out.length - 1; i > 0; i--) {
            const j = Math.floor(rand() * (i + 1));
            [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
    }

    const mid = (range) => (range[0] + range[1]) / 2;

    // Three wrong answers that could pass for the right one: styles close in color, strength and
    // bitterness, with a little luck mixed in
    function lookalikes(index, rand) {
        const s = STYLES[index];
        return STYLES.map((o, i) => ({
            i,
            d: Math.abs(mid(o.srm) - mid(s.srm)) / 8 + Math.abs(mid(o.abv) - mid(s.abv)) / 2.5 +
                Math.abs(mid(o.ibu) - mid(s.ibu)) / 25 + rand() * 1.2,
        })).filter((o) => o.i !== index).sort((a, b) => a.d - b.d).slice(0, 3).map((o) => o.i);
    }

    function makeFlight(rand) {
        return shuffle(STYLES.map((_, i) => i), rand).slice(0, PER_FLIGHT).map((index) => {
            const s = STYLES[index];
            const between = (r) => r[0] + (r[1] - r[0]) * rand();
            return {
                style: index,
                srm: between(s.srm),
                abv: Math.round(between(s.abv) * 10) / 10,
                ibu: Math.round(between(s.ibu)),
                options: shuffle([index, ...lookalikes(index, rand)], rand),
            };
        });
    }

    const today = todayIso();
    const flightNumber = numberOn(today);
    let game = null;

    function newGame(mode) {
        const seed = mode === "day" ? (flightNumber * 2654435761) ^ 0xbee5 : Math.floor(Math.random() * 2 ** 32);
        const flight = makeFlight(seeded(seed));
        game = { mode, flight, picks: [] };
        if (mode === "day") {
            const saved = load(SAVE_KEY, null);
            const sameFlight = saved && saved.n === flightNumber && Array.isArray(saved.styles) &&
                saved.styles.join() === flight.map((p) => p.style).join();
            if (sameFlight && Array.isArray(saved.picks)) game.picks = saved.picks.slice(0, PER_FLIGHT);
        }
        drawGame();
    }

    function saveGame() {
        if (game.mode !== "day") return;
        keep(SAVE_KEY, { n: flightNumber, styles: game.flight.map((p) => p.style), picks: game.picks });
    }

    // The big glass for one pour
    function glassArt(pour, id) {
        const style = STYLES[pour.style];
        const g = GLASSES[style.glass] || GLASSES.pint;
        const beer = srmColor(pour.srm);
        const foam = pour.srm > 20 ? "#e9d3a9" : "#fffaf0";
        const clip = `pour-clip-${id}`;
        const shade = `pour-shade-${id}`;
        const bubbles = [[38, 120, 0], [52, 136, .8], [61, 104, 1.6], [45, 96, 2.3], [56, 78, 1.1], [42, 142, 2.8]]
            .filter(([, y]) => y > g.top + g.foam + 6)
            .map(([x, y, delay]) => svg("circle", { class: "pour-bubble", cx: x, cy: y, r: 1.4, style: `animation-delay:${delay}s` }));
        return svg("svg", { viewBox: "0 0 100 160", class: "pour-svg", role: "img", "aria-label": `${g.name} of ${colorName(pour.srm).toLowerCase()} beer` },
            svg("defs", null,
                svg("clipPath", { id: clip }, svg("path", { d: g.d })),
                svg("linearGradient", { id: shade, x1: "0", x2: "1", y1: "0", y2: "0" },
                    svg("stop", { offset: "0", "stop-color": "#fff", "stop-opacity": ".28" }),
                    svg("stop", { offset: ".35", "stop-color": "#fff", "stop-opacity": "0" }),
                    svg("stop", { offset: "1", "stop-color": "#000", "stop-opacity": ".22" }))),
            g.handle ? svg("path", { class: "pour-handle", d: g.handle }) : null,
            svg("g", { "clip-path": `url(#${clip})` },
                svg("rect", { class: "pour-empty", x: 0, y: 0, width: 100, height: g.top }),
                svg("rect", { x: 0, y: g.top + g.foam, width: 100, height: 160, fill: beer }),
                style.haze ? svg("rect", { x: 0, y: g.top + g.foam, width: 100, height: 160, fill: "#fff", opacity: (style.haze * .22).toFixed(2) }) : null,
                bubbles,
                svg("rect", { x: 0, y: g.top, width: 100, height: g.foam + 1, fill: foam }),
                svg("rect", { x: 0, y: 0, width: 100, height: 160, fill: `url(#${shade})` })),
            svg("path", { class: "pour-outline", d: g.d }),
            g.solid ? svg("path", { class: "pour-solid", d: g.solid }) : null);
    }

    // A little taster glass for the paddle and the recap
    function taster(pour) {
        const beer = srmColor(pour.srm);
        return svg("svg", { viewBox: "0 0 24 34", class: "pour-taster", "aria-hidden": "true" },
            svg("path", { d: "M3 2 L21 2 L18.5 32 L5.5 32 Z", fill: beer }),
            svg("path", { d: "M3 2 L21 2 L20.5 7.5 L3.5 7.5 Z", fill: pour.srm > 20 ? "#e9d3a9" : "#fffaf0" }),
            svg("path", { class: "pour-taster-outline", d: "M3 2 L21 2 L18.5 32 L5.5 32 Z" }));
    }

    function meter(value, max) {
        return h("span", { class: "pour-meter", "aria-hidden": "true" },
            h("i", { style: `width:${Math.min(100, Math.round((value / max) * 100))}%` }));
    }

    function drawGame() {
        const at = game.picks.length;
        const done = at >= PER_FLIGHT;
        $("pour-flight").textContent = game.mode === "day" ? `Flight #${flightNumber}` : "Practice flight";
        $("pour-date").textContent = game.mode === "day"
            ? new Date(utc(today)).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" })
            : "Doesn't count";

        $("pour-paddle").replaceChildren(...game.flight.map((pour, i) => {
            const answered = i < at;
            const right = answered && game.picks[i] === pour.style;
            const state = answered ? (right ? "right" : "wrong") : i === at ? "now" : "later";
            const words = { right: "got it", wrong: "missed", now: "pouring now", later: "still to come" }[state];
            return h("li", { class: `pour-taste is-${state}`, "aria-label": `Taster ${i + 1}: ${words}` },
                taster(pour), h("span", { class: "pour-taste-mark", "aria-hidden": "true" }, { right: "✓", wrong: "✗", now: "▲", later: "" }[state]));
        }));

        $("pour-stage").hidden = done;
        $("pour-done").hidden = !done;
        if (done) {
            drawDone();
            return;
        }
        drawPour(at, false);
    }

    function drawPour(i, answered) {
        const pour = game.flight[i];
        const style = STYLES[pour.style];
        const haze = style.haze >= .7 ? ", cloudy" : style.haze >= .3 ? ", hazy" : "";
        $("pour-glass").replaceChildren(glassArt(pour, i));
        $("pour-clues").replaceChildren(
            h("div", null, h("dt", null, "Color"), h("dd", null, colorName(pour.srm) + haze)),
            h("div", null, h("dt", null, "Strength"), h("dd", null, `${pour.abv.toFixed(1)}% ABV `, meter(pour.abv, 12))),
            h("div", null, h("dt", null, "Bitterness"), h("dd", null, `${pour.ibu} IBU `, meter(pour.ibu, 100))),
            h("div", null, h("dt", null, "Served in"), h("dd", null, (GLASSES[style.glass] || GLASSES.pint).name)));
        $("pour-notes").replaceChildren(h("span", { class: "pour-label" }, "Tasting notes"), " ", style.notes);
        $("pour-options").replaceChildren(...pour.options.map((index) => h("button", {
            type: "button",
            class: "pour-option",
            "data-style": index,
            onclick: () => answer(i, index),
        }, STYLES[index].name)));
        $("pour-result").textContent = "";
        $("pour-result").className = "pour-result";
        $("pour-next").hidden = true;
        if (answered) showAnswer(i);
    }

    function answer(i, index) {
        if (game.picks.length !== i) return;
        game.picks.push(index);
        saveGame();
        // A finished daily flight is counted on /stats (just the score; practice flights aren't sent)
        if (game.mode === "day" && game.picks.length === PER_FLIGHT && window.wave) {
            window.wave("daily", { game: "guess-the-pour", n: score() });
        }
        showAnswer(i);
        // The paddle moves on now; the stage waits for Next
        const at = game.picks.length;
        $$("#pour-paddle .pour-taste").forEach((li, n) => {
            if (n !== i) return;
            const right = game.picks[n] === game.flight[n].style;
            li.className = `pour-taste is-${right ? "right" : "wrong"}`;
            li.setAttribute("aria-label", `Taster ${n + 1}: ${right ? "got it" : "missed"}`);
            li.querySelector(".pour-taste-mark").textContent = right ? "✓" : "✗";
        });
        $("pour-next").textContent = at >= PER_FLIGHT ? "See how I did" : "Next pour";
        $("pour-next").hidden = false;
        $("pour-next").focus({ preventScroll: true });
    }

    function showAnswer(i) {
        const pour = game.flight[i];
        const style = STYLES[pour.style];
        const pickedStyle = game.picks[i];
        const right = pickedStyle === pour.style;
        $$("#pour-options .pour-option").forEach((b) => {
            const index = Number(b.dataset.style);
            b.disabled = true;
            b.classList.toggle("is-right", index === pour.style);
            b.classList.toggle("is-wrong", index === pickedStyle && !right);
        });
        const result = $("pour-result");
        result.className = "pour-result " + (right ? "is-right" : "is-wrong");
        result.replaceChildren(
            h("strong", null, right ? `Yes! It's a ${style.name}.` : `Not quite. It's a ${style.name}.`), " ", style.fact);
    }

    $("pour-next").addEventListener("click", () => {
        drawGame();
        const stage = game.picks.length >= PER_FLIGHT ? $("pour-done") : $("pour-stage");
        const top = stage.getBoundingClientRect().top;
        if (top < 80 || top > window.innerHeight * .6) $("pour").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    const score = () => game.picks.filter((p, i) => p === game.flight[i].style).length;

    function drawDone() {
        const n = score();
        const lines = ["Maybe stick to water tonight.", "Hey, at least you showed up.", "The styles do blur together.",
            "Not bad at all.", "Sharp palate!", "A perfect flight. Cheers!"];
        $("pour-score").replaceChildren(h("strong", null, `${n} of ${PER_FLIGHT}`), ` ${lines[n]}`);
        $("pour-recap").replaceChildren(...game.flight.map((pour, i) => {
            const right = game.picks[i] === pour.style;
            return h("li", { class: right ? "is-right" : "is-wrong" },
                taster(pour),
                h("span", null, h("strong", null, STYLES[pour.style].name),
                    right ? " ✓" : h("span", { class: "pour-said" }, ` (you said ${STYLES[game.picks[i]].name})`)));
        }));
        $("pour-share").hidden = game.mode !== "day";
        $("pour-practice").textContent = game.mode === "day" ? "Pour a practice flight" : "Another practice flight";
        $("pour-come-back").textContent = game.mode === "day"
            ? "A new flight pours at midnight, New York time."
            : "Practice flights don't count. Today's flight is still saved.";
    }

    function shareText() {
        const marks = game.flight.map((pour, i) => (game.picks[i] === pour.style ? "🍺" : "💧")).join("");
        return `Guess the Pour #${flightNumber} ${score()}/${PER_FLIGHT}\n${marks}\nanne.whitman.page/beer`;
    }

    $("pour-share").addEventListener("click", async () => {
        const button = $("pour-share");
        const text = shareText();
        try {
            await navigator.clipboard.writeText(text);
            button.textContent = "Copied!";
        } catch (e) {
            $("pour-come-back").textContent = text;
            button.textContent = "Copy it from below";
        }
        setTimeout(() => { button.textContent = "Share my flight"; }, 2500);
    });

    $("pour-practice").addEventListener("click", () => {
        newGame("practice");
        $("pour").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    if (STYLES.length >= PER_FLIGHT) newGame("day");
})();

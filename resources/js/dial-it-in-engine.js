/*
 * Dial It In engine: a bag of beans with a hidden sweet spot, and what a shot tastes like.
 * No DOM here, so tools/dial-it-in-check.js can run it in node.
 *
 * Three dials: grind (1 finest to 12 coarsest), dose (15.0 to 21.0 g in half grams) and water
 * (89 to 97 °C). Every bag has one perfect setting. A shot reports three things, each driven by
 * the dials the way the page's barista notes say:
 *
 *   time   = 28 s, minus 2 to 4 s per grind step coarser (it depends on the bag, and the
 *            player isn't told), plus 1.5 s per half gram more
 *   taste  = one notch more bitter per grind step finer and per degree hotter (sour the other way)
 *   body   = one notch heavier per half gram more (thinner the other way)
 *
 * Taste and body come as words: "a touch" is 1 or 2 notches off, the plain word 3 or 4, and
 * "very" (or watery, syrupy) 5 or more. The perfect shot runs 28 seconds, tastes balanced and
 * has just-right body, and no other setting does all three.
 *
 * tools/dial-it-in-check.js plays every possible bag like a careful person would (about 3
 * shots on average, never more than 6).
 */
(function (root) {
    "use strict";

    const GRIND = { min: 1, max: 12, start: 6 };
    const DOSE = { min: 0, max: 12, start: 6 }; // steps of half a gram from 15.0 g
    const TEMP = { min: 0, max: 8, start: 4 }; // degrees from 89 °C
    const TARGET_TIME = 28;
    const SHOTS = 6;
    const SECONDS_PER_STEP = [2, 3, 4];
    const CUTS = [2, 4]; // notches for "a touch" and for the plain word

    const grams = (d) => 15 + d / 2;
    const degrees = (t) => 89 + t;

    // ---------- Random numbers (seeded, so everyone gets the same bag on the same day) ----------

    function hash(text) {
        let h = 0x811c9dc5;
        for (let i = 0; i < text.length; i++) {
            h ^= text.charCodeAt(i);
            h = Math.imul(h, 0x01000193);
        }
        return h >>> 0;
    }

    function seeded(seed) {
        let a = seed >>> 0;
        const rand = () => {
            a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
        const pick = (list) => list[Math.floor(rand() * list.length)];
        const shuffle = (list) => {
            const out = list.slice();
            for (let i = out.length - 1; i > 0; i--) {
                const j = Math.floor(rand() * (i + 1));
                [out[i], out[j]] = [out[j], out[i]];
            }
            return out;
        };
        return { rand, int, pick, shuffle };
    }

    // ---------- The bags (Copperline Roasters supplies The Night Owl in Query of the Day) ----------

    const BAG_NAMES = [
        "Night Shift", "Last Call", "Small Hours", "Midnight Oil", "Red-Eye", "Nightcap", "Third Wind",
        "Wee Hours", "Lamplight", "Graveyard Shift", "Insomniac", "Moonlighter", "Owl's Ear", "Closing Time",
        "Second Wind", "Late Edition", "After Hours", "Porch Light", "Night Bus", "Burning Bright",
    ];
    const ORIGINS = [
        "Ethiopia Guji", "Ethiopia Yirgacheffe", "Kenya Nyeri", "Colombia Huila", "Guatemala Antigua",
        "Costa Rica Tarrazú", "Brazil Cerrado", "Sumatra Mandheling", "Rwanda Nyamasheke", "Honduras Santa Bárbara",
        "Peru Cajamarca", "Burundi Kayanza", "Mexico Chiapas", "Panama Boquete", "El Salvador Apaneca",
    ];
    const ROASTS = {
        light: {
            name: "Light roast",
            notes: ["jasmine", "lemon", "peach", "bergamot", "blueberry", "honey", "green apple", "apricot", "black tea"],
            tip: "Light roasts are dense and stubborn. They usually want a finer grind and hotter water.",
            grind: [2, 5], temp: [5, 7],
        },
        medium: {
            name: "Medium roast",
            notes: ["caramel", "red apple", "milk chocolate", "orange", "brown sugar", "almond", "cherry", "toffee"],
            tip: "Medium roasts sit in the middle of everything. Start near the middle.",
            grind: [5, 8], temp: [3, 5],
        },
        dark: {
            name: "Dark roast",
            notes: ["dark chocolate", "molasses", "smoke", "cedar", "walnut", "licorice", "burnt sugar", "pipe tobacco"],
            tip: "Dark roasts give up their flavor easily. They usually want a coarser grind and cooler water.",
            grind: [8, 11], temp: [1, 3],
        },
    };

    function makeBag(name) {
        const t = seeded(hash(`dial-it-in:${name}`));
        const roastKey = t.pick(["light", "medium", "medium", "dark"]);
        const roast = ROASTS[roastKey];
        const notes = t.shuffle(roast.notes).slice(0, 3);
        return {
            id: name,
            name: t.pick(BAG_NAMES),
            origin: t.pick(ORIGINS),
            roast: roastKey,
            roastName: roast.name,
            notes,
            tip: roast.tip,
            target: { g: t.int(roast.grind[0], roast.grind[1]), d: t.int(2, 10), t: t.int(roast.temp[0], roast.temp[1]), k: t.pick(SECONDS_PER_STEP) },
        };
    }

    const makeDay = (n) => makeBag(`day-${n}`);
    const makePractice = (n) => makeBag(`practice-${n}`);

    // ---------- Pulling a shot ----------

    function words(step, sides, scale) {
        if (step === 0) return { word: scale[0], level: 0 };
        const side = step < 0 ? sides[0] : sides[1];
        const size = Math.abs(step);
        const level = size <= scale[1] ? 1 : size <= scale[2] ? 2 : 3;
        return { word: level === 1 ? `a touch ${side.mild}` : level === 2 ? side.mild : side.strong, level, side: step < 0 ? "low" : "high" };
    }

    function pull(bag, s) {
        const dg = s.g - bag.target.g;
        const dd = s.d - bag.target.d;
        const dt = s.t - bag.target.t;
        const raw = Math.round(TARGET_TIME - bag.target.k * dg + 1.5 * dd);
        const time = Math.max(6, Math.min(60, raw));
        const tasteStep = -dg + dt;
        const taste = words(tasteStep, [{ mild: "sour", strong: "very sour" }, { mild: "bitter", strong: "very bitter" }], ["balanced", ...CUTS]);
        const body = words(dd, [{ mild: "thin", strong: "watery" }, { mild: "heavy", strong: "syrupy" }], ["just right", ...CUTS]);
        const timeLevel = time === TARGET_TIME ? 0 : Math.abs(time - TARGET_TIME) <= 3 ? 1 : 2;
        return {
            setting: { g: s.g, d: s.d, t: s.t },
            time,
            gushed: raw < 12,
            choked: raw > 50,
            timeLevel,
            taste: { ...taste, step: tasteStep },
            body: { ...body, step: dd },
            perfect: dg === 0 && dd === 0 && dt === 0,
        };
    }

    // One line for the tasting card: "27 s · a touch sour · body a touch thin"
    function describe(shot) {
        const time = shot.gushed ? `${shot.time} s (it gushed)` : shot.choked ? `${shot.time} s (it choked)` : `${shot.time} s`;
        const body = shot.body.level === 0 ? "body just right" : `${shot.body.word} body`;
        return `${time} · ${shot.taste.word} · ${body}`;
    }

    // ---------- What a shot rules out ----------

    // Every setting a player could still believe is the sweet spot, given the shots so far
    function candidates(shots) {
        const out = [];
        for (let g = GRIND.min; g <= GRIND.max; g++) {
            for (let d = DOSE.min; d <= DOSE.max; d++) {
                for (let t = TEMP.min; t <= TEMP.max; t++) {
                    for (const k of SECONDS_PER_STEP) {
                        const bag = { target: { g, d, t, k } };
                        if (shots.every((shot) => same(pull(bag, shot.setting), shot))) out.push({ g, d, t, k });
                    }
                }
            }
        }
        return out;
    }

    const same = (a, b) => a.time === b.time && a.taste.word === b.taste.word && a.body.word === b.body.word;

    const api = {
        GRIND, DOSE, TEMP, TARGET_TIME, SHOTS, ROASTS, SECONDS_PER_STEP, CUTS,
        grams, degrees, hash, seeded, makeBag, makeDay, makePractice, pull, describe, candidates,
    };
    root.DialItInEngine = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);

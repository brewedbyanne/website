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
 * After each shot the page can show the barista's tip (advise, below). tools/dial-it-in-check.js
 * plays every possible bag by following it: about 3 shots on average, never more than 4.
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
    // Every bag's sweet spot is inside its roast's grind and water ranges, and between 16 and 20 g.
    // The bag card says so, so a first shot can start close.
    const DOSE_RANGE = [2, 10];
    const ROASTS = {
        light: {
            name: "Light roast",
            notes: ["jasmine", "lemon", "peach", "bergamot", "blueberry", "honey", "green apple", "apricot", "black tea"],
            lead: "Light roasts are dense and stubborn, so they want a fine grind and hot water.",
            grind: [2, 5], temp: [5, 7],
        },
        medium: {
            name: "Medium roast",
            notes: ["caramel", "red apple", "milk chocolate", "orange", "brown sugar", "almond", "cherry", "toffee"],
            lead: "Medium roasts sit in the middle of everything.",
            grind: [5, 8], temp: [3, 5],
        },
        dark: {
            name: "Dark roast",
            notes: ["dark chocolate", "molasses", "smoke", "cedar", "walnut", "licorice", "burnt sugar", "pipe tobacco"],
            lead: "Dark roasts give up their flavor easily, so they want a coarse grind and cooler water.",
            grind: [8, 11], temp: [1, 3],
        },
    };

    function makeBag(name) {
        const t = seeded(hash(`dial-it-in:${name}`));
        const roastKey = t.pick(["light", "medium", "medium", "dark"]);
        const roast = ROASTS[roastKey];
        const notes = t.shuffle(roast.notes).slice(0, 3);
        const [g0, g1] = roast.grind;
        const [t0, t1] = roast.temp;
        return {
            id: name,
            name: t.pick(BAG_NAMES),
            origin: t.pick(ORIGINS),
            roast: roastKey,
            roastName: roast.name,
            notes,
            tip: `${roast.lead} This one's sweet spot is somewhere in grind ${g0} to ${g1} and water at ${degrees(t0)} to ${degrees(t1)} °C.`,
            target: { g: t.int(g0, g1), d: t.int(DOSE_RANGE[0], DOSE_RANGE[1]), t: t.int(t0, t1), k: t.pick(SECONDS_PER_STEP) },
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

    // ---------- The barista's tip ----------
    //
    // Reads the latest shot the way the barista's notes on the page say to, one dial at a time:
    // the body sets the dose, the time (after the dose change) sets the grind, and the taste
    // (after the grind change) sets the water. It only uses what the shots showed, never the
    // sweet spot, and it only reads the latest shot (plus the seconds per grind step, once two
    // shots show it), so a player who reasons across all their shots can beat it.
    // tools/dial-it-in-check.js proves following it always finishes inside six shots.

    // How far to move for each word: "a touch" is 1 or 2 notches, the plain word 3 or 4 and "very"
    // (or watery, syrupy) 5 or more, so move the smallest of each. Never overshooting means the
    // next shot is still on the same side and the tip can't bounce back and forth.
    const GUESS = [0, 1, 3, 5];
    const NOTCHES = ["", "1 or 2", "3 or 4", "5 or more"];
    const roundAway = (x) => Math.sign(x) * Math.round(Math.abs(x)); // 1.5 → 2 and −1.5 → −2
    const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    const half = (clicks) => `${clicks / 2} g`;

    // Seconds per grind step, from the latest two shots whose grinds differ and whose doses are
    // the same (or differ by whole grams, so the half-second rounding cancels out). Until then, 3.
    function secondsPerStep(shots) {
        for (let i = shots.length - 1; i > 0; i--) {
            for (let j = i - 1; j >= 0; j--) {
                const a = shots[j], b = shots[i];
                const dg = b.setting.g - a.setting.g;
                const dd = b.setting.d - a.setting.d;
                if (!dg || dd % 2 || [a, b].some((s) => s.time <= 6 || s.time >= 60)) continue;
                const per = (1.5 * dd - (b.time - a.time)) / dg;
                const k = SECONDS_PER_STEP.reduce((best, k) => (Math.abs(k - per) < Math.abs(best - per) ? k : best));
                return { perStep: k, from: [j + 1, i + 1] };
            }
        }
        return { perStep: 3, from: null };
    }

    function advise(shots) {
        const shot = shots[shots.length - 1];
        const s = shot.setting;
        const { perStep, from } = secondsPerStep(shots);
        const sign = (w) => (w.side === "high" ? 1 : -1);
        const clamp = (v, r) => Math.max(r.min, Math.min(r.max, v));

        // Body → dose (one notch is one click, half a gram)
        const bodyOff = shot.body.level ? sign(shot.body) * GUESS[shot.body.level] : 0;
        const d = clamp(s.d - roundAway(bodyOff), DOSE);
        const dd = d - s.d;
        let body;
        if (!shot.body.level) body = "just right. Leave the dose.";
        else {
            const which = bodyOff > 0 ? "too much coffee" : "too little coffee";
            body = `${shot.body.word}, which means ${NOTCHES[shot.body.level]} clicks ${which}. ` +
                (dd ? `${dd < 0 ? "Take out" : "Add"} ${plural(Math.abs(dd), "click")} (${half(Math.abs(dd))}).` : "The dose is as far as it goes.");
        }

        // Time → grind, counting what the dose change does to the time
        const expected = shot.time + 1.5 * dd;
        const g = clamp(s.g + roundAway((expected - TARGET_TIME) / perStep), GRIND);
        const dg = g - s.g;
        const off = shot.time - TARGET_TIME;
        let time = off === 0 ? `${shot.time} s, right on ${TARGET_TIME}.` : `${shot.time} s, ${Math.abs(off)} s too ${off > 0 ? "slow" : "fast"}.`;
        if (shot.time <= 6 || shot.time >= 60) time += " The timer tops out there, so it could be even further off.";
        if (dd) time += ` ${dd < 0 ? "Less" : "More"} coffee runs about ${Math.abs(1.5 * dd)} s ${dd < 0 ? "faster" : "slower"}, so expect about ${Math.round(expected)} s.`;
        const how = from
            ? `shots ${from[0]} and ${from[1]} show about ${perStep} s a step with these beans`
            : `guessing ${perStep} s a step until two shots with the same dose and different grinds show the real number`;
        if (dg) time += ` Go ${plural(Math.abs(dg), "step")} ${dg > 0 ? "coarser to speed it up" : "finer to slow it down"} (${how}).`;
        else time += Math.round(expected) === TARGET_TIME ? " Leave the grind." : ` That's under a step off (${how}), so leave the grind.`;

        // Taste → water, counting what the grind change does to the taste
        const tasteOff = shot.taste.level ? sign(shot.taste) * GUESS[shot.taste.level] : 0;
        const t = clamp(s.t + roundAway(dg - tasteOff), TEMP);
        const dt = t - s.t;
        let taste = shot.taste.level
            ? `${shot.taste.word}, which means ${NOTCHES[shot.taste.level]} notches too ${tasteOff > 0 ? "bitter" : "sour"}.`
            : "balanced.";
        if (dg) {
            const n = Math.abs(dg);
            taste += ` Going ${plural(n, "step")} ${dg > 0 ? "coarser" : "finer"} makes it ${n} notch${n === 1 ? "" : "es"} more ${dg > 0 ? "sour" : "bitter"}.`;
        }
        taste += dt ? ` Make the water ${plural(Math.abs(dt), "degree")} ${dt > 0 ? "hotter" : "cooler"}.` : " Leave the water.";

        return {
            next: { g, d, t },
            moves: { g: dg, d: dd, t: dt },
            perStep,
            lines: [
                { dial: "d", label: "Body", text: body },
                { dial: "g", label: "Time", text: time },
                { dial: "t", label: "Taste", text: taste },
            ],
            summary: `Next try: grind ${g}, ${grams(d).toFixed(1)} g and ${degrees(t)} °C.`,
        };
    }

    const api = {
        GRIND, DOSE, TEMP, TARGET_TIME, SHOTS, ROASTS, SECONDS_PER_STEP, CUTS, DOSE_RANGE,
        grams, degrees, hash, seeded, makeBag, makeDay, makePractice, pull, describe, candidates, advise,
    };
    root.DialItInEngine = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);

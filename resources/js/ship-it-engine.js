/*
 * Ship It? engine: makes up A/B tests for The Night Owl's website, each with a known truth
 * and exactly one right call. No DOM here, so tools/ship-it-check.js can run it in node.
 *
 * A test is simulated day by day (visitors split between A and B, conversions drawn from a
 * true rate). Each kind of card bends one thing on purpose (a lucky early peek, a broken
 * split, a fading bump...) and is kept only if the numbers really show it and nothing else,
 * judged by the same rules the player reads on the page (rulesAnswer below).
 *
 * The four calls:
 *   ship    Ship B
 *   keep    Keep A
 *   wait    Keep it running
 *   broken  Something's broken
 */
(function (root) {
    "use strict";

    const ANSWERS = ["ship", "keep", "wait", "broken"];
    const ANSWER_NAMES = { ship: "Ship B", keep: "Keep A", wait: "Keep it running", broken: "Something's broken" };

    // ---------- Random numbers (seeded, so a day's tests are the same for everyone) ----------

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
        const between = (lo, hi) => lo + (hi - lo) * rand();
        const int = (lo, hi) => Math.floor(between(lo, hi + 1));
        const pick = (list) => list[Math.floor(rand() * list.length)];
        const chance = (p) => rand() < p;
        let spare = null;
        const normal = () => {
            if (spare !== null) {
                const s = spare;
                spare = null;
                return s;
            }
            let u, v, s;
            do {
                u = rand() * 2 - 1;
                v = rand() * 2 - 1;
                s = u * u + v * v;
            } while (s >= 1 || s === 0);
            const m = Math.sqrt((-2 * Math.log(s)) / s);
            spare = v * m;
            return u * m;
        };
        // Close enough to a binomial draw at these sizes (hundreds of visitors and up)
        const binomial = (n, p) => Math.max(0, Math.min(n, Math.round(n * p + Math.sqrt(n * p * (1 - p)) * normal())));
        const shuffle = (list) => {
            const out = list.slice();
            for (let i = out.length - 1; i > 0; i--) {
                const j = Math.floor(rand() * (i + 1));
                [out[i], out[j]] = [out[j], out[i]];
            }
            return out;
        };
        return { rand, between, int, pick, chance, normal, binomial, shuffle };
    }

    // ---------- Statistics ----------

    // Standard normal CDF (Abramowitz and Stegun 26.2.17, good to 7 decimals)
    function phi(z) {
        const t = 1 / (1 + 0.2316419 * Math.abs(z));
        const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
        const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
        return z > 0 ? 1 - p : p;
    }

    // B against A for conversion counts: the relative change with a 95% range
    function compare(a, b) {
        const ra = a.c / a.n;
        const rb = b.c / b.n;
        const se = Math.sqrt((ra * (1 - ra)) / a.n + (rb * (1 - rb)) / b.n);
        const diff = rb - ra;
        const z = se > 0 ? diff / se : 0;
        return { ra, rb, lift: diff / ra, lo: (diff - 1.96 * se) / ra, hi: (diff + 1.96 * se) / ra, z, p: 2 * (1 - phi(Math.abs(z))) };
    }

    // "better", "worse" or "unclear", the way A/B tools badge a result
    const verdict = (cmp) => (cmp.lo > 0 ? "better" : cmp.hi < 0 ? "worse" : "unclear");

    // Chance of a split at least this lopsided if the planned split had really been used
    function srmP(nA, nB, shareB) {
        const n = nA + nB;
        const eA = n * (1 - shareB);
        const eB = n * shareB;
        const chi = (nA - eA) ** 2 / eA + (nB - eB) ** 2 / eB;
        return 2 * (1 - phi(Math.sqrt(chi)));
    }

    function total(days, from = 0, to = days.length) {
        const sum = { a: { n: 0, c: 0 }, b: { n: 0, c: 0 } };
        days.slice(from, to).forEach((d) => {
            sum.a.n += d.a.n;
            sum.a.c += d.a.c;
            sum.b.n += d.b.n;
            sum.b.c += d.b.c;
        });
        return sum;
    }

    // ---------- Words and numbers ----------

    const fmt = (n) => Math.round(n).toLocaleString("en-US");
    const signed = (x, digits = 1) => `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toFixed(digits)}%`;
    const rate = (x) => `${(x * 100).toFixed(2)}%`;
    const odds = (p) => {
        if (p <= 0) return "less than 1 in a million";
        const n = 1 / p;
        if (n >= 1e6) return "less than 1 in a million";
        const nice = n >= 1000 ? Math.round(n / 1000) * 1000 : n >= 100 ? Math.round(n / 10) * 10 : Math.round(n);
        return `about 1 in ${fmt(nice)}`;
    };

    // ---------- The Night Owl ----------

    // Who's talking on each card. Same people as Query of the Day's baristas table.
    const PEOPLE = {
        mara: { name: "Mara", role: "who runs the place" },
        theo: { name: "Theo", role: "who looks after the website" },
        juniper: { name: "Juniper", role: "who does the marketing" },
        rafi: { name: "Rafi", role: "who runs the bookshop side" },
        wren: { name: "Wren", role: "who designed B" },
        dash: { name: "Dash", role: "the newest barista" },
    };

    // Guardrails: numbers that mustn't get worse, whatever the main metric does
    const GUARDS = {
        aov: { name: "Average order value", base: [10.5, 14.5], format: "money", worse: "down" },
        refunds: { name: "Refund rate", base: [0.015, 0.03], format: "rate", worse: "up" },
        load: { name: "Page load time", base: [1.4, 2.3], format: "seconds", worse: "up" },
        unsub: { name: "Unsubscribe rate", base: [0.004, 0.012], format: "rate", worse: "up" },
        bounce: { name: "Bounce rate", base: [0.32, 0.48], format: "rate", worse: "up" },
        tips: { name: "Average tip", base: [1.1, 1.9], format: "money", worse: "down" },
    };

    // Other numbers the tool reports. On most cards none of them move.
    const EXTRA_METRICS = [
        "Menu page views", "Add-to-cart clicks", "Searches", "Gift card clicks", "Newsletter sign-ups",
        "Book club page views", "Reviews written", "Hours page views", "Return visits", "Map clicks",
        "Pastry page views", "Event page views", "Shares", "Coupon uses", "Phone number taps",
    ];

    // The tests. metric is what decides; unit is what one conversion is called.
    const TESTS = [
        { title: "“Get my coffee” button", change: "The order button says “Get my coffee” instead of “Place order”.", metric: "Orders per visitor", unit: "orders", base: [0.04, 0.07], guards: ["aov", "refunds"] },
        { title: "Free cookie over $15", change: "Online orders over $15 get a free chocolate chip cookie.", metric: "Orders per visitor", unit: "orders", base: [0.04, 0.07], guards: ["aov", "refunds"] },
        { title: "Pastry photos on the menu", change: "Every pastry on the online menu gets a photo.", metric: "Orders per visitor", unit: "orders", base: [0.04, 0.07], guards: ["load", "aov"] },
        { title: "One-page checkout", change: "Checkout fits on one page instead of three.", metric: "Orders per visitor", unit: "orders", base: [0.04, 0.07], guards: ["refunds", "tips"] },
        { title: "Book club box up top", change: "The book club sign-up moves to the top of the bookshop page.", metric: "Book club sign-ups per visitor", unit: "sign-ups", base: [0.05, 0.09], guards: ["bounce"] },
        { title: "Newsletter pop-up", change: "A newsletter pop-up appears after 10 seconds.", metric: "Newsletter sign-ups per visitor", unit: "sign-ups", base: [0.05, 0.09], guards: ["bounce", "unsub"] },
        { title: "Gift card banner", change: "A gift card banner goes across the top of the home page.", metric: "Gift card buyers per visitor", unit: "buyers", base: [0.03, 0.05], guards: ["bounce"] },
        { title: "“Only 3 left” on scones", change: "Day-old scones show how many are left.", metric: "Orders per visitor", unit: "orders", base: [0.04, 0.07], guards: ["refunds", "aov"] },
        { title: "Dark mode menu", change: "The online menu goes dark after 8 p.m.", metric: "Orders per visitor", unit: "orders", base: [0.04, 0.07], guards: ["aov"] },
        { title: "Staff picks shelf", change: "The bookshop page opens with a shelf of staff picks.", metric: "Book buyers per visitor", unit: "buyers", base: [0.03, 0.05], guards: ["bounce", "aov"] },
        { title: "Late-night delivery promo", change: "A banner offers free delivery after 9 p.m.", metric: "Orders per visitor", unit: "orders", base: [0.04, 0.07], guards: ["aov", "tips"] },
        { title: "Loyalty card at checkout", change: "Checkout offers to start a loyalty card.", metric: "Loyalty sign-ups per visitor", unit: "sign-ups", base: [0.05, 0.09], guards: ["refunds", "tips"] },
        { title: "Big Midnight Mocha photo", change: "The Midnight Mocha gets a photo twice the size.", metric: "Orders per visitor", unit: "orders", base: [0.04, 0.07], guards: ["load"] },
        { title: "Tip in the price", change: "Prices are shown with a suggested tip already added.", metric: "Orders per visitor", unit: "orders", base: [0.04, 0.07], guards: ["tips", "refunds"] },
        { title: "Star ratings on the menu", change: "Menu items show their average star rating.", metric: "Orders per visitor", unit: "orders", base: [0.04, 0.07], guards: ["load", "aov"] },
        { title: "Pickup time picker", change: "You can pick a pickup time when you order.", metric: "Orders per visitor", unit: "orders", base: [0.04, 0.07], guards: ["refunds"] },
    ];

    // ---------- Simulating a test ----------

    function simulate(t, o) {
        const days = [];
        for (let i = 0; i < o.planned; i++) {
            const weekday = (o.startDay + i) % 7;
            const busy = weekday === 5 || weekday === 6 ? 1.2 : 1; // Fridays and Saturdays
            const visitors = Math.round(o.perDay * 2 * busy * (1 + 0.08 * t.normal()));
            const share = o.shareB(i);
            let nB = t.binomial(visitors, share);
            const nA = visitors - nB;
            const r = o.base * o.rateMult(i) * (1 + 0.04 * t.normal()); // drifts for both sides alike
            const cA = t.binomial(nA, r);
            let cB = t.binomial(nB, r * (1 + o.lift(i)));
            // Some of B's visitors never get counted: the ones who bounce, so B looks better than it is
            if (o.dropB) nB -= Math.round(nB * o.dropB * (1 + 0.1 * t.normal()));
            if (o.zeroB && o.zeroB.includes(i)) cB = 0;
            days.push({ a: { n: nA, c: cA }, b: { n: nB, c: cB } });
        }
        return days;
    }

    function guardrail(t, key, trueChange) {
        const g = GUARDS[key];
        const base = t.between(g.base[0], g.base[1]);
        const se = t.between(0.012, 0.022);
        const lift = trueChange + se * t.normal();
        const lo = lift - 1.96 * se;
        const hi = lift + 1.96 * se;
        const worse = g.worse === "up" ? lo > 0 : hi < 0;
        const z = Math.abs(lift / se);
        return { key, name: g.name, format: g.format, worseIs: g.worse, a: base, b: base * (1 + lift), lift, lo, hi, p: 2 * (1 - phi(z)), bad: worse };
    }

    function extraMetric(t, name, visitors, forceZ) {
        const base = t.between(0.03, 0.25);
        const se = Math.sqrt((2 * base * (1 - base)) / visitors) / base;
        const z = forceZ != null ? forceZ : t.normal();
        const lift = z * se;
        return { name, a: base, b: base * (1 + lift), lift, lo: lift - 1.96 * se, hi: lift + 1.96 * se, z };
    }

    // ---------- Reading a card the way the rules say ----------

    function signals(card) {
        const shown = card.days.slice(0, card.day);
        const tot = total(shown);
        const main = compare(tot.a, tot.b);
        const n = tot.a.n + tot.b.n;
        const shareB = tot.b.n / n;
        const finished = card.day >= card.planned;
        const avgB = tot.b.c / shown.length;
        const avgA = tot.a.c / shown.length;
        const dip = shown.some((d) => d.a.c < avgA * 0.45 || d.b.c < avgB * 0.45);
        const zeroDays = shown.some((d) => d.a.c === 0 || d.b.c === 0);
        let first = null;
        let last = null;
        if (finished && shown.length >= 10) {
            const f = total(shown, 0, 3);
            const l = total(shown, shown.length - 7);
            first = compare(f.a, f.b);
            last = compare(l.a, l.b);
        }
        const fade = first && last ? first.lift - last.lift : 0;
        const novelty = !!(first && fade > 0.2 && first.lo > 0 && last.lo < 0 && last.hi > 0);
        const weeks = card.weeks.map((w) => compare(w.a, w.b));
        return {
            main,
            first,
            last,
            finished,
            ramp: !!card.ramp,
            splitOff: card.ramp ? 0 : Math.abs(shareB - card.shareB) * 100,
            srm: card.ramp ? 1 : srmP(tot.a.n, tot.b.n, card.shareB),
            zeroDays,
            dip,
            fade,
            novelty,
            guardBad: card.guardrails.some((g) => g.bad),
            guardNear: card.guardrails.some((g) => !g.bad && g.p < 0.25),
            extrasWin: card.extras ? card.extras.rows.filter((r) => r.lo > 0).length : 0,
            extrasNear: card.extras ? card.extras.rows.filter((r) => r.lo <= 0 && Math.abs(r.z) > 1.7).length : 0,
            weeks,
        };
    }

    // The rules on the page, in their order. The first one that applies decides.
    function rulesAnswer(s) {
        if (s.splitOff > 1 || s.zeroDays || s.ramp) return "broken";
        if (!s.finished) return "wait";
        if (s.guardBad || s.novelty) return "keep";
        return s.main.lo > 0 ? "ship" : "keep";
    }

    // ---------- The kinds of card ----------

    const flat = (cmp, margin = 0.004) => cmp.lo < -margin && cmp.hi > margin;

    // Each kind sets up a simulation and says what its numbers must show. Every card must also
    // be clean in every way the kind doesn't bend (see clean below).
    const KINDS = {
        ship_clear: {
            answer: "ship",
            setup: (t) => ({ planned: 14, trueLift: t.between(0.08, 0.14) }),
            ok: (s) => s.main.lo > 0.01,
        },
        ship_small: {
            answer: "ship",
            setup: (t) => ({ planned: 21, perDay: t.int(2600, 3600), trueLift: t.between(0.035, 0.05) }),
            ok: (s) => s.main.lo > 0.002 && s.main.lift < 0.07,
        },
        keep_loss: {
            answer: "keep",
            setup: (t) => ({ planned: 14, trueLift: -t.between(0.07, 0.13) }),
            ok: (s) => s.main.hi < -0.01,
        },
        keep_flat: {
            answer: "keep",
            setup: (t) => ({ planned: 14, perDay: t.int(2200, 3200), trueLift: 0 }),
            ok: (s) => flat(s.main, 0.01) && s.main.lift > 0.012,
        },
        wait_peek: {
            answer: "wait",
            setup: (t) => ({ planned: 14, day: t.int(2, 4), trueLift: 0 }),
            ok: (s, card) => s.main.lo > 0.01 && flat(finalOf(card)),
        },
        wait_early: {
            answer: "wait",
            setup: (t) => ({ planned: 14, day: t.int(3, 5), trueLift: t.between(0.09, 0.13) }),
            ok: (s, card) => flat(s.main, 0.01) && finalOf(card).lo > 0.01,
        },
        broken_srm: {
            answer: "broken",
            setup: (t) => ({ planned: 14, trueLift: 0, dropB: t.between(0.03, 0.06) }),
            ok: (s) => s.splitOff >= 1.2 && s.srm < 0.001 && s.main.lo > 0,
        },
        broken_outage: {
            answer: "broken",
            setup: (t) => {
                const day = t.int(4, 9);
                return { planned: 14, trueLift: t.between(-0.02, 0.06), zeroB: [day, day + 1] };
            },
            ok: (s) => s.main.hi < 0,
        },
        broken_ramp: {
            answer: "broken",
            setup: (t) => {
                const rushFirst = t.chance(0.5);
                const rush = t.between(1.25, 1.45);
                return {
                    planned: 14,
                    trueLift: 0,
                    ramp: true,
                    rushFirst,
                    shareB: (i) => (i < 7 ? 0.1 : 0.5),
                    rateMult: (i) => ((i < 7) === rushFirst ? rush : 1),
                };
            },
            ok: (s) => s.weeks.every((w) => flat(w, 0.002)) && (s.main.lo > 0.02 || s.main.hi < -0.02),
        },
        keep_guardrail: {
            answer: "keep",
            setup: (t) => ({ planned: 14, trueLift: t.between(0.08, 0.13), badGuard: true }),
            ok: (s) => s.main.lo > 0.01 && s.guardBad,
        },
        keep_novelty: {
            answer: "keep",
            setup: (t) => {
                const bump = t.between(0.45, 0.6);
                const half = t.between(1.4, 2.2);
                return { planned: 14, trueLift: 0, lift: (i) => bump * Math.pow(0.5, i / half) };
            },
            ok: (s) => s.novelty && s.main.lo > 0,
        },
        keep_cherry: {
            answer: "keep",
            setup: (t) => ({ planned: 14, trueLift: 0, cherry: true }),
            ok: (s) => flat(s.main, 0.008) && s.extrasWin === 1,
        },
    };

    // Final result if the test had run its whole planned length (for "Keep it running" reveals)
    function finalOf(card) {
        const tot = total(card.days);
        return compare(tot.a, tot.b);
    }

    // Nothing the kind didn't ask for may show up, not even close
    function clean(kind, s, card) {
        if (kind !== "broken_srm" && s.splitOff >= 0.5) return false;
        if (kind !== "broken_outage" && s.zeroDays) return false;
        if (kind !== "broken_outage" && kind !== "broken_ramp" && s.dip) return false;
        if (kind !== "keep_novelty" && card.day >= 10 && s.fade > 0.1) return false;
        if (kind !== "keep_guardrail" && (s.guardBad || s.guardNear)) return false;
        if (kind === "keep_guardrail" && (s.guardNear || card.guardrails.filter((g) => g.bad).length !== 1)) return false;
        if (kind !== "keep_cherry" && s.extrasWin > 0) return false;
        if (s.extrasNear > 0) return false;
        if (kind !== "broken_ramp" && s.weeks.length && s.weeks.some((w) => (w.lo > 0) !== (s.main.lo > 0) && Math.abs(w.lift - s.main.lift) > 0.12)) return false;
        return true;
    }

    // ---------- What the people say, and what was really going on ----------

    function quoteFor(kind, t, card, s) {
        const lift = `${Math.abs(s.main.lift * 100).toFixed(1)}%`; // "up 9.1%", "down 6.2%"
        const say = (who, text) => ({ who: PEOPLE[who].name, role: PEOPLE[who].role, text });
        switch (kind) {
            case "ship_clear":
                return t.pick([
                    say("mara", `B is up ${lift} and the test is done. What are we waiting for?`),
                    say("theo", `I still like A better, honestly. Can we run it another month to be sure?`),
                    say("dash", `Wait, is ${lift} a lot? It sounds like a lot.`),
                ]);
            case "ship_small":
                return t.pick([
                    say("juniper", `Only ${lift}? That's barely anything. Not worth the change.`),
                    say("theo", `${lift} feels too small to be real. Probably just noise.`),
                ]);
            case "keep_loss":
                return t.pick([
                    say("wren", `Customers keep telling me they love B. The numbers must be wrong.`),
                    say("juniper", `B looks so much nicer. Can't we ship it anyway?`),
                ]);
            case "keep_flat":
                return t.pick([
                    say("wren", `B is up ${lift}! That's something, right?`),
                    say("dash", `B's number is higher, so B wins. Right?`),
                ]);
            case "wait_peek":
                return t.pick([
                    say("juniper", `Up ${lift} already, and the tool says B is better! Ship it before the weekend.`),
                    say("mara", `It's already “95% confident.” Why make people wait?`),
                ]);
            case "wait_early":
                return t.pick([
                    say("theo", `Nothing's happening. Let's call it and keep A.`),
                    say("mara", `It's been ${card.day} days and it's a coin flip. Pull the plug?`),
                ]);
            case "broken_srm":
                return t.pick([
                    say("juniper", `B is up ${lift}! Best test we've ever run.`),
                    say("dash", `The tool says B is better. Easy one!`),
                ]);
            case "broken_outage":
                return t.pick([
                    say("theo", `B lost. Let's keep A and move on.`),
                    say("wren", `Huh, B is down ${lift}. I really thought it would win.`),
                ]);
            case "broken_ramp":
                return s.main.lo > 0
                    ? say("mara", `We eased B in slowly to be safe, and it still won by ${lift}!`)
                    : say("theo", `We eased B in slowly, and it's still down ${lift}. Keep A.`);
            case "keep_guardrail": {
                const g = card.guardrails.find((x) => x.bad);
                return say("juniper", `${card.unit[0].toUpperCase() + card.unit.slice(1)} are up ${lift}! Who cares about ${g.name.toLowerCase()}?`);
            }
            case "keep_novelty":
                return t.pick([
                    say("wren", `Look at that first week! People love it.`),
                    say("juniper", `Up ${lift} over the whole test. That's a win.`),
                ]);
            case "keep_cherry": {
                const r = card.extras.rows.find((x) => x.lo > 0);
                return say("rafi", `${r.name} went up ${Math.abs(r.lift * 100).toFixed(1)}%! B is a hit.`);
            }
        }
        return say("dash", "Is it lunch yet?");
    }

    function explainFor(kind, card, s) {
        const fin = finalOf(card);
        const tot = total(card.days.slice(0, card.day));
        switch (kind) {
            case "ship_clear":
                return `The test ran its full ${card.planned} days, the split was even and every day has data. B's whole range is above zero (${signed(s.main.lo)} to ${signed(s.main.hi)})${card.guardrails.length ? " and the guardrails held" : ""}. That's a clean win.`;
            case "ship_small":
                return `Small but real. Even the low end of the range is above zero (${signed(s.main.lo)}), and over a year a few percent more ${card.unit} adds up. A win doesn't have to be big to be worth shipping.`;
            case "keep_loss":
                return `B's whole range is below zero (${signed(s.main.lo)} to ${signed(s.main.hi)}). People may like how it looks, but fewer of them did the thing that matters.`;
            case "keep_flat":
                return `B's number is higher, but the range runs from ${signed(s.main.lo)} to ${signed(s.main.hi)}, so the real effect could easily be zero or worse. When a finished test can't tell them apart, keep what you have.`;
            case "wait_peek":
                return `It was day ${card.day} of ${card.planned}. Early results swing wildly, and checking before the end makes a fluke look real. If you'd waited, B finished at ${signed(fin.lift)} (${signed(fin.lo)} to ${signed(fin.hi)}): no real difference.`;
            case "wait_early":
                return `It was only day ${card.day} of ${card.planned}, too early to know anything. Stopping would have thrown away a real win: B finished day ${card.planned} at ${signed(fin.lift)} (${signed(fin.lo)} to ${signed(fin.hi)}).`;
            case "broken_srm":
                return `The split was set to 50/50, but A got ${fmt(tot.a.n)} visitors and B got ${fmt(tot.b.n)}. The odds of a gap that big by chance are ${odds(s.srm)}. Something was losing B's visitors (often a redirect or a page that breaks in some browsers), and the ones who vanish are usually the ones who'd have left anyway. That's why B looks so good. Fix it and start over.`;
            case "broken_outage": {
                const days = card.zeroB.map((d) => d + 1).join(" and ");
                return `B recorded zero ${card.unit} on days ${days}. Nobody stops buying for two days: B's tracking broke. Those empty days drag B's total down, so this result can't be trusted either way.`;
            }
            case "broken_ramp":
                return `B got 10% of visitors in week 1 and 50% in week 2, and week ${card.rushFirst ? 1 : 2} was much busier. Week by week, A and B were the same (${signed(s.weeks[0].lift)} and ${signed(s.weeks[1].lift)}). Adding the weeks together mixes two different crowds, which makes up a difference that isn't there. Compare week by week, or run it again with one steady split.`;
            case "keep_guardrail": {
                const g = card.guardrails.find((x) => x.bad);
                return `The main number went up, but ${g.name.toLowerCase()} clearly got worse (${signed(g.lift)}). Guardrails are there so a win in one place can't quietly cost you somewhere else. Keep A, and find a way to get the win without the damage.`;
            }
            case "keep_novelty":
                return `Look at the chart. B was ${signed(s.first.lift)} in its first three days, but over the last week it was ${signed(s.last.lift)} (${signed(s.last.lo)} to ${signed(s.last.hi)}): about even. New things get clicks because they're new, and that wears off. The lasting effect is about zero, so keep A.`;
            case "keep_cherry":
                return `The main metric was flat (${signed(s.main.lo)} to ${signed(s.main.hi)}). The tool tracked ${card.extras.rows.length} other numbers, and with that many, one usually “wins” by luck. Decide on the main metric you picked before the test started.`;
        }
        return "";
    }

    function truthFor(card) {
        if (card.kind === "keep_novelty") return "B's real lasting effect: none. The early bump was people trying something new.";
        if (card.trueLift === 0) return "B's real effect: none. A and B were exactly as good as each other.";
        return `B's real effect: ${signed(card.trueLift)}.`;
    }

    // ---------- Making a card ----------

    function makeCard(seed, kind, test) {
        const t = seeded(seed);
        const spec = KINDS[kind];
        for (let attempt = 0; attempt < 600; attempt++) {
            const o = spec.setup(t);
            const base = t.between(test.base[0], test.base[1]);
            const planned = o.planned;
            const card = {
                kind,
                answer: spec.answer,
                title: test.title,
                change: test.change,
                metric: test.metric,
                unit: test.unit,
                planned,
                day: o.day || planned,
                shareB: o.ramp ? null : 0.5,
                ramp: !!o.ramp,
                rushFirst: o.rushFirst,
                trueLift: o.trueLift,
                zeroB: o.zeroB || null,
                startDay: t.int(0, 6),
                weeks: [],
                guardrails: [],
                extras: null,
            };
            const trueLift = o.trueLift;
            card.days = simulate(t, {
                planned,
                startDay: card.startDay,
                perDay: o.perDay || t.int(1600, 2800),
                base,
                shareB: o.shareB || (() => 0.5),
                rateMult: o.rateMult || (() => 1),
                lift: o.lift || (() => trueLift),
                dropB: o.dropB || 0,
                zeroB: o.zeroB || null,
            });
            const shown = card.days.slice(0, card.day);

            // Week by week, on some finished cards (always when the split changed)
            if (o.ramp || (card.day >= 14 && t.chance(0.35))) {
                for (let w = 0; w * 7 < shown.length; w++) {
                    const wk = total(shown, w * 7, w * 7 + 7);
                    card.weeks.push({ label: `Week ${w + 1}`, a: wk.a, b: wk.b, shareB: wk.b.n / (wk.a.n + wk.b.n) });
                }
            }

            // Guardrails, on most cards
            if (o.badGuard || t.chance(0.6)) {
                const keys = t.shuffle(test.guards);
                const badAt = o.badGuard ? t.int(0, keys.length - 1) : -1;
                card.guardrails = keys.map((key, i) => {
                    const worseSign = GUARDS[key].worse === "up" ? 1 : -1;
                    return guardrail(t, key, i === badAt ? worseSign * t.between(0.08, 0.14) : 0);
                });
            }

            // Other metrics, on some cards (always on the cherry-picking one)
            if (o.cherry || t.chance(0.3)) {
                const names = t.shuffle(EXTRA_METRICS).slice(0, o.cherry ? 12 : t.int(4, 6));
                const visitors = total(shown).a.n + total(shown).b.n;
                const winAt = o.cherry ? t.int(0, names.length - 1) : -1;
                card.extras = {
                    rows: names.map((name, i) => {
                        let z = i === winAt ? t.between(2.15, 2.7) : t.normal() * 0.8;
                        if (i !== winAt) z = Math.max(-1.6, Math.min(1.6, z));
                        return extraMetric(t, name, visitors, z);
                    }),
                };
            }

            const s = signals(card);
            if (rulesAnswer(s) !== spec.answer) continue;
            if (!spec.ok(s, card)) continue;
            if (!clean(kind, s, card)) continue;

            card.quote = quoteFor(kind, t, card, s);
            card.explain = explainFor(kind, card, s);
            card.truth = truthFor(card);
            card.final = card.day < planned ? finalOf(card) : null;
            card.attempts = attempt + 1;
            return card;
        }
        return null;
    }

    // ---------- A day's five ----------

    // Easiest first. A day never repeats a kind, always has something to ship and never has more
    // than two cards with the same answer.
    const SLOTS = [
        ["ship_clear", "keep_loss", "keep_flat"],
        ["wait_peek", "wait_early", "ship_small", "keep_flat"],
        ["broken_srm", "keep_guardrail", "broken_outage", "wait_early"],
        ["keep_cherry", "keep_novelty", "keep_guardrail", "broken_outage", "ship_small"],
        ["broken_ramp", "keep_novelty", "keep_cherry", "broken_srm", "wait_peek", "ship_small"],
    ];

    function planRound(t) {
        for (let attempt = 0; attempt < 200; attempt++) {
            const kinds = SLOTS.map((slot) => t.pick(slot));
            if (new Set(kinds).size !== kinds.length) continue;
            const answers = kinds.map((k) => KINDS[k].answer);
            if (!answers.includes("ship")) continue;
            const counts = {};
            answers.forEach((a) => (counts[a] = (counts[a] || 0) + 1));
            if (Object.values(counts).some((c) => c > 2)) continue;
            return kinds;
        }
        return ["ship_clear", "wait_peek", "broken_srm", "keep_cherry", "broken_ramp"];
    }

    function makeRound(name) {
        const t = seeded(hash(`ship-it:${name}`));
        const kinds = planRound(t);
        const tests = t.shuffle(TESTS).slice(0, kinds.length);
        return kinds.map((kind, i) => {
            let card = null;
            for (let k = 0; !card && k < 6; k++) card = makeCard(hash(`ship-it:${name}:${i}:${k}`), kind, tests[i]);
            if (!card) {
                card = makeCard(hash(`ship-it:${name}:${i}:fallback`), "ship_clear", tests[i]);
                card.fallback = kind;
            }
            card.id = `${name}:${i}`;
            return card;
        });
    }

    const makeDay = (n) => makeRound(`day-${n}`);
    const makePractice = (n) => makeRound(`practice-${n}`);

    // Short notes for the "Traps you've met" list
    const TRAPS = {
        ship_clear: { name: "A clean win", note: "Finished, even split, whole range above zero, guardrails fine." },
        ship_small: { name: "A small win", note: "Small isn't the same as fake. If the whole range is above zero, it's real." },
        keep_loss: { name: "A clear loss", note: "Liking the look of B doesn't matter if fewer people do the thing." },
        keep_flat: { name: "Too close to call", note: "A higher number with a range that crosses zero is a tie. Ties keep A." },
        wait_peek: { name: "Peeking", note: "Early results swing wildly. Check before the end and flukes look real." },
        wait_early: { name: "Giving up early", note: "A flat start says nothing. Real wins can take the full test to show." },
        broken_srm: { name: "A lopsided split", note: "A 50/50 split that lands more than 1% off means visitors are going missing." },
        broken_outage: { name: "Missing days", note: "Zero for a whole day means the tracking broke, not the customers." },
        broken_ramp: { name: "A changing split", note: "Changing the split partway mixes different weeks and invents differences (Simpson's paradox)." },
        keep_guardrail: { name: "A broken guardrail", note: "A win that clearly costs something important isn't a win." },
        keep_novelty: { name: "The novelty bump", note: "New things get clicks for being new. Watch whether the lift lasts." },
        keep_cherry: { name: "Cherry-picking", note: "Track enough numbers and one will “win” by luck. The main metric decides." },
    };

    const api = {
        ANSWERS, ANSWER_NAMES, KINDS, TRAPS, TESTS, SLOTS,
        hash, seeded, phi, compare, verdict, srmP, total, signals, rulesAnswer, clean, finalOf,
        makeCard, makeDay, makePractice,
        format: { fmt, signed, rate, odds },
    };
    root.ShipItEngine = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);

/*
 * The /now page (now.html). The hand-written parts are plain HTML; this fills in the rest:
 *  - "(X days ago)" after the Updated date, worked out from its <time datetime>
 *  - Reading, from resources/js/now-books.js (baked from a Goodreads export by tools/books/make-anne-data.js)
 *  - Recently shipped, from resources/data/shipped.json (written on every deploy by tools/now/shipped.py)
 *  - Today's Query of the Day, picked the same way resources/js/query.js picks it
 */
(() => {
    const TZ = "America/New_York";   // the site's days start at midnight Eastern, like Query of the Day
    const $ = (sel) => document.querySelector(sel);

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const utc = (iso) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
    const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / 864e5);
    const dateText = (iso, opts) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", opts);
    const shortDate = (iso) => dateText(iso, { month: "short", day: "numeric" });
    const longDate = (iso) => dateText(iso, { month: "long", day: "numeric" });

    // ---------- Updated X days ago ----------

    const updated = $(".now-updated time");
    const ago = daysBetween(updated.dateTime, todayIso());
    $(".now-ago").textContent = ago <= 0 ? " (today)" : ago === 1 ? " (yesterday)" : ` (${ago} days ago)`;

    // ---------- Reading ----------

    const books = window.ANNE_NOW_BOOKS;
    if (books) {
        const bookItem = (book) => {
            const li = el("li");
            li.append(el("cite", "", book.title));
            const by = [book.author];
            if (book.series) by.push(`${book.series} #${book.number}`);
            if (book.date) by.push(`finished ${shortDate(book.date)}`);
            li.append(el("span", "now-by", by.join(" · ")));
            return li;
        };
        $(".now-reading").append(...books.reading.map(bookItem));
        $(".now-finished").append(...books.finished.map(bookItem));
        $(".now-reading-label").hidden = $(".now-reading").hidden = !books.reading.length;
        $(".now-books-asof").textContent = longDate(books.asOf);
        $(".now-books").hidden = false;
        $(".now-books-missing").hidden = true;
    }

    // ---------- Recently shipped ----------

    const COMMIT_URL = "https://github.com/brewedbyanne/website/commit/";
    fetch("resources/data/shipped.json", { cache: "no-cache" })
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((data) => {
            const items = data.commits.map((c) => {
                const li = el("li");
                const when = el("time", "", shortDate(c.date));
                when.dateTime = c.date;
                const link = el("a");
                link.href = COMMIT_URL + c.hash;
                link.target = "_blank";
                link.rel = "noopener";
                // The Terminal theme shows the hash, like `git log --oneline`
                link.append(el("span", "now-hash", c.hash + " "), c.subject.charAt(0).toUpperCase() + c.subject.slice(1));
                li.append(when, link);
                return li;
            });
            if (!items.length) return;
            $(".now-shipped").append(...items);
            $("#shipped").hidden = false;
        })
        .catch(() => { /* no list yet (say, a local preview): the section stays hidden */ });

    // ---------- Today's puzzle ----------

    const puzzles = window.QOTD_PUZZLES;
    if (puzzles) {
        // Keep these in step with resources/js/query.js
        const EPOCH = "2026-12-02";
        const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
        const DAY_NAMES = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" };
        const CUPS = { mon: 1, tue: 2, wed: 3, thu: 3, fri: 4, sat: 5, sun: 4 };

        const byDay = {};
        puzzles.forEach((p) => (byDay[p.day] = byDay[p.day] || []).push(p));
        const today = todayIso();
        const n = Math.max(1, daysBetween(EPOCH, today) + 1);
        const day = DAYS[new Date(utc(today)).getUTCDay()];
        const pool = byDay[day];
        const puzzle = pool[Math.floor((n - 1) / 7) % pool.length];

        $(".now-puzzle-title").textContent = puzzle.title;
        const meta = $(".now-puzzle-meta");
        meta.textContent = `Query of the Day #${n}, ${DAY_NAMES[day]}'s ${day === "sun" ? "mystery" : "puzzle"} `;
        const cups = el("span", "now-cups", "☕".repeat(CUPS[day]));
        cups.setAttribute("role", "img");
        cups.setAttribute("aria-label", `difficulty ${CUPS[day]} out of 5`);
        meta.append(cups);
        $("#puzzle").hidden = false;
    }
})();

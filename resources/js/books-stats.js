/*
 * Reading stats from a Goodreads library export (My Books > Import and export > Export Library).
 *
 * Shared by the books page (in the browser, as window.BookStats) and by
 * tools/books/make-anne-data.js (in Node), so Anne's baked-in numbers and a
 * visitor's numbers are always worked out the same way.
 */
(function (root, factory) {
    if (typeof module === "object" && module.exports) {
        module.exports = factory();
    } else {
        root.BookStats = factory();
    }
}(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    // The export columns we can't do without
    const REQUIRED_COLUMNS = ["Book Id", "Title", "Number of Pages", "Date Read", "Exclusive Shelf"];

    // Splits CSV text into rows of fields. Handles quoted fields holding commas,
    // line breaks and "" (an escaped quote), plus Windows line endings.
    function parseCSV(text) {
        const rows = [];
        let row = [];
        let field = "";
        let inQuotes = false;
        text = text.replace(/^﻿/, "");

        for (let i = 0; i < text.length; i++) {
            const c = text[i];
            if (inQuotes) {
                if (c === '"' && text[i + 1] === '"') {
                    field += '"';
                    i++;
                } else if (c === '"') {
                    inQuotes = false;
                } else {
                    field += c;
                }
            } else if (c === '"') {
                inQuotes = true;
            } else if (c === ",") {
                row.push(field);
                field = "";
            } else if (c === "\n" || c === "\r") {
                if (c === "\r" && text[i + 1] === "\n") i++;
                row.push(field);
                rows.push(row);
                row = [];
                field = "";
            } else {
                field += c;
            }
        }
        if (field !== "" || row.length) {
            row.push(field);
            rows.push(row);
        }
        return rows;
    }

    // "2026/11/29" (or 2026-11-29) -> { year: 2026, iso: "2026-11-29" }
    function parseDate(value) {
        const m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec(value || "");
        if (!m) return null;
        return { year: +m[1], iso: `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` };
    }

    // Turns the export's text into one plain object per book. Throws an Error with a
    // friendly message when the file isn't a Goodreads export.
    function readExport(text) {
        const rows = parseCSV(text).filter((r) => r.some((f) => f.trim() !== ""));
        const header = (rows.shift() || []).map((h) => h.trim());
        const col = {};
        header.forEach((h, i) => { col[h] = i; });

        const missing = REQUIRED_COLUMNS.filter((h) => !(h in col));
        if (missing.length) {
            throw new Error("That doesn't look like a Goodreads library export (it's missing the "
                + missing.map((m) => `"${m}"`).join(", ") + " column" + (missing.length > 1 ? "s" : "") + ").");
        }

        return rows.map((r) => {
            const get = (name) => (name in col ? (r[col[name]] || "").trim() : "");
            const binding = get("Binding");
            const pages = parseInt(get("Number of Pages"), 10);
            const read = parseDate(get("Date Read"));
            const added = parseDate(get("Date Added"));
            return {
                id: get("Book Id"),
                title: get("Title"),
                author: get("Author").replace(/\s+/g, " "),
                binding,
                // Goodreads puts an audiobook's length (often hours) where the page count goes
                isAudio: /audio/i.test(binding),
                pages: pages > 0 ? pages : null,
                shelf: get("Exclusive Shelf"),
                yearRead: read ? read.year : null,
                dateRead: read ? read.iso : null,
                yearAdded: added ? added.year : null,
                readCount: parseInt(get("Read Count"), 10) || 0,
            };
        });
    }

    // The page count we trust for a book: a fix the reader typed in wins, then the
    // export's count, except for audiobooks, whose "pages" aren't pages.
    function pagesFor(book, fixes) {
        const fixed = fixes && +fixes[book.id];
        if (fixed > 0) return fixed;
        return book.isAudio ? null : book.pages;
    }

    // Adds up the read shelf by the year each book was finished, the way the
    // Goodreads Reading Challenge counts. Books without a date read can't be placed
    // in a year, so they're only counted (undated) for the notes under the charts.
    //
    // fixes: optional { bookId: pages } for books with a missing or wrong page count.
    // Each year: { books, pages, withPages (books that had a page count), missingPages }.
    function summarize(books, fixes) {
        const years = {};
        const undated = [];
        const needPages = [];

        books.filter((b) => b.shelf === "read").forEach((b) => {
            if (!b.yearRead) {
                undated.push(b);
                return;
            }
            const y = years[b.yearRead] || (years[b.yearRead] = { books: 0, pages: 0, withPages: 0 });
            y.books++;
            const pages = pagesFor(b, fixes);
            if (pages) {
                y.pages += pages;
                y.withPages++;
            } else {
                y.missingPages = (y.missingPages || 0) + 1;
            }
            // Fixed books stay on the list so their numbers can still be changed
            if (b.isAudio || !b.pages) needPages.push(b);
        });

        return { years, undated, needPages };
    }

    // Average pages per book, over only the books that have a page count
    function averagePages(year) {
        return year && year.withPages ? year.pages / year.withPages : null;
    }

    // Where the year would end up at the same pace: total so far, stretched from
    // `asOf` (a Date) to December 31.
    function projectYear(total, asOf) {
        const start = new Date(asOf.getFullYear(), 0, 1);
        const end = new Date(asOf.getFullYear() + 1, 0, 1);
        const dayMs = 86400000;
        const daysSoFar = Math.max(1, Math.round((asOf - start) / dayMs) + 1);
        const daysInYear = Math.round((end - start) / dayMs);
        return total * daysInYear / daysSoFar;
    }

    return { parseCSV, readExport, summarize, averagePages, projectYear, pagesFor };
}));

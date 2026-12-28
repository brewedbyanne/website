#!/usr/bin/env node
/*
 * Bakes Anne's yearly reading totals into resources/js/books-anne-data.js for the
 * books page. Only totals per year go in there: no titles, ratings or reviews.
 *
 * It also writes resources/js/now-books.js for the /now page: the books on the
 * currently-reading shelf and the last few finished. Titles only, still no ratings or reviews.
 *
 * To update after a new Goodreads export (My Books > Import and export > Export Library):
 *   node tools/books/make-anne-data.js ~/Downloads/goodreads_library_export.csv
 *
 * page-fixes.json (optional, next to this script) fills in page counts the export gets
 * wrong, like audiobooks, as { "<Book Id>": { "title": "...", "pages": 123 } }. The title
 * is only there so a person can read the file.
 */
const fs = require("fs");
const path = require("path");
const BookStats = require("../../resources/js/books-stats.js");

const csvPath = process.argv[2];
if (!csvPath) {
    console.error("Usage: node tools/books/make-anne-data.js <goodreads_library_export.csv>");
    process.exit(1);
}

const fixesPath = path.join(__dirname, "page-fixes.json");
const fixes = {};
if (fs.existsSync(fixesPath)) {
    for (const [id, fix] of Object.entries(JSON.parse(fs.readFileSync(fixesPath, "utf8")))) {
        fixes[id] = fix.pages;
    }
}

const books = BookStats.readExport(fs.readFileSync(csvPath, "utf8"));

// date-fixes.json (optional, next to this script) fills in finish dates the export drops, as
// { "<Book Id>": { "title": "...", "dateRead": "2026-01-24" } }. A book read more than once can
// come out with a blank Date Read when one of its reading sessions has no finish date, even
// though the Reading Challenge counts the session that has one. Only fills blanks.
// When only the year is known, use just that ("2026"): the book counts toward the year but
// stays off the /now page's finished list, which shows the day.
const dateFixesPath = path.join(__dirname, "date-fixes.json");
if (fs.existsSync(dateFixesPath)) {
    const dateFixes = JSON.parse(fs.readFileSync(dateFixesPath, "utf8"));
    for (const book of books) {
        const fix = dateFixes[book.id];
        const m = fix && /^(\d{4})(-\d{2}-\d{2})?$/.exec(fix.dateRead || "");
        if (m && !book.dateRead) {
            if (m[2]) book.dateRead = fix.dateRead;
            book.yearRead = +m[1];
        }
    }
}

const { years } = BookStats.summarize(books, fixes);

// "As of" is the day the export was downloaded, so rerunning on an old export doesn't
// make the numbers look newer than they are.
const exported = fs.statSync(csvPath).mtime;
const asOf = [exported.getFullYear(), exported.getMonth() + 1, exported.getDate()]
    .map((n) => String(n).padStart(2, "0")).join("-");
const out = path.join(__dirname, "../../resources/js/books-anne-data.js");

// goals.json (optional, next to this script): Anne's Reading Challenge goals, as { "2026": 40 }
const goalsPath = path.join(__dirname, "goals.json");
const goals = fs.existsSync(goalsPath) ? JSON.parse(fs.readFileSync(goalsPath, "utf8")) : {};

fs.writeFileSync(out, `// Anne's reading totals by year, made by tools/books/make-anne-data.js. Don't edit by hand.
window.ANNE_BOOKS = ${JSON.stringify({ asOf, goals, years }, null, 4)};
`);

console.log(`Wrote ${path.relative(process.cwd(), out)} (as of ${asOf})`);
for (const [year, y] of Object.entries(years)) {
    console.log(`  ${year}: ${y.books} books, ${y.pages} pages`
        + (y.missingPages ? ` (${y.missingPages} without a page count)` : ""));
}

// ---------- The /now page: what's on the nightstand ----------

// "This Inevitable Ruin (Dungeon Crawler Carl #7)" -> title, series "Dungeon Crawler Carl", number "7"
function splitSeries(title) {
    const m = /^(.*?)\s*\(([^()]*?),?\s*#(\d+(?:\.\d+)?)\)$/.exec(title);
    return m ? { title: m[1], series: m[2], number: m[3] } : { title };
}
const shelfBook = (b) => ({ ...splitSeries(b.title), author: b.author });

const nowBooks = {
    asOf,
    reading: books.filter((b) => b.shelf === "currently-reading").map(shelfBook),
    finished: books.filter((b) => b.shelf === "read" && b.dateRead)
        .sort((a, b) => b.dateRead.localeCompare(a.dateRead))
        .slice(0, 3)
        .map((b) => ({ ...shelfBook(b), date: b.dateRead })),
};
const nowOut = path.join(__dirname, "../../resources/js/now-books.js");
fs.writeFileSync(nowOut, `// What Anne is reading, for the /now page. Made by tools/books/make-anne-data.js. Don't edit by hand.
window.ANNE_NOW_BOOKS = ${JSON.stringify(nowBooks, null, 4)};
`);
console.log(`Wrote ${path.relative(process.cwd(), nowOut)}: reading ${nowBooks.reading.map((b) => b.title).join(", ") || "nothing"}`);

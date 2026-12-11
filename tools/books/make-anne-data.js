#!/usr/bin/env node
/*
 * Bakes Anne's yearly reading totals into resources/js/books-anne-data.js for the
 * books page. Only totals per year go in: no titles, ratings or reviews.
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
const dateFixesPath = path.join(__dirname, "date-fixes.json");
if (fs.existsSync(dateFixesPath)) {
    const dateFixes = JSON.parse(fs.readFileSync(dateFixesPath, "utf8"));
    for (const book of books) {
        const fix = dateFixes[book.id];
        const m = fix && /^(\d{4})-\d{2}-\d{2}$/.exec(fix.dateRead || "");
        if (m && !book.dateRead) {
            book.dateRead = fix.dateRead;
            book.yearRead = +m[1];
        }
    }
}

const { years } = BookStats.summarize(books, fixes);

const today = new Date();
const asOf = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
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

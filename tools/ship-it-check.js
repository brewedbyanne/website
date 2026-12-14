#!/usr/bin/env node
/*
 * Checks Ship It?'s made-up tests: builds every day's five (and some practice rounds) and makes
 * sure each card has exactly one right call by the page's rules, shows what its kind is about
 * and nothing else, and reads properly.
 *
 *     node tools/ship-it-check.js [days] [practice rounds]
 */
const path = require("path");
const E = require(path.join(__dirname, "../resources/js/ship-it-engine.js"));

const DAYS = Number(process.argv[2]) || 400;
const PRACTICE = Number(process.argv[3]) || 200;

const problems = [];
const kindCount = {};
const answerCount = {};
let worstAttempts = 0;
let slowest = 0;
let cards = 0;

function checkCard(card, where) {
    if (!card) return problems.push(`${where}: no card`);
    if (card.fallback) problems.push(`${where}: couldn't make a ${card.fallback} card`);
    cards++;
    kindCount[card.kind] = (kindCount[card.kind] || 0) + 1;
    answerCount[card.answer] = (answerCount[card.answer] || 0) + 1;
    worstAttempts = Math.max(worstAttempts, card.attempts);
    const s = E.signals(card);
    const rules = E.rulesAnswer(s);
    if (rules !== card.answer) problems.push(`${where} ${card.kind}: rules say ${rules}, card says ${card.answer}`);
    if (!E.KINDS[card.kind].ok(s, card)) problems.push(`${where} ${card.kind}: doesn't show its kind`);
    if (!E.clean(card.kind, s, card)) problems.push(`${where} ${card.kind}: shows something extra`);
    const text = [card.title, card.change, card.metric, card.quote.text, card.explain, card.truth].join(" | ");
    if (/undefined|NaN|Infinity|\$\{|null/.test(text)) problems.push(`${where} ${card.kind}: bad text: ${text}`);
    if (card.day > card.planned || card.day < 1) problems.push(`${where}: day ${card.day} of ${card.planned}`);
    card.days.forEach((d, i) => {
        if (d.a.c > d.a.n || d.b.c > d.b.n || d.a.n <= 0 || d.b.n <= 0) problems.push(`${where}: impossible day ${i + 1}`);
    });
}

function checkRound(round, where) {
    const t0 = Date.now();
    if (round.length !== 5) problems.push(`${where}: ${round.length} cards`);
    round.forEach((card, i) => checkCard(card, `${where} #${i + 1}`));
    const kinds = round.map((c) => c && c.kind);
    if (new Set(kinds).size !== kinds.length) problems.push(`${where}: a kind repeats (${kinds.join(", ")})`);
    const answers = round.map((c) => c && c.answer);
    if (!answers.includes("ship")) problems.push(`${where}: nothing to ship`);
    const tally = {};
    answers.forEach((a) => (tally[a] = (tally[a] || 0) + 1));
    if (Object.values(tally).some((n) => n > 2)) problems.push(`${where}: answers ${answers.join(", ")}`);
    const titles = round.map((c) => c && c.title);
    if (new Set(titles).size !== titles.length) problems.push(`${where}: a test repeats`);
    return t0;
}

for (let n = 1; n <= DAYS; n++) {
    const t0 = Date.now();
    const round = E.makeDay(n);
    slowest = Math.max(slowest, Date.now() - t0);
    checkRound(round, `day ${n}`);
    // Same day, same cards
    const again = E.makeDay(n);
    if (JSON.stringify(again.map((c) => c.days)) !== JSON.stringify(round.map((c) => c.days))) problems.push(`day ${n}: not repeatable`);
}
for (let n = 1; n <= PRACTICE; n++) {
    const t0 = Date.now();
    const round = E.makePractice(n);
    slowest = Math.max(slowest, Date.now() - t0);
    checkRound(round, `practice ${n}`);
}

console.log(`${cards} cards in ${DAYS} days and ${PRACTICE} practice rounds`);
console.log("kinds:", Object.entries(kindCount).sort().map(([k, n]) => `${k} ${n}`).join(", "));
console.log("answers:", Object.entries(answerCount).sort().map(([k, n]) => `${k} ${n}`).join(", "));
console.log(`most tries for one card: ${worstAttempts}; slowest round: ${slowest} ms`);
if (problems.length) {
    console.log(`\n${problems.length} problems:`);
    problems.slice(0, 40).forEach((p) => console.log("  " + p));
    process.exit(1);
}
console.log("all cards OK");

#!/usr/bin/env node
/*
 * Checks Story Bot's stories (resources/js/story-bot-stories.js) and prints how hard each one
 * reads. Run it after adding or changing stories:
 *     node tools/story-bot-check.js
 * It exits with an error if any story's answer data doesn't fit together. Reading levels outside
 * a story's tier are warnings: the formula is rough on stories this short, so read them too.
 */
'use strict';

const path = require('path');

global.window = {};
require(path.join(__dirname, '../resources/js/story-bot-stories.js'));
require(path.join(__dirname, '../resources/js/story-bot-lines.js'));
const ART = require(path.join(__dirname, '../resources/js/story-bot-art.js'));
const STORIES = window.STORY_BOT_STORIES;
const LINES = window.STORY_BOT_LINES;

const KINDS = ['scene', 'liar', 'trap', 'glitch'];
// Flesch-Kincaid grade bands for each tier (loose: a 4-sentence story moves a lot with one word)
const BANDS = { 1: [-3, 2], 2: [1, 3.5], 3: [2.5, 5], 4: [3.5, 8] };

const errors = [];
const warnings = [];
const fail = (story, text) => errors.push(`${story.id || '?'}: ${text}`);
const warn = (story, text) => warnings.push(`${story.id || '?'}: ${text}`);

// The words of a sentence, the way story-bot.js splits them (keeps apostrophes inside words)
const words = text => (text.toLowerCase().match(/[a-z0-9']+/g) || []).map(w => w.replace(/^'+|'+$/g, ''));

function hasPhrase(sentence, phrase) {
    const s = words(sentence);
    const p = words(phrase);
    for (let i = 0; i + p.length <= s.length; i++) {
        if (p.every((w, j) => s[i + j] === w)) {
            return true;
        }
    }
    return false;
}

function syllables(word) {
    const w = word.toLowerCase().replace(/[^a-z]/g, '');
    if (!w) {
        return 0;
    }
    if (w.length <= 3) {
        return 1;
    }
    const trimmed = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
    const groups = trimmed.match(/[aeiouy]{1,2}/g);
    return Math.max(1, groups ? groups.length : 1);
}

function readingLevel(texts) {
    // A Fix the Glitch card can hold two sentences
    const sentences = texts.flatMap(t => t.split(/(?<!\b(?:Mr|Mrs|Ms|Dr)\.)(?<=[.!?]["']?)\s+/));
    const all = sentences.flatMap(words);
    const syl = all.reduce((n, w) => n + syllables(w), 0);
    const perSentence = all.length / sentences.length;
    const perWord = syl / all.length;
    return {
        sentences: sentences.length,
        words: all.length,
        perSentence,
        grade: 0.39 * perSentence + 11.8 * perWord - 15.59,
        long: [...new Set(all.filter(w => syllables(w) >= 3))],
    };
}

function checkSentences(story, sentences, what) {
    if (!Array.isArray(sentences) || !sentences.length) {
        fail(story, `${what} has no sentences`);
        return false;
    }
    sentences.forEach((s, i) => {
        if (typeof s !== 'string' || !/[.!?]["']?$/.test(s.trim())) {
            fail(story, `${what} sentence ${i} should end with . ! or ?`);
        }
    });
    return true;
}

// The user's rule: no Oxford commas ("red, white and blue"). This flags "x, y, and z".
const OXFORD = /\b[\w']+(?: [\w']+){0,3}, [\w']+(?: [\w']+){0,3}, (?:and|or) /;

function checkProof(story, sentences, proof, keys, what) {
    const list = Array.isArray(proof) ? proof : [proof];
    if (!list.length || list.some(i => !Number.isInteger(i) || i < 0 || i >= sentences.length)) {
        fail(story, `${what}: proof ${JSON.stringify(proof)} isn't a sentence`);
        return;
    }
    if (!Array.isArray(keys) || !keys.length) {
        fail(story, `${what}: no key words`);
        return;
    }
    keys.forEach(key => {
        if (!hasPhrase(sentences[list[0]], key)) {
            fail(story, `${what}: key "${key}" isn't in sentence ${list[0]}: "${sentences[list[0]]}"`);
        }
    });
}

function checkScene(story) {
    const room = ART.ROOMS[story.room];
    if (!room) {
        fail(story, `no room "${story.room}"`);
        return;
    }
    if (!checkSentences(story, story.story, 'story')) {
        return;
    }
    const spotIds = new Set(room.spots.map(s => s.id));
    const used = new Set();
    (story.goals || []).forEach((goal, i) => {
        const info = ART.propInfo(goal.prop);
        if (!info) {
            fail(story, `goal ${i}: no prop "${goal.prop}"`);
        }
        if (!story.tray.includes(goal.prop)) {
            fail(story, `goal ${i}: "${goal.prop}" isn't in the tray`);
        }
        if (!goal.spots || !goal.spots.length) {
            fail(story, `goal ${i}: no spots`);
        }
        (goal.spots || []).forEach(spot => {
            if (!spotIds.has(spot)) {
                fail(story, `goal ${i}: no spot "${spot}" in the ${story.room}`);
            }
            if (used.has(spot) && goal.spots.length === 1) {
                fail(story, `goal ${i}: spot "${spot}" is used twice`);
            }
            used.add(spot);
        });
        checkProof(story, story.story, goal.proof, goal.keys, `goal ${i}`);
    });
    if (!story.goals || !story.goals.length) {
        fail(story, 'no goals');
    }
    const extras = story.tray.filter(p => !story.goals.some(g => g.prop === p));
    if (!extras.length) {
        fail(story, 'the tray has no decoys');
    }
    story.tray.forEach(p => {
        if (!ART.propInfo(p)) {
            fail(story, `tray: no prop "${p}"`);
        }
    });
    if (new Set(story.tray).size !== story.tray.length) {
        fail(story, 'the tray has the same prop twice');
    }
    if (room.spots.length < story.goals.length + 1) {
        fail(story, 'the room needs more spots than goals');
    }
}

function checkLiar(story) {
    if (!checkSentences(story, story.story, 'story')) {
        return;
    }
    if (!Array.isArray(story.suspects) || story.suspects.length !== 3) {
        fail(story, 'needs three suspects');
        return;
    }
    if (!Number.isInteger(story.liar) || !story.suspects[story.liar]) {
        fail(story, 'liar isn\'t one of the suspects');
    }
    story.suspects.forEach((s, i) => {
        if (!ART.SUSPECTS[s.who]) {
            fail(story, `suspect ${i}: nobody called "${s.who}"`);
        }
        if (typeof s.says !== 'string' || !s.says.trim()) {
            fail(story, `suspect ${i} says nothing`);
        }
        if (i !== story.liar && (!Number.isInteger(s.backs) || !story.story[s.backs])) {
            fail(story, `suspect ${i} tells the truth but has no "backs" sentence`);
        }
    });
    checkProof(story, story.story, story.proof, story.keys, 'proof');
    if (typeof story.why !== 'string') {
        fail(story, 'no "why"');
    }
    // The fib can't stand out by its shape, or he guesses without reading (he did: every fib
    // started with "I didn't" or "I wasn't" and ended with "!"). So only a fibber saying "not"
    // is an error, and so is a fibber whose line ends differently from everyone else's.
    const says = story.suspects.map(s => String(s.says || '').trim());
    const lie = says[story.liar];
    const truths = says.filter((_, i) => i !== story.liar);
    if (lie && NEGATIVE.test(lie) && !truths.some(t => NEGATIVE.test(t))) {
        fail(story, 'only the fibber says "not": make a truth-teller say it too, or make the fib a claim the story contradicts');
    }
    if (lie && !truths.some(t => t.slice(-1) === lie.slice(-1))) {
        fail(story, `the fib is the only line ending with "${lie.slice(-1)}"`);
    }
}

const NEGATIVE = /\b(?:not|never|no|nobody|nothing)\b|n't\b/i;

const SMALL_WORDS = new Set(['the', 'and', 'you', 'your', 'are', 'for', 'but', 'when', 'then', 'that', 'this', 'with', 'from', 'into', 'they', 'them', 'his', 'her', 'its', 'not', 'who', 'what', 'all', 'can', 'one', 'out']);

function checkTrap(story) {
    if (!Array.isArray(story.rooms) || !story.rooms.length) {
        fail(story, 'no rooms');
        return;
    }
    story.rooms.forEach((room, r) => {
        const what = `room ${r}`;
        if (!ART.TRAPS[room.art]) {
            fail(story, `${what}: no art "${room.art}"`);
        }
        if (!checkSentences(story, room.story, what)) {
            return;
        }
        const right = (room.choices || []).filter(c => c.ok);
        if (!room.choices || room.choices.length !== 3 || right.length !== 1) {
            fail(story, `${what}: needs three choices with exactly one right`);
        }
        (room.choices || []).filter(c => !c.ok).forEach(c => {
            if (!c.fx || !c.oops) {
                fail(story, `${what}: wrong choice "${c.text}" needs fx and oops`);
            }
        });
        // At least one wrong choice should borrow the story's words, so matching words without
        // reading doesn't work
        // (compared by their first five letters, so "whistle" matches "whistling")
        const stem = w => w.slice(0, 5);
        const content = w => w.length >= 3 && !SMALL_WORDS.has(w);
        const storyWords = new Set(room.story.flatMap(words).filter(content).map(stem));
        const borrows = (room.choices || []).filter(c => !c.ok).some(c => words(c.text).filter(content).some(w => storyWords.has(stem(w))));
        if (!borrows) {
            warn(story, `${what}: no wrong choice reuses a word from the story`);
        }
        checkProof(story, room.story, room.proof, room.keys, what);
        if (!room.ask || !room.win) {
            fail(story, `${what}: needs ask and win`);
        }
    });
}

function checkGlitch(story) {
    if (!checkSentences(story, story.cards, 'cards')) {
        return;
    }
    if (story.cards.length < 3) {
        fail(story, 'needs at least three cards');
    }
    if (!story.bug || story.cards.includes(story.bug)) {
        fail(story, 'the bug has to be a card of its own');
    }
    if (!Array.isArray(story.clues) || story.clues.length !== story.cards.length) {
        fail(story, 'needs clue words for every card');
    } else {
        story.clues.forEach((keys, i) => keys.forEach(key => {
            if (!hasPhrase(story.cards[i], key)) {
                fail(story, `clue "${key}" isn't in card ${i}`);
            }
        }));
    }
    if (!story.topic) {
        fail(story, 'no topic');
    }
}

// ---------- Go ----------

const ids = new Set();
STORIES.forEach(story => {
    if (ids.has(story.id)) {
        fail(story, 'the same id twice');
    }
    ids.add(story.id);
    if (!KINDS.includes(story.kind)) {
        fail(story, `no kind "${story.kind}"`);
    }
    if (![1, 2, 3, 4].includes(story.tier)) {
        fail(story, 'tier should be 1 to 4');
    }
    if (!story.title) {
        fail(story, 'no title');
    }
    ({ scene: checkScene, liar: checkLiar, trap: checkTrap, glitch: checkGlitch })[story.kind](story);
});

// Every room's spots: unique ids and inside the room
Object.entries(ART.ROOMS).forEach(([name, room]) => {
    const seen = new Set();
    room.spots.forEach(s => {
        if (seen.has(s.id)) {
            errors.push(`room ${name}: spot ${s.id} twice`);
        }
        seen.add(s.id);
        if (s.x < 0 || s.y < 0 || s.x + s.w > 800 || s.y + s.h > 500) {
            errors.push(`room ${name}: spot ${s.id} is outside the room`);
        }
    });
});

// Every bit of text, stories and spoken lines alike: no Oxford commas
(function walk(value, where) {
    if (typeof value === 'string') {
        if (OXFORD.test(value)) {
            warnings.push(`${where} may have an Oxford comma: "${value}"`);
        }
        return;
    }
    if (value && typeof value === 'object') {
        Object.entries(value).forEach(([k, v]) => walk(v, `${where}.${k}`));
    }
})(STORIES, 'stories');

// Lines that can be said must be strings
(function walk(value, where) {
    if (typeof value === 'string') {
        if (OXFORD.test(value)) {
            warnings.push(`${where} may have an Oxford comma: "${value}"`);
        }
        return;
    }
    if (value && typeof value === 'object') {
        Object.entries(value).forEach(([k, v]) => walk(v, `${where}.${k}`));
        return;
    }
    errors.push(`lines: ${where} isn't text`);
})(LINES, 'LINES');

// The reading-level table
console.log('Story                         Tier  Sent  Words  W/sent  Grade');
const text = story => story.kind === 'trap' ? story.rooms.flatMap(r => r.story)
    : story.kind === 'glitch' ? story.cards : story.story;
KINDS.forEach(kind => {
    STORIES.filter(s => s.kind === kind).forEach(story => {
        const level = readingLevel(text(story));
        const [lo, hi] = BANDS[story.tier];
        const flag = level.grade < lo ? '  (easy for its tier)' : level.grade > hi ? '  (hard for its tier)' : '';
        if (flag) {
            warn(story, `reads at grade ${level.grade.toFixed(1)}, outside tier ${story.tier}'s ${lo} to ${hi}`);
        }
        console.log(`${(story.id + ' ' + story.title).padEnd(30).slice(0, 30)} ${String(story.tier).padStart(4)}  ${String(level.sentences).padStart(4)}  ${String(level.words).padStart(5)}  ${level.perSentence.toFixed(1).padStart(6)}  ${level.grade.toFixed(1).padStart(5)}${flag}`);
    });
});
// Spot the Liar across the stories: where the fibber stands, and how often "not" gives a line away
const liars = STORIES.filter(s => s.kind === 'liar' && Array.isArray(s.suspects));
const spots = [0, 1, 2].map(i => liars.filter(s => s.liar === i).length);
if (Math.max(...spots) > Math.ceil(liars.length / 2)) {
    warnings.push(`the fibber stands in the same spot too often (first, middle, last: ${spots.join(', ')})`);
}
const negLies = liars.filter(s => NEGATIVE.test(s.suspects[s.liar].says)).length;
const negTruths = liars.reduce((n, s) => n + s.suspects.filter((t, i) => i !== s.liar && NEGATIVE.test(t.says)).length, 0);
console.log(`\nSpot the Liar: the fibber is first, middle, last in ${spots.join(', ')} stories; "not" is in ${negLies} of ${liars.length} fibs and ${negTruths} of ${liars.length * 2} true lines`);

const counts = KINDS.map(kind => `${kind} ${STORIES.filter(s => s.kind === kind).length}`).join(', ');
console.log(`\n${STORIES.length} stories (${counts})`);

warnings.forEach(w => console.log('warning: ' + w));
if (errors.length) {
    errors.forEach(e => console.log('ERROR: ' + e));
    process.exit(1);
}
console.log('All stories check out.');

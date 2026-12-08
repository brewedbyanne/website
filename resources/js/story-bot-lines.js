/*
 * Everything Story Bot says out loud (story-bot.js plays it). Each line is recorded in a natural
 * voice by tools/voices/make_voices.py, which reads this file, so after changing a line run
 *     tools/voices/.venv/bin/python tools/voices/make_voices.py all
 * A line that isn't recorded yet is read by the device's own voice instead.
 *
 * The stories themselves are never read aloud: he's the reader.
 */
window.STORY_BOT_LINES = {
    hello: 'Hi! I\'m Story Bot. I love stories, but I do exactly what the words say. Will you help me get them right?',

    // At the start of each round
    rounds: {
        scene: 'Scene Builder! Read the story. Then build it.',
        liar: 'Spot the Liar! Read the case. Who is fibbing?',
        trap: 'Beat the Trap! Read the rules to get past.',
        glitch: 'Fix the Glitch! Zap the bug. Then fix the order.',
    },

    // The look-back ladder: a miss (or Hint) climbs it
    lookBack: 'Look back at the story!',
    sentence: 'Read the glowing sentence.',
    keys: 'Look at the glowing words!',
    oops: ['Hmm, not quite.', 'Oops! Not that one.', 'Let\'s check again.'],

    scene: {
        start: 'Put everything where the story says.',
        wrong: 'Hmm. That\'s not what the story says.',
        missing: 'Something from the story is missing!',
        extra: 'Is that in the story?',
        right: 'It matches the story!',
    },
    liar: {
        pick: 'Who is fibbing? Tap them.',
        truth: 'That one is telling the truth!',
        prove: 'Now prove it! Tap the sentence that shows the fib.',
        notProof: 'That\'s in the story. But does it show the fib?',
        busted: 'Busted!',
    },
    trap: {
        made: 'You made it past!',
        fx: {
            slime: 'Splat! Slimed!',
            bounce: 'Boing!',
            splash: 'Splash!',
            sneeze: 'Achoo!',
            hug: 'Slurp!',
            clank: 'Clank!',
            'paint-purple': 'Splat!',
            'paint-orange': 'Splat!',
        },
    },
    glitch: {
        zapIt: 'Find the bug and zap it!',
        notBug: 'That card is part of the story.',
        zapped: 'Zap! Bug gone!',
        order: 'Now tap the cards in order.',
        some: 'Some cards are in the right spot!',
        fixed: 'Story fixed!',
    },

    // When a round is done
    cheers: ['You did it!', 'Beep boop! Great reading!', 'Woo hoo! You got it!', 'Awesome reading!'],
    firstTry: 'First try! Super reading!',
    lookedBack: 'You looked back and found it. That\'s what great readers do!',

    // Out of stories
    allDone: 'You read every story! Go tell a grown-up, so I can write more!',
};

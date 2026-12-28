/*
 * What Memory Flip says out loud, besides what's in the themes (each picture's name and each
 * special board's line, in resources/memory-flip/<theme>/theme.json). Every line is recorded in a
 * natural voice by tools/voices/make_voices.py, so after changing one run
 *     tools/voices/.venv/bin/python tools/voices/make_voices.py all memory-flip
 * A line that isn't recorded yet is read by the device's own voice instead.
 */
window.MEMORY_FLIP_LINES = {
    welcome: 'Flip two cards. Find the match!',
    peek: 'Quick, take a peek!',
    cheers: ['You found them all!', 'Every last pair!', 'Nice matching!', 'All matched up!', 'You did it!'],
    goal: 'You beat the goal! What a memory!',
    wins: ['Player one wins!', 'Player two wins!'],
    tie: 'It\'s a tie!',
};

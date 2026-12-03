/*
 * Everything Car Coder says out loud (car-coder.js plays it). Each line is recorded in a natural
 * voice by tools/voices/make_voices.py, which reads this file, so after changing a line run
 *     tools/voices/.venv/bin/python tools/voices/make_voices.py all
 * A line that isn't recorded yet is read by the device's own voice instead.
 */
window.CAR_CODER_LINES = {
    // Said when a card is tapped, so Left and Right sink in
    cards: { F: 'Forward!', L: 'Turn left!', R: 'Turn right!', rep: 'Repeat!' },
    // One of these when the car makes it to the flag
    cheers: ['Beep beep! You did it!', 'Vroom! You made it!', 'Zoom! Great driving!', 'Woo hoo! Right to the flag!', 'Yay! Nice coding!'],
    // ...and this after it, when there was no shorter way
    shortest: 'That was the shortest way!',
};

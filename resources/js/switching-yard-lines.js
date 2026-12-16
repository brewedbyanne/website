/*
 * Everything Switching Yard says out loud (switching-yard.js plays it). Each line is recorded in
 * a natural voice by tools/voices/make_voices.py, which reads this file (and the word lists in
 * switching-yard-words.js, said as "Cat!"), so after changing a line run
 *     tools/voices/.venv/bin/python tools/voices/make_voices.py all
 * A line that isn't recorded yet is read by the device's own voice instead.
 *
 * An order card is read a car at a time ("Make this train! C, A, T. Cat!"), so each letter,
 * number and color is a clip of its own.
 */
(function () {
    const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven',
        'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const numberWord = n => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10].toLowerCase() : '');
    // Every number an order card can have (1-9, counting by 2s to 20, by 5s to 50, by 10s to 90)
    const numbers = {};
    for (let n = 1; n <= 90; n++) {
        if (n <= 20 || n % 5 === 0) {
            numbers[n] = numberWord(n);
        }
    }
    const letters = {};
    'abcdefghijklmnopqrstuvwxyz'.split('').forEach(ch => {
        letters[ch] = ch.toUpperCase();
    });

    // Hints name a track by the building at its end, and say how many cars to move
    const TRACKS = ['station', 'barn', 'water tower', 'coal shed'];
    const CARS = ['', 'one car', 'two cars', 'three cars'];
    const take = TRACKS.map(track => CARS.map(cars => cars && `Take ${cars} from the ${track} track.`));
    const leave = TRACKS.map(track => CARS.map(cars => cars && `Leave ${cars} on the ${track} track.`));

    window.SWITCHING_YARD_LINES = {
        welcome: 'Toot toot! All aboard!',
        // Said before the order card's cars
        make: 'Make this train!',
        numbers,
        letters,
        colors: {
            red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', blue: 'Blue', purple: 'Purple',
            pink: 'Pink', brown: 'Brown', black: 'Black', white: 'White',
        },
        take,
        leave,
        back: 'Drive back to the long track first!',
        full: 'This track is full!',
        pull: ['', 'The engine can only pull one car!', 'The engine can only pull two cars!', 'The engine can only pull three cars!'],
        // One of these when the train is made...
        cheers: ['Toot toot! You did it!', 'All aboard! What a train!', 'Choo choo! Great switching!',
            'Woo woo! Right on time!', 'Chugga chugga! You made the train!'],
        // ...and this after it, when there was no quicker way
        fewest: 'That was the fewest trips!',
    };
})();

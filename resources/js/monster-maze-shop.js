/*
 * What Monster Maze's coins are for: the coins a mystery box can hold, and the maze looks they
 * buy in the Shop. Shared by the game (resources/js/monster-maze.js) and the tool that records
 * what it says (tools/voices/make_voices.py), so the amounts and names only live here.
 *
 * Each theme's colors are in resources/css/monster-maze.css, under [data-theme="<id>"].
 * Candy Forest is the free one everyone starts with.
 */
window.MONSTER_MAZE_SHOP = {
    // A box that isn't a monster holds one of these; weight is how often, out of the total
    coinBoxes: [
        { coins: 10, weight: 50 },
        { coins: 15, weight: 30 },
        { coins: 20, weight: 15 },
        { coins: 30, weight: 5 },
    ],
    themes: [
        { id: 'candy', name: 'Candy Forest', price: 0 },
        { id: 'ocean', name: 'Under the Sea', price: 20 },
        { id: 'snow', name: 'Snowy Peaks', price: 30 },
        { id: 'jungle', name: 'Jungle', price: 40 },
        { id: 'desert', name: 'Desert', price: 50 },
        { id: 'lava', name: 'Volcano', price: 60 },
        { id: 'space', name: 'Outer Space', price: 80 },
        // rainbow: the walls are a rainbow, drawn with an SVG gradient (see wallsPaint in monster-maze.js)
        { id: 'rainbow', name: 'Rainbow', price: 100, rainbow: true },
    ],
};

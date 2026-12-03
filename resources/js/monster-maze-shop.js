/*
 * What Monster Maze's coins are for, and how fast they come: the coins a mystery box can hold,
 * the coins lying around in a maze, and the mazes they buy in the Shop. Shared by the game
 * (resources/js/monster-maze.js) and the tool that records what it says
 * (tools/voices/make_voices.py), so the numbers and names only live here.
 *
 * The pace (retuned 2026-12-02, when he bought three mazes in half an hour): a maze earns about
 * 5 coins on average (a box is coins half the time, plus a coin or two at the ends of paths), a
 * bit more once its monsters are all found, since its boxes are then mostly coins. So each new
 * maze takes a few dozen levels to save up for, and the whole Shop a few hundred. The very
 * first coin box holds the price of the cheapest maze, so the first one comes quickly.
 *
 * Each theme's colors, and the trail the buddy leaves, are in resources/css/monster-maze.css,
 * under [data-theme="<id>"]. Candy Forest is the free one everyone starts with.
 */
window.MONSTER_MAZE_SHOP = {
    // A box that isn't a monster holds one of these; weight is how often, out of the total.
    // (The biggest gets a "Wow!" instead of a "Yay!")
    coinBoxes: [
        { coins: 4, weight: 40 },
        { coins: 6, weight: 35 },
        { coins: 8, weight: 20 },
        { coins: 12, weight: 5 },
    ],
    // Coins at the ends of side paths, 1 each: the most in one maze (from level 6; 1 before
    // that, none on level 1)
    pathCoins: 2,
    // The pile of coins in a secret room behind an extra portal
    treasure: 3,
    themes: [
        { id: 'candy', name: 'Candy Forest', price: 0 },
        { id: 'ocean', name: 'Under the Sea', price: 40 },
        { id: 'snow', name: 'Snowy Peaks', price: 70 },
        { id: 'jungle', name: 'Jungle', price: 100 },
        { id: 'desert', name: 'Desert', price: 140 },
        { id: 'lava', name: 'Volcano', price: 180 },
        { id: 'space', name: 'Outer Space', price: 230 },
        // rainbow: the walls and the trail are rainbows, drawn with SVG gradients (see themePaint in monster-maze.js)
        { id: 'rainbow', name: 'Rainbow', price: 300, rainbow: true },
    ],
};

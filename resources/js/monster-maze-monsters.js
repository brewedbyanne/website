/*
 * The monsters in Monster Maze's mystery boxes: who they are and how rare. Shared by the game
 * (resources/js/monster-maze.js) and the tool that draws their pictures
 * (tools/monster-maze-art), so a monster's name only lives here.
 *
 * Each one's picture is resources/img/monster-maze/<id>.png. Rarity sets how often a box holds
 * them: common ones turn up most, rare ones now and then, and the secret one hardly ever.
 */
window.MONSTER_MAZE_MONSTERS = {
    series: 'Candy Forest',
    monsters: [
        { id: 'bloop', name: 'Bloop', rarity: 'common', about: 'Bloop\'s antenna wiggles whenever there\'s a snack nearby.' },
        { id: 'mossy', name: 'Mossy', rarity: 'common', about: 'Mossy is soft as a pillow and loves a sunny nap.' },
        { id: 'puddle', name: 'Puddle', rarity: 'common', about: 'Puddle jumps in every puddle. Every single one.' },
        { id: 'gumdrop', name: 'Gumdrop', rarity: 'common', about: 'Gumdrop is covered in sugar sparkles. Don\'t lick!' },
        { id: 'tater', name: 'Tater', rarity: 'common', about: 'Tater has one tooth and one big smile.' },
        { id: 'fizz', name: 'Fizz', rarity: 'common', about: 'Fizz giggles so much that bubbles pop out the top.' },
        { id: 'wobble', name: 'Wobble', rarity: 'common', about: 'Wobble is made of jelly. Boing, boing!' },
        { id: 'snooze', name: 'Snooze', rarity: 'common', about: 'Snooze is always ready for bedtime. Even at breakfast.' },
        { id: 'twinkle', name: 'Twinkle', rarity: 'rare', about: 'Twinkle fell from the sky and lights up the dark.' },
        { id: 'puff', name: 'Puff', rarity: 'rare', about: 'Puff floats on the breeze with tiny wings.' },
        { id: 'chomp', name: 'Chomp', rarity: 'rare', about: 'Chomp\'s mouth is big, but Chomp only eats cookies.' },
        { id: 'prism', name: 'Prism', rarity: 'secret', about: 'Prism is the rarest monster in Candy Forest. Wow!' },
    ],
};

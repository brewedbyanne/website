/*
 * The monsters in Monster Maze's mystery boxes: who they are and how rare. Shared by the game
 * (resources/js/monster-maze.js), the tool that draws their pictures (tools/monster-maze-art)
 * and the one that records what the game says (tools/voices), so a monster's name only lives
 * here.
 *
 * Every maze has its own series of monsters, and a box holds monsters from the maze being
 * played, so a new maze from the Shop brings new monsters to find. A series' id is its maze's
 * id in monster-maze-shop.js.
 *
 * Each one's picture is resources/img/monster-maze/<id>.png. Rarity sets how often a box holds
 * them: common ones turn up most, rare ones now and then, and the secret one hardly ever.
 */
window.MONSTER_MAZE_MONSTERS = {
    series: [
        { id: 'candy', name: 'Candy Forest' },
        { id: 'ocean', name: 'Under the Sea' },
        { id: 'snow', name: 'Snowy Peaks' },
        { id: 'jungle', name: 'Jungle' },
        { id: 'desert', name: 'Desert' },
        { id: 'lava', name: 'Volcano' },
        { id: 'space', name: 'Outer Space' },
        { id: 'rainbow', name: 'Rainbow' },
    ],
    monsters: [
        { id: 'bloop', series: 'candy', name: 'Bloop', rarity: 'common', about: 'Bloop\'s antenna wiggles whenever there\'s a snack nearby.' },
        { id: 'mossy', series: 'candy', name: 'Mossy', rarity: 'common', about: 'Mossy is soft as a pillow and loves a sunny nap.' },
        { id: 'puddle', series: 'candy', name: 'Puddle', rarity: 'common', about: 'Puddle jumps in every puddle. Every single one.' },
        { id: 'gumdrop', series: 'candy', name: 'Gumdrop', rarity: 'common', about: 'Gumdrop is covered in sugar sparkles. Don\'t lick!' },
        { id: 'tater', series: 'candy', name: 'Tater', rarity: 'common', about: 'Tater has one tooth and one big smile.' },
        { id: 'fizz', series: 'candy', name: 'Fizz', rarity: 'common', about: 'Fizz giggles so much that bubbles pop out the top.' },
        { id: 'wobble', series: 'candy', name: 'Wobble', rarity: 'common', about: 'Wobble is made of jelly. Boing, boing!' },
        { id: 'snooze', series: 'candy', name: 'Snooze', rarity: 'common', about: 'Snooze is always ready for bedtime. Even at breakfast.' },
        { id: 'twinkle', series: 'candy', name: 'Twinkle', rarity: 'rare', about: 'Twinkle fell from the sky and lights up the dark.' },
        { id: 'puff', series: 'candy', name: 'Puff', rarity: 'rare', about: 'Puff floats on the breeze with tiny wings.' },
        { id: 'chomp', series: 'candy', name: 'Chomp', rarity: 'rare', about: 'Chomp\'s mouth is big, but Chomp only eats cookies.' },
        { id: 'prism', series: 'candy', name: 'Prism', rarity: 'secret', about: 'Prism is the rarest monster in Candy Forest. Wow!' },

        { id: 'splish', series: 'ocean', name: 'Splish', rarity: 'common', about: 'Splish splashes everyone it meets. Splish, splash!' },
        { id: 'shelly', series: 'ocean', name: 'Shelly', rarity: 'common', about: 'Shelly keeps a tiny pearl under its shell hat.' },
        { id: 'glub', series: 'ocean', name: 'Glub', rarity: 'common', about: 'Glub never takes off its snorkel. Not even for dinner.' },
        { id: 'coral', series: 'ocean', name: 'Coral', rarity: 'common', about: 'Coral\'s best friend is the starfish on its head.' },
        { id: 'squiddle', series: 'ocean', name: 'Squiddle', rarity: 'rare', about: 'Squiddle can wave hello with all its arms at once.' },
        { id: 'pearlie', series: 'ocean', name: 'Pearlie', rarity: 'secret', about: 'Pearlie is the rarest treasure in the whole sea. Wow!' },

        { id: 'flurry', series: 'snow', name: 'Flurry', rarity: 'common', about: 'Flurry\'s fur is fluffier than fresh snow.' },
        { id: 'shiver', series: 'snow', name: 'Shiver', rarity: 'common', about: 'Shiver is always a little bit chilly. Brrr!' },
        { id: 'mitten', series: 'snow', name: 'Mitten', rarity: 'common', about: 'Mitten knits a cozy scarf for every friend.' },
        { id: 'cocoa', series: 'snow', name: 'Cocoa', rarity: 'common', about: 'Cocoa loves hot chocolate with extra marshmallows.' },
        { id: 'yodel', series: 'snow', name: 'Yodel', rarity: 'rare', about: 'Yodel\'s big voice echoes across the mountains.' },
        { id: 'lumi', series: 'snow', name: 'Lumi', rarity: 'secret', about: 'Lumi glows like the northern lights. Wow!' },

        { id: 'mango', series: 'jungle', name: 'Mango', rarity: 'common', about: 'Mango smells sweet, just like fruit salad.' },
        { id: 'fern', series: 'jungle', name: 'Fern', rarity: 'common', about: 'Fern hides in the leaves and pops out to say boo!' },
        { id: 'bongo', series: 'jungle', name: 'Bongo', rarity: 'common', about: 'Bongo drums on anything it can find.' },
        { id: 'tigo', series: 'jungle', name: 'Tigo', rarity: 'common', about: 'Tigo\'s stripes help it hide in the tall grass.' },
        { id: 'petal', series: 'jungle', name: 'Petal', rarity: 'rare', about: 'Petal grows a brand-new flower every morning.' },
        { id: 'jade', series: 'jungle', name: 'Jade', rarity: 'secret', about: 'Jade is the rarest jewel in the jungle. Wow!' },

        { id: 'prickle', series: 'desert', name: 'Prickle', rarity: 'common', about: 'Prickle gives gentle hugs. Careful, it\'s pointy!' },
        { id: 'dusty', series: 'desert', name: 'Dusty', rarity: 'common', about: 'Dusty naps in the shade of its giant hat.' },
        { id: 'sunny', series: 'desert', name: 'Sunny', rarity: 'common', about: 'Sunny wears sunglasses, even at bedtime.' },
        { id: 'scoot', series: 'desert', name: 'Scoot', rarity: 'common', about: 'Scoot\'s big ears can hear a cookie crumble.' },
        { id: 'mirage', series: 'desert', name: 'Mirage', rarity: 'rare', about: 'Mirage is here one moment and gone the next!' },
        { id: 'goldie', series: 'desert', name: 'Goldie', rarity: 'secret', about: 'Goldie is made of shiny desert gold. Wow!' },

        { id: 'toasty', series: 'lava', name: 'Toasty', rarity: 'common', about: 'Toasty keeps everyone warm and cozy.' },
        { id: 'pebble', series: 'lava', name: 'Pebble', rarity: 'common', about: 'Pebble can sleep through anything. Even a volcano!' },
        { id: 'sizzle', series: 'lava', name: 'Sizzle', rarity: 'common', about: 'Sizzle sizzles when it gets excited. Tssss!' },
        { id: 'cinder', series: 'lava', name: 'Cinder', rarity: 'common', about: 'Cinder twinkles with tiny glowing sparks.' },
        { id: 'flicker', series: 'lava', name: 'Flicker', rarity: 'rare', about: 'Flicker\'s flame dances whenever music plays.' },
        { id: 'magmo', series: 'lava', name: 'Magmo', rarity: 'secret', about: 'Magmo is the hottest, rarest monster in the volcano. Wow!' },

        { id: 'zorp', series: 'space', name: 'Zorp', rarity: 'common', about: 'Zorp waves hello and winks all three eyes.' },
        { id: 'comet', series: 'space', name: 'Comet', rarity: 'common', about: 'Comet zooms so fast it leaves a sparkly tail.' },
        { id: 'nova', series: 'space', name: 'Nova', rarity: 'common', about: 'Nova never goes anywhere without its space helmet.' },
        { id: 'orbit', series: 'space', name: 'Orbit', rarity: 'common', about: 'Orbit spins round and round and round.' },
        { id: 'oggle', series: 'space', name: 'Oggle', rarity: 'rare', about: 'Oggle\'s one big eye can spot a star blinking far away.' },
        { id: 'stardust', series: 'space', name: 'Stardust', rarity: 'secret', about: 'Stardust is made of swirling space sparkles. Wow!' },

        { id: 'drizzle', series: 'rainbow', name: 'Drizzle', rarity: 'common', about: 'Drizzle paints a rainbow after every rain.' },
        { id: 'gleam', series: 'rainbow', name: 'Gleam', rarity: 'common', about: 'Gleam shines brightest on happy days.' },
        { id: 'doodle', series: 'rainbow', name: 'Doodle', rarity: 'common', about: 'Doodle draws little hearts on everything.' },
        { id: 'lolly', series: 'rainbow', name: 'Lolly', rarity: 'common', about: 'Lolly\'s swirl tastes like every candy at once.' },
        { id: 'twirl', series: 'rainbow', name: 'Twirl', rarity: 'rare', about: 'Twirl\'s magic horn makes everything sparkle.' },
        { id: 'spectra', series: 'rainbow', name: 'Spectra', rarity: 'secret', about: 'Spectra is every color at once. Wow!' },
    ],
};

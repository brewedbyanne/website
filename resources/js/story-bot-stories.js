/*
 * Story Bot's stories (story-bot.js plays them; tools/story-bot-check.js checks them).
 *
 * Four kinds, played in turn: scene, liar, trap, glitch. Each story has a tier from 1 to 4:
 *   1  reads like a Level 2 reader (where he is now)
 *   2  2nd grade
 *   3  3rd grade
 *   4  4th grade
 * He plays all four kinds at tier 1, then tier 2 and so on, so the grown-ups report shows where
 * he starts to struggle. Sentences are counted from 0. Every question names the sentence that
 * answers it ("proof") and the words in it that matter ("keys"); those glow when he's stuck.
 *
 * Copy rule: no Oxford commas.
 *
 * scene:  room (see story-bot-art.js), goals [{ prop, spots, proof, keys }], tray (goal props
 *         plus decoys). A prop is kind-color-size, like "alien-green-big".
 * liar:   suspects [{ who, says, backs }] (backs: the sentence that shows a truth-teller is
 *         telling the truth), liar (which suspect), proof (any of these sentences proves it),
 *         keys, why
 * trap:   rooms [{ name, art, story, ask, choices [{ text, ok } or { text, fx, oops }], proof,
 *         keys, win }]
 * glitch: cards (in the right order), clues (the words in each card that give its place away),
 *         bug, topic (what the story is about, for "Which card isn't about ...?")
 */
window.STORY_BOT_STORIES = [

    // ---------- Tier 1: like a Level 2 reader ----------

    {
        id: 'scene-1', kind: 'scene', tier: 1, title: 'Nap Time',
        room: 'bedroom',
        story: [
            'It is nap time for Kit the cat.',
            'Kit puts her ball under the bed.',
            'Then she hops into the toy box and goes to sleep.',
        ],
        goals: [
            { prop: 'ball', spots: ['bed-under'], proof: 1, keys: ['ball', 'under the bed'] },
            { prop: 'cat', spots: ['box-in'], proof: 2, keys: ['into the toy box'] },
        ],
        tray: ['dog', 'ball', 'sock-blue', 'cat'],
    },

    {
        id: 'liar-1', kind: 'liar', tier: 1, title: 'The Missing Cupcake',
        story: [
            'Mom put a pink cupcake on the table.',
            'Gus Goat played out in the yard.',
            'Coco Cat took a nap on the bed.',
            'Penny Pig sat in the kitchen.',
            'Then the cupcake was gone!',
        ],
        suspects: [
            { who: 'gus', says: 'I was out in the yard.', backs: 1 },
            { who: 'coco', says: 'I took a nap on the bed.', backs: 2 },
            { who: 'penny', says: 'I was not in the kitchen!' },
        ],
        liar: 2,
        proof: [3],
        keys: ['Penny Pig sat in the kitchen'],
        why: 'Penny said she was not in the kitchen. But the story says Penny Pig sat in the kitchen!',
    },

    {
        id: 'trap-1', kind: 'trap', tier: 1, title: 'The Troll Bridge',
        rooms: [
            {
                name: 'The Bridge', art: 'troll',
                story: [
                    'A grumpy troll lives under the bridge.',
                    'He lets you cross if you say please.',
                    'He gets mad if you run.',
                ],
                ask: 'How do you get across?',
                choices: [
                    { text: 'Run across fast', fx: 'bounce', oops: 'ROAR! The troll does not like running. Back you go!' },
                    { text: 'Say please', ok: true },
                    { text: 'Hide under the bridge', fx: 'bounce', oops: 'Eek! That is where the troll lives! Back you go!' },
                ],
                proof: 1,
                keys: ['say please'],
                win: 'The troll smiles. "Thank you for asking!"',
            },
            {
                name: 'The Sleepy Dragon', art: 'dragon',
                story: [
                    'A big dragon sleeps by the gate.',
                    'Loud sounds wake him up.',
                    'You must tiptoe to get past.',
                ],
                ask: 'What do you do?',
                choices: [
                    { text: 'Bang a drum', fx: 'sneeze', oops: 'BANG! The dragon wakes up and sneezes. ACHOO! Dragon glitter everywhere!' },
                    { text: 'Sing a loud song', fx: 'sneeze', oops: 'LA LA LA! The dragon wakes up and sneezes. ACHOO!' },
                    { text: 'Tiptoe past', ok: true },
                ],
                proof: 2,
                keys: ['tiptoe'],
                win: 'Shhh! The dragon keeps snoring, and you sneak right by.',
            },
        ],
    },

    {
        id: 'glitch-1', kind: 'glitch', tier: 1, title: 'Sam Plants a Seed',
        cards: [
            'First, Sam digs a little hole.',
            'Next, he drops a seed in the hole.',
            'Last, he gives the seed a drink of water.',
        ],
        clues: [['First'], ['Next'], ['Last']],
        bug: 'A fish rides a bike to the moon.',
        topic: 'Sam planting a seed',
    },

    // ---------- Tier 2: 2nd grade ----------

    {
        id: 'scene-2', kind: 'scene', tier: 2, title: 'Grandpa\'s Messy Soup',
        room: 'kitchen',
        story: [
            'Grandpa Moose made soup, and it was a very messy job.',
            'A yellow sock fell into the soup pot.',
            'He left the blue cup next to the sink.',
            'Somehow, the red spoon ended up on top of the fridge!',
        ],
        goals: [
            { prop: 'sock-yellow', spots: ['pot-in'], proof: 1, keys: ['yellow sock', 'soup pot'] },
            { prop: 'cup-blue', spots: ['counter-left', 'counter-right'], proof: 2, keys: ['blue cup', 'next to the sink'] },
            { prop: 'spoon-red', spots: ['fridge-on'], proof: 3, keys: ['red spoon', 'on top of the fridge'] },
        ],
        tray: ['cup-red', 'sock-yellow', 'spoon-blue', 'cup-blue', 'sock-green', 'spoon-red'],
    },

    {
        id: 'liar-2', kind: 'liar', tier: 2, title: 'The Blue Fence',
        story: [
            'On Saturday, someone splashed blue paint all over the new fence.',
            'That morning, Duke Dog was painting his barn bright red.',
            'Rosa Raccoon was painting her bike blue.',
            'Ollie Owl was reading a book under the big oak tree.',
            'Now the fence was blue, and nobody would say who did it.',
        ],
        suspects: [
            { who: 'duke', says: 'I was painting my barn red.', backs: 1 },
            { who: 'rosa', says: 'I did not use any blue paint today!' },
            { who: 'ollie', says: 'I was reading under the oak tree.', backs: 3 },
        ],
        liar: 1,
        proof: [2],
        keys: ['painting her bike blue'],
        why: 'Rosa said she did not use blue paint. But she was painting her bike blue!',
    },

    {
        id: 'trap-2', kind: 'trap', tier: 2, title: 'Swamp Trouble',
        rooms: [
            {
                name: 'The Swamp Monsters', art: 'monster',
                story: [
                    'The swamp monsters fall asleep when it storms, and they wake up when they hear whistling.',
                    'They are scared of glowing rocks.',
                    'Today the sun is shining, and the monsters are wide awake.',
                ],
                ask: 'Which thing from your backpack gets you past?',
                choices: [
                    { text: 'A whistle', fx: 'slime', oops: 'TWEET! The monsters like that. SPLAT! You got slimed!' },
                    { text: 'A glowing rock', ok: true },
                    { text: 'A sun hat', fx: 'slime', oops: 'The monsters are not scared of hats. SPLAT! Slimed!' },
                ],
                proof: 1,
                keys: ['scared of glowing rocks'],
                win: 'The monsters see the glowing rock and run away!',
            },
            {
                name: 'The Talking Door', art: 'door',
                story: [
                    'A talking door blocks the path.',
                    'It swings open for anyone who tells it a joke, but it stays shut if you knock.',
                    'It also hates being pushed.',
                ],
                ask: 'How do you open the door?',
                choices: [
                    { text: 'Knock three times', fx: 'bounce', oops: 'Knock, knock! The door stays shut. BOING!' },
                    { text: 'Push it really hard', fx: 'bounce', oops: 'Ouch! The door hates being pushed. BOING!' },
                    { text: 'Tell it a joke', ok: true },
                ],
                proof: 1,
                keys: ['tells it a joke'],
                win: 'The door laughs so hard that it swings right open!',
            },
        ],
    },

    {
        id: 'glitch-2', kind: 'glitch', tier: 2, title: 'The Wiggly Tooth',
        cards: [
            'Theo\'s front tooth was very wiggly.',
            'At lunch, he bit into a crunchy apple, and out popped the tooth!',
            'That night, he put the tooth under his pillow.',
            'In the morning, he found a shiny coin where the tooth had been.',
        ],
        clues: [['very wiggly'], ['out popped the tooth'], ['That night'], ['In the morning']],
        bug: 'Trains go choo choo down the long track.',
        topic: 'Theo\'s wiggly tooth',
    },

    // ---------- Tier 3: 3rd grade ----------

    {
        id: 'scene-3', kind: 'scene', tier: 3, title: 'Blast Off!',
        room: 'rocket',
        story: [
            'Before the rocket blasted off, Captain Zip had a lot to do.',
            'First, she hid a slice of pizza under the control panel, where nobody would find it.',
            'Next, she put the small purple alien on the seat so it could see out the window.',
            'Last, she hung her yellow helmet on the hook.',
            'Then she locked the big green alien in the closet.',
        ],
        goals: [
            { prop: 'pizza', spots: ['panel-under'], proof: 1, keys: ['pizza', 'under the control panel'] },
            { prop: 'alien-purple-small', spots: ['seat-on'], proof: 2, keys: ['small purple alien', 'on the seat'] },
            { prop: 'helmet-yellow', spots: ['hook-on'], proof: 3, keys: ['yellow helmet', 'on the hook'] },
            { prop: 'alien-green-big', spots: ['closet-in'], proof: 4, keys: ['big green alien', 'in the closet'] },
        ],
        tray: ['alien-green-small', 'helmet-red', 'pizza', 'alien-purple-big', 'alien-green-big', 'cookie', 'helmet-yellow', 'alien-purple-small'],
    },

    {
        id: 'liar-3', kind: 'liar', tier: 3, title: 'Muddy Hoofprints',
        story: [
            'It rained all morning, and the garden turned into one big puddle of mud.',
            'Benny Bear stayed inside and built a tall tower of blocks.',
            'Coco Cat curled up by the window and watched raindrops race down the glass.',
            'At lunchtime, Gus Goat came into the kitchen with dripping fur and muddy hooves.',
            'Soon there were brown hoofprints all over Grandma\'s clean floor.',
        ],
        suspects: [
            { who: 'gus', says: 'I never went outside today!' },
            { who: 'benny', says: 'I stayed inside and built a block tower.', backs: 1 },
            { who: 'coco', says: 'I stayed nice and dry by the window.', backs: 2 },
        ],
        liar: 0,
        proof: [3, 4],
        keys: ['dripping fur', 'muddy hooves'],
        why: 'Gus said he never went outside. But he came in with dripping fur and muddy hooves, so he was out in the rain!',
    },

    {
        id: 'trap-3', kind: 'trap', tier: 3, title: 'The Ice Castle',
        rooms: [
            {
                name: 'The Ice Bridge', art: 'bridge',
                story: [
                    'An ice bridge leads to the castle, but it is only safe when the castle bells are ringing.',
                    'When the bells are quiet, the ice is too thin, and anyone who steps on it falls into the freezing water.',
                    'Right now, the bells are silent.',
                ],
                ask: 'What should you do?',
                choices: [
                    { text: 'Cross now, while it is quiet', fx: 'splash', oops: 'CRACK! SPLASH! The ice was too thin. Brrr!' },
                    { text: 'Wait for the bells to ring, then cross', ok: true },
                    { text: 'Wait for the bells to stop, then cross', fx: 'splash', oops: 'The bells were already quiet! CRACK! SPLASH! Brrr!' },
                ],
                proof: 0,
                keys: ['only safe when the castle bells are ringing'],
                win: 'DING DONG! The bells ring, and you cross the bridge safely.',
            },
            {
                name: 'The Polar Bear', art: 'bear',
                story: [
                    'A polar bear naps at the bottom of the castle stairs.',
                    'Talking, singing and even yelling do not bother him at all.',
                    'The only thing that wakes him up is the smell of fish, and when he wakes up hungry, he gives giant slobbery hugs.',
                ],
                ask: 'Your backpack has three things. Which one should you leave behind?',
                choices: [
                    { text: 'Your trumpet', fx: 'hug', oops: 'You left the trumpet, but the bear smelled your fish! SLURP! A giant slobbery hug!' },
                    { text: 'Your fish sandwich', ok: true },
                    { text: 'Your yelling parrot', fx: 'hug', oops: 'You left the parrot, but the bear smelled your fish! SLURP! A giant slobbery hug!' },
                ],
                proof: 2,
                keys: ['smell of fish'],
                win: 'No fish smell! The bear keeps snoring, and you climb the stairs.',
            },
        ],
    },

    {
        id: 'glitch-3', kind: 'glitch', tier: 3, title: 'The Snow Fort',
        cards: [
            'Ana and Leo rolled three giant snowballs across the yard.',
            'They pushed the snowballs together into a thick wall and packed snow into the cracks.',
            'Behind their new wall, they made a big pile of snowballs to throw.',
            'When their dad stepped outside, a snowball whooshed over the wall and knocked off his hat.',
        ],
        clues: [['rolled three giant snowballs'], ['into a thick wall'], ['Behind their new wall'], ['When their dad stepped outside']],
        bug: 'Leo likes peanut butter sandwiches with the crusts cut off.',
        topic: 'Ana and Leo building a snow fort',
    },

    // ---------- Tier 4: 4th grade ----------

    {
        id: 'scene-4', kind: 'scene', tier: 4, title: 'Race Day',
        room: 'garage',
        story: [
            'The big race was tomorrow, so Mo the mechanic decided to tidy up the garage.',
            'She put the red toolbox on the workbench, but it took up too much room, so she moved it under the workbench instead.',
            'Then she rolled the spare tire to the right of the race car and balanced the checkered flag on top of the stack of tires.',
            'Finally, her dog, Bolt, leaped into the driver\'s seat of the race car, and nobody could get him out!',
        ],
        goals: [
            { prop: 'toolbox-red', spots: ['bench-under'], proof: 1, keys: ['moved it under the workbench'] },
            { prop: 'tire', spots: ['car-right'], proof: 2, keys: ['spare tire', 'to the right of the race car'] },
            { prop: 'flag', spots: ['tires-on'], proof: 2, keys: ['checkered flag', 'on top of the stack of tires'] },
            { prop: 'dog', spots: ['car-in'], proof: 3, keys: ['dog', 'into the driver\'s seat'] },
        ],
        tray: ['trophy', 'toolbox-blue', 'dog', 'flag', 'cat', 'toolbox-red', 'tire'],
    },

    {
        id: 'liar-4', kind: 'liar', tier: 4, title: 'The Cinnamon Roll Caper',
        story: [
            'Mr. Moose\'s bakery opens at seven o\'clock in the morning and closes at noon, because Mr. Moose likes a long nap in the afternoon.',
            'On Tuesday afternoon, his prize-winning cinnamon roll vanished from the bakery\'s front window.',
            'Ollie Owl sleeps through the whole day and only wakes up when the sun goes down.',
            'Duke Dog spent the entire morning at the train station, waiting for his cousin\'s train to arrive.',
            'Later, Rosa Raccoon was spotted carrying a paper bag that smelled like cinnamon.',
        ],
        suspects: [
            { who: 'ollie', says: 'I was fast asleep all day.', backs: 2 },
            { who: 'duke', says: 'I was at the train station all morning.', backs: 3 },
            { who: 'rosa', says: 'I bought my cinnamon roll at the bakery at three o\'clock!' },
        ],
        liar: 2,
        proof: [0],
        keys: ['closes at noon'],
        why: 'Rosa said she bought her roll at three o\'clock. But the bakery closes at noon!',
    },

    {
        id: 'trap-4', kind: 'trap', tier: 4, title: 'The Robot Factory',
        rooms: [
            {
                name: 'The Gear Room', art: 'gears',
                story: [
                    'Giant gears spin and clank in the gear room, and the only way through is to make them stop.',
                    'The big lever on the wall stops the gears, but it only works after the green light above it turns on.',
                    'To turn on the green light, you have to drop a coin into the slot.',
                ],
                ask: 'What is your plan?',
                choices: [
                    { text: 'Pull the lever, then drop a coin in the slot', fx: 'clank', oops: 'CLANK! The light was not green yet, so the lever did nothing. The gears keep spinning!' },
                    { text: 'Drop a coin in the slot, then pull the lever', ok: true },
                    { text: 'Drop a coin in the slot, then wait for the gears to stop', fx: 'clank', oops: 'The green light turns on, but the gears keep spinning. CLANK! Something is missing!' },
                ],
                proof: 1,
                keys: ['only works after the green light'],
                win: 'The light turns green. You pull the lever and the gears grind to a stop.',
            },
            {
                name: 'The Paint Robots', art: 'robots',
                story: [
                    'You are standing right in front of the last door, between two paint robots.',
                    'The purple robot sprays anything that moves, and the orange robot sprays anything that makes a sound.',
                    'The door will open all by itself in one minute.',
                ],
                ask: 'How do you stay clean?',
                choices: [
                    { text: 'Tiptoe away from the robots', fx: 'paint-purple', oops: 'You moved! SPLAT! Purple paint!' },
                    { text: 'Stand still and sing until the door opens', fx: 'paint-orange', oops: 'La la la! SPLAT! Orange paint!' },
                    { text: 'Freeze and stay quiet until the door opens', ok: true },
                ],
                proof: 1,
                keys: ['anything that moves', 'anything that makes a sound'],
                win: 'One minute later, the door slides open. Not one drop of paint!',
            },
        ],
    },

    {
        id: 'glitch-4', kind: 'glitch', tier: 4, title: 'The Night Train',
        cards: [
            'The night train pulled into the station with a long, sleepy whistle. Nora climbed aboard with her grandpa and found their tiny room with two bunk beds.',
            'As the train rolled through the dark hills, a man pushed a cart down the hallway, selling hot cocoa. Nora sipped hers slowly while the lights of a faraway town blinked past.',
            'Later, Grandpa read her a story until her eyes grew too heavy to stay open. The gentle rocking of the train felt like a lullaby.',
            'When Nora woke up, sunshine was pouring through the window, and the ocean sparkled outside. They had traveled all night and finally reached the beach.',
        ],
        clues: [['climbed aboard'], ['rolled through the dark hills'], ['too heavy to stay open'], ['When Nora woke up']],
        bug: 'Airplanes are much faster than trains. They can fly across a whole ocean in less than a day.',
        topic: 'Nora\'s trip on the night train',
    },
];

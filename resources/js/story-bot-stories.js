/*
 * Story Bot's stories (story-bot.js plays them; tools/story-bot-check.js checks them).
 *
 * Four kinds, played in turn: scene, liar, trap, glitch. Each story has a tier from 1 to 4:
 *   1  reads like a Level 2 reader (where he is now)
 *   2  2nd grade
 *   3  3rd grade
 *   4  4th grade
 * He plays all four kinds at tier 1, then tier 2 and so on, so the grown-ups report shows where
 * he starts to struggle. The first batch (Dec 2026) found tier 2 was his sweet spot and tiers 3
 * and 4 a little too hard, so the second batch is all tier 2. Sentences are counted from 0. Every question names the sentence that
 * answers it ("proof") and the words in it that matter ("keys"); those glow when he's stuck.
 *
 * Copy rule: no Oxford commas.
 *
 * scene:  room (see story-bot-art.js), goals [{ prop, spots, proof, keys }], tray (goal props
 *         plus decoys). A prop is kind-color-size, like "alien-green-big".
 * liar:   suspects [{ who, says, backs }] (backs: the sentence that shows a truth-teller is
 *         telling the truth), liar (which suspect), proof (any of these sentences proves it),
 *         keys, why. The fib must be something he has to read to catch: a claim the story
 *         contradicts (a place, a color, a time), not just "I didn't". He spotted that pattern
 *         and started guessing, so truth-tellers say "I didn't" too, every line ends the same
 *         way and the fibber isn't always in the same spot (the checker enforces this).
 * trap:   rooms [{ name, art, story, ask, choices [{ text, ok } or { text, fx, oops }], proof,
 *         keys, win }]
 * glitch: cards (in the right order), clues (the words in each card that give its place away),
 *         bug, topic (what the story is about, for "Is that card about ...?"). He drags the
 *         cards into slots; the one left over is the bug.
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
            { who: 'gus', says: 'I played out in the yard.', backs: 1 },
            { who: 'coco', says: 'I took a nap on the bed.', backs: 2 },
            { who: 'penny', says: 'I was out in the yard with Gus.' },
        ],
        liar: 2,
        proof: [3],
        keys: ['Penny Pig sat in the kitchen'],
        why: 'Penny said she was out in the yard. But the story says Penny Pig sat in the kitchen!',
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
            { who: 'rosa', says: 'I was painting my bike red.' },
            { who: 'ollie', says: 'I didn\'t paint anything. I was reading under the oak tree.', backs: 3 },
        ],
        liar: 1,
        proof: [2],
        keys: ['painting her bike blue'],
        why: 'Rosa said she was painting her bike red. But the story says she was painting her bike blue!',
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
            { who: 'gus', says: 'I stayed inside all morning, just like Benny.' },
            { who: 'benny', says: 'I built a tall tower of blocks.', backs: 1 },
            { who: 'coco', says: 'I didn\'t go out in the rain. I watched it from the window.', backs: 2 },
        ],
        liar: 0,
        proof: [3, 4],
        keys: ['dripping fur', 'muddy hooves'],
        why: 'Gus said he stayed inside all morning. But he came in with dripping fur and muddy hooves, so he was out in the rain!',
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
            { who: 'ollie', says: 'I didn\'t wake up until the sun went down.', backs: 2 },
            { who: 'duke', says: 'I was at the train station all morning.', backs: 3 },
            { who: 'rosa', says: 'I bought my cinnamon roll at the bakery at three o\'clock.' },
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

    // ---------- Second batch, all tier 2 (Dec 2026: tier 2 was his sweet spot) ----------
    //
    // Played after the first tier 2 stories, easiest first: the last two of each kind are a
    // little longer (a fourth thing to place, a fifth card).

    {
        id: 'scene-5', kind: 'scene', tier: 2, title: 'The Pit Stop',
        room: 'garage',
        story: [
            'Mo the mechanic got her race car ready for the big race.',
            'She rolled the spare tire to the left of the car.',
            'She put the blue toolbox under the workbench.',
            'Then her cat jumped into the driver\'s seat for a nap!',
        ],
        goals: [
            { prop: 'tire', spots: ['car-left'], proof: 1, keys: ['spare tire', 'to the left of the car'] },
            { prop: 'toolbox-blue', spots: ['bench-under'], proof: 2, keys: ['blue toolbox', 'under the workbench'] },
            { prop: 'cat', spots: ['car-in'], proof: 3, keys: ['cat', 'into the driver\'s seat'] },
        ],
        tray: ['toolbox-red', 'cat', 'tire', 'dog', 'toolbox-blue', 'trophy'],
    },

    {
        id: 'liar-5', kind: 'liar', tier: 2, title: 'Who Rang the Bell?',
        story: [
            'Someone rang the big school bell in the middle of story time.',
            'Penny Pig was painting a picture in the art room.',
            'Duke Dog was playing tag out on the field.',
            'Gus Goat was standing in the hall, right next to the bell.',
            'Then the bell went RING, RING, RING!',
        ],
        suspects: [
            { who: 'gus', says: 'I wasn\'t in the hall. I was out on the field playing tag.' },
            { who: 'penny', says: 'I was in the art room, painting a picture.', backs: 1 },
            { who: 'duke', says: 'I didn\'t ring the bell. I was playing tag on the field.', backs: 2 },
        ],
        liar: 0,
        proof: [3],
        keys: ['standing in the hall'],
        why: 'Gus said he wasn\'t in the hall. But the story says Gus Goat was standing in the hall, right next to the bell!',
    },

    {
        id: 'trap-5', kind: 'trap', tier: 2, title: 'The Wizard\'s Tower',
        rooms: [
            {
                name: 'The Sleeping Dragon', art: 'dragon',
                story: [
                    'A big dragon is sleeping in front of the tower.',
                    'Loud sounds wake him up, but soft sounds do not.',
                    'Feathers make him sneeze big puffs of smoke!',
                ],
                ask: 'How do you get past the dragon?',
                choices: [
                    { text: 'Stomp past in loud boots', fx: 'bounce', oops: 'STOMP, STOMP! The dragon wakes up. ROAR! Back you go!' },
                    { text: 'Tiptoe past very softly', ok: true },
                    { text: 'Tickle his nose with a feather', fx: 'sneeze', oops: 'AH-CHOO! The dragon sneezes a big puff of smoke. Back you go!' },
                ],
                proof: 1,
                keys: ['Loud sounds wake him up', 'soft sounds do not'],
                win: 'Tiptoe, tiptoe. The dragon keeps snoring, and you sneak right past!',
            },
            {
                name: 'The Password Door', art: 'door',
                story: [
                    'A talking door guards the wizard\'s tower.',
                    'It only opens for someone who says the password.',
                    'The password is the name of the wizard\'s pet snail, Zoom.',
                ],
                ask: 'What do you say to the door?',
                choices: [
                    { text: 'Snail!', fx: 'bounce', oops: 'That is what the pet is, not its name! BOING! The door stays shut.' },
                    { text: 'Open up, door!', fx: 'bounce', oops: 'That is not the password. BOING! The door stays shut.' },
                    { text: 'Zoom!', ok: true },
                ],
                proof: 2,
                keys: ['name of the wizard\'s pet snail', 'Zoom'],
                win: 'Zoom is right! The door swings open with a happy creak.',
            },
        ],
    },

    {
        id: 'glitch-5', kind: 'glitch', tier: 2, title: 'The Sandcastle',
        cards: [
            'First, Lily filled her bucket with wet sand.',
            'Then she flipped the bucket over to make a tall tower.',
            'Next, she dug a moat all the way around the tower.',
            'Last, a big wave rolled in and filled the moat with water.',
        ],
        clues: [['First'], ['flipped the bucket over'], ['around the tower'], ['Last']],
        bug: 'Her brother bought a hot dog at the snack stand.',
        topic: 'Lily building a sandcastle',
    },

    {
        id: 'scene-6', kind: 'scene', tier: 2, title: 'Benny\'s Snack',
        room: 'kitchen',
        story: [
            'Benny Bear got hungry and made himself a snack.',
            'He put the green cup on the table.',
            'He dropped the orange spoon in the sink.',
            'Then he hid a cookie on top of the fridge, just for later!',
        ],
        goals: [
            { prop: 'cup-green', spots: ['table-on'], proof: 1, keys: ['green cup', 'on the table'] },
            { prop: 'spoon-orange', spots: ['sink-in'], proof: 2, keys: ['orange spoon', 'in the sink'] },
            { prop: 'cookie', spots: ['fridge-on'], proof: 3, keys: ['cookie', 'on top of the fridge'] },
        ],
        tray: ['cup-orange', 'spoon-green', 'cookie', 'cup-green', 'pizza', 'spoon-orange'],
    },

    {
        id: 'liar-6', kind: 'liar', tier: 2, title: 'Sticky Paws',
        story: [
            'Grandma Bear left a jar of honey on the porch.',
            'Coco Cat played in the garden all morning.',
            'Ollie Owl slept in his tree until lunch.',
            'Rosa Raccoon came home with sticky paws and a big smile.',
            'When Grandma came back, the jar was empty!',
        ],
        suspects: [
            { who: 'coco', says: 'I was out in the garden, playing.', backs: 1 },
            { who: 'rosa', says: 'My paws are clean. Go ahead and look.' },
            { who: 'ollie', says: 'I wasn\'t even awake. I slept until lunch.', backs: 2 },
        ],
        liar: 1,
        proof: [3],
        keys: ['sticky paws'],
        why: 'Rosa said her paws were clean. But the story says she came home with sticky paws!',
    },

    {
        id: 'trap-6', kind: 'trap', tier: 2, title: 'Monster Mountain',
        rooms: [
            {
                name: 'The Picky Monster', art: 'monster',
                story: [
                    'A hungry monster is sitting in the middle of the trail.',
                    'She will let you pass if you give her a snack.',
                    'But she only eats green food, and she spits out anything red with a big SPLAT!',
                ],
                ask: 'Which snack do you give her?',
                choices: [
                    { text: 'A red apple', fx: 'slime', oops: 'PTOO! She spits out the red apple. SPLAT! Slimed!' },
                    { text: 'A green pickle', ok: true },
                    { text: 'An orange carrot', fx: 'slime', oops: 'That carrot is not green. PTOO! SPLAT! Slimed!' },
                ],
                proof: 2,
                keys: ['only eats green food'],
                win: 'CRUNCH! She loves the green pickle and waddles out of the way.',
            },
            {
                name: 'The Puddle Troll', art: 'troll',
                story: [
                    'A troll sits next to a big, muddy puddle.',
                    'He carries people across if they make him laugh.',
                    'But if you splash him, he splashes you right back!',
                ],
                ask: 'How do you get across the puddle?',
                choices: [
                    { text: 'Jump in and splash across', fx: 'splash', oops: 'SPLASH! The troll splashes you right back. Soaked!' },
                    { text: 'Make a silly face', ok: true },
                    { text: 'Carry the troll across', fx: 'bounce', oops: 'He is way too big to carry! BOING! You land on your bottom.' },
                ],
                proof: 1,
                keys: ['make him laugh'],
                win: 'Ha ha ha! The troll laughs so hard, he carries you right over the puddle.',
            },
        ],
    },

    {
        id: 'glitch-6', kind: 'glitch', tier: 2, title: 'The Car Wash',
        cards: [
            'Dad parked the dusty car in the driveway.',
            'Kai sprayed the car with the hose until it was dripping wet.',
            'Then he scrubbed every bit of it with a big soapy sponge.',
            'Last, they rubbed the car dry with towels until it was shiny.',
        ],
        clues: [['dusty car'], ['until it was dripping wet'], ['soapy sponge'], ['Last']],
        bug: 'Kai\'s sister was reading a book about frogs.',
        topic: 'Kai and Dad washing the car',
    },

    {
        id: 'scene-7', kind: 'scene', tier: 2, title: 'Bedtime on the Rocket',
        room: 'rocket',
        story: [
            'It was bedtime on the rocket, but the aliens were wide awake.',
            'Captain Zip put the big purple alien on the seat.',
            'The small green alien hid under the seat.',
            'Zip hung her red helmet on the hook.',
            'Then she left a slice of pizza on the control panel for a midnight snack.',
        ],
        goals: [
            { prop: 'alien-purple-big', spots: ['seat-on'], proof: 1, keys: ['big purple alien', 'on the seat'] },
            { prop: 'alien-green-small', spots: ['seat-under'], proof: 2, keys: ['small green alien', 'under the seat'] },
            { prop: 'helmet-red', spots: ['hook-on'], proof: 3, keys: ['red helmet', 'on the hook'] },
            { prop: 'pizza', spots: ['panel-on'], proof: 4, keys: ['slice of pizza', 'on the control panel'] },
        ],
        tray: ['alien-purple-small', 'helmet-yellow', 'alien-green-small', 'pizza', 'alien-purple-big', 'cookie', 'helmet-red', 'alien-green-big'],
    },

    {
        id: 'liar-7', kind: 'liar', tier: 2, title: 'The Red Kite',
        story: [
            'Ollie Owl got a new red kite for his birthday.',
            'On Sunday, the kite went missing from his porch.',
            'That afternoon, Penny Pig flew her green kite at the park.',
            'Benny Bear rode his bike to the lake to go fishing.',
            'And Gus Goat flew a red kite on the hill behind his house.',
        ],
        suspects: [
            { who: 'penny', says: 'I was at the park with my green kite.', backs: 2 },
            { who: 'benny', says: 'I didn\'t fly a kite. I went fishing at the lake.', backs: 3 },
            { who: 'gus', says: 'I didn\'t take Ollie\'s kite. My kite is blue.' },
        ],
        liar: 2,
        proof: [4],
        keys: ['flew a red kite'],
        why: 'Gus said his kite was blue. But the story says Gus Goat flew a red kite, just like the one Ollie lost!',
    },

    {
        id: 'trap-7', kind: 'trap', tier: 2, title: 'The Toy Factory',
        rooms: [
            {
                name: 'The Paint Robot', art: 'robots',
                story: [
                    'A paint robot guards the factory door.',
                    'It sprays purple paint on anyone who wears a hat.',
                    'It opens the door for anyone who waves hello.',
                ],
                ask: 'You are wearing a hat. What do you do?',
                choices: [
                    { text: 'Keep your hat on and wave hello', fx: 'paint-purple', oops: 'You still had your hat on! SPLAT! Purple paint!' },
                    { text: 'Take off your hat and run past', fx: 'bounce', oops: 'You did not wave, so the door stays shut. BOING!' },
                    { text: 'Take off your hat and wave hello', ok: true },
                ],
                proof: 1,
                keys: ['anyone who wears a hat'],
                win: 'You take off your hat and wave. The robot waves back and opens the door!',
            },
            {
                name: 'The Gear Wall', art: 'gears',
                story: [
                    'Big gears spin on the wall and block the way.',
                    'The red button makes them spin even faster.',
                    'The blue button makes them stop.',
                ],
                ask: 'Which button do you push?',
                choices: [
                    { text: 'The red button', fx: 'clank', oops: 'The gears spin even faster! CLANK, CLANK, CLANK!' },
                    { text: 'The blue button', ok: true },
                    { text: 'No button. Just squeeze past the gears.', fx: 'clank', oops: 'CLANK! The spinning gears bump you back.' },
                ],
                proof: 2,
                keys: ['blue button makes them stop'],
                win: 'Click! The gears stop, and you walk right into the toy room.',
            },
        ],
    },

    {
        id: 'glitch-7', kind: 'glitch', tier: 2, title: 'The Lost Puppy',
        cards: [
            'On the way home from school, Jada heard a puppy crying.',
            'She found it shivering behind a trash can.',
            'Jada read the tag on its collar and saw a phone number.',
            'Her mom called the number, and a boy came running down the street.',
            'He hugged his puppy and said thank you about a hundred times.',
        ],
        clues: [['heard a puppy crying'], ['found it shivering'], ['read the tag'], ['called the number'], ['hugged his puppy']],
        bug: 'Jada likes to paint pictures of flowers.',
        topic: 'Jada helping a lost puppy',
    },

    {
        id: 'scene-8', kind: 'scene', tier: 2, title: 'Clean-Up Time',
        room: 'bedroom',
        story: [
            'Ruby had to clean up her room before she could play.',
            'She tossed her pink sock into the toy box.',
            'She put the yellow ball on the shelf.',
            'Her dog, Biscuit, curled up on the rug to watch.',
            'The green sock was hiding under the bed, so she left it there.',
        ],
        goals: [
            { prop: 'sock-pink', spots: ['box-in'], proof: 1, keys: ['pink sock', 'into the toy box'] },
            { prop: 'ball-yellow', spots: ['shelf-on'], proof: 2, keys: ['yellow ball', 'on the shelf'] },
            { prop: 'dog', spots: ['rug-on'], proof: 3, keys: ['dog', 'on the rug'] },
            { prop: 'sock-green', spots: ['bed-under'], proof: 4, keys: ['green sock', 'under the bed'] },
        ],
        tray: ['sock-green', 'ball-yellow', 'cat', 'sock-pink', 'dog', 'ball-red', 'sock-blue'],
    },

    {
        id: 'liar-8', kind: 'liar', tier: 2, title: 'The Last Slice',
        story: [
            'Dad made a pizza and left the last slice on the kitchen table.',
            'Coco Cat played the piano from lunch until dinner.',
            'Rosa Raccoon went to the store with Mom after lunch.',
            'Duke Dog stayed home and napped under the table.',
            'At dinner, the slice was gone and Duke had cheese on his nose.',
        ],
        suspects: [
            { who: 'coco', says: 'I played the piano all afternoon.', backs: 1 },
            { who: 'duke', says: 'I was at the park all afternoon.' },
            { who: 'rosa', says: 'I went to the store with Mom.', backs: 2 },
        ],
        liar: 1,
        proof: [3],
        keys: ['stayed home'],
        why: 'Duke said he was at the park. But the story says Duke Dog stayed home and napped under the table!',
    },

    {
        id: 'trap-8', kind: 'trap', tier: 2, title: 'The Ice Cave',
        rooms: [
            {
                name: 'The Napping Bear', art: 'bear',
                story: [
                    'A polar bear is napping at the door of the ice cave.',
                    'He sleeps all day and wakes up as soon as it gets dark.',
                    'The sun is going down right now.',
                ],
                ask: 'What should you do?',
                choices: [
                    { text: 'Wait until dark, then sneak past', fx: 'hug', oops: 'It got dark, and he woke up! SLURP! A giant bear hug!' },
                    { text: 'Sneak past right now', ok: true },
                    { text: 'Take a nap until he wakes up', fx: 'hug', oops: 'You both woke up at the same time. SLURP! A giant bear hug!' },
                ],
                proof: 1,
                keys: ['wakes up as soon as it gets dark'],
                win: 'You tiptoe past while he snores. Just in time!',
            },
            {
                name: 'The Slippery Bridge', art: 'bridge',
                story: [
                    'An ice bridge goes over a cold river.',
                    'The ice is so slippery that anyone who walks on it slides right off.',
                    'If you ring the bell first, the ice turns into soft, crunchy snow.',
                ],
                ask: 'How do you cross the bridge?',
                choices: [
                    { text: 'Walk across, then ring the bell', fx: 'splash', oops: 'Whoosh! The ice was still slippery. SPLASH! Brrr!' },
                    { text: 'Ring the bell, then walk across', ok: true },
                    { text: 'Run across really fast', fx: 'splash', oops: 'Whoosh! You slid right off the slippery ice. SPLASH! Brrr!' },
                ],
                proof: 2,
                keys: ['ring the bell first'],
                win: 'DING! The ice turns to snow, and you crunch right across.',
            },
        ],
    },

    {
        id: 'glitch-8', kind: 'glitch', tier: 2, title: 'Grandpa\'s Pancakes',
        cards: [
            'Grandpa cracked two eggs into a big bowl.',
            'He stirred in milk and flour until the batter was smooth.',
            'Then he poured a scoop of batter into the hot pan.',
            'When bubbles popped on top, he flipped the pancake high into the air.',
            'It came down and landed right on top of his head!',
        ],
        clues: [['cracked two eggs'], ['stirred in milk and flour'], ['poured a scoop of batter'], ['When bubbles popped'], ['landed right on top of his head']],
        bug: 'The clock on the kitchen wall was shaped like a cat.',
        topic: 'Grandpa making pancakes',
    },
];

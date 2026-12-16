/*
 * The words Switching Yard spells with lettered cars (see switching-yard-engine.js).
 *
 * A word card needs as many cars as the word has letters, so 3-letter words come first, then 4,
 * then 5 as the yard grows. Each length has an easy list and a harder one: easy words sound out
 * letter by letter, harder ones have vowel teams, magic E, silent letters and sight words. A
 * player gets each list in their own shuffled order and sees every word once before any comes
 * back, so keep the lists long. Every word is recorded (tools/voices/make_voices.py), so after
 * changing a list run that script again.
 *
 * tools/switching-yard-check.js checks each word's length, that no word is in two lists, and
 * that only a-z is used.
 */
window.SWITCHING_YARD_WORDS = {
    3: {
        easy: [
            'bat', 'bed', 'big', 'box', 'bud', 'bug', 'bun', 'bus', 'cab', 'can', 'cap', 'cat', 'cob',
            'cot', 'cub', 'cup', 'cut', 'dad', 'den', 'dig', 'dip', 'dog', 'dot', 'fan', 'fig', 'fin',
            'fit', 'fix', 'fox', 'fun', 'gap', 'gum', 'hat', 'hen', 'hid', 'hip', 'hit', 'hop', 'hot',
            'hug', 'hum', 'hut', 'jam', 'jet', 'jog', 'jug', 'kid', 'kit', 'lap', 'leg', 'lid', 'lip',
            'log', 'map', 'mat', 'men', 'mix', 'mom', 'mop', 'mud', 'mug', 'nap', 'net', 'nod', 'nut',
            'pan', 'pen', 'pet', 'pig', 'pin', 'pod', 'pop', 'pot', 'pup', 'rag', 'ram', 'rat', 'red',
            'rib', 'rod', 'rug', 'run', 'sad', 'sat', 'sip', 'six', 'sun', 'tab', 'tag', 'tan', 'tap',
            'ten', 'tin', 'tip', 'top', 'tub', 'tug', 'van', 'vet', 'wag', 'web', 'wet', 'wig', 'win',
            'yak', 'yam', 'yes', 'zip',
        ],
        hard: [
            'sky', 'fly', 'dry', 'cry', 'try', 'shy', 'why', 'spy', 'fry', 'owl', 'cow', 'how', 'now',
            'wow', 'bow', 'low', 'row', 'mow', 'toy', 'boy', 'joy', 'day', 'hay', 'pay', 'ray', 'say',
            'way', 'key', 'bee', 'see', 'tea', 'sea', 'pea', 'zoo', 'too', 'moo', 'boo', 'new', 'few',
            'dew', 'pie', 'tie', 'toe', 'egg', 'ice', 'eye', 'age', 'ate', 'use', 'air', 'ear', 'eat',
            'oak', 'oat', 'out', 'our', 'ant', 'ape', 'arm', 'art', 'car', 'far', 'jar', 'her', 'fur',
            'elf', 'ink', 'off', 'add', 'all', 'old', 'saw', 'paw', 'jaw', 'raw', 'two', 'who', 'ski',
            'the', 'she', 'one',
        ],
    },
    4: {
        easy: [
            'frog', 'ship', 'duck', 'fish', 'crab', 'drum', 'flag', 'sled', 'nest', 'milk', 'jump',
            'hand', 'lamp', 'tent', 'bell', 'doll', 'ball', 'wall', 'hill', 'shop', 'chip', 'chop',
            'chin', 'bath', 'path', 'moth', 'with', 'that', 'this', 'then', 'when', 'wish', 'dish',
            'cash', 'bush', 'rush', 'shed', 'clap', 'clip', 'plum', 'plan', 'plug', 'slip', 'snap',
            'spin', 'spot', 'step', 'stop', 'swim', 'trip', 'twin', 'grab', 'grin', 'drip', 'drop',
            'crib', 'glad', 'belt', 'gift', 'help', 'lift', 'list', 'last', 'fast', 'mask', 'desk',
            'sock', 'rock', 'kick', 'pack', 'neck', 'lock', 'luck', 'back', 'pond', 'bend', 'hunt',
            'mint', 'sand', 'wind', 'bunk', 'sink', 'pink', 'junk', 'honk', 'tusk', 'raft', 'golf',
            'fizz', 'buzz', 'jazz', 'quiz', 'yell', 'ring', 'king', 'wing', 'sing', 'song', 'long',
            'much', 'such', 'rich', 'fell', 'well',
        ],
        hard: [
            'cake', 'kite', 'bike', 'rope', 'cute', 'home', 'bone', 'game', 'lake', 'name', 'ride',
            'hide', 'five', 'nine', 'line', 'time', 'tube', 'mule', 'note', 'wave', 'gate', 'rain',
            'tail', 'mail', 'boat', 'coat', 'road', 'goat', 'soap', 'seed', 'feet', 'tree', 'read',
            'meat', 'leaf', 'team', 'moon', 'food', 'pool', 'book', 'cook', 'look', 'wood', 'foot',
            'room', 'star', 'park', 'card', 'yard', 'barn', 'farm', 'bird', 'girl', 'corn', 'fork',
            'horn', 'turn', 'fern', 'loud', 'town', 'down', 'snow', 'blow', 'glow', 'grow', 'show',
            'play', 'stay', 'gray', 'coin', 'boil', 'oink', 'knee', 'know', 'knot', 'lamb', 'comb',
            'wrap', 'high', 'blue', 'glue', 'true', 'flew', 'grew', 'chew', 'drew', 'cube', 'huge',
            'page', 'cage', 'rice', 'nice', 'face', 'race', 'kind', 'wild', 'gold', 'cold', 'toad',
            'shoe', 'door', 'four', 'your', 'said', 'have', 'give', 'were', 'done', 'once', 'they',
            'what', 'come', 'some', 'many', 'very', 'love', 'ahoy', 'toot', 'zoom',
        ],
    },
    5: {
        easy: [
            'train', 'plant', 'truck', 'brick', 'chick', 'clock', 'crash', 'drink', 'dress', 'frost',
            'grass', 'stamp', 'stump', 'trunk', 'skunk', 'crust', 'twist', 'blend', 'black', 'stack',
            'track', 'snack', 'quick', 'check', 'cliff', 'sniff', 'shell', 'smell', 'spell', 'still',
            'skill', 'cloth', 'sloth', 'think', 'thank', 'stick', 'block', 'flock', 'plush', 'brush',
            'crush', 'lunch', 'bunch', 'ranch', 'bench', 'pinch', 'catch', 'match', 'patch', 'fetch',
            'chest', 'chimp', 'champ', 'grill', 'drill', 'spend', 'blast', 'crisp', 'scrub', 'strap',
            'strip', 'print', 'stand', 'grand', 'blank', 'plank', 'crank', 'sting', 'swing', 'thing',
            'bring', 'cling', 'flash', 'fresh', 'slept', 'swept', 'glass', 'class', 'cross', 'floss',
            'smash', 'trash', 'shrub', 'scrap', 'split', 'splat', 'thick', 'chunk', 'crack', 'quack',
            'pluck', 'cramp', 'clamp', 'blimp', 'stomp', 'spill', 'trick', 'click', 'shift', 'swift',
            'drums', 'frogs', 'ducks',
        ],
        hard: [
            'snake', 'horse', 'house', 'mouse', 'cloud', 'ghost', 'queen', 'sheep', 'sleep', 'teeth',
            'beach', 'peach', 'dream', 'cream', 'green', 'sweet', 'smile', 'slide', 'plane', 'skate',
            'shape', 'grape', 'whale', 'white', 'stone', 'globe', 'flute', 'juice', 'music', 'paint',
            'chair', 'stair', 'heart', 'shark', 'start', 'smart', 'storm', 'north', 'shirt', 'skirt',
            'first', 'third', 'earth', 'learn', 'world', 'light', 'night', 'right', 'write', 'wrong',
            'climb', 'thumb', 'laugh', 'eight', 'young', 'touch', 'happy', 'funny', 'puppy', 'bunny',
            'honey', 'money', 'pizza', 'robot', 'tiger', 'zebra', 'panda', 'koala', 'camel', 'llama',
            'otter', 'eagle', 'goose', 'moose', 'squid', 'crown', 'clown', 'brown', 'towel', 'round',
            'sound', 'mouth', 'south', 'toast', 'float', 'throw', 'apple', 'lemon', 'melon', 'mango',
            'berry', 'bread', 'sugar', 'salad', 'pasta', 'candy', 'water', 'river', 'ocean', 'field',
            'comet', 'space', 'orbit', 'magic', 'piano', 'ruler', 'paper', 'tooth', 'spoon', 'broom',
            'wheel', 'steam', 'coach', 'cargo', 'crane', 'wagon',
        ],
    },
};

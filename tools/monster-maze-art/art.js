/*
 * Draws Monster Maze's monsters, mystery box and app icon as SVG (see render.html and
 * render.sh, which turn them into the PNGs in resources/img/monster-maze/).
 *
 * Every monster is built from the same parts, so they look like one collectible series: a
 * body shape, feet, little arms, eyes, a mouth, cheeks and a special feature or two. All of
 * them are original characters.
 */
(function () {
    const INK = '#2b1d2e';
    const MOUTH = '#5a1f2e';
    const TONGUE = '#ff6f91';

    function shade(hex, amount) {
        const n = parseInt(hex.slice(1), 16);
        const channel = shift => Math.max(0, Math.min(255, ((n >> shift) & 255) + amount));
        return '#' + [16, 8, 0].map(shift => channel(shift).toString(16).padStart(2, '0')).join('');
    }

    // How each monster looks. face is the height of the eyes.
    const ART = {
        bloop: { color: '#4da3ff', body: 'round', face: 265, eyes: 'big', mouth: 'smile', extras: ['antenna'], belly: true },
        mossy: { color: '#5cc76a', body: 'fuzzy', face: 275, eyes: 'happy', mouth: 'open', extras: ['leaf'] },
        puddle: { color: '#3cc7c0', body: 'drop', face: 300, eyes: 'big', mouth: 'open', extras: ['freckles'] },
        gumdrop: { color: '#ff7eb6', body: 'dome', face: 290, eyes: 'big', mouth: 'cat', extras: ['sugar'] },
        tater: { color: '#d9a86c', body: 'potato', face: 280, eyes: 'big', mouth: 'tooth', extras: ['sprout', 'spots'] },
        fizz: { color: '#ff9a3c', body: 'round', face: 280, eyes: 'wink', mouth: 'grin', extras: ['bubbles'] },
        wobble: { color: '#ffd84a', body: 'cube', face: 280, eyes: 'big', mouth: 'o', extras: ['jelly'] },
        snooze: { color: '#a98bff', body: 'pear', face: 300, eyes: 'sleepy', mouth: 'smile', extras: ['nightcap'], belly: true },
        twinkle: { color: '#ffc93c', body: 'star', face: 285, eyes: 'big', mouth: 'smile', extras: ['sparkles'], arms: false },
        puff: { color: '#f2f4ff', body: 'cloud', face: 300, eyes: 'happy', mouth: 'open', extras: ['wings'], arms: false, outline: '#8d93b8' },
        chomp: { color: '#ff5a5a', body: 'round', face: 240, eyes: 'big', mouth: 'chomp', extras: ['horns'] },
        prism: { color: '#b48cff', body: 'gem', face: 280, eyes: 'big', mouth: 'smile', extras: ['crown', 'sparkles'], arms: false, rainbow: true },

        // Under the Sea
        splish: { color: '#3cc7e0', body: 'drop', face: 300, eyes: 'big', mouth: 'open', extras: ['fins'], arms: false },
        shelly: { color: '#ff8fb1', body: 'dome', face: 295, eyes: 'big', mouth: 'cat', extras: ['shell'] },
        glub: { color: '#4d7cff', body: 'round', face: 270, eyes: 'big', mouth: 'o', extras: ['snorkel'] },
        coral: { color: '#ff7a5c', body: 'potato', face: 285, eyes: 'happy', mouth: 'grin', extras: ['starfish', 'spots'] },
        squiddle: { color: '#a66bff', body: 'pear', face: 285, eyes: 'wink', mouth: 'smile', extras: ['tentacles'], arms: false, feet: false },
        pearlie: { color: '#f4f0ff', body: 'round', face: 285, eyes: 'big', mouth: 'smile', extras: ['crown', 'sparkles'], outline: '#8b7fb8',
            gradient: ['#ffffff', '#ffe0f0', '#d4f0ff', '#ecdcff'] },

        // Snowy Peaks
        flurry: { color: '#f4f8ff', body: 'fuzzy', face: 280, eyes: 'happy', mouth: 'open', extras: ['earmuffs'], outline: '#7d93b8' },
        shiver: { color: '#8fdcff', body: 'cube', face: 285, eyes: 'big', mouth: 'o', extras: ['snowcap'] },
        mitten: { color: '#ff5a6e', body: 'round', face: 262, eyes: 'big', mouth: 'smile', extras: ['scarf'] },
        cocoa: { color: '#a0673e', body: 'dome', face: 300, eyes: 'happy', mouth: 'smile', extras: ['marshmallows'], belly: true },
        yodel: { color: '#e8eefc', body: 'pear', face: 285, eyes: 'big', mouth: 'grin', extras: ['horns', 'snowcap'], outline: '#6d7fa8' },
        lumi: { color: '#7ef0c8', body: 'drop', face: 305, eyes: 'big', mouth: 'smile', extras: ['crown', 'sparkles'],
            gradient: ['#9bf5d6', '#5cc7ff', '#a98bff', '#ff8fd0'] },

        // Jungle
        mango: { color: '#ffb03c', body: 'pear', face: 290, eyes: 'big', mouth: 'grin', extras: ['leaf', 'freckles'] },
        fern: { color: '#4fbf6a', body: 'dome', face: 295, eyes: 'happy', mouth: 'smile', extras: ['fronds'] },
        bongo: { color: '#9a6a44', body: 'round', face: 275, eyes: 'big', mouth: 'tooth', extras: ['monkeyears'], belly: true },
        tigo: { color: '#ff9a2e', body: 'round', face: 272, eyes: 'big', mouth: 'cat', extras: ['stripes'] },
        petal: { color: '#ff7ec8', body: 'fuzzy', face: 285, eyes: 'big', mouth: 'open', extras: ['flower'] },
        jade: { color: '#2fd08a', body: 'cube', face: 285, eyes: 'big', mouth: 'smile', extras: ['crown', 'sparkles'],
            gradient: ['#c4ffe0', '#3ddc94', '#ffe066', '#22a870'] },

        // Desert
        prickle: { color: '#5cb85c', body: 'pear', face: 290, eyes: 'big', mouth: 'smile', extras: ['prickles', 'flower'] },
        dusty: { color: '#e0b77a', body: 'round', face: 290, eyes: 'happy', mouth: 'smile', extras: ['sunhat'] },
        sunny: { color: '#ffd23f', body: 'dome', face: 295, eyes: 'big', mouth: 'grin', extras: ['shades'] },
        scoot: { color: '#f0c48a', body: 'potato', face: 285, eyes: 'big', mouth: 'cat', extras: ['bigears'], belly: true },
        mirage: { color: '#b48cff', body: 'drop', face: 305, eyes: 'wink', mouth: 'open', extras: ['sparkles', 'freckles'] },
        goldie: { color: '#ffcc33', body: 'round', face: 280, eyes: 'big', mouth: 'grin', extras: ['crown', 'sparkles'], outline: '#9c6a00',
            gradient: ['#fff3a8', '#ffcc33', '#ff9f1c', '#ffe066'] },

        // Volcano
        toasty: { color: '#ff6a3c', body: 'drop', face: 305, eyes: 'big', mouth: 'smile', extras: ['flame'] },
        pebble: { color: '#9b8f9e', body: 'potato', face: 285, eyes: 'sleepy', mouth: 'smile', extras: ['spots'] },
        sizzle: { color: '#ff7b2e', body: 'cube', face: 280, eyes: 'big', mouth: 'fangs', extras: ['horns'] },
        cinder: { color: '#5a4470', body: 'fuzzy', face: 280, eyes: 'big', mouth: 'o', extras: ['embers'] },
        flicker: { color: '#ffb02e', body: 'pear', face: 290, eyes: 'wink', mouth: 'grin', extras: ['flame', 'embers'] },
        magmo: { color: '#ff5a1f', body: 'dome', face: 295, eyes: 'big', mouth: 'grin', extras: ['crown', 'embers'], outline: '#8a1f0a',
            gradient: ['#ffe14d', '#ff9a1f', '#ff4d1f', '#d6362c'] },

        // Outer Space
        zorp: { color: '#7ed957', body: 'round', face: 280, eyes: 'three', mouth: 'smile', extras: ['antennae'] },
        comet: { color: '#4da3ff', body: 'drop', face: 305, eyes: 'big', mouth: 'open', extras: ['comettail'] },
        nova: { color: '#c58bff', body: 'cube', face: 285, eyes: 'big', mouth: 'grin', extras: ['helmet'] },
        orbit: { color: '#ff9a5c', body: 'round', face: 275, eyes: 'happy', mouth: 'o', extras: ['ring'] },
        oggle: { color: '#3cc7c0', body: 'pear', face: 280, eyes: 'cyclops', mouth: 'smile', extras: ['antenna', 'spots'] },
        stardust: { color: '#9b7bff', body: 'cloud', face: 300, eyes: 'big', mouth: 'smile', extras: ['crown', 'sparkles'], arms: false,
            gradient: ['#9b7bff', '#ff8fd0', '#7cc8ff', '#b48cff'] },

        // Rainbow
        drizzle: { color: '#8fd3ff', body: 'dome', face: 295, eyes: 'happy', mouth: 'smile', extras: ['arc'] },
        gleam: { color: '#ffb3e0', body: 'round', face: 272, eyes: 'big', mouth: 'cat', extras: ['sparkles', 'sugar'] },
        doodle: { color: '#ffe066', body: 'potato', face: 285, eyes: 'wink', mouth: 'grin', extras: ['hearts'] },
        lolly: { color: '#a98bff', body: 'drop', face: 300, eyes: 'big', mouth: 'smile', extras: ['swirl'] },
        twirl: { color: '#fff4fb', body: 'round', face: 285, eyes: 'big', mouth: 'smile', extras: ['horn', 'sparkles'], outline: '#b48cc8' },
        spectra: { color: '#ff8fc8', body: 'fuzzy', face: 285, eyes: 'big', mouth: 'open', extras: ['wings', 'crown', 'sparkles'], rainbow: true },
    };

    // The same drawing flipped left to right, for parts on both sides
    const mirrored = svg => `<g transform="translate(512 0) scale(-1 1)">${svg}</g>`;

    function heart(x, y, s, color) {
        return `<path d="M${x},${y + s * 0.9} C${x - s * 1.4},${y} ${x - s * 0.7},${y - s} ${x},${y - s * 0.35}
            C${x + s * 0.7},${y - s} ${x + s * 1.4},${y} ${x},${y + s * 0.9} Z" fill="${color}"/>`;
    }

    // ---------- Body shapes (each is a list of SVG shapes that together make the outline) ----------

    function fuzzyCircle(cx, cy, r, bumps) {
        const point = (i, radius) => {
            const a = i / bumps * Math.PI * 2 - Math.PI / 2;
            return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius].map(n => n.toFixed(1));
        };
        let d = 'M' + point(0, r).join(',');
        for (let i = 0; i < bumps; i++) {
            d += ' Q' + point(i + 0.5, r * 1.13).join(',') + ' ' + point(i + 1, r).join(',');
        }
        return `<path d="${d} Z"/>`;
    }

    function roundedStar(cx, cy, outer, inner) {
        const pts = [];
        for (let i = 0; i < 10; i++) {
            const a = i / 10 * Math.PI * 2 - Math.PI / 2;
            const r = i % 2 ? inner : outer;
            pts.push((cx + Math.cos(a) * r).toFixed(1) + ',' + (cy + Math.sin(a) * r).toFixed(1));
        }
        return pts.join(' ');
    }

    const BODIES = {
        round: () => ['<ellipse cx="256" cy="292" rx="150" ry="140"/>'],
        fuzzy: () => [fuzzyCircle(256, 292, 138, 16)],
        drop: () => ['<path d="M256,112 C300,186 404,236 404,322 C404,398 338,444 256,444 C174,444 108,398 108,322 C108,236 212,186 256,112 Z"/>'],
        dome: () => ['<path d="M102,420 C102,262 164,146 256,146 C348,146 410,262 410,420 Q410,442 388,442 L124,442 Q102,442 102,420 Z"/>'],
        potato: () => ['<path d="M108,300 C102,214 190,162 272,168 C362,174 424,232 412,314 C402,394 330,436 248,432 C160,428 114,382 108,300 Z"/>'],
        cube: () => ['<rect x="114" y="160" width="284" height="276" rx="78"/>'],
        pear: () => ['<path d="M256,140 C318,140 338,206 358,252 C402,296 414,350 404,392 C394,434 330,446 256,446 C182,446 118,434 108,392 C98,350 110,296 154,252 C174,206 194,140 256,140 Z"/>'],
        star: () => [`<polygon points="${roundedStar(256, 292, 178, 92)}" stroke-linejoin="round" stroke-width="56"/>`],
        cloud: () => [
            '<circle cx="176" cy="312" r="88"/>', '<circle cx="256" cy="250" r="106"/>', '<circle cx="338" cy="310" r="88"/>',
            '<circle cx="256" cy="344" r="104"/>', '<circle cx="146" cy="372" r="62"/>', '<circle cx="366" cy="372" r="62"/>',
        ],
        gem: () => ['<polygon points="256,128 392,206 392,370 256,448 120,370 120,206" stroke-linejoin="round" stroke-width="30"/>'],
    };

    // ---------- Faces ----------

    function eyes(style, y) {
        const big = (x, s = 1, dy = 0) => `
            <ellipse cx="${x}" cy="${y + dy}" rx="${27 * s}" ry="${33 * s}" fill="${INK}"/>
            <circle cx="${x - 9 * s}" cy="${y + dy - 13 * s}" r="${10 * s}" fill="#fff"/>
            <circle cx="${x + 9 * s}" cy="${y + dy + 11 * s}" r="${5 * s}" fill="#fff"/>`;
        if (style === 'three') {
            return big(184, 0.8, 6) + big(256, 0.85, -14) + big(328, 0.8, 6);
        }
        if (style === 'cyclops') {
            return `<circle cx="256" cy="${y}" r="56" fill="#fff" stroke="${INK}" stroke-width="9"/>
                <circle cx="256" cy="${y + 6}" r="32" fill="#7a4fd0"/>
                <circle cx="256" cy="${y + 6}" r="18" fill="${INK}"/>
                <circle cx="244" cy="${y - 6}" r="9" fill="#fff"/>`;
        }
        const happy = x => `<path d="M${x - 24},${y + 8} Q${x},${y - 22} ${x + 24},${y + 8}" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>`;
        const closed = x => `<path d="M${x - 24},${y - 4} Q${x},${y + 18} ${x + 24},${y - 4}" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>`;
        const [left, right] = [204, 308];
        switch (style) {
            case 'happy': return happy(left) + happy(right);
            case 'sleepy': return closed(left) + closed(right);
            case 'wink': return big(left) + happy(right);
            default: return big(left) + big(right);
        }
    }

    function mouth(style, y) {
        switch (style) {
            case 'open':
                return `<path d="M226,${y} Q256,${y + 54} 286,${y} Z" fill="${MOUTH}" stroke="${MOUTH}" stroke-width="6" stroke-linejoin="round"/>
                    <ellipse cx="256" cy="${y + 26}" rx="15" ry="9" fill="${TONGUE}"/>`;
            case 'cat':
                return `<path d="M228,${y + 2} Q242,${y + 22} 256,${y + 4} Q270,${y + 22} 284,${y + 2}" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`;
            case 'o':
                return `<ellipse cx="256" cy="${y + 10}" rx="14" ry="17" fill="${MOUTH}"/>`;
            case 'grin':
                return `<path d="M206,${y - 4} Q256,${y + 64} 306,${y - 4} Z" fill="${MOUTH}" stroke="${MOUTH}" stroke-width="8" stroke-linejoin="round"/>
                    <ellipse cx="256" cy="${y + 34}" rx="24" ry="11" fill="${TONGUE}"/>`;
            case 'tooth':
                return `<path d="M222,${y} Q256,${y + 32} 290,${y}" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
                    <rect x="248" y="${y + 13}" width="17" height="17" rx="4" fill="#fff" stroke="${INK}" stroke-width="5"/>`;
            case 'chomp':
                return `<ellipse cx="256" cy="${y + 34}" rx="76" ry="52" fill="${MOUTH}"/>
                    <ellipse cx="256" cy="${y + 62}" rx="44" ry="19" fill="${TONGUE}"/>`;
            case 'fangs':
                return `<path d="M226,${y} Q256,${y + 30} 286,${y}" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
                    <path d="M233,${y + 9} L247,${y + 14} L239,${y + 31} Z M279,${y + 9} L265,${y + 14} L273,${y + 31} Z" fill="#fff" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
            default:
                return `<path d="M226,${y} Q256,${y + 30} 286,${y}" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>`;
        }
    }

    // ---------- Special features ----------

    function sparkle(x, y, r, color) {
        return `<path d="M${x},${y - r} Q${x + r * 0.18},${y - r * 0.18} ${x + r},${y} Q${x + r * 0.18},${y + r * 0.18} ${x},${y + r}
            Q${x - r * 0.18},${y + r * 0.18} ${x - r},${y} Q${x - r * 0.18},${y - r * 0.18} ${x},${y - r} Z" fill="${color}"/>`;
    }

    // Drawn behind the body
    const BEHIND = {
        wings: () => `
            <path d="M118,280 C60,240 30,280 44,320 C24,340 44,376 86,360 C96,380 126,372 132,346 Z" fill="#fff" stroke="#8d93b8" stroke-width="10" stroke-linejoin="round"/>
            <path d="M394,280 C452,240 482,280 468,320 C488,340 468,376 426,360 C416,380 386,372 380,346 Z" fill="#fff" stroke="#8d93b8" stroke-width="10" stroke-linejoin="round"/>`,
        antenna: art => `
            <path d="M262,160 C262,110 300,96 312,66" fill="none" stroke="${shade(art.color, -90)}" stroke-width="12" stroke-linecap="round"/>
            <circle cx="314" cy="60" r="24" fill="#ffe066" stroke="${shade(art.color, -90)}" stroke-width="10"/>
            <circle cx="306" cy="52" r="7" fill="#fff"/>`,
        horns: () => `
            <path d="M168,186 C150,140 160,104 186,90 C196,128 214,150 222,166 Z" fill="#fff3d6" stroke="#7a3b2a" stroke-width="10" stroke-linejoin="round"/>
            <path d="M344,186 C362,140 352,104 326,90 C316,128 298,150 290,166 Z" fill="#fff3d6" stroke="#7a3b2a" stroke-width="10" stroke-linejoin="round"/>`,
        // Fish fins on each side, in place of arms
        fins: (art, outline) => {
            const fin = `<path d="M124,286 C80,240 34,256 38,298 C28,336 70,364 122,336 Z" fill="${shade(art.color, 35)}" stroke="${outline}" stroke-width="11" stroke-linejoin="round"/>
                <path d="M110,296 C88,286 70,288 58,298 M110,318 C88,320 72,328 62,338" fill="none" stroke="${outline}" stroke-width="6" stroke-linecap="round" opacity=".5"/>`;
            return fin + mirrored(fin);
        },
        // Four curly arms underneath, in place of feet
        tentacles: (art, outline) => {
            const arms = ['M170,390 C136,458 88,474 56,444', 'M222,420 C214,486 184,500 150,490'];
            const both = arms.map(d => `<path d="${d}" fill="none" stroke="${outline}" stroke-width="56" stroke-linecap="round"/>`).join('') +
                arms.map(d => `<path d="${d}" fill="none" stroke="${shade(art.color, -12)}" stroke-width="34" stroke-linecap="round"/>`).join('') +
                [[82, 462], [112, 466], [170, 494], [194, 486]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="${shade(art.color, 45)}"/>`).join('');
            return both + mirrored(both);
        },
        monkeyears: (art, outline) => [118, 394].map(x => `
            <circle cx="${x}" cy="236" r="50" fill="${art.color}" stroke="${outline}" stroke-width="11"/>
            <circle cx="${x}" cy="236" r="28" fill="${shade(art.color, 60)}"/>`).join(''),
        // Tall pointy ears, for hearing far across the sand
        bigears: (art, outline) => {
            const ear = `<path d="M180,204 C150,144 128,84 128,36 C178,54 226,110 244,170 Z" fill="${art.color}" stroke="${outline}" stroke-width="11" stroke-linejoin="round"/>
                <path d="M188,178 C170,136 156,98 154,72 C184,88 212,122 226,162 Z" fill="#ffb3c8"/>`;
            return ear + mirrored(ear);
        },
        antennae: art => {
            const one = `<path d="M222,170 C212,122 186,102 172,72" fill="none" stroke="${shade(art.color, -90)}" stroke-width="12" stroke-linecap="round"/>
                <circle cx="170" cy="62" r="22" fill="#ff7eb6" stroke="${shade(art.color, -90)}" stroke-width="10"/>
                <circle cx="163" cy="55" r="6" fill="#fff"/>`;
            return one + mirrored(one);
        },
        fronds: () => [-40, 0, 40].map(angle => `<g transform="rotate(${angle} 256 190)">
            <path d="M256,196 C228,146 232,92 256,52 C280,92 284,146 256,196 Z" fill="#8ee05f" stroke="#2e7d32" stroke-width="9" stroke-linejoin="round"/>
            <path d="M256,170 V78" stroke="#2e7d32" stroke-width="5" stroke-linecap="round"/></g>`).join(''),
        // A flame rising from behind the head: orange outside, yellow inside
        flame: () => `
            <path d="M256,26 C272,72 308,86 324,122 C348,170 322,212 284,218 L228,218 C190,212 164,170 188,122 C200,98 222,94 226,60 C242,80 252,58 256,26 Z" fill="#ff8a1f" stroke="#c43a12" stroke-width="10" stroke-linejoin="round"/>
            <path d="M256,88 C266,116 292,128 296,158 C300,192 282,208 256,208 C230,208 212,192 216,158 C220,136 238,130 242,106 C250,118 254,104 256,88 Z" fill="#ffe14d"/>`,
        // A streaky tail flying out behind
        comettail: () => `
            <path d="M176,236 C132,190 84,130 30,84 C100,104 160,140 214,190 Z" fill="#ffe066" stroke="#e0a000" stroke-width="9" stroke-linejoin="round"/>
            <path d="M146,292 C102,268 60,240 18,222 C80,216 134,232 180,256 Z" fill="#ffc2ec" stroke="#e05aa8" stroke-width="9" stroke-linejoin="round"/>
            <path d="M214,186 C196,150 176,110 156,70 C200,92 232,126 252,166 Z" fill="#b8ecff" stroke="#3a9bd6" stroke-width="9" stroke-linejoin="round"/>
            ${sparkle(56, 120, 16, '#fff')}${sparkle(40, 236, 12, '#fff')}`,
        // A rainbow arching over the head
        arc: () => ['#ff5f8f', '#ffa53c', '#ffd83c', '#5cc76a', '#4da3ff', '#a98bff'].map((color, i) => {
            const r = 196 - i * 15;
            return `<path d="M${256 - r},302 A${r},${r} 0 0 1 ${256 + r},302" fill="none" stroke="${color}" stroke-width="16"/>`;
        }).join(''),
        // The back half of a planet's ring (the front half is drawn over the body)
        ring: (art, outline) => `<g transform="rotate(-14 256 322)">
            <path d="M36,322 A220,58 0 0 1 476,322" fill="none" stroke="${outline}" stroke-width="40" stroke-linecap="round"/>
            <path d="M36,322 A220,58 0 0 1 476,322" fill="none" stroke="#ffd36b" stroke-width="20" stroke-linecap="round"/></g>`,
    };

    // Drawn on top of the body
    const ON_TOP = {
        leaf: () => `
            <path d="M256,158 C252,138 250,124 256,112" fill="none" stroke="#2e7d32" stroke-width="10" stroke-linecap="round"/>
            <path d="M256,116 C236,72 262,46 312,40 C318,90 296,118 256,116 Z" fill="#7ed957" stroke="#2e7d32" stroke-width="9" stroke-linejoin="round"/>
            <path d="M262,108 C276,88 290,70 304,52" fill="none" stroke="#2e7d32" stroke-width="5" stroke-linecap="round"/>`,
        sprout: () => `
            <path d="M262,172 C262,150 262,138 262,128" fill="none" stroke="#2e7d32" stroke-width="10" stroke-linecap="round"/>
            <path d="M262,132 C238,104 206,108 196,124 C218,144 244,144 262,132 Z" fill="#7ed957" stroke="#2e7d32" stroke-width="8" stroke-linejoin="round"/>
            <path d="M262,132 C282,100 316,100 326,116 C306,140 280,144 262,132 Z" fill="#7ed957" stroke="#2e7d32" stroke-width="8" stroke-linejoin="round"/>`,
        freckles: art => [[146, 316], [162, 330], [140, 334], [366, 316], [350, 330], [372, 334]]
            .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.5" fill="${shade(art.color, -70)}"/>`).join(''),
        sugar: () => [[160, 230], [214, 190], [300, 186], [352, 226], [140, 330], [372, 330], [180, 404], [334, 404], [256, 418], [236, 166], [388, 282], [122, 280]]
            .map(([x, y], i) => `<rect x="${x - 7}" y="${y - 7}" width="14" height="14" rx="4" fill="#fff" opacity=".9" transform="rotate(${i * 23} ${x} ${y})"/>`).join(''),
        spots: art => `
            <ellipse cx="150" cy="248" rx="18" ry="13" fill="${shade(art.color, -45)}" opacity=".6"/>
            <ellipse cx="376" cy="380" rx="22" ry="15" fill="${shade(art.color, -45)}" opacity=".6"/>
            <ellipse cx="340" cy="222" rx="12" ry="9" fill="${shade(art.color, -45)}" opacity=".6"/>`,
        bubbles: art => [[196, 172, 32], [246, 146, 40], [302, 150, 34], [342, 182, 25], [158, 204, 20]]
            .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${shade(art.color, 45)}" stroke="${shade(art.color, -90)}" stroke-width="10"/>
                <circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.22}" fill="#fff"/>`).join(''),
        jelly: () => `
            <rect x="146" y="186" width="66" height="30" rx="15" fill="#fff" opacity=".75"/>
            <circle cx="238" cy="201" r="11" fill="#fff" opacity=".75"/>
            <path d="M374,330 Q378,380 344,404" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".55"/>`,
        nightcap: () => `
            <path d="M150,214 C170,150 230,128 300,136 C350,120 392,96 408,60 C430,110 410,170 372,206 C300,180 220,186 150,214 Z" fill="#5b6cff" stroke="#2b2f7a" stroke-width="10" stroke-linejoin="round"/>
            <path d="M208,176 C226,170 246,166 266,165 M318,146 C332,140 346,132 358,122" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".85"/>
            <path d="M150,214 C220,186 300,180 372,206 L366,230 C296,206 222,210 156,238 Z" fill="#fff" stroke="#2b2f7a" stroke-width="9" stroke-linejoin="round"/>
            <circle cx="410" cy="56" r="24" fill="#fff" stroke="#2b2f7a" stroke-width="9"/>
            <text x="404" y="270" font-family="Arial Rounded MT Bold, Arial, sans-serif" font-weight="bold" font-size="34" fill="#5b6cff">z</text>
            <text x="428" y="236" font-family="Arial Rounded MT Bold, Arial, sans-serif" font-weight="bold" font-size="26" fill="#5b6cff">z</text>`,
        sparkles: () => sparkle(88, 150, 30, '#ffe066') + sparkle(432, 186, 24, '#fff') + sparkle(424, 420, 20, '#ffe066') + sparkle(80, 400, 16, '#fff'),
        crown: () => `
            <path d="M196,150 L184,82 L224,112 L256,66 L288,112 L328,82 L316,150 Z" fill="#ffd23f" stroke="#a86b00" stroke-width="10" stroke-linejoin="round"/>
            <circle cx="256" cy="120" r="12" fill="#ff5ab0" stroke="#a86b00" stroke-width="5"/>
            <circle cx="214" cy="132" r="8" fill="#4dd0ff"/>
            <circle cx="298" cy="132" r="8" fill="#7ed957"/>`,
        // A scallop shell worn like a hat, with a pearl
        shell: () => `
            <path d="M256,200 L180,156 Q176,128 196,116 Q206,96 228,96 Q242,82 256,84 Q270,82 284,96 Q306,96 316,116 Q336,128 332,156 Z" fill="#ffd8e4" stroke="#c2547a" stroke-width="9" stroke-linejoin="round"/>
            <path d="M256,198 L198,120 M256,198 L228,100 M256,198 V90 M256,198 L284,100 M256,198 L314,120" fill="none" stroke="#c2547a" stroke-width="5" stroke-linecap="round" opacity=".7"/>
            <circle cx="256" cy="186" r="13" fill="#fff" stroke="#c2547a" stroke-width="5"/>`,
        starfish: () => `<polygon points="${roundedStar(338, 176, 48, 21)}" fill="#ffb03c" stroke="#c4501f" stroke-width="9" stroke-linejoin="round"/>
            ${[[338, 150], [362, 168], [352, 196], [324, 196], [314, 168]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="#fff3d6"/>`).join('')}`,
        // A diving mask over the eyes, and a snorkel
        snorkel: art => `
            <rect x="156" y="${art.face - 50}" width="200" height="100" rx="46" fill="#d8f6ff" fill-opacity=".35" stroke="#1f6fb0" stroke-width="10"/>
            <ellipse cx="192" cy="${art.face - 26}" rx="17" ry="9" fill="#fff" opacity=".75"/>
            <path d="M356,${art.face} C400,${art.face} 402,${art.face - 90} 394,${art.face - 156}" fill="none" stroke="#1f6fb0" stroke-width="30" stroke-linecap="round"/>
            <path d="M356,${art.face} C400,${art.face} 402,${art.face - 90} 394,${art.face - 156}" fill="none" stroke="#ffd23f" stroke-width="15" stroke-linecap="round"/>`,
        stripes: art => {
            const ink = `fill="none" stroke="${shade(art.color, -85)}" stroke-width="14" stroke-linecap="round"`;
            const side = `<path d="M110,262 Q150,266 168,244" ${ink}/><path d="M106,314 Q148,316 164,294" ${ink}/><path d="M116,370 Q152,368 168,346" ${ink}/>`;
            return side + mirrored(side) + `<path d="M228,162 Q240,182 232,198 M256,156 V194 M284,162 Q272,182 280,198" ${ink}/>`;
        },
        earmuffs: () => {
            const muff = fuzzyCircle(128, 266, 40, 11).replace('/>', ' fill="#ff8fc8" stroke="#b3427f" stroke-width="9"/>');
            return `<path d="M130,256 C128,118 384,118 382,256" fill="none" stroke="#7a3fa0" stroke-width="16" stroke-linecap="round"/>` + muff + mirrored(muff);
        },
        // A cap of snow with drips along its edge
        snowcap: () => `
            <path d="M144,208 C150,150 204,124 256,124 C308,124 362,150 368,208 C352,224 338,206 320,218 C308,240 292,216 276,228 C264,246 248,226 236,234 C220,244 206,220 192,228 C176,238 160,224 144,208 Z" fill="#fff" stroke="#8fb3d9" stroke-width="9" stroke-linejoin="round"/>
            <ellipse cx="206" cy="156" rx="26" ry="10" fill="#d8ecff"/>`,
        scarf: art => {
            const y = art.face + 98;
            return `<path d="M118,${y - 6} Q256,${y + 40} 394,${y - 6} L392,${y + 30} Q256,${y + 76} 120,${y + 30} Z" fill="#4dc3ff" stroke="#1a6c9c" stroke-width="9" stroke-linejoin="round"/>
                <path d="M298,${y + 40} L318,${y + 118} L358,${y + 108} L336,${y + 28} Z" fill="#4dc3ff" stroke="#1a6c9c" stroke-width="9" stroke-linejoin="round"/>
                <path d="M170,${y + 18} L182,${y + 52} M220,${y + 28} L228,${y + 62} M316,${y + 70} L344,${y + 64}" stroke="#fff" stroke-width="9" stroke-linecap="round"/>`;
        },
        marshmallows: () => `
            <rect x="192" y="110" width="60" height="54" rx="17" fill="#fff" stroke="#c9a88a" stroke-width="8" transform="rotate(-14 222 137)"/>
            <rect x="260" y="104" width="60" height="54" rx="17" fill="#fff" stroke="#c9a88a" stroke-width="8" transform="rotate(11 290 131)"/>`,
        flower: () => [0, 72, 144, 216, 288].map(angle => {
            const a = (angle - 90) * Math.PI / 180;
            return `<circle cx="${(332 + Math.cos(a) * 28).toFixed(1)}" cy="${(156 + Math.sin(a) * 28).toFixed(1)}" r="23" fill="#fff0f8" stroke="#e0549a" stroke-width="7"/>`;
        }).join('') + '<circle cx="332" cy="156" r="18" fill="#ffd23f" stroke="#c98a00" stroke-width="6"/>',
        // Little cactus spines in threes (kept away from the face)
        prickles: () => [[180, 206], [332, 206], [136, 300], [376, 300], [158, 392], [354, 392], [256, 412]]
            .map(([x, y]) => `<path d="M${x - 10},${y - 8} L${x},${y} L${x + 10},${y - 8} M${x},${y} V${y - 14}" fill="none" stroke="#fffbe0" stroke-width="5" stroke-linecap="round"/>`).join(''),
        sunhat: () => `
            <ellipse cx="256" cy="178" rx="178" ry="40" fill="#f7d08a" stroke="#9c6a24" stroke-width="10"/>
            <path d="M174,178 C174,94 338,94 338,178 Z" fill="#f7d08a" stroke="#9c6a24" stroke-width="10" stroke-linejoin="round"/>
            <path d="M176,160 C220,172 292,172 336,160 L338,178 C292,190 220,190 174,178 Z" fill="#ff7a5c"/>`,
        // Sunglasses, over the eyes
        shades: art => {
            const y = art.face;
            const lens = x => `<rect x="${x - 46}" y="${y - 32}" width="92" height="64" rx="26" fill="#2b1d2e" stroke="#ff5ab0" stroke-width="8"/>
                <path d="M${x - 28},${y - 14} L${x - 10},${y - 22}" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".8"/>`;
            return lens(204) + lens(308) + `<path d="M250,${y - 10} Q256,${y - 18} 262,${y - 10}" fill="none" stroke="#ff5ab0" stroke-width="8"/>`;
        },
        // Glowing sparks
        embers: () => [[148, 236], [366, 228], [130, 352], [386, 348], [190, 414], [324, 416], [370, 290]]
            .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 9 : 12}" fill="#ffd84a" stroke="#ff6a00" stroke-width="4"/>`).join(''),
        // A see-through space helmet all the way around
        helmet: art => `
            <circle cx="256" cy="${art.face}" r="178" fill="#e6f7ff" fill-opacity=".22" stroke="#cfeeff" stroke-width="12"/>
            <path d="M146,${art.face - 74} C166,${art.face - 132} 214,${art.face - 162} 266,${art.face - 164}" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" opacity=".9"/>`,
        // The front half of the planet ring
        ring: (art, outline) => `<g transform="rotate(-14 256 322)">
            <path d="M36,322 A220,58 0 0 0 476,322" fill="none" stroke="${outline}" stroke-width="40" stroke-linecap="round"/>
            <path d="M36,322 A220,58 0 0 0 476,322" fill="none" stroke="#ffd36b" stroke-width="20" stroke-linecap="round"/></g>`,
        hearts: () => [[150, 236, 16], [366, 232, 14], [134, 350, 13], [380, 352, 16], [198, 412, 12], [318, 414, 13]]
            .map(([x, y, s]) => heart(x, y, s, '#ff5a8f')).join(''),
        // A unicorn horn on the forehead
        horn: () => `
            <path d="M228,178 L256,44 L284,178 Z" fill="#ffe9a8" stroke="#c9a03c" stroke-width="9" stroke-linejoin="round"/>
            <path d="M236,152 L278,140 M242,122 L272,112 M248,92 L266,86" stroke="#c9a03c" stroke-width="6" stroke-linecap="round"/>`,
        // A candy swirl on the tummy
        swirl: art => `<path d="M256,${art.face + 108} m-4,0 a4,4 0 1,1 8,0 a10,10 0 1,1 -20,0 a16,16 0 1,1 32,0 a22,22 0 1,1 -44,0 a28,28 0 1,1 56,0"
            fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".85"/>`,
    };

    // ---------- Putting a monster together ----------

    const STICKER_FILTER = `
        <filter id="sticker" x="-15%" y="-15%" width="130%" height="135%">
            <feMorphology in="SourceAlpha" operator="dilate" radius="11" result="spread"/>
            <feFlood flood-color="#ffffff"/>
            <feComposite in2="spread" operator="in" result="border"/>
            <feGaussianBlur in="spread" stdDeviation="7" result="blur"/>
            <feOffset in="blur" dy="9" result="dropped"/>
            <feFlood flood-color="#3a1f4a" flood-opacity=".28"/>
            <feComposite in2="dropped" operator="in" result="shadow"/>
            <feMerge><feMergeNode in="shadow"/><feMergeNode in="border"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>`;

    function monsterSvg(id, size = 512) {
        const art = ART[id];
        const outline = art.outline || shade(art.color, -95);
        // A secret monster's special finish: a rainbow, or its own run of colors
        const special = art.gradient || (art.rainbow ? ['#ff8fc8', '#ffd86b', '#8ef0b0', '#7cc8ff', '#c49bff'] : null);
        const fill = special ? 'url(#rainbow)' : 'url(#body)';
        const shapes = BODIES[art.body]();
        const feet = art.feet === false ? '' : `
            <ellipse cx="196" cy="440" rx="46" ry="27" fill="${shade(art.color, -25)}" stroke="${outline}" stroke-width="11"/>
            <ellipse cx="316" cy="440" rx="46" ry="27" fill="${shade(art.color, -25)}" stroke="${outline}" stroke-width="11"/>`;
        const arms = art.arms === false ? '' : `
            <ellipse cx="110" cy="330" rx="34" ry="24" transform="rotate(-28 110 330)" fill="${shade(art.color, -12)}" stroke="${outline}" stroke-width="11"/>
            <ellipse cx="402" cy="330" rx="34" ry="24" transform="rotate(28 402 330)" fill="${shade(art.color, -12)}" stroke="${outline}" stroke-width="11"/>`;
        const behind = art.extras.filter(e => BEHIND[e]).map(e => BEHIND[e](art, outline)).join('');
        const onTop = art.extras.filter(e => ON_TOP[e]).map(e => ON_TOP[e](art, outline)).join('');
        // The outline: every body shape drawn with a fat stroke, then all of them again on top
        // without one, so shapes that overlap (like the cloud's puffs) share one outline
        const bodyOutline = shapes.map(s => s.replace(/\/>$/, ` fill="${outline}" stroke="${outline}"${/stroke-width/.test(s) ? '' : ' stroke-width="24"'}/>`)
            .replace(/stroke-width="(\d+)"/, (m, w) => `stroke-width="${Number(w) + 24}"`)).join('');
        const bodyFill = shapes.map(s => s.replace(/\/>$/, ` fill="${fill}" stroke="${art.body === 'star' || art.body === 'gem' ? fill : 'none'}"/>`)).join('');
        const facets = art.body === 'gem' ? `
            <path d="M256,128 L256,448 M120,206 L392,370 M392,206 L120,370" stroke="#fff" stroke-width="5" opacity=".35"/>` : '';
        const belly = art.belly ? `<ellipse cx="256" cy="372" rx="88" ry="58" fill="${shade(art.color, 60)}" opacity=".55"/>` : '';
        const cheeks = `
            <ellipse cx="160" cy="${art.face + 44}" rx="24" ry="14" fill="#ff7fa8" opacity=".55"/>
            <ellipse cx="352" cy="${art.face + 44}" rx="24" ry="14" fill="#ff7fa8" opacity=".55"/>`;
        const gloss = art.body === 'cube' ? '' : `<ellipse cx="186" cy="214" rx="38" ry="22" transform="rotate(-30 186 214)" fill="#fff" opacity=".35"/>`;

        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
            <defs>
                ${STICKER_FILTER}
                <radialGradient id="body" cx="35%" cy="30%" r="80%">
                    <stop offset="0" stop-color="${shade(art.color, 50)}"/>
                    <stop offset=".55" stop-color="${art.color}"/>
                    <stop offset="1" stop-color="${shade(art.color, -30)}"/>
                </radialGradient>
                <linearGradient id="rainbow" x1="0" y1="0" x2="1" y2="1">
                    ${(special || ['#fff', '#fff']).map((color, i, all) => `<stop offset="${(i / (all.length - 1)).toFixed(2)}" stop-color="${color}"/>`).join('')}
                </linearGradient>
            </defs>
            <g filter="url(#sticker)">
                ${behind}
                ${feet}
                ${arms}
                ${bodyOutline}
                ${bodyFill}
                ${facets}
                ${belly}
                ${gloss}
                ${cheeks}
                ${eyes(art.eyes, art.face)}
                ${mouth(art.mouth, art.face + 52)}
                ${onTop}
            </g>
        </svg>`;
    }

    // ---------- The mystery box ----------

    function boxSvg(size = 512) {
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
            <defs>
                ${STICKER_FILTER}
                <linearGradient id="boxSide" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#a07bff"/><stop offset="1" stop-color="#6b3fe0"/>
                </linearGradient>
                <linearGradient id="boxLid" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#c3a6ff"/><stop offset="1" stop-color="#8f63ff"/>
                </linearGradient>
            </defs>
            <g filter="url(#sticker)">
                <rect x="118" y="226" width="276" height="226" rx="26" fill="url(#boxSide)" stroke="#3d1f8f" stroke-width="12"/>
                <rect x="232" y="226" width="48" height="226" fill="#ffd23f" stroke="#a86b00" stroke-width="8"/>
                <path d="M226,150 C178,96 120,118 138,160 C150,186 198,186 246,176 Z" fill="#ffd23f" stroke="#a86b00" stroke-width="10" stroke-linejoin="round"/>
                <path d="M286,150 C334,96 392,118 374,160 C362,186 314,186 266,176 Z" fill="#ffd23f" stroke="#a86b00" stroke-width="10" stroke-linejoin="round"/>
                <rect x="96" y="168" width="320" height="80" rx="22" fill="url(#boxLid)" stroke="#3d1f8f" stroke-width="12"/>
                <rect x="228" y="168" width="56" height="80" fill="#ffd23f" stroke="#a86b00" stroke-width="8"/>
                <circle cx="256" cy="166" r="24" fill="#ffd23f" stroke="#a86b00" stroke-width="10"/>
                <text x="176" y="392" text-anchor="middle" font-family="Arial Rounded MT Bold, Arial, sans-serif" font-weight="bold" font-size="110" fill="#fff" stroke="#3d1f8f" stroke-width="8" paint-order="stroke">?</text>
                <text x="338" y="392" text-anchor="middle" font-family="Arial Rounded MT Bold, Arial, sans-serif" font-weight="bold" font-size="110" fill="#fff" stroke="#3d1f8f" stroke-width="8" paint-order="stroke">?</text>
                <ellipse cx="160" cy="196" rx="34" ry="12" fill="#fff" opacity=".45"/>
            </g>
        </svg>`;
    }

    window.MonsterArt = { ART, monsterSvg, boxSvg, shade };
})();

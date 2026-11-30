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
    };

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
        const big = x => `
            <ellipse cx="${x}" cy="${y}" rx="27" ry="33" fill="${INK}"/>
            <circle cx="${x - 9}" cy="${y - 13}" r="10" fill="#fff"/>
            <circle cx="${x + 9}" cy="${y + 11}" r="5" fill="#fff"/>`;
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
        const fill = art.rainbow ? 'url(#rainbow)' : 'url(#body)';
        const shapes = BODIES[art.body]();
        const feet = `
            <ellipse cx="196" cy="440" rx="46" ry="27" fill="${shade(art.color, -25)}" stroke="${outline}" stroke-width="11"/>
            <ellipse cx="316" cy="440" rx="46" ry="27" fill="${shade(art.color, -25)}" stroke="${outline}" stroke-width="11"/>`;
        const arms = art.arms === false ? '' : `
            <ellipse cx="110" cy="330" rx="34" ry="24" transform="rotate(-28 110 330)" fill="${shade(art.color, -12)}" stroke="${outline}" stroke-width="11"/>
            <ellipse cx="402" cy="330" rx="34" ry="24" transform="rotate(28 402 330)" fill="${shade(art.color, -12)}" stroke="${outline}" stroke-width="11"/>`;
        const behind = art.extras.filter(e => BEHIND[e]).map(e => BEHIND[e](art)).join('');
        const onTop = art.extras.filter(e => ON_TOP[e]).map(e => ON_TOP[e](art)).join('');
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
                    <stop offset="0" stop-color="#ff8fc8"/>
                    <stop offset=".25" stop-color="#ffd86b"/>
                    <stop offset=".5" stop-color="#8ef0b0"/>
                    <stop offset=".75" stop-color="#7cc8ff"/>
                    <stop offset="1" stop-color="#c49bff"/>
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

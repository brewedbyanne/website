/*
 * Story Bot's pictures, as SVG strings (no DOM, so tools/story-bot-check.js can read the room
 * spots too): Story Bot himself, the Scene Builder rooms and props, the Spot the Liar suspects
 * and the Beat the Trap rooms.
 *
 * Rooms are drawn on an 800 x 500 grid. Each has a back layer (behind the props), a front layer
 * (in front of them, like the front of the toy box, so a cat can be IN it) and spots where a
 * prop can go: { id, label, x, y, w, h }, with the prop standing on the spot's bottom edge (or
 * hanging from its top, for hang: true).
 *
 * Props are drawn on a 100 x 100 grid, standing on the bottom. A prop's id is kind-color-size,
 * like "alien-green-big"; the color and size are optional.
 */
(function () {
    'use strict';

    const INK = '#1d2b3a';
    const S = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;

    // ---------- Story Bot ----------
    //
    // A teal robot with a screen for a face and a book in his hands. mood: happy, think, oops,
    // wow or plain. hat: the round he's playing (scene, liar, trap, glitch) or none.

    const EYES = {
        plain: `<circle cx="46" cy="52" r="6" fill="#7cf5d9"/><circle cx="74" cy="52" r="6" fill="#7cf5d9"/>
            <path d="M52 64q8 6 16 0" fill="none" stroke="#7cf5d9" stroke-width="3.5" stroke-linecap="round"/>`,
        happy: `<path d="M39 55q7-10 14 0M67 55q7-10 14 0" fill="none" stroke="#7cf5d9" stroke-width="4.5" stroke-linecap="round"/>
            <path d="M50 62q10 10 20 0" fill="#7cf5d9" stroke="#7cf5d9" stroke-width="3" stroke-linejoin="round"/>`,
        think: `<circle cx="49" cy="47" r="5" fill="#7cf5d9"/><circle cx="77" cy="47" r="5" fill="#7cf5d9"/>
            <path d="M53 65h14" stroke="#7cf5d9" stroke-width="3.5" stroke-linecap="round"/>`,
        oops: `<path d="M40 46l10 6-10 6M80 46l-10 6 10 6" fill="none" stroke="#ffb0a8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M48 67q4-4 8 0t8 0 8 0" fill="none" stroke="#ffb0a8" stroke-width="3.5" stroke-linecap="round"/>`,
        wow: `<circle cx="45" cy="50" r="8.5" fill="#7cf5d9"/><circle cx="75" cy="50" r="8.5" fill="#7cf5d9"/>
            <circle cx="48" cy="47" r="2.6" fill="#16323f"/><circle cx="78" cy="47" r="2.6" fill="#16323f"/>
            <ellipse cx="60" cy="67" rx="5" ry="5.5" fill="#7cf5d9"/>`,
    };

    const HATS = {
        // A yellow hard hat, for building
        scene: `<path d="M27 28q2-24 33-24t33 24z" fill="#ffd23f" ${S}/><rect x="18" y="25" width="84" height="8" rx="4" fill="#ffd23f" ${S}/>
            <path d="M55 6h10v19H55z" fill="#ffe680" stroke="${INK}" stroke-width="2.5"/>`,
        // A detective's hat
        liar: `<ellipse cx="60" cy="27" rx="44" ry="7" fill="#8a5a33" ${S}/><path d="M33 26q0-22 27-22t27 22z" fill="#a8703f" ${S}/>
            <path d="M34 20h52" stroke="#3a2614" stroke-width="6"/>`,
        // An explorer's helmet with a lamp
        trap: `<path d="M24 30q1-27 36-27t36 27z" fill="#5fae5a" ${S}/><rect x="16" y="26" width="88" height="8" rx="4" fill="#4c9447" ${S}/>
            <circle cx="60" cy="15" r="7.5" fill="#fff5a8" ${S}/>`,
        // Goggles, for fixing things
        glitch: `<rect x="20" y="20" width="80" height="9" rx="4.5" fill="#ff6b5e" ${S}/>
            <circle cx="45" cy="24" r="9" fill="#9fdcff" ${S}/><circle cx="75" cy="24" r="9" fill="#9fdcff" ${S}/>`,
        none: '',
    };

    function bot(mood = 'plain', hat = 'none') {
        const antenna = hat === 'none' || hat === 'glitch'
            ? `<path d="M60 22V9" stroke="${INK}" stroke-width="3"/><circle cx="60" cy="8" r="5.5" fill="#ff6b5e" ${S}/>` : '';
        return `<svg class="sb-bot-svg" viewBox="0 0 120 140" aria-hidden="true">
            <ellipse cx="60" cy="134" rx="34" ry="5" fill="rgba(0,0,0,.18)"/>
            ${antenna}
            <rect x="12" y="44" width="10" height="22" rx="4" fill="#ff6b5e" ${S}/><rect x="98" y="44" width="10" height="22" rx="4" fill="#ff6b5e" ${S}/>
            <rect x="52" y="82" width="16" height="10" fill="#1c8f84" ${S}/>
            <rect x="32" y="89" width="56" height="40" rx="13" fill="#27b5a6" ${S}/>
            <rect x="40" y="126" width="14" height="8" rx="3" fill="${INK}"/><rect x="66" y="126" width="14" height="8" rx="3" fill="${INK}"/>
            <path d="M36 99q-12 10-2 20M84 99q12 10 2 20" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>
            <path d="M36 99q-12 10-2 20M84 99q12 10 2 20" fill="none" stroke="#27b5a6" stroke-width="5" stroke-linecap="round"/>
            <path d="M41 104q9-6 19 0q10-6 19 0v17q-10-5-19 0q-10-5-19 0z" fill="#fffaf0" ${S}/>
            <path d="M60 104v17M46 109h9M46 114h9M65 109h9M65 114h9" stroke="#9bb0bf" stroke-width="2"/>
            <rect x="20" y="22" width="80" height="64" rx="20" fill="#27b5a6" ${S}/>
            <rect x="29" y="31" width="62" height="46" rx="12" fill="#16323f" stroke="${INK}" stroke-width="2"/>
            ${EYES[mood] || EYES.plain}
            ${HATS[hat] || ''}
        </svg>`;
    }

    // ---------- Props ----------

    const COLORS = {
        red: '#ef3b3b', blue: '#2f7cf6', green: '#4cc95a', yellow: '#ffd23f', purple: '#9b6bff',
        orange: '#ff8a1f', pink: '#ff7eb6',
    };

    // name: what the story calls it. color: when the id doesn't say. scale: how big it stands.
    const KINDS = {
        cat: {
            name: 'cat', scale: 0.95,
            draw: () => `<path d="M72 86q22-2 18-24q-2-9-9-7" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>
                <path d="M72 86q22-2 18-24q-2-9-9-7" fill="none" stroke="#b3b8c6" stroke-width="5" stroke-linecap="round"/>
                <ellipse cx="50" cy="72" rx="27" ry="24" fill="#b3b8c6" ${S}/><ellipse cx="50" cy="79" rx="14" ry="13" fill="#e6e8ee"/>
                <path d="M32 33l-3-22 17 11zM68 33l3-22-17 11z" fill="#b3b8c6" ${S}/><path d="M33 27l-1-9 7 5zM67 27l1-9-7 5z" fill="#ffb3c7"/>
                <circle cx="50" cy="40" r="21" fill="#b3b8c6" ${S}/>
                <circle cx="42" cy="38" r="3.2" fill="${INK}"/><circle cx="58" cy="38" r="3.2" fill="${INK}"/>
                <path d="M47 45h6l-3 3.5z" fill="#ff7eb6"/><path d="M50 48.5q-3 4-7 2M50 48.5q3 4 7 2" fill="none" stroke="${INK}" stroke-width="2"/>
                <path d="M30 44l-12-2M30 48l-12 3M70 44l12-2M70 48l12 3" stroke="${INK}" stroke-width="1.6"/>`,
        },
        dog: {
            name: 'dog', scale: 0.95,
            draw: () => `<path d="M74 80q16-6 14-20" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>
                <path d="M74 80q16-6 14-20" fill="none" stroke="#d79b5e" stroke-width="5" stroke-linecap="round"/>
                <ellipse cx="50" cy="74" rx="25" ry="22" fill="#d79b5e" ${S}/><ellipse cx="50" cy="80" rx="12" ry="12" fill="#f3d3ad"/>
                <path d="M33 58h34" stroke="#ef3b3b" stroke-width="6" stroke-linecap="round"/>
                <circle cx="50" cy="38" r="22" fill="#d79b5e" ${S}/>
                <ellipse cx="28" cy="40" rx="8" ry="16" fill="#8a5a33" ${S} transform="rotate(18 28 40)"/>
                <ellipse cx="72" cy="40" rx="8" ry="16" fill="#8a5a33" ${S} transform="rotate(-18 72 40)"/>
                <ellipse cx="50" cy="48" rx="12" ry="9" fill="#f3d3ad" ${S}/>
                <ellipse cx="50" cy="43.5" rx="4.5" ry="3.2" fill="${INK}"/>
                <circle cx="41" cy="33" r="3.2" fill="${INK}"/><circle cx="59" cy="33" r="3.2" fill="${INK}"/>
                <path d="M46 52q4 4 8 0" fill="none" stroke="${INK}" stroke-width="2"/>`,
        },
        ball: {
            name: 'ball', color: 'red', scale: 0.55,
            draw: c => `<circle cx="50" cy="58" r="38" fill="${c}" ${S}/>
                <path d="M16 46q34 14 68 0M24 82q26-14 52 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
                <circle cx="50" cy="58" r="38" fill="none" ${S}/>`,
        },
        sock: {
            name: 'sock', scale: 0.68,
            draw: c => `<path d="M34 6h30v50q0 6 5 10l12 11q9 10-1 18q-9 7-19-2L33 66q-5-5-5-11V6z" fill="${c}" ${S}/>
                <path d="M34 6h30v14H34z" fill="#fff" ${S}/><path d="M34 13h30" stroke="${c}" stroke-width="3"/>
                <path d="M68 84q7 8 14 2" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"/>`,
        },
        cup: {
            name: 'cup', scale: 0.58,
            draw: c => `<path d="M66 46q22-2 22 16t-22 18" fill="none" stroke="${INK}" stroke-width="11"/>
                <path d="M66 46q22-2 22 16t-22 18" fill="none" stroke="${c}" stroke-width="5"/>
                <path d="M16 30h52v54q0 12-12 12H28q-12 0-12-12z" fill="${c}" ${S}/>
                <ellipse cx="42" cy="30" rx="26" ry="6" fill="#fff" ${S}/>
                <path d="M26 46v30" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".55"/>`,
        },
        spoon: {
            name: 'spoon', scale: 0.72,
            draw: c => `<path d="M18 94L58 44" stroke="${INK}" stroke-width="13" stroke-linecap="round"/>
                <path d="M18 94L58 44" stroke="${c}" stroke-width="7" stroke-linecap="round"/>
                <ellipse cx="70" cy="28" rx="17" ry="24" transform="rotate(38 70 28)" fill="${c}" ${S}/>
                <ellipse cx="66" cy="26" rx="5" ry="10" transform="rotate(38 66 26)" fill="#fff" opacity=".5"/>`,
        },
        pizza: {
            name: 'slice of pizza', scale: 0.7,
            draw: () => `<path d="M12 30L88 22 54 96z" fill="#ffd25e" ${S}/>
                <path d="M10 30q40-17 80-8" fill="none" stroke="${INK}" stroke-width="15" stroke-linecap="round"/>
                <path d="M10 30q40-17 80-8" fill="none" stroke="#e0963f" stroke-width="9" stroke-linecap="round"/>
                <circle cx="40" cy="44" r="7" fill="#e0453a" stroke="${INK}" stroke-width="2"/><circle cx="63" cy="40" r="7" fill="#e0453a" stroke="${INK}" stroke-width="2"/>
                <circle cx="53" cy="66" r="6.5" fill="#e0453a" stroke="${INK}" stroke-width="2"/>`,
        },
        cookie: {
            name: 'cookie', scale: 0.55,
            draw: () => `<circle cx="50" cy="58" r="38" fill="#d9a05b" ${S}/>
                ${[[36, 42], [60, 40], [48, 60], [30, 66], [68, 64], [55, 80]].map(([x, y]) =>
                    `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" rx="2.5" fill="#5a3a22"/>`).join('')}`,
        },
        alien: {
            name: 'alien', color: 'green', scale: 0.9,
            draw: c => `<path d="M40 24L30 8M60 24l10-16" stroke="${INK}" stroke-width="3"/>
                <circle cx="30" cy="7" r="5" fill="${c}" ${S}/><circle cx="70" cy="7" r="5" fill="${c}" ${S}/>
                <path d="M50 20q32 0 33 40q2 32-11 36H28q-13-4-11-36q1-40 33-40z" fill="${c}" ${S}/>
                <circle cx="50" cy="48" r="14" fill="#fff" ${S}/><circle cx="52" cy="49" r="6.5" fill="${INK}"/><circle cx="54" cy="46" r="2" fill="#fff"/>
                <path d="M40 72q10 9 20 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
        },
        helmet: {
            name: 'helmet', scale: 0.72,
            draw: c => `<circle cx="50" cy="50" r="38" fill="${c}" ${S}/>
                <path d="M24 46q26-24 52 0v12q-26 16-52 0z" fill="#9fdcff" ${S}/>
                <path d="M32 46q8-8 18-10" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
                <rect x="24" y="82" width="52" height="13" rx="6" fill="#c9d3ea" ${S}/>`,
        },
        toolbox: {
            name: 'toolbox', scale: 0.75,
            draw: c => `<path d="M34 46V31h32v15" fill="none" stroke="${INK}" stroke-width="7"/>
                <rect x="10" y="44" width="80" height="50" rx="7" fill="${c}" ${S}/>
                <path d="M10 60h80" stroke="${INK}" stroke-width="3"/>
                <rect x="43" y="55" width="14" height="11" rx="2" fill="#c9d3ea" stroke="${INK}" stroke-width="2.5"/>`,
        },
        tire: {
            name: 'spare tire', scale: 0.82,
            draw: () => `<circle cx="50" cy="56" r="40" fill="#2b2e38" ${S}/>
                <circle cx="50" cy="56" r="31" fill="none" stroke="#454a58" stroke-width="5" stroke-dasharray="6 6"/>
                <circle cx="50" cy="56" r="19" fill="#c9d3ea" ${S}/><circle cx="50" cy="56" r="6" fill="#8a93b5"/>`,
        },
        flag: {
            name: 'checkered flag', scale: 0.95,
            draw: () => {
                let checks = '';
                for (let y = 0; y < 3; y++) {
                    for (let x = 0; x < 4; x++) {
                        checks += `<rect x="${30 + x * 14}" y="${8 + y * 13}" width="14" height="13" fill="${(x + y) % 2 ? '#fff' : INK}"/>`;
                    }
                }
                return `<rect x="22" y="4" width="8" height="92" rx="3" fill="#8a93b5" ${S}/>${checks}
                    <rect x="30" y="8" width="56" height="39" fill="none" ${S}/>`;
            },
        },
        trophy: {
            name: 'trophy', scale: 0.72,
            draw: () => `<path d="M28 22q-18 0-16 14t18 14M72 22q18 0 16 14T70 50" fill="none" stroke="${INK}" stroke-width="10"/>
                <path d="M28 22q-18 0-16 14t18 14M72 22q18 0 16 14T70 50" fill="none" stroke="#ffc83d" stroke-width="4.5"/>
                <path d="M26 12h48v22q0 28-24 30Q26 62 26 34z" fill="#ffc83d" ${S}/>
                <rect x="43" y="62" width="14" height="14" fill="#ffc83d" ${S}/>
                <rect x="28" y="75" width="44" height="20" rx="4" fill="#b07a4f" ${S}/>
                <path d="M38 20v16" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6"/>`,
        },
    };

    function parseProp(id) {
        const [kind, color, size] = String(id).split('-');
        return { kind, color: color || null, size: size || null };
    }

    function propInfo(id) {
        const p = parseProp(id);
        const kind = KINDS[p.kind];
        if (!kind) {
            return null;
        }
        const color = p.color || kind.color || null;
        const sizeScale = p.size === 'big' ? 1.12 : p.size === 'small' ? 0.62 : 1;
        // "the small purple alien": the size and color only when the id names them
        const label = ['the', p.size, p.color, kind.name].filter(Boolean).join(' ');
        return {
            id, kind: p.kind, label, scale: kind.scale * sizeScale,
            svg: `<svg viewBox="0 0 100 100" aria-hidden="true">${kind.draw(COLORS[color] || '#888')}</svg>`,
        };
    }

    // ---------- Rooms ----------

    const checker = (x0, y0, cols, rows, size, a, b) => {
        let out = '';
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                out += `<rect x="${x0 + x * size}" y="${y0 + y * size}" width="${size}" height="${size}" fill="${(x + y) % 2 ? a : b}"/>`;
            }
        }
        return out;
    };

    const ROOMS = {
        bedroom: {
            name: 'bedroom',
            back: `<rect width="800" height="340" fill="#cfe6ff"/>
                ${Array.from({ length: 9 }, (_, i) => `<circle cx="${50 + i * 90}" cy="${i % 2 ? 40 : 80}" r="5" fill="#b8d8fb"/>`).join('')}
                <rect y="340" width="800" height="160" fill="#e7c393"/>
                <path d="M0 375H800M0 410H800M0 448H800M0 482H800" stroke="#d4ab78" stroke-width="3"/>
                <rect x="-5" y="330" width="810" height="12" fill="#fff" ${S}/>
                <rect x="330" y="46" width="140" height="112" rx="4" fill="#9fdcff" stroke="${INK}" stroke-width="4"/>
                <path d="M352 120q10-16 26-8q12-14 28 0q16 0 14 14h-68z" fill="#fff"/>
                <path d="M400 46v112M330 102h140" stroke="#fff" stroke-width="8"/>
                <rect x="330" y="46" width="140" height="112" rx="4" fill="none" stroke="${INK}" stroke-width="4"/>
                <rect x="316" y="158" width="168" height="14" rx="3" fill="#fff" ${S}/>
                <rect x="575" y="150" width="190" height="12" rx="3" fill="#b9825a" ${S}/>
                <path d="M598 162v20h14M742 162v20h-14" fill="none" stroke="${INK}" stroke-width="4"/>
                <rect x="76" y="318" width="214" height="72" fill="rgba(29,43,58,.12)"/>
                <rect x="36" y="190" width="28" height="200" rx="9" fill="#8b5cf6" ${S}/>
                <rect x="298" y="236" width="22" height="154" rx="7" fill="#8b5cf6" ${S}/>
                <rect x="52" y="258" width="250" height="40" rx="8" fill="#fff" ${S}/>
                <rect x="122" y="255" width="180" height="48" rx="7" fill="#b39dff" ${S}/>
                <path d="M150 262v36M190 262v36M230 262v36M270 262v36" stroke="#9c80f5" stroke-width="5"/>
                <ellipse cx="94" cy="252" rx="34" ry="14" fill="#fff" ${S}/>
                <rect x="52" y="298" width="250" height="22" fill="#7c4dd8" ${S}/>
                <rect x="64" y="320" width="14" height="70" fill="#7c4dd8" ${S}/><rect x="282" y="320" width="14" height="70" fill="#7c4dd8" ${S}/>
                <ellipse cx="440" cy="440" rx="122" ry="36" fill="#ff8fab" ${S}/>
                <ellipse cx="440" cy="440" rx="92" ry="24" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="10 8"/>
                <path d="M598 318l14-58h134l14 58z" fill="#ffb347" ${S}/>
                <rect x="598" y="314" width="150" height="12" fill="#8a4b1f"/>`,
            front: `<rect x="590" y="322" width="160" height="112" rx="8" fill="#ff9f1c" ${S}/>
                <path d="M670 350l7 14 15 2-11 10 3 15-14-7-14 7 3-15-11-10 15-2z" fill="#ffe066" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
                <path d="M600 334h140" stroke="#e07f00" stroke-width="4"/>`,
            spots: [
                { id: 'bed-on', label: 'on the bed', x: 118, y: 186, w: 190, h: 72 },
                { id: 'bed-under', label: 'under the bed', x: 82, y: 322, w: 196, h: 68, fit: 66 },
                { id: 'rug-on', label: 'on the rug', x: 360, y: 362, w: 160, h: 82 },
                { id: 'box-in', label: 'in the toy box', x: 600, y: 252, w: 140, h: 98 },
                { id: 'shelf-on', label: 'on the shelf', x: 590, y: 78, w: 160, h: 72, fit: 76 },
                { id: 'window-on', label: 'on the windowsill', x: 340, y: 88, w: 120, h: 70, fit: 72 },
            ],
        },

        kitchen: {
            name: 'kitchen',
            back: `<rect width="800" height="340" fill="#fff0c2"/>
                <rect x="212" y="146" width="346" height="84" fill="#fff" ${S}/>
                <path d="M212 174h346M212 202h346M258 146v84M304 146v84M350 146v84M396 146v84M442 146v84M488 146v84M534 146v84" stroke="#e1e6f0" stroke-width="2"/>
                ${checker(0, 340, 16, 4, 50, '#e8ecf5', '#cfd6e6')}
                <rect x="-5" y="334" width="810" height="10" fill="#d9c39a" ${S}/>
                <rect x="30" y="90" width="150" height="300" rx="12" fill="#eef6ff" ${S}/>
                <path d="M30 190h150" stroke="${INK}" stroke-width="3"/>
                <rect x="158" y="118" width="9" height="52" rx="4" fill="#9aa7bd" stroke="${INK}" stroke-width="2"/>
                <rect x="158" y="212" width="9" height="80" rx="4" fill="#9aa7bd" stroke="${INK}" stroke-width="2"/>
                <circle cx="70" cy="140" r="8" fill="#ff6b5e" stroke="${INK}" stroke-width="2"/><rect x="92" y="232" width="20" height="14" rx="3" fill="#4cc95a" stroke="${INK}" stroke-width="2"/>
                <rect x="220" y="246" width="330" height="144" fill="#6fb7a8" ${S}/>
                <path d="M330 246v144M440 246v144" stroke="${INK}" stroke-width="3"/>
                <circle cx="318" cy="300" r="5" fill="#ffd23f" stroke="${INK}" stroke-width="2"/><circle cx="342" cy="300" r="5" fill="#ffd23f" stroke="${INK}" stroke-width="2"/>
                <circle cx="428" cy="300" r="5" fill="#ffd23f" stroke="${INK}" stroke-width="2"/><circle cx="452" cy="300" r="5" fill="#ffd23f" stroke="${INK}" stroke-width="2"/>
                <rect x="212" y="228" width="346" height="18" rx="4" fill="#9aa7bd" ${S}/>
                <rect x="334" y="229" width="102" height="10" rx="4" fill="#4b566b"/>
                <path d="M385 229v-36q0-10 12-10t12 10v6" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>
                <path d="M385 229v-36q0-10 12-10t12 10v6" fill="none" stroke="#c9d3ea" stroke-width="5" stroke-linecap="round"/>
                <rect x="580" y="232" width="180" height="158" rx="8" fill="#e9edf3" ${S}/>
                <rect x="600" y="272" width="140" height="92" rx="6" fill="#4b566b" ${S}/>
                <rect x="612" y="284" width="116" height="20" rx="4" fill="#ff9f6b" opacity=".5"/>
                <circle cx="610" cy="252" r="6" fill="#fff" stroke="${INK}" stroke-width="2"/><circle cx="730" cy="252" r="6" fill="#fff" stroke="${INK}" stroke-width="2"/>
                <rect x="604" y="226" width="132" height="8" rx="3" fill="#4b566b"/>
                <ellipse cx="670" cy="176" rx="56" ry="10" fill="#3d2d2a" ${S}/>
                <rect x="262" y="394" width="236" height="14" rx="4" fill="#c98b55" ${S}/>
                <rect x="276" y="408" width="13" height="84" fill="#c98b55" ${S}/><rect x="471" y="408" width="13" height="84" fill="#c98b55" ${S}/>`,
            front: `<path d="M614 176h112v42q0 14-14 14h-84q-14 0-14-14z" fill="#e4572e" ${S}/>
                <path d="M614 186h-14M726 186h14" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
                <path d="M626 196q44 8 88 0" fill="none" stroke="#ff8a5e" stroke-width="5" stroke-linecap="round"/>
                <rect x="212" y="236" width="346" height="10" rx="3" fill="#9aa7bd" ${S}/>`,
            spots: [
                { id: 'fridge-on', label: 'on top of the fridge', x: 45, y: 18, w: 120, h: 72, fit: 76 },
                { id: 'counter-left', label: 'next to the sink', x: 228, y: 156, w: 100, h: 72, fit: 72 },
                { id: 'sink-in', label: 'in the sink', x: 340, y: 170, w: 90, h: 70, fit: 64 },
                { id: 'counter-right', label: 'next to the sink', x: 444, y: 156, w: 100, h: 72, fit: 72 },
                { id: 'pot-in', label: 'in the soup pot', x: 626, y: 92, w: 88, h: 96, fit: 74 },
                { id: 'table-on', label: 'on the table', x: 285, y: 322, w: 190, h: 72 },
                { id: 'table-under', label: 'under the table', x: 300, y: 420, w: 160, h: 70, fit: 66 },
            ],
        },

        rocket: {
            name: 'rocket',
            back: `<rect width="800" height="360" fill="#2b3768"/>
                <path d="M0 60H800M0 300H800M200 0v360M600 0v360" stroke="#34427a" stroke-width="4"/>
                ${[[20, 50], [180, 50], [220, 50], [580, 50], [620, 50], [780, 50], [20, 290], [780, 290]].map(([x, y]) =>
                    `<circle cx="${x}" cy="${y}" r="4" fill="#5a6aa8"/>`).join('')}
                <rect y="360" width="800" height="140" fill="#55638a"/>
                <path d="M0 395H800M0 430H800M0 465H800" stroke="#475477" stroke-width="4"/>
                <rect x="-5" y="352" width="810" height="10" fill="#8fa3c8" ${S}/>
                <circle cx="400" cy="118" r="86" fill="#0d1433" stroke="#9fb0d8" stroke-width="12"/>
                ${[[350, 80], [372, 150], [430, 160], [458, 120], [340, 120], [400, 60], [395, 120]].map(([x, y], i) =>
                    `<circle cx="${x}" cy="${y}" r="${i % 3 ? 2 : 3}" fill="#fff"/>`).join('')}
                <circle cx="438" cy="88" r="22" fill="#ffb35c" ${S}/><ellipse cx="438" cy="88" rx="36" ry="8" fill="none" stroke="#ffe0a8" stroke-width="4"/>
                <circle cx="400" cy="118" r="86" fill="none" stroke="${INK}" stroke-width="3"/>
                <rect x="276" y="300" width="248" height="140" fill="rgba(0,0,0,.18)"/>
                <path d="M262 252h276l14 48H248z" fill="#8fa3c8" ${S}/>
                <circle cx="290" cy="276" r="8" fill="#ef3b3b" stroke="${INK}" stroke-width="2"/><circle cx="318" cy="276" r="8" fill="#4cc95a" stroke="${INK}" stroke-width="2"/>
                <circle cx="346" cy="276" r="8" fill="#ffd23f" stroke="${INK}" stroke-width="2"/>
                <rect x="380" y="262" width="80" height="28" rx="4" fill="#0d1433" stroke="${INK}" stroke-width="2"/>
                <path d="M386 280l10-8 10 6 10-10 10 8 10-4 10 6" fill="none" stroke="#7cf5d9" stroke-width="2.5"/>
                <rect x="478" y="266" width="40" height="8" rx="3" fill="#c9d3ea"/><rect x="478" y="280" width="30" height="8" rx="3" fill="#c9d3ea"/>
                <rect x="272" y="300" width="18" height="140" fill="#6d7ea8" ${S}/><rect x="510" y="300" width="18" height="140" fill="#6d7ea8" ${S}/>
                <rect x="92" y="196" width="40" height="152" rx="14" fill="#ff6b5e" ${S}/>
                <rect x="150" y="352" width="16" height="86" fill="#9aa7bd" ${S}/>
                <ellipse cx="158" cy="440" rx="50" ry="8" fill="#9aa7bd" ${S}/>
                <rect x="92" y="326" width="138" height="28" rx="11" fill="#ff6b5e" ${S}/>
                <rect x="600" y="110" width="170" height="330" rx="8" fill="#161c3d" ${S}/>
                <path d="M610 230h150" stroke="#2b3768" stroke-width="5"/>
                <path d="M770 110l22 14v304l-22 12z" fill="#8fa3c8" ${S}/>
                <rect x="556" y="144" width="22" height="12" rx="3" fill="#c9d3ea" stroke="${INK}" stroke-width="2"/>
                <path d="M567 156v22q0 12-12 12" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
                <path d="M567 156v22q0 12-12 12" fill="none" stroke="#c9d3ea" stroke-width="4" stroke-linecap="round"/>`,
            front: `<rect x="600" y="110" width="170" height="330" rx="8" fill="none" stroke="#8fa3c8" stroke-width="12"/>
                <rect x="594" y="104" width="182" height="342" rx="12" fill="none" stroke="${INK}" stroke-width="3"/>`,
            spots: [
                { id: 'panel-on', label: 'on the control panel', x: 300, y: 180, w: 200, h: 72 },
                { id: 'panel-under', label: 'under the control panel', x: 300, y: 340, w: 200, h: 100 },
                { id: 'seat-on', label: 'on the seat', x: 132, y: 246, w: 100, h: 80 },
                { id: 'seat-under', label: 'under the seat', x: 60, y: 368, w: 88, h: 70, fit: 66 },
                { id: 'closet-in', label: 'in the closet', x: 618, y: 236, w: 136, h: 196 },
                { id: 'hook-on', label: 'on the hook', x: 516, y: 178, w: 80, h: 80, hang: true },
            ],
        },

        garage: {
            name: 'garage',
            back: `<rect width="800" height="345" fill="#dfe5ef"/>
                <rect x="20" y="56" width="190" height="150" rx="4" fill="#d4ae7f" ${S}/>
                ${Array.from({ length: 40 }, (_, i) => `<circle cx="${36 + (i % 8) * 22}" cy="${70 + Math.floor(i / 8) * 28}" r="2.2" fill="#a8835a"/>`).join('')}
                <path d="M60 90v60M50 90h20" stroke="#8a93b5" stroke-width="7" stroke-linecap="round"/>
                <path d="M120 84l30 46" stroke="#8a93b5" stroke-width="7" stroke-linecap="round"/><circle cx="118" cy="82" r="9" fill="none" stroke="#8a93b5" stroke-width="6"/>
                <rect x="166" y="96" width="16" height="66" rx="5" fill="#ef3b3b" stroke="${INK}" stroke-width="2"/>
                <rect y="345" width="800" height="155" fill="#a3acbd"/>
                <rect x="-5" y="338" width="810" height="10" fill="#c9d3ea" ${S}/>
                <rect x="330" y="118" width="230" height="12" rx="3" fill="#8b5e3c" ${S}/>
                <path d="M350 130v18h14M540 130v18h-14" fill="none" stroke="${INK}" stroke-width="4"/>
                <rect x="32" y="268" width="16" height="172" fill="#8b5e3c" ${S}/><rect x="182" y="268" width="16" height="172" fill="#8b5e3c" ${S}/>
                <rect x="32" y="406" width="166" height="9" fill="#8b5e3c" ${S}/>
                <rect x="18" y="248" width="194" height="20" rx="3" fill="#b07a4f" ${S}/>
                <ellipse cx="450" cy="318" rx="42" ry="10" fill="#22252f"/>
                <path d="M392 334q8-44 58-44t58 44z" fill="#ef3b3b" ${S}/>
                <path d="M410 316q6-18 24-20" fill="none" stroke="#bfe9ff" stroke-width="7" stroke-linecap="round"/>
                <rect x="300" y="330" width="270" height="62" rx="28" fill="#ef3b3b" ${S}/>
                <path d="M312 358h246" stroke="#fff" stroke-width="7"/>
                <circle cx="372" cy="360" r="17" fill="#fff" ${S}/>
                <text x="372" y="368" text-anchor="middle" font-family="Bungee, sans-serif" font-size="20" fill="${INK}">7</text>
                <circle cx="352" cy="396" r="33" fill="#22252f" ${S}/><circle cx="352" cy="396" r="13" fill="#c9d3ea" ${S}/>
                <circle cx="520" cy="396" r="33" fill="#22252f" ${S}/><circle cx="520" cy="396" r="13" fill="#c9d3ea" ${S}/>
                ${[392, 344, 296].map(y => `<rect x="668" y="${y}" width="110" height="48" rx="22" fill="#2b2e38" ${S}/>
                    <path d="M684 ${y + 24}h78" stroke="#454a58" stroke-width="5" stroke-dasharray="7 7"/>`).join('')}`,
            front: `<path d="M398 318h104q10 0 12 16H386q2-16 12-16z" fill="#ef3b3b" ${S}/>`,
            spots: [
                { id: 'bench-on', label: 'on the workbench', x: 30, y: 176, w: 172, h: 72 },
                { id: 'bench-under', label: 'under the workbench', x: 52, y: 318, w: 128, h: 88, fit: 80 },
                { id: 'shelf-on', label: 'on the shelf', x: 350, y: 46, w: 190, h: 72, fit: 76 },
                { id: 'car-left', label: 'to the left of the race car', x: 214, y: 352, w: 82, h: 86, fit: 74 },
                { id: 'car-in', label: 'in the driver\'s seat', x: 405, y: 232, w: 90, h: 92 },
                { id: 'car-right', label: 'to the right of the race car', x: 578, y: 352, w: 84, h: 86, fit: 74 },
                { id: 'tires-on', label: 'on top of the tires', x: 668, y: 212, w: 110, h: 84 },
            ],
        },
    };

    // ---------- Spot the Liar's suspects, and Beat the Trap's rooms ----------

    const SUSPECTS = {
        penny: { name: 'Penny Pig', face: '🐷', color: '#ffd1e0' },
        ollie: { name: 'Ollie Owl', face: '🦉', color: '#e8dcc8' },
        gus: { name: 'Gus Goat', face: '🐐', color: '#e3efd2' },
        coco: { name: 'Coco Cat', face: '🐱', color: '#ffe8b8' },
        duke: { name: 'Duke Dog', face: '🐶', color: '#f6dcc4' },
        rosa: { name: 'Rosa Raccoon', face: '🦝', color: '#dfe3ea' },
        benny: { name: 'Benny Bear', face: '🐻', color: '#ecd5bf' },
    };

    const TRAPS = {
        troll: { face: '🧌', extra: '☁️', sky: '#9fdcff', ground: '#6cc070' },
        dragon: { face: '🐉', extra: '💤', sky: '#ffd9a8', ground: '#b6a07a' },
        monster: { face: '👾', extra: '🌿', sky: '#a8d8b9', ground: '#4f7a4a' },
        door: { face: '🚪', extra: '💬', sky: '#c9b8ff', ground: '#8a7a6a' },
        bridge: { face: '🧊', extra: '🔔', sky: '#d6f0ff', ground: '#9ccfe8' },
        bear: { face: '🐻‍❄️', extra: '💤', sky: '#e6f4ff', ground: '#cfe2ef' },
        gears: { face: '⚙️', extra: '⚙️', sky: '#c3ccd9', ground: '#7a8699' },
        robots: { face: '🤖', extra: '🤖', sky: '#ffe0c2', ground: '#9aa7bd' },
    };

    const api = { INK, bot, propInfo, parseProp, KINDS, COLORS, ROOMS, SUSPECTS, TRAPS };
    if (typeof window !== 'undefined') {
        window.STORY_BOT_ART = api;
    }
    if (typeof module !== 'undefined') {
        module.exports = api;
    }
})();

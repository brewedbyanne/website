/*
 * The site's favicon: a pair of chunky glasses. Drawn two ways so it's sharp everywhere:
 *   glassesSvg()  a vector drawing on a 32-square grid (every edge on a whole pixel at 32px)
 *   PIXELS_16     a hand-placed 16x16 version for the smallest size, where a scaled-down
 *                 drawing would blur
 * make.sh turns these into resources/img/favicon.svg, favicon.ico and the PNG icons.
 */
(function () {
    // Each color option: frames, lens tint and glint, and an optional square behind them
    const STYLES = {
        classic: { frame: '#ffffff', lens: '#9fb4c8', lensOpacity: 0.35, glint: '#ffffff', back: '#111111' },
        purple: { frame: '#7b3fe4', lens: '#bfe3ff', lensOpacity: 0.55, glint: '#ffffff', back: null, outline: '#3d1a85' },
        amber: { frame: '#e8a94f', lens: '#fff2d6', lensOpacity: 0.5, glint: '#ffffff', back: null, outline: '#7a4d12' },
    };

    // One lens frame: flat on top (the thick brow), rounded at the bottom, with its opening
    function frame(x) {
        return `M${x},10 H${x + 12} V19 Q${x + 12},22 ${x + 9},22 H${x + 3} Q${x},22 ${x},19 Z ` +
            `M${x + 3},13 H${x + 9} V17.5 Q${x + 9},19.5 ${x + 7},19.5 H${x + 5} Q${x + 3},19.5 ${x + 3},17.5 Z`;
    }

    function lens(x) {
        return `M${x + 3},13 H${x + 9} V17.5 Q${x + 9},19.5 ${x + 7},19.5 H${x + 5} Q${x + 3},19.5 ${x + 3},17.5 Z`;
    }

    function glassesSvg(styleName, size = 32) {
        const s = STYLES[styleName];
        const outline = s.outline ? `stroke="${s.outline}" stroke-width="1" stroke-linejoin="round"` : '';
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}">
            ${s.back ? `<rect width="32" height="32" rx="7" fill="${s.back}"/>` : ''}
            <path d="${lens(2)} ${lens(18)}" fill="${s.lens}" fill-opacity="${s.lensOpacity}"/>
            <path d="M5,14 L7,14 L5,16 Z M21,14 L23,14 L21,16 Z" fill="${s.glint}" opacity=".9"/>
            <path d="${frame(2)} ${frame(18)} M14,11 H18 V14 H14 Z" fill="${s.frame}" fill-rule="evenodd" ${outline}/>
        </svg>`;
    }

    // F frame, L lens, G glint, . nothing (each character is one pixel)
    const PIXELS_16 = [
        '................',
        '................',
        '................',
        '................',
        '................',
        '.######..######.',
        '.##############.',
        '.#GLLL#..#GLLL#.',
        '.#LLLL#..#LLLL#.',
        '.#LLLL#..#LLLL#.',
        '.##LL##..##LL##.',
        '..####....####..',
        '................',
        '................',
        '................',
        '................',
    ];

    function pixelsSvg(styleName, size = 16) {
        const s = STYLES[styleName];
        const color = { '#': s.frame, L: s.lens, G: s.glint };
        let rects = '';
        PIXELS_16.forEach((row, y) => [...row].forEach((ch, x) => {
            if (color[ch]) {
                const opacity = ch === 'L' ? ` fill-opacity="${s.lensOpacity}"` : '';
                rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${color[ch]}"${opacity}/>`;
            }
        }));
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="${size}" height="${size}" shape-rendering="crispEdges">
            ${s.back ? `<rect width="16" height="16" rx="3" fill="${s.back}"/>` : ''}${rects}</svg>`;
    }

    window.Glasses = { STYLES, glassesSvg, pixelsSvg, PIXELS_16 };
})();

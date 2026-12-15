/*
 * wave.js: the site's whole analytics "SDK", about 100 lines.
 *
 * Something worth counting (a theme picked, a level beaten) calls
 *     wave('level', { game: 'make-way', n: 12 })
 * and this asks the server for a 1x1 image with the details in the address:
 *     /resources/img/wave.gif?e=level&game=make-way&n=12
 * The image does nothing. The point is that Apache writes every request into its access
 * log, so the log becomes the event stream. Each night tools/stats/rollup.py adds it up
 * into resources/data/stats.json, and the /stats page draws that. No cookies, no IDs, no
 * third parties. The tracking plan (every event and why) is written out on /stats.
 *
 * It stays quiet when:
 *   - the browser sends Do Not Track or Global Privacy Control
 *   - this browser clicked "Don't count my visits" on /stats (see IGNORE_KEY)
 *   - the page isn't on the real site (the local preview logs to the console instead)
 */
(function () {
    var IGNORE_KEY = 'wave-ignore';
    var IGNORE_SENT_KEY = 'wave-ignore-sent';
    var LIVE = /(^|\.)(whitman\.page|annelwhitman\.com)$/.test(location.hostname);

    function storage(key, value) {
        try {
            if (value === undefined) return localStorage.getItem(key);
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, value);
        } catch (e) { }
        return null;
    }

    var optedOut = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1';

    function send(event, props) {
        var query = 'e=' + encodeURIComponent(event);
        Object.keys(props || {}).forEach(function (key) {
            if (props[key] !== undefined && props[key] !== null) {
                query += '&' + encodeURIComponent(key) + '=' + encodeURIComponent(props[key]);
            }
        });
        if (!LIVE) {
            console.debug('[wave]', query);
            return;
        }
        var url = '/resources/img/wave.gif?' + query;
        // no-store: a cached image would never reach the log. keepalive: still sent if the page is closing.
        try {
            fetch(url, { cache: 'no-store', keepalive: true, credentials: 'omit' }).catch(function () { });
        } catch (e) {
            new Image().src = url + '&t=' + Date.now();
        }
    }

    function wave(event, props) {
        if (optedOut || storage(IGNORE_KEY)) return;
        send(event, props);
    }

    // Opting out: the browser keeps quiet, except for one "ignore" ping a day. That ping is how
    // the nightly rollup knows to leave this browser's page views out of the server log totals too.
    wave.ignored = function () {
        return !!storage(IGNORE_KEY);
    };
    wave.setIgnored = function (ignore) {
        storage(IGNORE_KEY, ignore ? '1' : null);
        storage(IGNORE_SENT_KEY, null);
        pingIfIgnored();
    };
    function pingIfIgnored() {
        if (!storage(IGNORE_KEY) || optedOut) return;
        var today = new Date().toDateString();
        if (storage(IGNORE_SENT_KEY) === today) return;
        storage(IGNORE_SENT_KEY, today);
        send('ignore');
    }

    wave.quiet = optedOut; // Do Not Track or Global Privacy Control is on
    window.wave = wave;

    // ---------- Events every page sends ----------

    var root = document.documentElement;

    // A page view, with the theme it was read in (the game pages have their own look, so no theme)
    wave('view', { theme: root.dataset.theme });
    pingIfIgnored();

    // Picking a theme. This listens in the capture phase so it runs before theme.js swaps the
    // theme, while the old one is still on <html>.
    document.addEventListener('click', function (ev) {
        var button = ev.target.closest && ev.target.closest('[data-set-theme]');
        if (button && button.dataset.setTheme !== root.dataset.theme) {
            wave('theme', { from: root.dataset.theme, to: button.dataset.setTheme });
        }
    }, true);

    // Opening the "This site is ugly" menu (the swatch button in the header). This also listens in
    // the capture phase, while the button still says it's closed.
    document.addEventListener('click', function (ev) {
        var button = ev.target.closest && ev.target.closest('.nav-looks-toggle');
        if (button && button.getAttribute('aria-expanded') !== 'true') {
            wave('ugly');
        }
    }, true);
})();

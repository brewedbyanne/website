/*
 * Go anywhere: a jump-to box for every page, game and look, plus a few handy actions.
 * It opens from the header's Go anywhere button, Cmd+K or Ctrl+K, or / when you're not typing.
 *
 * In the Terminal theme it's a command prompt instead: each result reads like a shell command
 * (cd experience, theme video-game), and anything that doesn't match runs in the page's own
 * terminal (terminal.js), so help, whoami and coffee all work from here too.
 *
 * The pages come from the header (navbar.html), so a page added there shows up here on its own.
 */
(function () {
    var root = document.documentElement;
    var EMAIL = "anne@whitman.page";
    var IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

    var GAMES = [
        { title: "Make Way!", desc: "Slide the cars out of the way", href: "make-way.html" },
        { title: "Word Mine", desc: "Hear a word, spell it, dig up a gem", href: "word-mine.html" },
        { title: "Monster Maze", desc: "Every mystery box has a monster", href: "monster-maze.html" },
        { title: "Car Coder", desc: "Program a toy car to the flag", href: "car-coder.html" },
        { title: "Story Bot", desc: "Help a very literal robot read", href: "story-bot.html" },
        { title: "Switching Yard", desc: "Drive a steam engine and line up the cars", href: "switching-yard.html" },
        { title: "Memory Flip", desc: "Flip two cards and find the matching car badges", href: "memory-flip.html" },
    ];

    var dialog, input, list, foot, ps1;
    var items = [];
    var shown = [];
    var at = 0;

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    function isTerminal() {
        return root.dataset.theme === "terminal";
    }

    // "experience.html" -> "experience", and home is ~ (the same names terminal.js uses)
    function slug(href) {
        var name = href.replace(/\.html$/, "");
        return name === "index" ? "~" : name;
    }

    function currentFile() {
        return (location.pathname.split("/").pop() || "index").replace(/\.html$/, "") + ".html";
    }

    // ---------- What's in the list ----------

    function page(title, desc, href, words) {
        return { section: "Pages", title: title, desc: desc, href: href, cmd: "cd " + slug(href), words: words };
    }

    function collect() {
        var all = [page("Home", "About me and my toolbox", "index.html", "about")];
        document.querySelectorAll("#navbar .nav-panel a").forEach(function (a) {
            all.push(page(a.querySelector("strong").textContent, a.querySelector("span").textContent, a.getAttribute("href")));
        });
        all.push(page("Contact", "Say hi: email, LinkedIn and GitHub", "contact.html", "say hi email"));

        GAMES.forEach(function (game) {
            all.push({ section: "Games", title: game.title, desc: game.desc, href: game.href, cmd: "open " + slug(game.href), words: "kids play" });
        });
        // The one grown-up game without its own page (the others are in the header's Play menu)
        all.push({ section: "Games", title: "Guess the Pour", desc: "A daily beer style game", href: "beer.html#pour", cmd: "cd beer", words: "beer daily play" });

        // The looks press the header's theme buttons, so theme.js and the stats beacon see them as usual
        document.querySelectorAll("#navbar [data-set-theme]").forEach(function (button) {
            if (button.dataset.setTheme === root.dataset.theme) return;
            all.push({
                section: "Looks",
                title: "Switch to " + button.textContent.trim(),
                desc: "",
                cmd: "theme " + button.dataset.setTheme,
                words: "theme look ugly",
                run: function () { button.click(); },
            });
        });

        all.push({ section: "Do", title: "Copy my email", desc: EMAIL, cmd: "echo $EMAIL | pbcopy", words: "contact mail", run: copyEmail, stay: true });
        all.push({ section: "Do", title: "GitHub", desc: "github.com/brewedbyanne", cmd: "open github", href: "https://github.com/brewedbyanne", away: true });
        all.push({ section: "Do", title: "LinkedIn", desc: "linkedin.com/in/anne-whitman", cmd: "open linkedin", href: "https://www.linkedin.com/in/anne-whitman", away: true });
        all.push({ section: "Do", title: "Surprise me", desc: "A random page or game", cmd: "cd $RANDOM", words: "random", run: surprise });
        return all;
    }

    function copyEmail(option) {
        var desc = option.querySelector(".go-desc");
        var done = function () {
            desc.textContent = isTerminal() ? "copied to clipboard" : "Copied. Talk soon!";
            setTimeout(function () { dialog.close(); }, 900);
        };
        if (navigator.clipboard) {
            navigator.clipboard.writeText(EMAIL).then(done, function () { location.href = "mailto:" + EMAIL; });
        } else {
            location.href = "mailto:" + EMAIL;
        }
    }

    function surprise() {
        var here = currentFile();
        var places = items.filter(function (item) { return item.href && !item.away && item.href !== here; });
        location.href = places[Math.floor(Math.random() * places.length)].href;
    }

    // ---------- Matching what you type ----------

    // -1 if a word is missing; otherwise higher is better, with title matches first
    function score(item, words) {
        var title = item.title.toLowerCase();
        var cmd = item.cmd.toLowerCase();
        var hay = [title, item.desc, cmd, item.words || "", item.section].join(" ").toLowerCase();
        for (var i = 0; i < words.length; i++) {
            if (hay.indexOf(words[i]) < 0) return -1;
        }
        var typed = words.join(" ");
        if (title.indexOf(typed) === 0 || cmd.indexOf(typed) === 0) return 4;
        if (title.indexOf(typed) >= 0 || cmd.indexOf(typed) >= 0) return 3;
        if (title.split(/\W+/).some(function (w) { return w.indexOf(words[0]) === 0; })) return 2;
        return 1;
    }

    function render() {
        var typed = input.value.trim();
        var words = typed ? typed.toLowerCase().split(/\s+/) : [];

        // Keep the sections, but put the one with the best match first
        var sections = [];
        var bySection = {};
        items.forEach(function (item, index) {
            var s = words.length ? score(item, words) : 0;
            if (s < 0) return;
            if (!bySection[item.section]) {
                bySection[item.section] = { name: item.section, best: s, first: index, rows: [] };
                sections.push(bySection[item.section]);
            }
            bySection[item.section].best = Math.max(bySection[item.section].best, s);
            bySection[item.section].rows.push({ item: item, s: s, index: index });
        });
        sections.sort(function (a, b) { return b.best - a.best || a.first - b.first; });

        // In the Terminal theme, whatever you typed can always run in the terminal below
        if (typed && isTerminal() && window.termRun) {
            sections.push({ name: "Shell", rows: [{ item: {
                section: "Shell", title: "Run it", desc: "in the terminal at the bottom of the page", cmd: typed,
                run: function () { window.termRun(typed); },
            } }] });
        }

        list.textContent = "";
        shown = [];
        sections.forEach(function (section, n) {
            var group = el("div", "go-group");
            group.setAttribute("role", "group");
            var heading = el("p", "go-heading", isTerminal() ? "# " + section.name.toLowerCase() : section.name);
            heading.id = "go-heading-" + n;
            heading.setAttribute("role", "presentation");
            group.setAttribute("aria-labelledby", heading.id);
            group.append(heading);
            section.rows.sort(function (a, b) { return b.s - a.s || a.index - b.index; });
            section.rows.forEach(function (row) {
                var option = el("div", "go-option");
                option.id = "go-option-" + shown.length;
                option.setAttribute("role", "option");
                option.dataset.at = shown.length;
                option.append(el("span", "go-cmd", row.item.cmd), el("span", "go-title", row.item.title));
                if (row.item.desc) option.append(el("span", "go-desc", row.item.desc));
                group.append(option);
                shown.push({ item: row.item, option: option });
            });
            list.append(group);
        });

        if (!shown.length) {
            list.append(el("p", "go-empty", "Nothing called “" + typed + "” here yet. Try games, books or terminal."));
        }
        select(0);
    }

    function select(n) {
        if (!shown.length) {
            input.removeAttribute("aria-activedescendant");
            return;
        }
        at = (n + shown.length) % shown.length;
        shown.forEach(function (row, i) {
            row.option.setAttribute("aria-selected", String(i === at));
        });
        input.setAttribute("aria-activedescendant", shown[at].option.id);
        shown[at].option.scrollIntoView({ block: "nearest" });
    }

    function activate(row) {
        if (!row) return;
        var item = row.item;
        if (item.run) {
            if (!item.stay) dialog.close();
            item.run(row.option);
        } else if (item.away) {
            dialog.close();
            window.open(item.href, "_blank", "noopener");
        } else {
            dialog.close();
            location.href = item.href;
        }
    }

    // ---------- The box itself ----------

    function build() {
        dialog = el("dialog", "go-dialog");
        dialog.setAttribute("aria-label", "Go anywhere");

        var field = el("div", "go-field");
        field.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">' +
            '<circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
            '<path d="M13 13l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
        ps1 = el("span", "go-ps1");
        ps1.setAttribute("aria-hidden", "true");
        input = el("input", "go-input");
        input.type = "text";
        input.setAttribute("role", "combobox");
        input.setAttribute("aria-expanded", "true");
        input.setAttribute("aria-controls", "go-list");
        input.setAttribute("aria-autocomplete", "list");
        input.setAttribute("aria-label", "Where to?");
        input.setAttribute("autocomplete", "off");
        input.setAttribute("autocapitalize", "off");
        input.setAttribute("spellcheck", "false");
        field.append(ps1, input);

        list = el("div", "go-list");
        list.id = "go-list";
        list.setAttribute("role", "listbox");
        list.setAttribute("aria-label", "Results");
        foot = el("p", "go-foot");
        dialog.append(field, list, foot);
        document.body.append(dialog);

        input.addEventListener("input", render);
        input.addEventListener("keydown", function (ev) {
            if (ev.key === "ArrowDown") {
                ev.preventDefault();
                select(at + 1);
            } else if (ev.key === "ArrowUp") {
                ev.preventDefault();
                select(at - 1);
            } else if (ev.key === "Enter") {
                ev.preventDefault();
                activate(shown[at]);
            }
        });
        list.addEventListener("mousemove", function (ev) {
            var option = ev.target.closest(".go-option");
            if (option && Number(option.dataset.at) !== at) select(Number(option.dataset.at));
        });
        list.addEventListener("click", function (ev) {
            var option = ev.target.closest(".go-option");
            if (option) activate(shown[Number(option.dataset.at)]);
        });
        // A click on the dimmed page around the box closes it
        dialog.addEventListener("click", function (ev) {
            if (ev.target === dialog) dialog.close();
        });
    }

    function open() {
        if (!dialog) build();
        if (dialog.open) return;
        var page = slug(currentFile());
        items = collect();
        input.value = "";
        ps1.textContent = "anne@whitman:" + (page === "~" ? "~" : "~/" + page) + "$";
        input.placeholder = isTerminal() ? "cd somewhere, or try help" : "Search pages, games and looks";
        foot.textContent = isTerminal()
            ? "↑↓ move   ⏎ run   esc exit"
            : "↑↓ to move · Enter to go · Esc to close";
        render();
        dialog.showModal();
        input.focus();
    }

    function typingSomewhere(target) {
        return target.closest && target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])");
    }

    document.addEventListener("click", function (ev) {
        if (ev.target.closest && ev.target.closest("[data-go-open]")) open();
    });

    document.addEventListener("keydown", function (ev) {
        if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && !ev.shiftKey && ev.key.toLowerCase() === "k") {
            ev.preventDefault();
            if (dialog && dialog.open) dialog.close();
            else open();
        } else if (ev.key === "/" && !ev.metaKey && !ev.ctrlKey && !ev.altKey && !typingSomewhere(ev.target)) {
            ev.preventDefault();
            open();
        }
    });

    // The header shows Cmd+K on Macs; everyone else gets Ctrl+K
    document.addEventListener("navbar-loaded", function () {
        if (IS_MAC) return;
        document.querySelectorAll(".nav-go-key").forEach(function (key) {
            key.textContent = "Ctrl K";
        });
    });
})();

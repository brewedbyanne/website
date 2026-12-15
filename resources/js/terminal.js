/*
 * The Terminal theme's command prompt: a little box at the bottom of every page where you can
 * type `help`, `ls`, `cd games` and so on.
 *
 * It's added to every page, and themes/terminal.css hides it in every other theme, so switching
 * themes needs nothing from this script. It never takes focus by itself.
 */
(function () {
    var PAGES = {
        home: "index.html",
        experience: "experience.html",
        education: "education.html",
        contact: "contact.html",
        games: "games.html",
        books: "books.html",
        stats: "stats.html",
        "build-notes": "build-notes.html",
        query: "query.html",
        now: "now.html",
        "ship-it": "ship-it.html",
        "dial-it-in": "dial-it-in.html",
        guestbook: "guestbook.html",
        beer: "beer.html",
    };
    var THEMES = ["default", "journalistic", "video-game", "upside-down", "terminal", "beer"];
    var history = [];
    var historyAt = 0;

    var here = (location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "") || "index";
    var page = Object.keys(PAGES).filter(function (name) {
        return PAGES[name].replace(/\.html$/, "") === here;
    })[0] || "home";

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    var box = el("section", "term-prompt");
    box.setAttribute("aria-label", "Command prompt");
    var intro = el("p", "term-intro", "Last login: just now on ttys001. Type 'help' and press Enter.");
    var output = el("div", "term-output");
    output.setAttribute("aria-live", "polite");
    var line = el("div", "term-line");
    var ps1 = el("span", "term-ps1", "anne@whitman:~/" + (page === "home" ? "" : page) + "$");
    var input = el("input", "term-input");
    input.type = "text";
    input.setAttribute("aria-label", "Type a command, like help");
    input.setAttribute("autocomplete", "off");
    input.setAttribute("autocapitalize", "off");
    input.setAttribute("spellcheck", "false");
    line.append(ps1, input);
    box.append(intro, output, line);

    function say(text, kind) {
        var p = el("p", kind ? "is-" + kind : "", text);
        output.append(p);
        return p;
    }

    // ---------- For the silly commands (type 'silly'): things that happen over a second or two ----------

    var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function later(ms, fn) {
        setTimeout(function () {
            fn();
            box.scrollIntoView({ block: "end" });
        }, ms);
    }

    function pick(list, notThis) {
        var choice;
        do {
            choice = list[Math.floor(Math.random() * list.length)];
        } while (list.length > 1 && choice === notThis);
        return choice;
    }

    // Shake something by adding a class for a moment (terminal.css has the shakes; calm visitors get none)
    function shake(target, className) {
        target.classList.remove(className);
        void target.offsetWidth; // so pressing it again restarts the shake
        target.classList.add(className);
        setTimeout(function () { target.classList.remove(className); }, 1600);
    }

    // Flip one line of output through some frames, like a flipbook (calm visitors just see the last one)
    function flipbook(frames, ms, done) {
        var p = say(frames[calm ? frames.length - 1 : 0]);
        var i = calm ? frames.length : 0;
        var timer = setInterval(function () {
            i++;
            if (i >= frames.length) {
                clearInterval(timer);
                if (done) later(150, done);
                return;
            }
            p.textContent = frames[i];
        }, ms);
    }

    var PRIZES = [
        "It's a Labubu! It's grinning at you with all its pointy teeth. 😁",
        "It's... one sock. 🧦 Just one sock. Where did the other one go?",
        "It's a potato wearing bunny ears. 🥔🐰",
        "It's empty! The Labubu ran away. Check under your bed! 🛏️",
        "It's a tiny dinosaur. It says RAWR. 🦖",
        "It's a Labubu in a banana costume. 🍌 So fancy.",
        "It's a rubber duck. Quack quack. 🦆",
        "It's a Labubu, but it's upside down and very confused. 🙃",
    ];
    var JOKES = [
        ["What do you call a sleeping dinosaur?", "A dino-snore!"],
        ["Why did the cookie go to the doctor?", "It felt crummy!"],
        ["What do you call a bear with no teeth?", "A gummy bear!"],
        ["What did the ocean say to the beach?", "Nothing. It just waved!"],
        ["Why did the banana go to the doctor?", "It wasn't peeling well!"],
        ["What's a robot's favorite snack?", "Computer chips!"],
        ["What do you call a fish with no eyes?", "A fsh!"],
        ["What has four wheels and flies?", "A garbage truck!"],
        ["Knock knock!\nWho's there?\nInterrupting cow.\nInterrupting c-", "MOOOOO! 🐄"],
    ];
    var lastPrize, lastJoke, boxesOpened = 0;

    function go(name) {
        if (!name || name === "~" || name === "/" || name === "..") name = "home";
        name = name.replace(/^~?\//, "").replace(/\/$/, "").replace(/\.html$/, "").toLowerCase();
        if (name === "index") name = "home";
        if (!PAGES[name]) {
            say("cd: no such page: " + name + ". Try 'ls'.", "error");
            return;
        }
        if (name === page) {
            say("You're already here.");
            return;
        }
        location.href = PAGES[name];
    }

    function setTheme(name) {
        // The theme menu's buttons know how to switch (see theme.js), so press the right one
        var button = document.querySelector('[data-set-theme="' + name + '"]');
        if (button) button.click();
    }

    var COMMANDS = {
        help: function () {
            say([
                "ls                list the pages",
                "cd <page>         go to a page (cd games, cd ..)",
                "pwd               where am I?",
                "whoami            who's this site about?",
                "theme [name]      list the themes, or switch to one",
                "play              something to do",
                "guestbook --sign  sign my guestbook",
                "mail              email me",
                "date              what time is it here?",
                "echo <words>      say something back",
                "history           what you've typed",
                "clear             clear the screen",
                "exit              leave the terminal (back to the default theme)",
                "",
                "Press Cmd+K (or Ctrl+K, or /) anywhere to jump straight to a page.",
            ].join("\n"));
        },
        ls: function () {
            say(Object.keys(PAGES).join("   "));
        },
        cd: function (args) {
            go(args[0]);
        },
        // Pages, plus the two profiles the contact page lists (open github.com/brewedbyanne)
        open: function (args) {
            var target = (args[0] || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");
            var outside = /^github\.com(\/|$)/.test(target) ? "https://github.com/brewedbyanne"
                : /^linkedin\.com(\/|$)/.test(target) ? "https://www.linkedin.com/in/anne-whitman" : null;
            if (!outside) {
                go(args[0]);
                return;
            }
            say("Opening " + outside.replace("https://", "") + " in a new tab...");
            window.open(outside, "_blank", "noopener");
        },
        mail: function () {
            say("Opening your mail app. (No mail app? It's anne@whitman.page.)");
            location.href = "mailto:anne@whitman.page?subject=Hi%20There!";
        },
        pwd: function () {
            say("/home/anne/" + (page === "home" ? "" : page));
        },
        whoami: function () {
            say("anne: Senior Full Stack Engineer. Mom around the clock. Book worm by bedtime Kindle.\n" +
                "Craft beer enthusiast by weekend. Converts coffee into code (and lately, into prompts).");
        },
        theme: function (args) {
            var current = document.documentElement.dataset.theme;
            if (!args[0]) {
                say(THEMES.map(function (t) { return (t === current ? "* " : "  ") + t; }).join("\n"));
                return;
            }
            if (THEMES.indexOf(args[0]) < 0) {
                say("theme: no theme called " + args[0] + ". Try 'theme' to list them.", "error");
                return;
            }
            say(args[0] === current ? "Already using " + args[0] + "." : "Switching to " + args[0] + "...");
            setTheme(args[0]);
        },
        // On the guestbook page this jumps to the form; anywhere else it goes there
        guestbook: function () {
            var name = document.getElementById("gb-name");
            if (!name) {
                go("guestbook");
                return;
            }
            say("Opening the form. Be nice!");
            name.scrollIntoView({ block: "center" });
            name.focus();
        },
        play: function () {
            say("Grown-ups: today's puzzles are at 'cd query' (SQL), 'cd ship-it' (A/B tests), 'cd dial-it-in' (espresso)\n" +
                "and 'cd beer' (Guess the Pour).\n" +
                "Kids (and kids at heart): 'cd games', or type 'silly'.");
        },
        date: function () {
            say(new Date().toString());
        },
        echo: function (args) {
            say(args.join(" "));
        },
        history: function () {
            say(history.map(function (h, i) { return String(i + 1).padStart(4) + "  " + h; }).join("\n") || "Nothing yet.");
        },
        clear: function () {
            output.textContent = "";
            intro.hidden = true;
        },
        exit: function () {
            say("logout");
            setTheme("default");
        },
        sudo: function () {
            say("anne is not in the sudoers file. This incident will be reported.", "error");
        },
        rm: function () {
            say("Nice try. This site is held together with CSS and hope.", "error");
        },
        vim: function () {
            say("You'd never find your way out. Try 'help' instead.");
        },
        coffee: function () {
            say("Brewing... ☕ Done. That's cup three. Don't tell anyone.");
        },
        beer: function () {
            say("🍺 It's five o'clock somewhere. Try 'cd beer' for my brewery passport.");
        },
        hello: function () {
            say("Hi! Type 'help' to see what I can do.");
        },

        // ---------- Silly stuff, mostly for kids (left out of 'help'; 'play' points here) ----------

        silly: function () {
            say([
                "Silly stuff to type:",
                "  labubu    open a mystery box",
                "  joke      hear a joke",
                "  dance     watch me dance",
                "  vroom     zoom zoom",
                "  sneeze    uh oh...",
                "  fart      you know what this does",
            ].join("\n"));
        },
        // A blind box: shake it, then see what's inside (now and then a golden one)
        labubu: function () {
            say("📦 You got a mystery box! Shake, shake, shake...");
            shake(box, "is-shaking");
            later(1300, function () {
                boxesOpened++;
                if (Math.random() < 1 / 12) {
                    say("✨ SECRET EDITION ✨ A GOLDEN Labubu! Quick, go show a grown-up! 🏆");
                } else {
                    lastPrize = pick(PRIZES, lastPrize);
                    say(lastPrize);
                }
                if (boxesOpened === 1) say("Type 'labubu' again to open another one!");
            });
        },
        joke: function () {
            lastJoke = pick(JOKES, lastJoke);
            var punchline = lastJoke[1];
            say(lastJoke[0]);
            later(2000, function () { say(punchline + " 😂"); });
        },
        dance: function () {
            var moves = [
                "  o  \n /|\\ \n / \\ ",
                " \\o/ \n  |  \n / \\ ",
                "  o/ \n /|  \n / > ",
                " \\o  \n  |\\ \n < \\ ",
            ];
            var steps = [0, 1, 2, 1, 3, 1, 2, 3];
            var notes = ["♪", "  ♫", "♪ ♫", "  ♪ ♫"];
            var frames = [];
            for (var i = 0; i < 20; i++) frames.push(notes[i % 4] + "\n" + moves[steps[i % 8]]);
            frames.push(" \n" + moves[0]);
            flipbook(frames, 230, function () { say("*takes a bow* Thank you, thank you. 🙇"); });
        },
        // The car drives in from the right, exhaust trailing behind it
        vroom: function () {
            var frames = [];
            for (var gap = 22; gap >= 0; gap -= 2) frames.push(" ".repeat(gap) + "🚗💨");
            flipbook(frames, 70, function () { say("VROOM VROOM! Beep beep!"); });
        },
        // Builds up for a second, then the whole page jumps
        sneeze: function () {
            var p = say("ah...");
            later(500, function () { p.textContent = "ah... ah..."; });
            later(1000, function () { p.textContent = "ah... ah... AAAH..."; });
            later(1600, function () {
                p.textContent = "ah... ah... AAAH... CHOOOOO! 🤧";
                shake(document.body, "term-sneezed");
            });
            later(2600, function () { say("Sorry! I think I got some on your screen. 🧻"); });
        },
        fart: function () {
            say(pick(["pfffffffffT 💨", "BRAAAAAAP 💨", "squeeeeeeeak... 💨", "pbbbbbbbbt 💨"]));
            shake(box, "is-wobbling");
            later(900, function () { say("...excuse me! 😳"); });
            later(2100, function () { say("(It wasn't me. It was the computer.)"); });
        },
    };
    COMMANDS.emacs = COMMANDS.vim;
    COMMANDS.nano = COMMANDS.vim;
    COMMANDS.hi = COMMANDS.hello;
    COMMANDS.man = COMMANDS.help;
    COMMANDS.labubus = COMMANDS.labubu;
    COMMANDS.jokes = COMMANDS.joke;
    COMMANDS.zoom = COMMANDS.vroom;
    COMMANDS.achoo = COMMANDS.sneeze;
    COMMANDS.toot = COMMANDS.fart;

    function run(text) {
        var words = text.trim().split(/\s+/);
        var name = (words.shift() || "").toLowerCase();
        say((page === "home" ? "~" : "~/" + page) + "$ " + text, "command");
        if (!name) return;
        history.push(text);
        historyAt = history.length;
        if (COMMANDS[name]) COMMANDS[name](words);
        else say(name + ": command not found. Try 'help'.", "error");
    }

    input.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") {
            run(input.value);
            input.value = "";
            box.scrollIntoView({ block: "end" });
        } else if (ev.key === "ArrowUp" && history.length) {
            ev.preventDefault();
            historyAt = Math.max(0, historyAt - 1);
            input.value = history[historyAt];
        } else if (ev.key === "ArrowDown" && history.length) {
            ev.preventDefault();
            historyAt = Math.min(history.length, historyAt + 1);
            input.value = history[historyAt] || "";
        } else if (ev.key === "Tab" && /^(cd|open) \S*$/.test(input.value)) {
            // Finish a page name, like a real shell (only when there's exactly one match)
            var start = input.value.split(" ")[1];
            var matches = Object.keys(PAGES).filter(function (p) { return p.indexOf(start) === 0; });
            if (matches.length === 1) {
                ev.preventDefault();
                input.value = input.value.split(" ")[0] + " " + matches[0];
            }
        }
    });

    // Clicking anywhere on the box puts you at the prompt (but leaves text selection alone)
    box.addEventListener("click", function () {
        if (!window.getSelection().toString()) input.focus();
    });

    // Go anywhere (go.js) hands over anything typed there that isn't a page, so its commands run here
    window.termRun = function (text) {
        run(text);
        box.scrollIntoView({ block: "end" });
        input.focus({ preventScroll: true });
    };

    function mount() {
        var main = document.querySelector("main");
        (main ? main.parentNode : document.body).insertBefore(box, main ? main.nextSibling : null);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
    else mount();
})();

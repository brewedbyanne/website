const gettingToKnowMe = {
    personal: {
        hobbies: [
            'On weekends you can find me taste-testing the latest release and raiding the food truck at a (semi-)local brewery.',
            'You can usually find me "hiking" (but not, like... real hiking) in order to indulge in nearby craft beers / food trucks.',
            'I love reading, netflix-binging, and retro video games (Super Mario 64, Zelda Ocarina of Time, etc.)',
            'I spend my days converting coffee into code.',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
        ],
        tidbits: [
            'I\'m a grammar snob.',
            'I love hawaiian pizza.',
            'I\'m way too invested in the 90 Day Fiance Franchise.',
            'I hate flavored coffee - coffee IS a flavor.',
            'I\'ve read the Harry Potter series more times than I am willing to put in print, but I will never finish the movies.',
            'I am basically Hermione Granger.',
            'Books or nothing (keep your e-readers away).',
            'I live for Fall.',
            'My 2021 Spotify Wrapped aura was FOCUSED and BOLD.',
            'abc',
            'xyz',
            'I\'m anti-oxford comma.',
        ],
    },
    professional: {
        background: [
            'The first seven years of my professional career were spent in supply chain planning roles and project management',
            'When I worked at Hartz Mountain as a CSM, I started dabbling in MS Excel. I got so excited about the fact that I could '
            + 'write a formula to do my work for me. I started nesting formulas inside of formulas. Once a coworker in IT saw what '
            + 'I was doing, he suggested I take a class at my local community college learning how to code, and the rest is history.',
            'I went back to school at night while continuing to work in suppy chain planning during the day. Once I received my A.S. in '
            + 'Computer Science from my community college, I quit my job and pursued my bachelor degree full time at Rutgers University.',
            'After graduating with my B.S. in Computer Science from Rutgers University, (or technically just slightly before graduating), '
            + 'I started as a Junior Full-Stack Engineer at SiteCompli, a small SAAS company is New York City, where I moved up to '
            + 'a mid-level Full Stack Engineer after a year or so.',
            'My passion is in Full Stack development. I enjoy building out the UI as well as programming the back end to handle all '
            + 'sorts of robust scenarios.',
        ],
        skills: [
            '5+ years of hands on PHP experience (proficient).',
            '5+ years of hands on JS/jQuery experience (moderately proficient).',
            '5+ years of hands on MySQL Experience (using MySQLWorkbench) - (proficient)',
            '4+ years of React.js experience (proficient).',
            'I have worked limitedly in React Native at my current position (and am very comfortable with React.js).',
            'I have worked limitedly in Python at my current position (and have used it more robustly in the past). ',
            '5+ years of hands on HTML and CSS (moderately proficient).',
            '5+ years of hands on CLI-only git (proficient).',
            '4+ years working in IntelliJ (proficient).',
            '5+ years coding in a macOS / Linux OS environment using either Virutal Machines or Docker Containers',
        ],
    },
};

// Load the shared header into every page and mark the link for the page we're on.
// (The ?v= is explained in .htaccess.)
function loadNavbar() {
    $("#navbar").load("navbar.html?v=3", function () {
        // The games page is also at /games (see .htaccess), so compare names without ".html"
        const currentPage = (location.pathname.split("/").pop() || "index").replace(/\.html$/, "") + ".html";
        $(this).find(`a[href="${currentPage}"]`).attr("aria-current", "page");
        // Its menu (Work, Play or This site) gets marked too
        $(this).find(".nav-group").has("a[aria-current]").attr("data-current", "");

        // Lets theme.js mark the current theme, and go.js read the links
        document.dispatchEvent(new Event("navbar-loaded"));
    });
}

// The header's menus: Work, Play and This site, the This site is ugly swatch, and on phones the
// Menu button that opens all of it as one sheet. Each is a button whose aria-expanded the CSS
// reads to show or hide what it controls. Only one stays open at a time.
function setNavbarListeners() {
    const TOGGLES = ".nav-group-toggle, .nav-looks-toggle, .menu-toggle";

    function closeAll(except) {
        $(TOGGLES).not(except).attr("aria-expanded", "false");
    }

    $(document).on("click", TOGGLES, function () {
        const opening = $(this).attr("aria-expanded") !== "true";
        // The Menu sheet holds the other menus, so opening one of those leaves it open
        closeAll($(this).add(".menu-toggle[aria-expanded='true']"));
        $(this).attr("aria-expanded", String(opening));
    });

    // A click anywhere outside the open menu closes it. Picking a page closes it too; picking a
    // look doesn't, so you can flip through all five.
    $(document).on("click", function (ev) {
        const $open = $(TOGGLES).filter("[aria-expanded='true']");
        if (!$open.length) return;
        const inside = $(ev.target).closest(".nav-group, .nav-looks, .menu-toggle, .site-menu").length;
        if (!inside || $(ev.target).closest(".nav-panel a, .nav-hi").length) closeAll();
    });

    // Escape closes the open menu and puts you back on its button
    $(document).on("keydown", function (ev) {
        if (ev.key !== "Escape") return;
        const $open = $(TOGGLES).filter("[aria-expanded='true']");
        if ($open.length) {
            closeAll();
            $open.last().trigger("focus");
        }
    });

    // Tabbing out of a dropped-down menu closes it (on phones the sheet stays open)
    $(document).on("focusout", ".nav-group, .nav-looks", function (ev) {
        if (!ev.relatedTarget || this.contains(ev.relatedTarget)) return;
        $(this).children(".nav-group-toggle, .nav-looks-toggle").attr("aria-expanded", "false");
    });
}

// Project details page: show one project at a time. Each link points at its project's id,
// so a link like projects_details.html#http opens straight to that project.
function showProject(id) {
    const $project = $(".project").filter(function () {
        return this.id === id;
    });
    if (!$project.length) {
        return;
    }

    $(".project").prop("hidden", true);
    $project.prop("hidden", false);
    $(".project-list a").removeAttr("aria-current").filter(`[href="#${id}"]`).attr("aria-current", "true");
}

function setProjectListeners() {
    $(".project-list").on("click", "a", function (ev) {
        ev.preventDefault();
        const id = this.hash.slice(1);
        showProject(id);
        history.replaceState(null, "", "#" + id);
    });

    // Opening the page with a #project, or changing the # by hand
    if (location.hash) {
        showProject(location.hash.slice(1));
    }
    $(window).on("hashchange", function () {
        showProject(location.hash.slice(1));
    });
}

function startAnimations() {
    // when hovering over the main picture, toggle back and forth between pictures.
    $(".profilePic").mouseenter(function () {
        $("#us").show();
        $("#me").hide();
    });
    $(".profilePic").mouseleave(function () {
        $("#me").show();
        $("#us").hide();
    });
};

function updateHexSquareColor(hexcode) {
    if (hexcode.length && hexcode[0] !== '#') {
        hexcode = `#${hexcode}`;
    }

    var $div = $("<div>");
    $div.css("border", `1px solid ${hexcode}`);

    if ($div.css("border-color") === '') {
        // not a valid code, clear box and set to #FFFFFF 
        $("#hex-code-input").val('')
        hexcode = "#FFFFFF";
    } else {
        $("#hex-code-input").val(hexcode.toUpperCase());
    }

    $(".hex-square").css('background', hexcode);
}

function getRandomIndexFromArray(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function setStoryListeners() {
    $(".story-button-container").on('click', '#story-time-button', function () {
        $(".story-text-container").html("<p>Ok, sit tight and I'll tell you my story.  What would you like to know?</p>");
        $(".story-button-container").html('<button id="profButton">Professional Story</button><button id="personalButton">Personal Story</button>');
    });

    $(".story-button-container").on('click', '#profButton', function () {
        $(".story-text-container").html("<p>Good choice, what exactly are you interested in knowing?</p>");
        $(".story-button-container").html('<button id="backgroundButton">Give me some background info</button><button id="skillsButton">All about the skills</button><button id="story-time-button">Go Back</button>');
    });

    $(".story-button-container").on('click', '#backgroundButton', function () {
        $(".story-text-container").html(getRandomIndexFromArray(gettingToKnowMe.professional.background));
        $(".story-button-container").html('<button id="backgroundButton">Another!</button><button id="profButton">Go Back</button>');
    });

    $(".story-button-container").on('click', '#skillsButton', function () {
        $(".story-text-container").html(getRandomIndexFromArray(gettingToKnowMe.professional.skills));
        $(".story-button-container").html('<button id="skillsButton">More!</button><button id="profButton">Go Back</button>');
    });

    $(".story-button-container").on('click', '#personalButton', function () {
        $(".story-text-container").html("<p>Ok, let's get personal.</p>");
        $(".story-button-container").html('<button id="hobbyButton">Spending Downtime</button><button id="tidbitsButton">Some Tidbits</button><button id="story-time-button">Go Back</button>');
    });

    $(".story-button-container").on('click', '#hobbyButton', function () {
        $(".story-text-container").html(getRandomIndexFromArray(gettingToKnowMe.personal.hobbies));
        $(".story-button-container").html('<button id="hobbyButton">What else?</button><button id="personalButton">Go Back</button>');
    });

    $(".story-button-container").on('click', '#tidbitsButton', function () {
        $(".story-text-container").html(getRandomIndexFromArray(gettingToKnowMe.personal.tidbits));
        $(".story-button-container").html('<button id="tidbitsButton">Again Again!</button><button id="personalButton">Go Back</button>');
    });
}

// Theme switching lives in theme.js (it has to run earlier than this file).
$(function () {
    loadNavbar();
    setNavbarListeners();
    setProjectListeners();
    startAnimations();
    setStoryListeners();

    // todo: move to new JS file when moving to new file
    $("#hex-code-input").on('change', function (e) {
        let hexcode = e.target.value;
        updateHexSquareColor(hexcode);
    });

    // Fold a section away by clicking its heading. Only the video game theme hides
    // folded sections (.hide-game-panel), so this has no visible effect in the other themes.
    $(".game-accordion").on("click", function () {
        $(this).next(".game-accordion-panel").toggleClass("hide-game-panel");
    });

    // Contact page: Copy puts the email address on the clipboard (handy without a mail app).
    // If the browser won't allow that, it selects the address so it can be copied by hand.
    $(".contact-copy").on("click", function () {
        const button = this;
        const address = button.dataset.copy;
        const say = function (text) {
            button.textContent = text;
            clearTimeout(button.resetTimer);
            button.resetTimer = setTimeout(function () { button.textContent = "Copy"; }, 2000);
        };
        const selectIt = function () {
            const detail = button.closest(".contact-card").querySelector(".contact-detail");
            const range = document.createRange();
            range.selectNodeContents(detail);
            getSelection().removeAllRanges();
            getSelection().addRange(range);
            say("Selected");
        };
        if (navigator.clipboard) {
            navigator.clipboard.writeText(address).then(function () { say("Copied!"); }, selectIt);
        } else {
            selectIt();
        }
    });

    // The Squash the Bugs button on the games page. The game's code loads the first time it's pressed.
    $("#bug-squash-start").on("click", function () {
        if (window.BugSquash) {
            window.BugSquash.open();
        } else {
            $.getScript("resources/js/bug-squash.js", function () {
                window.BugSquash.open();
            });
        }
    });
});

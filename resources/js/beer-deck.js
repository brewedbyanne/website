/*
 * A swipe deck: one card on top, drag it right for yes or left for no (or use the buttons, or
 * the arrow keys while the deck has focus). Used twice: visitors' "Been there?" deck on /beer
 * (beer.js) and Anne's brewery sorter (guestbook-admin/beer.php).
 *
 *   const deck = BeerDeck(element, {
 *       cards: [...],                       // anything; render draws each one
 *       render: (card) => element,          // the card's face
 *       yes: "Been", no: "Not yet",         // button and stamp words
 *       skip: "Skip",                       // optional third button (also the down arrow)
 *       onAnswer: (card, "yes" | "no" | "skip") => {},
 *       onEmpty: () => {},                  // after the last card
 *   });
 *   deck.setCards(cards)   start over with these cards
 *   deck.count()           how many are left
 *
 * The page's stylesheet draws it: .deck, .deck-stack, .deck-card, .deck-stamp, .deck-buttons.
 * While a card is dragged it gets a transform and --deck-pull (-1 to 1), which the stamp fades
 * in with.
 */
(function () {
    "use strict";

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    window.BeerDeck = function (root, opts) {
        let cards = (opts.cards || []).slice();
        let busy = false;
        // A card sliding away finishes on a timer; setCards cancels it so it can't drop a card
        // from the new list
        let leaving = 0;

        root.classList.add("deck");
        const stack = el("div", "deck-stack");
        const buttons = el("div", "deck-buttons");
        const noButton = el("button", "deck-no", opts.no);
        const yesButton = el("button", "deck-yes", opts.yes);
        noButton.type = yesButton.type = "button";
        noButton.setAttribute("aria-label", opts.no + " (left arrow)");
        yesButton.setAttribute("aria-label", opts.yes + " (right arrow)");
        buttons.append(noButton);
        let skipButton = null;
        if (opts.skip) {
            skipButton = el("button", "deck-skip", opts.skip);
            skipButton.type = "button";
            buttons.append(skipButton);
        }
        buttons.append(yesButton);
        const live = el("p", "deck-live");
        live.setAttribute("aria-live", "polite");
        root.replaceChildren(stack, buttons, live);

        function face(card, top) {
            const node = el("article", "deck-card" + (top ? " is-top" : " is-next"));
            node.append(opts.render(card));
            const stampYes = el("span", "deck-stamp deck-stamp-yes", opts.yes);
            const stampNo = el("span", "deck-stamp deck-stamp-no", opts.no);
            stampYes.setAttribute("aria-hidden", "true");
            stampNo.setAttribute("aria-hidden", "true");
            node.append(stampYes, stampNo);
            if (top) {
                node.tabIndex = 0;
                node.setAttribute("aria-roledescription", "card");
            } else {
                node.setAttribute("aria-hidden", "true");
                node.inert = true;
            }
            return node;
        }

        function draw() {
            stack.replaceChildren();
            const disabled = cards.length === 0;
            [noButton, yesButton, skipButton].forEach((b) => { if (b) b.disabled = disabled; });
            root.classList.toggle("is-empty", disabled);
            if (disabled) {
                if (opts.onEmpty) opts.onEmpty();
                return;
            }
            if (cards[1]) stack.append(face(cards[1], false));
            const top = face(cards[0], true);
            stack.append(top);
            drag(top);
        }

        // The answer is reported right away, so an Undo pressed while the card is still sliding
        // away takes back this answer and not the one before it
        function answer(kind, card, node) {
            if (busy || !cards.length) return;
            busy = true;
            const sign = kind === "yes" ? 1 : kind === "no" ? -1 : 0;
            const before = cards;
            live.textContent = (kind === "yes" ? opts.yes : kind === "no" ? opts.no : opts.skip) + ".";
            opts.onAnswer(card, kind);
            // onAnswer started the deck over, so there's nothing left to slide away
            if (cards !== before) return;
            const done = () => {
                leaving = 0;
                cards.shift();
                busy = false;
                draw();
            };
            if (!node || reduceMotion()) {
                done();
                return;
            }
            node.classList.add("is-leaving");
            node.style.setProperty("--deck-pull", String(sign));
            node.style.transform = sign
                ? `translateX(${sign * 130}%) rotate(${sign * 18}deg)`
                : "translateY(40%) scale(.9)";
            node.style.opacity = "0";
            leaving = setTimeout(done, 260);
        }

        function topNode() {
            return stack.querySelector(".deck-card.is-top");
        }

        function drag(node) {
            let startX = 0;
            let startY = 0;
            let dx = 0;
            let id = null;

            node.addEventListener("pointerdown", (ev) => {
                if (ev.button !== 0 || ev.target.closest("a, button, input, textarea, select")) return;
                id = ev.pointerId;
                startX = ev.clientX;
                startY = ev.clientY;
                dx = 0;
                node.setPointerCapture(id);
                node.classList.add("is-dragging");
            });
            node.addEventListener("pointermove", (ev) => {
                if (ev.pointerId !== id) return;
                dx = ev.clientX - startX;
                const dy = (ev.clientY - startY) * 0.3;
                const pull = Math.max(-1, Math.min(1, dx / (node.offsetWidth * 0.4)));
                node.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 18}deg)`;
                node.style.setProperty("--deck-pull", pull.toFixed(2));
            });
            const end = (ev) => {
                if (ev.pointerId !== id) return;
                id = null;
                node.classList.remove("is-dragging");
                if (Math.abs(dx) > node.offsetWidth * 0.3) {
                    answer(dx > 0 ? "yes" : "no", cards[0], node);
                } else {
                    node.style.transform = "";
                    node.style.setProperty("--deck-pull", "0");
                }
            };
            node.addEventListener("pointerup", end);
            node.addEventListener("pointercancel", end);
        }

        noButton.addEventListener("click", () => answer("no", cards[0], topNode()));
        yesButton.addEventListener("click", () => answer("yes", cards[0], topNode()));
        if (skipButton) skipButton.addEventListener("click", () => answer("skip", cards[0], topNode()));
        root.addEventListener("keydown", (ev) => {
            if (ev.target.closest("input, textarea, select")) return;
            const kind = { ArrowRight: "yes", ArrowLeft: "no", ArrowDown: opts.skip ? "skip" : null }[ev.key];
            if (!kind || !cards.length) return;
            ev.preventDefault();
            answer(kind, cards[0], topNode());
            // Keep the keys working on the next card
            requestAnimationFrame(() => setTimeout(() => { const t = topNode(); if (t) t.focus(); }, 280));
        });

        draw();
        return {
            setCards(next) {
                clearTimeout(leaving);
                leaving = 0;
                busy = false;
                cards = next.slice();
                draw();
            },
            count: () => cards.length,
        };
    };
})();

/*
 * The guestbook page (guestbook.html). Entries come from api/guestbook.php, which only hands out
 * the ones Anne approved (on guestbook-admin/). Everything a visitor typed goes on the page with
 * textContent, never as HTML.
 *
 * After signing, the visitor's own entry is kept in this browser's localStorage (guestbook.mine)
 * and shown to them alone, marked as waiting, until it turns up in the approved list.
 */
(() => {
    const API = "api/guestbook.php";
    const MINE_KEY = "guestbook.mine";
    const MINE_DAYS = 30;   // an entry never approved in a month was most likely deleted
    const $ = (sel) => document.querySelector(sel);

    const form = $(".gb-form");
    const list = $(".gb-entries");
    const status = $(".gb-status");
    const more = $(".gb-more");
    let token = null;
    let oldest = 0;
    const seen = new Set();

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    const longDate = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

    function entryNode(entry, mine) {
        const li = el("li", "gb-entry" + (mine ? " is-mine" : ""));
        li.append(el("p", "gb-message", entry.message));
        const by = el("p", "gb-by");
        by.append(el("span", "gb-name", entry.name), " ");
        const when = el("time", "", longDate(entry.created));
        when.dateTime = entry.created;
        by.append(when);
        li.append(by);
        if (mine) li.append(el("p", "gb-waiting", "Only you can see this until I've read it."));
        return li;
    }

    // ---------- Your own entries, waiting to be read ----------

    function loadMine() {
        try {
            const mine = JSON.parse(localStorage.getItem(MINE_KEY));
            return Array.isArray(mine) ? mine : [];
        } catch (e) {
            return [];
        }
    }

    function saveMine(mine) {
        try {
            if (mine.length) localStorage.setItem(MINE_KEY, JSON.stringify(mine));
            else localStorage.removeItem(MINE_KEY);
        } catch (e) { /* private browsing: fine, it just won't be remembered */ }
    }

    function showMine() {
        list.querySelectorAll(".is-mine").forEach((node) => node.remove());
        const cutoff = Date.now() - MINE_DAYS * 864e5;
        const waiting = loadMine().filter((e) => !seen.has(e.id) && Date.parse(e.created) > cutoff);
        saveMine(waiting);
        waiting.slice().reverse().forEach((entry) => list.prepend(entryNode(entry, true)));
        updateEmpty();
    }

    // ---------- The approved entries ----------

    function updateEmpty() {
        $(".gb-empty").hidden = list.children.length > 0;
    }

    function load(before) {
        more.disabled = true;
        return fetch(before ? `${API}?before=${before}` : API, { cache: "no-store" })
            .then((r) => r.json())
            .then((data) => {
                if (!data.ok) throw new Error(data.error);
                token = token || data.token;
                data.entries.forEach((entry) => {
                    seen.add(entry.id);
                    list.append(entryNode(entry, false));
                    oldest = entry.id;
                });
                $(".gb-total").textContent = data.total ? `(${data.total.toLocaleString("en-US")})` : "";
                more.hidden = !data.more;
                more.disabled = false;
                $(".gb-error").hidden = true;
                showMine();
            })
            .catch(() => {
                $(".gb-error").hidden = false;
                more.disabled = false;
            });
    }

    more.addEventListener("click", () => load(oldest));

    // ---------- Signing ----------

    const message = $("#gb-message");
    const count = $(".gb-count span");
    message.addEventListener("input", () => (count.textContent = [...message.value].length));

    function say(text, isError) {
        status.textContent = text;
        status.classList.toggle("is-error", !!isError);
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        // (form.name would be the form's own name, so the fields are looked up by id)
        const name = $("#gb-name").value.trim();
        const text = message.value.trim();
        if (!name) return say("Add your name (a nickname is fine).", true), $("#gb-name").focus();
        if (!text) return say("Write a message first.", true), message.focus();
        if (!token) return say("The guestbook isn't answering right now. Try again in a bit.", true);

        const button = $(".gb-sign");
        button.disabled = true;
        say("Signing…");
        fetch(API, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, message: text, website: $("#gb-website").value, token }),
        })
            .then((r) => r.json())
            .then((result) => {
                if (!result.ok) throw new Error(result.error);
                if (result.id) {
                    const mine = loadMine();
                    mine.push({ id: result.id, name: result.name, message: result.message, created: result.created });
                    saveMine(mine);
                    showMine();
                }
                form.reset();
                count.textContent = "0";
                say("Thanks for signing! Your entry shows up here once I've read it.");
            })
            .catch((error) => say(error.message || "That didn't go through. Try again in a minute.", true))
            .finally(() => (button.disabled = false));
    });

    // ---------- The visitor counter ----------

    // Visits counted by /stats (resources/data/stats.json), the same numbers as the stats page,
    // so there's no separate tracker. Hidden if the numbers aren't there.
    fetch("resources/data/stats.json", { cache: "no-cache" })
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((stats) => {
            const visits = stats.allTime && stats.allTime.visits;
            if (!visits) return;
            const digits = $(".gb-digits");
            String(visits).padStart(6, "0").split("").forEach((d) => digits.append(el("span", "", d)));
            digits.setAttribute("role", "img");
            digits.setAttribute("aria-label", `number ${visits.toLocaleString("en-US")}`);
            $(".gb-counter").hidden = false;
        })
        .catch(() => { /* no counter, no problem */ });

    load(0);
})();

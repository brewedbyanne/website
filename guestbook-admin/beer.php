<?php
/*
 * Anne's brewery sorter: swipe through New Jersey's breweries (resources/js/beer-breweries.js),
 * right for been there, left for not yet, and say what she orders. It also adds breweries the
 * list is missing and approves visitors' notes for /beer.
 *
 * It sits in guestbook-admin/ so the folder's password (cPanel Directory Privacy) covers it
 * too, and like the guestbook's approval page it refuses to run if that protection is missing.
 *
 *   GET  beer.php          the page
 *   GET  beer.php?data=1   every stamp (been, not yet and skipped), added breweries and notes
 *   POST beer.php          {action: stamp | unstamp | add | unadd | approve | delete, ...}
 */
require __DIR__ . '/../api/beer-lib.php';

beer_require_admin();
header('X-Robots-Tag: noindex');
header('Cache-Control: no-store');

try {
    if (isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'POST') {
        act();
    }
    if (isset($_GET['data'])) {
        data();
    }
    page();
} catch (Exception $e) {
    error_log('beer sorter: ' . $e->getMessage());
    gb_fail(500, 'Something went wrong: ' . $e->getMessage());
}

function data()
{
    beer_db();
    gb_json([
        'ok' => true,
        'stamps' => array_map(function ($row) {
            return beer_stamp_out($row, true);
        }, beer_rows('SELECT * FROM stamps')),
        'added' => array_map('beer_added_out', beer_rows('SELECT * FROM added ORDER BY id')),
        'pending' => array_map('beer_note_out', beer_rows("SELECT * FROM notes WHERE status = 'pending' ORDER BY id")),
        'approved' => array_map('beer_note_out', beer_rows("SELECT * FROM notes WHERE status = 'approved' ORDER BY id DESC LIMIT 100")),
    ]);
}

function act()
{
    $data = gb_read_post();
    $action = isset($data['action']) ? $data['action'] : '';
    $db = beer_db();

    if ($action === 'stamp' || $action === 'unstamp' || $action === 'unadd') {
        $brewery = isset($data['brewery']) ? $data['brewery'] : '';
        if (!beer_is_id($brewery)) {
            gb_fail(400, 'Which brewery?');
        }
    }

    if ($action === 'stamp') {
        $status = isset($data['status']) ? $data['status'] : '';
        if (!in_array($status, BEER_STATUSES, true)) {
            gb_fail(400, 'Been, not yet or skip?');
        }
        $pour = beer_field($data, 'pour', BEER_POUR_MAX, '', false);
        $note = beer_field($data, 'note', BEER_NOTE_MAX, '', false, true);
        $query = $db->prepare('INSERT INTO stamps (brewery, status, fav, pour, note, updated)
            VALUES (:brewery, :status, :fav, :pour, :note, :updated)
            ON CONFLICT (brewery) DO UPDATE SET status = excluded.status, fav = excluded.fav,
                pour = excluded.pour, note = excluded.note, updated = excluded.updated');
        $query->bindValue(':brewery', $brewery, SQLITE3_TEXT);
        $query->bindValue(':status', $status, SQLITE3_TEXT);
        $query->bindValue(':fav', $status === 'been' && !empty($data['fav']) ? 1 : 0, SQLITE3_INTEGER);
        $query->bindValue(':pour', $status === 'been' ? $pour : '', SQLITE3_TEXT);
        $query->bindValue(':note', $status === 'been' ? $note : '', SQLITE3_TEXT);
        $query->bindValue(':updated', gb_now(), SQLITE3_TEXT);
        $query->execute();
        $row = beer_rows(prepared('SELECT * FROM stamps WHERE brewery = :id', $brewery));
        gb_json(['ok' => true, 'stamp' => beer_stamp_out($row[0], true)]);
    }

    if ($action === 'unstamp') {
        $query = $db->prepare('DELETE FROM stamps WHERE brewery = :id');
        $query->bindValue(':id', $brewery, SQLITE3_TEXT);
        $query->execute();
        gb_json(['ok' => true]);
    }

    if ($action === 'add') {
        $name = beer_field($data, 'name', BEER_PLACE_MAX, 'What\'s the brewery called?', true);
        $town = beer_field($data, 'town', BEER_PLACE_MAX, 'Which town is it in?', true);
        $region = isset($data['region']) ? $data['region'] : '';
        if (!in_array($region, ['N', 'C', 'S'], true)) {
            gb_fail(400, 'North, Central or South?');
        }
        $url = beer_field($data, 'url', 200, '', false);
        if ($url !== '' && !preg_match('~^https?://[^\s]+$~i', $url)) {
            gb_fail(400, 'The website should start with https://');
        }
        $lat = isset($data['lat']) && $data['lat'] !== '' && $data['lat'] !== null ? (float) $data['lat'] : null;
        $lon = isset($data['lon']) && $data['lon'] !== '' && $data['lon'] !== null ? (float) $data['lon'] : null;
        if ($lat !== null && ($lat < 38.9 || $lat > 41.4 || $lon === null || $lon < -75.6 || $lon > -73.88)) {
            gb_fail(400, 'That spot isn\'t in New Jersey. Leave the map position empty if you\'re not sure.');
        }
        $query = $db->prepare('INSERT INTO added (name, town, region, lat, lon, url, created)
            VALUES (:name, :town, :region, :lat, :lon, :url, :created)');
        $query->bindValue(':name', $name, SQLITE3_TEXT);
        $query->bindValue(':town', $town, SQLITE3_TEXT);
        $query->bindValue(':region', $region, SQLITE3_TEXT);
        $query->bindValue(':lat', $lat, $lat === null ? SQLITE3_NULL : SQLITE3_FLOAT);
        $query->bindValue(':lon', $lat === null ? null : $lon, $lat === null ? SQLITE3_NULL : SQLITE3_FLOAT);
        $query->bindValue(':url', $url, SQLITE3_TEXT);
        $query->bindValue(':created', gb_now(), SQLITE3_TEXT);
        $query->execute();
        $row = beer_rows(prepared('SELECT * FROM added WHERE id = :id', $db->lastInsertRowID()));
        gb_json(['ok' => true, 'added' => beer_added_out($row[0])]);
    }

    // Take back a brewery added by mistake (and its stamp)
    if ($action === 'unadd') {
        if (!preg_match('/^x-(\d+)$/', $brewery, $m)) {
            gb_fail(400, 'Only breweries you added can be removed.');
        }
        $db->exec('BEGIN IMMEDIATE');
        $query = $db->prepare('DELETE FROM added WHERE id = :id');
        $query->bindValue(':id', (int) $m[1], SQLITE3_INTEGER);
        $query->execute();
        $query = $db->prepare('DELETE FROM stamps WHERE brewery = :id');
        $query->bindValue(':id', $brewery, SQLITE3_TEXT);
        $query->execute();
        $db->exec('COMMIT');
        gb_json(['ok' => true]);
    }

    if ($action === 'approve' || $action === 'delete') {
        $id = isset($data['id']) ? (int) $data['id'] : 0;
        $query = $action === 'approve'
            ? $db->prepare("UPDATE notes SET status = 'approved', approved = :now WHERE id = :id AND status = 'pending'")
            : $db->prepare('DELETE FROM notes WHERE id = :id');
        if ($action === 'approve') {
            $query->bindValue(':now', gb_now(), SQLITE3_TEXT);
        }
        $query->bindValue(':id', $id, SQLITE3_INTEGER);
        $query->execute();
        gb_json(['ok' => true, 'changed' => $db->changes()]);
    }

    gb_fail(400, 'Unknown action.');
}

function prepared($sql, $id)
{
    $query = beer_db()->prepare($sql);
    $query->bindValue(':id', $id, is_int($id) ? SQLITE3_INTEGER : SQLITE3_TEXT);
    return $query;
}

function page()
{
    header('Content-Type: text/html; charset=utf-8');
    ?>
<!doctype html>
<html lang="en">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>Brewery sorter</title>
    <style>
        :root {
            color-scheme: light dark;
            --line: color-mix(in srgb, currentColor 18%, transparent);
            --muted: color-mix(in srgb, currentColor 62%, transparent);
            --card: light-dark(#fffdf7, #24211d);
            --yes: #1f8a4c;
            --no: #c2410c;
            --accent: #b7791f;
            font: 17px/1.5 system-ui, sans-serif;
        }

        body {
            max-width: 34rem;
            margin: 0 auto;
            padding: 1rem 1rem 4rem;
        }

        h1 {
            margin: 0;
            font-size: 1.45rem;
        }

        h2 {
            margin: 1.5rem 0 .5rem;
            font-size: 1.05rem;
        }

        a {
            color: inherit;
        }

        button,
        input,
        select,
        textarea {
            font: inherit;
        }

        button {
            padding: .45rem .9rem;
            border: 1px solid var(--line);
            border-radius: 999px;
            background: transparent;
            color: inherit;
            cursor: pointer;
        }

        button.primary {
            border-color: var(--accent);
            background: var(--accent);
            color: #fff;
        }

        button:disabled {
            opacity: .4;
            cursor: default;
        }

        input,
        select,
        textarea {
            box-sizing: border-box;
            width: 100%;
            padding: .5rem .6rem;
            border: 1px solid var(--line);
            border-radius: 8px;
            background: var(--card);
            color: inherit;
        }

        label {
            display: block;
            margin-bottom: .8rem;
        }

        label.check {
            display: flex;
            gap: .5rem;
            align-items: center;
        }

        label.check input {
            width: auto;
        }

        .muted,
        .counts {
            color: var(--muted);
        }

        .counts {
            margin: .1rem 0 .75rem;
            font-size: .9rem;
        }

        .top {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            gap: 1rem;
        }

        .top a {
            font-size: .9rem;
        }

        .tabs {
            display: flex;
            gap: .35rem;
            margin-bottom: 1rem;
            overflow-x: auto;
        }

        .tabs button[aria-selected="true"] {
            border-color: currentColor;
            font-weight: 700;
        }

        /* ---------- The deck ---------- */

        .deck-stack {
            position: relative;
            height: 15rem;
            margin: .5rem 0 1rem;
        }

        .deck-card {
            position: absolute;
            inset: 0;
            display: flex;
            flex-direction: column;
            justify-content: center;
            padding: 1.25rem 1.5rem;
            border: 1px solid var(--line);
            border-radius: 18px;
            background: var(--card);
            box-shadow: 0 10px 30px rgba(0, 0, 0, .15);
            touch-action: pan-y;
            user-select: none;
            cursor: grab;
            transition: transform .25s, opacity .25s;
        }

        .deck-card.is-next {
            transform: scale(.95) translateY(10px);
            opacity: .7;
        }

        .deck-card.is-dragging {
            transition: none;
            cursor: grabbing;
        }

        .deck-card h3 {
            margin: .25rem 0 .5rem;
            font-size: 1.6rem;
            line-height: 1.15;
        }

        .deck-card p {
            margin: 0;
        }

        .deck-stamp {
            position: absolute;
            top: 1rem;
            padding: .1rem .6rem;
            border: 3px solid;
            border-radius: 8px;
            font-weight: 800;
            letter-spacing: .08em;
            text-transform: uppercase;
            opacity: 0;
            pointer-events: none;
        }

        .deck-stamp-yes {
            left: 1rem;
            color: var(--yes);
            transform: rotate(-12deg);
            opacity: calc(var(--deck-pull, 0) * 1.4);
        }

        .deck-stamp-no {
            right: 1rem;
            color: var(--no);
            transform: rotate(12deg);
            opacity: calc(var(--deck-pull, 0) * -1.4);
        }

        .deck-buttons {
            display: flex;
            justify-content: center;
            gap: .75rem;
        }

        .deck-buttons button {
            min-width: 6.5rem;
            padding: .65rem 1rem;
            font-weight: 700;
        }

        .deck-yes {
            border-color: var(--yes) !important;
            color: var(--yes) !important;
        }

        .deck-no {
            border-color: var(--no) !important;
            color: var(--no) !important;
        }

        .deck-live {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
        }

        .deck.is-empty .deck-stack {
            display: grid;
            place-items: center;
            height: 6rem;
            border: 2px dashed var(--line);
            border-radius: 18px;
        }

        .deck.is-empty .deck-stack::after {
            content: "All sorted. Cheers!";
            color: var(--muted);
        }

        .hint {
            margin-top: .9rem;
            color: var(--muted);
            font-size: .85rem;
            text-align: center;
        }

        .undo {
            display: block;
            margin: .5rem auto 0;
        }

        /* ---------- Lists ---------- */

        ul.list {
            margin: 0;
            padding: 0;
            list-style: none;
        }

        ul.list li {
            display: flex;
            gap: .75rem;
            align-items: flex-start;
            justify-content: space-between;
            padding: .7rem 0;
            border-bottom: 1px solid var(--line);
        }

        ul.list li p {
            margin: 0;
        }

        .chip {
            display: inline-block;
            padding: 0 .5rem;
            border-radius: 999px;
            background: color-mix(in srgb, currentColor 10%, transparent);
            font-size: .78rem;
            font-weight: 700;
        }

        .chip.been {
            color: var(--yes);
        }

        .chip.not {
            color: var(--no);
        }

        .note-text {
            white-space: pre-wrap;
            overflow-wrap: anywhere;
        }

        .actions {
            display: flex;
            flex: none;
            flex-direction: column;
            gap: .35rem;
        }

        dialog {
            width: min(30rem, 100% - 2rem);
            border: 1px solid var(--line);
            border-radius: 16px;
            background: var(--card);
            color: inherit;
        }

        dialog::backdrop {
            background: rgba(0, 0, 0, .45);
        }

        dialog h2 {
            margin-top: 0;
        }

        .row {
            display: flex;
            flex-wrap: wrap;
            gap: .5rem;
            justify-content: flex-end;
        }

        .statuses {
            display: flex;
            flex-wrap: wrap;
            gap: .25rem 1rem;
            margin: 0 0 .8rem;
            padding: 0;
            border: 0;
        }

        .statuses label {
            display: flex;
            gap: .35rem;
            align-items: center;
            margin: 0;
        }

        .statuses input {
            width: auto;
        }

        .toast {
            position: fixed;
            left: 50%;
            bottom: 1rem;
            max-width: calc(100% - 2rem);
            padding: .6rem 1rem;
            border-radius: 10px;
            background: #222;
            color: #fff;
            transform: translateX(-50%);
        }

        .grid2 {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 0 .75rem;
        }
    </style>
</head>

<body>
    <div class="top">
        <h1>Brewery sorter</h1>
        <a href="/beer">See /beer</a>
    </div>
    <p class="counts" id="counts">Loading…</p>

    <div class="tabs" role="tablist">
        <button type="button" role="tab" aria-selected="true" data-tab="swipe">Swipe</button>
        <button type="button" role="tab" aria-selected="false" data-tab="sorted">Sorted</button>
        <button type="button" role="tab" aria-selected="false" data-tab="notes">Notes</button>
        <button type="button" role="tab" aria-selected="false" data-tab="add">Add one</button>
    </div>

    <section data-panel="swipe">
        <label>Show <select id="region">
                <option value="">All of New Jersey</option>
                <option value="N">North Jersey</option>
                <option value="C">Central Jersey</option>
                <option value="S">South Jersey</option>
            </select></label>
        <div id="deck"></div>
        <p class="hint">Right if you've been, left if not yet. Skip is for closed or not sure. Arrow keys work too.</p>
        <button type="button" class="undo" id="undo" hidden>Undo</button>
    </section>

    <section data-panel="sorted" hidden>
        <label><span class="muted">Find</span> <input type="search" id="find" placeholder="Name or town"></label>
        <ul class="list" id="sorted"></ul>
    </section>

    <section data-panel="notes" hidden>
        <h2>To read</h2>
        <ul class="list" id="pending"></ul>
        <h2>On the page</h2>
        <ul class="list" id="approved"></ul>
    </section>

    <section data-panel="add" hidden>
        <p class="muted">For a brewery the list doesn't have. A town the list already knows fills in the map spot.</p>
        <form id="add-form">
            <label>Name <input name="name" required maxlength="80"></label>
            <label>Town <input name="town" required maxlength="80" list="towns" autocomplete="off"></label>
            <datalist id="towns"></datalist>
            <label>Part of the state <select name="region" required>
                    <option value="N">North</option>
                    <option value="C" selected>Central</option>
                    <option value="S">South</option>
                </select></label>
            <label>Website (optional) <input name="url" type="url" maxlength="200" placeholder="https://"></label>
            <div class="grid2">
                <label>Latitude <input name="lat" inputmode="decimal" placeholder="40.22"></label>
                <label>Longitude <input name="lon" inputmode="decimal" placeholder="-74.01"></label>
            </div>
            <div class="row"><button class="primary">Add it and stamp it</button></div>
        </form>
    </section>

    <dialog id="details">
        <form method="dialog" id="details-form">
            <h2 id="details-title"></h2>
            <fieldset class="statuses" id="details-status">
                <label><input type="radio" name="status" value="been"> Been</label>
                <label><input type="radio" name="status" value="not"> Not yet</label>
                <label><input type="radio" name="status" value="skip"> Skip</label>
                <label><input type="radio" name="status" value="deck"> Back in the deck</label>
            </fieldset>
            <div id="details-been">
                <label>What do you order? <input name="pour" maxlength="80" placeholder="Shows as “Order: …”"></label>
                <label class="check"><input type="checkbox" name="fav"> One of my go-tos</label>
                <label>Note (optional, shows on the page) <textarea name="note" rows="3" maxlength="300"></textarea></label>
            </div>
            <div class="row">
                <button value="cancel" formnovalidate>Cancel</button>
                <button value="save" class="primary">Save</button>
            </div>
        </form>
    </dialog>

    <script src="/resources/js/beer-breweries.js"></script>
    <script src="/resources/js/beer-deck.js"></script>
    <script>
        (function () {
            "use strict";
            const $ = (id) => document.getElementById(id);
            const REGIONS = { N: "North", C: "Central", S: "South" };
            const STATUS = { been: "Been", not: "Not yet", skip: "Skipped" };
            const list = window.NJ_BREWERIES.slice();
            const byId = new Map(list.map((b) => [b.id, b]));
            let stamps = new Map();
            let lastSwipe = null;

            function h(tag, attrs, ...kids) {
                const node = document.createElement(tag);
                Object.entries(attrs || {}).forEach(([k, v]) => {
                    if (v === false || v == null) return;
                    if (k === "class") node.className = v;
                    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
                    else node.setAttribute(k, v === true ? "" : v);
                });
                kids.flat().forEach((kid) => { if (kid != null && kid !== false) node.append(kid); });
                return node;
            }

            function toast(text) {
                const node = h("p", { class: "toast", role: "status" }, text);
                document.body.append(node);
                setTimeout(() => node.remove(), 3200);
            }

            async function post(body) {
                const res = await fetch("beer.php", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(body),
                });
                const json = await res.json().catch(() => ({ ok: false, error: "The server didn't answer." }));
                if (!json.ok) throw new Error(json.error || "That didn't save.");
                return json;
            }

            const save = (body) => post(body).catch((err) => { toast(err.message); throw err; });

            // ---------- The deck ----------

            function unsorted() {
                const region = $("region").value;
                return list
                    .filter((b) => !stamps.has(b.id) && (!region || b.region === region))
                    .sort((a, b) => a.town.localeCompare(b.town) || a.name.localeCompare(b.name));
            }

            const deck = BeerDeck($("deck"), {
                cards: [],
                yes: "Been",
                no: "Not yet",
                skip: "Skip",
                render: (b) => h("div", null,
                    h("p", { class: "muted" }, `${b.town} · ${REGIONS[b.region]} Jersey`),
                    h("h3", null, b.name),
                    b.url ? h("p", null, h("a", { href: b.url, target: "_blank", rel: "noopener" }, "Website")) : null),
                onAnswer: (b, kind) => {
                    const status = { yes: "been", no: "not", skip: "skip" }[kind];
                    stamps.set(b.id, { brewery: b.id, status, fav: false, pour: "", note: "" });
                    lastSwipe = b;
                    $("undo").hidden = false;
                    counts();
                    save({ action: "stamp", brewery: b.id, status }).catch(() => {
                        stamps.delete(b.id);
                        refreshDeck();
                    });
                    if (status === "been") openDetails(b, true);
                },
            });

            function refreshDeck() {
                deck.setCards(unsorted());
                counts();
            }

            $("region").addEventListener("change", refreshDeck);
            $("undo").addEventListener("click", () => {
                if (!lastSwipe) return;
                const b = lastSwipe;
                lastSwipe = null;
                $("undo").hidden = true;
                save({ action: "unstamp", brewery: b.id }).then(() => {
                    stamps.delete(b.id);
                    refreshDeck();
                });
            });

            // ---------- Details: what she orders, a go-to, a note ----------

            let editing = null;

            function openDetails(b, fresh) {
                editing = b;
                const s = stamps.get(b.id) || { status: "been", fav: false, pour: "", note: "" };
                const form = $("details-form");
                $("details-title").textContent = b.name;
                $("details-status").hidden = fresh;
                form.elements.status.value = s.status;
                form.elements.pour.value = s.pour || "";
                form.elements.fav.checked = !!s.fav;
                form.elements.note.value = s.note || "";
                showBeen();
                $("details").showModal();
                if (fresh) form.elements.pour.focus();
            }

            function showBeen() {
                $("details-been").hidden = $("details-form").elements.status.value !== "been";
            }

            $("details-status").addEventListener("change", showBeen);
            $("details").addEventListener("close", () => {
                const b = editing;
                const form = $("details-form");
                editing = null;
                if (!b || $("details").returnValue !== "save") return;
                const status = form.elements.status.value;
                if (status === "deck") {
                    save({ action: "unstamp", brewery: b.id }).then(() => {
                        stamps.delete(b.id);
                        refreshDeck();
                        drawSorted();
                    });
                    return;
                }
                save({
                    action: "stamp",
                    brewery: b.id,
                    status,
                    pour: form.elements.pour.value,
                    fav: form.elements.fav.checked,
                    note: form.elements.note.value,
                }).then((res) => {
                    stamps.set(b.id, res.stamp);
                    toast(status === "been" ? `Stamped: ${b.name}` : `Saved: ${b.name}`);
                    counts();
                    drawSorted();
                });
            });

            // ---------- Sorted ----------

            function drawSorted() {
                const find = $("find").value.trim().toLowerCase();
                const order = { been: 0, not: 1, skip: 2 };
                const rows = [...stamps.values()]
                    .map((s) => ({ s, b: byId.get(s.brewery) }))
                    .filter(({ b }) => b && (!find || (b.name + " " + b.town).toLowerCase().includes(find)))
                    .sort((x, y) => order[x.s.status] - order[y.s.status] || x.b.name.localeCompare(y.b.name));
                $("sorted").replaceChildren(...rows.map(({ s, b }) => h("li", null,
                    h("div", null,
                        h("p", null, h("strong", null, b.name), " ", h("span", { class: "chip " + s.status }, STATUS[s.status]),
                            s.fav ? h("span", { class: "chip" }, " Go-to") : null),
                        h("p", { class: "muted" }, b.town + (s.pour ? ` · Order: ${s.pour}` : ""))),
                    h("div", { class: "actions" },
                        h("button", { type: "button", onclick: () => openDetails(b, false) }, "Edit"),
                        b.id.startsWith("x-") ? h("button", {
                            type: "button",
                            onclick: () => {
                                if (!confirm(`Remove ${b.name} from the list?`)) return;
                                save({ action: "unadd", brewery: b.id }).then(() => {
                                    stamps.delete(b.id);
                                    list.splice(list.indexOf(b), 1);
                                    byId.delete(b.id);
                                    drawSorted();
                                    counts();
                                });
                            },
                        }, "Remove") : null))));
                if (!rows.length) $("sorted").append(h("li", { class: "muted" }, find ? "Nothing matches." : "Nothing sorted yet."));
            }

            $("find").addEventListener("input", drawSorted);

            // ---------- Visitors' notes ----------

            function noteItem(note, pending) {
                const li = h("li", null,
                    h("div", null,
                        h("p", null, h("strong", null, note.place), note.town ? ` · ${note.town}` : "", note.brewery ? "" : " (typed in)"),
                        h("p", { class: "note-text" }, note.message),
                        note.pour ? h("p", { class: "muted" }, `Order: ${note.pour}`) : null,
                        h("p", { class: "muted" }, `from ${note.name}, ${new Date(note.created).toLocaleString()}`)),
                    h("div", { class: "actions" },
                        pending ? h("button", { type: "button", class: "primary", onclick: () => act("approve") }, "Approve") : null,
                        h("button", { type: "button", onclick: () => act("delete") }, "Delete")));
                function act(action) {
                    if (action === "delete" && !confirm("Delete this note?")) return;
                    save({ action, id: note.id }).then(load);
                }
                return li;
            }

            // ---------- Add one ----------

            const towns = new Map();
            list.forEach((b) => { if (!towns.has(b.town)) towns.set(b.town, b); });
            $("towns").replaceChildren(...[...towns.keys()].sort().map((t) => h("option", { value: t })));
            const addForm = $("add-form");
            addForm.elements.town.addEventListener("change", () => {
                const known = towns.get(addForm.elements.town.value.trim());
                if (!known) return;
                addForm.elements.region.value = known.region;
                if (!addForm.elements.lat.value) addForm.elements.lat.value = known.lat;
                if (!addForm.elements.lon.value) addForm.elements.lon.value = known.lon;
            });
            addForm.addEventListener("submit", (ev) => {
                ev.preventDefault();
                const f = addForm.elements;
                save({
                    action: "add",
                    name: f.name.value, town: f.town.value, region: f.region.value, url: f.url.value,
                    lat: f.lat.value, lon: f.lon.value,
                }).then((res) => {
                    const b = res.added;
                    list.push(b);
                    byId.set(b.id, b);
                    addForm.reset();
                    return save({ action: "stamp", brewery: b.id, status: "been" }).then((r) => {
                        stamps.set(b.id, r.stamp);
                        counts();
                        openDetails(b, true);
                    });
                });
            });

            // ---------- Tabs, counts and loading ----------

            document.querySelectorAll("[role=tab]").forEach((tab) => tab.addEventListener("click", () => {
                document.querySelectorAll("[role=tab]").forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
                document.querySelectorAll("[data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== tab.dataset.tab; });
                if (tab.dataset.tab === "sorted") drawSorted();
            }));

            let pendingCount = 0;
            function counts() {
                const n = { been: 0, not: 0, skip: 0 };
                stamps.forEach((s) => { if (byId.has(s.brewery)) n[s.status]++; });
                const left = list.length - n.been - n.not - n.skip;
                $("counts").textContent = `${n.been} been · ${n.not} not yet · ${n.skip} skipped · ${left} to sort`;
                document.querySelector("[data-tab=notes]").textContent = pendingCount ? `Notes (${pendingCount})` : "Notes";
            }

            async function load() {
                const res = await fetch("beer.php?data=1", { cache: "no-store" });
                const data = await res.json();
                if (!data.ok) throw new Error(data.error);
                data.added.forEach((b) => {
                    if (!byId.has(b.id)) {
                        list.push(b);
                        byId.set(b.id, b);
                    }
                });
                stamps = new Map(data.stamps.map((s) => [s.brewery, s]));
                pendingCount = data.pending.length;
                $("pending").replaceChildren(...data.pending.map((n) => noteItem(n, true)));
                if (!data.pending.length) $("pending").append(h("li", { class: "muted" }, "Nothing waiting."));
                $("approved").replaceChildren(...data.approved.map((n) => noteItem(n, false)));
                if (!data.approved.length) $("approved").append(h("li", { class: "muted" }, "None yet."));
                refreshDeck();
                drawSorted();
            }

            load().catch((err) => { $("counts").textContent = "Couldn't load: " + err.message; });
        })();
    </script>
</body>

</html>
<?php
}

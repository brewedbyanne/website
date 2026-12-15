<?php
/*
 * /beer's endpoint (the page is beer.html, drawn by resources/js/beer.js).
 *
 *   GET  api/beer.php   Anne's stamps (only the breweries she's been to), breweries she added,
 *                       approved visitor notes and a form token
 *   POST api/beer.php   {brewery, place, town, name, message, pour, token, website} leaves a
 *                       note; it waits, hidden, until Anne approves it in guestbook-admin/beer.php
 *
 * Spam checks are the guestbook's: a hidden "website" field only bots fill in, a signed token
 * proving the form was open a few seconds, length and link limits, a few notes per visitor per
 * hour and a cap on how many can wait unread. Storage is in beer-lib.php.
 */
require __DIR__ . '/beer-lib.php';

try {
    if (isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'POST') {
        leave_note();
    }
    everything();
} catch (Exception $e) {
    error_log('beer: ' . $e->getMessage());
    gb_fail(500, 'The taproom hiccuped. Try again in a minute.');
}

function everything()
{
    beer_db();
    gb_json([
        'ok' => true,
        'stamps' => array_map(function ($row) {
            return beer_stamp_out($row, false);
        }, beer_rows("SELECT * FROM stamps WHERE status = 'been' ORDER BY updated DESC")),
        'added' => array_map('beer_added_out', beer_rows('SELECT * FROM added ORDER BY id')),
        'notes' => array_map('beer_note_out', beer_rows("SELECT * FROM notes WHERE status = 'approved' ORDER BY id DESC LIMIT 300")),
        'token' => gb_form_token(),
        'limits' => ['name' => BEER_NAME_MAX, 'message' => BEER_MESSAGE_MAX, 'pour' => BEER_POUR_MAX, 'place' => BEER_PLACE_MAX],
    ]);
}

function leave_note()
{
    $data = gb_read_post();

    // The trap: people never see this field, so anything in it came from a bot
    if (!empty($data['website'])) {
        gb_json(['ok' => true, 'id' => 0], 201);
    }
    $problem = gb_check_form_token(isset($data['token']) ? $data['token'] : null);
    if ($problem) {
        gb_fail(400, str_replace('press Sign', 'press Send', $problem));
    }

    $brewery = isset($data['brewery']) ? (string) $data['brewery'] : '';
    if ($brewery !== '' && !beer_is_id($brewery)) {
        gb_fail(400, 'Pick the brewery again.');
    }
    $place = beer_field($data, 'place', BEER_PLACE_MAX, 'Which brewery? Pick one or type its name.', true);
    $town = beer_field($data, 'town', BEER_PLACE_MAX, '', false);
    $name = beer_field($data, 'name', BEER_NAME_MAX, 'Add your name (a nickname is fine).', true);
    $message = beer_field($data, 'message', BEER_MESSAGE_MAX, 'Write a note first.', true, true);
    $pour = beer_field($data, 'pour', BEER_POUR_MAX, '', false);
    foreach ([$place, $town, $name, $pour] as $text) {
        if (gb_links($text) > 0) {
            gb_fail(400, 'Links only go in the note itself.');
        }
    }
    if (gb_links($message) > BEER_MAX_LINKS) {
        gb_fail(400, 'One link per note, please.');
    }

    $db = beer_db();
    $now = time();
    $visitor = gb_visitor();

    $prune = $db->prepare('DELETE FROM posts WHERE at < :cutoff');
    $prune->bindValue(':cutoff', $now - 86400, SQLITE3_INTEGER);
    $prune->execute();

    $recent = $db->prepare('SELECT COUNT(*) FROM posts WHERE visitor = :visitor AND at > :since');
    $recent->bindValue(':visitor', $visitor, SQLITE3_TEXT);
    $recent->bindValue(':since', $now - 3600, SQLITE3_INTEGER);
    if ((int) $recent->execute()->fetchArray(SQLITE3_NUM)[0] >= BEER_PER_HOUR) {
        gb_fail(429, 'That\'s a lot of notes! Try again in an hour.');
    }
    if ((int) $db->querySingle("SELECT COUNT(*) FROM notes WHERE status = 'pending'") >= BEER_PENDING_MAX) {
        gb_fail(503, 'I have a big pile of notes to read. Try again in a day or two.');
    }

    $db->exec('BEGIN IMMEDIATE');
    $add = $db->prepare('INSERT INTO notes (brewery, place, town, name, message, pour, created)
        VALUES (:brewery, :place, :town, :name, :message, :pour, :created)');
    $add->bindValue(':brewery', $brewery, SQLITE3_TEXT);
    $add->bindValue(':place', $place, SQLITE3_TEXT);
    $add->bindValue(':town', $town, SQLITE3_TEXT);
    $add->bindValue(':name', $name, SQLITE3_TEXT);
    $add->bindValue(':message', $message, SQLITE3_TEXT);
    $add->bindValue(':pour', $pour, SQLITE3_TEXT);
    $add->bindValue(':created', gb_now(), SQLITE3_TEXT);
    $add->execute();
    $id = $db->lastInsertRowID();
    $log = $db->prepare('INSERT INTO posts (visitor, at) VALUES (:visitor, :at)');
    $log->bindValue(':visitor', $visitor, SQLITE3_TEXT);
    $log->bindValue(':at', $now, SQLITE3_INTEGER);
    $log->execute();
    $db->exec('COMMIT');

    gb_json(['ok' => true, 'id' => (int) $id], 201);
}

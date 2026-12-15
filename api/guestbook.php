<?php
/*
 * The guestbook's endpoint (the page is guestbook.html, drawn by resources/js/guestbook.js).
 *
 *   GET  api/guestbook.php            approved entries, newest first, plus a form token
 *   GET  api/guestbook.php?before=ID  the next page of older entries
 *   POST api/guestbook.php            {name, message, token, website} signs; the entry waits,
 *                                     hidden, until Anne approves it on guestbook-admin/
 *
 * Spam checks, in order: a hidden "website" field only bots fill in (answered as if it worked,
 * and dropped), a signed token proving the form was open at least a few seconds, length and
 * link limits, a few signatures per visitor per hour, and a cap on how many can wait unread.
 * Settings and storage are in guestbook-lib.php.
 */
require __DIR__ . '/guestbook-lib.php';

try {
    if (isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'POST') {
        sign();
    }
    entries();
} catch (Exception $e) {
    error_log('guestbook: ' . $e->getMessage());
    gb_fail(500, 'The guestbook hiccuped. Try again in a minute.');
}

function entries()
{
    $db = gb_db();
    $before = isset($_GET['before']) ? max(0, (int) $_GET['before']) : 0;
    $query = $db->prepare("SELECT id, name, message, created FROM entries
        WHERE status = 'approved' AND (:before = 0 OR id < :before)
        ORDER BY id DESC LIMIT :limit");
    $query->bindValue(':before', $before, SQLITE3_INTEGER);
    $query->bindValue(':limit', GB_PAGE + 1, SQLITE3_INTEGER);
    $result = $query->execute();
    $rows = [];
    while ($row = $result->fetchArray(SQLITE3_ASSOC)) {
        $rows[] = gb_entry_out($row);
    }
    $more = count($rows) > GB_PAGE;
    gb_json([
        'ok' => true,
        'entries' => array_slice($rows, 0, GB_PAGE),
        'more' => $more,
        'total' => (int) $db->querySingle("SELECT COUNT(*) FROM entries WHERE status = 'approved'"),
        'token' => gb_form_token(),
        'limits' => ['name' => GB_NAME_MAX, 'message' => GB_MESSAGE_MAX],
    ]);
}

function sign()
{
    $data = gb_read_post();

    // The trap: people never see this field, so anything in it came from a bot. Answer as if it
    // worked so the bot moves on, and keep nothing.
    if (!empty($data['website'])) {
        gb_json(['ok' => true, 'id' => 0], 201);
    }

    $problem = gb_check_form_token(isset($data['token']) ? $data['token'] : null);
    if ($problem) {
        gb_fail(400, $problem);
    }

    $name = gb_clean(isset($data['name']) ? $data['name'] : '', false);
    $message = gb_clean(isset($data['message']) ? $data['message'] : '', true);
    if ($name === null || $message === null) {
        gb_fail(400, 'Some of those characters didn\'t come through. Try retyping them.');
    }
    if ($name === '') {
        gb_fail(400, 'Add your name (a nickname is fine).');
    }
    if ($message === '') {
        gb_fail(400, 'Write a message first.');
    }
    if (gb_length($name) > GB_NAME_MAX) {
        gb_fail(400, 'Keep your name to ' . GB_NAME_MAX . ' characters.');
    }
    if (gb_length($message) > GB_MESSAGE_MAX) {
        gb_fail(400, 'Keep your message to ' . GB_MESSAGE_MAX . ' characters.');
    }
    if (gb_links($name) > 0) {
        gb_fail(400, 'Names can\'t have links in them.');
    }
    if (gb_links($message) > GB_MAX_LINKS) {
        gb_fail(400, 'At most ' . GB_MAX_LINKS . ' links in a message, please.');
    }

    $db = gb_db();
    $now = time();
    $visitor = gb_visitor();

    $prune = $db->prepare('DELETE FROM signings WHERE at < :cutoff');
    $prune->bindValue(':cutoff', $now - 86400, SQLITE3_INTEGER);
    $prune->execute();

    $recent = $db->prepare('SELECT COUNT(*) FROM signings WHERE visitor = :visitor AND at > :since');
    $recent->bindValue(':visitor', $visitor, SQLITE3_TEXT);
    $recent->bindValue(':since', $now - 3600, SQLITE3_INTEGER);
    if ((int) $recent->execute()->fetchArray(SQLITE3_NUM)[0] >= GB_PER_HOUR) {
        gb_fail(429, 'That\'s a lot of signing! Try again in an hour.');
    }
    if ((int) $db->querySingle("SELECT COUNT(*) FROM entries WHERE status = 'pending'") >= GB_PENDING_MAX) {
        gb_fail(503, 'I have a big pile of entries to read. Try again in a day or two.');
    }

    $db->exec('BEGIN IMMEDIATE');
    $add = $db->prepare('INSERT INTO entries (name, message, created) VALUES (:name, :message, :created)');
    $add->bindValue(':name', $name, SQLITE3_TEXT);
    $add->bindValue(':message', $message, SQLITE3_TEXT);
    $add->bindValue(':created', gb_now(), SQLITE3_TEXT);
    $add->execute();
    $id = $db->lastInsertRowID();
    $log = $db->prepare('INSERT INTO signings (visitor, at) VALUES (:visitor, :at)');
    $log->bindValue(':visitor', $visitor, SQLITE3_TEXT);
    $log->bindValue(':at', $now, SQLITE3_INTEGER);
    $log->execute();
    $db->exec('COMMIT');

    gb_json(['ok' => true, 'id' => (int) $id, 'name' => $name, 'message' => $message, 'created' => gb_now()], 201);
}

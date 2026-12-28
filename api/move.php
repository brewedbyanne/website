<?php
/*
 * TEMPORARY, for the move from annelwhitman.com to anne.whitman.page. Delete this file (and
 * moves.sqlite next to the guestbook's database) once the move is done.
 *
 * An app added to a Home Screen keeps its saves walled off from the browser and can't follow a
 * link out of itself, so it can't carry them to the new address the way a browser tab does
 * (see resources/js/one-address.js). Instead the old app sends them here, and the same game
 * added from the new address collects them.
 *
 *   POST {saves}      from moving.html in an old app: kept for 30 days; answers a short code
 *   GET               from a new app: everything sent from the same network in that time
 *   GET ?code=K7QM9P  from a new app: what was sent with that code, from any network
 *
 * "The same network" is the visitor's internet address, kept only as a salted hash, the same
 * way the guestbook's rate limit does. Only the site's own save keys are accepted.
 */
require __DIR__ . '/guestbook-lib.php';

const MV_DAYS = 30;
const MV_MAX_BYTES = 65536;    // per save
const MV_SENDS_PER_HOUR = 30;  // an old app sends each time it's opened
const MV_TRIES_PER_HOUR = 20;  // code lookups, so codes can't be guessed
// No vowels (or 3 and 4, which read as E and A), so a code can't spell a word; no 0/O or 1/I/L
// either. Codes made before this change used vowels too, and still look up fine.
const MV_CODE_CHARS = 'BCDFGHJKMNPQRSTVWXZ256789';
const MV_KEYS = [
    'makeWay.save', 'wordMine.save', 'monsterMaze.save', 'carCoder.save', 'storyBot.save',
    'switchingYard.save',
    'memoryFlip.save',
    'qotd.save', 'shipIt.save', 'dialItIn.save', 'bugSquashBest',
    'theme', 'wave-ignore', 'guestbook.mine',
];

try {
    $db = mv_db();
    $prune = $db->prepare('DELETE FROM moves WHERE sent < :cutoff');
    $prune->bindValue(':cutoff', time() - MV_DAYS * 86400, SQLITE3_INTEGER);
    $prune->execute();
    $prune = $db->prepare('DELETE FROM tries WHERE at < :cutoff');
    $prune->bindValue(':cutoff', time() - 3600, SQLITE3_INTEGER);
    $prune->execute();

    if (isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'POST') {
        mv_send($db);
    }
    mv_collect($db);
} catch (Exception $e) {
    error_log('move: ' . $e->getMessage());
    gb_fail(500, 'The move hiccuped. Try again in a minute.');
}

function mv_db()
{
    gb_db(); // makes the data folder
    $db = new SQLite3(gb_data_dir() . '/moves.sqlite');
    $db->enableExceptions(true);
    $db->busyTimeout(3000);
    $db->exec('CREATE TABLE IF NOT EXISTS moves (
        id INTEGER PRIMARY KEY, network TEXT NOT NULL, code TEXT NOT NULL UNIQUE,
        saves TEXT NOT NULL, sent INTEGER NOT NULL)');
    $db->exec('CREATE INDEX IF NOT EXISTS moves_network ON moves (network, sent)');
    $db->exec('CREATE TABLE IF NOT EXISTS tries (network TEXT NOT NULL, at INTEGER NOT NULL)');
    return $db;
}

// gb_visitor() hashes the visitor's address; this one is just as private but its own kind, so a
// guestbook hash and a move hash can never be matched up
function mv_network()
{
    return substr(hash_hmac('sha256', 'move:' . (isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : ''), gb_secret()), 0, 32);
}

function mv_send($db)
{
    $data = gb_read_post();
    $saves = [];
    if (isset($data['saves']) && is_array($data['saves'])) {
        foreach (MV_KEYS as $key) {
            if (isset($data['saves'][$key]) && is_string($data['saves'][$key]) && strlen($data['saves'][$key]) <= MV_MAX_BYTES) {
                $saves[$key] = $data['saves'][$key];
            }
        }
    }
    if (!$saves) {
        gb_json(['ok' => true, 'code' => null]);
    }
    $network = mv_network();
    $json = json_encode($saves, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    // The same saves sent again (the app opened twice): keep the first code, just freshen it
    $same = $db->prepare('SELECT id, code FROM moves WHERE network = :network AND saves = :saves');
    $same->bindValue(':network', $network, SQLITE3_TEXT);
    $same->bindValue(':saves', $json, SQLITE3_TEXT);
    $row = $same->execute()->fetchArray(SQLITE3_ASSOC);
    if ($row) {
        $touch = $db->prepare('UPDATE moves SET sent = :now WHERE id = :id');
        $touch->bindValue(':now', time(), SQLITE3_INTEGER);
        $touch->bindValue(':id', $row['id'], SQLITE3_INTEGER);
        $touch->execute();
        gb_json(['ok' => true, 'code' => $row['code']]);
    }

    $recent = $db->prepare('SELECT COUNT(*) FROM moves WHERE network = :network AND sent > :since');
    $recent->bindValue(':network', $network, SQLITE3_TEXT);
    $recent->bindValue(':since', time() - 3600, SQLITE3_INTEGER);
    if ((int) $recent->execute()->fetchArray(SQLITE3_NUM)[0] >= MV_SENDS_PER_HOUR) {
        gb_fail(429, 'That\'s a lot of moving! Try again in an hour.');
    }

    for ($attempt = 0; $attempt < 5; $attempt++) {
        $code = '';
        for ($i = 0; $i < 6; $i++) {
            $code .= MV_CODE_CHARS[random_int(0, strlen(MV_CODE_CHARS) - 1)];
        }
        $add = $db->prepare('INSERT OR IGNORE INTO moves (network, code, saves, sent) VALUES (:network, :code, :saves, :now)');
        $add->bindValue(':network', $network, SQLITE3_TEXT);
        $add->bindValue(':code', $code, SQLITE3_TEXT);
        $add->bindValue(':saves', $json, SQLITE3_TEXT);
        $add->bindValue(':now', time(), SQLITE3_INTEGER);
        $add->execute();
        if ($db->changes() === 1) {
            gb_json(['ok' => true, 'code' => $code], 201);
        }
    }
    gb_fail(500, 'The move hiccuped. Try again in a minute.');
}

function mv_collect($db)
{
    $network = mv_network();
    if (isset($_GET['code'])) {
        $tries = $db->prepare('SELECT COUNT(*) FROM tries WHERE network = :network');
        $tries->bindValue(':network', $network, SQLITE3_TEXT);
        if ((int) $tries->execute()->fetchArray(SQLITE3_NUM)[0] >= MV_TRIES_PER_HOUR) {
            gb_fail(429, 'Too many tries. Wait an hour and check the code again.');
        }
        $log = $db->prepare('INSERT INTO tries (network, at) VALUES (:network, :now)');
        $log->bindValue(':network', $network, SQLITE3_TEXT);
        $log->bindValue(':now', time(), SQLITE3_INTEGER);
        $log->execute();

        $code = preg_replace('/[^A-Z0-9]/', '', strtoupper((string) $_GET['code']));
        $query = $db->prepare('SELECT saves, sent FROM moves WHERE code = :code');
        $query->bindValue(':code', $code, SQLITE3_TEXT);
    } else {
        $query = $db->prepare('SELECT saves, sent FROM moves WHERE network = :network ORDER BY sent');
        $query->bindValue(':network', $network, SQLITE3_TEXT);
    }
    $result = $query->execute();
    $found = [];
    while ($row = $result->fetchArray(SQLITE3_ASSOC)) {
        $found[] = ['saves' => json_decode($row['saves'], true), 'sent' => gmdate('Y-m-d\TH:i:s\Z', $row['sent'])];
    }
    gb_json(['ok' => true, 'found' => $found]);
}

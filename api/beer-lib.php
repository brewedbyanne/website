<?php
/*
 * Shared by /beer's endpoint (api/beer.php) and Anne's brewery sorter (guestbook-admin/beer.php).
 * Nothing here runs on its own: opened directly, it answers 404.
 *
 * The data lives next to the guestbook's, in ~/guestbook/beer.sqlite on the server (outside
 * public_html, so the web can never download it), and borrows the guestbook's secret, form
 * tokens, text cleaning and JSON helpers from guestbook-lib.php.
 *
 *   stamps  Anne's answer for each brewery she has sorted: been, not (not yet) or skip (closed,
 *           or she isn't sure). For the ones she's been to: what she orders, a short note and
 *           whether it's a go-to. Only "been" ever leaves the server.
 *   added   breweries Anne added herself because resources/js/beer-breweries.js doesn't have them
 *   notes   visitors' notes and recommendations, hidden until Anne approves them
 *   posts   when each visitor posted, for the rate limit (a salted hash, never the address)
 *
 * Brewery ids are the ones in beer-breweries.js, or x-<number> for one Anne added.
 */
if (realpath(isset($_SERVER['SCRIPT_FILENAME']) ? $_SERVER['SCRIPT_FILENAME'] : '') === __FILE__) {
    http_response_code(404);
    exit;
}
require_once __DIR__ . '/guestbook-lib.php';

const BEER_NAME_MAX = 40;       // a visitor's name
const BEER_MESSAGE_MAX = 400;   // a visitor's note
const BEER_POUR_MAX = 80;       // "what to order"
const BEER_PLACE_MAX = 80;      // a brewery's name or town, when typed in
const BEER_NOTE_MAX = 300;      // Anne's own note on a brewery
const BEER_MAX_LINKS = 1;       // links allowed in a visitor's note
const BEER_PER_HOUR = 5;        // notes one visitor can leave in an hour
const BEER_PENDING_MAX = 100;   // stop taking new ones while this many wait to be read
const BEER_STATUSES = ['been', 'not', 'skip'];

function beer_db()
{
    static $db = null;
    if ($db) {
        return $db;
    }
    gb_db(); // makes the data folder if it isn't there yet
    $db = new SQLite3(gb_data_dir() . '/beer.sqlite');
    $db->enableExceptions(true);
    $db->busyTimeout(3000);
    $db->exec('PRAGMA journal_mode = WAL');
    if ((int) $db->querySingle('PRAGMA user_version') < 1) {
        $db->exec('BEGIN IMMEDIATE');
        $db->exec("CREATE TABLE IF NOT EXISTS stamps (
            brewery TEXT PRIMARY KEY,
            status TEXT NOT NULL CHECK (status IN ('been', 'not', 'skip')),
            fav INTEGER NOT NULL DEFAULT 0,
            pour TEXT NOT NULL DEFAULT '',
            note TEXT NOT NULL DEFAULT '',
            updated TEXT NOT NULL
        )");
        $db->exec('CREATE TABLE IF NOT EXISTS added (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            town TEXT NOT NULL,
            region TEXT NOT NULL,
            lat REAL,
            lon REAL,
            url TEXT NOT NULL DEFAULT \'\',
            created TEXT NOT NULL
        )');
        $db->exec("CREATE TABLE IF NOT EXISTS notes (
            id INTEGER PRIMARY KEY,
            brewery TEXT NOT NULL DEFAULT '',
            place TEXT NOT NULL,
            town TEXT NOT NULL DEFAULT '',
            name TEXT NOT NULL,
            message TEXT NOT NULL,
            pour TEXT NOT NULL DEFAULT '',
            created TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
            approved TEXT
        )");
        $db->exec('CREATE INDEX IF NOT EXISTS notes_status ON notes (status, id)');
        $db->exec('CREATE TABLE IF NOT EXISTS posts (visitor TEXT NOT NULL, at INTEGER NOT NULL)');

        // The first three stamps, from Anne on 2026-12-15
        $seed = [
            ["d5fb9c48-3b06-4de5-8074-cd11808cac23", 1, "Thrill Hill", ""], // Screamin' Hill Brewery
            ["nj-alternate-ending", 1, "Why Not?", "You can't get a bad pint here, so I like to mix it up."],
            ["nj-skinny-flowers", 0, "Any of the IPAs", "On the old Fort Monmouth grounds."],
        ];
        $add = $db->prepare("INSERT OR IGNORE INTO stamps (brewery, status, fav, pour, note, updated)
            VALUES (:brewery, 'been', :fav, :pour, :note, :updated)");
        foreach ($seed as $row) {
            $add->bindValue(':brewery', $row[0], SQLITE3_TEXT);
            $add->bindValue(':fav', $row[1], SQLITE3_INTEGER);
            $add->bindValue(':pour', $row[2], SQLITE3_TEXT);
            $add->bindValue(':note', $row[3], SQLITE3_TEXT);
            $add->bindValue(':updated', gb_now(), SQLITE3_TEXT);
            $add->execute();
            $add->reset();
        }
        $db->exec('PRAGMA user_version = 1');
        $db->exec('COMMIT');
    }
    return $db;
}

function beer_rows($statement)
{
    $result = $statement instanceof SQLite3Stmt ? $statement->execute() : beer_db()->query($statement);
    $rows = [];
    while ($row = $result->fetchArray(SQLITE3_ASSOC)) {
        $rows[] = $row;
    }
    return $rows;
}

// A brewery id from beer-breweries.js (a UUID or nj-something), or x-12 for one Anne added
function beer_is_id($id)
{
    return is_string($id) && preg_match('/^[a-z0-9][a-z0-9-]{0,47}$/', $id);
}

function beer_stamp_out($row, $everything)
{
    $out = [
        'brewery' => $row['brewery'],
        'fav' => (bool) $row['fav'],
        'pour' => $row['pour'],
        'note' => $row['note'],
        'updated' => $row['updated'],
    ];
    if ($everything) {
        $out['status'] = $row['status'];
    }
    return $out;
}

function beer_added_out($row)
{
    return [
        'id' => 'x-' . (int) $row['id'],
        'name' => $row['name'],
        'town' => $row['town'],
        'region' => $row['region'],
        'lat' => $row['lat'] === null ? null : (float) $row['lat'],
        'lon' => $row['lon'] === null ? null : (float) $row['lon'],
        'url' => $row['url'],
    ];
}

function beer_note_out($row)
{
    return [
        'id' => (int) $row['id'],
        'brewery' => $row['brewery'],
        'place' => $row['place'],
        'town' => $row['town'],
        'name' => $row['name'],
        'message' => $row['message'],
        'pour' => $row['pour'],
        'created' => $row['created'],
    ];
}

// One text field from a POST: cleaned, required or not, and no longer than $max
function beer_field($data, $key, $max, $label, $required, $multiline = false)
{
    $text = gb_clean(isset($data[$key]) ? (string) $data[$key] : '', $multiline);
    if ($text === null) {
        gb_fail(400, 'Some of those characters didn\'t come through. Try retyping them.');
    }
    if ($required && $text === '') {
        gb_fail(400, $label);
    }
    if (gb_length($text) > $max) {
        gb_fail(400, 'That\'s a bit long: keep it to ' . $max . ' characters.');
    }
    return $text;
}

// The sorter is behind cPanel's Directory Privacy, like the guestbook's approval page. If that
// protection were ever missing, refuse rather than let anyone change the stamps.
// `php -S` on a laptop is the one exception, for testing.
function beer_require_admin()
{
    foreach (['REMOTE_USER', 'REDIRECT_REMOTE_USER', 'PHP_AUTH_USER'] as $key) {
        if (!empty($_SERVER[$key])) {
            return;
        }
    }
    if (PHP_SAPI === 'cli-server') {
        return;
    }
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    echo "Locked. Turn on Directory Privacy for the guestbook-admin folder in cPanel first.\n";
    exit;
}

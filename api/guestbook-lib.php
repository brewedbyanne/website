<?php
/*
 * Shared by the guestbook's endpoint (api/guestbook.php) and its approval page
 * (guestbook-admin/index.php). Nothing here runs on its own: opened directly, it answers 404.
 *
 * Entries live in a SQLite file OUTSIDE public_html (~/guestbook/guestbook.sqlite on the
 * server), so the web can never download it. Written to run on PHP 7.1 and up, with the
 * built-in SQLite3 class (PDO's SQLite driver isn't switched on there).
 */
if (realpath(isset($_SERVER['SCRIPT_FILENAME']) ? $_SERVER['SCRIPT_FILENAME'] : '') === __FILE__) {
    http_response_code(404);
    exit;
}

const GB_NAME_MAX = 40;        // characters
const GB_MESSAGE_MAX = 500;    // characters
const GB_MAX_LINKS = 2;        // links allowed in a message (none in a name)
const GB_MIN_SECONDS = 4;      // signing faster than this after the form loaded = a bot
const GB_FORM_TTL = 86400;     // a form open longer than a day has to be reloaded
const GB_PER_HOUR = 3;         // signatures one visitor can leave in an hour
const GB_PENDING_MAX = 100;    // stop taking new ones while this many wait to be read
const GB_PAGE = 20;            // entries per page

// ---------- Storage ----------

function gb_data_dir()
{
    if (PHP_SAPI === 'cli-server') {
        // `php -S` on a laptop: test entries stay out of the repo
        return sys_get_temp_dir() . '/annelwhitman-guestbook';
    }
    // public_html's parent is the home folder, so this is /home/<user>/guestbook
    return dirname(realpath($_SERVER['DOCUMENT_ROOT'])) . '/guestbook';
}

function gb_db()
{
    static $db = null;
    if ($db) {
        return $db;
    }
    $dir = gb_data_dir();
    if (!is_dir($dir) && !mkdir($dir, 0700, true)) {
        gb_fail(500, 'The guestbook is closed for repairs. Try again later.');
    }
    $db = new SQLite3($dir . '/guestbook.sqlite');
    $db->enableExceptions(true);
    $db->busyTimeout(3000);
    $db->exec('PRAGMA journal_mode = WAL');
    $db->exec("CREATE TABLE IF NOT EXISTS entries (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        message TEXT NOT NULL,
        created TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
        approved TEXT
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS entries_status ON entries (status, id)');
    // Who signed when, for the rate limit only: a salted hash of the address, never the address,
    // and rows older than a day are deleted.
    $db->exec('CREATE TABLE IF NOT EXISTS signings (visitor TEXT NOT NULL, at INTEGER NOT NULL)');
    return $db;
}

// A random key made on first use and kept next to the database. It salts the visitor hashes and
// signs the form tokens, so neither can be forged or reversed without it.
function gb_secret()
{
    static $secret = null;
    if ($secret) {
        return $secret;
    }
    gb_db();
    $file = gb_data_dir() . '/secret';
    $handle = @fopen($file, 'x');
    if ($handle) {
        fwrite($handle, bin2hex(random_bytes(32)));
        fclose($handle);
        chmod($file, 0600);
    }
    $secret = trim((string) file_get_contents($file));
    if (strlen($secret) < 32) {
        gb_fail(500, 'The guestbook is closed for repairs. Try again later.');
    }
    return $secret;
}

function gb_visitor()
{
    $address = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '';
    return substr(hash_hmac('sha256', 'visitor:' . $address, gb_secret()), 0, 32);
}

function gb_now()
{
    return gmdate('Y-m-d\TH:i:s\Z');
}

// ---------- Form tokens: when the form was handed out, signed ----------

function gb_form_token()
{
    $time = time();
    return $time . '.' . substr(hash_hmac('sha256', 'form:' . $time, gb_secret()), 0, 32);
}

// Returns null when the token is fine, or the reason it isn't
function gb_check_form_token($token)
{
    if (!is_string($token) || !preg_match('/^(\d{9,11})\.([0-9a-f]{32})$/', $token, $m)) {
        return 'This page has been open a while. Reload it and try again.';
    }
    $expected = substr(hash_hmac('sha256', 'form:' . $m[1], gb_secret()), 0, 32);
    if (!hash_equals($expected, $m[2])) {
        return 'This page has been open a while. Reload it and try again.';
    }
    $age = time() - (int) $m[1];
    if ($age < GB_MIN_SECONDS) {
        return 'Whoa, that was fast. Take a breath and press Sign again.';
    }
    if ($age > GB_FORM_TTL) {
        return 'This page has been open a while. Reload it and try again.';
    }
    return null;
}

// ---------- Text ----------

// Plain text only, ever: entries are stored as typed and shown with textContent or htmlspecialchars.
// This just tidies them: no control characters, no right-to-left overrides that scramble the page,
// no runs of blank lines. Returns null for text that isn't valid UTF-8.
function gb_clean($text, $multiline)
{
    if (!is_string($text)) {
        return null;
    }
    $text = str_replace(["\r\n", "\r"], "\n", $text);
    $text = preg_replace('/[\x{0}-\x{9}\x{B}-\x{1F}\x{7F}-\x{9F}\x{202A}-\x{202E}\x{2066}-\x{2069}]/u', '', $text);
    if ($text === null) {
        return null;
    }
    $text = $multiline ? preg_replace("/\n{3,}/", "\n\n", $text) : preg_replace('/\s+/u', ' ', $text);
    return trim($text);
}

function gb_length($text)
{
    return preg_match_all('/./us', $text);
}

function gb_links($text)
{
    return preg_match_all('~https?://|www\.~i', $text);
}

// ---------- Requests and answers ----------

function gb_json($data, $status = 200)
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function gb_fail($status, $message)
{
    gb_json(['ok' => false, 'error' => $message], $status);
}

// Changes only come from this site's own pages: the browser must say the request came from here,
// and it must be JSON, which another site's page can't send without the browser asking first.
function gb_read_post()
{
    if (!isset($_SERVER['REQUEST_METHOD']) || $_SERVER['REQUEST_METHOD'] !== 'POST') {
        gb_fail(405, 'Use POST.');
    }
    $host = isset($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : '';
    $from = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN']
        : (isset($_SERVER['HTTP_REFERER']) ? $_SERVER['HTTP_REFERER'] : '');
    $fromHost = preg_replace('~^https?://([^/]+).*$~', '$1', $from);
    if ($host === '' || $fromHost !== $host) {
        gb_fail(403, 'Sign from the guestbook page itself.');
    }
    $type = isset($_SERVER['CONTENT_TYPE']) ? $_SERVER['CONTENT_TYPE'] : '';
    if (stripos($type, 'application/json') !== 0) {
        gb_fail(415, 'Send JSON.');
    }
    $body = file_get_contents('php://input', false, null, 0, 16384);
    $data = json_decode($body, true);
    if (!is_array($data)) {
        gb_fail(400, 'That didn\'t come through. Try again.');
    }
    return $data;
}

// Entries as the pages want them
function gb_entry_out($row)
{
    return [
        'id' => (int) $row['id'],
        'name' => $row['name'],
        'message' => $row['message'],
        'created' => $row['created'],
    ];
}

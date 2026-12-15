<?php
/*
 * For trying the site on a laptop with PHP's built-in server, which ignores .htaccess:
 *
 *   php -S 127.0.0.1:8645 -t . tools/dev/php-router.php
 *
 * It copies the .htaccess routes that matter here: /games and the like open games.html and so
 * on, and 127.0.0.1 plays the old address (annelwhitman.com) while localhost plays the new one
 * (anne.whitman.page), so the move in resources/js/one-address.js can be tried end to end.
 */
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$query = isset($_SERVER['QUERY_STRING']) && $_SERVER['QUERY_STRING'] !== '' ? $_SERVER['QUERY_STRING'] : '';
$host = preg_replace('/:\d+$/', '', isset($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : '');
$root = $_SERVER['DOCUMENT_ROOT'];

if ($host === '127.0.0.1') {
    if (preg_match('~^/(moving\.html|api/|resources/js/one-address\.js$)~', $path)) {
        return false;
    }
    if (preg_match('~^/([A-Za-z0-9_-]+(\.html)?/?)?$~', $path, $m)) {
        header('Location: /moving.html?to=/' . (isset($m[1]) ? $m[1] : '') . ($query ? '&' . $query : ''), true, 302);
        return true;
    }
    header('Location: http://localhost:' . $_SERVER['SERVER_PORT'] . $path . ($query ? '?' . $query : ''), true, 301);
    return true;
}

// The site's short page addresses: /games, /now and so on (the .htaccess rewrites)
if (preg_match('~^/([a-z-]+)/?$~', $path, $m) && is_file("$root/{$m[1]}.html")) {
    if (substr($path, -1) === '/') {
        header("Location: /{$m[1]}", true, 301);
        return true;
    }
    header('Content-Type: text/html; charset=utf-8');
    readfile("$root/{$m[1]}.html");
    return true;
}
return false;

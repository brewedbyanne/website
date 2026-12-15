<?php
/*
 * Where Anne reads new guestbook entries and approves or deletes them.
 *
 * cPanel's Directory Privacy guards this folder with a password Anne set herself, so the
 * browser asks for it before this page ever runs. As a second lock, the page refuses to do
 * anything unless that password check actually happened: if the folder's protection were ever
 * removed (say a deploy overwrote its .htaccess, which is why the repo ships none here), it
 * shows "Locked" instead of the entries. `php -S` on a laptop is the one exception, for testing.
 */
require __DIR__ . '/../api/guestbook-lib.php';

$signedIn = '';
foreach (['REMOTE_USER', 'REDIRECT_REMOTE_USER', 'PHP_AUTH_USER'] as $key) {
    if (!empty($_SERVER[$key])) {
        $signedIn = $_SERVER[$key];
        break;
    }
}
if ($signedIn === '' && PHP_SAPI !== 'cli-server') {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    echo "Locked. Turn on Directory Privacy for the guestbook-admin folder in cPanel first.\n";
    exit;
}
header('X-Robots-Tag: noindex');
header('Cache-Control: no-store');

try {
    if (isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'POST') {
        act();
    }
    show();
} catch (Exception $e) {
    error_log('guestbook admin: ' . $e->getMessage());
    gb_fail(500, 'Something went wrong: ' . $e->getMessage());
}

// Approve or delete one entry (the buttons below send these)
function act()
{
    $data = gb_read_post();
    $id = isset($data['id']) ? (int) $data['id'] : 0;
    $action = isset($data['action']) ? $data['action'] : '';
    $db = gb_db();
    if ($action === 'approve') {
        $query = $db->prepare("UPDATE entries SET status = 'approved', approved = :now WHERE id = :id AND status = 'pending'");
        $query->bindValue(':now', gb_now(), SQLITE3_TEXT);
    } elseif ($action === 'delete') {
        $query = $db->prepare('DELETE FROM entries WHERE id = :id');
    } else {
        gb_fail(400, 'Unknown action.');
    }
    $query->bindValue(':id', $id, SQLITE3_INTEGER);
    $query->execute();
    gb_json(['ok' => true, 'changed' => $db->changes()]);
}

function rows($sql)
{
    $result = gb_db()->query($sql);
    $rows = [];
    while ($row = $result->fetchArray(SQLITE3_ASSOC)) {
        $rows[] = $row;
    }
    return $rows;
}

function h($text)
{
    return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function card($row, $pending)
{
    $when = date_create($row['created']);
    $when = $when ? $when->setTimezone(new DateTimeZone('America/New_York'))->format('M j, g:i a') : '';
    $out = '<li class="entry" data-id="' . (int) $row['id'] . '">';
    $out .= '<p class="who"><strong>' . h($row['name']) . '</strong> <time>' . h($when) . '</time></p>';
    $out .= '<p class="message">' . h($row['message']) . '</p>';
    $out .= '<p class="actions">';
    if ($pending) {
        $out .= '<button type="button" data-action="approve">Approve</button>';
    }
    $out .= '<button type="button" data-action="delete" class="delete">Delete</button></p></li>';
    return $out;
}

function show()
{
    $pending = rows("SELECT id, name, message, created FROM entries WHERE status = 'pending' ORDER BY id");
    $approved = rows("SELECT id, name, message, created FROM entries WHERE status = 'approved' ORDER BY id DESC LIMIT 50");
    header('Content-Type: text/html; charset=utf-8');
    ?>
<!doctype html>
<html lang="en">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>Guestbook: to read (<?= count($pending) ?>)</title>
    <style>
        :root {
            color-scheme: light dark;
            --line: color-mix(in srgb, currentColor 18%, transparent);
            --muted: color-mix(in srgb, currentColor 60%, transparent);
            font: 17px/1.5 system-ui, sans-serif;
        }

        body {
            max-width: 40rem;
            margin: 0 auto;
            padding: 1.25rem 1rem 4rem;
        }

        h1 {
            margin: 0 0 .25rem;
            font-size: 1.5rem;
        }

        h2 {
            margin: 2rem 0 .75rem;
            font-size: 1.1rem;
        }

        .muted,
        time {
            color: var(--muted);
            font-size: .9em;
        }

        ol {
            margin: 0;
            padding: 0;
            list-style: none;
        }

        .entry {
            margin-bottom: .75rem;
            padding: .9rem 1rem;
            border: 1px solid var(--line);
            border-radius: 12px;
        }

        .entry p {
            margin: 0;
        }

        .message {
            margin: .35rem 0 .75rem !important;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
        }

        .actions {
            display: flex;
            gap: .5rem;
        }

        button {
            min-height: 44px;
            padding: .4rem 1.1rem;
            border: 1px solid var(--line);
            border-radius: 999px;
            background: #1f7a3f;
            color: #fff;
            font: inherit;
            font-weight: 600;
            cursor: pointer;
        }

        button.delete {
            background: transparent;
            color: inherit;
        }

        button:disabled {
            opacity: .5;
        }

        .gone {
            opacity: .45;
        }

        a {
            color: inherit;
        }
    </style>
</head>

<body>
    <h1>Guestbook</h1>
    <p class="muted">New entries stay hidden until you approve them. <a href="../guestbook.html">See the guestbook</a> · <a href="beer.php">Brewery sorter</a></p>

    <h2>To read (<?= count($pending) ?>)</h2>
    <?php if ($pending) : ?>
        <ol><?php foreach ($pending as $row) {
                echo card($row, true);
            } ?></ol>
    <?php else : ?>
        <p class="muted">Nothing new. All caught up!</p>
    <?php endif; ?>

    <h2>On the page now<?= $approved ? ' (newest ' . count($approved) . ')' : '' ?></h2>
    <?php if ($approved) : ?>
        <ol><?php foreach ($approved as $row) {
                echo card($row, false);
            } ?></ol>
    <?php else : ?>
        <p class="muted">No approved entries yet.</p>
    <?php endif; ?>

    <script>
        document.addEventListener("click", async (event) => {
            const button = event.target.closest("button[data-action]");
            if (!button) return;
            const entry = button.closest(".entry");
            const action = button.dataset.action;
            if (action === "delete" && !confirm("Delete this entry for good?")) return;
            entry.querySelectorAll("button").forEach((b) => (b.disabled = true));
            try {
                const response = await fetch(location.pathname, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action, id: Number(entry.dataset.id) }),
                });
                const result = await response.json();
                if (!result.ok) throw new Error(result.error);
                entry.classList.add("gone");
                button.closest(".actions").textContent = action === "approve" ? "Approved: it's on the page." : "Deleted.";
            } catch (error) {
                entry.querySelectorAll("button").forEach((b) => (b.disabled = false));
                alert("That didn't work: " + error.message);
            }
        });
    </script>
</body>

</html>
<?php
}

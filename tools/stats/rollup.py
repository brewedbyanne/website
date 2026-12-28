#!/usr/bin/env python3
"""
Adds up the website's access logs into the numbers on its /stats page.

Runs hourly from cron on the GoDaddy server (Python 3.11, standard library only):

    /opt/alt/python311/bin/python3.11 ~/repositories/website/tools/stats/rollup.py

What it reads
  - Apache's access logs: today's live file (~/access-logs/annelwhitman.com-ssl_log) and the
    monthly archives cPanel keeps for about two months (~/logs/annelwhitman.com-ssl_log-Mon-YYYY.gz).
  - Page requests become page views. Requests for /resources/img/wave.gif are events sent by
    resources/js/wave.js, with their details in the query string (see the tracking plan on /stats).

What it writes
  - ~/stats/days/YYYY-MM-DD.json: one small file of totals per day (Eastern time). Logs only
    last about two months, so these files are the long-term history. They hold counts only:
    no addresses, no browsers, nothing about any one visitor.
  - ~/public_html/resources/data/stats.json: the summary the /stats page draws.

Who counts
  - A visit is one browser (address + browser name) on one day.
  - Bots are left out two ways: a browser name that says it's a bot or isn't a browser, and,
    more reliably, a "visitor" that asked for a page but never loaded its stylesheet.
    Real browsers always do (the site's .htaccess makes them check every time). Bots and scrapers
    usually skip styles, even the ones that run the page's scripts.
  - A page that keeps reloading itself counts once, not once per reload (see RELOAD_GAP).
  - A browser that clicked "Don't count my visits" on /stats sends an "ignore" event once a day.
    Its page views and events are left out of every day still in the logs.

Everything published comes from fixed lists below (pages, games, themes, referrer sites, kinds
of bot probe), so nothing a visitor or bot types into a request ends up on the page.

It prints nothing when it works, so cron only emails when something breaks.
Try it locally with: python3 tools/stats/rollup.py --logs <dir> --live <file> --state <dir> --out <file>
"""

import argparse
import glob
import gzip
import json
import os
import re
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from urllib.parse import parse_qs, urlsplit
from zoneinfo import ZoneInfo

HOME = os.path.expanduser("~")
TZ = ZoneInfo("America/New_York")  # days and hours are Anne's local time
FORMAT = 1  # bump if the day files change shape

# ---------- The fixed lists ----------

PAGES = {
    "/": "home", "/index.html": "home",
    "/experience.html": "experience", "/education.html": "education", "/contact.html": "contact",
    "/projects.html": "projects", "/projects_details.html": "projects",
    "/games": "games", "/games.html": "games",
    "/books": "books", "/books.html": "books",
    "/stats": "stats", "/stats.html": "stats",
    "/build-notes": "build-notes", "/build-notes.html": "build-notes",
    "/make-way.html": "make-way", "/monster-maze.html": "monster-maze",
    "/word-mine.html": "word-mine", "/car-coder.html": "car-coder", "/story-bot.html": "story-bot",
    "/switching-yard.html": "switching-yard",
    "/memory-flip.html": "memory-flip",
    "/query": "query", "/query.html": "query",
    "/now": "now", "/now.html": "now",
    "/ship-it": "ship-it", "/ship-it.html": "ship-it",
    "/dial-it-in": "dial-it-in", "/dial-it-in.html": "dial-it-in",
    "/guestbook": "guestbook", "/guestbook.html": "guestbook",
    "/beer": "beer", "/beer.html": "beer",
}
THEMES = {"default", "journalistic", "video-game", "upside-down", "terminal", "beer"}
LEVEL_GAMES = {"make-way", "monster-maze", "word-mine", "car-coder", "story-bot", "switching-yard", "memory-flip"}
MAX_LEVEL = 5000      # anything past this is somebody typing addresses by hand
MAX_SCORE = 500       # Squash the Bugs lasts 30 seconds
# The daily puzzles report one number when a round is finished, up to this much: Query of the Day
# the tries it took (0 = answer shown), Ship It? and Guess the Pour a score out of five, Dial It In
# the shot it was dialed in on (0 = out of beans)
DAILY_GAMES = {"query": 99, "ship-it": 5, "dial-it-in": 6, "guess-the-pour": 5}
# Games with their own page, whose page views count as times opened
GAME_PAGES = LEVEL_GAMES | {"query", "ship-it", "dial-it-in"}
MAX_EVENTS_PER_VISIT = 300
# A page that reloads itself (it's its own referrer) this soon after it last loaded isn't a new
# view. In Dec 2026 one browser stuck in a loop added about 17,700 of them in three days.
RELOAD_GAP = timedelta(seconds=10)

BEACON = "/resources/img/wave.gif"
ASSET = re.compile(r"^/resources/.+\.css$")  # every page has a stylesheet; script-only "browsers" are scrapers

BOT_UA = re.compile(
    r"bot|crawl|spider|slurp|scan|curl|wget|python|go-http|java/|okhttp|axios|node-fetch|libwww|"
    r"httpclient|headless|phantom|preview|facebookexternal|lighthouse|monitor|feed|check|inspect|"
    r"ahrefs|semrush|petal|bytespider|censys|dataprovider|rootevidence|gpt|claude|perplexity",
    re.I,
)
PHONE_UA = re.compile(r"iPhone|iPod|Android.*Mobile|Windows Phone", re.I)

# Where a visit came from, by the referring site's host name. Order matters (Gemini before Google).
REFERRERS = [
    ("AI assistants", r"(^|\.)(chatgpt\.com|openai\.com|claude\.ai|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com)$"),
    ("Google", r"(^|\.)google\.[a-z.]+$|googlequicksearchbox"),
    ("Bing", r"(^|\.)bing\.com$"),
    ("DuckDuckGo", r"(^|\.)duckduckgo\.com$"),
    ("LinkedIn", r"(^|\.)linkedin\.com$|^lnkd\.in$"),
    ("GitHub", r"(^|\.)github\.(com|io)$"),
    ("Twitter / X", r"(^|\.)(twitter|x)\.com$|^t\.co$"),
    ("Facebook", r"(^|\.)facebook\.com$|^fb\.me$"),
    ("Reddit", r"(^|\.)reddit\.com$"),
    ("Treehouse", r"(^|\.)teamtreehouse\.com$"),
    ("Devpost", r"(^|\.)devpost\.com$"),
]
REFERRERS = [(name, re.compile(rx, re.I)) for name, rx in REFERRERS]
OWN_HOST = re.compile(r"(^|\.)(whitman\.page|annelwhitman\.com)$", re.I)

# What bots go looking for. First match wins; only failed requests (4xx) count.
PROBES = [
    ("WordPress logins and plugins", re.compile(r"wp-|wordpress|xmlrpc", re.I)),
    ("Passwords and secret files", re.compile(r"\.env|\.git/|\.aws|\.ssh|id_rsa|credential|secret|config\.(json|yml|php)", re.I)),
    ("Admin panels", re.compile(r"admin|phpmyadmin|cpanel|login|manager|console", re.I)),
    ("Other PHP scripts", re.compile(r"\.php", re.I)),
]
# The site's own scripts: a refused guestbook signature, or the password prompt on the
# guestbook's approval page, is a person using the site, not a bot hunting for something
OWN_SCRIPTS = ("/api/", "/guestbook-admin")

LINE = re.compile(r'^(\S+) \S+ \S+ \[([^\]]+)\] "(\S+) (\S+)[^"]*" (\d{3}) \S+ "([^"]*)" "([^"]*)"')


# ---------- Reading the logs ----------

def read_lines(log_dir, live_file):
    """Every line from the archives and the live file, once each (they overlap around rotation)."""
    lines = set()
    for path in sorted(glob.glob(os.path.join(log_dir, "annelwhitman.com-ssl_log-*.gz"))):
        with gzip.open(path, "rt", encoding="utf-8", errors="replace") as f:
            lines.update(f.read().splitlines())
    if live_file and os.path.exists(live_file):
        with open(live_file, encoding="utf-8", errors="replace") as f:
            lines.update(f.read().splitlines())
    return lines


def parse(lines):
    records = []
    for line in lines:
        m = LINE.match(line)
        if not m:
            continue
        ip, when, method, target, status, referer, ua = m.groups()
        try:
            local = datetime.strptime(when, "%d/%b/%Y:%H:%M:%S %z").astimezone(TZ)
        except ValueError:
            continue
        path, _, query = target.partition("?")
        records.append({
            "who": (ip, ua), "local": local, "method": method, "path": path, "query": query,
            "status": int(status), "referer": referer, "ua": ua,
        })
    return records


def query_of(record):
    return {k: v[0] for k, v in parse_qs(record["query"]).items()}


def as_int(value, low, high):
    try:
        n = int(value)
    except (TypeError, ValueError):
        return None
    return n if low <= n <= high else None


def referrer_name(referer):
    if not referer or referer == "-":
        return "Direct"
    host = urlsplit(referer).hostname or ""
    if OWN_HOST.search(host):
        return None  # moving around the site, not arriving
    for name, rx in REFERRERS:
        if rx.search(host):
            return name
    return "Other sites"


def is_page_view(record):
    return record["path"] in PAGES and record["method"] == "GET" and record["status"] in (200, 304)


def without_reloads(records):
    """The records in time order, minus page loads that are only a page reloading itself."""
    kept, last_load = [], {}
    for r in sorted(records, key=lambda r: r["local"]):
        if is_page_view(r):
            page = PAGES[r["path"]]
            key = (r["who"], page)
            before, last_load[key] = last_load.get(key), r["local"]
            source = urlsplit(r["referer"])
            from_itself = OWN_HOST.search(source.hostname or "") and PAGES.get(source.path) == page
            if from_itself and before and r["local"] - before <= RELOAD_GAP:
                continue
        kept.append(r)
    return kept


# ---------- One day's totals ----------

def total_day(records, ignored):
    loaded_assets = {r["who"] for r in records if ASSET.match(r["path"]) and r["status"] < 400}
    looks_like_bot = lambda r: not r["ua"].startswith("Mozilla/") or BOT_UA.search(r["ua"])

    views, refs, probes = Counter(), Counter(), Counter()
    hours = [0] * 24
    visitors, phones = set(), set()
    bot_views = 0
    themes_read, theme_picks, levels, best_level = Counter(), Counter(), Counter(), {}
    squash = {"rounds": 0, "best": 0, "total": 0}
    daily = defaultdict(Counter)
    ugly = books = dropped = 0
    events_by_visitor = Counter()

    for r in without_reloads(records):
        if r["who"] in ignored:
            continue
        path, status = r["path"], r["status"]
        page = PAGES.get(path)

        if is_page_view(r):
            if looks_like_bot(r) or r["who"] not in loaded_assets:
                bot_views += 1
                continue
            views[page] += 1
            hours[r["local"].hour] += 1
            visitors.add(r["who"])
            if PHONE_UA.search(r["ua"]):
                phones.add(r["who"])
            source = referrer_name(r["referer"])
            if source:
                refs[source] += 1

        elif path == BEACON:
            if looks_like_bot(r):
                continue
            q = query_of(r)
            event = q.get("e")
            if event == "view" and q.get("theme") not in THEMES:
                continue  # game pages have no theme: nothing to add up, so it doesn't use up the limit
            events_by_visitor[r["who"]] += 1
            if events_by_visitor[r["who"]] > MAX_EVENTS_PER_VISIT:
                dropped += 1
                continue
            if event == "view":
                themes_read[q["theme"]] += 1
            elif event == "theme" and q.get("to") in THEMES:
                theme_picks[q["to"]] += 1
            elif event == "ugly":
                ugly += 1
            elif event == "level" and q.get("game") in LEVEL_GAMES and as_int(q.get("n"), 1, MAX_LEVEL):
                game, n = q["game"], int(q["n"])
                levels[game] += 1
                best_level[game] = max(best_level.get(game, 0), n)
            elif event == "score" and q.get("game") == "bug-squash" and as_int(q.get("n"), 0, MAX_SCORE) is not None:
                n = int(q["n"])
                squash["rounds"] += 1
                squash["total"] += n
                squash["best"] = max(squash["best"], n)
            elif event == "daily" and q.get("game") in DAILY_GAMES \
                    and as_int(q.get("n"), 0, DAILY_GAMES[q["game"]]) is not None:
                daily[q["game"]][str(int(q["n"]))] += 1
            elif event == "pour" and as_int(q.get("n"), 0, 5) is not None:
                # Guess the Pour's first day, before it reported like the other daily games
                daily["guess-the-pour"][str(int(q["n"]))] += 1
            elif event == "books":
                books += 1
            elif event != "ignore":
                dropped += 1

        elif status >= 400 and not page and not path.startswith(OWN_SCRIPTS):
            for name, rx in PROBES:
                if rx.search(path):
                    probes[name] += 1
                    break

    return {
        "format": FORMAT,
        "lines": len(records),
        "views": dict(views),
        "visits": len(visitors),
        "phoneVisits": len(phones),
        "botViews": bot_views,
        "hours": hours,
        "refs": dict(refs),
        "probes": dict(probes),
        "events": {
            "themesRead": dict(themes_read),
            "themePicks": dict(theme_picks),
            "ugly": ugly,
            "levels": dict(levels),
            "bestLevel": best_level,
            "squash": squash,
            "daily": {game: dict(hist) for game, hist in daily.items()},
            "books": books,
            "dropped": dropped,
        },
    }


def has_events(day):
    e = day["events"]
    return bool(e["themesRead"] or e["themePicks"] or e["ugly"] or e["levels"] or e["squash"]["rounds"] or e["books"]
                or e.get("daily"))


# ---------- Keeping the history ----------

def save_days(records, state_dir):
    ignored = {r["who"] for r in records if r["path"] == BEACON and query_of(r).get("e") == "ignore"}
    by_day = defaultdict(list)
    for r in records:
        by_day[r["local"].date().isoformat()].append(r)

    days_dir = os.path.join(state_dir, "days")
    os.makedirs(days_dir, exist_ok=True)
    for day, day_records in by_day.items():
        path = os.path.join(days_dir, day + ".json")
        totals = total_day(day_records, ignored)
        # When a month's archive is deleted, its days can't be redone; never replace a fuller
        # day with a thinner one (as can happen around the edges of what's still in the logs)
        if os.path.exists(path):
            with open(path) as f:
                old = json.load(f)
            if old.get("lines", 0) > totals["lines"]:
                continue
        write_json(path, totals)


def load_days(state_dir):
    days = {}
    for path in glob.glob(os.path.join(state_dir, "days", "*.json")):
        with open(path) as f:
            days[os.path.basename(path)[:-5]] = json.load(f)
    return days


# ---------- The summary for /stats ----------

def add(counter, values):
    for key, n in (values or {}).items():
        counter[key] += n


def ranked(counter):
    return sorted(([k, v] for k, v in counter.items() if v), key=lambda kv: (-kv[1], kv[0]))


def summarize(days, now):
    today = now.date()
    if not days:
        return {"generated": now.isoformat(timespec="minutes"), "since": None}
    first = date.fromisoformat(min(days))
    span = lambda start, end: [start + timedelta(n) for n in range((end - start).days + 1)]
    get = lambda d: days.get(d.isoformat())

    # Every day, oldest first, up to 90
    daily = []
    for d in span(max(first, today - timedelta(89)), today):
        day = get(d)
        daily.append({"d": d.isoformat(),
                      "visits": day["visits"] if day else 0,
                      "views": sum(day["views"].values()) if day else 0})

    # The last 30 days (today included), and the 30 before when the history reaches back that far
    window = span(today - timedelta(29), today)
    before = span(today - timedelta(59), today - timedelta(30))
    def totals(ds):
        found = [get(d) for d in ds if get(d)]
        return {"visits": sum(x["visits"] for x in found), "views": sum(sum(x["views"].values()) for x in found)}
    pages, refs, probes = Counter(), Counter(), Counter()
    phone = bots = human = 0
    for d in window:
        day = get(d)
        if not day:
            continue
        add(pages, day["views"])
        add(refs, day["refs"])
        add(probes, day["probes"])
        phone += day["phoneVisits"]
        bots += day["botViews"]
        human += sum(day["views"].values())
    now_totals = totals(window)

    # Every visit since the logs begin, for the guestbook's "You are visitor #N" counter
    all_time = {"visits": sum(day["visits"] for day in days.values()),
                "views": sum(sum(day["views"].values()) for day in days.values())}

    # When people visit: page views by weekday (Monday first) and hour, over 90 days
    heat = [[0] * 24 for _ in range(7)]
    for d in span(max(first, today - timedelta(89)), today):
        day = get(d)
        if day:
            for hour, n in enumerate(day["hours"]):
                heat[d.weekday()][hour] += n

    # How often each game was opened, over the whole history. The logs go back further than the
    # beacon, so this shows the play from before the games reported their levels.
    opened = Counter()
    for day in days.values():
        for game in GAME_PAGES:
            opened[game] += day["views"].get(game, 0)

    # Events, since the beacon went live
    event_days = sorted(k for k, v in days.items() if has_events(v))
    read, picks, levels = Counter(), Counter(), Counter()
    best, squash, ugly, books = {}, {"rounds": 0, "best": 0, "total": 0}, 0, 0
    # (not "daily": that name is the day-by-day list above, which the page charts)
    puzzles = defaultdict(Counter)
    for key in event_days:
        e = days[key]["events"]
        add(read, e["themesRead"])
        add(picks, e["themePicks"])
        add(levels, e["levels"])
        for game, n in e["bestLevel"].items():
            best[game] = max(best.get(game, 0), n)
        squash["rounds"] += e["squash"]["rounds"]
        squash["total"] += e["squash"]["total"]
        squash["best"] = max(squash["best"], e["squash"]["best"])
        ugly += e["ugly"]
        books += e["books"]
        # Day files from before the daily games reported have none
        for game, hist in e.get("daily", {}).items():
            add(puzzles[game], hist)

    return {
        "generated": now.isoformat(timespec="minutes"),
        "since": first.isoformat(),
        "today": today.isoformat(),
        "daily": daily,
        "last30": now_totals,
        "allTime": all_time,
        "prev30": totals(before) if first <= before[0] else None,
        "pages": ranked(pages),
        "refs": ranked(refs),
        "devices": {"phone": phone, "other": now_totals["visits"] - phone},
        "bots": {"human": human, "bot": bots},
        "probes": ranked(probes),
        "heat": heat,
        "opened": dict(opened),
        "events": {
            "since": event_days[0] if event_days else None,
            "themesRead": ranked(read),
            "themePicks": ranked(picks),
            "ugly": ugly,
            "levels": [{"game": g, "beaten": levels[g], "furthest": best.get(g, 0)}
                       for g, _ in ranked(levels)],
            "squash": {"rounds": squash["rounds"], "best": squash["best"],
                       "average": round(squash["total"] / squash["rounds"], 1) if squash["rounds"] else 0},
            # Each daily game's finished rounds by result: {"3": 2, "5": 1} is two 3s and a 5
            "daily": {game: dict(hist) for game, hist in puzzles.items()},
            "books": books,
        },
    }


def write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f, separators=(",", ":"))
    os.replace(tmp, path)  # the page never reads a half-written file


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--logs", default=os.path.join(HOME, "logs"))
    ap.add_argument("--live", default=os.path.join(HOME, "access-logs", "annelwhitman.com-ssl_log"))
    ap.add_argument("--state", default=os.path.join(HOME, "stats"))
    ap.add_argument("--out", default=os.path.join(HOME, "public_html", "resources", "data", "stats.json"))
    args = ap.parse_args()

    save_days(parse(read_lines(args.logs, args.live)), args.state)
    write_json(args.out, summarize(load_days(args.state), datetime.now(TZ)))


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
Pulls Anne's work history at MNTN (pull requests, reviews and commits in the company's
SteelHouse GitHub org) for the Build Notes page.

Run it on this Mac while connected to the work VPN. The org only answers from allowed
networks, which is also why this can't run on a schedule from the GoDaddy server:

    python3 tools/work/pull_history.py

It needs the GitHub CLI (gh), logged in as brewedbyanne. GitHub's search is touchy about
bursts, so it asks for 100 results at a time, pauses between pages and, when GitHub says to
slow down anyway, waits a minute and carries on. It takes a few minutes. A search with more
than 1,000 results (GitHub's cap) is split into smaller date ranges automatically. Finished
searches are kept in tools/work/private/cache/, so a run that stops picks up where it left
off; delete that folder for completely fresh numbers.

What it writes
  tools/work/private/prs.tsv, reviews.tsv, commits.tsv
      Titles and dates, for writing the page's summary by hand. Git-ignored: never committed,
      never deployed. Work details stay on this Mac.
  resources/js/work-data.js
      Numbers only (totals, a count per quarter, the language mix), which the page draws.
      No repository names, titles or messages.
"""

import hashlib
import json
import os
import subprocess
import sys
import time
from collections import Counter, defaultdict
from datetime import date, timedelta
from urllib.parse import quote

ORG = "SteelHouse"
START = date(2023, 9, 1)  # first day at MNTN
NAMES = ["Anne Whitman"]  # commit author names, to catch commits made with an unlinked email

HERE = os.path.dirname(os.path.abspath(__file__))
PRIVATE = os.path.join(HERE, "private")
OUT = os.path.join(HERE, "..", "..", "resources", "js", "work-data.js")
CACHE = os.path.join(PRIVATE, "cache")
PAUSE = 4  # seconds between search requests
RATE_LIMIT_WAIT = 65  # seconds to wait when GitHub says to slow down


class RateLimited(Exception):
    pass


def gh(*args):
    result = subprocess.run(["gh", *args], capture_output=True, text=True)
    if result.returncode:
        message = (result.stderr or result.stdout).strip()
        if "IP allow list" in message:
            sys.exit("GitHub says this network isn't on MNTN's allow list. Connect the work VPN and try again.")
        if "rate limit" in message:
            raise RateLimited(message)
        sys.exit(f"gh {' '.join(args[:2])} failed: {message[:300]}")
    return result.stdout


def say(text):
    print(text, file=sys.stderr, flush=True)


def get_page(kind, q, page):
    """One page of search results, waiting out GitHub's rate limit when it hits."""
    for attempt in range(6):
        time.sleep(PAUSE)
        try:
            return json.loads(gh("api", f"search/{kind}?q={quote(q)}&per_page=100&page={page}"))
        except RateLimited:
            say(f"    GitHub says to slow down; waiting {RATE_LIMIT_WAIT} seconds...")
            time.sleep(RATE_LIMIT_WAIT)
    sys.exit("GitHub kept saying to slow down. Wait a few minutes and run this again; it'll pick up where it stopped.")


def search(kind, query, date_field, start, end):
    """Every result of a search, across date sub-ranges if it has more than GitHub's 1,000 cap."""
    q = f"{query} {date_field}:{start}..{end}"
    cached = os.path.join(CACHE, hashlib.sha1(f"{kind} {q}".encode()).hexdigest()[:16] + ".json")
    # Ranges that end today keep changing, so only finished ranges come from the cache
    if end < date.today() and os.path.exists(cached):
        with open(cached) as f:
            return json.load(f)
    items, page, total = [], 1, None
    while True:
        data = get_page(kind, q, page)
        total = data["total_count"]
        if total > 1000:
            middle = start + (end - start) / 2
            return (search(kind, query, date_field, start, middle)
                    + search(kind, query, date_field, middle + timedelta(days=1), end))
        items += data["items"]
        if len(items) >= total or not data["items"]:
            os.makedirs(CACHE, exist_ok=True)
            with open(cached, "w") as f:
                json.dump(items, f)
            return items
        page += 1


def search_by_year(kind, query, date_field, start, end):
    """search() one calendar year at a time, so finished years come from the cache on a rerun."""
    items = []
    for year in range(start.year, end.year + 1):
        items += search(kind, query, date_field, max(start, date(year, 1, 1)), min(end, date(year, 12, 31)))
    return items


def quarter(iso):
    y, m = int(iso[:4]), int(iso[5:7])
    return f"{y}-Q{(m - 1) // 3 + 1}"


def repo_of(item):
    """A search result's repository name: issues have repository_url, commits have repository."""
    if "repository" in item:
        return item["repository"]["full_name"]
    return item["repository_url"].split("/repos/")[1]


def merged_on(pr):
    return ((pr.get("pull_request") or {}).get("merged_at") or pr["closed_at"])[:10]


def main():
    login = json.loads(gh("api", "user"))["login"]
    today = date.today()
    base = f"org:{ORG} is:pr"

    say(f"Pulling {login}'s merged pull requests in {ORG} since {START}...")
    prs = {p["html_url"]: p for p in search_by_year("issues", f"author:{login} {base} is:merged", "merged", START, today)}
    say(f"  {len(prs)} merged PRs. Now the ones reviewed...")
    reviews = {p["html_url"]: p for p in search_by_year("issues", f"reviewed-by:{login} {base} -author:{login}", "created", START, today)}
    say(f"  {len(reviews)} reviews. Now commits...")
    commits = {}
    for who in [f"author:{login}"] + [f'author-name:"{n}"' for n in NAMES]:
        for c in search_by_year("commits", f"{who} org:{ORG}", "committer-date", START, today):
            commits[c["sha"]] = c
    say(f"  {len(commits)} commits.")

    # The private files: titles, for writing the summary. Never committed.
    os.makedirs(PRIVATE, exist_ok=True)

    def tsv(name, rows):
        clean = lambda x: str(x).replace("\t", " ").replace("\n", " ")
        with open(os.path.join(PRIVATE, name), "w") as f:
            f.write("\n".join("\t".join(clean(x) for x in row) for row in sorted(rows)) + "\n")

    tsv("prs.tsv", [(merged_on(p), repo_of(p).split("/")[1], p["title"]) for p in prs.values()])
    tsv("reviews.tsv", [(p["created_at"][:10], repo_of(p).split("/")[1], p["title"]) for p in reviews.values()])
    tsv("commits.tsv", [(c["commit"]["author"]["date"][:10], repo_of(c).split("/")[1],
                         c["commit"]["message"].split("\n")[0]) for c in commits.values()])

    # The language mix: each repo's languages, weighted by how many of Anne's PRs and commits it has
    weight_by_repo = Counter(repo_of(p) for p in prs.values()) + Counter(repo_of(c) for c in commits.values())
    languages = Counter()
    for repo, n in weight_by_repo.items():
        sizes = json.loads(gh("api", f"repos/{repo}/languages") or "{}")
        total = sum(sizes.values())
        for lang, size in sizes.items():
            languages[lang] += n * size / total if total else 0
    weight = sum(languages.values()) or 1
    top = [[lang, round(100 * share / weight)] for lang, share in languages.most_common(6)]

    per_quarter = defaultdict(lambda: {"prs": 0, "reviews": 0, "commits": 0})
    for p in prs.values():
        per_quarter[quarter(merged_on(p))]["prs"] += 1
    for p in reviews.values():
        per_quarter[quarter(p["created_at"])]["reviews"] += 1
    for c in commits.values():
        per_quarter[quarter(c["commit"]["author"]["date"])]["commits"] += 1

    repos = set(weight_by_repo) | {repo_of(p) for p in reviews.values()}
    data = {
        "asOf": today.isoformat(),
        "since": START.isoformat(),
        "totals": {"prs": len(prs), "reviews": len(reviews), "commits": len(commits), "repos": len(repos)},
        "quarters": [{"q": q, **per_quarter[q]} for q in sorted(per_quarter)],
        "languages": top,
    }
    with open(OUT, "w") as f:
        f.write("// Anne's work at MNTN in numbers, made by tools/work/pull_history.py. Don't edit by hand.\n")
        f.write("// Totals only: no repository names, titles or messages.\n")
        f.write("window.WORK = " + json.dumps(data, indent=4) + ";\n")
    say(f"Done: {len(prs)} merged PRs, {len(reviews)} reviews, {len(commits)} commits, {len(repos)} repos.")
    say(f"Titles (private): {PRIVATE}/   Numbers (published): {os.path.relpath(OUT)}")


if __name__ == "__main__":
    main()

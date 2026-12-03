#!/usr/bin/env python3
"""
Counts how many new Query of the Day puzzles are left before the page starts repeating old
ones. It prints nothing unless it's a reminder day: when a week of new puzzles is left, and
again when only one is. The server runs it every morning from cron, and cron emails whatever
a job prints, so printing is the email.

    python3 tools/query/puzzles_left.py                     # quiet unless it's a reminder day
    python3 tools/query/puzzles_left.py --status            # always say where things stand
    python3 tools/query/puzzles_left.py --today 2027-01-05  # pretend it's another day

It follows the same rule as resources/js/query.js: puzzle #1 was December 2, 2026 (Eastern
time), and each day shows its weekday's list at position (week number mod the list's length).
"""

import json
import os
import re
import sys
from datetime import date, datetime, timedelta

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
EPOCH = date(2026, 12, 2)
REMIND_AT = (7, 1)  # new puzzles left (not counting today's)
DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]  # in date.weekday() order


def today():
    if "--today" in sys.argv:
        return date.fromisoformat(sys.argv[sys.argv.index("--today") + 1])
    try:
        from zoneinfo import ZoneInfo
        return datetime.now(ZoneInfo("America/New_York")).date()
    except Exception:
        return date.today()  # the server's clock is Arizona time: the same date by morning


def main():
    text = open(os.path.join(ROOT, "resources", "js", "qotd-puzzles.js")).read()
    puzzles = json.loads(re.search(r"window\.QOTD_PUZZLES\s*=\s*(.*);\s*$", text, re.S).group(1))
    counts = {d: 0 for d in DAYS}
    for p in puzzles:
        counts[p["day"]] += 1

    # The puzzle on EPOCH + k + 7j uses its weekday's list at position j, so that weekday first
    # repeats when j reaches the list's length. The earliest of the seven is when repeats start.
    first_repeat = min(EPOCH + timedelta(days=k + 7 * counts[DAYS[(EPOCH + timedelta(days=k)).weekday()]])
                       for k in range(7))
    now = today()
    left = (first_repeat - now).days - 1
    status = "--status" in sys.argv

    if left in REMIND_AT or status:
        last = first_repeat - timedelta(days=1)
        if left < 0:
            print(f"Query of the Day has been repeating old puzzles since {first_repeat:%B %-d, %Y}.")
        else:
            count = "one new puzzle" if left == 1 else f"{left} new puzzles"
            print(f"Query of the Day has {count} left after today. The last new one is on "
                  f"{last:%A, %B %-d}, and the page starts repeating old puzzles on {first_repeat:%B %-d}.")
        print()
        print("To add more, put at least one new puzzle at the end of every weekday's list in "
              "resources/js/qotd-puzzles.js, check them with python3 tools/query/check.py, then "
              "publish the site. Any new data goes in new tables (see tools/query/make_data.py).")
        print()
        print("Puzzles per weekday: " + ", ".join(f"{d} {n}" for d, n in counts.items()))


if __name__ == "__main__":
    main()

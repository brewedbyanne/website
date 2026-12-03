#!/usr/bin/env python3
"""
Checks every Query of the Day puzzle against the Night Owl data, the way the page will:
builds the database from resources/js/qotd-data.js, runs each puzzle's solution and prints
the answer. It fails if a solution errors or comes back empty, if a one-answer puzzle has a
tie for first place, or if a mystery has anything other than exactly one suspect.

    python3 tools/query/check.py          # every puzzle
    python3 tools/query/check.py doorstopper night-owls
"""

import json
import os
import re
import sqlite3
import sys

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")


def load_js(path, name):
    text = open(os.path.join(ROOT, path)).read()
    m = re.search(r"window\." + name + r"\s*=\s*(.*);\s*$", text, re.S)
    return json.loads(m.group(1))


# For puzzles that keep only the top row: a query whose first two rows must not tie
TOP_TWO = {
    "doorstopper": "SELECT pages FROM books ORDER BY pages DESC LIMIT 2",
    "neighborhood-watch": "SELECT COUNT(*) n FROM customers GROUP BY neighborhood ORDER BY n DESC LIMIT 2",
    "crowd-favorite": "SELECT SUM(quantity) q FROM order_items GROUP BY item_id ORDER BY q DESC LIMIT 2",
    "night-owls": "SELECT COUNT(*) n FROM orders GROUP BY strftime('%H', ordered_at) ORDER BY n DESC LIMIT 2",
    "big-spender": "SELECT ROUND(SUM(m.price*oi.quantity),2) t FROM orders o JOIN order_items oi USING(order_id) JOIN menu m USING(item_id) WHERE o.customer_id IS NOT NULL GROUP BY o.customer_id ORDER BY t DESC LIMIT 2",
    "best-day": "WITH t AS (SELECT o.ordered_at, SUM(m.price*oi.quantity) total FROM orders o JOIN order_items oi USING(order_id) JOIN menu m USING(item_id) GROUP BY o.order_id) SELECT ROUND(AVG(total),2) a FROM t GROUP BY strftime('%w', ordered_at) ORDER BY a DESC LIMIT 2",
    "on-a-roll": "WITH v AS (SELECT DISTINCT customer_id, date(ordered_at) d FROM orders WHERE customer_id IS NOT NULL), g AS (SELECT customer_id, julianday(d) - ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY d) grp FROM v) SELECT COUNT(*) s FROM g GROUP BY customer_id, grp ORDER BY s DESC LIMIT 2",
    "barista-leaderboard": None,  # checked below: every count different
    "bookish-month": "SELECT COUNT(*) n FROM book_sales GROUP BY strftime('%Y-%m', sold_on) ORDER BY n DESC LIMIT 2",
}

# For puzzles whose rows must come back in order: the column they're sorted by (default: the
# first), which must not repeat, or two right answers could list the rows differently
ORDER_KEY = {"pastry-case": 1, "barista-leaderboard": 1, "lost-and-found": 1}


def main():
    db = sqlite3.connect(":memory:")
    db.executescript(load_js("resources/js/qotd-data.js", "QOTD_SQL"))
    puzzles = load_js("resources/js/qotd-puzzles.js", "QOTD_PUZZLES")
    wanted = set(sys.argv[1:])
    problems = []

    days = {}
    for p in puzzles:
        days.setdefault(p["day"], []).append(p["id"])
    print("Per day:", {d: len(v) for d, v in days.items()}, "\n")
    if len(days) != 7 or len({len(v) for v in days.values()}) != 1:
        problems.append("every day of the week needs the same number of puzzles")
    ids = [p["id"] for p in puzzles]
    if len(ids) != len(set(ids)):
        problems.append("duplicate puzzle ids")

    for p in puzzles:
        if wanted and p["id"] not in wanted:
            continue
        try:
            cur = db.execute(p["solution"])
            rows = cur.fetchall()
            cols = [d[0] for d in cur.description]
        except sqlite3.Error as e:
            problems.append(f"{p['id']}: {e}")
            continue
        shown = rows if len(rows) <= 8 else rows[:6] + [("…", f"{len(rows)} rows")]
        print(f"[{p['day']}] {p['id']} ({len(rows)} rows, {len(cols)} cols): {shown}")
        if not rows or all(v is None for v in rows[0]):
            problems.append(f"{p['id']}: empty answer")
        if p["id"] in TOP_TWO and TOP_TWO[p["id"]]:
            top = [r[0] for r in db.execute(TOP_TWO[p["id"]]).fetchall()]
            if len(top) == 2 and top[0] == top[1]:
                problems.append(f"{p['id']}: tie for first ({top})")
        if p["id"] == "barista-leaderboard":
            counts = [r[1] for r in rows]
            if len(counts) != len(set(counts)):
                problems.append(f"{p['id']}: two baristas have the same count {counts}")
        if p.get("ordered"):
            keys = [r[ORDER_KEY.get(p["id"], 0)] for r in rows]
            if len(keys) != len(set(keys)):
                problems.append(f"{p['id']}: rows are sorted by a column with repeats {keys}")
        if p["day"] == "sun" and len(rows) != 1:
            problems.append(f"{p['id']}: a mystery needs exactly one suspect, found {len(rows)}")

    print()
    if problems:
        print("PROBLEMS:\n  " + "\n  ".join(problems))
        sys.exit(1)
    print("All puzzles check out.")


if __name__ == "__main__":
    main()

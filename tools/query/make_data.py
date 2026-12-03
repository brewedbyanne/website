#!/usr/bin/env python3
"""
Makes The Night Owl, the made-up late-night café and bookshop that Query of the Day's puzzles
are asked about, as one SQL script: resources/js/qotd-data.js (window.QOTD_SQL).

    python3 tools/query/make_data.py && python3 tools/query/check.py

The data is random but seeded, so it comes out the same every time. Once puzzles are live,
don't change anything here that would change existing rows: a puzzle's answer is worked out
in the browser from this data, so new data would quietly change old answers. Adding things at
the end (a new table, new rows after the old ones) is fine.

Four Sunday mysteries need their clues planted on purpose; plant_mysteries() does that and
then nudges any random rows that would accidentally match a clue. check.py makes sure every
puzzle still has the answer it should.

The second batch of puzzles (December 2026) brought four more tables: reviews, deliveries,
lost_and_found and book_club_picks. make_extras() builds them with its own random generator
and they're written after the original tables, so the original tables come out exactly as
they did before. Do the same for any future batch.
"""

import json
import os
import random
from datetime import date, datetime, timedelta

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "resources", "js", "qotd-data.js")
rng = random.Random(20261202)

START, END = date(2026, 1, 1), date(2026, 6, 30)

# ---------- The menu ----------
# (name, category, price, caffeinated). The two seasonal drinks are never ordered: it's spring.
MENU = [
    ("Drip Coffee", "coffee", 2.75, 1),
    ("Espresso", "coffee", 3.00, 1),
    ("Cortado", "coffee", 4.00, 1),
    ("Cappuccino", "coffee", 4.50, 1),
    ("Cold Brew", "coffee", 4.75, 1),
    ("Oat Milk Latte", "coffee", 5.25, 1),
    ("Midnight Mocha", "coffee", 5.75, 1),
    ("Earl Grey", "tea", 3.25, 1),
    ("Chamomile", "tea", 3.00, 0),
    ("Peppermint", "tea", 2.90, 0),
    ("Chai Latte", "tea", 4.60, 1),
    ("Matcha Latte", "tea", 5.50, 1),
    ("Chocolate Chip Cookie", "pastry", 2.50, 0),
    ("Lemon Scone", "pastry", 3.25, 0),
    ("Blueberry Muffin", "pastry", 3.50, 0),
    ("Butter Croissant", "pastry", 3.75, 0),
    ("Cinnamon Roll", "pastry", 4.25, 0),
    ("Hot Chocolate", "other", 3.75, 0),
    ("Sparkling Water", "other", 2.00, 0),
    ("Grilled Cheese", "other", 7.50, 0),
    ("Pumpkin Spice Latte", "seasonal", 5.95, 1),
    ("Eggnog Latte", "seasonal", 6.10, 1),
]
ITEM = {name: i + 1 for i, (name, *_rest) in enumerate(MENU)}

BARISTAS = [
    ("Mara Quill", "2023-05-01"),
    ("Theo Bramble", "2024-02-14"),
    ("Juniper Ashby", "2024-09-03"),
    ("Rafi Okonkwo", "2025-01-20"),
    ("Wren Castellano", "2025-11-10"),
    ("Dash Moreno", "2026-03-02"),
]
# Who's on shift, by weekday (Monday first). Dash covers Sunday nights from the day he's hired.
MORNING = [2, 3, 2, 4, 3, 5, 4]
EVENING = [1, 1, 3, 1, 1, 2, 6]

NEIGHBORHOODS = ["Riverside", "Old Mill", "Hilltop", "Market Square", "Elm Park"]
FIRST = ["Ada", "Basil", "Cleo", "Desmond", "Elsie", "Fenn", "Greta", "Hollis", "Iris", "Jasper",
         "Kit", "Lena", "Milo", "Nell", "Otis", "Pia", "Quentin", "Rosa", "Silas", "Tess",
         "Umar", "Vera", "Wes", "Xena", "Yusuf", "Zelda", "Arlo", "Bea", "Cyrus", "Dina"]
LAST = ["Abernathy", "Birch", "Calloway", "Dunmore", "Ellery", "Fairweather", "Gable", "Hartwell",
        "Ingram", "Juno", "Kestrel", "Linden", "Marlow", "Nightingale", "Oakes", "Pembrook",
        "Quimby", "Rook", "Sorrel", "Thistle", "Underhill", "Vance", "Whitlock", "Yarrow"]

BOOKS = [
    # (title, author, genre, pages, price)
    ("The Lighthouse Ledger", "Opal Fenwick", "Mystery", 312, 16.99),
    ("Murder at Mile Marker 9", "Opal Fenwick", "Mystery", 288, 15.99),
    ("The Quiet Accountant", "Harold Penn", "Mystery", 344, 17.50),
    ("A Body in the Bookshop", "Harold Penn", "Mystery", 276, 14.99),
    ("Fog Over Foxglove Lane", "Imogen Strand", "Mystery", 401, 18.25),
    ("The Clockmaker's Heir", "Talia Voss", "Fantasy", 652, 24.99),
    ("Ember and Ash", "Talia Voss", "Fantasy", 488, 21.00),
    ("The Salt Witch", "Corin Mabry", "Fantasy", 533, 22.50),
    ("Kingdom of Moths", "Corin Mabry", "Fantasy", 918, 29.99),
    ("Twelve Lanterns", "Ines Ocampo", "Fantasy", 377, 19.75),
    ("Second Cup", "Lulu Bramwell", "Romance", 302, 13.99),
    ("Love in Aisle Four", "Lulu Bramwell", "Romance", 268, 12.99),
    ("The Barista's Promise", "Delia Hartigan", "Romance", 325, 14.50),
    ("Snowed In at Willow Creek", "Delia Hartigan", "Romance", 296, 13.25),
    ("Orbit of Small Things", "Kenji Ardent", "Sci-Fi", 455, 20.00),
    ("The Last Cartographer", "Kenji Ardent", "Sci-Fi", 512, 21.75),
    ("Signal Lost", "Bex Thorne", "Sci-Fi", 384, 18.00),
    ("Hydroponic Hearts", "Bex Thorne", "Sci-Fi", 341, 17.25),
    ("Children of the Ring", "Marisol Vey", "Sci-Fi", 699, 26.50),
    ("The Orchard Year", "Ruth Calder", "Literary", 266, 16.00),
    ("What the River Kept", "Ruth Calder", "Literary", 318, 17.00),
    ("Small Hours", "Anselm Grey", "Literary", 204, 15.25),
    ("The Weight of Porches", "Anselm Grey", "Literary", 359, 18.50),
    ("Brewed: A History of Coffee", "Dr. Nadia Rusk", "Nonfiction", 420, 27.00),
    ("The Spreadsheet Mind", "Paul Okafor", "Nonfiction", 288, 22.00),
    ("Tiny Habits for Night Owls", "Gemma Lark", "Nonfiction", 232, 19.50),
    ("How Maps Lie", "Paul Okafor", "Nonfiction", 310, 23.25),
    ("Bread, Salt and Stories", "Hana Ito", "Nonfiction", 274, 24.75),
    ("Moon Over the Laundromat", "Eli Sandoval", "Poetry", 96, 12.00),
    ("Small Fires", "Eli Sandoval", "Poetry", 112, 12.50),
    ("Field Notes for Insomniacs", "Wynn Ashgrove", "Poetry", 128, 13.75),
    ("Salt and Starlight", "Wynn Ashgrove", "Poetry", 84, 11.50),
    ("The Midnight Menu", "Clara Bisset", "Literary", 287, 16.75),
    ("Static and Snow", "Marisol Vey", "Sci-Fi", 410, 19.25),
    ("Under the Copper Bridge", "Imogen Strand", "Mystery", 365, 17.75),
    ("A Field Guide to Fog", "Gemma Lark", "Nonfiction", 198, 18.99),
]
BOOK = {title: i + 1 for i, (title, *_rest) in enumerate(BOOKS)}


def daterange(a, b):
    d = a
    while d <= b:
        yield d
        d += timedelta(days=1)


def nth_weekday(year, month, weekday, n):
    """The nth (1-based) weekday of a month; n=-1 for the last one."""
    days = [d for d in daterange(date(year, month, 1), date(year, month, 28) + timedelta(days=3))
            if d.month == month and d.weekday() == weekday]
    return days[n - 1] if n > 0 else days[-1]


def main():
    # ---------- Customers ----------
    names = [f"{f} {l}" for f in FIRST for l in LAST]
    rng.shuffle(names)
    customers = []
    for i in range(120):
        joined = date(2024, 1, 1) + timedelta(days=rng.randrange(0, 896))  # through mid-June 2026
        customers.append([i + 1, names[i], joined, rng.choices(NEIGHBORHOODS, weights=[30, 18, 22, 16, 14])[0]])
    # Five people who only ever come for the books
    bookworms = {c[0] for c in rng.sample(customers, 5)}
    # How often each café customer comes in: a few regulars, a long tail
    weight = {c[0]: (0 if c[0] in bookworms else 1 / (1 + rank) ** 0.85)
              for rank, c in enumerate(rng.sample(customers, len(customers)))}

    # ---------- Orders ----------
    hour_weights = {7: 6, 8: 10, 9: 8, 10: 5, 11: 4, 12: 6, 13: 5, 14: 3, 15: 4, 16: 4,
                    17: 5, 18: 6, 19: 7, 20: 9, 21: 13, 22: 8, 23: 4}
    by_part = {
        "morning": {"coffee": 60, "tea": 12, "pastry": 35, "other": 6},
        "evening": {"coffee": 30, "tea": 30, "pastry": 15, "other": 25},
    }
    items_by_cat = {}
    for name, cat, *_ in MENU:
        if cat != "seasonal":
            items_by_cat.setdefault(cat, []).append(ITEM[name])

    orders, order_items = [], []
    for day in daterange(START, END):
        n = rng.randint(7, 13) + (3 if day.weekday() >= 4 else 0)
        for _ in range(n):
            hour = rng.choices(list(hour_weights), weights=list(hour_weights.values()))[0]
            minute = rng.randrange(60)
            at = datetime(day.year, day.month, day.day, hour, minute)
            part = "morning" if hour < 15 else "evening"
            barista = (MORNING if part == "morning" else EVENING)[day.weekday()]
            if barista == 6 and day < date(2026, 3, 2):
                barista = 5
            eligible = [c for c in customers if c[2] <= day and weight[c[0]] > 0]
            if rng.random() < 0.25 or not eligible:
                customer = None
            else:
                customer = rng.choices(eligible, weights=[weight[c[0]] for c in eligible])[0][0]
            tip = 0.0 if rng.random() < 0.3 else round(rng.randint(1, 12) * 0.25, 2)  # never more than $3
            order_id = len(orders) + 1
            orders.append([order_id, customer, barista, at, tip])
            mix = by_part[part]
            chosen = set()
            for _ in range(rng.choices([1, 2, 3], weights=[55, 33, 12])[0]):
                cat = rng.choices(list(mix), weights=list(mix.values()))[0]
                item = rng.choice(items_by_cat[cat])
                if item in chosen:
                    continue
                chosen.add(item)
                order_items.append([order_id, item, 2 if rng.random() < 0.12 else 1])

    # ---------- Books ----------
    sales = []
    buyers = [c for c in customers]
    for day in daterange(START, END):
        for _ in range(rng.choices([0, 1, 2, 3], weights=[30, 40, 22, 8])[0]):
            book = rng.choices(range(1, len(BOOKS) + 1), weights=[3 if b[2] in ("Mystery", "Romance") else 2 for b in BOOKS])[0]
            pool = [c for c in buyers if c[2] <= day]
            customer = rng.choice(pool)[0] if pool and rng.random() < 0.8 else None
            sales.append([len(sales) + 1, book, customer, day])
    # Every bookworm buys at least two books
    for c in customers:
        if c[0] in bookworms:
            for _ in range(2):
                day = c[2] + timedelta(days=rng.randrange(1, 60))
                day = max(START, min(END, day))
                sales.append([len(sales) + 1, rng.randrange(1, len(BOOKS) + 1), c[0], day])

    # ---------- Events ----------
    events = []
    for month in range(1, 7):
        for kind, name, weekday, n, starts in [
            ("open mic", "Open Mic Night", 4, 1, "20:00"),
            ("trivia", "Trivia Night", 1, 3, "20:30"),
            ("book club", "Night Owl Book Club", 3, -1, "19:00"),
        ]:
            day = nth_weekday(2026, month, weekday, n)
            events.append([len(events) + 1, name, kind, day, starts, rng.randint(12, 45)])
    events.sort(key=lambda e: (e[3], e[4]))
    for i, e in enumerate(events):
        e[0] = i + 1

    plant_mysteries(customers, orders, order_items, sales)
    extras = make_extras(customers, orders, order_items, events)
    write_sql(customers, orders, order_items, sales, events, extras)


def add_customer(customers, name, joined, hood):
    customers.append([len(customers) + 1, name, joined, hood])
    return len(customers)


def add_order(orders, order_items, customer, barista, at, tip, items):
    order_id = len(orders) + 1
    orders.append([order_id, customer, barista, at, tip])
    for name, qty in items:
        order_items.append([order_id, ITEM[name], qty])
    return order_id


def items_of(order_items, order_id):
    return [oi for oi in order_items if oi[0] == order_id]


def plant_mysteries(customers, orders, order_items, sales):
    # 1. The vanished tip jar: April trivia night (third Tuesday), a Cortado after 9 PM, no tip,
    #    from someone who'd joined less than a month before.
    trivia = nth_weekday(2026, 4, 1, 3)
    thief = add_customer(customers, "Percival Lark", trivia - timedelta(days=19), "Old Mill")
    add_order(orders, order_items, thief, EVENING[trivia.weekday()],
              datetime.combine(trivia, datetime.min.time()).replace(hour=21, minute=47), 0.0,
              [("Cortado", 1), ("Lemon Scone", 1)])
    # A red herring: an old regular who also had a tipless Cortado that night
    herring = add_customer(customers, "Honor Blackwood", date(2024, 6, 11), "Hilltop")
    add_order(orders, order_items, herring, EVENING[trivia.weekday()],
              datetime.combine(trivia, datetime.min.time()).replace(hour=21, minute=12), 0.0,
              [("Cortado", 1)])
    # Nobody else that hour gets a tipless Cortado
    for o in orders:
        if o[3].date() == trivia and o[3].hour == 21 and o[1] not in (thief, herring) and o[4] == 0:
            if any(oi[1] == ITEM["Cortado"] for oi in items_of(order_items, o[0])):
                o[4] = 0.5

    # 2. The coffee-ringed mystery novel: bought on the same day as a Midnight Mocha
    culprit = add_customer(customers, "Imelda Strand-Hughes", date(2025, 8, 30), "Riverside")
    ringed = date(2026, 5, 9)
    add_order(orders, order_items, culprit, MORNING[ringed.weekday()],
              datetime.combine(ringed, datetime.min.time()).replace(hour=10, minute=5), 1.0,
              [("Midnight Mocha", 1), ("Butter Croissant", 1)])
    sales.append([len(sales) + 1, BOOK["The Lighthouse Ledger"], culprit, ringed])
    for s in sales:
        if s[1] == BOOK["The Lighthouse Ledger"] and s[2] and s[2] != culprit:
            for o in orders:
                if o[1] == s[2] and o[3].date() == s[3]:
                    for oi in items_of(order_items, o[0]):
                        if oi[1] == ITEM["Midnight Mocha"]:
                            oi[1] = ITEM["Cappuccino"]

    # 3. The secret regular: in every single Wednesday in May, an early Earl Grey
    regular = add_customer(customers, "Bartholomew Finch", date(2025, 12, 1), "Elm Park")
    wednesdays = [d for d in daterange(date(2026, 5, 1), date(2026, 5, 31)) if d.weekday() == 2]
    for i, d in enumerate(wednesdays):
        add_order(orders, order_items, regular, MORNING[2],
                  datetime.combine(d, datetime.min.time()).replace(hour=7, minute=4 + i * 3), 0.75,
                  [("Earl Grey", 1)])
    # Nobody else manages all of them: move one of their Wednesdays to Thursday
    seen = {}
    for o in orders:
        if o[1] and o[1] != regular and o[3].date() in wednesdays:
            seen.setdefault(o[1], {}).setdefault(o[3].date(), []).append(o)
    for customer, days in seen.items():
        if len(days) == len(wednesdays):
            for o in days[wednesdays[-1]]:
                o[3] = o[3] + timedelta(days=1)

    # 4. The poet: the March open mic (first Friday). Two people tipped $5, the night's biggest
    #    tips; only one of them bought a poetry book that day.
    mic = nth_weekday(2026, 3, 4, 1)
    poet = add_customer(customers, "Odessa Vale", date(2025, 4, 18), "Market Square")
    fan = add_customer(customers, "Rupert Gallowmere", date(2025, 2, 2), "Riverside")
    add_order(orders, order_items, poet, EVENING[mic.weekday()],
              datetime.combine(mic, datetime.min.time()).replace(hour=22, minute=31), 5.0,
              [("Chamomile", 1), ("Cinnamon Roll", 1)])
    add_order(orders, order_items, fan, EVENING[mic.weekday()],
              datetime.combine(mic, datetime.min.time()).replace(hour=22, minute=38), 5.0,
              [("Hot Chocolate", 2)])
    sales.append([len(sales) + 1, BOOK["Field Notes for Insomniacs"], poet, mic])
    sales.append([len(sales) + 1, BOOK["The Orchard Year"], fan, mic])

    # The streak (Saturday's puzzle): one customer comes in twelve days running in June
    streaker = add_customer(customers, "Lucinda Moss", date(2025, 10, 3), "Hilltop")
    for i in range(12):
        d = date(2026, 6, 12) + timedelta(days=i)
        add_order(orders, order_items, streaker, (MORNING if i % 2 else EVENING)[d.weekday()],
                  datetime.combine(d, datetime.min.time()).replace(hour=8 + i % 9, minute=15), 1.25,
                  [("Oat Milk Latte", 1)])


# ---------- The second batch: reviews, deliveries, lost and found, book club picks ----------

# How much people like each thing, out of five
QUALITY = {
    "Drip Coffee": 3.3, "Espresso": 3.9, "Cortado": 4.3, "Cappuccino": 4.0, "Cold Brew": 3.8,
    "Oat Milk Latte": 4.1, "Midnight Mocha": 4.6, "Earl Grey": 3.7, "Chamomile": 3.9,
    "Peppermint": 3.5, "Chai Latte": 4.2, "Matcha Latte": 3.6, "Chocolate Chip Cookie": 4.4,
    "Lemon Scone": 3.1, "Blueberry Muffin": 3.8, "Butter Croissant": 4.5, "Cinnamon Roll": 4.3,
    "Hot Chocolate": 4.2, "Sparkling Water": 3.0, "Grilled Cheese": 4.7,
}
BEAN_PRICE = {1: 18.40, 2: 18.40, 3: 19.10, 4: 19.10, 5: 20.25, 6: 20.75}  # per kg, by month
LOST = ["Black umbrella", "Reading glasses", "Blue mitten", "Phone charger", "Library card",
        "House keys", "Knit beanie", "Water bottle", "Sketchbook", "Earbuds case", "Bike light",
        "Crossword book", "Tote bag", "Thermos", "Striped scarf", "Wristwatch", "Toy dinosaur",
        "Fountain pen", "Sunglasses", "Chess knight", "Denim jacket", "Hair clip"]
SPOTS = ["Reading nook", "Window counter", "Back table", "Poetry shelf", "Patio", "Restroom"]
PICKS = {1: "Small Hours", 2: "Fog Over Foxglove Lane", 3: "Orbit of Small Things",
         4: "What the River Kept", 5: "The Midnight Menu", 6: "Twelve Lanterns"}


def make_extras(customers, orders, order_items, events):
    """The second batch's tables. Reads the original data but never changes it."""
    r = random.Random(20261203)
    items_by_order = {}
    for oi in order_items:
        items_by_order.setdefault(oi[0], []).append(oi[1])
    by_time = sorted(orders, key=lambda o: (o[3], o[0]))

    # ---------- Reviews: people review things they ordered, a few days later at most ----------
    reviews = []  # [customer_id, item_id, stars, reviewed_on, planted]
    seen = set()
    for o in by_time:
        if o[1] is None or r.random() > 0.14:
            continue
        item = r.choice(items_by_order[o[0]])
        if (o[1], item) in seen:
            continue
        seen.add((o[1], item))
        stars = max(1, min(5, round(r.gauss(QUALITY[MENU[item - 1][0]], 0.9))))
        on = min(END, o[3].date() + timedelta(days=r.choice([0, 0, 1, 1, 2, 3, 5, 8])))
        reviews.append([o[1], item, stars, on, False])

    # The yellow umbrella (a Sunday mystery): left after May's book club by someone who ordered
    # during the meeting and gave what they had one star the next day.
    club = next(e[3] for e in events if e[2] == "book club" and e[3].month == 5)
    after = club + timedelta(days=1)
    there = [o for o in by_time if o[1] and o[3].date() == club and o[3].hour in (19, 20)]
    reviews[:] = [rv for rv in reviews if not (rv[3] == after and rv[0] in {o[1] for o in there})]
    owner, other = r.sample(there, 2)
    reviews.append([owner[1], items_by_order[owner[0]][0], 1, after, True])
    reviews.append([other[1], items_by_order[other[0]][0], 4, after, True])  # at the meeting, but happy
    grump_herring = next(o for o in by_time if o[1] and o[3].date() == club and o[3].hour < 15
                         and o[1] not in {t[1] for t in there})
    reviews.append([grump_herring[1], items_by_order[grump_herring[0]][0], 1, after, True])  # not there

    # The planted reviews (a Sunday mystery): five stars for three things they never ordered
    order_count, ordered_items = {}, {}
    for o in orders:
        if o[1]:
            order_count[o[1]] = order_count.get(o[1], 0) + 1
            ordered_items.setdefault(o[1], set()).update(items_by_order[o[0]])
    special = {owner[1], other[1], grump_herring[1]} | {o[1] for o in there}
    plant = r.choice(sorted(c for c, n in order_count.items() if 5 <= n <= 20 and c not in special))
    never = sorted(ITEM[name] for name, cat, *_ in MENU if cat != "seasonal" and ITEM[name] not in ordered_items[plant])
    for item, day in zip(r.sample(never, 3), (18, 20, 23)):
        reviews.append([plant, item, 5, date(2026, 5, day), True])
    special.add(plant)
    # Its red herring: a real fan who gave three five-star reviews that same week, of things
    # they had ordered
    early = {}
    for o in by_time:
        if o[1] and o[1] not in special and o[3].date() < date(2026, 5, 18):
            early.setdefault(o[1], set()).update(items_by_order[o[0]])
    fan = r.choice(sorted(c for c, items in early.items() if len(items) >= 3))
    for item, day in zip(r.sample(sorted(early[fan]), 3), (19, 21, 22)):
        reviews.append([fan, item, 5, date(2026, 5, day), True])
    special.add(fan)

    # Tough crowd (a Thursday puzzle): two people with 3+ reviews who never give more than two
    # stars. Anyone else who'd accidentally qualify gets one kinder review.
    def reviews_by(c):
        return [rv for rv in reviews if rv[0] == c]
    counts = {}
    for rv in reviews:
        counts[rv[0]] = counts.get(rv[0], 0) + 1
    grumps = r.sample(sorted(c for c, n in counts.items() if n >= 3 and c not in special), 2)
    for c in grumps:
        for rv in reviews_by(c):
            rv[2] = r.choice([1, 2])
    for c, n in counts.items():
        mine = reviews_by(c)
        if c not in grumps and n >= 3 and max(rv[2] for rv in mine) <= 2:
            next(rv for rv in mine if not rv[4])[2] = 3

    reviews.sort(key=lambda rv: (rv[3], rv[0], rv[1]))
    reviews = [[i + 1, rv[0], rv[1], rv[2], rv[3]] for i, rv in enumerate(reviews)]

    # ---------- Deliveries ----------
    # Coffee beans every Monday (the price per kg drifts a little), tea every other Wednesday,
    # pastry dough Tuesdays and Fridays, milk Mondays and Thursdays, oat milk from March and
    # syrups on the first Tuesday of the month (except April, when Moonlight forgot).
    deliveries = []
    for d in daterange(START, END):
        wd = d.weekday()
        if wd == 0:
            kg = float(r.choice([10, 12, 12, 14, 16]))
            deliveries.append(["Copperline Roasters", "coffee beans", d, kg,
                               round(kg * (BEAN_PRICE[d.month] + r.choice([-0.45, 0, 0, 0.30])), 2)])
        if wd == 2 and (d - START).days // 7 % 2 == 0:
            kg = r.choice([2.0, 2.5, 3.0, 3.5])
            deliveries.append(["Tidewater Tea Co.", "loose-leaf tea", d, kg, round(kg * 42.00, 2)])
        if wd in (1, 4):
            kg = float(r.choice([6, 7, 8, 9]))
            deliveries.append(["Hearth & Grain Bakery", "pastry dough", d, kg, round(kg * 7.80, 2)])
        if wd in (0, 3):
            kg = float(r.choice([30, 34, 38, 40]))
            deliveries.append(["Dairy Lane", "whole milk", d, kg, round(kg * 1.15, 2)])
        if wd == 3 and d >= date(2026, 3, 5):
            kg = float(r.choice([12, 15, 18]))
            deliveries.append(["Northfield Oat Co.", "oat milk", d, kg, round(kg * 2.40, 2)])
        if d == nth_weekday(d.year, d.month, 1, 1) and d.month != 4:
            kg = float(r.choice([4, 5, 6]))
            deliveries.append(["Moonlight Syrups", "syrups", d, kg, round(kg * 11.00, 2)])
    deliveries = [[i + 1, *row] for i, row in enumerate(deliveries)]

    # ---------- Lost and found: one thing a day at most, so unclaimed things sort cleanly ----------
    days = [d for d in daterange(START, END) if d != club]
    lost = []
    for item, d in zip(LOST, sorted(r.sample(days, len(LOST)))):
        if r.random() < 0.6:
            claimer = r.choice([c for c in customers if c[2] <= d])[0]
            lost.append([item, d, r.choice(SPOTS), claimer, min(END, d + timedelta(days=r.randint(0, 9)))])
        else:
            lost.append([item, d, r.choice(SPOTS), None, None])
    lost.append(["Yellow umbrella", club, "Reading nook", None, None])
    lost.sort(key=lambda row: row[1])
    lost = [[i + 1, *row] for i, row in enumerate(lost)]

    # ---------- Book club picks ----------
    picks = [[e[0], BOOK[PICKS[e[3].month]]] for e in events if e[2] == "book club"]

    return {"reviews": reviews, "deliveries": deliveries, "lost_and_found": lost, "book_club_picks": picks}


EXTRA_SCHEMA = """
CREATE TABLE reviews (review_id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers, item_id INTEGER NOT NULL REFERENCES menu, stars INTEGER NOT NULL, reviewed_on TEXT NOT NULL);
CREATE TABLE deliveries (delivery_id INTEGER PRIMARY KEY, supplier TEXT NOT NULL, product TEXT NOT NULL, delivered_on TEXT NOT NULL, kg REAL NOT NULL, cost REAL NOT NULL);
CREATE TABLE lost_and_found (found_id INTEGER PRIMARY KEY, item TEXT NOT NULL, found_on TEXT NOT NULL, spot TEXT NOT NULL, claimed_by INTEGER REFERENCES customers, claimed_on TEXT);
CREATE TABLE book_club_picks (event_id INTEGER PRIMARY KEY REFERENCES events, book_id INTEGER NOT NULL REFERENCES books);
""".strip()


def sql_value(v):
    if v is None:
        return "NULL"
    if isinstance(v, datetime):
        return f"'{v:%Y-%m-%d %H:%M}'"
    if isinstance(v, date):
        return f"'{v.isoformat()}'"
    if isinstance(v, float):
        return f"{v:.2f}"
    if isinstance(v, int):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def insert(table, rows):
    out = []
    for i in range(0, len(rows), 200):
        chunk = rows[i:i + 200]
        out.append(f"INSERT INTO {table} VALUES " + ",".join("(" + ",".join(sql_value(v) for v in r) + ")" for r in chunk) + ";")
    return "\n".join(out)


def write_sql(customers, orders, order_items, sales, events, extras):
    orders.sort(key=lambda o: o[3])
    renumber = {}
    for i, o in enumerate(orders):
        renumber[o[0]] = i + 1
        o[0] = i + 1
    for oi in order_items:
        oi[0] = renumber[oi[0]]
    order_items.sort()
    sales.sort(key=lambda s: (s[3], s[0]))
    for i, s in enumerate(sales):
        s[0] = i + 1

    schema = """
CREATE TABLE menu (item_id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price REAL NOT NULL, caffeinated INTEGER NOT NULL);
CREATE TABLE baristas (barista_id INTEGER PRIMARY KEY, name TEXT NOT NULL, hired_on TEXT NOT NULL);
CREATE TABLE customers (customer_id INTEGER PRIMARY KEY, name TEXT NOT NULL, joined_on TEXT NOT NULL, neighborhood TEXT NOT NULL);
CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INTEGER REFERENCES customers, barista_id INTEGER NOT NULL REFERENCES baristas, ordered_at TEXT NOT NULL, tip REAL NOT NULL);
CREATE TABLE order_items (order_id INTEGER NOT NULL REFERENCES orders, item_id INTEGER NOT NULL REFERENCES menu, quantity INTEGER NOT NULL, PRIMARY KEY (order_id, item_id));
CREATE TABLE books (book_id INTEGER PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL, genre TEXT NOT NULL, pages INTEGER NOT NULL, price REAL NOT NULL);
CREATE TABLE book_sales (sale_id INTEGER PRIMARY KEY, book_id INTEGER NOT NULL REFERENCES books, customer_id INTEGER REFERENCES customers, sold_on TEXT NOT NULL);
CREATE TABLE events (event_id INTEGER PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, held_on TEXT NOT NULL, starts_at TEXT NOT NULL, attendees INTEGER NOT NULL);
""".strip()
    parts = [schema,
             insert("menu", [[i + 1, *m] for i, m in enumerate(MENU)]),
             insert("baristas", [[i + 1, *b] for i, b in enumerate(BARISTAS)]),
             insert("customers", customers),
             insert("orders", orders),
             insert("order_items", order_items),
             insert("books", [[i + 1, *b] for i, b in enumerate(BOOKS)]),
             insert("book_sales", sales),
             insert("events", events)]
    # The second batch goes after everything above, so the original SQL is unchanged
    parts += [EXTRA_SCHEMA] + [insert(name, rows) for name, rows in extras.items()]
    sql = "\n".join(parts)
    with open(OUT, "w") as f:
        f.write("// The Night Owl café and bookshop for Query of the Day, made by tools/query/make_data.py.\n")
        f.write("// Don't edit by hand: puzzle answers are worked out from this data.\n")
        f.write("window.QOTD_SQL = " + json.dumps(sql) + ";\n")
    print(f"{len(customers)} customers, {len(orders)} orders, {len(order_items)} order items, "
          f"{len(sales)} book sales, {len(events)} events; {os.path.getsize(OUT) // 1024} KB")


if __name__ == "__main__":
    main()

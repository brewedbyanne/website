// Query of the Day puzzles, four for each day of the week (Monday is easy, Saturday is mean,
// Sunday is a mystery). Answers aren't stored: the page runs each `solution` against the same
// data and compares results. Check changes with: python3 tools/query/check.py
// In prompts, `backticks` become code.
window.QOTD_PUZZLES = [
    {
        "id": "pricey-pours", "day": "mon", "title": "Pricey pours",
        "prompt": "How many things on the `menu` cost more than $5? Return a single number.",
        "hint": "`COUNT(*)` plus a `WHERE` on `price`.",
        "solution": "SELECT COUNT(*) FROM menu WHERE price > 5;"
    },
    {
        "id": "pastry-case", "day": "mon", "title": "The pastry case",
        "prompt": "List every pastry's `name` and `price`, cheapest first.",
        "hint": "Pastries have `category = 'pastry'`. Sort with `ORDER BY`.",
        "solution": "SELECT name, price FROM menu WHERE category = 'pastry' ORDER BY price;",
        "ordered": true
    },
    {
        "id": "new-in-march", "day": "mon", "title": "New in March",
        "prompt": "Which customers joined in March 2026? Return their names, in any order.",
        "hint": "Dates are text like `2026-03-14`, so `LIKE '2026-03-%'` or `BETWEEN` both work.",
        "solution": "SELECT name FROM customers WHERE joined_on BETWEEN '2026-03-01' AND '2026-03-31';"
    },
    {
        "id": "doorstopper", "day": "mon", "title": "Doorstopper",
        "prompt": "What's the title of the longest book in the shop?",
        "hint": "Sort `books` by `pages` and keep one with `LIMIT 1`.",
        "solution": "SELECT title FROM books ORDER BY pages DESC LIMIT 1;"
    },

    {
        "id": "whos-pouring", "day": "tue", "title": "Who's pouring?",
        "prompt": "How many orders has each barista taken? Return `barista_id` and the number of orders.",
        "hint": "`GROUP BY barista_id` on the `orders` table.",
        "solution": "SELECT barista_id, COUNT(*) FROM orders GROUP BY barista_id;"
    },
    {
        "id": "tip-jar", "day": "tue", "title": "The tip jar",
        "prompt": "What's the average tip per order, rounded to two decimal places?",
        "hint": "`ROUND(AVG(...), 2)`.",
        "solution": "SELECT ROUND(AVG(tip), 2) FROM orders;"
    },
    {
        "id": "shelf-talk", "day": "tue", "title": "Shelf talk",
        "prompt": "How many books does the shop carry in each genre? Return the genre and a count.",
        "hint": "`GROUP BY genre` on `books`.",
        "solution": "SELECT genre, COUNT(*) FROM books GROUP BY genre;"
    },
    {
        "id": "neighborhood-watch", "day": "tue", "title": "Neighborhood watch",
        "prompt": "Which neighborhood are the most customers from? Return the neighborhood and how many customers live there.",
        "hint": "Group, count, sort by the count and keep the top row.",
        "solution": "SELECT neighborhood, COUNT(*) AS n FROM customers GROUP BY neighborhood ORDER BY n DESC LIMIT 1;"
    },

    {
        "id": "barista-leaderboard", "day": "wed", "title": "Barista leaderboard",
        "prompt": "List each barista's name and how many orders they've taken, busiest first.",
        "hint": "Join `orders` to `baristas` on `barista_id`, then group by the barista.",
        "solution": "SELECT b.name, COUNT(*) AS n FROM orders o JOIN baristas b ON b.barista_id = o.barista_id GROUP BY b.barista_id ORDER BY n DESC;",
        "ordered": true
    },
    {
        "id": "just-the-books", "day": "wed", "title": "Just here for the books",
        "prompt": "Some customers have bought books but never ordered a thing at the café. Who are they?",
        "hint": "Customers in `book_sales` whose `customer_id` never shows up in `orders`. Watch out: walk-in orders have a `NULL` customer_id, and `NOT IN` with a NULL in the list matches nothing.",
        "solution": "SELECT DISTINCT c.name FROM customers c JOIN book_sales s ON s.customer_id = c.customer_id WHERE c.customer_id NOT IN (SELECT customer_id FROM orders WHERE customer_id IS NOT NULL);"
    },
    {
        "id": "crowd-favorite", "day": "wed", "title": "Crowd favorite",
        "prompt": "Which menu item has sold the most, counting quantity? Return its name.",
        "hint": "`SUM(quantity)` from `order_items`, grouped by item, joined to `menu` for the name.",
        "solution": "SELECT m.name FROM order_items oi JOIN menu m ON m.item_id = oi.item_id GROUP BY m.item_id ORDER BY SUM(oi.quantity) DESC LIMIT 1;"
    },
    {
        "id": "tea-for-many", "day": "wed", "title": "Tea for many",
        "prompt": "How many tea drinks were sold in April 2026, counting quantity? Return a single number.",
        "hint": "You need three tables: `orders` for the date, `order_items` for the quantity and `menu` for the category.",
        "solution": "SELECT SUM(oi.quantity) FROM orders o JOIN order_items oi ON oi.order_id = o.order_id JOIN menu m ON m.item_id = oi.item_id WHERE m.category = 'tea' AND o.ordered_at LIKE '2026-04-%';"
    },

    {
        "id": "the-regulars", "day": "thu", "title": "The regulars",
        "prompt": "Who has ordered at the café at least 50 times? Return their names and how many orders they've placed.",
        "hint": "`GROUP BY` the customer, then filter the groups with `HAVING`.",
        "solution": "SELECT c.name, COUNT(*) FROM orders o JOIN customers c ON c.customer_id = o.customer_id GROUP BY c.customer_id HAVING COUNT(*) >= 50;"
    },
    {
        "id": "author-author", "day": "thu", "title": "Author, author",
        "prompt": "Which authors have sold at least 15 copies across all their books? Return the author and the number of copies sold.",
        "hint": "Each row of `book_sales` is one copy. Join to `books` for the author, group, then `HAVING`.",
        "solution": "SELECT b.author, COUNT(*) FROM book_sales s JOIN books b ON b.book_id = s.book_id GROUP BY b.author HAVING COUNT(*) >= 15;"
    },
    {
        "id": "nobodys-ordered-that", "day": "thu", "title": "Nobody's ordered that",
        "prompt": "Which menu items has nobody ever ordered? Return their names.",
        "hint": "A `LEFT JOIN` to `order_items` where the match is `NULL`, or `NOT EXISTS`.",
        "solution": "SELECT m.name FROM menu m LEFT JOIN order_items oi ON oi.item_id = m.item_id WHERE oi.item_id IS NULL;"
    },
    {
        "id": "night-owls", "day": "thu", "title": "Night owls",
        "prompt": "Which hour of the day gets the most orders? Return the hour as a number from 0 to 23 and the number of orders.",
        "hint": "`strftime('%H', ordered_at)` pulls out the hour. `CAST(... AS INTEGER)` turns it into a number.",
        "solution": "SELECT CAST(strftime('%H', ordered_at) AS INTEGER) AS hour, COUNT(*) AS n FROM orders GROUP BY hour ORDER BY n DESC LIMIT 1;"
    },

    {
        "id": "month-by-month", "day": "fri", "title": "Month by month",
        "prompt": "How much did the café take in each month? Count price × quantity (tips don't count). Return the month as `YYYY-MM` and the total rounded to two decimals, oldest first.",
        "hint": "`strftime('%Y-%m', ordered_at)` gives the month. Multiply `menu.price` by `order_items.quantity` before you `SUM`.",
        "solution": "SELECT strftime('%Y-%m', o.ordered_at) AS month, ROUND(SUM(m.price * oi.quantity), 2) FROM orders o JOIN order_items oi ON oi.order_id = o.order_id JOIN menu m ON m.item_id = oi.item_id GROUP BY month ORDER BY month;",
        "ordered": true
    },
    {
        "id": "slow-starters", "day": "fri", "title": "Slow starters",
        "prompt": "Of the customers who joined in 2026, which ones waited more than 30 days after joining to place their first order? Return their names.",
        "hint": "Find each customer's first order with `MIN(ordered_at)`, then compare dates with `julianday()`.",
        "solution": "SELECT c.name FROM customers c JOIN orders o ON o.customer_id = c.customer_id WHERE c.joined_on >= '2026-01-01' GROUP BY c.customer_id HAVING julianday(MIN(date(o.ordered_at))) - julianday(c.joined_on) > 30;"
    },
    {
        "id": "big-spender", "day": "fri", "title": "Big spender",
        "prompt": "Who has spent the most at the café, not counting tips? Return their name and the total, rounded to two decimals.",
        "hint": "Price × quantity, summed per customer, biggest first.",
        "solution": "SELECT c.name, ROUND(SUM(m.price * oi.quantity), 2) AS total FROM orders o JOIN customers c ON c.customer_id = o.customer_id JOIN order_items oi ON oi.order_id = o.order_id JOIN menu m ON m.item_id = oi.item_id GROUP BY c.customer_id ORDER BY total DESC LIMIT 1;"
    },
    {
        "id": "best-day", "day": "fri", "title": "Best day of the week",
        "prompt": "Which day of the week has the biggest average order (price × quantity, no tips)? Return the day as a number, with Sunday as 0 the way `strftime('%w', ...)` does it, and the average order rounded to two decimals.",
        "hint": "Two steps: total each order first (a subquery or `WITH`), then average those totals by weekday.",
        "solution": "WITH t AS (SELECT o.order_id, o.ordered_at, SUM(m.price * oi.quantity) AS total FROM orders o JOIN order_items oi ON oi.order_id = o.order_id JOIN menu m ON m.item_id = oi.item_id GROUP BY o.order_id) SELECT CAST(strftime('%w', ordered_at) AS INTEGER) AS weekday, ROUND(AVG(total), 2) AS average FROM t GROUP BY weekday ORDER BY AVG(total) DESC LIMIT 1;"
    },

    {
        "id": "busiest-day", "day": "sat", "title": "Everybody's busiest day",
        "prompt": "For each barista, find the date they took the most orders (if there's a tie, the earliest one). Return the barista's name and the date as `YYYY-MM-DD`.",
        "hint": "Count orders per barista per `date(ordered_at)`, then rank within each barista using `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...)`.",
        "solution": "WITH d AS (SELECT barista_id, date(ordered_at) AS day, COUNT(*) AS n FROM orders GROUP BY barista_id, day), r AS (SELECT *, ROW_NUMBER() OVER (PARTITION BY barista_id ORDER BY n DESC, day) AS rn FROM d) SELECT b.name, r.day FROM r JOIN baristas b ON b.barista_id = r.barista_id WHERE rn = 1;"
    },
    {
        "id": "on-a-roll", "day": "sat", "title": "On a roll",
        "prompt": "Who came in the most days in a row, and how long was the streak? Return their name and the number of days.",
        "hint": "The classic trick: for each customer's distinct visit dates, `julianday(day) - ROW_NUMBER()` stays the same for days in an unbroken run. Group by that.",
        "solution": "WITH v AS (SELECT DISTINCT customer_id, date(ordered_at) AS d FROM orders WHERE customer_id IS NOT NULL), g AS (SELECT customer_id, julianday(d) - ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY d) AS grp FROM v) SELECT c.name, COUNT(*) AS streak FROM g JOIN customers c ON c.customer_id = g.customer_id GROUP BY g.customer_id, grp ORDER BY streak DESC LIMIT 1;"
    },
    {
        "id": "running-tab", "day": "sat", "title": "Running tab",
        "prompt": "For each month, show the bookshop's revenue and a running total so far. Return the month as `YYYY-MM`, that month's revenue and the running total (both rounded to two decimals), oldest first.",
        "hint": "Total by month first, then `SUM(...) OVER (ORDER BY month)` for the running total.",
        "solution": "WITH m AS (SELECT strftime('%Y-%m', s.sold_on) AS month, SUM(b.price) AS revenue FROM book_sales s JOIN books b ON b.book_id = s.book_id GROUP BY month) SELECT month, ROUND(revenue, 2), ROUND(SUM(revenue) OVER (ORDER BY month), 2) FROM m ORDER BY month;",
        "ordered": true
    },
    {
        "id": "completionists", "day": "sat", "title": "Completionists",
        "prompt": "Which customers have tried every coffee and every tea on the menu at least once? Return their names.",
        "hint": "Count each customer's distinct coffees and teas, and keep the ones whose count matches how many coffees and teas the menu has.",
        "solution": "SELECT c.name FROM orders o JOIN customers c ON c.customer_id = o.customer_id JOIN order_items oi ON oi.order_id = o.order_id JOIN menu m ON m.item_id = oi.item_id WHERE m.category IN ('coffee', 'tea') GROUP BY c.customer_id HAVING COUNT(DISTINCT m.item_id) = (SELECT COUNT(*) FROM menu WHERE category IN ('coffee', 'tea'));"
    },

    {
        "id": "vanished-tip-jar", "day": "sun", "title": "The vanished tip jar",
        "prompt": "On April's trivia night, the tip jar vanished sometime between 9 and 10 PM. The barista remembers the suspect ordered a Cortado, didn't tip and was new around here: they'd joined less than a month before. Who took the tip jar?",
        "hint": "Find the night in `events`. Then you need orders from that night's 9 o'clock hour, their items, and the customer's `joined_on`.",
        "solution": "SELECT c.name FROM events e JOIN orders o ON date(o.ordered_at) = e.held_on JOIN order_items oi ON oi.order_id = o.order_id JOIN menu m ON m.item_id = oi.item_id JOIN customers c ON c.customer_id = o.customer_id WHERE e.kind = 'trivia' AND e.held_on LIKE '2026-04-%' AND strftime('%H', o.ordered_at) = '21' AND o.tip = 0 AND m.name = 'Cortado' AND julianday(e.held_on) - julianday(c.joined_on) < 30;"
    },
    {
        "id": "coffee-ringed-novel", "day": "sun", "title": "The coffee-ringed novel",
        "prompt": "A copy of The Lighthouse Ledger came back covered in coffee rings, and it smells like a Midnight Mocha. Whoever bought it ordered a Midnight Mocha on the same day they bought the book. Who was it?",
        "hint": "Join `book_sales` to `orders` on the customer and the day (`date(ordered_at)` against `sold_on`), then check what was in those orders.",
        "solution": "SELECT DISTINCT c.name FROM book_sales s JOIN books b ON b.book_id = s.book_id JOIN customers c ON c.customer_id = s.customer_id JOIN orders o ON o.customer_id = s.customer_id AND date(o.ordered_at) = s.sold_on JOIN order_items oi ON oi.order_id = o.order_id JOIN menu m ON m.item_id = oi.item_id WHERE b.title = 'The Lighthouse Ledger' AND m.name = 'Midnight Mocha';"
    },
    {
        "id": "every-wednesday", "day": "sun", "title": "Every Wednesday",
        "prompt": "Someone came in on every single Wednesday in May 2026. Who is it?",
        "hint": "`strftime('%w', ordered_at) = '3'` is a Wednesday. Count each customer's distinct Wednesdays in May and compare with how many May had.",
        "solution": "SELECT c.name FROM orders o JOIN customers c ON c.customer_id = o.customer_id WHERE o.ordered_at LIKE '2026-05-%' AND strftime('%w', o.ordered_at) = '3' GROUP BY c.customer_id HAVING COUNT(DISTINCT date(o.ordered_at)) = 4;"
    },
    {
        "id": "open-mic-poet", "day": "sun", "title": "The open mic poet",
        "prompt": "The winner of March's open mic celebrated with the biggest tip of the night and bought a poetry book that same day. Who won?",
        "hint": "Find the night in `events`, the biggest tip that day, everyone who gave it, and which of them shows up in `book_sales` for a Poetry book that day.",
        "solution": "WITH night AS (SELECT held_on FROM events WHERE kind = 'open mic' AND held_on LIKE '2026-03-%'), top AS (SELECT o.customer_id FROM orders o JOIN night ON date(o.ordered_at) = night.held_on WHERE o.tip = (SELECT MAX(o2.tip) FROM orders o2 JOIN night n2 ON date(o2.ordered_at) = n2.held_on)) SELECT DISTINCT c.name FROM top t JOIN book_sales s ON s.customer_id = t.customer_id JOIN night ON s.sold_on = night.held_on JOIN books b ON b.book_id = s.book_id JOIN customers c ON c.customer_id = t.customer_id WHERE b.genre = 'Poetry';"
    }
];

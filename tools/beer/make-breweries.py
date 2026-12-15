#!/usr/bin/env python3
"""Makes resources/js/beer-breweries.js, the list of New Jersey breweries behind /beer.

The list comes from Open Brewery DB (MIT license, see source/LICENSE), downloaded once into
source/new-jersey.csv. To refresh it:

    cd ~/dev/website/tools/beer/source
    curl -sSLO https://raw.githubusercontent.com/openbrewerydb/openbrewerydb/master/data/united-states/new-jersey.csv
    cd .. && python3 -I make-breweries.py

Breweries still in planning are left out (except the few below that have since opened), and so
is the big Anheuser-Busch plant. About half the rows have no map position, so a brewery without
one gets its town's (TOWNS below, roughly the middle of town: close enough for a hand-drawn map).
EXTRAS adds breweries the list doesn't have yet. Ids stay the same between refreshes, so the
stamps saved on the server keep pointing at the right brewery.

Region is which part of the state a town counts as. Central Jersey exists.
"""
import csv
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = HERE / "source" / "new-jersey.csv"
OUT = HERE.parent.parent / "resources" / "js" / "beer-breweries.js"

KEEP_TYPES = {"micro", "nano", "brewpub", "regional", "contract"}
# Still marked "planning" in the list, but open
OPENED = {"Source Brewing", "Montclair Brewery", "Axe And Arrow Brewery", "Hackensack Brewing Company"}

# town: (latitude, longitude, region)
TOWNS = {
    "Aberdeen": (40.417, -74.222, "C"),
    "Asbury Park": (40.220, -74.012, "C"),
    "Atco": (39.770, -74.888, "S"),
    "Atlantic City": (39.364, -74.423, "S"),
    "Atlantic Highlands": (40.413, -74.035, "C"),
    "Beach Haven": (39.560, -74.243, "S"),
    "Belford": (40.426, -74.087, "C"),
    "Belmar": (40.178, -74.022, "C"),
    "Berkeley Heights": (40.676, -74.438, "N"),
    "Berlin": (39.791, -74.929, "S"),
    "Blairstown": (40.983, -74.958, "N"),
    "Bordentown": (40.146, -74.712, "S"),
    "Bradley Beach": (40.202, -74.012, "C"),
    "Burlington": (40.071, -74.865, "S"),
    "Butler": (41.004, -74.342, "N"),
    "Cape May": (38.935, -74.906, "S"),
    "Cape May Court House": (39.083, -74.824, "S"),
    "Carlstadt": (40.838, -74.091, "N"),
    "Chatham": (40.741, -74.384, "N"),
    "Cherry Hill": (39.935, -75.031, "S"),
    "Clarksboro": (39.800, -75.220, "S"),
    "Clayton": (39.660, -75.092, "S"),
    "Collingswood": (39.918, -75.071, "S"),
    "Colts Neck": (40.288, -74.174, "C"),
    "Cream Ridge": (40.133, -74.511, "C"),
    "Eatontown": (40.300, -74.046, "C"),
    "Edison": (40.519, -74.412, "C"),
    "Egg Harbor Township": (39.391, -74.605, "S"),
    "Ewing": (40.270, -74.800, "C"),
    "Fairfield": (40.884, -74.306, "N"),
    "Flemington": (40.512, -74.859, "C"),
    "Forked River": (39.840, -74.190, "C"),
    "Freehold": (40.260, -74.274, "C"),
    "Galloway": (39.488, -74.474, "S"),
    "Glassboro": (39.703, -75.112, "S"),
    "Hackensack": (40.886, -74.043, "N"),
    "Hackettstown": (40.854, -74.829, "N"),
    "Haddon Heights": (39.877, -75.065, "S"),
    "Hammonton": (39.637, -74.802, "S"),
    "Hillsborough": (40.497, -74.630, "C"),
    "Hoboken": (40.744, -74.032, "N"),
    "Hopewell": (40.389, -74.762, "C"),
    "Jersey City": (40.718, -74.044, "N"),
    "Keansburg": (40.442, -74.130, "C"),
    "Kenilworth": (40.676, -74.291, "N"),
    "Lafayette": (41.098, -74.688, "N"),
    "Lakewood": (40.098, -74.218, "C"),
    "Little Egg Harbor Twp": (39.597, -74.339, "S"),
    "Little Ferry": (40.851, -74.043, "N"),
    "Long Branch": (40.304, -73.992, "C"),
    "Long Valley": (40.786, -74.780, "N"),
    "Madison": (40.760, -74.417, "N"),
    "Manahawkin": (39.695, -74.259, "S"),
    "Manasquan": (40.126, -74.049, "C"),
    "Maple Shade": (39.952, -74.992, "S"),
    "Marlton": (39.891, -74.922, "S"),
    "Medford": (39.900, -74.823, "S"),
    "Merchantville": (39.947, -75.047, "S"),
    "Middlesex": (40.573, -74.492, "C"),
    "Milford": (40.568, -75.095, "C"),
    "Millville": (39.402, -75.039, "S"),
    "Montclair": (40.826, -74.209, "N"),
    "Morristown": (40.797, -74.481, "N"),
    "Mount Holly": (39.993, -74.787, "S"),
    "Neptune City": (40.200, -74.028, "C"),
    "New Brunswick": (40.486, -74.452, "C"),
    "Newark": (40.736, -74.172, "N"),
    "Newton": (41.058, -74.753, "N"),
    "North Bergen": (40.804, -74.012, "N"),
    "Oaklyn": (39.901, -75.085, "S"),
    "Ocean": (40.252, -74.028, "C"),
    "Ocean City": (39.278, -74.575, "S"),
    "Ocean View": (39.191, -74.734, "S"),
    "Pennington": (40.328, -74.791, "C"),
    "Pennsauken": (39.956, -75.058, "S"),
    "Pitman": (39.733, -75.132, "S"),
    "Point Pleasant Beach": (40.091, -74.048, "C"),
    "Point Pleasant Boro": (40.083, -74.068, "C"),
    "Pompton Lakes": (41.005, -74.291, "N"),
    "Port Monmouth": (40.430, -74.099, "C"),
    "Princeton": (40.357, -74.667, "C"),
    "Rahway": (40.608, -74.278, "N"),
    "Red Bank": (40.347, -74.064, "C"),
    "Ridgefield Park": (40.857, -74.021, "N"),
    "Rio Grande": (39.015, -74.879, "S"),
    "Roselle Park": (40.665, -74.264, "N"),
    "Seaside Heights": (39.944, -74.073, "C"),
    "Shamong": (39.776, -74.720, "S"),
    "Somerdale": (39.844, -75.023, "S"),
    "Somers Point": (39.318, -74.595, "S"),
    "Somerset": (40.498, -74.488, "C"),
    "South Orange": (40.749, -74.261, "N"),
    "Sparta": (41.033, -74.638, "N"),
    "Tinton Falls": (40.304, -74.100, "C"),
    "Toms River": (39.954, -74.198, "C"),
    "Vineland": (39.486, -75.026, "S"),
    "Voorhees": (39.852, -74.961, "S"),
    "West Orange": (40.799, -74.239, "N"),
    "Whitehouse Station": (40.616, -74.771, "C"),
    "Wildwood": (38.992, -74.815, "S"),
    "Williamstown": (39.686, -74.995, "S"),
    "Woodbridge": (40.558, -74.285, "C"),
    "Woodbury": (39.838, -75.153, "S"),
}

# Open breweries the list is missing: (id, name, town, website)
EXTRAS = [
    ("nj-alternate-ending", "Alternate Ending Beer Co.", "Aberdeen", ""),
    ("nj-skinny-flowers", "Skinny Flowers Brewing", "Eatontown", ""),
    ("nj-ross", "Ross Brewing Company", "Port Monmouth", ""),
    ("nj-tinton-falls", "Tinton Falls Brewing Co.", "Tinton Falls", ""),
    ("nj-brewers-apprentice", "The Brewer's Apprentice", "Freehold", ""),
    ("nj-jersey-cyclone", "Jersey Cyclone Brewing", "Somerset", ""),
    ("nj-ghost-hawk", "Ghost Hawk Brewing", "Clayton", ""),
]

# The state's rough box: anything outside it is a bad position in the list
BOX = (38.9, 41.4, -75.6, -73.88)


# Names the list spells differently from the breweries themselves
RENAME = {"Screamin Hill Brewery": "Screamin' Hill Brewery"}


# "Raritan Bay Brewing, LLC" -> "Raritan Bay Brewing"
def tidy(name):
    name = RENAME.get(name.strip(), name.strip())
    return re.sub(r",?\s+(LLC|Inc\.?)$", "", name)


def place(town, lat, lon):
    if town not in TOWNS:
        raise SystemExit(f"No position for {town}: add it to TOWNS")
    t_lat, t_lon, region = TOWNS[town]
    try:
        lat, lon = float(lat), float(lon)
        if not (BOX[0] < lat < BOX[1] and BOX[2] < lon < BOX[3]):
            raise ValueError
    except ValueError:
        lat, lon = t_lat, t_lon
    return round(lat, 4), round(lon, 4), region


def main():
    breweries = []
    with SOURCE.open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["brewery_type"] not in KEEP_TYPES and row["name"] not in OPENED:
                continue
            town = row["city"].strip()
            lat, lon, region = place(town, row["latitude"], row["longitude"])
            breweries.append({
                "id": row["id"],
                "name": tidy(row["name"]),
                "town": town,
                "region": region,
                "lat": lat,
                "lon": lon,
                "url": row["website_url"].strip(),
            })
    for brewery_id, name, town, url in EXTRAS:
        lat, lon, region = place(town, "", "")
        breweries.append({"id": brewery_id, "name": name, "town": town, "region": region, "lat": lat, "lon": lon, "url": url})

    breweries.sort(key=lambda b: (b["name"].lower().removeprefix("the "), b["town"]))
    ids = [b["id"] for b in breweries]
    assert len(ids) == len(set(ids)), "duplicate ids"

    lines = ",\n".join("    " + json.dumps(b, ensure_ascii=False) for b in breweries)
    OUT.write_text(
        "/*\n"
        " * New Jersey breweries for /beer: the map, the decks and the recommendation form.\n"
        " * Made by tools/beer/make-breweries.py from Open Brewery DB (openbrewerydb.org, MIT license),\n"
        " * plus a few it's missing. Don't edit by hand: rerun the script. Which ones Anne has been to\n"
        " * lives on the server (api/beer.php), keyed by these ids.\n"
        " */\n"
        f"window.NJ_BREWERIES = [\n{lines},\n];\n",
        encoding="utf-8",
    )
    print(f"{len(breweries)} breweries -> {OUT.relative_to(HERE.parent.parent)}")


if __name__ == "__main__":
    main()

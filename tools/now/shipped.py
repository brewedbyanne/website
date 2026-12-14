"""
Writes the "Recently shipped" list on annelwhitman.com/now: the site's latest commits
(short hash, date and subject line), the same ones anyone can see on GitHub.

The deploy runs it (see .cpanel.yml), so each publish updates the list on its own:
    /opt/alt/python311/bin/python3.11 ~/repositories/website/tools/now/shipped.py ~/public_html/resources/data/shipped.json

To preview locally (resources/data/ is git-ignored, so this never gets committed):
    python3 tools/now/shipped.py resources/data/shipped.json

Standard library only, so it runs on the server's Python 3.11.
"""
import json
import os
import shutil
import subprocess
import sys
from datetime import datetime, timezone

HOW_MANY = 5
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SEP = "\x1f"  # a character no commit subject contains
# cPanel's deploy may run with a bare PATH; this is where its own git lives on the server
GIT = shutil.which("git") or "/usr/local/cpanel/3rdparty/lib/path-bin/git"


def commits():
    out = subprocess.run(
        [GIT, "-C", REPO, "log", "--no-merges", f"-{HOW_MANY}", f"--format=%h{SEP}%cI{SEP}%s"],
        check=True, capture_output=True, text=True,
    ).stdout
    for line in out.splitlines():
        sha, when, subject = line.split(SEP, 2)
        yield {"hash": sha, "date": when, "subject": subject}


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    data = {
        "made": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "commits": list(commits()),
    }
    out = sys.argv[1]
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    tmp = out + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f, indent=1)
    os.replace(tmp, out)  # never leave a half-written file for the page to read


if __name__ == "__main__":
    main()

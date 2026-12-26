"""RF-3D-04 RF-SIM-11 RNF-05/07, SRS §7.2. Offline Atlas civil time.

Resolve a full geographic time zone, then record the UTC offset at local
noon for each possible race date. Only transition days need to be shipped.
The game never queries a map service or the host's clock or tz database.
"""
from datetime import datetime, timedelta
from pathlib import Path
import json
import subprocess
import sys
import zoneinfo

from release_data import CACHE, IDS, MANAGER, SITES, former


def build():
    sys.path.insert(0, str(CACHE / "atlas-tz"))
    import tzdata
    zoneinfo.reset_tzpath([str(Path(tzdata.__file__).parent / "zoneinfo")])
    query = """
    const { find } = require('geo-tz/all')
    const { version } = require('./node_modules/geo-tz/package.json')
    const points = JSON.parse(require('node:fs').readFileSync(0, 'utf8'))
    process.stdout.write(JSON.stringify([version,points.map(([lat,lon])=>find(lat,lon))]))
    """
    points = [[SITES[i]["lat"], SITES[i]["lon"]] for i in IDS]
    version, matches = json.loads(subprocess.check_output(
        ["node", "-e", query], input=json.dumps(points).encode(), cwd=CACHE / "atlas-civil"))
    sites = {}
    for i, point, choices in zip(IDS, points, matches, strict=True):
        if len(choices) != 1 or choices[0].startswith("Etc/"):
            raise ValueError(f"{i} requires verification of its civil zone: {choices}")
        sites[i] = [*point, choices[0]]
    # A former layout stands on the ground of its venue.
    for row in former()[1]:
        sites[row["site"]["id"]] = sites[row["site"]["base"]]
    first, last = 1950, 2030
    zones = {}
    for zone in sorted({p[2] for p in sites.values()}):
        day = datetime(first, 1, 1, 12, tzinfo=zoneinfo.ZoneInfo(zone))
        rows = []
        while day.year <= last:
            minutes = day.utcoffset().total_seconds() / 60
            if not rows or rows[-1][1] != minutes:
                rows.append([day.year * 10000 + day.month * 100 + day.day,
                             int(minutes) if minutes.is_integer() else minutes])
            day += timedelta(days=1)
        zones[zone] = rows
    payload = {
        "source": f"geo-tz/all {version}, timezone-boundary-builder © OpenStreetMap contributors (ODbL), IANA tzdb {tzdata.IANA_VERSION}",
        "sourceURL": "https://github.com/evansiroky/timezone-boundary-builder",
        "first": first, "last": last, "indoor": [74], "sites": sites, "zones": zones,
    }
    out = MANAGER / "data/atlasSun.json"
    out.write_bytes((json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode())
    print(len(sites), "venues,", len(zones), "zones,", out.stat().st_size, "bytes")
    for zone in zones:
        print(zone, *(i for i in IDS if sites[i][2] == zone))


if __name__ == "__main__":
    build()

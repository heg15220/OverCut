#!/usr/bin/env python3
"""
RF-HIS-00, RF-STF-06: until what date each real driver can be offered by the market of the manager:
data/driver-availability.json, read by engine/availability.js.

    python overcut/src/main/resources/scripts/driver_availability_from_f1db.py [--db PATH] [--out PATH]

Source: f1db v2026.20.0 (`driver.date_of_death`, CC BY 4.0), the database the season packs come from. Only drivers
who started a Grand Prix and whose date falls within the ages the market handles (MAX_AGE; market.json retires a
driver without a seat at 41) are kept. LAST_RACE brings a date forward where the driver could no longer race; each
row names the event of the season pack that proves it.

The dates are only ever compared with the date in play. The game never shows them.
"""

import argparse
import json
import os
import sqlite3

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", "..", ".."))
MANAGER = os.path.join(ROOT, "overcut", "frontend", "src", "modules", "overcutManager")
DEFAULT_DB = os.path.join(os.environ.get("OVERCUT_ROOT", ROOT), "tools", "assets", ".cache", "f1db", "f1db.db")
DEFAULT_OUT = os.path.join(MANAGER, "data", "driver-availability.json")
MAX_AGE = 55
# driver id -> (season, id of the pack event)
LAST_RACE = {"jules-bianchi": (2014, "2014-bianchi")}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--db", default=DEFAULT_DB)
    parser.add_argument("--out", default=DEFAULT_OUT)
    args = parser.parse_args()
    rows = sqlite3.connect(args.db).execute(
        "select id, date_of_birth, date_of_death from driver"
        " where date_of_death is not null and total_race_starts > 0 order by id"
    )
    until = {key: end for key, born, end in rows if int(end[:4]) - int(born[:4]) <= MAX_AGE}
    for key, (year, event_id) in LAST_RACE.items():
        with open(os.path.join(MANAGER, "data", "seasons", f"{year}.json"), encoding="utf-8") as handle:
            until[key] = next(event["date"] for event in json.load(handle)["events"] if event["id"] == event_id)
    payload = {
        "$comment": "RF-HIS-00, RF-STF-06. Generado: driver_availability_from_f1db.py. No editar a mano. Última fecha en"
                    " que el mercado puede ofrecer a cada piloto (id de f1db). El juego no la muestra.",
        "source": "f1db v2026.20.0 (CC BY 4.0)",
        "until": until,
    }
    with open(args.out, "w", encoding="utf-8", newline="\n") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=1)
        handle.write("\n")
    print(f"wrote {args.out}: {len(until)} drivers")


if __name__ == "__main__":
    main()

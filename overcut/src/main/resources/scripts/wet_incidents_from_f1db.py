"""
Abandonos por incidente en carreras mojadas y secas, para calibrar el riesgo con lluvia del Manager
(RF-SIM-09, RF-SIM-11, RNF-07).

Fuentes: f1db v2026.20.0 (motivos de abandono, CC BY 4.0) y el campo «Weather» de la ficha de cada Gran Premio en la
Wikipedia inglesa (CC BY-SA 4.0; solo se guarda si la carrera fue mojada). Una carrera sin ese campo no cuenta.

    python overcut/src/main/resources/scripts/wet_incidents_from_f1db.py [--db PATH] [--cache DIR] [--out PATH]
"""

import argparse
import json
import math
import os
import re
import sqlite3
import time
import urllib.error
import urllib.parse
import urllib.request

import reliability_from_f1db as base

API = "https://en.wikipedia.org/w/api.php?"
ERAS = [(1976, 1988), (1989, 1999), (2000, 2013), (2014, 2026)]
WET = re.compile(r"\b(rain\w*|wet|shower\w*|drizzl\w*|damp|storm\w*|thunder\w*|downpour|monsoon)\b", re.I)
# "No rain", "rain expected", "threat of rain", or rain that only fell on another day.
NOT_WET = re.compile(r"(\bno rain|without rain|threat of rain|chance of rain|rain (?:was )?(?:expected|forecast|threat\w*)|not wet)", re.I)


def ask(request):
    """One request at a time, waiting as long as the server asks when it says 429."""
    for _ in range(5):
        try:
            return json.load(urllib.request.urlopen(request, timeout=40))
        except urllib.error.HTTPError as error:
            if error.code != 429:
                raise
            time.sleep(int(error.headers.get("Retry-After") or 30))
    raise SystemExit("Wikipedia keeps asking to slow down: run it again later, what was read is kept in the cache")


def fetch(titles, cache):
    path = os.path.join(cache, "race-weather.json")
    known = json.load(open(path, encoding="utf8")) if os.path.exists(path) else {}
    todo = [title for title in titles if title not in known]
    for start in range(0, len(todo), 40):
        part = todo[start:start + 40]
        query = dict(action="query", prop="revisions", rvprop="content", rvslots="main", rvsection=0, redirects=1, format="json",
                     formatversion=2, titles="|".join(part))
        request = urllib.request.Request(API + urllib.parse.urlencode(query), headers={"User-Agent": "race-weather-statistics/1.0 (python-urllib)"})
        data = ask(request)["query"]
        back = {}
        for kind in ("normalized", "redirects"):
            for row in data.get(kind, []):
                back[row["to"]] = back.get(row["from"], row["from"])
        for page in data["pages"]:
            text = page["revisions"][0]["slots"]["main"]["content"] if page.get("revisions") else ""
            found = re.search(r"\|\s*weather\s*=\s*([^\n]*)", text, re.I)
            known[back.get(page["title"], page["title"])] = re.sub(r"<ref.*?(</ref>|/>|$)|\{\{.*?\}\}|\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\2", found.group(1)).strip() if found else None
        json.dump(known, open(path, "w", encoding="utf8"), ensure_ascii=False, indent=0)
        time.sleep(3)
    return known


def is_wet(text):
    if not text:
        return None
    return bool(WET.search(NOT_WET.sub(" ", text)))


def rates(con, rows):
    out = {"races": len(rows), "starts": 0, "accident": {"opening": 0, "later": 0}, "collision": {"opening": 0, "later": 0}, "mechanical": 0}
    for race_id in rows:
        for position, laps, reason in con.execute("select position_text, laps, reason_retired from race_result where race_id = ?", (race_id,)):
            if position in base.NON_STARTERS:
                continue
            out["starts"] += 1
            if position != "DNF" or not reason:
                continue
            kind, group = base.classify(reason)
            if kind == "mechanical":
                out["mechanical"] += 1
            elif kind == "incident" and group in ("accident", "collision"):
                out[group]["opening" if laps is not None and laps <= 1 else "later"] += 1
    return out


def ratio(wet, dry, pick):
    """Wet / dry rate per start with its 90 % interval (log-normal on Poisson counts)."""
    a, b = pick(wet), pick(dry)
    if not a or not b:
        return None
    value = (a / wet["starts"]) / (b / dry["starts"])
    spread = 1.645 * math.sqrt(1 / a + 1 / b)
    return {"ratio": round(value, 2), "p5": round(value * math.exp(-spread), 2), "p95": round(value * math.exp(spread), 2), "wet": a, "dry": b}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=base.DEFAULT_DB)
    ap.add_argument("--cache", default=os.path.dirname(base.DEFAULT_DB))
    ap.add_argument("--out")
    args = ap.parse_args()
    con = sqlite3.connect(args.db)
    races = con.execute("select race.id, year, gp.full_name from race join grand_prix gp on gp.id = race.grand_prix_id "
                        "where year >= 1976 and exists (select 1 from race_result r where r.race_id = race.id)").fetchall()
    titles = {race_id: f"{year} {name}" for race_id, year, name in races}
    weather = fetch(sorted(set(titles.values())), args.cache)
    wet = {race_id: is_wet(weather.get(title)) for race_id, title in titles.items()}
    report = {"races": len(races), "unknown": sum(value is None for value in wet.values()), "eras": []}
    for lo, hi in [(1976, 2026), *ERAS]:
        ids = [race_id for race_id, year, _ in races if lo <= year <= hi]
        w, d = rates(con, [i for i in ids if wet[i]]), rates(con, [i for i in ids if wet[i] is False])
        report["eras"].append({"years": [lo, hi], "wetRaces": w["races"], "dryRaces": d["races"], "wet": w, "dry": d, "ratio": {
            "accidentLater": ratio(w, d, lambda r: r["accident"]["later"]),
            "collisionLater": ratio(w, d, lambda r: r["collision"]["later"]),
            "opening": ratio(w, d, lambda r: r["accident"]["opening"] + r["collision"]["opening"]),
            "incidents": ratio(w, d, lambda r: sum(r["accident"].values()) + sum(r["collision"].values())),
            "mechanical": ratio(w, d, lambda r: r["mechanical"])}})
    report["wetRaceIds"] = sorted(titles[i] for i in wet if wet[i])
    text = json.dumps(report, ensure_ascii=False, indent=1)
    if args.out:
        open(args.out, "w", encoding="utf8", newline="\n").write(text + "\n")
    for era in report["eras"]:
        print(era["years"], "wet", era["wetRaces"], "dry", era["dryRaces"])
        for key, value in era["ratio"].items():
            print("   ", key, value)
    print("unknown", report["unknown"], "of", report["races"])


if __name__ == "__main__":
    main()

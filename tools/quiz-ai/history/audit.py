"""Independent checks for the bilingual historical set, including the reserve negatives.

The builder is seeded. This verifier never uses the seed, templates, ranking or
generation functions. It derives the set of possible answers from the archived
tables, then compares it with both option lists. Unknown families fail closed.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from collections import Counter, defaultdict
from decimal import Decimal
from functools import lru_cache
from pathlib import Path

from build import DEFAULT_DB, SOURCE, VERSION, database, normalized, validate
from circuits import venue
from duels import PROBLEMS


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique(values):
    rows = list(values)
    require(len(rows) == 1, f"Expected one match, got {len(rows)}")
    return rows[0]


def check_answer(item, answer, candidates=None):
    """No other offered option, including extras, may be an accepted answer."""
    for i, lang in enumerate(("es", "en")):
        labels = item[lang]["options"] + item[lang]["extras"]
        expected = answer[i] if isinstance(answer, tuple) else answer
        require(labels[0] == expected, f"{labels[0]} != {expected}")
        if candidates is not None:
            require(set(labels) <= candidates, f"Outside peer group: {set(labels) - candidates}")
    if not isinstance(answer, tuple):
        for key in ("options", "extras"):
            require(item["es"][key] == item["en"][key], "Mismatched bilingual alternatives")


class Evidence:
    def __init__(self, db):
        self.db = db
        self.races, self.calendars = {}, defaultdict(list)
        for r in db.execute("""SELECT r.*, c.name AS circuit FROM race r JOIN circuit c ON c.id=r.circuit_id
                               ORDER BY r.year,r.round"""):
            self.races[f"{r['year']}-{r['grand_prix_id']}"] = r
            self.calendars[r["year"]].append(r)
        self.starts = defaultdict(dict)
        self.first = {}
        for r in db.execute("""SELECT a.*,d.name FROM race_data a JOIN driver d ON d.id=a.driver_id
                               JOIN race r ON r.id=a.race_id WHERE a.type='RACE_RESULT'
                               ORDER BY r.year,r.round,a.position_display_order"""):
            name, number, event = r["name"], r["position_number"], r["race_id"]
            if number or r["position_text"] in {"NC", "DSQ", "DNF"}:
                self.starts[name][event] = True
            for key, matches in [("win", number == 1), ("podium", number in (1, 2, 3)),
                                 ("pole", r["race_pole_position"]), ("fastest", r["race_fastest_lap"]),
                                 ("points", (r["race_points"] or 0) > 0)]:
                if matches:
                    self.first.setdefault((name, key), event)

    @lru_cache(maxsize=2)
    def sessions(self, race_id):
        groups = defaultdict(list)
        for r in self.db.execute("""SELECT a.*, a.position_number AS pos,d.name AS driver,c.name AS team,
                           m.name AS engine,t.name AS tyre FROM race_data a
                           JOIN driver d ON a.driver_id=d.id JOIN constructor c ON c.id=a.constructor_id
                           LEFT JOIN engine_manufacturer m ON m.id=a.engine_manufacturer_id
                           LEFT JOIN tyre_manufacturer t ON t.id=a.tyre_manufacturer_id
                           WHERE a.race_id=? ORDER BY a.position_number""", (race_id,)):
            groups[r["type"]].append(r)
        return groups

    def audit(self, item):
        family, facts, year = item["family"], item["facts"], item["year"]
        require(facts["year"] == year, "Inconsistent year")
        race = self.races.get(item["event"])
        if race:
            require((year, facts["round"]) == (race["year"], race["round"]), "Inconsistent race")
            path = f"seasons/{year}/races/{race['round']:02}-{race['grand_prix_id']}/"
            require(item["source"].startswith(SOURCE + path), "Wrong race in citation")
            if "circuit" in facts:
                require(facts["circuit"] == venue(race), "Wrong circuit")
        else:
            require(item["event"] == f"{year}-season", "Unknown event")
        if "session" in facts:
            require(item["source"] == SOURCE + path + facts["session"] + ".yml", "Wrong session in citation")
            self.weekend(item, race)
        elif "standings" in facts:
            self.table(item, race)
        elif family == "birthplace":
            born = self.db.execute("SELECT id,name FROM driver WHERE date_of_birth=? AND place_of_birth=?",
                                   (facts["birthDate"], facts["birthplace"]))
            person = unique(born)
            require(item["source"] == SOURCE + f"drivers/{person['id']}.yml", "Incorrect driver file")
            check_answer(item, person["name"])
        elif race:
            self.calendar(item, race)
        else:
            self.entry(item)

    def calendar(self, item, race):
        f, x = item["family"], item["facts"]
        calendar = self.calendars[item["year"]]
        index, race_id = race["round"] - 1, race["id"]
        if f == "layout-profile":
            match = {venue(r) for r in calendar if (round(r["course_length"] * 1000),r["turns"],r["direction"])
                     == (x["lapMetres"], x["turns"], x["direction"])}
            require(match == {venue(race)}, "Ambiguous circuit dimensions")
        elif f == "calendar-puzzle":
            match = [r["id"] for before, r, after in zip(calendar, calendar[1:], calendar[2:])
                     if venue(before) == x["previous"] and venue(after) == x["following"]]
            require(match == [race_id], "Ambiguous calendar neighbours")
        elif f == "opening-round":
            require(index == 0, "Not first round")
        elif f == "last-round":
            require(index == len(calendar)-1, "Not final round")
        elif f.endswith("-decider"):
            key = f.removesuffix("-decider") + "_championship_decider"
            require([r["id"] for r in calendar if r[key]] == [race_id], "Not the championship decider")
        elif f == "championship-debut" or f.startswith("start-"):
            number = 1 if f == "championship-debut" else int(f.split("-")[1])
            require(list(self.starts[x["driver"]])[number - 1] == race_id, "Incorrect start number")
        elif f.startswith("maiden-"):
            require(self.first[x["driver"], f.split("-")[1]] == race_id, "Not a career first")
        elif f != "rotating-host":
            raise ValueError(f"Unknown calendar family {f}")
        venues = {venue(r) for r in calendar}
        if f == "rotating-host":
            venues |= {venue(r) for r in self.races.values() if race["grand_prix_id"] == r["grand_prix_id"]}
        check_answer(item, venue(race), venues)

    def table(self, item, race):
        x, f = item["facts"], item["family"]
        table, col, key = ("race", "race_id", race["id"]) if race else ("season", "year", item["year"])
        who = x["standings"]
        require(who in ("driver", "constructor"), "Unknown standings")
        rows = list(self.db.execute(f"""SELECT b.name,a.points,a.position_number FROM {table}_{who}_standing a
                                JOIN {who} b ON b.id=a.{who}_id WHERE a.{col}=?""", (key,)))
        position = x.get("position", 2)
        ahead = unique(r for r in rows if r[2] == position-1)
        target = unique(r for r in rows if r[2] == position)
        require(target[1] == x.get("countedPoints", x.get("points")), "Wrong counted points")
        require(ahead[0] == (x.get("champion") or x.get("ahead") or x.get("immediatelyAhead")), "Wrong rival")
        require(ahead[1] == x.get("championPoints", x.get("aheadPoints")), "Wrong rival points")
        if f.endswith(("-gap", "-runner-up")):
            gap = Decimal(str(ahead[1])) - Decimal(str(target[1]))
            require(gap > 0 and gap == Decimal(x["gap"].split()[0]), "Wrong gap")
        elif not f.endswith("-final-order"):
            raise ValueError(f"Unknown standings family {f}")
        counts = Counter(r[0] for r in rows)
        check_answer(item, target[0], {name for name,count in counts.items() if count == 1})

    def entry(self, item):
        f, x, year = item["family"], item["facts"], item["year"]
        require(item["source"] == SOURCE + f"seasons/{year}/entrants.yml", "Wrong entry list")
        if f == "chassis-code":
            sql = """SELECT DISTINCT h.name FROM season_entrant_chassis a JOIN constructor c ON c.id=a.constructor_id
                    JOIN chassis h ON h.id=a.chassis_id WHERE a.year=? AND c.name=?"""
            params = (year, x["constructor"])
        elif f == "engine-code":
            sql = """SELECT DISTINCT e.name FROM season_entrant_engine a JOIN engine e ON e.id=a.engine_id
                    JOIN engine_manufacturer m ON m.id=a.engine_manufacturer_id WHERE a.year=? AND m.name=?"""
            params = (year, x["engineManufacturer"])
        elif f == "chassis-supplier":
            sql = """SELECT DISTINCT m.name FROM season_entrant_chassis a JOIN chassis h ON a.chassis_id=h.id
                    JOIN engine_manufacturer m ON m.id=a.engine_manufacturer_id JOIN constructor c ON c.id=a.constructor_id
                    WHERE a.year=? AND c.name=? AND h.name=?"""
            params = (year, x["constructor"], x["chassis"])
        elif f in ("equipment-tyres", "equipment-layout"):
            if f == "equipment-tyres":
                sql = """SELECT c.name FROM season_entrant_tyre_manufacturer a JOIN constructor c ON c.id=a.constructor_id
                       JOIN tyre_manufacturer t ON t.id=a.tyre_manufacturer_id WHERE a.year=? AND t.name=?"""
                params = (year, x["registeredTyres"])
            else:
                sql = """SELECT c.name FROM season_entrant_engine a JOIN constructor c ON c.id=a.constructor_id
                       JOIN engine e ON e.id=a.engine_id WHERE a.year=? AND e.configuration=?"""
                params = (year, x["registeredEngineLayout"])
            candidates = set(item["en"]["options"] + item["en"]["extras"])
            check_answer(item, unique(candidates & {r[0] for r in self.db.execute(sql, params)}))
            return
        else:
            raise ValueError(f"Unknown entry family {f}")
        check_answer(item, unique(self.db.execute(sql, params))[0])

    def weekend(self, item, race):
        f, x = item["family"], item["facts"]
        data = self.sessions(race["id"])
        raw = data["RACE_RESULT"]
        classified = [r for r in raw if r["pos"] and r["position_text"] == str(r["pos"])]
        if x["session"] == "race-results":
            require(not any(r["race_shared_car"] for r in raw), "Shared car in positional question")
        grid = data["STARTING_GRID_POSITION"]
        qualifying = data["QUALIFYING_RESULT"]
        rank = lambda rows, n: unique(r for r in rows if r["pos"] == n)
        entrants = lambda rows: {r["driver"] for r in rows}
        if f in ("qualifying-second", "third-on-grid", "front-row-shuffle", "sprint-winner",
                 "sprint-qualifying", "pre-qualifying", "qualifying-1", "opening-practice", "warm-up", "driver-of-the-day"):
            session = x["session"].upper().replace("-", "_").removesuffix("S")
            rows = data[session]
            place = {"qualifying-second":2, "third-on-grid":3, "front-row-shuffle":2}.get(f, 1)
            check_answer(item, rank(rows, place)["driver"], entrants(rows))
        elif f == "q2-boundary":
            require(race["qualifying_format"] == "KNOCKOUT", "Non-standard qualifying")
            require(sorted(r["pos"] for r in qualifying if r["qualifying_q3"]) == list(range(1,11)),
                    "Q3 field is not exactly P1 to P10")
            cutoff = rank(qualifying, 11)
            require(cutoff["qualifying_q2"] and not cutoff["qualifying_q3"], "Unconfirmed Q2 elimination")
            check_answer(item, cutoff["driver"], entrants(qualifying))
        elif f in ("q1-leader", "q2-leader"):
            field = "qualifying_" + f[:2] + "_millis"
            time = min(r[field] for r in qualifying if r[field])
            check_answer(item, unique(r["driver"] for r in qualifying if r[field] == time), entrants(qualifying))
        elif f in ("fastest-race-lap", "fastest-lap-constructor"):
            rows = data["FASTEST_LAP"]
            best = rank(rows, 1)
            require(sum(r["fastest_lap_time"] == best["fastest_lap_time"] for r in rows) == 1, "Tied lap")
            field = "driver" if f == "fastest-race-lap" else "team"
            check_answer(item, best[field], {r[field] for r in rows + raw})
        elif f in ("first-stop-early", "first-stop-late", "pit-sequence"):
            stops = defaultdict(list)
            for r in data["PIT_STOP"]:
                stops[r["driver"]].append((r["pit_stop_stop"],r["pit_stop_lap"]))
            sequences = {driver:[pair[1] for pair in sorted(seq)] for driver,seq in stops.items()}
            if f == "pit-sequence":
                answer = unique(name for name,seq in sequences.items() if seq == x["pitLaps"])
            else:
                limit = min if f == "first-stop-early" else max
                lap = limit(seq[0] for seq in sequences.values())
                answer = unique(name for name,seq in sequences.items() if seq[0] == lap)
            check_answer(item, answer, set(stops))
        elif f == "retirement-component":
            row = unique(r for r in raw if r["driver"] == x["driver"])
            require(row["position_text"] == "DNF" and row["race_laps"] == x["completedLaps"], "Wrong retirement")
            check_answer(item, PROBLEMS[row["race_reason_retired"]])
            for pair in zip(*(item[lang]["options"] + item[lang]["extras"] for lang in ("es","en")),strict=True):
                require(pair in PROBLEMS.values(), "Mistranslated component")
        elif f == "podium-grid":
            start = unique(r["pos"] for r in grid if r["driver"] == x["driver"])
            require(rank(classified, x["finish"])["driver"] == x["driver"] and x["finish"] <= 3, "Wrong podium")
            check_answer(item, f"P{start}", {f"P{r['pos']}" for r in grid})
        elif f == "pole-to-result":
            pos = unique(r["pos"] for r in classified if r["race_pole_position"])
            check_answer(item, f"P{pos}", {f"P{r['pos']}" for r in classified})
        elif f == "third-constructor":
            teams = list(dict.fromkeys(r["team"] for r in classified))
            check_answer(item, teams[2], set(teams))
        elif f == "two-car-result":
            team = unique({rank(classified, p)["team"] for p in x["places"]})
            check_answer(item, team, {r["team"] for r in classified})
        elif f == "podium-engine":
            result = unique(r for r in classified if r["driver"] == x["driver"] and r["pos"] <= 3)
            check_answer(item, result["engine"], {r["engine"] for r in classified})
        else:
            peers = classified
            if f in ("winner-from-runner-up", "runner-up-gap", "podium-boundary"):
                pos = {"winner-from-runner-up":1, "runner-up-gap":2, "podium-boundary":3}[f]
                result = rank(classified, pos)
                if pos == 2:
                    require(result["race_gap_millis"] == Decimal(x["gapSeconds"])*1000, "Wrong margin")
            elif f == "last-scorer":
                result = max((r for r in classified if (r["race_points"] or 0) > 0),key=lambda r:r["pos"])
                require(result["race_points"] == 1 and result["pos"] == x["lowestScoringPosition"], "Wrong points")
            elif f == "midfield-recovery":
                result = rank(classified, x["finish"])
                require(result["race_grid_position_number"] == x["grid"], "Wrong grid spot")
            elif f == "largest-gain":
                gain = lambda r:r["race_grid_position_number"] - r["pos"]
                best = max(map(gain, classified))
                result = unique(r for r in classified if gain(r) == best)
            elif f == "lead-lap-cut":
                result = max((r for r in classified if r["race_laps"] == rank(classified,1)["race_laps"]),
                             key=lambda r:r["pos"])
            elif f == "grand-slam":
                result = unique(r for r in classified if r["race_grand_slam"] and r["pos"] == 1)
            elif f == "narrow-gap":
                second = unique(r for r in classified if r["driver"] == x["behind"])
                result = rank(classified,second["pos"]-1)
                require(second["race_time_millis"] - result["race_time_millis"] == x["intervalMs"], "Wrong gap")
            elif f in ("best-engine-driver", "best-tyre-driver"):
                peers = [r for r in classified if r[x["component"]] == x["supplier"]]
                result = min(peers, key=lambda r:r["pos"])
            elif f == "car-number":
                result = unique(r for r in raw if r["driver_number"] == x["number"])
            else:
                raise ValueError(f"Unknown session family {f}")
            check_answer(item, result["driver"], entrants(peers))


def audit(db, filename, tree=None):
    evidence = Evidence(db)
    paths = None
    if tree:
        index = json.loads(tree.read_text(encoding="utf-8-sig"))
        require(not index.get("truncated"), "Incomplete source manifest")
        paths = {r["path"] for r in index["tree"] if r["type"] == "blob"}
    identities, sources = set(), set()
    questions = {"es": set(), "en": set()}
    years, families, reserves = Counter(), Counter(), Counter()
    sha = hashlib.sha256()
    with filename.open("rb") as stream:
        for i, line in enumerate(stream, 1):
            sha.update(line)
            item = json.loads(line)
            try:
                validate(item)
                require(item["id"] not in identities, "Duplicate id")
                identities.add(item["id"])
                for lang in questions:
                    text = normalized(item[lang]["question"])
                    require(text not in questions[lang], f"Duplicate {lang} question")
                    questions[lang].add(text)
                if paths is not None:
                    require("src/data/" + item["source"].removeprefix(SOURCE) in paths, "Missing YAML source")
                evidence.audit(item)
            except Exception as exc:
                raise ValueError(f"Line {i}, {item['id']}: {exc}") from exc
            sources.add(item["source"])
            years[item["year"]] += 1
            families[item["family"]] += 1
            reserves[len(item["es"]["extras"])] += 1
    require(set(years) == set(range(1950,2027)), "Season coverage incomplete")
    return dict(release=VERSION, sha256=sha.hexdigest(), count=len(identities), years=len(years),
                families=len(families), sources=len(sources), checkedLinks=tree is not None, reserves=reserves)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("corpus", type=Path)
    parser.add_argument("--database", type=Path, default=DEFAULT_DB)
    parser.add_argument("--tree", type=Path, help="Local GitHub recursive tree manifest for the pinned tag")
    args = parser.parse_args()
    db = database(args.database)
    try:
        print(json.dumps(audit(db, args.corpus, args.tree), indent=2))
    finally:
        db.close()


if __name__ == "__main__":
    main()

"""Replay the frozen F1DB review and independently measure proposed alternatives.

Run after build.py and audit.py. No model or sampling is involved. Distances
compare only the eligible candidates in the supplied item, including reserves.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from collections import Counter, defaultdict
from contextlib import closing
from pathlib import Path

from audit import Evidence, require
from build import DEFAULT_DB, database, normalized, validate
from circuits import venue
from duels import PROBLEMS
from quality import Reviewer, pool

RAW_SHA256 = "52aa5f8768f75a2ede37fdd45b67073bb339bd7ef9f93345d383c76d494dcad4"
WORK = DEFAULT_DB.parent
NUMERIC = {"podium-grid", "pole-to-result"}
DIRECT = {
    "qualifying-second", "third-on-grid", "winner-from-runner-up", "podium-boundary",
    "car-number", "grand-slam", "best-tyre-driver", "best-engine-driver", "runner-up-gap",
    "lead-lap-cut", "narrow-gap", "last-scorer", "pre-qualifying", "qualifying-1",
    "warm-up", "opening-practice", "front-row-shuffle", "q2-boundary", "driver-of-the-day",
    "sprint-winner", "sprint-qualifying",
}


def closest(pairs):
    """If several rows match one label, use the closest of its occurrences."""
    scores = {}
    for name, distance in pairs:
        if name not in scores or distance < scores[name]:
            scores[name] = distance
    return scores


def direction(race):
    if race["circuit_id"] == "indianapolis" and race["year"] <= 1960:
        return "ANTI_CLOCKWISE"
    if race["circuit_id"] == "kyalami" and race["year"] < 1989:
        return "CLOCKWISE"
    return race["direction"]


def period_name(label, year):
    return "Magdalena Mixhuca" if label == "Hermanos Rodríguez" and year <= 1970 else label


class Distances:
    def __init__(self, db, reviewer):
        self.db = db
        self.evidence = Evidence(db)
        self.reviewer = reviewer
        self.chassis = defaultdict(list)
        self.engines = defaultdict(list)
        self.packages = defaultdict(set)
        self.teams = defaultdict(dict)
        for year, team, designation, engine in db.execute("""SELECT DISTINCT s.year,c.name,h.name,m.name
                FROM season_entrant_chassis s JOIN constructor c ON c.id=s.constructor_id
                JOIN chassis h ON h.id=s.chassis_id JOIN engine_manufacturer m ON m.id=s.engine_manufacturer_id
                JOIN season_constructor sc ON s.year=sc.year AND sc.constructor_id=c.id
                WHERE sc.total_race_starts > 0"""):
            self.chassis[team].append((year, designation))
            self.packages[year, engine].add(team)
        for year, maker, designation, layout, aspiration in db.execute("""SELECT DISTINCT s.year,m.name,
                e.name,e.configuration,e.aspiration FROM season_entrant_engine s
                JOIN engine e ON e.id=s.engine_id JOIN engine_manufacturer m ON m.id=s.engine_manufacturer_id
                JOIN season_engine_manufacturer sm ON sm.year=s.year AND sm.engine_manufacturer_id=m.id
                WHERE sm.total_race_starts > 0"""):
            self.engines[maker].append((year, designation, layout, aspiration))
        for year, name, pos, starts in db.execute("""SELECT s.year,c.name,s.position_number,s.total_race_starts
                FROM season_constructor s JOIN constructor c ON c.id=s.constructor_id WHERE s.total_race_starts>0"""):
            self.teams[year][name] = pos or 25, starts

    def scores(self, row):
        f, x, year, event = (row[k] for k in ("family", "facts", "year", "event"))
        labels = pool(row)
        answer = labels[0]
        race = self.evidence.races.get(event)
        if "session" in x:
            return self.session(f, x, self.evidence.sessions(race["id"]), labels)
        if "standings" in x:
            table, field, key = ("race", "race_id", race["id"]) if race else ("season", "year", year)
            who = x["standings"]
            require(who in {"driver", "constructor"}, "Unknown table")
            positions = dict(self.db.execute(f"""SELECT b.name,a.position_number FROM {table}_{who}_standing a
                      JOIN {who} b ON a.{who}_id=b.id WHERE a.{field}=?""", (key,)))
            return "standing-position", {n: abs(positions[n] - positions[answer]) for n in labels}
        if f == "birthplace":
            born, town, origin, debut = self.reviewer.birth[answer]
            local = "identifyBy" not in x
            scores = {}
            for name in labels[1:]:
                dob, place, country, start = self.reviewer.birth[name]
                age, gap = abs(born.year - dob.year), abs(debut - start)
                require(dob != born and age <= 7 and gap <= 8, "Birth cohort")
                require(not local or (origin == country and town != place), "Birthplace")
                scores[name] = age + gap * (1 if local else 3), age
            return ("birth-country" if local else "birth-date"), scores
        if race:
            calendar = self.evidence.calendars[year]
            if f == "layout-profile":
                def cost(other):
                    return (round(1000 * abs(race["course_length"] - other["course_length"]))
                            + 75 * abs(race["turns"] - other["turns"])
                            + 350 * (direction(race) != direction(other))
                            + 250 * (race["circuit_type"] != other["circuit_type"]))
                matched = {period_name(venue(r), year) for r in calendar if
                           (round(1000*r["course_length"]), r["turns"], direction(r)) ==
                           (x["lapMetres"], x["turns"], x["direction"])}
                require(matched == {answer}, "Ambiguous layout")
                return "layout", closest((period_name(venue(r), year), cost(r)) for r in calendar)
            if f == "rotating-host" and "identifyBy" not in x:
                hosts = self.reviewer.hosts[race["grand_prix_id"]]
                return "host-year", closest((period_name(name, year), abs(y-year)) for y, name in hosts)
            return "round", closest((period_name(venue(r), year), abs(race["round"] - r["round"])) for r in calendar)
        if f == "chassis-supplier":
            require(all(self.packages.get((year, n)) for n in labels), "Not entered this year")
            return "other-chassis", {n: int(x["constructor"] not in self.packages[year, n]) for n in labels}
        if f in {"equipment-tyres", "equipment-layout"}:
            teams = self.teams[year]
            p, starts = teams[answer]
            return "team-activity", {n: 4*abs(teams[n][0]-p)+abs(teams[n][1]-starts) for n in labels}
        if f in {"chassis-code", "engine-code"}:
            if f == "engine-code":
                cohort = self.engines[x["engineManufacturer"]]
                configs = {(conf, asp) for y, code, conf, asp in cohort if y == year and code == answer}
                entries = [(y, code) for y, code, conf, asp in cohort if (conf, asp) in configs]
            else:
                entries = self.chassis[x["constructor"]]
            def letters(code):
                return "".join(c for c in code if c.isascii() and c.isalpha())
            return "designation", closest((code, abs(y - year) + abs(len(code)-len(answer))
                                  + 2 * (letters(code) != letters(answer)))
                                  for y, code in entries if abs(y-year) <= 5)
        raise ValueError(f"Unknown family {f}")

    @staticmethod
    def session(f, x, data, labels):
        def classified(rows):
            return [r for r in rows if r["pos"] and r["position_text"] == str(r["pos"])]
        session = x["session"].upper().replace("-", "_").removesuffix("S")
        rows = classified(data[session])
        answer, *other = labels
        if f in NUMERIC:
            return "position-varied", {n: abs(int(n[1:])-int(answer[1:])) for n in labels}
        if f in DIRECT:
            pos = {r["driver"]: r["pos"] for r in rows}
            return "session-rank", {n: abs(pos[n]-pos[answer]) for n in labels}
        if f in {"q1-leader", "q2-leader"}:
            metric = "qualifying_" + f[:2] + "_millis"
            times = {r["driver"]: r[metric] for r in data[session] if r[metric]}
            return "segment-time", {n: abs(times[n]-times[answer]) for n in labels}
        if f in {"fastest-race-lap", "fastest-lap-constructor"}:
            fallback = len(rows) < 4
            if fallback:
                rows = classified(data["RACE_RESULT"])
            field = "driver" if f == "fastest-race-lap" else "team"
            return ("finish-rank-proxy" if fallback else "fastest-rank"), closest(
                (r[field], r["pos"]-1) for r in rows)
        if f == "third-constructor":
            best = closest((r["team"], r["pos"]) for r in rows)
            return "best-finish", {n: abs(best[n]-best[answer]) for n in labels}
        if f == "two-car-result":
            return "pair-rank", closest((r["team"], abs(r["pos"]-p)) for r in rows for p in x["places"])
        if f == "podium-engine":
            return "engine-rank", closest((r["engine"], abs(r["pos"] - x["finish"])) for r in rows)
        if f in {"first-stop-early", "first-stop-late"}:
            return "first-stop", {r["driver"]: abs(r["pit_stop_lap"]-x["firstStopLap"])
                                  for r in data[session] if r["pit_stop_stop"] == 1}
        if f == "pit-sequence":
            laps = defaultdict(dict)
            for r in data[session]:
                laps[r["driver"]][r["pit_stop_stop"]] = r["pit_stop_lap"]
            return "stop-sequence", {n: sum(abs(laps[n][i]-lap) for i, lap in enumerate(x["pitLaps"], 1))
                                     for n in labels if len(laps[n]) == len(x["pitLaps"])}
        if f == "retirement-component":
            return "retirement-lap", closest((PROBLEMS[r["race_reason_retired"]][0],
                                              abs(r["race_laps"] - x["completedLaps"]))
                        for r in data[session] if r["position_text"] == "DNF" and
                        r["race_reason_retired"] in PROBLEMS and (r["race_laps"] or 0) >= 2)
        if f in {"midfield-recovery", "largest-gain"}:
            starts = {r["driver"]: r["pos"] for r in classified(data["STARTING_GRID_POSITION"])}
            finish = {r["driver"]: r["pos"] for r in rows}
            require((starts[answer], finish[answer]) == (x["grid"], x["finish"]), "Published grid")
            if f == "largest-gain":
                return "net-gain", {n: x["largestNetGain"] - (starts[n]-finish[n]) for n in labels}
            return "grid-finish", {n: (starts[n] <= finish[n], abs(starts[n]-starts[answer])
                                       + abs(finish[n]-finish[answer])) for n in labels}
        raise ValueError(f"Unknown session family {f}")


def review_rows(db, source, output):
    """Validate first and collect changes and individual metrics in a manifest."""
    source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
    require(source_hash == RAW_SHA256, "Expected unmodified history-final.jsonl built with --seed 42")
    reviewer = Reviewer(db)
    distances = Distances(db, reviewer)
    questions = {"es": set(), "en": set()}
    ids = set()
    years = Counter()
    measures = defaultdict(Counter)
    changes = Counter()
    discarded = 0
    negatives = Counter()
    problems = []
    digest = hashlib.sha256()
    with source.open("r", encoding="utf-8") as file:
        for i, line in enumerate(file, 1):
            original = json.loads(line)
            key = original["id"]
            try:
                require(key not in ids, "Duplicate id")
                ids.add(key)
                row = reviewer.review(original)
                reasons = reviewer.changes.get(key, [])
                require((row != original) == bool(reasons), "Incomplete change record")
                changes.update(reasons)
                if row is None:
                    require(len(reasons) == 1 and reasons[0].startswith("exclude:"), "Unexplained removal")
                    discarded += 1
                    continue
                require(row["source"] == original["source"] or "published-grid" in reasons, "Source")
                validate({**row, "source": original["source"]})
                year, family = row["year"], row["family"]
                years[year] += 1
                for lang, seen in questions.items():
                    stem = normalized(row[lang]["question"])
                    require(stem not in seen, f"Duplicate {lang} question")
                    seen.add(stem)
                    require(pool(row, lang)[0] == period_name(pool(original, lang)[0], year), "Changed answer")
                if family == "retirement-component":
                    translated = zip(pool(row), pool(row, "en"), strict=True)
                    require(all(pair in PROBLEMS.values() for pair in translated), "Translation")
                else:
                    require(pool(row) == pool(row, "en"), "Option order")
                alternatives = pool(row)[1:]
                require(3 <= len(alternatives) <= 6, "Unexpected number of alternatives")
                negatives[len(alternatives)] += 1
                metric, candidates = distances.scores(row)
                scores = [candidates[n] for n in alternatives]
                best = min(scores)
                stats = measures[family]
                stats["questions"] += 1
                stats["metric:" + metric] += 1
                stats["firstNearest"] += int(scores[0] == best)
                stats["tiedNearest"] += int(scores.count(best) > 1)
                stats["allTied"] += int(max(scores) == best)
                stats["firstThreeIncludeNearest"] += int(best in scores[:3])
                if (family not in NUMERIC and scores[0] != best) or best not in scores[:3]:
                    problems.append((key, scores))
                encoded = (json.dumps(row, ensure_ascii=False, separators=(",", ":"))+"\n").encode()
                digest.update(encoded)
                output.write(encoded)
            except Exception as exc:
                raise ValueError(f"{source}:{i} ({key}): {exc}") from exc
    total = sum(years.values())
    require(set(years) == set(range(1950, 2027)) and len(measures) == 69, "Lost coverage")
    require(len(ids) == discarded + total, "Count mismatch")
    require(not problems, f"Distance mismatch in {len(problems)} rows: {problems[:12]}")
    return {"rawSha256": source_hash, "reviewedSha256": digest.hexdigest(),
            "before": len(ids), "kept": total, "excluded": discarded, "corrected": len(reviewer.changes)-discarded,
            "perRule": changes, "years": years, "families": measures, "negatives": negatives, "byId": reviewer.changes}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", type=Path, default=DEFAULT_DB)
    parser.add_argument("--input", type=Path, default=WORK / "history-final.jsonl")
    parser.add_argument("--output", type=Path, default=WORK / "history-reviewed.jsonl")
    parser.add_argument("--report", type=Path, default=WORK / "history-review.json")
    args = parser.parse_args()
    temporary = args.output.with_suffix(".jsonl.tmp")
    files = [args.database, args.input, args.output, args.report, temporary]
    require(len(set(path.resolve() for path in files)) == len(files), "Provide distinct file paths")
    args.output.parent.mkdir(exist_ok=True, parents=True)
    args.report.parent.mkdir(exist_ok=True, parents=True)
    with closing(database(args.database)) as db:
        with temporary.open("wb") as file:
            report = review_rows(db, args.input, file)
    temporary.replace(args.output)
    args.report.write_text(json.dumps(report, ensure_ascii=False, sort_keys=True, indent=2) + "\n",
                           encoding="utf-8", newline="\n")
    print(json.dumps({k:v for k,v in report.items() if k not in {"years", "families", "byId"}}, indent=2))


if __name__ == "__main__":
    main()

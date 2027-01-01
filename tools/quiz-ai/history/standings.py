"""Archived standings, including dropped scores and official adjustments.

Never sum individual race points to determine a championship. Never assume
teams with the same name but different engines represent a single entry.
"""
from __future__ import annotations

from collections import Counter
from decimal import Decimal

if __package__:
    from .races import gp_names, single
else:
    from races import gp_names, single


def points(number):
    value = Decimal(str(number))
    text = format(value, "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return text.replace(".", ",") + (" punto" if value == 1 else " puntos"), text + (" point" if value == 1 else " points")


def gap(a, b):
    return points(Decimal(str(a["points"])) - Decimal(str(b["points"])))


def eligible(rows):
    counts = Counter(r["name"] for r in rows)
    # Multiple entries sharing one chassis name cannot be disambiguated
    # without adding the manufacturer and making that one option stand out.
    return [r for r in rows if counts[r["name"]] == 1 and r["points"] is not None and r["pos"]]


def distinct(rows, pos):
    row = single(rows, lambda r: r["pos"] == pos)
    return row if row and row in eligible(rows) else None


def alternatives(rows, answer):
    return [(abs(r["pos"] - answer["pos"]), r["name"]) for r in eligible(rows)]


def final_table(corpus, year, rows, drivers):
    event = f"{year}-season"
    table = "driver" if drivers else "constructor"
    path = f"seasons/{year}/{table}-standings.yml"
    label_es = "de Pilotos" if drivers else "de Constructores"
    label_en = "Drivers’" if drivers else "Constructors’"
    who = "¿Quién" if drivers else "¿Qué constructor"
    who_en = "Who" if drivers else "Which constructor"
    first, second = distinct(rows, 1), distinct(rows, 2)
    if first and second and first["points"] > second["points"]:
        a, b = first["name"], second["name"]
        diff = gap(first, second)
        score = points(second["points"])
        total = points(first["points"])
        corpus.put(event, year, "championships", f"{table}-runner-up", path, b, alternatives(rows, second),
                   (f"{who} terminó el Mundial {label_es} de {year} en segunda posición, a {diff[0]} de {a}?",
                    f"{b} cerró el año con {score[0]} computables frente a los {total[0]} de {a}."),
                   (f"{who_en} finished second in the {year} {label_en} Championship, {diff[1]} behind {a}?",
                    f"{b} was credited with {score[1]} in the final standings. {a} had {total[1]}."),
                   dict(standings=table, champion=a, runnerUp=b, countedPoints=second["points"],
                        championPoints=first["points"], gap=diff[1]))
    for rank in [3, 5, 8] if drivers else [3, 5]:
        above, target = distinct(rows, rank - 1), distinct(rows, rank)
        if not (above and target and target["points"]):
            continue
        a, b = above["name"], target["name"]
        score = points(target["points"])
        ahead = points(above["points"])
        corpus.put(event, year, "championships", f"{table}-final-order", path, b, alternatives(rows, target),
                   (f"{who} terminó justo detrás de {a} en la tabla final del Mundial {label_es} de {year}?",
                    f"{b} quedó en P{rank} con {score[0]}. {a} ocupó la P{rank - 1} con {ahead[0]}."),
                   (f"{who_en} ranked immediately behind {a} in the final {year} {label_en} Championship standings?",
                    f"{b} finished P{rank} with {score[1]}. {a} ranked P{rank - 1} with {ahead[1]}."),
                   dict(standings=table, ahead=a, behind=b, position=rank, countedPoints=target["points"],
                        aheadPoints=above["points"]), str(rank))


def checkpoint(corpus, race, rows, drivers):
    """One identifiable rivalry per table. Avoid the season's first and final tables."""
    year, gp, rd = race["year"], race["grand_prix_id"], race["round"]
    event = f"{year}-{gp}"
    table = "driver" if drivers else "constructor"
    path = f"seasons/{year}/races/{rd:02}-{gp}/{table}-standings.yml"
    name_es, name_en = gp_names(race)
    label_es = "de Pilotos" if drivers else "de Constructores"
    label_en = "Drivers’" if drivers else "Constructors’"
    who = "¿qué piloto" if drivers else "¿qué constructor"
    who_en = "who" if drivers else "which constructor"
    # F1DB ordering gives the official rank. Exclude positions tied on points
    # when asking about a margin (e.g. the pre-finale standings of 2021).
    plausible = [r for r in eligible(rows) if 2 <= r["pos"] <= (7 if drivers else 4) and r["points"] > 0]
    pairs = []
    for lower in plausible:
        upper = distinct(rows, lower["pos"] - 1)
        if upper and 0 < upper["points"] - lower["points"] and distinct(rows, lower["pos"]):
            pairs.append((upper, lower))
    if not pairs:
        return
    first, next_ = min(pairs, key=lambda pair: (pair[0]["points"] - pair[1]["points"], pair[0]["pos"]))
    a, b, rank = first["name"], next_["name"], next_["pos"]
    diff_es, diff_en = gap(first, next_)
    counted = points(next_["points"])
    total = points(first["points"])
    if rank == 2:
        question_es = f"Tras {name_es}, {who} era segundo en el Mundial {label_es} a {diff_es} del líder {a}?"
        question_en = f"After {name_en}, {who_en} was second in the {label_en} Championship, {diff_en} behind leader {a}?"
    else:
        question_es = f"Tras {name_es}, {who} ocupaba la P{rank} del Mundial {label_es}, a {diff_es} de {a}?"
        question_en = f"After {name_en}, {who_en} held P{rank} in the {label_en} Championship, {diff_en} behind {a}?"
    corpus.put(event, year, "championships", f"{table}-standings-gap", path, b, alternatives(rows, next_),
               (question_es,
                f"Al cierre de la ronda {rd}, {b} tenía {counted[0]} y {a} sumaba {total[0]}."),
               (question_en, f"At the end of round {rd}, {b} had {counted[1]} and {a} had {total[1]}."),
               dict(round=rd, race={"es":name_es, "en":name_en}, standings=table, immediatelyAhead=a, behind=b,
                    position=rank, points=next_["points"], aheadPoints=first["points"], gap=diff_en))


def championship_questions(db, corpus):
    calendar = list(db.execute("""SELECT r.*, g.full_name AS english FROM race r
                    JOIN grand_prix g ON g.id=r.grand_prix_id ORDER BY r.year, r.round"""))
    rounds = Counter(r["year"] for r in calendar)
    for drivers in (True, False):
        group = "driver" if drivers else "constructor"
        query = f"""SELECT b.name, a.position_number AS pos, a.points FROM {{table}}_{group}_standing a
            JOIN {group} b ON a.{group}_id=b.id WHERE a.{{key}}=? ORDER BY a.position_display_order"""
        for year in sorted(rounds):
            rows = list(db.execute(query.format(table="season", key="year"), (year,)))
            if rows:
                final_table(corpus, year, rows, drivers)
        for race in calendar:
            if 1 < race["round"] < rounds[race["year"]]:
                rows = list(db.execute(query.format(table="race", key="race_id"), (race["id"],)))
                if rows:
                    checkpoint(corpus, race, rows, drivers)

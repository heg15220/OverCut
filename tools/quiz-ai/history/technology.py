"""Chassis, engine designations, configurations and suppliers from entry lists.

An entry is evidence of registration, not proof that the car raced in a
particular Grand Prix. Every stem and explanation respects that distinction.
"""
from __future__ import annotations

import re
from collections import defaultdict


def obvious_year(code, year):
    return str(year) in code or f"{year % 100:02d}" in code


def comparable(code, actual):
    """Match the code style and size, downweight visually obvious outliers."""
    letters = lambda text: re.sub("[^A-Za-z]+", "", text)
    return abs(len(code) - len(actual)) + 2 * (letters(code) != letters(actual))


def designation_questions(db, corpus):
    chassis = list(db.execute("""SELECT DISTINCT s.year, c.id, c.name AS team, h.name AS model
          FROM season_entrant_chassis s JOIN constructor c ON c.id=s.constructor_id
          JOIN chassis h ON h.id=s.chassis_id
          JOIN season_constructor sc ON sc.year=s.year AND sc.constructor_id=c.id
          WHERE sc.total_race_starts > 0 ORDER BY s.year,c.id,h.name"""))
    engines = list(db.execute("""SELECT DISTINCT s.year, m.id, m.name AS maker, e.name AS model,
          e.configuration, e.aspiration
          FROM season_entrant_engine s JOIN engine e ON s.engine_id=e.id
          JOIN engine_manufacturer m ON s.engine_manufacturer_id=m.id
          JOIN season_engine_manufacturer sm ON sm.year=s.year AND sm.engine_manufacturer_id=m.id
          WHERE sm.total_race_starts > 0 ORDER BY s.year,m.id,e.name"""))
    for rows, label, family in ((chassis, "team", "chassis-code"), (engines, "maker", "engine-code")):
        history, current = defaultdict(list), defaultdict(set)
        for row in rows:
            history[row["id"]].append(row)
            current[row["year"], row["id"]].add(row["model"])
        for row in rows:
            year, model, name = row["year"], row["model"], row[label]
            if year < 1958 or len(model) < 2 or obvious_year(model, year):
                continue
            if len(current[year, row["id"]]) != 1:
                continue
            alternatives = []
            for other in history[row["id"]]:
                code = other["model"]
                age = abs(year - other["year"])
                if age > 5 or len(code) < 2 or code == model or obvious_year(code, year):
                    continue
                if label == "maker" and (row["configuration"] != other["configuration"]
                                         or row["aspiration"] != other["aspiration"]):
                    continue
                alternatives.append((age + comparable(code, model), code))
            if len(set(code for _, code in alternatives)) < 3:
                continue
            if label == "team":
                es = (f"¿Con qué código de chasis figura {name} en la lista de inscritos de {year}?",
                      f"La lista de {year} identifica el {model} como el chasis de {name}.")
                en = (f"Which chassis code appears under {name} on the {year} entry list?",
                      f"The {year} entry list records the {model} as the {name} chassis.")
                facts = dict(constructor=name, registeredChassis=model)
            else:
                es = (f"¿Qué referencia de motor de {name} aparece en la lista de inscritos de {year}?",
                      f"La referencia del motor de {name} en esa temporada es {model}.")
                en = (f"Which {name} engine designation appears on the {year} entry list?",
                      f"The engine listed for {name} that season was the {model}.")
                facts = dict(engineManufacturer=name, registeredEngine=model)
            corpus.put(f"{year}-season", year, "engineering", family, f"seasons/{year}/entrants.yml",
                       model, alternatives, es, en, facts, row["id"])


def registered_packages(db, corpus):
    entries = defaultdict(list)
    for row in db.execute("""SELECT DISTINCT s.year, c.id, c.name AS team, h.name AS chassis,
          m.name AS engine, m.id AS manufacturer
          FROM season_entrant_chassis s JOIN constructor c ON c.id=s.constructor_id
          JOIN chassis h ON h.id=s.chassis_id JOIN engine_manufacturer m ON m.id=s.engine_manufacturer_id
          JOIN season_constructor sc ON sc.year=s.year AND sc.constructor_id=c.id
          WHERE sc.total_race_starts > 0 ORDER BY s.year,c.id,h.name,m.name"""):
        entries[row["year"]].append(row)
    for year, rows in entries.items():
        by_chassis, by_team = defaultdict(set), defaultdict(set)
        for row in rows:
            by_chassis[row["team"], row["chassis"]].add(row["engine"])
            by_team[row["team"]].add(row["engine"])
        if year < 1958:
            continue
        ranked = sorted(rows, key=lambda r: corpus.rank(f"package:{year}:{r['id']}:{r['chassis']}"))
        seen = set()
        for row in ranked:
            team, code, maker = row["team"], row["chassis"], row["engine"]
            if team in seen or len(by_chassis[team, code]) != 1 or len(code) < 2:
                continue
            if maker.casefold() in (team + " " + code).casefold() or team.casefold() in maker.casefold():
                continue
            # A different engine used by the same constructor in another
            # chassis is a high-value distractor. Keep all alternatives in-year.
            alternatives = [(0 if r["engine"] in by_team[team] else 1, r["engine"]) for r in rows]
            if len({s for _, s in alternatives}) >= 4:
                corpus.put(f"{year}-season", year, "brands", "chassis-supplier", f"seasons/{year}/entrants.yml",
                           maker, alternatives,
                           (f"¿Con qué marca de motor se inscribió el {team} {code} en {year}?",
                            f"La inscripción de {year} combina el chasis {code} de {team} con motor {maker}."),
                           (f"Under which engine brand was the {team} {code} entered in {year}?",
                            f"The {year} entry pairs the {team} {code} chassis with a {maker} engine."),
                           dict(constructor=team, chassis=code, engineManufacturer=maker), row["id"])
                seen.add(team)


def engineering_questions(db, corpus):
    designation_questions(db, corpus)
    registered_packages(db, corpus)
    constructors = defaultdict(dict)
    for r in db.execute("""SELECT s.year, c.name, s.position_number AS pos, s.total_race_starts AS starts
              FROM season_constructor s JOIN constructor c ON c.id=s.constructor_id WHERE s.total_race_starts > 0
              ORDER BY s.year,c.name"""):
        constructors[r["year"]][r["name"]] = (r["pos"] or 25, r["starts"])
    equipment = defaultdict(lambda: defaultdict(set))
    queries = {
        "tyres": """SELECT a.year,c.name,m.name AS spec FROM season_entrant_tyre_manufacturer a
              JOIN constructor c ON c.id=a.constructor_id
              JOIN tyre_manufacturer m ON m.id=a.tyre_manufacturer_id""",
        "layout": """SELECT a.year,c.name,m.configuration AS spec FROM season_entrant_engine a
              JOIN constructor c ON c.id=a.constructor_id JOIN engine m ON m.id=a.engine_id""",
    }
    for kind, query in queries.items():
        for year, name, spec in db.execute(query + " ORDER BY 1,2,3"):
            if name in constructors[year] and year >= 1958:
                equipment[year, kind][name].add(spec)
    for (year, kind), teams in equipment.items():
        # Restrict to a single specification for the entire year, both
        # for the answer and for alternatives. Never use an unknown spec.
        unique = {name: next(iter(specs)) for name, specs in teams.items() if len(specs) == 1 and None not in specs}
        for spec in sorted(set(unique.values())):
            if kind == "layout" and not spec.startswith(("V", "H", "W")):
                continue
            subset = [team for team in unique if unique[team] == spec]
            answer = min(subset, key=lambda n: corpus.rank(f"{year}-{kind}-{spec}-{n}"))
            position, starts = constructors[year][answer]
            candidates = [(abs(p - position) + abs(s - starts) / 4, name)
                          for name, (p, s) in constructors[year].items()
                          if name in unique and unique[name] != spec]
            if len(candidates) < 3:
                continue
            if kind == "tyres":
                es = (f"Entre estos constructores, ¿cuál se inscribió con neumáticos {spec} en {year}?",
                      f"{answer} figura con {spec} como proveedor de neumáticos en las inscripciones de {year}.")
                en = (f"Which of these constructors was entered on {spec} tyres in {year}?",
                      f"{answer} listed {spec} as its tyre supplier in the {year} entry records.")
                facts = dict(constructor=answer, registeredTyres=spec)
            else:
                es = (f"¿Cuál de estos constructores figura con motor {spec} en las inscripciones de {year}?",
                      f"{answer} se inscribió con un motor de configuración {spec}.")
                en = (f"Which of these constructors appears with a {spec} engine on the {year} entry list?",
                      f"{answer} was entered with a {spec} engine that season.")
                facts = dict(constructor=answer, registeredEngineLayout=spec)
            category = "brands" if kind == "tyres" else "engineering"
            corpus.put(f"{year}-season", year, category, "equipment-" + kind, f"seasons/{year}/entrants.yml",
                       answer, candidates, es, en, facts, spec.lower())

"""Editorial corrections applied to a copy of the archived bilingual questions.

The raw v2026.23.0 snapshot stays reproducible. Cross-check grid slots against
the separate starting-grid table and handle rule, calendar and naming changes
before enrichment, training or inference. QUALITY.md gives sources and examples.
"""
from __future__ import annotations

from collections import defaultdict
from copy import deepcopy
from datetime import date
from hashlib import blake2b
import re

if __package__:
    from .careers import PLACES_ES
    from .circuits import venue
    from .races import rank_en
else:
    from careers import PLACES_ES
    from circuits import venue
    from races import rank_en


F1 = "https://www.formula1.com/en/"
INDY = "https://www.indycar.com/news/2014/05/5-24-indy-500-race-day-setup"
KYALAMI = "https://www.kyalamigrandprixcircuit.com/about-kyalami/"
MEXICO = F1 + "latest/article/how-the-mexico-city-grand-prix-became-formula-1s-ultimate-fiesta.6pheuHLRusNVvyXOPOD63S"
QUALIFYING = F1 + "latest/article/deciding-the-grid-a-history-of-f1-qualifying-formats.1oh1hemlnZ4x9rt2nff8vn"
PALMER = F1 + "results/1984/races/466/brazil/"
BIRA = "https://www.brooklandsmuseum.com/discover/our-history/brooklands-stories-prince-bira/"
SILVERSTONE = F1 + "results/1954/races/130/great-britain/fastest-laps"
DRIVER_TABLES = {
    "1967-germany": F1 + "results/1967/drivers/GUYLIG01/guy-ligier",
    "1969-germany": F1 + "results/1969/drivers/JEABEL01/jean-pierre-beltoise",
}
MONTHS = {
    "es": "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(),
    "en": "January February March April May June July August September October November December".split(),
}
EXONYMS = {
    **PLACES_ES, "Cairo": "El Cairo", "Kraków": "Cracovia", "Luxembourg": "Luxemburgo",
    "Marseille": "Marsella", "Modena": "Módena", "New York": "Nueva York", "Porto": "Oporto",
    "Rio de Janeiro": "Río de Janeiro", "Shanghai": "Shanghái", "Stockholm": "Estocolmo",
}
# The registered name can differ from the physical engine manufacturer.
BADGES = (
    {"Mercedes", "BWT Mercedes"}, {"Renault", "TAG Heuer"}, {"Mugen-Honda", "Honda"},
    {"Ford", "Cosworth", "European", "Fondmetal"}, {"Ferrari", "Acer", "Petronas"},
    {"Supertec", "Playlife", "Mecachrome"},
)
SINGULAR_BADGES = {"BWT Mercedes", "TAG Heuer", "Mugen-Honda", "European", "Fondmetal",
                   "Acer", "Petronas", "Playlife", "Supertec", "Mecachrome"}
LANGUAGES = ("es", "en")


def pool(row, lang="es"):
    return row[lang]["options"] + row[lang]["extras"]


def replace_pool(row, alternatives):
    """Use only for names rendered identically in both languages."""
    if pool(row) != pool(row, "en"):
        raise ValueError(f"{row['id']} needs translated options")
    labels = list(dict.fromkeys([pool(row)[0], *alternatives]))[:7]
    if len(labels) < 4:
        raise ValueError(f"{row['id']} has too few peers")
    for lang in LANGUAGES:
        row[lang]["options"] = labels[:4]
        row[lang]["extras"] = labels[4:]


def old_mexico(row):
    """The venue had a different name during the first championship visits."""
    name, replacement = "Hermanos Rodríguez", "Magdalena Mixhuca"
    changed = False
    for field in ("circuit", "previous", "following"):
        if row["facts"].get(field) == name:
            row["facts"][field] = replacement
            changed = True
    for lang in LANGUAGES:
        data = row[lang]
        for field in ("question", "explanation"):
            if name in data[field]:
                data[field] = data[field].replace(name, replacement)
                changed = True
        for field in ("options", "extras"):
            if name in data[field]:
                data[field] = [replacement if x == name else x for x in data[field]]
                changed = True
    if row["facts"].get("circuit") == replacement:
        row.setdefault("corroboration", MEXICO)
    return changed


class Reviewer:
    """One reviewer per build. The caller owns the verified SQLite connection."""

    def __init__(self, db):
        self.changes = {}
        self.calendar = defaultdict(list)
        self.tracks = defaultdict(dict)
        self.hosts = defaultdict(list)
        self.formats = {}
        self.unfinished = set()
        self.ties = set()
        self.splits = {}
        self.finishers = defaultdict(list)
        self.engines = defaultdict(set)
        for year, gp, badge in db.execute("""SELECT DISTINCT r.year,r.grand_prix_id,m.name
                FROM race_data a JOIN race r ON r.id=a.race_id
                JOIN engine_manufacturer m ON m.id=a.engine_manufacturer_id
                WHERE a.type='RACE_RESULT'"""):
            self.engines[f"{year}-{gp}"].add(badge)
        for record in db.execute("""SELECT r.year,r.round,r.grand_prix_id,r.circuit_id,
                c.name circuit,r.qualifying_format,r.course_length,r.turns,r.direction,r.circuit_type
                FROM race r JOIN circuit c ON c.id=r.circuit_id
                ORDER BY r.year,r.round"""):
            year, gp, style = record["year"], record["grand_prix_id"], record["qualifying_format"]
            self.formats[f"{year}-{gp}"] = style
            self.calendar[year].append(venue(record))
            self.hosts[gp].append((year, venue(record)))
            if year <= 1985:
                direction = record["direction"]
                if record["circuit_id"] == "indianapolis":
                    direction = "ANTI_CLOCKWISE"
                elif record["circuit_id"] == "kyalami":
                    direction = "CLOCKWISE"
                self.tracks[year][venue(record)] = (record["course_length"], record["turns"],
                                                    direction, record["circuit_type"])
        for year, gp, name in db.execute("""SELECT r.year,r.grand_prix_id,d.name FROM race_data a
                JOIN race r ON r.id=a.race_id JOIN driver d ON d.id=a.driver_id
                WHERE a.type='RACE_RESULT' AND a.position_number IS NOT NULL
                AND a.race_reason_retired IS NOT NULL"""):
            self.unfinished.add((f"{year}-{gp}", name))
        for year, gp in db.execute("""SELECT r.year,r.grand_prix_id FROM race r
                JOIN race_data a ON a.race_id=r.id AND a.type='QUALIFYING_RESULT' AND a.position_number=1
                JOIN race_data b ON b.race_id=r.id AND b.type=a.type AND b.position_number=2
                WHERE coalesce(a.qualifying_q3_millis,a.qualifying_time_millis)
                    = coalesce(b.qualifying_q3_millis,b.qualifying_time_millis)"""):
            self.ties.add(f"{year}-{gp}")
        self.birth = {}
        for name, birth, place, country, debut in db.execute("""SELECT d.name,d.date_of_birth,
                d.place_of_birth,d.country_of_birth_country_id,min(r.year) FROM driver d
                JOIN race_data a ON a.driver_id=d.id JOIN race r ON a.race_id=r.id
                WHERE d.total_race_starts>=10 AND d.date_of_birth IS NOT NULL
                AND d.place_of_birth IS NOT NULL AND a.type='RACE_RESULT'
                AND (a.position_number IS NOT NULL OR a.position_text IN ('NC','DSQ','DNF'))
                GROUP BY d.id ORDER BY d.id"""):
            self.birth[name] = date.fromisoformat(birth), place, country, debut
        # The result field can reflect a different list of starters than the
        # published grid. A numerical gain always uses the dedicated grid.
        gains = defaultdict(list)
        for year, gp, name, grid, old, finish in db.execute("""SELECT r.year,r.grand_prix_id,d.name,
                g.position_number,a.race_grid_position_number,a.position_number FROM race r
                JOIN race_data a ON r.id=a.race_id JOIN driver d ON d.id=a.driver_id
                LEFT JOIN race_data g ON a.race_id=g.race_id AND g.driver_id=a.driver_id
                     AND g.type='STARTING_GRID_POSITION'
                WHERE a.type='RACE_RESULT' AND a.position_number IS NOT NULL AND NOT a.race_shared_car
                ORDER BY r.id,a.position_number"""):
            event = f"{year}-{gp}"
            if old and grid != old:
                self.splits[event, name] = grid
            if grid:
                gains[event].append((grid-finish, name))
                self.finishers[event].append((name, grid, finish))
        self.untied = {}
        for event, field in gains.items():
            high = max(n for n, _ in field)
            names = [name for n, name in field if n == high]
            if len(names) == 1:
                self.untied[event] = names[0]

    def review(self, original):
        """Return a reviewed copy, or None if the question is excluded."""
        if "family" not in original:
            return deepcopy(original)
        row = deepcopy(original)
        family, event, year, facts = (row[k] for k in ("family", "event", "year", "facts"))
        es, en = row["es"], row["en"]
        reasons = []
        self.changes.pop(row["id"], None)

        def exclude(reason):
            self.changes[row["id"]] = ["exclude:" + reason]

        # Nearly all Indianapolis-only drivers in these questions have just
        # one plausible venue. Keep Indy race and grid data, not this giveaway.
        if event.endswith("-indianapolis") and family.startswith("maiden-"):
            return exclude("indy-only")
        if event == "1950-great-britain" and family == "championship-debut":
            return exclude("opening-grid")
        if family == "chassis-supplier":
            if year <= 1960 and facts["engineManufacturer"] in {"Offenhauser", "Novi"}:
                return exclude("indy-supplier")
            if facts["constructor"] == "Alfa Special":
                return exclude("supplier-in-stem")
            if facts["constructor"] == "De Tomaso":
                es["explanation"] = (f"De Tomaso inscribió en {year} el chasis {facts['chassis']} "
                                     f"con motor {facts['engineManufacturer']}.")
                reasons.append("constructor-name")
        if family in {"chassis-code", "engine-code"}:
            peers = [code for code in pool(row)[1:] if not re.search(r"19[5-9]\d|20[0-2]\d", code)]
            if len(peers) < 3:
                return exclude("year-in-code")
            if len(peers) < len(pool(row)) - 1:
                replace_pool(row, peers)
                reasons.append("year-in-code")
        if family == "largest-gain" and self.untied.get(event) != facts["driver"]:
            return exclude("grid-tie")
        if family in {"largest-gain", "midfield-recovery"} and (event, facts["driver"]) in self.splits:
            if event != "1984-brazil" or facts["driver"] != "Jonathan Palmer":
                return exclude("disputed-grid")
            self._palmer(row)
            reasons.append("published-grid")
        if family == "midfield-recovery":
            # A car that also gained places is more plausible than one that
            # dropped back, even if it qualified in the adjacent grid slot.
            grid, finish = facts["grid"], facts["finish"]
            priority = sorted(self.finishers[event],
                              key=lambda x: (x[1] <= x[2], abs(x[1]-grid) + abs(x[2]-finish), x[0]))
            if (any((event, name) in self.splits for name in pool(row)) or
                    any(name in pool(row)[1:4] and slot <= place for name,slot,place in priority)):
                replace_pool(row, (x[0] for x in priority))
                reasons.append("gain-peers")
        elif family == "largest-gain" and any((event, name) in self.splits for name in pool(row)):
            priority = sorted(self.finishers[event], key=lambda x: (x[2]-x[1], x[0]))
            replace_pool(row, (x[0] for x in priority))
            reasons.append("gain-peers")
        elif family in {"podium-grid", "pole-to-result"}:
            self._positions(row)
            reasons.append("position-order")
        elif family == "rotating-host":
            gp = event.split("-", 1)[1]
            if (len({track for _,track in self.hosts[gp]}) < 4 and
                    facts["round"] in (1, len(self.calendar[year]))):
                return exclude("duplicate-endpoint")
            reasons.append(self._rotate(row))
        elif family == "layout-profile":
            self._layout(row, reasons)
        elif family == "birthplace":
            reasons.append(self._birthplace(row))
        elif family == "qualifying-second":
            self._qualifying(row, reasons)
        elif family in {"podium-engine", "best-engine-driver", "chassis-supplier"}:
            self._badge(row, reasons)
        elif family in {"first-stop-early", "first-stop-late"}:
            self._pit(row)
            reasons.append("individual-stop")
        elif family == "last-scorer" and event in DRIVER_TABLES:
            row["corroboration"] = DRIVER_TABLES[event]
            es["explanation"] += " Los coches de Fórmula 2 también figuran en el orden de llegada, pero no optaban a los puntos del Mundial."
            en["explanation"] += " Formula 2 cars appeared in the same classification but were ineligible for World Championship points."
            reasons.append("mixed-class")
        elif family == "maiden-fastest" and event == "1954-great-britain":
            row["corroboration"] = SILVERSTONE
            facts["tiedDrivers"] = 7
            es["explanation"] += " Siete pilotos compartieron la vuelta rápida con un tiempo de 1:50."
            en["explanation"] += " Seven drivers shared the fastest lap at 1:50."
            reasons.append("shared-fastest")
        elif family == "calendar-puzzle" and "Indianapolis" in (facts["circuit"], facts["previous"], facts["following"]):
            es["question"] = (f"En el calendario del Mundial de {year}, ¿qué circuito figuraba justo "
                              f"después de {facts['previous']} y antes de {facts['following']}?")
            reasons.append("calendar-not-grid")

        if family in {"pole-to-result", "podium-grid"} and (event, facts.get("pole") or facts.get("driver")) in self.unfinished:
            self._classified(row)
            reasons.append("classified-retirement")
        if "standings" in facts and re.search(r"\d+,\d\d puntos", es["question"] + es["explanation"]):
            es["explanation"] += " Las fracciones se muestran redondeadas a centésimas."
            en["explanation"] += " Fractional scores are rounded to two decimal places."
            reasons.append("rounded-scores")
        if year <= 1970 and old_mexico(row):
            reasons.append("period-name")
        if reasons and row != original:
            self.changes[row["id"]] = reasons
        return row

    @staticmethod
    def _positions(row):
        # Always taking the three closest slots makes the answer almost
        # invariably an interior value. Preserve the same verified pool, vary
        # the side of the answer and keep a nearest neighbour in the top four.
        correct, *alternatives = pool(row)
        def distance(option):
            return abs(int(option[1:]) - int(correct[1:]))
        def key(option):
            return blake2b(f"{row['id']}|{option}".encode(), digest_size=8).digest()
        ranked = sorted(alternatives, key=key)
        near = min(ranked, key=distance)
        if not any(distance(option) == distance(near) for option in ranked[:3]):
            ranked.remove(near)
            ranked.insert(0, near)
        replace_pool(row, ranked)

    def _palmer(self, row):
        facts = row["facts"]
        slot = self.splits[row["event"], facts["driver"]]
        if (slot, facts["finish"]) != (26, 8):
            raise ValueError(f"Unexpected grid for {row['id']}")
        facts["grid"] = slot
        facts["gain" if row["family"] == "midfield-recovery" else "largestNetGain"] = slot - facts["finish"]
        row["source"], row["corroboration"] = PALMER + "starting-grid", PALMER + "race-result"
        if row["family"] == "midfield-recovery":
            row["es"]["question"] = "En el GP de Brasil de 1984, ¿qué piloto pasó del 26.º puesto de la parrilla al octavo de la clasificación final?"
            row["en"]["question"] = "Who went from 26th on the grid to eighth in the final classification of the 1984 Brazilian GP?"
        row["es"]["explanation"] = "Jonathan Palmer figuraba en P26 en la parrilla oficial. Su RAM acabó en P8, una ganancia neta de 18 puestos."
        row["en"]["explanation"] = "Jonathan Palmer was P26 on the official starting grid. His RAM was classified P8, a net gain of 18 places."

    def _rotate(self, row):
        year, facts = row["year"], row["facts"]
        rd = facts["round"]
        gp = row["event"].split("-", 1)[1]
        dates = self.hosts[gp]
        # Never offer unrelated countries next to a single obvious national
        # venue. For less itinerant GPs ask about the calendar slot instead.
        if len({track for _, track in dates}) >= 4:
            historical = sorted(dates, key=lambda event: abs(event[0] - year))
            replace_pool(row, (name for _, name in historical))
            return "historical-hosts"
        calendar = self.calendar[year]
        if calendar[rd-1] != facts["circuit"]:
            raise ValueError(f"Wrong round in {row['id']}")
        neighbours = sorted(enumerate(calendar, 1), key=lambda x: abs(x[0] - rd))
        replace_pool(row, (name for _, name in neighbours))
        es, en = row["es"], row["en"]
        es["question"] = f"¿En qué circuito se disputó la ronda {rd} del Mundial de {year}?"
        en["question"] = f"Which circuit hosted round {rd} of the {year} World Championship?"
        es["explanation"] = (f"La ronda {rd} fue {facts['race']['es']}, en {facts['circuit']}. "
                             f"El trazado medía {facts['lapMetres']} m.")
        en["explanation"] = (f"Round {rd} was {facts['race']['en']} at {facts['circuit']}. "
                             f"The lap measured {facts['lapMetres']} m.")
        facts["identifyBy"] = "round"
        return "calendar-round"

    def _layout(self, row, reasons):
        facts = row["facts"]
        track, season = facts["circuit"], row["year"]
        tracks = self.tracks.get(season)
        if tracks and ("Indianapolis" in tracks or "Kyalami" in tracks):
            length, turns, direction, kind = tracks[track]

            def cost(name):
                km, corners, sense, circuit_type = tracks[name]
                return (round(1000 * abs(km-length)) + 75*abs(corners-turns)
                        + 350*(sense != direction) + 250*(kind != circuit_type))

            choices = pool(row)[1:]
            ordered = sorted(choices, key=cost)
            if ordered != choices:
                replace_pool(row, ordered)
                reasons.append("layout-peers")
        if track == "Indianapolis" and season <= 1960:
            clockwise = False
            row["corroboration"] = INDY
            row["es"]["explanation"] = (f"Las 500 Millas de Indianápolis de {season} se disputaron en el óvalo de "
                                        f"Indianapolis, con cuatro curvas a la izquierda y {facts['lapMetres']} m por vuelta.")
        elif track == "Kyalami" and season < 1989:
            clockwise = True
            row["corroboration"] = KYALAMI
            row["es"]["explanation"] += " El circuito original se recorría en sentido horario hasta su remodelación."
            row["en"]["explanation"] += " The original circuit ran clockwise until it was rebuilt."
        else:
            return
        facts["direction"] = "CLOCKWISE" if clockwise else "ANTI_CLOCKWISE"
        sense_es = "horario" if clockwise else "antihorario"
        sense_en = "clockwise" if clockwise else "anti-clockwise"
        row["es"]["question"] = (f"¿Qué circuito del Mundial de {season} tenía {facts['turns']} curvas "
                                 f"y una vuelta de {facts['lapMetres']} m en sentido {sense_es}?")
        row["en"]["question"] = (f"Which circuit on the {season} calendar had {facts['turns']} turns "
                                 f"on a {facts['lapMetres']} m {sense_en} lap?")
        reasons.append("historical-direction")

    def _birthplace(self, row):
        facts = row["facts"]
        driver = facts["driver"]
        birthday, place, country, first = self.birth[driver]
        if birthday.isoformat() != facts["birthDate"] or first != facts["firstStartYear"]:
            raise ValueError(f"Inconsistent driver profile {row['id']}")
        if driver == "Birabongse Bhanudej":
            place = facts["birthplace"] = "Bangkok"
            row["corroboration"] = BIRA
        local = []
        temporal = []
        for name, (born, town, origin, debut) in self.birth.items():
            years = abs(birthday.year - born.year)
            seasons = abs(first - debut)
            if name == driver or born == birthday or years > 7 or seasons > 8:
                continue
            if country and country == origin and town != place:
                local.append((years + seasons, years, name))
            temporal.append((3 * seasons + years, years, name))
        # Never use the town as a hint when only one option is from its
        # country or when it literally supplies the surname (Stefano Modena).
        city_hint = len(local) >= 3 and place.casefold() not in driver.casefold()
        es, en = row["es"], row["en"]
        replace_pool(row, (n for _, _, n in sorted(local if city_hint else temporal)))
        day, month, year = birthday.day, birthday.month, birthday.year
        date_es = f"{day} de {MONTHS['es'][month-1]} de {year}"
        date_en = f"{day} {MONTHS['en'][month-1]} {year}"
        town = EXONYMS.get(place, place)
        if city_hint:
            es["question"] = f"¿Cuál de estos pilotos nació en {town} el {date_es}?"
            en["question"] = f"Which of these drivers was born in {place} on {date_en}?"
        else:
            es["question"] = f"¿Qué piloto nació el {date_es} y disputó su primera carrera del Mundial en {first}?"
            en["question"] = f"Which driver was born on {date_en} and made their first World Championship race start in {first}?"
            facts["identifyBy"] = "birthDateAndFirstStartYear"
        es["explanation"] = (f"{driver} nació en {town} el {date_es}. "
                             f"Su primera salida en una prueba del Mundial llegó en {first}.")
        en["explanation"] = (f"{driver} was born in {place} on {date_en}. "
                             f"Their first World Championship race start came in {first}.")
        return "birth-peers" if city_hint else "birth-date-and-start"

    def _qualifying(self, row, reasons):
        event, facts = row["event"], row["facts"]
        style = self.formats[event]
        first, second = facts["first"], facts["second"]
        race_es, race_en = facts["race"]["es"], facts["race"]["en"]
        es, en = row["es"], row["en"]
        if style == "AGGREGATE":
            es["question"] = f"En {race_es}, ¿quién quedó segundo tras {first} al sumar los tiempos de las dos tandas clasificatorias?"
            en["question"] = f"Who placed second behind {first} on aggregate across both qualifying sessions at {race_en}?"
            es["explanation"] = f"{second} fue segundo con {facts['secondConstructor']}. Sus dos tiempos sumaron {facts['secondTime']}."
            en["explanation"] = f"{second} ranked second for {facts['secondConstructor']} with an aggregate time of {facts['secondTime']}."
            row["corroboration"] = QUALIFYING
            facts["qualifyingFormat"] = style
            reasons.append("aggregate")
        elif style == "SPRINT_RACE":
            es["question"] = f"En {race_es}, ¿quién figuró segundo tras {first} en el resultado oficial de la clasificación del viernes previa al sprint?"
            en["question"] = f"Who was officially classified second behind {first} in Friday qualifying before the sprint at {race_en}?"
            facts["qualifyingFormat"] = style
            reasons.append("pre-sprint")
        elif style in {"TWO_SESSION", "FOUR_LAPS"} or event in self.ties:
            es["question"] = f"En {race_es}, ¿qué piloto figuró segundo tras {first} en la clasificación oficial para la carrera?"
            en["question"] = f"Who was officially ranked second behind {first} in qualifying for {race_en}?"
            if style == "FOUR_LAPS":
                es["explanation"] = f"{second} quedó segundo con {facts['secondConstructor']}, con {facts['secondTime']} en cuatro vueltas."
                en["explanation"] = f"{second} placed second for {facts['secondConstructor']} in {facts['secondTime']} over four laps."
            facts["qualifyingFormat"] = style
            reasons.append("qualifying-order")
        if event in self.ties:
            es["explanation"] += " Los dos primeros marcaron el mismo tiempo."
            en["explanation"] += " The top two set the same time."
            facts["tiedTimes"] = True
            reasons.append("qualifying-tie")

    def _badge(self, row, reasons):
        f, facts = row["family"], row["facts"]
        badge = facts.get("engine") or facts.get("engineManufacturer") or facts.get("supplier")
        options = self.engines[row["event"]] if f == "best-engine-driver" else set(pool(row))
        if badge not in SINGULAR_BADGES and not any(badge in group and len(group & options) > 1 for group in BADGES):
            return
        es, en = row["es"], row["en"]
        if f == "podium-engine":
            es["question"] = (f"¿Bajo qué marca de motor figura el coche con el que {facts['driver']} "
                              f"subió al podio en {facts['race']['es']}?")
            en["question"] = (f"Which engine brand was listed for the car that took {facts['driver']} "
                              f"to the podium at {facts['race']['en']}?")
            es["explanation"] = (f"El {facts['constructor']} de {facts['driver']} figura con motor {badge} "
                                 f"en la clasificación oficial, en P{facts['finish']}.")
            en["explanation"] = (f"The results list {facts['driver']} in P{facts['finish']} for "
                                 f"{facts['constructor']} with the engine badged {badge}.")
        elif f == "best-engine-driver":
            es["question"] = f"En {facts['race']['es']}, ¿quién quedó primero entre los pilotos cuyo motor figura inscrito como {badge}?"
            en["question"] = f"Who placed highest among drivers with engines entered under the {badge} name at {facts['race']['en']}?"
        else:
            es["question"] = (f"¿Qué nombre figura en la inscripción del {facts['constructor']} {facts['chassis']} "
                              f"de {row['year']} como marca del motor?")
            en["question"] = (f"Which engine badge appears on the {row['year']} entry list for the "
                              f"{facts['constructor']} {facts['chassis']}?")
        if badge == "TAG Heuer":
            row["corroboration"] = F1 + "latest/article/red-bull-and-tag-heuer-extend-engine-naming-partnership.37dnjbA2VWSMgUlN7E1bYL"
            es["explanation"] += " El motor de origen Renault se inscribió bajo la marca TAG Heuer."
            en["explanation"] += " Renault supplied the engine under the TAG Heuer name."
        facts["engineLabel"] = "registered"
        reasons.append("registered-engine")

    @staticmethod
    def _pit(row):
        facts = row["facts"]
        driver, team, lap = facts["driver"], facts["constructor"], facts["firstStopLap"]
        if facts["timing"] == "latest":
            row["es"]["question"] = (f"En {facts['race']['es']}, ¿quién fue el último en hacer su primera "
                                     "parada entre los pilotos que entraron en boxes?")
        row["en"]["explanation"] = f"{driver} made their first recorded pit stop on lap {lap} in the {team}."

    @staticmethod
    def _classified(row):
        facts = row["facts"]
        race_es, race_en = facts["race"]["es"], facts["race"]["en"]
        name = facts.get("pole") or facts["driver"]
        es, en = row["es"], row["en"]
        if row["family"] == "pole-to-result":
            position = facts["finish"]
            es["question"] = f"¿Qué puesto oficial obtuvo {name}, autor de la pole, en {race_es}?"
            en["question"] = f"Where was pole winner {name} officially classified at {race_en}?"
            es["explanation"] = f"{name} figura en {position} con {facts['constructor']} tras completar {facts['laps']} vueltas."
            en["explanation"] = f"{name} was classified {position} for {facts['constructor']} after completing {facts['laps']} laps."
        else:
            finish, start = facts["finish"], facts["grid"]
            es["question"] = f"{name} figura en P{finish} en el resultado oficial de {race_es}. ¿Qué puesto tenía en la parrilla?"
            en["question"] = f"{name} was classified P{finish} at {race_en}. What was their grid position?"
            es["explanation"] = f"{name} salió desde P{start} con {facts['constructor']} y figura en P{finish} en el resultado."
            en["explanation"] = f"{name} was P{start} on the grid for {facts['constructor']} and was classified P{finish}."

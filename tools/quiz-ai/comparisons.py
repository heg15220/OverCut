"""Explain the chosen near miss using the exact same table as the question.

Skip ambiguous shared drives, duplicate team labels and unclassified entries.
Player-facing notes are for the post-answer view only. Numeric observations
from the same rows also supervise the model's separate distractor task.
"""
from functools import lru_cache
import hashlib
import sqlite3

from quiz_data import LANGUAGES, pool

from history.build import DB_HASH as DB_SHA

SESSIONS = {
    "race-results": ("RACE_RESULT","en la clasificación final","in the final classification"),
    "sprint-race-results": ("SPRINT_RACE_RESULT","en el sprint","in the sprint"),
    "starting-grid-positions": ("STARTING_GRID_POSITION","en la parrilla","on the grid"),
    "qualifying-results": ("QUALIFYING_RESULT","en la clasificación","in qualifying"),
    "pre-qualifying-results": ("PRE_QUALIFYING_RESULT","en la preclasificación","in pre-qualifying"),
    "qualifying-1-results": ("QUALIFYING_1_RESULT","en la primera sesión de clasificación","in first qualifying"),
    "sprint-qualifying-results": ("SPRINT_QUALIFYING_RESULT","en la clasificación del sprint","in sprint qualifying"),
    "free-practice-1-results": ("FREE_PRACTICE_1_RESULT","en los primeros libres","in first practice"),
    "warming-up-results": ("WARMING_UP_RESULT","en el warm-up","in the warm-up"),
    "fastest-laps": ("FASTEST_LAP","en la tabla de vueltas rápidas","in the fastest laps table"),
    "driver-of-the-day-results": ("DRIVER_OF_THE_DAY_RESULT","en la votación de piloto del día","in the Driver of the Day poll"),
    "pit-stops": ("PIT_STOP","",""),
}


class Evidence:
    def __init__(self, path):
        if hashlib.sha256(path.read_bytes()).hexdigest() != DB_SHA:
            raise ValueError(f"Expected F1DB v2026.23.0 at {path}")
        self.db = sqlite3.connect(path.resolve().as_uri()+"?mode=ro&immutable=1",uri=True)
        self.db.row_factory = sqlite3.Row
        self.races = {(r["year"],r["round"]):r["id"] for r in self.db.execute("SELECT id,year,round FROM race")}

    @lru_cache(maxsize=24)
    def session(self, race_id, session):
        return list(self.db.execute("""SELECT d.name driver, c.name team, a.driver_number number,
            a.race_grid_position_number grid, m.name engine,
            a.position_number pos, a.race_shared_car shared, a.fastest_lap_time lap_time,
            a.pit_stop_lap lap, a.pit_stop_stop stop_no, a.qualifying_q1 q1, a.qualifying_q2 q2,
            a.qualifying_q1_millis q1_ms, a.qualifying_q2_millis q2_ms
            FROM race_data a JOIN driver d ON d.id=a.driver_id JOIN constructor c ON c.id=a.constructor_id
            LEFT JOIN engine_manufacturer m ON m.id=a.engine_manufacturer_id
            WHERE a.race_id=? AND a.type=? ORDER BY a.position_display_order""",(race_id,session)))

    @lru_cache(maxsize=24)
    def standings(self, group, scope, key):
        if group not in ("driver","constructor") or scope not in ("race","season"):
            raise ValueError((group,scope))
        field = "race_id" if scope=="race" else "year"
        return list(self.db.execute(f"""SELECT n.name label, s.points, s.position_number pos
            FROM {scope}_{group}_standing s JOIN {group} n ON n.id=s.{group}_id
            WHERE s.{field}=?""",(key,)))

    def close(self):
        self.standings.cache_clear()
        self.session.cache_clear()
        self.db.close()

    def compare(self, row, name):
        family, facts = row["family"],row["facts"]
        race_id = self.races.get((row["year"],facts.get("round")))
        if "standings" in facts:
            table = self.standings(facts["standings"],"race" if race_id else "season",race_id or row["year"])
            places = [r for r in table if r["label"]==name]
            if len(places)!=1 or not places[0]["pos"] or places[0]["points"] is None:
                return None
            pos,points = places[0]["pos"],places[0]["points"]
            if points!=int(points) and round(points,2)!=points:
                return None
            return (f"{name} figuraba en P{pos} con {str(points).replace('.',',')} "
                    f"{'punto' if points==1 else 'puntos'}.",
                    f"{name} ranked P{pos} with {points} {'point' if points==1 else 'points'}.", [pos])
        session = facts.get("session")
        if not race_id or session not in SESSIONS:
            return None
        kind,es,en = SESSIONS[session]
        table = self.session(race_id,kind)
        if family=="podium-engine":
            # Several constructors may share a supplier. Use the closest car
            # with this badge, not the manufacturer's own works team.
            entries = [r for r in table if r["engine"]==name and r["pos"] and not r["shared"]]
            if not entries:
                return None
            nearest = min(entries,key=lambda r:abs(r["pos"]-facts["finish"]))
            pos,driver = nearest["pos"],nearest["driver"]
            return (f"{driver} figuraba en P{pos} con motor inscrito como {name}.",
                    f"{driver} was P{pos} with an engine entered under the {name} name.", [pos])
        if family in ("two-car-result","third-constructor","fastest-lap-constructor"):
            entries = [r for r in table if r["team"]==name and r["pos"]]
            if not entries or any(r["shared"] for r in entries):
                return None
            best = min(entries,key=lambda r:r["pos"])
            driver,pos = best["driver"],best["pos"]
            if family=="two-car-result":
                positions = sorted({r["pos"] for r in entries})
                places = ", ".join(f"P{x}" for x in positions)
                return (f"Posiciones de {name} en la clasificación final — {places}.",
                        f"Classified finishes for {name} — {places}.", positions)
            if family=="fastest-lap-constructor":
                return (f"El mejor tiempo de {name} lo marcó {driver}, P{pos} en la tabla de vueltas rápidas.",
                        f"{driver} set the best lap for {name}, P{pos} in the fastest laps table.", [pos])
            return (f"El primer coche de {name} fue el de {driver}, en P{pos}.",
                    f"The highest-placed {name} was {driver} in P{pos}.", [pos])
        entries = [r for r in table if r["driver"]==name]
        if kind=="PIT_STOP":
            if not entries or any(not r["lap"] or not r["stop_no"] for r in entries):
                return None
            sequence = [r["lap"] for r in sorted(entries,key=lambda r:r["stop_no"])]
            laps = ", ".join(map(str,sequence))
            return (f"Paso por boxes de {name} en la vuelta {laps}." if len(entries)==1 else
                    f"Pasos por boxes de {name} en las vueltas {laps}.",
                    f"{name} pitted on {'lap' if len(entries)==1 else 'laps'} {laps}.",
                    sequence if family=="pit-sequence" else sequence[:1])
        if len(entries)!=1 or entries[0]["shared"] or not entries[0]["pos"]:
            return None
        r = entries[0]
        if family in ("midfield-recovery","largest-gain"):
            if not r["grid"]:
                return None
            grid = [s["pos"] for s in self.session(race_id,"STARTING_GRID_POSITION") if s["driver"]==name]
            if grid != [r["grid"]]:
                return None
            return (f"{name} pasó de P{r['grid']} a P{r['pos']} con {r['team']}.",
                    f"{name} went from P{r['grid']} to P{r['pos']} for {r['team']}.",
                    [r["grid"],r["pos"]] if family=="midfield-recovery" else [r["grid"]-r["pos"]])
        if family=="car-number" and r["number"]:
            return (f"{name} llevaba el dorsal {r['number']} con {r['team']}.",
                    f"{name} raced with number {r['number']} for {r['team']}.", [r["pos"]])
        if family in ("q1-leader","q2-leader"):
            segment = family[:2]
            time = r[segment]
            if time and r[segment+"_ms"]:
                return (f"El registro de {name} en {segment.upper()} fue de {time}.",
                        f"{name} set a {time} in {segment.upper()}.", [r[segment+"_ms"]])
            return None
        if kind=="FASTEST_LAP" and r["lap_time"]:
            return (f"La mejor vuelta de {name} fue de {r['lap_time']}, P{r['pos']} en esa tabla.",
                    f"{name} recorded a personal best of {r['lap_time']}, P{r['pos']} in that table.", [r["pos"]])
        return (f"{name} figuraba en P{r['pos']} {es} con {r['team']}.",
                f"{name} was P{r['pos']} {en} for {r['team']}.", [r["pos"]])

    def enrich(self,row):
        if "facts" not in row:
            return
        # A driver's name and year can give away the team or engine without
        # knowing anything about the race. Keep the driver for the explanation.
        facts = row["facts"]
        if row["family"]=="fastest-lap-constructor":
            row["es"]["question"] = (f"¿Qué constructor se llevó la vuelta rápida de carrera "
                                     f"en {facts['race']['es']} con un tiempo de {facts['time']}?")
            row["en"]["question"] = (f"Which constructor set the fastest race lap at "
                                     f"{facts['race']['en']} with a time of {facts['time']}?")
        elif row["family"]=="podium-engine":
            pos = facts["finish"]
            row["es"]["question"] = (f"En {facts['race']['es']}, ¿qué marca de motor figura en los resultados "
                                     f"para el monoplaza clasificado en P{pos}?")
            row["en"]["question"] = (f"Which engine brand was listed for the car classified "
                                     f"in P{pos} at {facts['race']['en']}?")
        alternatives = []
        for es,en in list(zip(pool(row,"es"),pool(row,"en"),strict=True))[1:]:
            alternatives.append(self.compare(row,es) if es==en else None)
        if any(alternatives):
            for i,lang in enumerate(LANGUAGES):
                row[lang]["alternatives"] = [pair[i] if pair else "" for pair in alternatives]
        if len(alternatives)<=3 or not all(alternatives):
            return
        reference = self.compare(row,row["en"]["options"][0])
        if not reference:
            return
        # Training-only scores. Never pass the order or the target to a
        # player, or feed a pre-ranked table into question generation.
        row["observations"] = [reference[2]] + [a[2] for a in alternatives]

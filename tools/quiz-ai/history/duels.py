"""Harder race-weekend questions that require combining two or more facts."""
from __future__ import annotations

from collections import Counter, defaultdict

if __package__:
    from .races import classified, peers, single
else:
    from races import classified, peers, single


PROBLEMS = {
    "Engine": ("el motor", "engine"), "Gearbox": ("la caja de cambios", "gearbox"),
    "Electrical": ("el sistema eléctrico", "electrical system"), "Brakes": ("los frenos", "brakes"),
    "Clutch": ("el embrague", "clutch"), "Hydraulics": ("el sistema hidráulico", "hydraulics"),
    "Turbo": ("el turbo", "turbo"), "Fuel system": ("el sistema de combustible", "fuel system"),
    "Ignition": ("el encendido", "ignition"), "Throttle": ("el acelerador", "throttle"),
    "Transmission": ("la transmisión", "transmission"), "Differential": ("el diferencial", "differential"),
    "Fuel pump": ("la bomba de combustible", "fuel pump"), "Steering": ("la dirección", "steering"),
    "Radiator": ("el radiador", "radiator"), "Alternator": ("el alternador", "alternator"),
    "Exhaust": ("el escape", "exhaust"), "Oil pressure": ("la presión de aceite", "oil pressure"),
    "Power unit": ("la unidad de potencia", "power unit"), "Injection": ("la inyección", "injection system"),
}


def retirements(put, race, data, es, en, corpus):
    # A retirement attributed to one component is not a diagnosis of the
    # underlying cause. Ask only for the published classification label.
    rows = data["RACE_RESULT"]
    if any(r["shared"] for r in rows):
        return
    drivers = [r for r in rows if r["position_text"] == "DNF" and r["race_reason_retired"] in PROBLEMS
               and r["race_laps"] and r["race_laps"] >= 2]
    distinct = Counter(r["race_reason_retired"] for r in drivers)
    if len(distinct) >= 4:
        row = min(drivers, key=lambda r: corpus.rank(f"failure:{race['id']}:{r['driver']}"))
        cause = PROBLEMS[row["race_reason_retired"]]
        candidates = [(abs(row["race_laps"] - r["race_laps"]), PROBLEMS[r["race_reason_retired"]]) for r in drivers]
        # Avoid semantically overlapping component labels as negative options.
        groups = [("Engine", "Power unit", "Turbo", "Exhaust", "Oil pressure", "Radiator"),
                  ("Transmission", "Gearbox", "Clutch", "Differential"), ("Fuel system", "Fuel pump", "Injection"),
                  ("Electrical", "Alternator", "Ignition")]
        exclude = {PROBLEMS[x] for group in groups if row["race_reason_retired"] in group for x in group}
        candidates = [c for c in candidates if c[1] not in exclude]
        if len(set(c[1] for c in candidates if c[1] != cause)) >= 3:
            put("engineering", "retirement-component", "race-results", cause, candidates,
                (f"¿Qué elemento señala la ficha de resultados para explicar el abandono de {row['driver']} en {es}?",
                 f"La ficha de resultados atribuye el abandono de {row['driver']} a un problema con {cause[0]} tras {row['race_laps']} vueltas."),
                (f"Which component is listed as the reason for the retirement of {row['driver']} at {en}?",
                 f"The results list a problem with the {cause[1]} in the {row['team']} after {row['race_laps']} laps for {row['driver']}."),
                driver=row["driver"], constructor=row["team"], completedLaps=row["race_laps"],
                recordedIssue={"es":cause[0], "en":cause[1]})


def pit_stops(put, race, data, es, en, corpus):
    rows = data["PIT_STOP"]
    if len(rows) < 4:
        return
    by_driver = defaultdict(list)
    for row in rows:
        by_driver[row["driver"]].append(row)
    first = [r for r in rows if r["pit_stop_stop"] == 1 and r["pit_stop_lap"]]
    if len(first) < 4:
        return
    for earliest, chooser in [(True, min), (False, max)]:
        lap = chooser(r["pit_stop_lap"] for r in first)
        target = single(first, lambda r:r["pit_stop_lap"] == lap)
        if not target:
            continue
        if earliest:
            q_es = f"¿Quién fue el primero en registrar una parada en boxes en {es}?"
            q_en = f"Who was first to record a pit stop at {en}?"
        else:
            q_es = f"En {es}, ¿quién retrasó más su primera parada entre los pilotos que pasaron por boxes?"
            q_en = f"Of the drivers who recorded a pit stop at {en}, who left their first stop until the latest lap?"
        put("races", "first-stop-early" if earliest else "first-stop-late", "pit-stops",
            target["driver"], peers(first, target, metric="pit_stop_lap"),
            (q_es, f"{target['driver']} registró su primera parada en la vuelta {lap} con {target['team']}."),
            (q_en, f"{target['driver']} made the first stop for their {target['team']} on lap {lap}."),
            driver=target["driver"], constructor=target["team"], firstStopLap=lap, timing="earliest" if earliest else "latest")
    sequences = {}
    teams = {}
    for driver, stops in by_driver.items():
        stops.sort(key=lambda r:r["pit_stop_stop"] or 0)
        if len(stops) not in (2, 3) or [r["pit_stop_stop"] for r in stops] != list(range(1, len(stops)+1)):
            continue
        seq = tuple(r["pit_stop_lap"] for r in stops)
        if all(seq) and list(seq) == sorted(set(seq)):
            sequences[driver] = seq
            teams[driver] = stops[0]["team"]
    counts = Counter(sequences.values())
    unique = [driver for driver, seq in sequences.items() if counts[seq] == 1]
    if unique:
        target = min(unique, key=lambda n: corpus.rank(f"pit:{race['id']}:{n}"))
        laps = sequences[target]
        candidates = [(sum(abs(a-b) for a,b in zip(laps,seq)), driver)
                      for driver, seq in sequences.items() if len(seq)==len(laps)]
        if len(candidates) >= 4:
            prefix = ", ".join(map(str, laps[:-1]))
            put("races", "pit-sequence", "pit-stops", target, candidates,
                (f"En {es}, ¿qué piloto registró sus {len(laps)} paradas en las vueltas {prefix} y {laps[-1]}?",
                 f"Esa fue la secuencia de {target} con {teams[target]}. La primera parada llegó en el giro {laps[0]}."),
                (f"At {en}, who made all {len(laps)} of their pit stops on laps {prefix} and {laps[-1]}?",
                 f"That was the sequence for {target} in the {teams[target]}, starting on lap {laps[0]}."),
                driver=target, constructor=teams[target], pitLaps=list(laps))


def qualifying_duels(put, race, data, es, en, corpus):
    # Differentiate session classification from pole credit and starting grid.
    for key, source, tag_es, tag_en in (
        ("PRE_QUALIFYING_RESULT", "pre-qualifying-results", "la preclasificación", "pre-qualifying"),
        ("QUALIFYING_1_RESULT", "qualifying-1-results", "la primera sesión clasificatoria", "the first qualifying session"),
        ("SPRINT_QUALIFYING_RESULT", "sprint-qualifying-results", "la clasificación del sprint", "sprint qualifying"),
    ):
        rows = classified(data[key])
        target = single(rows, lambda r:r["pos"] == 1)
        if not target:
            continue
        time = target["qualifying_time"] or target["qualifying_q3"]
        if not time:
            continue
        put("qualifying", source.removesuffix("-results"), source, target["driver"], peers(rows, target),
            (f"¿Qué piloto encabezó {tag_es} en {es}?",
             f"{target['driver']} fue primero con {target['team']} gracias a un registro de {time}."),
            (f"Who topped {tag_en} at {en}?",
             f"{target['driver']} placed first for {target['team']} with a time of {time}."),
            first=target["driver"], time=time, constructor=target["team"])
    if race["year"] < 2006:
        return
    rows = data["QUALIFYING_RESULT"]
    overall = single(rows, lambda r:r["pos"] == 1)
    if not overall:
        return
    for segment in ("Q1", "Q2"):
        field = "qualifying_" + segment.lower()
        metric = field + "_millis"
        timed = sorted((r for r in rows if r[metric] and r[field]), key=lambda r:r[metric])
        if len(timed) < 5 or timed[0][metric] == timed[1][metric]:
            continue
        target = timed[0]
        if not target["pos"] or target["driver"] == overall["driver"]:
            continue
        name, other = target["driver"], overall["driver"]
        put("qualifying", f"{segment.lower()}-leader", "qualifying-results", name, peers(timed,target,metric=metric),
            (f"En {es}, {other} terminó primero en la clasificación. ¿Quién había liderado la {segment}?",
             f"{name} fue el más rápido de la {segment} con {target[field]} y acabó la clasificación en P{target['pos']}."),
            (f"{other} ended qualifying on top at {en}. Who had been fastest in {segment}?",
             f"{name} led {segment} in {target[field]} and ended qualifying in P{target['pos']}."),
            qualifyingFirst=other, segment=segment, fastest=name, time=target[field], finalQualifying=target["pos"])


def result_duels(put, race, data, es, en, corpus):
    raw = data["RACE_RESULT"]
    rows = classified(raw)
    if len(rows) < 4 or any(r["shared"] for r in raw) or len({r["pos"] for r in rows}) != len(rows):
        return
    # Use official gaps including penalties. Do not equate this with the order at the flag.
    pairs = []
    for left, right in zip(rows, rows[1:]):
        interval = right["race_interval_millis"]
        if (right["pos"] == left["pos"] + 1 and interval and 0 < interval <= 1500
                and left["race_laps"] == right["race_laps"] and left["pos"] >= 2
                and left["race_time_millis"] and right["race_time_millis"]
                and right["race_time_millis"] - left["race_time_millis"] == interval):
            pairs.append((interval, left, right))
    if pairs:
        interval, left, right = min(pairs, key=lambda pair: pair[0])
        a, b = left["driver"], right["driver"]
        gap = f"{interval/1000:.3f}"
        put("races", "narrow-gap", "race-results", a, peers(rows,left),
            (f"Según la clasificación final, ¿quién quedó justo delante de {b} por apenas {gap.replace('.', ',')} s en {es}?",
             f"{a} figura en P{left['pos']} y {b} en P{right['pos']}, separados por {interval} milésimas."),
            (f"Who was classified immediately ahead of {b} by just {gap} s at {en}?",
             f"{a} was P{left['pos']} ahead of {b} in P{right['pos']}, with {interval} milliseconds between them."),
            ahead=a, behind=b, intervalMs=interval, places=[left["pos"],right["pos"]])
    winner = single(rows, lambda r:r["pos"] == 1)
    grid = classified(data["STARTING_GRID_POSITION"])
    slots = {r["driver"]: r["pos"] for r in grid}
    podium = [r for r in rows if r["pos"] <= 3 and r["race_grid"] and slots.get(r["driver"]) == r["race_grid"]]
    if podium and len(slots) == len(grid) and len({r["pos"] for r in grid}) == len(grid):
        target = min(podium, key=lambda r: corpus.rank(f"podium-slot:{race['id']}:{r['driver']}"))
        start, finish, driver = target["race_grid"], target["pos"], target["driver"]
        candidates = [(abs(r["pos"] - start), f"P{r['pos']}") for r in grid]
        put("races", "podium-grid", "race-results", f"P{start}", candidates,
            (f"{driver} terminó en P{finish} en {es}. ¿Qué puesto tenía en la parrilla?",
             f"{driver} figuraba en P{start} con {target['team']} y terminó la carrera en P{finish}."),
            (f"{driver} finished P{finish} at {en}. Which grid slot did that driver occupy?",
             f"{driver} was P{start} on the grid for {target['team']} and finished P{finish}."),
            driver=driver, grid=start, finish=finish, constructor=target["team"])
    if winner and winner["race_laps"]:
        laps = winner["race_laps"]
        same = [r for r in rows if r["race_laps"] == laps]
        if len(same) >= 3 and len(rows) > len(same) and rows[:len(same)] == same and all(r["race_laps"] for r in rows):
            target = same[-1]
            put("races", "lead-lap-cut", "race-results", target["driver"], peers(rows,target),
                (f"¿Quién fue el último clasificado que completó tantas vueltas como el ganador en {es}?",
                 f"{target['driver']} quedó en P{target['pos']} con {laps} vueltas. El siguiente clasificado completó {rows[len(same)]['race_laps']}."),
                (f"Who was the lowest-ranked driver to complete the same number of laps as the winner at {en}?",
                 f"{target['driver']} was P{target['pos']} on {laps} laps. The next classified driver completed {rows[len(same)]['race_laps']}."),
                driver=target["driver"], finish=target["pos"], winnerLaps=laps, nextLaps=rows[len(same)]["race_laps"])
    grand_slam = single(rows, lambda r:r["race_grand_slam"])
    if grand_slam and grand_slam["pos"] == 1 and grand_slam["race_fastest_lap"] and grand_slam["race_pole_position"]:
        name = grand_slam["driver"]
        put("stories", "grand-slam", "race-results", name, peers(rows, grand_slam),
            (f"En {es}, ¿quién consiguió el Grand Chelem con pole, victoria, vuelta rápida y todas las vueltas en cabeza?",
             f"{name} dominó las {grand_slam['race_laps']} vueltas con {grand_slam['team']} y completó el Grand Chelem."),
            (f"Who took a Grand Slam at {en} with pole, the win, fastest lap and every lap led?",
             f"{name} led all {grand_slam['race_laps']} laps for {grand_slam['team']} to complete the Grand Slam."),
            driver=name, constructor=grand_slam["team"], lapsLed=grand_slam["race_laps"], grandSlam=True)
    by_team = defaultdict(list)
    for r in rows:
        by_team[r["team"]].append(r)
    pairs = [(r[0],r[1]) for r in by_team.values() if len(r)==2 and r[0]["pos"] <= 8]
    if pairs and len(by_team) >= 4:
        first, second = min(pairs, key=lambda pair: corpus.rank(f"pair:{race['id']}:{pair[0]['team']}"))
        candidates = [(min(abs(r["pos"] - first["pos"]), abs(r["pos"] - second["pos"])), r["team"]) for r in rows]
        put("teams", "two-car-result", "race-results", first["team"], candidates,
            (f"¿Qué constructor tuvo coches clasificados en P{first['pos']} y P{second['pos']} en {es}?",
             f"{first['team']} colocó a {first['driver']} en P{first['pos']} y a {second['driver']} en P{second['pos']}."),
            (f"Which constructor had cars classified P{first['pos']} and P{second['pos']} at {en}?",
             f"{first['team']} had {first['driver']} in P{first['pos']} and {second['driver']} in P{second['pos']}."),
            constructor=first["team"], drivers=[first["driver"],second["driver"]], places=[first["pos"],second["pos"]])
    if race["year"] < 2014:
        unique = Counter(r["driver_number"] for r in raw)
        selection = [r for r in rows if unique[r["driver_number"]] == 1 and 2 <= r["pos"] <= 8]
        if selection:
            driver = min(selection, key=lambda r: corpus.rank(f"number:{race['id']}:{r['driver']}"))
            number, name = driver["driver_number"], driver["driver"]
            put("drivers", "car-number", "race-results", name, peers(rows,driver),
                (f"En {es}, ¿quién pilotó el coche con el dorsal {number}?",
                 f"{name} llevó el {number} con {driver['team']} y acabó en P{driver['pos']}."),
                (f"Who drove car number {number} at {en}?",
                 f"{name} ran number {number} for {driver['team']} and finished P{driver['pos']}."),
                driver=name, number=number, constructor=driver["team"], finish=driver["pos"])
    if race["year"] >= 1970:
        pole = single(raw, lambda r:r["race_pole_position"])
        if pole and pole["pos"] and 2 <= pole["pos"] <= 12:
            pos = pole["pos"]
            candidates = [(abs(r["pos"]-pos), "P" + str(r["pos"])) for r in rows]
            put("qualifying", "pole-to-result", "race-results", f"P{pos}", candidates,
                (f"En {es}, ¿en qué puesto terminó la carrera el autor de la pole, {pole['driver']}?",
                 f"{pole['driver']} acabó en P{pos} con {pole['team']} tras {pole['race_laps']} vueltas."),
                (f"Where did pole winner {pole['driver']} finish the main race at {en}?",
                 f"{pole['driver']} finished P{pos} for {pole['team']} after {pole['race_laps']} laps."),
                pole=pole["driver"], finish=f"P{pos}", constructor=pole["team"], laps=pole["race_laps"])


def supplier_duels(put, race, data, es, en, corpus):
    rows = classified(data["RACE_RESULT"])
    if len(rows)<5 or any(r["shared"] for r in rows) or len({r["pos"] for r in rows}) != len(rows):
        return
    for field in ("engine", "tyre"):
        counts = Counter(r[field] for r in rows)
        eligible = [name for name, count in counts.items() if name and 4 <= count < len(rows)]
        if not eligible:
            continue
        brand = min(eligible, key=lambda name: corpus.rank(f"{race['id']}:{field}:{name}"))
        subset = [r for r in rows if r[field] == brand]
        first, second = subset[:2]
        driver = first["driver"]
        es_brand = "motor" if field == "engine" else "neumáticos"
        es_label = "con motor" if field == "engine" else "con neumáticos"
        en_label = f"with power from {brand}" if field == "engine" else f"on {brand} tyres"
        put("brands", f"best-{field}-driver", "race-results", driver, peers(subset, first),
            (f"En {es}, ¿quién fue el mejor clasificado {es_label} {brand}?",
             f"{driver} fue P{first['pos']} para {first['team']}. El siguiente piloto con {es_brand} {brand} fue {second['driver']} en P{second['pos']}."),
            (f"Who was the highest-placed driver {en_label} at {en}?",
             f"{driver} placed P{first['pos']} for {first['team']}. The next driver {en_label} was {second['driver']} in P{second['pos']}."),
            supplier=brand, component=field, best=driver, second=second["driver"], positions=[first["pos"],second["pos"]])


def extra_questions(put, race, data, es, en, corpus):
    pit_stops(put, race, data, es, en, corpus)
    qualifying_duels(put, race, data, es, en, corpus)
    if any(r["shared"] for r in data["RACE_RESULT"]):
        return
    retirements(put, race, data, es, en, corpus)
    result_duels(put, race, data, es, en, corpus)
    supplier_duels(put, race, data, es, en, corpus)

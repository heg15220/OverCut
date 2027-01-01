"""Race-level evidence. Select distractors from the relevant session only."""
from __future__ import annotations

from collections import defaultdict

GP_ES = {
    "70th-anniversary": "del 70.º Aniversario", "abu-dhabi": "de Abu Dabi",
    "argentina": "de Argentina", "australia": "de Australia", "austria": "de Austria",
    "azerbaijan": "de Azerbaiyán", "bahrain": "de Baréin", "barcelona-catalunya": "de Barcelona-Cataluña",
    "belgium": "de Bélgica", "brazil": "de Brasil", "caesars-palace": "de Caesars Palace",
    "canada": "de Canadá", "china": "de China", "dallas": "de Dallas", "detroit": "de Detroit",
    "eifel": "de Eifel", "emilia-romagna": "de Emilia-Romaña", "europe": "de Europa",
    "france": "de Francia", "germany": "de Alemania", "great-britain": "de Gran Bretaña",
    "hungary": "de Hungría", "india": "de la India", "italy": "de Italia",
    "japan": "de Japón", "korea": "de Corea", "las-vegas": "de Las Vegas",
    "luxembourg": "de Luxemburgo", "malaysia": "de Malasia", "mexico": "de México",
    "miami": "de Miami", "monaco": "de Mónaco", "morocco": "de Marruecos",
    "netherlands": "de los Países Bajos", "pacific": "del Pacífico", "pescara": "de Pescara",
    "portugal": "de Portugal", "qatar": "de Catar", "russia": "de Rusia",
    "sakhir": "de Sakhir", "san-marino": "de San Marino", "sao-paulo": "de São Paulo",
    "saudi-arabia": "de Arabia Saudí", "singapore": "de Singapur", "south-africa": "de Sudáfrica",
    "spain": "de España", "styria": "de Estiria", "sweden": "de Suecia", "switzerland": "de Suiza",
    "turkey": "de Turquía", "tuscany": "de la Toscana", "united-states-west": "del Oeste de Estados Unidos",
    "united-states": "de Estados Unidos",
}


def gp_names(race):
    year, gp = race["year"], race["grand_prix_id"]
    en = f"the {year} {race['english']}"
    if gp == "indianapolis":
        return f"las 500 Millas de Indianápolis de {year}", en
    if gp == "mexico" and year >= 2021:
        return f"el GP de la Ciudad de México de {year}", f"the {year} Mexico City Grand Prix"
    if gp == "bahrain" and year == 2026:
        return f"el GP de Baréin de {year} en Malasia", f"{en} in Malaysia"
    return f"el GP {GP_ES[gp]} de {year}", en


def rank_en(number):
    suffix = "th" if 10 <= number % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(number % 10, "th")
    return f"{number}{suffix}"


def single(rows, condition):
    matches = [row for row in rows if condition(row)]
    return matches[0] if len(matches) == 1 else None


def classified(rows):
    return [row for row in rows if row["pos"] and row["position_text"] == str(row["pos"])]


def peers(rows, answer, field="driver", metric="pos"):
    target = answer[metric]
    return [(abs(row[metric] - target), row[field]) for row in rows if row[metric] is not None]


def pair_at(rows, left, right):
    """No split results, car sharing, unranked entries or duplicate positions."""
    one = single(rows, lambda r: r["pos"] == left)
    two = single(rows, lambda r: r["pos"] == right)
    if one and two and one["driver"] != two["driver"] and not one["shared"] and not two["shared"]:
        return one, two
    return None


def results(put, race, data, es, en, corpus):
    rows = classified(data["RACE_RESULT"])
    if not rows:
        return
    # Position-specific questions are unsafe when the car has more than one classified driver.
    clean = [r for r in rows if not r["shared"]]
    podium = pair_at(rows, 1, 2)
    if podium:
        winner, runner = podium
        winner_name, second_name = winner["driver"], runner["driver"]
        if runner["race_gap_millis"] and 0 < runner["race_gap_millis"] <= 20000:
            gap = f"{runner['race_gap_millis'] / 1000:.3f}"
            put("races", "runner-up-gap", "race-results", second_name, peers(clean, runner),
                (f"¿Quién terminó segundo a {gap.replace('.', ',')} s de {winner_name} en {es}?",
                 f"{second_name} fue segundo con {runner['team']}. Ese fue el margen oficial sobre la distancia de carrera."),
                (f"Who finished second, {gap} s behind winner {winner_name}, at {en}?",
                 f"{second_name} was classified second for {runner['team']}. That was the official winning margin."),
                winner=winner_name, second=second_name, gapSeconds=gap, constructor=runner["team"])
        else:
            put("races", "winner-from-runner-up", "race-results", winner_name, peers(clean, winner),
                (f"{second_name} terminó en segunda posición en {es}. ¿Quién ganó la carrera?",
                 f"{winner_name} ganó con {winner['team']} tras completar {winner['race_laps']} vueltas."),
                (f"{second_name} placed second at {en}. Who took the win?",
                 f"{winner_name} won for {winner['team']} after completing {winner['race_laps']} laps."),
                second=second_name, winner=winner_name, constructor=winner["team"], laps=winner["race_laps"])
    fight = pair_at(rows, 3, 4)
    if fight:
        third, fourth = fight
        a, b = third["driver"], fourth["driver"]
        if third["team"] != fourth["team"]:
            put("races", "podium-boundary", "race-results", a, peers(clean, third),
                (f"En {es}, {b} fue cuarto. ¿Quién se llevó la última plaza del podio?",
                 f"{a} llevó al podio a {third['team']}. Justo detrás quedó {b} con {fourth['team']}."),
                (f"{b} finished fourth at {en}. Who took the final podium spot?",
                 f"{a} made the podium for {third['team']}, one place ahead of {b} for {fourth['team']}."),
                third=a, thirdConstructor=third["team"], fourth=b, fourthConstructor=fourth["team"])
    # Select a distinctive midfield result. Every offered name comes from that race.
    middle = [r for r in clean if 5 <= r["pos"] <= 10 and r["race_grid"] and r["race_grid"] >= r["pos"] + 3]
    if middle and not any(row["shared"] for row in rows):
        result = min(middle, key=lambda r: corpus.rank(f"recover:{race['id']}:{r['driver']}"))
        pos, grid, driver = result["pos"], result["race_grid"], result["driver"]
        field = [r for r in clean if r["race_grid"]]
        plausible = [(abs(r["pos"] - pos) + abs(r["race_grid"] - grid), r["driver"]) for r in field]
        put("drivers", "midfield-recovery", "race-results", driver, plausible,
            (f"En {es}, ¿qué piloto pasó del {grid}.º puesto en parrilla al {pos}.º en la clasificación final?",
             f"{driver} ganó {grid - pos} posiciones con {result['team']} entre la parrilla y el resultado oficial."),
            (f"Who went from {rank_en(grid)} on the grid to {rank_en(pos)} in the final classification at {en}?",
             f"{driver} gained {grid - pos} places for {result['team']} between the grid and the official result."),
            driver=driver, grid=grid, finish=pos, gain=grid-pos, constructor=result["team"])
    # Avoid subjective measures of overtaking. Compare grid and finishing position only.
    if len(clean) >= 6 and len(clean) == len(rows):
        moves = [r for r in clean if r["race_grid"]]
        if len(moves) == len(clean):
            gain = lambda r: r["race_grid"] - r["pos"]
            order = sorted(moves, key=gain, reverse=True)
            top = order[0]
            if gain(top) > gain(order[1]) and gain(top) >= 5:
                put("drivers", "largest-gain", "race-results", top["driver"],
                    [(gain(top) - gain(r), r["driver"]) for r in moves],
                    (f"Entre los pilotos clasificados en {es}, ¿quién ganó más puestos respecto a la parrilla?",
                     f"{top['driver']} pasó de P{top['race_grid']} a P{top['pos']}, una ganancia neta de {gain(top)} posiciones."),
                    (f"Of the classified drivers at {en}, who made the largest net gain from the grid?",
                     f"{top['driver']} went from P{top['race_grid']} to P{top['pos']}, a net gain of {gain(top)} places."),
                    driver=top["driver"], grid=top["race_grid"], finish=top["pos"], largestNetGain=gain(top))
    top_teams = []
    for row in clean:
        if row["team"] not in [r["team"] for r in top_teams]:
            top_teams.append(row)
    if len(top_teams) >= 4 and len(clean) == len(rows):
        pick = top_teams[2]
        put("teams", "third-constructor", "race-results", pick["team"], peers(top_teams, pick, "team"),
            (f"Si se toma solo el primer coche clasificado de cada constructor en {es}, ¿qué marca queda tercera?",
             f"{pick['driver']} colocó a {pick['team']} en P{pick['pos']}. Por delante solo figuran {top_teams[0]['team']} y {top_teams[1]['team']}."),
            (f"Taking only the highest-placed car of each constructor at {en}, which constructor ranks third?",
             f"{pick['driver']} took P{pick['pos']} for {pick['team']}. Only {top_teams[0]['team']} and {top_teams[1]['team']} feature higher up."),
            firstThreeConstructors=[r["team"] for r in top_teams[:3]], driver=pick["driver"], finish=pick["pos"])
    if podium:
        engines = [r for r in clean if r["engine"]]
        names = {r["engine"] for r in engines}
        if len(names) >= 4:
            target = next((r for r in clean if r["pos"] <= 3 and r["engine"] and r["team"] != r["engine"]), None)
            if target:
                put("brands", "podium-engine", "race-results", target["engine"], peers(engines, target, "engine"),
                    (f"¿Con qué marca de motor consiguió {target['driver']} un podio en {es}?",
                     f"El {target['team']} de {target['driver']} llevaba motor {target['engine']} y acabó en P{target['pos']}."),
                    (f"Which engine brand powered {target['driver']} to the podium at {en}?",
                     f"{target['driver']} finished P{target['pos']} in a {target['team']} powered by {target['engine']}."),
                    driver=target["driver"], constructor=target["team"], finish=target["pos"], engine=target["engine"])
    timed = [r for r in clean if r["race_points"] and r["race_points"] > 0]
    # Before 1960 a fastest lap alone could score lower down the results.
    if race["year"] >= 1960 and len(timed) >= 4 and len(clean) == len(rows):
        last = timed[-1]
        if last["pos"] >= 5 and last["race_points"] == 1:
            put("races", "last-scorer", "race-results", last["driver"], peers(clean, last),
                (f"En {es}, ¿quién se llevó el último punto por posición en la carrera principal?",
                 f"{last['driver']} sumó un punto con {last['team']} al terminar en P{last['pos']}."),
                (f"Who was the lowest-placed points scorer in the main race at {en}?",
                 f"{last['driver']} scored one point for {last['team']} with P{last['pos']}."),
                driver=last["driver"], constructor=last["team"], lowestScoringPosition=last["pos"], points=1)


def sessions(put, race, data, es, en, corpus):
    race_rows = data["RACE_RESULT"]
    fast = classified(data["FASTEST_LAP"])
    best = single(fast, lambda r: r["pos"] == 1)
    if best and best["fastest_lap_time"] and single(fast, lambda r: r["fastest_lap_time"] == best["fastest_lap_time"]):
        name, lap = best["driver"], best["fastest_lap_lap"]
        field = fast if len(fast) >= 4 else classified(race_rows)
        if lap:
            text_es = f"En {es}, ¿quién marcó la vuelta rápida de carrera en el giro {lap}?"
            text_en = f"Who set the fastest race lap on lap {lap} at {en}?"
        else:
            text_es = f"¿Qué piloto firmó la vuelta rápida de carrera en {es}?"
            text_en = f"Which driver recorded the fastest race lap at {en}?"
        put("races", "fastest-race-lap", "fastest-laps", name, peers(field, best),
            (text_es, f"{name} marcó un tiempo de {best['fastest_lap_time']} con {best['team']}."),
            (text_en, f"{name} set a time of {best['fastest_lap_time']} for {best['team']}."),
            fastestDriver=name, lap=lap, time=best["fastest_lap_time"], constructor=best["team"])
        if not any(r["shared"] for r in race_rows):
            put("teams", "fastest-lap-constructor", "fastest-laps", best["team"], peers(field, best, "team"),
                (f"¿Con qué constructor firmó {name} la vuelta rápida de carrera en {es}?",
                 f"{name} marcó un {best['fastest_lap_time']} al volante de un {best['team']}."),
                (f"Which constructor did {name} drive for when setting the fastest race lap at {en}?",
                 f"{name} set the fastest lap in {best['fastest_lap_time']} for {best['team']}."),
                fastestDriver=name, time=best["fastest_lap_time"], constructor=best["team"])
    qualifying = classified(data["QUALIFYING_RESULT"])
    pair = pair_at(qualifying, 1, 2)
    if pair:
        first, second = pair
        qtime = second["qualifying_q3"] or second["qualifying_time"]
        if qtime:
            put("qualifying", "qualifying-second", "qualifying-results", second["driver"], peers(qualifying, second),
                (f"En {es}, ¿quién quedó segundo tras {first['driver']} en la sesión de clasificación?",
                 f"{second['driver']} figuró en segunda posición con {second['team']} y un registro de {qtime}."),
                (f"Who ranked second behind {first['driver']} in qualifying for {en}?",
                 f"{second['driver']} was listed second for {second['team']} with a time of {qtime}."),
                first=first["driver"], second=second["driver"], secondConstructor=second["team"], secondTime=qtime)
    cutoff = pair_at(qualifying, 10, 11)
    if cutoff and race["qualifying_format"] == "KNOCKOUT" and race["year"] >= 2006:
        last, out = cutoff
        # Require positive evidence for the cutoff. Exclude short/abandoned Q3s,
        # classification changes and the eight-driver elimination format.
        timed_q3 = {r["pos"] for r in data["QUALIFYING_RESULT"] if r["qualifying_q3"]}
        if timed_q3 == set(range(1,11)) and out["qualifying_q2"] and not out["qualifying_q3"]:
            put("qualifying", "q2-boundary", "qualifying-results", out["driver"], peers(qualifying, out),
                (f"En {es}, ¿qué piloto quedó 11.º en la clasificación, justo fuera de la Q3?",
                 f"{out['driver']} registró {out['qualifying_q2']} en la Q2 con {out['team']} y quedó en P11."),
                (f"Who placed 11th in qualifying for {en}, just outside Q3?",
                 f"{out['driver']} set a Q2 time of {out['qualifying_q2']} for {out['team']} and ranked P11."),
                driver=out["driver"], constructor=out["team"], qualifying=11, q2=out["qualifying_q2"], enteredQ3=False)
    grid = classified(data["STARTING_GRID_POSITION"])
    grid_pair = pair_at(grid, 3, 4)
    if grid_pair:
        third, fourth = grid_pair
        put("qualifying", "third-on-grid", "starting-grid-positions", third["driver"], peers(grid, third),
            (f"En {es}, {fourth['driver']} figuraba en P4 en la parrilla. ¿Quién tenía la P3?",
             f"{third['driver']} ocupaba la tercera plaza con {third['team']}, justo por delante de {fourth['driver']}."),
            (f"{fourth['driver']} was fourth on the grid for {en}. Who held third?",
             f"{third['driver']} held third on the grid for {third['team']}, one place ahead of {fourth['driver']}."),
            third=third["driver"], fourth=fourth["driver"], constructor=third["team"])
    front = pair_at(grid, 1, 2)
    if front and race["year"] >= 1975:
        first, second = front
        if not pair or pair[1]["driver"] != second["driver"]:
            put("qualifying", "front-row-shuffle", "starting-grid-positions", second["driver"], peers(grid, second),
                (f"¿Quién ocupaba la segunda plaza de la parrilla definitiva junto a {first['driver']} en {es}?",
                 f"{second['driver']} figuró con {second['team']} en la primera fila, en P2."),
                (f"Who held second on the final starting grid alongside {first['driver']} at {en}?",
                 f"{second['driver']} was on the front row for {second['team']} in P2."),
                frontRow=[first["driver"], second["driver"]], secondConstructor=second["team"])
    practice = classified(data["FREE_PRACTICE_1_RESULT"])
    leader = single(practice, lambda r: r["pos"] == 1)
    if leader and leader["practice_time"] and single(practice, lambda r: r["practice_time"] == leader["practice_time"]):
        put("drivers", "opening-practice", "free-practice-1-results", leader["driver"], peers(practice, leader),
            (f"¿Quién lideró la primera sesión de entrenamientos libres en {es}?",
             f"{leader['driver']} encabezó los libres con {leader['team']} gracias a un tiempo de {leader['practice_time']}."),
            (f"Who topped the first free practice session at {en}?",
             f"{leader['driver']} led FP1 for {leader['team']} with a time of {leader['practice_time']}."),
            first=leader["driver"], constructor=leader["team"], time=leader["practice_time"])
    warmup = classified(data["WARMING_UP_RESULT"])
    quickest = single(warmup, lambda r: r["pos"] == 1)
    if quickest and quickest["practice_time"] and single(warmup, lambda r: r["practice_time"] == quickest["practice_time"]):
        put("drivers", "warm-up", "warming-up-results", quickest["driver"], peers(warmup, quickest),
            (f"¿Quién fue el más rápido en la sesión de calentamiento previa a la carrera en {es}?",
             f"{quickest['driver']} encabezó el warm-up con {quickest['team']} en {quickest['practice_time']}."),
            (f"Who topped the pre-race warm-up at {en}?",
             f"{quickest['driver']} led the warm-up for {quickest['team']} in {quickest['practice_time']}."),
            first=quickest["driver"], constructor=quickest["team"], time=quickest["practice_time"])
    sprint = classified(data["SPRINT_RACE_RESULT"])
    sprint_pair = pair_at(sprint, 1, 2)
    if sprint_pair:
        winner, second = sprint_pair
        put("races", "sprint-winner", "sprint-race-results", winner["driver"], peers(sprint, winner),
            (f"En {es}, ¿quién se impuso en el sprint por delante de {second['driver']}?",
             f"{winner['driver']} ganó la prueba corta con {winner['team']} tras {winner['race_laps']} vueltas."),
            (f"Who beat {second['driver']} to win the sprint at {en}?",
             f"{winner['driver']} won the {winner['race_laps']}-lap sprint for {winner['team']}."),
            sprintWinner=winner["driver"], constructor=winner["team"], second=second["driver"], laps=winner["race_laps"])
    vote = classified(data["DRIVER_OF_THE_DAY_RESULT"])
    driver = single(vote, lambda r: r["pos"] == 1)
    if driver and driver["driver_of_the_day_percentage"]:
        share = driver["driver_of_the_day_percentage"]
        put("stories", "driver-of-the-day", "driver-of-the-day-results", driver["driver"], peers(vote, driver),
            (f"¿Quién ganó la votación de Piloto del Día en {es}?",
             f"{driver['driver']} se llevó el reconocimiento con el {str(share).replace('.', ',')} % de los votos."),
            (f"Who won the Driver of the Day vote at {en}?",
             f"{driver['driver']} took the award with {share}% of the vote."),
            winner=driver["driver"], votePercent=share)


def race_questions(db, corpus):
    if __package__:
        from .circuits import venue
        from .duels import extra_questions
    else:
        from circuits import venue
        from duels import extra_questions
    races = db.execute("""SELECT r.*, g.full_name AS english, c.name AS circuit
        FROM race r JOIN grand_prix g ON g.id=r.grand_prix_id
        JOIN circuit c ON c.id=r.circuit_id ORDER BY r.year, r.round""")
    # Keep one race at a time in memory. All source files match the tag tree.
    sql = """SELECT a.type, d.name AS driver, c.name AS team, m.name AS engine, t.name AS tyre, a.position_number AS pos,
        a.position_text, a.race_shared_car AS shared, a.race_grid_position_number AS race_grid,
        a.race_gap_millis, a.race_laps, a.race_points, a.fastest_lap_time, a.fastest_lap_lap, a.practice_time,
        a.qualifying_q2, a.qualifying_q3, a.qualifying_time, a.driver_of_the_day_percentage,
        a.driver_number, a.race_interval_millis, a.race_time_millis, a.race_pole_position, a.race_grand_slam,
        a.race_fastest_lap, a.race_reason_retired, a.pit_stop_stop, a.pit_stop_lap, a.qualifying_q1,
        a.qualifying_q1_millis, a.qualifying_q2_millis
        FROM race_data a JOIN driver d ON d.id=a.driver_id JOIN constructor c ON c.id=a.constructor_id
        LEFT JOIN engine_manufacturer m ON m.id=a.engine_manufacturer_id
        LEFT JOIN tyre_manufacturer t ON t.id=a.tyre_manufacturer_id
        WHERE a.race_id=? ORDER BY a.type,a.position_display_order,a.driver_id"""
    for race in races:
        year, gp, rd = race["year"], race["grand_prix_id"], race["round"]
        path = f"seasons/{year}/races/{rd:02}-{gp}/"
        event = f"{year}-{gp}"
        data = defaultdict(list)
        for row in db.execute(sql, (race["id"],)):
            data[row["type"]].append(row)

        def put(category, family, source, answer, candidates, es, en, suffix="", **facts):
            context = dict(round=rd, race={"es": names[0], "en": names[1]}, circuit=venue(race), session=source)
            corpus.put(event, year, category, family, path + source + ".yml",
                       answer, candidates, es, en, {**context, **facts}, suffix)

        names = gp_names(race)
        if not any(r["shared"] for r in data["RACE_RESULT"]):
            results(put, race, data, *names, corpus)
        sessions(put, race, data, *names, corpus)
        extra_questions(put, race, data, *names, corpus)

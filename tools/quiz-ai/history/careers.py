"""Historical milestones cross-checked against complete F1DB driver totals."""
from __future__ import annotations

from collections import defaultdict

if __package__:
    from .circuits import venue
    from .races import gp_names, rank_en
else:
    from circuits import venue
    from races import gp_names, rank_en

PLACES_ES = {
    "Milan": "Milán", "Paris": "París", "Rome": "Roma", "London": "Londres", "Bologna": "Bolonia",
    "Tokyo": "Tokio", "Brussels": "Bruselas", "Mexico City": "Ciudad de México", "Monte Carlo": "Montecarlo",
    "Moscow": "Moscú", "Nice": "Niza", "Rio de Janeiro": "Río de Janeiro", "Vienna": "Viena",
    "Geneva": "Ginebra", "Munich": "Múnich", "Cologne": "Colonia", "Mainz": "Maguncia",
    "Frankfurt": "Fráncfort", "Turin": "Turín", "Florence": "Florencia", "Genoa": "Génova", "Naples": "Nápoles",
    "Zurich": "Zúrich", "Lisbon": "Lisboa", "Copenhagen": "Copenhague", "Berlin": "Berlín",
}


def source(race):
    return f"seasons/{race['year']}/races/{race['round']:02}-{race['grand_prix_id']}/race-results.yml"


def event(race):
    return f"{race['year']}-{race['grand_prix_id']}"


def distinct_races(results):
    return list({r["race_id"]:r for r in results}.values())


def milestone(corpus, row, calendar, category, family, es, en, **facts):
    """Offer only circuits used the same season. Repeated venues are deduplicated."""
    year, track = row["year"], venue(row)
    gp = gp_names(row)
    candidates = [(abs(other["round"] - row["round"]), venue(other)) for other in calendar[year]]
    corpus.put(event(row), year, category, family, source(row), track, candidates, es, en,
               dict(round=row["round"], circuit=track, race={"es":gp[0], "en":gp[1]},
                    driver=row["name"], constructor=row["team"], **facts), row["driver_id"])


def firsts(corpus, driver, all_rows, calendar):
    starts = [r for r in all_rows if r["pos"] or r["position_text"] in ("NC", "DSQ", "DNF")]
    start_count = {r["race_id"] for r in starts}
    if len(start_count) != driver["total_race_starts"]:
        raise ValueError(f"Unreconciled race starts for {driver['name']}")
    if not starts:
        return
    name = driver["name"]
    wins = [r for r in starts if r["pos"] == 1]
    if len(wins) != driver["total_race_wins"]:
        raise ValueError(f"Unreconciled victories for {name}")
    podiums = distinct_races([r for r in starts if r["pos"] in (1, 2, 3)])
    if len(podiums) != driver["total_podiums"]:
        raise ValueError(f"Unreconciled podiums for {name}")
    earliest = starts[0]
    # The 500 was a World Championship fixture until 1960 but it was not run
    # to Formula 1 rules. Avoid calling it a driver's first Formula 1 start.
    if len(start_count) >= 5 and earliest["grand_prix_id"] != "indianapolis" and not earliest["shared"]:
        gp_es, gp_en = gp_names(earliest)
        milestone(corpus, earliest, calendar, "drivers", "championship-debut",
                  (f"¿En qué circuito tomó {name} su primera salida en una prueba del Mundial de Pilotos?",
                   f"{name} debutó en {venue(earliest)} con {earliest['team']} en {gp_es}."),
                  (f"At which circuit did {name} make a first start in a World Drivers’ Championship race?",
                   f"{name} made that first start at {venue(earliest)} with {earliest['team']} in {gp_en}."),
                  careerStart=1)
    if len(starts) == len(start_count):
        for number in [50, 100, 150, 200, 250, 300, 350, 400]:
            if number > len(starts):
                break
            nth = starts[number - 1]
            gp_es, gp_en = gp_names(nth)
            milestone(corpus, nth, calendar, "stories", f"start-{number}",
                      (f"¿En qué circuito alcanzó {name} las {number} salidas en carreras del Mundial?",
                       f"La salida número {number} de {name} fue en {venue(nth)}, durante {gp_es}, con {nth['team']}."),
                      (f"Which circuit hosted the {rank_en(number)} World Championship race start of {name}?",
                       f"Start number {number} for {name} came at {venue(nth)} in {gp_en} with {nth['team']}."),
                      careerStart=number)
    if wins and not wins[0]["shared"]:
        first = wins[0]
        gp_es, gp_en = gp_names(first)
        milestone(corpus, first, calendar, "drivers", "maiden-win",
                  (f"¿En qué circuito consiguió {name} su primera victoria en una carrera del Mundial?",
                   f"{name} estrenó su palmarés en {venue(first)} al ganar con {first['team']} en {gp_es}."),
                  (f"At which circuit did {name} claim a first World Championship race win?",
                   f"{name} first won at {venue(first)}, driving for {first['team']} in {gp_en}."),
                  careerWin=1)
    if podiums and podiums[0]["pos"] > 1 and not podiums[0]["shared"]:
        first = podiums[0]
        gp_es, gp_en = gp_names(first)
        milestone(corpus, first, calendar, "drivers", "maiden-podium",
                  (f"¿En qué circuito subió {name} por primera vez al podio de una carrera del Mundial?",
                   f"{name} acabó en P{first['pos']} en {venue(first)} con {first['team']} en {gp_es}."),
                  (f"Where did {name} take a first World Championship podium?",
                   f"{name} finished P{first['pos']} at {venue(first)} with {first['team']} in {gp_en}."),
                  careerPodium=1, finish=first["pos"])
    poles = [r for r in all_rows if r["race_pole_position"]]
    if poles and len(poles) == driver["total_pole_positions"] and poles[0]["grand_prix_id"] != "indianapolis":
        first = poles[0]
        gp_es, gp_en = gp_names(first)
        milestone(corpus, first, calendar, "qualifying", "maiden-pole",
                  (f"¿En qué circuito logró {name} su primera pole en el Mundial?",
                   f"La primera pole de {name} llegó en {venue(first)} con {first['team']}, en {gp_es}."),
                  (f"At which circuit did {name} earn a first World Championship pole position?",
                   f"The first pole for {name} came at {venue(first)} with {first['team']} in {gp_en}."),
                  careerPole=1)
    fastest = [r for r in all_rows if r["race_fastest_lap"]]
    if fastest and len(fastest) == driver["total_fastest_laps"] and not fastest[0]["shared"]:
        first = fastest[0]
        gp_es, gp_en = gp_names(first)
        milestone(corpus, first, calendar, "drivers", "maiden-fastest",
                  (f"¿En qué circuito se anotó {name} su primera vuelta rápida de carrera en el Mundial?",
                   f"{name} se estrenó en ese registro en {venue(first)}, con {first['team']}, en {gp_es}."),
                  (f"Where did {name} take a first fastest race lap in the World Championship?",
                   f"{name} was first credited with a fastest lap at {venue(first)} for {first['team']} in {gp_en}."),
                  careerFastestLap=1)
    points = [r for r in starts if r["race_points"] and r["race_points"] > 0]
    if points and points[0]["year"] < 2021 and (points[0]["pos"] or 0) > 3 and not points[0]["shared"]:
        first = points[0]
        gp_es, gp_en = gp_names(first)
        milestone(corpus, first, calendar, "drivers", "maiden-points",
                  (f"¿En qué circuito puntuó {name} por primera vez en una carrera del Mundial?",
                   f"{name} estrenó su cuenta en {venue(first)} al acabar en P{first['pos']} con {first['team']} en {gp_es}."),
                  (f"At which circuit did {name} first score points in a World Championship race?",
                   f"{name} scored for the first time at {venue(first)} with P{first['pos']} for {first['team']} in {gp_en}."),
                  firstScore=True, finish=first["pos"])


def origins(corpus, people):
    # Avoid conflating birthplace, nationality, licence and team base. Same
    # sporting nationality and generation take precedence among distractors.
    for person in people:
        name, place, birth = person["name"], person["place_of_birth"], person["date_of_birth"]
        if not (place and birth and person["total_race_starts"] >= 15):
            continue
        born, debut = int(birth[:4]), person["debut"]
        place_es = PLACES_ES.get(place, place)
        date_es = "/".join(reversed(birth.split("-")))
        alts = []
        for other in people:
            if other["place_of_birth"] == place or not other["place_of_birth"] or not other["date_of_birth"]:
                continue
            age = abs(int(other["date_of_birth"][:4]) - born)
            debut_gap = abs(other["debut"] - debut)
            if age > 7 or debut_gap > 8:
                continue
            dist = 3 * age + debut_gap + 18 * (other["nationality_country_id"] != person["nationality_country_id"])
            alts.append((dist, other["name"]))
        corpus.put(f"{debut}-season", debut, "stories", "birthplace", f"drivers/{person['id']}.yml",
                   name, alts,
                   (f"¿Cuál de estos pilotos nació en {place_es} el {date_es}?",
                    f"{name} nació en {place_es} en {born} y tomó su primera salida en una prueba del Mundial en {debut}."),
                   (f"Which of these drivers was born in {place} on {birth}?",
                    f"{name} was born in {place} in {born} and made a first World Championship start in {debut}."),
                   dict(driver=name, birthplace=place, birthDate=birth, firstStartYear=debut), person["id"])


def career_questions(db, corpus):
    calendar, drivers = defaultdict(list), defaultdict(list)
    people = {r["id"]:dict(r) for r in db.execute("SELECT * FROM driver ORDER BY id")}
    for row in db.execute("""SELECT r.*,g.full_name AS english,c.name AS circuit FROM race r
                    JOIN grand_prix g ON g.id=r.grand_prix_id JOIN circuit c ON c.id=r.circuit_id
                    ORDER BY r.year,r.round"""):
        calendar[row["year"]].append(row)
    for row in db.execute("""SELECT a.driver_id,a.race_id,a.race_points,a.race_shared_car AS shared,a.race_fastest_lap,
                    a.race_pole_position,a.position_number AS pos,a.position_text,r.round,r.grand_prix_id,r.circuit_id,
                    r.year,d.name,g.full_name AS english,c.name AS circuit,b.name AS team
                    FROM race_data a JOIN driver d ON d.id=a.driver_id JOIN constructor b ON b.id=a.constructor_id
                    JOIN race r ON r.id=a.race_id JOIN grand_prix g ON g.id=r.grand_prix_id
                    JOIN circuit c ON c.id=r.circuit_id WHERE a.type='RACE_RESULT'
                    ORDER BY r.year,r.round,a.position_display_order,a.driver_id"""):
        drivers[row["driver_id"]].append(row)
        if row["pos"] or row["position_text"] in ("NC", "DSQ", "DNF"):
            people[row["driver_id"]].setdefault("debut", row["year"])
    for key, rows in drivers.items():
        firsts(corpus, people[key], rows, calendar)
    origins(corpus, [r for r in people.values() if r["total_race_starts"] >= 10 and "debut" in r])

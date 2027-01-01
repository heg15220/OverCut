"""Calendar and layout questions using the specific edition of the race."""
from __future__ import annotations

from collections import defaultdict

if __package__:
    from .races import gp_names
else:
    from races import gp_names

# Use geographical aliases for venues whose sponsor or honorary name changed.
VENUES = {
    "austin": "Circuit of the Americas", "buenos-aires": "Buenos Aires", "bugatti": "Bugatti (Le Mans)",
    "catalunya": "Montmeló", "imola": "Imola", "interlagos": "Interlagos", "jacarepagua": "Jacarepaguá",
    "montreal": "Montréal", "sirius": "Sochi", "spielberg": "Spielberg", "yeongam": "Yeongam",
    "bahrain": "Sakhir", "mexico-city": "Hermanos Rodríguez", "madring": "Madring",
}


def venue(race):
    return VENUES.get(race["circuit_id"], race["circuit"])


def calendar_questions(db, corpus):
    years, hosts = defaultdict(list), defaultdict(set)
    for row in db.execute("""SELECT r.*, g.full_name AS english, c.name AS circuit FROM race r
                    JOIN grand_prix g ON g.id=r.grand_prix_id JOIN circuit c ON c.id=r.circuit_id
                    ORDER BY r.year,r.round"""):
        years[row["year"]].append(row)
        hosts[row["grand_prix_id"]].add(row["circuit_id"])
    for year, calendar in years.items():
        seen = set()
        for i, race in enumerate(calendar):
            gp, rd = race["grand_prix_id"], race["round"]
            event, source = f"{year}-{gp}", f"seasons/{year}/races/{rd:02}-{gp}/race.yml"
            track, (es, en) = venue(race), gp_names(race)
            labels = {"es":es, "en":en}
            ctx = dict(round=rd, race=labels, circuit=track)
            def put(family, candidates, spanish, english, category="tracks", **facts):
                corpus.put(event, year, category, family, source, track, candidates,
                           spanish, english, {**ctx, **facts})

            # A season can contain two rounds at the same circuit or even on the
            # same configuration. Ask once per layout and disambiguate by metrics.
            length, turns, direction = race["course_length"], race["turns"], race["direction"]
            lap_m = round(length * 1000)
            identity = (length, turns, direction)
            if identity not in seen and turns > 0:
                seen.add(identity)
                candidates = []
                for other in calendar:
                    key = (other["course_length"], other["turns"], other["direction"])
                    if key == identity:
                        continue
                    delta = round(abs(other["course_length"] - length) * 1000)
                    distance = delta + 75 * abs(other["turns"] - turns)
                    distance += 350 * (other["direction"] != direction)
                    distance += 250 * (other["circuit_type"] != race["circuit_type"])
                    candidates.append((distance, venue(other)))
                clockwise = direction == "CLOCKWISE"
                sense_es = "horario" if clockwise else "antihorario"
                sense_en = "clockwise" if clockwise else "anti-clockwise"
                put("layout-profile", candidates,
                    (f"¿Qué circuito del Mundial de {year} tenía {turns} curvas y una vuelta de {lap_m} m en sentido {sense_es}?",
                     f"En {track} se disputó {es}. La ficha de ese trazado indica {lap_m} m y {turns} curvas."),
                    (f"Which circuit on the {year} calendar had {turns} turns on a {lap_m} m {sense_en} lap?",
                     f"{track} hosted {en}. The layout for that edition measured {lap_m} m and had {turns} turns."),
                    turns=turns, lapMetres=lap_m, direction=direction)
            checkpoint = [(abs(other["round"] - rd), venue(other)) for other in calendar]
            if i == 0:
                put("opening-round", checkpoint,
                    (f"¿En qué circuito arrancó el Mundial de {year}?",
                     f"{track} acogió {es}, primera prueba puntuable de la temporada."),
                    (f"Which circuit opened the {year} World Championship?",
                     f"{track} hosted {en}, the first championship round that year."))
            elif i == len(calendar)-1:
                put("last-round", checkpoint,
                    (f"¿En qué circuito se cerró el calendario del Mundial de {year}?",
                     f"La ronda final fue {es}, en {track}, tras {rd - 1} citas previas."),
                    (f"Which circuit closed the {year} World Championship calendar?",
                     f"The final round was {en} at {track}, after {rd - 1} previous rounds."))
            elif calendar[i-1]["circuit_id"] != race["circuit_id"] and calendar[i+1]["circuit_id"] != race["circuit_id"]:
                prior, following = venue(calendar[i-1]), venue(calendar[i+1])
                # Avoid 3-in-a-row month clues when a venue hosted multiple rounds.
                if prior != following and sum(venue(r) == prior for r in calendar) == 1 and sum(venue(r) == following for r in calendar) == 1:
                    put("calendar-puzzle", checkpoint,
                        (f"En el Mundial de {year}, ¿qué circuito visitó la parrilla justo después de {prior} y antes de {following}?",
                         f"La ronda {rd} fue {es}, disputado en {track}." if gp != "indianapolis"
                         else f"La ronda {rd} correspondió a {es}, en {track}."),
                        (f"In the {year} World Championship, which track came immediately after {prior} and before {following}?",
                         f"Round {rd} was {en}, held at {track}."),
                        previous=prior, following=following)
            if len(hosts[gp]) > 1:
                # Close alternatives are other real venues for the very same GP.
                candidates = []
                for other_year, other_calendar in years.items():
                    for other in other_calendar:
                        if other["grand_prix_id"] == gp or other_year == year:
                            penalty = 0 if other["grand_prix_id"] == gp else 50
                            candidates.append((penalty + abs(other_year - year) + abs(other["round"] - rd), venue(other)))
                put("rotating-host", candidates,
                    (f"¿En qué circuito se disputó {es}?",
                     f"{track} acogió esa edición, la ronda {rd} del Mundial. El trazado medía {lap_m} m."),
                    (f"Which circuit hosted {en}?",
                     f"{track} hosted that edition, round {rd} of the championship. The lap measured {lap_m} m."),
                    lapMetres=lap_m)
            for column, title, copa, cup in (
                ("drivers_championship_decider", "drivers", "de Pilotos", "Drivers’"),
                ("constructors_championship_decider", "constructors", "de Constructores", "Constructors’"),
            ):
                if race[column] and sum(bool(r[column]) for r in calendar) == 1:
                    if year == 2007 and title == "constructors":
                        continue  # The exclusion and clinch were different events.
                    put(f"{title}-decider", checkpoint,
                        (f"¿En qué circuito se decidió el título {copa} de {year}?",
                         f"El Mundial {copa} se decidió en {track}, durante {es}, ronda {rd} del año."),
                        (f"At which circuit was the {year} {cup} Championship decided?",
                         f"The {cup} title was settled at {track} during {en}, round {rd}."),
                        "championships", championshipDecider=title)

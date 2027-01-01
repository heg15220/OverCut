"""Post-answer comparisons for grid slots, circuit editions and technical entries.

Only the already selected incorrect choices are annotated. This pass cannot
feed additional records to training, ranking, or the pre-answer payload.
"""
from collections import defaultdict
from datetime import date

from comparisons import Evidence
from history.build import SOURCE
from history.circuits import venue
from history.duels import PROBLEMS
from history.quality import EXONYMS, MONTHS
from history.races import gp_names

CALENDAR = {"opening-round","last-round","calendar-puzzle","drivers-decider","constructors-decider",
            "rotating-host","layout-profile","championship-debut"}


def session_url(race, name="race"):
    return (f"{SOURCE}seasons/{race['year']}/races/"
            f"{race['round']:02d}-{race['grand_prix_id']}/{name}.yml")


class Feedback(Evidence):
    def __init__(self, path):
        super().__init__(path)
        self.calendar = defaultdict(list)
        self.hosts = defaultdict(list)
        self.when = {}
        for r in self.db.execute("""SELECT r.*, c.name circuit, g.full_name english
              FROM race r JOIN circuit c ON c.id=r.circuit_id JOIN grand_prix g ON g.id=r.grand_prix_id
              ORDER BY r.year, r.round"""):
            name = "Magdalena Mixhuca" if r["circuit_id"]=="mexico-city" and r["year"]<=1970 else venue(r)
            self.calendar[r["year"],name].append(r)
            self.hosts[r["grand_prix_id"],name].append(r)
            self.when[r["year"],r["round"]] = r
        self.birth = defaultdict(list)
        for driver in self.db.execute("""SELECT id,name,date_of_birth,place_of_birth FROM driver
                                        WHERE date_of_birth IS NOT NULL AND place_of_birth IS NOT NULL"""):
            self.birth[driver["name"]].append(driver)
        self.failures = defaultdict(list)
        for race,driver,reason,laps in self.db.execute("""SELECT a.race_id,d.name,a.race_reason_retired,a.race_laps
            FROM race_data a JOIN driver d ON d.id=a.driver_id WHERE a.type='RACE_RESULT'
            AND a.position_text='DNF' AND a.race_laps >= 2 AND NOT a.race_shared_car
            ORDER BY a.race_id,a.race_laps DESC,d.id"""):
            if reason in PROBLEMS:
                self.failures[race,PROBLEMS[reason]].append((driver,laps))
        self.technical = defaultdict(set)
        for year,team,code,maker in self.db.execute("""SELECT a.year,c.name,h.name,m.name
            FROM season_entrant_chassis a JOIN constructor c ON c.id=a.constructor_id
            JOIN chassis h ON h.id=a.chassis_id JOIN engine_manufacturer m ON m.id=a.engine_manufacturer_id"""):
            self.technical["chassis-code",team,code].add(year)
            self.technical["chassis-supplier",year,maker].add((team,code))
        for year,team,code,maker,layout in self.db.execute("""SELECT a.year,c.name,e.name,m.name,e.configuration
            FROM season_entrant_engine a JOIN constructor c ON c.id=a.constructor_id
            JOIN engine e ON e.id=a.engine_id JOIN engine_manufacturer m ON m.id=a.engine_manufacturer_id"""):
            self.technical["engine-code",maker,code].add(year)
            self.technical["equipment-layout",year,team].add(layout)
        for year,team,brand in self.db.execute("""SELECT a.year,c.name,m.name FROM season_entrant_tyre_manufacturer a
              JOIN constructor c ON c.id=a.constructor_id JOIN tyre_manufacturer m ON m.id=a.tyre_manufacturer_id"""):
            self.technical["equipment-tyres",year,team].add(brand)

    def circuit(self, family, year, facts, name):
        if family=="rotating-host" and facts.get("identifyBy")!="round":
            # Use an actual edition of the same GP. A circuit can change
            # its role or appear under another GP later in the same year.
            gp = self.when[year,facts["round"]]["grand_prix_id"]
            previous = self.hosts[gp,name]
            if not previous:
                return None
            race = min(previous,key=lambda r:abs(r["year"]-year))
        else:
            races = self.calendar[year,name]
            if not races:
                return None
            # The Sakhir and Bahrain Grands Prix in 2020 used different
            # layouts. Give the exact event whenever a venue was reused.
            race = min(races,key=lambda r:abs(r["round"]-facts["round"]))
        if family=="layout-profile":
            length, turns = round(race["course_length"]*1000),race["turns"]
            if len(races)>1:
                es,en = gp_names(race)
                return (f"Para {es}, el trazado de {name} tenía {turns} curvas y medía {length} m.",
                        f"For {en}, the {name} layout had {turns} turns and measured {length} m.",session_url(race))
            return (f"En {year}, la vuelta de {name} tenía {turns} curvas y medía {length} m.",
                    f"In {year} a lap of {name} had {turns} turns and measured {length} m.",session_url(race))
        es,en = gp_names(race)
        return (f"{name} acogió {es} en la ronda {race['round']}.",
                f"{name} hosted {en} in round {race['round']}.",session_url(race))

    def entry(self, family, year, facts, name):
        if family in ("engine-code","chassis-code"):
            maker = facts["constructor" if family=="chassis-code" else "engineManufacturer"]
            years = self.technical[family,maker,name]
            if not years or year in years:
                return None
            other = min(years,key=lambda y:(abs(y-year),y))
            return (f"{name} figura en la lista de inscritos de {other} para {maker}.",
                    f"{name} appears under {maker} on the {other} entry list.",f"{SOURCE}seasons/{other}/entrants.yml")
        values = self.technical[family,year,name]
        if not values or None in values:
            return None
        if family=="chassis-supplier":
            team,code = min(values)
            return (f"El {team} {code} sí figura con motor {name} en las inscripciones de {year}.",
                    f"The {year} entries list the {team} {code} with a {name} engine.",None)
        if len(values)==1:
            spec = next(iter(values))
            if family=="equipment-tyres":
                return (f"{name} se inscribió con neumáticos {spec} en {year}.",
                        f"{name} was entered on {spec} tyres in {year}.",None)
            return (f"En {year}, {name} registró un motor de configuración {spec}.",
                    f"The engine layout listed for {name} in {year} was {spec}.",None)
        return None

    def lookup(self, row, es, name):
        family,year,facts = row["family"],row["year"],row["facts"]
        if family in CALENDAR or family.startswith(("maiden-","start-")):
            return self.circuit(family,year,facts,name)
        if family in ("chassis-code","engine-code","chassis-supplier","equipment-layout","equipment-tyres"):
            return self.entry(family,year,facts,name)
        if family=="birthplace":
            if len(self.birth[name])!=1:
                return None
            d = self.birth[name][0]
            born = date.fromisoformat(d["date_of_birth"])
            city = d["place_of_birth"] if name!="Birabongse Bhanudej" else "Bangkok"
            return (f"{name} nació en {EXONYMS.get(city,city)} el {born.day} de {MONTHS['es'][born.month-1]} de {born.year}.",
                    f"{name} was born in {city} on {born.day} {MONTHS['en'][born.month-1]} {born.year}.",
                    f"{SOURCE}drivers/{d['id']}.yml")
        race = self.when.get((year,facts.get("round")))
        if not race:
            return None
        if family in ("fastest-race-lap","fastest-lap-constructor"):
            # Older fastest-lap files sometimes record only the winner.
            # Offer the documented finish and never infer a sector or lap time.
            key = "driver" if family=="fastest-race-lap" else "team"
            entries = [r for r in self.session(race["id"],"RACE_RESULT") if r[key]==name]
            if not entries or any(r["shared"] for r in entries) or (key=="driver" and len(entries)!=1):
                return None
            first = min((r for r in entries if r["pos"]),key=lambda r:r["pos"],default=None)
            if not first:
                return None
            driver,team,pos = first["driver"],first["team"],first["pos"]
            url = session_url(race,"race-results")
            if key=="team":
                return (f"El {name} mejor clasificado fue el de {driver}, en P{pos}.",
                        f"The highest-placed {name} was {driver} in P{pos}.",url)
            return (f"{driver} figuraba en P{pos} en la clasificación final con {team}.",
                    f"{driver} was P{pos} in the final classification for {team}.",url)
        if family=="retirement-component":
            failures = self.failures[race["id"],(es,name)]
            if failures:
                driver,laps = failures[0]
                return (f"El parte sí menciona {es} para {driver}, que completó {laps} vueltas.",
                        f"The results mention the {name} for {driver}, who completed {laps} laps.",None)
        if family in ("podium-grid","pole-to-result"):
            grid = family=="podium-grid"
            table = self.session(race["id"],"STARTING_GRID_POSITION" if grid else "RACE_RESULT")
            matched = [r for r in table if r["pos"] and "P"+str(r["pos"])==name]
            if len(matched)!=1 or matched[0]["shared"]:
                return None
            driver,team = matched[0]["driver"],matched[0]["team"]
            if driver==facts.get("driver",facts.get("pole")):
                raise ValueError(f"Grid/result disagreement for {row['id']}")
            if grid:
                return (f"{driver} figuraba en {name} en la parrilla con {team}.",
                        f"{driver} was listed in {name} on the grid for {team}.",
                        session_url(race,"starting-grid-positions"))
            return (f"{driver} se clasificó en {name} con {team}.",
                    f"{driver} was classified in {name} for {team}.",None)
        return None

    def attach(self, row, item):
        if "facts" not in row or "alternatives" in item["es"]:
            return
        notes = [self.lookup(row,a,b) for a,b in
                 zip(item["es"]["options"][1:],item["en"]["options"][1:],strict=True)]
        if any(notes):
            for i,lang in enumerate(("es","en")):
                item[lang]["alternatives"] = [note[i] if note else "" for note in notes]
            urls = [note[2] if note and note[2] else "" for note in notes]
            if any(urls):
                item["comparisonSources"] = urls

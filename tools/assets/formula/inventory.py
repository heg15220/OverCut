"""Cross-check actual installed models with f1db and season packs (RF-3D-01/02/05/06, SRS 7.2)."""
from pathlib import Path
import collections
import json
import sqlite3

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
DATA = ROOT / 'overcut/frontend/src/modules/overcutManager/data'
STATIC = ROOT / 'overcut/frontend/public/manager-assets'
CACHE = HERE.parent / '.cache'
DB = CACHE / 'f1db/f1db.db'

# The previous imports stay byte-for-byte intact in manager-assets.json.
# Only these exact chassis are superseded by original Blender work.
REPLACEMENTS = {'1993-mclaren-mp4-8', '2019-ferrari-sf90'}

# The old manifest aggregates names. Use sourceFile, not the combined chassis label.
LEGACY = {
    (1976, 'ferrari'): 'ferrari-312t', (1986, 'tyrrell'): 'tyrrell-015',
    (1990, 'benetton'): 'benetton-b190', (1994, 'ferrari'): 'ferrari-412t1',
    (2002, 'ferrari'): 'ferrari-f2002', (2002, 'jaguar'): 'jaguar-r3',
    (2003, 'renault'): 'renault-r23', (2004, 'mclaren'): 'mclaren-mp4-19',
    (2004, 'renault'): 'renault-r24', (2005, 'ferrari'): 'ferrari-f2005',
    (2005, 'jordan'): 'jordan-ej15', (2005, 'minardi'): 'minardi-ps05',
    (2005, 'toyota'): 'toyota-tf105', (2006, 'super-aguri'): 'super-aguri-sa06',
    (2006, 'toyota'): 'toyota-tf106', (2008, 'toro-rosso'): 'toro-rosso-str3',
}


def read(path):
    return json.loads(path.read_text(encoding='utf8'))


def camera_entrants(db, models):
    """Resolve the painted number for the two modern catalogue-only years."""
    entrants = {}
    for year in (2015, 2017):
        paintings = read(HERE / 'research' / 'modern' / f'{year}.json')
        for car in models:
            if car['year'] != year or car['existing'] or not car['entered']:
                continue
            number = str(paintings[car['id']]['number'])
            rows = db.execute('''
                select distinct d.driver_id from race_result d join race r on r.id = d.race_id
                where r.year=? and d.constructor_id=? and d.driver_number=?''',
                (year, car['teamRef'], number)).fetchall()
            if len(rows) != 1:
                raise ValueError(f"Ambiguous test driver for {car['id']} #{number}: {rows}")
            entrants[car['id']] = dict(teamId=car['teamRef'], carNumber=number, driverId=rows[0][0])
    return entrants


def export():
    db = sqlite3.connect(DB.as_uri() + '?mode=ro', uri=True)
    installed = {(row['season'], row['teamRef']): row for row in read(DATA / 'manager-assets.json')['cars']
                 if row['season'] >= 1976 and not row.get('formulaId')}
    roster = collections.defaultdict(list)
    for year, team, number in db.execute('''
           select r.year, d.constructor_id, d.driver_number
           from race r join race_result d on r.id = d.race_id where r.year between 1976 and 2026
           group by r.year, d.constructor_id, d.driver_number
           order by r.year, d.constructor_id, count(*) desc, min(r.round), cast(d.driver_number as int)'''):
        if number is not None:
            roster[year, team].append(str(number))
    models = []
    for year, team, name, chassis_id, chassis in db.execute('''
           select distinct e.year, e.constructor_id, t.name, c.id, c.name
           from season_entrant_chassis e join chassis c on c.id=e.chassis_id
           join constructor t on t.id=e.constructor_id where e.year between 1976 and 2026
           order by e.year, e.constructor_id, c.id'''):
        old = installed.get((year, team))
        existing = bool(old and LEGACY.get((year, team), chassis_id) == chassis_id)
        if existing and not (STATIC / old['lods'][0]['file']).is_file():
            raise ValueError(f'Legacy file absent: {year} {team}')
        tyres = [row[0] for row in db.execute('''select distinct tyre_manufacturer_id
                     from season_entrant_tyre_manufacturer where year=? and constructor_id=? order by 1''', (year, team))]
        if (year, team) == (1976, 'tyrrell'):
            # The Japanese private entry used different tyres from the works cars.
            tyres = ['goodyear']
        if year in (*range(1977, 1986), 1987):
            # Prefer the tyre supplier actually fitted most often.
            count = dict(db.execute('''select tyre_manufacturer_id,count(*) from race_result join race
                on race.id=race_id where race.year=? and constructor_id=? group by 1''',(year,team)))
            tyres.sort(key=lambda brand:-count.get(brand,0))
        engines = [row[0] for row in db.execute('''select distinct e.full_name from season_entrant_engine se
                     join engine e on e.id=se.engine_id where year=? and se.constructor_id=? order by 1''', (year, team))]
        # A season entry does not identify the engine of the one-off F3000
        # chassis at Rio. Keep the DFZ on the F188. See research/classic.
        if (year, chassis_id) == (1988, 'dallara-3087'):
            engines = ['Ford Cosworth DFV 3.0 V8']
        numbers = roster[year, team]
        key = f'{year}-{chassis_id}'
        replacement = existing and key in REPLACEMENTS
        models.append(dict(id=key, year=year, teamRef=team, team=name, chassisId=chassis_id,
                           chassis=chassis, tyres=tyres, engines=engines, numbers=numbers,
                           existing=existing and not replacement, entered=bool(numbers),
                           **({'replacement': True} if replacement else {})))
    entrants = camera_entrants(db, models)
    db.close()
    assert {r['id'] for r in models if r.get('replacement')} == REPLACEMENTS
    assert len(installed) == sum(row['existing'] for row in models) + len(REPLACEMENTS)
    assert len({row['id'] for row in models}) == len(models)
    for year in range(1976, 2027):
        file = DATA / 'seasons' / f'{year}.json'
        if file.exists():
            pack = {(team['id'], c['id']) for team in read(file)['teams'] for c in team['chassis']}
            assert pack == {(row['teamRef'], row['chassisId']) for row in models
                            if row['year'] == year and row['entered']}, year
    (HERE / 'catalog.json').write_text('[\n' + ',\n'.join('  ' + json.dumps(row, ensure_ascii=False) for row in models)
                                       + '\n]\n', encoding='utf8', newline='\n')
    matches = ',\n'.join(f'  "{key}": {json.dumps(value)}' for key, value in entrants.items())
    (HERE / 'research' / 'modern' / 'qa-pilots.json').write_text(
        '{\n' + matches + '\n}\n', encoding='utf8', newline='\n')
    print(len(models), 'models,', len(installed)-len(REPLACEMENTS), 'retained,',
          sum(not row['existing'] for row in models), 'Blender scenes')
    print([x['id'] for x in models if not x['entered']])


if __name__ == '__main__':
    export()

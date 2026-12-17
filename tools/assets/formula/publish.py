"""Publish the self-contained original models locally, keeping the installed fleet byte-identical."""
import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path
import shutil
import time
from design import HERE, CACHE, DATA, ASSETS, INDEX, research, load
from series import STUDIO, guard, sha, require_current, selection

OUTPUT=HERE.parents[2]/'outputs/OverCut-F1-1988-2026'
SECONDARY={'1989-first-f189':'prototype','1993-march-cg911c':'study','1995-larrousse-lh95':'study'}
EDITIONS=['lod0','lod1','lod2','hero','thumb']


def atomic(dest,src=None,content=None):
    if src is not None:
        if dest.exists() and sha(dest)==sha(src):
            return
    elif dest.exists() and content==dest.read_bytes():
        return
    dest.parent.mkdir(parents=True,exist_ok=True)
    interim=dest.with_name(dest.name+'.part')
    if src is not None:
        shutil.copyfile(src,interim)
    else:
        interim.write_bytes(content)
    # On Windows a running frontend can hold a thumbnail open briefly.
    # Keep the old file intact and retry only the final atomic rename.
    for delay in (.05, .1, .2, .4, .8):
        try:
            interim.replace(dest)
            return
        except PermissionError as exc:
            if getattr(exc,'winerror',None) not in (5,32):
                raise
            time.sleep(delay)
    interim.replace(dest)


def primaries():
    cars=load(HERE/'primary.json')['cars']
    groups=defaultdict(list)
    for k,item in INDEX.items():
        if item['entered']:
            groups[(item['year'],item['teamRef'])].append(k)
    output=set()
    for pair,group in groups.items():
        active=[k for k in group if INDEX[k]['existing'] or k in cars or len(group)==1]
        if len(active)!=1:
            raise ValueError(f'Check primary.json for {pair}: {active}')
        output.add(active[0])
    if not set(cars).issubset(output):
        raise ValueError('Unknown primary')
    return output


def register(slot,record):
    if record not in slot:
        slot.append(record)
    return slot.index(record)


def rows_for(ids,stage='build',strict=True):
    primary=primaries()
    profiles=[]
    controls=[]
    records={}
    manifest=dict(version=1,edition=STUDIO,hash='',profiles=profiles,controls=controls,cars=records,legacy={})
    files=[]
    for key,car in INDEX.items():
        if car['existing']:
            manifest['legacy'][str(car['year'])+'-'+car['teamRef']]=[key,car['chassis']]
    for key in ids:
        car=INDEX[key]
        if car['existing']:
            raise ValueError('Protected '+key)
        work=CACHE/stage/key
        art=research(car)
        visuals=load(work/'geometry.json')
        delivery=load(work/'delivery.json')
        if visuals['id']!=key:
            raise RuntimeError(f'Mismatched build: {key}')
        if strict:
            stamp=require_current(key,work)
            if sha(work/(key+'.blend'))!=stamp['blend']:
                raise RuntimeError('Source file changed: '+key)
            if not art.get('sources'):
                raise RuntimeError('Missing source metadata: '+key)
            if hashlib.sha256(json.dumps(art,sort_keys=True,ensure_ascii=False).encode()).hexdigest()[:16]!=visuals['artworkHash']:
                raise RuntimeError('Changed research card: '+key)
        if sum(delivery[e]['bytes'] for e in EDITIONS[:3])>8000000:
            raise RuntimeError('RNF-03 '+key)
        editions=[]
        for edition in EDITIONS:
            img=edition=='thumb'
            filename=key+('.png' if img else '.'+edition+'.glb')
            src=work/'web'/filename
            dest=ASSETS/('thumbs' if img else 'cars')/'formula'/str(car['year'])/filename
            actual=sha(src)[:16]
            report=delivery[edition]
            if report['sha256']!=actual or src.stat().st_size!=report['bytes']:
                raise RuntimeError(f'Checksum failed: {src}')
            editions.append([report['bytes'],actual,report.get('triangles',0)])
            if car['entered']:
                files.append((src,dest))
        if not car['entered']:
            assert key in SECONDARY
            continue
        steer=visuals['steering']
        controls_id=register(controls,{k:steer[k] for k in ('normal','up','rimM','lcdM','eyeBehindM','fixed') if k in steer})
        slots=visuals['profiles']
        assert slots['wheel_fl']==slots['wheel_fr'] and slots['wheel_rl']==slots['wheel_rr']
        wheels=register(profiles,[slots['wheel_fl'],slots['wheel_rl']])
        m=visuals['metrics']
        records[key]=dict(team=car['teamRef'],chassis=art.get('displayChassis',car['chassis']),
            primary=key in primary,number=visuals['number'],files=editions,supplier=car['tyres'][0],
            metrics={k:m[k] for k in ('lengthM','widthM','heightM','wheelbaseM','trackFrontM','trackRearM','noseZ','tailZ')},
            tyres=wheels,controls=controls_id,centre=steer['centre'],screen=steer['screen'],
            cockpit=visuals['cockpit']['rimM'],mounts=visuals['mounts'])
        if car.get('replacement'):
            records[key]['replacement']=True
        if 'wheel_ml' in m['wheelHubs']:
            if not (slots['wheel_ml']==slots['wheel_mr']==slots['wheel_fl']
                    and m['wheelHubs']['wheel_ml'][2]==m['wheelHubs']['wheel_mr'][2]
                    and -m['wheelbaseM'] < m['wheelHubs']['wheel_ml'][2] < 0):
                raise ValueError('Incompatible tandem axle: '+key)
            records[key]['tandem']=-m['wheelHubs']['wheel_ml'][2]
        if car['year']>=2018:
            records[key]['seating']={k:visuals['cockpit'][k] for k in ('headM','eyeM')}
    manifest['hash']=signature(manifest)
    return manifest,files


def signature(manifest):
    body=dict(manifest,hash='')
    return hashlib.sha256(json.dumps(body,ensure_ascii=False,sort_keys=True).encode()).hexdigest()[:16]


def amend(installed,update):
    """Update an explicit set of models in a complete local installation.

    Table offsets belong to their own manifest. Re-intern in catalogue
    order to preserve untouched cars' wheel and steering calibrations,
    even if a changed record shared either calibration with another.
    """
    for doc in (installed,update):
        if signature(doc)!=doc['hash']:
            raise ValueError('Formula manifest checksum mismatch')
    if installed['version']!=update['version']:
        raise ValueError('This installation requires a full publish')
    for pair,entry in installed['legacy'].items():
        if update['legacy'].get(pair)==entry:
            continue
        key=entry[0]
        replacement=update['cars'].get(key,{})
        if (pair in update['legacy'] or not INDEX.get(key,{}).get('replacement')
                or not replacement.get('replacement') or not replacement.get('primary')
                or pair!=key[:5]+replacement['team']):
            raise ValueError('Missing or changed legacy entry: '+pair)
    eligible=[k for k,car in INDEX.items() if not car['existing'] and car['entered']]
    if set(installed['cars']) | set(update['cars']) != set(eligible):
        raise ValueError('Incompatible catalogue')
    merged=dict(update,profiles=[],controls=[],cars={})
    for key in eligible:
        source=update if key in update['cars'] else installed
        record=source['cars'][key].copy()
        for field,array in (('tyres','profiles'),('controls','controls')):
            row=source[array][record[field]]
            record[field]=register(merged[array],row)
        merged['cars'][key]=record
    merged['hash']=signature(merged)
    return merged


def formatted(manifest):
    obj=manifest.copy()
    cars=obj.pop('cars')
    encode=lambda item:json.dumps(item,separators=(',',':'),ensure_ascii=False)
    lines=[f'  "{k}": {encode(v)},' for k,v in obj.items()]
    rows=[f'    "{k}": {encode(v)}' for k,v in cars.items()]
    return ('{\n'+'\n'.join(lines)+'\n  "cars": {\n'+',\n'.join(rows)+'\n  }\n}\n').encode()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--install',action='store_true',help='Install verified cars into the local game and write the dedicated index')
    parser.add_argument('--update',nargs='+',help='Limit local installation to these years or chassis IDs')
    parser.add_argument('--stage',choices=['dev','check','build'],default='build')
    args=parser.parse_args()
    ids=[k for k,r in INDEX.items() if not r['existing']]
    if args.update and not args.install:
        parser.error('--update needs --install')
    if args.install:
        if args.stage!='build':
            parser.error('Only complete final models may be installed')
        guard()
        if args.update:
            ids=selection(args.update)
            from fleet_check import audit
            audit(ids,'runtime')
    else:
        ids=[k for k in ids if (CACHE/args.stage/k/'delivery.json').exists()]
    manifest,files=rows_for(ids,args.stage,args.install)
    if args.update:
        manifest=amend(load(DATA/'formula-assets.json'),manifest)
    n=len(manifest['cars'])
    if args.install:
        assert n==sum(r['entered'] and not r['existing'] for r in INDEX.values())
        for src,dest in files:
            atomic(dest,src)
        guard()
    target=DATA/'formula-assets.json' if args.install else CACHE/(args.stage+'-index.json')
    atomic(target,content=formatted(manifest))
    print(f'{n} competition models, {len(files)} game assets, {target.stat().st_size} bytes of metadata, {manifest["hash"]}')


if __name__=='__main__':
    main()

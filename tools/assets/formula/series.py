"""Queue for local, explicit sets of vehicles. Run with the Python distributed with Blender."""
import argparse
import concurrent.futures
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
from design import HERE, CACHE, DATA, ASSETS, INDEX, research, group, load

STUDIO='studio-6'
# Only the programs that actually create the source scene or an atlas. Running
# an audit, changing the gallery or editing the packaging can't stale a render.
CORE=('build','custom','design','finish','flanks','forms','hinges','instruments','livery','metrology',
      'occlusion','pit','rolling','rubber','shell','studio','surface','wings','frontdatum','forebody','cowling')


def settings(args):
    return {k:getattr(args,k) for k in ('ao','pixels','samples','views')}


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()


def fingerprint_legacy():
    manifest=DATA/'manager-assets.json'
    result={'manager-assets.json':sha(manifest)}
    for car in load(manifest)['cars']:
        assets=car['lods']+[car['hero']] if car.get('hero') else car['lods']
        for item in assets:
            rel=item['file']
            current=sha(ASSETS/rel)
            if not current.startswith(item['sha256']):
                raise ValueError(f'Legacy file failed its manifest hash: {rel}')
            result[rel]=current
        if car.get('thumb'):
            result[car['thumb']]=sha(ASSETS/car['thumb'])
    return result


def guard():
    proof=CACHE/'legacy-proof.json'
    original=fingerprint_legacy()
    if proof.exists():
        if original!=load(proof):
            raise ValueError('Legacy fleet has changed since the first read')
    else:
        store(proof,original)
    print(f'Protected {len(original)-1} original files and their manifest',flush=True)


def store(dest,value):
    interim=dest.with_suffix(f'.{os.getpid()}.part')
    interim.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n','utf-8')
    interim.replace(dest)


def selection(ids):
    out=[]
    for token in ids:
        if token=='all':
            out.extend(k for k,r in INDEX.items() if not r['existing'])
        elif len(token)==4 and token.isdecimal():
            out.extend(k for k,r in INDEX.items() if r['year']==int(token) and not r['existing'])
        elif token in INDEX and not INDEX[token]['existing']:
            out.append(token)
        else:
            raise ValueError('Unknown or protected: '+token)
    return list(dict.fromkeys(out))


def environment():
    cache=CACHE/'blender-home'
    (cache/'optix').mkdir(parents=True,exist_ok=True)
    env=dict(os.environ)
    env.update(BLENDER_USER_RESOURCES=str(cache),BLENDER_USER_CONFIG=str(cache/'config'),
               BLENDER_USER_EXTENSIONS=str(cache/'extensions'),BLENDER_USER_SCRIPTS=str(cache/'scripts'),
               PYTHONDONTWRITEBYTECODE='1',OPTIX_CACHE_PATH=str(cache/'optix'),XDG_CACHE_HOME=str(cache))
    return env


def visual_hash(key,args=None):
    from forms import shape_of
    from metrology import evidence
    d=INDEX[key]
    art=research(d)
    if not art:
        raise ValueError('Missing research for '+key)
    subgroup=HERE/'paint'/group(d['year'])
    from custom import FIRST
    files=[HERE/(mod+'.py') for mod in CORE]
    if key in ('2007-mclaren-mp4-22','2021-mercedes-f1-w12'):
        files.append(HERE/'showcase_pair.py')
    if key=='1993-mclaren-mp4-8':
        files.append(HERE/'mp48.py')
    if 1988<=d['year']<=1996:
        files.extend([HERE/'classic_front.py',HERE/'period_detail.py',
                      HERE/'research'/'front76'/f"{d['year']}.json"])
    if d['year'] <= 1987:
        files.extend([HERE/'heritage.py',HERE/'period_detail.py'])
    if 1998<=d['year']<=2009:
        files.extend(HERE/f'{stem}.py' for stem in ('upper98','rear98','tail98','nose98',
                                                    'wing98','tips98','mount98','links98','side98','mirrors98',
                                                    'instruments98','transaxle98'))
        if d['year']==2009:
            files.append(HERE/'wing15.py')
    if 2015<=d['year']<=2021:
        files.extend([HERE/'nose15.py',HERE/'wing15.py',HERE/'side15.py'])
    if d['year']>=2018:
        from halo import profile
        files.append(HERE/'halo.py')
    if d['year']==2026:
        files.append(HERE/'aero26.py')
    if d['year']>=2022:
        files.extend([HERE/'undertray.py',HERE/'foreflow.py',HERE/'floor22.py',HERE/'side22.py'])
    if 2022<=d['year']<=2025:
        files.extend([HERE/'covers.py',HERE/'aero22.py',HERE/'front22.py',HERE/'frontpaint.py'])
    if d['year']<=2021:
        files.append(HERE/'rearfoil.py')
    if 2009<=d['year']<=2021:
        files.append(HERE/'frontfence.py')
    if key in FIRST:
        files+=[HERE/'paint/reference.py']
    for path in subgroup.rglob('*.py'):
        if subgroup.name=='heritage' and path.name in ('bodywork.py','ground.py') and not 1977<=d['year']<=1985:
            continue
        if path.name in ('nose22.py','nosemarks22.py','nosepaint22.py') and d['year']<2022:
            continue
        if path.name.startswith('y') and path.name!=f"y{d['year']}.py":
            continue
        if path.name=='exposed.py' and 'exposed-engine' not in art.get('special',()):
            continue
        files.append(path)
    files+=[HERE/'sections.json',HERE/'envelopes.json',DATA/'balance/driver-figure.json',DATA/'balance/formula-tyres.json',DATA/'balance/tyre-markings.json']
    payload={f.relative_to(HERE.parents[2]).as_posix():sha(f) for f in sorted(files)}
    if 1998<=d['year']<=2009:
        from upper98 import profile as upper_profile
        from rear98 import profile as rear_profile
        from links98 import settings as link_profile
        from mirrors98 import settings as mirror_profile
        payload['mirrors98']=mirror_profile(key)
        payload['links98']=link_profile(key)
        payload['upper98']=upper_profile(key)
        payload['rear98']=rear_profile(key)
        payload['wing98']=load(HERE/'research'/'wing98'/f"{d['year']}.json")[key]
        payload['nose98']=load(HERE/'research'/'nose98'/f"{d['year']}.json")[key]
        payload['side98']=load(HERE/'research'/'side98'/f"{d['year']}.json")[key]
        payload['instruments98']=load(HERE/'research'/'instruments98'/f"{d['year']}.json")[key]
    if 2015<=d['year']<=2021:
        payload['nose15']=[load(HERE/'research'/'nose15'/f'{name}.json')[key]
                           for name in ('sections','mounting')]
        payload['wing15']=load(HERE/'research'/'wing15'/f"{d['year']}.json")[key]
        payload['side15']=load(HERE/'research'/'side15'/f"{d['year']}.json")[key]
    if d['year']>=2018:
        payload['halo']=profile(key)
    if d['year']>=2022:
        from foreflow import profile as fore_profile
        payload['foreflow']=fore_profile(key)
        payload['floor22']=load(HERE/'research'/'floor22'/f"{d['year']}.json")[key]
        payload['side22']=load(HERE/'research'/'side22'/f"{d['year']}.json")[key]
    if 2022<=d['year']<=2025:
        palette=HERE/'research'/'frontpaint'/f"{d['year']}.json"
        payload['frontpaint']=load(palette).get(key) if palette.is_file() else None
    parent=art.get('shape',{}).get('derivedFrom')
    if d['year']>=2011:
        payload['travel']=load(DATA/'balance/cameras.json')['aeroFlaps']
    payload.update(row=d,research=art,form=shape_of(key),edition=STUDIO,
                   dimensions=evidence(key,group(d['year']),d['year']),
                   parent=research(INDEX[parent]) if parent else None,**(settings(args) if args else {}))
    return hashlib.sha256(json.dumps(payload,ensure_ascii=False,sort_keys=True).encode()).hexdigest()


def verify_render(key,work,args):
    src=work/(key+'.blend')
    paths=[src,work/'geometry.json']+[work/f'level{i}.glb' for i in range(3)]+[work/(v+'.png') for v in args.views]
    if not all(p.is_file() and p.stat().st_size>100 for p in paths):
        raise RuntimeError(f'Missing source, render or glTF for {key}')
    r=load(work/'geometry.json')
    if r['id']!=key or len(r['triangles'])!=3:
        raise ValueError(key+' manifest')
    if min(r['triangles'].values())<4000 or r['triangles']['0']<90000:
        raise ValueError(key+' unexpected mesh density')
    return sha(src)


def require_current(key,work,packed=True):
    stamp=load(work/'source.json')
    if 'render' not in stamp or stamp['inputs']!=visual_hash(key,argparse.Namespace(**stamp['render'])):
        raise RuntimeError(f'Stale Blender inputs for {key}. Rebuild from source.')
    if packed and load(work/'compressed.json')!=dict(inputs=stamp['inputs'],pack=sha(HERE/'pack.mjs')):
        raise RuntimeError(f'Stale package for {key}. Re-run --pack-only.')
    return stamp


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('cars',nargs='*')
    parser.add_argument('--stage',choices=['dev','check','build'],default='build')
    parser.add_argument('--batch',type=int,default=10)
    parser.add_argument('--views',nargs='+',default=['hero','side','left','top','back','front','rear','cockpit','wheel','under'])
    parser.add_argument('--pixels',type=int,default=1600)
    parser.add_argument('--samples',type=int,default=32)
    parser.add_argument('--ao',type=int,default=36)
    parser.add_argument('--blender',type=Path,default=Path(os.environ.get('BLENDER',r'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe')))
    parser.add_argument('--ready',action='store_true',help='Only completed research records')
    parser.add_argument('--pack',action='store_true',help='Build KTX2/Meshopt deliveries after each batch')
    parser.add_argument('--pack-only',action='store_true')
    parser.add_argument('--workers',type=int,choices=[1,2,3],default=2)
    parser.add_argument('--force',action='store_true')
    parser.add_argument('--guard',action='store_true')
    parser.add_argument('--verify',action='store_true',help='Check current design, render, pack and blend hashes without rebuilding')
    args=parser.parse_args()
    logdir=CACHE/'logs'
    logdir.mkdir(parents=True,exist_ok=True)
    if args.guard:
        guard()
    queue=selection(args.cars)
    if args.ready:
        queue=[k for k in queue if research(INDEX[k])]
    if not queue:
        if args.guard:return
        parser.error('No cars to build')
    if shutil.disk_usage(CACHE).free<4500000000:
        raise RuntimeError('Less than 4.5 GB free')
    base=CACHE/args.stage
    if args.batch<1:
        parser.error('Batch size must be positive')
    if args.verify:
        errors=[]
        for key in queue:
            try:
                work=base/key
                stamp=require_current(key,work)
                if verify_render(key,work,argparse.Namespace(**stamp['render']))!=stamp['blend']:
                    raise ValueError(f'Blend checksum {key}')
            except (OSError,ValueError,RuntimeError,KeyError) as error:
                errors.append(str(error))
        if errors:
            raise RuntimeError(f'{len(errors)} pending: '+', '.join(errors))
        print(f'{len(queue)} source, scene and packing signatures verified.')
        return
    opts=environment()
    packhash=sha(HERE/'pack.mjs')
    packjobs=[]
    start=time.monotonic()
    def process(cmd,log):
        with log.open('wb') as stream:
            out=subprocess.run(cmd,cwd=HERE,env=opts,stdout=stream,stderr=subprocess.STDOUT,
                               creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        data=log.read_text('utf8',errors='replace')
        if out.returncode:
            print(data[-2300:],flush=True)
            raise RuntimeError(f'Exit {out.returncode}, see {log}')
        return data
    def package(key,sig):
        work=base/key
        log=logdir/f'{args.stage}-{key}-pack.log'
        process(['node','pack.mjs',args.stage,key,'--validate'],log)
        all_bytes=sum(x['bytes'] for x in load(work/'delivery.json').values())
        store(work/'compressed.json',dict(inputs=sig,pack=packhash))
        print(f'Packed {key} {all_bytes/1e6:.2f} MB with showroom',flush=True)
    if args.pack_only:
        fresh={key:require_current(key,base/key,packed=False)['inputs'] for key in queue}
    else:
        fresh={key:visual_hash(key,args) for key in queue}
    def needed(key):
        stamp=base/key/'source.json'
        return args.force or not stamp.is_file() or load(stamp)['inputs']!=fresh[key]
    batches=[queue[i:i+args.batch] for i in range(0,len(queue),args.batch)]
    print(f'Queue {len(queue)} cars, {len(batches)} groups, stage {args.stage}',flush=True)
    with concurrent.futures.ThreadPoolExecutor(args.workers) as pool:
        for i,batch in enumerate(batches):
            todo=[k for k in batch if needed(k)]
            if todo and not args.pack_only:
                log=logdir/f'{args.stage}-{todo[0]}-blender.log'
                print(f'Group {i+1}/{len(batches)} Blender {len(todo)}: {todo[0]} to {todo[-1]}',flush=True)
                process([str(args.blender),'--background','--factory-startup','--disable-autoexec','--threads','5',
                         '--python-exit-code','2','--python',str(HERE/'build.py'),'--',*todo,
                         '--stage',args.stage,'--blend','--glb','--levels','0','1','2',
                         '--ao',str(args.ao),'--views',*args.views,'--samples',str(args.samples),
                         '--pixels',str(args.pixels)],log)
                for key in todo:
                    proof=verify_render(key,base/key,args)
                    store(base/key/'source.json',dict(inputs=fresh[key],blend=proof,render=settings(args)))
            if args.pack or args.pack_only:
                for key in batch:
                    stamp=base/key/'compressed.json'
                    sig=load(base/key/'source.json')['inputs']
                    if args.force or not stamp.is_file() or load(stamp)!=dict(inputs=sig,pack=packhash):
                        packjobs.append(pool.submit(package,key,sig))
            for job in packjobs:
                if job.done():job.result()
            print(f'Group {i+1}/{len(batches)} sources checked. {time.monotonic()-start:.1f} s',flush=True)
        for job in packjobs:
            job.result()
    if args.guard:
        guard()
    print(f'Done {len(queue)} cars. {time.monotonic()-start:.1f} s',flush=True)


if __name__=='__main__':
    main()

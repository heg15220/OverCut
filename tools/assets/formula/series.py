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


def visual_hash(key,args):
    from forms import shape_of
    d=INDEX[key]
    art=research(d)
    if not art:
        raise ValueError('Missing research for '+key)
    subgroup=HERE/'paint'/group(d['year'])
    from custom import FIRST
    files=[f for f in HERE.glob('*.py') if f.name not in
            ('series.py','inventory.py','benchmark.py','publish.py','audit.py','report.py','gallery.py')]
    if key in FIRST:
        files+=[HERE/'paint/reference.py']
    else:
        files+=[p for p in subgroup.rglob('*.py') if not p.name.startswith('y') or p.name==f"y{d['year']}.py"]
    files+=[HERE/'sections.json',DATA/'balance/driver-figure.json']
    payload={str(f.name):sha(f) for f in sorted(files)}
    parent=art.get('shape',{}).get('derivedFrom')
    payload.update(row=d,research=art,form=shape_of(key),ao=args.ao,pixels=args.pixels,samples=args.samples,
                   parent=research(INDEX[parent]) if parent else None,views=args.views)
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
                    store(base/key/'source.json',dict(inputs=fresh[key],blend=proof))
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
    print(f'Done {len(queue)} cars. {time.monotonic()-start:.1f} s',flush=True)


if __name__=='__main__':
    main()

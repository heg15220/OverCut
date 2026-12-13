"""Compress the available Blender exports into a tagged preview, in parallel."""
import argparse, concurrent.futures, json, os, subprocess, time
from series import CACHE, HERE, selection, sha, load, store
from design import INDEX
def job(chunk):
    env=dict(os.environ,KTX_THREADS='2')
    folder=CACHE/'logs'
    folder.mkdir(parents=True,exist_ok=True)
    log=folder/('preview-'+chunk[0]+'.log')
    with log.open('wb') as stream:
        r=subprocess.run(['node','pack.mjs','check',*chunk,'--preview'],cwd=HERE,env=env,stdout=stream,stderr=subprocess.STDOUT)
    if r.returncode:
        print(log.read_text('utf-8',errors='replace')[-950:],flush=True)
        if len(chunk)==1:
            raise RuntimeError(f'Could not pack {chunk[0]}, see {log}')
        for k in chunk:
            job([k])
        return
    for k in chunk:
        p=CACHE/'check'/k
        store(p/'preview.json',dict(blend=sha(p/(k+'.blend')),pack=sha(HERE/'pack.mjs')))
    print('Packed',chunk[-1],len(chunk),round(time.monotonic()-start,1),flush=True)

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('ids',nargs='*')
    args.add_argument('--workers',type=int,default=6)
    args.add_argument('--force',action='store_true')
    a=args.parse_args()
    ids=selection(a.ids or ['all'])
    priority=selection('1991 1992 1993 1994 1995 1988 1989 1996 1997 1998 1999 2000 2001 2002 2003 1990'.split())
    ids=[k for k in priority if k in ids]+[k for k in ids if k not in priority]
    def stale(k):
        p=CACHE/'check'/k
        stamp=p/'preview.json'
        return (not stamp.is_file() or not (p/'delivery.json').is_file()
                or load(stamp)!=dict(blend=sha(p/(k+'.blend')),pack=sha(HERE/'pack.mjs')))
    ids=[k for k in ids if a.force or stale(k)]
    start=time.monotonic()
    print('Queue',len(ids),flush=True)
    with concurrent.futures.ThreadPoolExecutor(a.workers) as pool:
        list(pool.map(job,[ids[i:i+4] for i in range(0,len(ids),4)]))

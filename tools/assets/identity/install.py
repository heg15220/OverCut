"""Publish the identity pass locally, or restore the original web assets.

RF-3D-01/02/04/05/06 and RNF-02/03/04, SRS §7.2. No network. A restore
needs only this script, its local Python modules and the private output
folder. It never writes to the original archive or Blender source files.
"""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import tempfile
import time

from audit import DOCS, Manifest, audit, digest, ensure
from models import STAGED
from vault import BACKUP, DATA, OUT, REPO, WEB, inventory, read, rel, sha, verify, write

LEDGER=OUT/'installation.json'
WEB_PREFIX=rel(WEB)+'/'
REGISTRIES=[rel(DATA/name) for name in DOCS]


def targets(stock):
    # Restrict even a hand-edited ledger to the precise stock web perimeter.
    result=set(REGISTRIES)
    for name,item in stock.items():
        if not name.startswith(WEB_PREFIX):
            continue
        category=item['group']
        if category in ('formula','external') and name.endswith('.glb'):
            result.add(name)
        elif category=='previews' and name.endswith('.png') and Path(name).name[:4].isdigit():
            result.add(name)
    return result


def validated(entries,stock):
    ensure(set(entries)==targets(stock), 'Incomplete or foreign installation ledger')
    ordered=[]
    for name in sorted(entries,key=lambda k:(k in REGISTRIES,k)):
        path=REPO/name
        ensure(path.resolve()==path and path.is_relative_to(REPO) and
               (path.is_relative_to(WEB) or name in REGISTRIES), 'Unsafe target '+name)
        entry=entries[name]
        ensure((entry['original'],entry['sourceBytes'])==(stock[name]['sha256'],stock[name]['size']),
               'Stock disagreement '+name)
        ensure(entry['sha256']!=entry['original'] and len(entry['sha256'])==64 and entry['bytes']>0,
               'Invalid update '+name)
        ordered.append((name,entry))
    return ordered


def stage(name):
    if name in REGISTRIES:
        return Manifest/Path(name).name
    return STAGED/(REPO/name).relative_to(WEB)


def make_plan(stock):
    _,files=audit()
    entries={rel(WEB/k):{col:v[col] for col in ['original','sourceBytes','sha256','bytes']}
             for k,v in files.items()}
    for name in REGISTRIES:
        entries[name]=dict(original=stock[name]['sha256'],sourceBytes=stock[name]['size'],
                           sha256=sha(stage(name)),bytes=stage(name).stat().st_size)
    ordered=validated(entries,stock)
    if LEDGER.exists():
        ensure(read(LEDGER)==entries,'An installation was already sealed. Check its state first.')
    else:
        preflight(ordered,restore=False)
        write(LEDGER,json.dumps(entries,sort_keys=True,indent=1).encode())
        write(OUT/'installation.sha256',(sha(LEDGER)+'  installation.json\n').encode())
    return ordered


def load_plan(stock):
    ensure(sha(LEDGER)==(OUT/'installation.sha256').read_text('ascii').split()[0],
           'Invalid installation receipt')
    return validated(read(LEDGER),stock)


def current(path,entry):
    value=sha(path)
    if value==entry['original']:
        return 'original'
    if value==entry['sha256']:
        return 'updated'
    raise RuntimeError(f'Another update changed {path}. No overwrite performed.')


def preflight(ordered,restore,verify_only=False):
    desired='original' if restore else 'updated'
    def check(row):
        name,entry=row
        state=current(REPO/name,entry)
        if state==desired:
            return False
        ensure(not verify_only,'Unexpected installed version '+name)
        source=BACKUP/name if restore else stage(name)
        ensure(sha(source)==entry['original' if restore else 'sha256'], 'Missing or stale replacement '+name)
        return True
    with ThreadPoolExecutor(4) as pool:
        return [r for r,needed in zip(ordered,pool.map(check,ordered)) if needed]


def replace_verified(path,source,previous,expected):
    """Same-directory atomic swap. Check contents just before renaming."""
    content=source.read_bytes()
    ensure(digest(content)==expected,'Changed payload '+str(source))
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False,prefix='.overcut-',suffix='.part') as pending:
        pending.write(content)
        filename=Path(pending.name)
    ensure(sha(filename)==expected,'Corrupted temporary copy '+str(filename))
    for delay in (0,.05,.1,.2,.4,.8,1.6):
        if delay:
            time.sleep(delay)
        ensure(sha(path)==previous,'File changed during installation '+str(path))
        try:
            filename.replace(path)
            return
        except PermissionError:
            if delay==1.6:
                raise


def transfer(row,restore):
    name,entry=row
    source=BACKUP/name if restore else stage(name)
    old,new=(entry['sha256'],entry['original']) if restore else (entry['original'],entry['sha256'])
    replace_verified(REPO/name,source,old,new)


def publish(ordered,restore=False):
    # A previous interruption can only have left an exact mix of the two
    # documented versions. The preflight rejects every other case up front.
    todo=preflight(ordered,restore)
    done=[]
    try:
        for i,row in enumerate(todo,1):
            transfer(row,restore)
            done.append(row)
            if i%500==0:
                print(i,'of',len(todo),row[0],flush=True)
        preflight(ordered,restore,verify_only=True)
    except BaseException:
        # Keep a restore independent of a possibly missing build directory.
        # It is safe to resume with the same command after an interruption.
        if not restore:
            print('Rolling back',len(done),'completed swaps',flush=True)
            for row in reversed(done):
                transfer(row,True)
        raise
    print(len(todo),'files changed.',len(ordered),'verified. State:', 'stock' if restore else 'updated')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['prepare','install','check','restore','check-original','preview-restore'])
    action=parser.parse_args().action
    if action=='prepare':
        plan=make_plan(verify())
        print(sha(LEDGER),len(plan),'verified changes ready. Live files untouched.')
        return
    stock=verify() if action in ('install','restore') else inventory()
    plan=load_plan(stock)
    if action in ('install','restore'):
        publish(plan,action=='restore')
    elif action=='preview-restore':
        print(len(preflight(plan,True)),'changes to restore. Live files untouched.')
    else:
        preflight(plan,action=='check-original',verify_only=True)
        print(len(plan),'matching files',action)


if __name__=='__main__':
    main()

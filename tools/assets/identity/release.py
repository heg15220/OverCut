"""Private release of the 1976–2026 printed liveries. RF-3D-01/02/04/05/06.

Package only the replacements and their exact installation paths. A package
can be built as soon as its group has rendered. The final index needs the
complete sealed installation ledger and the installed files to agree.
"""
import argparse
import json
from pathlib import Path
import zipfile

from audit import DOCS, GALLERY, audit, catalog, digest, ensure
from install import LEDGER, load_plan, preflight
from models import EXTERNAL, RECEIPTS, STAGED, STUDIO, layers
from vault import DATA, OUT, WEB, WORK, inventory, read, rel, sha, write

DEST=OUT/'release'
EDITION='formula-20261229-1976-2026-libreas'
PERIODS=((1976,1979),(1980,1982),(1983,1990),(1991,1997),(1998,2007),(2008,2014),(2015,2026))
GROUPS={str(a):(a,b) for a,b in PERIODS}
SOURCES=['studio','external']
INDEX='distribucion.json'


def name(group):
    if group in SOURCES:
        return 'OverCut-Libreas-Texturas-'+group+'.zip'
    a,b=GROUPS[group]
    return f'OverCut-Libreas-Web-{a}-{b}.zip'


def items(group,rows):
    if group=='studio':
        for key,row in rows.items():
            if row['group']!='formula':
                continue
            meta=STUDIO/key/'identity.json'
            for leaf,layer in sorted(read(meta)['layers'].items()):
                ensure(leaf in ('coachwork.png','finish.png','right/coachwork.png','right/finish.png'),leaf)
                path=meta.parent/leaf
                yield path.relative_to(WORK).as_posix(),path,layer['sha256']
            yield meta.relative_to(WORK).as_posix(),meta,sha(meta)
        return
    if group=='external':
        for number in sorted(layers()):
            path=EXTERNAL/'paint'/(number+'.png')
            meta=path.with_suffix('.json')
            yield path.relative_to(WORK).as_posix(),path,read(meta)['sha256']
            yield meta.relative_to(WORK).as_posix(),meta,sha(meta)
        for leaf in ('index.json','decals.json'):
            path=EXTERNAL/leaf
            yield path.relative_to(WORK).as_posix(),path,sha(path)
        return
    a,b=GROUPS[group]
    for key,row in rows.items():
        if not a<=int(key[:4])<=b:
            continue
        for leaf in row['files'].values():
            meta=read(RECEIPTS/(leaf+'.json'))
            yield leaf,STAGED/leaf,meta['sha256']
        preview=row['files'].get('hero',row['files']['lod0'])
        log=read(GALLERY/'stage/reports'/(Path(preview).name+'.json'))
        yield row['thumbnail'],STAGED/row['thumbnail'],log['images']['thumb']


def package(group,rows):
    target=DEST/name(group)
    temp=target.with_suffix('.partial')
    if group not in SOURCES:
        a,b=GROUPS[group]
        audit([str(y) for y in range(a,b+1)])
    total=0
    with zipfile.ZipFile(temp,'w',allowZip64=False) as out:
        for leaf,path,expect in items(group,rows):
            payload=path.read_bytes()
            ensure(digest(payload)==expect,'Changed payload '+leaf)
            member=zipfile.ZipInfo(leaf,(2026,12,29,0,0,0))
            member.compress_type=zipfile.ZIP_DEFLATED if leaf.endswith('.json') else zipfile.ZIP_STORED
            out.writestr(member,payload)
            total+=1
    ensure(total and temp.stat().st_size<2_000_000_000, 'Empty or oversized '+str(temp))
    temp.replace(target)
    print(target.name,total,target.stat().st_size,sha(target),flush=True)


def index(rows):
    plan=dict(load_plan(inventory()))
    preflight(list(plan.items()),False,verify_only=True)
    records={}
    delivered=set()
    for group in [*GROUPS,*SOURCES]:
        path=DEST/name(group)
        with zipfile.ZipFile(path) as src:
            members=list(items(group,rows))
            ensure(src.namelist()==[leaf for leaf,_,_ in members], 'Archive order or coverage '+path.name)
            for leaf,_,expect in members:
                ensure(digest(src.read(leaf))==expect,'Mismatched archive member '+leaf)
                if group in GROUPS:
                    key=rel(WEB/leaf)
                    ensure(plan[key]['sha256']==expect and key not in delivered, 'Installation mismatch '+key)
                    delivered.add(key)
            records[path.name]=dict(bytes=path.stat().st_size,sha256=sha(path),files=len(members),
                                    glb=sum(k.endswith('.glb') for k in src.namelist()),
                                    png=sum(k.endswith('.png') for k in src.namelist()))
        print('checked',path.name,flush=True)
    for leaf in DOCS:
        write(DEST/leaf,(DATA/leaf).read_bytes())
        delivered.add(rel(DATA/leaf))
    ensure(delivered==set(plan),'Incomplete Web distribution')
    for source in (LEDGER,LEDGER.with_suffix('.sha256'),WORK/'audit.json'):
        write(DEST/source.name,source.read_bytes())
    summary=dict(edition=EDITION,packages=records,installation=sha(LEDGER),manifests=read(WORK/'audit.json')['manifests'])
    write(DEST/INDEX,(json.dumps(summary,indent=2)+'\n').encode())
    targets=sorted([*records,*DOCS,'installation.json','installation.sha256','audit.json',INDEX])
    sums=''.join(sha(DEST/leaf)+'  '+leaf+'\n' for leaf in targets)
    write(DEST/'SHA256SUMS.txt',sums.encode('ascii'))
    print('Release',len(targets)+1,'files',len(delivered),'installed files',summary['manifests'],flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('groups',nargs='+',choices=[*GROUPS,*SOURCES,'index','all'])
    args=parser.parse_args()
    DEST.mkdir(parents=True,exist_ok=True)
    rows=catalog()
    for group in [*GROUPS,*SOURCES]:
        if group in args.groups or 'all' in args.groups:
            package(group,rows)
    if 'index' in args.groups or 'all' in args.groups:
        index(rows)

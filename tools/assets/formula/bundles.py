"""Private, self-contained releases. No reference photograph is ever bundled.

RF-3D-01/02/04/05/06 and RNF-02/03/04, SRS §§7.2–7.3, ADR-001.
The installable tree, raw glTF scenes and editable sources travel separately.
"""
import argparse
import hashlib
import struct
import zipfile
from publish import CACHE, INDEX, ASSETS, DATA, OUTPUT, EDITIONS, sha, atomic, rows_for, guard
from series import STUDIO, load, require_current

WORK=CACHE/'build'
DEST=CACHE/('release-'+STUDIO)
# Bound the raw scene and editable archives as well as the smaller web deliveries.
RANGES=[(1976,1978),(1979,1981),(1982,1984),(1985,1987),
        (1988,1990),(1991,1995),(1996,2001),(2002,2016),(2017,2026)]
IDS=[k for k,r in INDEX.items() if not r['existing']]
KINDS=('Web','GLB','Blender')


def selected(a,b):
    return [k for k in IDS if a<=INDEX[k]['year']<=b]


def filename(kind,a,b):
    return f'OverCut-F1-{kind}-{a}-{b}.zip'


def folder_for(key):
    return (key[:4] if INDEX[key]['entered'] else 'Estudios')+'/'+key+'/'


def web_members(key,base):
    files=load(base/'delivery.json')
    for edition in EDITIONS:
        img=edition=='thumb'
        name=key+('.png' if img else '.'+edition+'.glb')
        dest=('thumbs' if img else 'cars')+'/formula/'+key[:4]+'/'+name
        src=base/'web'/name
        if not sha(src).startswith(files[edition]['sha256']) or src.stat().st_size!=files[edition]['bytes']:
            raise ValueError(f'Corrupt export {src}')
        yield src,dest


def archive_members(kind,ids):
    for k in ids:
        base=WORK/k
        stamp=require_current(k,base)
        folder=folder_for(k)
        if kind=='Blender':
            source=base/(k+'.blend')
            if sha(source)!=stamp['blend']:
                raise ValueError('Unexpected source '+k)
            yield source,folder+source.name
        elif kind=='GLB':
            for n in range(3):
                src=base/f'level{n}.glb'
                with src.open('rb') as f:
                    if struct.unpack('<4sII',f.read(12))!=(b'glTF',2,src.stat().st_size):
                        raise ValueError(f'GLB header {src}')
                yield src,folder+k+('' if not n else f'.lod{n}')+'.glb'
            if not INDEX[k]['entered']:
                # Keep the archive versions accessible without adding them
                # to the playable catalogue or its file tree.
                for src,_ in web_members(k,base):
                    yield src,folder+'Web/'+src.name
        elif kind=='Web' and INDEX[k]['entered']:
            yield from web_members(k,base)


def zipset(kind,a,b):
    ids=selected(a,b)
    final=DEST/filename(kind,a,b)
    temp=final.with_suffix('.partial')
    compressed=kind=='GLB'
    with zipfile.ZipFile(temp,'w',zipfile.ZIP_DEFLATED if compressed else zipfile.ZIP_STORED,
                         compresslevel=2 if compressed else None,allowZip64=False) as archive:
        for src,target in archive_members(kind,ids):
            archive.write(src,target)
    if temp.stat().st_size>=2_000_000_000:
        raise ValueError(f'Split oversized archive {final.name}')
    temp.replace(final)
    print(final.name,final.stat().st_size,sha(final),flush=True)


def check_bundle(kind,a,b):
    """Reread and decompress every entry, including all three raw LODs."""
    final=DEST/filename(kind,a,b)
    expect=dict((target,src) for src,target in archive_members(kind,selected(a,b)))
    with zipfile.ZipFile(final) as archive:
        if sorted(archive.namelist())!=sorted(expect):
            raise ValueError('Wrong archive content '+final.name)
        for name,src in expect.items():
            with archive.open(name) as f:
                checksum=hashlib.file_digest(f,'sha256').hexdigest()
            if sha(src)!=checksum:
                raise ValueError(f'Archive differs from build {final.name} / {name}')
            if kind=='Web' and sha(ASSETS/name)!=checksum:
                raise ValueError(f'Archive differs from installed game {name}')
    print(f'{final.name} verified, {len(expect)} members',flush=True)
    return final


def hashes():
    from fleet_check import REPORT
    guard()
    manifest,_=rows_for(IDS)
    if manifest['edition']!=STUDIO or load(DATA/'formula-assets.json')!=manifest:
        raise ValueError('Install and verify the current game files before preparing the release')
    targets=[check_bundle(kind,a,b) for kind in KINDS for a,b in RANGES]
    for src in (DATA/'formula-assets.json',REPORT):
        dest=DEST/src.name
        atomic(dest,src)
        targets.append(dest)
    # Detect a new export after the final audit, including cars in Estudios.
    report=load(CACHE/'studio-audit.json')
    if report['csv']!=sha(REPORT) or report['catalogue']!=manifest['hash']:
        raise ValueError('Stale audit. Re-run fleet_check.py all --mode installed --report')
    for key in IDS:
        if report['receipts'][key]!=sha(WORK/key/'delivery.json'):
            raise ValueError('Changed after audit '+key)
    sums=''.join(sha(f)+'  '+f.name+'\n' for f in sorted(targets))
    atomic(DEST/'SHA256SUMS.txt',content=sums.encode('utf-8'))
    print(len(targets),'files plus checksum list,',sum(f.stat().st_size for f in targets),'bytes')


def local():
    for k in IDS:
        base=WORK/k
        require_current(k,base)
        out=OUTPUT/folder_for(k)
        for name,target in [('level0.glb',k+'.glb'),(k+'.blend',k+'.blend'),('hero.png','hero.png')]:
            atomic(out/target,base/name)
    print('Local',len(IDS),flush=True)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('kind',choices=[*KINDS,'local','hashes'])
    parser.add_argument('ranges',type=int,nargs='*',help='Zero-based era groups, default all')
    args=parser.parse_args()
    DEST.mkdir(parents=True,exist_ok=True)
    if args.kind=='local':
        local()
    elif args.kind=='hashes':
        hashes()
    else:
        for i in args.ranges or range(len(RANGES)):
            if not 0<=i<len(RANGES):
                parser.error('Invalid era group')
            zipset(args.kind,*RANGES[i])


if __name__=='__main__':
    main()

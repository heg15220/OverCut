"""Private release bundles. The editable sources never contain reference photographs."""
import argparse, json, zipfile, time, struct
from pathlib import Path
from publish import CACHE, INDEX, ASSETS, DATA, OUTPUT, EDITIONS, sha, atomic, formatted, rows_for, guard
from series import store

WORK=CACHE/'check'
DEST=CACHE/'release'
RANGES=[(1988,1990),(1991,1995),(1996,2001),(2002,2016),(2017,2026)]
IDS=[k for k,r in INDEX.items() if not r['existing']]

def selected(a,b):
    return [k for k in IDS if a<=INDEX[k]['year']<=b]

def zipset(kind,a,b):
    ids=selected(a,b)
    final=DEST/f'OverCut-F1-{kind}-{a}-{b}.zip'
    temp=final.with_suffix('.partial')
    compressed=kind=='GLB'
    with zipfile.ZipFile(temp,'w',zipfile.ZIP_DEFLATED if compressed else zipfile.ZIP_STORED,
                         compresslevel=1 if compressed else None,allowZip64=False) as z:
        for k in ids:
            p=WORK/k
            folder=(str(INDEX[k]['year']) if INDEX[k]['entered'] else 'Estudios')+'/'+k+'/'
            if kind=='Blender':
                src=p/(k+'.blend')
                assert sha(src)==json.loads((p/'source.json').read_text())['blend'], k
                z.write(src,folder+src.name)
            elif kind=='GLB':
                src=p/'level0.glb'
                with src.open('rb') as f:
                    assert struct.unpack('<4sII',f.read(12))==(b'glTF',2,src.stat().st_size)
                z.write(src,folder+k+'.glb')
            elif kind=='Web':
                if not INDEX[k]['entered']:continue
                info=json.loads((p/'delivery.json').read_text())
                for edition in EDITIONS:
                    img=edition=='thumb'
                    name=k+('.png' if img else '.'+edition+'.glb')
                    src=p/'web'/name
                    assert sha(src)[:16]==info[edition]['sha256'],k
                    z.write(src,('thumbs' if img else 'cars')+'/formula/'+k[:4]+'/'+name)
    temp.replace(final)
    print(final.name,final.stat().st_size,sha(final),flush=True)

def install():
    guard()
    for k in IDS:
        p=WORK/k
        assert json.loads((p/'preview.json').read_text())['blend']==sha(p/(k+'.blend')),k
    manifest,files=rows_for(IDS,'check',False)
    assert len(manifest['cars'])==378
    manifest['edition']='preview-1'
    for f,target in files:atomic(target,f)
    guard()
    atomic(DATA/'formula-assets.json',content=formatted(manifest))
    print(len(manifest['cars']),len(files),manifest['hash'],flush=True)

def local():
    for k in IDS:
        p=WORK/k
        out=OUTPUT/(k[:4] if INDEX[k]['entered'] else 'Estudios')/k
        for f,name in [('level0.glb',k+'.glb'),(k+'.blend',k+'.blend'),('hero.png','hero.png')]:
            atomic(out/name,p/f)
    print('Local',len(IDS),flush=True)

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('kind',choices=['Blender','GLB','Web','install','local','hashes'])
    args.add_argument('ranges',type=int,nargs='*')
    a=args.parse_args()
    DEST.mkdir(parents=True,exist_ok=True)
    if a.kind=='install':install()
    elif a.kind=='local':local()
    elif a.kind=='hashes':
        files=sorted(DEST.glob('OverCut-F1-*.zip'))
        txt=''.join(sha(f)+'  '+f.name+'\n' for f in files)
        (DEST/'SHA256SUMS.txt').write_text(txt,'utf8')
        print(len(files),sum(f.stat().st_size for f in files))
    else:
        for i in a.ranges or range(len(RANGES)):zipset(a.kind,*RANGES[i])

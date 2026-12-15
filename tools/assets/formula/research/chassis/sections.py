"""Cross-section inspection of the user's installed Sketchfab cars.

RF-3D-01/05/06 and RNF-02/03/04, SRS §§7.2–7.3. Read-only guides in the
local cache, never fed to the builder. The models differ in scale, scope and
reliability. Verify each interpretation against racing photographs and the
applicable rules. Do not copy meshes or derive a livery from the GLBs.
"""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import time

import numpy as np

HERE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(HERE))
from design import CACHE, DATA, ASSETS, load

DEST = CACHE / 'sketchfab-study'
POD = (.1,.16,.23,.24,.30,.33,.36,.39,.42,.48,.51,.53,.57,.60,.63,.66,.70,.74)
LONG = (-100,-60,-30,0,25,30,35,55,60,80,100,120,140,165,190)
CROSS = (-460,-250,-240,-150,-75,0,75,150,200,*range(250,1501,10))


def source(car):
    file = car['lods'][0]
    script = Path(__file__).with_name('measure.mjs')
    encoded = subprocess.check_output(['node', str(script), str(ASSETS/file['file']), file['sha256']])
    header, buf = encoded.split(b'\n',1)
    names = json.loads(header)
    triangles = np.frombuffer(buf,dtype='<f4').reshape(-1,3,3)
    keep = np.repeat([not n.lower().startswith(('wheel_', 'tyre_', 'tire_', 'steering_wheel'))
                      for n, material, length in names], [length for _, _, length in names])
    assert len(triangles)==len(keep) and np.isfinite(triangles).all()
    return triangles[keep].astype(float)


def window(t, lo, hi):
    return t[((t.min(axis=1)<=hi) & (t.max(axis=1)>=lo)).all(axis=1)]


def slice_at(t, axis, depth):
    # Half-open convention at vertices, including symmetry-plane seams.
    above = t[:,:,axis] > depth
    cut = t[above.any(axis=1) & ~above.all(axis=1)]
    if not len(cut):
        return np.empty((0,2,2))
    hits = cut[:,:,axis] > depth
    ind, start = np.nonzero(hits != np.roll(hits,-1,axis=1))
    a, b = cut[ind,start], cut[ind,(start+1)%3]
    u = (depth-a[:,axis])/(b[:,axis]-a[:,axis])
    q = np.delete(a+(b-a)*u[:,None],axis,1).reshape(-1,2,2)
    return q[((q[:,0]-q[:,1])**2).sum(axis=1)>.0001]


def segments(points):
    return np.round(points,2).tolist()


def record(path, value):
    path.write_text(json.dumps(value,ensure_ascii=False,separators=(',',':'))+'\n','utf-8')


def inspect(car):
    tag = f"{car['season']}-{car['teamRef']}"
    folder = DEST/tag
    folder.mkdir(exist_ok=True,parents=True)
    t = source(car)
    wb = round(1000*car['metrics']['wheelbaseM'],2)
    info = {name:car[name] for name in ('season','teamRef','author','source','license','chassis',
            'riskRipped','provenanceConfidence','metrics')}
    info.update(id=tag,wb=wb,sha256=car['lods'][0]['sha256'])
    record(folder/'source.json',info)
    pod = window(t,[245,0,48],[875,wb*.8,795])
    record(folder/'pod.json',dict(stations={f'{a:.2f}':segments(slice_at(pod,1,wb*a)) for a in POD},
                                  horizontal={str(h):segments(slice_at(pod,2,h)) for h in (125,180,190,235,290,300,365,430,470,490,545,610)}))
    if car['season']<=2009:
        engine = window(t,[-365,-450,170],[365,.67*wb,1095])
        record(folder/'engine.json',dict(
            cross={str(y):segments(slice_at(engine,1,y)) for y in range(-400,round(.67*wb),40)},
            vertical={str(x):segments(slice_at(engine,0,x)) for x in range(0,351,25)},
            plan={str(h):segments(slice_at(engine,2,h)) for h in range(180,1051,25)}))
        rear = window(t,[-2,-850,118],[600,140,1055])
        record(folder/'rear.json',{str(x):segments(slice_at(rear,0,x)) for x in range(0,576,25)})
    top = window(t,[-365,.24*wb,575],[365,.75*wb,1050])
    if car['season']>=2018:
        record(folder/'halo.json',dict(
            cross={str(y):segments(slice_at(top,1,.5*wb+y)) for y in range(-675,776,25)},
            vertical={str(x):segments(slice_at(top,0,x)) for x in range(0,351,25)},
            plan={str(h):segments(slice_at(top,2,h)) for h in range(650,1051,25)}))
    t[:,:,1]-=wb
    assert t[:,:,2].min()>-100 and t[:,:,1].max()<1900, tag
    wing = window(t,[-2,225,-30],[1080,1800,665])
    nose = window(t,[-310,-500,0],[310,1800,820])
    record(folder/'wing.json',{str(x):segments(slice_at(wing,0,x)) for x in range(0,1076,25)})
    record(folder/'nose.json',dict(
        longitudinal={str(x):segments(slice_at(nose,0,x)) for x in LONG},
        transverse={str(y):segments(slice_at(nose,1,y)) for y in CROSS}))
    return tag


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('selection',nargs='*')
    args=parser.parse_args()
    cars=[c for c in load(DATA/'manager-assets.json')['cars'] if (1998<=c['season']<=2009 or c['season']>=2015) and
          (not args.selection or str(c['season']) in args.selection or c['teamRef'] in args.selection)]
    if not cars:
        parser.error('No cars')
    start=time.monotonic()
    for c in cars:
        print(inspect(c),round(time.monotonic()-start,1),flush=True)


if __name__=='__main__':
    main()

"""Offline Y250–endplate checks on generated Blender surfaces, not just knots.

Run with Blender in background and --python-exit-code 2. See README.md.
No rendering, no asset installation, no generated files.
"""
from pathlib import Path
import sys

import numpy as np

HERE=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]

from build import Car, Finish
from design import INDEX, research
from frontdatum import diagonal
from frontfence import area
from hinges import nearest
from probe import front_clearance, projected_side
from shell import shell
from wing15 import front, workshop


def actual(part,ranges):
    v=np.asarray(part.pts)
    for start,m,n,k in ranges:
        rows=v[start:start+m*(n+k)].reshape(n+k,m,3)
        if np.any(np.diff(rows[:,:,0],axis=1)<=0):
            raise ValueError(f'{part.build.id} reversed span station')
        yield rows[:n],rows[n:]


def cut(rows,x):
    return np.stack([np.stack([np.interp(x,row[:,0],col) for col in row[:,1:].T],axis=-1)
                     for row in rows],axis=1)


def clearance(lower,upper,step=.004):
    """Intersect the actual chord rings with a family of YZ planes after
    leaning the cheek. Include both ends of each common interval. The
    returned gap is the minimum over segments, not just over vertices.
    """
    left=max(lower[:,0,0].max(),upper[:,0,0].max())
    right=min(lower[:,-1,0].min(),upper[:,-1,0].min())
    if not right>left:
        raise ValueError('Blades have no common chord plane')
    x=np.linspace(left,right,1+int(np.ceil((right-left)/step)))
    a=cut(lower,x)
    b=cut(upper,x)
    # A monotone chord has one height per longitudinal station. Check
    # ordering at each break of either polygon before testing distances.
    if np.any(np.diff(a[:,:,0],axis=1)>1.e-7) or np.any(np.diff(b[:,:,0],axis=1)>1.e-7):
        raise ValueError('Folded aerofoil in a longitudinal cut')
    overlaps=a[:,-1,0]<b[:,0,0]
    if not overlaps.all():
        raise ValueError('Uncovered trailing edge')
    for ya,yb in zip(a,b):
        at=np.concatenate((ya[ya[:,0]>=yb[-1,0],0],yb[yb[:,0]<=ya[0,0],0]))
        at=at[(at>=ya[-1,0])&(at<=yb[0,0])]
        top=np.interp(at,yb[::-1,0],yb[::-1,1])
        bottom=np.interp(at,ya[::-1,0],ya[::-1,1])
        if np.any(top<=bottom):
            raise ValueError('Intersecting blades')
    return x,nearest(a,b)


def normals(grids):
    """Worst vertical-plane normal departure outboard of 400 mm. Either
    triangulation of a quad is possible, so test all four corner normals.
    """
    diag=np.array((1.,-.2,0.))/np.hypot(1.,.2)
    worst=[]
    for j,(up,low) in enumerate(grids):
        bound=0.
        for rows in (up,low,np.stack((up[0],low[0])),np.stack((up[-1],low[-1]))):
            root=rows[:-1,:-1]
            alt=rows[1:,1:]
            vx=rows[:-1,1:]-root
            vy=rows[1:,:-1]-root
            mask=alt[:,:,0]>.400001
            for dx in (vx,alt-rows[1:,:-1]):
                for dy in (vy,alt-rows[:-1,1:]):
                    n=np.cross(dx[mask],dy[mask])
                    q=np.abs(n@diag)/np.maximum(np.linalg.norm(n,axis=1),1.e-12)
                    if np.amax(q)>bound:
                        bound=np.amax(q)
                        pos=root[mask][np.argmax(q)]
        worst.append([round(float(np.degrees(np.arcsin(bound))),3),round(float(pos[0]*1000),2)])
    return worst


def check_plate(d,m,spec,faults):
    """Signed clearances of the inclined virtual cheek, and area of the
    rolled outline projected from its final lateral position. Checking
    the nominal station alone would miss a leaning edge outside the box.
    """
    year=d.year
    lo,hi=(.910,.950) if year>=2019 else (.760,.850) if year>=2017 else (.685,.775)
    span=.22 if year>=2019 else .195
    shift=.001*spec['lean']/span
    _,drift=diagonal(year)
    points=[]
    for y,z in m['plate']:
        offset=shift*(z-d.floorZ-.08)
        if not lo<=m['plateX']+offset<=hi:
            faults['virtual cheek x']=round(1000*(m['plateX']+offset),3)
        points.append((y-offset*drift,z))
    size=abs(area(points))*1.e6
    if size<m['minSideMm2'] or abs(size-m['sideMm2'])>.15:
        faults['inclined cheek area']=round(size,3)
    if year>=2019 and abs(np.degrees(np.arctan(shift)))>15.:
        faults['virtual cheek normal']=shift
    if 'sensor' in spec:
        x,y,z=spec['sensor']
        if not (20<=x<=50 and 65<y<550 and 95<z<=(286 if year>=2019 else 261)):
            faults['sensor']=[x,y,z]


def check_plan(d,m,spec,faults):
    """Catch silent collapses of the span, including the shoulder near
    X400 and a partial trailing blade that should end before the wall.
    """
    x=np.arange(.4,m['plateX']-.002,.002)
    main=np.asarray(m['profile'])
    first=np.interp(x,main[:,0],main[:,1])
    aft=[]
    for j,leaf in enumerate(m['leaves']):
        cells=np.asarray(leaf)
        if abs(abs(cells[0,0])*1000-spec['starts'][j])>1.e-5:
            faults['root']=j+1
        last=j==len(m['leaves'])-1
        target=spec['stop']*.001 if last and 'stop' in spec else m['plateX']
        if abs(cells[-1,0]-target)>1.e-6:
            faults['last rib']=j+1
        aft.append(np.interp(x,cells[:,0],cells[:,1]-cells[:,3],left=np.inf,right=np.inf))
        if np.min(cells[:,3])<=0 or np.min(cells[:,4])<0:
            faults['inverted chord']=j+1
    chord=(first-np.min(aft,axis=0))*1000
    # Sanity bands for the chosen builds, independent of the FIA bounds.
    if np.min(chord)<350. or np.max(chord)>583.:
        faults['span collapse']=[round(float(t),3) for t in (np.min(chord),np.max(chord))]
    if d.year>=2019 and (len(spec['bridges'])*len(aft)>16 or spec.get('trim',[0])[-1]>10):
        faults['adjusters']=len(spec['bridges'])


def inspect(d):
    m=d.aero_section['front']
    spec=workshop(d.year)[d.id]
    part=d.parts['front_wing']
    grids=list(actual(part,m['grids']))
    faults={}
    parts=[part,d.parts['front_wing_ep_l'],d.parts['front_wing_ep_r']]
    for p in parts:
        if sum(map(len,p.faces))!=len(p.uv) or not np.isfinite(p.pts).all() or not np.isfinite(p.uv).all():
            faults[p.name]='UV mapping'
    if m['elements']!=d.form['flaps']+1 or len(grids)!=m['elements']:
        faults['count']=len(grids)
    if d.year>=2019 and (len(grids)!=5 or m['cascades']):
        faults['2019 restriction']=len(grids)
    if d.year<2019 and [len(bank) for bank in m['cascades']]!=[r['foils'] for r in spec['racks']]:
        faults['missing rack']=len(m['cascades'])
    check_plate(d,m,spec,faults)
    check_plan(d,m,spec,faults)
    angles=normals(grids) if d.year>=2019 else []
    if any(n>15. for n,x in angles):
        faults['profile normals']=angles
    all_gaps=[]
    pairs=[]
    cuts=[]
    for j,((upper,_),(_,lower)) in enumerate(zip(grids,grids[1:]),1):
        try:
            x,gaps=clearance(upper,lower)
        except ValueError as ex:
            faults[f'pair {j}']=str(ex)
            continue
        x*=1000
        gaps*=1000
        all_gaps.extend(gaps)
        lo,hi=np.argmin(gaps),np.argmax(gaps)
        pairs.append([round(float(t),3) for t in (x[lo],gaps[lo],x[hi],gaps[hi])])
        if gaps[lo]<5. or gaps[hi]>15.:
            faults[f'gap {j}']=[round(float(t),2) for t in (x[lo],gaps[lo],x[hi],gaps[hi])]
        cuts.append([round(float(x[0]),2),round(float(x[-1]),2),len(x)])
    if not all_gaps:
        all_gaps=[0.]
    return {'gap':[round(float(f(all_gaps)),3) for f in (min,max)],
            'faults':faults,'intervals':cuts,'normals':angles,'pairs':pairs}


def check(key,lod):
    d=Car(INDEX[key],research(INDEX[key]))
    d.lod=lod
    d.finish=Finish.layout(d)
    d.parts,d.aero_section,d.guide={},{},{}
    shell(d)
    front(d)
    results=inspect(d)
    faults=results['faults']
    clouds={k:np.asarray(p.pts) for k,p in d.parts.items() if k.startswith('front_wing')}
    for name,value in front_clearance(d,clouds).items():
        if value<0:
            faults[name]=value
    if d.year<=2016:
        area=projected_side(d)
        if area>20000:
            faults['inner area']=area
    wing=d.aero_section['front']
    if wing['sideMm2']<wing['minSideMm2'] or wing['shoeMm2']<wing.get('minShoeMm2',0):
        faults['area']=True
    if faults:
        raise ValueError(f'{key} LOD{lod} {faults}')
    Finish.mapping_for.cache_clear()
    return results


def main(args):
    chosen=[k for k,r in INDEX.items() if not r['existing'] and 2015<=r['year']<=2021
            and (not args or k in args or str(r['year']) in args)]
    if not chosen:
        raise ValueError('Select a new chassis or year in 2015–2021')
    stats=[]
    for key in chosen:
        stats.extend(check(key,lod) for lod in range(3))
    print(len(chosen),'chassis,',len(stats),'cases,',
          sum(c[2] for r in stats for c in r['intervals']),'section pairs,',
          min(r['gap'][0] for r in stats),'to',max(r['gap'][1] for r in stats),'mm')


if __name__=='__main__':
    main(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])

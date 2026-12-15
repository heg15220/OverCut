"""Section and volume regression checks for the 2015–21 radiators.

RF-3D-01, RF-3D-02, RF-3D-04/05/06, RNF-02/03/04, SRS §7.2.
Run in background Blender, with --python-exit-code 1. No textures generated
or files written. Optional arguments after -- are exact chassis IDs.
"""
import json
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree


HERE = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(HERE), str(HERE.parent/'.cache'/'atlas-libs')]

import flanks
import side15
from shell import nose_shell, tub
from pit import mirrors
from surface import Part
from build import Car
from design import INDEX, research
from finish import Finish


def mesh(part):
    """Use Blender's tessellation for both the concave caps and the quads."""
    part.join_skin()
    data = bpy.data.meshes.new('side15.check')
    try:
        data.from_pydata(part.pts, [], part.faces)
        data.calc_loop_triangles()
        faces = np.empty((len(data.loop_triangles),3), dtype=np.int32)
        data.loop_triangles.foreach_get('vertices', faces.ravel())
        points = np.asarray(part.pts)
        if not (np.isfinite(points).all() and np.isfinite(part.uv).all()):
            raise ValueError(f'Invalid point or UV on {part.name}')
        if len(part.uv) != len(data.loops):
            raise ValueError(f'Inconsistent UV count on {part.name}')
        # One triangle soup for clipping, one ray accelerator for the deck.
        bvh = BVHTree.FromPolygons(points, faces, all_triangles=True)
        return points[faces], bvh
    finally:
        bpy.data.meshes.remove(data)


def forbidden(triangles, constraints):
    """Exact clip against the open intersection of linear half-spaces.

    An edge or a large LOD2 triangle can touch a zone even when none of
    its vertices are inside. Do the cheap eliminations before clipping.
    """
    eps = 1e-6
    maybe = np.logical_and.reduce([c.max(axis=1)>eps for c in constraints])
    for i in np.flatnonzero(maybe):
        rows = np.column_stack(
            [triangles[i]] + [c[i]-eps for c in constraints])
        for k in range(3, rows.shape[1]):
            polygon = []
            a = rows[-1]
            for b in rows:
                if (b[k]>0) != (a[k]>0):
                    polygon.append(a + (b-a)*a[k]/(a[k]-b[k]))
                if b[k]>0:
                    polygon.append(b)
                a = b
            if len(polygon)<3:
                break
            rows = np.asarray(polygon)
        else:
            return tuple(np.rint(rows[:,:3].mean(axis=0)*1000).astype(int).tolist())


def envelope(d, triangles):
    x, y, z = triangles.transpose(2,0,1)
    x = abs(x)
    h, cc = z-d.floorZ, y-d.backY
    tests = {
        'width': (x-(.70 if d.year<2017 else .80),),
        'height': (x-.32, h-.6),
        'rear 800': (x-.375, .8-y, h-.5),
        'rear 400': (x-.375, .4-y, h-.3),
    }
    if d.year<2017:
        tests['taper'] = (cc-.625, .875-cc, x-.415+.7*(cc-.625))
        tests['taper2'] = (cc-.875, x-.24+.0787017*(cc-.875))
    else:
        diag = cc+.2679491924311227*(x-.32)
        tests['opening'] = (x-.32, .7-x, diag-.625, .7-diag)
        tests['ahead'] = (x-.32, diag-.625, h-(.475 if d.year<2019 else .35))
    for label, halfspaces in tests.items():
        bad = forbidden(triangles,halfspaces)
        if bad:
            yield f'{label}={bad}'


def visibility(d, trees):
    """Sample the prohibited visible area in plan, including its boundary."""
    misses = []
    for x in np.linspace(.320,.580,53):
        aft = .400-.2679491924311227*(x-.320)
        front = aft+.200 if d.year<=2018 else .550-.2679491924311227*max(.0,x-.505)
        for t in np.linspace(0,1,41):
            y = d.backY+aft+(front-aft)*t
            for sign in (-1,1):
                origin = (sign*x,y,d.floorZ+.610)
                if not any(tree.ray_cast(origin,(0.,0.,-1.),.110001)[0] is not None
                           for tree in trees):
                    misses.append((round(sign*x*1000),round((y-d.backY)*1000)))
    if misses:
        yield f'cover={len(misses)} {misses[0]}..{misses[-1]}'


class Casing(Part):
    """The small rubber gasket deliberately sits in the radiator wall."""
    def hose(self, *args, **kwargs):
        pass


def skin(d, others):
    """Check all non-neighbouring triangles on the main radiator shell.

    The two sides use the same positions and mirror only X. Explicitly
    exclude contacts at seams and the intentionally intersecting fittings.
    """
    rings = [flanks.land(d,side15.section(d,1,st)) for st in d.podStations]
    shell = Casing(d,'Duct')
    passage = side15._housing(d,shell,1,side15._spec(d),d.podStations,rings)
    tri, tree = mesh(shell)
    hits = np.asarray(tree.overlap(tree))
    if hits.size:
        pairs = hits[hits[:,1]>hits[:,0]]
        a,b = tri[pairs].transpose(1,0,2,3)
        common = (abs(a[:,:,None]-b[:,None,:])<1e-7).all(axis=3).any(axis=(1,2))
        if not common.all():
            yield f'intersecting casing triangles {pairs[~common][0]}'
    # A stay can be properly anchored in the fairing but still emerge
    # inside the passage. Check the inner wall and the radiator core.
    duct = Part(d,'Interior')
    duct.grid('weave',side15._closed(passage),wrap=True)
    side15._cap(duct,passage[-1],'duct',False)
    _, inner = mesh(duct)
    for name,part in others:
        if inner.overlap(part):
            yield f'{name} enters the inlet'


def mounted(d, blades, structures):
    """Require a chain of surface contacts back to the tub, tray or casing.

    Existing model topology is left alone. Virtual welds only identify the
    geometrically coincident ends of neighbouring UV islands during testing.
    """
    points = np.asarray(blades.pts)
    parents = list(range(len(points)+1))
    body = len(points)

    def root(i):
        while parents[i]!=i:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i

    def join(a,b):
        aa,bb = root(a),root(b)
        if aa!=bb:
            parents[max(aa,bb)] = min(aa,bb)

    welded = {}
    for i,xyz in enumerate(np.rint(points*1e6).astype(int)):
        join(i,welded.setdefault(xyz.tobytes(),i))
    for f in blades.faces:
        for i in f[1:]:
            join(i,f[0])
    # BVH contact tolerance of 0.08 mm on the aerodynamic devices.
    tree = BVHTree.FromPolygons(points,blades.faces,epsilon=.00008)
    for a,b in tree.overlap(tree):
        if a<b:
            join(blades.faces[a][0],blades.faces[b][0])
    for solid in structures:
        for a,_ in tree.overlap(solid):
            join(blades.faces[a][0],body)
    separate = {root(i) for i in range(len(points))}-{root(body)}
    for index in sorted(separate):
        yield f'unmounted device at {np.round(1000*points[index])} mm'


def check(key):
    d = Car(INDEX[key],research(INDEX[key]))
    d.finish = Finish.layout(d)
    counts = []
    for lod in range(3):
        d.lod, d.guide, d.parts = lod, {}, {}
        flanks.floor(d)
        flanks.pods(d)
        nose_shell(d)
        tub(d)
        mirrors(d)
        _, tub_tree = mesh(d.parts['Monocoque • nose'])
        _, mirror_tree = mesh(d.parts['Mirrors'])
        # Probe the parts between axles only. wings.flow_devices also
        # adds axle vanes, exhaust wings and rear-wing end plates.
        air = d.part('Aero • flow conditioners')
        for s in (-1,1):
            side15.flow(d,air,s)
        issues, trees, budget = [], [], 0
        for label in ('Floor • plank and diffuser', 'Flanks • radiators',air.name):
            tri, tree = mesh(d.parts[label])
            trees.append(tree)
            budget += len(tri)
            a,b,c = tri.transpose(1,0,2)
            norm = np.linalg.norm(np.cross(a-b,a-c),axis=1)
            bad = norm<1e-10
            if bad.any():
                issues.append(f'{label} {bad.sum()} degenerate triangles')
            issues.extend(f'{label} {s}' for s in envelope(d,tri))
        if d.year>=2017:
            issues.extend(visibility(d,trees[1:]))
        issues.extend(skin(d,[('tub',tub_tree),('vanes',trees[2]),('mirror',mirror_tree)]))
        issues.extend(mounted(d,air,[trees[0],trees[1],tub_tree]))
        if issues:
            raise ValueError(f'{key} LOD{lod} ' + ', '.join(issues))
        counts.append(budget)
    if not counts[0]>counts[1]>counts[2]:
        raise ValueError(f'{key} LOD sequence {counts}')
    print('TRI',key,*counts,flush=True)
    return counts


def validate_sources():
    def read(path):
        return json.loads(path.read_text(encoding='utf-8-sig'))

    spec = HERE/'research'/'side15'
    book = read(spec/'references.json')
    modern = spec.parent/'modern'
    more = read(modern/'extra-views.json')
    years = range(2015,2022)
    keys = sorted(k for k,v in INDEX.items() if v['year'] in years and not v['existing'])
    if sorted(book['chassis'])!=keys:
        raise ValueError('Incomplete photographic index')
    for year in years:
        profiles = side15._season(year)
        photos = read(modern/f'{year}.json')
        if sorted(profiles)!=[k for k in keys if INDEX[k]['year']==year]:
            raise ValueError(f'Chassis coverage in {year}')
        for k,r in profiles.items():
            ref = book['chassis'][k]
            images = photos[k]['sources'] + more.get(k,{}).get('sources',[])
            hashes = {v['sha256'][:16] for v in images if v.get('sha256')}
            if set(ref['view'].values())-hashes or not ref['technical']:
                raise ValueError(f'Photographic reference missing on {k}')
            if not ref['comparison'] or set(ref['comparison'])-set(book['sketchfab']):
                raise ValueError(f'Invalid mesh reference on {k}')
            if not (len(r['wall'])==3 and len(r['mouth'])==10 and
                    len(r['rim'])==4 and all(0<u<1000 for u in r['wall'])):
                raise ValueError(f'Invalid wall or mouth on {k}')
            if not 0<min(r['slots'],default=1) or r['slots']!=sorted(set(r['slots'])) or max(r['slots'],default=0)>=1000:
                raise ValueError(f'Invalid bargeboard cuts on {k}')
    return keys


def main():
    keys = validate_sources()
    requested = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    results = []
    for key in requested or keys:
        if key not in keys:
            raise ValueError(f'Not a new 2015–21 chassis: {key}')
        results.append(check(key))
    print('Verified',len(results),'chassis, maximum triangles by LOD',np.max(results,axis=0))


if __name__ == '__main__':
    main()

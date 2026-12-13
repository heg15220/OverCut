"""Read-only section study of the installed fleet. Run inside Blender 5.2."""
from pathlib import Path
import bpy
import json
import numpy as np
from mathutils import Vector

BASE = Path(__file__).resolve().parents[1] / '.cache'
sample = ['1988-mclaren','1994-benetton','1997-williams','2002-ferrari','2006-renault',
          '2009-brawn','2011-red-bull','2014-mercedes','2018-ferrari','2021-mclaren',
          '2022-ferrari','2025-mclaren','2026-ferrari']
stats = {}
for name in sample:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    file = BASE / 'out/cars' / f'{name}.lod0.glb'
    if not file.exists():
        continue
    bpy.ops.import_scene.gltf(filepath=str(file), merge_vertices=False)
    obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    points = []
    for ob in obs:
        coords = np.empty(3*len(ob.data.vertices), dtype='f')
        ob.data.vertices.foreach_get('co',coords)
        mat = np.array(ob.matrix_world)
        points.append(coords.reshape(-1,3) @ mat[:3,:3].T + mat[:3,3])
    v = np.concatenate(points)
    bounds = [[round(float(x),3) for x in fn(v,axis=0)] for fn in (np.min,np.max)]
    # Boundaries of the body centre, excluding tyres and wheels.
    sections = []
    for station in np.arange(0,5,.1):
        yz = v[(np.abs(v[:,1]-station)<.05) & (np.abs(v[:,0])<.56)]
        if len(yz) < 4: continue
        sections.append([round(float(x),3) for x in (station, np.percentile(yz[:,2],98),np.percentile(yz[:,2],2), np.max(abs(yz[:,0])))])
    stats[name] = dict(bounds=bounds, count=len(v), materials=len(bpy.data.materials),
                       objects=len(obs), sections=sections)
    print('Benchmark',name,bounds,len(v),len(obs),len(bpy.data.materials),flush=True)
(BASE / 'formula').mkdir(exist_ok=True)
(BASE / 'formula/benchmark.json').write_text(json.dumps(stats,indent=2))

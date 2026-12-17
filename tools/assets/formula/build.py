"""Blender 5.2 batch builder. See README.md for entry points. Never overwrites legacy cars."""
import argparse
import gc
import hashlib
import json
import os
from pathlib import Path
import sys
import time
import traceback

import bpy
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]
from design import CACHE, INDEX, Design, research
from finish import Finish
from rolling import rolling
from surface import Part
from studio import setup, frame, render
import metrology


class Car(Design):
    def part(self,key,pivot=(0,0,0),parent=None):
        if key not in self.parts:
            if self.lod and hasattr(self,'rig_origins'):
                pivot=self.rig_origins.get(key,pivot)
            self.parts[key]=Part(self,key,pivot,parent)
        return self.parts[key]

    def body(self):
        from shell import shell
        from wings import wings
        from pit import cockpit
        from custom import bodywork
        self.parts={}
        self.mounts={}
        self.guide={}
        self.aero_section={}
        shell(self)
        wings(self)
        cockpit(self)
        bodywork(self)
        if self.id in ('2007-mclaren-mp4-22','2021-mercedes-f1-w12'):
            from showcase_pair import detail
            detail(self)
        if 1988<=self.year<=1996:
            from period_detail import detail
            detail(self)
        if self.year <= 1987:
            from heritage import detail
            detail(self)

    def fit(self):
        self.lod=0
        self.finish=Finish.layout(self)
        self.body()
        metrology.reconcile(self,self.body)
        self.finish.mapping_for.cache_clear()
        self.parts.clear()

    def assemble(self,lod,partial=False):
        self.lod=lod
        self.parts={}
        self.mounts={}
        if not partial:
            self.body()
            if not hasattr(self,'as_built'):
                metrology.reconcile(self,self.body)
            elif lod==0:
                # A paint hook may add material assignments, never move
                # reference points after an inscription has been registered.
                measured=metrology.station_bounds(self)
                for field,value in measured.items():
                    if abs(self.as_built[field]-value)>.0001:
                        raise ValueError(f'{self.id} {field} changed during painting')
        # The inboard wishbones pick up the actual local profile of the nose.
        rolling(self)
        if lod==0:
            # Retessellating a curved foil can move an interpolated station by
            # fractions of a mm. All levels must share the exact same pivots.
            self.rig_origins={key:tuple(part.centre) for key,part in self.parts.items()
                              if key.startswith(('front_flap_','rear_flap','wheel_','steering_wheel'))}
        objects={}
        for name,p in self.parts.items():
            parent=objects[p.parent.name] if p.parent else None
            objects[name]=p.realise(parent)
        bpy.context.view_layer.update()
        tally=0
        for obj in objects.values():
            if obj.type=='MESH':
                tally+=len(obj.data.loop_triangles)
        self.parts.clear()
        return objects,tally


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.edit.use_global_undo=False
    bpy.context.preferences.filepaths.file_preview_type='NONE'
    gc.collect()


def export(file):
    opts=dict(filepath=str(file),export_format='GLB',export_cameras=False,export_lights=False,
              export_yup=True,export_animations=False,export_extras=False,export_skins=False,
              export_morph=False,export_vertex_color='ACTIVE',export_all_vertex_colors=False,
              export_materials='EXPORT',export_texcoords=True,export_normals=True,export_tangents=False,
              export_image_format='AUTO',export_apply=False,export_texture_dir='',check_existing=False)
    if 'FINISHED' not in bpy.ops.export_scene.gltf(**opts) or not file.is_file():
        raise RuntimeError(f'Export failed: {file.name}')


def glbpoint(p):
    return [round(x,5) for x in (p[0],p[2],-p[1])]


def record(d,triangles,objects,art):
    import numpy as np
    import cowling
    lows=[]
    highs=[]
    for o in objects.values():
        if o.type!='MESH': continue
        coords=np.empty(len(o.data.vertices)*3,dtype='f')
        o.data.vertices.foreach_get('co',coords)
        m=np.array(o.matrix_world)
        cloud=coords.reshape(-1,3) @ m[:3,:3].T + m[:3,3]
        lows.append(cloud.min(0))
        highs.append(cloud.max(0))
    lo,hi=np.min(lows,axis=0),np.max(highs,axis=0)
    width,length,height=[round(float(t),4) for t in (hi-lo)]
    metrics={'lengthM':length,'widthM':width,'heightM':height,'wheelbaseM':round(d.wb,5),
             'trackFrontM':round(2*d.wheels['wheel_fr'][0][0],5),'trackRearM':round(2*d.wheels['wheel_rr'][0][0],5),
             'wheelRadiusM':{k:v[2] for k,v in d.wheels.items()},
             'wheelHubs':{k:glbpoint(v[0]) for k,v in d.wheels.items()},'noseZ':round(float(-hi[1]),4),
             'tailZ':round(float(-lo[1]),4),'floorM':round(float(lo[2]),5),'scaleApplied':1,'wheels':'nodes'}
    return dict(id=d.id,year=d.year,teamRef=d.team,chassis=d.row['chassis'],number=d.number,supplier=d.tyre,
                metrics=metrics,triangles=triangles,profiles=d.profiles,mounts=d.mounts,
                cockpit=d.cockpit,steering=getattr(d,'steering',None),
                panels=sorted(d.drawn_panels),form=d.form,materials='period-2',
                undertray=getattr(d,'undertray',None),
                wing=getattr(d,'aero_section',{}),slot=getattr(d,'slot',None),
                projectedAreaMm2=getattr(d,'plate_area',None),
                engineCover=cowling.measurements(d) if hasattr(d,'cover') else None,
                dimensions=metrology.report(d,metrics) if hasattr(d,'as_built') else None,
                excluded=d.excluded,artworkHash=hashlib.sha256(
                    json.dumps(art,sort_keys=True,ensure_ascii=False).encode()).hexdigest()[:16])


def build(key,args):
    start=time.monotonic()
    row=INDEX[key]
    if row['existing']:
        raise ValueError(f'Protected existing asset: {key}')
    spec=research(row)
    if not spec:
        raise ValueError(f'Missing design record: {key}')
    d=Car(row,spec)
    work=CACHE/args.stage/key
    work.mkdir(parents=True,exist_ok=True)
    reset()
    print('BUILD',key,flush=True)
    if not args.rolling_only:
        d.fit()
    d.finish=Finish(d,work/'textures')
    report=None
    for lod in args.levels:
        bpy.context.scene.name=key
        bpy.context.scene['formula_id']=key
        bpy.context.scene['artwork']=json.dumps(spec,ensure_ascii=False)
        objects,tri=d.assemble(lod,args.rolling_only)
        print(f'LOD{lod} {tri} triangles {len(objects)} nodes',flush=True)
        if args.ao>0 and not args.rolling_only:
            from occlusion import shade
            start_ao=time.monotonic()
            shade(objects,lod,max(8,args.ao//(lod+1)))
            print(f'Accessibility {time.monotonic()-start_ao:.2f} s',flush=True)
        if lod==0:
            report=record(d,{0:tri},objects,spec)
            scene=setup(d,not args.cpu)
            frame(scene,d)
            if args.blend:
                bpy.context.preferences.filepaths.save_version=0
                bpy.ops.wm.save_as_mainfile(filepath=str(work/(key+'.blend')),compress=True,check_existing=False)
            for view in args.views:
                render(scene,d,work/(view+'.png'),view,args.pixels,args.samples)
        elif report:
            report['triangles'][lod]=tri
        if args.glb:
            export(work/f'level{lod}.glb')
        for o in objects.values():
            mesh=o.data
            bpy.data.objects.remove(o,do_unlink=True)
            if mesh:
                bpy.data.meshes.remove(mesh)
    if report:
        (work/'geometry.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n','utf8')
    d.finish.mapping_for.cache_clear()
    print(f'BUILT {key} {time.monotonic()-start:.2f} s',flush=True)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('cars',nargs='*')
    parser.add_argument('--list',type=Path)
    parser.add_argument('--stage',choices=['dev','build','check'],default='dev')
    parser.add_argument('--rolling-only',action='store_true')
    parser.add_argument('--ao',type=int,default=0,help='Number of full-sphere accessibility rays per high-detail vertex')
    parser.add_argument('--blend',action='store_true')
    parser.add_argument('--glb',action='store_true')
    parser.add_argument('--levels',type=int,nargs='+',choices=(0,1,2),default=[0])
    parser.add_argument('--views',nargs='*',default=['hero'])
    parser.add_argument('--cpu',action='store_true')
    parser.add_argument('--pixels',type=int,default=1280)
    parser.add_argument('--samples',type=int,default=12)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    if args.list:
        args.cars+=args.list.read_text('utf8').split()
    if not args.cars:
        parser.error('No cars requested')
    errors=[]
    for key in args.cars:
        try:
            build(key,args)
        except Exception:
            errors.append(key)
            traceback.print_exc()
            if len(errors)>=2:
                break
    if errors:
        raise RuntimeError(f'Failed: {errors}')


if __name__=='__main__':
    main()

"""Mi equipo, cars by form modules (RF-CAR-06, RF-3D-01/02/05, RNF-02/03). Guide: OWN-FORMS.md.

Every block of seasons has its own surfaces in own_forms/<era>.py, built with own_forms/kit.py. Eight interchangeable
parts (a/b/c) share the junction curves of their block. Nodes, materials and report are those of ownteam.py.

  blender -b --factory-startup --python-exit-code 2 --python ownform.py -- e2022 --clay --views hero back low --pixels 1100
  ... -- e2022 --levels 0 1 2 --glb --ao 24 --views hero --sheets
"""
import argparse
import importlib
import json
import sys
import time
from pathlib import Path

import bpy
import numpy as np

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]
from PIL import Image
from mathutils import Vector

import ownteam
from ownteam import OwnCar, OwnFinish, OwnPart, RIG, CACHE, load, record, shade, sweep, variant_of
import flanks
import halo
from build import export, reset
from own_forms.kit import FormPart

CATALOG=load(HERE/'own_forms/catalog.json')
VARIANTS=CATALOG['parts']
ownteam.VARIANTS=VARIANTS
RULES=load(HERE/'envelopes.json')
WORK=CACHE/'own2'
PARTS=list(VARIANTS)


class Skin(FormPart,OwnPart):
    pass


class FormCar(OwnCar):
    def __init__(self,era):
        self.module=importlib.import_module('own_forms.'+era)
        spec=self.module.SPEC
        ownteam.ERAS[era]=spec
        if 'halo' in spec:
            ownteam.ERAS['halo'][era]=spec['halo']
        super().__init__(era)

    def part(self,key,pivot=(0,0,0),parent=None):
        if key not in self.parts:
            pivot=getattr(self,'pivots',{}).get(key,pivot)
            self.parts[key]=Skin(self,key,pivot,parent)
        return self.parts[key]

    def close_ducts(self):
        """The brake ducts of the shared running gear are open behind; seen from the back they would be a hole."""
        from own_forms.kit import face
        for key,(at,_,_) in self.wheels.items():
            p=self.parts.get('carrier_'+key[-2:])
            if p is None: continue
            q=np.array([a for a in p.pts if abs(a[1]-at[1]-.01)<1e-6])
            if len(q)<6: continue
            c=(q.min(0)+q.max(0))/2
            q=q[np.argsort(np.arctan2(q[:,2]-c[2],q[:,0]-c[0]))]
            q=q[np.append(True,np.linalg.norm(np.diff(q,axis=0),axis=1)>1e-5)]
            face(p,'carbon',q,(0,-1,0))

    def comply(self):
        """Wings and diffuser inside the box of their rules (envelopes.json). The excess is taken from the outer part of
        the span and the upper part of the height, so roots, joints and pylons stay where the module put them."""
        rows=RULES['rows']; q=dict(zip(RULES['columns'],next(r for r in rows if r[0]<=self.spec['year']<=r[1])))
        top=q['topR']/1000+(.055 if q['datum']=='ref' else .005)
        wide={'frontWing':q['wingF']/2000,'rearWing':q['wingR']/2000,'diffuser':.610 if self.spec['year']<1998 else .540}
        for zone,half in wide.items():
            for v in 'abc':
                parts=[p for n,p in self.parts.items() if (n+'_').startswith(f'p_{zone}_{v}_') and p.pts]
                if not parts: continue
                P=np.concatenate([np.asarray(p.pts,float) for p in parts])
                reach,crown,tail=np.abs(P[:,0]).max(),P[:,2].max(),P[:,1].min()
                for p in parts:
                    a=np.asarray(p.pts,float)
                    if reach>half:
                        x=np.abs(a[:,0]); k=.30*half
                        a[:,0]=np.sign(a[:,0])*np.where(x>k,k+(x-k)*(half-k)/(reach-k),x)
                    if zone=='rearWing' and crown>top:
                        k=.62*top; a[:,2]=np.where(a[:,2]>k,k+(a[:,2]-k)*(top-k)/(crown-k),a[:,2])
                    if zone=='rearWing' and tail<-q['rear']/1000:
                        k=-.25; a[:,1]=np.where(a[:,1]<k,k+(a[:,1]-k)*(-q['rear']/1000-k)/(tail-k),a[:,1])
                    p.pts=list(map(tuple,a.tolist()))

        for v in 'abc':                                # nothing of ours under 20 mm: the plank keeps its section, thinner
            p=self.parts.get('p_floor_'+v)
            if p is None or not p.pts: continue
            a=np.asarray(p.pts,float); low=a[:,2].min(); k=.045
            if low<.0205:
                a[:,2]=np.where(a[:,2]<k,k+(a[:,2]-k)*(.0205-k)/(low-k),a[:,2]); p.pts=list(map(tuple,a.tolist()))

    def assemble(self,lod,only=None):
        from pit import bucket, wheel
        from rolling import rolling
        self.lod=self.finish.lod=lod
        self.finish.mapping.cache_clear()
        self.parts,self.guide,self.mounts,self.slots,self.joints={},{},{},{},{}
        self.only=only
        flanks.tray_z=lambda d,x,y:self.module.tray(d,abs(x),y)
        self.module.build(self)
        if self.halo:
            halo.fit(self)
        bucket(self)
        year=self.year
        self.year=2010 if 1998<=year<=2009 else year
        wheel(self)
        self.year=year
        if self.halo:
            sweep(self)
        rolling(self)
        self.close_ducts()
        if hasattr(self.module,'finish'):
            self.module.finish(self)
        self.comply()
        if lod==0:
            self.pivots={k:tuple(p.centre) for k,p in self.parts.items()}
        objects={}
        for name,p in self.parts.items():
            if not p.faces and name not in RIG:
                continue
            objects[name]=p.realise(objects[p.parent.name] if p.parent else None)
        bpy.context.view_layer.update()
        return objects,sum(len(o.data.loop_triangles) for o in objects.values() if o.type=='MESH')


# --- inspection ----------------------------------------------------------------------------------------------------

COLOURS={'nose':(.78,.05,.035),'tub':(.78,.05,.035),'sidepods':(.78,.05,.035),'cover':(.80,.78,.72),'floor':(.80,.55,.06),
         'frontWing':(.80,.78,.72),'rearWing':(.80,.78,.72),'mirrors':(.80,.78,.72),'halo':(.05,.055,.06),
         'bargeboards':(.80,.55,.06),'diffuser':(.80,.55,.06)}
# direction, centre as fractions or metres (x, y, z) from (rear axle..wheelbase), width of the frame in metres
def views(d):
    w=d.wb
    v={'hero':((.71,.84,.326),(0,.5*w,.36),5.3,0),'back':((-.67,-.88,.367),(0,.42*w,.36),5.3,0),'side':((1,0,0),(0,(d.noseY+d.tailY)/2,.5),5.9,1),
       'top':((0,0,1),(0,(d.noseY+d.tailY)/2,.5),5.9,1),'front':((0,1,.02),(0,0,.5),2.5,1),'rear':((0,-1,.02),(0,0,.5),2.5,1),
       'eye':((.62,1,.16),(0,.55*w,.35),5.2,0),'low':((.42,-1,-.02),(0,-.1,.32),2.1,0),'under':((.5,-.8,-.45),(0,.5*w,.2),5.2,0),
       'high':((.45,.75,.75),(0,.5*w,.35),5.3,0),'threeq':((.95,.35,.28),(0,.5*w,.36),5.5,0),
       'nose':((.72,.85,.42),(0,w+.42,.3),1.9,0),'frontWing':((.55,1,.42),(0,w+.62,.2),2.3,0),
       'bargeboards':((.95,.62,.30),(.45,.70*w,.30),1.7,0),'sidepods':((.86,.66,.34),(.35,.46*w,.40),2.5,0),
       'cover':((.75,-.62,.52),(0,.3*w,.60),2.6,0),'floor':((.75,.50,.62),(.35,.42*w,.15),3.3,0),
       'diffuser':((.36,-1,.04),(0,-.2,.24),1.6,0),'rearWing':((.62,-1,.32),(0,-.3,.66),1.75,0),
       'cockpit':((.55,.8,.75),(0,.56*w,.72),1.6,0),'joint':((.80,.55,.62),(.30,.57*w,.55),.85,0),'inlet':((.70,1,.30),(.42,.62*w,.36),.95,0)}
    v.update(getattr(d.module,'VIEWS',{}))
    return v


def shoot(scene,d,out,view,width,samples_,aspect=None):
    # The near front wheel would hide the vanes behind it.
    near=[o for o in bpy.data.objects if o.name.startswith(('wheel_fr','tyre_fr','carrier_fr'))]
    for o in near: o.hide_render=view=='bargeboards'
    vec,centre,span,ortho=views(d)[view]
    vec=Vector(vec).normalized(); centre=Vector(centre)
    aspect=aspect or (.34 if view=='side' else .42 if view=='top' else .5625)
    scene.render.resolution_x=width; scene.render.resolution_y=round(width*aspect)
    cam=scene.camera; cam.data.sensor_fit='HORIZONTAL'; cam.data.shift_x=cam.data.shift_y=0
    cam.data.type='ORTHO' if ortho else 'PERSP'
    cam.rotation_euler=(0,0,np.pi/2) if view=='top' else (-vec).to_track_quat('-Z','Y').to_euler()
    dist=14. if ortho else max(2.2,span*1.9)
    cam.location=centre+vec*dist
    cam.data.ortho_scale=span; cam.data.lens=cam.data.sensor_width*dist/span
    bpy.data.lights['07 • lower bounce'].energy=260 if view in ('under',) else 60 if view in ('low','diffuser') else 0
    scene.cycles.samples=samples_
    scene.render.filepath=str(out)
    bpy.ops.render.render(write_still=True)
    im=Image.open(out).convert('RGBA')
    bg=Image.new('RGBA',im.size,(122,126,132,255)); bg.alpha_composite(im); im=bg.convert('RGB'); im.save(out)
    return im


def gaps(scene,objects,view,across=360):
    """Back faces that the camera of the last picture meets first, by piece: in the game each one is a hole."""
    from collections import Counter
    for o in objects.values(): o.hide_viewport=o.hide_render
    bpy.context.view_layer.update()
    deps=bpy.context.evaluated_depsgraph_get(); cam=scene.camera
    down=round(across*scene.render.resolution_y/scene.render.resolution_x)
    f=[cam.matrix_world@q for q in cam.data.view_frame(scene=scene)]       # corners: right top, right bottom, left bottom, left top
    eye=cam.matrix_world.translation; look=(cam.matrix_world.to_quaternion()@Vector((0,0,-1)))
    from mathutils.bvhtree import BVHTree
    found,where,total,trees=Counter(),{},0,{}
    for i in range(across):
        for j in range(down):
            q=f[3].lerp(f[0],(i+.5)/across).lerp(f[2].lerp(f[1],(i+.5)/across),(j+.5)/down)
            a,r=(q-look*2,look) if cam.data.type=='ORTHO' else (eye,(q-eye).normalized())
            hit,at,n,k,o,_=scene.ray_cast(deps,a,r)
            if not hit: continue
            total+=1
            n=(o.matrix_world.to_3x3()@o.data.polygons[k].normal) if k<len(o.data.polygons) else n
            if n.dot(r)>0:
                if o.name not in trees: trees[o.name]=BVHTree.FromObject(o,deps)
                inv=o.matrix_world.inverted()                             # a thin lip may be two coincident sheets
                if any((o.matrix_world.to_3x3()@m).dot(r)<0 for _,m,_,_ in trees[o.name].find_nearest_range(inv@at,2e-5)): continue
                key=(o.name,o.material_slots[o.data.polygons[k].material_index].material.name)
                found[key]+=1; where.setdefault(key,[]).append(at)
    for o in objects.values(): o.hide_viewport=False
    print(f'  {view}: {sum(found.values())} back faces in {total} rays')
    for key,k in found.most_common(12):
        if k>1:
            m=np.median(np.array([tuple(q) for q in where[key]]),0)
            print(f'    {k:5d} {key[0]} {key[1]} near {m.round(3).tolist()}')


def dress(objects,clay,faces=False):
    def make(name,tint=None,rough=.5,coat=0.):
        m=bpy.data.materials.new(name); m.use_nodes=True; m.use_backface_culling=False
        t=m.node_tree; bs=t.nodes.get('Principled BSDF')
        bs.inputs['Roughness'].default_value=rough; bs.inputs['Coat Weight'].default_value=coat
        ao=t.nodes.new('ShaderNodeVertexColor'); mul=t.nodes.new('ShaderNodeMix'); mul.data_type='RGBA'; mul.blend_type='MULTIPLY'
        mul.inputs['Factor'].default_value=1
        if tint: mul.inputs['A'].default_value=(*tint,1)
        else: t.links.new(t.nodes.new('ShaderNodeObjectInfo').outputs['Color'],mul.inputs['A'])
        t.links.new(ao.outputs['Color'],mul.inputs['B'])
        t.links.new(mul.outputs['Result'],bs.inputs['Base Color'])
        if faces:                                  # the game culls back faces: anything magenta would be a hole there
            em=t.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value=(1,0,1,1); em.inputs['Strength'].default_value=3
            mx=t.nodes.new('ShaderNodeMixShader'); g=t.nodes.new('ShaderNodeNewGeometry')
            cam=t.nodes.new('ShaderNodeLightPath'); both=t.nodes.new('ShaderNodeMath'); both.operation='MULTIPLY'
            t.links.new(g.outputs['Backfacing'],both.inputs[0]); t.links.new(cam.outputs['Is Camera Ray'],both.inputs[1]); t.links.new(both.outputs[0],mx.inputs[0]); t.links.new(bs.outputs[0],mx.inputs[1]); t.links.new(em.outputs[0],mx.inputs[2])
            t.links.new(mx.outputs[0],t.nodes.get('Material Output').inputs['Surface'])
        return m
    tones={'paint':make('preview',None,.27,.6)}
    if clay:
        tones=dict(paint=make('clay',(.27,.265,.255),.42),dark=make('clay-dark',(.085,.088,.092),.5))
    for name,o in objects.items():
        if o.type!='MESH': continue
        if not o.data.color_attributes:
            o.data.color_attributes.new(name='COLOR_0',type='BYTE_COLOR',domain='POINT')
            c=np.ones(4*len(o.data.vertices),'f'); o.data.color_attributes[0].data.foreach_set('color',c)
        if name.startswith('p_'): o.color=(*COLOURS[name.split('_')[1]],1)
        for slot in o.material_slots:
            own=slot.material.name
            if own=='own_paint': m=tones['paint']
            elif clay: m=tones['dark']
            else: continue
            slot.link='OBJECT'; slot.material=m


def choose(objects,pick):
    for name,o in objects.items():
        v=variant_of(name)
        o.hide_render=bool(v and pick.get(v[0],'a')!=v[1])


def renders(d,objects,work,args):
    from studio import setup
    scene=setup(d)
    scene.view_settings.exposure=-.75 if args.clay else -1.25
    tag='faces-' if args.faces else 'clay-' if args.clay else ''
    dress(objects,args.clay or args.faces,args.faces)
    pick=dict(zip(PARTS,args.pick)) if args.pick else {}
    choose(objects,pick)
    for view in args.views:
        shoot(scene,d,work/f'{tag}{view}{"-"+args.pick if args.pick else ""}.png',view,args.pixels,args.samples)
        if args.faces: gaps(scene,objects,view)
    if args.sheets is not None:
        for zone in args.sheets or PARTS:
            w=args.pixels*2//3
            ims=[]
            for letter in 'abc':
                choose(objects,{**pick,zone:letter})
                ims.append(shoot(scene,d,work/'cell.png',zone,w,args.samples,.68))
            sheet=Image.new('RGB',(3*w,ims[0].height))
            for i,im in enumerate(ims): sheet.paste(im,(i*w,0))
            sheet.save(work/f'{tag}sheet-{zone}.jpg',quality=90)
        (work/'cell.png').unlink(missing_ok=True)


def thumb(d,objects,work):
    """Transparent picture for the studio of the game."""
    from studio import render
    choose(objects,{})
    render(bpy.context.scene,d,work/'thumb.png','hero',1400,24)


def tally(objects):
    """Triangles seen with set a, and by piece."""
    t={}
    for name,o in objects.items():
        if o.type=='MESH':
            v=variant_of(name)
            t[f'{v[0]}_{v[1]}' if v else 'fixed:'+name]=t.get(f'{v[0]}_{v[1]}' if v else 'fixed:'+name,0)+len(o.data.loop_triangles)
    return t


def build(era,args):
    start=time.monotonic()
    work=WORK/era
    work.mkdir(parents=True,exist_ok=True)
    reset()
    d=FormCar(era)
    d.finish=OwnFinish(work/'textures')
    report=None
    for lod in args.levels:
        objects,tri=d.assemble(lod,args.only)
        t=tally(objects)
        seen=sum(v for k,v in t.items() if k.startswith('fixed'))+sum(max(t.get(f'{z}_{l}',0) for l in 'abc') for z in PARTS)
        print(f'{era} LOD{lod}: {tri} in file, {seen} seen with the heaviest set, {time.monotonic()-start:.1f} s',flush=True)
        if args.count:
            for k,v in sorted(t.items(),key=lambda q:-q[1])[:40]: print('   ',k,v)
        if args.ao:
            shade(objects,lod,max(8,args.ao//(lod+1)))
        if lod==0 and d.steering:
            report=record(d,objects)
        if args.glb:
            export(work/f'level{lod}.glb')
        if lod==args.levels[0] and (args.views or args.sheets is not None):
            renders(d,objects,work,args)
            if args.glb and not args.clay: thumb(d,objects,work)
            if args.blend:
                bpy.ops.wm.save_as_mainfile(filepath=str(work/(era+'.blend')),compress=True,check_existing=False)
            for o in list(bpy.data.objects):
                if o.type in ('LIGHT','CAMERA'): bpy.data.objects.remove(o,do_unlink=True)
        for o in objects.values():
            mesh=o.data
            bpy.data.objects.remove(o,do_unlink=True)
            if mesh: bpy.data.meshes.remove(mesh)
    if report and args.glb:
        (work/'geometry.json').write_text(json.dumps(report,indent=1,ensure_ascii=False,default=float)+'\n','utf8')
    print(f'BUILT {era} {time.monotonic()-start:.1f} s',flush=True)


def main():
    q=argparse.ArgumentParser()
    q.add_argument('eras',nargs='+')
    q.add_argument('--levels',type=int,nargs='+',default=[0])
    q.add_argument('--ao',type=int,default=0)
    q.add_argument('--glb',action='store_true')
    q.add_argument('--blend',action='store_true')
    q.add_argument('--clay',action='store_true')
    q.add_argument('--faces',action='store_true',help='clay with back faces in magenta')
    q.add_argument('--count',action='store_true')
    q.add_argument('--views',nargs='*',default=[])
    q.add_argument('--sheets',nargs='*',default=None,help='parts to draw with their three variants, all if none is given')
    q.add_argument('--pick',default='',help='eight letters: '+', '.join(PARTS))
    q.add_argument('--only',default=None)
    q.add_argument('--pixels',type=int,default=1400)
    q.add_argument('--samples',type=int,default=14)
    args=q.parse_args(sys.argv[sys.argv.index('--')+1:])
    for era in args.eras: build(era,args)


if __name__=='__main__':
    main()

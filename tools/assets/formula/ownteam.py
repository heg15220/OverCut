"""Mi equipo (RF-CAR-06, RF-3D-01/02/05, RNF-02/03): the basic car a player's own team starts from.

One neutral car per era of data/own-team.json, with interchangeable nose, sidepods, engine cover, front wing and rear
wing (a/b/c) in the same scene. Profiles are ours (ownteam_eras.json), bounded by envelopes.json, and copy no chassis.
Wheels, suspension, seat, steering wheel and halo sweep come from the shared generator, called and never modified.

  blender -b --factory-startup --python-exit-code 2 --python ownteam.py -- e2022 --glb --views hero side front top --sheet
"""
import argparse
import hashlib
import json
import sys
import time
from functools import lru_cache
from pathlib import Path

import bpy
import numpy as np

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]
from PIL import Image

from build import export, glbpoint, reset
from design import CACHE, DATA, FIGURE, MARKINGS, SECTIONS, TYRES, load
from finish import tile_files
from livery import SWATCH, rgb
from metrology import ENVELOPES
from surface import Part, spline

import flanks
import halo
import ownteam_body as body
import ownteam_wings as wings

ERAS=load(HERE/'ownteam_eras.json')
CATALOG=load(DATA/'own-team.json')
VARIANTS=CATALOG['parts']
WORK=CACHE/'own'
PAINT={'paint','halo','mirror','base','tub','cover','nose'}
# Fairing swatch of the front/rear uprights and stays that the generator asks for by a graphic's name.
PANELS={'dash':'lcd','placard':'graphite','headrest':'foam','tyre':'rubber','number':'graphite','floor':'raw'}
TILE=.16   # metres per repeat of the twill, box-projected so that no blade stretches it


class OwnFinish:
    """Four materials instead of an atlas: the paint is projected in the game, never baked."""
    asymmetric=False
    lod=0

    def __init__(self,path=None):
        self.names=list(SWATCH)
        self.materials={}
        if not path:
            return
        path.mkdir(parents=True,exist_ok=True)
        tile_files(path)
        side,cell=256,32
        colour=np.zeros((side,side,3),'uint8')
        orm=np.zeros_like(colour)
        for i,key in enumerate(self.names):
            hexa,rough,metal=SWATCH[key]
            y,x=divmod(i,side//cell)
            colour[y*cell:(y+1)*cell,x*cell:(x+1)*cell]=rgb(hexa)
            orm[y*cell:(y+1)*cell,x*cell:(x+1)*cell]=(255,round(rough*255),round(metal*255))
        Image.fromarray(colour).save(path/'trim.png')
        Image.fromarray(orm).save(path/'trim-orm.png')
        self.make('own_paint',color=(1,1,1),rough=.3,metal=0.)
        self.make('own_rim',color=(.0086,.0097,.0123),rough=.34,metal=.55)
        self.make('own_carbon',tex=path/'twill.png',rough=.46,metal=.15)
        self.make('own_trim',tex=path/'trim.png',orm=path/'trim-orm.png')
        self.make('slick',tex=path/'tread.png',orm=path/'finish-tread.png')

    def make(self,name,color=None,rough=.5,metal=0.,tex=None,orm=None):
        m=self.materials[name]=bpy.data.materials.new(name)
        m.use_nodes=True
        m.use_backface_culling=True
        tree=m.node_tree
        bs=tree.nodes.get('Principled BSDF')
        bs.inputs['Roughness'].default_value=rough
        bs.inputs['Metallic'].default_value=metal
        def sample(file,kind):
            node=tree.nodes.new('ShaderNodeTexImage')
            node.image=bpy.data.images.load(str(file),check_existing=True)
            node.image.name=kind
            if kind.startswith('finish'):
                node.image.colorspace_settings.name='Non-Color'
            node.image.pack()
            return node.outputs['Color']
        if color:
            bs.inputs['Base Color'].default_value=(*color,1)
        if tex:
            tree.links.new(sample(tex,'albedo-'+name),bs.inputs['Base Color'])
        if orm:
            split=tree.nodes.new('ShaderNodeSeparateColor')
            tree.links.new(sample(orm,'finish-'+name),split.inputs[0])
            tree.links.new(split.outputs[1],bs.inputs['Roughness'])
            tree.links.new(split.outputs[2],bs.inputs['Metallic'])

    def side(self,name,s):
        return name

    def surface(self,key):
        if key in PAINT: return 'own_paint'
        if key in ('rim','@wheelCover'): return 'own_rim'
        # Far away the weave is a flat grey: one material less per piece (RNF-02).
        if key in ('weave','carbon') and self.lod<2: return 'own_carbon'
        return 'slick' if key=='slick' else 'own_trim'

    @lru_cache(maxsize=None)
    def mapping(self,key):
        if self.surface(key)!='own_trim':
            return lambda u,v:(u,v)
        name=PANELS.get(key[1:],'raw') if key.startswith('@') else {'duct':'mesh','sill':'raw','weave':'carbon'}.get(key,key)
        i=self.names.index(name)
        y,x=divmod(i,8)
        point=((x+.5)/8,1-(y+.5)/8)
        return lambda u,v:point


class OwnPart(Part):
    def realise(self,parent=None):
        obj=super().realise(parent)
        mesh=obj.data
        if not mesh or 'own_carbon' not in self.slots:
            return obj
        # Box projection of the weave in car space: same cloth scale on a mirror stalk and on the floor.
        slot=self.slots['own_carbon']
        n=len(mesh.polygons)
        ids=np.empty(n,'i'); mesh.polygons.foreach_get('material_index',ids)
        normal=np.empty(3*n,'f'); mesh.polygons.foreach_get('normal',normal)
        total=np.empty(n,'i'); mesh.polygons.foreach_get('loop_total',total)
        verts=np.empty(len(mesh.loops),'i'); mesh.loops.foreach_get('vertex_index',verts)
        co=np.empty(3*len(mesh.vertices),'f'); mesh.vertices.foreach_get('co',co)
        axis=np.repeat(np.abs(normal.reshape(-1,3)).argmax(1),total)
        pick=np.repeat(ids==slot,total)
        p=co.reshape(-1,3)[verts]+np.asarray(self.centre,'f')
        planes=np.array(((1,2),(0,2),(0,1)))[axis]
        layer=mesh.uv_layers.active
        uv=np.empty(2*len(verts),'f'); layer.data.foreach_get('uv',uv)
        uv=uv.reshape(-1,2)
        k=np.arange(len(verts))
        box=np.stack((p[k,planes[:,0]],p[k,planes[:,1]]),-1)/TILE
        uv[pick]=box[pick]
        layer.data.foreach_set('uv',uv.ravel())
        return obj


class Track:
    """Shape-preserving stations along the car, read at any point."""
    def __init__(self,rows):
        self.rows=spline(sorted(tuple(r) for r in rows),14)
        self.y=np.array([r[0] for r in self.rows])
        self.v=np.array([r[1:] for r in self.rows]).T

    def __call__(self,y):
        return tuple(float(np.interp(y,self.y,v)) for v in self.v)


class OwnCar:
    """The hard points that rolling, the seat, the steering wheel and the halo read; ours, by era."""
    def __init__(self,era):
        self.era=era
        self.spec=spec=ERAS[era]
        self.id='own-'+era
        self.year=y=spec['year']
        self.team='own'
        self.form=dict(spec.get('form',{}))
        self.special=set(spec.get('special',[]))
        cols=dict(zip(SECTIONS['columns'],next(r for r in SECTIONS['rows'] if r[0]<=y<=r[1])))
        gate=dict(zip(ENVELOPES['columns'],next(r for r in ENVELOPES['rows'] if r[0]<=y<=r[1])))
        wr=dict(zip(ENVELOPES['wheelColumns'],next(r for r in ENVELOPES['wheels'] if r[0]<=y<=r[1])))
        self.bounds,self.wheel_rules=gate,wr
        self.wb=spec['wheelbase']
        self.width=spec['width']
        self.wingF,self.wingR=spec['wingF'],spec['wingR']
        self.topR=spec['topR']
        self.floorZ=spec['floorZ']
        self.halo=y>=2018
        self.venturi=y>=2022
        self.active=y>=2026
        self.covers=2022<=y<=2025
        self.large_rims=y>=2022
        self.old=y<=1995
        self.grooves=TYRES['grooves']['from']<=y<=TYRES['grooves']['to']
        self.early_chassis=spec.get('lowNose',False)
        self.nose='low' if self.early_chassis else spec.get('noseType','raised')
        self.paddles=y>=1993
        self.engine=''
        self.turbo=False
        self.tyre=spec['supplier']
        self.lipRadius=(wr['lipDiameter'] or 358)*.0005
        self.rim=.2286 if self.large_rims else .1651
        self.tyreF,self.tyreR=wr['guideF']*.001,wr['guideR']*.001
        self.diamF,self.diamR=spec.get('diam',[cols['diamF'],cols['diamR']])
        self.nominalF=(wr['treadF'] or 0)*.001 or None
        self.nominalR=(wr['treadR'] or 0)*.001 or None
        self.bead,self.rim_width={},{}
        seats=ENVELOPES['rimMounts'].get(str(y))
        for i,k in enumerate('FR'):
            tyre=getattr(self,'tyre'+k)
            width=(wr['rim'+k] or tyre*959)*.001
            if seats:
                width=min(tyre-.001,seats[i]*.001+(.019 if y>=2022 else .018))
            self.rim_width[k]=width
            self.bead[k]=seats[i]*.001 if seats else width-.016
        self.axles=(self.width-self.tyreF,self.width-self.tyreR-.02)
        self.wheels={}
        for axle,tw,r,track,at in (('f',self.tyreF,self.diamF/2,self.axles[0],self.wb),
                                   ('r',self.tyreR,self.diamR/2,self.axles[1],0.)):
            for s in (-1,1):
                self.wheels['wheel_'+axle+('l' if s<0 else 'r')]=((s*track/2,at,r),tw,r)
        self.headY=self.wb*spec['headAt']
        self.rimZ=spec['rimZ']
        self.coaming=spec['coaming']
        above=next(e['m'] for e in FIGURE['headAboveRimM']['eras'] if e['from']<=y<=e['to'])
        self.headZ=self.rimZ+above
        self.steerY=self.headY+(.425 if y<=1991 else .451 if self.old else .486)
        self.steerZ=self.headZ-(.195 if y<=1991 else .178 if self.old else .159)
        self.backY=self.headY-.188
        self.dashY=self.steerY+.131
        self.backbone=spec['hoop']
        self.eyeBehind=self.steerY-self.headY+FIGURE['headFromEye'][0]
        self.noseY=self.wb+spec['front']
        self.wingY=self.noseY
        self.tailY=-spec['rear']
        self.podHalf=.7
        self.podY=self.headY+.4
        self.cockpit={'status':'measured','rimM':round(self.rimZ,5)}
        self.lod=0
        self.guide={}
        self.mounts={}
        self.profiles={}
        self.parts={}
        self.finish=OwnFinish()

    def level(self,full,medium,distant):
        return (full,medium,distant)[self.lod]

    def feature(self,*names):
        return bool(self.special.intersection(names))

    def part(self,key,pivot=(0,0,0),parent=None):
        if key not in self.parts:
            pivot=getattr(self,'pivots',{}).get(key,pivot)
            self.parts[key]=OwnPart(self,key,pivot,parent)
        return self.parts[key]

    def assemble(self,lod):
        from pit import bucket, wheel
        from rolling import rolling
        self.lod=self.finish.lod=lod
        self.finish.mapping.cache_clear()
        self.parts,self.guide,self.mounts={}, {}, {}
        self.slots={}
        body.build(self)
        wings.build(self)
        if self.halo:
            halo.fit(self)
        bucket(self)
        year=self.year
        # The 1998-2009 wheel faces are catalogued per real car. Ours takes the generic yoke with its own screen.
        self.year=2010 if 1998<=year<=2009 else year
        wheel(self)
        self.year=year
        if self.halo:
            sweep(self)
        rolling(self)
        if self.venturi and not self.active:
            # Bracket of the winglet over the front tyre: the shared generator leaves it standing on the upright's plate.
            for (x,y,z),tw,r in (self.wheels['wheel_fl'],self.wheels['wheel_fr']):
                s=-1 if x<0 else 1
                q=self.part('carrier_f'+('l' if s<0 else 'r'))
                edge=abs(x)-tw/2
                q.rod('carbon',(s*(edge-.022),y,z+.09),(s*(edge-.010),y,z+r+.038),.011,.008,steps=self.level(10,7,5),oval=.45,hint=(1,0,0))
        if lod==0:
            # Every level turns about the same bearings, whatever its tessellation.
            self.pivots={k:tuple(p.centre) for k,p in self.parts.items()}
        objects={}
        for name,p in self.parts.items():
            if not p.faces and not p.name in RIG:
                continue
            if p.parent and p.parent.name not in objects:
                raise ValueError(f'{name} before its parent')
            objects[name]=p.realise(objects[p.parent.name] if p.parent else None)
        bpy.context.view_layer.update()
        tally=0
        for o in objects.values():
            if o.type=='MESH':
                tally+=len(o.data.loop_triangles)
        return objects,tally


RIG={'front_wing','front_wing_ep_l','front_wing_ep_r','front_flap_l','front_flap_r','rear_flap'}


def sweep(d):
    """The regulation halo with our own plan and section, whole in one node: 2017 has none and hides it."""
    cfg=ERAS['halo'][d.era]
    keep=halo.profile
    halo.profile=lambda key:cfg
    try:
        before=set(d.parts)
        halo.fit(d)
        bow=halo.Bow(d)
        p=d.part('p_halo')
        bow.skin(p)
        bow.shoes(p)
        bow.fairings(p)
        assert set(d.parts)-before=={'p_halo'}
    finally:
        halo.profile=keep


def fit_halo(d):
    cfg=ERAS['halo'][d.era]
    keep=halo.profile
    halo.profile=lambda key:cfg
    try:
        KEEP_FIT(d)
    finally:
        halo.profile=keep


KEEP_FIT=halo.fit
halo.fit=fit_halo
# rolling.wishbones asks the floor for its height under each pickup. Ours is ownteam_body's.
flanks.tray_z=lambda d,x,y:body.floor_top(d,x,y) if d.id.startswith('own-') else 0.


def variant_of(name):
    """(zone, letter) of a node, or None for the fixed car."""
    bits=name.split('_')
    if bits[0]=='p' and len(bits)>2 and bits[1] in VARIANTS and bits[2] in VARIANTS[bits[1]]:
        return bits[1],bits[2]


def shade(objects,lod,rays):
    """Accessibility per set. A fixed panel takes the lightest of the three so that no shadow of a hidden pod stays."""
    import occlusion
    fixed={}
    tint=occlusion.tint
    try:
        for letter in 'abc':
            group={k:o for k,o in objects.items() if (variant_of(k) or (0,letter))[1]==letter}
            def keep(obj,access):
                if variant_of(obj.name):
                    tint(obj,access)
                else:
                    fixed[obj.name]=np.maximum(fixed.get(obj.name,0.),access)
            occlusion.tint=keep
            occlusion.shade(group,lod,rays)
    finally:
        occlusion.tint=tint
    for name,access in fixed.items():
        tint(objects[name],access)


def record(d,objects):
    lows,highs,boxes=[],[],{}
    for name,o in objects.items():
        if o.type!='MESH':
            continue
        co=np.empty(3*len(o.data.vertices),'f'); o.data.vertices.foreach_get('co',co)
        m=np.array(o.matrix_world)
        cloud=co.reshape(-1,3)@m[:3,:3].T+m[:3,3]
        lo,hi=cloud.min(0),cloud.max(0)
        lows.append(lo); highs.append(hi)
        boxes[name]=[glbpoint((lo[0],hi[1],lo[2])),glbpoint((hi[0],lo[1],hi[2]))]
    lo,hi=np.min(lows,0),np.max(highs,0)
    w,l,h=[round(float(v),4) for v in hi-lo]
    metrics={'lengthM':l,'widthM':w,'heightM':h,'wheelbaseM':round(d.wb,5),
             'trackFrontM':round(d.axles[0],5),'trackRearM':round(d.axles[1],5),
             'noseZ':round(float(-hi[1]),4),'tailZ':round(float(-lo[1]),4),'floorM':round(float(lo[2]),5),
             'scaleApplied':1,'wheels':'nodes','wheelHubs':{k:glbpoint(v[0]) for k,v in d.wheels.items()},
             'wheelRadiusM':{k:round(v[2],5) for k,v in d.wheels.items()}}
    return dict(id=d.era,year=d.year,supplier=d.tyre,metrics=metrics,profiles=d.profiles,mounts=d.mounts,
                cockpit=d.cockpit,steering=d.steering,boxes=boxes,joints=d.joints,slots=d.slots,
                spec=hashlib.sha256(json.dumps(d.spec,sort_keys=True).encode()).hexdigest()[:16])


COLOURS={'nose':(.89,.47,.02),'tub':(.89,.47,.02),'sidepods':(.03,.10,.32),'cover':(.03,.10,.32),'floor':(.05,.055,.06),
         'frontWing':(.85,.85,.82),'rearWing':(.85,.85,.82),'mirrors':(.85,.85,.82),'halo':(.05,.055,.06)}


def preview(objects):
    """Zone colours for the inspection renders only; the exported paint stays white."""
    m=bpy.data.materials.new('preview')
    m.use_nodes=True
    m.use_backface_culling=True
    t=m.node_tree
    bs=t.nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=.27
    bs.inputs['Coat Weight'].default_value=.6
    info=t.nodes.new('ShaderNodeObjectInfo')
    ao=t.nodes.new('ShaderNodeVertexColor')
    mul=t.nodes.new('ShaderNodeMix'); mul.data_type='RGBA'; mul.blend_type='MULTIPLY'
    mul.inputs['Factor'].default_value=1
    t.links.new(info.outputs['Color'],mul.inputs['A'])
    t.links.new(ao.outputs['Color'],mul.inputs['B'])
    t.links.new(mul.outputs['Result'],bs.inputs['Base Color'])
    for name,o in objects.items():
        if o.type!='MESH': continue
        if name.startswith('p_'):
            o.color=(*COLOURS[name.split('_')[1]],1)
        for slot in o.material_slots:
            if slot.material.name=='own_paint':
                slot.link='OBJECT'; slot.material=m


def choose(objects,pick):
    for name,o in objects.items():
        v=variant_of(name)
        o.hide_render=bool(v and pick.get(v[0],'a')!=v[1])


def flatten(file,tone=(118,122,128)):
    im=Image.open(file).convert('RGBA')
    bg=Image.new('RGBA',im.size,(*tone,255))
    bg.alpha_composite(im)
    bg.convert('RGB').save(file)


SHEET={'nose':'snout','sidepods':'radiator','cover':'engine','frontWing':'frontwing','rearWing':'rearwing'}


def renders(d,objects,work,args):
    from studio import setup, render
    scene=setup(d)
    preview(objects)
    pick=dict(zip(VARIANTS,args.pick)) if args.pick else {}
    choose(objects,pick)
    for view in args.views:
        out=work/f'{view}{"-"+args.pick if args.pick else ""}.png'
        render(scene,d,out,view,args.pixels,args.samples)
        if view=='hero' and not args.pick:
            im=Image.open(out); im.save(work/'thumb.png')
        flatten(out)
    if args.sheet:
        w=560; h=round(w*.5625)
        sheet=Image.new('RGB',(3*w,len(SHEET)*h))
        for j,(zone,view) in enumerate(SHEET.items()):
            for i,letter in enumerate('abc'):
                choose(objects,{zone:letter})
                out=work/'cell.png'
                render(scene,d,out,view,w,args.samples)
                flatten(out)
                sheet.paste(Image.open(out),(i*w,j*h))
        sheet.save(work/'sheet.png')
        (work/'cell.png').unlink()


def build(era,args):
    start=time.monotonic()
    work=WORK/era
    work.mkdir(parents=True,exist_ok=True)
    reset()
    d=OwnCar(era)
    d.finish=OwnFinish(work/'textures')
    report=None
    for lod in args.levels:
        objects,tri=d.assemble(lod)
        print(f'{era} LOD{lod} {tri} triangles, {len(objects)} nodes',flush=True)
        if args.ao:
            shade(objects,lod,max(8,args.ao//(lod+1)))
        if lod==0:
            report=record(d,objects)
        if args.glb:
            export(work/f'level{lod}.glb')
        if lod==args.levels[0] and (args.views or args.sheet):
            renders(d,objects,work,args)
            if args.blend:
                bpy.ops.wm.save_as_mainfile(filepath=str(work/(era+'.blend')),compress=True,check_existing=False)
            for o in list(bpy.data.objects):
                if o.type in ('LIGHT','CAMERA'):
                    bpy.data.objects.remove(o,do_unlink=True)
        for o in objects.values():
            mesh=o.data
            bpy.data.objects.remove(o,do_unlink=True)
            if mesh:
                bpy.data.meshes.remove(mesh)
    if report and args.glb:
        (work/'geometry.json').write_text(json.dumps(report,indent=1,ensure_ascii=False,default=float)+'\n','utf8')
    print(f'BUILT {era} {time.monotonic()-start:.1f} s',flush=True)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('eras',nargs='+')
    parser.add_argument('--levels',type=int,nargs='+',default=[0])
    parser.add_argument('--ao',type=int,default=0)
    parser.add_argument('--glb',action='store_true')
    parser.add_argument('--blend',action='store_true')
    parser.add_argument('--sheet',action='store_true')
    parser.add_argument('--views',nargs='*',default=[])
    parser.add_argument('--pick',default='',help='five letters: nose, sidepods, cover, front wing, rear wing')
    parser.add_argument('--pixels',type=int,default=1400)
    parser.add_argument('--samples',type=int,default=16)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    eras=[e['id'] for e in CATALOG['eras']] if args.eras==['all'] else args.eras
    for era in eras:
        build(era,args)


if __name__=='__main__':
    main()

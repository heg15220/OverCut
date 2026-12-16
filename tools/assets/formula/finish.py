"""Blender Principled materials. Metallic and roughness share a glTF-compatible texture."""
import bpy
import numpy as np
from PIL import Image
from functools import lru_cache

from livery import atlas, uv_box, PANELS, SIDED


def tile_files(path):
    """Repeatable moulding marks / carbon twill. Microdetail is constant across builds."""
    rng=np.random.default_rng(815)
    N=512
    y,x=np.mgrid[0:N,0:N]
    noise=rng.normal(0.,1.,size=(N,N))
    u,v=x+y,x-y
    # Twill in the two diagonals, without discontinuities at the edges of the tile.
    crossing=((u//16+v//16*3)%4)<2
    shaft=np.where(crossing,u%16,v%16)
    fibre=12+6*crossing+9*np.sin(np.pi*shaft/16)+2.6*np.cos(shaft*2.7)+noise*1.1
    def save(name,*channels):
        Image.fromarray(np.stack(channels,-1).clip(0,255).astype('uint8')).save(path/(name+'.png'),compress_level=2)
    save('twill',fibre,fibre+2,fibre+5)
    # U runs along the tyre. A centre mould line, scuffed shoulders and a
    # staggered row of tread-depth witness holes. Keep the two UV boundaries
    # periodic. Different roughness is visible even on matte black cars.
    def grain(w,h):
        tile=rng.standard_normal((h,w))
        u=x*w/N
        v=y*h/N
        j,i=v.astype(int),u.astype(int)
        a,b=u-i,v-j
        a*=a*(3-2*a)
        b*=b*(3-2*b)
        return (tile[j,i]*(1-a)+tile[j,(i+1)%w]*a)*(1-b)+(tile[(j+1)%h,i]*(1-a)+tile[(j+1)%h,(i+1)%w]*a)*b
    streak=grain(4,193)
    coarse=grain(7,14)
    chips=grain(64,109)
    edge=np.clip((np.abs(y/N-.5)-.32)*5.5,0,1)
    pickup=edge*np.maximum(0,(chips+.22*coarse+.42*noise)-.84)
    mould=np.exp(-((y-N*.5+.5)/.98)**2)
    hole=np.zeros((N,N))
    for j in range(4):
        r=np.hypot((x-N*(.29+j*.135))*1.65,y-N*(.163+j*.226))
        hole+=np.clip(4.4-r,0,1)-.24*np.exp(-((r-5.2)/.72)**2)
    scuff=np.sin((y+3.1*np.sin(x*2*np.pi/N))*np.pi/9.8)
    wear=36+noise*2.6+streak*1.52+coarse*1.28+chips*.82+scuff*.51-3*edge+pickup*9-13*mould-28*hole
    save('tread',wear,wear+.5,wear+1.6)
    traction=160+streak*6+coarse*5+chips*3+noise*4+24*edge+30*pickup-26*mould+49*hole
    save('finish-tread',np.full_like(traction,255),traction,np.zeros_like(traction))
    perforation=np.where(((x%16-8)**2+(y%16-8)**2)<44,8.,41.-(y%16)*.8)
    save('grille',perforation,perforation+1,perforation+3)


def texture(path,kind):
    if not path.is_file():
        raise FileNotFoundError(path)
    image=bpy.data.images.load(str(path),check_existing=True)
    image.name=kind
    if kind.startswith('finish'):
        image.colorspace_settings.name='Non-Color'
    image.pack()
    return image


def material(name,color,rough=.32,metal=.08,orm=None):
    material=bpy.data.materials.new(name)
    material.use_nodes=True
    tree=material.node_tree
    bs=tree.nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Metallic'].default_value=metal
    material.use_backface_culling=True
    def sample(tex,height):
        obj=tree.nodes.new('ShaderNodeTexImage')
        obj.location=(-850,height)
        obj.image=tex
        return obj.outputs['Color']
    tree.links.new(sample(color,400),bs.inputs['Base Color'])
    if orm:
        split=tree.nodes.new('ShaderNodeSeparateColor')
        split.location=(-480,-130)
        tree.links.new(sample(orm,-50),split.inputs[0])
        tree.links.new(split.outputs[1],bs.inputs['Roughness'])
        tree.links.new(split.outputs[2],bs.inputs['Metallic'])
    return material


class Finish:
    @classmethod
    def layout(cls,d):
        """Allocate just the UV charts for the fit and inspection passes.

        A letter split across the cover and the fin needs the measured
        roofline, not the initial guide. Geometric fitting must precede
        both the atlas projection and the creation of Blender materials.
        """
        from livery import region_colors,cell
        stub=cls.__new__(cls)
        stub.d=d
        stub.asymmetric='right' in d.art
        stub.palette={}
        for sign in ('','+'):
            colors=region_colors(d,sign=='+')
            stub.palette[sign]={key:((cell(i)[0]+24)/2048,1-(cell(i)[1]+24)/2048)
                                for i,key in enumerate(colors)}
        return stub

    def __init__(self,d,path):
        self.path=path
        self.d=d
        self.materials={}
        self.palette={}
        self.asymmetric='right' in d.art
        for sign in ['']+(['+'] if self.asymmetric else []):
            root=path/'right' if sign else path
            root.mkdir(exist_ok=True,parents=True)
            self.palette[sign]=atlas(d,root,bool(sign))
            self.materials['Paint'+sign]=material('Enamel'+sign,texture(root/'coachwork.png','albedo'+sign),
                                               orm=texture(root/'finish.png','finish'+sign))
        tile_files(path)
        for key,name,rough,metal in [('weave','twill',.54,.19),('slick','tread',.66,.0),('duct','grille',.71,.25)]:
            orm=texture(path/'finish-tread.png','finish-tread') if key=='slick' else None
            self.materials[key]=material(key,texture(path/(name+'.png'),name),rough,metal,orm)

    def side(self,name,s):
        # The split paint on the BAR 01 uses two atlases. Carbon weave,
        # air ducts and rubber are shared textures with their own UVs.
        if name in ('weave','duct','slick'):
            return name
        if name.startswith('@') and name[1:] in SIDED and s<0:
            return name+'L'
        return name+'+' if self.asymmetric and s>0 else name

    def surface(self,key):
        if key=='slick' or (self.d.lod==0 and key in ('weave','duct')):
            return key
        return 'Paint+' if key.endswith('+') else 'Paint'

    @lru_cache(maxsize=240)
    def mapping_for(self,key,hi):
        if key in ('weave','slick','duct'):
            if hi or key=='slick':
                return lambda u,v:(u,v)
            key={'weave':'carbon','slick':'rubber','duct':'mesh'}[key]
        sign='+' if key.endswith('+') else ''
        stem=key.rstrip('+')
        if stem.startswith('@'):
            name=stem[1:]
            if name not in PANELS:
                raise ValueError(f'No graphic named {stem}')
            return uv_box(name)
        point=self.palette[sign][stem]
        return lambda u,v:point

    def mapping(self,key):
        return self.mapping_for(key,self.d.lod==0)

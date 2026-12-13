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
    # tyre circumferential UV increases along U
    streak=np.repeat(rng.normal(0,1.7,(N,1)),N,1)
    bead=1.6*np.sin((y+1.6*np.sin(x*np.pi/128))*np.pi/21.33333)
    polished=3.2*np.sin(np.pi*y/N)
    wear=29+noise*2.4+streak+bead+polished
    save('tread',wear,wear,wear+1.5)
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
        for key,name,rough,metal in [('weave','twill',.806,.11),('slick','tread',.68,.012),('duct','grille',.71,.25)]:
            self.materials[key]=material(key,texture(path/(name+'.png'),name),rough,metal)

    def side(self,name,s):
        if name.startswith('@') and name[1:] in SIDED and s<0:
            return name+'L'
        return name+'+' if self.asymmetric and s>0 else name

    def surface(self,key):
        if self.d.lod==0 and key in ('weave','slick','duct'):
            return key
        return 'Paint+' if key.endswith('+') else 'Paint'

    @lru_cache(maxsize=240)
    def mapping_for(self,key,hi):
        if key in ('weave','slick','duct'):
            if hi:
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

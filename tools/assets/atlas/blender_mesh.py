"""SRS §7.2 RF-3D-02/03 RNF-02/03/04. Mesh construction inside Blender 5.
Local tuples in this module are (east, south, height). Blender uses east,
north, up. The serialised attribute streams use right-handed glTF Y-up.
"""
import bpy
from atlasgeo import np, math
import mapbox_earcut as earcut
from functools import lru_cache


@lru_cache(maxsize=1024)
def linear(token):
    c = token.lstrip("#")
    values = [int(c[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in values)


def create_material(site,name,roughness,metalness,image,repeat,color):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    bs = tree.nodes.get("Principled BSDF")
    bs.inputs["Roughness"].default_value = roughness
    bs.inputs["Metallic"].default_value = metalness
    socket = None
    if image:
        tex = tree.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(site.path / image),check_existing=True)
        if tex.image.packed_file is None:
            tex.image.pack()
        tex.interpolation = "Linear"
        tex.extension = "REPEAT" if repeat else "EXTEND"
        tex.location = (-770,410)
        socket = tex.outputs["Color"]
        if image in ("wire.png","fence.png"):
            tree.links.new(tex.outputs["Alpha"],bs.inputs["Alpha"])
    if color:
        tint = tree.nodes.new("ShaderNodeVertexColor")
        tint.layer_name = "Tint"
        tint.location = (-750,40)
        if socket:
            mix = tree.nodes.new("ShaderNodeMixRGB")
            mix.blend_type = "MULTIPLY"
            mix.inputs[0].default_value = 1
            mix.location = (-340,260)
            tree.links.new(socket,mix.inputs[1])
            tree.links.new(tint.outputs[0],mix.inputs[2])
            socket = mix.outputs[0]
        else:
            socket = tint.outputs[0]
    if socket:
        tree.links.new(socket,bs.inputs["Base Color"])
    return mat


def create_object(site,collection,name,xzh,tri,group="surroundings",uv=None,color=None,
                  image=None,roughness=.92,metalness=0,repeat=False,shadow=True,smooth=False):
    """Build the editable mesh, then read the final Blender attributes for GLB."""
    verts = np.asarray(xzh,dtype="f4").reshape(-1,3)
    idx = np.ascontiguousarray(tri,dtype="i4").reshape(-1)
    if idx.size == 0:
        return None
    if idx.min()<0 or idx.max()>=len(verts) or idx.size%3!=0 or not np.isfinite(verts).all():
        raise ValueError(f"{site.id} invalid topology in {name}")
    coords = verts.copy()
    coords[:,1] *= -1
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(coords))
    mesh.vertices.foreach_set("co",coords.ravel())
    mesh.loops.add(len(idx))
    mesh.loops.foreach_set("vertex_index",idx)
    mesh.polygons.add(len(idx)//3)
    mesh.polygons.foreach_set("loop_start",np.arange(0,len(idx),3,dtype="i4"))
    mesh.update(calc_edges=True)
    if smooth:
        mesh.polygons.foreach_set("use_smooth",np.ones(len(idx)//3,dtype=bool))
    if uv is not None:
        st = np.ascontiguousarray(uv,dtype="f4").reshape(-1,2).copy()
        if len(st)!=len(coords) or not np.isfinite(st).all():
            raise ValueError("Invalid UVs "+name)
        st[:,1] = 1-st[:,1]
        layer = mesh.uv_layers.new(name="UVMap")
        layer.uv.foreach_set("vector",st[idx].ravel())
    if color is not None:
        cols = np.ones((len(verts),4),dtype="f4")
        cols[:,:3] = np.asarray(color,dtype="f4")
        attr = mesh.color_attributes.new(name="Tint",type="FLOAT_COLOR",domain="POINT")
        attr.data.foreach_set("color",cols.ravel())
    obj = bpy.data.objects.new(name,mesh)
    collection.objects.link(obj)
    obj.data.materials.append(create_material(site,name,roughness,metalness,image,repeat,color is not None))
    obj["atlas_id"] = site.id
    obj["relative_datum_m"] = site.site["heightBase"]
    obj["provenance"] = "See Sources — OverCut in Text Editor"
    obj.visible_shadow = shadow
    # Export the actual Blender topology. The web writer preserves metres
    # without quantising the deck or recomputing the site projection.
    def write(attr,array):
        array.tofile(site.path / (name+"."+attr))
    mesh.loops.foreach_get("vertex_index",idx)
    write("index",idx.astype("<u4"))
    for source,key in (("co","position"),("normal","normal")):
        result = np.empty((len(verts),3),dtype="f4")
        mesh.vertices.foreach_get(source,result.ravel())
        result[:,1] *= -1
        write(key,result[:,[0,2,1]])
    if uv is not None:
        packed = np.empty((len(idx),2),dtype="f4")
        mesh.uv_layers["UVMap"].uv.foreach_get("vector",packed.ravel())
        st[idx] = packed
        st[:,1] = 1-st[:,1]
        write("uv",st)
    if color is not None:
        mesh.color_attributes["Tint"].data.foreach_get("color",cols.ravel())
        write("color",cols[:,:3])
    return dict(name=name,group=group,vertices=len(verts),triangles=len(idx)//3,position=True,
                normal=True,uv=uv is not None,color=color is not None,map=image,shadow=shadow,
                repeat=repeat,roughness=roughness,metalness=metalness)


class Batch:
    """One edit mesh per architectural material, shared by every feature."""
    def __init__(self,name,**properties):
        self.name = "atlas-"+name
        self.props = properties
        self.verts, self.tris, self.colors, self.uv = [], [], [], []

    def add(self,verts,triangles,tint,uv=None):
        start = len(self.verts)
        self.verts.extend(verts)
        self.tris.extend(start+i for i in triangles)
        self.colors.extend([linear(tint) if isinstance(tint,str) else tint]*len(verts))
        if uv is not None:
            self.uv.extend(uv)

    def quad(self,a,b,c,d,tint,uv=None):
        self.add((a,b,c,d),(0,1,2,0,2,3),tint,uv)

    def face(self,a,b,base,top,tint,uv=None):
        """Vertical surface with normal on the right of a -> b in XZ."""
        self.quad((*a,base),(*a,top),(*b,top),(*b,base),tint,uv)

    def beam(self,a,b,width,tint,depth=None,caps=False):
        """A true rectangular section, also usable for inclined roof trusses."""
        ax,az,ay = a
        bx,bz,by = b
        dx,dz,dy = bx-ax,bz-az,by-ay
        horiz = math.hypot(dx,dz)
        length = math.hypot(horiz,dy)
        if length < 1e-4:
            return
        ux,uz = (dz/horiz,-dx/horiz) if horiz>1e-7 else (1.,0.)
        vx,vz,vy = (-uz*dy/length,ux*dy/length,(dx*uz-dz*ux)/length)
        sections = []
        for x,z,y in (a,b):
            rect = []
            for side,rise in ((-1,-1),(-1,1),(1,1),(1,-1)):
                h = rise*(depth or width)/2
                w = side*width/2
                rect.append((x+ux*w+vx*h,z+uz*w+vz*h,y+vy*h))
            sections.append(rect)
        f,t = sections
        for i in range(4):
            self.quad(f[i-1],f[i],t[i],t[i-1],tint)
        if caps:
            self.quad(*f[::-1],tint)
            self.quad(*t,tint)

    def roof(self,polygon,top,tint,project=None):
        rings = [np.asarray(r.coords,dtype="f8")[:-1,:2] for r in [polygon.exterior,*polygon.interiors]]
        if not rings or len(rings[0])<3:
            return
        xz = np.vstack(rings)
        ends = np.cumsum([len(r) for r in rings],dtype="u4")
        indices = earcut.triangulate_float64(xz,ends).reshape(-1,3)[:,::-1]
        heights = top(xz) if callable(top) else np.full(len(xz),top)
        self.add(np.column_stack((xz,heights)),indices.ravel().tolist(),tint,
                 project(xz) if project is not None else None)

    def finish(self,site,collection):
        if not self.verts:
            return None
        obj = create_object(site,collection,self.name,self.verts,self.tris,
                            color=self.colors,uv=self.uv or None,**self.props)
        self.verts.clear()
        self.tris.clear()
        self.colors.clear()
        self.uv.clear()
        return obj

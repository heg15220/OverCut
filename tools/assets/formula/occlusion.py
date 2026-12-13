"""Short-range accessibility for WebGL. Deterministic rays, independent of sun and weather.

The source is the actual triangle mesh (including the back of each inlet). No screen
space reprojection, light direction or baked road shadow. Do not imprint the tyres on
the chassis, or the chassis on the moving wheels. Cycles already traces studio shadows.
"""
from math import cos, sin, sqrt
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np


def mesh_vectors(obj):
    m=np.asarray(obj.matrix_world)
    vertices=obj.data.vertices
    p=np.empty(len(vertices)*3,dtype=np.float32)
    n=np.empty_like(p)
    vertices.foreach_get('co',p)
    vertices.foreach_get('normal',n)
    return p.reshape(-1,3) @ m[:3,:3].T+m[:3,3], n.reshape(-1,3) @ m[:3,:3].T


def distribution(n):
    dirs=[]
    for i in range(n):
        z=2*(i+.5)/n-1
        radius=sqrt(max(0,1-z*z))
        dirs.append(Vector((radius*cos(i*2.39996323),radius*sin(i*2.39996323),z)))
    return dirs


def blur(access,mesh):
    n=len(mesh.vertices)
    e=np.empty(len(mesh.edges)*2,dtype=np.int32)
    mesh.edges.foreach_get('vertices',e)
    ends=e.reshape(-1,2)[:,::-1].ravel()
    counts=np.bincount(e,minlength=n)
    for _ in range(2):
        neighbours=np.bincount(e,weights=access[ends],minlength=n)
        access=(access*2+neighbours)/(counts+2)
    return access


def tint(obj,access):
    mesh=obj.data
    attr=mesh.color_attributes.active_color
    vals=np.ones((len(mesh.vertices),4),dtype='f')
    if attr:
        attr.data.foreach_get('color',vals.ravel())
    else:
        attr=mesh.color_attributes.new(name='COLOR_0',type='BYTE_COLOR',domain='POINT')
        mesh.color_attributes.active_color=attr
    vals[:,:3]*=access[:,None]
    attr.data.foreach_set('color',vals.ravel())


def shade(objects,lod,rays):
    geometry={}
    count=0
    points=[]
    polygons=[]
    for key,obj in objects.items():
        if obj.type!='MESH' or key.startswith(('wheel_','tyre_')):
            continue
        p,n=geometry[key]=mesh_vectors(obj)
        polys=obj.data.loop_triangles
        tri=np.empty(3*len(polys),dtype=np.int32)
        polys.foreach_get('vertices',tri)
        points.append(p)
        polygons.append(tri.reshape(-1,3)+count)
        count+=len(p)
    tree=BVHTree.FromPolygons(np.concatenate(points).tolist(),np.concatenate(polygons).tolist(),all_triangles=True)
    directions=distribution(rays)
    for key,(p,n) in geometry.items():
        strength=.58 if key in ('steering_wheel','Halo','Mirrors') else .737
        limit=.085 if key=='steering_wheel' else .238
        origin=p+n*.0023
        access=np.ones(len(p))
        # Cosine-weighted hemisphere, softened at the distance limit.
        for i,(pt,normal) in enumerate(zip(map(Vector,origin),map(Vector,n))):
            total=loss=0
            for ray in directions:
                angle=ray.dot(normal)
                if angle<=.05:
                    continue
                total+=angle
                dist=tree.ray_cast(pt,ray,limit)[3]
                if dist is not None:
                    loss+=angle*(1-dist/limit)**1.48
            if total>0:
                access[i]=1-strength*loss/total
        tint(objects[key],blur(access,objects[key].data))

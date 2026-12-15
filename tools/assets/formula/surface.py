"""Parametric surfaces, in metres in Blender's X-right/Y-forward/Z-up frame.

The glTF exporter maps this to X-right, Y-up, -Z-forward (RF-3D-05).
One indexed mesh per mechanical assembly. Each strip has a continuous UV seam.
"""
from math import cos, sin, tau, pi, sqrt, copysign
from mathutils import Vector
import bpy
import numpy as np

L, R = -1, 1
SIDES = (L, R)
TAU = tau


def sat(v):
    return min(1., max(0., v))


def mix(a, b, t):
    return a + (b - a) * t


def smooth(t):
    t = sat(t)
    return t * t * (3 - 2 * t)


def ratio(x, a, b):
    return sat((x - a) / (b - a)) if b != a else 0.


def signed(x, p):
    return copysign(abs(x) ** p, x)


def samples(n):
    return [i/n for i in range(n+1)]


def arc(n, a=0, b=tau):
    return [mix(a, b, t) for t in samples(n)]


def spline(rows, samples_per_span):
    """Shape-preserving cubic sections. Flatten the tangent at a local extremum."""
    if samples_per_span <= 1 or len(rows) < 3:
        return rows
    out = []
    def slope(a, b):
        return 2*a*b / (a+b) if a*b > 0 else 0
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        p = rows[max(i-1, 0)]
        q = rows[min(i+2, len(rows)-1)]
        m, n = [], []
        dy = b[0]-a[0]
        for j in range(1,len(a)):
            delta = b[j]-a[j]
            prev = (a[j]-p[j]) * dy / (a[0]-p[0]) if i else delta
            after = (q[j]-b[j]) * dy / (q[0]-b[0]) if i+2 < len(rows) else delta
            m.append(slope(prev,delta))
            n.append(slope(delta,after))
        for s in range(samples_per_span):
            u = s / samples_per_span
            out.append((mix(a[0], b[0], u), *(mix(a[j+1], b[j+1], smooth(u)) +
                          u*(1-u)*((1-u)*m[j] - u*n[j]) for j in range(len(m)))))
    out.append(rows[-1])
    return out


def circle_frame(a, b, hint=None):
    v = (Vector(b)-Vector(a)).normalized()
    if not v.length:
        raise ValueError(f'Coincident tube ends: {a}')
    axis = Vector(hint or ((0,0,1) if abs(v.z)<.88 else (0,1,0)))
    if abs(axis.normalized().dot(v))>.998:
        axis = v.orthogonal()
    p = v.cross(axis).normalized()
    return p, v.cross(p).normalized()


class Part:
    def __init__(self, build, name, centre=(0,0,0), parent=None):
        self.build = build
        self.name = name
        self.centre = Vector(centre)
        self.parent = parent
        self.pts = []
        self.faces = []
        self.uv = []
        self.ids = []
        self.sm = []
        self.slots = {}
        self.tint = []
        self.skin_ranges = []

    def continuous(self, start):
        """Join only the specified outer skins. UVs live on loops, not vertices."""
        self.skin_ranges.append((start,len(self.pts)))

    def join_skin(self):
        # A UV island boundary on a compound curve is not a hard crease.
        # Keep separate normals on seams, fasteners, ducts and panel returns.
        if not self.skin_ranges:
            return
        import numpy as np
        points=np.asarray(self.pts)
        keys=np.rint(points*1e8).astype(np.int64)
        index=np.arange(len(points))
        keep=np.ones(len(points),dtype=bool)
        coords={}
        for start,end in self.skin_ranges:
            for i in range(start,end):
                j=coords.setdefault(keys[i].tobytes(),i)
                if j!=i:
                    index[i]=j
                    keep[i]=False
        remap=(np.cumsum(keep)[index]-1).tolist()
        self.faces=[tuple(remap[i] for i in f) for f in self.faces]
        self.pts=[pt for pt,k in zip(self.pts,keep) if k]
        self.tint=[c for c,k in zip(self.tint,keep) if k]
        self.skin_ranges.clear()

    def surface(self, mat):
        key = self.build.finish.surface(mat)
        if key not in self.slots:
            self.slots[key] = len(self.slots)
        return self.slots[key], self.build.finish.mapping(mat)

    def grid(self, mat, rows, flip=False, uv=None, smooth=True, wrap=False, shade=None, tile=(1,1)):
        """Winding is increasing column crossed with increasing row. Wrap reuses the first vertex."""
        m, n = len(rows), len(rows[0])
        if m < 2 or n < 2:
            return
        slot, mapper = self.surface(mat)
        index = len(self.pts)
        width = n-1 if wrap else n
        faces, coords = self.faces, self.uv
        for i, points in enumerate(rows):
            assert len(points) == n
            self.pts.extend(points[:width])
            if shade:
                self.tint.extend(shade(p,j/(n-1),i/(m-1)) for j,p in enumerate(points[:width]))
            else:
                self.tint.extend([1.] * width)
            row = []
            for j, p in enumerate(points):
                u,v = j/(n-1),i/(m-1)
                if uv:
                    u,v = uv(p,u,v)
                row.append(mapper(u * tile[0], v * tile[1]))
            if i:
                for j in range(n-1):
                    a = index+(i-1)*width+j
                    b = a+1 if j+1<width else a-j
                    if flip:
                        faces.append((a,a+width,b+width,b))
                        coords.extend((previous[j],row[j],row[j+1],previous[j+1]))
                    else:
                        faces.append((a,b,b+width,a+width))
                        coords.extend((previous[j],previous[j+1],row[j+1],row[j]))
            previous = row
        nf = (m-1)*(n-1)
        self.ids.extend([slot]*nf)
        self.sm.extend([smooth]*nf)

    def poly(self, mat, pts, flip=False, uvs=None, ao=1.):
        """One flat polygon with separate normals. The caller winds the outer face."""
        slot, mapper = self.surface(mat)
        n = len(pts)
        a = len(self.pts)
        self.pts.extend(pts)
        self.tint.extend([ao]*n)
        face = tuple(range(a,a+n))
        self.faces.append(face[::-1] if flip else face)
        if not uvs:
            uvs = [(0.5+.49*cos(tau*i/n),0.5+.49*sin(tau*i/n)) for i in range(n)]
        self.uv.extend(mapper(*p) for p in (uvs[::-1] if flip else uvs))
        self.ids.append(slot)
        self.sm.append(False)

    def slab(self, mat, points, offset, side_mat=None, uv=None, flip=False):
        """Extrude a polygon in the direction its visible face looks towards."""
        p0 = points
        p1 = [tuple(a+b for a,b in zip(p,offset)) for p in points]
        self.poly(mat,p0,not flip,uv)
        self.poly(mat,p1,flip,uv)
        self.grid(side_mat or mat,[p0+[p0[0]],p1+[p1[0]]],flip=flip,smooth=False,wrap=True)

    def box(self, mat, at, size, bevel=0):
        x,y,z = at
        w,d,h = (a*.5 for a in size)
        r = min(bevel,.95*w,.95*h,.95*d) if self.build.lod < 2 else 0
        if not r:
            p = [(x-w,y-d,z-h),(x+w,y-d,z-h),(x+w,y+d,z-h),(x-w,y+d,z-h)]
            self.slab(mat,p,(0,0,2*h))
            return
        rows=[]
        for zz,b in ((-h,r*.78),(-h+r*.52,r*.12),(-h+r,0),(h-r,0),(h-r*.52,r*.12),(h,r*.78)):
            ring = [(x+dx+cos(a)*(r-b),y+dy+sin(a)*(r-b),z+zz)
                    for dx,dy,i in ((w-r,d-r,0),(-w+r,d-r,1),(-w+r,-d+r,2),(w-r,-d+r,3))
                    for a in arc(2 if self.build.lod==0 else 1, i*pi/2,(i+1)*pi/2)]
            rows.append(ring+[ring[0]])
        self.grid(mat,rows,wrap=True)
        self.poly(mat,rows[0][:-1],True)
        self.poly(mat,rows[-1][:-1])

    def rod(self, mat, a, b, r, r2=None, steps=None, cap=True, hint=None, oval=1., twist=0, flat=False):
        """Closed cylinder, tapered strut or wing-profile wishbone."""
        n = steps or self.build.level(12,8,5)
        p,q = circle_frame(a,b,hint)
        tangents = [p*cos(u+twist)+q*(sin(u+twist)*oval) for u in arc(n)]
        rows=[[Vector(at)+v*radius for v in tangents] for at,radius in ((a,r),(b,r if r2 is None else r2))]
        self.grid(mat,rows,wrap=True,smooth=not flat)
        if cap:
            self.poly(mat,rows[0][:-1],True)
            self.poly(mat,rows[1][:-1])

    def hose(self, mat, stations, r, steps=None, oval=1., hint=None, closed=False):
        """Parallel-transported section frame along a bent tube."""
        n = steps or self.build.level(10,6,4)
        angles = arc(n)
        pts = list(map(Vector,stations))
        rows = []
        for i,at in enumerate(pts):
            prev = pts[i-1] if i or closed else at
            after = pts[(i+1)%len(pts)] if i+1<len(pts) or closed else at
            if i==0:
                p,q = circle_frame(prev,after,hint)
            else:
                axis = (after-prev).normalized()
                q = axis.cross(p).normalized()
                p = q.cross(axis).normalized()
            radius = r[i] if isinstance(r,list) else r
            rows.append([at+(p*cos(a)+q*(sin(a)*oval))*radius for a in angles])
        if closed:
            rows.append(rows[0])
        self.grid(mat,rows,wrap=True)
        if not closed:
            self.poly(mat,rows[0][:-1],True)
            self.poly(mat,rows[-1][:-1])

    def bulb(self, mat, at, size, steps=None, shape=1):
        # A tiny truncation at both poles avoids zero area triangles.
        n = steps or self.build.level(14,8,6)
        x,y,z=at
        w,d,h=size
        rows=[[(x+w*signed(cos(a)*cos(b),shape),y+d*signed(sin(a)*cos(b),shape),z+h*signed(sin(b),shape))
               for a in arc(n)] for b in arc(max(n//2,4),-pi/2+.035,pi/2-.035)]
        self.grid(mat,rows,wrap=True)
        self.poly(mat,rows[0][:-1],True)
        self.poly(mat,rows[-1][:-1])

    def lathe(self, mat, at, section, n, axis='x', uv=None, smooth=True, flip=False, shade=None, rot=0, tile=(1,1)):
        x,y,z=at
        trig=[(cos(a+rot),sin(a+rot)) for a in arc(n)]
        if axis=='x':
            rows=[[(x+t,y+r*c,z+r*s) for c,s in trig] for t,r in section]
        elif axis=='y':
            rows=[[(x+r*s,y+t,z+r*c) for c,s in trig] for t,r in section]
        elif axis=='z':
            rows=[[(x+r*c,y+r*s,z+t) for c,s in trig] for t,r in section]
        else:
            raise ValueError(axis)
        self.grid(mat,rows,flip,uv,smooth,True,shade,tile=tile)

    def torus(self, mat, at, radius, thickness, n, steps=6, axis='x'):
        self.lathe(mat,at,[(sin(a)*thickness,radius+cos(a)*thickness) for a in arc(steps)],n,axis)

    def realise(self, parent=None):
        """Populate Blender data directly, keeping the UVs and mechanical origins explicit."""
        if self.faces:
            self.join_skin()
            mesh = bpy.data.meshes.new(self.name)
            coords=np.asarray(self.pts,dtype='f')-np.asarray(self.centre,dtype='f')
            if not np.isfinite(coords).all():
                raise ValueError(f'Non-finite vertex in {self.name}')
            mesh.from_pydata(coords.tolist(), [], self.faces)
            for name in self.slots:
                mesh.materials.append(self.build.finish.materials[name])
            mesh.polygons.foreach_set('material_index',np.asarray(self.ids,dtype='i'))
            mesh.polygons.foreach_set('use_smooth',np.asarray(self.sm,dtype='?'))
            uv=mesh.uv_layers.new(name='Surface',do_init=False)
            uv.data.foreach_set('uv',np.asarray(self.uv,dtype='f').ravel())
            if min(self.tint)<.999:
                a = np.ones((len(self.tint),4),dtype='f')
                a[:,:3]=np.asarray(self.tint,dtype='f')[:,None]
                color=mesh.color_attributes.new(name='COLOR_0',type='BYTE_COLOR',domain='POINT')
                color.data.foreach_set('color',a.ravel())
                mesh.color_attributes.active_color=color
            mesh.update()
        else:
            mesh=None
        obj=bpy.data.objects.new(self.name,mesh)
        bpy.context.scene.collection.objects.link(obj)
        if parent:
            obj.parent=parent
            obj.location=self.centre-self.parent.centre
        else:
            obj.location=self.centre
        if hasattr(self,'tilt'):
            obj.rotation_euler.x=-self.tilt
        return obj

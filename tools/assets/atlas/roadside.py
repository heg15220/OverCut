"""SRS §7.2 RF-3D-02/03 RNF-02/03. Roadside infrastructure in Blender.
OSM and Overture centrelines are clipped to the actual driving corridor.
Temporary walls and unrecorded oval retaining walls are reported separately.
"""
from atlasgeo import np, math, cv, shp, LineString
from scipy.spatial import cKDTree
from blender_mesh import Batch
from stands import lines


def frames(line,step=5):
    q=np.asarray(line.segmentize(step).coords)
    segment=np.diff(q,axis=0)
    valid=np.r_[True,np.linalg.norm(segment,axis=1)>.05]
    q=q[valid]
    if len(q)<2:
        return None
    d=np.diff(q,axis=0)
    ds=np.linalg.norm(d,axis=1)
    t=d/np.maximum(.001,ds[:,None])
    v=np.vstack((t[:1],t[1:]+t[:-1],t[-1:]))
    if math.dist(q[0],q[-1])<.1:
        v[0]=v[-1]=t[0]+t[-1]
    normal=v[:,[1,0]]*[-1,1]/np.maximum(.001,np.linalg.norm(v,axis=1)[:,None])
    return q,normal,np.r_[0,np.cumsum(ds)]


def _access_area(x):
    first=x[:,1]-x[:,0]
    second=x[:,2]-x[:,0]
    return first[:,0]*second[:,1]-first[:,1]*second[:,0]

def _conform_access(ground,p,t,c,clearance=.012):
    """Preserve each footprint. A difference of planes on a clipped
    triangle pair attains its minimum at one of the fragment vertices."""
    p=np.asarray(p,dtype=float)
    t=np.asarray(t,dtype='i4').reshape(-1,3)
    c=np.asarray(c,dtype='f4')
    a=p[t]
    xy=a[:,:,:2]
    dx=a[:,1]-a[:,0]
    dy=a[:,2]-a[:,0]
    area=_access_area(xy)
    # Plane of each original raised road face, in X,Z,height coordinates.
    sl=np.column_stack([dx[:,2]*dy[:,1]-dy[:,2]*dx[:,1],dy[:,2]*dx[:,0]-dx[:,2]*dy[:,0]])
    valid=abs(area)>1.e-7
    sl[valid]/=area[valid,None]
    off=(xy.max(axis=1)>ground.site.origin+ground.site.size).any(axis=1)|(xy.min(axis=1)<ground.site.origin).any(axis=1)
    # If all three vertices lie on a single terrain face, the road cannot
    # pierce that face in its interior. Endpoints are raised in pavement().
    at=ground.tri.find_simplex(p[:,:2])[t]
    query=np.flatnonzero(valid&~off&(np.ptp(at,axis=1)!=0))
    if not len(query): return p,t,c
    tin=shp.polygons(ground.xz[ground.triangles])
    tree=shp.STRtree(tin)
    keep=np.ones(len(t),dtype=bool)
    patches=[]
    for start in range(0,len(query),4096):
        group=query[start:start+4096]
        poly=shp.polygons(xy[group])
        ri,ci=tree.query(poly,predicate="intersects")
        inter=shp.intersection(tin[ci],poly[ri])
        inside=shp.area(inter)>1.e-9
        if not inside.any(): continue
        inter,source,ci=inter[inside],group[ri[inside]],ci[inside]
        flat,idx=shp.get_coordinates(inter,return_index=True)
        road=source[idx]
        expected=a[road,0,2]+np.einsum("ij,ij->i",flat-xy[road,0],sl[road])
        floor=ground.evaluate(flat,ci[idx])+clearance
        bad=expected<floor-1.e-6
        if not bad.any(): continue
        keep[road[bad]]=False
        # The same correction applies on both sides of any common edge.
        # Edges adjoining an uncut face retain their original linear height.
        use=~keep[source]
        ring=shp.get_num_coordinates(inter)
        mask=use[idx]
        mask[np.cumsum(ring)-1]=False
        v=flat[mask]
        k=road[mask]
        h=np.maximum(expected[mask],floor[mask])
        counts=ring[use]-1
        # Each clipped polygon is convex (triangle/triangle intersection).
        offset=np.cumsum(counts)-counts
        indices=np.repeat(offset,counts-2)
        j=np.arange(len(indices))-np.repeat(np.cumsum(counts-2)-(counts-2),counts-2)+1
        tris=np.column_stack([indices,indices+j,indices+j+1]).astype('i4')
        size=_access_area(v[tris])
        flip=size*area[k[indices]]<0
        tris[flip]=tris[flip][:,[0,2,1]]
        patches.append((np.column_stack([v,h]),tris[abs(size)>1.e-8],c[t[k,0]]))
    if not patches: return p,t,c
    existing,ids=np.unique(t[keep],return_inverse=True)
    pos,idx,color=[p[existing]],[ids.reshape(-1,3)],[c[existing]]
    base=len(existing)
    for v,tri,tint in patches:
        pos.append(v)
        idx.append(base+tri)
        color.append(tint)
        base+=len(v)
    out=np.vstack(pos)
    faces=np.vstack(idx)
    final=abs(_access_area(out[faces,:2])).sum()
    if abs(abs(area).sum()-final)>max(.001,1.e-7*final):
        raise ValueError("Access-road footprint changed during projection")
    # Merge identical positions of the same colour at Blender precision.
    # This avoids thousands of duplicate vertices at new TIN boundaries.
    tint=np.vstack(color)
    packed=np.column_stack([out,tint]).astype("f4")
    _,first,remap=np.unique(packed,axis=0,return_index=True,return_inverse=True)
    faces=remap.reshape(-1)[faces]
    pos=out[first]
    keep=abs(_access_area(packed[first,:2][faces]))>1.e-8
    return pos,faces[keep],tint[first]


def pavement(site,layer,stats):
    paved=Batch("access",roughness=.91,shadow=False,group="road")
    markings=Batch("lane-markers",roughness=.81,shadow=False,group="road")
    rail=Batch("rail",roughness=.54,metalness=.6)
    count=0
    lengths={}
    cover={}
    options={"pit":(7.5,"#737475"),"service":(4.5,"#838384"),"rail":(3.2,"#8d8377"),
             "path":(1.7,"#a2a19b"),"road":(6.6,"#797a7b")}
    corridors=[]
    for f in site.context["features"]:
        kind=f["kind"]
        if kind not in options or len(f["points"])<2:
            continue
        width=float(np.clip(f.get("width") or options[kind][0],1.2,17))
        route=LineString(f["points"])
        if not site.window.intersects(route):
            continue
        dist=site.track.distance(route)
        if dist>(100 if kind=="path" else 170 if kind=="service" else 245):
            continue

        corridors.append((dist-400*(kind=="pit")-120*(kind=="road"),kind,width,route,f.get("sub")))
    for _,kind,width,route,surface in sorted(corridors,key=lambda c:c[0]):
        if count>27000 and kind!="pit":
            break
        w=round(width,1)
        if w not in cover:
            cover[w]=site.lane(w/2+.24)
            shp.prepare(cover[w])
        # Do not let a local road draw a second deck over a street race.
        base=route.intersection(site.window)
        if cover[w].intersects(base):
            base=base.difference(cover[w])
        # Nor under the painted run-off of a walled venue.
        dress=getattr(site,"dress",None)
        if dress and kind!="pit" and base.intersects(dress.zone):
            base=base.difference(dress.zone)
        if base.is_empty:
            continue
        for piece in lines(base):
            if piece.length<3:
                continue
            result=frames(piece.simplify(.18),2.6 if kind=="pit" else 5.2)
            if result is None:
                continue
            q,n,s=result
            t=options[kind][1]
            if surface in ("unpaved","gravel","dirt","sand"):
                t="#af9777"
            sep=width*.5
            l,r=q-n*sep,q+n*sep
            # The apron and access roads meet at the same surface height.
            lift={"road":.046,"pit":.052,"rail":.064,"service":.035,"path":.027}[kind]
            paving=np.vstack([l,r,q])
            h=site.ground.upper(paving)+lift
            pit=getattr(site,"pit",None)
            visible=np.ones(len(q),bool)
            if pit and piece.distance(pit.route)<pit.half+width:
                # The authored pit surface replaces access asphalt in its
                # corridor. Preserve service spurs and the original imprint
                # beneath it, including the stretched Le Mans podium road.
                d,along,_,_=pit.locate(paving).T
                active=d<(pit.half+.52)**2
                level=pit.heights(paving[active],along[active])[0]
                h[active]=np.minimum(h[active],level-.024)
                visible=d[-len(q):]>(pit.half+sep-.42)**2
            h=h.reshape(3,-1)
            left=np.column_stack([l,h[0]])
            right=np.column_stack([r,h[1]])
            center=np.column_stack([q,h[2]])
            lengths[kind]=lengths.get(kind,0)+piece.length
            count+=len(q)
            for i in range(len(q)-1):
                j=i+1
                paved.quad(left[i],center[i],center[j],left[j],t)
                paved.quad(center[i],right[i],right[j],center[j],t)
                if kind=="rail":
                    for side in (-.7175,.7175):
                        a,b=q[i]+n[i]*side,q[j]+n[j]*side
                        rail.beam((*a,h[2,i]+.09),(*b,h[2,j]+.09),.09,"#8a8886",.12)
                if kind!="rail" and not (visible[i] and visible[j]):
                    continue
                if kind=="road" and width>5 and i%3==0:
                    a,b=q[i],q[i]+(q[j]-q[i])*.57
                    m,k=h[2,i]+.016,h[2,i]+(h[2,j]-h[2,i])*.57+.016
                    markings.quad((*(a-.05*n[i]),m),(*(a+.05*n[i]),m),
                                  (*(b+.05*n[j]),k),(*(b-.05*n[j]),k),"#d9d4c8")
                if kind=="pit":
                    for side,tint in ((left,"#ece8df"),(right,"#ead168")):
                        a,b=side[i].copy(),side[j].copy()
                        a[2]+=.018
                        b[2]+=.018
                        c,d=a+(center[i]-side[i])*.044,b+(center[j]-side[j])*.044
                        markings.quad(a,c,d,b,tint)
    stats["accessTrianglesBefore"]=len(paved.tris)//3
    if paved.verts:
        pos,faces,col=_conform_access(site.ground,paved.verts,paved.tris,paved.colors)
        paved.verts,paved.tris,paved.colors=list(pos),faces.ravel().tolist(),list(col)
    stats["accessTrianglesAfter"]=len(paved.tris)//3
    stats["accessLengthM"]={k:round(v) for k,v in lengths.items()}
    return [batch.finish(site,layer) for batch in (paved,markings,rail)]


def impact_surface(site):
    """Four cast sections over 14.4 m. Horizontal seams, ties, rain streaks
    and intermittent rubber transfer are in local wall coordinates."""
    h,w=256,2048
    rng=np.random.default_rng(1284)
    y,x=np.mgrid[:h,:w].astype("f4")
    def field(n,m):
        return cv.resize(rng.standard_normal((n,m),dtype="f4"),(w,h),interpolation=cv.INTER_CUBIC)
    grain=field(h,w)
    aggregate=field(h//3,w//3)
    weather=field(8,67)
    streak=field(3,405)
    grout=field(4,4)
    cast=225+6.2*grain+3.1*aggregate+weather*5+grout*3+streak*3
    cast-=np.maximum(0,grain-1.9)*24
    joint=np.abs((x+256)%512-256)
    cast-=98*np.exp(-(joint/2.3)**2)+22*np.exp(-(joint/6)**2)
    cast+=21*np.exp(-((joint-4)/1.45)**2)
    run=np.maximum(0.,streak+weather*.26)
    cast-=(23+run*13)*np.exp(-y/36)+(47+run*7)*np.exp((y-h)/39)
    cast-=9*np.exp(-((y-195)/1.9)**2)
    for ty in (48,166):
        dx=np.abs((x+256)%512-256)-61
        hole=dx*dx+(y-ty)**2
        cast-=96*np.exp(-hole/8.1)+12*np.exp(-hole/43)
        cast+=19*np.exp(-(dx*dx+(y-ty-3)**2)/3)
    for _ in range(12):
        start=rng.uniform(0,w)
        extent=rng.uniform(28,328)
        thickness=rng.uniform(1,7)
        u=((x-start+w/2)%w-w/2)/extent
        v=y-rng.uniform(102,178)+rng.uniform(-7,7)*u
        wear=np.exp(-u*u*1.7-(v/thickness)**2)
        cast-=np.clip(1.0+.31*aggregate+.3*grain+.5*weather,0,1.3)*wear*rng.uniform(9,43)
    dust=np.clip((y-160)/95,0,1)**2*(18 if site.site["surface"]=="dirt" else 4)
    rgb=np.stack([cast-5-dust,cast-dust*.5,cast+1],axis=2)
    assert cv.imwrite(str(site.path/"cast.png"),np.clip(rgb,0,255).astype("u1"))


def wire_texture(site):
    # Analytic chain-link coverage with a light/dark edge, proper mipmaps
    # and empty space between wires. 0.6 m repeats along the mapped polyline.
    y,x=np.mgrid[:256,:256]
    a,b=(x-y)%32,(x+y)%32
    d=np.minimum(np.minimum(a,b),np.minimum(32-a,32-b))
    mask=np.empty((256,256,4),"u1")
    mask[:,:,:3]=np.where((d==1)[:,:,None],166,83)
    mask[:,:,3]=np.where(d<=1,255,np.where(d==2,92,0))
    assert cv.imwrite(str(site.path/"wire.png"),mask)


def barrier(site,batches,line,kind,tagged,add_fence=False):
    metal,concrete,wire,hedge=batches
    data=frames(line,3.8 if add_fence or kind=="fence" else 4.7)
    if data is None:
        return 0
    q,n,s=data
    d=site.ground.tree.query(q)[0]
    h=site.ground.upper(q)
    if kind=="fence":
        height=max(.8,min(tagged or 2.2,4.35))
    elif kind=="hedge":
        height=max(.42,min(tagged or 1.24,2.4))
    elif kind=="guard_rail":
        height=.86
    else:
        height=max(.65,min(tagged or (1.13 if add_fence else 1.37),5.2))
    def pt(i,dy=0,dx=0):
        return (*(q[i]+n[i]*dx),h[i]+dy)
    near=bool(d.min()<65)
    for i in range(len(q)-1):
        j=i+1
        if kind=="guard_rail":
            pairs=[(.18,-.025),(.25,.07),(.38,.07),(.44,-.025),(.52,.07),(.68,.07),(.77,-.025)]
            for k,((a,u),(b,v)) in enumerate(zip(pairs,pairs[1:])):
                metal.quad(pt(i,a,u),pt(i,b,v),pt(j,b,v),pt(j,a,u),("#a2adb4","#c3cbce","#6b787e")[k%3])
            metal.beam(pt(i,-.23,-.1),pt(i,.76,-.1),.115,"#858e92",.14)
        elif kind=="hedge":
            hedge.beam(pt(i,.5*height),pt(j,.5*height),.74,"#48643b",height+.22,True)
        elif kind!="fence":
            # Broad footing, bevel, impact face and cap. The profile is
            # symmetric because OSM lines may run in either direction.
            u,v=s[i]/14.4,s[j]/14.4
            def coords(lo,hi):
                return [(u,lo),(u,hi),(v,hi),(v,lo)]
            for side in (-1,1):
                a,b=.26*side,.125*side
                concrete.quad(pt(i,-.3,a),pt(i,.23,a),pt(j,.23,a),pt(j,-.3,a),"#c2c0ba",coords(.995,.885))
                concrete.quad(pt(i,.23,a),pt(i,.37,b),pt(j,.37,b),pt(j,.23,a),"#e2e1dc",coords(.885,.766))
                concrete.quad(pt(i,.37,b),pt(i,height,b),pt(j,height,b),pt(j,.37,b),"#efefed",coords(.766,.005))
            concrete.quad(pt(i,height,-.125),pt(i,height,.125),pt(j,height,.125),pt(j,height,-.125),"#fcfcf6",coords(.007,.15))
        if kind=="fence" or add_fence:
            foot=height if add_fence else 0
            rise=(3.45 if site.site["kind"] in ("oval","trioval") else 2.1) if add_fence else height
            u,v=s[i]/.6,s[j]/.6
            wire.quad(pt(i,foot),pt(i,foot+rise),pt(j,foot+rise),pt(j,foot),"#ffffff",
                      [(u,rise/.6),(u,0),(v,0),(v,rise/.6)])
            if near or add_fence:
                metal.beam(pt(i,foot-.1),pt(i,foot+rise+.07),.085,"#777f82")
                metal.beam(pt(i,foot+rise),pt(j,foot+rise),.058,"#a9b0b2")
                if add_fence:
                    metal.beam(pt(i,foot+rise-.58),pt(j,foot+rise-.58),.041,"#757f83")
    return line.length


def oval_perimeter(site):
    """Fit the external impact wall in the driving section's local frame.

    Raw planimetric walls occasionally overlap the minimum road envelope by
    a few metres, especially on high banks. Clipping them then suppressing
    a replacement within a fixed radius left holes between successive arcs.
    Use one closed curve with offsets from the original observations.
    """
    from scipy.ndimage import gaussian_filter1d
    f=site.frames
    signed=np.sum(f[:-1,0]*f[1:,1]-f[:-1,1]*f[1:,0])
    outside=1 if signed<0 else -1
    half=site.width/2
    normal=f[:-1,3:5]*outside
    edge=f[:-1,:2]+normal*(half+.76)
    candidates=[]
    for feature in site.context["features"]:
        if feature["kind"]!="barrier" or feature.get("sub") not in ("wall","guard_rail","retaining_wall"):
            continue
        if len(feature["points"])<2:
            continue
        shape=LineString(feature["points"]).intersection(site.window)
        for part in lines(shape):
            if part.length>3 and part.distance(site.track)<half+3.1:
                candidates.extend(part.segmentize(.8).coords)
    clearance=np.full(len(edge),.71 if site.id in (43,74) else .98)
    observed=np.zeros(len(edge),dtype=bool)
    if candidates:
        samples=np.array(candidates)
        distance,ids=cKDTree(samples).query(edge)
        relative=samples[ids]-f[:-1,:2]
        side=np.sum(relative*normal,axis=1)-half
        along=np.abs(relative[:,0]*normal[:,1]-relative[:,1]*normal[:,0])
        observed=(distance<4)&(side>-.6)&(side<3.1)&(along<1.6)
        clearance[observed]=np.clip(side[observed],.55,2.95)
        clearance=gaussian_filter1d(clearance,.87,mode="wrap")
    q=f[:-1,:2]+normal*(half+clearance[:,None])
    wall=LineString(np.vstack((q,q[0])))
    # Maintain a real outside wall even when source tags change type.
    # This ring excludes the inside pit wall and other infield barriers.
    zone=site.track.buffer(half+3.15,quad_segs=5).difference(site.infield)
    inferred=np.linalg.norm(np.diff(np.asarray(wall.coords),axis=0),axis=1)[~observed].sum()
    return wall,zone,float(inferred)


def barriers(site,layer,stats):
    wire_texture(site)
    impact_surface(site)
    batches=(Batch("steel",roughness=.55,metalness=.54,group="road"),
             Batch("concrete",image="cast.png",repeat=True,roughness=.83,group="road"),
             Batch("wire",image="wire.png",repeat=True,roughness=.61,shadow=False,group="road"),
             Batch("hedge",roughness=.98))
    points=[]
    lengths={}
    kind=site.site["kind"]
    oval=kind in ("oval","trioval")
    street=kind=="street"
    safe=site.lane(.32)
    pit=getattr(site,"pit",None)
    if pit:
        safe=safe.union(pit.drive).union(pit.service)
    dress=getattr(site,"dress",None)
    if dress:
        # The surveyed corridor owns its two walls. Keep what lies outside.
        safe=safe.union(dress.zone)
    shp.prepare(safe)
    inferred=0
    if oval:
        wall,zone,inferred=oval_perimeter(site)
        if not wall.is_ring or wall.distance(site.track)<site.width*.5+.26:
            raise ValueError(f"{site.id} outer wall intersects road or is open")
        lengths["outerWall"]=barrier(site,batches,wall,"wall",None,True)
        stats["outerWallClearanceM"]=round(wall.distance(site.track)-site.width*.5,3)
    for f in site.context["features"]:
        if f["kind"]!="barrier" or len(f["points"])<2:
            continue
        line=LineString(f["points"])
        if not site.window.intersects(line) or line.distance(site.track)>155:
            continue
        b=f.get("sub") or "fence"

        shape=line.intersection(site.window)
        if oval and b in ("wall","guard_rail","retaining_wall","fence") and zone.intersects(shape):
            shape=shape.difference(zone)
        if pit and (pit.drive.intersects(shape) or pit.service.intersects(shape)):
            shape=shp.union_all([pit.barriers(seg) for seg in lines(shape) if seg.length>.25])
        if safe.intersects(shape):
            shape=shape.difference(safe)
        for seg in lines(shape):
            if seg.length<1.6:
                continue
            near=(seg.distance(site.track)<site.width/2+5 and b=="wall" and (oval or street))
            # The laser tells a bare pit wall from one that carries a fence.
            if f.get("source") in ("Laser","Review"):
                near=f["fence"]
            length=barrier(site,batches,seg.simplify(.07),b,f.get("height"),near)
            lengths[b]=lengths.get(b,0)+length
            if b in ("wall","guard_rail","retaining_wall"):
                points.extend(list(seg.segmentize(2).coords))
    # Only fill uncovered parts of a temporary street course perimeter.
    actual=cKDTree(points) if points else None
    f=site.frames
    if street and not dress:
        for sign in (-1,1):
            margin=site.width/2+1.04
            q=f[:,:2]+f[:,3:5]*sign*margin
            visible=actual.query(q)[0]>4.8 if actual else np.ones(len(f),bool)
            cuts=np.where(np.diff(np.r_[False,visible,False].astype("i4")))[0].reshape(-1,2)
            for a,b in cuts:
                if b-a<2:
                    continue
                edge=LineString(q[a:b])
                for piece in lines(edge.difference(safe)):
                    inferred+=barrier(site,batches,piece,"wall",None,True)
    stats["barrierLengthM"]={k:round(v) for k,v in lengths.items()}
    stats["inferredWallM"]=round(inferred)
    return [b.finish(site,layer) for b in batches]


def build(site,layer,stats):
    return pavement(site,layer,stats)+barriers(site,layer,stats)

"""SRS §7.2 RF-3D-02/03/04 RNF-02/07. Stadium cross sections from mapped
front and rear edges, preserving bends, concavities and entrances. The
game and Blender use identical seat pitch and tread elevations.
"""
from atlasgeo import np, math, shp, HERE, load, LineString, Polygon
from blender_mesh import Batch
from shapely.geometry import Point
import stand_support

CROWD = load(HERE.parents[2]/"overcut/frontend/src/modules/overcutManager/data/balance/crowd.json")
PITCH = CROWD["seating"]["rowPitchM"]
CHAIR = CROWD["seating"]["seatPitchM"]
RISER = CROWD["procedural"]["riserM"]


def lines(shape):
    if shape.is_empty:
        return
    if shape.geom_type=="LineString":
        yield shape
    elif hasattr(shape,"geoms"):
        for seg in shape.geoms:
            yield from lines(seg)


def resample_pairs(front,rear):
    result=[]
    for i in range(len(front)-1):
        span=max(math.dist(front[i],front[i+1]),math.dist(rear[i],rear[i+1]))
        for t in np.arange(max(1,math.ceil(span/6))) / max(1,math.ceil(span/6)):
            result.append((front[i]*(1-t)+front[i+1]*t, rear[i]*(1-t)+rear[i+1]*t))
    result.append((front[-1],rear[-1]))
    return result


def cuts(site,f,poly):
    # Explicit front-facing edges from air-photo interpretation take priority
    # over any automatic orientation based on the nearest segment.
    m=f.get("front")
    if m and m>=2 and len(f["points"])==m*2:
        pts=np.asarray(f["points"],dtype=float)
        return resample_pairs(pts[:m],pts[m:][::-1])
    rect=poly.minimum_rotated_rectangle
    corners=np.asarray(rect.exterior.coords)[:4]
    edges=np.roll(corners,-1,axis=0)-corners
    length=np.linalg.norm(edges,axis=1)
    w,d=length.max(),length.min()
    if d<2 or w<5:
        return []
    axis=edges[length.argmax()]/w
    normal=np.array([-axis[1],axis[0]])
    center=corners.mean(0)
    radial = (poly.interiors and len(poly.interiors)>0 and poly.area<.87*rect.area) or (
        site.site["kind"] in ("oval","trioval") and poly.area<.62*rect.area and w>100)
    if radial:
        if len(poly.interiors):
            origin=np.asarray(Polygon(max(poly.interiors,key=lambda r:r.length)).centroid.coords[0])
        else:
            origin=np.asarray(site.infield.centroid.coords[0])
        # Choose the break at the largest unoccupied angle, not across the
        # start of the coordinate system. Closed stadium rings use a full turn.
        v=np.asarray(poly.exterior.coords)-origin
        angles=np.sort(np.arctan2(v[:,1],v[:,0]))
        gaps=np.diff(np.append(angles,angles[0]+2*math.pi))
        start=angles[(int(gaps.argmax())+1)%len(angles)]
        delta=math.tau-(0 if len(poly.interiors) else gaps.max())
        reach=np.linalg.norm(v,axis=1).max()+.3
        rays=[(origin,origin+reach*np.array([math.cos(a),math.sin(a)]))
              for a in np.linspace(start+.00004,start+delta-.00004,math.ceil(reach*delta/6)+1)]
    else:
        rays=[]
        for t in np.linspace(-w/2+.11,w/2-.11,math.ceil(w/6)+1):
            p=center+axis*t
            rays.append((p-normal*(d+1),p+normal*(d+1)))
    result=[]
    for a,b in rays:
        hits=[q for q in lines(poly.intersection(LineString([a,b]))) if q.length>1.8]
        if not hits:
            result.append(None)
            continue
        edge=max(hits,key=lambda q:q.length)
        result.append((np.array(edge.coords[0]),np.array(edge.coords[-1])))
    used=[r for r in result if r is not None]
    if not used:
        return []
    # Orient the entire terrace, not the individual rows on a double apex.
    if not radial and sum(site.track.distance(Point(a))-site.track.distance(Point(b)) for a,b in used)>0:
        result=[(r[1],r[0]) if r is not None else None for r in result]
    return result


def split_sectors(site,rows):
    sector=[]
    # Do not let a cantilever or a concavity join across the racing surface.
    keepout = site.lane(.22)
    shp.prepare(keepout)
    for pair in [*rows,None]:
        if pair is not None:
            a,b=pair
            dist=math.dist(a,b)
            if dist<2.2:
                pair=None
            elif keepout.intersects(LineString([a,b])):
                valid=list(lines(LineString([a,b]).difference(keepout)))
                if not valid or max(q.length for q in valid)<2.2:
                    pair=None
                else:
                    line=max(valid,key=lambda q:q.length)
                    a,b=np.asarray(line.coords[0]),np.asarray(line.coords[-1])
                    pair=(a,b)
        stop=pair is None
        if sector and pair is not None:
            c,d=sector[-1]
            stop=(math.dist(a,c)>14 or math.dist(b,d)>18 or
                  np.dot(b-a,d-c)<0 or keepout.intersects(Polygon([c,d,b,a]).convex_hull))
        if stop:
            if len(sector)>1:
                yield sector
            sector=[]
        if pair is not None:
            sector.append(pair)


def grid_point(p,h):
    return {"x":round(float(p[0]),3),"y":round(float(h),3),"z":round(float(p[1]),3)}


PALETTES={
    1:("#6184ac","#32608e","#bfd1da"), 3:("#3785ae","#5891b2","#dfdeda"),
    43:("#853738","#963c39","#924344"),69:("#3f6b9f","#b64638","#d9dbde"),
    74:("#798084","#858787","#999994"),116:("#6b7b76","#7b827f","#627473"),
    71:("#aeb6ba","#858e93","#c3c6c3"), 83:("#515960","#a64c4c","#aeb1b0"),
    87:("#557b98","#747f80","#7396b5"),106:("#527c7e","#76a39a","#ced2cd")
}


def generate(site,metadata,sector,batches,stands):
    deck,structure,steel,roof=batches
    xz=np.asarray(sector)
    front=xz[:,0,:]
    diff=xz[:,1,:]-front
    length=np.linalg.norm(diff,axis=1)
    if np.min(length)<.5:
        return
    direct=diff/length[:,None]
    along=np.linalg.norm(np.diff(front,axis=0),axis=1)
    span=float(along.sum())
    if span<3:
        return
    # Rows are measured from the front edge at the same half-pitch intervals
    # as the live crowd. Each row terminates at the surveyed rear edge.
    w=np.minimum(81,np.floor((length-.4)/PITCH)).astype(int)
    if w.max()<2:
        return
    import landmarks
    claimed=metadata.get("height")
    w,claimed=landmarks.seating(site,front,direct,np.maximum(1,w),PITCH,claimed)
    if site.id==43:
        # Cut back the ring at the east peristyle and the 2019 Scholarship
        # Club on the south side. Preserve the measured, curved front rail.
        rear=front+diff
        eastern=np.minimum(1,np.maximum(0,(rear[:,0]-90)/14))*np.clip((68-np.abs(rear[:,1]-14))/17,0,1)
        w=np.minimum(w,np.maximum(2,np.floor(81-eastern*58)).astype(int))
        south=(rear[:,1]>88)&(rear[:,0]>-107)&(rear[:,0]<53)
        room=(86-(rear[:,0]+28)**2*.00085-front[:,1])/np.maximum(.17,direct[:,1])
        w=np.where(south,np.minimum(w,np.maximum(3,(room/PITCH).astype(int))),w)
        claimed=35.25
    if w.max()<2:
        return
    tint=landmarks.seat_tint(site,front,direct,w,PITCH)
    depths=w*PITCH
    has_roof=metadata.get("roof") not in (None,"no","none",False)
    if metadata.get("indoor"):
        has_roof=False
    riser=RISER
    if claimed and claimed!=5 and w.max()>5:
        riser=float(np.clip((claimed-(4 if has_roof else 1.5))/w.max(),.23,.54))
    # A mapped cantilever or lattice canopy replaces the broad flat sheet.
    # Preserve the measured roof allowance in the tier rise above.
    if has_roof and landmarks.covered(site,front,direct,w,PITCH):
        has_roof=False
    # Limit floor jumps on sloped terrain, and anchor the vertical back wall
    # below the local cut so no edge floats.
    if site.id in (70,94):
        from venues import nuerburgring
        riser=nuerburgring.riser(site,front,riser)
    fg=site.ground.upper(front)
    bg=site.height(front+direct*depths[:,None])
    base=np.maximum(fg+.74,bg+.35-riser*w)
    if site.id==43:
        base.fill(site.frames[0,2]+1.4)
        riser=.416
    if site.id==74:
        base.fill(site.frames[0,2]+1.28)
        riser=.384
    for _ in range(2):
        linked=np.pad(base,(1,1),mode="edge")
        base=np.maximum(base,(linked[:-2]+linked[1:-1]*2+linked[2:])*.25)
    base,fg,riser=stand_support.fit(site,front,direct,w,PITCH,base,fg,riser)
    top=base+(w-1)*riser
    maxrows=int(w.max())
    shade=(metadata["seat"],)*3 if metadata.get("seat") else PALETTES.get(site.id,("#777f83","#b6b9b8","#9a9c9b"))
    def pos(k,d,h):
        p=front[k]+direct[k]*d
        return float(p[0]),float(p[1]),float(h)
    slices=[dict(f=grid_point(a,h),b=grid_point(a+u*d,k))
            for a,h,u,d,k in zip(front,base,direct,depths,top)]
    capacity=0
    # Stairs at intervals along the real frontage. Use stair width, not
    # a fixed number of entire full-size seating sectors, for their colour.
    cum=np.r_[0,np.cumsum(along)]
    spacing=span/max(1,round(span/(12 if site.id==43 else 16)))
    for i,L in enumerate(along):
        if L<.035:
            continue
        j=i+1
        left,right=int(w[i]),int(w[j])
        capacity+=int(L/CHAIR)*(left+right)//2
        # Cross-section direction controls winding on the concave side.
        v=front[j]-front[i]
        reverse=v[0]*direct[i,1]-v[1]*direct[i,0]>0
        aisle=span>=10 and int((cum[i]+spacing*.5)/spacing)!=int((cum[i+1]+spacing*.5)/spacing)
        for r in range(max(left,right)):
            a,b=min(left,r)*PITCH,min(right,r)*PITCH
            c,d=min(left,r+1)*PITCH,min(right,r+1)*PITCH
            ha=base[i]+min(left-1,r)*riser
            hb=base[j]+min(right-1,r)*riser
            pts=[pos(i,a,ha),pos(j,b,hb),pos(j,d,hb),pos(i,c,ha)]
            tile=tint(i,r) if tint else shade[(int(cum[i]/17)+r//26)%3]
            landing=site.id==43 and (24<=r<=25 or 49<=r<=50)
            if landing:
                tile="#bfb2a2"
            deck.quad(*(pts[::-1] if reverse else pts),tile)
            if r:
                fascia=tile if site.id==43 else "#666d70"
                deck.quad(pts[0],pts[1],pos(j,b,hb-(r<right)*riser),pos(i,a,ha-(r<left)*riser),fascia)
            if aisle and not landing and L>.65 and r<min(left,right):
                aa,bb,cc,dd=np.asarray(pts)
                p=(aa+bb)*.5
                q=(cc+dd)*.5
                step=(bb-aa)*min(.44,.55/L)
                # Raised half-tread and landing sit above the seating deck.
                u=p+np.array((0,0,.022))
                v=(p+q)*.5+np.array((0,0,.022))
                t=q+np.array((0,0,.022+riser*.5))
                d2=np.array((0,0,riser*.5))
                structure.quad(u-step,u+step,v+step,v-step,"#b5b1a9")
                structure.quad(v-step,v+step,v+step+d2,v-step+d2,"#8d8a82")
                structure.quad(v-step+d2,v+step+d2,t+step,t-step,"#bcb7ab")
        structure.quad(pos(i,0,fg[i]-1.4),pos(j,0,fg[j]-1.4),pos(j,0,base[j]),pos(i,0,base[i]),"#b7b8b2")
        a=pos(i,depths[i],top[i])
        b=pos(j,depths[j],top[j])
        # Real external silhouette, dark inset fascia and open support bays.
        structure.quad(a,b,pos(j,depths[j],top[j]-.9),pos(i,depths[i],top[i]-.9),"#939a9b")
        # A diagonal soffit needs a full tread of clearance at *both*
        # ends. A line ending at the last tread can cut through its steps.
        depth=max(.58,riser+.20)
        structure.quad(pos(i,0,base[i]-depth),pos(j,0,base[j]-depth),
                       pos(j,depths[j],top[j]-depth),pos(i,depths[i],top[i]-depth),"#61696b")
        steel.beam(pos(i,0,base[i]+1.04),pos(j,0,base[j]+1.04),.064,"#c5ced0")
        steel.beam(pos(i,depths[i],top[i]+.93),pos(j,depths[j],top[j]+.93),.075,"#a3abae")
        steel.beam(pos(i,depths[i],bg[i]-.68),b,.16,"#778084")
        steel.beam(a,pos(j,depths[j],bg[j]-.68),.16,"#778084")
        if has_roof:
            q=[pos(i,-.28,top[i]+3.05),pos(j,-.28,top[j]+3.05),
               pos(j,depths[j]+.38,top[j]+4.15),pos(i,depths[i]+.38,top[i]+4.15)]
            roof.quad(*(q[::-1] if reverse else q),"#d8dddb")
            steel.beam(q[0],q[1],.21,"#a4a8a9",.42,True)
            steel.beam(q[2],q[3],.22,"#949da1",.43,True)
    if capacity < 1:
        return
    for k in range(len(front)):
        steel.beam(pos(k,0,base[k]-.12),pos(k,0,base[k]+1.05),.072,"#a0a9aa")
        steel.beam(pos(k,depths[k],bg[k]-.6),pos(k,depths[k],top[k]+(4.18 if has_roof else .98)),.2,"#828b90")
        steel.beam(pos(k,0,base[k]-.76),pos(k,depths[k],top[k]-.76),.32,"#898f93",.37)
        if has_roof:
            steel.beam(pos(k,0,top[k]+2.94),pos(k,depths[k],top[k]+4.0),.21,"#929b9e",.23)
            steel.beam(pos(k,depths[k]*.56,top[k]+3.52),pos(k,depths[k],top[k]+1.84),.14,"#7f878b")
    stands.append(dict(id=f"atlas-{site.id}-{len(stands)}",rows=maxrows,
        slices=slices,profile=[round(min(maxrows-1,r//2)*riser,4) for r in range(2*maxrows+1)],
        profileStepM=PITCH*.5,seats=capacity,roof=has_roof,procedural=False,
        provenance=metadata.get("source","survey")))


def build(site,layer,stats):
    batches=(Batch("grandstands"),Batch("stand-base"),Batch("stand-steel",metalness=.46,roughness=.54),
             Batch("canopy",metalness=.26,roughness=.65))
    stands=[]
    outlines=0
    for f,poly in stand_support.outlines(site):
        if poly.area<10 or poly.distance(site.track)>340:
            continue
        if site.id==43 and poly.distance(site.track)>120:
            continue
        before=len(stands)
        measured = site.lidar.structure(poly,"stand") if site.id not in (43,74) else None
        if measured:
            f = {**f, "height":measured}
        for sector in split_sectors(site,cuts(site,f,poly)):
            generate(site,f,sector,batches,stands)
        outlines+=int(len(stands)>before)
    stats.update(standFootprints=outlines,sectors=len(stands),modelledSeats=sum(s["seats"] for s in stands))
    return [b.finish(site,layer) for b in batches],stands

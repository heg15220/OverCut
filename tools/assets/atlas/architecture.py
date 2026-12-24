"""SRS §7.2 RF-3D-02/03 RNF-02/03. Extruded planimetry, real courtyards
and roof footprints. Unrecorded facade finishes and bays are art direction.
"""
from atlasgeo import np, cv, math, shp, LineString, polygons
from blender_mesh import Batch,linear
import re
import landmarks
import roofsurvey
import frontage
import paddock
from pit import front


def cladding(site):
    """Reusable UV modules in real metres, each with a separate PBR finish."""
    rng = np.random.default_rng(87322)
    y,x = np.mgrid[:256,:512]
    grain = rng.normal(0,3,(256,512))
    def write(name,rgb):
        light = rgb.astype(float) + grain[:,:,None] + np.sin(x*.082)[:,:,None]*1.3
        assert cv.imwrite(str(site.path/(name+".png")),np.clip(light[:,:,::-1],0,255).astype("u1"))
    sheet = np.ones((256,512,3))*np.array([231,231,227])
    sheet *= (1-0.18*(x%13<3) + .05*(x%13==4) - .38*np.exp(-y/17) - .28*np.exp((y-255)/16))[:,:,None]
    sheet[(x%128<3)|(y>247)]=[119,126,126]
    sheet[(y%64<3)&(x%26<3)] = [81,83,86]
    write("ribbed",sheet)
    # Curtain walls, commercial fenestration and workshop glazing are
    # generated together in frontage.py. Single doors are still referenced
    # independently by the period and venue-specific pit buildings.
    # Low-rise street elevations. Leave solid wall between recessed lights
    # rather than treating every two-storey home as a glass paddock suite.
    wall = np.ones_like(sheet)*[226,221,210]
    wall[(y%12)<1]*=.86
    wall[(y<14)|(y>244)]*=.77
    for mid in (131,381):
        span=np.abs(x-mid)
        wall[(span<57)&(y>40)&(y<193)]=[118,119,114]
        wall[(span<54)&(y>43)&(y<193)]=[239,236,224]
        wall[(span<48)&(y>50)&(y<183)]=[66,84,92]
        wall[(span<44)&(y>60)&(y<125)]=[87,111,125]
        wall[(span<44)&(y>125)&(y<179)]=[58,75,85]
        wall[(span<49)&(y>112)&(y<118)]=[198,196,189]
        wall[(span<62)&(y>188)&(y<196)]=[244,242,230]
        wall[(span<60)&(y>=196)&(y<202)]=[142,139,132]
    write("siding",wall)
    shutter = np.ones_like(sheet)*[202,203,202]
    surround = (x>14)&(x<498)&(y>27)
    shutter[surround]=[40,44,47]
    inside = (x>24)&(x<489)&(y>32)
    rolled = (0.75 + .11*np.sin(y*(math.pi/4))-.12*(y%8==0)-0.25*np.exp(-np.abs(x-24)/19)
        -0.25*np.exp(-np.abs(x-489)/20)-0.5*np.exp(-np.abs(y-27)/24))[:,:,None]*np.array([162,170,174])
    shutter[inside] = rolled[inside]
    shutter[(y>96)&(y<127)&(x%76>12)&(x>33)&(x<471)]=[37,47,51]
    shutter[(y>99)&(y<117)&(x%76>16)&(x>36)&(x<468)]=[79,107,117]
    shutter[y<19]=[70,76,80]
    shutter[y>249]=[36,39,42]
    write("garage",shutter)


def pigment(value,default):
    if not value:
        return default
    if re.fullmatch(r"#[a-fA-F0-9]{6}",str(value)):
        return value
    return {"white":"#d6d6d1","red":"#a55040","brown":"#88624f","black":"#3e4246",
            "green":"#58725d","blue":"#446381","grey":"#9fa4a4","gray":"#9fa4a4",
            "yellow":"#d1ab6f","beige":"#c3b598"}.get(str(value).lower(),default)


def build(site,layer,stats):
    cladding(site)
    elevations = frontage.Frontages(site,stats)
    batches = {
        "masonry":Batch("masonry"),
        "ribs":Batch("facades",image="ribbed.png",repeat=True,roughness=.74,metalness=.15),
        "glass":Batch("windows",image="glazed.png",repeat=True,roughness=.35,metalness=.25),
        "siding":Batch("clapboard",image="siding.png",repeat=True,roughness=.83),
        "garage":Batch("pit-bays",image="bays.png",repeat=True,roughness=.63,metalness=.18),
        "trim":Batch("frames",roughness=.6,metalness=.38),
        "roofs":Batch("roofing",roughness=.86),
        "aerial":Batch("roofs",image="ortho.png",roughness=.89)
    }
    masonry, trim, roofs = (batches[k] for k in ("masonry","trim","roofs"))
    pit_lines = paddock.lanes(site)
    rail_tint = "#bbc3c5"
    stands = [p for f,p in site.parts(("grandstand",))]
    stand_index = shp.STRtree(stands)
    custom = landmarks.footprints(site)
    stats.update(buildings=0,canopies=0,unknownHeight=0,knownRoof=0,garages=0,
                 rejectedFootprints=0,courtyards=0)
    stats["fittedGables"]=0
    photo = site.ortho["size"]/site.ortho["width"] < 2.2
    for f,foot in site.parts(("building","canopy")):
        # Street-event service roads can replace small permanent map
        # footprints. Keep surveyed structures and overhead spans.
        if (site.surveyed is not None and site.pit and f.get("source") != "fieldwork"
                and foot.area < 900 and (f.get("min_height") or 0) < 3
                and site.pit.drive.intersects(foot)):
            stats["rejectedFootprints"] += 1
            continue
        if (site.id==116 and f.get("period_model")) or f.get("sa_model"):
            continue
        if paddock.loudon_duplicate(site,f,foot):
            stats["excludedLoudonProxy"]=True
            stats["rejectedFootprints"]+=1
            continue
        if foot.area < 3 or site.reserved.intersects(foot) or any(
                foot.intersection(stands[i]).area > foot.area*.34 for i in stand_index.query(foot)) or any(
                p.intersects(foot) and foot.intersection(p).area > min(foot.area,p.area)*.30 for p in custom):
            stats["rejectedFootprints"]+=1
            continue
        dist = site.track.distance(foot)
        if dist>490 or (dist>250 and foot.area<28):
            continue
        if site.id==116 and not f.get("historic"):
            continue
        # Archived plans have already been filtered against period imagery.
        canopy = f["kind"]=="canopy"
        p = foot.simplify(.11 if dist<160 else .48,preserve_topology=True)
        if p.geom_type!="Polygon" or p.is_empty:
            continue
        p = shp.orient_polygons(p)
        vertices = np.asarray(p.exterior.coords)[:,:2]
        heights = site.height(vertices)
        base = float(np.quantile(heights,.43))
        low = float(np.min(heights))-.60
        sub = (str(f.get("sub",""))+" "+str(f.get("name",""))).lower()
        size = np.linalg.norm(np.diff(np.asarray(p.minimum_rotated_rectangle.exterior.coords),axis=0),axis=1)
        w,d = float(size.max()),float(size.min())
        pit = not canopy and paddock.is_garage(site,p,pit_lines,sub,dist,w,d)
        observed = site.lidar.structure(p,"canopy" if canopy else "building")
        inferred = None
        if observed and not canopy and not f.get("roof") and not f.get("roof_height") and not p.interiors:
            inferred = roofsurvey.fit(site,p)
        if inferred is not None:
            stats["fittedGables"]+=1
        height = inferred[0] if inferred is not None else (observed or f.get("height"))
        levels = f.get("levels")
        if not observed and height in (None,5,0) and not levels:
            stats["unknownHeight"]+=1
        if not height or (not observed and height==5 and not levels):
            height = float(levels)*3.3 if levels else (8.5 if pit else
                     4.1 if canopy else 3.5 if p.area<65 else 5.2 if p.area<450 else 7.3)
        height = min(390,max(1.35,float(height)))
        if canopy and height<2.8:
            height = 3.2
        offset = min(max(f.get("min_height") or 0,0),height-.5)
        top = max(base+height,float(np.percentile(heights,90))+.55)
        bottom = base+offset if offset else low
        floors = max(1,min(85,round(levels or height/(4.1 if pit else 3.35))))
        style, shade, seed = elevations.treatment(p, sub, floors, pit)
        facade = pigment(f.get("colour"),shade)
        roof = pigment(f.get("roof_colour"),"#b2b7b7" if canopy or p.area>220 else "#a29b8d")
        roofkind = "gabled" if inferred else f.get("roof")
        lowrise = (not canopy and not pit and (inferred or any(k in sub for k in ("residential","house","detached"))
                   or (p.area<235 and floors<=3 and height>3.5 and dist>70 and site.site["kind"]!="street")))
        if lowrise and not f.get("colour"):
            facade=("#e6d8bc","#c6ccd2","#bda696","#eae6d9","#b6c1bd","#ddc59f")[seed%6]
        if f.get("roof"):
            stats["knownRoof"] += 1
        stats["canopies" if canopy else "buildings"]+=1
        stats["courtyards"]+=len(p.interiors)
        if pit:
            stats["garages"]+=1
        # Project the measured roof finish where the roof actually occupies
        # multiple pixels. Tagged roofs override unclassified imagery.
        if roofkind in ("gabled","hipped","skillion","pyramidal") and len(p.interiors)==0:
            rerender=photo and d>6 and not f.get("roof_colour")
            pitched(p,top,roofkind,inferred[1] if inferred else f.get("roof_height"),roof,roofs,
                    (batches["aerial"],site.uv) if rerender else None)
        elif photo and d>6 and not f.get("roof_colour"):
            batches["aerial"].roof(p,top,"#ffffff",site.uv)
        else:
            roofs.roof(p,top,roof)
        for ring in [p.exterior,*p.interiors]:
            pts = np.asarray(ring.coords)[:,:2]
            for a,b in zip(pts[:-1],pts[1:]):
                length = math.hypot(*(b-a))
                if length<.03:
                    continue
                if canopy:
                    masonry.face(a,b,top-.24,top,rail_tint)
                    for j in range(max(1,math.ceil(length/8))):
                        point = a+(b-a)*j/math.ceil(length/8)
                        trim.beam((*point,float(site.height(point))-.3),(*point,top-.15),.17,"#929ba0")
                    continue
                # UV modules are scaled in metres along the original facade.
                def panel(key,lo,hi,count,rows=1,tint=facade):
                    batches[key].face(a,b,lo,hi,tint,[(0,rows),(0,0),(count,0),(count,rows)])
                s = max(base,bottom)
                relief = (getattr(site,"dress",None) and not pit and not canopy and not offset and
                          ring.is_ccw and site.dress.relief.wants(a,b,top-s))
                if bottom<s and not relief:
                    masonry.face(a,b,bottom,s,"#797a78")
                if (pit and ring.is_ccw and not offset and
                        front.build(site,batches,stats,a,b,s,top,floors,facade,seed,p)):
                    continue
                if relief:
                    site.dress.relief.build(a,b,s,top,floors,seed,sub,f.get("colour") and facade,bottom)
                    continue
                if pit and length>4.5:
                    shoulder = min(top,s+4.05)
                    bays = max(1,round(length/6.4))
                    panel("garage",s,shoulder,bays/4)
                    if top-shoulder>.5:
                        frontage.glazing(batches["glass"],a,b,shoulder,top,max(1,floors-1),0,facade,seed)
                    if dist<110:
                        trim.beam((*a,shoulder),(*b,shoulder),.75,"#c0c6c6",.21,True)
                        for j in range(bays):
                            pt = a+(b-a)*j/bays
                            masonry.beam((*pt,s),(*pt,shoulder),.32,"#acaeaf")
                elif lowrise and top>s and length>2.65:
                    panel("siding",s,top,max(1,round(length/6.8)),floors)
                elif top>s and length>1.3:
                    glass = floors>=2 or "office" in sub or "residential" in sub
                    if glass:
                        frontage.glazing(batches["glass"],a,b,s,top,floors,style,facade,seed)
                    else:
                        panel("ribs",s,top,max(1,round(length/9)))
                else:
                    masonry.face(a,b,s,top,facade)
                if dist<110 and length>3.5 and p.area>40:
                    trim.beam((*a,top+.035),(*b,top+.035),.21,rail_tint,.15)
                if offset>1.7 and length>3:
                    trim.beam((*a,low),(*a,bottom),.28,"#878c8e")
    return [batch.finish(site,layer) for batch in batches.values()]


def pitched(polygon,top,kind,rise,tint,roof,aerial=None):
    """Ridged roofs follow the main axis. Clip each half to the true footprint."""
    rect = np.asarray(polygon.minimum_rotated_rectangle.exterior.coords)
    edges = np.diff(rect,axis=0)
    widths = np.linalg.norm(edges,axis=1)
    axis = edges[widths.argmax()]/max(widths.max(),.01)
    normal = np.array([-axis[1],axis[0]])
    center = rect[:4].mean(0)
    length = max(widths.max(),3)
    half = max(widths.min()/2,.01)
    slope = min(float(rise or half*.33),7)
    ridge = LineString([center-axis*length,center+axis*length])
    from shapely.ops import split
    def height(xz):
        q = (xz-center)@normal/half
        h = (1+q)*.5 if kind=="skillion" else 1-np.abs(q)
        if kind in ("hipped","pyramidal"):
            h = np.minimum(h,(length/2-np.abs((xz-center)@axis))/half)
        return top+slope*np.clip(h,0,1)
    for part in polygons(split(polygon,ridge)):
        if aerial:
            aerial[0].roof(part,height,"#ffffff",aerial[1])
        else:
            roof.roof(part,height,tint)
        xy = np.asarray(part.exterior.coords)
        hs = height(xy)
        for i in range(len(xy)-1):
            if hs[i]+hs[i+1] <= 2*top+.01:
                continue
            if abs((xy[i]-center)@normal)+abs((xy[i+1]-center)@normal)<.01:
                continue
            a,b=(*xy[i],top),(*xy[i],hs[i])
            c,d=(*xy[i+1],hs[i+1]),(*xy[i+1],top)
            if hs[i]-top<.001:
                roof.add((a,c,d),(0,1,2),tint)
            elif hs[i+1]-top<.001:
                roof.add((a,b,c),(0,1,2),tint)
            else:
                roof.quad(a,b,c,d,tint)

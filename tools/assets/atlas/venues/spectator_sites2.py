"""SRS §7.2 RF-3D-02/03/04 RNF-02/03/05/07. Spectators on open ground.

Use measured terrain and published viewing areas, without producing a built
stand, changing the hill or cutting trees. See SPECTATOR_SITES.md.
"""
from atlasgeo import np, shp, Polygon, footprint

# Each entry lists an observed neighbourhood, the part of the track in
# view (metres), a rendering budget in small groups and a conservative
# polygon in Atlas east/south metres. These are not spectator capacities.
LAWNS = {
    54: (
        ("Paddock bank", (765,950), 29, ((117,9),(130,-3),(153,-17),(167,-21),
          (164,18),(153,46),(139,55),(123,49),(116,37))),
    ),
    55: (
        ("Signal Corps",(6600,6780),15, ((-92,-797),(-73,-812),(-47,-822),(-24,-825),
          (-20,-806),(-57,-790),(-88,-791))),
        ("Cragway Turn",(8380,8530),23, ((177,684),(210,662),(223,675),(221,698),
          (207,717),(191,717),(180,704))),
        ("Finish",(11990,12155),14, ((-1783,1849),(-1769,1841),(-1770,1860),(-1779,1925),
          (-1798,1926),(-1790,1877))),
    ),
    64: (
        ("Sam Posey Straight west",(2230,2440),35, ((135,-183),(162,-225),(246,-216),
          (270,-196),(269,-148),(219,-152))),
        ("Sam Posey Straight east",(0,210),44, ((269,-148),(270,-196),(382,-176),
          (416,-152),(406,-93),(367,-94),(345,-112))),
        ("Infield",(665,871),38, ((86,65),(113,56),(137,68),(123,96),(114,123),
          (108,170),(99,195),(84,214),(74,203),(89,162),(97,120))),
    ),
    107: (
        ("Moss Corner",(1900,2090),95, ((303,901),(342,907),(363,919),(389,900),(412,889),
          (413,934),(392,963),(359,954),(331,944),(313,929))),
    ),
    141: (
        ("Turns 2–3",(260,530),72, ((-6,-384),(23,-439),(85,-464),(140,-455),(205,-420),
          (203,-374),(170,-403),(116,-419),(79,-418),(32,-397),(2,-366))),
        ("Turn 14",(2950,3080),42, ((-581,251),(-579,194),(-566,173),(-568,225),(-561,251),
          (-547,291),(-525,323),(-518,353),(-558,318))),
        ("Turns 15–16",(3080,3290),72, ((-563,117),(-554,54),(-511,23),(-452,11),(-427,23),
          (-436,42),(-483,75),(-554,150))),
    ),
}

ORIGINS = {54:(10.92,63.405),55:(-71.2792694,44.288075),64:(-73.3835972,41.9276889),
           107:(-78.67778,44.05),141:(-86.61889,33.5325)}

EVIDENCE = {
    54: ("Kartverket NDH 2022, DOM/DTM",
         "https://www.dinfritid.no/reise/2020/12/fart-og-stemning-p%C3%A5-vm-campen",
         "https://bilsport.no/hell-rx-mer-en-rallycross/"),
    55: ("USDA NAIP, USGS 3DEP",
         "https://mt-washington.com/hillclimb/spectator-information/",
         "https://mt-washington.com/hillclimb/tickets/"),
    64: ("USDA NAIP, USGS 3DEP",
         "https://limerock.com/wp-content/uploads/2022/07/IMSA-Guided-Map-2022-v1.1.pdf#page=1",
         "https://limerock.com/faqs/what-should-i-bring-to-the-track/"),
    107: ("Ontario imagery, NRCan CanElevation",
          "https://www.imsa.com/news/2023/06/30/tourist-guide-canadian-tire-motorsport-park/",
          "https://canadiantiremotorsportpark.com/blogs/faq/do-you-have-grandstands-do-you-have-reserved-seating",
          "https://deepthrottle.com/Essays/13_mos_day3.shtml"),
    141: ("USDA NAIP, USGS 3DEP",
          "https://barberracingevents.com/indycar-fan-info/",
          "https://barberracingevents.com/wp-content/uploads/2019/01/2019-Indy-Map1.pdf#page=1"),
}


def _free(site, outline, trees):
    """Leave a margin around roads, walls, buildings and projected canopy."""
    patch = Polygon(outline)
    if not patch.is_valid or patch.intersects(site.reserved):
        raise ValueError(f"{site.id} — check spectator registration")
    patch = patch.buffer(-.85).difference(site.track.buffer(max(12.,site.width/2+7)))
    avoid = []
    margins = {"parking":1.8,"building":2.5,"pit":7.,"service":4.4,"path":2.1,
               "road":6.,"barrier":2.1,"water":4.,"canopy":2.,"sand":2.,"wood":1.}
    for feature in site.context["features"]:
        k,pts = feature["kind"],feature["points"]
        if k not in margins or len(pts)<2:
            continue
        if k in ("road","service","barrier","path","pit") or len(pts)<3:
            geo = shp.LineString(pts)
        else:
            geo = footprint(feature)
        if geo.distance(patch)<margins[k]:
            avoid.append(geo.buffer(margins[k]))
    x0,z0,x1,z1 = patch.bounds
    for x,z,_,_,diam,*_ in trees:
        radius = .5*diam+.8
        if x0-radius < x < x1+radius and z0-radius < z < z1+radius:
            avoid.append(shp.Point(x,z).buffer(radius,quad_segs=8))
    return patch.difference(shp.union_all(avoid))


def _angles(site, anchors, stations, rng):
    frames = site.frames
    select = frames[(frames[:,9]>=stations[0])&(frames[:,9]<=stations[1])]
    if not len(select):
        raise ValueError(f"{site.id} — viewing sector outside racing line")
    direction = select[None,:,:2]-anchors[:,None,:]
    nearest = np.argmin(np.sum(direction*direction,axis=2),axis=1)
    jitter = rng.integers(-2,3,len(anchors))
    target = select[np.clip(nearest+jitter,0,len(select)-1),:3]
    view = target[:,:2]-anchors
    view /= np.linalg.norm(view,axis=1)[:,None]
    return view,target


def _floor_profile(values):
    # The game averages both slice ends at each spectator's centre. Fit the
    # edge heights so each average is the exact TIN sample at that centre.
    ends = [0.]
    for y in values:
        ends.append(2*y-ends[-1])
    signs = np.where(np.arange(len(ends))%2,-1.,1.)
    nominal = (np.r_[values[:1],values]+np.r_[values,values[-1:]])*.5
    return np.array(ends)+signs*np.mean(signs*(nominal-ends))

def _groups(site, zone, stands, trees, rng):
    from stands import grid_point, PITCH, CHAIR
    name,stations,budget,outline = zone
    patch = _free(site, outline, trees)
    if patch.is_empty:
        raise ValueError(f"{site.id} — protected features occupy {name}")
    x0,z0,x1,z1 = patch.bounds
    anchors = rng.uniform([x0,z0],[x1,z1],size=(max(450,budget*42),2))
    shp.prepare(patch)
    anchors = anchors[shp.contains_xy(patch,anchors[:,0],anchors[:,1])]
    view,target = _angles(site,anchors,stations,rng)
    base = site.height(anchors)
    # A head-height line to a car must remain above the terrain. A spectator
    # directly behind a crest or on the reverse slope is left out.
    t = np.linspace(.05,.95,17)[None,:]
    along = anchors[:,None,:]*(1-t[:,:,None])+target[:,None,:2]*t[:,:,None]
    eye = (base[:,None]+1.53)*(1-t)+(target[:,None,2]+.57)*t
    ok = np.all(eye>site.height(along)+.13,axis=1)
    ok &= base>target[:,2]-.65
    anchors,view = anchors[ok],view[ok]
    # Draw a small family or group of friends. Uneven spacing and slight
    # offsets along the line of sight avoid precise horizontal lines.
    tangents = view[:,::-1]*[1,-1]
    spread = rng.uniform(1.28,1.68,len(anchors))*CHAIR
    sizes = rng.integers(2,7,len(anchors))
    points = np.arange(7)[None,:]-sizes[:,None]*.5
    feet = anchors[:,None,:]+tangents[:,None,:]*(points*spread[:,None])[:,:,None]
    feet += view[:,None,:]*rng.uniform(-.135,.135,size=(*points.shape,1))
    centres = (feet[:,1:]+feet[:,:-1])*.5
    inside = shp.contains_xy(patch,feet[:,:,0],feet[:,:,1])
    inside[:,:-1] &= shp.contains_xy(patch,centres[:,:,0],centres[:,:,1])
    offsets = np.array(((0,0),(.32,0),(-.32,0),(0,.32),(0,-.32)))
    floor = site.height(centres[:,:,None,:]+offsets)
    # Reject any group on a steep face. The local cross-slope under an
    # upright spectator matters more than the overall angle of the hill.
    slope = np.linalg.norm(floor[:,:,1::2]-floor[:,:,2::2],axis=2)/.64
    elevation = floor[:,:,0]
    accepted,space = [],[]
    first = len(stands)
    for k,n in enumerate(sizes):
        if not inside[k,:n+1].all() or slope[k,:n].max()>.42:
            continue
        if accepted:
            offsets = anchors[k]-np.array(accepted)
            if np.any((offsets*offsets).sum(axis=1)<(np.asarray(space)+.5*spread[k]*n+1.05)**2):
                continue
        accepted.append(anchors[k])
        space.append(.5*spread[k]*n)
        ends = feet[k,:n+1]
        height = _floor_profile(elevation[k,:n])
        delta = view[k]*PITCH*.5
        slices = [dict(f=grid_point(q+delta,h),b=grid_point(q-delta,h)) for q,h in zip(ends,height)]
        stands.append(dict(id=f"atlas-{site.id}-lawn-{len(stands)}",rows=1,slices=slices,
           profile=[0,0,0],profileStepM=PITCH*.5,seats=int(n),roof=False,procedural=False,
           surface="lawn",provenance=f"{name} · {EVIDENCE[site.id][0]}"))
        if len(accepted)>=budget:
            break
    if not accepted:
        raise ValueError(f"{site.id} — no clear ground at {name}")
    return dict(name=name,groups=len(accepted),positions=sum(s["seats"] for s in stands[first:]),
                candidateM2=round(patch.area),polygon=outline,trackM=stations)


def build(site, stats, stands, trees):
    """Populate GLB crowd metadata only. Permanent architecture stays intact."""
    if site.id not in LAWNS:
        return
    if not np.allclose((site.lon,site.lat),ORIGINS[site.id],atol=1.e-7,rtol=0):
        raise ValueError(f"{site.id} — re-register the spectator survey after the origin shift")
    rng = np.random.default_rng(site.id+17371)
    zones = [_groups(site,zone,stands,trees,rng) for zone in LAWNS[site.id]]
    stats["spectatorLawns"] = dict(areas=zones,sources=EVIDENCE[site.id],
        positions=sum(z["positions"] for z in zones),groups=sum(z["groups"] for z in zones),
        limitations="Approximate event viewing areas. Small standing groups on measured terrain. "
                    "No structural seating, published capacity or attendee count implied.")

"""SRS §7.2 RF-3D-02/03/04 RNF-02/03/05. Offline land-use classification.

Keep surveyed trees, inferred crowns and infill within a mapped stand of
trees distinct. No orbit of random grandstands or city blocks around a lap.
"""
from atlasgeo import CACHE, HERE, STAGE, Venue, np, cv, sys, save, load, selection, math, LineString
from collections import Counter
import hashlib
from orthos.canopy import load_canopy
from venues import adelaide
import distance
import paddock

BLOCKS = {"water","paved","parking","sand","canopy","grandstand","building"}
PATHS = {"road":6,"rail":3,"service":4,"pit":6,"path":1.8}
# Only used to resolve mapped areas that occupy less than one Sentinel pixel.
GROUND = {"grass":(79,125,110), "wood":(54,85,58), "sand":(157,186,202),
          "paved":(135,135,133), "parking":(127,125,122), "water":(89,86,52)}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def sources(site):
    visual=site.lidar.present and site.lidar.filtered
    vectors=HERE/"periods/oran.py" if site.id==116 else CACHE/"atlas-context"/f"{site.id}.json"
    canopy=CACHE/"atlas-canopy"/f"{site.id}.json"
    city=CACHE/"atlas-city"/f"{site.id}.json"
    return dict(photo=digest(site.photo),vectors=digest(vectors),
                city=digest(city) if city.exists() else None,
                landscape=digest(distance.ROOT/f"{site.id}.json"),
                water=digest(CACHE/f"atlas-hydro/{site.id}.json"),
                district=digest(CACHE/f"atlas-skyline/{site.id}.json"),
                canopy=digest(canopy) if canopy.exists() else None,
                objectHeight=digest(CACHE/"atlas-elevation/local/24.objects") if visual else None,
                layout=digest(STAGE/"data"/"atlas"/f"{site.id}.json"), frames=digest(site.path/"frames.json"),
                elevation=digest(site.path/"detail.f32"),
                lidar=digest(site.lidar.path.with_suffix(".json")) if site.lidar.present else None)


def draw(mask, features, px, value):
    for f in features:
        if len(f["points"]) < 3:
            continue
        cv.fillPoly(mask,[px(f["points"])]+[px(h) for h in f.get("holes",[]) if len(h)>=3],value)


def _coronado_parking(site,image):
    if site.id != 4 or site.ortho.get("source")!="USDA NAIP 2024":
        return image
    # North-up orthophoto, 6 May 2024. The open parking bay extends over
    # the break in grade in 2010 NOAA and the current 3DEP height field.
    # Row ends and the jog at 1345 m are measurements in course metres.
    dist=np.array([1293,1306,1330,1345,1365,1386,1412,1433,1464,1490,1510,1523])
    off=np.array([-13.6,-14.,-15.5,-16.,-15.7,-14.8,-15.,-15.2,-15.,-14.1,-13.,-12.6])
    # Offsets refer to this independently reviewed route and date only.
    if site.site.get("revision")!="c28e690ceac5e36e":
        return image
    station=np.arange(dist[0]-1.,dist[-1]+1.5,.5)
    frame=np.column_stack([np.interp(station,site.frames[:,9],site.frames[:,k]) for k in (0,1,3,4)])
    pos=frame[:,:2]+frame[:,2:]*np.interp(station,dist,off)[:,None]
    scale=len(image)/site.size
    uv=site.uv(pos)*len(image)-.5
    pad=int(np.ceil(15*scale))
    x0,z0=np.floor(uv.min(axis=0)).astype(int)-pad
    x1,z1=np.ceil(uv.max(axis=0)).astype(int)+pad
    tile=image[z0:z1,x0:x1]
    mask=np.zeros(tile.shape[:2],dtype="u1")
    cv.polylines(mask,[np.rint(uv-[x0,z0]).astype("i4")],False,255,max(3,round(7.5*scale)),cv.LINE_AA)
    weight=(mask<18).astype("f4")
    # Bilateral support from both sides of the row. Preserve measured
    # illumination gradients while dropping the overhead vehicle outlines.
    blur=lambda a,s:cv.GaussianBlur(a,(0,0),s*scale)
    base=blur(tile.astype("f4")*weight[:,:,None],3.2)/np.maximum(.001,blur(weight,3.2))[:,:,None]
    # Fine pavement variation from the neighbouring clear aisle only.
    v,u=np.indices(tile.shape[:2],dtype="f4")
    normal=frame[:,2:].mean(axis=0).astype("f4")
    def shift(a,sign):
        return cv.remap(a,u+sign*normal[0]*9*scale,v+sign*normal[1]*9*scale,
                        cv.INTER_LINEAR,borderMode=cv.BORDER_REFLECT_101)
    fine=tile.astype("f4")-blur(tile.astype("f4"),1.1)
    detail=np.clip(shift(fine,1),-13,13)*.26+np.clip(shift(fine,-1),-13,13)*.21
    alpha=blur(mask.astype("f4")/255,.63)[:,:,None]
    tile[:]=np.clip(tile*(1-alpha)+(base+detail)*alpha,0,255).astype("u1")
    return image


def ground_layer(site, image):
    """Preserve real albedo and resolve small footprints from the vectors."""
    features = site.context["features"]
    side = len(image)
    scale = side / site.size
    px = lambda p: np.rint(site.uv(p)*side - 0.5).astype("i4")
    coarse = site.ortho["size"]/site.ortho["width"] > 3
    if coarse:
        cover = image.copy()
        for kind,bgr in GROUND.items():
            draw(cover,(f for f in features if f["kind"]==kind),px,bgr)
        for f in features:
            kind = f["kind"]
            if kind not in PATHS:
                continue
            w = f.get("width") or PATHS[kind]
            cv.polylines(cover,[px(f["points"])],False,(121,122,121),max(1,round(w*scale)),cv.LINE_AA)
        image = cv.addWeighted(image,0.44,cover,0.56,0)
    # Modern subdivisions, the temporary stadium floor and abandoned tracks
    # should never show houses or a roof across the racing surface.
    if site.id in (43,74):
        area = np.zeros((side,side),"u1")
        route = px(site.frames[:,:2])
        cv.fillPoly(area,[route],255)
        cv.polylines(area,[route],True,255, max(3,round(scale*site.width*3.1)))
        kernel = max(3,round(10*scale)) | 1
        alpha = cv.GaussianBlur(area,(kernel,kernel),0).astype("f4")[:,:,None]/255
        base = (73,114,156) if site.id==74 else (82,82,84)
        fine = image.astype("f4") - cv.GaussianBlur(image,(9,9),0)
        image = np.clip(image*(1-alpha) + (np.array(base,dtype="f4") + fine*0.16)*alpha,0,255).astype("u1")
    image = _coronado_parking(site,image)
    if site.measured:
        import groundwork
        image = groundwork.picture(site,image)
    return image


def crowns(site, image):
    """Metric raster analysis, with a vector exclusion zone around hard objects."""
    side = min(len(image),2304)
    if side != len(image):
        image = cv.resize(image,(side,side),interpolation=cv.INTER_AREA)
    scale = side/site.size
    px = lambda p: np.rint(site.uv(p)*side-0.5).astype("i4")
    items = adelaide.annotate(site, site.context["features"])
    if site.id==40:
        from venues import sandown
        items = sandown.annotate(site, items)
    blocks = np.zeros((side,side),"u1")
    draw(blocks,(f for f in items if f["kind"] in BLOCKS),px,255)
    for f in items:
        if f["kind"] in PATHS:
            w = (f.get("width") or PATHS[f["kind"]])+2
            cv.polylines(blocks,[px(f["points"])],False,255,max(1,round(w*scale)))
    if site.id in (43,74):
        cv.fillPoly(blocks,[px(site.frames[:,:2])],255)
    wood = np.zeros_like(blocks)
    draw(wood,(f for f in items if f["kind"]=="wood"),px,255)
    lane = np.full_like(blocks,255)
    cv.polylines(lane,[px(site.frames[:,:2])],False,0,1)
    dist = cv.distanceTransform(lane,cv.DIST_L2,5)/scale
    available = cv.distanceTransform(255-blocks,cv.DIST_L2,5)/scale
    rng = np.random.default_rng(site.id)
    palms = load(HERE/"trackside/palms.json")["venues"].get(str(site.id),{}).get("share",0)
    trees = []
    occupied = np.zeros_like(blocks)
    prediction = load_canopy(site,side)
    returns = site.lidar
    laser = returns.present and not returns.historic and (not returns.info.get("groundOnly") or returns.filtered)
    if laser:
        vertical = returns.grid(returns.height,side)
        categories = returns.grid(returns.cls,side,empty=0)
        radius = max(3,round(3.2*scale))|1
        kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE,(radius,radius))
        tips = cv.dilate(vertical,kernel)
        vegetation_class = cv.dilate((categories==2).astype("u1"),kernel)
    # The far pass uses eight triangles per canopy. Preserve a longer
    # woodland edge on kilometres-long circuits and mountain roads.
    max_count = min(8400,max(340,round(site.track.length*1.08)))
    # Accept individual tree points first. Rows are sampled along the real
    # polyline, and individuals only claim their immediate canopy footprint.
    def place(x,z,category,tag=None):
        u,v = px([x,z])
        if min(u,v)<1 or max(u,v)>=side-1 or occupied[v,u]:
            return
        if available[v,u] < (0.25 if category=="point" else 1.65):
            return
        if dist[v,u] > 420 or dist[v,u] < site.width/2+5.4+0.75/scale:
            return
        latitude = abs(site.lat)
        tree_type = "broad"
        desc = (tag or {}).get("sub") or ""
        if "palm" in desc or (latitude < 29 and site.site["landscape"]=="coast" and category=="row"):
            tree_type = "palm"
        # Hashed by position: the shared random sequence must not shift.
        elif not wood[v,u] and category!="grove" and "needle" not in desc and math.sin(x*12.9898+z*78.233)*43758.5453%1 < palms:
            tree_type = "palm"
        elif "needle" in desc or (wood[v,u] and latitude > 43 and rng.uniform()<0.45):
            tree_type = "conifer"
        high = wood[v,u] or category=="grove"
        # Sizes are visual estimates unless an individual height was supplied.
        measured = laser and tips[v,u]>=2.45 and tips[v,u]<48 and categories[v,u]!=3
        estimate = prediction is not None and prediction[v,u]>=3 and not measured and not (tag or {}).get("height")
        if measured:
            h=float(tips[v,u])
        elif estimate:
            h=float(prediction[v,u])
        else:
            h=(tag or {}).get("height") or (rng.uniform(9.0,17.5) if high else rng.uniform(5.2,12.5))
        h = min(max(h,2.4),42)
        diameter = (tag or {}).get("canopyDiameterM") or (0.5 if tree_type=="conifer" else 0.73)*h
        d = min(1.7*available[v,u]+3, diameter, dist[v,u]-site.width/2)
        d = max(d,2.2)
        cv.circle(occupied,(int(u),int(v)),max(1,int(scale*d*0.72)),255,-1)
        # Keep the original management and LOD path for the instanced trees.
        rgb = image[v,u,::-1].astype(float)
        base = np.array([59,91,53]) if high else np.array([75,104,53])
        tint = np.rint(np.clip(0.38*rgb + 0.62*base,28,157)).astype(int)
        color = "#%02x%02x%02x"%tuple(tint)
        if (tag or {}).get("inspection") and not measured:
            category = "inspection"
        elif (tag or {}).get("vicmap") and not measured:
            category = "vicmap"
        trees.append([round(float(x),2),round(float(z),2),round(float(site.height([x,z])),2),
                      round(float(h),2),round(float(d),2),tree_type,color,category,bool(measured),bool(estimate)])
    points = [f for f in items if f["kind"]=="tree" and f["points"]]
    points.sort(key=lambda f: dist[tuple(np.clip(px(f["points"][0]),0,side-1)[::-1])])
    for f in points:
        if len(trees)>=max_count:
            break
        place(*f["points"][0],"point",f)
    for f in items:
        if f["kind"]=="tree_row" and len(f["points"])>1:
            line = LineString(f["points"])
            for p in np.linspace(0,line.length,max(2,round(line.length/7)+1)):
                center = line.interpolate(p)
                if len(trees)<max_count:
                    place(center.x,center.y,"row",f)
    # Excess green, texture variance and a shadow component separate leafy
    # crowns from mown infield grass. Do not locate individual trees on 10 m data.
    coarse = site.ortho["size"]/site.ortho["width"]>2.9
    gray = cv.cvtColor(image,cv.COLOR_BGR2GRAY).astype("f4")
    b,g,r = [ch.astype("f4") for ch in cv.split(image)]
    k = (max(3,round(7*scale))|1,)*2
    mean = cv.blur(gray,k)
    contrast = np.sqrt(np.maximum(0,cv.blur(gray**2,k)-mean**2))
    vegetation = (g-r>2)&(g-b>5)&(mean<124)&(contrast>9)&(mean>23)
    if coarse:
        vegetation[:] = False
    corridor = (dist<385)&(dist>site.width/2+7.5)&(available>1.8)
    valid = (vegetation | (wood>0)) & corridor
    if prediction is not None:
        # A predicted canopy is neither an individual surveyed tree nor a
        # measurement of the ground. Keep hard-surface exclusions in force.
        valid = np.where(prediction>=0,(prediction>=3)&corridor,valid)
    if laser:
        # A roof should not sprout a tree because of a green painted surface.
        # Where the cloud has ground returns, only plausibly elevated pixels
        # can become inferred tree centres. Surveyed OSM points stay separate.
        detected=(tips>2.45)&(tips<48)&(categories!=3)
        valid &= (tips<0)|detected
        valid |= detected & (vegetation_class>0) & (available>1.8) & (dist<385) & (dist>site.width/2+7)
    # A local maximum within the canopy, including tree clusters. A small,
    # seeded tie break keeps flat patches of mapped woodland from becoming rows.
    score = (contrast*0.9+(g-r)*0.45+(g-b)*0.35+(gray-mean)*0.26+
             (wood>0)*22+rng.uniform(0,26,gray.shape).astype("f4"))
    if laser:
        score+=np.clip(vertical,0,45)*7.5
    if prediction is not None:
        height = np.clip(prediction,0,42)
        score += np.where(tips<0,height,0)*5 if laser else height*5
    score[~valid] = -1.e3
    k = max(3,round(scale*8.6))|1
    peaks = cv.dilate(score,cv.getStructuringElement(cv.MORPH_ELLIPSE,(k,k)))
    vs,us = np.where(valid & (score==peaks))
    order = np.argsort(dist[vs,us]*0.55 - score[vs,us])
    for idx in order:
        if len(trees)>=max_count:
            break
        u,v = us[idx],vs[idx]
        x,z = site.origin+(np.array([u,v])+0.5)/scale
        place(x,z,"crown" if vegetation[v,u] else "grove")
    return trees


def analyse(code):
    venue = Venue(code)
    venue.verify()
    data = sources(venue)
    size = 4096 if venue.ortho["width"]>3000 else 2048
    raster = venue.raster(size)
    trees = crowns(venue,raster)
    inferred = len(trees)
    if code==3:
        from venues import lemans
        trees=lemans.filter_trees(venue,trees)
    elif code==9:
        from venues import mexico
        trees=mexico.filter_trees(venue,trees)
    elif code in (10,14,17,30,92,140):
        from venues import open_pits
        trees=open_pits.filter_trees(venue,trees)
    elif code==36:
        from venues import east_pits
        trees=east_pits.filter_trees(venue,trees)
    elif code==31:
        from venues import jerez
        trees=jerez.filter_trees(venue,trees)
    elif code==87:
        from venues import spa
        trees=spa.filter_trees(venue,trees)
    elif code in (26,139,140):
        from venues import spectator_sites
        trees=spectator_sites.filter_trees(venue,trees)
    if code in (70,94,105):
        from venues import sightlines
        trees=sightlines.filter_trees(venue,trees)
    from context import district
    trees=district.clear_roofs(venue,trees)
    trees=paddock.keep_clear(venue,trees)
    if venue.site["closed"] and trees:
        from pit.registry import clear_service
        trees=clear_service(venue,trees)
    if venue.measured:
        import groundwork
        trees=groundwork.clear_trees(venue,trees)
    color = distance.prepare(venue,ground_layer(venue,raster))
    path = venue.path / "ortho.png"
    assert cv.imwrite(str(path), color, [cv.IMWRITE_PNG_COMPRESSION,1])
    # The 2011 lidar at Mexico is a cross-check only. Its canopy is
    # derived from INEGI's 2020 stereo survey, as in the Toscana DSM.
    stereo = code in (9,24)
    measured = sum(t[8] for t in trees)
    out = {"id":code,"sources":data,"source":venue.ortho["source"],
           "sampleM":round(venue.ortho["size"]/venue.ortho["width"],3),
           "treeCounts":dict(Counter(t[7] for t in trees)),"removedPitCandidates":inferred-len(trees),
           "estimatedCanopyHeights":sum(t[9] for t in trees),
           "laserTreeHeights":0 if stereo else measured,
           "photogrammetricTreeHeights":measured if stereo else 0,"trees":trees}
    if str(code) in load(HERE/"pit/infield.json") and venue.site["surface"]=="dirt":
        # The indoor arena and Lanier's temporary dirt configuration have
        # only a roof or pavement in the aerial. Retain the base clay there.
        if code not in (74,101):
            src=cv.imread(str(venue.photo))
            uv=venue.project(venue.frames[:,:2])*len(src)-.5
            pixels=cv.remap(src,uv.astype("f4").reshape(-1,1,2),None,cv.INTER_LINEAR).reshape(-1,3)
            sample=np.median(pixels[:,::-1],axis=0)
            out["soilSampleRGB"]=np.rint(sample).astype(int).tolist()
            # Tone the dry image into race condition without baking shadows.
            out["soilRGB"]=np.rint(np.clip(sample*.62+np.array([158,114,80])*.38,75,192)).astype(int).tolist()
    save(venue.path / "survey.json",out)
    print("SURVEY",code,out["treeCounts"],flush=True)


if __name__=="__main__":
    for number in selection(sys.argv[1:]):
        analyse(number)

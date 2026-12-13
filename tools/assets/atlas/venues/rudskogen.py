"""SRS §7.2 RF-3D-02/03/04 RNF-05/07. Rudskogen, present-day crossings.

The old Oslo Opera footbridge was split in Rudskogen. Model only the span
between the main paddock and the hill. Dimensions are local east/south
metres, elevations relative to the 162 m Atlas datum. The separate finish
board is passive. The race engine supplies the start sequence.
"""
from pathlib import Path
import math
import numpy as np
import shapely as shp

DOM = "https://hoydedata.no/arcgis/rest/services/Prosjekt_DOM/ImageServer"
SOURCES = [
    DOM,
    "https://www.kartverket.no/api-og-data/vilkar-for-bruk",
    "https://kartkatalog.geonorge.no/no/metadata/91bd03b1-54b5-4393-9fd0-3c927b4bb608",
    "https://gatebil.no/endelig-bro-over-til-kollen/",
    "https://gatebil.no/rudskogen2015/",
]
CREDIT = ("© Kartverket, Bilde Østfold 2025, project 6423. Cropped and measured by OverCut. "
          "OpenMapTiles / © OpenStreetMap contributors, Overture Maps Foundation and contributors. "
          "Bridge history and structural reference from Gatebil, 2014.")
LICENSE = "CC BY 4.0 (Kartverket DOM), ODbL 1.0 (mapped paths and buildings)"
SHA = "11f25ab1341b6459b4048620c8ae79e1c27115830609e32027d9597f5dedfaae"
# 2025 25 cm surface-model profiles and independent 1 m NHM at the bridge.
# The path endpoints are snapped to the centre of the paired deck edges.
FOOT = ((60.20,64.40),(121.21,71.40))
SIGN = ((77.95,101.69),(99.21,104.16))
PIT = ((115.78,-.10),(74.90,345.83))
STEEL = "#626a70"
LIGHT = "#c5cbcb"
DARK = "#383f45"
ZINC = "#989e9f"
CHALK = "#ecece8"
STONE = "#92918a"


def compare(path):
    """Optional offline field check. No transfer or geometry writes here."""
    import hashlib
    import cv2 as cv
    from PIL import Image
    from pyproj import Transformer
    from atlasgeo import Venue
    site = Venue(37,with_returns=False)
    with Path(path).open("rb") as f:
        if hashlib.file_digest(f,"sha256").hexdigest()!=SHA:
            raise ValueError("Check Bilde Østfold source edition")
    with Image.open(path) as im:
        src = np.asarray(im,dtype="f4")
    trans = Transformer.from_crs(4326,25833,always_xy=True,allow_ballpark=False)
    result = {}
    for name,pair,limit in (("bridge",FOOT,10.59),("finish",SIGN,6.45)):
        a,b = np.array(pair)
        t = np.linspace(.05,.95,13)
        u = (b-a)/np.linalg.norm(b-a)
        sides = np.arange(-4,4.01,.125)
        pts = a+t[:,None,None]*(b-a)+sides[None,:,None]*np.array([-u[1],u[0]])
        geo = site.geographic(pts)
        e,n = trans.transform(geo[:,:,0],geo[:,:,1])
        block = cv.remap(src,((e-287344)*4-.5).astype("f4"),
                         ((6587240-n)*4-.5).astype("f4"),cv.INTER_LINEAR)-162
        tops = np.max(block,axis=1)
        if np.count_nonzero(np.abs(tops-limit)<.35)<11:
            raise ValueError(f"{name} inconsistent upper profile")
        result[name] = dict(medianTopM=round(float(np.median(tops)),3),
                            minM=round(float(tops.min()),3),maxM=round(float(tops.max()),3))
    return result


def _frame(site, name, pair, width, top, materials):
    from landmarks.geometry import Detail
    a,b = np.asarray(pair)
    lon,lat = site.geographic((a+b)*.5)
    dx,dz = b-a
    record = dict(name=name,lon=lon,lat=lat,widthM=math.hypot(dx,dz),depthM=width,
                  heightM=top,headingDeg=math.degrees(math.atan2(dx,-dz)),crossing=True)
    g = Detail(site,record,materials)
    g.base = 0.
    return g


def _tower(g,x):
    # Twin portal frames on transverse concrete shoes. Do not add a middle
    # pier at the barrier separating today's wider track and pit corridors.
    foot = g.floor(x,0,1.3,3.8)
    pad = max(g.grade(x,z) for z in (-1.6,0,1.6))+.29
    g.box(x,0,1.32,3.96,foot,pad,STONE,"mineral")
    g.box(x,0,1.17,3.84,6.01,6.36,DARK,"metal")
    for a in (-1,1):
        for b in (-1,1):
            u,v = x+.41*a,1.56*b
            g.box(u,v,.34,.36,pad,pad+.12,STEEL,"metal")
            g.beam((u,v,pad),(u,v,6.08),.19,STEEL)
            g.beam((u,v,pad+.25),(u,-v,5.98),.10,ZINC)
        g.beam((x-.41,a*1.56,pad+.15),(x+.41,a*1.56,6.),.1,STEEL)


def _bridge(g):
    from landmarks.bridges import stairs
    half = g.w*.5
    deck, crown = 6.84, g.h
    g.box(0,0,g.w,3.56,6.54,deck,"#808589","mineral")
    bays = np.linspace(-half,half,17)
    for x in bays:
        g.beam((x,-1.82,6.44),(x,1.82,6.44),.17,DARK,depth=.24)
        g.beam((x,-1.81,crown-.11),(x,1.81,crown-.11),.14,ZINC)
    for k,(a,b) in enumerate(zip(bays,bays[1:])):
        s = 1 if k%2 else -1
        g.beam((a,1.73*s,crown-.11),(b,-1.73*s,crown-.11),.109,STEEL)
        g.beam((a,-1.72*s,6.47),(b,1.72*s,6.47),.1,STEEL)
    # The 2014 assembly photographs show a continuous lattice, solid side
    # screens above the racing line and exposed diagonals at the ends.
    for sign in (-1,1):
        z = sign*1.80
        for y,w,c in ((6.47,.24,DARK),(6.68,.17,ZINC),(crown-.105,.21,STEEL)):
            g.beam((-half,z,y),(half,z,y),w,c,caps=True)
        for k,x in enumerate(bays):
            g.beam((x,z,6.52),(x,z,crown-.15),.145,STEEL)
            for y in (6.65,crown-.22):
                g.box(x,z,.35,.21,y-.18,y+.18,ZINC,"metal")
            if k==len(bays)-1:
                break
            a,b = (x,bays[k+1]) if k%2==0 else (bays[k+1],x)
            g.beam((a,z,6.67),(b,z,crown-.22),.16,STEEL)
            if 3<=k<=13:
                # The narrow shadow gaps split the cladding at actual bays.
                g.box((a+b)/2,sign*1.94,abs(a-b)-.033,.065,6.76,10.12,
                      "#adb2b4" if k%2 else "#b1b5b7")
                for y in (6.78,10.10):
                    g.beam((a,sign*1.981,y),(b,sign*1.981,y),.071,LIGHT)
        g.rail((-half,sign*1.53),(half,sign*1.53),deck,2.4,1.16,ZINC)
        _tower(g,sign*(half-.72))
    # Continue the western stair to the measured hillside, stopping short
    # of the mapped hut. Keep the two pads between existing garage blocks.
    for start,foot in ((-half,(43.90,62.38)),(half,(136.22,72.98))):
        end = np.asarray(foot)-g.center
        stairs(g,start,0,float(end@g.axis)-start,float(end@g.side),deck,2.7)


def _booth(site):
    # Reuse the existing 1.56 m timing booth. The main building pass has
    # already recorded this height. Reading it again must not double counts.
    point = shp.Point(99.48,101.65)
    matches = [p for f,p in site.parts(("building",)) if p.covers(point)]
    if len(matches)!=1 or not 4<matches[0].area<4.6:
        raise ValueError("Review updated timing booth before attaching finish board")
    p = matches[0]
    h = site.lidar.heights_in(p)
    if h is None or np.count_nonzero(h>1.8)<5:
        raise ValueError("Missing roof support at timing booth")
    measured = round(float(np.percentile(h[(h>=1.8)&(h<380)],65)),2)
    base = float(np.quantile(site.height(np.asarray(p.exterior.coords)[:-1]),.43))
    roof = base+measured
    if not 4.7<roof<5.53:
        raise ValueError("Review elevation of the timing booth")
    return roof


def _finish(g,roof):
    # Independent material batch so the temporary start rig can hide this
    # complete assembly, including its one ground support and cantilever.
    half = g.w/2
    floor = g.floor(-half,0,.60,.66)
    foot = g.grade(-half,0)+.29
    g.box(-half,0,.60,.66,floor,foot,STONE)
    g.box(-half,0,.49,.56,foot,foot+.09,DARK)
    for z in (-.18,.18):
        g.beam((-half,z,foot),(-half,z,6.32),.153,STEEL)
        g.beam((-half,z,4.46),(-half+1.14,z,5.47),.128,ZINC)
    for level in np.linspace(foot+.09,5.08,6):
        g.beam((-half,-.20,level),(-half,.2,level),.105,ZINC)
    # A short bracket attaches to the roof, with no second post in the lane.
    g.box(half,-2.36,.62,1.16,roof-.045,roof+.1,DARK)
    for dx in (-.17,.17):
        x = half+dx
        g.beam((x,-2.36,roof),(x,-2.36,6.14),.125,STEEL)
        g.beam((x,-2.36,6.09),(x,.15,6.09),.14,STEEL)
        g.beam((x,-2.36,roof+.13),(x,-.12,6.09),.105,ZINC)
    for y in (5.26,6.35):
        for z in (-.29,.29):
            g.beam((-half,z,y),(half,z,y),.113,STEEL,caps=True)
    bays = np.linspace(-half,half,15)
    for i,(a,b) in enumerate(zip(bays,bays[1:])):
        g.beam((a,.29,5.29),(b,.29,6.32),.084,ZINC)
        g.beam((a,.29,5.29),(a,.29,6.32),.087,STEEL)
        g.beam((a,-.29,6.32),(a,.29,6.32),.092,DARK)
        g.box((a+b)/2,-.398,b-a-.016,.079,5.15,6.45,CHALK if i%2 else "#e2e4e3")
    # Neutral monochrome end markings. No sponsor or duplicate signal.
    for sign in (-1,1):
        for i in range(4):
            for j in range(4):
                if (i+j)%2==0:
                    g.box(sign*(half-.28-.30*i),-.445,.30,.02,5.20+j*.30,5.50+j*.30,DARK)


def _lettering(g):
    """Factual place name in an original neutral design on the start face."""
    import cv2 as cv
    h,w=192,2048
    face=np.full((h,w,3),(227,230,229),dtype=np.uint8)
    navy=(58,41,23)
    font=cv.FONT_HERSHEY_DUPLEX
    # Dual tinted strokes keep a bevel and a strong silhouette at grid scale.
    for i,c in enumerate("RUDSKOGEN"):
        (width,height),_=cv.getTextSize(c,font,5.,11)
        x=int(w/2+(i-4)*177-width*.5)
        pt=(x,int((h+height)/2))
        cv.putText(face,c,pt,font,5.,(88,76,67),14,cv.LINE_AA)
        cv.putText(face,c,pt,font,5.,navy,11,cv.LINE_AA)
    for shift in (0,w-191):
        for dx,col in ((27,(54,31,188)),(69,navy),(111,(54,31,188))):
            a=shift+dx
            cv.fillConvexPoly(face,np.array([[a,156],[a+20,156],[a+49,36],[a+29,36]]),col,cv.LINE_AA)
    if not cv.imwrite(str(g.site.path/"rudskogen.png"),face):
        raise OSError("Rudskogen panel")
    g.face((6.4,-.452),(-6.4,-.452),5.2,6.4,"#ffffff","name",[(0,1),(0,0),(1,0),(1,1)])


def _clearance(site,batches):
    # Include the interior of long beam edges. Checking endpoints alone
    # misses most of the roadway under the long span.
    chunks = []
    for batch in batches:
        v = np.asarray(batch.verts)
        tri = v[np.asarray(batch.tris).reshape(-1,3)]
        chunks.extend((v,tri.mean(axis=1)))
        for j in range(3):
            a = tri[:,j]
            delta = tri[:,j-1]-a
            length = np.linalg.norm(delta[:,:2],axis=1)
            for span in (2,8,32,128):
                keep = (length>span/4)&(length<=span)
                if keep.any():
                    t = np.linspace(0,1,span*2+1)[1:-1]
                    chunks.append((a[keep,None]+t[None,:,None]*delta[keep,None]).reshape(-1,3))
    points = np.unique(np.vstack(chunks),axis=0)
    if not np.isfinite(points).all():
        raise ValueError("Invalid crossing")
    xy = points[:,:2]
    road,dist,edge,_ = site.ground.cross_section(xy)
    margin = dist-edge
    a,b = np.array(PIT)
    direction = (b-a)/np.linalg.norm(b-a)
    lateral = np.abs((xy-a)@np.array([-direction[1],direction[0]]))
    height = points[:,2]-np.maximum(site.ground.upper(xy),np.where(margin<.25,road,-1e3))
    rims = height[margin<.25]
    pit = height[lateral<=3.75]
    if not len(rims) or not len(pit) or min(rims.min(),pit.min())<4.7:
        raise ValueError("Review road or pit clearance at Rudskogen")
    low = height<4.7
    return dict(roadM=round(float(rims.min()),3),pitM=round(float(pit.min()),3),
                minLowStructureFromPitAxisM=round(float(lateral[low].min()),3),
                minLowStructureFromRoadEdgeM=round(float(margin[low].min()),3))


def build(site,layer,stats):
    if site.id!=37 or "rudskogen" in stats:
        return []
    from blender_mesh import Batch
    import landmarks
    if (site.site["heightBase"]!=162 or site.lon!=11.26167 or site.lat!=59.36667
            or not site.lidar.present or site.lidar.historic):
        raise ValueError("Check Rudskogen coordinate frame")
    for pair in (FOOT,SIGN):
        line = shp.LineString(pair)
        if any(line.intersects(shape) for shape in landmarks.crossings(site)):
            raise ValueError("Existing landmark at Rudskogen crossing")
    mapped = [shp.LineString(f["points"]) for f in site.context["features"]
              if f["kind"] in ("pit","service","path") and len(f["points"])>=2]
    survey = shp.union_all(mapped)
    for pair in (FOOT,PIT):
        if not survey.buffer(.85).covers(shp.LineString(pair)):
            raise ValueError("Check moved paths at Rudskogen")
    batches = dict(metal=Batch("rudskogen-bridge",roughness=.45,metalness=.48),
                   mineral=Batch("rudskogen-deck",roughness=.85),
                   painted=Batch("rudskogen-panels",roughness=.56,metalness=.16))
    finish = Batch("rudskogen-finish",roughness=.52,metalness=.26)
    _bridge(_frame(site,"Operabroen",FOOT,3.98,10.59,batches))
    booth = _booth(site)
    sign = Batch("rudskogen-name",image="rudskogen.png",roughness=.54,metalness=.1)
    frame = _frame(site,"Finish",SIGN,.88,6.45,dict.fromkeys(batches,finish))
    _finish(frame,booth)
    frame.m["name"]=sign
    _lettering(frame)
    groups = [*batches.values(),finish,sign]
    stats["rudskogen"] = dict(source=CREDIT,license=LICENSE,sources=SOURCES,
        surface="Bilde Østfold 2025, EPSG:25833, 0.25 m, photogrammetric DOM",
        sourceSha256=SHA,bridge=FOOT,finish=SIGN,boothRoofM=round(booth,3),
        clearance=_clearance(site,groups),triangles=sum(len(g.tris)//3 for g in groups),
        limitations="Estimated steel sections, cladding, stair treads, supports, finish bracket and paint. "
                    "No duplicate start lights. The surviving main span is only part of the former Oslo bridge.")
    return [batch.finish(site,layer) for batch in groups]

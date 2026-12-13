"""SRS §7.2 RF-3D-02/03/04. Mexico City's 2015 pits and main grandstand.

Only the detailed compounds below replace default treatment. All input
polygons and elevation grids remain unmodified. See MEXICO.md for the
distinction between field measurements and modelled elements.
"""
import math
import numpy as np
import shapely as shp

SOURCES = [
    "https://www.inegi.org.mx/app/geo2/elevacionesmex/",
    "https://www.inegi.org.mx/inegi/terminos.html",
    "https://www.openstreetmap.org/way/638504647",
    "https://www.mexicogp.mx/mediacenter/reinauguracion-del-ahr/",
    "https://www.comecso.com/ciencias-sociales-agenda-nacional/cs/article/download/1924/688?inline=1",
    "https://www.informador.mx/Deportes/Reconstruccion-del-Hermanos-Rodriguez-a-toda-velocidad-20150717-0122.html",
    "https://taau.com.mx/noticias.php",
    "https://lat.motorsport.com/f1/news/preparativos-gp-mexico-hospital-covid-formula1-2021/6726677/",
    "https://lat.motorsport.com/f1/news/hospital-autodromo-hermanos-rodriguez-agosto-abierto/6626838/",
]
CREDIT = ("Fuente: INEGI, Modelos digitales de elevación E14A39C3, 2020, 1.5 m, "
          "datos procesados. Overture Maps Foundation and contributors, "
          "© OpenStreetMap contributors. Building references from México GP, "
          "COMECSO, El Informador, TAAU and Motorsport LATAM.")
LICENSE = "Términos de Libre Uso de la Información del INEGI (heights), ODbL 1.0 (mapped geometry)"

# Western and eastern corners of the apron-facing Overture edge. Local u
# runs east along the pits. Positive v points away from the straight.
A = np.array([-264.21,5.84])
U = np.array([36.16,49.14])-A
U /= np.linalg.norm(U)
FRAME = np.array([U,[-U[1],U[0]]])
# Signature by area and geographic centroid. Never depend on file ordering.
TARGETS = {
    "paddock":(8454.304,-114.732,41.825),
    "lane":(237.060,-236.679,-3.186),
    "apron":(174.424,-237.285,5.109),
    "apronWest":(30.118,-255.290,2.410),
    "spectatorApron":(47.10,-147.993,-22.455),
}
# Ridge positions measured in the two detached roof components. The
# overlapping surfaces in the elevation model end before the central gap.
COVERS = ((35.,219.),(226.,323.))
RIBS = ((11.,19.5),(46.,53.5),(95.,102.),(143.,151.),
        (192.,199.5),(240.,248.),(290.,297.))
STONE = "#bbbcb8"
ALLOY = "#a9b0b3"
SNOW = "#e3e3da"
STEEL = "#434d54"
SHADE = "#252e34"
BLUE = "#466371"


def _world(uv):
    return A+np.asarray(uv)@FRAME


def _local(xz):
    return (np.asarray(xz)-A)@FRAME.T


def _region(a,b,c,d):
    return shp.Polygon(_world([(a,c),(b,c),(b,d),(a,d)]))


def _verified(site):
    return (site.id==9 and site.site["heightBase"]==2230 and site.lon==-99.0925
            and site.lat==19.40611 and site.lidar.present and not site.lidar.historic)


def filter_trees(site,trees):
    """The photogrammetric peaks along the slab edges are false crowns."""
    if not _verified(site) or not len(trees):
        return trees
    u,v = _local([t[:2] for t in trees]).T
    apron = (u>-3)&(u<307)&(v>-17.2)&(v<35)
    covers = (v>-82)&(v<-50)&(((u>34)&(u<220))|((u>225)&(u<324)))
    return [t for t,inside in zip(trees,apron|covers)
            if not inside or t[7] not in ("crown","grove")]


def _signature(f):
    if f.get("kind")!="building" or f.get("source")!="Overture":
        return None,None
    x,z = f["points"][0]
    if not (-320<x<75 and -60<z<110):
        return None,None
    p = shp.Polygon(f["points"])
    for key,(area,cx,cz) in TARGETS.items():
        if abs(p.area-area)<.8 and p.centroid.distance(shp.Point(cx,cz))<.25:
            return key,p
    return None,None


def prepare(site):
    """Run before the general building pass. Retain all unrelated features."""
    if not _verified(site) or hasattr(site,"mexico"):
        return
    features = site.context["features"]
    pits = [shp.LineString(f["points"]) for f in features
            if f["kind"]=="pit" and f.get("osm")=="way/638504647"]
    if len(pits)!=1:
        raise ValueError("Check Mexico pit alignment before changing the frontage")
    pit = pits[0]
    removed,keep = {},[]
    top = None
    for f in features:
        key,p = _signature(f)
        if key=="paddock":
            if top is not None or not 11.6<p.distance(pit)<13:
                raise ValueError("Check Mexico garage survey")
            top = site.lidar.structure(p,"building")
            if top is None or not 14.3<top<15.2:
                raise ValueError("Check Mexico pit roof before replacing the Overture building")
            continue
        if key:
            heights = site.lidar.heights_in(p)
            if (heights is not None and len(heights)>=14 and np.median(heights)<1.1
                    and np.mean(heights>2.5)<.055 and (key!="lane" or p.intersects(pit))):
                removed[key] = dict(areaM2=round(p.area,2),samples=len(heights),
                    medianM=round(float(np.median(heights)),2),
                    p90M=round(float(np.percentile(heights,90)),2))
                continue
        keep.append(f)
    if top is None or "lane" not in removed:
        raise ValueError("Review updated Mexico pit footprints against the current surface model")
    site.context = dict(site.context,features=keep)
    site.mexico = dict(top=top,removed=removed,pit=pit)


def _surface(site,a,b,c,d):
    h = site.lidar.heights_in(_region(a,b,c,d))
    if h is None or len(h)<15:
        raise ValueError("Missing surface profile at Mexico pit straight")
    return round(float(np.median(h)),2)


def _plate(g,x,n):
    """Small two-digit bay index. Original, unbranded enamel and stencils."""
    g.box(x,-.446,.79,.07,3.54,3.98,SHADE)
    digits = ("abcdef","bc","abged","abgcd","fgbc","afgcd","afgecd","abc","abcdefg","abcdfg")
    for offset,char in zip((-.139,.139),f"{n:02}"):
        for i,k in enumerate("abcdefg"):
            if k not in digits[int(char)]:
                continue
            dx,dh = ((0,.144),(.088,.073),(.088,-.073),(0,-.144),
                     (-.088,-.073),(-.088,.073),(0,0))[i]
            w,h = (.079,.016) if k in "adg" else (.016,.059)
            # Seen southwards from pit lane, positive u is screen-left.
            g.face((x-offset-dx-w,-.486),(x-offset-dx+w,-.486),
                   3.76+dh-h,3.76+dh+h,SNOW)


def _garages(g):
    # The measured envelope includes service returns and parapets. Keep a
    # straight 300 m active frontage inside its 303.47 m leading edge.
    low = g.floor(153,12.6,300,25.2)
    g.box(153,13.16,300,24.18,low,4.14,STONE,"mineral")
    g.box(18,.52,30,1.12,low,4.16,STONE,"mineral")
    g.box(300,.52,6,1.12,low,4.16,STONE,"mineral")
    for i in range(9):
        x = 4.6+3.22*i
        g.face((x,-.06),(x+1.06,-.06),1.03,2.89,BLUE,"glass")
        g.box(x+.53,-.075,1.17,.17,1,1.08,SNOW)
    g.box(165,.31,264.15,1.46,3.57,4.12,STEEL)
    # Roller shutters set back between piers. Each opening has physical
    # jambs, a hanging number tab and its own threshold.
    for i in range(34):
        x = 33+8*i
        g.box(x,.46,.74,1.31,low,3.64,STONE,"mineral")
        if i==33:
            break
        g.face((x+.36,.79),(x+7.64,.79),-.15,3.6,"#d4d7da","shutters",
               ((0,1),(0,0),(1,0),(1,1)))
        for v in (x+.41,x+7.59):
            g.box(v,.45,.12,.87,low,3.57,SHADE,"metal",False)
        g.box(x+4,.22,7.22,1.22,-.13,.027,"#696b6b","mineral")
        _plate(g,x+.46,i+1)
        g.face((x+7.55,25.29),(x+.45,25.29),-.12,3.62,"#e4e6e5","shutters",
               ((0,1),(0,0),(1,0),(1,1)))
    # Rear returns correspond to individually mapped stair/service cores.
    for a,b,d in ((3,35.6,30.5),(42.9,49.5,34.1),(91.2,98.5,34.2),(139.1,147.3,34.4),
                  (188.6,195.8,34.5),(236.6,244.7,34.6),(286.1,303,40.2)):
        x = (a+b)/2
        h = _surface(g.site,a+.55,b-.55,25.2,d-.5)
        h = min(h,g.h-.16) if h>2.7 else 4.65
        g.box(x,(25+d)/2,b-a,d-25,g.floor(x,(25+d)/2,b-a,d-25),h,STONE,"mineral")
        g.box(x,d-.10,b-a+.08,.39,h-.23,h+.055,SNOW)
        if h>8:
            g.panes((b-.42,d+.04),(a+.42,d+.04),4.8,h-.35,2.4,BLUE,STEEL,.48)


def _decks(g):
    # Two distinct hospitality levels wrap the control end west of bay 1.
    # The six joints follow the spacing of the raised sections on the DSM.
    joints = (33.,73.5,121.,169.5,218.,267.,303.)
    for j,(base,top) in enumerate(((4.74,8.85),(9.39,g.h-.81))):
        out = -2.35 if not j else -2.03
        g.box(153,(25.25+out)/2,300,25.25-out,base-.64,base,SNOW)
        g.box(153,out-.01,300,.13,base-.65,base-.40,STEEL)
        g.box(153,25.21,300,.17,base-.57,base-.34,STEEL)
        # Balcony over the podium, then a short, cantilevered glazed control room.
        tip = -3.25 if not j else -2.7
        front = -.87 if not j else -2.34
        g.box(17.95,(tip-1.6)/2,30.16,-1.6-tip,base-.68,base+.04,ALLOY)
        g.panes((3,front),(33,front),base,top,1.45,"#364e5e",STEEL,.73)
        g.panes((3,25.2),(3,front),base,top,1.76,BLUE,STEEL,.73)
        g.panes((33,front),(33,2),base,top,1.45,BLUE,STEEL,.73)
        if not j:
            g.rail((3.11,tip+.11),(32.85,tip+.11),base+.04,1.92,1.11,STEEL)
        for i,(l,r) in enumerate(zip(joints,joints[1:])):
            glass = ("#4e6774","#506b78","#45616e")[(i+j)%3]
            g.panes((l+.16,1.88),(r-.16,1.88),base,top,2.33,glass,STEEL,.74)
            g.box((l+r)/2,1.68,r-l-.25,.43,base,base+.59,ALLOY)
            g.rail((l+.18,out+.13),(r-.18,out+.13),base,2.9,1.09,STEEL)
            # Deep dividing wall and slim secondary supports along each terrace.
            g.box(l,12.0,.31,25.81,base,top,SNOW,"mineral",False)
            for x in np.arange(l+7.85,r-.6,8.):
                g.beam((x,out+.48,base),(x,out+.48,top),.17,ALLOY)
        g.panes((303,1.88),(303,25.17),base,top,2.18,BLUE,STEEL,.75)
        g.panes((303,25.17),(3,25.17),base,top,3.67,BLUE,STEEL,.42)
        g.box(302.86,.14,.29,3.7,base,top,SNOW)
    # Parapet, roof-edge drip, and the seven measured raised roof strips.
    g.box(153,11.44,300,27.75,g.h-.89,g.h,"#bec2bf")
    g.box(17.95,-2.46,30.16,.97,g.h-.91,g.h+.02,ALLOY)
    g.box(153,-2.48,300,.24,g.h-.87,g.h-.01,STEEL)
    g.box(153,-2.47,300,.32,g.h-.08,g.h+.046,SNOW)
    heights = []
    for l,r in RIBS:
        h = _surface(g.site,l,r,9.5,25.)
        if not 16.4<h<18.4:
            raise ValueError("Check rooftop ridge positions at Mexico")
        x = (l+r)/2
        g.box(x,17.35,r-l,16.76,g.h-.16,h-.18,ALLOY)
        g.box(x,17.35,r-l+.28,17.05,h-.18,h,"#dadad2")
        for t in (.26,.44,.62,.8):
            line = g.h+t*(h-g.h)
            g.face((l+.15,8.95),(r-.15,8.95),line,line+.118,STEEL,"metal")
        heights.append(h)
    return heights


def _cover(g,left,right,stands):
    center = (left+right)*.5
    matches = []
    for s in stands:
        if len(s["slices"])<2:
            continue
        front = [s["slices"][i]["f"] for i in (0,-1)]
        uv = _local([[p["x"],p["z"]] for p in front])
        x,v = uv.mean(axis=0)
        if (abs(x-center)<4 and abs(v+57.2)<1.9
                and abs(abs(uv[1,0]-uv[0,0])-(right-left))<12):
            matches.append(s)
    if len(matches)!=1:
        raise ValueError("Check Mexico main stand sectors before adding a canopy")
    stand = matches[0]
    if stand["roof"]:
        return None
    back = [s["b"] for s in stand["slices"]]
    rear = _local([[p["x"],p["z"]] for p in back])[:,1].min()
    if rear< -74.85:
        raise ValueError("Main stand would meet canopy columns")
    # Use robust cross-sections over the native image support. The steeper
    # rear edge rolls up to the tension ridge above the middle of the tier.
    stations = (-79.,-77.,-75.,-73.5,-72.,-70.5,-69.,-66.,-63.,-60.)
    heights = [_surface(g.site,left+7,right-7,v-1.6,v+1.6) for v in stations]
    if not (19<min(heights)<21 and 21.8<max(heights)<24.4):
        raise ValueError("Check covered stand profile in the Mexico surface model")
    base = float(np.median(g.site.height(_world([(x,-75.5) for x in np.linspace(left,right,24)]))))-g.base
    heights = [h+base for h in heights]
    if max(p["y"] for p in back)>min(heights)+g.base-3.3:
        raise ValueError("Check vertical stand clearance in Mexico")
    # A shallow sag midway between curved ribs keeps a fabric silhouette.
    # Align the steel and membrane at all ten transverse sections.
    n = round((right-left)/7.6)
    for i,x in enumerate(np.linspace(left,right,n+1)):
        line = [(x,z,y-.125) for z,y in zip(stations,heights)]
        pad = g.floor(x,-75.48,.57,.65)
        g.beam((x,-75.48,pad),(x,-75.48,line[2][2]),.32,STEEL,depth=.46)
        g.beam((x,-75.48,base+14.2),line[0],.17,STEEL)
        g.beam((x,-75.48,base+15.3),line[5],.21,STEEL)
        for p,q in zip(line,line[1:]):
            g.beam(p,q,.16,STEEL,depth=.24)
        if i%2==0:
            anchor = (x,-70.5,heights[5]+.92)
            g.beam(line[5],anchor,.106,STEEL)
            for k in (0,9):
                g.beam(anchor,line[k],.048,ALLOY)
    for k in (0,2,5,9):
        h = heights[k]-.14
        g.beam((left,stations[k],h),(right,stations[k],h),.18,STEEL,depth=.26)
    g.beam((left,-75.48,base+14.2),(right,-75.48,base+14.2),.24,STEEL,depth=.41)
    strips = np.linspace(left,right,n*2+1)
    for j,(x0,x1) in enumerate(zip(strips,strips[1:])):
        for k,(v0,v1) in enumerate(zip(stations,stations[1:])):
            def vertex(u,v,h,mid):
                return u,v,h-(.15 if mid and -79<v<-61 else 0)
            h0,h1 = heights[k:k+2]
            g.quad(vertex(x0,v0,h0,j%2),vertex(x0,v1,h1,j%2),
                   vertex(x1,v1,h1,1-j%2),vertex(x1,v0,h0,1-j%2),
                   "#e2e1d5","fabric")
    stand["roof"] = True
    return dict(stand=stand["id"],extentsM=[left,right],sectionsM=list(stations),
                aboveGroundM=[round(h-base,2) for h in heights],bays=n)


def _clearance(site,batches):
    points = np.vstack([np.asarray(b.verts)[:,:2] for b in batches if len(b.verts)])
    uv = _local(points)
    pit = shp.MultiPoint(points[uv[:,1]>-10]).convex_hull
    stand = shp.MultiPoint(points[uv[:,1]<-45]).convex_hull
    if not np.all((uv[:,1]>-10)|(uv[:,1]<-45)):
        raise ValueError("Check Mexico straight structure positions")
    to_lane = pit.distance(site.mexico["pit"])
    to_track = min(pit.distance(site.track),stand.distance(site.track)) if not stand.is_empty else pit.distance(site.track)
    if to_lane<8.5 or to_track<22.:
        raise ValueError("Mexico pits or main stand too close to the course")
    return dict(pitAxisM=round(to_lane,3),trackAxisM=round(to_track,3))


def build(site,layer,stats,stands):
    if site.id!=9 or "mexico" in stats or not hasattr(site,"mexico"):
        return []
    from blender_mesh import Batch
    from landmarks.geometry import Detail
    batches = dict(metal=Batch("mexico-steel",roughness=.44,metalness=.48),
        painted=Batch("mexico-panels",roughness=.54,metalness=.15),
        mineral=Batch("mexico-concrete",roughness=.82),
        glass=Batch("mexico-glass",roughness=.23,metalness=.36),
        shutters=Batch("mexico-shutters",image="garage.png",roughness=.64,metalness=.17),
        fabric=Batch("mexico-fabric",roughness=.89))
    lon,lat = site.geographic(A)
    g = Detail(site,dict(name="Hermanos Rodríguez",lon=lon,lat=lat,widthM=300,depthM=25.25,
        heightM=site.mexico["top"],headingDeg=math.degrees(math.atan2(U[0],-U[1])),crossing=True),batches)
    g.base = float(np.median(site.ground.upper(_world([(x,2.2) for x in range(5,300,5)]))))
    _garages(g)
    ridges = _decks(g)
    covers = [_cover(g,left,right,stands) for left,right in COVERS]
    groups = [b for b in batches.values() if len(b.verts)]
    stats["buildings"] += 1
    stats["garages"] += 1
    stats["mexico"] = dict(source=CREDIT,license=LICENSE,sources=SOURCES,
        surface="INEGI E14A39C3 (2020) 1.5 m photogrammetric DSM minus DTM",
        replacedFootprintM2=TARGETS["paddock"][0],rejected=site.mexico["removed"],
        lengthM=300,garages=33,clubModules=6,clubLevels=2,control="west",
        mainRoofM=g.h,rooftopStripsM=ridges,canopies=[s for s in covers if s],
        clearance=_clearance(site,groups),triangles=sum(len(b.tris)//3 for b in groups),
        limitations="Estimated bay widths, control-room envelope, podium, shutters, glazing, paint, "
                    "canopy rib spacing, tension ties and fabric sag. Original seating is preserved.")
    return [batch.finish(site,layer) for batch in groups]

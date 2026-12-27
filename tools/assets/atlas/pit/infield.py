"""RF-3D-02/03/04 RF-SIM-12 RNF-02/03/05 §7.2. Infield event dressing.

Positions of tall, repeated returns come from the site surface model. Their
identification as lighting is an interpretation. All service equipment,
finish graphics and colours are removable scenery, never route controls.
"""
from atlasgeo import HERE, load, np, shp, cv, math
from pit.registry import interpolate, unit

SITES=load(HERE/"pit/infield.json")
INK, WHITE, STEEL, GREY = "#242931","#e6e5dc","#89949a","#474f53"


def poles(site):
    record = SITES[str(site.id)]
    if not site.lidar.present or site.lidar.historic or len(record)<3:
        return []
    cloud=site.lidar
    x,z,w,h=np.rint((np.asarray(site.track.bounds)-np.tile(cloud.origin,2))/cloud.step).astype(int)
    tile=cloud.height[z:h,x:w]
    n,labels,boxes,means=cv.connectedComponentsWithStats((tile>7).astype('u1'))
    a=np.flatnonzero((boxes[:,4]>=2)&(boxes[:,4]<=24)&(np.max(boxes[:,2:4],axis=1)<=7))
    xy=cloud.origin+(means[a]+[x+.5,z+.5])*cloud.step
    inside=shp.contains_xy(site.infield,*xy.T)
    rows=[]
    for j,p in zip(a[inside],xy[inside]):
        if not site.width*.5+2.6 < site.track.distance(shp.Point(p)) < site.width*.5+42:
            continue
        i,k,u,v,r=boxes[j]
        patch=tile[max(k-3,0):k+v+3,max(i-3,0):i+u+3]
        peak=tile[k:k+v,i:i+u].max()
        if abs(peak-record[2])<1.6 and np.count_nonzero(patch>3)<r+10:
            rows.append((p,float(peak)))
    return rows


def signs(site,name,color):
    """Two weathered printed strips, lettering in positive reading order."""
    sheet=np.zeros((256,2048,3),dtype='u1')
    rgb=tuple(bytes.fromhex(color[1:]))[::-1]
    sheet[:128]=rgb
    sheet[128:]=[47,43,34]
    for k in range(4):
        for j in range(4):
            if (j+k)%2==0:
                for off in (0,1920):
                    sheet[k*32:k*32+32,off+j*32:off+j*32+32]=[228,229,224]
    for y,string in ((0,name),(128,"PIT    /    SERVICE")):
        font=cv.FONT_HERSHEY_DUPLEX
        w,h=cv.getTextSize(string,font,4.,7)[0]
        glyphs=np.zeros((h+28,w+24),"u1")
        cv.putText(glyphs,string,(10,h+9),font,4.,255,7,cv.LINE_AA)
        width=min(1730,round(w*1.52))
        mask=cv.resize(glyphs,(width,114),interpolation=cv.INTER_AREA)[:,:,None]/255.
        box=sheet[y+6:y+120,1024-width//2:1024-width//2+width]
        box[:]=box*(1-mask)+mask*244
    sheet[128:134]=rgb
    sheet[250:]=rgb
    rng=np.random.default_rng(site.id+262)
    noise=rng.normal(0,4,(256,2048,1))
    noise-=np.maximum(0,rng.normal(0,7,(1,2048,1)))*.55
    if not cv.imwrite(str(site.path/"infield.png"),np.clip(sheet+noise,0,255).astype("u1")):
        raise IOError("infield graphics")


def frame(site,materials,p,along):
    from landmarks.geometry import Detail
    # Positive local Z points away from the driving surface.
    class Local(Detail):
        def __init__(self):
            self.site,self.m,self.center = site,materials,p
            self.axis=unit(along)
            self.base=float(site.height(p))
            self.record={"name":"infield"}
    return Local()


def floodlight(g,h):
    """Tapered octagonal pole, gussets, aiming brackets and recessed optics."""
    from landmarks.geometry import ellipse
    g.post(0,0,.79,-.67,.28,"#b6b5ad",sides=8)
    g.post(0,0,.58,.28,.39,GREY,sides=8)
    g.taper(ellipse(.41,.41,8),ellipse(.16,.16,8),.39,h-.33,STEEL,"metal",True)
    g.box(0,.22,.33,.23,.88,1.56,INK)
    g.box(0,.35,.28,.04,.94,1.49,STEEL)
    for x in (-.18,.18):
        for z in (-.18,.18):
            g.post(x,z,.056,.38,.45,WHITE,sides=6)
    count=5 if h>19 else 3
    for j in range(2 if h>15 else 1):
        y=h-.35-j*.86
        g.beam((-.36*count,0,y),(.36*count,0,y),.11,GREY,depth=.16,caps=True)
        for k in range(count):
            x=(k-(count-1)*.5)*.72
            g.box(x,-.20,.61,.35,y-.31,y+.31,GREY)
            g.box(x,-.39,.55,.09,y-.26,y+.26,INK)
            g.box(x,-.45,.49,.05,y-.22,y+.22,"#d9dad2")
            g.box(x,-.50,.6,.28,y+.25,y+.29,STEEL)
    for x in (-1,1):
        g.beam((x*.28*count,0,h-.4),(0,0,h-2.24),.081,STEEL)


def station(g,accent,variant):
    """Portable trolley, drawers, caster wheels, stacked spares and hoses."""
    from landmarks.geometry import ellipse,edges
    for x in (-.43,.43):
        for z in (-.18,.18):
            g.box(x,z,.13,.109,-.13,.19,INK)
    g.box(0,0,1.12,.56,.14,.94,accent)
    g.box(0,0,1.16,.60,.92,.99,INK)
    g.box(0,0,1.12,.56,.99,1.025,STEEL)
    for k in range(4):
        h=.21+k*.17
        g.box(0,-.294,.94,.045,h,h+.144,GREY)
        g.box(0,-.331,.77,.038,h+.098,h+.119,WHITE)
    g.beam((.5,.18,.81),(.78,.18,.81),.047,STEEL,caps=True)
    for k in range(2+variant%2):
        x,z=-1.24,.02
        h=k*.31
        lower=ellipse(.68,.68,16,x,z)
        out=ellipse(.73,.73,16,x,z)
        inside=ellipse(.39,.39,16,x,z)
        g.taper(lower,out,h-.01,h+.04,INK)
        g.block(out,h+.04,h+.26,"#202225",caps=False)
        g.taper(out,lower,h+.26,h+.31,INK)
        for (a,b),(c,d) in zip(edges(lower),edges(inside)):
            g.quad((*a,h+.31),(*c,h+.31),(*d,h+.31),(*b,h+.31),GREY)
            g.face(d,c,h,h+.31,INK)
    for z in (-.16,.16):
        g.post(1.13,z,.25,-.08,.67,STEEL)
        g.post(1.13,z,.26,.38,.55,accent)
        g.post(1.13,z,.10,.67,.78,INK)
    hose=[(1.13,-.16,.75),(.98,-.25,.84),(.79,-.23,.81),(.70,-.19,.47),(.72,-.12,.12),(.52,-.1,.07)]
    for a,b in zip(hose,hose[1:]):
        g.beam(a,b,.037,INK)
    if variant%3==0:
        g.post(.28,.26,.07,.95,2.1,STEEL)
        g.box(0,.23,1.82,.12,1.87,2.29,INK)
        g.face((-.9,.16),(.9,.16),1.88,2.28,WHITE,"print",
               [(1,.995),(1,.506),(0,.506),(0,.995)])


def wall_signs(site,materials,accent):
    """Follow the actual faceted retaining wall, including the vertical grade."""
    from roadside import oval_perimeter,frames
    wall=oval_perimeter(site)[0]
    q,n,s=frames(wall,3.8)
    h=site.ground.upper(q)
    mesh=materials["print"]
    trim=materials["metal"]
    for sign in [0,.5]:
        at=sign*s[-1]
        left=at-7.5
        for i in range(len(q)-1):
            t=s[i]-(s[-1] if sign==0 and s[i]>s[-1]/2 else 0)
            ds=s[i+1]-s[i]
            lo=max(t,left)
            hi=min(t+ds,left+15.)
            if hi-lo<.005:
                continue
            def pos(st,dy,depth=.158):
                f=(st-t)/ds
                p=(1-f)*(q[i]-depth*n[i])+f*(q[i+1]-depth*n[i+1])
                return (*p,(1-f)*h[i]+f*h[i+1]+dy)
            # Viewed from the inside, race stations run right to left.
            u,v=1-(hi-left)/15,1-(lo-left)/15
            mesh.quad(pos(lo,.398),pos(lo,1.067),pos(hi,1.067),pos(hi,.398),WHITE,
                      [(v,.495),(v,.005),(u,.005),(u,.495)])
            trim.beam(pos(lo,1.105),pos(hi,1.105),.052,accent)
            trim.beam(pos(lo,.39),pos(hi,.39),.045,INK)


def marshal_platform(g,accent):
    """Demountable steel staging for open events, with braced adjustable feet."""
    deck=max(g.grade(x,z) for x in (-3.4,3.4) for z in (-1,1))+1.68
    for z in (-.94,.94):
        for x in (-3.4,-1.7,0,1.7,3.4):
            h=g.grade(x,z)
            g.post(x,z,.35,h-.27,h+.08,GREY)
            g.post(x,z,.13,h,deck+.08,STEEL)
            if x<3.4:
                g.beam((x,z,h+.1),(x+1.7,z,deck),.074,STEEL)
                g.beam((x+1.7,z,g.grade(x+1.7,z)+.1),(x,z,deck),.074,STEEL)
        g.beam((-3.5,z,deck),(3.5,z,deck),.19,GREY)
    g.box(0,0,7.12,2.1,deck,deck+.15,STEEL)
    g.box(0,0,7.22,2.14,deck+.15,deck+.21,INK)
    for x in (-3.4,3.4):
        for z in (-.94,.94):
            g.post(x,z,.125,deck+.2,deck+2.86,STEEL)
        g.rail((x,-.94),(x,.94),deck+.2,1.1)
    g.rail((-3.4,.94),(3.4,.94),deck+.2,1.1)
    for x in (-2.8,-1.4,0,1.4,2.8):
        g.beam((x,-1.12,deck+2.81),(x,1.15,deck+2.81),.09,STEEL)
    g.box(0,0,7.48,2.53,deck+2.84,deck+3.01,WHITE)
    g.box(0,0,7.5,2.55,deck+2.76,deck+2.89,accent)
    g.box(0,-.97,6.84,.14,deck+.21,deck+1.14,accent)
    g.face((-3.38,-1.05),(3.38,-1.05),deck+.32,deck+1.05,WHITE,"print",
           [(1,.495),(1,.005),(0,.005),(0,.495)])
    for x in (-2.68,2.68):
        g.post(x,.14,.08,deck+.2,deck+1.5,GREY)
        g.box(x,.13,.86,.11,deck+1.23,deck+1.79,INK)
        g.box(x,.055,.79,.05,deck+1.28,deck+1.74,"#4c6870")
    for x in (-.3,.3):
        g.beam((x,1.23,g.grade(x,1.23)-.1),(x,1.08,deck+1.13),.062,STEEL)
    for h in np.arange(0,deck-g.grade(0,1.23),.28):
        z=1.08+.15*(h+1.13)/(deck+1.13-g.grade(0,1.23))
        g.beam((-.3,z,deck-h),(.3,z,deck-h),.045,STEEL)


def build(site,layer,stats):
    from blender_mesh import Batch
    name,accent,*_=SITES[str(site.id)]
    signs(site,name,accent)
    materials={"metal":Batch("infield-alloy",roughness=.46,metalness=.44),
               "painted":Batch("infield-equipment",roughness=.69,metalness=.06),
               "print":Batch("infield-enamel",roughness=.58,image="infield.png")}
    lane=site.pit
    survey=load(site.path/"survey.json")
    reports=stats["infield"]=dict(lightSupports=[],serviceStations=0,
        surfaceRGB=survey.get("soilRGB"),imageRGB=survey.get("soilSampleRGB"),
        limitations="Isolated high returns interpreted as light supports. Lamp design, service equipment and graphics estimated.")
    blocked=[p for f,p in site.parts(("building","grandstand","canopy","water"))]
    blocked.extend(site.ground.ponds)
    blocked.extend(shp.Point(t[:2]).buffer(.55*t[4],quad_segs=3) for t in survey["trees"]
                   if site.track.distance(shp.Point(t[:2]))<65)
    excluded=shp.STRtree(blocked)
    used=[]
    def available(shape):
        return (not site.reserved.intersects(shape) and not lane.drive.intersects(shape)
                and not lane.service.intersects(shape)
                and len(excluded.query(shape,predicate="intersects"))==0
                and all(not shape.intersects(other) for other in used))
    for p,h in sorted(poles(site),key=lambda pair:-pair[1]):
        pad=shp.Point(p).buffer(1.93)
        if not available(pad):
            continue
        target=np.array(site.track.interpolate(site.track.project(shp.Point(p))).coords[0])-p
        g=frame(site,materials,p,np.array([-target[1],target[0]]))
        floodlight(g,h)
        reports["lightSupports"].append([*np.round(p,2),round(h,2)])
        used.append(pad)
    if site.site["kind"]=="oval":
        wall_signs(site,materials,accent)
    else:
        f=site.frames[0]
        outward=-f[3:5]*lane.side
        along=np.array([outward[1],-outward[0]])
        for offset in (7,10,14,18,24,30):
            p=f[:2]+outward*(site.width*.5+offset)
            pad=shp.Polygon([p+along*x+outward*z for x,z in [(-3.9,-1.4),(3.9,-1.4),(3.9,1.4),(-3.9,1.4)]])
            if not available(pad) or np.ptp(site.height(np.array(pad.exterior.coords)))>2:
                continue
            marshal_platform(frame(site,materials,p,along),accent)
            reports["temporaryPlatform"]=np.round(p,2).tolist()
            used.append(pad)
            break
    for k,at in enumerate(np.linspace(lane.a+3,lane.b-3,9)):
        p=interpolate(at,lane.s,lane.q)
        outward=unit(interpolate(at,lane.s,lane.n))*lane.side
        along=np.array([outward[1],-outward[0]])
        center=p+outward*(lane.depth+.62)      # behind the crews, against the paddock
        pad=shp.Polygon([center+along*x+outward*z for x,z in [(-1.85,-.54),(1.85,-.54),(1.85,.54),(-1.85,.54)]])
        if not available(pad):
            continue
        if np.ptp(site.height(np.array(pad.exterior.coords)))>.16:
            # Compact reflective delineator where the bank won't take a cart.
            g=frame(site,materials,center,along)
            g.post(0,0,.37,-.25,.1,INK)
            g.post(0,0,.14,.1,.78,accent)
            g.post(0,0,.15,.53,.70,WHITE)
            used.append(pad)
            reports["markers"]=reports.get("markers",0)+1
            continue
        station(frame(site,materials,center,along),accent,k)
        reports["serviceStations"]+=1
        used.append(pad)
    reports["triangles"]=sum(len(g.tris)//3 for g in materials.values())
    if not reports["triangles"]:
        raise ValueError(f"{site.id} no infield geometry")
    return [g.finish(site,layer) for g in materials.values() if g.verts]

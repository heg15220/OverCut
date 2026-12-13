"""SRS §7.2 RF-3D-02/03/04 RNF-02/03/05/07. Jerez, Tribuna de Meta.

The two planes in the point cloud are the open seating and the narrow roof
of the enclosed gallery. A single rise over the entire polygon would turn
the windows into extra spectator rows. See JEREZ-STANDS.md.
"""
import numpy as np
import shapely as shp

SOURCES = [
    "https://pnoa.ign.es/pnoa-lidar/segunda-cobertura",
    "https://circuitodejerez.com/motogp-2025-2/",
    "https://cadenaser.com/andalucia/2024/03/20/el-circuito-de-jerez-consigue-una-subvencion-de-600000-euros-del-consejo-superior-de-deportes-radio-jerez/",
]
LICENSE = "CC BY 4.0 (LiDAR), ODbL 1.0 (footprint)"
CREDIT = ("Derivado de LiDAR-PNOA 2020, © Instituto Geográfico Nacional y Junta "
          "de Andalucía (REDIAM), scne.es. Overture Maps Foundation and contributors, "
          "© OpenStreetMap contributors.")

# Local frame from the two corners facing the straight, in Atlas metres.
A = np.array([176.,-125.44])
B = np.array([239.03,24.90])
LENGTH = float(np.linalg.norm(B-A))
U = (B-A)/LENGTH
FRAME = np.array([U,[U[1],-U[0]]])
ROWS = 12
SECTORS = 10
FRONT = 1.6
EAVE = 10.96
BACK = 15.98
BLUE = "#234c87"
TEAL = "#304e50"
WHITE = "#e2e4df"
CHALK = "#cccfc8"
STONE = "#aaa89f"
SHADOW = "#646c72"


def _world(x,y):
    return A+np.array([x,y])@FRAME


def _fit(site):
    cloud = site.lidar
    corners = np.array([_world(x,y) for x in (0,LENGTH) for y in (0,BACK)])
    lo,hi = ((np.stack([corners.min(0),corners.max(0)])-cloud.origin)/cloud.step).astype(int)
    if lo.min()<0 or hi.max()>=cloud.n:
        raise ValueError("Jerez grandstand outside LiDAR tile")
    j,i = np.mgrid[lo[1]:hi[1]+1,lo[0]:hi[0]+1]
    centres = cloud.origin+(np.stack([i,j],axis=-1)+.5)*cloud.step
    x,y = np.moveaxis((centres-A)@FRAME.T,-1,0)
    z = cloud.height[j,i]

    def plane(start,stop,minimum,count):
        use = (x>1)&(x<LENGTH-1)&(y>start)&(y<stop)&(z>minimum)
        m = np.column_stack([x[use],y[use],np.ones(use.sum())])
        h = z[use]
        for _ in range(3):
            if len(h)<count:
                raise ValueError("Insufficient PNOA samples at Tribuna de Meta")
            coeff = np.linalg.lstsq(m,h,rcond=None)[0]
            err = abs(h-m@coeff)
            valid = err<.45
            m,h = m[valid],h[valid]
        return dict(plane=np.round(coeff,7).tolist(),samples=int(len(h)),
                    p95M=round(float(np.percentile(err,95)),3))

    bank = plane(2,10.5,2,900)
    roof = plane(11.45,15.5,10,450)
    if not (.45<bank["plane"][1]<.51 and -.12<roof["plane"][1]<-.06
            and max(bank["p95M"],roof["p95M"])<.36):
        raise ValueError("Recheck Jerez roof profile and stair pitch against the survey")
    return bank,roof


def prepare(site):
    """Reserve just the matching Overture polygon for the custom seating pass."""
    if (site.id!=31 or hasattr(site,"jerez_meta") or not site.lidar.present
            or site.lidar.historic or site.site["heightBase"]!=38
            or site.lon!=-6.03417 or site.lat!=36.70833):
        return
    matches = [f for f,p in site.parts(("grandstand",)) if f.get("source")=="Overture"
               and abs(p.area-LENGTH*15.13)<10
               and p.boundary.hausdorff_distance(shp.Polygon([A,B,_world(LENGTH,15.13),
                                                              _world(0,15.13)]).boundary)<.2]
    if len(matches)!=1:
        raise ValueError("Review updated Tribuna de Meta footprint before rebuilding Jerez")
    bank,roof = _fit(site)
    f = matches[0]
    site.jerez_meta = (bank,roof,f)
    f["kind"] = "jerez-meta"


def build(site,layer,stats,stands):
    if site.id!=31 or not hasattr(site,"jerez_meta") or "jerezStands" in stats:
        return []
    from blender_mesh import Batch
    from stands import CHAIR,PITCH,grid_point
    bank,roof,feature = site.jerez_meta
    feature["kind"] = "grandstand"
    concrete = Batch("jerez-meta-terrace",roughness=.88)
    metal = Batch("jerez-meta-gallery",roughness=.52,metalness=.27)
    glass = Batch("jerez-meta-windows",roughness=.24,metalness=.38)
    groups = [concrete,metal,glass]
    fall,grade,intercept = bank["plane"]
    rise = round(grade*PITCH,4)
    # LiDAR sees the tops of seat backs, not the concrete tread.
    first = intercept+grade*(FRONT+PITCH*.5)-.43
    level = first+ROWS*rise
    end = FRONT+ROWS*PITCH
    if abs(end-11.2)>.02 or abs(CHAIR-.5)>.02:
        raise ValueError("Recheck Jerez gallery and aisle spacing with new crowd pitches")

    def pt(x,y,h):
        return (*_world(x,y),h+fall*x)

    def strip(batch,l,r,y,z,t,h,color):
        batch.quad(pt(l,y,z),pt(r,y,z),pt(r,t,h),pt(l,t,h),color)

    def wall(batch,l,r,y,b,t,color):
        strip(batch,l,r,y,b,y,t,color)

    def rail(l,r,y,h):
        for offset in (.52,1.03):
            metal.beam(pt(l,y,h+offset),pt(r,y,h+offset),.065,BLUE)
        for x in np.linspace(l,r,max(2,int((r-l)/2)+1)):
            metal.beam(pt(x,y,h-.05),pt(x,y,h+1.06),.068,BLUE)

    # Open concrete seating. Every block gets a separate crowd profile so
    # that the half-step stairways and the two end railings stay unoccupied.
    pitch = LENGTH/SECTORS
    seats = int((pitch-1.18)//CHAIR)
    spare = (pitch-seats*CHAIR)/2
    ids = []
    for k in range(SECTORS):
        l,r = k*pitch+spare,(k+1)*pitch-spare
        cuts = []
        for x in np.linspace(l,r,4):
            cuts.append(dict(f=grid_point(_world(x,FRONT),first+fall*x),
                             b=grid_point(_world(x,end),level-rise+fall*x)))
        ids.append(f"atlas-31-meta-{k+1}")
        stands.append(dict(id=ids[-1],rows=ROWS,slices=cuts,
            profile=[round(min(ROWS-1,i//2)*rise,4) for i in range(2*ROWS+1)],
            profileStepM=PITCH*.5,seats=seats*ROWS,roof=False,procedural=False,
            provenance="Overture + PNOA LiDAR 2020"))
        for i in range(ROWS):
            y,h = FRONT+i*PITCH,first+i*rise
            wall(concrete,l,r,y,h-rise,h,SHADOW)
            strip(concrete,l,r,y,h,y+PITCH,h,STONE)
            # Moulded seat shells. Raised leading edge, recessed pan, and
            # narrow gaps between seats, with one shared mesh for the bank.
            for n in range(seats):
                a,b = l+n*CHAIR+.026,l+(n+1)*CHAIR-.026
                strip(concrete,a,b,y+.22,h+.11,y+.55,h+.09,CHALK)
                strip(concrete,a,b,y+.55,h+.09,y+.64,h+.43,WHITE)
                wall(concrete,a,b,y+.22,h,h+.11,STONE)
        wall(concrete,l,r,end,level-rise,level,STONE)

    for k in range(SECTORS+1):
        x = k*pitch
        l,r = max(0,x-spare),min(LENGTH,x+spare)
        for i in range(2*ROWS):
            y,h = FRONT+i*PITCH/2,first+(i-1)*rise/2
            wall(concrete,l,r,y,h-rise/2,h,SHADOW)
            strip(concrete,l,r,y,h,y+PITCH/2,h,CHALK)
        wall(concrete,l,r,end,level-rise/2,level,STONE)
        for dy in (0.,.5):
            metal.beam(pt(x,FRONT,first+.51+dy),pt(x,end,level+.51+dy),.062,BLUE)
        for i in range(0,ROWS+1,3):
            y,h = FRONT+i*PITCH,first+i*rise
            metal.beam(pt(x,y,h-rise),pt(x,y,h+1.06),.07,BLUE)

    # Sunken access façade, repeated buttresses and two-tone finish.
    apron = first-rise
    strip(concrete,0,LENGTH,0,apron,FRONT,apron,CHALK)
    wall(concrete,0,LENGTH,.07,-2.0,apron-1.12,TEAL)
    wall(concrete,0,LENGTH,.07,apron-1.12,apron,WHITE)
    rail(0,LENGTH,.045,apron)
    strip(concrete,LENGTH,0,FRONT,apron-.38,end,level-.68,SHADOW)
    for i,x in enumerate(np.linspace(.16,LENGTH-.16,41)):
        base = apron-1.13
        for lo,hi,color in ((-1.5,base,TEAL),(base,apron,STONE)):
            concrete.beam(pt(x,0,lo),pt(x,0,hi),.27,color)
        if i<40:
            wall(metal,x,x+(LENGTH-.32)/40,-.155,apron-.39,apron+.28,
                 BLUE if (i//2)%2 else WHITE)

    # The covered strip ends at the glass line, not at the front rail.
    # The independent roof fall comes directly from the second fitted plane.
    def top(x,y):
        u,v,w = roof["plane"]
        return (*_world(x,y),u*x+v*y+w)

    clearance = min(top(x,BACK)[2]-level-fall*x-.28 for x in (0,LENGTH))
    if clearance<2.6:
        raise ValueError("Jerez gallery headroom inconsistent with LiDAR survey")
    strip(concrete,0,LENGTH,end,level,BACK,level,CHALK)
    wall(concrete,LENGTH,0,10.6,-2.,level-.58,STONE)
    wall(concrete,0,LENGTH,11.44,level,level+.87,WHITE)
    wall(concrete,LENGTH,0,14.18,level,level+3.06,CHALK)
    strip(concrete,LENGTH,0,end,level-.54,BACK,level-.32,SHADOW)
    wall(concrete,LENGTH,0,BACK,level-.32,level,STONE)
    rail(0,LENGTH,BACK,level)
    for k in range(30):
        l,r = k*LENGTH/30,(k+1)*LENGTH/30
        metal.quad(top(l,EAVE),top(r,EAVE),top(r,BACK),top(l,BACK),
                   "#e2e3df" if k%2 else "#d7d9d6")
        metal.beam(top(l,EAVE),top(l,BACK),.065,CHALK,.09)
        front,back = top(l,EAVE),top(l,BACK)
        front_r,back_r = top(r,EAVE),top(r,BACK)
        metal.quad((*front[:2],front[2]-.60),(*back[:2],back[2]-.22),
                   (*back_r[:2],back_r[2]-.22),(*front_r[:2],front_r[2]-.60),SHADOW)
        for y,thickness in ((EAVE,.60),(BACK,.22)):
            p,q = top(l,y),top(r,y)
            if y==BACK:
                p,q = q,p
            metal.quad((*p[:2],p[2]-thickness),(*q[:2],q[2]-thickness),q,p,WHITE)
        for j in range(3):
            a,b = l+j*(r-l)/3,l+(j+1)*(r-l)/3
            tint = ("#233947","#334b56","#2a414f","#425b67")[(k+j)%4]
            wall(glass,a,b,11.44,level+.87,level+2.64,tint)
            lo,hi = top(a,11.44),top(b,11.44)
            metal.quad(pt(a,11.44,level+2.64),pt(b,11.44,level+2.64),hi,lo,"#687987")
            metal.beam(pt(a,11.405,level+.81),lo,.15 if j==0 else .058,BLUE)
        metal.beam(pt(l,11.42,level+.87),pt(r,11.42,level+.87),.084,BLUE)
        if k:
            metal.beam(pt(l,14.3,-1.7),pt(l,14.3,level),.34,STONE)
        metal.beam(pt(l,10.5,level-.92),pt(l,15.74,level-.45),.28,STONE,.37)
        wall(metal,l+.5,l+1.51,14.225,level,level+2.35,BLUE)
        wall(metal,l+.3,r-.3,10.67,-1.8,2.95,"#566979" if k%3 else BLUE)

    for x in (0.,LENGTH):
        # Exposed flanks of the stairs, gallery slab and independent taper.
        def side(batch,a,b,h0,h1,h2,h3,tint,offset=0):
            u = x+(offset if x else -offset)
            q = [pt(u,a,h0),pt(u,b,h1),pt(u,b,h2),pt(u,a,h3)]
            batch.quad(*(q if x else q[::-1]),tint)
        side(concrete,.06,FRONT,-1.9,-1.9,apron,apron,WHITE)
        side(concrete,FRONT,10.6,-1.9,-1.9,level-.77,apron-.38,CHALK)
        side(concrete,FRONT,end,apron-.38,level-.68,level-rise/2,apron,STONE)
        side(metal,6.8,10.55,-1.9,-1.9,3.0,3.0,BLUE,.032)
        side(concrete,end,BACK,level-.54,level-.32,level,level,WHITE)
        side(concrete,11.44,14.18,level,level,level+3.11,level+3.11,WHITE)
        p,q = top(x,EAVE),top(x,BACK)
        metal.quad((*p[:2],p[2]-.6),(*q[:2],q[2]-.22),q,p,WHITE)
        metal.beam(pt(x,14.3,-1.7),pt(x,14.3,level),.34,STONE)

    footprint = shp.convex_hull(shp.MultiPoint([point[:2] for g in groups for point in g.verts]))
    gap = footprint.distance(site.track)
    if gap<15.5 or footprint.intersects(site.reserved):
        raise ValueError("Jerez stand encroaches on the start straight")
    stats["standFootprints"] = stats.get("standFootprints",0)+1
    stats["jerezStands"] = dict(stands=ids,rows=ROWS,seats=seats*ROWS*SECTORS,
        galleryBays=30,frontM=round(LENGTH,2),roofDepthM=round(BACK-EAVE,2),
        datumM=site.site["heightBase"],bank=bank,roof=roof,rowRiseM=rise,
        clearanceM=round(clearance,3),centerlineGapM=round(gap,3),
        source=CREDIT,sources=SOURCES,license=LICENSE,triangles=sum(len(g.tris)//3 for g in groups),
        limitations="Surveyed deck and roof planes. Estimated seats, aisles, glazing, supports and finishes.")
    return [g.finish(site,layer) for g in groups]

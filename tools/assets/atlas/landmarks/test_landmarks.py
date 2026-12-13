"""RF-3D-03 RNF-05/07 §7.2. Native Blender QA, outputs only in ignored cache.

blender -b -t 3 --factory-startup --python-exit-code 1 --python test_landmarks.py -- 3 81
Optional flags after the separator are --ground, --render and --kind=wheel.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import bpy
import mathutils
from atlasgeo import CACHE, Venue, np, math, load
from landmarks import build, records, footprints, crossings, CATALOG
from landmarks.geometry import frame
from scipy.spatial import cKDTree


def render(site,collection):
    scene=bpy.context.scene
    record=records(site)[0]
    px,pz=site.local([record["lon"],record["lat"]])
    py=float(site.height((px,pz)))
    height=record["heightM"]
    focus=mathutils.Vector((px,-pz,py+height*.48))
    angle=math.radians(record["headingDeg"])
    span=max(record["widthM"],record["depthM"],height)
    if record["kind"]=="video":
        span=57
        focus.z=py+37
    if record["kind"]=="tower":
        span=105
        focus.y+=9
    camera=bpy.data.cameras.new("Landmark preview")
    camera.type="ORTHO"
    camera.ortho_scale=span*1.63
    camera.clip_end=1600
    obj=bpy.data.objects.new(camera.name,camera)
    scene.collection.objects.link(obj)
    scene.camera=obj
    bearing=angle+(1.11 if record["kind"] in ("wheel","tower","video","saucer","pressbox","bull","residence","club") else -1.11)
    obj.location=focus+mathutils.Vector((math.sin(bearing)*span*2,math.cos(bearing)*span*2,span*.58))
    obj.rotation_euler=(focus-obj.location).to_track_quat("-Z","Y").to_euler()
    data=bpy.data.lights.new("Morning",type="SUN")
    sun=bpy.data.objects.new("Sun",data)
    scene.collection.objects.link(sun)
    sun.rotation_euler=(.42,-.8,1.94)
    data.energy=3
    data.angle=.12
    scene.world=bpy.data.worlds.new("Sky")
    if scene.world.node_tree is None:
        scene.world.use_nodes=True
    bg=scene.world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value=(.51,.64,.76,1)
    bg.inputs[1].default_value=.93
    scene.render.engine="CYCLES"
    scene.cycles.samples=6
    scene.cycles.max_bounces=2
    scene.cycles.use_denoising=False
    scene.render.resolution_x=720
    scene.render.resolution_y=502
    scene.render.resolution_percentage=100
    scene.render.filepath=str(site.path/"preview.png")
    bpy.ops.render.render(write_still=True)


def check(i,flags):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    site=Venue(i)
    if "--ground" in flags or "--stands" in flags:
        from earthwork import Ground
        site.ground=Ground(site)
        site.height=site.ground.height
    site.path=CACHE/"atlas-landmarks"/"test"/str(i)
    site.path.mkdir(parents=True,exist_ok=True)
    collection=bpy.data.collections.new("Landmarks")
    bpy.context.scene.collection.children.link(collection)
    if flags.get("kind"):
        CATALOG[str(i)]=[r for r in records(site) if r["kind"]==flags["kind"]]
    if not records(site):
        return
    for polygon in footprints(site)+crossings(site):
        assert polygon.area>1 and polygon.is_valid and site.window.contains(polygon),i
    for span in crossings(site):
        assert site.track.intersects(span),(i,span)
    stats={}
    meshes=build(site,collection,stats)
    assert stats["landmarks"]==len(records(site)) and meshes
    frames=site.frames
    tree=cKDTree(frames[:,:2])
    count=0
    degenerate=0
    intrusion=0
    for m in meshes:
        name=m["name"]
        assert bpy.data.objects[name].data.validate(verbose=False)==False
        def data(ext,dtype="<f4"):
            values=np.fromfile(site.path/(name+"."+ext),dtype)
            assert np.isfinite(values).all(),(i,name,ext)
            return values
        p=data("position").reshape(-1,3)
        idx=data("index","<u4").reshape(-1,3)
        normals=data("normal").reshape(-1,3)
        colors=data("color").reshape(-1,3)
        assert len(p)==len(normals)==len(colors)==m["vertices"]
        assert len(idx)==m["triangles"] and idx.max()<len(p)
        if m["map"]:
            assert len(data("uv"))==len(p)*2 and (site.path/m["map"]).stat().st_size>1000
        a,b,c=(p[idx[:,j]] for j in range(3))
        area=np.linalg.norm(np.cross(b-a,c-a),axis=1)*.5
        degenerate+=int((area<1e-7).sum())
        coords=np.concatenate([p,(a+b+c)/3,(a+b)/2,(b+c)/2,(c+a)/2])
        d,k=tree.query(coords[:,[0,2]])
        delta=coords[:,1]-frames[k,2]
        bad=(d<site.width/2-.05)&(delta<4.65)&(delta>-.7)
        if bad.any():
            intrusion+=int(bad.sum())
            print("ROAD",i,name,bad.sum(),coords[bad][:3].round(2).tolist(),flush=True)
        count+=len(idx)
    print("QA",i,stats["landmarks"],"structures",len(meshes),"materials",count,"triangles",
          degenerate,"degenerate",intrusion,"road conflicts",flush=True)
    if "--stands" in flags:
        import stands
        sections,crowd=stands.build(site,collection,stats)
        assert sections and crowd and stats["modelledSeats"]>0
        print("Rows",i,stats["sectors"],"sectors",stats["modelledSeats"],"seats",flush=True)
        for record in stats["landmarkSources"]:
            if not record.get("aboveStand"):
                continue
            center,axis,side=frame(site,record)
            rear=np.array([[p["b"][key] for key in ("x","z","y")] for row in crowd for p in row["slices"]])
            along=(rear[:,:2]-center)@axis
            offset=(rear[:,:2]-center)@side-record["depthM"]/2
            near=(abs(along)<record["widthM"]*.49)&(offset>-record["depthM"])&(offset<19)
            if near.any():
                hit=offset[near]
                clear=record["datumM"]+record["baseM"]-rear[near,2]
                print("Tier",i,record["design"],"setback",hit.min().round(1),np.median(hit).round(1),
                      "clearance",clear.min().round(1),np.median(clear).round(1),flush=True)
                if "--strict" in flags:
                    assert clear.min()>=0,(i,record["design"],"covered by stand")
                if hit.min()<-.3:
                    selected=[p for row in crowd for p in row["slices"]]
                    for j in np.nonzero(near&(offset<-.3))[0][:4]:
                        print("Check",i,selected[j],flush=True)
                    if "--strict" in flags:
                        raise AssertionError((i,record["design"],"stand overlap"))
    if "--render" in flags:
        render(site,collection)
    return degenerate+intrusion


flags={}
ids=[]
for arg in sys.argv[sys.argv.index("--")+1:]:
    if arg.startswith("--kind="):
        flags["kind"]=arg.split("=",1)[1]
    elif arg.startswith("--"):
        flags[arg]=True
    else:
        ids.append(int(arg))
if "--preview" in flags:
    CATALOG.clear()
    CATALOG.update(load(CACHE/"atlas-landmarks"/"catalog.json"))
failed=0
for number in ids or sorted(map(int,CATALOG)):
    failed+=check(number,flags) or 0
assert not failed,failed

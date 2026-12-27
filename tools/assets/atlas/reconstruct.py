"""SRS §7.2 RF-3D-01/02/03/04 RNF-02/03/04/05. Blender-native site masters.
blender -b -t 3 --factory-startup --python-exit-code 1 --python reconstruct.py -- 1 69
"""
import sys
import time
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import bpy
import mathutils
from atlasgeo import HERE, STAGE, CACHE, Venue, np, math, sys, load, save, selection, json
from blender_mesh import create_object
from survey import sources,digest
import architecture
import distance
import landmarks
import aprons
import roadside
import stands as seating
from earthwork import Ground


VERSION="survey-5"
ROOT=STAGE/"blend"
ROOT.mkdir(exist_ok=True)


def collection(label):
    coll = bpy.data.collections.new(label)
    bpy.context.scene.collection.children.link(coll)
    return coll


def instantiate(site,desc,prototypes,plantation):
    name = desc["name"]
    src = bpy.data.objects[name]
    for owner in list(src.users_collection):
        owner.objects.unlink(src)
    prototypes.objects.link(src)
    src.hide_render = True
    src.hide_set(True)
    rows = np.fromfile(site.path / (name+".instances"),"<f4").reshape(-1,10)
    if len(rows) != desc["count"]:
        raise ValueError(f"{site.id} {name} bad instance data")
    rows[:,2] += site.tree_offsets[name]
    points = bpy.data.meshes.new(name+" positions")
    points.vertices.add(len(rows))
    points.vertices.foreach_set("co",np.ascontiguousarray(rows[:,:3]).ravel())
    points.update()
    name2 = name+" distribution"
    obj = bpy.data.objects.new(name2,points)
    plantation.objects.link(obj)
    group = bpy.data.node_groups.new(name2,"GeometryNodeTree")
    group.interface.new_socket(name="Geometry",in_out="INPUT",socket_type="NodeSocketGeometry")
    group.interface.new_socket(name="Geometry",in_out="OUTPUT",socket_type="NodeSocketGeometry")
    def add(kind,x,y):
        node = group.nodes.new(kind)
        node.location = (x,y)
        return node
    source = add("NodeGroupInput",-420,220)
    result = add("NodeGroupOutput",350,220)
    instance = add("GeometryNodeInstanceOnPoints",75,220)
    info = add("GeometryNodeObjectInfo",-420,90)
    info.inputs["Object"].default_value = src
    connect = group.links.new
    connect(source.outputs[0],instance.inputs["Points"])
    connect(info.outputs["Geometry"],instance.inputs["Instance"])
    connect(instance.outputs["Instances"],result.inputs[0])
    for key,offset,y in (("Rotation",3,-260),("Scale",6,-430)):
        attribute = points.attributes.new(name=key,type="FLOAT_VECTOR",domain="POINT")
        attribute.data.foreach_set("vector",np.ascontiguousarray(rows[:,offset:offset+3]).ravel())
        attr = add("GeometryNodeInputNamedAttribute",-420,y)
        attr.data_type = "FLOAT_VECTOR"
        attr.inputs["Name"].default_value = key
        connect(attr.outputs["Attribute"],instance.inputs[key])
    if desc["colour"]:
        color = points.color_attributes.new(name="Canopy",type="FLOAT_COLOR",domain="POINT")
        rgba = np.ones((len(rows),4),dtype="f4")
        rgba[:,:3] = np.fromfile(site.path/(name+".colors"),"<f4").reshape(-1,3)
        color.data.foreach_set("color",rgba.ravel())
        mat = src.data.materials[0]
        tree = mat.node_tree
        base = next(n for n in tree.nodes if n.type=="BSDF_PRINCIPLED").inputs["Base Color"]
        tint = tree.nodes.new("ShaderNodeAttribute")
        tint.attribute_type = "INSTANCER"
        tint.attribute_name = "Canopy"
        tint.location = (-820,-250)
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1
        mix.location = (-360,100)
        if base.links:
            tree.links.new(base.links[0].from_socket,mix.inputs[1])
        else:
            mix.inputs[1].default_value = base.default_value
        tree.links.new(tint.outputs["Color"],mix.inputs[2])
        tree.links.new(mix.outputs[0],base)
    obj.modifiers.new(name="Mapped positions",type="NODES").node_group = group


def surface(site,layer,stats):
    coords = np.column_stack((site.ground.xz,site.ground.h))
    triangles = site.ground.triangles
    common = dict(image="ortho.png",shadow=False,smooth=True,group="road")
    terrain = create_object(site,layer,"atlas-terrain",coords,triangles,uv=site.uv(coords[:,:2]),**common)
    points = np.fromfile(site.path/"verge.f32","<f4").reshape(-1,3)[:,[0,2,1]]
    triangles = np.fromfile(site.path/"verge.u32","<u4").reshape(-1,3)
    # The shared strip is four vertices per side of each cross-section.
    length = len(site.ribbons)
    for k in (0,1):
        ids = np.arange(k*4*length+3,(k+1)*4*length,4)
        connect = ids[site.ribbons[:,8]<.1]
        points[connect,2] = site.height(points[connect,:2])-.035
    # Right and left strips are authored from the edge outwards; flip the
    # latter so both receive light from the sky.
    a,b,c = points[triangles[:,0],:2],points[triangles[:,1],:2],points[triangles[:,2],:2]
    flip = (b[:,0]-a[:,0])*(c[:,1]-a[:,1]) > (b[:,1]-a[:,1])*(c[:,0]-a[:,0])
    triangles[flip] = triangles[flip,::-1]
    verge = aprons.build(site,layer,points,triangles,stats)
    from water import surface as hydro
    return [terrain,distance.build(site,layer,stats),*verge,hydro.build(site,layer,stats)]


def studio(site):
    coll=collection("90 · Cameras and sun")
    scene=bpy.context.scene
    scene.unit_settings.system="METRIC"
    scene.unit_settings.scale_length=1
    scene.world=bpy.data.worlds.new("OverCut daylight")
    scene.world.use_nodes=True
    sky=scene.world.node_tree.nodes.get("Background")
    # Use physical atmospheric scattering and one soft solar shadow. The
    # native studio is for review. The game supplies its own race weather.
    sky.inputs["Strength"].default_value=.28
    atmosphere=scene.world.node_tree.nodes.new("ShaderNodeTexSky")
    atmosphere.location=(-490,200)
    atmosphere.sun_disc=False
    atmosphere.sun_elevation=.77
    atmosphere.sun_rotation=.78 if site.lat>0 else 3.92
    atmosphere.altitude=max(1.,site.site["heightBase"]+1.)
    atmosphere.aerosol_density=1.15
    scene.world.node_tree.links.new(atmosphere.outputs[0],sky.inputs["Color"])
    sun=bpy.data.lights.new("Daylight","SUN")
    sun.energy=1.16 if site.id==74 else 4.05
    sun.angle=.028
    sun.color=(1,.936,.847)
    obj=bpy.data.objects.new("Sun",sun)
    coll.objects.link(obj)
    obj.rotation_euler=(.72,.35,.27 if site.lat>0 else 3.41)
    scene.view_settings.look="AgX - Medium High Contrast"
    def camera(name,eye,target,lens):
        data=bpy.data.cameras.new(name)
        data.lens=lens
        data.clip_start=.35
        data.clip_end=max(6000,site.size*5)
        obj=bpy.data.objects.new(name,data)
        coll.objects.link(obj)
        obj.location=eye
        obj.rotation_euler=(mathutils.Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()
        return obj
    x,z,y,nx,nz=site.frames[0,:5]
    overview=site.frames[:,:3]
    x0,z0,y0=(overview.min(axis=0)+overview.max(axis=0))/2
    radius=max(np.ptp(overview[:,0]),np.ptp(overview[:,1]))
    camera("Overview",(x0+.29*radius,-z0-1.10*radius,y0+1.23*radius),(x0,-z0,y0),32)
    import cameras
    sightlines=cameras.arrange(site,scene,camera)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=="VIEW_3D":
                for space in area.spaces:
                    if space.type=="VIEW_3D":
                        space.clip_end=max(10000,site.size*4)
                        space.region_3d.view_distance=radius
                        space.region_3d.view_location=(x0,-z0,y0)
                        space.shading.color_type="TEXTURE"
                        space.overlay.show_overlays=False
    return sightlines


def construct(number):
    t0=time.monotonic()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    bpy.context.preferences.filepaths.file_preview_type="NONE"
    site=Venue(number)
    site.verify()
    foundation=site.path / "foundation.glb"
    inputs=load(site.path/"inputs.json")
    survey=load(site.path/"survey.json")
    if inputs["sha256"]!=digest(foundation) or inputs["sources"]!=sources(site):
        raise ValueError(f"Stale foundation {number} — rebuild survey and inputs")
    assert bpy.ops.import_scene.gltf(filepath=str(foundation),import_pack_images=True)=={"FINISHED"}
    scene=bpy.context.scene
    scene.name=f"{number:03} · "+site.site["name"]
    scene["origin_wgs84"]=[site.lon,site.lat]
    scene["height_base_m"]=site.site["heightBase"]
    scene["atlas_id"]=number
    scene["version"]=VERSION
    scene["geometry_source"]=site.site["geometrySource"]
    scene["terrain_source"]=site.site["elevationSource"]
    scene["photo_source"]=survey["source"]
    scene["attribution"]="See Sources — OverCut in Text Editor"
    from pit.deck import Lane
    site.pit=Lane(site) if site.site["closed"] else None
    import trackside
    from trackside import evidence
    laser = evidence.apply(site)
    from pit import service
    service.clear(site)
    # The graded platform reaches the wall, so survey the corridor first.
    site.dress = trackside.prepare(site,survey["trees"])
    site.ground=Ground(site)
    if number in (106,116) or site.site.get("crossing"):
        import bridges
        bridges.carve(site)
    site.height=site.ground.height
    trees = survey["trees"]
    corrected=site.height(np.array([t[:2] for t in trees])) if trees else np.zeros(0)
    corrected.astype("<f4").tofile(site.path/"canopy.f32")
    offsets=corrected-np.array([t[2] for t in trees])
    site.tree_offsets={"atlas-trunks":offsets}
    for species in ("broad","conifer","palm"):
        site.tree_offsets["atlas-"+species]=offsets[[i for i,t in enumerate(trees) if t[5]==species]]
    prototypes=collection("80 · Tree prototypes")
    canopy=collection("50 · Mapped canopy")
    for desc in inputs["transfers"]:
        instantiate(site,desc,prototypes,canopy)
    stats = dict(trees=len(survey["trees"]),vegetation=survey["treeCounts"],photo=survey["source"],
                 laserWallM=round(laser),photoStepM=survey["sampleM"],lakes=len(site.ground.ponds),laserTreeHeights=survey["laserTreeHeights"],
                 sourceSamples=int(site.ground.raw.size),reliefVertices=len(site.ground.xz),
                 minimumClearanceM=round(site.ground.clearance,4),
                 minimumApronClearanceM=round(site.ground.apron_clearance,4))
    meshes = surface(site,collection("01 · Survey surface"),stats)
    from context import district
    meshes.extend(district.build(site,collection("02 · District and skyline"),stats))
    # A measured street course brings its own module of facilities.
    site.city = None
    if site.surveyed is not None:
        import importlib
        if (HERE/f"venues/city/c{number:03}.py").exists():
            site.city = importlib.import_module(f"venues.city.c{number:03}")
            if hasattr(site.city,"prepare"):
                site.city.prepare(site)
            own = getattr(site.city,"OWN",())
            site.context["features"] = [f for f in site.context["features"] if f.get("source")!="fieldwork"
                or f["name"] not in own and f["surveyed"] not in own]
    old = site.surveyed is None
    if number in (6,8) and old:
        from venues import sa
        sa.prepare(site)
    elif number==3:
        from venues import lemans
        lemans.prepare(site)
    elif number==9:
        from venues import mexico
        mexico.prepare(site)
    elif number==31:
        from venues import jerez, jerez_stands
        jerez.prepare(site)
    elif number==87:
        from venues import spa
        spa.prepare(site)
    elif number in (26,139,140):
        from venues import spectator_sites
        spectator_sites.prepare(site)
    elif number==98:
        from venues import montreal
        montreal.prepare(site)
    if number==155 and old:
        from venues import flyer
        flyer.prepare(site)
    pit_detail = None
    if number in (10,14,17,30,92,140):
        from venues import open_pits as pit_detail
    elif number in (20,26,36,73,124):
        from venues import east_pits as pit_detail
    elif number in (153,154,155,156,157,160) and old:
        from venues import gp_stands as pit_detail
    if pit_detail:
        pit_detail.prepare(site)
    if site.dress:
        site.dress.fronts()
    meshes.extend(architecture.build(site,collection("20 · Buildings and pit lane"),stats))
    if number==116:
        from periods import oran
        meshes.extend(oran.build(site,collection("23 · Oran Park paddock"),stats))
    import pavilions
    if number in (43,74):
        meshes.extend(pavilions.build(site,collection("22 · Event pavilion"),stats))
    meshes.extend(landmarks.build(site,collection("21 · Landmarks and race control"),stats))
    if number==155 and old:
        meshes.extend(flyer.build(site,collection("22 · Singapore Flyer"),stats))
    if number==31:
        jerez_stands.prepare(site)
    grandstands,stands = seating.build(site,collection("30 · Grandstands"),stats)
    meshes.extend(grandstands)
    if site.surveyed is not None:
        from venues import city
        meshes.extend(city.generic(site,collection("23 · Bridges and cranes"),stats))
    if site.city:
        meshes.extend(site.city.build(site,collection("24 · Event facilities"),stats,stands))
    if number in (6,8) and old:
        meshes.extend(sa.build(site,collection("24 · South Australia"),stats,stands))
    elif number==3:
        meshes.extend(lemans.build(site,collection("25 · Le Mans"),stats,stands))
    elif number==9:
        meshes.extend(mexico.build(site,collection("25 · Ciudad de México"),stats,stands))
    elif number==31:
        meshes.extend(jerez.build(site,collection("25 · Jerez paddock"),stats,stands))
        meshes.extend(jerez_stands.build(site,collection("26 · Jerez grandstand"),stats,stands))
    elif number==87:
        meshes.extend(spa.build(site,collection("26 · Spa-Francorchamps"),stats,stands))
    elif number in (26,139,140):
        meshes.extend(spectator_sites.build(site,collection("27 · Surveyed terraces"),stats,stands))
    elif number in (54,55,64,107,141):
        from venues import spectator_sites2
        spectator_sites2.build(site,stats,stands,survey["trees"])
    elif number in (70,94):
        from venues import nuerburgring
        meshes.extend(nuerburgring.build(site,collection("28 · Nürburgring"),stats,stands))
    elif number==37:
        from venues import rudskogen
        meshes.extend(rudskogen.build(site,collection("28 · Rudskogen"),stats))
    elif number in (5,47,75) and old:
        from venues import urban
        meshes.extend(urban.build(site,collection("28 · Event bridges"),stats,stands))
    if pit_detail:
        meshes.extend(pit_detail.build(site,collection("28 · Paddock and race facilities"),stats,stands))
    # Both built grandstands and open spectator areas feed the in-game crowd.
    stats.update(sectors=len(stands),modelledSeats=sum(s["seats"] for s in stands),
                 removedPitCandidates=survey["removedPitCandidates"])
    if number==47 and old:
        from venues import chicago
        meshes.extend(chicago.build(site,collection("29 · Buckingham Fountain"),stats))
    if number==98:
        meshes.extend(montreal.build(site,collection("29 · Île Notre-Dame"),stats))
    meshes.extend(roadside.build(site,collection("40 · Access, barriers and fencing"),stats))
    if site.dress:
        meshes.extend(site.dress.build(collection("44 · Trackside and street fronts"),stats))
    if site.pit:
        meshes.extend(site.pit.build(collection("42 · Pit road"),stats))
        if str(number) in load(HERE/"pit/infield.json"):
            from pit import infield
            meshes.extend(infield.build(site,collection("43 · Infield and pit stations"),stats))
    if number in (106,116) or site.site.get("crossing"):
        meshes.extend(bridges.build(site,collection("41 · Crossovers"),stats))
    stats["boxSetback"] = site.setback
    stats["lidar"] = site.lidar.summary()
    stats["estimatedCanopyHeights"]=survey["estimatedCanopyHeights"]
    stats["photogrammetricTreeHeights"]=survey.get("photogrammetricTreeHeights",0)
    if site.id==116:
        stats["historicSources"]=site.context["historicSources"]
    import finishes
    finishes.detail(site)
    stats["cameras"]=studio(site)
    finishes.daylight(site)
    note=bpy.data.texts.new("Sources — OverCut")
    note.write(json.dumps({"id":number,"name":site.site["name"],"originWgs84":[site.lon,site.lat],
        "axis":"X east, Y north, Z up. Metric local scene reconstructed from georeferenced data.",
        "track":site.site["geometrySource"],"reference":site.site.get("reference"),
        "terrain":site.site["elevationSource"],"photography":site.ortho,"context":site.context["credit"],
        "derived":"Terrain and crossfall from public DEMs. Dimensions and material characteristics not tagged are visual estimates.",
        "lidar":site.lidar.info if site.lidar.present else None,
        "inputs":inputs["sources"],"statistics":stats},indent=2,ensure_ascii=False))
    scene.render.engine="CYCLES"
    scene.cycles.samples=12
    if number==74:
        scene.cycles.transparent_max_bounces=64
    scene.render.resolution_x=1440
    scene.render.resolution_y=810
    scene.render.resolution_percentage=100
    bpy.ops.object.select_all(action="DESELECT")
    path=ROOT/f"{number:03}.blend"
    if bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True,relative_remap=True)!={"FINISHED"}:
        raise IOError(str(path))
    save(site.path/"blender.json",dict(version=VERSION,id=number,meshes=[m for m in meshes if m],
         stats=stats,stands=stands,inputs=inputs["sources"],masterSha256=digest(path)))
    print("BUILT",number,round(time.monotonic()-t0,1),len(meshes),path.stat().st_size,flush=True)


if __name__=="__main__":
    for number in selection(sys.argv[sys.argv.index("--")+1:]):
        construct(number)

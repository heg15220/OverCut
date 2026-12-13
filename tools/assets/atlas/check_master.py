"""SRS §7.2 RF-3D-01/02/03 RNF-02/03/04. Reopen each packed Blender scene.

This is independent of the GLB decoder. Check the actual .blend coordinates
and image packing on disk rather than relying on a successful export.
"""
import bpy
import sys
import hashlib
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from atlasgeo import STAGE, selection, np, load, save


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()


def check(number):
    directory=STAGE/"scene"/str(number)
    metadata=load(directory/"blender.json")
    path=STAGE/"blend"/f"{number:03}.blend"
    web=load(directory/"web.json")
    named=Path(web["path"]).name
    browser=STAGE/"web"/named
    master=STAGE/"masters"/named
    if digest(path)!=metadata["masterSha256"] or digest(browser)!=web["sha256"]:
        raise ValueError(f"{number} incorrect file checksum")
    if bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)!={"FINISHED"}:
        raise IOError(str(path))
    scene=bpy.context.scene
    if scene["atlas_id"]!=number or abs(scene.unit_settings.scale_length-1)>.000001:
        raise ValueError(f"{number} wrong scene")
    if "Grid" not in scene.objects or "Overview" not in scene.objects or not scene.camera:
        raise ValueError(f"{number} missing camera")
    if not bpy.data.texts.get("Sources — OverCut"):
        raise ValueError(f"{number} missing attribution")
    images=[im for im in bpy.data.images if im.source=="FILE" and im.users]
    if len(images)<2 or any(im.packed_file is None for im in images):
        raise ValueError(f"{number} unpacked images: {[i.name for i in images if not i.packed_file]}")
    for item in metadata["meshes"]:
        mesh=scene.objects.get(item["name"])
        if not mesh or len(mesh.data.vertices)!=item["vertices"] or len(mesh.data.polygons)!=item["triangles"]:
            raise ValueError(f"{number} missing geometry: {item['name']}")
    from scipy.spatial import cKDTree
    road=[]
    mesh_count=0
    vertices=0
    for obj in scene.objects:
        if obj.type!="MESH":
            continue
        mesh_count+=1
        verts=np.empty(len(obj.data.vertices)*3,"f4")
        obj.data.vertices.foreach_get("co",verts)
        if not np.isfinite(verts).all():
            raise ValueError(f"{number} nonfinite mesh {obj.name}")
        vertices+=len(obj.data.vertices)
        if obj.name in ("atlas-asphalt","atlas-dirt"):
            co=verts.reshape(-1,3)
            matrix=np.asarray(obj.matrix_world)
            world=co@matrix[:3,:3].T+matrix[:3,3]
            road.append(world[:,[0,2,1]]*[1,1,-1])
    points=np.array(load(STAGE/"data"/"atlas"/f"{number}.json")["points"])
    deviation=float(cKDTree(np.concatenate(road)).query(points[:,:3])[0].max())
    if deviation>.01 or web["maxDeviationM"]>.01:
        raise ValueError(f"{number} alignment failure: {deviation}")
    report=dict(id=number,version=metadata["version"],blender=bpy.app.version_string,
        packedImages=len(images),objects=len(scene.objects),meshes=mesh_count,vertices=vertices,
        blendSha=metadata["masterSha256"],webSha=web["sha256"],editableSha=digest(master),
        maxDeviationM=round(deviation,6),webDeviationM=web["maxDeviationM"],samples=len(points))
    save(directory/"checked.json",report)
    print("CHECK",number,mesh_count,len(images),deviation,flush=True)


if __name__=="__main__":
    for number in selection(sys.argv[sys.argv.index("--")+1:]):
        check(number)

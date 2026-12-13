"""RF-3D-02/04, RNF-05/07 §7.2. Non-destructive Blender review QA.

blender -b --factory-startup --python-exit-code 1 --python test_finishes.py -- 8 87 105
"""
import hashlib
import math
from pathlib import Path
import sys

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))


def check(number):
    import bpy
    from mathutils import Vector
    from atlasgeo import STAGE,Venue,np
    import finishes
    site=Venue(number)
    path=STAGE/"blend"/f"{number:03}.blend"
    bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)
    scene=bpy.context.scene
    def signature():
        signature=hashlib.sha256()
        for obj in scene.objects:
            if obj.type!="MESH" or obj.name not in finishes.GROUND:
                continue
            mesh=obj.data
            for field,key,n in [(mesh.vertices,"co",3)]+[(s.data,"uv",2) for s in mesh.uv_layers]:
                data=np.empty(len(field)*n,dtype="f4")
                field.foreach_get(key,data)
                signature.update(data)
        for im in bpy.data.images:
            if im.packed_file:
                signature.update(im.packed_file.data)
        return signature.hexdigest()
    before=signature()
    ground=finishes._ground_group(site)
    # A previous master may still contain the original single overlay.
    for name in sorted(finishes.GROUND):
        obj=scene.objects.get(name)
        if not obj:
            continue
        tree=obj.data.materials[0].node_tree
        bs=next(n for n in tree.nodes if n.type=="BSDF_PRINCIPLED")
        color=bs.inputs["Base Color"]
        if not color.links:
            continue
        old=color.links[0].from_node
        if old.type=="MIX_RGB" and old.blend_type=="OVERLAY":
            tree.links.new(old.inputs[1].links[0].from_socket,color)
        if old.type!="GROUP":
            finishes.land(name,tree,bs,ground)
        node=color.links[0].from_node
        assert node.type=="GROUP"
        assert bs.inputs["Normal"].links[0].from_node==node
        assert sum(n.type=="TEX_NOISE" for n in node.node_tree.nodes)==3
        if name in ("atlas-terrain","atlas-shoulder"):
            assert node.inputs["Survey"].links[0].from_node.type=="TEX_IMAGE"
    sun,=[o for o in scene.objects if o.type=="LIGHT" and o.data.type=="SUN"]
    initial=sun.data.energy
    finishes.daylight(site)
    assert signature()==before
    if number==74:
        assert sun.data.energy==initial
        return
    sky=next(n for n in scene.world.node_tree.nodes if n.type=="TEX_SKY")
    assert not sky.sun_disc
    h,a=sky.sun_elevation,sky.sun_rotation
    vector=Vector((math.cos(h)*math.sin(a),math.cos(h)*math.cos(a),math.sin(h)))
    actual=sun.rotation_euler.to_matrix()@Vector((0,0,1))
    assert (actual-vector).length<1e-5
    print("FINISH",number,before,"altitude",round(math.degrees(h),2),flush=True)


if __name__=="__main__":
    for token in sys.argv[sys.argv.index("--")+1:]:
        check(int(token))

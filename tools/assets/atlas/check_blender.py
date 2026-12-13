"""RF-3D-01/03, RNF-03, SRS §7.2. Smoke-test offline GLB imports in Blender."""
import sys
import json
from pathlib import Path
import bpy

root = Path(__file__).resolve().parents[1] / ".cache" / "atlas-stage" / "masters"
manifest = Path(__file__).resolve().parents[3] / "overcut/frontend/src/modules/overcutManager/data/atlasModels.json"
ids = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
for code in ids or json.loads(manifest.read_bytes())["models"]:
    path = root / Path(json.loads(manifest.read_bytes())["models"][str(code)]["path"]).name
    bpy.ops.wm.read_factory_settings(use_empty=True)
    result = bpy.ops.import_scene.gltf(filepath=str(path), import_pack_images=True)
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    assert result == {"FINISHED"} and len(meshes) > 10, path.name
    assert any(obj.name.startswith("atlas-terrain") for obj in meshes)
    assert any(obj.name.startswith(("atlas-asphalt", "atlas-dirt")) for obj in meshes)
    assert len(bpy.data.images) >= 2
    print("ATLAS_OK", path.name, len(meshes), len(bpy.data.images))

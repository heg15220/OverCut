/** SRS §7.2 RF-3D-02/03/04, RNF-02/03/05/07.
 * Run after compiling 98. Inspect the decoded delivery, including the
 * surrounding TIN and road furniture that do not belong to this module.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshGPUInstancing, EXTMeshoptCompression, KHRTextureBasisu } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";

const stage=fileURLToPath(new URL("../../.cache/atlas-stage/",import.meta.url));
const file=JSON.parse(readFileSync(join(stage,"scene/98/web.json")));
const io=new NodeIO().registerExtensions([EXTMeshGPUInstancing,EXTMeshoptCompression,KHRTextureBasisu])
  .registerDependencies({"meshopt.decoder":MeshoptDecoder});
await MeshoptDecoder.ready;
const root=(await io.read(join(stage,"web",basename(file.path)))).getRoot();
const extra=root.getDefaultScene().getExtras();
const info=extra.construction.montreal;
const named=new Map(root.listNodes().map(node=>[node.getName(),node]));
function geometry(name) {
  const mesh=named.get("atlas-"+name)?.getMesh();
  assert.ok(mesh,"Missing "+name);
  const [prim]=mesh.listPrimitives();
  return {p:prim.getAttribute("POSITION").getArray(),index:prim.getIndices().getArray(),
    normal:prim.getAttribute("NORMAL").getArray(),uv:prim.getAttribute("TEXCOORD_0")?.getArray(),
    texture:prim.getMaterial().getBaseColorTexture()};
}

test("RF-3D-02/03/04 Montréal · skyline and surveyed spans",()=>{
  assert.equal(extra.atlasId,98);
  assert.equal(info.footprints,3);
  assert.equal(info.radius,38.1);
  assert.equal(Object.keys(info.bridgesM).length,5);
  assert.ok(info.shellEdges>1900);
  let faces=0;
  for (const part of ["stone","steel","glass","biosphere","deck"]) {
    const {p,index}=geometry("montreal-"+part);
    assert.ok(p.every(Number.isFinite));
    faces+=index.length/3;
    let top=-Infinity;
    for(let i=0;i<p.length;i+=3) top=Math.max(top,p[i+1]);
    if (part==="biosphere") assert.ok(top>62 && top<63);
    if (part==="steel") assert.ok(top>59 && top<61);
  }
  assert.equal(faces,info.triangles);
  assert.ok(faces<80000);
});

test("RNF-02/03/07 Montréal · unobstructed racing surface",()=>{
  const {frames}=JSON.parse(readFileSync(join(stage,"scene/98/frames.json")));
  for (const part of ["stone","steel","deck"]) {
    const {p}=geometry("montreal-"+part);
    for(let i=0;i<p.length;i+=3) {
      const x=p[i],z=p[i+2];
      if (x < -595 || x > -440 || z < -960 || z > -715) continue;
      for(const row of frames) {
        if(Math.hypot(x-row[0],z-row[1])<10.25) {
          assert.ok(p[i+1]-row[2]>4.55,"Low corridor "+[part,x,z,p[i+1]]);
        }
      }
    }
  }
});

/** SRS §7.2 RF-3D-02/03/04, RNF-02/03/05. Run after staging IDs 6 and 8.
 * Decode the Web GLBs, including their numbered signs and seat geometry.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshGPUInstancing, EXTMeshoptCompression, KHRTextureBasisu } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";

const stage = fileURLToPath(new URL("../../.cache/atlas-stage/", import.meta.url));
const json = path => JSON.parse(readFileSync(path));
const io = new NodeIO().registerExtensions([EXTMeshGPUInstancing, EXTMeshoptCompression, KHRTextureBasisu])
  .registerDependencies({"meshopt.decoder": MeshoptDecoder});
await MeshoptDecoder.ready;

// The bottom five rows of the material atlas contain 40 enamel numerals.
// Identify each plaque from its two UV triangles, independently of vertex order.
function checkSigns(prim, frame, expected, direction) {
  const pos = prim.getAttribute("POSITION").getArray();
  const uv = prim.getAttribute("TEXCOORD_0").getArray();
  const indices = prim.getIndices().getArray();
  const xs = new Map();
  for (let k=0; k<indices.length; k+=3) {
    let u=0, v=0, station=0;
    for (const i of indices.subarray(k,k+3)) {
      u += uv[2*i]/3;
      v += uv[2*i+1]/3;
      station += ((pos[3*i]-frame[0])*frame[4]-(pos[3*i+2]-frame[1])*frame[3])/3;
    }
    if (v*1024<576) continue;
    const slot = 1+Math.floor(u*8)+8*Math.floor((v*1024-576)/88);
    if (!xs.has(slot)) xs.set(slot,[]);
    xs.get(slot).push(direction*station);
  }
  assert.equal(xs.size,expected);
  const average = slot => {
    const pair = xs.get(slot);
    assert.equal(pair?.length,2,"Missing or duplicate pit plaque "+slot);
    return (pair[0]+pair[1])/2;
  };
  for (let i=2;i<=expected;i++) {
    const pitch = average(i)-average(i-1);
    // Keep service breaks and the drivers' briefing block in the correct
    // order from the north end of The Bend to the race control suite.
    const [lo,hi] = expected===40 ? [4,6] : i===22 ? [40,51] : i===15 || i===27 ? [10,14] : [5,7];
    assert.ok(pitch>=lo && pitch<=hi,"Incorrect spacing before #"+i+" ("+pitch+" m)");
  }
}

for (const id of [6,8]) test("RF-3D-02/03 §7.2 pit lane "+id,async () => {
  const dir=join(stage,"scene",String(id));
  const file=json(join(dir,"web.json"));
  const root=(await io.read(join(stage,"web",basename(file.path)))).getRoot();
  const extras=root.getDefaultScene().getExtras();
  assert.equal(extras.atlasId,id);
  const info=extras.construction.southAustralia;
  const expected=id===6 ? 40 : 34;
  assert.equal(info.garageOpenings,expected);
  assert.equal(info.registeredStands,id===6 ? 5 : 3);
  assert.ok(info.sources.length>=4 && info.limitations);
  assert.ok(id===6 ? info.projectedShadeM2>4000 : info.projectedShadeM2===0);
  const nodes=root.listNodes().filter(node=>node.getName().startsWith("atlas-sa-"));
  const parts=new Map(nodes.map(node=>[node.getName().slice(9),node.getMesh().listPrimitives()[0]]));
  assert.equal(nodes.length,8);
  assert.ok(parts.has(id===6 ? "membrane" : "cladding"));
  assert.ok(parts.get("chairs").getIndices().getCount()>10000);
  assert.ok(parts.get("paddock").getMaterial().getBaseColorTexture());
  let triangles=0;
  for (const part of parts.values()) {
    const points=part.getAttribute("POSITION").getArray();
    const indices=part.getIndices().getArray();
    assert.ok(points.every(Number.isFinite));
    triangles+=indices.length/3;
    for(let i=0;i<indices.length;i+=3) {
      const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
      const x=points[b]-points[a],y=points[b+1]-points[a+1],z=points[b+2]-points[a+2];
      const u=points[c]-points[a],v=points[c+1]-points[a+1],w=points[c+2]-points[a+2];
      assert.ok(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)>1e-6);
    }
  }
  assert.equal(triangles,info.triangles);
  checkSigns(parts.get("enamel"),json(join(dir,"frames.json")).frames[0],expected,id===6 ? 1 : -1);
});

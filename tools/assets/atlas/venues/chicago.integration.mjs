/** SRS §7.2 RF-3D-02/03/04, RNF-02/03/05/07.
 * Run after compiling 47. Inspect the decoded delivery, including the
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
const file=JSON.parse(readFileSync(join(stage,"scene/47/web.json")));
const io=new NodeIO().registerExtensions([EXTMeshGPUInstancing,EXTMeshoptCompression,KHRTextureBasisu])
  .registerDependencies({"meshopt.decoder":MeshoptDecoder});
await MeshoptDecoder.ready;
const root=(await io.read(join(stage,"web",basename(file.path)))).getRoot();
const extra=root.getDefaultScene().getExtras();
const info=extra.construction.buckingham;
const named=new Map(root.listNodes().map(node=>[node.getName(),node]));
function geometry(name) {
  const mesh=named.get("atlas-"+name)?.getMesh();
  assert.ok(mesh,"Missing "+name);
  const [prim]=mesh.listPrimitives();
  return {p:prim.getAttribute("POSITION").getArray(),index:prim.getIndices().getArray(),
    normal:prim.getAttribute("NORMAL").getArray(),uv:prim.getAttribute("TEXCOORD_0")?.getArray(),
    texture:prim.getMaterial().getBaseColorTexture()};
}

const cx=133.75,cz=3.46;
function visit(p,fn) {
  for (let k=0;k<p.length;k+=3) fn(p[k]-cx,p[k+1],p[k+2]-cz,k);
}

test("RF-3D-02/03 Chicago · four registered levels, no lake or retaining wall duplicates",()=>{
  assert.equal(extra.atlasId,47);
  assert.deepEqual(info.center,[cx,cz]);
  assert.deepEqual(info.poolDiametersM,[85.344,31.3944,18.288,7.3152]);
  assert.ok(info.poolTerrainClearanceM>.04);
  const {p,normal}=geometry("chicago-water");
  const levels=info.levelsM;
  assert.equal(levels.length,4);
  const radii=[0,0,0,0];
  visit(p,(x,y,z,k)=>{
    const tier=levels.findIndex(h=>Math.abs(h-y)<.003);
    assert.ok(tier>=0,"Non-level surface");
    assert.ok(normal[k+1]>.99,"Pool inverted");
    radii[tier]=Math.max(radii[tier],Math.hypot(x,z));
  });
  assert.ok(Math.abs(levels[3]-levels[0]-7.62)<.002);
  for (let i=0;i<4;i++) {
    // Measured diameters include the rolled stone edge.
    const inset=info.poolDiametersM[i]/2-radii[i];
    assert.ok(inset>.12 && inset<.65,"Check lip "+[i,inset]);
  }
  for(const name of ["water","concrete","terrain"]) {
    visit(geometry(name).p,(x,y,z)=>{
      if (Math.hypot(x,z)>38) return;
      assert.equal(name,"terrain","Nested generic "+name);
      assert.ok(y<levels[0]-.02,"Ground projects through lower pool");
    });
  }
  const translations=named.get("atlas-trunks").getExtension("EXT_mesh_gpu_instancing")
    .getAttribute("TRANSLATION").getArray();
  visit(translations,(x,_,z)=>assert.ok(Math.hypot(x,z)>40,"Tree inside fountain"));
});

test("RF-3D-04 Chicago · diagonal bronzes and major display",()=>{
  assert.deepEqual(info.jets,{geyser:1,crown:34,consoles:34,arcs:36,horses:8,isolated:20});
  assert.equal(info.horsePairs,4);
  const left=[0,0,0,0],right=[0,0,0,0];
  visit(geometry("chicago-bronze").p,(x,y,z)=>{
    if (y<info.levelsM[0]+1.78) return;
    for (let i=0;i<4;i++) {
      const a=info.azimuthRad+(i+.5)*Math.PI/2;
      const along=x*Math.cos(a)+z*Math.sin(a),across=z*Math.cos(a)-x*Math.sin(a);
      if (along>25 && along<28 && Math.abs(across)>.6 && Math.abs(across)<1.6) {
        (across>0?right:left)[i]++;
      }
    }
  });
  for (const n of [...left,...right]) assert.ok(n>12,"Missing raised head");
  let peak=-Infinity;
  visit(geometry("chicago-foam").p,(x,y,z)=>{
    if (y>18) assert.ok(Math.hypot(x,z)<5.5,"Escaped spray");
    peak=Math.max(peak,y);
  });
  assert.ok(Math.abs(peak-info.levelsM[0]-45.72)<.06);
});

test("RNF-02/03/05/07 Chicago · finite four-pass geometry, shared stone and bronze map",()=>{
  let count=0,tile;
  for (const part of ["stone","bronze","water","foam"]) {
    const {p,index,normal,texture,uv}=geometry("chicago-"+part);
    count+=index.length/3;
    assert.ok(p.every(Number.isFinite) && normal.every(Number.isFinite));
    if (part==="stone" || part==="bronze") {
      assert.equal(texture?.getMimeType(),"image/ktx2");
      assert.ok(uv.every(Number.isFinite));
      if (tile) assert.equal(tile,texture);
      tile=texture;
    }
    visit(p,(x,_,z)=>assert.ok(Math.hypot(x,z)<44,"Beyond measured pool"));
    for (let k=0;k<index.length;k+=3) {
      const a=3*index[k],b=3*index[k+1],c=3*index[k+2];
      const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2];
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
      assert.ok(Math.hypot(dy*w-dz*v,dz*u-dx*w,dx*v-dy*u)>1e-6,"Collapsed face "+part);
    }
  }
  assert.equal(count,info.triangles);
  assert.ok(count<60000);
});

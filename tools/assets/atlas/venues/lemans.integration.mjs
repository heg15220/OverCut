/** SRS §7.2 RF-3D-02/03/04, RNF-02/03/05. Run after staging ID 3.
 * Inspect the delivered meshopt GLB and the actual crowd slices directly.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshGPUInstancing, EXTMeshoptCompression, KHRTextureBasisu } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";

const stage = fileURLToPath(new URL("../../.cache/atlas-stage/",import.meta.url));
const json = path => JSON.parse(readFileSync(path));
const io = new NodeIO().registerExtensions([EXTMeshGPUInstancing,EXTMeshoptCompression,KHRTextureBasisu])
  .registerDependencies({"meshopt.decoder":MeshoptDecoder});
await MeshoptDecoder.ready;

// Project the decoded geometry onto the timing line basis. Keep elevation
// in the GLB datum. No dependency on Python tessellation or vertex order.
function projected(array,frame) {
  const out = new Float64Array(array.length);
  for (let k=0;k<array.length;k+=3) {
    const x = array[k]-frame[0], z = array[k+2]-frame[1];
    out[k] = x*frame[4]-z*frame[3];
    out[k+1] = x*frame[3]+z*frame[4];
    out[k+2] = array[k+1];
  }
  return out;
}

// A vertical probe either returns the first physical surface at this point
// or infinity. Restrict the large access mesh to the straight beforehand.
function probe(parts) {
  const faces = [];
  for (const {xyz:v,index} of parts) {
    for (let j=0;j<index.length;j+=3) {
      const a=3*index[j], b=3*index[j+1], c=3*index[j+2];
      const min=Math.min(v[a],v[b],v[c]), max=Math.max(v[a],v[b],v[c]);
      if (min>160 || max< -125 || Math.min(v[a+1],v[b+1],v[c+1])>48 ||
          Math.max(v[a+1],v[b+1],v[c+1])<10) continue;
      const dx=v[b]-v[a], dz=v[b+1]-v[a+1], ex=v[c]-v[a], ez=v[c+1]-v[a+1];
      const det=dx*ez-ex*dz;
      if (Math.abs(det)<1e-8) continue;
      faces.push({min,max,x:v[a],z:v[a+1],h:v[a+2],dx,dz,ex,ez,det,
        dh:v[b+2]-v[a+2],eh:v[c+2]-v[a+2]});
    }
  }
  return (x,z)=>{
    let value=Infinity;
    for (const f of faces) {
      if (x<f.min || x>f.max) continue;
      const u=((x-f.x)*f.ez-(z-f.z)*f.ex)/f.det;
      const w=((z-f.z)*f.dx-(x-f.x)*f.dz)/f.det;
      if (u>=-1e-7 && w>=-1e-7 && u+w<=1.0000001) value=Math.min(value,f.h+u*f.dh+w*f.eh);
    }
    return value;
  };
}

function checkBays({xyz,index,uv}) {
  // Upper 640 px of the 1024 px enamel sheet contain the bay identifiers.
  // Read only the fixed plaques, not the repeaters at the service booms.
  const markers=Array.from({length:62},()=>[]);
  for(let k=0;k<index.length;k+=3) {
    let station=0,offset=0,u=0,v=0;
    for(const i of index.subarray(k,k+3)) {
      station+=xyz[i*3]/3;
      offset+=xyz[i*3+1]/3;
      u+=uv[i*2]/3;
      v+=uv[i*2+1]/3;
    }
    if(v*1024>=640 || offset<23) continue;
    const slot=Math.floor(v*1024/80)*8+Math.floor(u*8);
    assert.ok(slot<62);
    markers[slot].push(station);
  }
  let previous;
  for(const [slot,pair] of markers.entries()) {
    assert.equal(pair.length,2,"Missing or duplicate garage identifier "+slot);
    const x=(pair[0]+pair[1])/2;
    if (slot) assert.ok(x-previous>4.7 && x-previous<5.85,"Pitch error at garage "+slot);
    previous=x;
  }
}

test("RF-3D-02/03/04 §7.2 Le Mans pit road, T34, race control and podium",async ()=>{
  const dir=join(stage,"scene","3");
  const file=json(join(dir,"web.json"));
  const frame=json(join(dir,"frames.json")).frames[0];
  const root=(await io.read(join(stage,"web",basename(file.path)))).getRoot();
  const extra=root.getDefaultScene().getExtras();
  assert.equal(extra.atlasId,3);
  const info=extra.construction.leMans;
  assert.equal(info.garageOpenings,62);
  assert.equal(info.registeredStands,9);
  assert.equal(info.traverses,4);
  assert.ok(info.pitLaneJoinM>11 && info.pitLaneJoinM<11.3);
  assert.ok(info.sources.length>=6 && info.limitations);
  const parts=new Map();
  let triangles=0,trunks=0;
  for (const node of root.listNodes()) {
    const name=node.getName();
    if (name==="atlas-trunks") {
      const instances=node.getExtension("EXT_mesh_gpu_instancing");
      const trees=projected(instances.getAttribute("TRANSLATION").getArray(),frame);
      trunks=trees.length/3;
      for(let k=0;k<trees.length;k+=3) {
        const s=trees[k],d=trees[k+1];
        assert.ok(!(s>-152 && s<229 && d>6 && d<49.5),"Tree in pits at "+[s,d]);
      }
    }
    if (!name.startsWith("atlas-lm-") && name!=="atlas-access") continue;
    const prim=node.getMesh().listPrimitives()[0];
    const xyz=projected(prim.getAttribute("POSITION").getArray(),frame);
    const uv=prim.getAttribute("TEXCOORD_0")?.getArray();
    const index=prim.getIndices().getArray();
    parts.set(name,{xyz,index,uv});
    if (name==="atlas-access") continue;
    triangles+=index.length/3;
    assert.ok(xyz.every(Number.isFinite));
    for(let i=0;i<index.length;i+=3) {
      const a=3*index[i],b=3*index[i+1],c=3*index[i+2];
      const x=xyz[b]-xyz[a],y=xyz[b+1]-xyz[a+1],z=xyz[b+2]-xyz[a+2];
      const u=xyz[c]-xyz[a],v=xyz[c+1]-xyz[a+1],w=xyz[c+2]-xyz[a+2];
      assert.ok(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)>1e-6,name+" collapsed face");
    }
  }
  assert.ok(trunks>0);
  assert.equal(triangles,info.triangles);
  checkBays(parts.get("atlas-lm-enamel"));
  const road=probe([parts.get("atlas-access")]);
  const overhead=probe(["stone","truss","glass","enamel"].map(k=>parts.get("atlas-lm-"+k)));
  let clearance=Infinity;
  for(let x=-122;x<=-110;x+=.25) {
    for (const d of [11.25,12.5,14.7,16.9,18.1]) {
      const ground=road(x,d);
      assert.ok(Number.isFinite(ground),"Gap underneath podium at "+[x,d]);
      clearance=Math.min(clearance,overhead(x,d)-ground);
    }
  }
  assert.ok(clearance>4.8 && clearance<5.62,"Unexpected podium clearance "+clearance);

  // T34 is the only spectator volume along the garages. Check that the
  // decoded step under every row matches the game's crowd profile, even
  // at the north end where pit grade rises by more than two metres.
  const tiers=extra.stands.filter(stand=>stand.slices.some(({f})=>{
    const [s,d]=projected([f.x,f.y,f.z],frame);
    return s>-152 && s<229 && d>6 && d<49.5;
  }));
  assert.equal(tiers.length,1,"Unexpected crowd in a garage annex");
  const [stand]=tiers;
  assert.equal(stand.id,info.t34);
  assert.equal(stand.rows,21);
  assert.equal(stand.roof,true);
  const deck=probe([parts.get("atlas-lm-tiers")]);
  const roof=probe([parts.get("atlas-lm-sheets")]);
  const points=stand.slices.map(({f,b})=>projected([f.x,f.y,f.z,b.x,b.y,b.z],frame));
  for (let j=1;j<points.length;j++) {
    const [s,d,y,end,rear]=points[j].map((v,k)=>(v+points[j-1][k])/2);
    const garage=y-road(s,13);
    assert.ok(garage>9.2 && garage<10.9,"T34 too close to pit floor at "+s);
    for(let k=0;k<stand.rows;k++) {
      const t=(k+.5)/stand.rows,x=s+t*(end-s),z=d+t*(rear-d);
      const tread=deck(x,z);
      assert.ok(Math.abs(tread-y-stand.profile[2*k+1])<.018,"Crowd off deck at "+[s,k]);
      assert.ok(roof(x,z)-tread>2.3 && roof(x,z)-tread<13,"Missing or low canopy at "+[s,k]);
    }
  }
});

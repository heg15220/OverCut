/** SRS §7.2 RF-3D-02/03/04 RNF-05/07. Reopen the staged Spa GLB.
 * node --test tools/assets/atlas/venues/spa.integration.mjs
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
const file = JSON.parse(readFileSync(join(stage,"scene/87/web.json")));
const io = new NodeIO().registerExtensions([EXTMeshGPUInstancing, EXTMeshoptCompression, KHRTextureBasisu])
  .registerDependencies({"meshopt.decoder":MeshoptDecoder});
await MeshoptDecoder.ready;
const root = (await io.read(join(stage,"web",basename(file.path)))).getRoot();
const {atlasId,construction,stands} = root.getDefaultScene().getExtras();
assert.equal(atlasId,87);

function primitive(name) {
  const nodes = root.listNodes().filter(n=>n.getName()===name);
  assert.equal(nodes.length,1,"Missing or duplicate "+name);
  const parts = nodes[0].getMesh().listPrimitives();
  assert.equal(parts.length,1);
  return parts[0];
}

// X,Z run east and south. Measure seat positions in each block's local
// frame, using the same front and back edges delivered to the live crowd.
function block(sector) {
  const [{f:a,b},{f:c}] = sector.slices;
  const w=Math.hypot(c.x-a.x,c.z-a.z), d=Math.hypot(b.x-a.x,b.z-a.z);
  const pitch=2*sector.profileStepM;
  assert.ok(Math.abs(d-sector.rows*pitch)<.002);
  const count = new Uint16Array(sector.rows);
  return {sector,count,contains(x,z,y) {
    const u=((x-a.x)*(c.x-a.x)+(z-a.z)*(c.z-a.z))/w;
    const v=((x-a.x)*(b.x-a.x)+(z-a.z)*(b.z-a.z))/d;
    if (u<=0 || u>=w || v<=0 || v>=d) return false;
    const row=Math.floor(v/pitch);
    // Each pan rises 42 mm from its rolled front to the back.
    const expected=a.y+sector.profile[2*row+1]+.278;
    assert.ok(Math.abs(y-expected)<.001,sector.id+" tread mismatch at row "+row);
    count[row]++;
    return true;
  }};
}

test("Spa 87 · Grandstand geometry follows the three occupied terraces",()=>{
  assert.equal(construction.standFootprints,8);
  assert.equal(construction.landmarks,3);
  assert.equal(new Set(stands.map(s=>s.id)).size,stands.length);
  const info=construction.spa;
  assert.ok(info.limitations && info.sources.some(s=>s.includes("wust.be")));
  const blocks=[];
  for (const [name,width,rows,sectors] of [["Gold 1",89.5,26,9],["Endurance",100,23,6],["Raidillon",125,22,6]]) {
    const deck=info.stands.find(s=>s.name===name);
    assert.equal(deck.frontageM,width);
    const zone=stands.filter(s=>s.provenance?.endsWith(" / "+name));
    assert.equal(zone.length,sectors);
    assert.equal(zone.reduce((n,s)=>n+s.seats,0),deck.modelledSeats);
    for (const s of zone) {
      assert.equal(s.rows,rows);
      assert.ok(s.roof && s.slices.length===2);
      for (const {f,b} of s.slices) {
        assert.equal(f.y,deck.firstTreadM,"Inclined first row of "+name);
        assert.ok(Math.abs(b.y-f.y-s.profile.at(-1))<.001);
      }
      blocks.push(block(s));
    }
  }
  let triangles=0;
  for (const name of ["precast","structure","pans","lounges","sheet"]) {
    const part=primitive("atlas-spa-"+name);
    const p=part.getAttribute("POSITION").getArray();
    const idx=part.getIndices().getArray();
    assert.ok(p.every(Number.isFinite));
    triangles+=idx.length/3;
    for (let k=0;k<idx.length;k+=3) {
      const a=3*idx[k], b=3*idx[k+1], c=3*idx[k+2];
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
      assert.ok(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)>1e-7,name+" invalid triangle");
      if (name!=="pans") continue;
      const low=Math.min(p[a+1],p[b+1],p[c+1]);
      const high=Math.max(p[a+1],p[b+1],p[c+1]);
      // Exclude the continuous support strips and the deeper red fascia.
      if (Math.abs(high-low-.042)>.0001) continue;
      const cx=(p[a]+p[b]+p[c])/3, cz=(p[a+2]+p[b+2]+p[c+2])/3;
      assert.ok(blocks.some(q=>q.contains(cx,cz,low)),"Seat outside all crowd blocks");
    }
  }
  assert.equal(triangles,info.triangles);
  for (const {count,sector} of blocks) {
    for (const n of count) assert.equal(n,2*sector.seats/sector.rows,sector.id+" missing seat faces");
  }
});

// Project vertical probes onto the actual pit pavement triangles. Use
// their linear vertex tint (#737475 before sRGB decoding) to exclude the
// overlapping service roads, never the DEM or the racing surface.
function pitHeight() {
  const part=primitive("atlas-access");
  const p=part.getAttribute("POSITION").getArray(), idx=part.getIndices().getArray();
  const color=part.getAttribute("COLOR_0").getArray();
  const paint=[115,116,117].map(c=>Math.round(255*((c/255+.055)/1.055)**2.4));
  const triangles=[];
  for (let k=0;k<idx.length;k+=3) {
    const a=3*idx[k],b=3*idx[k+1],c=3*idx[k+2];
    if (paint.some((value,j)=>color[a+j]!==value)) continue;
    const x=p[b]-p[a], z=p[b+2]-p[a+2], u=p[c]-p[a], w=p[c+2]-p[a+2];
    const det=x*w-z*u;
    if (Math.abs(det)>1e-8) triangles.push({a,b,c,x,z,u,w,det});
  }
  return (east,south)=>{
    for (const {a,b,c,x,z,u,w,det} of triangles) {
      const dx=east-p[a], dz=south-p[a+2];
      const m=(dx*w-dz*u)/det,n=(x*dz-z*dx)/det;
      if (m>=-1e-6 && n>=-1e-6 && m+n<=1.000001) {
        return p[a+1]+m*(p[b+1]-p[a+1])+n*(p[c+1]-p[a+1]);
      }
    }
    assert.fail("Pit pavement missing at "+[east,south]);
  };
}

test("Spa 87 · Pit lane grade beside Stand F1",()=>{
  const height=pitHeight();
  // Four local vertices of OSM way 323851541, © OpenStreetMap contributors
  // (ODbL), kept independent of the model's reconstruction code.
  const route=[[-362.78,-650.79],[-368.63,-661.58],[-411.03,-735.15],[-516.56,-922.44]];
  let worst=0,lo=Infinity,hi=-Infinity,samples=0;
  for (let j=1;j<route.length;j++) {
    const [x,z]=route[j-1], dx=route[j][0]-x,dz=route[j][1]-z;
    const length=Math.hypot(dx,dz),nx=dz/length,nz=-dx/length;
    for (let t=.125;t<length;t+=.25) {
      const y=offset=>height(x+dx*t/length+nx*offset,z+dz*t/length+nz*offset);
      const left=y(-3.5),right=y(3.5);
      worst=Math.max(worst,Math.abs(left-right)/7);
      lo=Math.min(lo,(left+right)/2);
      hi=Math.max(hi,(left+right)/2);
      samples++;
    }
  }
  // The straight rises about six metres. A flat replacement would pass
  // the crossfall check alone. Include a safety margin for re-tessellation.
  assert.ok(samples>1200 && hi-lo>4.5 && hi-lo<9,"Unexpected longitudinal profile");
  assert.ok(worst<.025,"Excessive transverse grade "+(100*worst).toFixed(2)+"%");
});

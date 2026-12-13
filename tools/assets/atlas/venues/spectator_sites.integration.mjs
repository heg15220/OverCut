/** SRS §7.2 RF-3D-02/03/04, RNF-02/03/05/07.
 * Run after compiling 26, 139 and 140. Checks the delivered geometry and
 * the layout consumed by the running game, independent of generator code.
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
const json=path=>JSON.parse(readFileSync(path));
const {seating}=json(new URL("../../../../overcut/frontend/src/modules/overcutManager/data/balance/crowd.json",import.meta.url));
const io=new NodeIO().registerExtensions([EXTMeshGPUInstancing,EXTMeshoptCompression,KHRTextureBasisu])
  .registerDependencies({"meshopt.decoder":MeshoptDecoder});
await MeshoptDecoder.ready;

async function scene(id,names) {
  const file=json(join(stage,"scene",String(id),"web.json"));
  const root=(await io.read(join(stage,"web",basename(file.path)))).getRoot();
  const extra=root.getDefaultScene().getExtras();
  assert.equal(extra.atlasId,id);
  const parts={};
  let trees;
  for (const node of root.listNodes()) {
    const name=node.getName();
    if (name==="atlas-trunks") {
      trees=node.getExtension("EXT_mesh_gpu_instancing").getAttribute("TRANSLATION").getArray();
    }
    if (!names.includes(name)) continue;
    const [prim]=node.getMesh().listPrimitives();
    parts[name]={p:prim.getAttribute("POSITION").getArray(),index:prim.getIndices().getArray(),
      texture:prim.getMaterial().getBaseColorTexture()?.getMimeType()};
  }
  return {parts,trees,stands:extra.stands,info:extra.construction.surveyedTerraces,construction:extra.construction};
}

// Spatially restrict the TIN to the registered deck. Query the highest
// triangle directly below a foot, including the edges between two faces.
function surface({p,index},bounds) {
  const [west,east,north,south]=bounds;
  const faces=[];
  for (let k=0;k<index.length;k+=3) {
    const a=3*index[k],b=3*index[k+1],c=3*index[k+2];
    const x=p[a],z=p[a+2],x0=Math.min(x,p[b],p[c]),x1=Math.max(x,p[b],p[c]);
    if (x1<west || x0>east) continue;
    const z0=Math.min(z,p[b+2],p[c+2]),z1=Math.max(z,p[b+2],p[c+2]);
    if (z1<north || z0>south) continue;
    const dx=p[b]-x,dz=p[b+2]-z,ex=p[c]-x,ez=p[c+2]-z;
    const det=dx*ez-ex*dz;
    if (Math.abs(det)<1e-8) continue;
    const h=p[a+1];
    faces.push({x0,x1,z0,z1,x,z,h,dx,dz,ex,ez,det,dh:p[b+1]-h,eh:p[c+1]-h});
  }
  return (x,z)=>{
    let y=-Infinity;
    if (x<west || x>east || z<north || z>south) return y;
    for (const f of faces) {
      if (x<f.x0 || x>f.x1 || z<f.z0 || z>f.z1) continue;
      const u=((x-f.x)*f.ez-(z-f.z)*f.ex)/f.det;
      const v=((z-f.z)*f.dx-(x-f.x)*f.dz)/f.det;
      if (u>=-1e-7 && v>=-1e-7 && u+v<=1.0000001) y=Math.max(y,f.h+u*f.dh+v*f.eh);
    }
    return y;
  };
}

function checkGeometry(name,{p,index}) {
  assert.ok(p.every(Number.isFinite));
  assert.ok(index.length>0);
  for (let k=0;k<index.length;k+=3) {
    const a=3*index[k],b=3*index[k+1],c=3*index[k+2];
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
    assert.ok(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)>1e-6,name+" collapsed face");
  }
  return index.length/3;
}

function checkSupport(stand,deck,terrain,bank) {
  const {firstRowM,rowPitchM,seatPitchM}=seating;
  assert.equal(stand.roof,false);
  assert.equal(stand.procedural,false);
  assert.match(stand.provenance,/IGN BD ORTHO|USDA NAIP/);
  assert.equal(stand.profileStepM,firstRowM);
  assert.equal(stand.profileStepM*2,rowPitchM);
  let count=0;
  for (let j=1;j<stand.slices.length;j++) {
    const a=stand.slices[j-1],b=stand.slices[j];
    const n=Math.max(1,Math.floor(Math.hypot(a.f.x-b.f.x,a.f.z-b.f.z)/seatPitchM));
    for (let i=0;i<n;i++) {
      const t=(i+0.5)/n;
      const mix=(l,r)=>l+t*(r-l);
      const fx=mix(a.f.x,b.f.x),fz=mix(a.f.z,b.f.z);
      const dx=mix(a.b.x,b.b.x)-fx,dz=mix(a.b.z,b.b.z)-fz;
      const depth=Math.hypot(dx,dz);
      assert.ok(depth>=0.5,"Folded sector at "+stand.id);
      let row=0;
      for (let d=firstRowM;d<=depth+1e-6;d+=rowPitchM) {
        const x=fx+dx*d/depth,z=fz+dz*d/depth;
        const y=mix(a.f.y,b.f.y)+stand.profile[2*row+1];
        const tread=deck(x,z),gap=tread-terrain(x,z);
        assert.ok(Math.abs(y-tread)<0.003,"Unsupported row "+[stand.id,x,z,y,tread]);
        assert.ok(gap>=0 && gap<(bank?0.68:6),"Check grade "+[stand.id,x,z,gap]);
        row++;
        count++;
      }
      assert.equal(row,stand.rows);
    }
  }
  assert.equal(count,stand.seats);
  return count;
}

for(const [id,title,outlines,sectors] of [
  [26,"Lédenon",1,3],[139,"Road Atlanta",2,54],[140,"Summit Point",4,8],
]) {
  test("RF-3D-02/03/04 surveyed spectator sites · "+title,async()=>{
    const bank=id===139;
    const floor=bank?"atlas-bank-gravel":"atlas-bleacher-treads";
    const frame=bank?"atlas-bank-retaining":"atlas-bleacher-frame";
    const {parts,trees,stands,info}=await scene(id,["atlas-terrain",floor,frame]);
    const measured=stands.filter(s=>s.id.startsWith("atlas-"+id+"-survey-"));
    assert.equal(info.banks.length,outlines);
    assert.equal(info.sectors,sectors);
    assert.equal(measured.length,sectors);
    assert.equal(info.replacedProxies,id===26?1:0);
    assert.ok(info.limitations && info.sources.length>=3);
    const triangles=checkGeometry(floor,parts[floor])+checkGeometry(frame,parts[frame]);
    assert.equal(triangles,info.triangles);
    if(bank) {
      assert.equal(parts[floor].texture,"image/ktx2");
      assert.ok(info.banks.every(b=>b.areaM2>3000 && b.levels>=16));
      assert.ok(measured.every(s=>s.rows===1),"One line per contour tread");
    } else {
      assert.deepEqual(info.banks.map(b=>b.rows),id===26?[9]:[18,10,8,8]);
    }
    const {p}=parts[floor];
    const x=p.filter((_,i)=>i%3===0),z=p.filter((_,i)=>i%3===2);
    const bounds=[Math.min(...x),Math.max(...x),Math.min(...z),Math.max(...z)];
    const deck=surface(parts[floor],bounds),terrain=surface(parts["atlas-terrain"],bounds);
    assert.ok(trees.length>0);
    for(let i=0;i<trees.length;i+=3) {
      assert.equal(deck(trees[i],trees[i+2]),-Infinity,"Trunk inside "+title);
    }
    const seats=measured.reduce((n,s)=>n+checkSupport(s,deck,terrain,bank),0);
    assert.equal(seats,info.modelledSeats);
    assert.ok(seats>(bank?5500:id===26?260:1300));
  });
}

// The same crowd stream can represent a small group standing directly on
// grass. It must not add treads, collision surfaces or an invented capacity.
function contains(polygon,x,z) {
  let inside=false;
  for (let j=0,k=polygon.length-1;j<polygon.length;k=j++) {
    const [a,b]=polygon[k],[c,d]=polygon[j];
    if ((b>z)!==(d>z) && x<a+(z-b)*(c-a)/(d-b)) inside=!inside;
  }
  return inside;
}

for(const [id,title,names] of [
  [54,"Lånkebanen",["Paddock bank"]],
  [55,"Mount Washington",["Signal Corps","Cragway Turn","Finish"]],
  [64,"Lime Rock",["Sam Posey Straight west","Sam Posey Straight east","Infield"]],
  [107,"Mosport",["Moss Corner"]],
  [141,"Barber",["Turns 2–3","Turn 14","Turns 15–16"]],
]) {
  test("RF-3D-02/03/04 open spectator areas · "+title,async()=>{
    const surfaces=["atlas-terrain","atlas-access","atlas-roofs","atlas-shoulder"];
    const {parts,trees,stands,construction}=await scene(id,surfaces);
    const info=construction.spectatorLawns;
    assert.equal(construction.standFootprints,0);
    assert.deepEqual(info.areas.map(area=>area.name),names);
    assert.ok(info.limitations && info.sources.length>=3);
    const xz=stands.flatMap(s=>s.slices.map(e=>e.f));
    const x=xz.map(p=>p.x),z=xz.map(p=>p.z);
    const bounds=[Math.min(...x)-1,Math.max(...x)+1,Math.min(...z)-1,Math.max(...z)+1];
    const terrain=surface(parts["atlas-terrain"],bounds);
    const blocked=surfaces.slice(1).filter(name=>parts[name]).map(name=>surface(parts[name],bounds));
    const frames=json(join(stage,"scene",String(id),"frames.json")).frames;
    let count=0;
    for (const zone of info.areas) {
      const current=stands.filter(s=>s.provenance.startsWith(zone.name+" · "));
      const previous=count;
      assert.ok(current.length>0);
      assert.equal(current.length,zone.groups);
      const positions=[];
      for (const s of current) {
        assert.match(s.id,/^atlas-\d+-lawn-\d+$/);
        assert.equal(s.surface,"lawn");
        assert.equal(s.procedural,false);
        assert.equal(s.roof,false);
        assert.equal(s.rows,1);
        assert.deepEqual(s.profile,[0,0,0]);
        assert.equal(s.seats,s.slices.length-1);
        for (let j=1;j<s.slices.length;j++) {
          const a=s.slices[j-1],b=s.slices[j];
          const along=Math.hypot(a.f.x-b.f.x,a.f.z-b.f.z);
          assert.equal(Math.floor(along/seating.seatPitchM),1);
          const fx=(a.f.x+b.f.x)*0.5,fz=(a.f.z+b.f.z)*0.5;
          const dx=(a.b.x+b.b.x)*0.5-fx,dz=(a.b.z+b.b.z)*0.5-fz;
          const t=seating.firstRowM/Math.hypot(dx,dz);
          const x=fx+t*dx,z=fz+t*dz,y=(a.f.y+b.f.y)*0.5;
          assert.ok(contains(zone.polygon,x,z),"Outside registered viewing area "+s.id);
          assert.ok(Math.abs(y-terrain(x,z))<0.003,"Floating spectator "+[s.id,x,z,y,terrain(x,z)]);
          assert.ok(blocked.every(footprint=>footprint(x,z)===-Infinity),"Building or road at "+s.id);
          let distance=Infinity,dot=-Infinity;
          for (const [px,pz,,,,,,,,station] of frames) {
            const d=Math.hypot(x-px,z-pz);
            distance=Math.min(distance,d);
            if (station>=zone.trackM[0] && station<=zone.trackM[1]) {
              dot=Math.max(dot,((x-px)*dx+(z-pz)*dz)/(d*Math.hypot(dx,dz)));
            }
          }
          assert.ok(distance>=12,"Person near racing line at "+s.id);
          assert.ok(dot>.94,"Person facing away from track at "+s.id);
          assert.ok(positions.every(p=>Math.hypot(x-p[0],z-p[1])>.55),"Overlapping spectators "+s.id);
          for(let k=0;k<trees.length;k+=3) {
            if (Math.abs(trees[k]-x)<1) assert.ok(Math.hypot(trees[k]-x,trees[k+2]-z)>1,"Tree at "+s.id);
          }
          positions.push([x,z]);
          count++;
        }
      }
      assert.equal(count-previous,zone.positions);
    }
    assert.equal(count,info.positions);
    assert.equal(stands.length,info.groups);
  });
}

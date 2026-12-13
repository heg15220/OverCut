/** §7.2 RF-3D-02/03/04 · RNF-02/03/05/07.
 * Check the final GLB after Blender has reconstructed 5, 47 and 75.
 * Run with node --test tools/assets/atlas/venues/urban.integration.mjs.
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
const io=new NodeIO().registerExtensions([EXTMeshGPUInstancing,EXTMeshoptCompression,KHRTextureBasisu])
  .registerDependencies({"meshopt.decoder":MeshoptDecoder});
await MeshoptDecoder.ready;

async function scene(id) {
  const local=file=>json(join(stage,"scene",String(id),file+".json"));
  const file=local("web");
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
    if (!name.startsWith("atlas-event-")) continue;
    const [prim]=node.getMesh().listPrimitives();
    parts[name.substring(12)]={p:prim.getAttribute("POSITION").getArray(),index:prim.getIndices().getArray(),
      uv:prim.getAttribute("TEXCOORD_0")?.getArray(),texture:prim.getMaterial().getBaseColorTexture()?.getMimeType()};
  }
  return {parts,trees,stands:extra.stands,info:extra.construction.eventBridges,ids:extra.construction.eventStands,
          frames:local("frames").ribbons,pit:local("pit").points};
}

// Shoot a vertical ray through the triangles of the delivery, independent
// of their side convention. Returns [Infinity,-Infinity] over empty space.
function column({p,index},x,z) {
  let lo=Infinity,hi=-Infinity;
  for (let k=0;k<index.length;k+=3) {
    const a=3*index[k],b=3*index[k+1],c=3*index[k+2];
    if (x<Math.min(p[a],p[b],p[c]) || x>Math.max(p[a],p[b],p[c])) continue;
    if (z<Math.min(p[a+2],p[b+2],p[c+2]) || z>Math.max(p[a+2],p[b+2],p[c+2])) continue;
    const m=p[b]-p[a],n=p[b+2]-p[a+2],u=p[c]-p[a],v=p[c+2]-p[a+2];
    const d=m*v-u*n;
    if (Math.abs(d)<1e-8) continue;
    const r=((x-p[a])*v-(z-p[a+2])*u)/d,s=((z-p[a+2])*m-(x-p[a])*n)/d;
    if (r>=-1e-6 && s>=-1e-6 && r+s<=1.000001) {
      const h=p[a+1]+r*(p[b+1]-p[a+1])+s*(p[c+1]-p[a+1]);
      lo=Math.min(lo,h);hi=Math.max(hi,h);
    }
  }
  return [lo,hi];
}

// A vehicle can pass below the deck, never through a pier, stair or truss.
// Include shoulders along the true curve and 6 m each side of the pit axis.
function checkClearance(parts,frames,pit) {
  const lines=[frames,pit];
  for (const [name,{p,index}] of Object.entries(parts)) {
    assert.ok(p.every(Number.isFinite));
    for (let k=0;k<index.length;k+=3) {
      const a=3*index[k],b=3*index[k+1],c=3*index[k+2];
      const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2];
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
      assert.ok(Math.hypot(dy*w-dz*v,dz*u-dx*w,dx*v-dy*u)>1e-6,"Collapsed face "+name);
    }
    for (let k=0;k<p.length;k+=3) {
      const x=p[k],y=p[k+1],z=p[k+2];
      for (const line of lines) {
        for (let i=1;i<line.length;i++) {
          const a=line[i-1],b=line[i];
          if (Math.abs(x-a[0])>24 || Math.abs(z-a[1])>24) continue;
          const dx=b[0]-a[0],dz=b[1]-a[1];
          const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));
          const d2=(x-a[0]-dx*t)**2+(z-a[1]-dz*t)**2;
          const edge=line===pit ? 6 : Math.max(a[6],a[7],b[6],b[7]);
          if (d2>edge*edge) continue;
          // The local pit schema is planimetric. Compare it to the nearest
          // road station rather than assuming a universal height datum.
          const h=line===pit ? nearestHeight(frames,x,z) : a[2]+t*(b[2]-a[2]);
          assert.ok(y-h>4.5,"Obstruction "+[name,x,y,z,h]);
        }
      }
    }
  }
}

function nearestHeight(frames,x,z) {
  let d=Infinity,h;
  for (const [u,v,w] of frames) {
    const delta=(x-u)**2+(z-v)**2;
    if (delta<d) {d=delta;h=w;}
  }
  return h;
}

// Check UV handedness on both approaches. In world X/Y/Z, positive U
// on an upright billboard is parallel to up crossed with the view normal.
function checkSigns({p,index,uv,texture},spans) {
  assert.equal(texture,"image/ktx2");
  assert.equal(index.length,spans.length*12);
  for (let i=0;i<index.length;i+=3) {
    const a=index[i],b=index[i+1],c=index[i+2];
    const x=(p[3*a]+p[3*b]+p[3*c])/3,z=(p[3*a+2]+p[3*b+2]+p[3*c+2])/3;
    const j=Math.abs(uv[a*2]-uv[b*2])>.5 ? b : c;
    const du=uv[2*j]-uv[2*a],dx=p[3*j]-p[3*a],dz=p[3*j+2]-p[3*a+2];
    const span=spans.find(({start,end,lengthM})=>
      Math.hypot(2*x-start[0]-end[0],2*z-start[1]-end[1])<lengthM);
    assert.ok(span);
    const nx=x-(span.start[0]+span.end[0])/2,nz=z-(span.start[1]+span.end[1])/2;
    assert.ok(du*(dx*nz-dz*nx)>0,"Mirrored sign at "+span.name);
  }
}

function checkLink(part,a,b,offset,level,label) {
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  let y=level;
  for (let j=0;j<20;j++) {
    const t=(j+.5)/20;
    const [,h]=column(part,a[0]+t*dx-offset*dz/length,a[1]+t*dz+offset*dx/length);
    if (j>0 || Number.isFinite(y)) assert.ok(h<=y+.01 && y-h<.81,"Disconnected stairs at "+label);
    if (j===0 && !Number.isFinite(level)) level=h;
    y=h;
  }
  assert.ok(level-y>3,"Short staircase at "+label);
}

function checkDeck(part,span) {
  const {name,start:a,end:b,lengthM,widthM,soffitM,deckM,runM,style}=span;
  const dx=b[0]-a[0],dz=b[1]-a[1];
  assert.ok(Math.abs(Math.hypot(dx,dz)-lengthM)<.001);
  assert.ok(span.nearLaneM>4);
  for (const offset of [-.25,.25]) {
    const u=widthM*offset;
    for (let j=0;j<21;j++) {
      const t=(j+.5)/21;
      const [lo,hi]=column(part,a[0]+t*dx-u*dz/lengthM,a[1]+t*dz+u*dx/lengthM);
      assert.ok(Math.abs(hi-deckM)<.002,"Deck gap at "+name);
      // A bearing foot is below the deck near the ends.
      if (t>.2 && t<.8) assert.ok(Math.abs(lo-soffitM)<.002,"False soffit at "+name);
    }
    if (style!=="double" && offset>0) continue;
    const left=[a[0]-runM[0]*dx/lengthM,a[1]-runM[0]*dz/lengthM];
    const right=[b[0]+runM[1]*dx/lengthM,b[1]+runM[1]*dz/lengthM];
    checkLink(part,a,left,style==="double"?u:0,deckM,name);
    checkLink(part,b,right,style==="double"?u:0,deckM,name);
  }
}

function checkSeats(part,stands,trees) {
  const names=["PL3","PL4","PL5","PL6","PL7","Turn 1","Turn 10"];
  assert.deepEqual(stands.map(s=>s.provenance.split(" · ").at(-1)),names);
  assert.deepEqual(stands.map(s=>s.rows),[19,19,19,19,19,17,13]);
  for (const s of stands) {
    for (let i=1;i<s.slices.length;i++) {
      const a=s.slices[i-1],b=s.slices[i];
      for (let r=0;r<s.rows;r++) {
        const t=(r+.5)/s.rows;
        const along=axis=>(1-t)*(a.f[axis]+b.f[axis])/2+t*(a.b[axis]+b.b[axis])/2;
        const expected=(a.f.y+b.f.y)/2+s.profile[2*r+1];
        const [,y]=column(part,along("x"),along("z"));
        assert.ok(Math.abs(expected-y)<.003,"Unsupported row "+[s.id,r,expected,y]);
      }
    }
  }
  for(let k=0;k<trees.length;k+=3) {
    const x=trees[k],z=trees[k+2];
    if (x>=-400 && x<=80 && z>=-50 && z<=250) {
      assert.equal(column(part,x,z)[1],-Infinity,"Tree on temporary seats");
    }
  }
}

for (const [id,label,styles] of [
  [5,"St. Petersburg",["festival","festival","festival","festival"]],
  [47,"Chicago",["festival","festival"]],
  [75,"Mount Panorama",["bow","open","double"]],
]) {
  test("RF-3D-02/03/04 event crossings · "+label,async()=>{
    const {parts,trees,stands,info,ids,frames,pit}=await scene(id);
    assert.deepEqual(info.spans.map(s=>s.style),styles);
    assert.ok(info.limitations && info.sources.length>=3);
    const triangles=["steel","signs","decks","casing"].reduce((n,k)=>n+(parts[k]?.index.length??0)/3,0);
    assert.equal(triangles,info.triangles);
    checkClearance(parts,frames,pit);
    checkSigns(parts.signs,info.spans.filter(s=>["festival","bow"].includes(s.style)));
    for (const span of info.spans) checkDeck(parts.decks,span);
    if (id===75) {
      const {fromM,toM}=info.pitLink;
      assert.ok(Math.hypot(toM[0]-307.69,toM[1]+837.64)<.1);
      checkLink(parts.decks,fromM,toM,0,undefined,"Pit Straight");
    }
    if (id===5) checkSeats(parts.stands,stands.filter(s=>ids.includes(s.id)),trees);
  });
}

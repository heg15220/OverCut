// RF-3D-03 RF-SIM-01/10/12 RNF-05 SRS §7.2. The medial axis follows a
// connected 6 m ribbon of pit asphalt at the opening in the pit wall.
// Anchor the main road on Object_169 of the *installed* OverCut mesh.
// Input is the unmodified output of align_spline.mjs.
import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {indexMesh,surfaceNear} from "./road_surface.mjs";

const [file,glb] = process.argv.slice(2);
const data=JSON.parse(readFileSync(file));
const old=data.points, n=old.length;
assert.ok(data.stepM===2 && Math.hypot(old[0][0]+43.81,old[0][2]-345.79)<0.2,"Unexpected Istanbul alignment");
const road=await indexMesh(glb,old,52,null,"Object_169");
const xz=([x,,z])=>[x,z];
// Centre seams of the approach, three-strip hairpin and the merge.
// Heights are measured on triangles, not interpolated across the pit exit.
const origin=[-40.14,361.61];
const legs=[
 [xz(old[n-95]),[-155,388.17],[-100,375.45],origin],
 [origin,[-4,353.26],[18.4,347.42],[35.5,342.7],[52.3,338.7],[66.3,334.9],
  [73.6,332.7],[78.7,330.8],[83.3,328.4],[87.4,325.4],[90.5,321.8],[92.7,317.5],
  [93.6,312.5],[93.6,309],[92.7,303.5],[90.4,294.2],[86.7,282.8],[82.9,271.5],
  [79.1,259.0],[75,246],[71.7,234.5],xz(old[106])]
];
function sample(path,y0,y1) {
  const d=[0];
  for(let k=1;k<path.length;k++) d.push(d[k-1]+Math.hypot(path[k][0]-path[k-1][0],path[k][1]-path[k-1][1]));
  const count=Math.round(d.at(-1)/2);
  return Array.from({length:count},(_,i)=>{
    const s=i*d.at(-1)/count, j=d.findIndex(x=>x>s)-1;
    const t=(s-d[j])/(d[j+1]-d[j]);
    const [x,z]=path[j].map((v,k)=>v+t*(path[j+1][k]-v));
    // At paint seams the quantized GLB can have a sub-decimetre crack.
    const height=(dx,dz)=>surfaceNear(road,x+dx,z+dz,y0+(y1-y0)*i/count,9);
    const y=height(0,0)??height(.12,0)??height(-.12,0)??height(0,.12)??height(0,-.12);
    assert.ok(Number.isFinite(y),"Missing Istanbul road at "+[x,z]);
    return [x,y,z].map(v=>Math.round(v*100)/100);
  });
}
const tail=sample(legs[0],40,40), head=sample(legs[1],40,31);
const join=(a,h,t)=>[...h,...a.slice(106,n-95),...t];
data.points=join(old,head,tail);
data.widths=join(data.widths,head.map((_,i)=>i<50?16:14),tail.map(()=>16));
data.offsets=join(data.offsets,head.map(()=>0),tail.map(()=>0));
const length=data.points.reduce((sum,[x,y,z],i,a)=>{
  const [u,v,w]=a[(i+1)%a.length];
  return sum+Math.hypot(u-x,v-y,w-z);
},0);
data.lengthM=+length.toFixed(1);
data.lengthError=+(length/(data.realKm*1000)-1).toFixed(5);
data.start.source="main-road";
data.alignment.mainRoad={object:"Object_169",fromM:-2*tail.length,toM:2*head.length};
console.log(data.alignment.mainRoad,data.lengthM,data.points.length);
writeFileSync(file,JSON.stringify(data)+"\n");

// RF-3D-03/04, RF-SIM-10, SRS §7.2. Survey of the installed meshes.
// Origin, heading, limits in metres of the original two-metre spline,
// drivable half-width and local (forward, right) road deck controls.
// Pit roads, service areas and merged runoffs are not drivable width.
import {readFileSync, writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {indexMesh, surfaceNear} from "./road_surface.mjs";

const decks = {
  "magny-cours-3": [[-123.73801,109.60849,-2.17031], -320, 280, 6,
    [[-287,-40],[-276,-39],[-268,-34],[-260,-26],[-251,-23.5],[-210,-23],[5,-20.4],[85,-19.5],[121,-20],[143,-23],[168,-32],[193,-48],[218,-68]]],
  "monza-6": [[424.18739,267.43176,-3.10912], -280, 380, 5,
    [[-245,10.5],[-210,8],[-115,4.5],[5,-0.4],[105,-4.5],[205,-8],[282,-9],[320,-9]]],
  "nurburgring-3": [[109.12215,-128.20212,2.33054], -320, 230, 6,
    [[-284,5],[-247,-1],[-210,-3.7],[-110,-4.1],[5,-4.3],[70,-4.4],[110,-4.2],[165,-3.8],[204,-3]]],
  "suzuka-2": [[698.27584,32.02411,0.84905], -340, 340, 5.9,
    [[-309,-10],[-275,-11.2],[-190,-11.6],[6,-11.6],[99,-11.4],[175,-11.1],[240,-10.7],[311,-10.2]]],
  "spa-francorchamps-4": [[-279.83968,-706.3342,-2.13235], -320, 164, 5.9,
    [[-271,-34],[-268,-25],[-263,-20],[-253,-16.2],[-234,-14.5],[-190,-14.4],[5,-14.4],[112,-14.2]]],
  "imola-3": [[-7.26553,-411.42717,-2.96586], -338, 100, 6,
    [[-168,6],[-130,6],[-65,6.1],[0,6.6],[26,5.7],[55,4],[84,1],[115,-3],[141,-8.5],[166,-15],[195,-22]]],
  "indianapolis-2": [[5.10396,356.99994,3.14139], -740, 432, 6.4,
    [[-670,54],[-652,36],[-625,17],[-590,5],[-555,-2],[-515,-5.7],[-445,-6.8],[-220,-6.8],[6,-6.7],[190,-6.7],[322,-6.5],[357,-6.1],[381,-3.5],[405,5],[419,14]]],
};

const [id,file,glb] = process.argv.slice(2);
const data=JSON.parse(readFileSync(file));
const [[x0,z0,angle],fromM,toM,half,controls]=decks[id];
const old=data.points, n=old.length;
assert.ok(data.stepM===2 && !data.alignment.mainRoad, "Expected unmodified alignment");
const road=await indexMesh(glb,old.slice(fromM/2).concat(old.slice(0,toM/2+1)),40);
const co=Math.cos(angle), si=Math.sin(angle);
const local=([x,,z])=>[(x-x0)*co+(z-z0)*si, -(x-x0)*si+(z-z0)*co];
const at=m=>old[(n+m/2)%n];
const knots=[local(at(fromM)),...controls,local(at(toM))];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
assert.ok(distance(knots[0],controls[0])<55 && distance(knots.at(-1),controls.at(-1))<80, "Changed grid frame");
// Cubic Hermite with tangents measured along the two adjoining chords.
// Arc length sampling preserves the distance scale of the physics engine.
const samples=[], length=[];
const add=p=>{
  length.push(samples.length ? length.at(-1)+distance(samples.at(-1),p) : 0);
  samples.push(p);
};
for(let i=1;i<knots.length;i++){
  const a=knots[i-1], b=knots[i], l=distance(a,b);
  const prev=knots[i-2] || local(at(fromM-6)), next=knots[i+1] || local(at(toM+6));
  const count=Math.ceil(l*3);
  for(let k=0;k<count;k++){
    const t=k/count, s=1-t;
    add(a.map((x,j)=> x*s*s*(1+2*t) + b[j]*t*t*(1+2*s)
      + l*t*s*(s*(b[j]-prev[j])/(l+distance(a,prev))-t*(next[j]-x)/(l+distance(b,next)))));
  }
}
add(knots.at(-1));
let j=0;
for(let m=fromM+2;m<toM;m+=2){
  const d=length.at(-1)*(m-fromM)/(toM-fromM);
  while(length[j+1]<d) j++;
  const [u,v]=samples[j].map((x,k)=>x+(samples[j+1][k]-x)*(d-length[j])/(length[j+1]-length[j]));
  const x=x0+co*u-si*v, z=z0+si*u+co*v;
  const ref=at(m)[1];
  const y=surfaceNear(road,x,z,ref,6) ?? surfaceNear(road,x+.15,z,ref,6) ?? surfaceNear(road,x-.15,z,ref,6);
  assert.ok(Number.isFinite(y), "No support on "+id+" at "+m);
  const ix=(n+m/2)%n;
  old[ix]=[x,y,z].map(v=>+v.toFixed(2));
  data.widths[ix]=half*2;
  data.offsets[ix]=0;
}
data.alignment.mainRoad={fromM,toM,half};
data.lengthM=+old.reduce((sum,[x,y,z],i)=>{
  const [a,b,c]=old[(i+1)%n];
  return sum+Math.hypot(a-x,b-y,c-z);
},0).toFixed(1);
data.lengthError=+(data.lengthM/(data.realKm*1000)-1).toFixed(5);
data.start.source="main-road";
console.log(id,data.lengthM,data.lengthError);
writeFileSync(file,JSON.stringify(data)+"\n");

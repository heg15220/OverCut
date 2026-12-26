// RF-3D-02/03, RNF-02/03/05, SRS §7.2. Cache-only DEM sampling. Always
// use one vertical datum per venue. Do not combine missing pixels from
// different surveys or count a smaller output grid as greater source accuracy.
import fs from "node:fs";
import {createHash} from "node:crypto";
import {projection, elevations as legacy} from "../elevation.mjs";
import {readTiff,interpolated} from "./raster.mjs";
import {mosaic} from "./mapterhorn.mjs";
import {regional} from "./local.mjs";
export {projection};

const dir = new URL("../../.cache/atlas-elevation/",import.meta.url);
const relief = JSON.parse(fs.readFileSync(new URL("./relief.json",import.meta.url)));
const metres = (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

function tiff(site) {
  const key = site.id===4 && Math.abs(site.lon+117.1956)<0.001 ? "4-coronado" : String(site.id);
  const file = new URL(key+".tif",dir), meta = new URL(key+".json",dir);
  if(!fs.existsSync(file) || !fs.existsSync(meta)) return null;
  const {geo}=projection(site), b=fs.readFileSync(file);
  const {sha256,spacingM,source,url}=JSON.parse(fs.readFileSync(meta));
  if(createHash("sha256").update(b).digest("hex")!==sha256) throw Error("Invalid 3DEP checksum "+site.id);
  const grid=readTiff(b);
  return {source,spacingM,sample:p=>interpolated(grid,...geo(p)),inputs:[{url,sha256}]};
}

function median(values) {
  const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
  return sorted[Math.floor(sorted.length/2)];
}

// Estimate the signed crossfall from multiple centred terrain transects,
// then aggregate coherent sections. A bare-earth DEM cannot see a bridge
// deck, or separate a wall from the road where the centreline is misaligned.
export function crossfall(site,xy,alt,sample) {
  const n=xy.length, closed=site.kind!=="hill";
  const index=i=>closed ? (i+n)%n : Math.min(n-1,Math.max(0,i));
  const half=site.width*0.34;
  // A large step on a temporary street course is typically a kerb, building
  // or quayside beyond its traffic lanes. Flag it before averaging.
  const limit=site.kind==="street" ? 0.1 : ["oval","trioval"].includes(site.kind) ? 0.8 : 0.22;
  const estimates=xy.map(([x,z],i)=>{
    const a=xy[index(i-1)], b=xy[index(i+1)], d=metres(a,b);
    if(!(d>0)) return null;
    const nx=(a[1]-b[1])/d,nz=(b[0]-a[0])/d;
    const across=offset=>sample([x+nx*offset,z+nz*offset]);
    const gradients=[];
    for(const f of [0.55,0.78,1]) {
      const offset=half*f;
      const left=across(-offset),right=across(offset);
      const gradient=(right-left)/(2*offset);
      if(!Number.isFinite(gradient) || Math.abs(gradient)>limit ||
         Math.abs((left+right)/2-alt[i])>0.32) continue;
      gradients.push(gradient);
    }
    if(gradients.length<2 || Math.max(...gradients)-Math.min(...gradients)>0.09) return null;
    return median(gradients);
  });
  const spacing=xy.slice(1).reduce((s,p,i)=>s+metres(p,xy[i]),0)/(n-1);
  const radius=Math.min(n-1,Math.max(3,Math.ceil(12/spacing)));
  const filtered=estimates.map((_,i)=>{
    const local=estimatesAt(estimates,i);
    if(local.length<radius+1) return null;
    return median(local);
  });
  function estimatesAt(values,i) {
    const local=[];
    for(let k=-radius;k<=radius;k++) {
      const value=values[index(i+k)];
      if(Number.isFinite(value)) local.push(value);
    }
    return local;
  }
  // Fill short gaps between reliable transects along the *road*, never
  // through the infield. Reject the entire fit if too few samples support it.
  const valid=filtered.flatMap((v,i)=>v==null?[]:[i]);
  if(valid.length<0.8*n) return null;
  const smooth=filtered.slice();
  for(let k=0;k<valid.length;k++) {
    const i=valid[k],j=valid[k+1] ?? (closed ? valid[0]+n : i);
    for(let t=i+1;t<j;t++) smooth[index(t)] = filtered[i]+(filtered[index(j)]-filtered[i])*(t-i)/(j-i);
  }
  if(!closed) {
    smooth.fill(filtered[valid[0]],0,valid[0]);
    smooth.fill(filtered[valid.at(-1)],valid.at(-1)+1);
  }
  // Weighted smoothing either side. Signed positive when the right edge rises.
  return smooth.map((v,i)=>{
    let sum=0,weights=0;
    for(let k=-radius;k<=radius;k++) {
      const g=smooth[index(i+k)];
      const w=radius+1-Math.abs(k);
      sum+=w*g;
      weights+=w;
    }
    return Math.atan(sum/weights)*180/Math.PI;
  });
}

function bounds(points) {
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...zs),bottom=Math.max(...zs);
  const size=80*Math.ceil((Math.max(right-left,bottom-top)+900)/80);
  return {x:Math.floor((left+right-size)/2),z:Math.floor((top+bottom-size)/2),n:241,step:size/240};
}

// Satellite surface models raise the ground under stands and hotels. A
// morphological opening removes features narrower than twice the radius
// and keeps slopes. Same result for the road, the terrain and the master.
const opened = new WeakMap();
function ground(site,bbox,sample) {
  const radius = relief[site.id]?.openM;
  if(!radius) return sample;
  if(opened.has(sample)) return opened.get(sample);
  const step=6, pad=radius+30, extent=(bbox.n-1)*bbox.step+2*pad, n=1+Math.ceil(extent/step);
  const x0=bbox.x-pad, z0=bbox.z-pad, inside=(v,a)=>Math.max(a,Math.min(v,a+extent-2*pad));
  let grid=Float64Array.from({length:n*n},(_,i)=>sample([inside(x0+(i%n)*step,bbox.x),inside(z0+Math.floor(i/n)*step,bbox.z)]));
  if(!grid.every(Number.isFinite)) return sample;
  const pass=(a,r,pick)=>{
    for(const [u,v] of [[1,n],[n,1]]) {
      const b=new Float64Array(a.length);
      for(let q=0;q<n;q++)for(let p=0;p<n;p++) {
        let m=a[p*u+q*v];
        for(let k=Math.max(0,p-r);k<=Math.min(n-1,p+r);k++) m=pick(m,a[k*u+q*v]);
        b[p*u+q*v]=m;
      }
      a=b;
    }
    return a;
  };
  const mean=(a,r)=>{
    for(const [u,v] of [[1,n],[n,1]]) {
      const b=new Float64Array(a.length);
      for(let q=0;q<n;q++)for(let p=0;p<n;p++) {
        let s=0,w=0;
        for(let k=Math.max(0,p-r);k<=Math.min(n-1,p+r);k++) {s+=a[k*u+q*v];w++;}
        b[p*u+q*v]=s/w;
      }
      a=b;
    }
    return a;
  };
  const r=Math.round(radius/step);
  grid=mean(pass(pass(grid,r,Math.min),r,Math.max),4);
  const f=([x,z])=>{
    const p=Math.max(0,Math.min(n-1.001,(x-x0)/step)), q=Math.max(0,Math.min(n-1.001,(z-z0)/step));
    const i=Math.floor(p), j=Math.floor(q), a=p-i, b=q-j, k=i+j*n;
    return (grid[k]*(1-a)+grid[k+1]*a)*(1-b)+(grid[k+n]*(1-a)+grid[k+n+1]*a)*b;
  };
  opened.set(sample,f);
  return f;
}

// Mean of the lower and upper envelopes at the reviewed maximum grade.
// Underpasses, new embankments and roofs do not belong to the old road.
export function limitGrade(site,alt,spacing) {
  const grade=relief[site.id]?.grade;
  if(!grade) return alt;
  const n=alt.length, low=[...alt], high=[...alt], d=grade*spacing;
  for(let k=0;k<2*n;k++) {
    const i=k%n, a=(i+n-1)%n, r=n-1-i, b=(r+1)%n;
    low[i]=Math.min(low[i],low[a]+d); high[i]=Math.max(high[i],high[a]-d);
    low[r]=Math.min(low[r],low[b]+d); high[r]=Math.max(high[r],high[b]-d);
  }
  return low.map((v,i)=>(v+high[i])/2);
}

function reconstruct(site,points,bbox,{source,spacingM,sample:raw,estimated,roadOnly}) {
  const sample=ground(site,bbox,raw);
  const alt=points.map(sample);
  if(!alt.every(Number.isFinite)) return null;
  // Former layouts keep the datum of the surveys of their venue.
  const heightBase=site.datum ?? Math.round(alt[0]);
  const {n,step,x,z}=bbox, heights=[];
  for(let row=0;row<n;row++) {
    for(let col=0;col<n;col++) {
      const h=sample([x+col*step,z+row*step]);
      if(!Number.isFinite(h)) return null;
      heights.push(Math.round((h-heightBase)*10)/10);
    }
  }
  // Large pixels do not resolve individual lanes. Avoid reading overpasses,
  // former circuits that have since been redeveloped, or tunnels as banking.
  const canBank=!estimated && !roadOnly && spacingM<=site.width/4 &&
    ![4,43,61,73,74,84,100,106,110,114,116,130,136,145,146,149,150].includes(site.id);
  const bankProfile=canBank ? crossfall(site,points,alt,sample) : null;
  return {source,spacingM,heightBase,alt:alt.map(h=>h-heightBase),terrain:{...bbox,heights},bankProfile};
}

// High-density surface samples for the Blender master only. The game loads
// the indexed, adaptively reduced mesh and never downloads this raster.
export async function detailGrid(site) {
  const {x,z,n,step}=site.terrain;
  const extent=(n-1)*step;
  const direct=regional(site) || tiff(site);
  const zoom=Math.round(Math.log2(40075016.686*Math.cos(site.lat*Math.PI/180)/(512*site.gridSpacingM)));
  const raw=site.elevationSource===direct?.source ? direct.sample :
    site.elevationSource==="Mapterhorn" ? await mosaic(site,site.terrain,zoom) : null;
  if(!raw)throw Error("Missing primary DEM for Blender "+site.id);
  const sample=ground(site,site.terrain,raw);
  const side=Math.max(257,Math.min(1537,1+128*Math.ceil(extent/(site.gridSpacingM*128))));
  const spacing=extent/(side-1);
  const heights=new Float32Array(side*side);
  for(let j=0;j<side;j++)for(let i=0;i<side;i++) {
    const h=sample([x+i*spacing,z+j*spacing]);
    if(!Number.isFinite(h))throw Error("Incomplete detail raster at "+site.id);
    heights[j*side+i]=h-site.heightBase;
  }
  return heights;
}

export async function elevations(site,points) {
  // TC2000 changed branches at pit entry. Keep the existing 1360 m
  // survey window registered to its water, canopy and district rasters.
  const own=site.window; // A former layout keeps the survey window of its venue
  const bbox=own ? {x:own[0],z:own[1],n:241,step:own[2]/240} :
    site.id===73 ? {x:-640,z:-553,n:241,step:1360/240} : bounds(points);
  const direct=regional(site) || tiff(site);
  if(direct) {
    const result=reconstruct(site,points,bbox,direct);
    if(result) return {...result,inputs:direct.inputs};
  }
  for(const zoom of [16,15,14,13,12]) {
    const sample=await mosaic(site,bbox,zoom);
    if(!sample) continue;
    const spacingM=40075016.686*Math.cos(site.lat*Math.PI/180)/(512*2**zoom);
    const result=reconstruct(site,points,bbox,{source:"Mapterhorn",spacingM,sample});
    if(result) return {...result,tiles:sample.tiles,zoom};
  }
  if(process.env.ATLAS_REQUIRE_TERRAIN==="1") throw Error("No complete terrain window for "+site.id);
  return {...await legacy(site,points),source:"Mapzen",bankProfile:null};
}

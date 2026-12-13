// RF-3D-02/03 RNF-05 SRS §7.2. Report source, sampling and slope outliers per venue.
import fs from "node:fs";
import {createHash} from "node:crypto";
import {tileUrl,tilePath} from "./mapterhorn.mjs";
import {elevations} from "./index.mjs";
const data = new URL(process.env.ATLAS_STAGE ? "../../.cache/atlas-stage/data/" : "../../../../overcut/frontend/src/modules/overcutManager/data/",import.meta.url);
const dir = new URL("../../.cache/atlas-elevation/",import.meta.url);
const read = p => JSON.parse(fs.readFileSync(new URL(p,data)));
const ids = process.argv.slice(2).map(Number);
const sites = read("atlasCatalog.json").filter(s=>s.available && (!ids.length || ids.includes(s.id)));
const rows=[],provenance=[];
const tileCache=new Map();
function tileRecord(key) {
  if(!tileCache.has(key)) {
    const sha256=createHash("sha256").update(fs.readFileSync(tilePath(key))).digest("hex");
    tileCache.set(key,{url:tileUrl(key),sha256});
  }
  return tileCache.get(key);
}
const round = x=>Math.round(x*100)/100;
for(const s of sites) {
  const prior=read("atlas/"+s.id+".json");
  const xy=prior.points.map(([x,,z])=>[x,z]);
  const {alt,source,terrain,heightBase,bankProfile,spacingM,inputs,tiles,zoom}=await elevations(s,xy);
  provenance.push({id:s.id,source,zoom,inputs:inputs ?? tiles?.map(tileRecord)});
  const old=prior.terrain;
  const coarse=old.step*(old.n-1),extent=terrain.step*(terrain.n-1);
  const banks=(bankProfile || []).filter(Number.isFinite);
  const bank=bankProfile?.map((b,i)=>b ?? prior.points[i][3]) || [];
  const diffs=(v)=>v.slice(1).map((value,k)=>Math.abs(value-v[k])/Math.hypot(xy[k+1][0]-xy[k][0],xy[k+1][1]-xy[k][1]));
  const grades=diffs(alt);
  const roadGrades=diffs(prior.points.map(p=>p[1]));
  if(prior.closed) {
    const first=prior.points[0],last=prior.points.at(-1);
    roadGrades.push(Math.abs(first[1]-last[1])/Math.hypot(first[0]-last[0],first[2]-last[2]));
  }
  // layout.mjs samples the terrain before quantising road vertices to
  // centimetres. A box centred on the rounded vertices can fall either
  // side of an integer metre. Only classify the exact rounding case.
  const roundingAxis=(axis,key)=>{
    if (terrain[key]===old[key]) return true;
    const values=xy.map(p=>p[axis]);
    const origin=(Math.min(...values)+Math.max(...values)-extent)/2;
    return Math.abs(terrain[key]-old[key])===1 &&
      Math.floor(origin-.005001)<=old[key] && Math.floor(origin+.005001)>=old[key];
  };
  const roundingOnly=extent===coarse && roundingAxis(0,"x") && roundingAxis(1,"z") &&
    (terrain.x!==old.x || terrain.z!==old.z);
  const marginM=Math.min(...xy.map(([x,z])=>Math.min(x-old.x,z-old.z,old.x+coarse-x,old.z+coarse-z)));
  if(!(marginM>0) || !roadGrades.every(Number.isFinite)) throw Error("Invalid playable route "+s.id);
  const jump=bank.slice(1).map((b,k)=>Math.abs(b-bank[k]));
  if(alt.length!==xy.length || terrain.heights.length!==terrain.n**2 ||
      !terrain.heights.every(Number.isFinite) || !alt.every(Number.isFinite)) throw Error("Invalid raster "+s.id);
  rows.push({
    id:s.id,name:s.name,source,spacingM:spacingM?round(spacingM):null,
    terrainN:terrain.n,terrainStepM:round(terrain.step),maxShiftM:Math.max(Math.abs(terrain.x-old.x),Math.abs(terrain.z-old.z),Math.abs(extent-coarse)),
    base:heightBase,relief:round(Math.max(...alt)-Math.min(...alt)),peakGrade:round(Math.max(...grades)),
    roadPeakGrade:Math.round(Math.max(...roadGrades)*10000)/10000,marginM:round(marginM),roundingOnly,
    demCrossfallShare:round(banks.length/xy.length),maxBankDEM:banks.length?round(Math.max(...banks.map(Math.abs))):null,
    maxBankJump:jump.length?round(Math.max(...jump)):null,
  });
}
console.log("Coverage",Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.source)).map(([k,a])=>[k,a.length])));
console.log("Mapzen fallback",rows.filter(r=>r.source==="Mapzen").map(r=>r.id).join(" "));
console.log("Max bank jump > 4deg",rows.filter(r=>r.maxBankJump>4).map(r=>r.id+"="+r.maxBankJump).join(" "));
console.log("Check raw DEM grade > 20%",rows.filter(r=>r.peakGrade>0.2).map(r=>r.id+"="+r.peakGrade).join(" "));
console.log("Playable road grade > 20%",rows.filter(r=>r.roadPeakGrade>.2).map(r=>r.id+"="+r.roadPeakGrade).join(" "));
console.log("Terrain origin within cm-rounding interval",rows.filter(r=>r.roundingOnly).map(r=>r.id).join(" "));
console.log("Changed terrain bbox",rows.filter(r=>r.maxShiftM>0.01&&!r.roundingOnly).map(r=>r.id).join(" "));
if(!ids.length) {
  fs.mkdirSync(dir,{recursive:true});
  const prefix=process.env.ATLAS_STAGE?"stage-":"";
  fs.writeFileSync(new URL(prefix+"audit.json",dir),JSON.stringify(rows,null,2)+"\n");
  fs.writeFileSync(new URL(prefix+"sources.json",dir),JSON.stringify(provenance,null,2)+"\n");
} else console.log(rows);

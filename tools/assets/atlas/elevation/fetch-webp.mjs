// RF-3D-03, RNF-02/05. Cache each required tile once with bounded concurrency.
import fs from "node:fs";
import sharp from "sharp";
import {setTimeout as wait} from "node:timers/promises";
import {tilesFor,tileUrl,tilePath} from "./mapterhorn.mjs";
const data = new URL(process.env.ATLAS_STAGE ? "../../.cache/atlas-stage/data/" : "../../../../overcut/frontend/src/modules/overcutManager/data/",import.meta.url);
const dir = new URL("../../.cache/atlas-elevation/",import.meta.url);
fs.mkdirSync(new URL("webp/",dir),{recursive:true});
const read = p => JSON.parse(fs.readFileSync(new URL(p,data)));
const ids = process.argv.slice(2).filter(arg=>/^\d+$/.test(arg)).map(Number);
const fine = process.argv.includes("--fine");
// RF-3D-03 §7.2. A new geolocated route has no stage file until the first
// terrain pass. Seed only explicitly selected sites, then use the exact
// bounds from the layout for all later builds.
const seed = process.argv.includes("--seed");
if(seed && !ids.length) throw Error("--seed requires explicit site IDs");
const catalogue = seed ? JSON.parse(fs.readFileSync(new URL("../sites.json",import.meta.url))) : read("atlasCatalog.json");
const sites = catalogue.filter(s=>(seed || s.available) && (ids.length ? ids.includes(s.id) : s.country!=="US"));
if(seed && (sites.length!==new Set(ids).size || sites.some(s=>![s.lat,s.lon,s.length].every(Number.isFinite))))
  throw Error("Unknown or ungeolocated site requested");
const missing = new Set(), seen = new Set();
const headers={"User-Agent":"OverCut-Atlas/1.0 (+https://github.com/heg15220/OverCut)"};
const att=new URL("attribution.json",dir);
if(!fs.existsSync(att)) {
  const r=await fetch("https://download.mapterhorn.com/attribution.json",{headers});
  if(!r.ok) throw Error("Attribution HTTP "+r.status);
  fs.writeFileSync(att,JSON.stringify(await r.json()));
}
async function collect(key) {
  if(fs.existsSync(tilePath(key)) || missing.has(key)) return;
  for(let i=0;i<3;i++) {
    try {
      const r=await fetch(tileUrl(key),{headers,signal:AbortSignal.timeout(20000)});
      if(r.status===404 || r.status===204) {missing.add(key);return;}
      if(!r.ok) throw Error("HTTP "+r.status);
      const b=Buffer.from(await r.arrayBuffer());
      const m=await sharp(b).metadata();
      if(m.format!=="webp" || m.width!==512 || m.height!==512) throw Error("Bad tile "+key);
      fs.writeFileSync(tilePath(key),b);
      return;
    } catch(e) {
      if(i===2) {console.warn(key,e.message);return;}
      await wait(1000*(i+1));
    }
  }
}

const jobs = new Map();
for(const s of sites) {
  if(s.id===4) Object.assign(s,{lat:32.7083,lon:-117.1956});
  const radius = Math.max(1400,Math.ceil(s.length*.31+500));
  const terrain=s.id===4 ? {x:-2300,z:-2300,n:2,step:4600} : seed ?
    {x:-radius,z:-radius,n:2,step:radius*2} : read("atlas/"+s.id+".json").terrain;
  const zoom = fine && ["FR","GB","ES","BE","NO","DE","AT","PT","JP"].includes(s.country)
    ? s.id===70 ? 15 : 16
    : (s.id===70 || s.country==="AU" || s.country==="IT" || s.country==="NL") ? 14 : 15;
  jobs.set(s,[terrain,zoom]);
}
async function worker(queue) {
  while(queue.length) {
    const key=queue.shift();
    await collect(key);
    await wait(180);
  }
}
while(jobs.size) {
  const queue=[];
  for(const [s,[terrain,zoom]] of jobs) {
    const keys=tilesFor(s,terrain,zoom);
    for(const k of keys) if(!seen.has(k)&&!fs.existsSync(tilePath(k))) {queue.push(k);seen.add(k);}
  }
  console.log("Requested",jobs.size,"sites",queue.length,"new tiles");
  await Promise.all(Array.from({length:5},()=>worker(queue)));
  for(const [s,[terrain,zoom]] of jobs) {
    const keys=tilesFor(s,terrain,zoom);
    const count=keys.filter(k=>fs.existsSync(tilePath(k))).length;
    console.log("Site",s.id,"z",zoom,count+"/"+keys.length);
    if(zoom<=12 || count===keys.length) jobs.delete(s);
    else jobs.set(s,[terrain,zoom-1]);
  }
}

// RF-3D-02/03 RNF-04/05 §7.2. Prepare only the requested sites, even
// before their new layouts have been installed into the manager.
import fs from "node:fs";
import { tiles, buildingTiles } from "../maps.mjs";
import { file, provision } from "./region.mjs";
const sites=JSON.parse(fs.readFileSync(new URL("../sites.json",import.meta.url)));
const ids=process.argv.slice(2).filter(s=>/^\d+$/.test(s)).map(Number);
if(!ids.length) throw Error("Provide one or more site IDs");
const wanted=new Map();
for(const id of ids){
  const site=sites.find(s=>s.id===id);
  if(!site?.lat || !site?.lon) throw Error("Unknown site "+id);
  const layout=file("atlas-stage/data/atlas/"+id+".json");
  const buildings=fs.existsSync(layout)
    ? buildingTiles(site,JSON.parse(fs.readFileSync(layout)).points)
    : tiles({...site,length:Math.min(3500,site.length)});
  for(const t of [...tiles(site),...buildings]){
    if(!fs.existsSync(t.file)) wanted.set(t.file,{level:t.z,i:t.x,j:t.y,path:t.file});
  }
}
console.log("Missing",wanted.size,"OpenFreeMap tiles");
if(!process.argv.includes("--inventory")) await provision(wanted);

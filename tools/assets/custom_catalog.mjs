// RF-CAR-01/02, RF-STF-02. Run with Node 24+ after caching F1DB (same DB as season packs).
import { DatabaseSync } from "node:sqlite";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import "./engine_loader.mjs";
import reference from "../../overcut/frontend/src/modules/overcutManager/data/reference.js";
const { prepareReference } = await import("../../overcut/frontend/src/modules/overcutManager/engine/world.js");
const { seasonPackYears } = await import("../../overcut/frontend/src/modules/overcutManager/engine/packs/seasonPacks.js");

const data = new URL("../../overcut/frontend/src/modules/overcutManager/data/", import.meta.url);
const db = new DatabaseSync(process.argv[2] || fileURLToPath(new URL(".cache/f1db/f1db.db", import.meta.url)), {readOnly: true});
const rows = sql => db.prepare(sql).all();
const { career: weights } = JSON.parse(readFileSync(new URL("balance/custom-season.json", data)));
// Mirror OvercutTrayectoriaController.buildDriverRatings for years without a trained pack.
const drivers = {};
for (const d of rows(`SELECT d.id,d.name,lower(c.alpha2_code) nat,substr(d.date_of_birth,1,4) born,
 d.total_podiums podiums,d.total_race_wins wins,d.total_championship_wins titles
 FROM driver d JOIN country c ON d.nationality_country_id=c.id ORDER BY d.name`)) {
  const years = rowsForDriver(d.id);
  let hash = 0;
  for (let i=0;i<d.name.length;i++) hash = (31*hash+d.name.charCodeAt(i)) | 0;
  const jitter = Math.abs(hash) % (2*weights.spread+1) - weights.spread;
  const score = weights.base + Math.sqrt(d.podiums)*weights.podiumRoot + d.wins*weights.win +
    d.titles*weights.title + years.length*weights.season + jitter;
  drivers[d.id] = {name:d.name,nat:d.nat,born:Number(d.born),years,rating:Math.min(weights.max,Math.max(weights.min,Math.round(score)))};
}
function rowsForDriver(id) {
  return db.prepare("SELECT year FROM season_driver WHERE driver_id=? ORDER BY year").all(id).map(row=>row.year);
}
const layouts = {};
const refs = prepareReference(reference).racesByYear;
const byCircuit = {};
for (const r of rows(`SELECT r.circuit_layout_id id,r.circuit_id venue,r.year,r.date,r.course_length km,
 r.laps,r.circuit_type type,c.name,c.place_name place,lower(n.alpha2_code) country
 FROM race r JOIN circuit c ON c.id=r.circuit_id JOIN country n ON n.id=c.country_id ORDER BY r.date`)) {
  const match = Object.entries(refs[r.year] || {}).find(([,e])=>e.date===r.date.slice(5));
  if (match) byCircuit[r.venue]=match[1].circuit;
  const years = layouts[r.id]?.years || [];
  years.push(r.year);
  layouts[r.id]={...r,years,gp:match?.[0]};
}
for (const r of Object.values(layouts)) r.ref = byCircuit[r.venue];
// RF-3D-03. Historic careers are built synchronously. Keep just the packed
// racing path, heights and pit lane here, leaving the 3D terrain lazy.
const { atlasRace } = await import("../../overcut/frontend/src/modules/overcutManager/engine/atlasRace.js");
const { loadSite } = await import("../../overcut/frontend/src/modules/overcutManager/components/atlas/atlasData.js");
const { siteByLayout } = await import("../../overcut/frontend/src/modules/overcutManager/engine/atlasGrandPrix.js");
// Sochi left the Atlas, but its season keeps the measured path.
const { "sirius-1": sochi } = JSON.parse(readFileSync(new URL("atlasGrandPrixRoutes.json",data)));
const routes = { "sirius-1": sochi };
for (const [layout, siteId] of Object.entries(siteByLayout)) {
  if (layouts[layout]) routes[layout] = atlasRace(await loadSite(siteId));
}
// Madrid has no pre-2025 sketch. Project the cached bacinger/f1-circuits centreline to local metres.
const { encodePath } = await import("../../overcut/frontend/src/modules/overcutManager/engine/atlasPath.js");
const geo = new URL(".cache/geo/", import.meta.url);
const features = JSON.parse(readFileSync(new URL("f1-circuits.geojson",geo))).features;
const coords = features.find(f=>f.properties.id==="es-2026").geometry.coordinates;
const [lon,lat] = coords[0];
const points = [];
const scale = 6371000 * Math.PI / 180;
const metres = coords.map(([x,y])=>[(x-lon)*scale*Math.cos(lat*Math.PI/180),(lat-y)*scale]);
for (let i=0;i<metres.length-1;i++) {
  const [x,z]=metres[i], dx=metres[i+1][0]-x, dz=metres[i+1][1]-z;
  const count=Math.ceil(Math.hypot(dx,dz)/5);
  for (let j=0;j<count;j++) points.push([x+dx*j/count,0,z+dz*j/count]);
}
layouts["madring-1"].path=encodePath({closed:true,points});
const attribution = readFileSync(new URL("LICENSE.md",geo),"utf8").replaceAll("\r","");

for (const y of seasonPackYears()) {
  const pack = JSON.parse(readFileSync(new URL("seasons/"+y+".json",data)));
  for (const d of pack.drivers) {
    const driver = drivers[d.id] ||= {name:d.name,nat:d.nationality,born:Number(d.dateOfBirth?.slice(0,4)),years:[]};
    if (!driver.years.includes(y)) driver.years.push(y);
    (driver.packs ||= []).push(y);
  }
  for (const e of pack.calendar) if (!layouts[e.layoutId]) throw Error(e.layoutId);
}
db.close();
writeFileSync(new URL("atlasGrandPrixRoutes.json",data),JSON.stringify(routes)+"\n");
writeFileSync(new URL("customCatalog.json",data),JSON.stringify({drivers,layouts,attribution})+"\n");
console.log(Object.keys(drivers).length,Object.keys(layouts).length,Object.values(layouts).filter(r=>!r.ref).map(r=>r.id));

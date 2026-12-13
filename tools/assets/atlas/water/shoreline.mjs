// RF-3D-02/03/04 RNF-05/07 §7.2. North-up water polygons at two scales.
// Clip vector-tile buffer zones before joining neighbouring polygons in
// hydrography.py. No network access during a race or a Blender rebuild.
import fs from "node:fs";
import { createHash } from "node:crypto";
import { VectorTile, classifyRings } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { collect, provision, sites, file } from "../context/region.mjs";

const selected = process.argv.slice(2).filter(s=>/^\d+$/.test(s)).map(Number);
const urls = new Map(), layers = new Map();

function extract({key,path,rect}) {
  const data = fs.readFileSync(path);
  const sha256 = createHash("sha256").update(data).digest("hex");
  const water = new VectorTile(new Pbf(data)).layers.water;
  const shapes = [];
  const [z,x,y] = key.split("-").map(Number);
  const lat = v => Math.atan(Math.sinh(Math.PI*(1-2*(y+v)/2**z)));
  const north = lat(0), arc = lat(1)-north;
  const cm = x => Math.round(x*100)/100;
  for (let i=0;i<(water?.length || 0);i++) {
    const feature = water.feature(i);
    const { brunnel, layer, class: kind, intermittent } = feature.properties;
    if (feature.type!==3 || brunnel==="tunnel" || layer<0 || +intermittent===1) continue;
    const project = p => [cm(rect[0]+(rect[2]-rect[0])*p.x/feature.extent),
      cm(rect[1]+(rect[3]-rect[1])*(lat(p.y/feature.extent)-north)/arc)];
    for (const polygon of classifyRings(feature.loadGeometry())) {
      shapes.push([kind,polygon.map(ring=>ring.map(project))]);
    }
  }
  return {z,x,y,rect:rect.map(cm),sha256,shapes};
}

for (const site of sites) {
  if (selected.length && !selected.includes(site.id)) continue;
  layers.set(site,[...collect(site,14,urls),...collect(site,12,urls)]);
}
console.log("Hydrography",layers.size,"sites",urls.size,"tiles needed");
if (!process.argv.includes("--inventory")) {
  await provision(urls);
  fs.mkdirSync(file("atlas-hydro/raw/"),{recursive:true});
  for (const [site,tiles] of layers) {
    const row = {id:site.id,origin:[site.lon,site.lat],tiles:tiles.map(extract)};
    fs.writeFileSync(file("atlas-hydro/raw/"+site.id+".json"),JSON.stringify(row));
  }
}

// RF-3D-02/03 RNF-05/07 §7.2. Metric vector mosaics with a common tile
// cache for water and distant buildings. The simulator never fetches these.
import fs from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { projection } from "../elevation.mjs";

const cache = new URL("../../.cache/", import.meta.url);
export const file = rel => new URL(rel, cache);
const read = rel => JSON.parse(fs.readFileSync(file(rel)));
const headers = {"User-Agent":"OverCut-Atlas/1.0 (+https://github.com/heg15220/OverCut)"};
export const sites = read("atlas-stage/data/atlasCatalog.json").filter(s=>s.available);

export function collect(site, level, urls, requested = 0) {
  const { geo, local } = projection(site);
  const { x, z, size } = read("atlas-distance/"+site.id+".json");
  const width = level === 12 ? size : read("atlas-stage/data/atlas/"+site.id+".json").terrain;
  const n = 2 ** level, span = Math.min(size, Math.max(requested, typeof width === "number" ? width : width.step*(width.n-1)));
  // The detailed grid and outer shell are concentric to within rounding.
  const tile = ([lon,lat]) => [Math.floor(n*(lon+180)/360),
    Math.floor(n*(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2)];
  const point = (a,b) => local([360*a/n-180,Math.atan(Math.sinh(Math.PI*(1-2*b/n)))*180/Math.PI]);
  const start = (size-span)/2 - 2;
  const [x0,y0] = tile(geo([x+start,z+start]));
  const [x1,y1] = tile(geo([x+size-start,z+size-start]));
  const tiles = [];
  for (let i=x0;i<=x1;i++) for (let j=y0;j<=y1;j++) {
    const key = [level,i,j].join("-");
    const path = file("atlas/maps/"+key+".pbf");
    if (!fs.existsSync(path)) urls.set(key,{level,i,j,path});
    tiles.push({key,path,rect:[...point(i,j),...point(i+1,j+1)]});
  }
  return tiles;
}

async function download(urls) {
  const meta = await fetch("https://tiles.openfreemap.org/planet",{headers,signal:AbortSignal.timeout(25000)});
  if (!meta.ok) throw Error("OpenFreeMap "+meta.status);
  const [template] = (await meta.json()).tiles;
  if (!template.startsWith("https://tiles.openfreemap.org/")) throw Error("Check tile provider");
  const jobs = [...urls.values()];
  const missing = [];
  await Promise.all(Array.from({length:3},async()=>{
    while (jobs.length) {
      const { level, i, j, path } = jobs.shift();
      for (let k=0;k<4;k++) {
        try {
          const url = template.replace("{z}",level).replace("{x}",i).replace("{y}",j);
          const r = await fetch(url,{headers,signal:AbortSignal.timeout(22000)});
          if (!r.ok) throw Error("Tile "+r.status);
          const data = Buffer.from(await r.arrayBuffer());
          if (!data.length) throw Error("Empty tile without provenance");
          new VectorTile(new Pbf(data)); // decode the protobuf before committing it
          fs.writeFileSync(path,data,{flag:"wx"});
          break;
        } catch(e) {
          if (k===3) missing.push([level,i,j,String(e)]);
          else await wait(750*2**k);
        }
      }
      await wait(180);
    }
  }));
  if (missing.length) throw Error(JSON.stringify(missing.slice(0,8)));
}

export async function provision(urls) {
  if (urls.size && !process.argv.includes("--fetch")) throw Error("Missing vector tiles. Run with --fetch.");
  fs.mkdirSync(file("atlas/maps/"),{recursive:true});
  if (urls.size) await download(urls);
}

// RF-3D-02/03/04 RNF-05/07 §7.2. OpenFreeMap / OpenStreetMap in the
// circuit's local frame. Buildings with no height keep the tile default.
import fs from "node:fs";
import { createHash } from "node:crypto";
import { VectorTile, classifyRings } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { collect, provision, sites, file } from "./region.mjs";

const selected = process.argv.slice(2).filter(s=>/^\d+$/.test(s)).map(Number);
const urls = new Map(), layers = new Map();

function extract({key,path,rect}) {
  const data = fs.readFileSync(path);
  const sha256 = createHash("sha256").update(data).digest("hex");
  const buildings = new VectorTile(new Pbf(data)).layers.building;
  const shapes = [];
  const [z,x,y] = key.split("-").map(Number);
  const lat = v => Math.atan(Math.sinh(Math.PI*(1-2*(y+v)/2**z)));
  const north = lat(0), arc = lat(1)-north;
  const cm = x => Math.round(x*100)/100;
  for (let i=0;i<(buildings?.length || 0);i++) {
    const feature = buildings.feature(i);
    const { brunnel, layer, render_height:h, render_min_height:b, hide_3d, colour } = feature.properties;
    if (feature.type!==3 || brunnel==="tunnel" || layer<0 || hide_3d || h<2 || h>600 || b<0 || b>=h) continue;
    const project = p => [cm(rect[0]+(rect[2]-rect[0])*p.x/feature.extent),
      cm(rect[1]+(rect[3]-rect[1])*(lat(p.y/feature.extent)-north)/arc)];
    for (const polygon of classifyRings(feature.loadGeometry())) {
      const ring=polygon[0];
      // Retain seam fragments until they can be stitched by a real
      // intersection. Vector tiles can aggregate thousands of buildings
      // into a single feature, so a feature id is not a building id.
      if (ring.length<4 || ["x","y"].some(k=>ring.every(p=>p[k]<0)||ring.every(p=>p[k]>feature.extent))) continue;
      const area=Math.abs(ring.slice(1).reduce((a,p,i)=>a+p.x*ring[i].y-p.y*ring[i].x,0))*.5;
      if (h<=10 && area*(rect[2]-rect[0])*(rect[3]-rect[1])/(feature.extent**2)<20) continue;
      shapes.push([h||5,b||0,colour||null,polygon.map(ring=>ring.map(project))]);
    }
  }
  return {z,x,y,rect:rect.map(cm),sha256,shapes};
}

// Extend the footprint search on street layouts, along the coast and
// around urban stadiums. The detailed terrain always stays covered.
const districts = new Map([
  [4,10000],[5,7800],[6,7800],[7,6800],[9,9200],[10,6200],[11,6600],
  [28,5400],[40,6500],[43,11200],[47,11000],[57,8800],[63,10000],
  [69,9000],[71,7400],[74,7600],[82,10800],[95,7600],[98,10500],
  [108,5900],[126,8000],[147,9000],[151,8400],
  [153,9600],[154,9200],[155,9200],[156,6400],[157,7300],
  [158,7600],[159,8000],[160,9600],[161,9000],[163,7400],
]);
for (const site of sites) {
  if (selected.length && !selected.includes(site.id)) continue;
  const span = districts.get(site.id) || 0;
  layers.set(site,{span,tiles:site.id===116 ? [] : collect(site,14,urls,span)});
}
console.log("Skyline",layers.size,"sites",urls.size,"tiles needed");
if (!process.argv.includes("--inventory")) {
  await provision(urls);
  fs.mkdirSync(file("atlas-skyline/raw/"),{recursive:true});
  for (const [site,{span,tiles}] of layers) {
    const row = {id:site.id,origin:[site.lon,site.lat],span,tiles:tiles.map(extract)};
    fs.writeFileSync(file("atlas-skyline/raw/"+site.id+".json"),JSON.stringify(row));
  }
}

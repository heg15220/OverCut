// RF-3D-02/03, RNF-02/03/05. Offline terrain cache, never requested by the game.
import fs from "node:fs";
import {createHash} from "node:crypto";
import {setTimeout as wait} from "node:timers/promises";
import {projection} from "../elevation.mjs";
import {readTiff} from "./raster.mjs";

const data = new URL(process.env.ATLAS_STAGE ? "../../.cache/atlas-stage/data/" : "../../../../overcut/frontend/src/modules/overcutManager/data/",import.meta.url);
const dir = new URL("../../.cache/atlas-elevation/",import.meta.url);
fs.mkdirSync(dir,{recursive:true});
const read = p => JSON.parse(fs.readFileSync(new URL(p,data)));
const ids = process.argv.slice(2).map(Number);
const sites = read("atlasCatalog.json").filter(s=>s.available && s.country==="US" && (!ids.length || ids.includes(s.id)));

async function collect(s) {
  // A new centre for Naval Base Coronado was confirmed by the route audit.
  // Cache it separately so a stale cropped file cannot accidentally be used.
  const key = s.id===4 ? "4-coronado" : String(s.id);
  const file = new URL(key+".tif",dir), meta = new URL(key+".json",dir);
  if (fs.existsSync(file) && fs.existsSync(meta) && !process.env.ATLAS_REFRESH) return;
  if([4,68].includes(s.id))s=JSON.parse(fs.readFileSync(new URL("../sites.json",import.meta.url))).find(row=>row.id===s.id);
  const {x,z,n,step} = s.id===4 ? {x:-2300,z:-2300,n:2,step:4600} :
    s.id===68 ? {x:-1100,z:-1100,n:2,step:2200} : read("atlas/"+s.id+".json").terrain;
  const {geo} = projection(s);
  const pad = s.id===74 ? 260 : 64;
  const size = (n-1)*step+2*pad;
  const [w,north] = geo([x-pad,z-pad]), [e,south] = geo([x-pad+size,z-pad+size]);
  const pixels = Math.min(2560,Math.ceil(size/128/1.25)*128);
  const search = new URLSearchParams({
    bbox:[w,south,e,north].join(","),bboxSR:"4326",imageSR:"4326",
    size:pixels+","+pixels,format:"tiff",pixelType:"F32",
    interpolation:"RSP_BilinearInterpolation",adjustAspectRatio:"false",f:"image",
  });
  for (let i=0;i<3;i++) {
    // Smaller services sometimes reject large exports. Make an independent
    // request at a different grid size; record the actual sampling distance.
    const count = [pixels,pixels+128,pixels-128][i];
    search.set("size",count+","+count);
    const url = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?"+search;
    try {
      const response = await fetch(url,{headers:{"User-Agent":"OverCut-Atlas/1.0 (+https://github.com/heg15220/OverCut)"}, signal:AbortSignal.timeout(90000)});
      if (!response.ok) throw Error("HTTP "+response.status);
      const b = Buffer.from(await response.arrayBuffer());
      const grid = readTiff(b);
      if (Math.abs(grid.west-w)>1e-7 || Math.abs(grid.north-north)>1e-7 ||
          Math.abs(grid.west+grid.dx*grid.width-e)>1e-7 || Math.abs(grid.north-grid.dy*grid.height-south)>1e-7) throw Error("Unexpected extent");
      if (grid.width!==count || grid.height!==count || !Number.isFinite(grid.at(count/2,count/2))) throw Error("Invalid raster size or missing central sample");
      const sha256 = createHash("sha256").update(b).digest("hex");
      fs.writeFileSync(file,b);
      fs.writeFileSync(meta,JSON.stringify({name:s.name,url,sha256,source:"USGS 3DEP",pixels:count,spacingM:size/count,datum:"WGS84",fetched:new Date().toISOString()})+"\n");
      console.log(s.id,s.name,count+"²",b.length);
      return;
    } catch (e) {
      console.warn("Failed",s.id,e.message,e.cause?.message || "");
      if (i===2) {process.exitCode=1;return;}
      await wait(3000*(i+1));
    }
  }
}
async function worker() {
  while (sites.length) {
    await collect(sites.shift());
    await wait(500);
  }
}
await Promise.all([worker(),worker(),worker()]);

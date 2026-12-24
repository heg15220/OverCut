// RF-3D-02 RNF-07. Re-sample only the corridor of reviewed public WMS
// orthophotos. Offline measurements only, never distribute the detail tiles.
import {readFileSync, writeFileSync, mkdirSync, existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import sharp from "sharp";
const root = fileURLToPath(new URL("../../.cache/", import.meta.url));
const read = file => JSON.parse(readFileSync(root+file));
const ids = process.argv.slice(2).map(Number);
for (const id of ids) {
  const m = read("atlas-ortho/"+id+".json");
  const wms = new URL(m.requests?.[0] || m.url);
  if (!wms.searchParams.has("LAYERS") || !["www.ign.es","geo4.service24.rlp.de","data.geopf.fr",
      "service.pdok.nl","geoservices.wallonie.be","geodienste.sachsen.de","owsproxy.lgl-bw.de",
      "www.geodatenportal.sachsen-anhalt.de","geo.api.vlaanderen.be"].includes(wms.host)) continue;
  const size=["service.pdok.nl","geo.api.vlaanderen.be"].includes(wms.host)?2048:3072;
  const [a,b,c,d]=m.bbox, n=Math.ceil(m.size/(size===2048?540:810)), tile=m.size/n;
  const dir=root+"atlas-edges/"+id+"/";
  mkdirSync(dir,{recursive:true});
  const keys=new Set();
  const {ribbons}=read("atlas-stage/scene/"+id+"/frames.json");
  for (const [x,z] of ribbons) for(const dx of [-50,50]) for (const dz of [-50,50]) {
    const col=Math.floor((x+dx-m.x)/tile), row=Math.floor((z+dz-m.z)/tile);
    if(col>=0 && col<n && row>=0 && row<n)keys.add(row*n+col);
  }
  const entries=[];
  let failures=0;
  for(const key of keys){
    const row=Math.floor(key/n),col=key%n, file=key+".jpg";
    const url=new URL(wms), params=url.searchParams;
    params.set("WIDTH",size); params.set("HEIGHT",size);
    params.set("BBOX",[a+col*(c-a)/n,d-(row+1)*(d-b)/n,a+(col+1)*(c-a)/n,d-row*(d-b)/n].map(v=>v.toFixed(5)).join(","));
    if(wms.host==="www.ign.es"){
      params.set("VERSION","1.1.1");params.delete("CRS");params.set("SRS","EPSG:3857");
    }
    try {
      if(!existsSync(dir+file)){
        const res=await fetch(url,{signal:AbortSignal.timeout(22000)});
        if(!res.ok) throw Error(res.status);
        const bytes=Buffer.from(await res.arrayBuffer());
        const meta=await sharp(bytes).metadata();
        if(meta.width!==size || meta.height!==size || bytes.length<90000) throw Error("unusable tile");
        writeFileSync(dir+file,bytes);
      }
      entries.push({row,col,file});
    }catch(error){console.warn(id,key,error.message);if(++failures>=2)break;}
  }
  if(entries.length)writeFileSync(dir+"index.json", JSON.stringify({source:m.source,bbox:m.bbox,n,size,entries}));
  console.log(id,entries.length,keys.size);
}

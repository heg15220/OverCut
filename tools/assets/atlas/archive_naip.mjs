// SRS §7.2 RF-3D-02/03 RNF-05/07. Reproject original USDA public-domain
// NAIP tiles from a matching vintage. Requests only the required COG blocks.
// https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-national-agriculture-imagery-program-naip
import fs from "node:fs";
import sharp from "sharp";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {fileURLToPath,pathToFileURL} from "node:url";
import {projection} from "./elevation.mjs";
const cache=new URL("../.cache/",import.meta.url);
const require=createRequire(new URL("atlas-js/geo.cjs",cache));
const proj4=require("proj4");
const {fromUrl}=await import(pathToFileURL(require.resolve("geotiff").replace(/dist-node/,"dist-module")));
const api="https://planetarycomputer.microsoft.com/api/";
const out=new URL("atlas-naip/",cache);
const read=file=>JSON.parse(fs.readFileSync(file));
fs.mkdirSync(out,{recursive:true});
// Former venues need a flight from before closure. The selected Kentucky
// and Dover mosaics also avoid discontinuities in later tile coverage.
const years={61:2009,68:2017,82:2021,84:2018,101:2010,108:2021,114:2021,115:2020,130:2016,135:2010,
  136:2007,145:2007,146:2008,149:2009,150:2009};
// Once the 2010+ survey image has been checked and digitised, request a
// separate period raster where the historic mosaic is a closer visual match.
const periodYears={61:2008,149:2008,150:2009};
let sas;
async function get(url) {
  const r=await fetch(url,{headers:{"User-Agent":"OverCut geographic catalogue/2"},signal:AbortSignal.timeout(60000)});
  if(!r.ok)throw Error(r.status+" "+r.statusText);
  return r.json();
}
async function items(id,bbox,key,referenceYear) {
  const file=new URL(key+"-items.json",out);
  if(!fs.existsSync(file)) {
    const bounds=[...proj4("EPSG:3857","EPSG:4326",bbox.slice(0,2)),...proj4("EPSG:3857","EPSG:4326",bbox.slice(2))];
    const stac=await get(api+"stac/v1/search?collections=naip&limit=1000&bbox="+bounds.join(","));
    const list=stac.features.map(({id,properties,assets,bbox})=>({id,date:properties.datetime.slice(0,10),url:assets.image.href,bounds:bbox}));
    fs.writeFileSync(file,JSON.stringify(list));
  }
  const target=Number(process.env.ATLAS_NAIP_YEAR)||referenceYear||years[id]||2026;
  if (!Number.isInteger(target) || target<1990 || target>2100) throw Error("Invalid NAIP year");
  const score=f=>Math.abs(+f.date.slice(0,4)-target)+(+f.date.slice(0,4)>target?0.25:0);
  return read(file).sort((a,b)=>score(a)-score(b));
}
// USDA's historical image service predates the 2010 STAC collection.
async function historical(id,meta,year,key=id) {
  const width=year===2007&&[136,145].includes(+id)?1536:Math.min(4096,Math.ceil(meta.size/256)*256);
  const endpoint="https://imagery.geoplatform.gov/iipp/rest/services/NAIP/NAIP"+year+"_CONUS/ImageServer";
  const request = new URL(endpoint+"/exportImage");
  request.search=new URLSearchParams({bbox:meta.bbox.join(","),bboxSR:"3857",imageSR:"3857",
    size:width+","+width,format:"jpg",f:"image",adjustAspectRatio:"false"});
  const archived=new URL("geoplatform-"+year+"-"+createHash("sha256").update(request.href).digest("hex").slice(0,16)+".jpg",out);
  let bytes;
  if(fs.existsSync(archived))bytes=fs.readFileSync(archived);
  else {
    const response=await fetch(request,{signal:AbortSignal.timeout(120000),headers:{"User-Agent":"OverCut geographic catalogue/2"}});
    if(!response.ok||!response.headers.get("content-type")?.includes("image"))throw Error("NAIP HTTP "+response.status);
    bytes=Buffer.from(await response.arrayBuffer());
  }
  const image=sharp(bytes), info=await image.metadata();
  if(info.width!==width||info.height!==width)throw Error("Unexpected NAIP dimensions");
  const sample=await image.resize(192).greyscale().raw().toBuffer();
  if(sample.filter(x=>x<3||x>252).length>sample.length*0.04 || new Set(sample).size<32)throw Error("No historical coverage");
  const sha256=createHash("sha256").update(bytes).digest("hex");
  const flights=[{id:"NAIP"+year+"_CONUS",url:request.href,date:String(year),pixelSizeM:1,epsg:3857,sha256}];
  fs.writeFileSync(archived,bytes);
  fs.writeFileSync(new URL(key+".jpg",out),bytes);
  fs.writeFileSync(new URL(key+".json",out),JSON.stringify({...meta,width,source:"USDA NAIP "+year,url:endpoint,flights}));
  console.log(id,year,sha256.slice(0,12));
}

async function make(id) {
  const period=process.argv.includes("--period");
  const periodKey=period?id+".period":id;
  if(period&&!periodYears[id])throw Error("No earlier flight selected for "+id);
  if(process.argv.includes("--activate")) {
    const meta=read(new URL(periodKey+".json",out));
    if(!meta.flights?.length||meta.id!==Number(id))throw Error("Missing historical input "+id);
    for(const ext of [".jpg",".json"]){
      const backup=new URL(id+".modern"+ext,out), target=new URL("atlas-ortho/"+id+ext,cache);
      if(!fs.existsSync(backup))fs.copyFileSync(target,backup);
      fs.copyFileSync(new URL(periodKey+ext,out),target);
    }
    return;
  }
  let meta=read(new URL("atlas-ortho/"+id+".json",cache));
  const wide=process.argv.includes("--wide");
  let referenceYear;
  const staged=process.argv.includes("--staged");
  if(wide || staged){
    const site=read(new URL("atlas-stage/data/atlasCatalog.json",cache)).find(s=>s.id===Number(id));
    const {geo}=projection(site);
    const {terrain}=read(new URL("atlas-stage/data/atlas/"+id+".json",cache));
    const pad=wide?850:0;
    const x=terrain.x-pad,z=terrain.z-pad,size=terrain.step*(terrain.n-1)+2*pad;
    const mercator=p=>proj4("EPSG:4326","EPSG:3857",geo(p));
    const bbox=[...mercator([x,z+size]),...mercator([x+size,z])];
    meta={id:Number(id),x,z,size,bbox};
    if(wide && process.argv.includes("--survey")) {
      // A reference image can predate a centreline correction, notably
      // Wild West. Keep its exact Mercator footprint for hash verification.
      const survey=read(new URL("./context/stands/"+id+".json",import.meta.url));
      referenceYear=Number(survey.dates[0].slice(0,4));
      const {local}=projection(site);
      const localAt=point=>local(proj4("EPSG:3857","EPSG:4326",point));
      const [west,south,east,north]=survey.bbox;
      const [x0,z0]=localAt([west,north]);
      const [x1,z1]=localAt([east,south]);
      meta={id:Number(id),x:x0,z:z0,size:(x1-x0+z1-z0)/2,bbox:survey.bbox};
    }
  }
  if(period)return historical(id,meta,periodYears[id],periodKey);
  const key=wide?id+".wide":id;
  const year=Number(process.env.ATLAS_NAIP_YEAR)||years[id];
  if(year===2007 && !process.argv.includes("--list"))return historical(id,meta,year);
  const {bbox}=meta, [x0,y0,x1,y1]=bbox;
  const indexKey=wide||staged?key+"-"+createHash("sha256").update(bbox.join(",")).digest("hex").slice(0,12):key;
  const list=await items(id,bbox,indexKey,referenceYear);
  console.log(id, [...new Set(list.map(t=>t.date.slice(0,4)))].join(" "));
  if(process.argv.includes("--list"))return;
  if(!list.length)throw Error("No NAIP items covering the selected window");
  const width=meta.size>2100||(!years[id]&&list[0].id.includes("_030_"))?4096:2048;
  const data = Buffer.alloc(width*width*3);
  const flights=[];
  let valid=0;
  for (const f of list) {
    if(valid>0.99999*width*width || f.date.slice(0,4)!==list[0].date.slice(0,4))break;
    // Do not write short-lived tokens to files or console output.
    if(!sas)sas=(await get(api+"sas/v1/token/naip")).token;
    const tiff=await fromUrl(f.url+"?"+sas,{blockSize:262144,cacheSize:100});
    const image=await tiff.getImage();
    const [ox,oy]=image.getOrigin(),[rx,ry]=image.getResolution();
    const epsg=image.getGeoKeys().ProjectedCSTypeGeoKey;
    if(![269,326].includes(Math.floor(epsg/100)))throw Error("Unexpected UTM datum "+epsg);
    const utm=proj4("EPSG:3857","+proj=utm +zone="+(epsg%100)+" +datum="+(epsg>30000?"WGS84":"NAD83")+" +units=m +no_defs");
    // Interpolate the projection over small tiles. Subpixel phase relative
    // to both cell centres is preserved at every window edge.
    const corners=([u,v])=>{
      const [x,y]=utm.forward([x0+(x1-x0)*(u+0.5)/width,y1-(y1-y0)*(v+0.5)/width]);
      return [(x-ox)/rx-0.5,(y-oy)/ry-0.5];
    };
    const limits=[[0,0],[width,0],[0,width],[width,width]].map(corners);
    const low=i=>Math.max(0,Math.floor(Math.min(...limits.map(t=>t[i])))-3);
    const hi=i=>Math.min(i?image.getHeight():image.getWidth(),Math.ceil(Math.max(...limits.map(t=>t[i])))+4);
    const window=[low(0),low(1),hi(0),hi(1)], stride=hi(0)-low(0);
    if(stride<2||hi(1)-low(1)<2)continue;
    const rgb=await image.readRasters({window,samples:[0,1,2],interleave:true});
    const before=valid;
    for(let v=0;v<width;v+=64)for(let u=0;u<width;u+=64){
      const a=corners([u,v]),b=corners([u+64,v]),c=corners([u,v+64]),d=corners([u+64,v+64]);
      for(let j=0;j<64;j++){
        const s=j/64;
        const l=a[0]+(c[0]-a[0])*s, t=a[1]+(c[1]-a[1])*s;
        const dx=(b[0]+(d[0]-b[0])*s-l)/64,dy=(b[1]+(d[1]-b[1])*s-t)/64;
        for(let i=0;i<64;i++){
          const idx=3*((v+j)*width+u+i);
          if(data[idx+1])continue;
          const x=l+i*dx-window[0], y=t+i*dy-window[1];
          const ix=Math.floor(x),iy=Math.floor(y);
          if(ix<0||iy<0||ix+1>=stride||iy+1>=rgb.height)continue;
          const p=3*(ix+iy*stride), q=p+3*stride;
          const fx=x-ix,fy=y-iy;
          for(let k=0;k<3;k++){
            data[idx+k]=Math.round((1-fy)*((1-fx)*rgb[p+k]+fx*rgb[p+k+3])+fy*((1-fx)*rgb[q+k]+fx*rgb[q+k+3]));
          }
          if(data[idx+1])valid++;
        }
      }
    }
    if(valid>before)flights.push({...f,pixelSizeM:rx,epsg,window,sha256:createHash("sha256").update(rgb).digest("hex")});
  }
  console.log(id,flights[0]?.date,flights.length,Math.round(valid/(width*width)*10000)/100);
  if(valid<width*width*0.999)throw Error("Incomplete flight coverage");
  const source="USDA NAIP "+flights[0].date.slice(0,4);
  await sharp(data,{raw:{width,height:width,channels:3}}).jpeg({quality:96,chromaSubsampling:"4:4:4"}).toFile(fileURLToPath(new URL(key+".jpg",out)));
  fs.writeFileSync(new URL(key+".json",out),JSON.stringify({...meta,width,source,url:api+"stac/v1/collections/naip",flights}));
}
const selected=process.argv.slice(2).filter(x=>/^\d+$/.test(x)).map(Number);
const defaults=process.argv.includes("--period")?Object.keys(periodYears):Object.keys(years);
for(const id of selected.length?selected:defaults) {
  try{await make(id)}catch(e){
    console.error("failed",id,e.message.split("?")[0].slice(0,200),e.cause?.code||"");
    process.exitCode=1;
  }
}

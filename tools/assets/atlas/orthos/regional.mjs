// RF-3D-01/03, RNF-02/03/04, SRS §7.2. Do all network and raster work offline.
// Stage first. The live cache is untouched until a reviewed ID is promoted.
import {createHash} from "node:crypto";
import {existsSync, readFileSync, writeFileSync, mkdirSync, renameSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {setTimeout as wait} from "node:timers/promises";
import sharp from "sharp";
import {sources} from "./sources.mjs";
const root=fileURLToPath(new URL("../../.cache/",import.meta.url));
const dir=join(root,"atlas-ortho"), draft=join(root,"atlas-ortho-draft");
mkdirSync(join(draft,"tiles"),{recursive:true});
const args=process.argv.slice(2), ids=args.map(Number).filter(Number.isInteger);
const read=file=>JSON.parse(readFileSync(file));
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const cached=id=>read(join(dir,id+".json"));
const bounds=(bbox,i,j,n)=>{
  const [l,b,r,t]=bbox,dx=(r-l)/n,dy=(t-b)/n;
  return [l+i*dx,t-(j+1)*dy,l+(i+1)*dx,t-j*dy];
};

export async function fetchFrame(url,side) {
  const tile=join(draft,"tiles",digest(url));
  if(existsSync(tile)) return readFileSync(tile);
  let failed;
  for(const ms of [170,1000,4000]){
    await wait(ms);
    try {
      const response=await fetch(url,{headers:{"User-Agent":"OverCut-geographic-catalogue/2.0"},signal:AbortSignal.timeout(60000)});
      if(!response.ok||!response.headers.get("content-type")?.startsWith("image/")){
        throw Error(response.status+" "+(await response.text()).replace(/\s+/g," ").slice(0,320));
      }
      const bytes=Buffer.from(await response.arrayBuffer());
      const info=await sharp(bytes).metadata();
      if(info.width!==side || info.height!==side)throw Error("expected "+side+"px, got "+info.width+" × "+info.height);
      writeFileSync(tile,bytes);
      return bytes;
    } catch(e) { failed=e; }
  }
  throw failed;
}

// The statewide cache contains other acquisitions, some third-party. Only
// use the reviewed public Bathurst ADS town flight covering this entire crop.
export function checkBathurst(features,bbox){
  if(features?.length!==1)throw Error("Bathurst: ambiguous acquisition");
  const {attributes:a,geometry:g}=features[0];
  const [l,b,r,t]=bbox;
  if(a.BlockName!=="BATHURST" || a.BlockType!=="ADS_Towns" ||
     a.BlockStartDate!==1644624000000 || a.Resolution_cm!==10 || g.rings.length!==1){
    throw Error("Review Bathurst acquisition and terms before refreshing");
  }
  const ring=g.rings[0];
  // Every corner must be inside and no segment may enter this area.
  let inside=false;
  for(let i=1;i<ring.length;i++){
    const [x,y]=ring[i-1],[u,v]=ring[i];
    if(Math.max(x,u)>=l && Math.min(x,u)<=r && Math.max(y,v)>=b && Math.min(y,v)<=t){
      throw Error("Bathurst cut crosses acquisition boundary");
    }
    if((y>b)!==(v>b) && l<x+(u-x)*(b-y)/(v-y))inside=!inside;
  }
  if(!inside)throw Error("Bathurst cut outside acquisition");
  return {date:"2022-02-12",capture:"ADS_Towns",sourceSpacingM:.1};
}
async function wms(def,base){
  const {url,layer,version="1.3.0",max=2048,width=4096,format="image/jpeg",params={}}=def;
  const n=Math.ceil(width/max),side=width/n;
  if(!Number.isInteger(side)) throw Error("nonintegral WMS grid");
  const parts=[],requests=[];
  // Some WMS engines return a no-data strip when a square pixel grid is
  // requested for a box with a slightly different X/Y ratio. The local
  // metre frame uses ellipsoidal tangent scales, unlike EPSG:3857.
  const [l,b,r,t]=base.bbox, size=Math.max(r-l,t-b), dx=(size-r+l)/2,dy=(size-t+b)/2;
  const outer=def.square?[l-dx,b-dy,r+dx,t+dy]:base.bbox;
  let acquisition={};
  if(def.coverage){
    const query=new URL(def.coverage);
    query.search=new URLSearchParams({f:"json",geometryType:"esriGeometryEnvelope",geometry:outer.join(","),
      inSR:"3857",outSR:"3857",outFields:"*",returnGeometry:"true"});
    const response=await fetch(query,{signal:AbortSignal.timeout(30000),
      headers:{"User-Agent":"OverCut-geographic-catalogue/2.0"}});
    if(!response.ok)throw Error("Unable to verify acquisition: "+response.status);
    const data=await response.json();
    acquisition={...checkBathurst(data.features,outer),coverage:query.toString()};
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=new URL(url);
    const box=bounds(outer,i,j,n);
    const query=def.arcgis ? {bbox:box.join(","),bboxSR:3857,imageSR:3857,size:side+","+side,format:"jpg",f:"image"} :
      {SERVICE:"WMS",VERSION:version,REQUEST:"GetMap",LAYERS:layer,STYLES:"",[version==="1.3.0"?"CRS":"SRS"]:"EPSG:3857",
        BBOX:box.join(","),WIDTH:side,HEIGHT:side,FORMAT:format};
    for (const [k,v] of Object.entries({...query,...params})) u.searchParams.set(k,v);
    // Imola spans adjoining campaigns. Use the actual coverage masks, never
    // a brightness threshold that would erase dark roads or shadows.
    if(def.underlay){
      const cover=new URL(def.underlay.url);
      cover.search=u.search;
      cover.searchParams.set("LAYERS",def.underlay.layer);
      requests.push(cover.toString());
      parts.push({input:await fetchFrame(cover.toString(),side),top:j*side,left:i*side});
    }
    requests.push(u.toString());
    const input=await fetchFrame(u.toString(),side);
    parts.push({input,top:j*side,left:i*side});
  }
  const mosaic=sharp({create:{width,height:width,channels:3,background:"#ffffff"}}).composite(parts);
  let bytes;
  if(def.square){
    const raw=await mosaic.raw().toBuffer({resolveWithObject:true});
    const px=dx*width/size,py=dy*width/size;
    bytes=await subpixel(raw,[px,py,width-px,width-py],width);
  }else bytes=await mosaic.jpeg({quality:95,chromaSubsampling:"4:4:4"}).toBuffer();
  return {bytes,width,requests,...acquisition};
}

// Slippy tiles share pixel boundaries. Keep the fractional first and last
// pixel so the output UV origin remains identical to the EPSG:3857 WMS bbox.
export function pixels([l,b,r,t],zoom){
  const half=20037508.342789244, scale=256*2**zoom/(2*half);
  return [(l+half)*scale,(half-t)*scale,(r+half)*scale,(half-b)*scale];
}
export function slippyUrl(def,zoom,x,y) {
  if(!def.wmsTile)return def.url.replace("{x}",x).replace("{y}",y).replace("{z}",zoom);
  const half=Math.PI*6378137,dx=2*half/2**zoom;
  const bbox=[x*dx-half,half-(y+1)*dx,(x+1)*dx-half,half-y*dx];
  return def.url+"SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS="+encodeURIComponent(def.wmsTile)+
    "&STYLES=&SRS=EPSG:900913&BBOX="+bbox.join(",")+"&WIDTH=256&HEIGHT=256&FORMAT=image/jpeg";
}
export async function coveredTile(def,zoom,x,y,fetchImage=fetchFrame) {
  // At some zooms INEGI's cache supplies empty tiles for a covered point.
  // Read the same footprint from the next native level of that same service.
  for(let z=zoom;z>=(def.minZoom??zoom);z--){
    const scale=2**(zoom-z);
    const u=slippyUrl(def,z,Math.floor(x/scale),Math.floor(y/scale));
    const input=await fetchImage(u,256);
    if(!def.wmsTile)return {input,z};
    const side=256/scale;
    const crop=sharp(input).extract({left:(x%scale)*side,top:(y%scale)*side,width:side,height:side});
    const {channels}=await sharp(await crop.clone().png().toBuffer()).stats();
    if(channels.every(c=>c.max-c.min<=1))continue;
    return {input:scale===1?input:await crop.resize(256,256).png().toBuffer(),z};
  }
  throw Error("No photograph for "+zoom+"/"+x+"/"+y);
}
async function xyz(def,base){
  const {zoom}=def;
  const [l,t,r,b]=pixels(base.bbox,zoom);
  const x0=Math.floor(l/256),y0=Math.floor(t/256),x1=Math.ceil(r/256),y1=Math.ceil(b/256);
  const width=Math.min(4096,Math.ceil(Math.max(r-l,b-t)/4)*4);
  const total=(x1-x0)*(y1-y0),tiles=new Array(total),lowerZoomTiles=[];
  let next=0;
  async function worker(){
    while(next<total){
      const k=next++,x=x0+k%(x1-x0),y=y0+Math.floor(k/(x1-x0));
      const {input,z}=await coveredTile(def,zoom,x,y);
      if(z!==zoom)lowerZoomTiles.push([x,y,z]);
      tiles[k]={input,top:(y-y0)*256,left:(x-x0)*256};
    }
  }
  const done=await Promise.allSettled([worker(),worker()]);
  const failure=done.find(row=>row.status==="rejected");
  if(failure)throw failure.reason;
  const stride=256*(x1-x0);
  const raw=await sharp({create:{width:stride,height:256*(y1-y0),channels:3,background:"#ffffff"}})
    .composite(tiles).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const bytes=await subpixel(raw,[l-x0*256,t-y0*256,r-x0*256,b-y0*256],width);
  return {bytes,width,tileRange:[zoom,x0,y0,x1-1,y1-1],
    ...(def.wmsTile?{layer:def.wmsTile,example:slippyUrl(def,zoom,x0,y0),lowerZoomTiles:lowerZoomTiles.sort()}:{})};
}

async function subpixel(raw,[l,t,r,b],width) {
  const channels=raw.info.channels,stride=raw.info.width;
  const out=Buffer.alloc(width*width*3);
  for(let j=0;j<width;j++){
    const y=t+(j+.5)*(b-t)/width-.5,yi=Math.floor(y),v=y-yi;
    const a=Math.max(0,yi)*stride,c=Math.min(raw.info.height-1,yi+1)*stride;
    for(let i=0;i<width;i++){
      const x=l+(i+.5)*(r-l)/width-.5,xi=Math.floor(x),u=x-xi;
      const xA=Math.max(0,xi),xB=Math.min(stride-1,xi+1);
      for(let k=0;k<3;k++){
        const top=raw.data[channels*(a+xA)+k]*(1-u)+raw.data[channels*(a+xB)+k]*u;
        const bottom=raw.data[channels*(c+xA)+k]*(1-u)+raw.data[channels*(c+xB)+k]*u;
        out[(j*width+i)*3+k]=Math.round(top*(1-v)+bottom*v);
      }
    }
  }
  return sharp(out,{raw:{width,height:width,channels:3}}).jpeg({quality:95,chromaSubsampling:"4:4:4"}).toBuffer();
}

export async function check(bytes,width){
  const info=await sharp(bytes).metadata();
  if(info.width!==width||info.height!==width)throw Error("unexpected raster size");
  const small=await sharp(bytes).resize(256,256,{fit:"fill"}).removeAlpha().raw().toBuffer();
  const bins=new Set(small);
  let blank=0;
  const colours=new Map();
  for(let i=0;i<small.length;i+=3){
    const red=small[i],green=small[i+1],blue=small[i+2];
    // GeoWebCache can indicate a missing orthophoto block with an opaque
    // beige JPEG (RGB 232,236,203), even with a successful HTTP status.
    if((red<3&&green<3&&blue<3)||(red>252&&green>252&&blue>252)||
       (Math.abs(red-232)<2&&Math.abs(green-236)<2&&Math.abs(blue-203)<2))blank++;
    const rgb=red*65536+green*256+blue;
    colours.set(rgb,(colours.get(rgb)??0)+1);
  }
  if(Math.max(...colours.values())>.08*256*256)throw Error("large uniform patch in imagery");
  const missing=blank/(256*256);
  if(bins.size<45||missing>.01)throw Error("empty or incomplete imagery "+missing.toFixed(5)+" "+bins.size);
}
async function processSite(def,id){
  const base=cached(id), output=join(draft,String(id));
  if(args.includes("--apply")){
    if(!ids.length)throw Error("name reviewed IDs explicitly");
    const entry=read(output+".json"),bytes=readFileSync(output+".jpg");
    await check(bytes,entry.width);
    if(entry.sha256!==digest(bytes)||entry.id!==id||entry.source!==def.source||entry.bbox.some((x,i)=>x!==base.bbox[i]))throw Error("input mismatch");
    if(!existsSync(output+".previous.json")){
      writeFileSync(output+".previous.jpg",readFileSync(join(dir,id+".jpg")));
      writeFileSync(output+".previous.json",JSON.stringify(base));
    }
    for(const extension of ["jpg","json"]){
      const name=join(dir,id+"."+extension);
      writeFileSync(name+".tmp",extension==="jpg"?bytes:JSON.stringify(entry));
      renameSync(name+".tmp",name);
    }
    console.log("applied",id,entry.width,entry.source);
    return;
  }
  if(def.composite)return; // produced by the associated offline raster converter
  if(base.source===def.source&&!args.includes("--refresh"))return;
  const {bytes,...details}=await (def.zoom?xyz:wms)(def,base);
  await check(bytes,details.width);
  const entry={id,source:def.source,url:def.url,bbox:base.bbox,x:base.x,z:base.z,size:base.size,...details,sha256:digest(bytes)};
  writeFileSync(output+".jpg",bytes);
  writeFileSync(output+".json",JSON.stringify(entry));
  await sharp(bytes).resize(500,500).jpeg().toFile(output+".check.jpg");
  console.log("staged",id,entry.width,entry.source);
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  for(const source of sources)for(const id of source.ids){
    if(ids.length&&!ids.includes(id))continue;
    try{await processSite(source,id);}
    catch(e){console.error("failed",id,e.message,e.cause?.message);process.exitCode=1;}
  }
}

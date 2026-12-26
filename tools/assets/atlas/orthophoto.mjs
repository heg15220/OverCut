// RF-3D-01/03, RNF-03/04. Obtain one orthorectified, north-up map per venue.
// Keep the exact projected bounds with each cached image for UV reconstruction.
import {projection} from "./elevation.mjs";
import {isReviewedSource} from "./orthos/sources.mjs";
import { readFileSync,writeFileSync,mkdirSync,existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import sharp from "sharp";
const data = new URL(process.env.ATLAS_STAGE ? "../.cache/atlas-stage/data/" : "../../../overcut/frontend/src/modules/overcutManager/data/",import.meta.url);
const dir = fileURLToPath(new URL("../.cache/atlas-ortho/",import.meta.url));
mkdirSync(dir,{recursive:true});
const read = p => JSON.parse(readFileSync(new URL(p,data)));
const ids = process.argv.slice(2).map(Number);
const providers = {
 US: ["USGS The National Map / USDA NAIP","https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export"],
 FR: ["IGN BD ORTHO","https://data.geopf.fr/wms-r","ORTHOIMAGERY.ORTHOPHOTOS"],
 MC: ["IGN BD ORTHO","https://data.geopf.fr/wms-r","ORTHOIMAGERY.ORTHOPHOTOS"],
 ES: ["PNOA MA CC BY 4.0 ign.es","https://www.ign.es/wms-inspire/pnoa-ma","OI.OrthoimageCoverage"],
 PT: ["Direção-Geral do Território – Ortofotomapas 2025","https://cartografia.dgterritorio.gov.pt/wms/ortos2025","Ortos2025-RGB"],
 CH: ["© swisstopo SWISSIMAGE","https://wms.geo.admin.ch/","ch.swisstopo.swissimage"],
 NL: ["PDOK Beeldmateriaal","https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0","Actueel_ortho25"],
};
const rlp=["© GeoBasis-DE / LVermGeoRP DOP20","https://geo4.service24.rlp.de/wms/rp_dop20.fcgi","rp_dop20"];
const regional={
 163:["PNOA 2010 Valencia","https://www.ign.es/wms/pnoa-historico","PNOA2010"],
 20:["© GeoSN Sachsen DOP-RGB","https://geodienste.sachsen.de/wms_geosn_dop-rgb/guest","sn_dop_020"],
 21:["DGT Portugal Ortofotomapas 2021","https://cartografia.dgterritorio.gov.pt/wms/ortos2021","Ortos2021-RGB"],
 36:["© GeoBasis-DE / LVermGeo LSA DOP20","https://www.geodatenportal.sachsen-anhalt.de/wss/service/ST_LVermGeo_DOP_WMS_OpenData/guest","lsa_lvermgeo_dop20_2"],
 52:["© LGL-BW (2026) DOP20","https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C","IMAGES_DOP_20_RGB"],
 70:rlp,94:rlp,
 87:["© SPW Wallonie ORTHO 2024","https://geoservices.wallonie.be/arcgis/services/IMAGERIE/ORTHO_2024/MapServer/WMSServer","0"],
 240:["© SPW Wallonie ORTHO_LAST","https://geoservices.wallonie.be/arcgis/rest/services/IMAGERIE/ORTHO_LAST/MapServer/export"],
 253:["© SPW Wallonie ORTHO_LAST","https://geoservices.wallonie.be/arcgis/rest/services/IMAGERIE/ORTHO_LAST/MapServer/export"],
 243:["Land Steiermark – Orthophotos 2022–2024","https://gis.stmk.gv.at/image/services/OGD_DOP/Flug_2022_2024_RGB/ImageServer/WMSServer","Flug_2022_2024_RGB"],
 251:["Geoportal Berlin / TrueDOP20RGB 2024 (dl-de/zero-2-0)","https://gdi.berlin.de/services/wms/truedop_2024","truedop_2024"],
 143:["© Digitaal Vlaanderen","https://geo.api.vlaanderen.be/ofw/wms","OFW"],
};
const satellite=["ESA WorldCover / Sentinel-2 2021","https://titiler.terrascope.be/wms","esa-worldcover-s2rgbnir-10m-2021-v2_tcc"];
const queue=read("atlasCatalog.json").filter(e=>e.available && (!ids.length || ids.includes(e.id)));
if(process.argv.includes("--layers")) {
 for(const [source,base] of new Set([...Object.values(regional),satellite])){
   try{
    const req=await fetch(base+"?service=WMS&request=GetCapabilities&version=1.3.0",{signal:AbortSignal.timeout(14000)});
    const xml=await req.text();
    console.log(source,req.status,xml.includes("3857"),xml.match(/<Name>[^<]+/g)?.slice(0,12),xml.match(/<AccessConstraints>[^<]+/g)?.slice(0,1));
    writeFileSync(dir+"cap-"+source.replace(/\W/g,"-")+".xml",xml);
   }catch(e){console.log(source,e.message,e.cause?.message)}
 }
 process.exit(0);
}
const mercator=([lon,lat])=>[lon*20037508.342789244/180,Math.asinh(Math.tan(lat*Math.PI/180))*6378137];
async function fetchSite(site){
 const {id,country}=site;
 const base=dir+id;
 if(existsSync(base+".json")&&existsSync(base+".jpg")){
   if(!process.env.ATLAS_REFRESH) return;
   // The fallback catalogue cannot rebuild a local WMS mosaic, a dated
   // race-era image, or projected colour returns. Refresh these with their
   // original converter so even a bulk update preserves the reviewed source.
   const cached=JSON.parse(readFileSync(base+".json"));
   if(isReviewedSource(id,cached.source)) return;
 }
 const {terrain}=read("atlas/"+id+".json");
 const {x,z,n,step}=terrain,size=(n-1)*step;
 const {geo}=projection(site);
 const [left,bottom]=mercator(geo([x,z+size])),[right,top]=mercator(geo([x+size,z]));
 const bbox=[left,bottom,right,top].join(",");
 const provider = process.env.ATLAS_SAT === "1" ? satellite : regional[id] || providers[country] || satellite;
 const width=provider===satellite ? Math.max(256, Math.ceil(size/8)) : size>2100||country==='MC'?4096:2048;
 const [source,host,layer]=provider;
 const url=new URL(host);
 url.search=new URLSearchParams(layer?{SERVICE:"WMS",VERSION:"1.3.0",REQUEST:"GetMap",LAYERS:layer,STYLES:"",CRS:"EPSG:3857",BBOX:bbox,WIDTH:width,HEIGHT:width,FORMAT:"image/jpeg"}:
    {bbox,bboxSR:3857,imageSR:3857,size:width+","+width,format:"jpg",f:"image"});
 if (provider===satellite) url.searchParams.set("TIME","2021-01-01");
 if (id===163 && provider!==satellite) {
   url.searchParams.set("VERSION","1.1.1");
   url.searchParams.delete("CRS");
   url.searchParams.set("SRS","EPSG:3857");
   url.searchParams.set("BBOX",[left,bottom,right,top].map(v=>v.toFixed(5)).join(","));
 }
 const res=await fetch(url,{headers:{"User-Agent":"geographic-catalogue/2.0"},signal:AbortSignal.timeout(90000)});
 if(!res.ok||!res.headers.get("content-type")?.includes("image"))throw Error(res.status+" "+(await res.text()).slice(0,200));
 const bytes=Buffer.from(await res.arrayBuffer());
 const stats=await sharp(bytes).resize(128,128).raw().toBuffer();
 if(new Set(stats).size<32) throw Error("empty raster");
 const info=await sharp(bytes).metadata();
 if(info.width!==width||info.height!==width)throw Error("unexpected raster size");
 writeFileSync(base+".jpg",bytes);
 writeFileSync(base+".json",JSON.stringify({id,source,url:url.toString(),bbox:[left,bottom,right,top],width,x,z,size}));
 console.log("OK",id,source,width,bytes.length);
}
async function worker(){
 while(queue.length){
 const site=queue.shift();
 try{await fetchSite(site)}catch(e){console.error("failed",site.id,e.message,e.cause?.message)}
 await wait(600);
 }
}
await Promise.all([worker(),worker(),worker()]);

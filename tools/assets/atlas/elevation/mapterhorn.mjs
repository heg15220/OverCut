// RF-3D-02/03 RNF-05. Per-site terrain windows only. Data attribution:
// https://mapterhorn.com/attribution/ and https://mapterhorn.com/faq/
import fs from "node:fs";
import sharp from "sharp";
import {projection} from "../elevation.mjs";
const dir = new URL("../../.cache/atlas-elevation/webp/",import.meta.url);
export const tileUrl = key => "https://tiles.mapterhorn.com/"+key.replaceAll("-","/")+".webp";
export const tilePath = key => new URL(key+".webp",dir);
const pixel = (zoom,lon,lat) => {
  const size=512*2**zoom;
  return [(lon+180)/360*size-0.5,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*size-0.5];
};
const keyOf = (zoom,x,y)=>zoom+"-"+x+"-"+y;

export function tilesFor(site,terrain,zoom) {
  const {geo}=projection(site);
  const {x,z,step,n}=terrain, size=(n-1)*step;
  const [a,b]=pixel(zoom,...geo([x-24,z-24]));
  const [c,d]=pixel(zoom,...geo([x+size+24,z+size+24]));
  const keys=[];
  for(let i=Math.floor(a/512);i<=Math.floor(c/512);i++)
    for(let j=Math.floor(b/512);j<=Math.floor(d/512);j++) keys.push(keyOf(zoom,i,j));
  return keys;
}

export async function mosaic(site,terrain,zoom) {
  const {geo}=projection(site);
  const tiles = new Map();
  for(const key of tilesFor(site,terrain,zoom)) {
    const file=tilePath(key);
    if(!fs.existsSync(file)) continue;
    const raw=await sharp(fs.readFileSync(file)).removeAlpha().raw().toBuffer();
    if(raw.length!==512*512*3) throw Error("Bad size "+key);
    tiles.set(key,raw);
  }
  if(!tiles.size) return null;
  function read(u,v) {
    const tile=tiles.get(keyOf(zoom,Math.floor(u/512),Math.floor(v/512)));
    if(!tile) return NaN;
    const i=3*((v%512)*512+(u%512));
    return tile[i]*256+tile[i+1]+tile[i+2]/256-32768;
  }
  const sample=p=>{
    const [u,v]=pixel(zoom,...geo(p)),i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j;
    return (1-g)*((1-f)*read(i,j)+f*read(i+1,j))+g*((1-f)*read(i,j+1)+f*read(i+1,j+1));
  };
  sample.tiles=[...tiles.keys()];
  return sample;
}

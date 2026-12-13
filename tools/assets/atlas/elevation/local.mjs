// SRS §7.2 RF-3D-02/03 RNF-05/07. Reprojected regional rasters. Cell
// centres are offset by half a pixel. No stitching across vertical datums.
import {createHash} from "node:crypto";
import {existsSync, readFileSync} from "node:fs";
const cache=new URL("../../.cache/",import.meta.url);
const sha256=b=>createHash("sha256").update(b).digest("hex");
export function sampleGrid(meta,buffer) {
  const {n,size,x,z}=meta,scale=n/size,offset=meta.heightBase??0;
  if (buffer.length!==n*n || !(scale>0)) throw new Error("Invalid terrain grid");
  const clip=t=>Math.max(0,Math.min(n-1,t-.5));
  return ([east,south])=>{
    const col=(east-x)*scale,row=(south-z)*scale;
    if(col<-.02 || row<-.02 || col>n+.02 || row>n+.02) return NaN;
    const px=clip(col),py=clip(row),u=Math.min(n-2,Math.floor(px)),v=Math.min(n-2,Math.floor(py));
    const a=px-u,b=py-v,k=v*n+u;
    return offset+((1-a)*buffer[k]+a*buffer[k+1])*(1-b)+
      ((1-a)*buffer[k+n]+a*buffer[k+n+1])*b;
  };
}

export function regional(site) {
  const lidar=[9,23,72].includes(site.id);
  const key=(lidar?"atlas-lidar/":"atlas-elevation/local/")+site.id;
  const header=new URL(key+".json",cache);
  if (!existsSync(header)) return null;
  const meta=JSON.parse(readFileSync(header));
  const file=readFileSync(new URL(key+(lidar?".ground":".dem"),cache));
  const digest=sha256(file);
  if (site.id!==meta.id || digest!==(lidar?meta.groundSha256:meta.sha256)) {
    throw Error("Regional DEM integrity "+site.id);
  }
  const pixels=new Float32Array(file.buffer,file.byteOffset,file.byteLength/4);
  // Three isolated nodata cells in the Imola mosaic. Only interpolate
  // a single enclosed hole with four valid immediate neighbours.
  const valid=h=>h>-9998 && Number.isFinite(h);
  for(let i=0;i<pixels.length;i++) if(!valid(pixels[i])) {
    const n=meta.n,ring=[pixels[i-n],pixels[i-1],pixels[i+1],pixels[i+n]];
    if(!lidar || i%n===0 || i%n===n-1 || !ring.every(valid))
      throw Error("Missing regional coverage "+site.id);
    pixels[i]=ring.reduce((a,b)=>a+b)/4;
  }
  return {source:meta.source,spacingM:Math.max(meta.sourceSpacingM||0,meta.size/meta.n),sample:sampleGrid(meta,pixels),
    inputs:meta.inputs || [{url:meta.url,sha256:digest,derived:true}],estimated:!!meta.estimated,
    roadOnly:!!meta.roadOnly};
}

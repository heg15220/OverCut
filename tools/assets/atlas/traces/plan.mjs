/** RF-3D-03 §7.2. North-up metric plan for alignment review. */
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {projection} from '../elevation.mjs';
const root=new URL('../../.cache/atlas-traces/',import.meta.url);
const read=async s=>JSON.parse(await fs.readFile(new URL(s+'.json',root)));
const all=await read('../atlas-stage/data/atlasCatalog'),reviewed=await read('../../atlas/traces/reviewed');
const [id,cX,cZ,interval,resolution,step=25]=process.argv.slice(2).map(Number);
const site=all.find(s=>s.id===id),{local,geo}=projection(site);
const pts=(await read('../atlas-stage/data/atlas/'+id)).points.map(([x,y,z])=>[x,z]);
const overlayPoints=reviewed.find(r=>r.id===id)?.points.map(local);
const ortho=await read('../atlas-ortho/'+id);
const scale=resolution/interval,screen=([x,z])=>[resolution/2+(x-cX)*scale,resolution/2+(z-cZ)*scale];
const {data:source,info}=await sharp(await fs.readFile(new URL('../atlas-ortho/'+id+'.jpg',root)))
  .removeAlpha().raw().toBuffer({resolveWithObject:true});
const rgb=Buffer.alloc(resolution**2*3);
const [west,south,east,north]=ortho.bbox;
for(let y=0;y<resolution;y++)for(let x=0;x<resolution;x++){
  const u=(x-resolution/2)/scale+cX,v=(y-resolution/2)/scale+cZ;
  const [lon,lat]=geo([u,v]);
  const px=Math.floor((6378137*lon*Math.PI/180-west)/(east-west)*info.width);
  const py=Math.floor((north-6378137*Math.asinh(Math.tan(lat*Math.PI/180)))/(north-south)*info.height);
  if(px<0||py<0||px>=info.width||py>=info.height)continue;
  for(let k=0;k<3;k++)rgb[(y*resolution+x)*3+k]=source[(py*info.width+px)*3+k];
}
let overlay='<svg width="'+resolution+'" height="'+resolution+'">';
function path(points,color){return '<polyline stroke="'+color+'" stroke-width="1.5" points="'+points.map(screen).join(' ')+'" fill="none"/>';}
if(!process.env.RAW){
  overlay+=path(pts,'orange');
  if(overlayPoints)overlay+=path(overlayPoints,'cyan');
}
const text=(x,y,n,color='yellow')=>'<text x="'+x+'" y="'+y+'" font-size="12" stroke="black" stroke-width="3" paint-order="stroke" fill="'+color+'">'+n+'</text>';
for(let k=-interval/2+step;k<interval/2;k+=step){
  const x=resolution/2+k*scale;
  overlay+='<path stroke="white" opacity=".37" d="M'+x+' 0V'+resolution+'M0 '+x+'H'+resolution+'"/>';
  for(const s of [16,resolution-6])overlay+=text(x-8,s,cX+k);
  for(const s of [4,resolution-30])overlay+=text(s,x+2,cZ+k);
}
overlay+='</svg>';
await sharp(rgb,{raw:{width:resolution,height:resolution,channels:3}})
  .composite([{input:Buffer.from(overlay)}]).jpeg({quality:95}).toFile(fileURLToPath(new URL(id+'-plan.jpg',root)));

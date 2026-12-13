/** RF-3D-03 §7.2. Compare the rallycross loop to USGS ortho and OSM in local metres. */
import fs from 'node:fs/promises';
import sharp from 'sharp';
import {projection} from '../elevation.mjs';
import {fileURLToPath} from 'node:url';
const root=new URL('../../.cache/atlas-traces/',import.meta.url);
const read=async s=>JSON.parse(await fs.readFile(new URL(s,root)));
const paths=await read('../../atlas/traces/reviewed.json');
const s=(await read('../../atlas/sites.json')).find(e=>e.id===147);
const {geo,local}=projection(s);
const width=1200,height=560;
const source=await sharp(await fs.readFile(new URL('147.jpg',root))).removeAlpha().raw().toBuffer({resolveWithObject:true});
const {box:[x0,y0,x1,y1]}=await read('147.jpg.meta');
const c=95/Math.hypot(95,125),q=125/Math.hypot(95,125);
const at=(x,y)=>[x/2-300,y/2-130];
const pt=([x,z])=>[(300+c*(x+197)-q*(z-82))*2,(130+q*(x+197)+c*(z-82))*2];
const pix=Buffer.alloc(width*height*3);
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const [a,b]=at(x,y);
  const [lon,lat]=geo([-197+c*a+q*b,82-q*a+c*b]).map(p=>p*Math.PI/180);
  const px=(lon*6378137-x0)/(x1-x0)*source.info.width;
  const py=(y1-Math.asinh(Math.tan(lat))*6378137)/(y1-y0)*source.info.height;
  const j=(Math.floor(py)*source.info.width+Math.floor(px))*3;
  for(let k=0;k<3;k++)pix[(y*width+x)*3+k]=source.data[j+k];
}
let overlay='<svg width="'+width+'" height="'+height+'">';
for(let i=-300;i<=300;i+=25){const x=(i+300)*2;overlay+='<path stroke="white" opacity="0.35" d="M'+x+' 0V'+height+'"/><text x="'+x+'" y="50" font-size="15" fill="yellow">'+i+'</text>';}
for(let i=-125;i<=125;i+=25){const y=(i+130)*2;overlay+='<path stroke="white" opacity="0.35" d="M0 '+y+'H'+width+'"/><text x="10" y="'+y+'" font-size="15" fill="yellow">'+i+'</text>';}
const ways=(await read('../atlas/osm/147.json')).elements;
for(const w of ways.filter(w=>w.tags.highway==='raceway'&&!w.tags.name?.includes('Pit'))){
  const v=w.geometry.map(t=>pt(local([t.lon,t.lat])));
  overlay+='<polyline stroke="red" stroke-width="1" points="'+v.join(' ')+'" fill="none" />';
}
const p=paths.find(p=>p.id===147);
if(p)overlay+='<polyline stroke="cyan" stroke-width="2" points="'+p.points.map(v=>pt(local(v))).join(' ')+'" fill="none" />';
overlay+='</svg>';
await sharp(pix,{raw:{width,height,channels:3}}).composite([{input:Buffer.from(overlay)}]).jpeg({quality:94}).toFile(fileURLToPath(new URL('147-check.jpg',root)));

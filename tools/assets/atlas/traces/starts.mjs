/** RF-3D-03 §7.2. Contact sheets for the georeferenced starting grid. */
import fs from 'node:fs/promises';
import sharp from 'sharp';
import {projection} from '../elevation.mjs';
const root=new URL('../../.cache/atlas-ortho/',import.meta.url);
const atlas=new URL(process.env.ATLAS_STAGE?'../../.cache/atlas-stage/data/':'../../../../overcut/frontend/src/modules/overcutManager/data/',import.meta.url);
const read=async(name,dir=root)=>JSON.parse(await fs.readFile(new URL(name,dir)));
const tracks=await read('atlasCatalog.json',atlas);
const grid=Number(process.argv[2]||1),scale=Number(process.argv[3]||300),step=Number(process.argv[4]||5);
const ids=process.argv.slice(5).map(Number);
const list=[];
for(const i of ids){
  const s=tracks[i-1];
  let meta;
  try{meta=await read(i+'.json')}catch{console.log('no map',i);continue}
  const {x,z,size}=meta;
  const pts=(await read('atlas/'+s.id+'.json',atlas)).points.map(([a,y,b])=>[a,b]);
  const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]);
  const cx=(Math.max(...xs)+Math.min(...xs))/2,cz=(Math.max(...zs)+Math.min(...zs))/2;
  const span=Math.min(size,Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs))*1.36);
  const img=sharp(await fs.readFile(new URL(i+'.jpg',root)));
  const {width:w}=await img.metadata();
  const width=Math.round(w*span/size),height=width;
  const start=(v,k)=>Math.max(0,Math.min(w-width,Math.round((v-k-span/2)*w/size)));
  const left=start(cx,x),top=start(cz,z);
  const points=pts.map(([a,b])=>[((a-x)*w/size-left)*scale/width,((b-z)*w/size-top)*scale/width]);
  let overlay='<svg width="'+scale+'" height="'+scale+'"><polyline stroke="cyan" fill="none" points="'+points.join(' ')+'"/>';
  for (let k=0;k<100;k+=step){
    const [u,v]=points[Math.round(k*points.length/100)];
    overlay+='<circle cx="'+u+'" cy="'+v+'" r="3" fill="'+(k===0?'red':'white')+'"/><rect x="'+(u+2)+'" y="'+(v-14)+'" width="17" height="13" fill="black"/><text x="'+(u+3)+'" y="'+(v-3)+'" font-size="12" fill="yellow">'+k+'</text>';
  }
  overlay+='<text x="5" y="23" font-size="22" stroke="black" stroke-width="3" paint-order="stroke" fill="white">'+i+'</text></svg>';
  const bytes=await img.extract({left,top,width,height}).resize(scale,scale).composite([{input:Buffer.from(overlay)}]).jpeg({quality:90}).toBuffer();
  list.push({input:bytes,left:list.length%grid*scale,top:Math.floor(list.length/grid)*scale});
}
if(list.length)await sharp({create:{width:grid*scale,height:Math.ceil(list.length/grid)*scale,channels:3,background:'black'}}).composite(list).jpeg({quality:92}).toFile(new URL('../../.cache/atlas-traces/sheet.jpg',import.meta.url).pathname.slice(1));

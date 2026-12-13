/** RF-3D-03 §7.2. Tangent-aligned strips for reviewing timing markers.
 * Start positions follow the independently observed paint, pit and gantry
 * geometry. QA timing references, if requested, only select a search window. */
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {projection} from '../elevation.mjs';
const root=new URL('../../.cache/atlas-traces/',import.meta.url);
const read=async s=>JSON.parse(await fs.readFile(new URL(s+'.json',root)));
const all=await read('../atlas-stage/data/atlasCatalog');
const compare=await read('timing-check').catch(e=>{
  if(e.code==='ENOENT')return {};
  throw e;
});
const entries=process.argv.slice(2);
const scale=Number(process.env.SCALE??1),width=720,height=204,cols=2,tiles=[];
const raw=process.env.RAW,showLayer=process.env.LAYERS;
for(const entry of entries){
  const [id,which='ref',offset='0']=entry.split(':');
  const site=all.find(s=>s.id===+id),{geo}=projection(site);
  const pts=(await read('../atlas-stage/data/atlas/'+id)).points.map(([x,y,z])=>[x,z]);
  const ortho=await read('../atlas-ortho/'+id);
  const idx=which==='ref'?(compare[id]?.[0].progress??0):which==='start'?0:Number(which);
  const at=k=>pts[(pts.length+k)%pts.length];
  const i=Math.round(idx*pts.length/100),j=Math.max(2,Math.round(20*pts.length/site.measured));
  const [a,b]=at(i-j),[c,d]=at(i+j),len=Math.hypot(c-a,d-b);
  const co=(c-a)/len,si=(d-b)/len;
  const [cx,cz]=at(i);
  const screen=([x,z])=>[width/2+((x-cx)*co+(z-cz)*si-Number(offset))*scale,
    height/2+((z-cz)*co-(x-cx)*si)*scale];
  const {data:source,info}=await sharp(await fs.readFile(new URL('../atlas-ortho/'+id+'.jpg',root)))
    .removeAlpha().raw().toBuffer({resolveWithObject:true});
  const rgb=Buffer.alloc(width*height*3);
  const [west,south,east,north]=ortho.bbox;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=(x-width/2)/scale+Number(offset),v=(y-height/2)/scale;
    const [lon,lat]=geo([cx+co*u-si*v,cz+si*u+co*v]);
    const px=Math.floor((6378137*lon*Math.PI/180-west)/(east-west)*info.width);
    const py=Math.floor((north-6378137*Math.asinh(Math.tan(lat*Math.PI/180)))/(north-south)*info.height);
    if(px<0||py<0||px>=info.width||py>=info.height)continue;
    for(let k=0;k<3;k++)rgb[(y*width+x)*3+k]=source[(py*info.width+px)*3+k];
  }
  let overlay='<svg width="'+width+'" height="'+height+'">';
  if(showLayer||ortho.width<1500) {
    const features=(await read('../atlas-context/'+id)).features;
    const colors={building:'#fcdfb7',pit:'#fdda1f',grandstand:'#ff54e5',service:'#ffd56c',road:'#1485bd',canopy:'#e8d4a0',barrier:'#f97776'};
    for(const f of features){
      const color=colors[f.kind];
      if(!color)continue;
      const v=f.points.map(screen);
      if(!v.some(([x,y])=>x>-50&&x<width+50&&y>-50&&y<height+50))continue;
      const fill=['building','grandstand','canopy'].includes(f.kind)?color:'none';
      overlay+='<polyline stroke="'+color+'" stroke-width="'+(f.kind==='pit'?3:1)+'" points="'+v.join(' ')+'" fill="'+fill+'" fill-opacity="0.5"/>';
    }
  }
  if(!raw)overlay+='<polyline stroke="#02ffff" stroke-width="1" opacity=".8" points="'+pts.map(screen).join(' ')+'" fill="none"/>';
  const text=(x,y,n,color='yellow')=>'<text x="'+x+'" y="'+y+'" font-size="13" stroke="black" stroke-width="3" paint-order="stroke" fill="'+color+'">'+n+'</text>';
  for(let n=-6;n<=6;n++){
    const x=width/2+n*50;
    overlay+='<path stroke="white" opacity=".37" d="M'+x+' 0V'+height+'"/>'+text(x+2,198,Number(offset)+n*50/scale);
  }
  overlay+=text(7,17,id+' · '+site.name.replaceAll('&',' and '),'white');
  overlay+=text(595,17,idx+'% / '+i);
  overlay+='</svg>';
  const bytes=await sharp(rgb,{raw:{width,height,channels:3}})
    .composite([{input:Buffer.from(overlay)}]).jpeg({quality:93}).toBuffer();
  tiles.push({input:bytes,left:tiles.length%cols*width,top:Math.floor(tiles.length/cols)*height});
}
await sharp({create:{width:width*cols,height:Math.ceil(tiles.length/cols)*height,channels:3,background:'black'}})
  .composite(tiles).jpeg({quality:94}).toFile(fileURLToPath(new URL('strips.jpg',root)));

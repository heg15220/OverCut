/** RF-3D-03 §7.2. Cross-check surveyed buildings against local orthophotos.
 * Red is the proposed rectangular envelope. The positive depth of an
 * oval grandstand points down, toward the circuit centreline in gold.
 * This local QA tool writes no source imagery to the published atlas. */
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {projection} from '../elevation.mjs';

const root=new URL('../../.cache/atlas-landmarks/',import.meta.url);
await fs.mkdir(root,{recursive:true});
const read=async s=>JSON.parse(await fs.readFile(new URL(s+'.json',root)));
const all=await read('../atlas-stage/data/atlasCatalog');
const records=await read(process.argv.includes('--preview')?'catalog':'../../atlas/landmarks/catalog');
const entries=process.argv.slice(2).filter(s=>!s.startsWith('--'));
if(!entries.length)throw Error('Use venue id or id,east,south,bearing,width,depth');
const width=Number(process.env.SURVEY_WIDTH)||620;
const written=new Map();
for(const arg of entries) {
  const [id,...manual]=arg.split(',').map(Number);
  const site=all.find(s=>s.id===id);
  const {local,geo}=projection(site);
  const pts=(await read('../atlas-stage/data/atlas/'+id)).points.map(([x,y,z])=>[x,z]);
  const stands=(await read('../atlas-context/'+id)).features.filter(f=>f.kind==='grandstand');
  const ortho=await read('../atlas-ortho/'+id);
  const [west,south,east,north]=ortho.bbox;
  const {data:source,info}=await sharp(await fs.readFile(new URL('../atlas-ortho/'+id+'.jpg',root)))
    .removeAlpha().raw().toBuffer({resolveWithObject:true});
  const candidates=manual.length?[manual]:records[id].map(r=>[...local([r.lon,r.lat]),r.headingDeg,r.widthM,r.depthM]);
  for (const [cx,cz,a,w,d] of candidates){
    if(![cx,cz,a,w,d].every(Number.isFinite)||w<=0||d<=0)throw Error('Invalid building envelope');
    const t=a*Math.PI/180,u=Math.sin(t),v=-Math.cos(t);
    const scale=width/Math.max(58,w*1.38,d*1.76);
    const height=Math.ceil(Math.max(width*.42,Math.min(width,(d+33)*scale)));
    const fromWorld=([x,z])=>[width/2+((x-cx)*u+(z-cz)*v)*scale,height/2+((z-cz)*u-(x-cx)*v)*scale];
    const rgb=Buffer.alloc(width*height*3);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const p=(x-width/2)/scale,q=(y-height/2)/scale;
      const [lon,lat]=geo([cx+p*u-q*v,cz+p*v+q*u]);
      const px=Math.floor((6378137*lon*Math.PI/180-west)/(east-west)*info.width);
      const py=Math.floor((north-6378137*Math.asinh(Math.tan(lat*Math.PI/180)))/(north-south)*info.height);
      if(px<0||py<0||px>=info.width||py>=info.height)continue;
      for(let c=0;c<3;c++)rgb[(y*width+x)*3+c]=source[(py*info.width+px)*3+c];
    }
    const coords=points=>points.map(fromWorld).join(' ');
    let body='<polyline stroke="orange" points="'+coords(pts)+'" fill="none"/>';
    for(const f of stands)body+='<polygon stroke="#00d9b2" points="'+coords(f.points)+'" fill="none"/>';
    const tick=w>90?20:w>40?10:5;
    const label=(x,y,n)=>'<text x="'+x+'" y="'+y+'" font-size="12" stroke="black" stroke-width="2.5" paint-order="stroke" fill="white">'+n+'</text>';
    for(let j=-Math.floor(width/(2*tick*scale));j<=width/(2*tick*scale);j++){
      const x=width*.5+j*tick*scale,y=height*.5+j*tick*scale;
      body+='<path stroke="white" opacity=".47" d="M'+x+' 0V'+height+'M0 '+y+'H'+width+'"/>';
      body+=label(x-6,13,j*tick)+label(2,y+5,j*tick);
    }
    body+='<rect stroke="#d92851" stroke-width="1.25" x="'+(width-w*scale)/2+'" y="'+(height-d*scale)/2+'" width="'+w*scale+'" height="'+d*scale+'" fill="none"/>';
    const svg='<svg width="'+width+'" height="'+height+'">'+body+'</svg>';
    const ordinal=written.get(id)??0;
    written.set(id,ordinal+1);
    const file=new URL('survey-'+id+'-'+ordinal+'.jpg',root);
    await sharp(rgb,{raw:{width,height,channels:3}})
      .composite([{input:Buffer.from(svg)}]).jpeg({quality:94}).toFile(fileURLToPath(file));
    console.log(id,ordinal,fileURLToPath(file));
  }
}

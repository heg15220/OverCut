/**
 * Offline comparison of the current dev render with the hashed research pictures.
 * RF-3D-01/02/04/05/06, RNF-02/03/04, §7.2. Only writes to the ignored QA cache.
 * node compare.mjs 2025 @side,side,@front3q,hero 620 .52
 */
import {createHash} from 'node:crypto';
import {readFileSync as read, existsSync, mkdirSync} from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import {records} from './gauge.mjs';

const base = path.resolve(import.meta.dirname, '../../../.cache/formula');
const field = path.join(base, 'modern-qa');
mkdirSync(field, {recursive:true});
const [selector, views, px, ratio, stage='dev'] = process.argv.slice(2);
const catalogue = JSON.parse(read(path.resolve(import.meta.dirname, '../../catalog.json'),'utf8'));
const rows = selector.split(',').flatMap(tag=>catalogue.filter(c=>
    c.year>=2010&&!c.existing&&(c.id===tag||c.id.endsWith('-'+tag)||c.year===+tag)));
const fields = views.split(',');
const width = Number(px||620), height=Math.round(width*Number(ratio||.52));
const bg='#2B3039';
const out = [];
for (const [j,car] of rows.entries()){
  const sources = JSON.parse(read(path.join(import.meta.dirname,car.year+'.json'),'utf8'))[car.id].sources;
  const dir=path.join(base,'references/modern/',car.id);
  const pictures=JSON.parse(read(path.join(dir,'index.json'),'utf8'));
  const visited = new Set();
  for(const [i,view] of fields.entries()){
    let file,detail;
    if(view.startsWith('@')){
      const target=view.slice(1);
      const landmark={frontRim:'front',rearRim:'rear',plate:'backPlate',shoe:'plate',
        chin:'chin',beak:'beak',planTip:'planTip'}[target];
      const frame={chin:'frontal',planTip:'plan'}[target]||'side';
      const profile=landmark&&records(car.year)[car.id]?.anchors?.[frame];
      if(landmark&&!profile) continue;
      const ref=sources.filter(p=>p.image).find((s,n)=>profile
          ?s.sha256.startsWith(profile.sha256Prefix)
          :+target===n+1||s.views.includes(target)&&!visited.has(s.sha256));
      if(!ref){console.error(car.id,view,'no reference');continue;}
      visited.add(ref.sha256);
      const pos=pictures.findIndex(p=>p.sha256===ref.sha256);
      file=path.join(dir, (pos+1)+'.photo');
      if(!existsSync(file)||createHash('sha256').update(read(file)).digest('hex')!==ref.sha256)
        throw new Error('Unverified image '+car.id+' '+view);
      if(profile){
        const meta=await sharp(file).metadata();
        const face=Math.sign((profile.front?.[0]||0)-(profile.rear?.[0]||0));
        const [x,y,r]=target==='plate'?profile.rear:profile.front||[];
        // The 2022+ returns have rounded 3D surfaces, not planar contours.
        // Where a polygon was not requested use a broad hub-relative crop.
        const window=target==='plate'
          ?[[x-face*2.35*r,y-2.37*r],[x+.11*face*r,y+.06*r]]
          :[[x+.87*face*r,y-1.08*r],[x+face*4.25*r,y+r]];
        let p=profile[landmark]??window;
        if(target==='chin'){
          const [[l,ly],[j,jy]]=profile.span;
          const s=Math.hypot(j-l,jy-ly),cx=(l+j)/2,cy=(ly+jy)/2;
          p=[[cx-.20*s,cy-.251*s],[cx+.20*s,cy+.071*s]];
        }else if(target==='planTip'){
          const dx=x-profile.rear[0],dy=y-profile.rear[1];
          p=[[x+.148*dx-.136*dy,y+.148*dy+.136*dx],
             [x+.429*dx+.136*dy,y+.429*dy-.136*dx],
             [x+.148*dx+.136*dy,y+.148*dy-.136*dx],
             [x+.429*dx-.136*dy,y+.429*dy+.136*dx]];
        }
        const k=meta.width/profile.width;
        if(!p)throw Error('Missing landmark '+landmark+' in '+car.id);
        const pairs=Array.isArray(p[0])?p:[[p[0]-.8*p[2],p[1]-.8*p[2]],[p[0]+.8*p[2],p[1]+.8*p[2]]];
        const bounds=(i,size)=>{
          const a=pairs.map(q=>q[i]*k),s=Math.max(0,Math.floor(Math.min(...a)-2));
          return [s,Math.min(size,Math.ceil(Math.max(...a)+2))-s];
        };
        const [left,w]=bounds(0,meta.width),[top,h]=bounds(1,meta.height);
        detail={left,top,width:w,height:h};
      }
    }else{
      file=path.join(base,stage,car.id,view+'.png');
      if(!existsSync(file)){console.error(car.id,view,'no render');continue;}
    }
    const raw=sharp(file);
    if(detail)raw.extract(detail);
    const input=await raw.resize(width-3,height-20,{fit:'contain',background:bg}).flatten({background:bg}).jpeg({quality:95}).toBuffer();
    out.push({input,top:j*height+20,left:i*width});
  }
  const header='<svg width="'+(fields.length*width)+'" height="19"><rect width="100%" height="19" fill="#121522"/><text x="7" y="14" font-family="Arial" font-size="13" fill="#fff">'+car.id+'</text></svg>';
  out.push({input:Buffer.from(header),top:j*height,left:0});
}
await sharp({create:{width:width*fields.length,height:height*rows.length,channels:3,background:bg}})
  .composite(out).jpeg({quality:96}).toFile(path.join(field,'compare.jpg'));

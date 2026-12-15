/** Local visual QA. Research images stay in the ignored reference cache, never in a model or release. */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const here=path.dirname(fileURLToPath(import.meta.url));
const cache=path.resolve(here,'../.cache/formula');
const read=f=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')):null;
const sha=data=>createHash('sha256').update(data).digest('hex');
const cars=read(here+'/catalog.json');
let archive;

function references(car) {
  const {id,year}=car;
  const g=year<1996?'classic':year<=2009?'v10':'modern';
  const base=cache+'/references/'+g+'/';
  const entry=read(here+'/research/'+g+'/'+year+'.json')?.[id];
  const images=[];
  function add(url,file,views) {
    if (fs.existsSync(file) && !images.some(m=>m.file===file)) images.push({url,file,views});
  }
  if (g==='classic'){
    archive??=new Map(Object.values(read(base+'cr.json') || {}).flat().map(r=>[r.code,r.src]));
    const all=read(base+'indices/'+id+'.json')||[];
    for (const ref of entry?.sources||[]) {
      for (const ex of ref.samples||[ref]) {
        const url=archive.get(ex.id)||ex.image||ex.src||all.find(r=>r.code===ex.id||r.src===ref.url||r.page===ref.url)?.src;
        if(url) add(url,base+'imgs/'+sha(url).slice(0,14),ex.views||ref.views);
      }
    }
    if(!images.length) for (const {src} of all) if(src) add(src,base+'imgs/'+sha(src).slice(0,14),[]);
  } else if (g==='v10'){
    const all=read(base+'lib-'+id.slice(5)+'.json')||[];
    for (const ref of entry?.sources||[]) {
      if(ref.samples?.length){
        for(const sample of ref.samples)add(ref.url,base+'photos/'+sample.id+'.jpg',sample.views);
        continue;
      }
      const row=all.find(f=>f.url===ref.url||f.url===ref.image)??all.find(f=>f.page===ref.url);
      const url=row?.url??ref.image??ref.url;
      if(url) add(url,base+'photos/'+sha(url).slice(0,20)+'.jpg',ref.views);
    }
    if(!images.length) for (const {url} of all) add(url,base+'photos/'+sha(url).slice(0,20)+'.jpg',[]);
  } else {
    const dir=base+id+'/';
    if(fs.existsSync(dir)) {
      const files=new Map(fs.readdirSync(dir).filter(f=>f.endsWith('.photo')).map(f=>[sha(fs.readFileSync(dir+f)),dir+f]));
      for (const ref of entry?.sources||[]) {
        const f=files.get(ref.sha256);
        if(f) add(ref.image,f,ref.views);
      }
    }
  }
  return images;
}

const [stage,selection,views,w0='430',...spec]=process.argv.slice(2);
const width=+w0,height=Math.round(width*.56);
// Optional measurement overlay for the private contact sheet. Coordinates
// refer to the image including its letterbox, excluding the title strip.
function ruler(w,h) {
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">';
  for(let k=0;k<Math.max(w,h);k+=10) {
    const strong=k%50===0;
    svg+='<path stroke="#22ddee" stroke-width="1" opacity="'+(strong?.50:.13)+'" d="M'+k+'.5 0v'+h+' M0 '+k+'.5h'+w+'"/>';
    if(strong&&k)for(const [x,y] of [[k+1,13],[k+1,h-4],[3,k-1],[w-24,k-1]]) {
      svg+='<text x="'+x+'" y="'+y+'" font-size="12" font-family="Arial" fill="#ffffff" stroke="#010513" stroke-width="2.2" paint-order="stroke">'+k+'</text>';
    }
  }
  return Buffer.from(svg+'</svg>');
}
const gauge=process.env.FORMULA_GAUGE?ruler(width-3,height-23):null;
const list=selection==='all'?cars.filter(c=>!c.existing):selection.split(',').flatMap(s=>cars.filter(c=>!c.existing&&(c.id===s||c.year===Number(s))));
const columns=views.split(',');
const background='#222935';
const blocks=[];
let j=0;
for(const car of list) {
  const needs=columns.some(v=>v[0]==='@');
  const refs=needs?references(car):[];
  let count=0;
  let used=new Set();
  for(const [i,v] of columns.entries()){
    const top=height*j,left=width*i;
    // Viewport in fractions of the source. Inspect lettering and hubs at
    // original resolution without baking a crop into the reference library.
    const [view,rect]=v.split('|');
    let file=cache+'/'+stage+'/'+car.id+'/'+view+'.png';
    if(view[0]==='@'){
      const options=view.slice(1).split('+');
      const match=options.map(k=>refs.find((f,n)=>String(n)===k||(!used.has(n)&&(k===''||f.views?.includes(k))))).find(Boolean);
      file=/^@m\d+$/.test(view)?cache+'/references/modern/'+car.id+'/'+view.slice(2)+'.photo':match?.file;
      if(/^@cache-[a-zA-Z0-9]+-\d+$/.test(view))file=cache+'/'+view.slice(7)+'.photo';
      if(/^@ref-[a-zA-Z0-9-]+$/.test(view))file=cache+'/'+view.slice(1)+'.jpg';
      if(match) used.add(refs.indexOf(match));
    }
    if(!file || !fs.existsSync(file))continue;
    try {
      const photo=sharp(file);
      if(rect){
        const [u,v,w,h]=rect.split(':').map(Number);
        const {width:X,height:Y}=await photo.metadata();
        const x=Math.max(0,Math.floor((u-w/2)*X)),y=Math.max(0,Math.floor((v-h/2)*Y));
        photo.extract({left:x,top:y,width:Math.min(X-x,Math.ceil(w*X)),height:Math.min(Y-y,Math.ceil(h*Y))});
      }
      const shot=await photo.resize(width-3,height-23,{fit:'contain',background}).flatten({background}).png().toBuffer();
      blocks.push({input:shot,top:top+20,left});
      if(gauge)blocks.push({input:gauge,top:top+20,left});
      count++;
    }catch{continue}
  }
  if(!count){console.log('missing',car.id);continue}
  const header='<svg width="'+(width*columns.length)+'" height="19"><rect width="100%" height="19" fill="#121522"/><text x="7" y="14" font-family="Arial" font-size="13" fill="#fff">'+car.id+(needs?'   ·   '+refs.length+' refs':'')+'</text></svg>';
  blocks.push({input:Buffer.from(header),top:j*height,left:0});
  j++;
}
const tag=process.env.FORMULA_QA || 'inspection';
if(!/^\w+$/.test(tag)) throw new Error('Invalid local QA name');
if(j) await sharp({create:{width:width*columns.length,height:height*j,channels:3,background}}).composite(blocks).jpeg({quality:92}).toFile(cache+'/'+tag+'.jpg');
else process.exitCode=2;

/** Side-by-side local contact sheets from the browser loader. SRS §7.2. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../.cache/identity');
const base=path.join(root,'gallery');
const args=process.argv.slice(2);
const option=(flag,d)=>args.find(x=>x.startsWith('--'+flag+'='))?.split('=')[1]||d;
const tag=option('name','sample');
if(!/^[a-zA-Z0-9_-]+$/.test(tag))throw Error('Invalid sheet name');
const width=+option('width',620);
const columns=+option('columns',2);
const rows=+option('rows',5);
const views=option('views','side,left').split(',');
const sources=option('from','stage').split(',');
const group=option('group','all');
const filters=args.filter(x=>!x.startsWith('--'));
const ids=fs.readdirSync(path.join(base,sources[0]),{withFileTypes:true}).filter(x=>x.isDirectory()&&/^\d{4}-[a-z0-9-]+$/.test(x.name))
.map(x=>x.name).filter(id=>!filters.length||filters.some(f=>f===id||f===id.slice(0,4)));
const external=JSON.parse(fs.readFileSync(path.join(root,'external/index.json'))).models;
const names=ids.filter(id=>group==='all'||(group==='external')===Boolean(external[id])).sort();
const tasks=names.flatMap(id=>views.flatMap(view=>sources.map(source=>({id,source,view,path:path.join(base,source,id,view+'.webp')}))))
.filter(t=>fs.existsSync(t.path));
const destination=path.join(root,'overview');
fs.mkdirSync(destination,{recursive:true});
const height=Math.round(width*(views.every(v=>v==='side'||v==='left')?.253:.5625));
const header=22;
for(let start=0;start<tasks.length;start+=rows*columns){
  const slice=tasks.slice(start,start+rows*columns);
  const stack=[];
  for(const [j,t] of slice.entries()){
    const left=j%columns*width,top=Math.floor(j/columns)*(height+header);
    const photo=await sharp(t.path).resize(width,height,{fit:'cover',position:'centre'}).png().toBuffer();
    stack.push({input:photo,left,top:top+header});
    const label='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="22"><text x="8" y="16" font-family="Arial" font-weight="bold" font-size="13" fill="'+(t.source==='stage'?'#ffcd07':'#dedede')+'">'+t.id+' / '+t.view+' / '+t.source+'</text></svg>';
    stack.push({input:Buffer.from(label),left,top});
  }
  const name=tag+'-'+String(start/(columns*rows)+1).padStart(3,'0')+'.jpg';
  await sharp({create:{width:columns*width,height:(height+header)*Math.ceil(slice.length/columns),channels:3,background:'#131921'}})
    .composite(stack).jpeg({quality:96,chromaSubsampling:'4:4:4'}).toFile(path.join(destination,name));
  console.log(name,slice[0].id,slice.at(-1).id);
}

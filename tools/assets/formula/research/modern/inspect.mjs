/**
 * RF-3D-01/02/04/05/06, RNF-02/03/04, SRS §7.2.
 * Review public image references locally. Source pictures are not part of any GLB,
 * texture, repository or public directory. The cache is not needed to build a car.
 *
 * Input <year>-<chassis>.json is the list of queries returned by the image search.
 * [{ q, type, hits: [{page, image, description}] }]. Query order defines stable IDs.
 * Use "node inspect.mjs 2011" to preview every 2011 car or pass an exact ID.
 * Use --selected to retrieve only the public sources retained in each profile.
 * Use --offline to rebuild contact sheets, --refresh to retry missed photos.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as wait} from 'node:timers/promises';
import {createHash} from 'node:crypto';
import sharp from 'sharp';

const curl = promisify(execFile);
const root = path.resolve(import.meta.dirname, '../../../.cache/formula/references/modern');
const catalog = JSON.parse(await fs.readFile(path.join(import.meta.dirname, '../../catalog.json'), 'utf8'));
const args = process.argv.slice(2);
const tags = args.filter(a => a[0] !== '-');
const selected = args.includes('--selected');
const w = 258, h = 146;
const cols = 5;
const digest = data => createHash('sha256').update(data).digest('hex');
const read = async file => fs.readFile(file).catch(() => null);
const permitted = url => {
  const u = new URL(url);
  return u.protocol === 'https:' && !u.port && !u.username && !u.password &&
    /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(u.hostname) &&
    !/\.(?:local|test|internal|onion|localhost|invalid)$/.test(u.hostname);
};
async function image(item,dir,original) {
  const dst = path.join(dir,(item.expected||item.id)+'.photo');
  const cached = await read(dst) || (original && await read(original));
  let bytes = cached;
  if (!bytes) {
    if (args.includes('--offline') || !permitted(item.image)) return;
    if (item.type==='commons') await wait(1500);
    if (['archive','gallery'].includes(item.type)) await wait(1100);
    try {
      const {stdout} = await curl(process.platform==='win32'?'curl.exe':'curl',[
        '--silent','--show-error','--fail','--proto','=https','--globoff',
        '--user-agent','OverCut-ReferenceResearch/1.0 (+https://github.com/heg15220/OverCut)',
        '--max-filesize','6291456','--connect-timeout','6','--max-time','14',
        '--url',item.image
      ],{encoding:'buffer',timeout:17000,maxBuffer:6400000,windowsHide:true});
      bytes = stdout;
    } catch (e) { item.failure = e.code; return; }
  }
  try {
    const hash=digest(bytes);
    if(item.expected && hash!==item.expected) { item.failure='changed'; return; }
    const meta = await sharp(bytes, {limitInputPixels:40000000}).metadata();
    if (!['png','jpeg','webp','avif','heif'].includes(meta.format) || meta.width<130 || meta.height<70) return;
    const preview = await sharp(bytes).resize(w-4,h-4,{fit:'contain',background:'#222'}).png().toBuffer();
    if (!cached) await fs.writeFile(dst,bytes);
    item.sha256=hash;
    item.size=[meta.width,meta.height];
    return preview;
  } catch { item.failure='invalid'; }
}

async function sheet(id,items) {
  const name = path.join(root,selected?'selected':'',id);
  await fs.mkdir(name,{recursive:true});
  const search = selected ? JSON.parse(await read(path.join(root,id,'index.json')) || '[]') : [];
  const previous = selected ? [] : JSON.parse(await read(path.join(name,'index.json')) || '[]');
  // Keep the numbers already reviewed stable if another list is added later.
  const known = new Map(previous.map((it,i)=>[it.image,i]));
  items.sort((a,b)=>(known.get(a.image)??Infinity)-(known.get(b.image)??Infinity));
  items.forEach((it,i)=>{it.id=i+1;});
  const jobs = [...items];
  const images = new Map();
  await Promise.all(Array.from({length:selected||items.some(it=>['commons','archive','gallery'].includes(it.type))?1:5},async()=>{
    for (let item; (item = jobs.shift());){
      const old = previous[item.id-1];
      if (old && old.image!==item.image) throw new Error('Unstable image ID for '+id+' #'+item.id);
      if (!selected && old && !old.sha256 && !args.includes('--refresh')) continue;
      const local = selected && search.find(i=>i.sha256===item.expected);
      const preview = await image(item,name,local && path.join(root,id,local.id+'.photo'));
      if (preview) images.set(item.id,preview);
      else if(selected) {
        console.warn(id,'#'+item.id,item.failure||'unavailable',item.image);
        process.exitCode=1;
      }
    }
  }));
  const slots=[], seen = new Set();
  for (const item of items) {
    if (!images.has(item.id)||seen.has(item.sha256)) continue;
    seen.add(item.sha256);
    const x=(seen.size-1)%cols*w, y=Math.floor((seen.size-1)/cols)*h;
    slots.push({input:images.get(item.id),left:x,top:y});
    const label='<svg width="37" height="20"><rect width="37" height="20"/><text x="3" y="16" style="font: bold 16px Arial;fill:#ffff00">'+item.id+'</text></svg>';
    slots.push({input:Buffer.from(label),left:x,top:y});
  }
  await fs.writeFile(path.join(name,'index.json'),JSON.stringify(items,null,2));
  if(slots.length) await sharp({create:{width:w*cols,height:h*Math.ceil(seen.size/cols),channels:3,background:'#333'}})
    .composite(slots).jpeg({quality:90}).toFile(path.join(name,'sheet.jpg'));
  console.log(id,seen.size,'views of',items.length);
}

for(const {id,existing} of catalog){
  if(existing||!/^20(?:1|2)\d-/.test(id)||tags.length&&!tags.some(tag=>id.startsWith(tag))) continue;
  if(selected) {
    const filename=path.join(import.meta.dirname,id.slice(0,4)+'.json');
    const car=JSON.parse(await fs.readFile(filename,'utf8'))[id];
    const items=car.sources.filter(s=>s.image).map(({url,image,sha256,views})=>({
      page:url,image,expected:sha256,views,type:'gallery'
    }));
    await sheet(id,items);
    continue;
  }
  const input = await read(path.join(root,id+'.json'));
  const items = [];
  const extra = JSON.parse(await read(path.join(root,id+'.commons.json')) || '[]');
  const archive = JSON.parse(await read(path.join(root,id+'.archive.json')) || '[]');
  const late = JSON.parse(await read(path.join(root,id+'.late.json')) || '[]');
  const gallery = JSON.parse(await read(path.join(root,id+'.gallery.json')) || '[]');
  for(const {q,type,hits} of [...JSON.parse(input||'[]'),...extra,...archive,...late,...gallery]) for (const {page,image,description} of hits) {
    if (!items.some(it=>it.image===image)) items.push({id:items.length+1,q,type,page,image,description});
  }
  if (items.length) await sheet(id,items);
}

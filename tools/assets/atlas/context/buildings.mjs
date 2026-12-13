/** RF-3D-02/03 RNF-04/05, §7.2. Additional image-derived footprints only;
 * open ML detections, not surveyed walls. Archive the source URL for each site.
 * https://github.com/microsoft/GlobalMLBuildingFootprints (CDLA Permissive 2.0)
 */
import fs from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { projection } from '../elevation.mjs';

const output=new URL('../../.cache/atlas-context/',import.meta.url);
const snapshots=new URL('ml/',output);
const base=new URL('https://minedbuildings.z5.web.core.windows.net/global-buildings/');
const data=fs.existsSync(new URL('../atlas-stage/data/atlasCatalog.json',output))
  ? new URL('../atlas-stage/data/',output)
  : new URL('../../../../overcut/frontend/src/modules/overcutManager/data/',import.meta.url);
const read=file=>JSON.parse(fs.readFileSync(file));
fs.mkdirSync(snapshots,{recursive:true});
const index=new URL('dataset-links.csv',output);
if(!fs.existsSync(index)){
  const response=await fetch(new URL('dataset-links.csv',base));
  if(!response.ok) throw Error(response.status);
  fs.writeFileSync(index,await response.text());
}
const rows=fs.readFileSync(index,'utf8').trim().split(/\r?\n/).slice(1).map(row=>row.split(','));
function key(lat,lon){
  const x=Math.floor((180+lon)*512/360), y=Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*256);
  return Array.from({length:9},(_,i)=>((x>>(8-i))&1)+2*((y>>(8-i))&1)).join('');
}
const selected=new Set(process.argv.slice(2).map(Number));
const queue=new Map();
for(const site of read(new URL('atlasCatalog.json',data))){
  if(!site.available || fs.existsSync(new URL(site.id+'.json',snapshots)))continue;
  const prior=selected.size?null:read(new URL(site.id+'.json',output));
  if(selected.size ? !selected.has(site.id) : prior.features.filter(f=>f.kind==='building'&&f.source==='OpenMapTiles').length>=12)continue;
  const {points}=read(new URL('atlas/'+site.id+'.json',data));
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[2]);
  const {geo}=projection(site);
  const [west,south]=geo([Math.min(...xs)-500,Math.max(...zs)+500]);
  const [east,north]=geo([Math.max(...xs)+500,Math.min(...zs)-500]);
  const quadkey=key(site.lat,site.lon);
  const region={US:'UnitedStates',ES:'Spain'}[site.country];
  const row=rows.find(([r,k])=>k===quadkey && (!region||r===region));
  if(!row || new URL(row[2]).origin!==base.origin) throw Error('unavailable quadkey '+quadkey);
  const [, , url, size, date]=row;
  if(!queue.has(url))queue.set(url,{url,size,date,items:[]});
  queue.get(url).items.push({id:site.id,west,south,east,north,items:[]});
}
async function load({url,size,date,items}) {
  const response=await fetch(url,{signal:AbortSignal.timeout(150000)});
  if(!response.ok)throw Error(response.status);
  const lines=createInterface({input:Readable.fromWeb(response.body).pipe(createGunzip()),crlfDelay:Infinity});
  for await (const line of lines){
    const first=line.indexOf('[[[');
    if(first<0)continue;
    const lon=parseFloat(line.slice(first+3,first+32));
    for(const entry of items){
      if(lon<entry.west||lon>entry.east)continue;
      const lat=parseFloat(line.slice(line.indexOf(',',first+3)+1));
      if(lat<entry.south||lat>entry.north)continue;
      const f=JSON.parse(line);
      if(f.geometry.type==='Polygon' && (f.properties.confidence<0 || f.properties.confidence>=0.8))entry.items.push(f);
    }
  }
  for(const entry of items){
    const id=entry.id;
    fs.writeFileSync(new URL(id+'.json',snapshots),JSON.stringify({id,url,date,license:'https://cdla.dev/permissive-2-0/',items:entry.items}));
    console.log(id,size,entry.items.length);
  }
}
const jobs=[...queue.values()];
await Promise.all([0,1].map(async()=>{while(jobs.length){
  const next=jobs.shift();
  try{await load(next);}catch(e){console.error(next.items.map(x=>x.id),e.message);process.exitCode=1;}
}}));

/** RF-3D-03 §7.2. Historic public OpenStreetMap ways and node coordinates.
 * Fetch individual changesets only when the mapped alignment predates 2012.
 * Discard user, timestamp and unrelated geometries. */
import fs from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {createHash} from 'node:crypto';
const dir=new URL('../../.cache/atlas-traces/',import.meta.url);
await fs.mkdir(dir,{recursive:true});
const ua="OverCut-Atlas/1.0 (historic circuits; https://github.com/heg15220/OverCut)";
async function fetchFile(url,file,convert) {
  const dst=new URL(file+'.json',dir);
  try {return JSON.parse(await fs.readFile(dst))}catch{}
  const res=await fetch(url,{headers:{'User-Agent':ua},signal:AbortSignal.timeout(105000)});
  if(!res.ok)throw Error(res.status+' '+(await res.text()).slice(0,200));
  const raw=await res.text(),out=convert(raw);
  if(!out)throw Error('Missing input for '+file);
  await fs.writeFile(dst,JSON.stringify(out));
  await fs.writeFile(new URL(file+'.meta',dir),JSON.stringify({url:String(url),sha256:createHash('sha256').update(raw).digest('hex')}));
  console.log(file,raw.length,'bytes',out.length ?? out.elements?.length);
  await delay(2400);
  return out;
}
if(process.argv.includes('116v1')) {
  const url='https://api.openstreetmap.org/api/0.6/changeset/217362/download';
  await fetchFile(url,'oran-2008',raw=>{
    const nodes=new Map();
    const get=(s,k)=>s.match(new RegExp(k+'="([^"]*)"'))?.[1];
    for(const [text] of raw.matchAll(/<node [^>]+>/g)){
      const lat=+get(text,'lat'),lon=+get(text,'lon'),id=+get(text,'id');
      if(Math.abs(lat+34.006)<0.02&&Math.abs(lon-150.734)<0.02)nodes.set(id,{lon,lat});
    }
    const ways=[];
    for(const [text] of raw.matchAll(/<way [^>]+>[\s\S]*?<\/way>/g)) {
      const ids=[...text.matchAll(/<nd ref="(\d+)"/g)].map(m=>Number(m[1]));
      if(!ids.some(i=>nodes.has(i)))continue;
      ways.push({id:+get(text,'id'),nodes:ids,geometry:ids.map(i=>nodes.get(i))});
    }
    return ways;
  });
}
if(process.argv.includes('100')) {
  const way=JSON.parse(await fs.readFile(new URL('osm-way-28381143-history.json',dir))).elements[0];
  const url='https://api.openstreetmap.org/api/0.6/nodes.json?nodes='+way.nodes.map(n=>n+'v1').join(',');
  await fetchFile(url,'silverstone-nodes',raw=>JSON.parse(raw).elements.map(({id,lat,lon})=>({id,lat,lon})));
}

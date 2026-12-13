/** RF-3D-03 §7.2. Fetch limited map windows around selected landmarks.
 * © OpenStreetMap contributors (ODbL 1.0).
 * Node coordinates and tagged ways only, no contributor information. */
import fs from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {projection} from '../elevation.mjs';
const dst=new URL('../../.cache/atlas-landmarks/',import.meta.url);
await fs.mkdir(dst,{recursive:true});
const sites=JSON.parse(await fs.readFile(new URL('../sites.json',import.meta.url)));
const selections={
  3:[-1950,-1770,215],13:[-270,-205,130], 31:[115,-225,120], 66:[-380,85,200],
  71:[-469,565,195],81:[307,-160,132],83:[0,0,290],106:[121,-392,155]
};
for(const key of process.argv.slice(2)){
  const [id,x,z,r]=key.split(',').map(Number);
  const target=new URL('map-'+key+'.json',dst);
  if(await fs.stat(target).catch(()=>false))continue;
  const [cx,cz,d]=r?[x,z,r]:selections[id];
  if(d>320||d<5)throw Error('Use a small area');
  const {geo}=projection(sites.find(s=>s.id===id));
  const box=[...geo([cx-d,cz+d]),...geo([cx+d,cz-d])];
  const url='https://api.openstreetmap.org/api/0.6/map.json?bbox='+box.map(x=>x.toFixed(7)).join(',');
  try {
    const res=await fetch(url,{headers:{'User-Agent':'OverCut-Atlas/1.0 (motorsport venue landmarks; https://github.com/heg15220/OverCut)'},signal:AbortSignal.timeout(22000)});
    if(!res.ok)throw Error('HTTP '+res.status);
    const raw=await res.json();
    const points=new Map(raw.elements.filter(p=>p.type==='node').map(p=>[p.id,[p.lon,p.lat]]));
    const elements=[];
    for(const {type,id,tags,nodes,lon,lat} of raw.elements){
      if(!tags||type==='relation')continue;
      if(!['attraction','man_made','tower:type','building','building:part','height','ele','tourism','bridge','advertising','leisure','sport','name','amenity'].some(k=>tags[k]))continue;
      const coords=type==='node'?[[lon,lat]]:nodes.map(k=>points.get(k));
      if(coords.every(Boolean))elements.push({type,id,tags,coords});
    }
    await fs.writeFile(target,JSON.stringify({url,elements}));
    console.log(key,elements.length);
  }catch(e){console.error(key,e.message,e.cause?.message);process.exitCode=1;}
  await delay(3100);
}

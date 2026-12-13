/** RF-3D-03 §7.2. Reads the history of the mapped sports course itself. */
import fs from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
const root=new URL('../../.cache/atlas-traces/',import.meta.url);
await fs.mkdir(root,{recursive:true});
const ua="OverCut-Atlas/1.0 (historic circuits; https://github.com/heg15220/OverCut)";
for(const id of process.argv.slice(2)){
  if(!/^(way|relation|node)s?\/[\d,]+(\/(history|relations|full|ways))?$/.test(id))throw Error('wrong id');
  const target=new URL('osm-'+id.replaceAll('/','-')+'.json',root);
  if(await fs.stat(target).catch(()=>null))continue;
  const url = 'https://api.openstreetmap.org/api/0.6/'+id+'.json';
  try {
    const res=await fetch(url,{headers:{'User-Agent':ua},signal:AbortSignal.timeout(30000)});
    if(!res.ok)throw Error(res.status);
    const data=await res.json();
    if(!Array.isArray(data.elements))throw Error('Bad data');
    console.log(id,data.elements.slice(0,8).map(w=>[w.id,w.timestamp,w.nodes?.length,w.tags?.name]));
    // History metadata is needed for date/edition matching only.
    for(const element of data.elements){delete element.uid;delete element.user;}
    await fs.writeFile(target,JSON.stringify(data));
  }catch(e){console.error(id,e.message)}
  await delay(1200);
}

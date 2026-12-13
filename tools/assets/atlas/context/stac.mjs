/** RF-3D-02/03 RNF-04/05, §7.2. Snapshot STAC indices only. */
import fs from 'node:fs/promises';
const cache = new URL('../../.cache/atlas-context/',import.meta.url);
await fs.mkdir(cache,{recursive:true});
async function fetchJSON(url,file){
  const path=new URL(file,cache);
  try{return JSON.parse(await fs.readFile(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
  const response=await fetch(url,{headers:{'User-Agent':'OverCut-Atlas/1.0 (+https://github.com/heg15220/OverCut)'},signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error(response.status);
  const object=await response.json();
  await fs.writeFile(path,JSON.stringify(object));
  return object;
}
const catalog=await fetchJSON('https://stac.overturemaps.org/catalog.json','stac.json');
for(const [theme,type,folder] of [['buildings','building','indices'],['base','infrastructure','infrastructure-index'],['base','land','land-index'],['base','land_use','land_use-index']]){
  const url='https://stac.overturemaps.org/'+catalog.latest+'/'+theme+'/'+type+'/collection.json';
  const collection=await fetchJSON(url,type+'.json');
  const links=collection.links.filter(x=>x.rel==='item');
  console.log(type,collection.license,links.length,collection['table:columns'].map(c=>c.name).join(' '));
  await fs.mkdir(new URL(folder+'/',cache),{recursive:true});
  await Promise.all(Array.from({length:5},async()=>{while(links.length){
    const l=links.shift();
    await fetchJSON(l.href,folder+'/'+l.href.split('/').pop());
  }}));
}

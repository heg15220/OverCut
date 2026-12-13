/**
 * SRS §7.2 RF-3D-01,02,04,05,06. Look up contemporary F1 test photos by
 * the chassis description published in the Carsten Riede photo catalogue.
 * The links and unaltered pictures remain in the local analysis cache.
 * Usage: node archive.mjs 2011 [2015 ...]
 * Then: node archive.mjs 2011-virgin-mvr-02 MVR02 25
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
const dir=path.resolve(import.meta.dirname,'../../../.cache/formula/references/modern');
const home='https://www.cr-images.de/';
const catalog=JSON.parse(await fs.readFile(path.join(import.meta.dirname,'../../catalog.json'),'utf8'));
const args=process.argv.slice(2);
const target=catalog.find(c=>c.id===args[0]&&!c.existing&&c.year>=2010);
const archive=year=>path.join(dir,year+'.archive.json');
const norm=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,'');
async function page(route,name){
  const dst=path.join(dir,name);
  const previous=await fs.readFile(dst,'utf8').catch(()=>null);
  if(previous)return previous;
  await delay(1100);
  const r=await fetch(home+route,{headers:{'User-Agent':'OverCut-ReferenceResearch/1.0'},signal:AbortSignal.timeout(20000),redirect:'error'});
  if(!r.ok)throw new Error(r.status+' '+route);
  const text=await r.text();
  await fs.writeFile(dst,text);
  return text;
}
await fs.mkdir(dir,{recursive:true});
if(target){
  const list=JSON.parse(await fs.readFile(archive(target.year),'utf8'));
  const query=norm(args[1]||target.id);
  const count=Number(args[2]||24);
  assert.ok(query.length>=3&&count>0&&count<=60);
  const hits=list.filter(x=>norm(x.chassis).includes(query)).slice(0,count);
  assert.ok(hits.length,'No match for '+query);
  const file=path.join(dir,target.id+'.archive.json');
  await fs.writeFile(file,JSON.stringify([{q:query,type:'archive',hits}],null,2));
  console.log(target.id,hits.length);
}else{
  assert.ok(args.length&&args.every(y=>/^20(?:1|2)\d$/.test(y)));
  const main=await page('events.php?page=formula1','archive.html');
  for(const year of args){
    const hits=[];
    const events=[...new Set(Array.from(main.matchAll(/events_gallery.php\?event=(\d{4}_\d{2})/g),m=>m[1]).filter(e=>e.startsWith(year+'_')))];
    for (const event of events){
      const pages=new Set([1]);
      for (const p of pages){
        const route='events_gallery.php?event='+event+'&page='+p;
        const text=await page(route,'archive-'+event+'-'+p+'.html');
        for(const [,ev,num] of text.matchAll(/\?event=(\d{4}_\d{2})&(?:amp;)?page=(\d+)/g)){
          if(ev===event&&+num<=30)pages.add(+num);
        }
        for(const [,id,src,description] of text.matchAll(/<img id="([\d_]+)" src="(images\/[^"]+)"[^>]*alt="([^"]+)"/g)){
          const chassis=description.split(' | ')[3];
          if(chassis)hits.push({description,chassis,page:home+route+'#'+id,image:home+src});
        }
      }
    }
    await fs.writeFile(archive(year),JSON.stringify(hits,null,2));
    console.log(year,hits.length,[...new Set(hits.map(h=>h.chassis))].join(', '));
  }
}

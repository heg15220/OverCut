/**
 * SRS §7.2 RF-3D-01/02/04/05/06. Select publicly linked photos by the
 * photographer's explicit chassis ID. Only the local cache stores image bytes.
 * Usage: node gallery.mjs 2015-marussia-mr03b MR03B <public gallery URL> [...]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
const dir=path.resolve(import.meta.dirname,'../../../.cache/formula/references/modern');
const catalog=JSON.parse(await fs.readFile(path.join(import.meta.dirname,'../../catalog.json'),'utf8'));
const [id,label,...urls]=process.argv.slice(2);
const target=catalog.find(c=>c.id===id&&!c.existing&&c.year>=2010);
assert.ok(target&&/^[A-Za-z0-9.-]{3,24}$/.test(label)&&urls.length>0&&urls.length<=25);
const match=new RegExp('\\b'+label.replaceAll('.','\\.')+'\\b','i');
await fs.mkdir(dir,{recursive:true});
const output=path.join(dir,id+'.gallery.json');
const list=JSON.parse(await fs.readFile(output,'utf8').catch(()=> '[]'));
for (const page of urls) {
  const u=new URL(page);
  assert.ok(u.origin==='https://octanephotos.co.uk' && !u.username && !u.password && !u.search &&
    /^\/20[12]\d\/\d\d\/\d\d\/[a-z0-9-]+\/$/.test(u.pathname) && u.pathname.startsWith('/'+target.year+'/'));
  if(list.some(x=>x.q===page)) continue;
  const file=path.join(dir,'gallery-'+u.pathname.slice(1,-1).replaceAll('/','-')+'.html');
  let html=await fs.readFile(file,'utf8').catch(()=>null);
  if(!html) {
    await delay(1100);
    const r=await fetch(page,{headers:{'User-Agent':'OverCut-ReferenceResearch/1.0'},signal:AbortSignal.timeout(25000),redirect:'error'});
    if(!r.ok){console.warn(r.status,page);continue;}
    html=await r.text();
    await fs.writeFile(file,html);
  }
  const hits=[];
  for(const [,image,description] of html.matchAll(/<a href="(https:\/\/octanephotos\.co\.uk\/gallery\/[-a-z0-9/_.]+\.jpg)" title="([^"]+)"/ig)) {
    if(match.test(description)&&!hits.some(h=>h.image===image))hits.push({page,image,description});
  }
  if(hits.length){
    list.push({q:page,type:'gallery',hits:hits.slice(0,20)});
    await fs.writeFile(output,JSON.stringify(list,null,2));
  }
  console.log(id,u.pathname,hits.length);
}

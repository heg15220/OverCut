/**
 * SRS §7.2 RF-3D-01/02/04/05/06. List public gallery links without
 * downloading any pictures. Pass month numbers after the four-digit year.
 * Usage: node months.mjs 2015 05 09
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
const dir=path.resolve(import.meta.dirname,'../../../.cache/formula/references/modern');
const [year,...months]=process.argv.slice(2);
assert.ok(/^20[12]\d$/.test(year)&&months.length&&months.every(m=>/^(?:0[1-9]|1[0-2])$/.test(m)));
await fs.mkdir(dir,{recursive:true});
for(const m of months){
  const home='https://octanephotos.co.uk/'+year+'/'+m+'/';
  const pages=new Set([1]),links=new Set();
  for(const n of pages){
    const url=home+(n>1?'page/'+n+'/':'');
    const file=path.join(dir,'month-'+year+'-'+m+'-'+n+'.html');
    let html=await fs.readFile(file,'utf8').catch(()=>null);
    if(!html) {
      await delay(1200);
      const r=await fetch(url,{headers:{'User-Agent':'OverCut-ReferenceResearch/1.0'},signal:AbortSignal.timeout(25000),redirect:'error'});
      if(!r.ok){console.warn(r.status,url);continue;}
      html=await r.text();
      await fs.writeFile(file,html);
    }
    for (const [,link] of html.matchAll(/<a [^>]*href="([^"]+)"/ig)) {
      if(!link.startsWith(home))continue;
      const target=link.slice(home.length);
      const next=target.match(/^page\/(\d{1,2})\/$/);
      if(next&&+next[1]<=12)pages.add(+next[1]);
      if(/^\d\d\/[a-z0-9-]+\/$/.test(target))links.add(link);
    }
  }
  const result=[...links].sort();
  await fs.writeFile(path.join(dir,'month-'+year+'-'+m+'.json'),JSON.stringify(result,null,2));
  console.log(m,pages.size,result.length);
}

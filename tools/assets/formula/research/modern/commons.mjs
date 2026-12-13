/**
 * Search supplementary full-scale racing pictures from Commons, including driver
 * subcategories. The file page, not the thumbnail URL, is used as the attribution
 * link. Promoted angles are selected by visual review, never inferred automatically.
 * Run e.g. node commons.mjs 2011-virgin-mvr-02 Virgin_MVR-02
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const curl=promisify(execFile);
const root=path.resolve(import.meta.dirname, '../../../.cache/formula/references/modern');
const [id,cat,limit='40']=process.argv.slice(2);
const catalog=JSON.parse(await fs.readFile(path.join(import.meta.dirname,'../../catalog.json'),'utf8'));
if(!catalog.some(c=>c.id===id&&!c.existing&&c.year>=2010)||!cat||!/^\d+$/.test(limit)||+limit<1||+limit>120)
  throw new Error('Expected catalog id, Commons category and optional count (1–120)');
await fs.mkdir(root,{recursive:true});
const queue=['/wiki/Category:'+cat.replaceAll(' ','_')];
const hits=[];
const host='https://commons.wikimedia.org';
for(let i=0;i<queue.length && i<6 && hits.length<+limit;i++){
  const uri=host+queue[i];
  const {stdout}=await curl(process.platform==='win32'?'curl.exe':'curl',[
    '--silent','--fail','--show-error','--connect-timeout','8','--max-time','20','--globoff',
    '--user-agent','OverCut-ReferenceResearch/1.0 (+https://github.com/heg15220/OverCut)',
    '--url',uri
  ],{windowsHide:true,maxBuffer:1600000});
  const subs=stdout.match(/id="mw-subcategories".*?(?:id="mw-pages"|id="mw-category-media"|class="printfooter")/s)?.[0]||'';
  for(const [,sub] of subs.matchAll(/href="(\/wiki\/Category:[^"]+)"/g)) if(!queue.includes(sub))queue.push(sub);
  for(const [,page,image] of stdout.matchAll(/href="(\/wiki\/File:[^"]+)"[^>]*><img [^>]*?src="https:\/\/(?:upload|thumb)\.wikimedia\.org(\/wikipedia\/commons\/thumb\/[^"?]+?\.(?:JPG|jpeg|png|jpg))(?:\?|")/gi)) {
    if(hits.length>=+limit)break;
    if(hits.some(h=>h.page===host+page))continue;
    hits.push({page:host+page,image:'https://upload.wikimedia.org'+image.replace(/\/\d+px-/, '/500px-'), description:decodeURIComponent(page.slice(11)).replaceAll('_',' ')});
  }
}
const file=path.join(root,id+'.commons.json');
const previous = JSON.parse(await fs.readFile(file).catch(()=> '[]'));
if(hits.length) {
  previous.push({q:host+queue[0],type:'commons',hits});
  await fs.writeFile(file,JSON.stringify(previous,null,2));
}
console.log({id,count:hits.length,categories:queue});

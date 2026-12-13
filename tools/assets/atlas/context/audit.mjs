/** RF-3D-01/02/03 RNF-05/07 §7.2. Offline inventory and reproducibility check. */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const cache=new URL('../../.cache/atlas-context/',import.meta.url);
const read=file=>JSON.parse(fs.readFileSync(file));
const credits=read(new URL('../orthos/credits.json',import.meta.url));
const catalog=read(new URL('../atlas-stage/data/atlasCatalog.json',cache));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const counts={}, totals={}, sources={}, sites=[];
const count=(dest,key)=>dest[key]=(dest[key]||0)+1;
const coords=p=>Array.isArray(p) && p.length===2 && p.every(Number.isFinite);

for(const site of catalog.filter(s=>s.available)){
  const id=site.id, file=id+'.json';
  const bytes=fs.readFileSync(new URL(file,cache)), doc=JSON.parse(bytes);
  const digest=hash(bytes);
  assert.equal(doc.id,id);
  assert.deepEqual(doc.origin,[site.lon,site.lat],file);
  assert.ok(doc.features.length && doc.tiles.length && doc.credit,file);
  if(process.argv.includes('--preview'))
    assert.equal(hash(fs.readFileSync(new URL('preview/'+file,cache))),digest,file);
  const features={}, localSources={};
  for(const f of doc.features){
    assert.ok(f.kind && f.source && f.points?.length && f.points.every(coords),file);
    assert.ok(!f.holes || f.holes.every(r=>r.length>=3 && r.every(coords)),file);
    count(features,f.kind);
    count(totals,f.kind);
    count(sources,f.source);
    count(localSources,f.source);
  }
  for(const k of Object.keys(features))count(counts,k);
  const surveys=[];
  for(const folder of ['stands','history']){
    const path=new URL(folder+'/'+file,import.meta.url);
    if(!fs.existsSync(path))continue;
    const raw=fs.readFileSync(path), survey=JSON.parse(raw);
    assert.equal(survey.id,id);
    const credit=credits[survey.source];
    assert.ok(credit?.credit && credit?.license && credit?.url,file+' '+survey.source);
    const n=survey.features.filter(f=>f.kind!=='remove').length;
    const actual=doc.features.filter(f=>f.source==='Orthophoto' &&
      (folder==='stands'?f.kind==='grandstand':f.historic)).length;
    assert.equal(actual,n,file+' '+folder);
    surveys.push({folder,sha256:hash(raw),count:n,source:survey.source,credit,
      confidence:survey.metadata?.confidence,reference:survey.reference,dates:survey.dates,
      references:survey.metadata?.references,additionalCredit:survey.metadata?.credit});
  }
  sites.push({id,name:site.name,origin:doc.origin,sha256:digest,features,sources:localSources,
    credit:doc.credit,surveys});
}
assert.equal(sites.length,new Set(sites.map(s=>s.id)).size);
const report={totals,counts,sources,sites};
if(process.argv.includes('--write'))
  fs.writeFileSync(new URL('coverage.json',cache),JSON.stringify(report)+'\n');
console.log(sites.length,'venues',Object.values(totals).reduce((a,b)=>a+b,0),'features');
console.table(Object.entries(totals).map(([kind,total])=>({kind,total,venues:counts[kind]})));
console.log(sources);

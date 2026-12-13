// SRS §7.2 RF-3D-03. Public Scottish Government survey over Knockhill.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const docs = fileURLToPath(new URL('../../.cache/atlas-ortho-docs/',import.meta.url));
await mkdir(docs,{recursive:true});
const index=join(docs,'scot45.json');
let data;
try {
  data = JSON.parse(await readFile(index));
} catch {
  const request = {
    collections: ['laz','dtm'].map(name=>'scotland-gov/lidar/phase-5/'+name),
    footprint: 'POLYGON((-3.522 56.116,-3.479 56.116,-3.479 56.14,-3.522 56.14,-3.522 56.116))',
    spatialop:'intersects',
  };
  const response=await fetch('https://api.remotesensing.data.gov.scot/search/product',{
    method:'POST',headers:{'User-Agent':'OverCut-geographic-catalogue/2.0','Content-Type':'application/json'},
    body:JSON.stringify(request),signal:AbortSignal.timeout(60000),
  });
  if(!response.ok)throw Error('Scottish catalogue '+response.status);
  data=await response.json();
  await writeFile(index, JSON.stringify(data));
}
// EPSG:27700 window East 305601..307403 / North 693066..694868.
const records=data.result.filter(r=>/^nt(0[567]9[34]_4ppm_las|09se_50cm_dtm)_phase5$/.test(r.name));
if(records.length!==7 || records.some(r=>!r.metadata.useConstraints.includes('Open Government Licence'))) {
  throw Error('Review Knockhill coverage or licensing before downloading');
}
const files=records.map(r=>{
  const {url,size}=r.data.product.http;
  return {name:url.split('/').pop(),url,size};
});
if(process.argv.includes('--acquire')) {
  const child=spawnSync(process.execPath,[fileURLToPath(new URL('./surveyTiles.mjs',import.meta.url))],{
    input:JSON.stringify(files),stdio:['pipe','inherit','inherit'],
  });
  if(child.status!==0)throw Error('Acquisition failed');
}
await writeFile(join(docs,'scot45-inputs.json'),JSON.stringify(files));

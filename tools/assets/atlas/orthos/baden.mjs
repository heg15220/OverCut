// SRS §7.2 RF-3D-03. Read LGL-BW's published product index for the
// HockenheimRing. Use the actual 2 km grid; the easting origin is offset.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import Pbf from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';

const docs = fileURLToPath(new URL('../../.cache/atlas-ortho-docs/',import.meta.url));
await mkdir(docs,{recursive:true});
const index=join(docs,'de52.pbf');
let data;
try {
  data=await readFile(index);
} catch {
  const response=await fetch('https://opengeodata.lgl-bw.de/tiles/vts/2x2Gitter/10/536/350.pbf',{
    headers:{'User-Agent':'geographic-catalogue/2.0'},signal:AbortSignal.timeout(60000),
  });
  if(!response.ok)throw Error('LGL catalogue '+response.status);
  data=Buffer.from(await response.arrayBuffer());
  await writeFile(index,data);
}
const layer=new VectorTile(new Pbf(data)).layers['2x2Gitter'];
const files=[];
// A wider window asks for its own sheets.
const named=process.argv.find(a=>a.startsWith('--sheets='))?.slice(9).split(',')??['467-5462','467-5464','469-5462','469-5464'];
for(let i=0;i<layer.length;i++){
  const sheet=JSON.parse(layer.feature(i).properties.metadata);
  if(!named.includes(sheet.name))continue;
  for(const product of sheet.products.flatMap(p=>p.types)){
    if(!['DGM025','DOM1'].includes(product.type))continue;
    files.push({name:product.fileName,url:'https://opengeodata.lgl-bw.de'+product.downloadURL,type:product.type});
  }
}
if(files.length!==2*named.length)throw Error('Incomplete laser survey '+JSON.stringify(files.map(x=>x.type)));
if(process.argv.includes('--acquire')) {
  const child=spawnSync(process.execPath,[fileURLToPath(new URL('./surveyTiles.mjs',import.meta.url))],{
    input:JSON.stringify(files),stdio:['pipe','inherit','inherit'],
  });
  if(child.status!==0)throw Error('Acquisition failed');
}
await writeFile(join(docs,'de52-inputs.json'),JSON.stringify(files));

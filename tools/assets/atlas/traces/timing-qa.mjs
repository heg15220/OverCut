/** RF-3D-03 §7.2. Independent check against the public RaceCapture firmware
 * dataset. Input CSV is for QA only. No rows from it enter the game output. */
import fs from 'node:fs';
import {projection} from '../elevation.mjs';
const root=new URL('../../.cache/atlas-traces/',import.meta.url);
const atlas=new URL('../atlas-stage/data/',root);
const read=name=>JSON.parse(fs.readFileSync(new URL(name,atlas)));
const text=fs.readFileSync(new URL('racecapture-qa.csv',root),'utf8');
const stations=text.split(/\r?\n/).flatMap(row=>{
  const m=row.match(/^W\s+([-\d.]+)\s+([-\d.]+)\s+(.+)/);
  return m?[[Number(m[2]),Number(m[1]),m[3]]]:[];
});
const out={};
for(const site of read('atlasCatalog.json')){
  if(!site.available)continue;
  const {local}=projection(site),points=read('atlas/'+site.id+'.json').points;
  const distances=([a,b,name])=>{
    const [x,z]=local([a,b]);
    if(Math.hypot(x,z)>site.length*.7)return null;
    const d=points.map(([u,y,v])=>Math.hypot(u-x,v-z));
    const min=Math.min(...d),idx=d.indexOf(min);
    if(min>100)return null;
    const j=Math.min(idx,points.length-idx);
    const dist=Math.round(site.measured*j/points.length);
    return {name,min:Math.round(min),diff:dist,progress:Number((100*idx/points.length).toFixed(2))};
  };
  const shortlist=stations.map(distances).filter(Boolean).sort((a,b)=>a.min-b.min);
  if(!shortlist.length)continue;
  const r=shortlist[0];
  console.log(site.id,r.min,r.diff,r.progress,r.name);
  out[site.id]=shortlist;
}
fs.writeFileSync(new URL('timing-check.json',root),JSON.stringify(out));

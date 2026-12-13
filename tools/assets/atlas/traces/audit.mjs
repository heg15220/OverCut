/** RF-3D-03 RNF-05/07 §7.2. Check direction against explicitly one-way raceways.
 * Uses unique nearest segments and requires finite support on the same road.
 * This is a review list, not an automatic route substitution. */
import fs from 'node:fs';
import {projection} from '../elevation.mjs';
const root=new URL('../../.cache/atlas/',import.meta.url);
const atlas=new URL(process.env.ATLAS_STAGE?'../../.cache/atlas-stage/data/':'../../../../overcut/frontend/src/modules/overcutManager/data/',import.meta.url);
const read=(name,dir=root)=>JSON.parse(fs.readFileSync(new URL(name,dir)));
const tracks=read('atlasCatalog.json',atlas);
const reports=[];
for(const s of tracks){
  if(!s.available)continue;
  const {local}=projection(s);
  const pts=read('atlas/'+s.id+'.json',atlas).points.map(([x,y,z])=>[x,z]);
  const vectors=[];
  const file='osm/'+s.id+'.json';
  if(fs.existsSync(new URL(file,root)))for(const w of read(file).elements){
    if(w.tags?.highway!=='raceway'||!['yes','-1','1'].includes(w.tags?.oneway)||/pit|kart/i.test(w.tags?.name))continue;
    const cs=w.geometry.map(p=>local([p.lon,p.lat]));
    for(let i=1;i<cs.length;i++){
      const [x,z]=cs[i-1],[u,v]=cs[i],dx=u-x,dz=v-z,l2=dx*dx+dz*dz;
      if(l2>.1)vectors.push({x,z,dx,dz,l2,sign:w.tags.oneway==='-1'?-1:1});
    }
  }
  let same=0,reverse=0;
  let startDistance=null,finish=null;
  if(s.geometrySource==='OpenTrackData'){
    const f=read('tracks/geojson/'+s.reference+'.geojson').features.find(f=>f.properties.kind==='start_finish');
    if(f)finish=local(f.geometry.coordinates);
  }
  if(finish) startDistance=Math.round(Math.hypot(finish[0]-pts[0][0],finish[1]-pts[0][1]));
  for(let i=0;i<pts.length;i+=3){
    const [x,z]=pts[i],[u,v]=pts[(i+1)%pts.length],dist=Math.hypot(u-x,v-z);
    let dot=0,nearest=4;
    for(const a of vectors){
      const t=Math.max(0,Math.min(1,((x-a.x)*a.dx+(z-a.z)*a.dz)/a.l2));
      const d=Math.hypot(x-a.x-t*a.dx,z-a.z-t*a.dz);
      if(d<nearest){
        nearest=d;
        dot=a.sign*((u-x)*a.dx+(v-z)*a.dz)/(dist*Math.sqrt(a.l2));
      }
    }
    if(dot>.9)same++;
    if(dot<-.9)reverse++;
  }
  const support=Math.round((same+reverse)*300/pts.length);
  const report={id:s.id,name:s.name,same,reverse,support,startDistance};
  if((reverse>same&&support>10)||startDistance>25)console.log(report);
  reports.push(report);
}
fs.writeFileSync(new URL('../../.cache/atlas-traces/audit.json',import.meta.url),JSON.stringify(reports));

/** RF-3D-01/02/03 RNF-02/03/04/05, SRS §7.2.
 * Reproject original vector polygons to the same metric frame as the GLB.
 * Never turn a bounding box, a place marker or a stadium label into geometry.
 */
import fs from 'node:fs';
import { VectorTile, classifyRings } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import clipping from 'polygon-clipping';
import { buildingTiles } from '../maps.mjs';
import { projection } from '../elevation.mjs';
import { consolidate, readOverture } from './features.mjs';
import { review } from './review.mjs';

const absent=JSON.parse(fs.readFileSync(new URL('./absent.json',import.meta.url)));
const output = new URL('../../.cache/atlas-context/',import.meta.url);
const read = file=>JSON.parse(fs.readFileSync(file));
const data = fs.existsSync(new URL('../atlas-stage/data/atlasCatalog.json',output))
  ? new URL('../atlas-stage/data/',output)
  : new URL('../../../../overcut/frontend/src/modules/overcutManager/data/',import.meta.url);
const sites = read(new URL('atlasCatalog.json',data));
const round = v=>Math.round(v*100)/100;
const same = ([x,z],p)=>p && p[0]===x && p[1]===z;
const compact = line=>line.map(([x,z])=>[round(x),round(z)]).filter((p,i,a)=>!same(p,a[i-1]));
function ring(line){
  const pts=compact(line);
  if(pts.length>1 && same(pts[0],pts.at(-1))) pts.pop();
  return pts;
}
const area = ring=>Math.abs(ring.reduce((s,[x,z],i,a)=>s+x*a[(i+1)%a.length][1]-z*a[(i+1)%a.length][0],0))/2;
const distance = (x,z,a,b)=>{
  const dx=b[0]-a[0], dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return (x-a[0]-dx*t)**2 + (z-a[1]-dz*t)**2;
};
const inRing = (x,z,pts) => {
  let yes=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++) {
    const [a,b]=pts[i], [c,d]=pts[j];
    if((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a) yes=!yes;
  }
  return yes;
};

function attrs(layer,f) {
  const p=f.properties, c=p.class;
  if (p.brunnel==='tunnel' || p.layer<0) return;
  if (layer==='building') {
    if(p.hide_3d) return;
    return {kind:'building',height:p.render_height || undefined,min_height:p.render_min_height || undefined,colour:p.colour};
  }
  if (layer==='water') return {kind:'water',sub:c};
  if (layer==='landcover' && ['wood','grass','sand'].includes(c)) return {kind:c,sub:p.subclass};
  if (layer==='landuse' && ['parking','grass'].includes(c)) return {kind:c};
  if (layer==='transportation') {
    if (f.type===3) return {kind:'paved',sub:c};
    if (['path','rail','service'].includes(c)) return {kind:c,sub:p.subclass||p.service||p.surface};
    if (['motorway','primary','secondary','trunk','tertiary','minor','track','busway'].includes(c)) return {kind:'road',sub:c};
  }
}

// Clip each segment to the tile's unbuffered extent before projecting. The
// tiles have overlapping margins, which would otherwise double bridge spans.
function splitLine(line,size) {
  const paths=[];
  for(let i=1;i<line.length;i++){
    const a=line[i-1], b=line[i];
    let lo=0, hi=1;
    for(const axis of ['x','y']){
      const v=a[axis], d=b[axis]-v;
      if(d===0){ if(v<0 || v>=size) hi=-1; continue; }
      const t0=-v/d, t1=(size-v)/d;
      lo=Math.max(lo,Math.min(t0,t1));
      hi=Math.min(hi,Math.max(t0,t1));
    }
    if(hi<=lo) continue;
    const at=t=>[a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t];
    const start=at(lo);
    if(!same(start,paths.at(-1)?.at(-1))) paths.push([start]);
    paths.at(-1).push(at(hi));
  }
  return paths;
}
const positive = s=>{
  const m=String(s).match(/^(\d+(?:\.\d+)?)\s*m?$/);
  return m && Number(m[1])>0 ? Number(m[1]) : undefined;
};
function osmKind(t){
  if(t.building==='grandstand' || t.leisure==='bleachers') return 'grandstand';
  if(t.natural==='tree') return 'tree';
  if(t.natural==='tree_row') return 'tree_row';
  if(t.barrier) return 'barrier';
  if(t.amenity==='parking') return 'parking';
  if(t.natural==='sand' || t.surface==='sand') return 'sand';
  if(t.area==='yes' && /^(concrete|paving_stones|asphalt|paved)$/.test(t.surface)) return 'paved';
  if(t.raceway==='pit_lane' || /\bpit[ _-]?(lane|road|entry|exit)s?\b|\bboxes\b/i.test(t.name||'')) return 'pit';
  if(t.building==='roof') return 'canopy';
}
function overlap(a,b) {
  const box=line=>{
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
    for(const [x,z] of line){x0=Math.min(x,x0);x1=Math.max(x,x1);z0=Math.min(z,z0);z1=Math.max(z,z1);}
    return {x0,z0,x1,z1};
  };
  const A=box(a.points), B=box(b.points);
  if(A.x0>=B.x1||A.z0>=B.z1||A.x1<=B.x0||A.z1<=B.z0)return 0;
  let shared=0;
  for(const [outer,...holes] of clipping.intersection([a.points,...(a.holes||[])],[b.points,...(b.holes||[])])){
    shared+=area(outer)-holes.reduce((v,r)=>v+area(r),0);
  }
  return shared;
}
function extract(site,{points}) {
  const {local}=projection(site);
  const route=points.filter((_,i)=>!(i%4)).map(([x,,z])=>[x,z]);
  const features=[], tiles=[], seams=new Map();
  function near(pts,rad,closed){
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
    for(const [x,z] of pts){x0=Math.min(x,x0);x1=Math.max(x,x1);z0=Math.min(z,z0);z1=Math.max(z,z1);}
    for(const [x,z] of route){
      if(x0>x+rad||x1<x-rad||z0>z+rad||z1<z-rad) continue;
      if(pts.length===1) return true;
      if(closed && inRing(x,z,pts)) return true;
      for(let j=closed?0:1;j<pts.length;j++) if(distance(x,z,pts[j],pts[j?j-1:pts.length-1])<=rad*rad) return true;
    }
    return false;
  }
  function save(tags,pts,holes=[]){
    const closed=['building','grandstand','water','grass','wood','sand','paved','parking','canopy'].includes(tags.kind);
    const line=closed ? ring(pts) : compact(pts);
    if(line.length < (closed?3:tags.kind==='tree'?1:2))return;
    if(closed && area(line)<2) return;
    const radius=tags.kind==='building'?350:tags.kind==='grandstand'?440:tags.kind==='tree'?220:380;
    if(!near(line,radius,closed))return;
    const inner=holes.map(ring).filter(h=>h.length>=3&&area(h)>0.25);
    features.push({...tags,points:line,...(inner.length?{holes:inner}:{})});
  }
  for(const entry of buildingTiles(site,points)){
    const {x,y,z,file}=entry;
    if(!fs.existsSync(file))continue;
    tiles.push([z,x,y]);
    const layers=new VectorTile(new Pbf(fs.readFileSync(file))).layers;
    for(const name of ['building','landcover','water','transportation','landuse']){
      const layer=layers[name];if(!layer)continue;
      for(let i=0;i<layer.length;i++){
        const f=layer.feature(i), meta=attrs(name,f);
        if(!meta || ![2,3].includes(f.type)) continue;
        const tags={source:'OpenMapTiles',...meta};
        const q=f.extent;
        const project=([a,b])=>{
          const u=(x+a/q)/2**z, v=(y+b/q)/2**z;
          return local([360*u-180,Math.atan(Math.sinh(Math.PI*(1-2*v)))*180/Math.PI]);
        };
        if(f.type===2) {
          for(const line of f.loadGeometry()) for(const part of splitLine(line,q))save(tags,part.map(project));
          continue;
        }
        for(const polygon of classifyRings(f.loadGeometry())){
          const geom=polygon.map(r=>r.map(p=>[p.x,p.y]));
          const edge=geom[0].some(([a,b])=>a<=0||b<=0||a>=q||b>=q);
          if(!edge){
            const [outer,...holes]=geom.map(r=>r.map(project));
            save(tags,outer,holes);
          }else{
            const clip=[[[0,0],[q,0],[q,q],[0,q],[0,0]]];
            const key=JSON.stringify(tags);
            if(!seams.has(key)) seams.set(key,{tags,parts:[]});
            for(const fragment of clipping.intersection(geom,clip)){
              const projected=fragment.map(r=>r.map(project).map(([a,b])=>[round(a),round(b)]));
              if(near(projected[0],420,true))seams.get(key).parts.push(projected);
            }
          }
        }
      }
    }
  }
  for(const {tags,parts} of seams.values()){
    if(!parts.length)continue;
    const joined=clipping.union(...parts);
    for(const [outer,...holes] of joined) save(tags,outer,holes);
  }
  const osm=new URL('osm/'+site.id+'.json',output);
  const seen=new Set();
  for(const file of [osm,new URL('../../.cache/atlas/osm/'+site.id+'.json',import.meta.url)]){
    if(!fs.existsSync(file)) continue;
    for(const w of read(file).elements){
      const t=w.tags||{}, kind=osmKind(t), id=w.type+'/'+w.id;
      if(!kind || seen.has(id) || t.tunnel==='yes'||Number(t.layer)<0) continue;
      seen.add(id);
      const line=(w.type==='node'?[w]:w.geometry||[]).map(p=>local([p.lon,p.lat]));
      if(['canopy','parking','paved','sand','grandstand'].includes(kind) && (line.length<4||!same(line[0],line.at(-1))))continue;
      save({source:'OSM',osm:id,kind,name:t.name,sub:t.barrier||t.surface,height:positive(t.height),
        min_height:positive(t.min_height),levels:positive(t['building:levels']),roof:t['roof:shape'],
        roof_height:positive(t['roof:height']),width:positive(t.width)},line);
    }
  }
  for (const {meta,outer,holes} of overture.get(site.id)||[]) {
    save(meta,outer.map(local),holes.map(r=>r.map(local)));
  }
  const ml=new URL('ml/'+site.id+'.json',output);
  const imagery=fs.existsSync(ml)?read(ml):null;
  if(imagery) {
    const existing=features.filter(f=>['building','grandstand','canopy'].includes(f.kind));
    for(const {properties:p,geometry} of imagery.items) {
      const [outer,...holes]=geometry.coordinates.map(r=>r.map(local));
      const height=p.height>0?round(p.height):null;
      const n=features.length;
      save({source:'Microsoft',kind:'building',height,confidence:p.confidence>=0?round(p.confidence):undefined},outer,holes);
      if(n===features.length)continue;
      const building=features.at(-1);
      const size=area(building.points);
      const overlaps=existing.some(f=>{
        const shared=overlap(f,building);
        if(shared>0.78*Math.max(size,area(f.points)) && height && f.height===5){
          f.height=height;
          f.heightSource='Microsoft';
        }
        return shared>0.05*Math.min(area(f.points),size);
      });
      if(overlaps)features.pop();
      else existing.push(building);
    }
  }
  const holds=(f,[x,z])=>f.points.reduce((inside,[a,b],i,ring)=>{
    const [c,d]=ring[(i+1)%ring.length];
    return (b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a ? !inside : inside;
  },false);
  for(const {point} of absent[site.id]||[]) {
    const kept=features.filter(f=>!['building','canopy'].includes(f.kind) || !holds(f,point));
    if(kept.length===features.length) throw Error('No mapped footprint to drop: '+site.id);
    features.splice(0,features.length,...kept);
  }
  const result=consolidate(features,area,overlap,distance);
  const credits=['OpenFreeMap © OpenMapTiles © OpenStreetMap contributors (ODbL) https://www.openstreetmap.org/copyright'];
  if(result.some(f=>f.source==='Overture')) credits.push('© OpenStreetMap contributors, Overture Maps Foundation '+release+' (ODbL 1.0) https://docs.overturemaps.org/attribution/');
  if(imagery)credits.push('Microsoft Global ML Building Footprints (CDLA-Permissive-2.0) https://github.com/microsoft/GlobalMLBuildingFootprints');
  return {id:site.id,origin:[site.lon,site.lat],tiles,extra:fs.existsSync(osm),
    imagery:imagery?.url,credit:credits.join(' | '),features:result};
}

// Preview rebuilds can run while Blender is reading the previous snapshot.
const destination=process.argv.includes('--preview')?new URL('preview/',output):output;
const base=new URL('raw/',destination);
fs.mkdirSync(base,{recursive:true});
const selected=new Set(process.argv.slice(2).filter(a=>!a.startsWith('--')).map(Number));
const staged=new URL('stac.json',output);
const release=fs.existsSync(staged)?read(staged).latest:'';
const overture=readOverture(output,selected);
// Isolated Overture updates take precedence only for sites they contain.
const ext=new URL("extensions/",output);
if(fs.existsSync(ext))for(const folder of fs.readdirSync(ext).sort()){
  if(!/^\d+(-\d+)*$/.test(folder))continue;
  const keys=folder.split("-").map(Number).filter(id=>!selected.size||selected.has(id));
  if(!keys.length)continue;
  for(const [id,rows] of readOverture(new URL(folder+"/",ext),new Set(keys)))overture.set(id,rows);
}
const totals={};
for(const site of sites) {
  if(!site.available || (selected.size&&!selected.has(site.id)))continue;
  const layout=read(new URL('atlas/'+site.id+'.json',data));
  const raw=extract(site,layout);
  fs.writeFileSync(new URL(site.id+'.json',base),JSON.stringify(raw));
  const result=review(site,layout,raw);
  // A measured course brings its own stands; mapped ones are not drawn.
  if(!layout.halves && result.qa?.some(x=>x.clearance<0))throw Error('Stand overlaps course '+site.id);
  for(const f of result.features) totals[f.kind]=(totals[f.kind]||0)+1;
  const pending=new URL(site.id+'.json.pending',destination);
  fs.writeFileSync(pending,JSON.stringify(result));
  fs.renameSync(pending,new URL(site.id+'.json',destination));
  console.log(site.id,site.name,result.features.length);
}
console.log(totals);

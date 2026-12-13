/** RF-3D-02/03 RNF-05, SRS §7.2. Integrate ground-traced stands only after
 * clipping and checking the local gallery against the racing surface.
 * Default: preview outside the published staging area. */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import clipping from 'polygon-clipping';
import { projection } from '../elevation.mjs';
import { historical } from './history.mjs';

const directory = new URL('stands/',import.meta.url);
const base = new URL('../../.cache/atlas-context/',import.meta.url);
const data = new URL('../atlas-stage/data/',base);
const read = f=>JSON.parse(fs.readFileSync(f));
const area = ring=>Math.abs(ring.reduce((s,[x,z],i,a)=>s+x*a[(i+1)%a.length][1]-z*a[(i+1)%a.length][0],0))/2;
const size = (points,holes=[])=>area(points)-holes.reduce((v,r)=>v+area(r),0);
const polygons = f=>[f.points,...(f.holes || [])];
const round = v=>Math.round(v*100)/100;
function overlap(a,b) {
  return clipping.intersection(polygons(a),polygons(b)).reduce((n,[p,...holes])=>n+size(p,holes),0);
}
function distance(p,a,b) {
  const x=b[0]-a[0],z=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*z)/(x*x+z*z||1)));
  return Math.hypot(p[0]-a[0]-x*t,p[1]-a[1]-z*t);
}

// Closest endpoints are sufficient only for non-intersecting segments.
function crosses(a,b,c,d) {
  const side=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  return side(a,b,c)*side(a,b,d)<0 && side(c,d,a)*side(c,d,b)<0;
}

export function check(stand,lane,width) {
  const {front:n,points:p}=stand;
  if (!Number.isInteger(n) || n<2 || p.length!==n*2 ||
      p.some(point=>point.length!==2 || !point.every(Number.isFinite)))throw Error('invalid gallery');
  if (lane.length<2 || !(width>0))throw Error('invalid raceway');
  const depth=Array.from({length:n},(_,i)=>Math.hypot(p[i][0]-p.at(-i-1)[0],p[i][1]-p.at(-i-1)[1]));
  let d=Infinity;
  const [x,z]=lane[0];
  let inside=false;
  // Both ends and the back can approach a different section of the course.
  for(let i=0;i<p.length;i++) {
    const a=p.at(i-1), b=p[i];
    if((a[1]>z)!==(b[1]>z) && x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
    for(let j=1;j<lane.length;j++) {
      if(crosses(a,b,lane[j-1],lane[j]))d=0;
      else d=Math.min(d,distance(b,lane[j-1],lane[j]),distance(lane[j],a,b));
      if(j===1)d=Math.min(d,distance(lane[0],a,b));
    }
  }
  return {clearance:round((inside?0:d)-width/2),depth:[round(Math.min(...depth)),round(Math.max(...depth))]};
}

export function review(site,layout,context) {
  const path=new URL(site.id+'.json',directory);
  if (!fs.existsSync(path))return historical(site,context);
  const survey=read(path);
  if(survey.id!==site.id)throw Error('Stand source mismatch '+site.id);
  const {local}=projection(site);
  const lane=layout.points.map(([x,,z])=>[x,z]);
  if (layout.closed)lane.push(lane[0]);
  const stands=survey.features.map(({coordinates,...attributes},index)=>({
    source:'Orthophoto',kind:'grandstand',trace:index+1,...attributes,
    points:coordinates.map(pair=>local(pair).map(round)),
  }));
  const qa=stands.map(f=>check(f,lane,site.width));
  // At some venues (e.g. Sandown) the mapped building contains both
  // spectator rows and the entire rear concourse. Preserve the concourse.
  const retainConcourse=survey.metadata?.retainConcourse===true;
  const others=context.features.flatMap(f=>{
    if (f.source==='Orthophoto')return [];
    if (!['building','grandstand','canopy'].includes(f.kind))return [f];
    const footprint=size(f.points,f.holes);
    const contacts=[];
    let common=0;
    for(const g of stands){
      const shared=overlap(f,g);
      if(!retainConcourse && shared>0.72*Math.min(footprint,area(g.points)))return [];
      if(shared>0.25)contacts.push(polygons(g));
      common+=shared;
    }
    if(!retainConcourse && common>=0.3*footprint)return [];
    if(!contacts.length)return [f];
    // Map building outlines often extend slightly under adjacent seating.
    // Keep only the visible part to prevent facades slicing through rows.
    const {holes,...rest}=f;
    const clean=r=>r.slice(0,-1).map(p=>p.map(round));
    return clipping.difference(polygons(f),...contacts)
      .filter(([outer,...inner])=>size(outer,inner)>2)
      .map(([outer,...inner])=>({...rest,points:clean(outer),...(inner.length?{holes:inner.map(clean)}:{})}));
  });
  const credit='Grandstand delineation: '+(survey.metadata?.credit || survey.source)+' (see tools/assets/atlas/context/stands/'+site.id+'.json)';
  return historical(site,{...context,credit:context.credit.includes(credit)?context.credit:context.credit+' | '+credit,qa,features:[...others,...stands]});
}

if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const ids=new Set(process.argv.slice(2).filter(a=>!a.startsWith('--')).map(Number));
  const raw=new URL('raw/',base);
  const apply=process.argv.includes('--apply');
  const destination=new URL('confirmed/',base);
  for(const path of [raw,destination])fs.mkdirSync(path,{recursive:true});
  for(const s of read(new URL('atlasCatalog.json',data))) {
    if(!s.available || (ids.size&&!ids.has(s.id)))continue;
    const file=s.id+'.json';
    if(!fs.existsSync(new URL(file,directory))&&!fs.existsSync(new URL('../history/'+file,directory)))continue;
    const source=new URL(file,raw);
    if(!fs.existsSync(source))fs.copyFileSync(new URL(file,base),source);
    const current=read(source);
    if(Math.abs(current.origin[0]-s.lon)>1e-8||Math.abs(current.origin[1]-s.lat)>1e-8)
      throw Error('Stale projection. Run extract.mjs '+s.id);
    const result=review(s,read(new URL('atlas/'+file,data)),current);
    const qa=result.qa || [];
    const issues=qa.map(({clearance,depth},i)=>[i+1,clearance,depth]).filter(([,gap,[min]])=>gap<1.5||min<2);
    console.log(s.id,'parts',qa.length,'net change',result.features.length-current.features.length,
      'minimum',qa.length?Math.min(...qa.map(x=>x.clearance)):'n/a',issues.length?'check '+JSON.stringify(issues):'');
    fs.writeFileSync(new URL(file,destination),JSON.stringify(result));
    if(apply){
      if(qa.some(x=>x.clearance<0))throw Error('Stand overlaps course '+s.id);
      const pending=new URL(file+'.pending',base);
      fs.copyFileSync(new URL(file,destination),pending);
      fs.renameSync(pending,new URL(file,base));
    }
  }
}

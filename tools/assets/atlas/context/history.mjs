/** RF-3D-02/03 RNF-05/07 §7.2. Replace changed parts of former circuits with
 * features digitised from the applicable flight. Outside the surveyed extent
 * present-day features remain usable. Roads are split at mask boundaries.
 */
import fs from 'node:fs';
import clipping from 'polygon-clipping';
import { projection } from '../elevation.mjs';

const directory = new URL('history/', import.meta.url);
const polygons = new Set(['building','grandstand','canopy','grass','water','parking','paved','wood','sand']);
const round = v=>Math.round(v*100)/100;
const same = (a,b)=>a?.[0]===b[0] && a[1]===b[1];
const cross = (a,b)=>a[0]*b[1]-a[1]*b[0];
const sub = (a,b)=>[a[0]-b[0],a[1]-b[1]];
const edges = ring=>ring.map((p,i)=>[ring.at(i-1),p]);

function inside([x,z],boundary) {
  let yes=false;
  for(const [[a,b],[c,d]] of boundary)
    if((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a)yes=!yes;
  return yes;
}

function cutLine(f,mask) {
  const paths=[];
  for(let i=1;i<f.points.length;i++){
    const a=f.points[i-1], delta=sub(f.points[i],a), cuts=[0,1];
    const at=t=>[a[0]+delta[0]*t,a[1]+delta[1]*t];
    for(const [p,q] of mask.boundary){
      const edge=sub(q,p), den=cross(delta,edge);
      if(!den)continue;
      const diff=sub(p,a), t=cross(diff,edge)/den, u=cross(diff,delta)/den;
      if(t>0 && t<1 && u>=0 && u<=1)cuts.push(t);
    }
    cuts.sort((p,q)=>p-q);
    for(let j=1;j<cuts.length;j++){
      const lo=cuts[j-1], hi=cuts[j];
      if(inside(at((lo+hi)/2),mask.boundary))continue;
      const start=at(lo).map(round), end=at(hi).map(round);
      if(same(start,end))continue;
      if(!same(paths.at(-1)?.at(-1),start))paths.push([start]);
      paths.at(-1).push(end);
    }
  }
  return paths.map(points=>({...f,points}));
}

function trim(f,mask) {
  if(!mask.kinds.includes(f.kind))return [f];
  if(f.points.length===1)return inside(f.points[0],mask.boundary)?[]:[f];
  if(!polygons.has(f.kind))return cutLine(f,mask);
  const polygon=[f.points,...(f.holes||[])];
  if(!clipping.intersection(polygon,[mask.points]).length)return [f];
  if(['building','canopy','grandstand'].includes(f.kind))return [];
  return clipping.difference(polygon,[mask.points]).map(([outer,...inner])=>{
    const clean=r=>r.slice(0,-1).map(p=>p.map(round));
    const {holes,...rest}=f;
    return {...rest,points:clean(outer),...(inner.length?{holes:inner.map(clean)}:{})};
  });
}

export function historical(site,context) {
  const path = new URL(site.id+'.json',directory);
  if(!fs.existsSync(path))return context;
  return applySurvey(site,context,JSON.parse(fs.readFileSync(path)));
}

export function applySurvey(site,context,survey) {
  if(site.id!==survey.id)throw Error('Historic source mismatch '+site.id);
  const {local}=projection(site);
  const additions=[];
  const excluded=new Set(survey.metadata.replace || []);
  let retained=context.features.filter(f=>!f.historic && !excluded.has(f.kind));
  for (const {coordinates,...attrs} of survey.features) {
    const points=coordinates.map(p=>local(p).map(round));
    if(attrs.kind==='remove'){
      const mask={...attrs,points,boundary:edges(points)};
      retained=retained.flatMap(f=>trim(f,mask));
      continue;
    }
    if(!attrs.kind || points.length<(polygons.has(attrs.kind)?3:2) || !points.flat().every(Number.isFinite))
      throw Error('Invalid historic feature '+site.id+' '+attrs.kind);
    additions.push({...attrs,source:'Orthophoto',historic:true,points});
  }
  const credit='Historical features: '+survey.source+' (tools/assets/atlas/context/history/'+site.id+'.json)';
  return {...context,credit:context.credit.includes(credit)?context.credit:context.credit+' | '+credit,
    features:[...retained,...additions]};
}

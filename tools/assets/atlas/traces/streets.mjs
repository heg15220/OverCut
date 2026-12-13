/** RF-3D-03 §7.2. Review exact OpenStreetMap ways by carriageway. The
 * coordinates at the join are the intersection, not the line followed by
 * the racing cars. Clip the corners in local metres for the course centre. */
import {projection} from '../elevation.mjs';

export const routes = {
  6: [
    // Start just past Victoria Park's hairpin, along the pit straight.
    [[405395973,965172247,965172244,821075070,1545678434],14],
    [[-232447345,-293388353,'Flinders'],12],
    [[-182071420,-1099307193,-1099307194,-1099307191,-1099307189,-1099307188,-1188630991],14],
    [[1099307187,1041871273,1188399922,1041871274,1041871275,784915990,232447354],28],
    [[-422318581,-27733357,-1501005977,-1322856477,-1530948791,-767664443,-570534378,-731766044,-232447330,-786258694],12],
    [[-821075072,-7817706,196416596,80332886,965172249],0],
  ],
  47: [
    [[435559504,435559500,435559499,231237737,435559505,518573327,435559501,231237526],24],
    [[435558483,435558481,25026606],13],
    [[1227037106,235741029,435561742],12],
    [[90707299,1287253578,435561319],13],
    [[235714536,435561738,435559503],24],
    [[316907584,435558482,435558479,25026604,314943087],14],
    [[255623675,435559507,621319020,1377694368,313874094,313874095,1377697560,5010709,372671686,772541923],14],
    [[33116710,23888140,435657099,25026653],13],
  ],
};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function cut(line,d) {
  while(line.length>1){
    const b=line.at(-1),a=line.at(-2),len=dist(b,a);
    if(len>d){line[line.length-1]=b.map((v,k)=>v+(a[k]-v)*d/len);return;}
    line.pop();
    d-=len;
  }
  throw Error('road too short');
}
const cubic=(a,b,c,d,t)=>a.map((v,i)=>v*(1-t)**3+3*b[i]*(1-t)**2*t+3*c[i]*(1-t)*t*t+d[i]*t**3);
function bevel(a,b,tangent){
  const apex=a.at(-1);
  if(!tangent)return;
  cut(a,tangent);
  b.reverse();
  cut(b,tangent);
  b.reverse();
  const p=a.at(-1),q=b[0];
  const cosine=p.reduce((s,v,j)=>s+(apex[j]-v)*(q[j]-apex[j]),0)/(dist(p,apex)*dist(q,apex));
  const theta=Math.acos(Math.max(-1,Math.min(1,cosine)));
  const alpha=theta<1e-4 ? 2/3 : (4/3)*Math.tan(theta/4)/Math.tan(theta/2);
  const control=p=>p.map((v,i)=>v+alpha*(apex[i]-v));
  for(let i=1;i<12;i++)a.push(cubic(p,control(p),control(q),q,i/12));
}
// The San Diego course includes right-angle junctions where OSM encodes
// only the shared node. A 15 m road stroked around that point folds over
// itself. Round only the measured abrupt turns and preserve the intervening
// roads. The tangent lengths are estimates bounded by the approach, exit
// and distance to the next cone gate. Regenerate on a different node list.
export function coronado(site,points){
  const {local,geo}=projection(site);
  const corners=[[20,16],[30,15],[85,14],[111,12],[112,12],[128,13],[129,13]];
  if(points.length!==135)throw Error('Coronado course changed');
  const route=points.map(local);
  let first=0;
  const lines=[...corners,[route.length-1,0]].map(([i])=>{
    const line=route.slice(first,i+1);
    first=i;
    return line;
  });
  for(const [k,[i,d]] of corners.entries()){
    const a=route[i-1],b=route[i],c=route[i+1];
    const cos=((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))/(dist(a,b)*dist(b,c));
    if(cos<-.25||cos>.62)throw Error('Unexpected Coronado corner '+i);
    bevel(lines[k],lines[k+1],d);
  }
  return lines.flat().map(p=>geo(p).map(v=>Number(v.toFixed(7))));
}

export function street(site,ways){
  const {local,geo}=projection(site);
  const osm=new Map(ways.map(w=>[w.id,w]));
  const program=routes[site.id];
  // A 15 m pedestrian refuge splits the mapped way. This one explicitly
  // identified gap in the 1985–95 course is bridged on Flinders St.
  if(site.id===6) {
    const from=osm.get(293388353),to=osm.get(182071420);
    osm.set('Flinders',{nodes:[from.nodes[0],to.nodes.at(-1)],geometry:[from.geometry[0],to.geometry.at(-1)]});
  }
  const lines=program.map(([ids])=>{
    let last=null;
    const points=[];
    for(const code of ids){
      const w=osm.get(typeof code==='string'?code:Math.abs(code));
      if(!w)throw Error('Missing OSM way '+code);
      const reverse=code<0,nodes=reverse?[...w.nodes].reverse():w.nodes;
      const geometry=reverse?[...w.geometry].reverse():w.geometry;
      if(last!==null&&last!==nodes[0])throw Error('Way is disconnected '+code+' '+last+' to '+nodes[0]);
      for(const p of geometry.slice(last===null?0:1))points.push(local([p.lon,p.lat]));
      last=nodes.at(-1);
    }
    return points;
  });
  for(let i=0;i<lines.length;i++) {
    const j=(i+1)%lines.length;
    if(dist(lines[i].at(-1),lines[j][0])>0.1)throw Error('Road is disconnected '+site.id+' '+i);
    bevel(lines[i],lines[j],program[i][1]);
  }
  const points=lines.flat().map(p=>geo(p).map(v=>Number(v.toFixed(7))));
  return [...points,points[0]];
}

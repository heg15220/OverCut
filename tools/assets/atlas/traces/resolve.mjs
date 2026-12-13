/** RF-3D-02/03 RNF-05/07 §7.2. Reviewed WGS84 track axes, derived independently
 * from OSM roads, historic raceways and public orthoimagery. No game geometry. */
import fs from 'node:fs';
import {prepare} from '../layout.mjs';
import {projection} from '../elevation.mjs';
import {throughEdges} from './corridor.mjs';
import {street,routes,coronado} from './streets.mjs';
import {daytona,volusia} from './rally.mjs';
import {wildwest,flights,ground} from './wildwest.mjs';
const root=new URL('../../.cache/atlas-traces/',import.meta.url);
const read=name=>JSON.parse(fs.readFileSync(new URL(name,root)));
const sites=read('../../atlas/sites.json');
const results=[];
const coords=w=>w.geometry.map(p=>[p.lon,p.lat]);
function add(id,points,source,url,attributes={}){
  const site=sites.find(s=>s.id===id);
  if(!points || points.length<5 || points[0].some((v,i)=>v!==points.at(-1)[i]))throw Error('Open loop '+id);
  const {measured,path,error}=prepare(site,points);
  if(error>(id===15?0.23:0.145)||!Number.isFinite(error))throw Error('Out of tolerance '+id);
  const area=path.slice(1).reduce((sum,[x,z],i)=>sum+x*path[i][1]-z*path[i][0],0);
  const maxRadius=Math.max(...path.map(([x,z])=>Math.hypot(x,z)));
  console.log(id,Math.round(measured)+' / '+site.length+' m',Math.round(error*1000)/10+'%',area>0?'CCW':'CW','r',maxRadius.toFixed(0));
  results.push({id,source,url,...attributes,points});
}

function join(ways,order){
  const pts=[];
  let current=null,start=null;
  for(const entry of order){
    const [id,from,to]=Array.isArray(entry)?entry:[entry];
    const w=ways.find(e=>e.id===Math.abs(id));
    const a=from!==undefined?w.nodes.indexOf(from):id<0?w.nodes.length-1:0;
    const b=to!==undefined?w.nodes.indexOf(to):id<0?0:w.nodes.length-1;
    if(a<0||b<0||(current&&w.nodes[a]!==current))throw Error('Disconnected '+entry+' previous '+current+' from '+w.nodes[a]);
    if(!current)start=w.nodes[a];
    for(let i=a;i!==b;i+=Math.sign(b-a))pts.push([w.geometry[i].lon,w.geometry[i].lat]);
    current=w.nodes[b];
  }
  if(current!==start)throw Error('Unclosed '+current);
  pts.push(pts[0]);
  return pts;
}
// Oval centred within the actual usable footprint. Distances are on the
// middle of the deck. Neither temporary event survives in the orthophoto.
function stadium(id, cx, cz, angle, radius, straight) {
  const {geo}=projection(sites[id-1]),points=[],a=straight/2;
  const point=(x,z)=>points.push(geo([cx+x*Math.cos(angle)-z*Math.sin(angle),
      cz+z*Math.cos(angle)+x*Math.sin(angle)]).map(q=>Number(q.toFixed(7))));
  point(0,radius);
  for(const sign of [1,-1])for(let i=0;i<=52;i++){
    const u=i*Math.PI/52;
    point(sign*(a+radius*Math.sin(u)),sign*radius*Math.cos(u));
  }
  return [...points,points[0]];
}
add(43,stadium(43,-6.5,14,0,26.7,110),'OpenStreetMap + NASCAR (reconstruction)',
    'https://www.openstreetmap.org/way/119353446',{estimated:true,
     reference:'https://www.nascarclash.com/wp-content/uploads/sites/1018/2023/09/11/Seat-Map-Clash2024-1.pdf'});
add(74,stadium(74,120,-4.8,-0.005,32,39),'SageNet Center + ASCS (reconstruction)',
    'https://cdn.saffire.com/files.ashx?f=SageNet-Center-Layout.pdf&rid=ExpoSquare&t=fg',
    {estimated:true,reference:'https://ascsracing.com/news/chili-bowl-time-in-tulsa/'});
const roads=read('now-6-47.json').elements;
for(const id of [6,47]){
  const site=sites.find(t=>t.id===id);
  const marker=id===6?[138.62055,-34.930435]:[-87.62062,41.87582];
  const control=projection(site).local(marker);
  const points=street(site,roads);
  const path=points.slice(0,-1);
  const d=p=>Math.hypot(...projection(site).local(p).map((v,i)=>v-control[i]));
  const first=path.reduce((a,p,i)=>d(p)<d(path[a])?i:a,0);
  path.push(...path.splice(0,first));
  path.push(path[0]);
  add(id,path,'OpenStreetMap (street reconstruction)',
    id===6?'https://www.openstreetmap.org/way/405395973':'https://www.openstreetmap.org/way/231237526',
    {estimated:true,ways:routes[id].flatMap(([ids])=>ids),
      reference:id===6?'https://www.racetrackwiki.com/weekends/layouts/adelaide-streets/':
        'https://www.nascar.com/gallery/turn-by-turn-navigation-chicago-street-race/'});
}
const grc=daytona(sites[146]);
add(147,grc.points,volusia.source,volusia.url,{estimated:true,dirt:grc.dirt,
    flights:volusia.flights,reference:volusia.reference,method:'surveyed asphalt and temporary GRC infield'});
// Re-centre only the mismatched parts of the visible drivable surface,
// using the NAIP wall and apron. Offsets in local metres per way vertex.
for(const [id,way] of [[27,204362395],[102,474088652]]) {
  const {local,geo}=projection(sites[id-1]);
  const w=read('../atlas/osm/'+id+'.json').elements.find(w=>w.id===way);
  if(w.geometry.length!==(id===27?42:24))throw Error('Survey changed '+id);
  const pts=coords(w).map(p=>{
    const [x,z]=local(p);
    if(id===27&&x<0){
      const blend=Math.max(0,Math.min(1,(165-Math.abs(z))/57));
      return geo([x+4.6*blend,z]).map(v=>Number(v.toFixed(7)));
    }
    if(id===102&&z<-45){
      const blend=Math.max(0,Math.min(1,(-z-45)/46));
      return geo([x,z+2.25*blend]).map(v=>Number(v.toFixed(7)));
    }
    return p;
  });
  add(id,pts,'OpenStreetMap + USGS National Map / NAIP',
    'https://www.openstreetmap.org/way/'+way,{ways:[way],method:'surveyed wall offset'});
}
add(68,wildwest(),'USDA NAIP (2017)','https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip',
  {method:'digitised centreline with USGS 3DEP (2018) shoulder checks',estimated:true,flights,ground,
   reference:'https://www.motor1.com/reviews/450347/2021-ram-1500-trx-first-drive/'});
// Both loops are anti-clockwise. Preserve the direction of their OSM
// ways even though neither is an oval or tagged with oneway=yes.
for(const [id,way] of [[49,291856211],[67,317246340]]) {
  const w=read('../atlas/osm/'+id+'.json').elements.find(w=>w.id===way);
  add(id,coords(w),'OpenStreetMap','https://www.openstreetmap.org/way/'+way,{ways:[way]});
}
const sd=read('race-4.json').elements;
const course=[
  1530494783,[1174204066,49176074],5943377,436434830,5968213,[-1443387307,48966147,48966141],-436434803,-330872054,330872055,
  -6007054,-330872053,[-6044268,49265873,13948939038],1530494780,
  [857391853,13948939035,13948939039],1530494781,[-30932697,13948939054,13948939055],
  1530494782,[-30932697,13244853759,344035494],
];
const sanDiego=join(sd,course);
const front=sanDiego[1].map((x,i)=>Number(((x+sanDiego[2][i])/2).toFixed(7)));
const raceLine=coronado(sites[3],[front,...sanDiego.slice(2),sanDiego[1],front]);
add(4,raceLine,'OpenStreetMap + NASCAR (reconstruction)','https://www.openstreetmap.org/way/1530494783',
    {estimated:true,ways:course,reference:'https://www.nascarsandiego.com/course-layout/',
      method:'connected streets, fillets on seven sharp junctions'});
add(82,coords(read('2021-82.json').elements.find(w=>w.id===988444802)),'OpenStreetMap (2021)','https://www.openstreetmap.org/way/988444802/history');
const old=read('2012-61-100-116-146-149-150.json').elements;
for(const [id,way] of [[61,104503520],[146,29333335],[149,109767460],[150,62151318]]){
  add(id,coords(old.find(w=>w.id===way)),'OpenStreetMap (2012)','https://www.openstreetmap.org/way/'+way+'/history');
}
// Bridge GP loop. Way 28381143 was cut short in 2010. Restore the original
// Priory–Brooklands segment from its archived vertex IDs. Use node IDs to
// splice instead of nearest XY since the modern GP route overlaps it.
const bridge = read('osm-way-28381143-history.json').elements[0];
const nodes = new Map(read('silverstone-nodes.json').map(p=>[p.id,p]));
const fill = bridge.nodes.slice(bridge.nodes.indexOf(17660285)+1,bridge.nodes.indexOf(17660057));
const priory = old.find(w=>w.id===28381143);
const luffield = old.find(w=>w.id===169618245);
const missing = {id:-1,nodes:[17660285,...fill,17660057],geometry:[priory.geometry.at(-1),...fill.map(k=>nodes.get(k)),luffield.geometry[0]]};
const historic = [3571477,169730585,169730587,169848879,169733768,169730586,28381179,
  169848885,169733766,169733769,169733767,169733770,169848880,169848884,
  169848881,55224168,55224167,55224169,169854842,169800220,69351137,28381143,
  1,169618245,169609611,169730588];
add(100,join([...old,{...missing,id:1}],historic),'OpenStreetMap (2008/2012)',
    'https://www.openstreetmap.org/way/28381143/history/1',
    {ways:historic.map(id=>id===1?'28381143v1':id),reference:'https://brdc.co.uk/arena-circuit-will-host-2010-british-grand-prix/'});
const oran=read('oran-2008.json').find(w=>w.id===23104781);
add(116,coords(oran),'OpenStreetMap (2008)','https://www.openstreetmap.org/changeset/217362',
    {ways:[23104781],reference:'https://www.openstreetmap.org/way/23104781/history'});
const corridors=read('../../atlas/traces/edges.json');
for(const id of [15,39,50,136,145]) {
  const survey=corridors[id===145?136:id];
  const points=throughEdges(sites[id-1],survey);
  add(id,points,survey.source,survey.url.split('/exportImage?')[0],
    {method:'paired edges and crossfall',flight:survey.flight,sections:survey.pairs.length,
      reference:survey.relief,estimated:id===145});
}
fs.writeFileSync(new URL('reviewed.json',import.meta.url),JSON.stringify(results.sort((a,b)=>a.id-b.id))+'\n');

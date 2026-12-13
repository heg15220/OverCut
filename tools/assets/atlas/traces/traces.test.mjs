/** RF-3D-02/03 RNF-05/07 §7.2. Offline geometry regressions. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {projection} from '../elevation.mjs';
import {prepare} from '../layout.mjs';
import {throughEdges,corridorTargets} from './corridor.mjs';
import {daytona} from './rally.mjs';
import {wildwest,ground} from './wildwest.mjs';

const read=file=>JSON.parse(fs.readFileSync(new URL(file+'.json',import.meta.url)));
const sites=new Map(read('../sites').map(s=>[s.id,s]));
const reviewed=read('reviewed');
const starts=read('starts');
const distance=([x,z],[a,b])=>Math.hypot(x-a,z-b);
function assertPoint(p){
  assert.equal(p.length,2);
  assert.ok(p.every(Number.isFinite));
  assert.ok(Math.abs(p[0])<180&&Math.abs(p[1])<90);
}
function markerDistance(p,line){
  const [x,z]=p;
  let min=Infinity;
  for(let i=1;i<line.length;i++){
    const [a,b]=line[i-1],[u,v]=line[i],dx=u-a,dz=v-b;
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
    min=Math.min(min,distance([x,z],[a+t*dx,b+t*dz]));
  }
  return min;
}

test('Reviewed routes are closed, geolocated and within nominal distance envelopes',()=>{
  const keys=new Set(reviewed.map(r=>r.id));
  assert.equal(keys.size,reviewed.length);
  for (const id of [4,6,15,27,39,43,47,49,50,61,67,68,74,82,100,102,116,136,145,146,147,149,150])
    assert.ok(keys.has(id),'missing route '+id);
  for (const r of reviewed){
    const site=sites.get(r.id),{local}=projection(site);
    assert.ok(site && site.kind!=='fictional');
    assert.equal(new URL(r.url).protocol,'https:');
    assert.deepEqual(r.points[0],r.points.at(-1));
    r.points.forEach(assertPoint);
    const {path,closed,error}=prepare(site,r.points);
    assert.ok(closed&&path.length>20);
    const limit=({15:.2,27:.10,50:.08,74:.14})[r.id]??.055;
    assert.ok(error<limit,site.name+' relative length error '+error);
    const bound=Math.max(230,site.length*.45);
    assert.ok(path.every(p=>Math.hypot(...p)<bound),site.name+' misplaced');
    const area=path.slice(1).reduce((sum,[x,z],i)=>sum+x*path[i][1]-z*path[i][0],0);
    const clockwise=[6,47,82,100,147].includes(r.id);
    assert.ok(clockwise?area<0:area>0,site.name+' orientation');
    if(starts[r.id]){
      assert.ok(markerDistance(local(starts[r.id]),path)<3,site.name+' start');
    }
    if(r.id===68){
      // Check the main straight is beside the grandstand, east of the auxiliary course.
      assert.ok(path[0][1]>50&&path[0][1]<72&&Math.abs(path[0][0])<20);
      assert.ok(Math.max(...path.map(([x])=>x))>200);
    }
    if(r.id===147)assert.ok(r.dirt[0]>.04&&r.dirt[1]>.29&&r.dirt[1]<.35);
  }
});

// 3DEP 2018 lateral controls on the usable shelf, including the exit of
// the east hairpin and the long back straight. They check the estimated
// centre of a 16 m-wide strip, not a physical marking in the dirt.
const wildWestShelf=[
  [-119.6320049,39.5293675],[-119.6311020,39.5293296],[-119.6304823,39.5292958],
  [-119.6302221,39.5296075],[-119.6303348,39.5296109],[-119.6318602,39.5296676],
  [-119.6324184,39.5306295],[-119.6335188,39.5304288],[-119.6337928,39.5303745],
  [-119.6351569,39.5301031],[-119.6353394,39.5300083],[-119.6322873,39.5293817],
];

function checkWildWest(path){
  const {local}=projection(sites.get(68));
  const worst=Math.max(...wildWestShelf.map(p=>markerDistance(local(p),path)));
  assert.ok(worst<1,'Wild West 3DEP shelf control '+worst.toFixed(2)+' m');
}

test('RF-3D-03 §7.2 keeps Wild West between the raised shoulders',()=>{
  const site=sites.get(68),record=reviewed.find(r=>r.id===68);
  assert.equal(record.estimated,true);
  assert.equal(record.ground,ground);
  assert.deepEqual(wildwest(),record.points);
  checkWildWest(prepare(site,record.points).path);
});

test('RF-3D-03 §7.2 keeps both edges moving forwards through smoothed junctions',
  {skip:!process.env.ATLAS_STAGE},()=>{
    for(const id of [4,6,15,39,43,47,50,68,74,136,145,147]){
      const {points}=read('../../.cache/atlas-stage/data/atlas/'+id);
      const line=points.map(([x,,z])=>[x,z]);
      const n=line.length,half=sites.get(id).width/2;
      if(id===68)checkWildWest([...line,line[0]]);
      // An edge reverses when a sharp OSM junction is stroked at full
      // race width. Check the actual smoothed samples, including the seam.
      const offsets=line.map((_,i)=>{
        const a=line[(i+n-1)%n],c=line[(i+1)%n],scale=half/distance(a,c);
        return [(a[1]-c[1])*scale,(c[0]-a[0])*scale];
      });
      for(let i=0;i<n;i++){
        const j=(i+1)%n;
        const dx=line[j][0]-line[i][0],dz=line[j][1]-line[i][1];
        const du=offsets[j][0]-offsets[i][0],dv=offsets[j][1]-offsets[i][1];
        // Dot product with the tangent for the less advanced of the two edges.
        assert.ok(dx*dx+dz*dz>Math.abs(du*dx+dv*dz),'folded edge '+id+' at '+i);
      }
    }
  });

const edges=read('edges');

function checkEdges(id,path) {
  const survey=edges[id===145?136:id],half=sites.get(id).width/2;
  for(const [x,z,u,v] of survey.pairs){
    const gap=Math.min(markerDistance([x,z],path),markerDistance([u,v],path))-half;
    assert.ok(gap>=0, 'site '+id+' exceeds a digitised edge by '+(-gap).toFixed(2)+' m');
  }
  for(const p of corridorTargets(survey)){
    const offset=markerDistance(p,path);
    assert.ok(offset<1,'site '+id+' departs from its running strip by '+offset.toFixed(2)+' m');
  }
}

test('RF-3D-03 RNF-05/07 §7.2 keeps the oval within 190 measured edge pairs',()=>{
  assert.equal(Object.values(edges).reduce((n,s)=>n+s.pairs.length,0),190);
  for(const id of [15,39,50,136,145]){
    const site=sites.get(id),survey=edges[id===145?136:id];
    const record=reviewed.find(r=>r.id===id);
    assert.equal(record.flight,survey.flight);
    assert.equal(record.estimated,id===145);
    assert.deepEqual(throughEdges(site,survey),record.points);
    checkEdges(id,prepare(site,record.points).path);
    assert.throws(()=>throughEdges({...site,lon:site.lon+.001},survey),/Survey origin changed/);
  }
  assert.deepEqual(reviewed.find(r=>r.id===136).points,reviewed.find(r=>r.id===145).points);
});

// Witness points between anchors. Permanent asphalt only, recorded from
// Volusia 2018 in WGS84 so an erroneous grid transform cannot pass by design.
const pavement=[
  [-81.0700461,29.1851485],[-81.0703173,29.1848058],[-81.0720731,29.1827982],
  [-81.072366,29.182829],[-81.0725414,29.1828824],[-81.0727127,29.1829405],
  [-81.0731019,29.1829832],[-81.0729517,29.1838553],[-81.0725958,29.1840891],
  [-81.0723346,29.1843562],[-81.0719374,29.1845737],[-81.0715665,29.1847265],
  [-81.0710341,29.1853362],[-81.0704621,29.1859868],[-81.069891,29.1864249],
  [-81.0696355,29.1863705],[-81.0695404,29.1861949],[-81.0696624,29.185749],
];

function checkDaytona(path){
  const {local}=projection(sites.get(147));
  const worst=Math.max(...pavement.map(p=>markerDistance(local(p),path)));
  assert.ok(worst<2,'Daytona permanent pavement control '+worst.toFixed(2)+' m');
}

test('RF-3D-03 RNF-05 §7.2 follows the Daytona service lane and outer Horseshoe',()=>{
  const site=sites.get(147),record=reviewed.find(r=>r.id===147);
  assert.equal(record.estimated,true);
  assert.deepEqual(daytona(site),{points:record.points,dirt:record.dirt});
  const route=prepare(site,record.points);
  assert.ok(route.error<.01);
  checkDaytona(route.path);
});

test('RF-3D-03 §7.2 preserves the surveyed widths and jump after smoothing',
  {skip:!process.env.ATLAS_STAGE},()=>{
    const base='../../.cache/atlas-stage/data/';
    const catalog=read(base+'atlasCatalog');
    for(const id of [15,39,50,136,145,147]){
      assert.equal(catalog.find(s=>s.id===id).width,sites.get(id).width);
      const {points,specification}=read(base+'atlas/'+id);
      const line=points.map(([x,,z])=>[x,z]);
      const closed=[...line,line[0]];
      if(id!==147)checkEdges(id,closed);
      else {
        checkDaytona(closed);
        const centre=projection(sites.get(id)).local([-81.0713537,29.1842143]);
        assert.ok(distance(centre,line[Math.round(specification.jump.at*line.length)])<2);
      }
    }
  });

test("Firebird West short · USGS 3DEP 2020 through the 6A connector after smoothing",
  {skip:!process.env.ATLAS_STAGE},()=>{
    const route=read("../../.cache/atlas-stage/data/atlas/67");
    const line=route.points.map(([x,,z])=>[x,z]);
    line.push(line[0]);
    // Cross sections of AZ_MaricopaPinal_1_2020 in the pre-fit grid frame.
    // Preserve the fork and both tangencies, even when the 2025 ortho shows dust.
    const fixes=[[-156,-95],[-162.88,-85],[-170.62,-75],[-175.12,-65],[-180,-55],
      [-182.12,-50],[-183,-45],[-181.20,-39],[-172,-30.5],[-167,-24.62],
      [-162,-20.62],[-157,-16.88],[-152,-15.12],[-147,-12.88],[-142,-10.62],
      [-137,-8.25],[-122,-3],[-100,.12],[-77,.12]];
    const gap=fixes.map(([u,v])=>markerDistance(
      [25.09-.549820016*u+.835283156*v,73.12-.835283156*u-.549820016*v],line));
    assert.ok(Math.max(...gap)<1.25,JSON.stringify(gap));
  });

test('TC2000 uses the main straight and car link, clear of the pit lane and bike chicane',
  {skip:!process.env.ATLAS_STAGE},()=>{
    const line=read('../../.cache/atlas-stage/data/atlas/73').points.map(([x,,z])=>[x,z]);
    // Local metres. GSI timing stripe and OSM way 110390472.
    assert.ok(distance(line[0],[-168,168])<2);
    assert.ok(markerDistance([66,118],line)<2);
    // Previous pit control and apex of the motorcycle-only detour.
    assert.ok(markerDistance([-155,171],line)>10);
    assert.ok(markerDistance([55,146],line)>20);
  });

test('RF-3D-03 §7.2 GP timing lines face T1 and La Monumental slopes towards the inside',
  {skip:!process.env.ATLAS_STAGE},()=>{
    const expected=[[153,-1,0.17],[154,0.92,-0.39],[155,-0.14,-0.99],[156,-0.35,-0.94],[157,-0.48,-0.88]];
    for (const [id,dx,dz] of expected) {
      const {points}=read('../../.cache/atlas-stage/data/atlas/'+id);
      const [x,,z]=points[0], [a,,b]=points[1];
      assert.ok(((a-x)*dx+(b-z)*dz)/Math.hypot(a-x,b-z)>.99,sites.get(id).name);
      for (const [i,[u,h,v]] of points.entries()) {
        const [p,y,q]=points[(i+1)%points.length];
        assert.ok(Math.abs(y-h)<.12*Math.hypot(p-u,q-v),id+' grade at '+i);
      }
    }
    const {points}=read('../../.cache/atlas-stage/data/atlas/153');
    const crest=points[Math.round(points.length*.45)][3];
    assert.ok(Math.abs(Math.tan(crest*Math.PI/180)+.24)<.001);
  });

test('Finish controls refer to real circuits and share alignment across editions',()=>{
  assert.ok(Object.keys(starts).length>=100);
  for(const [id,p] of Object.entries(starts)){
    assertPoint(p);
    const site=sites.get(+id);
    assert.ok(site && !['fictional','hill'].includes(site.kind));
    assert.ok(Math.hypot(...projection(site).local(p))<Math.max(230,site.length*.52),site.name);
  }
  assert.deepEqual(starts[101],starts[135]);
  // New GP pit straight vs historic National Straight.
  assert.ok(starts[100][1]>starts[66][1]+.006);
});

test('Compiled first sample is on the surveyed control',{skip:!process.env.ATLAS_STAGE},()=>{
  const base='../../.cache/atlas-stage/data/atlas/';
  for(const [id,p] of Object.entries(starts)){
    const site=sites.get(+id),[x,,z]=read(base+id).points[0];
    const error=distance([x,z],projection(site).local(p));
    assert.ok(error<4,site.name+' start is '+error.toFixed(2)+' m from control');
  }
});

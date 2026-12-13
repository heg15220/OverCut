/** RF-3D-02/03 RNF-05/07 §7.2. Offline geometry and source checks. */
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { projection } from '../elevation.mjs';
import { index } from './features.mjs';
import { applySurvey } from './history.mjs';
import { check, review } from './review.mjs';

const rectangle=(x,z,w,d)=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d]];
const feature=(kind,points)=>({kind,points,source:'OSM'});
const stand={front:2,points:rectangle(0,0,20,20)};
const site={id:1,lon:-79.5,lat:35.0};
const context=features=>({credit:'OSM',features});

test('Both faces and connecting edges respect lane width',()=>{
  assert.deepEqual(check(stand,[[-10,-9],[30,-9]],10),{clearance:4,depth:[20,20]});
  assert.equal(check(stand,[[-10,29],[30,29]],10).clearance,4);
  assert.equal(check(stand,[[29,-9],[29,29]],10).clearance,4);
  assert.throws(()=>check({...stand,front:3},[[0,0],[1,1]],10));
  assert.throws(()=>check(stand,[[0,0]],10));
});

test('An uninterrupted segment crossing a terrace is never safe',()=>{
  assert.equal(check(stand,[[-40,9],[60,9]],8).clearance,-4);
  assert.equal(check(stand,[[10,11],[10,14]],8).clearance,-4);
});

test('Historical footprints trim roads while keeping every exterior section',()=>{
  const mask={kind:'remove',kinds:['road','tree','building','grass'],
    coordinates:rectangle(-1,-1,2,2).map(projection(site).geo)};
  const survey={id:1,source:'fixture',metadata:{replace:['parking']},features:[mask,
    {kind:'building',coordinates:rectangle(-1,-1,2,2).map(projection(site).geo)}]};
  const raw=context([feature('road',[[-10,0],[0,0],[10,0]]),feature('path',[[-10,0],[10,0]]),
    feature('tree',[[0,0]]),feature('tree',[[7,7]]),feature('building',rectangle(0,0,9,9)),
    feature('grass',rectangle(-8,-8,16,16)),feature('parking',rectangle(2,2,2,2))]);
  const result=applySurvey(site,raw,survey);
  const items=k=>result.features.filter(f=>f.kind===k);
  assert.deepEqual(items('road').map(f=>f.points),[[[-10,0],[-1,0]],[[1,0],[10,0]]]);
  assert.deepEqual(items('path')[0].points,[[-10,0],[10,0]]);
  assert.deepEqual(items('tree').map(f=>f.points),[[[7,7]]]);
  assert.equal(items('building').length,1);
  assert.equal(items('building')[0].historic,true);
  assert.equal(items('grass')[0].holes.length,1);
  assert.equal(items('parking').length,0);
  assert.deepEqual(applySurvey(site,result,survey),result);
  assert.throws(()=>applySurvey({...site,id:2},raw,survey));
});

test('Nearby objects are found across negative grid boundaries',()=>{
  const west=feature('tree',[[-50.1,-.2]]);
  const east=feature('tree',[[-49.9,.2]]);
  const grid=index([west]);
  assert.equal(grid.near(east).size,0);
  assert.deepEqual([...grid.near(east,.5)],[west]);
});

test('Sandown retains the concourse behind the seating deck',()=>{
  const location={id:40,lon:145.16722,lat:-37.95083,width:12};
  const outline=feature('building',[[-284.97,347.85],[-297.96,42.15],[-342.98,44.04],
    [-342.13,63.81],[-334.96,232.66],[-373.39,234.28],[-369.07,335.69],
    [-346.68,334.75],[-346.01,350.42]]);
  const result=review(location,{points:[[-230,0,0],[-230,0,450]]},context([outline]));
  const concourse=result.features.find(f=>f.kind==='building');
  assert.ok(concourse);
  assert.ok(concourse.points.some(([x])=>x<-370));
  assert.ok(concourse.points.every(([x])=>x<-305));
  assert.ok(result.features.some(f=>f.kind==='grandstand' && f.roof==='butterfly'));
});

for(const folder of ['stands','history'])test(folder+' surveys are self-contained WGS84 records',()=>{
  const dir=new URL(folder+'/',import.meta.url);
  const files=fs.readdirSync(dir).filter(name=>name.endsWith('.json'));
  assert.ok(files.length);
  for(const name of files){
    const row=JSON.parse(fs.readFileSync(new URL(name,dir)));
    assert.equal(name,row.id+'.json');
    assert.match(row.sha256,/^[a-f0-9]{64}$/);
    assert.ok(row.bbox.length===4 && row.bbox.every(Number.isFinite));
    assert.ok(row.source && row.pixels>0 && row.features.length);
    for(const f of row.features){
      if(folder==='stands')assert.ok(f.front>=2 && f.front*2===f.coordinates.length,name);
      for(const [x,y] of f.coordinates)assert.ok(Math.abs(x)<=180 && Math.abs(y)<=90,name);
    }
  }
});

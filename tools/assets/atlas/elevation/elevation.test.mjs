/** RF-3D-02/03 RNF-05, SRS §7.2. Offline tests. */
import assert from "node:assert/strict";
import test from "node:test";
import {crossfall,projection} from "./index.mjs";
import {interpolated,readTiff} from "./raster.mjs";

function taggedGrid() {
  // 4×2 test raster split across two tiles. Deliberately reverse disk order.
  const b=Buffer.alloc(1024);
  b.writeUInt32LE(42*65536 + 0x4949);
  b.writeUInt32LE(8,4);
  let p=256,i=10;
  function tag(key,type,values) {
    b.writeUInt16LE(key,i);
    b.writeUInt16LE(type,i+2);
    b.writeUInt32LE(values.length,i+4);
    if(values.length===1) b.writeUInt32LE(values[0],i+8);
    else {
      b.writeUInt32LE(p,i+8);
      for(const value of values) p=type===4 ? b.writeUInt32LE(value,p) : b.writeDoubleLE(value,p);
    }
    i+=12;
  }
  for(const [key,value] of [[256,4],[257,2],[258,32],[259,1],[277,1],[322,2],[323,2],[339,3]]) tag(key,3,[value]);
  tag(324,4,[528,512]);
  tag(325,4,[16,16]);
  tag(33550,12,[0.25,0.5,0]);
  tag(33922,12,[0,0,0,8,47,0]);
  b.writeUInt16LE((i-10)/12,8);
  [12,13,16,17,10,11,14,15].forEach((value,k)=>b.writeFloatLE(value,512+4*k));
  return b;
}

test("RF-3D-03 read GeoTIFF at pixel centres, including the seam between tiles",()=>{
  const b=taggedGrid(),grid=readTiff(b);
  assert.equal(interpolated(grid,8.125,46.75),10);
  assert.equal(interpolated(grid,8.5,46.5),13.5);
  assert.ok(Number.isNaN(interpolated(grid,5,45)));
  assert.throws(()=>readTiff(b.subarray(0,535)));
  b.writeFloatLE(-3.4e38,512);
  assert.ok(Number.isNaN(interpolated(grid,8.5,46.5)));
});

test("RF-3D-03 project metre offsets back to the same geolocation in both hemispheres",()=>{
  for(const lat of [-34,36,64]) {
    const {geo,local}=projection({lat,lon:-110});
    const [x,z]=local(geo([1735,-3407]));
    assert.ok(Math.hypot(x-1735,z+3407)<1e-6);
  }
});

test("RF-3D-03 recover signed crossfall, bridge short rejected samples and reject absent cross sections",()=>{
  const xy=Array.from({length:100},(_,i)=>[i*2,0]);
  const site={kind:"hill",width:12};
  const dem=([x,z])=>x===52 && z ? NaN : 247.5+x*0.1+z*0.06;
  const bank=crossfall(site,xy,xy.map(dem),dem);
  const target=Math.atan(0.06)*180/Math.PI;
  assert.ok(bank.every(v=>Math.abs(v-target)<1e-8));
  xy.reverse();
  assert.ok(crossfall(site,xy,xy.map(dem),dem).every(v=>Math.abs(v+target)<1e-8));
  assert.equal(crossfall(site,xy,xy.map(dem),()=>NaN),null);
});

test("RNF-05 circular sampling keeps a constant bank across the timing line",()=>{
  const xy=Array.from({length:180},(_,i)=>[100*Math.cos(i*Math.PI/90),100*Math.sin(i*Math.PI/90)]);
  const site={kind:"oval",width:16};
  const dem=([x,z])=>20+(Math.hypot(x,z)-100)*0.4;
  const a=crossfall(site,xy,xy.map(dem),dem);
  assert.deepEqual(a,crossfall(site,xy,xy.map(dem),dem));
  assert.ok(a.every(v=>Math.abs(v-Math.atan(-0.4)*180/Math.PI)<1e-8));
});

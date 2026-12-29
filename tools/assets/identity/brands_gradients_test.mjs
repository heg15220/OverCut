/** Run with node --test identity/brands_gradients_test.mjs from tools/assets.
 * SRS §7.2 RF-3D-01/02/04/05/06. No stock images or rendered cars required.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {engineCover,fadePanel,splitPaint} from './gradients.mjs';

function frame(w,h,pixel){
  const src=Buffer.alloc(4*w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    src.set(pixel(x,y),4*(x+y*w));
  }
  return {w,h,src,channel:true};
}

const flat={x:20,y:20,c:1,s:0,width:16,height:8,rise:()=>0};

test('Four-edge restoration removes an inscription without flattening the reflection',()=>{
  const surface=frame(40,40,(x,y)=>x>13&&x<26&&y>17&&y<22?
    [255,0,0,255]:[x*3,y*2,100+x-y,255]);
  const before=Buffer.from(surface.src);
  const background=fadePanel(surface,flat,[0,0,0]);
  for(const [x,y] of [[.5,.5],[3.5,4.5],[8.5,5.5],[15.5,7.5]]){
    const [r,g,b]=background(x,y);
    assert.ok(Math.abs(r-3*(11.5+x))<2);
    assert.ok(Math.abs(g-2*(15.5+y))<2);
    assert.ok(Math.abs(b-(96+x-y))<1);
  }
  assert.deepEqual(surface.src,before);
});

test('A 90-degree turn follows the rotated panel axes',()=>{
  const surface=frame(40,40,(x,y)=>[x,y,80,255]);
  const background=fadePanel(surface,{...flat,c:0,s:1},[0,0,0]);
  const upper=background(.5,.5),lower=background(15.5,7.5);
  assert.ok(upper[0]>lower[0]);
  assert.ok(upper[1]<lower[1]);
  assert.equal(upper[2],80);
});

test('Transparent boundaries on a bowed island fall back to the supplied colour',()=>{
  const surface=frame(10,8,()=>[255,50,5,0]);
  const base=[23,42,90];
  const background=fadePanel(surface,{...flat,x:2,y:4,rise:u=>u*u/16},base);
  for(const [x,y] of [[0,0],[.5,.5],[9.5,3],[15.99,7.99]]){
    assert.deepEqual(background(x,y).map(Math.round),base);
  }
});

test('Engine cover treatment respects its sloping edge at native and doubled scale',()=>{
  const name={original:'Marlboro',finish:'dark'};
  for(const scale of [1,2]){
    const map=engineCover('0585',name,scale,200);
    assert.equal(map(450*scale,460*scale),null);
    assert.equal(map(700*scale,700*scale),null);
    const top=map(700*scale,500*scale),bottom=map(700*scale,600*scale);
    assert.ok(top>=0&&top<bottom&&bottom<200);
    assert.equal(engineCover('0586',name,scale,200)(700*scale,500*scale),top);
  }
  assert.equal(engineCover('0585',{...name,original:'Shell'},1,200),null);
  assert.equal(engineCover('0587',name,1,200),null);
});

test('A split decal retains the original navy, yellow paint and the silver edge',()=>{
  const w=1024,src=Buffer.alloc(4*w*190);
  const put=(x,y,rgb)=>src.set(rgb,4*(x+y*w));
  put(540,60,[222,157,6]);put(630,80,[3,3,33]);
  put(550,85,[186,0,5]);put(685,93,[186,0,5]);
  for(const id of ['0718','0719']){
    const mask=splitPaint({id,w,src},{original:'@bull',y:100},1);
    assert.deepEqual(mask(540,60).rgb,[222,157,6]);
    assert.deepEqual(mask(630,80).rgb,[3,3,33]);
    assert.ok(mask(550,85).rgb[1]>135);
    assert.deepEqual(mask(685,93).rgb,[4,2,27]);
    assert.equal(mask(730,38),null);
  }
});

test('Black type can be erased inside a metallic oval and a white trapezoid',()=>{
  for(const s of [1,2,4]){
    const trapezoid=splitPaint({id:'0529'},{original:'SAP'},s);
    assert.deepEqual(trapezoid(753*s,436*s).rgb,[255,255,255]);
    assert.equal(trapezoid(753*s,493*s),null);
    const left=splitPaint({id:'0536'},{original:'@west',x:190,y:890},s);
    const right=splitPaint({id:'0536'},{original:'@west',x:306,y:899},s);
    assert.equal(left(163*s,811*s),null);
    assert.equal(right(334*s,975*s),null);
    assert.ok(left(170*s,889*s).rgb[0]>116);
    assert.ok(right(324*s,889*s).rgb[0]>116);
    assert.ok(left(175*s,835*s).rgb[0]>left(199*s,835*s).rgb[0]);
    assert.equal(splitPaint({id:'0536'},{original:'@west',x:90,y:30},s),null);
  }
});

test('The F2005 second number panel receives the printed end of the common word',()=>{
  const dst=Buffer.alloc(4*1024*542);
  dst.set([184,12,25,255],4*(126+1024*517));
  const frame={id:'0584',w:1024,dst};
  const stamp=splitPaint(frame,{original:'Marlboro',x:342,y:512},1);
  assert.deepEqual([...stamp(326,517).rgb],[184,12,25]);
  assert.equal(stamp(326,517).coverage,0);
  assert.equal(splitPaint(frame,{original:'Marlboro',x:142,y:352},1),null);
});

test('The R26 continuation stops at the upper and lower boundaries of the stripe',()=>{
  for(const id of ['0724','0725']){
    const upper=splitPaint({id},{original:'RENAULT',y:412},1);
    assert.equal(upper(520,410).coverage,1);
    assert.equal(upper(520,420),null);
    const lower=splitPaint({id},{original:'RENAULT',y:604},1);
    assert.equal(lower(520,591),null);
    assert.equal(lower(520,609).coverage,1);
    assert.equal(lower(520,641),null);
    const mask=splitPaint({id},{original:'RENAULT',y:413,finish:'solid'},1);
    assert.equal(mask(540,406).coverage,0);
  }
  assert.equal(splitPaint({id:'0717'},{original:'@redbull',x:95,y:695},1),null);
});

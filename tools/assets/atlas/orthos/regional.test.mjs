// SRS §7.2 RF-3D-03. No network or generated catalogue required.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import sharp from 'sharp';
import {check, checkBathurst, coveredTile, pixels, slippyUrl} from './regional.mjs';
import {isReviewedSource,sources} from './sources.mjs';

const credits=JSON.parse(readFileSync(new URL('./credits.json',import.meta.url)));
test('every reviewed source has a unique venue and a redistributable credit',()=>{
  const seen=new Set();
  for(const entry of sources) {
    for(const id of entry.ids){
      assert(!seen.has(id));
      seen.add(id);
      assert(isReviewedSource(id,entry.source));
      assert(!isReviewedSource(id,'other provider'));
    }
    const credit=credits[entry.source];
    assert(credit?.credit && credit.license,entry.source);
    assert.doesNotMatch(credit.license,/\b(?:NC|ND)\b/);
    for(const key of ['url','terms'])assert.match(credit[key],/^https?:\/\//);
  }
  assert.match(credits[sources.find(s=>s.ids.includes(95)).source].license,/BY-SA/);
});
test('north-west origin, south-positive row and exact WMS tile boundaries',()=>{
  const h=Math.PI*6378137;
  assert(pixels([-h,0,0,h],1).every((p,i)=>Math.abs(p-[0,0,256,256][i])<1e-10));
  const m=sources.find(s=>s.ids.includes(9));
  const q=new URL(slippyUrl(m,1,1,1)).searchParams;
  assert.equal(q.get('SRS'),'EPSG:900913');
  assert.equal(q.get('BBOX'),'0,'+(-h)+','+h+',0');
  assert.equal(q.get('LAYERS'),'MapaBaseOrtofoto');
});
test('Bathurst must fall within the reviewed ADS Towns flight',()=>{
  const features=[{attributes:{BlockName:'BATHURST',BlockType:'ADS_Towns',
    BlockStartDate:1644624000000,Resolution_cm:10},
    geometry:{rings:[[[0,0],[0,9],[9,9],[9,0],[0,0]]]}}];
  assert.equal(checkBathurst(features,[2,2,7,7]).sourceSpacingM,.1);
  assert.throws(()=>checkBathurst(features,[8,2,12,7]));
  assert.throws(()=>checkBathurst(features,[10,2,12,7]));
  features[0].attributes.BlockType='unreviewed';
  assert.throws(()=>checkBathurst(features,[2,2,7,7]));
});
test('beige GeoWebCache gaps use the matching parent quadrant or fail',async()=>{
  const m=sources.find(s=>s.ids.includes(9));
  const empty=await sharp({create:{width:256,height:256,channels:3,background:'#e8eccb'}}).jpeg().toBuffer();
  const raw=Buffer.alloc(256*256*3,40);
  for(let y=128;y<256;y++) for(let x=128;x<256;x++)raw[3*(y*256+x)]=x;
  const full=await sharp(raw,{raw:{width:256,height:256,channels:3}}).png().toBuffer();
  const replacement=await coveredTile(m,17,5,7,async url=>url===slippyUrl(m,16,2,3)?full:empty);
  assert.equal(replacement.z,16);
  const channel=(await sharp(replacement.input).stats()).channels[0];
  assert(channel.min>110 && channel.max>230);
  await assert.rejects(coveredTile(m,17,5,7,async()=>empty),/No photograph/);
  await assert.rejects(check(empty,256));
});

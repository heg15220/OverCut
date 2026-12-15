/**
 * SRS §7.2 RF-3D-01/02/04/05/06. Import an individually reviewed model record
 * from stdin, e.g. {...,"id":"2011-virgin-mvr-02","refs":"4Q 12S 23TC"}.
 * The reference numbers are the contact sheet numbers. S/F/R/T = side, front,
 * rear, top. Q/B = front and back three-quarter. C/D = cockpit and detail.
 * No physical characteristic or camera angle is inferred from a search result.
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir = import.meta.dirname;
const cache = path.resolve(dir, '../../../.cache/formula/references/modern');
const catalog = JSON.parse(fs.readFileSync(path.join(dir, '../../catalog.json'),'utf8'));
const views = {S:'side',F:'front',R:'rear',T:'top',Q:'front3q',B:'rear3q',C:'cockpit',D:'detail'};
const fields = {
  nose:'low high raised flat stepped finger twin short long thumb narrow wide',
  intake:'oval triangle round square split none blade',
  pod:'square rounded slim ramp undercut bathtub zero tall',
  fin:'none small full cut',
  exhaust:'low high periscope blown coanda single',
};
const name = year=>path.resolve(dir,year+'.json');
const read = file=>JSON.parse(fs.readFileSync(file,'utf8'));
// Some search providers concatenate the Formula 1 article ID more than once.
function articleUrl(url) {
  return /^https:\/\/www\.formula1\.com\/en\/latest\/article\//.test(url)
    ? url.replace(/(\.[A-Za-z0-9]{16,26})(?:\1)+$/, '$1') : url;
}
const colour = /^#[0-9A-F]{6}$/;
function validate(rec) {
  if (rec.wheelbaseEstimateM!==undefined) assert.ok(Number.isFinite(rec.wheelbaseEstimateM)&&rec.wheelbaseEstimateM>0);
  assert.equal(rec.colors.length,4);
  for (const c of rec.colors) assert.match(c,colour);
  assert.ok('solid belt diagonal sweep spine stripes chevron wedge waves pinstripe blocks gradient'.split(' ').includes(rec.pattern));
  for (const [k,c] of Object.entries(rec.paint)) {
    if (k==='spanFlaps') assert.equal(typeof c,'boolean');
    else if (k==='uvCowlSill') assert.ok(Number.isFinite(c)&&c>0&&c<.776);
    else {
      const standard = 'base second accent dark carbon silver white black gold'.split(' ');
      const rim = 'alloy brushed graphite steel matte'.split(' ');
      assert.ok(colour.test(c)||standard.includes(c)||(k==='rim'&&rim.includes(c)),k+' '+c);
    }
  }
  for (const label of Object.values(rec.labels)) assert.equal(typeof label,'string');
  for (const [k,v] of Object.entries(rec.shape)) assert.ok(fields[k]?.split(' ').includes(v) || (k.endsWith('M') && Number.isFinite(v)),k+' '+v);
  for (const feature of rec.special) assert.match(feature,/^[a-z0-9-]+$/);
  assert.ok(rec.notes && rec.sources.length>0);
  const found = new Set();
  for (const src of rec.sources) {
    assert.match(src.url,/^https?:\/\//);
    if(src.image) {
      assert.match(src.image,/^https:\/\//);
      assert.ok(src.views.length&&src.sha256);
    }
    if(src.sha256) assert.match(src.sha256,/^[a-f0-9]{64}$/);
    for (const v of src.views) {
      assert.ok(Object.values(views).includes(v));
      found.add(v);
    }
  }
  return found;
}
function save(id,rec){
  const row = catalog.find(car=>car.id===id);
  assert.ok(row&&!row.existing&&row.year>=2010,id);
  const found = validate(rec);
  const file = name(row.year), table = fs.existsSync(file)?read(file):{};
  table[id]=rec;
  const out=Object.fromEntries(Object.keys(table).sort().map(key=>[key,table[key]]));
  fs.writeFileSync(file,JSON.stringify(out,null,2)+'\n');
  const gaps=Object.values(views).slice(0,6).filter(v=>!found.has(v));
  console.log(id,found.size,'gaps',gaps.join(' '));
}
const required = catalog.filter(c=>c.year>=2010&&!c.existing);
if (process.argv.includes('--audit')) {
  const totals=Object.fromEntries(Object.values(views).map(k=>[k,0]));
  const hashes=new Map();
  let images=0;
  const missing=[];
  for (const {id,year} of required) {
    const rec = fs.existsSync(name(year))&&read(name(year))[id];
    if (!rec){missing.push(id);continue;}
    const found=validate(rec);
    for (const v of found) totals[v]++;
    for (const {image,sha256} of rec.sources) {
      if (!image) continue;
      images++;
      // Comparison shots can legitimately include two cars. Flag a reused
      // photograph so a view from another year is not counted silently.
      if (hashes.has(sha256)) {
        console.warn('Check shared image',sha256.slice(0,16),hashes.get(sha256),id);
      } else {
        hashes.set(sha256,id);
      }
    }
  }
  console.log({records:required.length-missing.length,images,uniqueImages:hashes.size,totals,missing});
  if(missing.length)process.exitCode=1;
} else {
  for(const entry of [JSON.parse(fs.readFileSync(0,'utf8'))].flat()){
    const {id,refs,...rec}=entry;
    assert.ok(required.some(c=>c.id===id));
    const items = read(path.resolve(cache,id,'index.json'));
    const sources = refs.split(' ').filter(Boolean).map(s=>{
      const [,number,letters] = s.match(/^(\d+)([SFRTQBCD]+)$/);
      const {image,page:url,sha256} = items[+number-1];
      assert.ok(sha256,'Missing image '+number);
      return {url,image,sha256,views:Array.from(letters,k=>views[k])};
    });
    rec.sources=[...sources,...(rec.sources||[])];
    for (const src of rec.sources) src.url=articleUrl(src.url);
    save(id,rec);
  }
}

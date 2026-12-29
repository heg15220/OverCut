/**
 * Source audit for the inherited cars, including the retired and unlisted variants.
 * SRS §7.2 RF-3D-01/02/04/05/06, RNF-02/03/04. No asset is rebuilt in this step.
 *
 * node tools/assets/identity/external_sources.mjs
 * node tools/assets/identity/external_sources.mjs --verify
 * node tools/assets/identity/external_sources.mjs --sheets 1-3
 * Set OVERCUT_ASSETS_CACHE or pass --public <manager-assets> to inspect a backup.
 *
 * A GLB image number is local to the GLB and can change between LODs. A name
 * alone is also local to one car. Resolve each KTX2 through its material AND
 * image name in that car's original normalized PNG/JPEG LOD0. Share records only
 * for byte-identical originals. Keep every observed material and image number.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const cache = resolve(process.env.OVERCUT_ASSETS_CACHE || join(here, '../.cache'));
const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const web = resolve(option('--public', join(root, 'overcut/frontend/public/manager-assets')));
const data = join(root, 'overcut/frontend/src/modules/overcutManager/data');
const output = join(cache, 'identity/external');
const WORK = join(output, 'work');
const SHEETS = join(output, 'sheets');
const INDEX = join(output, 'index.json');
const COLUMNS = 5, ROWS = 5, COUNT = COLUMNS * ROWS;
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const posix = (p) => p.split(sep).join('/');
const readJSON = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const short = (n, length) => String(n).padStart(length, '0');
const check = (v, message) => { if (!v) throw new Error(message); };
const append = (a, v) => { if (!a.includes(v)) a.push(v); };
const save = (path, buf) => {
  const temp = path + '.' + process.pid + '.tmp';
  writeFileSync(temp, buf);
  renameSync(temp, path);
};

// Deliberately exclude the generated formula/ and own/ catalogues.
function externalCars() {
  const records = new Map();
  for (const dir of readdirSync(join(web, 'cars')).filter(d => /^\d{4}$/.test(d)).sort()) {
    for (const name of readdirSync(join(web, 'cars', dir)).filter(n => n.endsWith('.glb')).sort()) {
      const match = /^(\d{4}-.+)\.(lod[012]|hero)\.glb$/.exec(name);
      check(match && match[1].startsWith(dir + '-'), 'Unknown external variant ' + name);
      const car = match[1];
      if (!records.has(car)) records.set(car, {});
      records.get(car)[match[2]] = 'cars/' + dir + '/' + name;
    }
  }
  check(records.size > 0, 'No external car models in ' + web);
  for (const [car, row] of records) check(row.lod0 && row.lod1 && row.lod2, 'Incomplete LODs ' + car);
  return records;
}

function readGlb(path) {
  const b = readFileSync(path);
  check(b.readUInt32LE(0) === 0x46546c67 && b.readUInt32LE(4) === 2 && b.readUInt32LE(8) === b.length, 'Invalid GLB ' + path);
  const end = 20 + b.readUInt32LE(12);
  check(b.readUInt32LE(16) === 0x4e4f534a && b.readUInt32LE(end + 4) === 0x004e4942, 'Missing JSON or BIN ' + path);
  const json = JSON.parse(b.subarray(20, end).toString('utf8'));
  const images = json.images.map((image, index) => {
    const view = json.bufferViews[image.bufferView];
    check(view?.buffer === 0, 'Image outside BIN ' + path);
    const offset = end + 8 + (view.byteOffset || 0);
    check(offset + view.byteLength <= b.length, 'Image truncated ' + path);
    return {
      index, name: image.name, mime: image.mimeType, offset, length: view.byteLength,
      bytes: b.subarray(offset, offset + view.byteLength), materials: [], alpha: [], slots: [],
    };
  });
  const imageFor = ref => {
    const tex = json.textures[ref.index];
    return images[tex.extensions?.KHR_texture_basisu?.source ?? tex.extensions?.EXT_texture_webp?.source ?? tex.source];
  };
  for (const material of json.materials) {
    const pbr = material.pbrMetallicRoughness || {};
    const links = { baseColorTexture: pbr.baseColorTexture, metallicRoughnessTexture: pbr.metallicRoughnessTexture,
      normalTexture: material.normalTexture, occlusionTexture: material.occlusionTexture, emissiveTexture: material.emissiveTexture };
    for (const [slot, ref] of Object.entries(links)) {
      if (!ref) continue;
      const image = imageFor(ref);
      check(image, 'Unresolved ' + slot + ' in ' + path);
      append(image.slots, slot);
      if (slot !== 'baseColorTexture') continue;
      append(image.materials, material.name);
      append(image.alpha, material.alphaMode || 'OPAQUE');
    }
  }
  return { bytes: b.length, sha256: sha(b), images: images.filter(im => im.materials.length) };
}

async function extract() {
  const manifest = readJSON(join(data, 'manager-assets.json'));
  const formula = readJSON(join(data, 'formula-assets.json'));
  const installed = externalCars();
  const origin = Object.fromEntries(manifest.cars.map(c => [c.season + '-' + c.teamRef, c]));
  const referenced = new Set(manifest.cars.flatMap(c => [...c.lods, ...(c.hero ? [c.hero] : [])].map(r => r.file)));
  const found = new Set();
  const unique = new Map();
  const archived = [];
  const files = {}, textures = {}, models = {}, glbs = {};
  const old = existsSync(INDEX) ? readJSON(INDEX) : null;
  const previous = new Map(Object.entries(old?.textures || {}).map(([id,t]) => [t.sha256, id]));
  let seq = Math.max(0, ...Array.from(previous.values(), Number));
  let nMapped = 0;
  let nSource = 0;
  for (const [car, variants] of installed) {
    const row = origin[car];
    const state = formula.legacy[car] ? 'active' : row ? 'retired' : 'unlisted';
    const sourcePath = 'out/cars/' + car + '.lod0.glb';
    const src = readGlb(join(cache, sourcePath));
    nSource += src.images.length;
    const sourceByName = new Map(src.images.map(im => [im.name, im]));
    check(sourceByName.size === src.images.length, 'Ambiguous PNG/JPEG names in ' + car);
    models[car] = { state, source: sourcePath, sourceSha256: src.sha256, variants };
    const seen = new Set();
    for (const suffix of ['lod0', 'lod1', 'lod2', 'hero']) {
      const path = variants[suffix];
      if (!path) continue;
      const glb = readGlb(join(web, path));
      check(glb.images.length > 0, 'No baseColorTexture in ' + path);
      found.add(path);
      glbs[path] = { bytes: glb.bytes, sha256: glb.sha256, maps: {} };
      files[path] = {};
      for (const im of glb.images) {
        const original = sourceByName.get(im.name);
        check(original && im.materials.some(m => original.materials.includes(m)), 'Source mismatch ' + path + ' #' + im.index + ' ' + im.name);
        check(im.mime === 'image/ktx2' && im.bytes.subarray(0, 12).toString('hex') === 'ab4b5458203230bb0d0a1a0a', 'Invalid KTX2 ' + path + ' #' + im.index);
        const info = await record(original, sourcePath, car);
        seen.add(original.index);
        files[path][im.index] = info.id;
        nMapped++;
        info.uses++;
        im.alpha.forEach(a => append(info.alpha, a));
        im.slots.forEach(s => append(info.slots, s));
        im.materials.forEach(m => append(info.materials, m));
        glbs[path].maps[im.index] = { name: im.name, materials: im.materials, width: im.bytes.readUInt32LE(20),
          height: im.bytes.readUInt32LE(24), levels: im.bytes.readUInt32LE(40), alpha: im.alpha, slots: im.slots };
      }
    }
    // A material pruned by optimization may only exist in the source.
    // Append it last so the first sheets contain all the actual car paint.
    const orphan = src.images.filter(im => !seen.has(im.index)).map(({bytes, ...rest}) => rest);
    if (orphan.length) archived.push({car, sourcePath, orphan});
  }
  const inUse = unique.size;
  for (const {car, sourcePath, orphan} of archived) {
    const b = readFileSync(join(cache,sourcePath));
    for (const src of orphan) await record({...src, bytes:b.subarray(src.offset,src.offset+src.length)},sourcePath,car);
  }
  for (const path of referenced) check(found.has(path), 'Manifest GLB absent ' + path);
  for (const [path, arr] of Object.entries(files)) {
    check(Object.keys(arr).length === Object.keys(glbs[path].maps).length, 'Duplicate target ' + path);
  }
  const stats = { cars: installed.size, active: Object.values(models).filter(c=>c.state==='active').length,
    files: found.size, mapped: nMapped, sourceMaps: nSource, unique: unique.size, inUse, sourceOnly: unique.size - inUse,
    sheets: Math.ceil(seq / COUNT) };
  const doc = { version: 1, stats, files, textures, models, glbs };
  save(INDEX, JSON.stringify(doc, null, 2) + '\n');
  console.log('Index ready', stats);
  return doc;

  async function record(source, sourcePath, car) {
    const hash = sha(source.bytes);
    let entry = unique.get(hash);
    if (!entry) {
      check(['image/png','image/jpeg'].includes(source.mime), 'Unsupported source ' + source.mime);
      const id = previous.get(hash) || short(++seq, 4);
      check(!textures[id], 'Duplicate ID ' + id);
      const file = 'work/' + id + (source.mime === 'image/png' ? '.png' : '.jpg');
      const meta = await sharp(source.bytes).metadata();
      const sheet = Math.ceil(Number(id) / COUNT);
      entry = { id, file, sha256: hash, width: meta.width, height: meta.height, hasAlpha: Boolean(meta.hasAlpha),
        names: [], materials: [], cars: [], alpha: [], slots: [], uses: 0, sheet, sources: [] };
      const path = join(output, file);
      if (existsSync(path)) check(sha(readFileSync(path)) === hash, 'Unexpected extracted file ' + path + '. Preserve work/ as a read-only source.');
      else save(path, source.bytes);
      unique.set(hash, entry);
      textures[id] = entry;
    }
    append(entry.cars, car);
    append(entry.names, source.name);
    source.materials.forEach(m => append(entry.materials, m));
    if (!entry.sources.some(s => s.car === car && s.index === source.index)) {
      entry.sources.push({ car, path: sourcePath, index: source.index, name: source.name, offset: source.offset,
        length: source.length, materials: source.materials });
    }
    return entry;
  }
}

// View the RGB channels of opaque materials even when the PNG's alpha is
// unused. Real decals retain their alpha over a neutral grey background.
const TW = 238, TH = 240, EDGE = 5, BOX = 190;
const xml = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
async function contactSheet(doc, sheet) {
  const tiles = [];
  const labels = [];
  const first = (sheet - 1) * COUNT + 1;
  for (let i=0; i<COUNT; i++) {
    const row = doc.textures[short(first+i,4)];
    if (!row) continue;
    const left = (i % COLUMNS) * TW;
    const top = Math.floor(i / COLUMNS) * TH;
    const im = sharp(join(output,row.file),{sequentialRead:true});
    const alpha = row.alpha.includes('MASK') || row.alpha.includes('BLEND');
    const scale = alpha && !row.alpha.includes('OPAQUE') ? im.flatten({background:'#80858b'}) : im.removeAlpha();
    const tile = await scale.resize({width: TW - 2*EDGE, height: BOX, fit:'contain',background:'#40464d'}).png().toBuffer();
    tiles.push({input:tile,left:left+EDGE,top:top+EDGE});
    const asset = row.cars[0] + (row.cars.length>1 ? ' +' + (row.cars.length-1) : '');
    const detail = row.materials[0] || row.names[0] || '';
    const x = left + EDGE, y = top + BOX + 23;
    const tag = row.uses ? '#fbd23b' : '#9daec0';
    labels.push(`<text x="${x}" y="${y}" font-size="17" font-weight="bold" fill="${tag}">${row.id}</text>
      <text x="${x+48}" y="${y}" font-size="13" fill="#ffffff">${xml(asset.slice(0,24))}</text>
      <text x="${x}" y="${y+16}" font-size="11" fill="#c6d4e5">${xml(detail.slice(0,24))}</text>
      <text x="${x+TW-10}" y="${y+16}" font-size="11" text-anchor="end" fill="#c6d4e5">${row.width}×${row.height}${alpha?' α':''}</text>`);
  }
  const width = COLUMNS*TW, height = ROWS*TH;
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g font-family="Arial, sans-serif">${labels.join('')}</g></svg>`);
  const jpg = await sharp({create:{width,height,channels:3,background:'#131921'}})
    .composite([...tiles,{input:svg,left:0,top:0}]).jpeg({quality:91,chromaSubsampling:'4:4:4'}).toBuffer();
  const full = join(SHEETS,short(sheet,3)+'.jpg');
  save(full,jpg);
  if (sheet<=2 || sheet%10===0 || sheet===doc.stats.sheets) console.log(posix(relative(root,full)));
}

function verify(doc) {
  const seen = new Set(), hashes = new Set();
  const total = new Map();
  for (const [id,tex] of Object.entries(doc.textures)) {
    check(id===tex.id && !hashes.has(tex.sha256),'ID collision ' + id);
    hashes.add(tex.sha256);
    check(tex.sha256===sha(readFileSync(join(output,tex.file))), 'Extract mismatch ' + id);
    check(existsSync(join(SHEETS,short(tex.sheet,3)+'.jpg')), 'Missing contact sheet for ' + id);
  }
  for (const [id,variants] of externalCars()) {
    const car = doc.models[id];
    const src = readGlb(join(cache,car.source));
    check(src.sha256===car.sourceSha256,'Source changed ' + car.source);
    for (const path of Object.values(variants)) {
      const current = readGlb(join(web,path));
      check(current.sha256 === doc.glbs[path].sha256,'GLB changed ' + path);
      check(Object.keys(doc.files[path]).length===current.images.length,'Unmapped images ' + path);
      for (const im of current.images) {
        const code = doc.files[path][im.index], tex = doc.textures[code];
        const expected = src.images.find(s=>s.name===im.name && s.materials.some(m=>im.materials.includes(m)));
        check(tex && expected && tex.sha256===sha(expected.bytes),'Image/source mismatch '+path+' #'+im.index);
        total.set(code,(total.get(code)||0)+1);
      }
      seen.add(path);
    }
  }
  check(seen.size===doc.stats.files,'Unexpected file count');
  for(const [id,t] of Object.entries(doc.textures)) check((total.get(id)||0)===t.uses,'Bad use count ' + id);
  console.log('Verified every GLB, extracted image, source association and sheet',doc.stats);
}

async function main() {
  sharp.concurrency(2);
  sharp.cache(false);
  if (args.includes('--verify')) return verify(readJSON(INDEX));
  mkdirSync(WORK,{recursive:true});
  mkdirSync(SHEETS,{recursive:true});
  const only = option('--sheets',null);
  const doc = only ? readJSON(INDEX) : await extract();
  const [a,b] = only ? only.split('-').map(Number) : [1,doc.stats.sheets];
  let next = a;
  const worker = async () => {while (next <= (b??a)) await contactSheet(doc,next++);};
  await Promise.all([worker(),worker(),worker()]);
  if (!only) verify(doc);
}
await main();

/** Mi equipo (RF-CAR-06, RF-3D-01/05, RNF-02/03/04, docs/manager/MI-EQUIPO.md): the own-team cars, Blender level -> web GLB.
 *
 *   node own_car_pack.mjs e2022 [e2026 ...|all] [--install]
 *   node own_car_pack.mjs e2022 --five          the first generator (formula/ownteam.py), five parts; cannot be installed any more
 *
 * Reads .cache/formula/own2/<era>/ (formula/ownform.py) and writes web/ there; --install copies the four levels and the
 * thumbnail to public/manager-assets/cars/own/ and the rows to data/own-car.json. The node layout a view relies on:
 *   p_<zone>[_<a|b|c>][_ep_l|_ep_r|_flap|_flap_l|_flap_r]   group of a paintable piece, hide it to take the piece off
 *     └ <that name>_paint   mesh, material own_paint (white, baked occlusion in COLOR_0, no UV)
 *     └ <that name>_trim    its carbon and fittings (own_carbon, own_trim)
 * The rig nodes (wheels, carriers, front_wing, its endplates and flaps, rear_flap, steering_wheel) are the formula/ ones.
 */
import fs from 'node:fs';
import { strict as assert } from 'node:assert';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { getBounds } from '@gltf-transform/core';
import { KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, joinPrimitives, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { cache, digest, io, read, write } from './formula/pack.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, '../../overcut/frontend');
export const DATA = path.join(app, 'src/modules/overcutManager/data');
export const OUT = path.join(app, 'public/manager-assets/cars/own');
/** The form modules (formula/ownform.py, own_forms/) are the source of the cars of the game; --five reads the first generator. */
export const OWN2 = !process.argv.includes('--five');
export const work = (era) => path.join(cache, OWN2 ? 'own2' : 'own', era);
export const catalog = read(OWN2 ? path.join(here, 'formula/own_forms/catalog.json') : path.join(DATA, 'own-team.json'));
const sidewall = read(path.join(DATA, 'balance/tyre-markings.json')).sidewall;
const editions = read(path.join(DATA, 'balance/formula-tyres.json')).editions;
const toktx = process.env.TOKTX || path.join(here, '.cache/ktx/bin/toktx.exe');
export const LEVELS = [['lod0', 0, 512], ['lod1', 1, 256], ['lod2', 2, 128], ['hero', 0, 512]];
const RIG = /^(?:front_wing(?:_ep_[lr])?|front_flap_[lr]|rear_flap|steering_wheel|(?:wheel|carrier|tyre)_[fr][lr])$/;
const PIECE = /^p_([A-Za-z]+)(?:_([abc]))?(?:_(ep_[lr]|flap(?:_[lr])?))?$/;

function ktx2(bytes, kind, size) {
  const linear = kind.startsWith('finish');
  const target = path.join(cache, 'tiles', `own-${digest(bytes).slice(0, 24)}-${size}-${linear ? 'lin' : 'srgb'}.ktx2`);
  if (!fs.existsSync(target)) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}`;
    return sharp(bytes).removeAlpha().resize({ width: size, withoutEnlargement: true, kernel: kind.includes('trim') ? 'nearest' : 'lanczos3' }).png().toFile(`${tmp}.png`).then(() => {
      execFileSync(toktx, ['--t2', '--encode', 'uastc', '--uastc_quality', '2', '--threads', '4', '--zcmp', '10', '--genmipmap', '--assign_oetf', linear ? 'linear' : 'srgb', `${tmp}.ktx2`, `${tmp}.png`], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      write(target, fs.readFileSync(`${tmp}.ktx2`));
      fs.unlinkSync(`${tmp}.ktx2`);
      fs.unlinkSync(`${tmp}.png`);
      return fs.readFileSync(target);
    });
  }
  return fs.readFileSync(target);
}

/** The Manager paints the compound itself: same split as the formula cars (their pack.mjs keeps it private). */
function splitTyres(doc, report, level) {
  const root = doc.getRoot();
  const rubber = doc.createMaterial('tyre_rubber_formula').setBaseColorFactor([0.009, 0.009, 0.011, 1]).setMetallicFactor(0).setRoughnessFactor(0.83)
    .setExtras({ periodSidewall: true, recessed: level !== 'lod2' });
  for (const [key, profile] of Object.entries(report.profiles)) {
    const node = root.listNodes().find((n) => n.getName() === `tyre_${key.slice(-2)}`);
    const rim = profile.rimM;
    const outer = profile.profile.at(-1)[0];
    let walls = 0;
    let treads = 0;
    for (const p of node.getMesh().listPrimitives()) {
      if (p.getMaterial().getName() === 'slick') {
        p.getMaterial().setExtras({ periodTread: true });
        treads += 1;
        continue;
      }
      const at = p.getAttribute('POSITION');
      const uv = new Float32Array(2 * at.getCount());
      const v = [];
      for (let i = 0; i < at.getCount(); i += 1) {
        const [x, y, z] = at.getElement(i, v);
        const r = Math.hypot(y, z);
        const t = Math.max(0, Math.min(1, (r - rim) / (outer - rim)));
        const scale = (0.5 * (sidewall.rimShare + t * (1 - sidewall.rimShare))) / r;
        uv[2 * i] = 0.5 - Math.sign(x) * z * scale;
        uv[2 * i + 1] = 0.5 + y * scale;
      }
      p.setAttribute('TEXCOORD_0', doc.createAccessor().setBuffer(root.listBuffers()[0]).setType('VEC2').setArray(uv));
      p.setMaterial(rubber);
      walls += 1;
    }
    assert.ok(walls && treads, `${key}: tread or sidewall missing`);
  }
}

function whiten(doc, primitive) {
  if (primitive.getAttribute('COLOR_0')) return;
  const n = primitive.getAttribute('POSITION').getCount();
  primitive.setAttribute('COLOR_0', doc.createAccessor().setBuffer(doc.getRoot().listBuffers()[0]).setType('VEC4').setNormalized(true).setArray(new Uint16Array(4 * n).fill(65535)));
}

/** Pieces keep their group, rigs their frame; everything else is one body. Mesh nodes hang below, so compression moves no pivot. */
function arrange(doc) {
  const root = doc.getRoot();
  const loose = new Map();
  const joined = (list) => (list.length === 1 ? list[0] : joinPrimitives(list));
  const put = (primitive) => {
    whiten(doc, primitive);
    const material = primitive.getMaterial();
    if (!loose.has(material)) loose.set(material, []);
    loose.get(material).push(primitive);
  };
  for (const node of [...root.listNodes()]) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const name = node.getName();
    const primitives = mesh.listPrimitives();
    if (RIG.test(name)) {
      primitives.forEach((p) => whiten(doc, p));
      node.addChild(doc.createNode(`${name}_shape`).setMesh(mesh));
      node.setMesh(null);
      continue;
    }
    const piece = PIECE.exec(name);
    if (!piece) {
      assert.ok(!node.listChildren().length && !node.getParentNode(), `${name} is not static`);
      primitives.forEach(put);
      node.dispose();
      continue;
    }
    const paint = primitives.filter((p) => p.getMaterial().getName() === 'own_paint');
    const rest = primitives.filter((p) => !paint.includes(p));
    primitives.forEach((p) => whiten(doc, p));
    node.setMesh(null);
    if (paint.length) node.addChild(doc.createNode(`${name}_paint`).setMesh(doc.createMesh(`${name}_paint`).addPrimitive(joined(paint))));
    // The well, the seams and the edge of the floor never come off: they travel with the body.
    if (piece[2] || piece[1] === 'halo' || piece[1] === 'mirrors') {
      if (rest.length) {
        const trim = doc.createMesh(`${name}_trim`);
        rest.forEach((p) => trim.addPrimitive(p));
        node.addChild(doc.createNode(`${name}_trim`).setMesh(trim));
      }
    } else rest.forEach(put);
    mesh.dispose();
  }
  const body = doc.createMesh('body');
  for (const list of loose.values()) body.addPrimitive(joined(list));
  root.listScenes()[0].addChild(doc.createNode('body').setMesh(body));
}

/** Triangles of the whole file and of the car as drawn (set a). */
export function count(root, visible = false) {
  let triangles = 0;
  let draws = 0;
  const walk = (node) => {
    const piece = PIECE.exec(node.getName());
    if (visible && piece?.[2] && piece[2] !== 'a') return;
    for (const p of node.getMesh()?.listPrimitives() || []) {
      triangles += (p.getIndices()?.getCount() || p.getAttribute('POSITION').getCount()) / 3;
      draws += 1;
    }
    node.listChildren().forEach(walk);
  };
  root.listScenes()[0].listChildren().forEach(walk);
  return { triangles, draws };
}

/** { zone: { a: [nodes], b, c } }, what the view shows or hides. */
export function variantsOf(root) {
  const out = {};
  for (const node of root.listNodes()) {
    const piece = PIECE.exec(node.getName());
    if (!piece?.[2]) continue;
    ((out[piece[1]] ||= {})[piece[2]] ||= []).push(node.getName());
  }
  for (const [zone, letters] of Object.entries(catalog.parts)) out[zone] = Object.fromEntries(letters.map((l) => [l, out[zone][l].sort()]));
  return out;
}

const frames = (root) => new Map(root.listNodes().filter((n) => RIG.test(n.getName()) || PIECE.test(n.getName())).map((n) => [n.getName(), n.getWorldMatrix()]));

async function encode(era, report, [level, source, size]) {
  const doc = await io.read(path.join(work(era), `level${source}.glb`));
  const root = doc.getRoot();
  const before = frames(root);
  const box = getBounds(root.listScenes()[0]);
  splitTyres(doc, report, level);
  arrange(doc);
  // Paint is placed in car space, not by UV. The sidewall keeps its own although it has no texture yet.
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) if (['own_paint', 'own_rim'].includes(p.getMaterial().getName())) p.setAttribute('TEXCOORD_0', null);
  await doc.transform(prune({ keepAttributes: true, keepSolidTextures: true, keepLeaves: true }), dedup(), weld(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: level === 'hero' ? 12 : 10, quantizeTexcoord: 15, quantizeColor: 8 }));
  root.setExtras({ model: `own-${era}`, edition: level, author: 'OverCut', source: 'OverCut • original Blender surface model', units: 'm', forward: '-Z', origin: 'rear-axle-ground', spec: report.spec });
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  for (const map of root.listTextures()) map.setImage(await ktx2(map.getImage(), map.getName(), map.getName().includes('trim') ? 256 : size)).setMimeType('image/ktx2').setURI('');
  const bytes = Buffer.from(await io.writeBinary(doc));
  const decoded = (await io.readBinary(bytes)).getRoot();
  const after = frames(decoded);
  for (const [name, matrix] of before) assert.ok(after.get(name)?.every((v, i) => Math.abs(v - matrix[i]) < 5e-5), `${era} ${level}: ${name} moved in compression`);
  const now = getBounds(decoded.listScenes()[0]);
  ['min', 'max'].forEach((k) => now[k].forEach((v, i) => assert.ok(Math.abs(v - box[k][i]) < 0.0015, `${era} ${level}: bounds`)));
  for (const m of decoded.listMeshes()) for (const p of m.listPrimitives()) if (p.getMaterial().getName() === 'own_paint') assert.ok(p.getAttribute('COLOR_0') && !p.getAttribute('TEXCOORD_0'), `${m.getName()} paint attributes`);
  assert.ok(bytes.length <= 8e6, `RNF-03: ${era} ${level} ${bytes.length} bytes`);
  return { bytes, root: decoded };
}

/** What data/own-car.json keeps of an era: the short rows formulaCars.js expandFormulaCar opens, plus the pieces. */
function row(era, report, files, variants, stats) {
  const span = catalog.eras.find((e) => e.id === era);
  const { steering, cockpit, metrics, profiles, mounts } = report;
  const suppliers = [];
  // An invented team takes the tyre most of the grid ran; a single supplier when there was one.
  for (let year = span.from; year <= span.to; year += 1) {
    const list = editions.filter((e) => e.from <= year && year <= e.to).map((e) => e.supplier);
    const rule = [['pirelli', 2011], ['bridgestone', 1998], ['goodyear', 0]].find(([name, from]) => list.includes(name) && year >= from);
    const supplier = rule?.[0] || list[0];
    if (suppliers.at(-1)?.supplier === supplier) suppliers.at(-1).to = year;
    else suppliers.push({ from: year, to: year, supplier });
  }
  const sizes = Object.fromEntries(['lengthM', 'widthM', 'heightM', 'wheelbaseM', 'trackFrontM', 'trackRearM', 'noseZ', 'tailZ', 'floorM'].map((k) => [k, metrics[k]]));
  return {
    tyrePair: [profiles.wheel_fl, profiles.wheel_rl],
    control: { normal: steering.normal, up: steering.up, rimM: steering.rimM, lcdM: steering.lcdM, eyeBehindM: steering.eyeBehindM, fixed: steering.fixed },
    car: {
      team: 'own', chassis: era, number: null, primary: true, from: span.from, to: span.to, year: report.year,
      files, supplier: report.supplier, suppliers, metrics: sizes, centre: steering.centre, screen: steering.screen,
      cockpit: cockpit.rimM, seating: { headM: cockpit.headM, eyeM: cockpit.eyeM },
      ...(mounts.rear ? { mounts } : {}), halo: span.to >= 2018 ? { node: 'p_halo', from: 2018 } : null, variants, stats,
    },
  };
}

export async function pack(era) {
  const base = work(era);
  const report = read(path.join(base, 'geometry.json'));
  const files = [];
  const stats = {};
  let variants;
  for (const level of LEVELS) {
    const { bytes, root } = await encode(era, report, level);
    const all = count(root);
    const seen = count(root, true);
    files.push([bytes.length, digest(bytes).slice(0, 16), seen.triangles]);
    stats[level[0]] = { fileTriangles: all.triangles, draws: seen.draws };
    variants = variantsOf(root);
    write(path.join(base, 'web', `${era}.${level[0]}.glb`), bytes);
    console.log(era, level[0], seen.triangles, 'tris seen', all.triangles, 'in file', seen.draws, 'draws', bytes.length, 'bytes');
  }
  const thumb = path.join(base, 'thumb.png');
  if (fs.existsSync(thumb)) write(path.join(base, 'web', `${era}.png`), await sharp(thumb).resize(720, 405, { fit: 'contain', background: '#00000000' }).png({ compressionLevel: 9 }).toBuffer());
  // The studio shows each part by its own render: one strip per part with the designs a, b and c (PartShape.js).
  const strips = Object.keys(catalog.parts).map((zone) => [zone, path.join(base, `clay-sheet-${zone}.jpg`)]);
  const pictures = strips.every(([, file]) => fs.existsSync(file));
  if (pictures) for (const [zone, file] of strips) write(path.join(base, 'web', `${era}.${zone}.webp`), await sharp(file).resize({ width: 960 }).webp({ quality: 82 }).toBuffer());
  const out = { era, ...row(era, report, files, variants, stats) };
  out.car.pictures = pictures;
  write(path.join(base, 'row.json'), Buffer.from(JSON.stringify(out)));
  return out;
}

function install(rows) {
  if (OWN2) assert.deepEqual(Object.keys(read(path.join(DATA, 'own-team.json')).parts).sort(), Object.keys(catalog.parts).sort(), 'data/own-team.json has other parts');
  const file = path.join(DATA, 'own-car.json');
  const old = fs.existsSync(file) ? read(file) : {};
  const all = Object.fromEntries(Object.entries(old.cars || {}).map(([era, car]) => [era, { tyrePair: old.profiles[car.tyres], control: old.controls[car.controls], car }]));
  for (const { era, ...r } of rows) {
    all[era] = r;
    for (const name of fs.readdirSync(path.join(work(era), 'web')).filter((n) => n.startsWith(`${era}.`))) write(path.join(OUT, name), fs.readFileSync(path.join(work(era), 'web', name)));
  }
  const profiles = [];
  const controls = [];
  const share = (list, item) => {
    const at = list.findIndex((x) => JSON.stringify(x) === JSON.stringify(item));
    return at < 0 ? list.push(item) - 1 : at;
  };
  const cars = {};
  for (const { id } of catalog.eras) {
    if (all[id]) cars[id] = { ...all[id].car, tyres: share(profiles, all[id].tyrePair), controls: share(controls, all[id].control) };
  }
  const head = {
    $comment: 'GENERADO por tools/assets/own_car_pack.mjs: no editar a mano. RF-CAR-06, RF-3D-01/02/05, RNF-03/04. Coche básico de Mi equipo por época, en el formato corto de formula-assets.json (three/assets/formulaCars.js expandFormulaCar). files: lod0, lod1, lod2 y hero como [bytes, sha256, triángulos visibles]. variants: grupos que se muestran u ocultan por pieza; dentro, <grupo>_paint lleva own_paint y <grupo>_trim el resto. suppliers: neumático por año. Dimensiones visuales, ajenas a la simulación.',
    version: 1,
    hash: createHash('sha256').update(JSON.stringify([profiles, controls, cars])).digest('hex').slice(0, 16),
    materials: { paint: 'own_paint', carbon: 'own_carbon', rim: 'own_rim', trim: 'own_trim' },
  };
  const list = (rows_) => `[\n${rows_.map((r) => `  ${JSON.stringify(r)}`).join(',\n')}\n ]`;
  const lines = Object.entries(head).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  const body = Object.entries(cars).map(([id, r]) => `  "${id}": {\n${Object.entries(r).map(([k, v]) => `   ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n  }`);
  write(file, Buffer.from(`{\n${lines.join('\n')}\n "profiles": ${list(profiles)},\n "controls": ${list(controls)},\n "cars": {\n${body.join(',\n')}\n }\n}\n`));
  console.log('INSTALLED', rows.map((r) => r.era).join(' '), head.hash);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const ids = args.filter((a) => !a.startsWith('--'));
  const eras = ids.includes('all') ? catalog.eras.map((e) => e.id) : ids;
  assert.ok(eras.length, 'Which era?');
  const rows = [];
  for (const era of eras) rows.push(await pack(era));
  if (args.includes('--install')) install(rows);
}

/** Mi equipo: automatic check of the own-team cars (RF-CAR-06, RF-3D-01/05, RNF-02/03, docs/manager/MI-EQUIPO.md).
 *
 *   node own_car_check.mjs [e2022 ...|all] [--built] [--own2]
 *
 * Reads the installed GLBs and data/own-car.json (--built: the packed ones in .cache, before installing). For every era:
 * names, materials and attributes; bytes and triangles; wheels, hubs and pivots; the box of every variant; the shared
 * joints; and that no part floats. Pieces of two zones only meet where this measures every pair (nose and front wing,
 * cover and sidepods) or on the fixed car, so passing here covers the 243 sets.
 */
import fs from 'node:fs';
import path from 'node:path';
import { cache, digest, io, read } from './formula/pack.mjs';
import { DATA, LEVELS, OUT, OWN2, catalog, work } from './own_car_pack.mjs';

const MATERIALS = new Set(['own_paint', 'own_rim', 'own_carbon', 'own_trim', 'slick', 'tyre_rubber_formula']);
const TRIANGLES = OWN2 ? { lod0: 220000, lod1: 80000, lod2: 25000, hero: 220000 } : { lod0: 326000, lod1: 126000, lod2: 58000, hero: 326000 };
// Rows of formula/envelopes.json, metres: nothing of ours may be larger than the rules of its years.
const rules = read(path.resolve(cache, '../../formula/envelopes.json'));
const JOINT = { lod0: 0.003, lod1: 0.006, lod2: 0.016 };
const VOXEL = 0.005;
const PIECE = /^p_([A-Za-z]+)(?:_([abc]))?(?:_(ep_[lr]|flap(?:_[lr])?))?$/;
const RIG = ['front_wing', 'front_wing_ep_l', 'front_wing_ep_r', 'steering_wheel', ...['fl', 'fr', 'rl', 'rr'].flatMap((k) => [`wheel_${k}`, `tyre_${k}`])];
const MOVING = { frontWing: ['', '_ep_l', '_ep_r'], rearWing: [''], nose: [''], cover: [''], sidepods: [''], bargeboards: [''], floor: [''], diffuser: [''] };
// Carbon on most cars of their years: a set without paint is right.
const BARE = ['bargeboards', 'floor', 'diffuser'];
// Pieces that hang from an interchangeable one, whichever it is.
const HANGS = { frontWing: 'nose', bargeboards: 'floor', diffuser: 'floor' };

let failures = 0;
const say = (ok, text) => {
  if (ok) return;
  failures += 1;
  console.log('  FAIL', text);
};

const transform = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

/** Every primitive in car space with the piece it belongs to: { owner: 'nose_a' | '', node, material, points, index }. */
function flatten(root) {
  const out = [];
  const walk = (node, owner, group) => {
    const piece = PIECE.exec(node.getName());
    const mine = piece ? (piece[2] ? `${piece[1]}_${piece[2]}` : '') : owner;
    const under = piece ? node.getName() : group;
    const m = node.getWorldMatrix();
    for (const p of node.getMesh()?.listPrimitives() || []) {
      const at = p.getAttribute('POSITION');
      const points = new Float64Array(at.getCount() * 3);
      const v = [];
      for (let i = 0; i < at.getCount(); i += 1) points.set(transform(m, ...at.getElement(i, v)), i * 3);
      const index = p.getIndices() ? Uint32Array.from(p.getIndices().getArray()) : Uint32Array.from({ length: at.getCount() }, (_, i) => i);
      out.push({ owner: mine, group: under, node: node.getName(), material: p.getMaterial().getName(), primitive: p, points, index });
    }
    node.listChildren().forEach((child) => walk(child, mine, under));
  };
  root.listScenes()[0].listChildren().forEach((n) => walk(n, '', ''));
  return out;
}

function boxOf(list) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const { points } of list) for (let i = 0; i < points.length; i += 1) {
    lo[i % 3] = Math.min(lo[i % 3], points[i]);
    hi[i % 3] = Math.max(hi[i % 3], points[i]);
  }
  return [lo, hi];
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Ericson, closest point of a triangle. */
function distance(p, a, b, c) {
  const ab = sub(b, a);
  const ac = sub(c, a);
  const ap = sub(p, a);
  const d1 = dot(ab, ap);
  const d2 = dot(ac, ap);
  let q;
  const along = (o, v, t) => [o[0] + v[0] * t, o[1] + v[1] * t, o[2] + v[2] * t];
  const bp = sub(p, b);
  const cp = sub(p, c);
  const d3 = dot(ab, bp);
  const d4 = dot(ac, bp);
  const d5 = dot(ab, cp);
  const d6 = dot(ac, cp);
  const vc = d1 * d4 - d3 * d2;
  const vb = d5 * d2 - d1 * d6;
  const va = d3 * d6 - d5 * d4;
  if (d1 <= 0 && d2 <= 0) q = a;
  else if (d3 >= 0 && d4 <= d3) q = b;
  else if (d6 >= 0 && d5 <= d6) q = c;
  else if (vc <= 0 && d1 >= 0 && d3 <= 0) q = along(a, ab, d1 / (d1 - d3));
  else if (vb <= 0 && d2 >= 0 && d6 <= 0) q = along(a, ac, d2 / (d2 - d6));
  else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) q = along(b, sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6));
  else {
    const k = 1 / (va + vb + vc);
    q = [0, 1, 2].map((i) => a[i] + ab[i] * vb * k + ac[i] * vc * k);
  }
  return Math.hypot(...sub(p, q));
}

/** Largest distance from any joint point to the skin of a piece. */
function worst(joint, list) {
  let far = 0;
  let where = null;
  for (const p of joint) {
    let near = Infinity;
    for (const { points, index } of list) {
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => [points[index[i + k] * 3], points[index[i + k] * 3 + 1], points[index[i + k] * 3 + 2]]);
        if ([0, 1, 2].some((k) => Math.min(a[k], b[k], c[k]) - near > p[k] || Math.max(a[k], b[k], c[k]) + near < p[k])) continue;
        near = Math.min(near, distance(p, a, b, c));
      }
    }
    if (near > far) {
      far = near;
      where = p;
    }
  }
  return { far, where };
}

/** Loose shells of the meshes: vertices welded by position. */
function shells(list) {
  const parent = [];
  const find = (i) => {
    let at = i;
    while (parent[at] !== at) at = parent[at] = parent[parent[at]];
    return at;
  };
  const ids = new Map();
  const triangles = [];
  for (const item of list) {
    const id = Array.from({ length: item.points.length / 3 }, (_, i) => {
      const key = `${item.owner}|${[0, 1, 2].map((k) => Math.round(item.points[i * 3 + k] * 5000)).join()}`;
      if (!ids.has(key)) {
        ids.set(key, parent.length);
        parent.push(parent.length);
      }
      return ids.get(key);
    });
    for (let i = 0; i < item.index.length; i += 3) {
      const t = [0, 1, 2].map((k) => id[item.index[i + k]]);
      parent[find(t[0])] = find(t[1]);
      parent[find(t[1])] = find(t[2]);
      triangles.push([t[0], item, i]);
    }
  }
  const out = new Map();
  for (const [v, item, i] of triangles) {
    const k = find(v);
    if (!out.has(k)) out.set(k, { owner: item.owner, group: item.group || item.node, triangles: [] });
    out.get(k).triangles.push([item, i]);
  }
  return [...out.values()];
}

/** Which shells share a voxel or a face of one. Surfaces are sampled finer than the cells, so nothing slips through. */
function contacts(list) {
  const cell = new Map();
  const links = list.map(() => new Set());
  const key = (x, y, z) => (x + 1024) * 4194304 + (y + 1024) * 2048 + z + 1400;
  list.forEach((shell, id) => {
    const seen = new Set();
    for (const [{ points, index }, i] of shell.triangles) {
      const [a, b, c] = [0, 1, 2].map((k) => [points[index[i + k] * 3], points[index[i + k] * 3 + 1], points[index[i + k] * 3 + 2]]);
      const n = Math.max(1, Math.ceil(Math.max(Math.hypot(...sub(b, a)), Math.hypot(...sub(c, a)), Math.hypot(...sub(c, b))) / (VOXEL * 0.8)));
      for (let u = 0; u <= n; u += 1) for (let v = 0; v <= n - u; v += 1) {
        const p = [0, 1, 2].map((k) => Math.floor((a[k] + ((b[k] - a[k]) * u + (c[k] - a[k]) * v) / n) / VOXEL));
        seen.add(key(...p));
      }
    }
    for (const k of seen) {
      if (!cell.has(k)) cell.set(k, []);
      cell.get(k).push(id);
    }
  });
  for (const [k, here] of cell) {
    const near = [k + 1, k + 2048, k + 4194304].flatMap((q) => cell.get(q) || []);
    for (const a of here) for (const b of [...here, ...near]) {
      if (a === b) continue;
      links[a].add(b);
      links[b].add(a);
    }
  }
  return links;
}

function reach(start, links, allowed) {
  const seen = new Set(start);
  const queue = [...start];
  while (queue.length) for (const b of links[queue.pop()]) if (!seen.has(b) && allowed(b)) {
    seen.add(b);
    queue.push(b);
  }
  return seen;
}

async function check(era, built, index) {
  const before = failures;
  const row = index.cars?.[era];
  const report = read(path.join(work(era), 'geometry.json'));
  const span = catalog.eras.find((e) => e.id === era);
  const gate = Object.fromEntries(rules.columns.map((k, i) => [k, rules.rows.find((r) => r[0] <= report.year && report.year <= r[1])[i]]));
  const zones = ['nose', 'tub', 'sidepods', 'cover', 'floor', 'frontWing', 'rearWing', 'mirrors', ...(span.to >= 2018 ? ['halo'] : [])];
  const movable = report.year >= 2009;
  const active = report.year >= 2026;
  const gaps = {};
  for (const [level] of LEVELS) {
    const file = path.join(built ? path.join(work(era), 'web') : OUT, `${era}.${level}.glb`);
    const bytes = fs.readFileSync(file);
    const root = (await io.readBinary(new Uint8Array(bytes))).getRoot();
    const at = `${era} ${level}:`;
    const names = root.listNodes().map((n) => n.getName());
    const node = (name) => root.listNodes().find((n) => n.getName() === name);
    // --- names
    const want = [...RIG, 'body', ...zones.filter((z) => !catalog.parts[z]).map((z) => `p_${z}`)];
    for (const [zone, letters] of Object.entries(catalog.parts)) for (const v of letters) {
      for (const tail of MOVING[zone]) want.push(`p_${zone}_${v}${tail}`);
      if (zone === 'rearWing' && movable) want.push(`p_rearWing_${v}_flap`);
      if (zone === 'frontWing' && active) want.push(`p_frontWing_${v}_flap_l`, `p_frontWing_${v}_flap_r`);
    }
    if (movable) want.push('rear_flap');
    if (active) want.push('front_flap_l', 'front_flap_r');
    if (level !== 'lod2') want.push('carrier_fl', 'carrier_fr', 'carrier_rl', 'carrier_rr');
    for (const name of want) say(names.filter((n) => n === name).length === 1, `${at} node ${name} ${names.includes(name) ? 'repeated' : 'missing'}`);
    say(names.length === new Set(names).size, `${at} repeated names`);
    const parents = { front_wing_ep_l: 'front_wing', front_wing_ep_r: 'front_wing' };
    for (const v of 'abc') Object.assign(parents, { [`p_frontWing_${v}`]: 'front_wing', [`p_frontWing_${v}_ep_l`]: 'front_wing_ep_l', [`p_frontWing_${v}_ep_r`]: 'front_wing_ep_r', ...(movable ? { [`p_rearWing_${v}_flap`]: 'rear_flap' } : {}), ...(active ? { [`p_frontWing_${v}_flap_l`]: 'front_flap_l', [`p_frontWing_${v}_flap_r`]: 'front_flap_r' } : {}) });
    for (const k of ['fl', 'fr', 'rl', 'rr']) parents[`tyre_${k}`] = `wheel_${k}`;
    for (const [child, parent] of Object.entries(parents)) say(node(child)?.getParentNode()?.getName() === parent, `${at} ${child} is not under ${parent}`);
    // --- materials
    const flat = flatten(root);
    for (const { node: name, group, material, primitive } of flat) {
      say(MATERIALS.has(material), `${at} material ${material}`);
      say(primitive.getAttribute('COLOR_0'), `${at} ${name} has no occlusion`);
      say((material === 'own_paint') === name.endsWith('_paint'), `${at} ${material} on ${name}`);
      if (['slick', 'tyre_rubber_formula', 'own_carbon', 'own_trim'].includes(material)) say(primitive.getAttribute('TEXCOORD_0'), `${at} ${name} ${material} has no UV`);
      if (material === 'own_paint') say(!primitive.getAttribute('TEXCOORD_0') && group, `${at} ${name} paint attributes`);
    }
    const white = root.listMaterials().find((m) => m.getName() === 'own_paint');
    say(white.getBaseColorFactor().every((v) => v > 0.999) && !white.getBaseColorTexture(), `${at} own_paint is not neutral`);
    for (const z of zones.filter((q) => !(OWN2 && (BARE.includes(q))))) say(flat.some((q) => q.material === 'own_paint' && q.group.startsWith(`p_${z}`)), `${at} nothing to paint on ${z}`);
    // --- budgets: the heaviest set, not only the first
    const tris = {};
    for (const q of flat) tris[q.owner] = (tris[q.owner] || 0) + q.index.length / 3;
    const most = tris[''] + Object.keys(catalog.parts).reduce((t, z) => t + Math.max(...'abc'.split('').map((v) => tris[`${z}_${v}`])), 0);
    say(bytes.length <= 8e6, `${at} RNF-03 ${bytes.length} bytes`);
    say(most <= TRIANGLES[level], `${at} ${most} triangles`);
    if (!built) {
      const [size, sha, count] = row.files[LEVELS.findIndex((l) => l[0] === level)];
      say(size === bytes.length && sha === digest(bytes).slice(0, 16) && count > 0, `${at} index does not match the file`);
      for (const list of Object.values(row.variants)) for (const nodes of Object.values(list)) for (const name of nodes) say(names.includes(name), `${at} index names ${name}`);
    }
    // --- wheels
    for (const [name, hub] of Object.entries(report.metrics.wheelHubs)) {
      const wheel = node(name).getWorldTranslation();
      say(Math.hypot(...sub(wheel, hub)) < 1e-4, `${at} ${name} hub at ${wheel}`);
      const radius = report.metrics.wheelRadiusM[name];
      const tyre = flat.filter((q) => q.material === 'slick' && Math.sign(q.points[0]) === Math.sign(hub[0]) && Math.abs(q.points[2] - hub[2]) < 1);
      const [lo, hi] = boxOf(tyre);
      say(Math.abs((hi[2] - lo[2]) / 2 - radius) < 0.004 && Math.abs(lo[1]) < 0.004, `${at} ${name} tread ${(hi[2] - lo[2]) / 2} m on ${lo[1]}`);
    }
    // --- boxes
    const whole = boxOf(flat);
    const { metrics } = report;
    say(whole[0][1] > -0.002, `${at} below the ground ${whole[0][1]}`);
    const limit = { frontWing: gate.wingF, rearWing: gate.wingR, nose: 700, cover: 900, sidepods: gate.width, bargeboards: gate.width, floor: gate.width, diffuser: report.year < 1998 ? 1220 : 1080 };
    for (const [zone, letters] of Object.entries(catalog.parts)) {
      const boxes = letters.map((v) => boxOf(flat.filter((q) => q.owner === `${zone}_${v}`)));
      boxes.forEach(([lo, hi], i) => {
        const who = `${at} ${zone}_${letters[i]}`;
        say(Math.abs(lo[0] + hi[0]) < 0.006, `${who} is not symmetric ${lo[0]} ${hi[0]}`);
        say(hi[0] - lo[0] <= limit[zone] / 1000 + 0.003, `${who} is ${hi[0] - lo[0]} m wide`);
        say(lo[2] >= metrics.noseZ - 0.002 && hi[2] <= metrics.tailZ + 0.002, `${who} leaves the length of the car`);
        say(lo[1] > 0.02 && hi[1] < metrics.heightM + 0.002, `${who} height ${lo[1]}..${hi[1]}`);
      });
      // Rear overhang and front overhang of the rules.
      if (zone === 'frontWing' && gate.front) boxes.forEach(([lo], i) => say(-lo[2] - metrics.wheelbaseM <= gate.front / 1000 + 0.002, `${at} frontWing_${letters[i]} overhang ${-lo[2] - metrics.wheelbaseM}`));
      if (zone === 'rearWing') boxes.forEach(([lo, hi], i) => {
        const base = gate.datum === 'ref' ? report.metrics.floorRefM ?? 0.05 : 0;
        say(hi[2] <= gate.rear / 1000 + 0.002, `${at} rearWing_${letters[i]} overhang ${hi[2]}`);
        say(hi[1] <= gate.topR / 1000 + base + 0.012, `${at} rearWing_${letters[i]} top ${hi[1]}`);
      });
      if (level === 'lod0') {
        const same = (a, b) => a.flat().every((v, i) => Math.abs(v - b.flat()[i]) < 0.004);
        const weights = letters.map((v) => tris[`${zone}_${v}`]);
        say(!same(boxes[0], boxes[1]) || weights[0] !== weights[1], `${at} ${zone} a and b are the same`);
        say(!same(boxes[1], boxes[2]) || weights[1] !== weights[2], `${at} ${zone} b and c are the same`);
      }
    }
    if (level === 'hero') continue;
    // --- joints
    const glb = ([x, y, z]) => [x, z, -y];
    for (const v of 'abc') {
      for (const [zone, joint] of [['nose', 'bulkhead'], ['cover', 'seam'], ['sidepods', 'seam']]) {
        const skin = flat.filter((q) => q.owner === `${zone}_${v}` && q.material === 'own_paint');
        const { far, where } = worst(report.joints[joint].map(glb), skin);
        gaps[level] = Math.max(gaps[level] || 0, far);
        say(far <= JOINT[level], `${at} ${zone}_${v} is ${(far * 1000).toFixed(1)} mm off the ${joint} at ${where?.map((q) => q.toFixed(3))}`);
      }
    }
    // --- nothing floats
    if (level === 'lod2') continue;
    const list = shells(flat);
    const links = contacts(list);
    const size = (s) => {
      const [lo, hi] = boxOf([{ points: Float64Array.from(s.triangles.flatMap(([{ points, index: ix }, i]) => [0, 1, 2].flatMap((k) => [points[ix[i + k] * 3], points[ix[i + k] * 3 + 1], points[ix[i + k] * 3 + 2]]))) }]);
      return `${lo.map((v) => v.toFixed(3))} .. ${hi.map((v) => v.toFixed(3))}`;
    };
    const tub = list.findIndex((s) => s.group === 'p_tub');
    // Form modules may carry the front suspension on the nose: what is fixed must hold with every one of the three.
    const hosts = OWN2 ? catalog.parts.nose.map((n) => `nose_${n}`) : [''];
    const bases = hosts.map((n) => reach([tub], links, (b) => !list[b].owner || list[b].owner === n));
    const fixed = new Set([...bases[0]].filter((b) => !list[b].owner && bases.every((q) => q.has(b))));
    // One line per loose cluster, not per bolt.
    const told = new Set();
    const loose = (i, held, owner, note) => {
      if (held.has(i) || told.has(`${note}${i}`)) return;
      const cluster = [...reach([i], links, (b) => list[b].owner === owner && !held.has(b))];
      cluster.forEach((b) => told.add(`${note}${b}`));
      say(false, `${at} loose cluster of ${cluster.length} in ${[...new Set(cluster.map((b) => list[b].group))].join(' ')}${note}: ${size({ triangles: cluster.flatMap((b) => list[b].triangles) })}`);
    };
    list.forEach((s, i) => !s.owner && loose(i, fixed, '', ''));
    for (const [zone, letters] of Object.entries(catalog.parts)) for (const v of letters) {
      // The front wing hangs from the nose, whichever it is; in the form modules other pieces do the same.
      const host = catalog.parts[HANGS[zone]] ? HANGS[zone] : null;
      if (zone === 'diffuser') for (const n of catalog.parts.floor) {
        say(list.some((q, i) => q.owner === `diffuser_${v}` && [...links[i]].some((b) => list[b].owner === `floor_${n}`)), `${at} diffuser ${v} does not meet floor ${n}`);
      }
      for (const n of host ? catalog.parts[host] : [null]) {
        for (const [at_, base] of (OWN2 && host !== 'nose' && zone !== 'nose' ? bases : [fixed]).entries()) {
          const start = n ? reach([...base], links, (b) => list[b].owner === `${host}_${n}`) : base;
          const held = reach([...start], links, (b) => list[b].owner === `${zone}_${v}`);
          list.forEach((s, i) => s.owner === `${zone}_${v}` && loose(i, held, s.owner, `${n ? ` with ${host} ${n}` : ' '}${OWN2 && host !== 'nose' && zone !== 'nose' ? ` on ${hosts[at_]}` : ''}`));
        }
      }
    }
  }
  console.log(failures === before ? 'OK  ' : 'BAD ', era, `joints ${Object.entries(gaps).map(([k, v]) => `${k} ${(v * 1000).toFixed(1)} mm`).join(', ')}`);
}

const args = process.argv.slice(2);
const ids = args.filter((a) => !a.startsWith('--'));
const built = args.includes('--built');
const index = read(path.join(DATA, 'own-car.json'));
for (const era of !ids.length || ids.includes('all') ? catalog.eras.map((e) => e.id) : ids) {
  if (!built && !index.cars?.[era]) say(false, `${era} is not in own-car.json`);
  else await check(era, built, index);
}
console.log(failures ? `${failures} failures` : 'ALL OK');
process.exitCode = failures ? 1 : 0;

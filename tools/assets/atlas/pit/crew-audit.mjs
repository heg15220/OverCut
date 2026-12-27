/** RF-SIM-12, RF-3D-02/03, RNF-05/07, SRS §7.2.
 * Room for the pit crews: every box of every grid size against the triangles
 * of the exported model.
 *
 *   node pit/crew-audit.mjs [--stage | --layouts] [--strict] [--tag=name] [ID ...]
 *
 * A box is checked with the posts of each era's crew (three/pitCrew.js, the
 * refuelling crew included, waiting and working spots), laid out round the
 * cars of that era. A post needs `figureRadiusM` (data/balance/pit-crew.json)
 * free of scenery between knee and head, and the ground beside it level with
 * the car's. The reach used by the generators is assets.config.json atlasService.
 */
import { ids as asked, flags, geometry, get, json, manager, out, staging, webPath } from "./project-audit.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
const THREE = await import(new URL("../../../../overcut/frontend/node_modules/three/build/three.module.js", import.meta.url));
const { atlasRace } = await get("engine/atlasRace");
const { circuitFor } = await get("engine/venue");
const { rulesFor } = await get("engine/rules");
const { laneGeometry } = await get("engine/sim/pitLane");
const { pitBoxPoseOf, workingLaneOf } = await get("three/pitLanePose");
const { crewLayoutFor, genericStopPlan, PIT_CREW } = await get("three/pitCrew");
const { min, max, abs, hypot, floor } = Math;

const layouts = flags.includes("--layouts");
const service = json(new URL("../../assets.config.json", import.meta.url)).atlasService;
const radius = PIT_CREW.clearance.figureRadiusM;
const [low, high] = service.bandM; // above the ground of the box
const cars = json(new URL("data/manager-assets.json", manager)).cars.filter((c) => c.metrics?.wheelbaseM > 1);

/** Grid sizes that can stand in the row: the seasons' and the custom calendar's (the same packs), first to last. */
const seasons = Array.from({ length: 51 }, (_, k) => 1976 + k);
const sizes = seasons.map((y) => json(new URL(`data/seasons/${y}.json`, manager)).teams.length);
const few = min(service.minTeams, ...sizes);
const most = max(...sizes);

/** Every spot a crew member stands on, garage side positive: { x, z, who }. */
const spots = (() => {
  const seen = new Map();
  for (const year of seasons) {
    const near = cars.filter((c) => c.season === year);
    const wheelbases = near.length ? near.map((c) => c.metrics.wheelbaseM) : [2.6, 3.2];
    const track = max(PIT_CREW.defaultGeometry.trackHalf, ...near.map((c) => max(c.metrics.trackFrontM || 0, c.metrics.trackRearM || 0) / 2));
    for (const base of new Set([min(...wheelbases), max(...wheelbases)])) {
      const plan = genericStopPlan({ year, rules: rulesFor(year), stopTotal: 8 });
      const layout = crewLayoutFor(plan, { year, garageSide: 1, geometry: { frontX: base / 2, rearX: -base / 2, trackHalf: track } });
      for (const m of layout.members)
        for (const [dx, dz] of [[0, 0], ...m.frames.map((f) => f.offset)]) {
          const x = m.x + dx, z = m.z + dz;
          const key = floor(x * 12) + "/" + floor(z * 12);
          if (!seen.has(key)) seen.set(key, { x, z, who: m.id, year });
        }
    }
  }
  return [...seen.values()];
})();
const reach = {
  garageM: max(...spots.map((s) => s.z)) + radius,
  aheadM: max(...spots.map((s) => s.x)) + radius,
  behindM: -min(...spots.map((s) => s.x)) + radius,
};
if (reach.garageM > service.garageM || reach.aheadM > service.aheadM || reach.behindM > service.behindM)
  throw Error("assets.config.json atlasService is smaller than the crew " + JSON.stringify(reach));

const GROUND = /terrain|verge|shoulder|apron|pit-lane|pit-paint|access|lane-markers|kerb|road|asphalt|runoff|surface|ground|paint|gravel|grass|water/;

function triangles(doc, region) {
  const list = [], names = [];
  const v = new THREE.Vector3();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const world = new THREE.Matrix4().fromArray(node.getWorldMatrix());
    const inst = node.getExtension("EXT_mesh_gpu_instancing");
    const places = [];
    if (inst) {
      const [t, r, s] = ["TRANSLATION", "ROTATION", "SCALE"].map((k) => inst.getAttribute(k));
      for (let i = 0; i < (t || r || s).getCount(); i++)
        places.push(new THREE.Matrix4().compose(
          new THREE.Vector3(...(t ? t.getElement(i, []) : [0, 0, 0])),
          new THREE.Quaternion(...(r ? r.getElement(i, []) : [0, 0, 0, 1])),
          new THREE.Vector3(...(s ? s.getElement(i, []) : [1, 1, 1]))).premultiply(world));
    } else places.push(world);
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue;
      const pos = prim.getAttribute("POSITION");
      const box = new THREE.Box3(new THREE.Vector3(...pos.getMinNormalized([])), new THREE.Vector3(...pos.getMaxNormalized([])));
      const index = prim.getIndices()?.getArray();
      const name = names.push(node.getName() || mesh.getName() || prim.getMaterial()?.getName() || "?") - 1;
      let raw = null;
      for (const m of places) {
        if (!box.clone().applyMatrix4(m).intersectsBox(region)) continue;
        if (!raw) {
          raw = new Float32Array(pos.getCount() * 3);
          for (let i = 0, e = []; i < pos.getCount(); i++) raw.set(pos.getElement(i, e), i * 3);
        }
        const q = new Float32Array(raw.length);
        for (let i = 0; i < raw.length; i += 3) v.set(raw[i], raw[i + 1], raw[i + 2]).applyMatrix4(m).toArray(q, i);
        const n = index ? index.length : pos.getCount();
        for (let k = 0; k < n; k += 3) {
          const [a, b, c] = [0, 1, 2].map((d) => (index ? index[k + d] : k + d) * 3);
          if (max(q[a], q[b], q[c]) < region.min.x || min(q[a], q[b], q[c]) > region.max.x ||
              max(q[a + 2], q[b + 2], q[c + 2]) < region.min.z || min(q[a + 2], q[b + 2], q[c + 2]) > region.max.z) continue;
          list.push([q[a], q[a + 1], q[a + 2], q[b], q[b + 1], q[b + 2], q[c], q[c + 1], q[c + 2], name]);
        }
      }
    }
  }
  return { list, names };
}

/** Height of the plane of a flat [u, y, w] triangle over (u, w), or null outside it. */
function over(t, u, w) {
  const [a, b, c] = t;
  const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
  if (abs(d) < 1e-9) return null;
  const p = ((u - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (w - a[2])) / d;
  const q = ((b[0] - a[0]) * (w - a[2]) - (u - a[0]) * (b[2] - a[2])) / d;
  return p < -1e-6 || q < -1e-6 || p + q > 1 + 1e-6 ? null : a[1] + p * (b[1] - a[1]) + q * (c[1] - a[1]);
}

/** The part of a triangle between two heights, seen from above. */
function slice(t, y0, y1) {
  let p = t;
  for (const [y, s] of [[y0, 1], [y1, -1]]) {
    const next = [];
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], da = s * (a[1] - y), db = s * (b[1] - y);
      if (da >= 0) next.push(a);
      if (da * db < 0) { const k = da / (da - db); next.push(a.map((x, j) => x + (b[j] - x) * k)); }
    });
    p = next;
    if (!p.length) return p;
  }
  return p;
}
function gap(p, u, w) {
  let inside = 0, best = Infinity;
  for (let i = 0; i < p.length; i++) {
    const [ax, , az] = p[i], [bx, , bz] = p[(i + 1) % p.length];
    const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
    const k = l ? max(0, min(1, ((u - ax) * dx + (w - az) * dz) / l)) : 0;
    best = min(best, hypot(ax + dx * k - u, az + dz * k - w));
    if (az > w !== bz > w && u < ax + ((w - az) / (bz - az)) * (bx - ax)) inside ^= 1;
  }
  return inside ? 0 : best;
}

async function audit(id) {
  let site, file;
  if (layouts) {
    const dir = new URL(`../../.cache/atlas-layouts/${id}/`, import.meta.url);
    const row = json(new URL("entry.json", dir));
    site = { ...row.site, ...json(new URL("layout.json", dir)) };
    file = new URL(basename(row.model.path), dir);
  } else {
    const { loadSite } = await get("components/atlas/atlasData");
    site = await loadSite(id);
    file = webPath(geometry([id]).models[id]);
  }
  const circuit = circuitFor({ ...atlasRace(site), name: site.name }, 2024);
  if (!circuit.pit?.atlas) return { id, name: site.name, skip: true };
  const geo = laneGeometry(circuit);
  const side = workingLaneOf(circuit).side;
  const shares = new Map();
  for (let n = few; n <= most; n++) for (let k = 0; k < n; k++) {
    const x = k / (n - 1);
    if (!shares.has(x)) shares.set(x, []);
    shares.get(x).push(n);
  }
  const boxes = [...shares].sort((a, b) => a[0] - b[0]).map(([share, teams]) => ({ share, teams, at: pitBoxPoseOf(circuit, { boxSlot: share }) }));
  const region = new THREE.Box3();
  for (const { at } of boxes) for (const s of [-9, 9]) region.expandByPoint(new THREE.Vector3(at.x + s, s * 1e4, at.y + s));
  const { list, names } = triangles(await io.read(file instanceof URL ? (await import("node:url")).fileURLToPath(file) : file), region);
  // Buckets of 6 m.
  const cells = new Map(), key = (i, j) => i * 1e5 + j;
  list.forEach((t, n) => {
    for (let i = floor(min(t[0], t[3], t[6]) / 6); i <= floor(max(t[0], t[3], t[6]) / 6); i++)
      for (let j = floor(min(t[2], t[5], t[8]) / 6); j <= floor(max(t[2], t[5], t[8]) / 6); j++) {
        if (!cells.has(key(i, j))) cells.set(key(i, j), []);
        cells.get(key(i, j)).push(n);
      }
  });
  const rows = [];
  for (const { share, teams, at } of boxes) {
    const c = Math.cos(at.heading), s = Math.sin(at.heading);
    const near = new Set();
    for (let i = floor((at.x - 6.5) / 6); i <= floor((at.x + 6.5) / 6); i++)
      for (let j = floor((at.y - 6.5) / 6); j <= floor((at.y + 6.5) / 6); j++) for (const n of cells.get(key(i, j)) || []) near.add(n);
    const local = [...near].map((n) => {
      const t = list[n];
      const p = [0, 3, 6].map((k) => {
        const dx = t[k] - at.x, dz = t[k + 2] - at.y;
        return [dx * c + dz * s, t[k + 1], (dz * c - dx * s) * side];
      });
      return { p, name: names[t[9]] };
    }).filter(({ p }) => min(p[0][0], p[1][0], p[2][0]) < 6.5 && max(p[0][0], p[1][0], p[2][0]) > -6.5 &&
      min(p[0][2], p[1][2], p[2][2]) < 5 && max(p[0][2], p[1][2], p[2][2]) > -5);
    const floors = (u, w, test) => local.filter((t) => test.test(t.name)).map((t) => over(t.p, u, w)).filter((y) => y !== null);
    // The car stands on the pit road.
    const deck = floors(0, 0, /pit-lane/);
    const road = deck.length ? deck : floors(0, 0, GROUND);
    if (!road.length) { rows.push({ share, teams, noGround: true }); continue; }
    const ground = max(...road);
    const solid = local.filter((t) => !GROUND.test(t.name)).map((t) => ({ name: t.name, p: slice(t.p, ground + low, ground + high) })).filter((t) => t.p.length);
    const bad = [];
    let clear = Infinity, rise = 0, front = Infinity;
    for (const t of solid) for (const q of t.p) if (abs(q[0]) < 2.7 && q[2] > 1) front = min(front, q[2]);
    for (const spot of spots) {
      let d = Infinity, what = null;
      for (const t of solid) { const g = gap(t.p, spot.x, spot.z); if (g < d) { d = g; what = t.name; } }
      clear = min(clear, d);
      if (d < radius) bad.push([spot.who, +spot.x.toFixed(2), +spot.z.toFixed(2), +d.toFixed(2), what]);
      const under = floors(spot.x, spot.z, GROUND).filter((y) => y < ground + 2.5);
      if (under.length) rise = max(rise, max(...under) - ground);
    }
    rows.push({ share: +share.toFixed(5), s: +at.metres.toFixed(1), teams, x: +at.x.toFixed(2), z: +at.y.toFixed(2), ground: +ground.toFixed(3), heading: +at.heading.toFixed(4),
      clear: Number.isFinite(clear) ? +clear.toFixed(2) : null, front: Number.isFinite(front) ? +front.toFixed(2) : null, rise: +rise.toFixed(2),
      ...(bad.length && { bad }), ...(rise > service.riseM && { step: true }) });
  }
  const hit = rows.filter((r) => r.bad), step = rows.filter((r) => r.step);
  const lost = rows.filter((r) => r.noGround).length;
  return { id, name: site.name, kind: circuit.pit.kind, side, lane: [+geo.slotFrom.toFixed(1), +geo.slotTo.toFixed(1), +geo.total.toFixed(1)], boxes: rows.length, hit: hit.length, step: step.length, lost,
    parts: [...new Set(hit.flatMap((r) => r.bad.map((b) => b[4])))],
    minClear: min(...rows.map((r) => r.clear ?? 99)), maxRise: max(...rows.map((r) => r.rise ?? 0)), rows };
}

const catalog = json(new URL("data/atlasCatalog.json", manager));
const known = catalog.filter((r) => r.available && r.kind !== "hill").map((r) => r.id);
const results = [];
for (const id of asked.length ? asked : known) {
  const r = await audit(id);
  results.push(r);
  console.log(id, r.name, r.skip ? "no pit lane" : `${r.kind} boxes ${r.boxes} blocked ${r.hit} uneven ${r.step} missing ${r.lost} clearance ${r.minClear} rise ${r.maxRise} ${r.parts.join(" ")}`);
}
const failed = results.filter((r) => r.hit || r.step || r.lost);
writeFileSync(join(out, "crew.json"), JSON.stringify({ radius, reach, grids: [few, most], spots: spots.length, failed: failed.map((r) => r.id), results }));
console.log("models", results.length, "with obstacles", results.filter((r) => r.hit).length, "uneven", results.filter((r) => r.step).length, "reach", JSON.stringify(reach), "teams", few, most, join(out, "crew.json"));
if (flags.includes("--strict") && failed.length) process.exitCode = 1;

/** RF-SIM-10, RF-3D-02/03/04, RNF-05/07, SRS §7.2. Verify and decode
 * the Web GLBs, collect nearby triangles and exercise runtime grid paint.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { NodeIO } from "@gltf-transform/core";
import {
  EXTMeshGPUInstancing,
  EXTMeshoptCompression,
  KHRTextureBasisu,
  KHRMeshQuantization,
  KHRMaterialsSpecular,
} from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import assert from "node:assert/strict";
import {
  dir,
  stage,
  frontend,
  get,
  grid,
  paint,
  read,
  save,
  config,
  sha,
  json,
  cars,
  tracks,
  year,
} from "./project.mjs";
const { Group, Mesh, MeshStandardMaterial, BufferAttribute, BufferGeometry } = await import(
  new URL("node_modules/three/build/three.module.js", frontend)
);
const { extendGridPaint } = await get("three/atlas/road");
const { roadCoordinates } = await get("three/atlas/roadFilm");
const { circuitFor } = await get("engine/venue");
const { atlasRace } = await get("engine/customSeason");
const { loadSite } = await get("components/atlas/atlasData");
const io = new NodeIO()
  .registerExtensions([
    EXTMeshGPUInstancing,
    EXTMeshoptCompression,
    KHRTextureBasisu,
    KHRMeshQuantization,
    KHRMaterialsSpecular,
  ])
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder });
await MeshoptDecoder.ready;
assert.deepEqual(read("config"), config);

async function exportCar(car) {
  const lod = car.lods[0],
    name = car.teamRef;
  const bytes = readFileSync(new URL("public/manager-assets/" + lod.file, frontend));
  assert.equal(bytes.length, lod.bytes);
  assert.ok(sha(bytes).startsWith(lod.sha256), "stale LOD0 " + name);
  const root = (await io.readBinary(bytes)).getRoot();
  const vertices = [],
    contact = [];
  for (const node of root.listNodes()) {
    if (!node.getMesh()) continue;
    const matrix = node.getWorldMatrix();
    const tyre = node.getName().startsWith("tyre_");
    for (const prim of node.getMesh().listPrimitives()) {
      const attr = prim.getAttribute("POSITION"),
        el = [];
      for (let i = 0; i < attr.getCount(); i++) {
        const [u, v, w] = attr.getElement(i, el);
        const t = (k) => matrix[k] * u + matrix[k + 4] * v + matrix[k + 8] * w + matrix[k + 12];
        // Coordinates relative to the midpoint of the two axles, in metres.
        const forward = -t(2) - car.metrics.wheelbaseM * 0.5,
          right = t(0),
          up = t(1);
        vertices.push(forward, right, up);
        if (tyre && up < 0.05) contact.push(forward, right, up);
      }
    }
  }
  assert.ok(contact.length > 75, "missing tyre mesh " + name);
  writeFileSync(join(dir, "car-" + name + ".f32"), new Float32Array(vertices));
  writeFileSync(join(dir, "contact-" + name + ".f32"), new Float32Array(contact));
}

function vicinity(game) {
  // Retain every triangle whose AABB intersects any 8 m cell containing
  // the car or an adjacent cell. Cover the visual weave and interpolation too.
  const cells = new Set(),
    cell = 8;
  function add(x, z) {
    const i = Math.floor(x / cell),
      j = Math.floor(z / cell);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) cells.add(a * 100000 + b);
  }
  for (const trial of game.games) {
    for (const { center, prev } of trial.slots) {
      add(center.x, center.y);
      add(prev.x, prev.y);
    }
    for (const { row } of trial.samples) for (const p of row) add(p.x, p.y);
    const v = readFileSync(join(dir, "view-" + game.id + "-" + trial.n + ".f32"));
    const frames = new Float32Array(v.buffer, v.byteOffset, v.byteLength / 4);
    for (let i = 0; i < frames.length; i += 8) add(frames[i], frames[i + 1]);
  }
  return (a, b, c, p) => {
    const x0 = Math.floor(Math.min(p[a], p[b], p[c]) / cell),
      x1 = Math.floor(Math.max(p[a], p[b], p[c]) / cell);
    const z0 = Math.floor(Math.min(p[a + 2], p[b + 2], p[c + 2]) / cell),
      z1 = Math.floor(Math.max(p[a + 2], p[b + 2], p[c + 2]) / cell);
    for (let i = x0; i <= x1; i++)
      for (let j = z0; j <= z1; j++) if (cells.has(i * 100000 + j)) return true;
    return false;
  };
}

function checkMark(car, point) {
  const [x, , z] = point,
    dx = x - car.x,
    dz = z - car.y;
  const t = Math.cos(car.heading),
    w = Math.sin(car.heading);
  const along = dx * t + dz * w - grid.carToFrontLineM,
    across = dz * t - dx * w;
  return {
    along,
    across,
    inBox: Math.abs(along) <= grid.slotTolerance.alongM && Math.abs(across) <= grid.slotTolerance.acrossM,
  };
}

function markings(site, game, position) {
  const circuit = circuitFor(atlasRace(site), year);
  const frames = json(join(stage, "scene", String(site.id), "frames.json")).ribbons;
  const length = frames.at(-1)[9];
  const count =
    site.surface === "dirt" ? 0 : Math.min(paint.marks, Math.floor(length / paint.metresPerMark));
  const marks = [],
    extras = [];
  // Web export preserves the vertex rows of the published paint. A grid
  // box is a front rectangle followed by two side rectangles, 12 vertices.
  for (let i = 0; i < count; i++) {
    const at = position.length - (count - i) * 36;
    const front = Array.from(position.slice(at + 6, at + 9)).map((v, k) => (v + position[at + 9 + k]) / 2);
    assert.ok(
      Math.abs(
        Math.hypot(position[at + 6] - position[at + 9], position[at + 8] - position[at + 11]) - 2.68,
      ) < 0.05,
      "front mark topology " + site.id,
    );
    const { center, prev } = game.games.at(-1).slots[i];
    marks.push({ current: checkMark(center, front), before: checkMark(prev, front) });
  }
  for (const trial of game.games) {
    const group = new Group(),
      material = new MeshStandardMaterial({ vertexColors: true });
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(position, 3));
    const mesh = new Mesh(geo, material);
    mesh.name = "atlas-paint";
    group.add(mesh);
    const wanted = site.surface === "dirt" ? 0 : trial.n - count;
    // Actual runtime preparation path. Its repeated call must be a no-op
    // for the number of grid slots. No WebGL context is required.
    roadCoordinates(site, circuit, group, trial.n);
    assert.equal(extendGridPaint(site, group, trial.n), 0, "duplicate extra marks " + site.id);
    const extra = group.getObjectByName("atlas-extra-grid");
    assert.equal(extra?.geometry.attributes.position.count ?? 0, wanted * 12);
    if (extra) {
      assert.equal(extra.material, material);
      assert.equal(extra.userData.firstSlot, count);
      const a = extra.geometry.attributes;
      assert.equal(a.aOcLap?.count, wanted * 12, "missing per-vertex race attributes");
      for (let i = 0; i < wanted; i++) {
        const points = Array.from(a.position.array.slice(i * 36, (i + 1) * 36));
        assert.ok(points.every(Number.isFinite));
        const front = points.slice(6, 9).map((v, k) => (v + points[9 + k]) / 2);
        const slot = count + i;
        extras.push({ n: trial.n, slot: slot + 1, points, ...checkMark(trial.slots[slot].center, front) });
      }
      extra.geometry.dispose();
    }
    material.dispose();
    geo.dispose();
  }
  return { marks, extras };
}

async function exportCourse({ id }) {
  const desc = json(join(stage, "scene", String(id), "web.json"));
  const data = readFileSync(join(stage, "web", basename(desc.path)));
  assert.equal(sha(data), desc.sha256, "stale Web GLB " + id);
  const root = (await io.readBinary(data)).getRoot();
  assert.equal(root.getDefaultScene().getExtras().atlasId, id);
  const game = read("race-" + id);
  const near = vicinity(game);
  const out = [],
    ranges = {};
  let marks;
  const site = await loadSite(id);
  for (const nd of root.listNodes()) {
    const name = nd.getName().replace(/^atlas-/, "");
    if (
      !nd.getMesh() ||
      !["asphalt", "dirt", "steel", "concrete", "wire", "rail", "hedge", "paint"].includes(name)
    )
      continue;
    assert.ok(!nd.getExtension("EXT_mesh_gpu_instancing"));
    assert.ok(
      nd.getWorldMatrix().every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-5),
      "transformed mesh " + id + " " + name,
    );
    assert.ok(!ranges[name], "duplicate collision mesh " + name);
    const start = out.length / 9;
    for (const prim of nd.getMesh().listPrimitives()) {
      const p = prim.getAttribute("POSITION").getArray(),
        idx = prim.getIndices().getArray();
      if (name === "paint") {
        assert.equal(marks, undefined);
        marks = markings(site, game, p);
        continue;
      }
      for (let k = 0; k < idx.length; k += 3) {
        const a = 3 * idx[k],
          b = 3 * idx[k + 1],
          c = 3 * idx[k + 2];
        if (!near(a, b, c, p)) continue;
        for (const j of [a, b, c]) out.push(p[j], p[j + 2], p[j + 1]);
      }
    }
    if (start < out.length / 9) ranges[name] = [start, out.length / 9];
  }
  assert.ok(marks, "no paint material " + id);
  assert.ok(ranges.asphalt || ranges.dirt, "no road " + id);
  writeFileSync(join(dir, "road-" + id + ".f32"), new Float32Array(out));
  save("road-" + id, { id, sha: desc.sha256, ranges, ...marks });
}
for (const car of cars) await exportCar(car);
for (const track of tracks) {
  await exportCourse(track);
  if (track.id % 25 === 0) console.log("Geometry", track.id);
}

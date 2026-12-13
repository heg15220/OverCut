/** RF-3D-02/03/04, RNF-05/07, SRS §7.2. Run against Blender staging.
 * ATLAS_OVAL_PREFLIGHT=1 checks planimetry before a retrospective rebuild.
 * The default also requires the rebuilt sections, wall heights and clearances.
 */
import "../../engine_loader.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const manager = new URL("../../../../overcut/frontend/src/modules/overcutManager/", import.meta.url);
const { framesFor, oval } = await import(new URL("three/atlas/roadTerrain.js", manager));
const { ribbonFrames } = await import(new URL("three/atlas/road.js", manager));
const json = (url) => JSON.parse(readFileSync(url));
const verges = json(new URL("data/balance/atlas-verges.json", manager));
const stage = new URL("../../.cache/atlas-stage/", import.meta.url);
const data = (path) => json(new URL(path, stage));
const catalog = data("data/atlasCatalog.json").filter((r) => r.available && oval(r));
const preflight = process.env.ATLAS_OVAL_PREFLIGHT === "1";

function close(actual, expected, tolerance, message) {
  assert.ok(Math.abs(actual - expected) <= tolerance, message + " (" + actual + " vs " + expected + ")");
}

// Project onto segments, including the final closing edge. The distance is
// independent of the normal interpolation used to predict the deck height.
function project(frames, x, z, half) {
  let nearest = Infinity,
    start,
    t;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1],
      b = frames[i];
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    const u = x - a.x - k * dx,
      v = z - a.z - k * dz;
    if (u * u + v * v >= nearest) continue;
    nearest = u * u + v * v;
    start = i - 1;
    t = k;
  }
  const a = frames[start],
    b = frames[start + 1];
  const mix = (k) => a[k] + t * (b[k] - a[k]);
  const d = (x - mix("x")) * mix("nx") + (z - mix("z")) * mix("nz");
  const y = mix("y") + Math.min(half + 0.8, Math.max(-half - 0.8, d)) * mix("slope");
  return { y, side: Math.sign(d), margin: Math.sqrt(nearest) - half };
}

function checkFrames(site, dir, frames, side) {
  const half = site.width / 2;
  const outer = verges.outerBySiteM[site.id] ?? verges.outerM;
  const dirt = site.surface === "dirt";
  const staged = data(dir + "frames.json");
  const visible = ribbonFrames(site, frames);
  for (const [live, stored] of [
    [frames, staged.frames],
    [visible, staged.ribbons],
  ]) {
    assert.equal(live.length, stored.length, "stale section count");
    for (let i = 0; i < live.length; i++) {
      const row = live[i],
        values = stored[i];
      const keys = ["x", "z", "y", "nx", "nz", "slope", "left", "right", "bridge", "distance"];
      for (let j = 0; j < keys.length; j++) {
        if (preflight && !dirt && (j === 6 || j === 7)) continue;
        const expected = j === 8 ? Number(!!row.bridge) : row[keys[j]];
        close(values[j], expected, 1e-7, "stale " + keys[j] + " at section " + i);
      }
      if (!dirt) {
        close(row[side > 0 ? "right" : "left"] - half, outer, 1e-7, "outer shoulder swap");
        close(row[side > 0 ? "left" : "right"] - half, verges.innerM, 1e-7, "inner shoulder swap");
      } else {
        for (const k of ["left", "right"]) {
          assert.ok(row[k] >= half + 1 - 1e-7 && row[k] <= half + 3.6 + 1e-7, "dirt radius limit");
        }
      }
    }
  }
  return outer;
}

function checkWall(site, dir, frames, side, outer) {
  const { stats, meshes } = data(dir + "blender.json");
  const wall = meshes.find((m) => m.name === "atlas-concrete");
  const raw = readFileSync(new URL(dir + "atlas-concrete.position", stage));
  const points = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  assert.equal(points.length, wall.vertices * 3, "truncated concrete mesh");
  // roadside.barriers emits the closed exterior perimeter first. Each
  // segment has two 3-quad bevels and one cap, with four vertices per quad.
  assert.equal(wall.vertices % 28, 0, "unexpected wall topology");
  const half = site.width / 2;
  let previous,
    first,
    length = 0,
    maximum = 0,
    footingMargin = Infinity;
  const residual = [];
  for (let i = 0; i < points.length; i += 28 * 3) {
    const foot = (k) => [points[i + 3 * k], points[i + 3 * k + 1] + 0.3, points[i + 3 * k + 2]];
    const centre = (k) => foot(k).map((v, j) => (v + foot(k + 12)[j]) / 2);
    const a = centre(0),
      b = centre(3);
    if (!first) first = a;
    if (previous) close(Math.hypot(previous[0] - a[0], previous[2] - a[2]), 0, 0.001, "gap in perimeter");
    previous = b;
    const hit = project(frames, a[0], a[2], half);
    assert.equal(hit.side, side, "wall on wrong side");
    assert.ok(hit.margin > 0.26, "footing intrudes into road");
    maximum = Math.max(maximum, hit.margin);
    for (const k of [0, 3, 12, 15]) {
      const [x, , z] = foot(k);
      const contact = project(frames, x, z, half);
      assert.ok(contact.side === side && contact.margin > 0, "footing crosses pavement");
      footingMargin = Math.min(footingMargin, outer - contact.margin);
    }
    residual.push(a[1] - hit.y);
    length += Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (Math.hypot(first[0] - b[0], first[2] - b[2]) < 0.001) break;
  }
  close(Math.hypot(first[0] - previous[0], first[2] - previous[2]), 0, 0.001, "unclosed ring");
  close(length, stats.barrierLengthM.outerWall, 0.55, "secondary walls included or ring incomplete");
  const required = Math.max(verges.outerM, Math.ceil((maximum + 0.26 + 0.04) * 10) / 10);
  close(outer, required, 1e-8, "review atlas-verges.json");
  assert.ok(footingMargin >= 0.039, "insufficient margin beyond footing");
  if (preflight) return;
  for (let k = 0; k < residual.length; k++) {
    close(residual[k], 0, 0.015, "wall height differs from road at " + k);
    close(residual[k], residual[(k + 1) % residual.length], 0.015, "wall step at " + k);
  }
  assert.ok(stats.minimumClearanceM >= 0.035 && stats.minimumApronClearanceM >= 0.035, "terrain intrusion");
}

test("RF-3D-02/03/04 · oval coverage and width exceptions", () => {
  assert.equal(catalog.filter((r) => r.surface === "dirt").length, 20);
  assert.equal(catalog.filter((r) => r.surface !== "dirt").length, 53);
  for (const id of Object.keys(verges.outerBySiteM)) {
    assert.ok(
      catalog.some((r) => r.id === Number(id) && r.surface !== "dirt"),
      "unknown paved oval " + id,
    );
  }
});

for (const row of catalog) {
  test((preflight ? "Plan only · " : "Blender · ") + row.id + " · " + row.name, () => {
    const site = { ...row, ...data("data/atlas/" + row.id + ".json") };
    const dir = "scene/" + site.id + "/";
    assert.ok(site.closed);
    const frames = framesFor(site);
    const signed = frames.slice(1).reduce((sum, f, i) => sum + frames[i].x * f.z - f.x * frames[i].z, 0);
    const side = signed < 0 ? 1 : -1;
    const outer = checkFrames(site, dir, frames, side);
    if (site.surface !== "dirt") checkWall(site, dir, frames, side, outer);
  });
}

/** RF-3D-02/03/04, RNF-05/07, SRS §7.2. Read-only Blender staging.
 * Measure a repeated change of vertical curvature over the straight.
 * The sign must alternate three times, so a uniform grade or a single
 * crest is never counted as a train of ripples.
 */
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { test } from "node:test";
import { reviewGrades } from "./grades.mjs";
import { projection } from "../elevation.mjs";

const stage = new URL("../../.cache/atlas-stage/", import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, stage)));
const catalog = json("data/atlasCatalog.json");
const read = (id) => ({ ...catalog.find((r) => r.id === id), ...json("data/atlas/" + id + ".json") });
const xyz = (p) => p.slice(0, 3);
const distance = (a, b) => Math.hypot(...xyz(a).map((v, i) => v - b[i]));

function profile({ points }) {
  const ring = [...points, points[0]];
  const s = [0];
  for (let i = 1; i < ring.length; i++) s.push(s.at(-1) + distance(ring[i - 1], ring[i]));
  const length = s.at(-1);
  function height(d) {
    const at = (d + length) % length;
    const i = s.findIndex((t) => t > at);
    assert.ok(i > 0);
    const u = (at - s[i - 1]) / (s[i] - s[i - 1]);
    return ring[i - 1][1] * (1 - u) + ring[i][1] * u;
  }
  return { height, s, length };
}

function ripples(height) {
  let score = 0;
  for (let step = 20; step <= 80; step += 5) {
    for (let d = -174; d <= 30; d += 2) {
      if (d - 2 * step < -270 || d + 2 * step > 120) continue;
      const sag = (k) =>
        (height(d + (k - 1) * step) + height(d + (k + 1) * step)) / 2 - height(d + k * step);
      const scores = [sag(-1), -sag(0), sag(1)];
      score = Math.max(score, Math.min(...scores), -Math.max(...scores));
    }
  }
  return score;
}

function checkBaseline(site, band) {
  const file = "qa/raw-grades/" + site.id + "/" + site.id + ".json";
  if (!existsSync(new URL(file, stage))) return;
  const old = json(file);
  assert.equal(old.points.length, site.points.length);
  const { s, length } = profile(old);
  const bandOld = old.points.map((p) => p[1]),
    bandNew = site.points.map((p) => p[1]);
  assert.equal(Math.max(...bandOld), Math.max(...bandNew));
  assert.equal(Math.min(...bandOld), Math.min(...bandNew));
  old.points.forEach(([x, y, z, bank], i) => {
    const point = site.points[i];
    assert.deepEqual([x, z, bank], [point[0], point[2], point[3]]);
    const d = s[i] > length / 2 ? s[i] - length : s[i];
    if (d < band[0] || d > band[1]) assert.equal(y, point[1], "outside reviewed approach");
  });
}

for (const [id, max, band] of [
  [8, 0.03, [-352, 242]],
  [41, 0.11, [-262, 197]],
  [53, 0.05, null],
]) {
  test("Pit straight · " + id, () => {
    const site = read(id);
    const score = ripples(profile(site).height);
    assert.ok(score < max, "residual road oscillation " + score + " m");
    if (band) checkBaseline(site, band);
    // A replacement DEM or supported cross sections supersede this estimate.
    const xy = site.points.map(([x, , z]) => [x, z]);
    const y = site.points.map((p) => p[1]);
    assert.equal(reviewGrades(site, xy, y, "regional survey", null), y);
    assert.equal(reviewGrades(site, xy, y, "Mapterhorn", {}), y);
    if (!band) assert.equal(reviewGrades(site, xy, y, "Mapterhorn", null), y);
    if (!band) return;
    const { s, length } = profile(site);
    const linear = s.slice(0, -1).map((d) => 3 + 0.01 * (d > length / 2 ? d - length : d));
    const fit = reviewGrades(site, xy, linear, "Mapterhorn", null);
    assert.ok(
      fit.every((h, i) => Math.abs(h - linear[i]) < 0.001),
      "constant grade changed",
    );
  });
}

test("Monza · main straight stays above the service tunnel", () => {
  const site = read(93);
  const [x, z] = projection(site).local([9.2808128, 45.6163702]);
  const gap = site.points.map(([a, , b]) => Math.hypot(a - x, b - z));
  const { height, s } = profile(site);
  const at = s[gap.indexOf(Math.min(...gap))];
  const a = height(at - 45),
    b = height(at + 45),
    deck = height(at);
  assert.ok(Math.abs((a + b) / 2 - deck) < 0.06, "road follows underpass");
  assert.ok(b > a, "real rise was removed");
  for (let d = -45; d < 45; d += 5) {
    const step = height(at + d + 5) - height(at + d);
    assert.ok(step >= -1e-6 && step < 0.055, "non-monotone or excessive grade");
  }
  checkBaseline(site, [-355, -227]);
});

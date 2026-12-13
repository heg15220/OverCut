// SRS §7.2 RF-3D-02/03/04 RNF-05/07. Winton regression sample.
// First 49 stations, then the station immediately before the lap seam.
// Source and attribution in README.md. Pre-adjustment, prior to cm export.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { winton } from "./winton.mjs";

const sample = [
  [19.09506, 139.80791, 0.103345], [16.08614, 135.82215, 0.064732],
  [13.07722, 131.83639, 0.02548], [10.0683, 127.85062, -0.013739],
  [7.05938, 123.86486, -0.052228], [4.05046, 119.8791, -0.089295],
  [1.04154, 115.89333, -0.124289], [-1.96738, 111.90757, -0.156627],
  [-4.9763, 107.92181, -0.185824], [-7.98522, 103.93604, -0.211518],
  [-10.99414, 99.95028, -0.233482], [-14.00306, 95.96452, -0.251637],
  [-17.01198, 91.97876, -0.266054], [-20.0209, 87.99299, -0.276944],
  [-23.02982, 84.00723, -0.284652], [-26.03874, 80.02147, -0.289629],
  [-29.04766, 76.0357, -0.292415], [-32.05658, 72.04994, -0.293602],
  [-35.0655, 68.06418, -0.29381], [-38.07442, 64.07841, -0.293652],
  [-41.08334, 60.09265, -0.293703], [-44.09226, 56.10689, -0.294474],
  [-47.10118, 52.12112, -0.296394], [-50.1101, 48.13536, -0.299786],
  [-53.11902, 44.1496, -0.304865], [-56.12794, 40.16383, -0.311735],
  [-59.13689, 36.17809, -0.318484], [-62.14599, 32.19247, -0.325966],
  [-65.1554, 28.20708, -0.338318], [-68.16511, 24.22191, -0.357686],
  [-71.17059, 20.23371, -0.383599], [-74.15058, 16.22722, -0.413426],
  [-77.07241, 12.17899, -0.44351], [-79.92892, 8.08387, -0.470468],
  [-82.7492, 3.96275, -0.491942], [-85.56151, -0.16409, -0.506643],
  [-88.37383, -4.29093, -0.514429], [-91.18614, -8.41777, -0.516303],
  [-93.99846, -12.5446, -0.514064], [-96.81077, -16.67144, -0.509894],
  [-99.62309, -20.79828, -0.506128], [-102.43564, -24.92494, -0.503861],
  [-105.27082, -29.03468, -0.50344], [-108.19423, -33.07844, -0.505206],
  [-111.2856, -36.98324, -0.509885], [-114.63759, -40.63006, -0.5186],
  [-118.33786, -43.89771, -0.532931], [-122.38401, -46.73541, -0.554982],
  [-126.73355, -49.05215, -0.586572], [22.10398, 143.79368, 0.140707],
];
const xy = sample.map(([x, z]) => Object.freeze([x, z]));
const y = Object.freeze(sample.map((p) => p[2]));
const site = { id: 41, width: 10 };
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const stations = [0];
for (let i = 1; i < xy.length - 1; i++) stations.push(stations[i - 1] + distance(xy[i], xy[i - 1]));

function at(values, station) {
  const i = stations.findIndex((v) => v >= station);
  const t = (station - stations[i - 1]) / (stations[i] - stations[i - 1]);
  return values[i - 1] + (values[i] - values[i - 1]) * t;
}

test("Two paired measurements and one independent upstream check", () => {
  const controls = JSON.parse(readFileSync(new URL("./controls.json", import.meta.url)));
  assert.deepEqual(Object.keys(controls).map((id) => [id, controls[id].length]),
    [["8", 1], ["40", 1], ["41", 11], ["105", 4]]);
  const rows = controls[41];
  const result = winton(site, xy, y);
  const exported = result.map((z) => Math.round(z * 100) / 100);
  const upstream = rows.filter((p) => Math.abs(p.s - 87) < 2);
  assert.equal(upstream.length, 3);
  assert.ok(Math.max(...upstream.map((p) => p.egm2008)) - Math.min(...upstream.map((p) => p.egm2008)) < 0.05);
  const joined = upstream.flatMap((p) => rows.filter((q) =>
    q.granule === p.granule && Math.abs(q.s - 217) < 2).map((q) => [p, q]));
  assert.equal(joined.length, 2);
  for (const [a, b] of joined) {
    const fall = a.egm2008 - b.egm2008;
    assert.ok(Math.abs(fall - (a.ahd - b.ahd)) < 0.002);
    assert.ok(Math.abs(at(y, a.s) - at(y, b.s) - fall) > 0.29);
    assert.ok(Math.abs(at(exported, a.s) - at(exported, b.s) - fall) < 0.011);
  }
});

test("The downstream contact, lap seam, datum and outside heights stay fixed", () => {
  const result = winton(site, xy, y);
  assert.notStrictEqual(result, y);
  assert.equal(result[0], y[0]);
  assert.deepEqual(result.slice(37), y.slice(37));
  assert.ok(Math.max(...result.map((v, i) => Math.abs(v - y[i]))) < 0.32);
  assert.deepEqual(winton(site, xy, result), result);
  const shifted = winton(site, xy, y.map((h) => h + 177));
  assert.ok(shifted.every((h, i) => Math.abs(h - 177 - result[i]) < 1e-10));
  let previous = (result[0] - result.at(-1)) / distance(xy.at(-1), xy[0]);
  for (let i = 1; i <= 38; i++) {
    const slope = (result[i] - result[i - 1]) / (stations[i] - stations[i - 1]);
    if (i <= 37) assert.ok(slope <= 0, "new dip on the straight");
    assert.ok(Math.abs(slope) < 0.01);
    assert.ok(Math.abs(slope - previous) < 0.0035);
    previous = slope;
  }
});

test("Do not extrapolate into a replacement profile or shifted route", () => {
  assert.deepEqual(winton({ ...site, id: 40 }, xy, y), y);
  assert.deepEqual(winton({ ...site, width: 12 }, xy, y), y);
  assert.deepEqual(winton({ ...site, elevationSource: "Victoria LiDAR" }, xy, y), y);
  const altered = xy.map(([x, z], i) => [x + Math.min(i * 0.1, 1), z]);
  assert.deepEqual(winton(site, altered, y), y);
  const flat = y.map(() => 177);
  assert.deepEqual(winton(site, xy, flat), flat);
  const uphill = y.map((v) => -v);
  assert.deepEqual(winton(site, xy, uphill), uphill);
});

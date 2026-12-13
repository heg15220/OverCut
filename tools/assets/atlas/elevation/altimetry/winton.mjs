// SRS §7.2 RF-3D-02/03/04 RNF-05/07. Winton, start straight.
// Only the relative fall between paired laser crossings constrains this
// interpolation. Keep the DEM datum and the downstream crossing unchanged.
import { readFileSync } from "node:fs";

const controls = JSON.parse(readFileSync(new URL("./controls.json", import.meta.url)))[41];
const near = (row) => row.beam === "gt1l" && Math.abs(row.s - 87) < 2;
const far = (row) => row.beam === "gt1r" && Math.abs(row.s - 217) < 2;
const pairs = controls.filter(near).flatMap((a) =>
  controls.filter((b) => far(b) && a.granule === b.granule).map((b) => [a, b]),
);
const mean = (a, b) => (a + b) * 0.5;
const distance = ([x, z], [a, b]) => Math.hypot(x - a, z - b);

export function winton(site, xy, y) {
  const prior = y.slice();
  if (site.id !== 41 || site.width !== 10 || xy.length !== y.length || xy.length < 50 ||
      (site.elevationSource && site.elevationSource !== "Mapterhorn") ||
      distance(xy[0], [19.1, 139.81]) > 0.5) return prior;

  // Independent years. The 2022 pass supports the upstream height only.
  if (pairs.length !== 2 || pairs[0][0].granule === pairs[1][0].granule)
    throw Error("Review Winton ATL03 passes");
  const drops = pairs.map(([a, b]) => a.egm2008 - b.egm2008);
  if (Math.abs(drops[0] - drops[1]) > 0.08 || drops.some((d) => d < 0.45 || d > 0.6))
    throw Error("Review Winton ATL03 relative grades");

  const s = [0];
  for (let i = 1; s.at(-1) < 220; i++) {
    if (i >= xy.length) return prior;
    const step = distance(xy[i], xy[i - 1]);
    if (!(step > 1 && step < 5.2) || !Number.isFinite(y[i])) return prior;
    s.push(s.at(-1) + step);
  }
  function at(d, values = y) {
    const i = s.findIndex((v) => v >= d);
    const t = (d - s[i - 1]) / (s[i] - s[i - 1]);
    return values[i - 1] + t * (values[i] - values[i - 1]);
  }
  const xs = xy.slice(0, s.length).map((p) => p[0]);
  const zs = xy.slice(0, s.length).map((p) => p[1]);
  for (const p of controls.filter((r) => near(r) || far(r))) {
    if (distance([at(p.s, xs), at(p.s, zs)], [p.x, p.z]) > 0.5) return prior;
  }

  const a = mean(pairs[0][0].s, pairs[1][0].s);
  const target = mean(at(pairs[0][1].s), at(pairs[1][1].s)) + mean(...drops);
  const lift = target - at(a);
  const fall = y[0] - target;
  const entry = (y.at(-1) - y[0]) / distance(xy.at(-1), xy[0]);
  // Reject a new source profile, an already corrected run or a moved turn.
  if (!(lift > 0.18 && lift < 0.38 && fall > 0.05 && fall < 0.16 &&
        entry > 0.004 && entry < 0.011)) return prior;
  const j = s.findIndex((v, i) => v >= 175 && v < 195 && y[i] <= y[i - 1] && y[i] <= y[i + 1]);
  if (j < 0 || target - y[j] < 0.42 || target - y[j] > 0.62) return prior;

  // Integrate a smoothstep in the grade, starting with the lap seam
  // tangent. Conserve the required fall without a sag before the first
  // laser station. The tangent at a is shared by the Hermite descent.
  const blend = Math.min(0.5 * a, (1.35 * fall) / entry);
  const grade = (fall - 0.5 * blend * entry) / (a - 0.5 * blend);
  const result = y.slice();
  const span = s[j] - a;
  for (let i = 1; i < j; i++) {
    if (s[i] < a) {
      const t = Math.min(1, s[i] / blend);
      const integral = blend * (t - t ** 3 + 0.5 * t ** 4);
      result[i] = y[0] - grade * s[i] - (entry - grade) * integral;
    } else {
      const t = (s[i] - a) / span;
      result[i] = target + (y[j] - target) * t * t * (3 - 2 * t) - grade * span * t * (1 - t) ** 2;
    }
    const slope = (result[i] - result[i - 1]) / (s[i] - s[i - 1]);
    if (!(slope <= 0 && slope >= -0.011 && Math.abs(result[i] - y[i]) < 0.4)) return prior;
  }
  return result;
}

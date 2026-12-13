// RF-3D-02/03/04, RNF-05/07, SRS §7.2. Offline longitudinal repairs.
// Only modify the sampled road. Retain the source raster, vertical datum,
// station order, horizontal survey and transverse slopes.
import { projection } from "../elevation.mjs";

// https://download.mapterhorn.com/coverage-index.pmtiles (z12, 2026-09-14).
// The Bend and Winton have only the 30 m Copernicus GLO-30 surface model.
// The tile pixel pitch is finer than the observations. These estimates are
// restricted to the surveyed pit straights and taper out at both ends.
// Source and diagnostics in GRADES.md.
const straight = {
  8: { origin: [-499.3, -70.9], start: -350, end: 240, taper: 85, sigma: 44 },
  41: { origin: [19.1, 139.81], start: -260, end: 195, taper: 70, sigma: 40 },
};

const distance = ([x, z], [a, b]) => Math.hypot(x - a, z - b);

function pitStraight({ origin, start, end, taper, sigma }, xy, y, s, length) {
  if (distance(origin, xy[0]) > 1) throw Error("Review pit straight after start-line change");
  const along = s.map((d) => (d > length / 2 ? d - length : d));
  return y.map((v, i) => {
    const t = Math.min(1, (along[i] - start) / taper, (end - along[i]) / taper);
    if (t <= 0) return v;
    // Gaussian-weighted local linear regression along the road, including
    // both sides of the lap seam. A constant grade is an exact fixed point.
    let w = 0,
      x = 0,
      xx = 0,
      h = 0,
      xh = 0;
    for (let j = 0; j < y.length; j++) {
      const d = (along[j] - along[i]) / sigma;
      if (Math.abs(d) > 4) continue;
      const weight = Math.exp(-0.5 * d * d);
      w += weight;
      x += weight * d;
      xx += weight * d * d;
      h += weight * y[j];
      xh += weight * d * y[j];
    }
    const estimate = (h * xx - x * xh) / (w * xx - x * x);
    return v + t * t * (3 - 2 * t) * (estimate - v);
  });
}

// © OpenStreetMap contributors, ODbL. Service tunnel under the main straight.
// https://www.openstreetmap.org/way/34404647 (layer -1, tunnel=yes).
function monza(site, xy, y, s) {
  const centre = projection(site).local([9.2808128, 45.6163702]);
  const offsets = xy.map((p) => distance(centre, p));
  const i = offsets.indexOf(Math.min(...offsets));
  if (offsets[i] > 3) throw Error("Review Monza underpass registration");
  // Include the shoulders of the DEM trough left by the existing grade
  // filter. Never apply the patch to an updated model with a sound deck.
  let a = i,
    b = i;
  while (a > 0 && s[i] - s[a] < 52) a--;
  while (b < s.length - 1 && s[b] - s[i] < 52) b++;
  if (a < 4 || b + 4 >= y.length) throw Error("Review Monza support stations");
  if (Math.min(y[a], y[b]) - y[i] < 0.8 || Math.abs(y[b] - y[a]) > 0.8) return y;
  const span = s[b] - s[a],
    delta = y[b] - y[a];
  // Estimate both approach tangents over 20 m. Limit their magnitude to
  // retain monotonicity without introducing a second crest or dip.
  const tangent = (lo, hi) => {
    const change = ((y[hi] - y[lo]) * span) / (s[hi] - s[lo]);
    return Math.sign(delta) * Math.max(0, Math.min(2 * Math.abs(delta), Math.sign(delta) * change));
  };
  const entry = tangent(a - 4, a),
    exit = tangent(b, b + 4);
  const out = y.slice();
  for (let k = a + 1; k < b; k++) {
    const t = (s[k] - s[a]) / span,
      u = 1 - t;
    out[k] = y[a] + delta * t * t * (3 - 2 * t) + u * t * (u * entry - t * exit);
  }
  return out;
}

export function reviewGrades(site, xy, y, source, survey) {
  const band = straight[site.id];
  if (source !== "Mapterhorn" || survey || (!band && site.id !== 93)) return y;
  const s = [0];
  for (let i = 1; i < xy.length; i++) s.push(s[i - 1] + distance(xy[i], xy[i - 1]));
  return band ? pitStraight(band, xy, y, s, s.at(-1) + distance(xy.at(-1), xy[0])) : monza(site, xy, y, s);
}

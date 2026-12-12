// RF-3D-02/03 §7.2. Survey-like samples for rendering only. Never feed an
// unreviewed loop to career simulation or use a centreline as a racing line.
import { projection, elevations } from "./elevation.mjs";

const round = (v) => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
const distance = ([x, z], [a, b]) => Math.hypot(x - a, z - b);
const length = (path) => path.reduce((sum, p, i) => (i ? sum + distance(path[i - 1], p) : 0), 0);
const at = (n, closed) => (i) => (closed ? (i + n) % n : clamp(i, 0, n - 1));

function resample(path, step) {
  const count = Math.ceil(length(path) / step),
    spacing = length(path) / count;
  let j = 0,
    start = 0;
  const samples = [];
  for (let i = 0; i < count; i++) {
    const d = i * spacing;
    while (j < path.length - 2 && start + distance(path[j], path[j + 1]) <= d) {
      start += distance(path[j], path[j + 1]);
      j++;
    }
    const a = path[j],
      b = path[j + 1],
      f = (d - start) / distance(a, b);
    samples.push(a.map((x, k) => x + f * (b[k] - x)));
  }
  samples.push(path.at(-1));
  return samples;
}

function filter(values, radius, closed) {
  const index = at(values.length, closed);
  return values.map((v, i) => {
    if (!closed && (i === 0 || i === values.length - 1)) return v;
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += values[index(i + k)] * (1 + radius - Math.abs(k));
    return sum / (1 + radius) ** 2;
  });
}

function heightProfile(alt, spacing, closed, oval) {
  // Digital surface models can pick up individual structures and trees.
  // Limit isolated spikes from both directions without flattening long climbs.
  const index = at(alt.length, closed),
    grade = oval ? 0.055 : closed ? 0.19 : 0.25;
  const radius = Math.round((oval ? 35 : 20) / spacing);
  const y = filter(alt, radius, closed);
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < 2 * y.length; k++) {
      const i = pass ? y.length - 1 - (k % y.length) : k % y.length,
        next = y[index(i + (pass ? 1 : -1))];
      y[i] = clamp(y[i], next - grade * spacing, next + grade * spacing);
    }
  }
  return filter(y, radius, closed);
}

export function prepare(site, coords) {
  if (!coords?.length) return null;
  const { local } = projection(site),
    closed = site.kind !== "hill";
  const path = [];
  for (const p of coords.map(local)) if (!path.length || distance(p, path.at(-1)) > 0.2) path.push(p);
  if (path.length < 5) return null;
  if (closed) {
    if (distance(path[0], path.at(-1)) < 0.2) path.pop();
    path.push(path[0]);
  }
  const measured = length(path);
  return { path, closed, measured, error: Math.abs(measured / site.length - 1) };
}

export async function makeLayout(site, { path, closed, measured }) {
  const oval = ["oval", "trioval"].includes(site.kind);
  const step = clamp(measured / 290, 1.3, 5);
  const raw = resample(path, step);
  if (closed) raw.pop();
  const spacing = measured / (closed ? raw.length : raw.length - 1);
  // Smooth the surveyed polyline over a short arc to avoid heading jumps.
  const radius = Math.ceil((oval ? 6 : 3) / spacing);
  const [xs, zs] = [0, 1].map((k) =>
    filter(
      filter(
        raw.map((p) => p[k]),
        radius,
        closed,
      ),
      radius,
      closed,
    ),
  );
  const xy = xs.map((x, i) => [x, zs[i]]);
  const { alt, heightBase, terrain } = await elevations(site, xy);
  const y = heightProfile(alt, spacing, closed, oval);
  const index = at(xy.length, closed);
  // A DEM encodes a single height at a crossing. Reconstruct the two decks
  // with a smooth transition. Suzuka's eastbound back straight is on top
  // (OSM way 175231434). For Oran Park use the later bridge approach.
  if (site.id === 106 || site.id === 116) {
    let best = Infinity,
      upper,
      lower;
    for (let i = 0; i < xy.length; i++)
      for (let j = i + Math.floor(xy.length * 0.1); j < i + xy.length * 0.9 && j < xy.length; j++) {
        const d = distance(xy[i], xy[j]);
        if (d < best) {
          best = d;
          upper = j;
          lower = i;
        }
      }
    if (best < spacing * 1.1) {
      if (
        site.id === 106 &&
        Math.abs(xs[upper] - xs[index(upper - 1)]) < Math.abs(xs[lower] - xs[index(lower - 1)])
      )
        [upper, lower] = [lower, upper];
      const lift = Math.max(0, 7.2 + y[lower] - y[upper]);
      for (let k = -Math.floor(85 / spacing); k <= 85 / spacing; k++) {
        const change = (lift * (1 + Math.cos((Math.PI * k * spacing) / 85))) / 2;
        y[index(upper + k)] += change * 0.45;
        y[index(lower + k)] -= change * 0.55;
      }
    }
  }
  const span = Math.ceil(Math.min(measured * 0.035, oval ? 40 : 12) / spacing);
  const curvature = xy.map(([x, z], i) => {
    const [xa, za] = xy[index(i - span)],
      [xb, zb] = xy[index(i + span)];
    return Math.atan2((z - za) * (xb - x) - (x - xa) * (zb - z), (x - xa) * (xb - x) + (z - za) * (zb - z));
  });
  const peak = Math.max(0.01, ...curvature.map(Math.abs)) * 0.8;
  const bank = filter(
    curvature.map((v) => site.bank * clamp(v / peak, -1, 1)),
    span,
    closed,
  );
  const points = xy.map(([x, z], i) => [round(x), round(y[i]), round(z), round(bank[i])]);
  return { id: site.id, closed, points, terrain, heightBase };
}

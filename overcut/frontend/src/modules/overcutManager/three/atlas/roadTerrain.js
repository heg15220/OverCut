/**
 * RF-3D-02/03, RNF-02/03, SRS §7.2. World in metres, +X east, +Z south.
 * Each section has one shared frame for track, shoulders, barriers and scenery.
 * Positive banking raises the right edge. All grading is visual only.
 */
import verges from "../../data/balance/atlas-verges.json";

const cache = new WeakMap();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const halves = site => !!site.halves;
const smooth = x => x * x * (3 - 2 * x);
const mix = (a, b, t) => a + (b - a) * t;

export const oval = site => site.kind === "oval" || site.kind === "trioval";

export function framesFor(site) {
  const { points, closed } = site;
  const n = points.length;
  // Measured street courses carry their own half width at every station.
  const halves = site.halves;
  const at = i => points[closed ? (i + n) % n : clamp(i, 0, n - 1)];
  let distance = 0;
  const frames = points.map(([x, y, z, bank = 0], i) => {
    const a = at(i - 1);
    const b = at(i + 1);
    if (i) distance += Math.hypot(x - a[0], y - a[1], z - a[2]);
    const incoming = Math.hypot(x - a[0], z - a[2]);
    const outgoing = Math.hypot(b[0] - x, b[2] - z);
    const ax = (x - a[0]) / (incoming || 1);
    const az = (z - a[2]) / (incoming || 1);
    const bx = (b[0] - x) / (outgoing || 1);
    const bz = (b[2] - z) / (outgoing || 1);
    const divisor = Math.hypot(ax + bx, az + bz) || 1;
    const turn = Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
    const curvature = 2 * turn / (incoming + outgoing || 1);
    return {
      x, y, z, distance, curvature, half: halves ? halves[i] : site.width / 2, nx: -(az + bz) / divisor, nz: (ax + bx) / divisor,
      slope: Math.tan(clamp(bank, -75, 75) * Math.PI / 180),
    };
  });

  // An oval has one outside wall around the lap. Local curvature can
  // alternate signs on a straight even when the path is accurate to a
  // centimetre. Use the same signed XZ area as roadside.oval_perimeter.
  let outsideWall = 0;
  if (closed && oval(site) && site.surface !== "dirt") {
    const area = frames.reduce((sum, f, i) => {
      const next = frames[(i + 1) % n];
      return sum + f.x * next.z - next.x * f.z;
    }, 0);
    outsideWall = area < 0 ? 1 : -1;
  }
  // Widen the outside of corners progressively. Bound the inside by the
  // local radius so sharp hairpins do not fold their verges over the road.
  const frame = i => frames[closed ? (i + n) % n : clamp(i, 0, n - 1)];
  for (let i = 0; i < n; i++) {
    const f = frames[i];
    let bend = 0;
    for (let j = -2; j <= 2; j++) bend += frame(i + j).curvature * (3 - Math.abs(j)) / 9;
    f.bend = bend;
    const clearance = side => {
      const outside = smooth(clamp(-side * bend * 56, 0, 1));
      let apron = 4.2 + 11 * outside;
      if (outsideWall) apron = side === outsideWall ? verges.outerBySiteM[site.id] ?? verges.outerM : verges.innerM;
      if (site.kind === "street") apron = 1.4;
      if (site.kind === "hill") apron = 2;
      if (site.surface === "dirt") apron = 3.6;
      const limit = side * f.curvature > 0 ? 0.88 / Math.abs(f.curvature) : Infinity;
      return Math.max(f.half + 1, Math.min(f.half + apron, limit));
    };
    f.left = clearance(-1);
    f.right = clearance(1);
  }
  resolveClosePasses(site, frames);
  if (closed) {
    const first = frames[0];
    const last = frames[n - 1];
    distance += Math.hypot(last.x - first.x, last.y - first.y, last.z - first.z);
    frames.push({ ...first, distance });
  }
  return frames;
}

// Keep the upper retaining wall clear of the track below a flyover.
// On parallel, level branches share the available runoff instead. Sampling
// the same 5 m sections as the centreline bounds work even on long courses.
function resolveClosePasses(site, frames) {
  const first = frames[0];
  const last = frames[frames.length - 1];
  const length = last.distance + Math.hypot(last.x - first.x, last.y - first.y, last.z - first.z);
  const step = site.width + 42;
  const cells = new Map();
  const crossings = new Set();
  for (const f of frames) {
    const i = Math.floor(f.x / step);
    const j = Math.floor(f.z / step);
    const key = i + j * 1048576;
    for (let row = -1; row <= 1; row++) {
      for (let col = -1; col <= 1; col++) {
        const nearby = cells.get(key + col + row * 1048576);
        if (!nearby) continue;
        for (const other of nearby) {
          const along = f.distance - other.distance;
          if (along < step || (site.closed && length - along < step)) continue;
          const dx = other.x - f.x;
          const dz = other.z - f.z;
          const distance = Math.hypot(dx, dz);
          if (distance > step) continue;
          const a = dx * f.nx + dz * f.nz;
          const b = -dx * other.nx - dz * other.nz;
          const sideA = a < 0 ? "left" : "right";
          const sideB = b < 0 ? "left" : "right";
          if (distance > f[sideA] + other[sideB] + 8) continue;
          // Parallel hillside roads can be tens of metres apart at
          // different elevations. Only open a cut under an actual crossing.
          // Samples are at most 5 m apart on either leg of the crossing.
          if (Math.abs(f.y - other.y) > 3 && distance < 4.5) {
            crossings.add(f.y > other.y ? f : other);
          } else if (Math.min(Math.abs(a), Math.abs(b)) > 0.88 * distance) {
            const limit = distance / 2 - 0.45;
            f[sideA] = Math.min(f[sideA], Math.max(f.half + (halves(site) ? 0.3 : 1), limit));
            other[sideB] = Math.min(other[sideB], Math.max(other.half + (halves(site) ? 0.3 : 1), limit));
          }
        }
      }
    }
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(f);
  }
  for (const crossing of crossings) {
    for (const f of frames) {
      const along = Math.abs(f.distance - crossing.distance);
      const delta = site.closed ? Math.min(along, length - along) : along;
      const span = site.width * 1.6 + 3;
      if (delta > span + 18) continue;
      if (delta <= span) f.bridge = true;
      // A deck has narrow shoulders even when the approach has a gravel trap.
      const limit = f.half + 1.2 + 14 * smooth(clamp((delta - span) / 18, 0, 1));
      f.left = Math.min(f.left, limit);
      f.right = Math.min(f.right, limit);
    }
  }
}

export const roadElevation = (site, frame, offset) =>
  frame.y + clamp(offset, -(frame.half ?? site.width / 2) - 0.8, (frame.half ?? site.width / 2) + 0.8) * frame.slope;

function gridAt(grid, x, z) {
  const { n, heights, step } = grid;
  const u = clamp((x - grid.x) / step, 0, n - 1);
  const v = clamp((z - grid.z) / step, 0, n - 1);
  const i = Math.min(Math.floor(u), n - 2);
  const j = Math.min(Math.floor(v), n - 2);
  const k = j * n + i;
  const du = u - i;
  const dv = v - j;
  // Same diagonal as the indexed terrain mesh, including at the grid rim.
  return du + dv <= 1
    ? heights[k] * (1 - du - dv) + heights[k + 1] * du + heights[k + n] * dv
    : heights[k + n + 1] * (du + dv - 1) + heights[k + n] * (1 - du) + heights[k + 1] * (1 - dv);
}

function grade(site, frames) {
  const source = site.terrain;
  const span = (source.n - 1) * source.step;
  const n = clamp(Math.ceil(span / 4) + 1, source.n, 385);
  const step = span / (n - 1);
  const grid = { n, step, x: source.x, z: source.z, heights: new Float32Array(n * n) };
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      grid.heights[row * n + col] = gridAt(source, grid.x + col * step, grid.z + row * step);
    }
  }

  // Sweep only cells touched by a road segment. Lower the cut to the lowest
  // deck at a crossing. Retaining slopes bridge up to each shoulder later.
  const pad = step * Math.SQRT2;
  const blend = Math.max(12, step * 2);
  const clearance = new Float32Array(n * n).fill(Infinity);
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1];
    const b = frames[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    if (!lenSq) continue;
    const radius = Math.max(a.left, b.left, a.right, b.right) + pad + blend;
    const minCol = Math.max(0, Math.floor((Math.min(a.x, b.x) - radius - grid.x) / step));
    const maxCol = Math.min(n - 1, Math.ceil((Math.max(a.x, b.x) + radius - grid.x) / step));
    const minRow = Math.max(0, Math.floor((Math.min(a.z, b.z) - radius - grid.z) / step));
    const maxRow = Math.min(n - 1, Math.ceil((Math.max(a.z, b.z) + radius - grid.z) / step));
    for (let j = minRow; j <= maxRow; j++) {
      for (let k = minCol; k <= maxCol; k++) {
        const x = grid.x + k * step - a.x;
        const z = grid.z + j * step - a.z;
        const t = clamp((x * dx + z * dz) / lenSq, 0, 1);
        const separation = Math.hypot(x - dx * t, z - dz * t);
        const right = dx * z - dz * x >= 0;
        const verge = right ? mix(a.right, b.right, t) : mix(a.left, b.left, t);
        const margin = separation - verge - pad;
        if (margin >= blend) continue;
        const index = j * n + k;
        const bank = Math.abs(mix(a.slope, b.slope, t));
        const floor = mix(a.y, b.y, t) - bank * (Math.max(a.half, b.half) + 0.8) - 0.33;
        const terrain = grid.heights[index];
        const target = mix(floor, terrain, smooth(Math.max(0, margin / blend)));
        clearance[index] = Math.min(clearance[index], target);
      }
    }
  }
  for (let i = 0; i < grid.heights.length; i++) {
    if (Number.isFinite(clearance[i])) grid.heights[i] = Math.min(grid.heights[i], clearance[i]);
  }
  return grid;
}

export const roadProfile = site => {
  if (!cache.has(site)) {
    const frames = framesFor(site);
    cache.set(site, { frames, grid: grade(site, frames) });
  }
  return cache.get(site);
};

export const groundHeight = (site, x, z) => gridAt(roadProfile(site).grid, x, z);

export const roadClearance = (site, index, side) => {
  const frame = roadProfile(site).frames[index];
  return side > 0 ? frame.right : frame.left;
};

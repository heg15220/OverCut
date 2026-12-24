/**
 * Track data per centreline sample: half widths, racing line and its curvature
 * (docs/manager/SIM-FISICA.md §3.1, WP1; RF-3D-03, criterio 7.2).
 *
 * Calibrated circuits carry them in data/splines.json, measured from the asphalt
 * mesh and solved offline by tools/assets/racing_line.mjs:
 *
 *   wl, wr   half width to the left / right of travel, decimetres, one per point
 *   line     racing line as a lateral offset from the centreline, decimetres,
 *            positive to the right of travel (the sense of three/racingLine.js:
 *            x - sin(h) * m, y + cos(h) * m)
 *   kappa    signed curvature of the racing line, 1e-4 / m (positive: turning
 *            towards the + side)
 *   pit      limitFrom / limitTo (pit speed-limit lines) and entryLine / exitBlend
 *            (where the lane leaves and rejoins the track), shares of the pit lane
 *
 * Index i of every array is point i of `points`, which is also `circuit.points[i]`
 * of the circuit venue.circuitFor builds from that spline (it starts at the line,
 * so nothing is rotated).
 *
 * Procedural (sketch) circuits have no mesh: they take the default widths of
 * splines.json `defaults` (data, RNF-07) and the racing line is solved here with
 * the same function the pipeline uses, so the engine always has a line.
 *
 * The solver (racingLineSolver.js) only uses + - * / and Math.sqrt, so a procedural line is
 * the same in every JS engine (RNF-05, SIM-FISICA §3.11).
 */

import calibrated from "../data/splines.json";
import raceSim from "../data/balance/race-sim.json";
import { decodeHalves } from "./atlasPath";
import atlasGrid from "../data/balance/atlas-grid.json";
import physicsData from "../data/balance/race-physics.json";
import { lineCurvature, minCurvatureLine } from "./racingLineSolver";
import { poseAt } from "./trackGeometry";
import { kerbSidesFor, kerbsInFightOn, maxKerbReach } from "./trackKerbs";

export { lineCurvature, minCurvatureLine, normalsOf } from "./racingLineSolver";

const DEFAULTS = calibrated.defaults || {};

const decode = (values, scale) => Float64Array.from(values, (v) => v / scale);
const LINE_UNITS_PER_METRE = 10; // racing_line.mjs rounds the solved offsets to decimetres.
const HALF_LINE_UNIT_M = 0.5 / LINE_UNITS_PER_METRE;

/**
 * PISTA-FLUIDA PF-4 (a) (RF-3D-03, RF-3D-04, RF-SIM-01; race-physics.json lateral.line): the racing line of a measured
 * circuit comes in decimetres - a staircase of 0.1 m every few samples, which Catmull-Rom turned into a sideways shimmy
 * and a heading wiggle every 0.15 s at speed. Decoded, it is smoothed with a circular Gaussian of sigma `sigmaM` metres
 * along the centreline (`dist`, the samples' own spacing). Keep the estimate within the original rounding
 * interval so a broad filter cannot move a tight apex across the centreline. Road margins take priority
 * if the rounded widths leave less room. `sigmaM` 0 leaves it as decoded.
 */
export const smoothLine = (line, dist, length, wl, wr, margin, sigmaM) => {
  const n = line.length;
  if (!(sigmaM > 0) || n < 3) return line;
  const out = new Float64Array(n);
  const reach = 3 * sigmaM;
  const at = (k) => (k < n ? dist[k] : length);
  for (let i = 0; i < n; i += 1) {
    let sum = line[i];
    let weight = 1;
    for (let side = -1; side <= 1; side += 2) {
      for (let s = 1; s < n; s += 1) {
        const k = (i + side * s + n * 4) % n;
        let gap = side > 0 ? at(k) - at(i) : at(i) - at(k);
        if (gap < 0) gap += length;
        if (gap > reach) break;
        const w = Math.exp(-(gap * gap) / (2 * sigmaM * sigmaM));
        sum += line[k] * w;
        weight += w;
      }
    }
    const lo = -(wl[i] - margin);
    const hi = wr[i] - margin;
    const v = Math.max(line[i] - HALF_LINE_UNIT_M, Math.min(line[i] + HALF_LINE_UNIT_M, sum / weight));
    out[i] = lo <= hi ? (v < lo ? lo : v > hi ? hi : v) : v;
  }
  return out;
};

const LINE_SMOOTH_M = physicsData.lateral.line ? physicsData.lateral.line.smoothMetres : 0;

const cache = new WeakMap();

/**
 * Half widths, racing line and curvature (metres, 1/m) for every point of a built circuit.
 * Calibrated: decoded from its spline in splines.json. Procedural: default widths from
 * splines.json `defaults` and the line solved here (cached per circuit object).
 */
export const trackDataFor = (circuit, splines = calibrated.splines || {}, defaults = DEFAULTS) => {
  if (cache.has(circuit)) return cache.get(circuit);
  const n = circuit.points.length;
  const id = circuit.splineId || (typeof circuit.id === "string" && circuit.id.startsWith("spline:") ? circuit.id.slice(7) : null);
  const spline = id ? splines[id] : null;
  let data;
  if (spline && spline.line && spline.line.length === n && spline.wl?.length === n && spline.wr?.length === n) {
    const wl = decode(spline.wl, 10);
    const wr = decode(spline.wr, 10);
    const marginM = spline.trackMarginM ?? defaults.marginM;
    const line = smoothLine(decode(spline.line, LINE_UNITS_PER_METRE), circuit.dist, circuit.length, wl, wr, marginM ?? 0, LINE_SMOOTH_M);
    data = {
      source: "mesh",
      wl,
      wr,
      line,
      // The offline solver measured curvature before quantisation. For
      // older inputs lacking it, derive it from the actual running line.
      kappa: spline.kappa?.length === n ? decode(spline.kappa, 1e4) : lineCurvature(circuit.points, line, defaults.curvatureSpan ?? 2),
      marginM,
    };
  } else {
    const half = circuit.atlasWidth ? circuit.atlasWidth / 2 : defaults.halfWidthM;
    const margin = defaults.marginM;
    if (!(half > 0) || !(margin >= 0)) throw new Error("splines.json defaults: halfWidthM / marginM missing");
    // RF-3D-03. A measured street course has its own width at every point.
    const surveyed = circuit.atlasHalves ? decodeHalves(circuit.atlasHalves) : null;
    const wl = surveyed?.length === n ? Float64Array.from(surveyed) : new Float64Array(n).fill(half);
    const wr = wl.slice();
    const lo = wl.map((w) => -(w - margin));
    const hi = wl.map((w) => w - margin);
    const line = minCurvatureLine(circuit.points, lo, hi, defaults.solver || {});
    data = { source: "procedural", wl, wr, line, kappa: lineCurvature(circuit.points, line, defaults.curvatureSpan ?? 2), marginM: margin };
  }
  cache.set(circuit, data);
  return data;
};

/**
 * Pit-lane marks (SIM-FISICA §3.8) as shares of `circuit.pit.path`: entryLine, limitFrom, boxFrom,
 * boxTo, limitTo, exitBlend, in that order. From splines.json when the lane is the mesh's; for the
 * procedural lane, from its own geometry: it leaves the track where its offset passes the default half
 * width and the limiter runs over the part at full offset.
 */
export const pitMarksFor = (circuit, splines = calibrated.splines || {}, defaults = DEFAULTS) => {
  const pit = circuit.pit;
  if (!pit || !pit.path) return null;
  if (pit.atlas) return { entryLine:0, limitFrom:pit.limitFrom, boxFrom:pit.boxFrom, boxTo:pit.boxTo,
    limitTo:pit.limitTo, exitBlend:1, source:"atlas" };
  const id = circuit.splineId || (typeof circuit.id === "string" && circuit.id.startsWith("spline:") ? circuit.id.slice(7) : null);
  const marks = id && pit.source === "mesh" ? splines[id]?.pit : null;
  if (marks && Number.isFinite(marks.limitFrom) && Number.isFinite(marks.limitTo)) {
    return { entryLine: marks.entryLine, limitFrom: marks.limitFrom, boxFrom: pit.boxFrom, boxTo: pit.boxTo, limitTo: marks.limitTo, exitBlend: marks.exitBlend, source: "mesh" };
  }
  // Procedural lane: lateral offset of every path point from the nearest lap point.
  const path = pit.path;
  const pts = circuit.points;
  const along = [0];
  for (let k = 1; k < path.length; k += 1) {
    const dx = path[k].x - path[k - 1].x;
    const dy = path[k].y - path[k - 1].y;
    along.push(along[k - 1] + Math.sqrt(dx * dx + dy * dy));
  }
  const total = along[along.length - 1] || 1;
  const offset = path.map((p) => {
    let best = Infinity;
    for (let i = 0; i < pts.length; i += 1) {
      const dx = p.x - pts[i].x;
      const dy = p.y - pts[i].y;
      const d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  });
  const full = Math.max(...offset);
  const half = circuit.atlasWidth ? circuit.atlasWidth / 2 : defaults.halfWidthM ?? 0;
  const first = (test) => offset.findIndex(test);
  const last = (test) => {
    for (let k = offset.length - 1; k >= 0; k -= 1) if (test(offset[k])) return k;
    return -1;
  };
  const share = (k) => along[Math.max(0, k)] / total;
  const atFull = (v) => v >= full - 0.5;
  const entryLine = share(first((v) => v >= half));
  const exitBlend = share(last((v) => v >= half));
  const boxAt = pit.boxAt;
  const limitFrom = Math.min(share(first(atFull)), boxAt);
  const limitTo = Math.max(share(last(atFull)), pit.lineAt);
  return { entryLine, limitFrom, boxFrom: boxAt, boxTo: boxAt, limitTo, exitBlend, source: "procedural" };
};

// ------------------------------------------------- GS-07 / VIEW-08: one racing line for everybody

const lineCache = new WeakMap();
const fracOf = (value) => value - Math.floor(value);

// RF-3D-03 / RF-SIM-07. P measures *distance*, not the sample ordinal.
// The mesh, its edge widths and the solver must enter a corner together.
// Start at the uniform estimate, then bisect only if the station differs.
export const lineStation = (circuit, P, n) => {
  const f = fracOf(P);
  const d = circuit?.distShare;
  if (d?.length !== n + 1) return f * n;
  let k = Math.min(n - 1, Math.floor(f * n));
  if (f < d[k] || f >= d[k + 1]) {
    let lo = f < d[k] ? 0 : k + 1;
    let hi = f < d[k] ? k : n;
    while (hi > lo + 1) {
      const mid = (lo + hi) >> 1;
      if (f < d[mid]) hi = mid;
      else lo = mid;
    }
    k = Math.min(n - 1, lo);
  }
  return k + (f - d[k]) / (d[k + 1] - d[k] || 1);
};

/**
 * GS-07 (F1M24-CHINA §1.5 «Trazada y lateral»; RF-3D-03, criterio 7.2): the racing line as the
 * live view draws it - the offset of every centreline sample (single precision, as the view keeps
 * it), the angle the line makes with the centreline and the measured half widths. The engine owns
 * this geometry: three/racingLine.js, three/cameraZones.js, Race3D.js and three/audio/kerbs.js only
 * read it (they move onto positionAt in CAM-C2). Cached per circuit object.
 */
export const lineGeometryFor = (circuit) => {
  if (lineCache.has(circuit)) return lineCache.get(circuit);
  const n = circuit.points.length;
  const data = trackDataFor(circuit);
  const offsets = Float32Array.from(data.line);
  const angles = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const before = i ? circuit.dist[i - 1] : circuit.dist[n - 1] - circuit.length;
    const span = Math.max(1, (circuit.dist[i + 1] ?? circuit.length) - before);
    angles[i] = Math.atan((offsets[(i + 1) % n] - offsets[(i - 1 + n) % n]) / span);
  }
  // OVERTAKE-AI §5.4.2: where a kerb runs, a car in a fight may be drawn beyond the painted edge with one wheel on
  // the track (lateral.js keeps it to its era's reach; the widest reach is the view's bound here). Kept whatever the
  // flag: lineAt reads duel.tactics.features.kerbsInFight at every call (this cache outlives a flag change).
  const reach = maxKerbReach(undefined, true);
  const kerbs = kerbSidesFor(circuit, n);
  const geometry = { offsets, angles, wl: data.wl, wr: data.wr, marginM: data.marginM, kerbs, kerbReach: reach };
  lineCache.set(circuit, geometry);
  return geometry;
};

/**
 * The racing line's offset from the centreline (metres, + to the right of travel) and its angle at
 * distance share `P` for a car `lat` metres off the line: Catmull-Rom across the samples, and line
 * plus lateral kept on the asphalt (the measured half widths less the margin; where a kerb runs, up to the widest
 * kerb reach beyond the painted edge, OVERTAKE-AI §5.4.2), as the view does.
 * Returns { offset, angle, line } with `offset` the line's part once clamped (offset + lat is the car's
 * distance from the centreline) and `line` the racing line's own offset there, before the clamp.
 */
export const lineAt = (circuit, P, lat = 0) => {
  const geometry = lineGeometryFor(circuit);
  const { offsets, angles } = geometry;
  const n = offsets.length;
  const f = lineStation(circuit, P, n);
  const i = Math.floor(f) % n;
  const j = (i + 1) % n;
  const k = f - Math.floor(f);
  const h = (q0, q1, q2, q3) => 0.5 * (2 * q1 + (q2 - q0) * k + (2 * q0 - 5 * q1 + 4 * q2 - q3) * k * k + (3 * q1 - q0 - 3 * q2 + q3) * k * k * k);
  const before = (i - 1 + n) % n;
  const after = (j + 1) % n;
  // Catmull-Rom can overshoot at a width change. Keep the reference on
  // asphalt even beside kerbs. Only the car's lateral manoeuvre may use them.
  const raw = h(offsets[before], offsets[i], offsets[j], offsets[after]);
  const base = roomBetween(geometry, i, j, k, false);
  const line = base && base.left <= base.right ? Math.max(base.left, Math.min(base.right, raw)) : raw;
  let offset = line;
  const angle = h(angles[before], angles[i], angles[j], angles[after]);
  // RF-3D-03. Use the same signed bounds for the simulation, race, replay
  // and safety pass. A kerb on the opposite side grants no extra room.
  const room = lat && geometry.kerbs ? roomBetween(geometry, i, j, k) : base;
  if (room) {
    const total = Math.max(Math.min(room.left, room.right), Math.min(Math.max(room.left, room.right), offset + lat));
    offset = total - lat;
  }
  return { offset, angle, line };
};

/** The drawable room between samples i and j (k of the way): as lineAt clamps, null without measured widths. */
const roomBetween = ({ wl, wr, marginM, kerbs, kerbReach }, i, j, k, allowKerbs = true) => {
  if (!wl || !wr) return null;
  const kerbed = allowKerbs && kerbs && kerbsInFightOn();
  const wli = wl[i] + (wl[j] - wl[i]) * k;
  const wri = wr[i] + (wr[j] - wr[i]) * k;
  // Ramp the extra width at kerb ends, instead of moving a car a whole
  // margin in a single frame when the mark changes between samples.
  const extra = kerbed ? marginM + kerbReach : 0;
  const left = -(wli - marginM + extra * (kerbs.left[i] * (1 - k) + kerbs.left[j] * k));
  const right = wri - marginM + extra * (kerbs.right[i] * (1 - k) + kerbs.right[j] * k);
  return { left, right };
};

/**
 * Where a car's centre may be drawn across the road at distance share `P` (start-procedure.md §1; RF-3D-03, criterio
 * 7.2): { lo, hi } metres from the centreline (+ right of travel) - the measured half widths less the margin, or, where
 * a kerb runs, up to the widest kerb reach beyond the painted edge (one wheel always on the track, OVERTAKE-AI §5.4.2).
 * The same bounds lineAt keeps the racing line plus the engine's lateral inside; the view's safety pass
 * (three/viewOverlap.js) keeps its sideways pushes inside them too. null without measured widths.
 */
export const roadRoomAt = (circuit, P) => {
  const n = circuit.points.length;
  const f = lineStation(circuit, P, n);
  const i = Math.floor(f) % n;
  const room = roomBetween(lineGeometryFor(circuit), i, (i + 1) % n, f - Math.floor(f));
  return room ? { lo: Math.min(room.left, room.right), hi: Math.max(room.left, room.right) } : null;
};

/**
 * GS-07: where a car is on the road - the centreline pose at distance share `P` (engine/trackGeometry
 * poseAt), moved `lat` metres off the racing line and onto the line itself. Returns
 * { x, y, heading, lineOffset, lateral, axisOffset }: `lineOffset` the racing line's offset there,
 * `lateral` the car's own offset from the line (the engine's `lat`), `axisOffset` their sum (from the
 * centreline). The same placement as the live view (components/raceClock.js liveCarAt +
 * three/racingLine.js onRacingLine), so the engine can keep the boxes apart where they are drawn.
 */
export const positionAt = (circuit, P, lat = 0) => {
  const pose = poseAt(circuit, fracOf(P));
  const { offset, angle } = lineAt(circuit, P, lat);
  const s = Math.sin(pose.heading);
  const c = Math.cos(pose.heading);
  const x = pose.x - s * lat;
  const y = pose.y + c * lat;
  return { x: x - s * offset, y: y + c * offset, heading: pose.heading + angle, lineOffset: offset, lateral: lat, axisOffset: offset + lat };
};

// ------------------------------------------------------------- the painted grid (RF-SIM-10, RF-3D-03)

const GRID = raceSim.grid;
const gridCache = new WeakMap();
const splineIdOf = (circuit) => circuit.splineId || (typeof circuit.id === "string" && circuit.id.startsWith("spline:") ? circuit.id.slice(7) : null);

/**
 * The two columns of a measured grid moved across the road (RF-SIM-10, RF-3D-03; race-sim.json grid fitNote) so
 * the first `slots` boxes lie on the asphalt the engine knows (the half widths less the margin, at both samples
 * around each box): the stagger kept and the columns shifted the least that fits, or spread edge to edge when
 * the road is narrower than the stagger. A grid painted beside a spline that runs down one side of its straight
 * (Montreal, Imola, Monza) keeps its place along the lap instead of falling back to the default grid.
 */
export const fitColumns = (circuit, columns, poleM, pitchM, slots = 2) => {
  const { wl, wr, marginM } = trackDataFor(circuit);
  const n = circuit.points.length;
  let lo = -Infinity;
  let hi = Infinity;
  for (let slot = 0; slot < slots; slot += 1) {
    const f = fracOf((poleM - slot * pitchM) / circuit.length) * n;
    for (const i of [Math.floor(f) % n, (Math.floor(f) + 1) % n]) {
      lo = Math.max(lo, -(wl[i] - marginM));
      hi = Math.min(hi, wr[i] - marginM);
    }
  }
  const a = Math.min(...columns);
  const b = Math.max(...columns);
  if (!(hi > lo)) return columns;
  if (b - a > hi - lo) return columns.map((c) => (c === a ? lo : hi));
  const shift = a < lo ? lo - a : b > hi ? hi - b : 0;
  return columns.map((c) => c + shift);
};

/**
 * The measured spline's lap in its own metres, as extract_grid.py counts them (the 2 m points and the closing
 * segment): stepM per kept point and the last point's gap back to the first. splines.json lengthM leaves out part of
 * the closing segment (1,8 m at Austin, 2,1 m at Marina Bay): a grid behind the line was drawn that far off.
 */
const splineLapOf = (spline, n) => {
  const p = spline.points;
  return (n - 1) * spline.stepM + Math.hypot(p[0] - p[2 * n - 2], p[1] - p[2 * n - 1]) / 10;
};

/**
 * Metres along the engine's lap (circuit.dist, negative behind the finish line) of metre `m` of a calibrated spline
 * (start-procedure.md §2; RF-3D-03): engine point i is the spline's point at i·stepM metres (build_assets.py keeps
 * every stepM-th point of the 2 m spline and venue.circuitFor smooths them in place), so the metre maps through the
 * index. Falls back to the ratio of the two lengths when the counts do not match.
 */
export const engineMetresOf = (circuit, spline, m) => {
  const n = circuit.points.length;
  const step = spline.stepM;
  const dist = circuit.dist;
  if (!(step > 0) || !dist || dist.length < n + 1 || !spline.points || spline.points.length !== 2 * n) return (m * circuit.length) / (spline.lengthM || circuit.length);
  const Ls = splineLapOf(spline, n);
  const laps = Math.floor(m / Ls);
  const u = m - laps * Ls;
  const last = (n - 1) * step;
  let at;
  if (u >= last) at = dist[n - 1] + ((u - last) / Math.max(1e-9, Ls - last)) * (dist[n] - dist[n - 1]);
  else {
    const f = u / step;
    const i = Math.floor(f);
    at = dist[i] + (f - i) * (dist[i + 1] - dist[i]);
  }
  return at + laps * circuit.length;
};

/**
 * Where metre `m` of the calibrated spline (the one a grid was measured on) lies on the engine's lap
 * (start-procedure.md §2; RF-3D-03): { m (metres along circuit.dist, negative behind the line), shift (metres right of
 * the engine's centreline) }. The spline's own point (splines.json points, unsmoothed, linear between them) is
 * projected onto the engine's centreline from the index estimate (engineMetresOf): venue.circuitFor smooths the
 * points in place, which moves the centreline up to ~1,4 m at the finish line (the short closing segment) and in
 * tight places, and a column measured from the spline is that much off the engine's centreline. Without matching
 * points, the index estimate and no shift.
 */
export const paintedOnEngine = (circuit, spline, m) => {
  let em = engineMetresOf(circuit, spline, m);
  const n = circuit.points.length;
  const step = spline.stepM;
  if (!(step > 0) || !spline.points || spline.points.length !== 2 * n) return { m: em, shift: 0 };
  const Ls = splineLapOf(spline, n);
  const u = ((m % Ls) + Ls) % Ls;
  const last = (n - 1) * step;
  const i = Math.min(n - 1, Math.floor(u / step));
  const j = (i + 1) % n;
  const k = i === n - 1 ? (u - last) / Math.max(1e-9, Ls - last) : u / step - i;
  const p = spline.points;
  const rx = (p[2 * i] + (p[2 * j] - p[2 * i]) * k) / 10;
  const rz = (p[2 * i + 1] + (p[2 * j + 1] - p[2 * i + 1]) * k) / 10;
  let shift = 0;
  for (let pass = 0; pass < 3; pass += 1) {
    const at = poseAt(circuit, fracOf(em / circuit.length));
    const dx = rx - at.x;
    const dz = rz - at.y;
    em += dx * Math.cos(at.heading) + dz * Math.sin(at.heading);
    shift = -dx * Math.sin(at.heading) + dz * Math.cos(at.heading);
  }
  return { m: em, shift };
};

/**
 * The starting grid of a circuit (RF-SIM-10, RF-3D-03, criterio 7.2): on a calibrated circuit the boxes
 * painted on its mesh, measured offline by tools/assets/extract_grid.py into splines.json `grid` (the front
 * line of the pole box, metres from the finish line along the lap - positive when the start line is past
 * it -, the pitch between slots, the side of the pole and each column's centre across the road from the
 * centreline); elsewhere race-sim.json grid as before (poleBackMetres behind the line, gapMetres apart,
 * staggerMetres either side). Returns { source, poleM (where the pole car's centre sits, metres along
 * the lap), pitchM, columns [pole column, other column] (metres, + right of travel), fromCentre (columns
 * measured from the centreline: true on a calibrated mesh, including unpainted grids. The racing line can
 * run across a kerb, so using it as a grid axis can put a column off the asphalt), startLineM }. Cached per circuit object.
 */
export const gridOf = (circuit, splines = calibrated.splines || {}) => {
  if (gridCache.has(circuit)) return gridCache.get(circuit);
  const id = splineIdOf(circuit);
  const spline = id ? splines[id] : null;
  const g = spline?.grid;
  let grid;
  if (circuit.atlasId && circuit.atlasWidth > 0) {
    // All Atlas paint, including on banked ovals, is symmetric about the
    // mapped centreline. A grid relative to the racing line slid off it.
    const column = circuit.atlasWidth * 0.5 * atlasGrid.columnShareOfHalf;
    // The start stripe and the timing control can be separate. Keep
    // old saves on the grid that was painted on their own revision.
    const separation = atlasGrid.startBeforeFinishM[circuit.atlasId];
    const startLineM = circuit.pit?.atlas && separation ? -separation : 0;
    grid = {
      source: "atlas", poleM: startLineM - atlasGrid.frontLineM - GRID.carToFrontLineM,
      pitchM: atlasGrid.pitchM, fromCentre: true, startLineM, columns: [-column, column],
    };
  } else if (g && Number.isFinite(g.poleM) && g.slotPitchM > 0 && Number.isFinite(g.poleColumnM) && Number.isFinite(g.otherColumnM)) {
    // start-procedure.md §2: each box where it is painted (paintedOnEngine) - its own metre along the engine's lap
    // and the sideways gap between the measured spline and the engine's smoothed centreline there - so the column
    // measured from the spline lands on the paint. Before, the painted metres were scaled by the ratio of the two lap
    // lengths (boxes up to 4,7 m off along, Monaco) and the columns read from the engine's centreline (1,4-1,7 m off
    // across at Imola and Istanbul).
    const slots = Array.from({ length: Math.max(GRID.maxSlots, GRID.fitSlots) }, (_, slot) => {
      const at = paintedOnEngine(circuit, spline, g.poleM - slot * g.slotPitchM - GRID.carToFrontLineM);
      return { m: at.m, shift: at.shift };
    });
    const span = Math.max(1, GRID.fitSlots - 1);
    const poleM = slots[0].m;
    const pitchM = (slots[0].m - slots[span].m) / span;
    const measured = [g.poleColumnM, g.otherColumnM];
    grid = {
      source: "mesh",
      poleM,
      pitchM,
      columns: g.fit ? fitColumns(circuit, measured, poleM, pitchM, GRID.fitSlots) : measured,
      fromCentre: true,
      startLineM: paintedOnEngine(circuit, spline, Number.isFinite(g.startLineM) ? g.startLineM : g.poleM + GRID.startLineAheadM).m,
      slots,
    };
    if (g.fit) grid.measuredColumns = measured;
  } else {
    const poleM = -GRID.poleBackMetres;
    const pitchM = GRID.gapMetres;
    const columns = [-GRID.staggerMetres, GRID.staggerMetres];
    // RF-SIM-10 / RF-3D-03. Sepang has a measured straight but no usable
    // starting boxes. Keep the configured spacing and fit both columns as
    // a pair, so the engine, TV camera and standing cars share one axis.
    const fromCentre = Boolean(spline && trackDataFor(circuit).source === "mesh");
    grid = {
      source: "default", poleM, pitchM, fromCentre, startLineM: 0,
      columns: fromCentre ? fitColumns(circuit, columns, poleM, pitchM, GRID.fitSlots) : columns,
    };
  }
  gridCache.set(circuit, grid);
  return grid;
};

/**
 * The start line as a share of the lap (RF-SIM-10, RF-3D-03): on a circuit whose mesh grid was measured,
 * where the start line is painted (gridOf startLineM, often not the finish line at share 0); elsewhere
 * `fallback` (the view's procedural gantry share, broadcast.json scriptRig.gantry.lineShare).
 */
export const startLineShareOf = (circuit, fallback = 0) => {
  const g = gridOf(circuit);
  if (g.source !== "mesh" && g.source !== "atlas") return fallback;
  return (((g.startLineM / circuit.length) % 1) + 1) % 1;
};

/**
 * Grid slot `slot` (0 = pole) for the car that starts `gridNumber`-th (its parity picks the column, as it
 * always did): `P` the distance share of the car's centre (negative behind the finish line), `lat` the
 * engine's lateral off the racing line (stepRace sim.lat) and `axis` its distance from the centreline,
 * the two the view draws it with (on the grid by `axis`, once racing by `lat`, three/racingLine.js).
 */
export const gridSlotOf = (circuit, slot, gridNumber = slot + 1) => {
  const g = gridOf(circuit);
  const own = g.slots && g.slots[slot];
  const P = (own ? own.m : g.poleM - slot * g.pitchM) / circuit.length;
  const column = g.columns[gridNumber % 2 ? 0 : 1] + (own ? own.shift : 0);
  if (!g.fromCentre) return { P, lat: column, axis: column };
  // From the line's own offset (not clamped on its own: a line a few mm past the margin moved the car off its box).
  return { P, lat: column - lineAt(circuit, P, 0).line, axis: column };
};

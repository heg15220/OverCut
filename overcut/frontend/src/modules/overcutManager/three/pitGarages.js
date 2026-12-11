/**
 * PF-1 b (docs/manager/PISTA-FLUIDA.md §2 PF-1; RF-3D-03, RF-3D-05, RF-WKD-02, RNF-05, RNF-07): where each session car
 * stands in its garage, and the way it is rolled out to its box, from the garages measured on the circuit's mesh.
 *
 * The user (11/12/2026): "in the garage scene the cars go through the geometry" - a 2012 Ferrari in front of a pillar
 * and its team-mate inside the next garage, in its tyre stacks. Before, every car was drawn live-view.json
 * session.garageOffsetM (11.5 m) from the lane's line, nose out, at its engine box (the boxes spread evenly over the
 * row) and the second car garageBayM further on, whatever the mesh had there: closed shutters 8.4 m from the line
 * (Melbourne: the car inside the building), pillars, the next team's garage.
 *
 * Now, where tools/assets/pit_garages.mjs measured the row (data/pit-garages.json: the facade's distance from the lane
 * the view draws, and every open garage with the stretch deep enough for a car):
 *   inside  a car gets a measured open garage slot (each opening holds as many cars side by side as fit between its
 *           pillars with live-view.json garage.sideMarginM / gapM): nose out, frontInsetM inside the facade. The cars
 *           are matched to the slots in order along the row, nearest to their engine box (a monotone assignment);
 *   apron   a car left without one (closed garages, too few openings) stands parallel to the facade, apronGapM in
 *           front of it (clear of the working lane where the stops happen), the apron cars spread along the row so
 *           no two overlap (carLengthM + gapM apart);
 *   legacy  a circuit without a measured row (procedural lanes, the procedural scene whose open garage block runs
 *           from 5 to 16 m off the lane, three/trackScene.js) keeps the old pose.
 * The roll-out (sessions.json garage.exit.rollOutSec) follows a smooth path from that pose to the car's box on the
 * working lane: straight out of the garage first (exitStraightM past the facade), then a cubic turn onto the lane.
 *
 * Pure and cached per circuit and grid size: the same inputs draw the same picture (RNF-05).
 */

import PIT_GARAGES from "../data/pit-garages.json";
import LIVE_VIEW from "../data/balance/live-view.json";
import { laneGeometry } from "../engine/sim/pitLane";
import { pitLaneSideOffset, pitViewLaneOf, pitViewPoseAt, workingLaneOf } from "./pitLanePose";

const G = LIVE_VIEW.garage;
const SESSION = LIVE_VIEW.session;
const shift = (pose, metres) => ({ ...pose, x: pose.x - Math.sin(pose.heading) * metres, y: pose.y + Math.cos(pose.heading) * metres });
const hasLane = (circuit) => Boolean(circuit && circuit.pit && Array.isArray(circuit.pit.path) && circuit.pit.path.length > 1);
// The lane the garages were measured from (the drawn lane before its shift off the walls, pitLanePose laneRoomOf).
const baseLaneOf = (circuit) => pitViewLaneOf(circuit, undefined, { room: false });

/** The measured garage row of a circuit (data/pit-garages.json), or null: no measure, another lane, not a mesh lane. */
export const garageMeasureOf = (circuit) => {
  if (!hasLane(circuit) || circuit.pit.source !== "mesh") return null;
  const id = circuit.splineId;
  const measured = id ? PIT_GARAGES.circuits[id] : null;
  const lane = pitViewLaneOf(circuit);
  if (!measured || !lane || !Number.isFinite(measured.facadeM)) return null;
  // A facade that is not one (nothing met: 45 m; the far side of a paddock) or too close for a car to stand in front.
  if (measured.facadeM < G.minFacadeM || measured.facadeM > G.maxFacadeM) return null;
  if (Math.abs(measured.laneTotal - lane.total) > G.laneTolM) return null;
  return measured;
};

/** The car slots of the measured open garages, along the row: [{s, depthM, opening}] (s: the car's centre, lane metres). */
export const garageSlotsOf = (measured) => {
  const slots = [];
  (measured ? measured.openings : []).forEach((o, opening) => {
    // fromS..toS are metre samples: the clear stretch reaches half a metre beyond each.
    const width = o.toS - o.fromS + 1 - 2 * G.sideMarginM;
    const n = Math.max(0, Math.floor((width + G.gapM) / (G.carWidthM + G.gapM)));
    if (!n) return;
    const used = n * G.carWidthM + (n - 1) * G.gapM;
    const first = o.fromS - 0.5 + G.sideMarginM + (width - used) / 2 + G.carWidthM / 2;
    for (let k = 0; k < n; k += 1) slots.push({ s: first + k * (G.carWidthM + G.gapM), depthM: o.depthM, opening });
  });
  return slots.sort((a, b) => a.s - b.s);
};

/**
 * Cars matched in order to slots: each car takes a slot or none (cost `skip`), the slots in increasing order, so the
 * team order along the row is kept; most cars inside first, then the least distance to their targets. Returns the
 * slot index per car (-1: none).
 */
const matchInOrder = (targets, slots, skip) => {
  const n = targets.length;
  const m = slots.length;
  const INF = 1e18;
  const cost = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(INF));
  const how = Array.from({ length: n + 1 }, () => new Int8Array(m + 1));
  for (let j = 0; j <= m; j += 1) cost[0][j] = 0;
  for (let i = 1; i <= n; i += 1) {
    cost[i][0] = cost[i - 1][0] + skip;
    how[i][0] = 1;
    for (let j = 1; j <= m; j += 1) {
      const leave = cost[i][j - 1]; // slot j unused
      const out = cost[i - 1][j] + skip; // car i on the apron
      const take = cost[i - 1][j - 1] + Math.abs(slots[j - 1].s - targets[i - 1]);
      if (take <= out && take <= leave) {
        cost[i][j] = take;
        how[i][j] = 2;
      } else if (out <= leave) {
        cost[i][j] = out;
        how[i][j] = 1;
      } else {
        cost[i][j] = leave;
        how[i][j] = 0;
      }
    }
  }
  const pick = new Array(n).fill(-1);
  let i = n;
  let j = m;
  while (i > 0) {
    const h = how[i][j];
    if (h === 2) {
      pick[i - 1] = j - 1;
      i -= 1;
      j -= 1;
    } else if (h === 1) i -= 1;
    else j -= 1;
  }
  return pick;
};

/** Positions along the row at least `gap` apart, each as near its target as that allows (pool adjacent violators). */
const spread = (unsorted, gap, lo, hi) => {
  if (!unsorted.length) return [];
  // In order along the row (stable), answered in the callers' order.
  const order = unsorted.map((t, i) => i).sort((a, b) => unsorted[a] - unsorted[b] || a - b);
  const sorted = spreadSorted(order.map((i) => unsorted[i]), gap, lo, hi);
  const out = new Array(unsorted.length);
  order.forEach((i, k) => {
    out[i] = sorted[k];
  });
  return out;
};

const spreadSorted = (targets, gap, lo, hi) => {
  // Shift out the spacing, pool into blocks whose mean keeps them in order, shift back.
  const shifted = targets.map((t, k) => t - k * gap);
  const blocks = [];
  shifted.forEach((v) => {
    blocks.push({ sum: v, count: 1 });
    while (blocks.length > 1 && blocks[blocks.length - 2].sum / blocks[blocks.length - 2].count > blocks[blocks.length - 1].sum / blocks[blocks.length - 1].count) {
      const last = blocks.pop();
      blocks[blocks.length - 1].sum += last.sum;
      blocks[blocks.length - 1].count += last.count;
    }
  });
  const out = [];
  blocks.forEach((b) => {
    for (let k = 0; k < b.count; k += 1) out.push(b.sum / b.count);
  });
  const placed = out.map((v, k) => v + k * gap);
  // Inside the row: the whole group moved in if it runs past an end (never closer than `gap`).
  const over = Math.max(0, placed[placed.length - 1] - hi);
  const under = Math.max(0, lo - placed[0]);
  return placed.map((v) => v - over + under);
};

const layoutCache = new WeakMap();

/**
 * The garage layout of a session with `teams` teams of up to `bays` cars (team k's box share k / (teams − 1), as
 * SessionLive gives boxSlot): per car index team × bays + bay, { kind: "inside" | "apron" | "legacy", s }.
 */
export const garageLayoutOf = (circuit, teams, bays = 2) => {
  if (!hasLane(circuit)) return null;
  const key = `${teams}|${bays}`;
  let known = layoutCache.get(circuit);
  if (!known) {
    known = new Map();
    layoutCache.set(circuit, known);
  }
  if (known.has(key)) return known.get(key);
  const geo = laneGeometry(circuit);
  const boxOf = (k) => geo.slotFrom + (geo.slotTo - geo.slotFrom) * (teams > 1 ? k / (teams - 1) : 0.5);
  const measured = garageMeasureOf(circuit);
  const cars = [];
  for (let k = 0; k < teams; k += 1) for (let b = 0; b < bays; b += 1) cars.push({ team: k, bay: b, box: boxOf(k) });
  let layout;
  if (!measured) {
    // Nose out side by side: never closer along the row than a car's width and the gap (twenty teams on Silverstone
    // 1997-2009's 127 m of boxes put a team's second car on the next team's first).
    const placed = spread(cars.map((c) => c.box + c.bay * SESSION.garageBayM), G.carWidthM + G.gapM, geo.slotFrom, Math.max(geo.slotTo, geo.slotFrom + cars.length * (G.carWidthM + G.gapM)));
    layout = cars.map((c, i) => ({ kind: "legacy", s: placed[i] }));
  } else {
    const slots = garageSlotsOf(measured);
    // The team's cars side by side around its box.
    const targets = cars.map((c) => c.box + (c.bay - (bays - 1) / 2) * (G.carWidthM + G.gapM));
    const pick = matchInOrder(targets, slots, measured.facadeM * 1e3 + 1e4);
    layout = cars.map((c, i) => (pick[i] >= 0 ? { kind: "inside", s: slots[pick[i]].s } : { kind: "apron", s: targets[i] }));
    // The apron cars along the row, a car's length and the gap apart, inside the measured stretch.
    const apron = layout.map((p, i) => ({ p, i })).filter(({ p }) => p.kind === "apron");
    const half = G.carLengthM / 2;
    const placed = spread(apron.map(({ p }) => p.s), G.carLengthM + G.gapM, measured.fromS ?? geo.slotFrom, measured.toS ?? geo.slotTo);
    apron.forEach(({ p }, k) => {
      p.s = Math.min(Math.max(placed[k], half), Math.max(half, pitViewLaneOf(circuit).total - half));
    });
  }
  separate(circuit, measured, layout);
  known.set(key, layout);
  return layout;
};

/** A car's footprint corners at `pose`, grown by `pad` (length along its heading). */
const footprintOf = (pose, pad) => {
  const hl = G.carLengthM / 2 + pad;
  const hw = G.carWidthM / 2 + pad;
  const c = Math.cos(pose.heading);
  const s = Math.sin(pose.heading);
  return [
    [hl, hw],
    [hl, -hw],
    [-hl, -hw],
    [-hl, hw],
  ].map(([a, b]) => ({ x: pose.x + c * a - s * b, y: pose.y + s * a + c * b }));
};

/** Separating-axis test of two convex quads. */
const quadsOverlap = (A, B) => {
  for (const poly of [A, B]) {
    for (let k = 0; k < 4; k += 1) {
      const p = poly[k];
      const q = poly[(k + 1) % 4];
      const ax = -(q.y - p.y);
      const ay = q.x - p.x;
      let a0 = Infinity;
      let a1 = -Infinity;
      let b0 = Infinity;
      let b1 = -Infinity;
      A.forEach((v) => {
        const d = v.x * ax + v.y * ay;
        a0 = Math.min(a0, d);
        a1 = Math.max(a1, d);
      });
      B.forEach((v) => {
        const d = v.x * ax + v.y * ay;
        b0 = Math.min(b0, d);
        b1 = Math.max(b1, d);
      });
      if (a1 <= b0 || b1 <= a0) return false;
    }
  }
  return true;
};

/**
 * Along a bend the row's metres are not the cars' distance (Monza's first box, where the lane still turns 12° in 7 m):
 * the movable cars (apron, legacy), in order along the row, are moved on half a metre at a time until their footprint
 * (with half the gap around it) clears every car already placed. Inside cars keep their slot.
 */
const separate = (circuit, measured, layout) => {
  const total = pitViewLaneOf(circuit).total;
  const order = layout.map((p, i) => i).sort((a, b) => layout[a].s - layout[b].s || a - b);
  const placed = [];
  order.forEach((i) => {
    const place = layout[i];
    // An inside car its slot cannot take (a bend in the row turning two noses into each other) goes to the apron.
    if (place.kind === "inside" && placed.some((other) => quadsOverlap(footprintOf(poseOfPlace(circuit, measured, place), G.gapM / 2), other))) place.kind = "apron";
    const movable = place.kind !== "inside";
    for (let guard = 0; guard < 200; guard += 1) {
      const mine = footprintOf(poseOfPlace(circuit, measured, place), G.gapM / 2);
      if (!movable || !placed.some((other) => quadsOverlap(mine, other)) || place.s >= total - G.carLengthM / 2) break;
      place.s += 0.5;
    }
    placed.push(footprintOf(poseOfPlace(circuit, measured, place), G.gapM / 2));
  });
};

/**
 * The row's heading at `s`: from the measured lane's points rowSpanM either side (the garages stand square to the row,
 * not to the few-decimetre wiggle of an automatic lane).
 */
const rowHeadingAt = (circuit, s) => {
  const lane = baseLaneOf(circuit);
  const a = pitViewPoseAt(circuit, s - G.rowSpanM, lane);
  const b = pitViewPoseAt(circuit, s + G.rowSpanM, lane);
  return Math.atan2(b.y - a.y, b.x - a.x);
};

/** The pose of a layout place: inside a garage nose out, along the facade, or the legacy pose. */
const poseOfPlace = (circuit, measured, place) => {
  const side = circuit.pit?.side ?? (circuit.clockwise ? 1 : -1);
  const sideSign = side < 0 ? -1 : 1;
  if (place.kind === "legacy" || !measured) {
    const lane = pitViewPoseAt(circuit, place.s);
    const pose = shift(lane, sideSign * SESSION.garageOffsetM);
    return { x: pose.x, y: pose.y, heading: pose.heading - sideSign * (Math.PI / 2), kind: "legacy", s: place.s, offset: SESSION.garageOffsetM };
  }
  const lane = { ...pitViewPoseAt(circuit, place.s, baseLaneOf(circuit)), heading: rowHeadingAt(circuit, place.s) };
  if (place.kind === "inside") {
    const offset = measured.facadeM + G.frontInsetM + G.carLengthM / 2;
    const pose = shift(lane, sideSign * offset);
    return { x: pose.x, y: pose.y, heading: pose.heading - sideSign * (Math.PI / 2), kind: "inside", s: place.s, offset };
  }
  const offset = measured.facadeM - G.apronGapM - G.carWidthM / 2;
  const pose = shift(lane, sideSign * offset);
  return { x: pose.x, y: pose.y, heading: pose.heading, kind: "apron", s: place.s, offset };
};

/** The view car's place in its session's layout (car: boxSlot, garageBay, teamCount, garageBays). */
const placeOf = (circuit, car) => {
  if (!(car.teamCount >= 1)) return null;
  const teams = Math.round(car.teamCount);
  const bays = Math.max(2, Math.round(car.garageBays || 2));
  const team = teams > 1 ? Math.round((Number.isFinite(car.boxSlot) ? car.boxSlot : 0.5) * (teams - 1)) : 0;
  const layout = garageLayoutOf(circuit, teams, bays);
  return layout ? layout[team * bays + Math.min(bays - 1, Math.max(0, car.garageBay || 0))] : null;
};

/**
 * Where `car` stands in its garage: { x, y, heading, kind, s }. Without a layout (no team count, no measure) the
 * legacy pose at `fallbackS` (its engine box): SESSION.garageOffsetM to the garage side, nose out.
 */
export const garagePoseOf = (circuit, car, fallbackS) => {
  const place = placeOf(circuit, car);
  if (!place) return poseOfPlace(circuit, null, { kind: "legacy", s: fallbackS + (car.garageBay || 0) * SESSION.garageBayM });
  return poseOfPlace(circuit, place.kind !== "legacy" ? garageMeasureOf(circuit) : null, place);
};

const hermite = (p0, t0, p1, t1, u) => {
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return { x: h00 * p0.x + h10 * t0.x + h01 * p1.x + h11 * t1.x, y: h00 * p0.y + h10 * t0.y + h01 * p1.y + h11 * t1.y };
};

const rollCache = new WeakMap();

/**
 * The roll-out path of `car` from its garage to its box on the lane (`box`: the lane pose the session view puts a car
 * stopping at its box, sessionClock lanePose), as points every ~0.25 m with their arc length: straight out of the
 * garage (inside: until exitStraightM past the facade) and a cubic onto the box's heading.
 */
const rollPathOf = (circuit, car, garage, box) => {
  let perCircuit = rollCache.get(circuit);
  if (!perCircuit) {
    perCircuit = new Map();
    rollCache.set(circuit, perCircuit);
  }
  const key = `${garage.x.toFixed(3)}|${garage.y.toFixed(3)}|${box.x.toFixed(3)}|${box.y.toFixed(3)}`;
  if (perCircuit.has(key)) return perCircuit.get(key);
  const pts = [];
  const fx = Math.cos(garage.heading);
  const fy = Math.sin(garage.heading);
  let start = { x: garage.x, y: garage.y };
  if (garage.kind === "inside") {
    const measured = garageMeasureOf(circuit);
    // Out until the car's tail is exitStraightM past the facade.
    const out = Math.max(0, garage.offset - (measured.facadeM - G.exitStraightM - G.carLengthM / 2));
    const steps = Math.max(1, Math.ceil(out / 0.25));
    for (let k = 0; k <= steps; k += 1) pts.push({ x: garage.x + fx * (out * k) / steps, y: garage.y + fy * (out * k) / steps });
    start = pts[pts.length - 1];
    pts.pop();
  }
  const chord = Math.hypot(box.x - start.x, box.y - start.y);
  const reach = Math.max(1, chord);
  const t0 = { x: fx * reach, y: fy * reach };
  const t1 = { x: Math.cos(box.heading) * reach, y: Math.sin(box.heading) * reach };
  const steps = Math.max(2, Math.ceil(chord / 0.25));
  for (let k = 0; k <= steps; k += 1) pts.push(hermite(start, t0, box, t1, k / steps));
  const along = [0];
  for (let k = 1; k < pts.length; k += 1) along.push(along[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y));
  const path = { pts, along, total: along[along.length - 1] };
  perCircuit.set(key, path);
  return path;
};

/**
 * The pose of `car` `u` (0..1, already eased) of the way along its roll-out from `garage` to `box`; the heading is the
 * path's (pushed back in, u running down, the car keeps facing out).
 */
export const rollOutPoseAt = (circuit, car, garage, box, u) => {
  const path = rollPathOf(circuit, car, garage, box);
  const target = Math.max(0, Math.min(1, u)) * path.total;
  let k = 1;
  while (k < path.pts.length - 1 && path.along[k] < target) k += 1;
  const a = path.pts[k - 1];
  const b = path.pts[k];
  const span = path.along[k] - path.along[k - 1] || 1;
  const t = Math.max(0, Math.min(1, (target - path.along[k - 1]) / span));
  const heading = path.total < 1e-6 ? box.heading : Math.atan2(b.y - a.y, b.x - a.x);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, heading };
};

export { pitLaneSideOffset, workingLaneOf };

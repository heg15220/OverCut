/**
 * The view's safety pass against overlapping cars (F1M24-GAMEPLAY §2.9 no-overlap-view, CAM-3;
 * RF-SIM-07, RF-3D-04, RNF-07).
 *
 * The step race keeps the cars' boxes apart (engine/sim/lateral.js, SIM-2); the view draws them
 * between two engine steps and on the racing line, and must never show two silhouettes inside
 * one another. Every frame Race3D hands over the cars on the road with their position and
 * heading; for each pair closer than a car's diagonal the oriented boxes of the era (width and
 * length from race-physics.json lateral.eras - what the engine guarantees - or the model's spec
 * when the season has no era) are tested with separating axes. Boxes that sink into each other by
 * more than broadcast.json viewSafety.overlap.toleranceMetres are pulled apart along the axis of
 * least penetration: the car behind moves away from the car ahead - back when they are nose to
 * tail, sideways (up to lateral.clearanceMetres between the flanks) when they are side by side -
 * never by more than maxPushMetres in a frame, in `passes` rounds so a third car is not pushed
 * into. Nothing here is kept between frames and nothing goes back to the engine (RNF-05): the
 * pass only moves what is drawn.
 *
 * Every pair that needed a correction is counted (viewOverlapStats): the counter is there to see
 * engine bugs, not to hide them (viewOverlap2024/1988.test.js run the 64 races of SIM-2).
 */

import { critDampStep } from "./damping";
import broadcast from "../data/balance/broadcast.json";
import raceSim from "../data/balance/race-sim.json";
import { LATERAL, lateralSpecFor } from "../engine/sim/lateral";

const OVERLAP = broadcast.viewSafety.overlap;
export const QUICK_REPLAY = broadcast.viewSafety.quickReplay;

// RF-3D-04. Keep resolving penetration at impact, but don't add an
// artificial gap between the two cars for that sample (live or replay).
export const touchingAt = (events, time, a, b) => events?.some((event) =>
  event.type === "impact" && event.kind === "car" &&
  time >= event.t && time - event.t < raceSim.step.dt &&
  ((event.carId === a && event.other === b) || (event.carId === b && event.other === a))
);

/** Width and length of the era's box (race-physics.json), the model's spec without an era, and the pass settings. */
export const boxSpecFor = (year, spec = null) => {
  const era = Number.isFinite(year) ? lateralSpecFor(year) : null;
  const width = era?.carWidth ?? (spec && Number.isFinite(spec.width) ? spec.width : null);
  const length = era?.carLength ?? (spec && Number.isFinite(spec.length) ? spec.length : null);
  return { width, length, clearance: LATERAL.clearanceMetres, tolerance: OVERLAP.toleranceMetres, maxPush: OVERLAP.maxPushMetres, passes: OVERLAP.passes };
};

/** Forward (cos, sin) and to the right of travel (-sin, cos), in the view's x/z plane. */
const axesOf = (heading) => {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  return [{ x: c, z: s }, { x: -s, z: c }];
};

/**
 * How far two oriented boxes sink into each other (separating axes): { depth, axis } - the
 * smallest overlap of their projections over the four axes (≤ 0 when they are apart) and that
 * axis. `a`/`b` are { x, z, heading }.
 */
export const boxPenetration = (a, b, width, length) => {
  const hl = length / 2;
  const hw = width / 2;
  const axA = axesOf(a.heading);
  const axB = axesOf(b.heading);
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const radius = (axis, axes) => hl * Math.abs(axes[0].x * axis.x + axes[0].z * axis.z) + hw * Math.abs(axes[1].x * axis.x + axes[1].z * axis.z);
  let depth = Infinity;
  let best = axA[0];
  for (const axis of [axA[0], axA[1], axB[0], axB[1]]) {
    const overlap = radius(axis, axA) + radius(axis, axB) - Math.abs(dx * axis.x + dz * axis.z);
    if (overlap < depth) {
      depth = overlap;
      best = axis;
    }
  }
  return { depth, axis: best };
};

/**
 * One frame of the pass. `cars`: [{ id, x, z, heading, along?, road? }] - the cars on the road only (not
 * in the pit lane, parked, in a garage or gone); `along`, metres along the lap, orders them; `heading` the yaw the
 * car is drawn with (Race3D entry.yaw, three/drawnYaw.js), so the boxes tested are the ones on screen.
 * `road` (start-procedure.md §1): { nx, nz, axis, lo, hi } - the road's right-hand normal at the car, its distance
 * from the centreline and the room it may be drawn in there (engine/trackData.js roadRoomAt): a sideways push never
 * takes the car's centre beyond it (before, a push of up to maxPushMetres put cars on the grass at the first corner);
 * what the road cannot give, the car makes up by dropping back along its heading.
 * Returns { fixes: Map(id → { dx, dz }), corrections, worst, after } - `corrections` the pairs that sank in, `worst` the deepest penetration before
 * the pass and `after` the deepest left after it (metres; negative when every pair is apart).
 */
export const overlapPass = (cars, box) => {
  const fixes = new Map();
  let corrections = 0;
  let worst = -Infinity;
  let after = -Infinity;
  const { width, length, clearance, tolerance, maxPush } = box;
  const passes = Math.max(1, box.passes || 1);
  if (!(width > 0) || !(length > 0) || cars.length < 2) return { fixes, corrections, worst, after };
  const reach = Math.hypot(length, width);
  // Leader first: by the order on the road (`along`, metres) when the view gives it, else as handed over.
  const at = cars.map((car, index) => ({ id: car.id, x: car.x, z: car.z, heading: car.heading, along: Number.isFinite(car.along) ? car.along : -index, index, road: car.road && Number.isFinite(car.road.axis) ? { ...car.road } : null }));
  // A push (dx, dz) cut to the road's room across it (the part along the road is kept).
  const onRoad = (me, dx, dz) => {
    const road = me.road;
    if (!road) return [dx, dz];
    const across = dx * road.nx + dz * road.nz;
    const want = road.axis + across;
    const kept = Math.max(Math.min(road.lo, road.axis), Math.min(Math.max(road.hi, road.axis), want));
    const cut = want - kept;
    road.axis = kept;
    return [dx - cut * road.nx, dz - cut * road.nz];
  };
  at.sort((p, q) => q.along - p.along || p.index - q.index);
  const sunkInto = (me, k) => {
    for (let a = 0; a < k; a += 1) {
      const dx = me.x - at[a].x;
      const dz = me.z - at[a].z;
      if (dx * dx + dz * dz <= reach * reach && boxPenetration(at[a], me, width, length).depth > tolerance) return true;
    }
    return false;
  };
  // Front to back: a car only ever moves away from the cars ahead of it, which are already where
  // they will be drawn, so the pushes run back through a queue instead of to and fro.
  for (let k = 1; k < at.length; k += 1) {
    const me = at[k];
    for (let round = 0; round < passes; round += 1) {
      let moved = false;
      for (let a = 0; a < k; a += 1) {
        const ahead = at[a];
        const dx = me.x - ahead.x;
        const dz = me.z - ahead.z;
        if (dx * dx + dz * dz > reach * reach) continue;
        const { depth, axis } = boxPenetration(ahead, me, width, length);
        if (round === 0 && depth > worst) worst = depth;
        if (depth <= tolerance) continue;
        if (round === 0) corrections += 1;
        const [fwd, side] = axesOf(ahead.heading);
        const sideways = Math.abs(axis.x * side.x + axis.z * side.z) > Math.abs(axis.x * fwd.x + axis.z * fwd.z);
        const sign = dx * axis.x + dz * axis.z >= 0 ? 1 : -1;
        const gap = sideways && !touchingAt(box.incidents, box.time, me.id, ahead.id) ? clearance : 0;
        const push = Math.min(maxPush, depth + gap) * sign;
        const [px, pz] = onRoad(me, axis.x * push, axis.z * push);
        me.x += px;
        me.z += pz;
        if (Math.abs(px) + Math.abs(pz) > 1e-6) moved = true;
      }
      if (!moved) break;
    }
    // Squeezed between two cars ahead (a push off one is a push into the other): it drops back
    // along its own heading, from where it was, until it is clear of all of them.
    if (sunkInto(me, k)) {
      const [own] = axesOf(me.heading);
      const ox = cars[me.index].x;
      const oz = cars[me.index].z;
      const step = Math.max(0.05, tolerance);
      // A car dropped back itself may stand right behind: keep looking up to three lengths back, and if nothing is
      // clear, take the place that sinks least (start-procedure.md §1: the first-corner jam three and four wide).
      let best = { back: 0, depth: Infinity };
      for (let back = step; back <= 3 * length + 1e-9; back += step) {
        me.x = ox - own.x * back;
        me.z = oz - own.z * back;
        if (!sunkInto(me, k)) {
          best = null;
          break;
        }
        let deepest = -Infinity;
        for (let a = 0; a < k; a += 1) deepest = Math.max(deepest, boxPenetration(at[a], me, width, length).depth);
        if (deepest < best.depth) best = { back, depth: deepest };
      }
      if (best) {
        me.x = ox - own.x * best.back;
        me.z = oz - own.z * best.back;
      }
      if (me.road) me.road.axis = cars[me.index].road.axis - (own.x * me.road.nx + own.z * me.road.nz) * Math.hypot(me.x - ox, me.z - oz);
    }
  }
  at.sort((p, q) => p.index - q.index);
  for (let i = 0; i < at.length; i += 1) {
    const { x, z } = cars[i];
    if (at[i].x !== x || at[i].z !== z) fixes.set(at[i].id, { dx: at[i].x - x, dz: at[i].z - z });
    for (let j = i + 1; j < at.length; j += 1) {
      const dx = at[j].x - at[i].x;
      const dz = at[j].z - at[i].z;
      if (dx * dx + dz * dz > reach * reach) continue;
      const { depth } = boxPenetration(at[i], at[j], width, length);
      if (depth > after) after = depth;
    }
  }
  return { fixes, corrections, worst, after };
};

/**
 * The quick replay's pull-out of a wake (broadcast.json viewSafety.quickReplay): `ordered` the cars on screen, leader
 * first, each { car: { id }, pose, metres } (metres along the race). A car with no lateral of its own (the quick replay;
 * the step race places cars sideways itself, pose.lateral) less than wakeMetres behind the car ahead pulls
 * pullOutMetres to the side with more road. Never a car standing in its grid slot, parked, in a garage or in the pit
 * lane, nor behind one (start-procedure.md §2: before the lights every car of the step race is drawn from its grid
 * slot without a lateral, 8 m behind the next, and the whole field but the pole stood 2,3 m to the right of its
 * painted box). Returns Map(id → metres, + right of travel). Pure.
 */
export const wakePullOuts = (ordered, quick = QUICK_REPLAY) => {
  const targets = new Map();
  const still = (pose) => pose.onGrid || pose.parked || pose.garage || pose.inPit || pose.stopped;
  ordered.forEach((item, index) => {
    const ahead = ordered[index - 1];
    let target = 0;
    if (item.pose.lateral === undefined && ahead && !still(item.pose) && !still(ahead.pose) && ahead.metres - item.metres < quick.wakeMetres) {
      // Pull to whichever side has more road.
      const room = ahead.pose.lineOffset ?? 0;
      target = room > 0 ? -quick.pullOutMetres : quick.pullOutMetres;
    }
    targets.set(item.car.id, target);
  });
  return targets;
};

/**
 * PISTA-FLUIDA PF-4 (a) (RF-3D-04, RNF-02; broadcast.json viewSafety.overlap.smoothRateMps): the safety pass with a memory
 * between frames, as Race3D runs it. Each frame the pass says how far each car must be moved (overlapPass); what is drawn
 * moves towards that at most `rate` m/s - when the push comes and when it goes - instead of appearing and vanishing in one
 * frame (a jump on screen, up to 1,8 m in a fight). A car with no push and none left is not kept. `frame(cars, box, dt)`
 * returns Map(id → { dx, dz }) like overlapPass's fixes; `stats` counts frames, corrections and the push still owed. View
 * only (RNF-05).
 */
export const createSafetyPass = (rate = OVERLAP.smoothRateMps, omega = OVERLAP.smoothOmega, maxOwed = OVERLAP.maxOwedMetres ?? Infinity) => {
  const shown = new Map();
  const stats = { frames: 0, corrections: 0, owedFrames: 0, worstOwed: 0 };
  const pass = {
    stats,
    // The stateless pass's own result of the last frame (Race3D counts it, countOverlap).
    last: null,
    frame: (cars, box, dt) => {
      const result = overlapPass(cars, box);
      pass.last = result;
      stats.frames += 1;
      stats.corrections += result.corrections;
      const out = new Map();
      const smooth = Number.isFinite(rate) && rate > 0 && dt !== null && dt >= 0;
      const present = new Set();
      cars.forEach((car) => {
        present.add(car.id);
        const want = result.fixes.get(car.id) || { dx: 0, dz: 0 };
        let now;
        if (!smooth) now = { dx: want.dx, dz: want.dz, vx: 0, vz: 0 };
        else if (!shown.has(car.id) && !result.fixes.has(car.id)) return;
        else {
          // A critically damped spring towards the push this frame asks for, its speed within `rate`: the push comes and
          // goes with a continuous speed (no kink on screen either).
          const was = shown.get(car.id) || { dx: 0, dz: 0, vx: 0, vz: 0 };
          // Semi-implicit Euler oscillates at long frame intervals (notably
          // 50 ms at 18 rad/s). Limit both displacement and final velocity.
          const x = critDampStep(was.dx, was.vx, want.dx, omega, dt);
          const z = critDampStep(was.dz, was.vz, want.dz, omega, dt);
          const dx = x.x - was.dx;
          const dz = z.x - was.dz;
          const distance = Math.hypot(dx, dz);
          const speed = Math.hypot(x.v, z.v);
          const kPos = distance > rate * dt ? rate * dt / distance : 1;
          const kVel = speed > rate ? rate / speed : 1;
          now = { dx: was.dx + kPos * dx, dz: was.dz + kPos * dz, vx: x.v * kVel, vz: z.v * kVel };
          // PF-4 ronda 3: the spring never owes more than maxOwedMetres of a push (two cars never drawn inside each other).
          const gap = Math.hypot(want.dx - now.dx, want.dz - now.dz);
          if (Number.isFinite(maxOwed) && gap > maxOwed) {
            const k = 1 - maxOwed / gap;
            now.dx += (want.dx - now.dx) * k;
            now.dz += (want.dz - now.dz) * k;
            // Keep the remaining velocity proportional to the residual.
            // A large forced correction would otherwise slingshot past it.
            now.vx *= 1 - k;
            now.vz *= 1 - k;
          }
          const owed = Math.hypot(want.dx - now.dx, want.dz - now.dz);
          if (owed > box.tolerance) {
            stats.owedFrames += 1;
            if (owed > stats.worstOwed) stats.worstOwed = owed;
          }
        }
        if (Math.abs(now.dx) + Math.abs(now.dz) + Math.abs(now.vx) + Math.abs(now.vz) > 1e-6) {
          shown.set(car.id, now);
          out.set(car.id, { dx: now.dx, dz: now.dz });
        } else shown.delete(car.id);
      });
      shown.forEach((_, id) => {
        if (!present.has(id)) shown.delete(id);
      });
      return out;
    },
    reset: () => shown.clear(),
  };
  return pass;
};

const stats = { frames: 0, corrections: 0, worst: -Infinity };

/** Count one frame's corrections (development counter, F1M24-GAMEPLAY §2.9). */
export const countOverlap = (result) => {
  stats.frames += 1;
  stats.corrections += result.corrections;
  if (result.worst > stats.worst) stats.worst = result.worst;
  return stats;
};

/** The counter so far: frames checked, pairs corrected, the deepest penetration seen. */
export const viewOverlapStats = () => ({ ...stats });
export const resetViewOverlapStats = () => {
  stats.frames = 0;
  stats.corrections = 0;
  stats.worst = -Infinity;
};

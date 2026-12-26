/**
 * Test helper for the start as the live view draws it (docs/manager/validation/circuits/start-procedure.md §1;
 * RF-3D-03, RF-3D-04, RF-SIM-01, RF-SIM-07, RNF-05, criterio 7.2).
 *
 * engine/sim/lateralWatch.js `drawn` places the cars at each engine step with positionAt. The live view does more
 * between two steps: it runs the worker protocol (engine/worker/raceSession.js shots, raceClient.js mirror), reads
 * every car at the frame's race time with components/raceClock.js liveCarAt (Hermite progress, monotone lateral,
 * the grid slot until the first step), passes it through the continuity guard (createContinuity, live-view.json
 * continuity), puts it on the racing line (three/racingLine.js onRacingLine), turns it by its direction of travel
 * (Race3D.js: yaw eased towards atan2 of the motion) and finally through the safety pass (three/viewOverlap.js).
 * This walks the same chain headless at `fps` frames per race second and measures, per frame, the boxes of the era
 * where they are drawn:
 *
 *   pairs        pairs of cars on the road nearer than a box diagonal;
 *   sunk         pairs whose boxes sink into each other more than the pass tolerance before the pass, turned by the
 *                road's heading (`sunk`) or by the drawn yaw (`sunkYaw`), and after it (`sunkAfter`, road heading;
 *                `sunkAfterYaw`, drawn yaw: what is on screen); `worst*` the deepest (m); `yawDevDeg` the largest angle
 *                between the drawn yaw and the road's heading; `catchUps` the continuity guard's corrections;
 *   abreast      most cars within one car length of each other along the lap;
 *   offCentre    cars whose centre is drawn beyond the painted edge (wl/wr) after the pass (a kerb may allow it,
 *                OVERTAKE-AI §5.4.2); `offBody` whose whole body is (centre beyond the edge by more than half a car
 *                width) - on the grass; `offBodyRaw` the same before the pass.
 * `legacy` draws as Race3D did before start-procedure.md §1 (yaw towards the motion without a bound, the safety pass on the
 * road's heading and without the road's room), to measure the old view on the same races. Pure; nothing goes back to the engine.
 */

import { createRaceSession } from "../engine/worker/raceSession";
import { applyTick, mirrorOf } from "../engine/worker/raceClient";
import { weekendRaceArgs } from "../engine/career";
import { weekend } from "../engine/sim/simTestKit";
import { circuitFor } from "../engine/venue";
import { poseAt } from "../engine/trackGeometry";
import { roadRoomAt, trackDataFor } from "../engine/trackData";
import { createContinuity, liveCarAt } from "../components/raceClock";
import liveView from "../data/balance/live-view.json";
import { offRoadMotion, onRacingLine } from "./racingLine";
import { boxPenetration, boxSpecFor, overlapPass } from "./viewOverlap";
import { drawnYawTarget, drawnYawAtRest, engineYawOf } from "./drawnYaw";

const frac = (value) => value - Math.floor(value);
const unwrap = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Half widths at a share of the lap (linear between samples). */
const widthsAt = (circuit, data, share) => {
  const n = data.wl.length;
  const f = frac(share) * n;
  const i = Math.floor(f) % n;
  const j = (i + 1) % n;
  const k = f - Math.floor(f);
  return { wl: data.wl[i] + (data.wl[j] - data.wl[i]) * k, wr: data.wr[i] + (data.wr[j] - data.wr[i]) * k };
};

export const watchLiveStart = ({ year, teamId, seed, circuit: ref = null, context = null, seconds = 60, fps = 60, continuity = liveView.continuity, legacy = false }) => {
  const { career } = weekend({ year, teamId, seed, circuit: ref, context });
  const session = createRaceSession();
  const mirror = mirrorOf(session.handle({ type: "create", args: { ...weekendRaceArgs(career), preStart: { formation: "skip" } } }));
  const circuit = circuitFor(mirror.race, mirror.year);
  const lapRef = mirror.race.baseLap;
  const guard = createContinuity({ circuit, lapRef, config: continuity });
  const box = boxSpecFor(year);
  const data = trackDataFor(circuit);
  const yaw = new Map();
  const last = new Map();
  const seen = { circuit: circuit.splineId || circuit.id, frames: 0, pairs: 0, sunk: 0, sunkAfter: 0, sunkAfterYaw: 0, worstAfterYaw: -Infinity, yawDevDeg: 0, catchUps: 0, sunkYaw: 0, worst: -Infinity, worstAfter: -Infinity, worstYaw: -Infinity, abreast: 0, carFrames: 0, offCentre: 0, offBody: 0, offBodyRaw: 0, worstOff: -Infinity, example: null, sunkAfterYawIncident: 0, offBodyIncident: 0, exampleAfter: null };
  // Lights out at race time 0 (SIM-3: the procedure is shifted so it falls on a step boundary).
  let guardSteps = 0;
  while (!mirror.finished && mirror.clock <= 0 && guardSteps < 4000) {
    applyTick(mirror, session.handle({ type: "step", seconds: 0.5 }));
    guardSteps += 1;
  }
  const dt = 1 / fps;
  for (let frame = 1; frame * dt <= seconds; frame += 1) {
    const tau = frame * dt;
    while (!mirror.finished && mirror.clock < tau + 1) applyTick(mirror, session.handle({ type: "step", seconds: 0.5 }));
    guard.frame(tau, "live");
    const cars = [];
    mirror.cars.forEach((car) => {
      const raw = guard.pose(car, tau, liveCarAt(mirror, car, tau, circuit, lapRef));
      const pose = onRacingLine(circuit, raw);
      if (pose.gone || pose.inPit || pose.parked || pose.garage || pose.onGrid || !Number.isFinite(pose.progress)) return;
      const prev = last.get(car.id);
      let heading = yaw.has(car.id) ? yaw.get(car.id) : pose.heading;
      if (prev) {
        const travelled = Math.hypot(pose.x - prev.x, pose.y - prev.y);
        const motion = Math.atan2(pose.y - prev.y, pose.x - prev.x);
        if (travelled > 0.05 || !legacy) heading += (unwrap(heading, legacy ? motion : travelled > 0.05 ? drawnYawTarget(pose, motion) : drawnYawAtRest(pose, heading)) - heading) * Math.min(1, 1 - Math.exp(-14 * dt));
      }
      yaw.set(car.id, heading);
      const dev = Math.abs(Math.atan2(Math.sin(heading - pose.heading), Math.cos(heading - pose.heading))) * (180 / Math.PI);
      // INC-5: a spin is drawn at the engine's yaw (all the way round): the bound is for the cars racing.
      // PF-3 fix: nor a car pulling over to park (LIMP with the engine's own yaw, crash.js PH.PARK): drawnYaw.js draws it at
      // that yaw on purpose, with no slip cap, as it turns off into the run-off.
      if (!offRoadMotion(pose) && !engineYawOf(pose) && dev > seen.yawDevDeg) seen.yawDevDeg = dev;
      last.set(car.id, { x: pose.x, y: pose.y });
      const centre = poseAt(circuit, frac(pose.progress));
      const room = legacy ? null : roadRoomAt(circuit, pose.progress);
      const road = room ? { nx: -Math.sin(centre.heading), nz: Math.cos(centre.heading), axis: -(pose.x - centre.x) * Math.sin(centre.heading) + (pose.y - centre.y) * Math.cos(centre.heading), lo: room.lo, hi: room.hi } : null;
      cars.push({ id: car.id, incident: offRoadMotion(pose), motion: pose.motion, x: pose.x, z: pose.y, heading: pose.heading, yaw: heading, road, along: frac(pose.progress) * circuit.length, progress: pose.progress });
    });
    if (cars.length < 2) continue;
    seen.frames += 1;
    const reach = Math.hypot(box.length, box.width);
    // Before the pass: as handed over, with the road's heading and with the drawn yaw.
    for (let a = 0; a < cars.length; a += 1) {
      for (let b = a + 1; b < cars.length; b += 1) {
        const p = cars[a];
        const q = cars[b];
        if (Math.hypot(p.x - q.x, p.z - q.z) > reach) continue;
        seen.pairs += 1;
        const d = boxPenetration(p, q, box.width, box.length).depth;
        const dy = boxPenetration({ ...p, heading: p.yaw }, { ...q, heading: q.yaw }, box.width, box.length).depth;
        if (d > seen.worst) seen.worst = d;
        if (dy > seen.worstYaw) seen.worstYaw = dy;
        if (d > box.tolerance) {
          seen.sunk += 1;
          if (!seen.example) seen.example = `${seed} t=${tau.toFixed(2)} ${p.id}/${q.id} depth ${d.toFixed(2)}`;
        }
        if (dy > box.tolerance) seen.sunkYaw += 1;
      }
    }
    // As Race3D: the drawn yaw and the road's room (legacy: the road's heading, no room).
    const result = overlapPass(legacy ? cars : cars.map((car) => ({ ...car, heading: car.yaw })), box);
    if (result.after > seen.worstAfter) seen.worstAfter = result.after;
    const placed = cars.map((car) => {
      const fix = result.fixes.get(car.id);
      return fix ? { ...car, x: car.x + fix.dx, z: car.z + fix.dz } : car;
    });
    for (let a = 0; a < placed.length; a += 1) {
      for (let b = a + 1; b < placed.length; b += 1) {
        const p = placed[a];
        const q = placed[b];
        if (Math.hypot(p.x - q.x, p.z - q.z) > reach) continue;
        if (boxPenetration(p, q, box.width, box.length).depth > box.tolerance) seen.sunkAfter += 1;
        // On screen: where the pass left them, turned by the drawn yaw (Race3D object.rotation.y = -entry.yaw).
        const dy = boxPenetration({ ...p, heading: p.yaw }, { ...q, heading: q.yaw }, box.width, box.length).depth;
        if (dy > seen.worstAfterYaw) seen.worstAfterYaw = dy;
        if (dy > box.tolerance) {
          seen.sunkAfterYaw += 1;
          // INC-5: a car the engine has out of control (§3.1 motion 1-4, 6) is drawn at its own yaw and off the road;
          // the pair counts apart, the others are the view's own overlaps.
          if (p.incident || q.incident) seen.sunkAfterYawIncident += 1;
          else if (!seen.exampleAfter) seen.exampleAfter = `${seed} t=${tau.toFixed(2)} ${p.id}(${p.motion})/${q.id}(${q.motion}) depth ${dy.toFixed(2)}`;
        }
      }
    }
    // Abreast: most cars inside one car length along the lap.
    const along = placed.map((car) => car.along).sort((x, y) => x - y);
    for (let a = 0, b = 0; a < along.length; a += 1) {
      while (along[a] - along[b] > box.length) b += 1;
      seen.abreast = Math.max(seen.abreast, a - b + 1);
    }
    // Beyond the painted edge, where drawn, from the engine's own centreline: before the pass and after it.
    const beyondOf = (car) => {
      const share = frac(car.progress);
      const centre = poseAt(circuit, share);
      const axis = -(car.x - centre.x) * Math.sin(centre.heading) + (car.z - centre.y) * Math.cos(centre.heading);
      const { wl, wr } = widthsAt(circuit, data, share);
      return axis >= 0 ? axis - wr : -axis - wl;
    };
    cars.forEach((car) => {
      if (beyondOf(car) > box.width / 2) seen.offBodyRaw += 1;
    });
    placed.forEach((car) => {
      const beyond = beyondOf(car);
      seen.carFrames += 1;
      if (beyond > seen.worstOff) seen.worstOff = beyond;
      if (beyond > 0) seen.offCentre += 1;
      if (beyond > box.width / 2) {
        seen.offBody += 1;
        if (car.incident) seen.offBodyIncident += 1;
      }
    });
  }
  seen.catchUps = guard.stats.corrected;
  return { seen, mirror, circuit };
};

/** Sum of several watched starts (worst values kept, the first example). */
export const totalStarts = (runs) => {
  const out = {};
  runs.forEach(({ seen }) => {
    Object.entries(seen).forEach(([key, value]) => {
      if (typeof value === "string" || value === null) out[key] = out[key] ?? value;
      else if (key.startsWith("worst") || key === "abreast" || key === "yawDevDeg") out[key] = Math.max(out[key] ?? -Infinity, value);
      else out[key] = (out[key] ?? 0) + value;
    });
  });
  return out;
};

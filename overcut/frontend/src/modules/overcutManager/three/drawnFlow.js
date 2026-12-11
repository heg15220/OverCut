/**
 * PISTA-FLUIDA PF-4 (a) (petición del usuario del 11/12/2026: los coches van a «saltitos» en recta y en curva; RF-SIM-01,
 * RF-3D-04, RNF-02, RNF-05): how smoothly the live view draws a step race, measured headless at `fps` frames per race
 * second on the same chain as three/liveViewWatch.js and Race3D.js - the worker protocol (raceSession shots, raceClient
 * mirror), components/raceClock.js liveCarAt, the continuity guard, the racing line (three/racingLine.js), the drawn yaw
 * eased towards the motion (three/drawnYaw.js, Race3D's rate) and the safety pass (three/viewOverlap.js, with its memory
 * between frames as Race3D keeps it). Per car and frame, on the road, in green and in NORMAL motion, in the world frame of
 * what is drawn:
 *
 *   velocity      Δposition / Δt (m/s), and the acceleration vector from two of them, split along the motion (`acc`,
 *                 braking and traction) and across it (`latAcc`, cornering);
 *   jerk          |Δacceleration| / Δt (m/s³). A real car's is bounded (≈ 300 m/s³ at the hardest turn-in or brake
 *                 application); a frame over `stutterJerk` (1500 m/s³: 25 m/s² of change in a sixtieth of a second) is a
 *                 jump on screen - a `stutter`;
 *   yaw           the drawn heading's rate, and frames whose rate changes by more than `yawJump` rad/s in one frame;
 *   pass          frames where the safety pass moved the car by more than `pushJumpM` from where it moved it the frame
 *                 before (a push that comes and goes is a jump);
 *   sources       of the stutters: the engine's lateral (its second difference over three frames beyond `latSourceMps`),
 *                 the racing line's offset, the pass.
 *
 * Contexts: `straight` (the centreline turns less than `straightRadiusM`), `corner`, `fight` (a duel role, or another
 * car within a length and a half along and three metres across). Pure; nothing goes back to the engine.
 */

import { createRaceSession } from "../engine/worker/raceSession";
import { applyTick, mirrorOf } from "../engine/worker/raceClient";
import { weekendRaceArgs } from "../engine/career";
import { weekend } from "../engine/sim/simTestKit";
import { circuitFor } from "../engine/venue";
import { poseAt } from "../engine/trackGeometry";
import { lineAt } from "../engine/trackData";
import { createContinuity, liveCarAt } from "../components/raceClock";
import liveView from "../data/balance/live-view.json";
import { offRoadMotion, onRacingLine } from "./racingLine";
import * as viewOverlap from "./viewOverlap";
import { drawnYawTarget } from "./drawnYaw";

const frac = (value) => value - Math.floor(value);
const unwrap = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const FLOW_CONTEXTS = ["straight", "corner", "fight"];

const quantile = (list, q) => {
  if (!list.length) return 0;
  const sorted = Float64Array.from(list).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
};

const bucket = () => ({ frames: 0, stutters: 0, yawJumps: 0, pushJumps: 0, fromLateral: 0, fromLine: 0, fromPass: 0, fromClamp: 0, acc: [], latAcc: [], jerk: [], jerkLon: [], jerkLat: [], yawAcc: [] });

/** The centreline's curvature (1/m) at lap share `s`, over ±`m` metres. */
const curvatureAt = (circuit, s, m = 10) => {
  const a = poseAt(circuit, frac(s - m / circuit.length));
  const b = poseAt(circuit, frac(s + m / circuit.length));
  return Math.abs(Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading))) / (2 * m);
};

/**
 * Watch `seconds` of race from race time `from` (s after lights out) at `fps`. `options` overrides the thresholds.
 * Returns { contexts: {straight, corner, fight}, worst, circuit, mirror }.
 */
export const watchDrawnFlow = ({ year, teamId = null, seed, circuit: ref = null, context = null, from = 120, seconds = 60, fps = 60, continuity = liveView.continuity, options = {} }) => {
  const o = { stutterJerk: 1500, yawJump: 0.5, pushJumpM: 0.05, latSourceMps: 0.15, straightRadiusM: 600, ...options };
  const { career } = weekend({ year, teamId: teamId || undefined, seed, circuit: ref, context });
  const session = createRaceSession();
  const mirror = mirrorOf(session.handle({ type: "create", args: { ...weekendRaceArgs(career), preStart: { formation: "skip" } } }));
  const circuit = circuitFor(mirror.race, mirror.year);
  const lapRef = mirror.race.baseLap;
  const guard = createContinuity({ circuit, lapRef, config: continuity });
  const box = viewOverlap.boxSpecFor(year);
  // The pass with its memory (PF-4); a tree without it (the measure before PF-4) runs the stateless pass.
  const pass = viewOverlap.createSafetyPass ? viewOverlap.createSafetyPass(options.passRate) : { stats: {}, frame: (list, spec) => viewOverlap.overlapPass(list, spec).fixes };
  let guardSteps = 0;
  while (!mirror.finished && mirror.clock <= 0 && guardSteps < 4000) {
    applyTick(mirror, session.handle({ type: "step", seconds: 0.5 }));
    guardSteps += 1;
  }
  // To the window: the engine run ahead, the view's memory starts at `from`.
  while (!mirror.finished && mirror.clock < from) applyTick(mirror, session.handle({ type: "step", seconds: 1 }));
  const dt = 1 / fps;
  const per = new Map();
  const out = Object.fromEntries(FLOW_CONTEXTS.map((key) => [key, bucket()]));
  const worst = { jerk: 0, at: null };
  for (let frame = 0; frame * dt <= seconds; frame += 1) {
    const tau = from + frame * dt;
    while (!mirror.finished && mirror.clock < tau + 1) applyTick(mirror, session.handle({ type: "step", seconds: 0.5 }));
    guard.frame(tau, frame === 0 ? "seek" : "live");
    const green = !(mirror.safetyCarSpells || []).some((spell) => spell.from <= tau && (spell.to === null || spell.to === undefined || spell.to > tau));
    const cars = [];
    mirror.cars.forEach((car) => {
      const raw = guard.pose(car, tau, liveCarAt(mirror, car, tau, circuit, lapRef));
      const pose = onRacingLine(circuit, raw);
      if (pose.gone || pose.inPit || pose.parked || pose.garage || pose.onGrid || pose.finished || !Number.isFinite(pose.progress)) {
        per.delete(car.id);
        return;
      }
      cars.push({ car, pose, raw });
    });
    // Race3D's yaw: eased towards the direction of travel at rate 14/s, within the slip bound.
    cars.forEach((item) => {
      const memo = per.get(item.car.id);
      let yaw = memo ? memo.yaw : item.pose.heading;
      if (memo) {
        const travelled = Math.hypot(item.pose.x - memo.rx, item.pose.y - memo.ry);
        const motion = Math.atan2(item.pose.y - memo.ry, item.pose.x - memo.rx);
        if (travelled > 0.05) yaw += (unwrap(yaw, drawnYawTarget(item.pose, motion)) - yaw) * Math.min(1, 1 - Math.exp(-14 * dt));
      }
      item.yaw = yaw;
    });
    const fixes = pass.frame(cars.map(({ car, pose, yaw }) => ({ id: car.id, x: pose.x, z: pose.y, heading: yaw, along: frac(pose.progress) * circuit.length })), box, dt);
    cars.forEach((item) => {
      const { car, pose, yaw, raw } = item;
      const fix = fixes.get(car.id);
      const fx = fix ? fix.dx : 0;
      const fz = fix ? fix.dz : 0;
      const x = pose.x + fx;
      const z = pose.y + fz;
      const memo = per.get(car.id);
      const next = { x, z, rx: pose.x, ry: pose.y, yaw, fx, fz, lat: Number.isFinite(raw.lateral) ? raw.lateral : 0, line: Number.isFinite(pose.lineOffset) ? pose.lineOffset : 0, clamped: Number.isFinite(pose.lineOffset) && Math.abs(pose.lineOffset - lineAt(circuit, pose.progress, 0).line) > 1e-6, vx: null, vz: null, ax: null, az: null, yr: null, vlat: null, vline: null };
      next.trail = memo && memo.trail ? memo.trail.slice(-5) : [];
      next.trail.push(`${tau.toFixed(3)} x ${x.toFixed(3)} z ${z.toFixed(3)} p ${pose.progress.toFixed(6)} line ${next.line.toFixed(3)} lat ${next.lat.toFixed(3)} fix ${fx.toFixed(3)},${fz.toFixed(3)} h ${pose.heading.toFixed(4)} v ${Number.isFinite(pose.v) ? pose.v.toFixed(2) : "-"}`);
      if (memo) {
        next.vx = (x - memo.x) / dt;
        next.vz = (z - memo.z) / dt;
        next.yr = unwrap(memo.yaw, yaw) - memo.yaw;
        next.yr /= dt;
        next.vlat = (next.lat - memo.lat) / dt;
        next.vline = (next.line - memo.line) / dt;
        if (memo.vx !== null) {
          next.ax = (next.vx - memo.vx) / dt;
          next.az = (next.vz - memo.vz) / dt;
        }
        const normal = !offRoadMotion(pose) && !(Number.isFinite(pose.motion) && pose.motion !== 0) && green;
        if (normal && memo.ax !== null && next.ax !== null && memo.yr !== null) {
          const near = cars.some((other) => other !== item && Math.abs(frac(other.pose.progress - pose.progress + 0.5) - 0.5) * circuit.length < 1.5 * box.length && Math.abs((other.pose.lineOffset ?? 0) + (other.raw.lateral ?? 0) - (pose.lineOffset ?? 0) - (raw.lateral ?? 0)) < 3);
          const fighting = (pose.duel && pose.duel !== 0) || near;
          const key = fighting ? "fight" : curvatureAt(circuit, pose.progress) < 1 / o.straightRadiusM ? "straight" : "corner";
          const b = out[key];
          b.frames += 1;
          const speed = Math.hypot(next.vx, next.vz) || 1e-9;
          const ux = next.vx / speed;
          const uz = next.vz / speed;
          b.acc.push(Math.abs(next.ax * ux + next.az * uz));
          b.latAcc.push(Math.abs(-next.ax * uz + next.az * ux));
          const jerk = Math.hypot(next.ax - memo.ax, next.az - memo.az) / dt;
          b.jerk.push(jerk);
          b.jerkLon.push(Math.abs((next.ax - memo.ax) * ux + (next.az - memo.az) * uz) / dt);
          b.jerkLat.push(Math.abs(-(next.ax - memo.ax) * uz + (next.az - memo.az) * ux) / dt);
          b.yawAcc.push(Math.abs(next.yr - memo.yr) / dt);
          const push = Math.hypot(fx - memo.fx, fz - memo.fz);
          if (push > o.pushJumpM) b.pushJumps += 1;
          if (Math.abs(next.yr - memo.yr) > o.yawJump) b.yawJumps += 1;
          if (jerk > o.stutterJerk) {
            b.stutters += 1;
            if (memo.vlat !== null && Math.abs(next.vlat - memo.vlat) > o.latSourceMps) b.fromLateral += 1;
            if (memo.vline !== null && Math.abs(next.vline - memo.vline) > o.latSourceMps) b.fromLine += 1;
            if (push > 1e-6 || Math.hypot(memo.fx, memo.fz) > 1e-6) b.fromPass += 1;
            if (next.clamped || memo.clamped) b.fromClamp += 1;
          }
          if (jerk > worst.jerk) {
            worst.jerk = jerk;
            worst.trail = next.trail.slice();
            worst.at = `${car.id} t=${tau.toFixed(3)} ${key} v=${speed.toFixed(1)} jerk=${jerk.toFixed(0)} push=${push.toFixed(3)} p=${pose.progress.toFixed(5)} lat=${next.lat.toFixed(2)}/${memo.lat.toFixed(2)} cont=${pose.continuity || "-"}`;
          }
        }
      }
      per.set(car.id, next);
    });
  }
  return { contexts: out, worst, circuit: circuit.splineId || circuit.id, mirror, overlap: pass.stats };
};

/** A watched bucket (or several merged): rates per 1000 frames and quantiles. */
export const flowSummary = (buckets) => {
  const list = Array.isArray(buckets) ? buckets : [buckets];
  const merged = bucket();
  list.forEach((b) => {
    ["frames", "stutters", "yawJumps", "pushJumps", "fromLateral", "fromLine", "fromPass", "fromClamp"].forEach((key) => {
      merged[key] += b[key];
    });
    ["acc", "latAcc", "jerk", "jerkLon", "jerkLat", "yawAcc"].forEach((key) => {
      for (let k = 0; k < b[key].length; k += 1) merged[key].push(b[key][k]);
    });
  });
  const per1000 = (count) => (merged.frames ? (1000 * count) / merged.frames : 0);
  const r = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
  return {
    frames: merged.frames,
    stuttersPer1000: r(per1000(merged.stutters)),
    yawJumpsPer1000: r(per1000(merged.yawJumps)),
    pushJumpsPer1000: r(per1000(merged.pushJumps)),
    stutterSources: { lateral: r(per1000(merged.fromLateral)), line: r(per1000(merged.fromLine)), pass: r(per1000(merged.fromPass)), clamp: r(per1000(merged.fromClamp)) },
    accP99: r(quantile(merged.acc, 0.99), 1),
    latAccP99: r(quantile(merged.latAcc, 0.99), 1),
    jerkP50: r(quantile(merged.jerk, 0.5), 0),
    jerkP95: r(quantile(merged.jerk, 0.95), 0),
    jerkP99: r(quantile(merged.jerk, 0.99), 0),
    jerkLonP95: r(quantile(merged.jerkLon, 0.95), 0),
    jerkLatP95: r(quantile(merged.jerkLat, 0.95), 0),
    yawAccP99: r(quantile(merged.yawAcc, 0.99), 2),
  };
};

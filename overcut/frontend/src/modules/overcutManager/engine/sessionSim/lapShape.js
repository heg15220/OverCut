/**
 * Q-SIM (docs/manager/QUALI-DRIVERS.md §2; RF-WKD-02, RF-SIM-01, RNF-05, RNF-07): the shape of a slow lap in a session.
 *
 * A lap record holds when it starts and ends; where the car is in between comes from a time -> distance table of
 * the lap ({timeShare, distShare}, read with trackGeometry's distanceAtTimeShare / timeShareAtDistance). A timed lap
 * uses the circuit's own trace (the era's point-mass lap, engine/sim/physics.js via trackGeometry): flat out, braking
 * where the race brakes. Until now every lap used it, so an out-lap 1,3 times as long was the flying lap slowed down
 * evenly - full braking into every corner at 0,6 of the speed and full throttle out of it, the "accelerates and
 * brakes all the time" of the report. A slow lap (out-lap, cool-down, in-lap: sessions.json laps.shape.kinds) runs
 * instead at a steady speed: the trace's corner speeds times laps.shape.cornerShare (cold tyres, no attack) and
 * never above a cruising speed, solved so the lap takes exactly its time. Where the trace is slower than the cruise
 * the car follows it (it is the physics' own braking and traction, scaled), elsewhere it holds the cruise: one
 * slow-down per real corner, none on the straights. If even the corners at cornerShare make the lap too slow, the
 * whole trace is scaled as before (a lap that slow has no cruise).
 *
 * `prep` (an out-lap or a cool-down lap before a timed lap): from the apex of the last corner (the session's
 * PUSH_PREP) the speed blends from the steady shape into the trace, so the car crosses the line at the flying lap's
 * own speed and the timed lap starts without a step.
 *
 * Pure and cached per circuit, lap ratio (laps.shape.ratioStep) and prep: no stream, no state (RNF-05).
 */

import balance from "../../data/balance/sessions.json";

const SHAPE = balance.laps.shape;
const cache = new WeakMap();

/** Is a lap of `kind` run on the steady shape? */
export const isSteadyKind = (kind) => SHAPE.kinds.includes(kind);

/** The lap ratio a record keeps (its pace over the reference lap), rounded to laps.shape.ratioStep. */
export const shapeRatioOf = (pace, baseLap) => {
  if (!(pace > 0) || !(baseLap > 0)) return null;
  const step = SHAPE.ratioStep;
  return Math.round(Math.max(1, pace / baseLap) / step) * step;
};

/** Distance share of the apex of the circuit's last corner (where PUSH_PREP starts in session.js), or null. */
export const lastApexOf = (circuit) => {
  const apexes = (circuit?.corners || []).map((corner) => corner.apex).filter((apex) => Number.isFinite(apex) && apex > 0 && apex < 1);
  return apexes.length ? Math.max(...apexes) : null;
};

const smoothstep = (u) => {
  const x = Math.max(0, Math.min(1, u));
  return x * x * (3 - 2 * x);
};

/** Seconds over the loop's samples at speed `speedOf(i)` (the trace has one speed per point; `dist` closes the loop). */
const lapSeconds = (dist, speedOf) => {
  let t = 0;
  for (let i = 1; i < dist.length; i += 1) {
    const mean = (speedOf(i - 1) + speedOf(i)) / 2;
    t += mean > 1e-9 ? (dist[i] - dist[i - 1]) / mean : 0;
  }
  return t;
};

/**
 * The steady shape of a lap `ratio` times as long as the trace's on `circuit` (`prep`: it ends into a timed lap):
 * {timeShare, distShare, cruise (m/s at the trace's scale, null when the trace is scaled evenly), k}. Null without
 * a trace.
 */
export const steadyShapeOf = (circuit, ratio, prep = false) => {
  const v = circuit?.speed;
  const dist = circuit?.dist;
  if (!v || !dist || !circuit.distShare || !(ratio > 0)) return null;
  if (!cache.has(circuit)) cache.set(circuit, new Map());
  const memo = cache.get(circuit);
  const key = `${ratio.toFixed(4)}|${prep ? 1 : 0}`;
  if (memo.has(key)) return memo.get(key);
  const n = dist.length;
  const length = dist[n - 1];
  const trace = (i) => v[i % v.length];
  const apex = prep ? lastApexOf(circuit) : null;
  // The blend into the trace after the last apex (0 before it).
  const blend = new Float64Array(n);
  if (apex !== null) for (let i = 0; i < n; i += 1) blend[i] = dist[i] / length >= apex ? smoothstep((dist[i] / length - apex) / Math.max(1e-6, 1 - apex)) : 0;
  const speedWith = (cap, k) => (i) => {
    const steady = Math.min(trace(i) * k, cap);
    return steady + (trace(i) - steady) * blend[i];
  };
  const target = lapSeconds(dist, trace) * ratio;
  let cap = Infinity;
  let factor = SHAPE.cornerShare;
  if (lapSeconds(dist, speedWith(Infinity, factor)) >= target) {
    // The corners alone take the whole lap: the trace scaled evenly (the blend still ends on the trace).
    let lo = 0.05;
    let hi = factor;
    for (let it = 0; it < 60; it += 1) {
      const mid = (lo + hi) / 2;
      if (lapSeconds(dist, speedWith(Infinity, mid)) > target) lo = mid;
      else hi = mid;
    }
    factor = (lo + hi) / 2;
  } else {
    let lo = 0.1;
    let hi = Math.max(...v) * factor;
    for (let it = 0; it < 60; it += 1) {
      const mid = (lo + hi) / 2;
      if (lapSeconds(dist, speedWith(mid, factor)) > target) lo = mid;
      else hi = mid;
    }
    cap = (lo + hi) / 2;
  }
  const speedOf = speedWith(cap, factor);
  const T = new Float64Array(n);
  for (let i = 1; i < n; i += 1) {
    const mean = (speedOf(i - 1) + speedOf(i)) / 2;
    T[i] = T[i - 1] + (mean > 1e-9 ? (dist[i] - dist[i - 1]) / mean : 0);
  }
  const total = T[n - 1];
  const shape = {
    timeShare: Array.from(T, (t) => t / total),
    distShare: circuit.distShare,
    cruise: Number.isFinite(cap) ? cap : null,
    k: factor,
    prep: Boolean(prep),
  };
  memo.set(key, shape);
  return shape;
};

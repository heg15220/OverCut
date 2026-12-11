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
 * `prep` (an out-lap or a cool-down lap before a timed lap; PISTA-FLUIDA PF-2, RF-WKD-03): the lap ends on the timed
 * lap itself from the last corner before the line (pushFromOf, the session's PUSH_PREP): the car brakes for that corner
 * on the trace, takes it at the trace's speed and leaves it flat out, so it crosses the line at the flying lap's own
 * speed and the timed lap starts without a step (before 11/12/2026: a blend from the last apex that reached the line at
 * 0,74-0,84 of the trace and stepped up there).
 *
 * Pure and cached per circuit, lap ratio (laps.shape.ratioStep), prep and end scale: no stream, no state (RNF-05).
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

/**
 * PF-2: the speed of the timed lap that follows a prep lap against the prep lap's own scale (see steadyShapeOf):
 * `time` the prep lap's (whole-lap) time, `ratio` its shape ratio, `next` the timed lap expected. Rounded to
 * laps.shape.endScaleStep (one cached shape per step); 1 when any is missing.
 */
export const endScaleOf = (time, ratio, next) => {
  if (!(time > 0) || !(ratio > 0) || !(next > 0)) return 1;
  const step = SHAPE.endScaleStep;
  return Math.round(time / (ratio * next) / step) * step;
};

/** Distance share of the apex of the circuit's last corner, or null. */
export const lastApexOf = (circuit) => {
  const apexes = (circuit?.corners || []).map((corner) => corner.apex).filter((apex) => Number.isFinite(apex) && apex > 0 && apex < 1);
  return apexes.length ? Math.max(...apexes) : null;
};

/** The sample index at lap distance share `share` (the last sample at or before it). */
const indexAtShare = (circuit, share) => {
  const d = circuit.distShare;
  let lo = 0;
  let hi = d.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (d[mid] <= share) lo = mid;
    else hi = mid;
  }
  return lo;
};

/**
 * PISTA-FLUIDA PF-2 (RF-WKD-03, RF-SIM-01): where the push for a timed lap starts (the session's PUSH_PREP) - the last
 * corner before the line, from the point where the era's trace (engine/sim/physics.js) starts braking for its apex (the
 * apex itself for a corner taken flat). Distance share, or null without a trace or corners. Pure.
 */
export const pushFromOf = (circuit) => {
  const apex = lastApexOf(circuit);
  const v = circuit?.speed;
  if (apex === null || !v || !circuit.distShare) return null;
  let i = Math.min(v.length - 1, indexAtShare(circuit, apex));
  while (i > 0 && v[i - 1] > v[i] + 1e-6) i -= 1;
  return circuit.distShare[i];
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

const lapCache = new WeakMap();

/** Seconds of one lap on the circuit's trace (the scale every shape is built at). Cached per circuit; pure. */
export const traceLapOf = (circuit) => {
  if (!circuit?.speed || !circuit?.dist) return null;
  if (!lapCache.has(circuit)) {
    const v = circuit.speed;
    lapCache.set(circuit, lapSeconds(circuit.dist, (i) => v[i % v.length]));
  }
  return lapCache.get(circuit);
};

/**
 * PF-2: the start scale of a slow lap that begins at the line straight after another lap on the track (a cool-down or
 * an in-lap after a timed lap, an in-lap after a prep lap): `lineSpeed` (m/s) the speed the car crosses the line at,
 * `time` the slow lap's (whole-lap) time, `ratio` its shape ratio. The shape then starts at that speed and lifts to its
 * cruise at laps.shape.liftMps2 instead of dropping to it in one frame (before: 82 → 64 m/s at the line in Shanghai).
 * Rounded to laps.shape.endScaleStep; null when any is missing.
 */
export const startScaleOf = (circuit, lineSpeed, time, ratio, atShare = 0) => {
  const lap = traceLapOf(circuit);
  // PF-2 r3: or where an out-lap joins the track (atShare, the end of the white exit line) at the pit exit's speed.
  const v0 = circuit?.speed?.[atShare > 0 && circuit.distShare ? Math.min(circuit.speed.length - 1, indexAtShare(circuit, atShare)) : 0];
  if (!(lineSpeed > 0) || !(time > 0) || !(ratio > 0) || !(lap > 0) || !(v0 > 0)) return null;
  const step = SHAPE.endScaleStep;
  return Math.round((lineSpeed * time) / (lap * ratio * v0) / step) * step;
};

const accelCache = new WeakMap();

/**
 * PF-2: the trace's own full-throttle acceleration (m/s²) by speed, from the samples where the era's trace
 * (engine/sim/physics.js traceOf) accelerates: per 1 m/s bin the hardest it pulls, made non-increasing with speed
 * (power against drag). What a car below the trace can do on the power. Cached per circuit; pure.
 */
const accelEnvelopeOf = (circuit) => {
  if (accelCache.has(circuit)) return accelCache.get(circuit);
  const v = circuit.speed;
  const dist = circuit.dist;
  const m = v.length;
  let top = 0;
  for (let i = 0; i < m; i += 1) top = Math.max(top, v[i]);
  const bins = new Float64Array(Math.ceil(top) + 2);
  for (let i = 0; i + 1 < dist.length && i < m; i += 1) {
    const j = (i + 1) % m;
    const ds = dist[i + 1] - dist[i];
    if (!(ds > 0) || !(v[j] > v[i])) continue;
    const a = (v[j] * v[j] - v[i] * v[i]) / (2 * ds);
    const b = Math.floor(v[i]);
    if (a > bins[b]) bins[b] = a;
  }
  for (let b = bins.length - 2; b >= 0; b -= 1) bins[b] = Math.max(bins[b], bins[b + 1]);
  const at = (speed) => bins[Math.max(0, Math.min(bins.length - 1, Math.floor(speed)))];
  accelCache.set(circuit, at);
  return at;
};

/**
 * The steady shape of a lap `ratio` times as long as the trace's on `circuit` (`prep`: it ends into a timed lap):
 * {timeShare, distShare, cruise (m/s at the trace's scale, null when the trace is scaled evenly), k, prep, pushFrom,
 * endScale}. Null without a trace.
 *
 * PF-2: on a prep lap, from pushFromOf on, the car is on the trace times `endScale` - the timed lap's speed in this lap's
 * own units: the shape takes lapSeconds(trace) × ratio, its record `time`, so a speed s here is s × trace lap × ratio /
 * time on the road, and the timed lap runs at trace × trace lap / its time; endScale = time / (ratio × timed lap)
 * (endScaleOf) makes the two meet at the line. Into the last apex it brakes on that trace from the speed it arrives
 * with (never accelerating into a braking zone); after it, and wherever it is below the trace, it gains speed at the
 * trace's own full-throttle rate (accelEnvelopeOf) until it is on it.
 */
export const steadyShapeOf = (circuit, ratio, prep = false, endScale = 1, startScale = null, startAt = 0) => {
  const v = circuit?.speed;
  const dist = circuit?.dist;
  if (!v || !dist || !circuit.distShare || !(ratio > 0)) return null;
  if (!cache.has(circuit)) cache.set(circuit, new Map());
  const memo = cache.get(circuit);
  const e = prep && endScale > 0 ? endScale : 1;
  const e0 = startScale > 0 ? startScale : null;
  const s0 = e0 !== null && startAt > 0 ? startAt : 0;
  const key = `${ratio.toFixed(4)}|${prep ? 1 : 0}|${e.toFixed(4)}|${e0 === null ? "-" : e0.toFixed(4)}|${s0.toFixed(5)}`;
  if (memo.has(key)) return memo.get(key);
  const n = dist.length;
  const tr = Float64Array.from({ length: n }, (_, i) => v[i % v.length]);
  const trace = (i) => tr[i];
  const from = prep ? pushFromOf(circuit) : null;
  const apexShare = prep ? lastApexOf(circuit) : null;
  const pushAt = from === null ? n : Math.min(n - 1, indexAtShare(circuit, from));
  const apexAt = apexShare === null ? n : Math.max(pushAt, Math.min(n - 1, indexAtShare(circuit, apexShare)));
  const accel = pushAt < n ? accelEnvelopeOf(circuit) : null;
  const profile = new Float64Array(n);
  const speedWith = (cap, k) => {
    for (let i = 0; i < n; i += 1) profile[i] = Math.min(trace(i) * k, cap);
    if (e0 !== null) {
      // Straight after a lap at speed: it lifts from the line at laps.shape.liftMps2 (at the trace's scale) down to the
      // steady lap, braking on the trace (at that scale) if a corner comes first. PF-2 r3: an out-lap starts where it
      // joins the track at the pit exit's speed - above the steady lap it lifts the same way, below it it gains speed
      // at the trace's own full-throttle rate (before: a drop from 39 to 30 m/s in one frame at the join, Melbourne).
      const si = s0 > 0 ? Math.min(n - 1, indexAtShare(circuit, s0)) : 0;
      const first = trace(si) * e0;
      if (first > profile[si]) {
        let down = first;
        for (let i = si; i < n; i += 1) {
          if (i > si) down = Math.sqrt(Math.max(0, down * down - 2 * SHAPE.liftMps2 * (dist[i] - dist[i - 1])));
          if (down <= profile[i]) break;
          profile[i] = Math.max(profile[i], Math.min(down, trace(i) * e0));
        }
      } else {
        const pull = accelEnvelopeOf(circuit);
        let up = first;
        for (let i = si; i < n; i += 1) {
          if (i > si) up = Math.sqrt(up * up + 2 * pull(up) * (dist[i] - dist[i - 1]));
          if (up >= profile[i]) break;
          profile[i] = up;
        }
      }
    }
    if (pushAt < n) {
      // The speed it arrives at the last corner's braking point with; from there it brakes on the trace (the
      // qualifying limit, not cornerShare's cold-tyre one) and is on the timed lap from the last apex to the line.
      const arrive = profile[Math.max(0, pushAt - 1)];
      for (let i = apexAt; i < n; i += 1) profile[i] = trace(i) * e;
      // Before the apex, at least the speed from which full throttle (the trace's own) reaches the trace there - a
      // fast last corner taken above the cruise is prepared on the straight before it - never above the trace.
      let need = profile[apexAt];
      for (let i = apexAt - 1; i >= 0; i -= 1) {
        const u = need / e;
        need = Math.sqrt(Math.max(0, u * u - 2 * accel(u) * (dist[i + 1] - dist[i]))) * e;
        const steady = i >= pushAt ? Math.min(trace(i) * e, arrive) : profile[i];
        profile[i] = Math.min(trace(i) * e, Math.max(steady, need));
        if (i < pushAt && need <= steady) break;
      }
    }
    return profile;
  };
  const ds = new Float64Array(n);
  for (let i = 1; i < n; i += 1) ds[i] = dist[i] - dist[i - 1];
  // Seconds over the loop at the speeds of a profile (as lapSeconds, on arrays: the solve runs it ~100 times).
  const secondsOf = (p) => {
    let t = 0;
    for (let i = 1; i < n; i += 1) {
      const mean = (p[i - 1] + p[i]) / 2;
      t += mean > 1e-9 ? ds[i] / mean : 0;
    }
    return t;
  };
  const target = lapSeconds(dist, trace) * ratio;
  let cap = Infinity;
  let factor = SHAPE.cornerShare;
  // PF-2: a slow lap too quick for the corners at cornerShare (a cool-down lap at 1,2 or an in-lap at 1,24 of the
  // reference with cornerShare 0,8, which alone takes 1,25) took them faster instead of being the whole trace scaled
  // evenly - braking and accelerating everywhere like a slowed flying lap: the corner share rises until the corners
  // leave laps.shape.cruiseRoom of the lap's time for a cruise.
  const room = target * SHAPE.cruiseRoom;
  if (secondsOf(speedWith(Infinity, factor)) >= target && secondsOf(speedWith(Infinity, 1)) < room) {
    let lo = factor;
    let hi = 1;
    for (let it = 0; it < 30; it += 1) {
      const mid = (lo + hi) / 2;
      if (secondsOf(speedWith(Infinity, mid)) > room) lo = mid;
      else hi = mid;
    }
    factor = hi;
  }
  if (secondsOf(speedWith(Infinity, factor)) >= target) {
    // The corners alone take the whole lap: the trace scaled evenly (a prep lap still ends on the timed lap).
    let lo = 0.05;
    let hi = factor;
    for (let it = 0; it < 36; it += 1) {
      const mid = (lo + hi) / 2;
      if (secondsOf(speedWith(Infinity, mid)) > target) lo = mid;
      else hi = mid;
    }
    factor = (lo + hi) / 2;
  } else {
    let lo = 0.1;
    let hi = Math.max(...v) * factor;
    for (let it = 0; it < 36; it += 1) {
      const mid = (lo + hi) / 2;
      if (secondsOf(speedWith(mid, factor)) > target) lo = mid;
      else hi = mid;
    }
    cap = (lo + hi) / 2;
  }
  const final = speedWith(cap, factor);
  const speedOf = (i) => final[i];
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
    pushFrom: from,
    endScale: e,
    startScale: e0,
    // Not a loop: the speed leaving the line is not the speed arriving at it (trackGeometry distanceTangents).
    open: true,
  };
  memo.set(key, shape);
  return shape;
};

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
import { carFor, topSpeedOf } from "../sim/physics";
import { distanceAtTimeShare } from "../trackGeometry";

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

// RF-SIM-01/02: a synthetic trace can be much slower than the qualifying reference. Uniformly
// squeezing it into the pole time put Las Vegas over 430 km/h. Only when that scaling would
// exceed the fastest power/drag combination for the layout, ease into its terminal speed.
// Solve for the pace below that ceiling, keeping the lap budget and every distance unchanged.
const qualifyingTraces = new WeakMap();
export const qualifyingTraceOf = (circuit, year, pole) => {
  const lap = traceLapOf(circuit);
  if (!(pole > 0) || !(lap > 0) || !circuit.timeShare || !circuit.distShare || !(circuit.length > 0)) return circuit;
  const known = qualifyingTraces.get(circuit);
  if (known && known.year === year && known.pole === pole) return known.trace;
  const { dist, speed } = circuit;
  const car = carFor({ year, layoutRef: circuit.ref, stats: { power: 1, drag: 1 } });
  const limit = topSpeedOf(car) * pole / lap;
  if (circuit.length >= limit * lap || speed.some((v) => !(v > 0))) return circuit;
  const n = speed.length;
  // A single tight sample forces a brake-and-relaunch on an otherwise flowing bend. Carry
  // the mean speed over the approach and exit, bounded locally. A sustained hairpin keeps
  // its low speed. The window wraps at the line and uses time, not the mesh sample count.
  const { windowSec, maxGain } = balance.pace.cornerCarry;
  const span = windowSec / lap;
  const distance = (t) => (Math.floor(t) + distanceAtTimeShare(circuit, t)) * circuit.length;
  // When both apexes of a slow chicane share that window, the change of direction is
  // grip-limited. Preserve both minima and the short acceleration between them. Fade
  // back to the flowing-corner profile over one window on entry and exit.
  const chicanes = [];
  (circuit.corners || []).forEach((a, i, corners) => {
    const b = corners[(i + 1) % corners.length];
    if (a.kind !== "slow" || b.kind !== "slow" || a.sign === b.sign) return;
    const start = circuit.timeShare[a.apexIndex];
    const duration = (circuit.timeShare[b.apexIndex] - start + 1) % 1;
    if (duration > 0 && duration < 2 * span) chicanes.push({ start, duration });
  });
  const carry = Float64Array.from(speed, (v, i) => {
    const t = circuit.timeShare[i];
    const mean = (distance(t + span) - distance(t - span)) / (2 * windowSec);
    const flowing = Math.max(v, Math.min(v * (1 + maxGain), mean));
    let blend = 1;
    for (const { start, duration } of chicanes) {
      const since = (t - start + 1) % 1;
      blend = Math.min(blend, Math.max(0, since - duration) / span, (1 - since) / span);
    }
    const lateralLimit = v * Math.min(1, pole / lap);
    return flowing + (lateralLimit - flowing) * (1 - blend);
  });
  const knee = balance.pace.qualifyingKnee;
  const limited = carry.some((v) => v > limit);
  const power = Float64Array.from(carry, (v) => limited ? (v / limit) ** knee : 0);
  const u = new Float64Array(n);
  const seconds = (scale) => {
    const scalePower = scale ** knee;
    for (let i = 0; i < n; i += 1) u[i] = carry[i] * scale / (1 + power[i] * scalePower) ** (1 / knee);
    return lapSeconds(dist, (i) => u[i % n]);
  };
  let lo = 0;
  let hi = 2;
  while (seconds(hi) > lap && hi < 64) hi *= 2;
  if (seconds(hi) > lap) return circuit;
  for (let k = 0; k < 32; k += 1) {
    const mid = (lo + hi) / 2;
    if (seconds(mid) > lap) lo = mid;
    else hi = mid;
  }
  const total = seconds(hi);
  const timeShare = [0];
  for (let i = 1; i < dist.length; i += 1) {
    timeShare.push(timeShare[i - 1] + 2 * (dist[i] - dist[i - 1]) / ((u[i - 1] + u[i % n]) * total));
  }
  timeShare[timeShare.length - 1] = 1;
  const tyreSpeed = circuit.tyreSpeed?.map((v, i) => v * u[i] / speed[i]);
  const trace = { ...circuit, speed: Array.from(u), timeShare, tyreSpeed, qualifyingTop: u.reduce((best, v) => Math.max(best, v), 0) * lap / pole };
  qualifyingTraces.set(circuit, { year, pole, trace });
  return trace;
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

const decelCache = new WeakMap();

/**
 * VUELTA-ESTILO (RF-WKD-03, RF-SIM-01): the trace's own braking (m/s²) by speed, from the samples where the era's trace
 * slows down: per 1 m/s bin (of the slower end) the hardest it brakes, made non-decreasing with speed (aero load) and
 * filled down to the slowest bin. What a car on the trace can brake with at that speed. Cached per circuit; pure.
 */
const decelEnvelopeOf = (circuit) => {
  if (decelCache.has(circuit)) return decelCache.get(circuit);
  const v = circuit.speed;
  const dist = circuit.dist;
  const m = v.length;
  let top = 0;
  for (let i = 0; i < m; i += 1) top = Math.max(top, v[i]);
  const bins = new Float64Array(Math.ceil(top) + 2);
  for (let i = 0; i + 1 < dist.length && i < m; i += 1) {
    const j = (i + 1) % m;
    const ds = dist[i + 1] - dist[i];
    if (!(ds > 0) || !(v[j] < v[i])) continue;
    const a = (v[i] * v[i] - v[j] * v[j]) / (2 * ds);
    // By the slower end: the backward pass reads it at the speed it brakes down to (never below the trace's own).
    const b = Math.floor(v[j]);
    if (a > bins[b]) bins[b] = a;
  }
  for (let b = 1; b < bins.length; b += 1) bins[b] = Math.max(bins[b], bins[b - 1]);
  let first = bins.findIndex((a) => a > 0);
  if (first < 0) first = bins.length - 1;
  for (let b = 0; b < first; b += 1) bins[b] = bins[first];
  const at = (speed) => bins[Math.max(0, Math.min(bins.length - 1, Math.floor(speed)))];
  decelCache.set(circuit, at);
  return at;
};

/** Sample indices of the trace's corners (its local minima, where it stops braking and starts accelerating). */
const apexIndicesOf = (v) => {
  const m = v.length;
  const out = [];
  for (let i = 0; i < m; i += 1) {
    const prev = v[(i - 1 + m) % m];
    const next = v[(i + 1) % m];
    if (v[i] <= prev && v[i] < next && v[i] < prev + 1e-9) out.push(i);
  }
  return out;
};

/** The pace styles' driving (sessions.json pace.styles[*].drive, explained in pace.$styleDrive): brake, apex, throttle factors; null = the trace. */
const driveOf = (style) => {
  const drive = style === "qualifyingPush" ? balance.pace.qualifyingDrive : balance.pace.styles?.[style]?.drive;
  if (!drive) return null;
  const { brake = 1, apex = 1, throttle = 1 } = drive;
  return brake === 1 && apex === 1 && throttle === 1 ? null : { brake, apex, throttle };
};

/** The trace sample nearest to lap distance share `share`. */
const sampleAtShare = (circuit, share) => Math.min(circuit.speed.length - 1, indexAtShare(circuit, share));

/**
 * VUELTA-ESTILO (RF-WKD-03, RF-SIM-01, RNF-07): the speed (m/s, one per trace sample) of a timed lap driven in `drive`
 * ({brake, apex, throttle}, sessions.json pace.styles) with an optional mistake `dip` ({at: sample of a corner's apex,
 * depth: share of its speed lost there}). A point-mass lap on the trace's own rates: every corner of the trace (its local
 * minima) at `apex` times its speed (less the dip's share at that corner), out of it at `throttle` times the trace's own
 * acceleration there (the era's full-throttle envelope, accelEnvelopeOf, while below the trace), into it at `brake`
 * times the trace's own braking there (its envelope, decelEnvelopeOf, where the trace does not brake): brake > 1 stays
 * on the power longer and brakes later, apex > 1 carries more speed through the corner. Never above the trace except
 * by what a later brake or a quicker apex carries, fading over pace.drawnMistake.fadeM metres from the apex (no higher
 * top speed). Pure; not cached (styledSpeedsOf and timedShapeOf cache it).
 */
const drivenSpeedsOf = (circuit, drive, dip = null) => {
  const v = circuit.speed;
  const dist = circuit.dist;
  const m = v.length;
  const { brake = 1, apex = 1, throttle = 1 } = drive || {};
  const fade = balance.pace.drawnMistake.fadeM;
  const A = accelEnvelopeOf(circuit);
  const B = decelEnvelopeOf(circuit);
  const ds = (i) => dist[i + 1] - dist[i];
  const apexes = apexIndicesOf(v);
  // What a quicker apex lets the car carry above the trace, fading both ways from the apex.
  const extra = new Float64Array(m);
  if (apex > 1) {
    apexes.forEach((i) => {
      extra[i] = Math.max(extra[i], (apex - 1) * v[i]);
    });
    for (let pass = 0; pass < 2; pass += 1) {
      for (let k = 0; k < m; k += 1) {
        const j = (k + 1) % m;
        extra[j] = Math.max(extra[j], extra[k] * Math.exp(-ds(k) / fade));
      }
      for (let k = m - 1; k >= 0; k -= 1) {
        const j = (k + 1) % m;
        extra[k] = Math.max(extra[k], extra[j] * Math.exp(-ds(k) / fade));
      }
    }
  }
  // The trace's own rate at each sample (m/s², + accelerating, − braking): the style scales the trace's rates where it
  // has them (its braking already includes what the corner's grip allows), the era's envelope only where it has none.
  const rate = new Float64Array(m);
  for (let k = 0; k < m; k += 1) {
    const j = (k + 1) % m;
    rate[k] = (v[j] * v[j] - v[k] * v[k]) / (2 * ds(k));
  }
  // Where the trace brakes, a driver braking later is still on the power: the ceiling there carries on the trace's last
  // acceleration before it (only for brake > 1; elsewhere the trace itself, so no higher top speed).
  const ceiling = Float64Array.from(v);
  if (brake > 1) {
    for (let pass = 0; pass < 2; pass += 1) {
      let pull = 0;
      for (let k = 0; k < m; k += 1) {
        const j = (k + 1) % m;
        if (rate[k] > 0) pull = rate[k];
        else ceiling[j] = Math.max(v[j], Math.sqrt(ceiling[k] * ceiling[k] + 2 * ds(k) * pull));
      }
    }
  }
  const u = new Float64Array(m);
  const top = v.reduce((best, speed) => Math.max(best, speed), 0);
  for (let i = 0; i < m; i += 1) u[i] = Math.min(top, ceiling[i] + extra[i]);
  apexes.forEach((i) => {
    u[i] = Math.min(u[i], v[i] * apex);
  });
  if (dip && dip.depth > 0) u[dip.at] = Math.min(u[dip.at], v[dip.at] * Math.min(apex, 1) * (1 - dip.depth));
  // Out of every corner on the power, then the brakes into the next one (twice round: the lap is a loop).
  for (let pass = 0; pass < 2; pass += 1) {
    for (let k = 0; k < m; k += 1) {
      const j = (k + 1) % m;
      const up = Math.sqrt(Math.max(0, u[k] * u[k] + 2 * ds(k) * (rate[k] > 0 && u[k] >= v[k] - 1e-9 ? rate[k] : Math.max(rate[k], A(u[k]))) * throttle));
      if (up < u[j]) u[j] = up;
    }
  }
  for (let pass = 0; pass < 2; pass += 1) {
    for (let k = m - 1; k >= 0; k -= 1) {
      const j = (k + 1) % m;
      const down = Math.sqrt(u[j] * u[j] + 2 * ds(k) * (rate[k] < 0 ? -rate[k] : B(u[j])) * brake);
      if (down < u[k]) u[k] = down;
    }
  }
  return u;
};

const styledCache = new WeakMap();

/**
 * VUELTA-ESTILO: the speeds of a timed lap in pace style `style` scaled to take the trace's own lap time (only where the
 * time goes changes: the record's time sets the pace), or null for a style driven on the trace itself. Cached per
 * circuit and style; pure.
 */
export const styledSpeedsOf = (circuit, style) => {
  const drive = driveOf(style);
  if (!drive || !circuit?.speed || !circuit?.dist) return null;
  if (!styledCache.has(circuit)) styledCache.set(circuit, new Map());
  const memo = styledCache.get(circuit);
  if (!memo.has(style)) {
    const u = drivenSpeedsOf(circuit, drive);
    const f = lapSeconds(circuit.dist, (i) => u[i % u.length]) / traceLapOf(circuit);
    memo.set(style, Float64Array.from(u, (x) => x * f));
  }
  return memo.get(style);
};

/**
 * VUELTA-ESTILO: seconds a style's timed lap takes against the trace's at the trace's own scale (before the scaling of
 * styledSpeedsOf): what the style's driving costs or gains by itself (tests and calibration of pace.styles). Pure.
 */
export const styleNaturalDeltaOf = (circuit, style) => {
  const drive = driveOf(style);
  if (!drive) return 0;
  const u = drivenSpeedsOf(circuit, drive);
  return lapSeconds(circuit.dist, (i) => u[i % u.length]) - traceLapOf(circuit);
};

/**
 * VUELTA-ESTILO: the corner where a timed lap's mistake is drawn - the apex of the yellow's corner when the mistake
 * brings one out (`s`, its distance share), else a corner of timing sector `where` (0-2, circuit.sectors) picked by
 * `pick` (0..1, a draw the lap already took): the trace sample of its apex, or null without corners.
 */
export const mistakeCornerOf = (circuit, { s = null, where = 0, pick = 0 } = {}) => {
  if (!circuit?.speed || !circuit?.distShare) return null;
  const corners = (circuit.corners || []).filter((corner) => Number.isFinite(corner.apex));
  if (Number.isFinite(s)) return sampleAtShare(circuit, s);
  if (!corners.length) return null;
  const starts = Array.isArray(circuit.sectors) && circuit.sectors.length ? circuit.sectors : [0, 1 / 3, 2 / 3];
  const from = starts[where] ?? 0;
  const to = starts[where + 1] ?? 1;
  const inSector = corners.filter((corner) => corner.apex >= from && corner.apex < to);
  const pool = inSector.length ? inSector : corners;
  const corner = pool[Math.min(pool.length - 1, Math.floor(Math.max(0, pick) * pool.length))];
  // The trace's own minimum near the corner's apex (the corner list and the trace may disagree by a few metres).
  const v = circuit.speed;
  let i = sampleAtShare(circuit, corner.apex);
  for (let step = 0; step < 8 && v[(i - 1 + v.length) % v.length] < v[i]; step += 1) i = (i - 1 + v.length) % v.length;
  for (let step = 0; step < 8 && v[(i + 1) % v.length] < v[i]; step += 1) i = (i + 1) % v.length;
  return i;
};

const timedCache = new WeakMap();

/**
 * VUELTA-ESTILO (RF-WKD-03, RF-SIM-01, RF-SIM-09): the time -> distance table of a timed lap in pace style `style` with
 * `mistake` seconds lost at sample `at` (mistakeCornerOf) on a lap of `time` seconds - {timeShare, distShare, style} -
 * or null when it is the trace's own (a style driven on the trace and no mistake). The mistake is a slower corner (a
 * lock-up or a run wide: the apex `depth` slower, braking earlier for it and accelerating from lower) whose depth is
 * solved so that corner costs the mistake's time and the rest of the lap keeps the clean lap's pace; at most
 * pace.drawnMistake.maxDepth (what it cannot lose there it loses evenly over the lap, as before). Cached per circuit,
 * style, corner and depth (pace.drawnMistake.depthStep); pure.
 */
export const timedShapeOf = (circuit, style, { mistake = 0, at = null, time = null } = {}) => {
  if (!circuit?.speed || !circuit?.dist || !circuit?.distShare) return null;
  const drive = driveOf(style);
  const wantDip = mistake > 0 && Number.isInteger(at) && time > mistake;
  if (!drive && !wantDip) return null;
  const DM = balance.pace.drawnMistake;
  const dist = circuit.dist;
  const secondsOf = (u) => lapSeconds(dist, (i) => u[i % u.length]);
  const baseSpeeds = () => drivenSpeedsOf(circuit, drive);
  let depth = 0;
  let clean = null;
  if (wantDip) {
    // The corner's share of the lap: the dip must cost mistake / (time - mistake) of the clean lap's own time.
    clean = secondsOf(baseSpeeds());
    const want = clean * (mistake / (time - mistake));
    const costOf = (d) => secondsOf(drivenSpeedsOf(circuit, drive, { at, depth: d })) - clean;
    if (costOf(DM.maxDepth) <= want) depth = DM.maxDepth;
    else {
      let lo = 0;
      let hi = DM.maxDepth;
      for (let it = 0; it < 24; it += 1) {
        const mid = (lo + hi) / 2;
        if (costOf(mid) < want) lo = mid;
        else hi = mid;
      }
      depth = (lo + hi) / 2;
    }
    depth = Math.round(depth / DM.depthStep) * DM.depthStep;
  }
  if (!drive && !(depth > 0)) return null;
  if (!timedCache.has(circuit)) timedCache.set(circuit, new Map());
  const memo = timedCache.get(circuit);
  const key = `${style}|${depth > 0 ? at : "-"}|${depth.toFixed(3)}`;
  if (memo.has(key)) return memo.get(key);
  const u = drivenSpeedsOf(circuit, drive, depth > 0 ? { at, depth } : null);
  const n = dist.length;
  const T = new Float64Array(n);
  for (let i = 1; i < n; i += 1) {
    const mean = (u[(i - 1) % u.length] + u[i % u.length]) / 2;
    T[i] = T[i - 1] + (mean > 1e-9 ? (dist[i] - dist[i - 1]) / mean : 0);
  }
  const total = T[n - 1];
  // paceShare: the clean part of the lap against the whole - away from the mistake the car runs at time × paceShare
  // (what a prep lap must reach the line at, and the view runs on into).
  const paceShare = depth > 0 && clean > 0 ? clean / total : 1;
  const shape = { timeShare: Array.from(T, (t) => t / total), distShare: circuit.distShare, seconds: total, style, mistakeAt: depth > 0 ? at : null, depth, paceShare };
  memo.set(key, shape);
  return shape;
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
export const steadyShapeOf = (circuit, ratio, prep = false, endScale = 1, startScale = null, startAt = 0, style = null) => {
  const v = circuit?.speed;
  const dist = circuit?.dist;
  if (!v || !dist || !circuit.distShare || !(ratio > 0)) return null;
  if (!cache.has(circuit)) cache.set(circuit, new Map());
  const memo = cache.get(circuit);
  const e = prep && endScale > 0 ? endScale : 1;
  const e0 = startScale > 0 ? startScale : null;
  const s0 = e0 !== null && startAt > 0 ? startAt : 0;
  // VUELTA-ESTILO: a prep lap ends on the timed lap in its pace style (styledSpeedsOf, at the trace's lap time).
  const styled = prep ? styledSpeedsOf(circuit, style) : null;
  const key = `${ratio.toFixed(4)}|${prep ? 1 : 0}|${e.toFixed(4)}|${e0 === null ? "-" : e0.toFixed(4)}|${s0.toFixed(5)}|${styled ? style : "-"}`;
  if (memo.has(key)) return memo.get(key);
  const n = dist.length;
  const lapTrace = Float64Array.from({ length: n }, (_, i) => v[i % v.length]);
  const tr = styled ? Float64Array.from({ length: n }, (_, i) => styled[i % styled.length]) : lapTrace;
  const trace = (i) => tr[i];
  const from = prep ? pushFromOf(circuit) : null;
  const apexShare = prep ? lastApexOf(circuit) : null;
  const pushAt = from === null ? n : Math.min(n - 1, indexAtShare(circuit, from));
  const apexAt = apexShare === null ? n : Math.max(pushAt, Math.min(n - 1, indexAtShare(circuit, apexShare)));
  const accel = pushAt < n ? accelEnvelopeOf(circuit) : null;
  const profile = new Float64Array(n);
  // VUELTA-ESTILO: the cruise is a soft ceiling (laps.shape.cruiseKnee) - the car eases towards it on a straight, a long
  // straight nearer it than a short one - instead of full throttle up to one exact speed held flat on every straight.
  const knee = SHAPE.cruiseKnee;
  const soft = (u, cap) => (Number.isFinite(cap) && knee > 0 ? u / Math.pow(1 + Math.pow(u / cap, knee), 1 / knee) : Math.min(u, cap));
  const speedWith = (cap, k) => {
    for (let i = 0; i < n; i += 1) profile[i] = soft(lapTrace[i] * k, cap);
    if (e0 !== null) {
      // Straight after a lap at speed: it lifts from the line at laps.shape.liftMps2 (at the trace's scale) down to the
      // steady lap, braking on the trace (at that scale) if a corner comes first. PF-2 r3: an out-lap starts where it
      // joins the track at the pit exit's speed - above the steady lap it lifts the same way, below it it gains speed
      // at the trace's own full-throttle rate (before: a drop from 39 to 30 m/s in one frame at the join, Melbourne).
      const si = s0 > 0 ? Math.min(n - 1, indexAtShare(circuit, s0)) : 0;
      const first = lapTrace[si] * e0;
      if (first > profile[si]) {
        let down = first;
        for (let i = si; i < n; i += 1) {
          if (i > si) down = Math.sqrt(Math.max(0, down * down - 2 * SHAPE.liftMps2 * (dist[i] - dist[i - 1])));
          if (down <= profile[i]) break;
          profile[i] = Math.max(profile[i], Math.min(down, lapTrace[i] * e0));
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
    let hi = Math.max(...v) * factor * 4;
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

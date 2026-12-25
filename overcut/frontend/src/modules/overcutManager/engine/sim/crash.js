/**
 * INC-1 of docs/manager/INCIDENTS.md (§3, §4.1, §4.2; RF-SIM-01, RF-SIM-09, RF-SIM-10, RF-SIM-15, RNF-01, RNF-05,
 * RNF-07): the physics of a car out of control in the step race.
 *
 * A car that spins, runs wide, is spun by a touch or stops for good leaves the racing line: it gets an orientation
 * (`yaw`, rad, against the road's tangent where it is; + = nose to the right of the direction of the race) and a
 * velocity in the road frame (`vs` along, `vy` across, m/s, + right), integrated in fixed sub-steps of
 * race-physics.json crash.subStepSec - only for the cars not in NORMAL, so a clean race costs nothing (RNF-01).
 *
 *   spin       the car keeps its speed and its direction: the road turns under it, so it leaves the line to the
 *              outside by geometry; it slows with the grip of the surface under it (crash.surfaces) and turns at
 *              crash.spin.yawRateDegS, tail out, braked to totalYawDeg; under stopKmh it stops (STOPPED) for
 *              stopSec, turns to the road and drives to its edge (OFF), waits for a gap (STOPPED) and rejoins.
 *   wide       the car turns only followShare of what the road turns, braking, a small yaw; it runs onto the run-off
 *              up to outM and comes back at backRateMs, giving way along the edge to whoever arrives.
 *   wall       the run-off ends at the barrier (crash.runoffDefault until a per-circuit file exists): the normal
 *              speed sets the impact's severity, the car bounces (restitution) and is turned (yawKickDegS).
 *   retired    after race.js retire (same step, same count): a crash slides on to the barrier or to a stop
 *              (CRASHED); a failure, an empty tank or a broken suspension brakes and pulls over beyond the edge
 *              (PARKED). View only - the race never reads it.
 *
 * The time lost is the motion's (`loss`, measured against the car's own pace on the stretch it covered); the quick
 * mode's error budget (race.js rollMistake) is still the mean target (SRS 4.2): what the motion costs less is paid on
 * the way back (`settle`: stepRace.js pays it as an error's delay), what it costs more is given back over the lap as
 * the launch is (powertrain debt), giveBackShare of it.
 *
 * Determinism (RF-SIM-15, RNF-05): one new stream, `${seed}::step::crash`, drawn only here and only when a car
 * starts an episode (the side of a spin with no corner to tell it, a touch that spins); a fixed sub-step; no
 * allocation per step. The view's contract (§3.1, §3.2) is built by `crashView` and `packDamage`.
 */

import physicsData from "../../data/balance/race-physics.json";
import { createStream } from "../../../overcutTrayectoria/engine/rng";
import { trackDataFor } from "../trackData";
import { kerbSidesFor } from "../trackKerbs";
import { isStreetCircuit, tauAtD } from "./trackTables";
import { hazardSetup } from "./hazards";

export const CRASH = physicsData.crash;
const G_ACCEL = physicsData.constants.g;
const DEG = Math.PI / 180;

/** §3.1 `motion` / `mo`. */
export const MOTION = Object.freeze({ NORMAL: 0, SLIDE: 1, OFF: 2, STOPPED: 3, CRASHED: 4, LIMP: 5, PARKED: 6 });
/** §3.1 `surface` / `sf`. */
/** The motions in which a retired car is still an obstacle (hazards.js). */
export const OBSTACLE_MOTIONS = new Set([1, 4, 5, 6]);
export const SURFACE = Object.freeze({ TRACK: 0, KERB: 1, GRASS: 2, GRAVEL: 3, RUNOFF: 4 });
/** §3.1 `smoke.kind` / `sk`. */
export const SMOKE = Object.freeze({ NONE: 0, TYRE: 1, STEAM: 2, OIL: 3, FIRE: 4, DUST: 5, BRAKES: 6 });
const SURFACE_KEYS = ["track", "kerb", "grass", "gravel", "runoff"];
const SURFACE_OF = { track: SURFACE.TRACK, kerb: SURFACE.KERB, grass: SURFACE.GRASS, gravel: SURFACE.GRAVEL, runoff: SURFACE.RUNOFF };

/** The phases of an episode (internal; `motion` is what the view gets). */
const PH = Object.freeze({ NONE: 0, SLIDE: 1, STOP: 2, DRIVE: 3, WAIT: 4, WIDE_OUT: 5, WIDE_BACK: 6, PARK: 7, DONE: 8 });
/** What started the episode. */
export const CAUSE = Object.freeze({ NONE: 0, SPIN: 1, WIDE: 2, CONTACT: 3, CRASH: 4, PARK: 5 });

const frac = (value) => value - Math.floor(value);
const wrapPi = (a) => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Is the crash physics on (race-physics.json crash.enabled)? Off, the step race is the one before INC-1 byte for byte. */
export const crashOn = (data = CRASH) => Boolean(data && data.enabled);

/**
 * The run-off of a circuit by cell (crash.runoffDefault; a per-circuit runoff.json is future work): for each of the
 * `m` centreline samples, the metres from each painted edge to the barrier and the surface there, by the kind of the
 * corner the cell belongs to (outside / inside) or a straight; a street circuit is all `street`; before asphaltFrom the
 * asphalt run-offs are gravel. Pure.
 */
export const runoffOf = (track, tables, m, year, data = CRASH) => {
  const R = data.runoffDefault;
  const len = tables.length;
  const widthL = new Float64Array(m);
  const widthR = new Float64Array(m);
  const surfL = new Uint8Array(m);
  const surfR = new Uint8Array(m);
  const old = Number.isFinite(year) && year < R.asphaltFrom;
  const surf = (name) => (old && name === "runoff" ? SURFACE.GRAVEL : SURFACE_OF[name] ?? SURFACE.GRASS);
  const street = isStreetCircuit(track);
  const kinds = physicsData.duel.tactics.kinds;
  const { slowMaxKmh, fastMinKmh } = physicsData.bands;
  const kindOf = (corner) => {
    let kmh = corner.kmh || 0;
    if (tables.vRef && tables.traceLap) {
      const bin = Math.min(tables.M - 1, (frac(tauAtD(tables, frac(corner.apex ?? corner.from))) * tables.M) | 0);
      if (tables.vRef[bin] > 0) kmh = tables.vRef[bin] * 3.6;
    }
    if (!(kmh > 0)) return "medium";
    return kmh < kinds.hairpinMaxKmh ? "hairpin" : kmh < slowMaxKmh ? "slow" : kmh > fastMinKmh ? "fast" : "medium";
  };
  for (let k = 0; k < m; k += 1) {
    widthL[k] = street ? R.street.widthM : R.straight.widthM;
    widthR[k] = widthL[k];
    surfL[k] = surf(street ? R.street.surface : R.straight.surface);
    surfR[k] = surfL[k];
  }
  if (!street) {
    const corners = track.corners || [];
    corners.forEach((corner) => {
      const row = R.byKind[kindOf(corner)] || R.byKind.medium;
      const outside = -(corner.sign || 1);
      const from = frac((corner.from ?? 0) - R.entryMetres / len);
      const span = frac((corner.to ?? corner.from ?? 0) + R.exitMetres / len - from);
      const cells = Math.max(1, Math.ceil(span * m));
      const k0 = Math.floor(from * m);
      for (let s = 0; s <= cells; s += 1) {
        const k = (k0 + s) % m;
        if (outside > 0) {
          widthR[k] = Math.max(widthR[k], row.widthM);
          surfR[k] = surf(row.surface);
          widthL[k] = R.inside.widthM;
          surfL[k] = surf(R.inside.surface);
        } else {
          widthL[k] = Math.max(widthL[k], row.widthM);
          surfL[k] = surf(row.surface);
          widthR[k] = R.inside.widthM;
          surfR[k] = surf(R.inside.surface);
        }
      }
    });
  }
  // A barrier closes in along the road, never across it in one step: a car sliding by the outside of a corner was
  // thrown up to 22 m sideways where the wide run-off ended (Suzuka 2024). Only ever narrower than the run-off drawn.
  const most = (R.taper * len) / m;
  for (const width of [widthL, widthR]) {
    for (let s = 0; s < 2 * m; s += 1) width[s % m] = Math.min(width[s % m], width[(s + m - 1) % m] + most);
    for (let s = 2 * m - 1; s >= 0; s -= 1) width[s % m] = Math.min(width[s % m], width[(s + 1) % m] + most);
  }
  return { widthL, widthR, surfL, surfR };
};

/**
 * The crash state of a step race (stepRace.js fromQuickRace): the road by cell (edges and racing line from the
 * centreline, curvature signed + for a right-hander, the run-off, the kerbs, the nearest corner for the marshals)
 * and the per-car episode arrays. `seed` names the stream.
 */
export const crashSetup = ({ track, tables, side, n, year, seed, data = CRASH }) => {
  const td = trackDataFor(track);
  const m = td.line.length;
  const edgeL = new Float64Array(m);
  const edgeR = new Float64Array(m);
  const line = new Float64Array(m);
  const kap = new Float64Array(m);
  for (let k = 0; k < m; k += 1) {
    edgeL[k] = -td.wl[k];
    edgeR[k] = td.wr[k];
    line[k] = td.line[k];
  }
  // The racing line's curvature with the sign of the corners (+ = right-hander, the sense of the lateral offset).
  const corners = track.corners || [];
  let agree = 0;
  corners.forEach((corner) => {
    const k = Math.min(m - 1, Math.floor(frac(corner.apex ?? corner.from ?? 0) * m));
    agree += (corner.sign || 1) * (td.kappa[k] || 0);
  });
  const flip = agree < 0 ? -1 : 1;
  for (let k = 0; k < m; k += 1) kap[k] = flip * (td.kappa[k] || 0);
  const kerbs = kerbSidesFor(track, m);
  // The marshal post of each cell: the corner whose apex is nearest (the FIA numbering is not in the data, §3.2).
  const post = new Int32Array(m).fill(-1);
  const apexOf = new Map();
  corners.forEach((corner) => apexOf.set(corner.number, frac(corner.apex ?? (corner.from + corner.to) / 2)));
  if (corners.length) {
    for (let k = 0; k < m; k += 1) {
      const d = k / m;
      let best = Infinity;
      corners.forEach((corner) => {
        const a = apexOf.get(corner.number);
        const dist = Math.abs(frac(d - a + 0.5) - 0.5);
        if (dist < best) {
          best = dist;
          post[k] = corner.number;
        }
      });
    }
  }
  const alpha = (data.spin.yawRateDegS * data.spin.yawRateDegS) / (2 * data.spin.totalYawDeg);
  return {
    data,
    m,
    len: tables.length,
    edgeL,
    edgeR,
    line,
    kap,
    kerbL: kerbs.left,
    kerbR: kerbs.right,
    post,
    apexOf,
    ...runoffOf(track, tables, m, year, data),
    // Yaw braking of a spin (rad/s²) that turns it totalYawDeg from yawRateDegS.
    spinAlpha: alpha * DEG,
    stream: createStream(`${seed}::step::crash`),
    // Per car. `off` 1 = an episode of a car still racing (out of the ring of cars on the road); `cos` 1 = a retired
    // car moving for the view. `P` the distance run (as sim.P), `y` the offset from the centreline (m, + right).
    off: new Uint8Array(n),
    cos: new Uint8Array(n),
    motion: new Uint8Array(n),
    phase: new Uint8Array(n),
    cause: new Uint8Array(n),
    P: new Float64Array(n),
    y: new Float64Array(n),
    yaw: new Float64Array(n),
    yawRate: new Float64Array(n),
    vs: new Float64Array(n),
    vy: new Float64Array(n),
    v0: new Float64Array(n),
    turn: new Int8Array(n),
    surface: new Uint8Array(n),
    onGravel: new Float64Array(n),
    t0: new Float64Array(n),
    until: new Float64Array(n),
    smokeUntil: new Float64Array(n),
    target: new Float64Array(n),
    loss: new Float64Array(n),
    settle: new Uint8Array(n),
    granted: new Uint8Array(n),
    severity: new Float64Array(n),
    impacts: new Int32Array(n),
    lastHit: new Float64Array(n).fill(-Infinity),
    lastSeverity: new Float64Array(n),
    marshal: new Int32Array(n).fill(-1),
    // INC-2: 1 while a racing car limps (broken suspension to the line, a puncture to the pits), for the watchers.
    limp: new Uint8Array(n),
    pullSide: new Int8Array(n),
    // hazards.js: the car stopped or spinning on the road each car has to go round.
    avoid: hazardSetup(n),
    bypassSide: new Int8Array(n),
    // When it retired, and whether it had already moved that step (stepRace.js): the view's step must not add another.
    outAt: new Float64Array(n),
    moved: new Uint8Array(n),
    limpSince: new Float64Array(n),
    // INC-3 in the step mode (§4.4): a failure's phase - 0 none, 1 symptom (progressive: limping with smoke growing),
    // 2 stopped (retired; the smoke fades) - since when, and where on the lap a progressive one starts showing.
    failPhase: new Uint8Array(n),
    failSince: new Float64Array(n),
    symptomTau: new Float64Array(n).fill(-1),
    debrisN: 0,
    // INC-2 hook: a function (state, i, hit) the race calls on every impact (parts damage), or null.
    onImpact: null,
    // Measured episodes (tests, scripts): { cause, target, loss } once settled.
    log: [],
  };
};

/** Linear read of a per-cell array at distance share P. */
const at = (C, arr, P) => {
  const f = frac(P) * C.m;
  const k = Math.min(C.m - 1, f | 0);
  const t = f - k;
  return arr[k] * (1 - t) + arr[(k + 1) % C.m] * t;
};
const cellOf = (C, P) => Math.min(C.m - 1, (frac(P) * C.m) | 0);

/** The racing line's offset from the centreline at P (m): lateral (sim.lat) = y − lineAt. */
export const lineAt = (C, P) => at(C, C.line, P);

/** The surface under a car whose centre is `y` metres off the centreline at P (§3.1 sf). */
export const surfaceAt = (C, P, y) => {
  const k = cellOf(C, P);
  const r = at(C, C.edgeR, P);
  const l = at(C, C.edgeL, P);
  if (y <= r && y >= l) return SURFACE.TRACK;
  const right = y > r;
  const beyond = right ? y - r : l - y;
  if (beyond <= C.data.runoffDefault.kerbM && (right ? C.kerbR[k] : C.kerbL[k])) return SURFACE.KERB;
  return right ? C.surfR[k] : C.surfL[k];
};

const muOf = (C, i, surface) => {
  const s = C.data.surfaces[SURFACE_KEYS[surface]];
  if (surface === SURFACE.GRAVEL) return Math.min(s.muMax, s.mu + s.sinkPerSec * C.onGravel[i]);
  return s.mu;
};

/** The room for a car's centre on the road at P in the centreline frame (sim.side lo/hi + the line). */
const roomOf = (C, sim, P) => {
  const k = Math.min(sim.side.m - 1, (frac(P) * sim.side.m) | 0);
  const line = at(C, C.line, P);
  return { lo: sim.side.lo[k] + line, hi: sim.side.hi[k] + line };
};

/**
 * Is the road clear for car `i` to come back at P - nobody closing on it within rejoin.gapSec from behind (at the
 * speed it closes: a car running wide alongside the traffic only waits for those faster than it), nobody beside?
 */
const clearAt = (state, C, i, P) => {
  const sim = state._sim;
  const L = sim.side.spec.carLength;
  const gap = C.data.rejoin.gapSec;
  const own = Math.hypot(C.vs[i], C.vy[i]);
  for (let j = 0; j < sim.n; j += 1) {
    if (j === i || !sim.active[j] || sim.inPit[j] !== 0 || C.off[j]) continue;
    const behind = frac(P - sim.P[j]) * C.len;
    if (behind < C.len / 2 && behind < Math.max(L, (sim.v[j] - own) * gap + L)) return false;
    if (frac(sim.P[j] - P) * C.len < L) return false;
  }
  return true;
};

// ------------------------------------------------------------------ starting an episode

const begin = (state, i, cause, phase, motion, target) => {
  const sim = state._sim;
  const C = sim.crash;
  const P = sim.P[i];
  C.off[i] = 1;
  C.cause[i] = cause;
  C.phase[i] = phase;
  C.motion[i] = motion;
  C.P[i] = P;
  C.y[i] = sim.lat[i] + lineAt(C, P);
  C.vs[i] = Math.max(0, sim.v[i]);
  C.vy[i] = sim.side.nV[i] || 0;
  C.v0[i] = C.vs[i];
  C.yaw[i] = 0;
  C.yawRate[i] = 0;
  C.onGravel[i] = 0;
  C.t0[i] = sim.clock;
  C.until[i] = 0;
  C.target[i] = target;
  C.loss[i] = 0;
  C.settle[i] = 0;
  C.granted[i] = 0;
  C.severity[i] = 0;
  C.smokeUntil[i] = 0;
  // Out of control, no flap open (RF-SIM-08).
  if (sim.drsOpen) sim.drsOpen[i] = 0;
};

/**
 * A spin of car `i` (a mistake of kind spin or a touch that spins it): `target` the seconds the quick mode charges for
 * it, `turn` the sign of the corner (+ right-hander; 0 unknown: the side is drawn on the crash stream), `yawRateDegS`
 * the start of the rotation (default crash.spin), `kickMs` a sideways push (+ right) from a touch.
 */
export const startSpin = (state, i, { target, turn = 0, yawRateDegS = null, kickMs = 0, cause = CAUSE.SPIN } = {}) => {
  const C = state._sim.crash;
  begin(state, i, cause, PH.SLIDE, MOTION.SLIDE, target);
  const sign = turn > 0 ? 1 : turn < 0 ? -1 : C.stream.chance(0.5) ? 1 : -1;
  C.turn[i] = sign;
  // The tail goes to the outside: the nose turns into the corner.
  C.yawRate[i] = sign * (yawRateDegS ?? C.data.spin.yawRateDegS) * DEG;
  C.vy[i] += kickMs;
  C.smokeUntil[i] = state._sim.clock + C.data.spin.smokeSec;
};

/** Car `i` runs wide at a corner of sign `turn` (+ right-hander): `target` the quick mode's seconds for it. */
export const startWide = (state, i, { target, turn = 0 } = {}) => {
  const C = state._sim.crash;
  begin(state, i, CAUSE.WIDE, PH.WIDE_OUT, MOTION.OFF, target);
  C.turn[i] = turn > 0 ? 1 : turn < 0 ? -1 : C.stream.chance(0.5) ? 1 : -1;
  C.yaw[i] = C.turn[i] * C.data.wide.yawDeg * DEG;
};

/**
 * Car `i` has just retired (race.js retire, already counted): from now on it moves for the view only. `crash` (an
 * accident or a collision) slides on with a spin to the barrier or a stop (CRASHED); otherwise it pulls over (PARKED).
 * A car already in an episode carries on from where it is.
 */
export const startRetired = (state, i, { crash = false, turn = 0 } = {}) => {
  const sim = state._sim;
  const C = sim.crash;
  if (sim.inPit[i] !== 0) return;
  const going = C.off[i] === 1;
  C.off[i] = 0;
  C.cos[i] = 1;
  C.outAt[i] = sim.clock;
  C.moved[i] = sim.moving ? 1 : 0;
  C.settle[i] = 0;
  if (going && C.phase[i] === PH.SLIDE) {
    C.cause[i] = CAUSE.CRASH;
    return;
  }
  if (!going) {
    C.P[i] = sim.P[i];
    C.y[i] = sim.lat[i] + lineAt(C, sim.P[i]);
    C.vs[i] = Math.max(0, sim.v[i]);
    C.vy[i] = 0;
    C.yaw[i] = 0;
    C.onGravel[i] = 0;
  }
  C.t0[i] = sim.clock;
  if (crash) {
    const sign = turn > 0 ? 1 : turn < 0 ? -1 : C.stream.chance(0.5) ? 1 : -1;
    C.turn[i] = sign;
    C.cause[i] = CAUSE.CRASH;
    C.phase[i] = PH.SLIDE;
    C.motion[i] = MOTION.SLIDE;
    C.yawRate[i] = sign * C.data.retired.yawRateDegS * DEG;
    C.smokeUntil[i] = sim.clock + C.data.spin.smokeSec;
    return;
  }
  // Keep the side already chosen while losing power. Never cut back across the pack.
  const k = cellOf(C, C.P[i]);
  C.turn[i] = C.pullSide[i] || (C.widthR[k] >= C.widthL[k] ? 1 : -1);
  C.cause[i] = CAUSE.PARK;
  C.phase[i] = PH.PARK;
  C.motion[i] = MOTION.LIMP;
  C.yawRate[i] = 0;
};

// ------------------------------------------------------------------ events

const lapOf = (sim, i) => sim.laps[i] + 1;

const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;

/** §3.2 `impact` (and `debris` when it is hard enough) of car `i` against `kind` at the current place. */
const impact = (state, i, kind, speedKmh, severity, nx, nz, push) => {
  const sim = state._sim;
  const C = sim.crash;
  const car = state.cars[i];
  const s = r3(frac(C.P[i]));
  const lat = r2(C.y[i] - lineAt(C, C.P[i]));
  C.impacts[i] += 1;
  C.severity[i] = Math.max(C.severity[i], severity);
  push(state, lapOf(sim, i), { type: "impact", carId: car.id, kind, speedKmh: Math.round(speedKmh), s, lat, nx: r2(nx), nz: r2(nz), severity: r2(severity), t: r3(sim.clock) });
  if (C.onImpact) C.onImpact(state, i, { kind, severity, nx, nz, speedKmh });
  if (severity >= C.data.events.debrisMinSeverity) {
    const [lo, hi] = C.data.events.debrisPieces;
    C.debrisN += 1;
    push(state, lapOf(sim, i), { type: "debris", id: `${car.id}-${C.debrisN}`, s, lat, pieces: Math.round(lo + (hi - lo) * severity), part: kind === "wall" ? "bodywork" : "frontWing", until: r3(sim.clock + C.data.events.debrisSec), t: r3(sim.clock) });
  }
};

/** §3.2 `marshals`: the post of the corner nearest car `i`, its side and the flag of that corner's local yellow. */
const marshals = (state, i, on, push) => {
  const sim = state._sim;
  const C = sim.crash;
  const post = C.post[cellOf(C, C.P[i])];
  if (post < 0) return;
  if (on && C.marshal[i] === post) return;
  if (!on && C.marshal[i] < 0) return;
  const zone = on ? sim.yellows.find((item) => item.corner === post) : null;
  const flag = on ? (zone ? (zone.double ? "double" : "yellow") : "none") : "none";
  const side = C.y[i] >= lineAt(C, C.P[i]) ? 1 : -1;
  push(state, lapOf(sim, i), { type: "marshals", post: on ? post : C.marshal[i], s: r3(C.apexOf.get(on ? post : C.marshal[i]) ?? frac(C.P[i])), side, flag, carId: state.cars[i].id, t: r3(sim.clock) });
  C.marshal[i] = on ? post : -1;
};

// ------------------------------------------------------------------ touches (§4.2)

/**
 * §4.2: the geometry of a touch between `a` and `b` - which of them is in front along the road, the sideways offset and
 * whether it is nose against tail (offset under contact.noseTailShare of a car's width) or wheel against wheel.
 */
export const pairGeometry = (sim, a, b) => {
  const along = frac(sim.P[a] - sim.P[b] + 0.5) - 0.5;
  const front = along >= 0 ? a : b;
  const rear = front === a ? b : a;
  const dLat = sim.lat[front] - sim.lat[rear];
  const noseTail = Math.abs(dLat) < sim.crash.data.contact.noseTailShare * sim.side.spec.carWidth;
  return { front, rear, dLat, noseTail };
};

/**
 * §4.2: who takes a touch's outcome of kind `kind` (contactOutcome, the duel stream's draw - the count of touches and of
 * retirements is untouched), from the pair's geometry: nose against tail, the car behind loses its front wing and the
 * car in front takes the puncture or the spin; wheel against wheel (and every retirement and broken suspension) the
 * car the duel stream drew (`drawn`).
 */
export const contactVictim = (sim, a, b, drawn, kind) => {
  if (!sim.crash || !sim.crash.data.contact.geometry) return drawn;
  const g = pairGeometry(sim, a, b);
  if (!g.noseTail) return drawn;
  if (kind === "wing") return g.rear;
  if (kind === "puncture" || kind === "loss") return g.front;
  return drawn;
};

/** §3.2 `impact` of a touch between `victim` and `other` (kind "car"), with the outcome's severity (contact.severity). */
export const carImpact = (state, victim, other, outcomeKind, push) => {
  const sim = state._sim;
  const C = sim.crash;
  const g = pairGeometry(sim, victim, other);
  const len = C.len;
  const along = (frac(sim.P[victim] - sim.P[other] + 0.5) - 0.5) * len;
  const across = sim.lat[victim] - sim.lat[other];
  const norm = Math.hypot(along, across) || 1;
  const rel = Math.abs(sim.v[victim] - sim.v[other]) + C.data.contact.lateralKickMs;
  const severity = C.data.contact.severity[outcomeKind] ?? 0.2;
  const P = sim.P[victim];
  push(state, lapOf(sim, victim), {
    type: "impact",
    carId: state.cars[victim].id,
    other: state.cars[other].id,
    kind: "car",
    speedKmh: Math.round(rel * 3.6),
    s: r3(frac(P)),
    lat: r2(sim.lat[victim]),
    nx: r2(across / norm),
    nz: r2(along / norm),
    severity: r2(severity),
    t: r3(sim.clock),
    noseTail: g.noseTail,
  });
  C.severity[victim] = Math.max(C.severity[victim], severity);
  if (C.onImpact) C.onImpact(state, victim, { kind: "car", severity, nx: across / norm, nz: along / norm, other, outcome: outcomeKind, front: g.front === victim, noseTail: g.noseTail });
};

/** Does a touch's "loss" spin the car (contact.spinShare, on the crash stream)? */
export const contactSpins = (sim) => sim.crash.stream.chance(sim.crash.data.contact.spinShare);

/** The sideways push of a touch on `victim` (+ right): away from the other car. */
export const kickOf = (sim, victim, other) => (sim.lat[victim] >= sim.lat[other] ? 1 : -1) * sim.crash.data.contact.lateralKickMs;

// ------------------------------------------------------------------ integration

/**
 * One sub-step `h` of car `i`'s motion in its phase. The road frame: `vs` along the centreline, `vy` across;
 * a velocity fixed in the world turns against the road by −κ·vs·h, and so does the car's yaw against the tangent.
 * Returns nothing; writes C.P / C.y / C.vs / C.vy / C.yaw / phase.
 */
const subStep = (state, i, h, push) => {
  const sim = state._sim;
  const C = sim.crash;
  const D = C.data;
  const P = C.P[i];
  const kappa = at(C, C.kap, P);
  const y0 = C.y[i];
  const scale = clamp(1 - kappa * y0, 0.3, 3);
  const surface = surfaceAt(C, P, y0);
  C.surface[i] = surface;
  if (surface === SURFACE.GRAVEL) C.onGravel[i] += h;
  let vs = C.vs[i];
  let vy = C.vy[i];
  const phase = C.phase[i];
  if (phase === PH.SLIDE) {
    const speed = Math.hypot(vs, vy);
    if (speed > 0) {
      const aero = D.surfaces.aero;
      const ns = Math.max(0, speed - (muOf(C, i, surface) * (G_ACCEL + aero.downforcePerV2 * speed * speed) + aero.dragPerV2 * speed * speed) * h);
      vs *= ns / speed;
      vy *= ns / speed;
    }
    // The road turns under a car that no longer follows it.
    const rot = -kappa * vs * h;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const nvs = vs * c - vy * s;
    vy = vs * s + vy * c;
    vs = nvs;
    // Yaw: its own rotation, braked, and the road turning under it.
    const w = C.yawRate[i];
    const brake = C.spinAlpha * h;
    C.yawRate[i] = Math.abs(w) <= brake ? 0 : w - Math.sign(w) * brake;
    C.yaw[i] = wrapPi(C.yaw[i] + (C.yawRate[i] - kappa * vs) * h);
    if (Math.hypot(vs, vy) < D.spin.stopKmh / 3.6) {
      vs = 0;
      vy = 0;
      C.yawRate[i] = 0;
      if (C.cos[i]) {
        C.phase[i] = PH.DONE;
        C.motion[i] = MOTION.CRASHED;
      } else {
        C.phase[i] = PH.STOP;
        C.motion[i] = MOTION.STOPPED;
        C.until[i] = sim.clock + D.spin.stopSec;
      }
      marshalsIfOff(state, i, push);
    }
  } else if (phase === PH.STOP || phase === PH.WAIT) {
    vs = 0;
    vy = 0;
  } else if (phase === PH.DRIVE) {
    // Back to the road: turn towards the race's direction (towards the road at angleDeg when off it) at the rejoin rate,
    // driving at the rejoin speed where the nose points (slower while it still points away).
    const room = roomOf(C, sim, P);
    const offSide = C.y[i] > room.hi ? 1 : C.y[i] < room.lo ? -1 : 0;
    const want = offSide === 0 ? 0 : -offSide * D.rejoin.angleDeg * DEG;
    const err = wrapPi(want - C.yaw[i]);
    const turnStep = D.rejoin.yawRateDegS * DEG * h;
    C.yaw[i] = wrapPi(C.yaw[i] + clamp(err, -turnStep, turnStep));
    const v = (D.rejoin.speedKmh / 3.6) * clamp(Math.cos(C.yaw[i]), D.rejoin.minSpeedShare, 1);
    // Never backwards along the road: facing away, it turns where it is.
    vs = Math.max(0, v * Math.cos(C.yaw[i]));
    vy = v * Math.sin(C.yaw[i]);
  } else if (phase === PH.WIDE_OUT) {
    const speed = Math.hypot(vs, vy);
    const floor = C.v0[i] * D.wide.minShare;
    if (speed > floor && speed > 0) {
      const ns = Math.max(floor, speed - D.wide.brakeG * G_ACCEL * h);
      vs *= ns / speed;
      vy *= ns / speed;
    }
    // Understeer: the car turns only followShare of what the road turns.
    const rot = -kappa * vs * (1 - D.wide.followShare) * h;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const nvs = vs * c - vy * s;
    vy = vs * s + vy * c;
    vs = nvs;
    C.yaw[i] = Math.atan2(vy, Math.max(1e-6, vs)) + C.turn[i] * D.wide.yawDeg * DEG;
  } else if (phase === PH.WIDE_BACK) {
    const room = roomOf(C, sim, P);
    const offSide = C.y[i] > room.hi ? 1 : C.y[i] < room.lo ? -1 : 0;
    // It gives way at the edge, not further out: stopped beyond rejoin.edgeM it was never let back (Suzuka 2024: 40 s
    // on the grass for a 3 s error).
    const beyond = offSide > 0 ? C.y[i] - room.hi : offSide < 0 ? room.lo - C.y[i] : 0;
    const blocked = offSide !== 0 && !C.granted[i] && beyond <= D.rejoin.edgeM;
    // Giving way along the edge: it lifts (wide.brakeG) so that the cars arriving go by, then comes across.
    if (blocked) {
      const speed = Math.max(0, vs - D.wide.brakeG * G_ACCEL * h);
      vs = speed;
    }
    vy = blocked ? 0 : -offSide * D.wide.backRateMs;
    C.yaw[i] = Math.atan2(vy, Math.max(1, vs));
  } else if (phase === PH.PARK) {
    // Narrow street tracks can have less run-off than the requested parking offset.
    const width = C.turn[i] > 0 ? C.widthR[cellOf(C, P)] : C.widthL[cellOf(C, P)];
    const offset = Math.min(D.retired.parkOffEdgeM, Math.max(0, width - sim.side.spec.carWidth / 2));
    const target = C.turn[i] > 0 ? at(C, C.edgeR, P) + offset : at(C, C.edgeL, P) - offset;
    const there = C.turn[i] > 0 ? C.y[i] >= target : C.y[i] <= target;
    const crawl = D.retired.parkCrawlKmh / 3.6;
    vs = there ? Math.max(0, vs - D.retired.parkDecelG * G_ACCEL * h) : Math.max(Math.min(vs, crawl), vs - D.retired.parkDecelG * G_ACCEL * h);
    vy = there ? 0 : C.turn[i] * Math.min(D.retired.parkLateralMs, Math.max(0.5, vs));
    C.yaw[i] = Math.atan2(vy, Math.max(1, vs));
    if (there && vs <= 0) {
      vs = 0;
      vy = 0;
      C.phase[i] = PH.DONE;
      C.motion[i] = MOTION.PARKED;
      marshalsIfOff(state, i, push);
    }
  }
  C.vs[i] = vs;
  C.vy[i] = vy;
  C.P[i] = P + (vs * h) / (scale * C.len);
  let y = y0 + vy * h;
  // The barrier at the end of the run-off.
  const k = cellOf(C, C.P[i]);
  const wallR = at(C, C.edgeR, C.P[i]) + C.widthR[k];
  const wallL = at(C, C.edgeL, C.P[i]) - C.widthL[k];
  if (y > wallR || y < wallL) {
    const right = y > wallR;
    y = right ? wallR : wallL;
    const vn = Math.abs(vy);
    const W = D.wall;
    const severity = clamp((vn * 3.6 - W.severityKmh[0]) / (W.severityKmh[1] - W.severityKmh[0]), 0, 1);
    C.vy[i] = -W.restitution * vy;
    C.vs[i] = vs * (1 - W.scrub * clamp(vn / Math.max(1, Math.hypot(vs, vy)), 0, 1));
    if (C.phase[i] === PH.SLIDE || C.phase[i] === PH.WIDE_OUT) C.yawRate[i] += (right ? -1 : 1) * W.yawKickDegS * DEG * severity;
    if (C.phase[i] === PH.WIDE_OUT) {
      C.phase[i] = PH.WIDE_BACK;
      C.until[i] = sim.clock;
    }
    // One impact per hit: scraping along the barrier afterwards (the road turning into it) is not a new one until
    // wall.rehitSec have gone by or it comes in harder.
    if (vn * 3.6 >= W.severityKmh[0] && (sim.clock - C.lastHit[i] >= W.rehitSec || severity > C.lastSeverity[i] + W.rehitMargin)) {
      C.lastHit[i] = sim.clock;
      C.lastSeverity[i] = severity;
      impact(state, i, "wall", vn * 3.6, severity, right ? -1 : 1, 0, push);
    }
    if (C.cos[i] && severity >= W.retireAbove) {
      C.vs[i] = 0;
      C.vy[i] = 0;
      C.yawRate[i] = 0;
      C.phase[i] = PH.DONE;
      C.motion[i] = MOTION.CRASHED;
      marshalsIfOff(state, i, push);
    }
  }
  // Into the gravel at speed: a hit of its own (dust, stones), no bounce.
  const now = surfaceAt(C, C.P[i], y);
  if (now === SURFACE.GRAVEL && surface !== SURFACE.GRAVEL) {
    const kmh = Math.hypot(C.vs[i], C.vy[i]) * 3.6;
    if (kmh >= D.events.gravelImpactKmh) impact(state, i, "gravel", kmh, clamp(kmh / D.wall.severityKmh[1], 0, 1) * D.events.gravelSeverityShare, 0, 0, push);
  }
  C.y[i] = y;
};

/** A car stopped (or parked, or crashed) off the road calls the marshals of the nearest post. */
const marshalsIfOff = (state, i, push) => {
  const C = state._sim.crash;
  if (surfaceAt(C, C.P[i], C.y[i]) !== SURFACE.TRACK || C.cos[i]) marshals(state, i, true, push);
};

/** Phase changes made once per step (timers, the gap at the edge, the way back). Returns true when the car rejoins. */
const phaseStep = (state, i, push) => {
  const sim = state._sim;
  const C = sim.crash;
  const D = C.data;
  const phase = C.phase[i];
  const room = roomOf(C, sim, C.P[i]);
  const offSide = C.y[i] > room.hi ? 1 : C.y[i] < room.lo ? -1 : 0;
  const tooLong = sim.clock - C.t0[i] > D.rejoin.maxEpisodeSec;
  if (phase === PH.STOP && sim.clock >= C.until[i]) {
    C.phase[i] = PH.DRIVE;
    C.motion[i] = MOTION.OFF;
    C.until[i] = sim.clock;
  } else if (phase === PH.DRIVE) {
    // At the edge (or still on the road after a spin): wait for a gap before going onto the racing line.
    const edgeDist = offSide > 0 ? C.y[i] - room.hi : offSide < 0 ? room.lo - C.y[i] : 0;
    // Still on the asphalt (a spin that stayed on the road): it gets going at once - waiting there blocks the road.
    if (!C.granted[i] && offSide === 0) C.granted[i] = 1;
    if (!C.granted[i] && edgeDist <= D.rejoin.edgeM) {
      if (clearAt(state, C, i, C.P[i]) || tooLong) C.granted[i] = 1;
      else {
        C.phase[i] = PH.WAIT;
        C.motion[i] = MOTION.STOPPED;
        C.until[i] = sim.clock;
      }
    }
    if (C.granted[i] && offSide === 0 && Math.abs(C.yaw[i]) <= (D.rejoin.angleDeg + 5) * DEG) return true;
    if (tooLong && offSide === 0) return true;
  } else if (phase === PH.WAIT) {
    if (clearAt(state, C, i, C.P[i]) || sim.clock - C.until[i] > D.rejoin.maxWaitSec || tooLong) {
      C.granted[i] = 1;
      C.phase[i] = PH.DRIVE;
      C.motion[i] = MOTION.OFF;
    }
  } else if (phase === PH.WIDE_OUT) {
    const beyond = offSide > 0 ? C.y[i] - room.hi : offSide < 0 ? room.lo - C.y[i] : 0;
    if (beyond >= D.wide.outM || sim.clock - C.t0[i] >= D.wide.maxOutSec) {
      C.phase[i] = PH.WIDE_BACK;
      C.until[i] = sim.clock;
    }
  } else if (phase === PH.WIDE_BACK) {
    const edgeDist = offSide > 0 ? C.y[i] - room.hi : offSide < 0 ? room.lo - C.y[i] : 0;
    if (!C.granted[i] && edgeDist <= D.rejoin.edgeM && (clearAt(state, C, i, C.P[i]) || tooLong || sim.clock - C.until[i] > D.wide.maxWaitSec)) C.granted[i] = 1;
    if (offSide === 0) return true;
    // PISTA-FLUIDA PF-4 ronda 3 (Albert Park 2012 pc-4: Vergne parado en la hierba en WIDE_BACK, vs = vy = 0, y la carrera
    // sin terminar): a wide moment that came to a stop off the road drives back as any stopped car (DRIVE) once the
    // episode passes rejoin.maxEpisodeSec.
    if (tooLong) {
      C.phase[i] = PH.DRIVE;
      C.motion[i] = MOTION.OFF;
    }
  } else if (phase === PH.SLIDE && tooLong) {
    C.phase[i] = PH.DRIVE;
    C.motion[i] = MOTION.OFF;
  }
  if (C.marshal[i] >= 0 && (phase === PH.DRIVE || phase === PH.WIDE_BACK) && offSide === 0) marshals(state, i, false, push);
  return false;
};

/**
 * One step `dt` of an episode of car `i`, still racing: the sub-steps, then the phase. Returns true when the car is
 * back on the road (the caller puts it back in the ring with `rejoinCar`).
 */
export const crashStep = (state, i, push) => {
  const sim = state._sim;
  const C = sim.crash;
  const h = C.data.subStepSec;
  const k = Math.max(1, Math.round(sim.dt / h));
  for (let s = 0; s < k; s += 1) subStep(state, i, sim.dt / k, push);
  return phaseStep(state, i, push);
};

/** One step of a retired car moving for the view (CRASHED / PARKED end it). */
export const cosmeticStep = (state, i, push) => {
  const sim = state._sim;
  const C = sim.crash;
  if (C.phase[i] === PH.DONE || C.phase[i] === PH.NONE) return;
  const h = C.data.subStepSec;
  const k = Math.max(1, Math.round(sim.dt / h));
  for (let s = 0; s < k && C.phase[i] !== PH.DONE; s += 1) subStep(state, i, sim.dt / k, push);
  if (sim.clock - C.t0[i] > C.data.rejoin.maxEpisodeSec && C.phase[i] !== PH.DONE) {
    C.phase[i] = PH.DONE;
    C.motion[i] = C.cause[i] === CAUSE.CRASH ? MOTION.CRASHED : MOTION.PARKED;
    C.vs[i] = 0;
    C.vy[i] = 0;
  }
};

/**
 * Car `i` is back on the road: its lateral inside the room, no lateral speed, and the speed it accelerates from
 * (`rejoinV`, the pit exit's traction law). The episode's time is settled once that acceleration is over (settleStep).
 */
export const rejoinCar = (state, i) => {
  const sim = state._sim;
  const C = sim.crash;
  const k = Math.min(sim.side.m - 1, (frac(C.P[i]) * sim.side.m) | 0);
  const lat = clamp(C.y[i] - lineAt(C, C.P[i]), sim.side.lo[k], sim.side.hi[k]);
  sim.lat[i] = lat;
  sim.side.prev[i] = lat;
  sim.side.nV[i] = 0;
  sim.side.target[i] = lat;
  sim.rejoinV[i] = Math.max(0.5, Math.hypot(C.vs[i], C.vy[i]));
  C.off[i] = 0;
  C.motion[i] = MOTION.NORMAL;
  C.phase[i] = PH.NONE;
  C.yaw[i] = 0;
  C.yawRate[i] = 0;
  C.surface[i] = SURFACE.TRACK;
  C.settle[i] = 1;
};

/**
 * The time car `i` lost this step against its own pace (`rate`: time share a second at its pace there), while its
 * episode runs or until it is back up to speed. Returns the residual to settle (target − loss) once it is, else null.
 */
export const lossStep = (C, i, dt, dTau, rate, done, clock = 0) => {
  C.loss[i] += dt - dTau / Math.max(1e-9, rate);
  if (!done) return null;
  C.settle[i] = 0;
  C.log.push({ cause: C.cause[i], target: C.target[i], loss: C.loss[i], sec: clock - C.t0[i], v0: C.v0[i] });
  if (C.log.length > 512) C.log.shift();
  return C.target[i] - C.loss[i];
};

// ------------------------------------------------------------------ the view's contract (§3.1)

/** §3.1 damage packed in the trail (`dm`): fw(2) rw(2) fl(2) sfl(2) sfr(2) srl(2) srr(2) pfl pfr prl prr, from bit 0. */
export const packDamage = (states) => {
  if (!states) return 0;
  const s = states.susp || [0, 0, 0, 0];
  const p = states.puncture || [false, false, false, false];
  return (
    (states.frontWing & 3) |
    ((states.rearWing & 3) << 2) |
    ((states.floor & 3) << 4) |
    ((s[0] & 3) << 6) |
    ((s[1] & 3) << 8) |
    ((s[2] & 3) << 10) |
    ((s[3] & 3) << 12) |
    ((p[0] ? 1 : 0) << 14) |
    ((p[1] ? 1 : 0) << 15) |
    ((p[2] ? 1 : 0) << 16) |
    ((p[3] ? 1 : 0) << 17)
  );
};

/** The inverse of packDamage (the view's side of the trail). */
export const unpackDamage = (bits) => ({
  frontWing: bits & 3,
  rearWing: (bits >> 2) & 3,
  floor: (bits >> 4) & 3,
  susp: [(bits >> 6) & 3, (bits >> 8) & 3, (bits >> 10) & 3, (bits >> 12) & 3],
  puncture: [Boolean((bits >> 14) & 1), Boolean((bits >> 15) & 1), Boolean((bits >> 16) & 1), Boolean((bits >> 17) & 1)],
});

/** Metres beyond the painted edge of a car at (P, y), its side and whether it is going out or coming back; null on the road. */
const offTrackOf = (C, i, P, y) => {
  const r = at(C, C.edgeR, P);
  const l = at(C, C.edgeL, P);
  if (y <= r && y >= l) return null;
  const out = C.phase[i] === PH.SLIDE || C.phase[i] === PH.WIDE_OUT || C.phase[i] === PH.STOP;
  return { metres: Math.round((y > r ? y - r : l - y) * 100) / 100, side: y > r ? 1 : -1, phase: out ? "OUT" : "REJOIN" };
};

/**
 * §3.1 for car `i`: `yaw` (rad), `motion`, `surface`, `smoke {kind, rate}`, the pose of a retired car moving for the
 * view (`progress`, `lateral`, `v`; null for the others: the race's own) and `limp` (share left). `lockup` is true while
 * an error starts with a lock-up (stepRace lonOf). `failure` (car.failure, INC-3) sets the smoke when present.
 */
export const crashView = (sim, i, car, lockup) => {
  const C = sim.crash;
  const D = C.data;
  const moving = C.off[i] === 1 || C.cos[i] === 1;
  const shown = moving || C.motion[i] !== MOTION.NORMAL ? C.motion[i] : MOTION.NORMAL;
  // INC-3 (§4.4): a car in a failure's symptom is LIMP for the view (it races on, slower, smoking).
  const motion = shown === MOTION.NORMAL && C.failPhase[i] === 1 ? MOTION.LIMP : shown;
  const P = moving ? C.P[i] : sim.P[i];
  const y = moving ? C.y[i] : sim.lat[i] + lineAt(C, P);
  const surface = moving ? surfaceAt(C, P, y) : surfaceAt(C, P, y) === SURFACE.TRACK ? SURFACE.TRACK : SURFACE.KERB;
  const speed = moving ? Math.hypot(C.vs[i], C.vy[i]) : sim.v[i];
  let kind = SMOKE.NONE;
  let rate = 0;
  const failure = car && car.failure;
  const failPhase = C.failPhase[i];
  const failRate = failure && failure.smoke && failPhase ? failureSmokeRate(C, i, failure, sim.clock) : 0;
  if (failRate > 0) {
    kind = failure.smoke;
    rate = failRate;
  } else if (motion === MOTION.SLIDE && sim.clock < C.smokeUntil[i] && speed > 1) {
    kind = SMOKE.TYRE;
    rate = D.smoke.slideRate;
  } else if (lockup) {
    kind = SMOKE.TYRE;
    rate = D.smoke.lockupRate;
  } else if (moving && (surface === SURFACE.GRASS || surface === SURFACE.GRAVEL) && speed * 3.6 >= D.smoke.dustMinKmh) {
    kind = SMOKE.DUST;
    rate = D.smoke.dustRate;
  }
  return {
    yaw: motion === MOTION.NORMAL ? 0 : Math.round(C.yaw[i] * 1000) / 1000,
    motion,
    surface,
    smoke: { kind, rate },
    pose: C.cos[i] === 1 ? { progress: C.P[i], lateral: Math.round((y - lineAt(C, P)) * 1000) / 1000, v: Math.round(speed * 100) / 100 } : null,
    offLateral: C.off[i] === 1 ? Math.round((y - lineAt(C, P)) * 1000) / 1000 : null,
    // SIM-7's `offTrack` (metres beyond the painted edge, side, OUT / REJOIN) for an episode of a car still racing:
    // already inside `lateral` (§3.1), kept for the readers of the old contract.
    offTrack: C.off[i] === 1 ? offTrackOf(C, i, P, y) : undefined,
    limp: failPhase === 1 && failure ? failure.limp || D.retired.limpShare : motion === MOTION.LIMP ? D.retired.limpShare : 1,
  };
};

/**
 * INC-3 in the step mode (§4.4): the failure smoke's rate - growing over the symptom from `symptomStartShare` of
 * `failureRate`, full when the car stops, then fading over `failureFadeSec` (fire twice as long).
 */
export const failureSmokeRate = (C, i, failure, clock) => {
  const D = C.data.smoke;
  const since = clock - C.failSince[i];
  if (C.failPhase[i] === 1) {
    const grow = failure.symptomSec > 0 ? clamp(since / failure.symptomSec, 0, 1) : 1;
    return Math.round(D.failureRate * (D.symptomStartShare + (1 - D.symptomStartShare) * grow));
  }
  if (C.failPhase[i] === 2) {
    const fade = D.failureFadeSec * (failure.smoke === SMOKE.FIRE ? 2 : 1);
    return Math.max(0, Math.round(D.failureRate * (1 - since / fade)));
  }
  return 0;
};

/**
 * Car `i`'s failure enters `phase` (1 symptom, 2 stopped) now: the §3.2 `failure` event for the view, the HUD and the radio.
 */
export const failurePhase = (state, i, phase, push) => {
  const sim = state._sim;
  const C = sim.crash;
  const failure = state.cars[i].failure;
  if (!C || !failure || C.failPhase[i] >= phase) return;
  C.failPhase[i] = phase;
  C.failSince[i] = sim.clock;
  push({ type: "failure", carId: state.cars[i].id, component: failure.component, mode: failure.mode, smoke: failure.smoke || 0, phase: phase === 1 ? "symptom" : "stop", s: Math.round(frac(sim.P[i]) * 1e5) / 1e5 });
};

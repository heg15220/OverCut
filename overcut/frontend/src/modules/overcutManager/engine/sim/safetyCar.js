/**
 * Neutralisations: the safety car and the VSC (SIM-5, docs/manager/F1M24-GAMEPLAY.md §2.11; RF-SIM-10, RF-SIM-01,
 * RF-SIM-15, RNF-05, RNF-07).
 *
 * Shared by both modes (race.js and the step simulation):
 *
 *   deploy      an incident `{ s, onTrack, severity }` - a car stopped on the track brings the safety car, one in
 *               the run-off the VSC (or a yellow) - with the circuit's measured rate (`calendar[].scRate` of the pack,
 *               race-sim.json neutralisation.circuitRate) and the marshals' cleanup drawn on its own `seed::neutral`
 *               stream (a log-normal measured in OpenF1 race_control, neutralisation.cleanup). The quick mode turns it
 *               into whole laps (quickLapsOf); the step mode runs it as below.
 *   pit lane    closed while the train forms in the eras that closed it (era-defaults.json scPitClosed).
 *
 * Step mode only (stepRace.js calls neutralStep before the cars move and neutralAfter once they have):
 *
 *   safety car  a car of its own on the ring (`sim.neutral`), out of the end of the pit limiter, on the circuit's trace
 *               with the straights capped at the era's road car (race-sim.json safetyCar.sc.cars) and scaled so its
 *               lap lasts safetyCar.lapFactor x the base lap - the quick mode's (SRS 4.2). Phases (§1.7 `sc`):
 *               DEPLOYED (in the pit lane) → PICKUP (waiting for the leader; the cars between them are waved by) →
 *               TRAIN (≤ trainMaxLengths car lengths apart, FIA art. 55.7/55.10; until the cleanup is done and the
 *               train grouped) → UNLAPPING (the era's lapped cars pass the train and the SC, art. 55.13) →
 *               IN_THIS_LAP (lights off; into the pit lane at the next entry, art. 55.14) → RESTART (the leader sets
 *               the pace; nobody passes before the era's restart line, art. 55.8).
 *   VSC         a delta per car: the minimum time is the trace x safetyCar.virtualLapFactor, minisector by minisector
 *               (FIA art. 56.5); each driver keeps vsc.marginSec over it by his precision; «VSC ENDING» and the green
 *               anywhere on the lap between the era's minSec and maxSec later (art. 56.7).
 *
 *   wet start   SIM-C4 (F1M24-CHINA GS-12, FIA 2024 arts. 49, 51, 52): with the era's procedure and the line above
 *               the intermediate's capacity at the start, the SC leads from the grid (START_BEHIND_SC) for the laps
 *               wetStartOf counts from the forecast water, then goes in with a "standing" or "rolling" release.
 *   weave       SIM-C4 (AUD-C9): behind the SC every car zigzags and breathes on the throttle (weaveOf), measured
 *               in OpenF1 location/car_data, so nothing stays frozen for 30 s.
 *
 * Nothing here draws on a race stream: the cleanup and the VSC warning are on `seed::neutral`, the weave's phases on
 * `seed::weave` (RF-SIM-15).
 */

import balance from "../../data/balance/race-sim.json";
import dynamics from "../../data/balance/safety-car-dynamics.json";
import pitBalance from "../../data/balance/race-pit.json";
import { clamp, createStream } from "../../../overcutTrayectoria/engine/rng";
import { cornerNoiseSigmaOf } from "../drivers/skills";
import { lengthCleanupOf } from "../raceLength";
import { trackDataFor } from "../trackData";
import { roomAt } from "./lateral";
import { crossed } from "./trackTables";

export const SC_BALANCE = balance.safetyCar;
export const VSC_BALANCE = balance.vsc;
export const NEUTRAL_BALANCE = balance.neutralisation;

// SIM-C4 (GS-12): START_BEHIND_SC - the race starts behind the safety car in the wet (FIA 2024 art. 49): it leads the
// field away from the grid as a TRAIN would, for the laps race.js wetStartOf counted from the water.
export const SC_PHASE = { DEPLOYED: 0, PICKUP: 1, TRAIN: 2, UNLAPPING: 3, IN_THIS_LAP: 4, RESTART: 5, START_BEHIND_SC: 6 };
export const SC_PHASES = ["DEPLOYED", "PICKUP", "TRAIN", "UNLAPPING", "IN_THIS_LAP", "RESTART", "START_BEHIND_SC"];
export const WEAVE_BALANCE = SC_BALANCE.weave;

const frac = (value) => value - Math.floor(value);
const round = (value, digits = 3) => Math.round(value * 10 ** digits) / 10 ** digits;
const Z90 = 1.2815515655446004;

// ------------------------------------------------------------------ both modes

/** The race's own stream for neutralisations (RF-SIM-15): its draws never move another one. */
export const neutralStream = (state) => {
  if (!state._neutral) state._neutral = createStream(`${state.seed}::neutral`);
  return state._neutral;
};

/** The circuit's safety-car factor: the pack's measured scRate over the reference, clamped; 1 without one. */
export const circuitScFactor = (race) => {
  const rate = race && Number.isFinite(race.scRate) ? race.scRate : null;
  if (rate === null) return 1;
  const c = NEUTRAL_BALANCE.circuitRate;
  return clamp(rate / c.reference, c.min, c.max);
};

/** How bad the incident is for the marshals, by the retirement's reason (neutralisation.severity). */
export const severityOf = (reason, debris = false) => (debris ? NEUTRAL_BALANCE.severity.debris : NEUTRAL_BALANCE.severity.byReason[reason] || NEUTRAL_BALANCE.severity.default);

/** Seconds the marshals need (a log-normal on its measured median and p90, cut to [p10, p90]), VSC shorter. */
export const cleanupOf = (stream, { virtual, severity }) => {
  const c = NEUTRAL_BALANCE.cleanup;
  const spread = c.base;
  const sigma = Math.log(spread.p90 / spread.median) / Z90;
  const held = clamp(spread.median * Math.exp(sigma * stream.normal()), spread.p10, spread.p90);
  return held * (virtual ? c.offTrackFactor : 1) * (c.perSeverity[severity] ?? 1);
};

/** The quick mode's whole laps for a neutralisation of `cleanupSec` (neutralisation.laps). */
export const quickLapsOf = ({ cleanupSec, virtual, rules, baseLap }) => {
  const L = NEUTRAL_BALANCE.laps;
  if (virtual) {
    const warn = rules.raceControl.vscEndingWarn;
    const wait = warn ? (warn.minSec + warn.maxSec) / 2 : 0;
    return Math.max(L.minVsc, Math.round((cleanupSec + wait) / (baseLap * SC_BALANCE.virtualLapFactor)));
  }
  const unlap = rules.raceControl.sc && rules.raceControl.sc.unlapping ? L.unlappingSec : 0;
  return Math.max(L.minSc, Math.round((cleanupSec + unlap) / (baseLap * SC_BALANCE.lapFactor)) + L.inThisLapLaps);
};

/**
 * RF-SIM-10: race control neutralises the race for an incident: `state.safetyCar` with the quick mode's laps, the
 * cleanup (s), the incident `{ s, onTrack, severity, corner }` and the leader's lap it came out on. The caller pushes
 * the event. `virtual` = the car is off the racing surface (the VSC).
 */
export const deployNeutralisation = (state, { virtual, reason = null, share = null, corner = null, rules, lap, debris = false }) => {
  const severity = severityOf(reason, debris);
  const cleanupSec = cleanupOf(neutralStream(state), { virtual, severity }) * lengthCleanupOf(state.race, state.laps);
  state.safetyCar = {
    laps: quickLapsOf({ cleanupSec, virtual, rules, baseLap: state.race.baseLap }),
    virtual: Boolean(virtual),
    cleanupSec: round(cleanupSec, 1),
    incident: { s: Number.isFinite(share) ? round(frac(share), 4) : null, onTrack: !virtual, severity, corner: corner ?? null },
    deployedLap: lap,
  };
  return state.safetyCar;
};

/**
 * RF-SIM-10: a new incident while the field is already neutralised: the marshals need longer. The laps left (quick mode)
 * and the end of the cleanup (step mode) never get shorter.
 */
export const extendNeutralisation = (state, { virtual, reason, rules }) => {
  const sc = state.safetyCar;
  const cleanupSec = cleanupOf(neutralStream(state), { virtual, severity: severityOf(reason) }) * lengthCleanupOf(state.race, state.laps);
  sc.laps = Math.max(sc.laps || 0, quickLapsOf({ cleanupSec, virtual, rules, baseLap: state.race.baseLap }));
  const N = state._sim && state._sim.neutral;
  if (N && N.ref === sc) N.cleanupUntil = Math.max(N.cleanupUntil, state._sim.clock + cleanupSec);
};

/** Is the neutralisation already ending (VSC ENDING, the safety car on its way in)? A new incident waits for the green. */
export const neutralEnding = (sim) => {
  const N = sim.neutral;
  return Boolean(N && (N.virtual ? N.ending : N.phase === SC_PHASE.IN_THIS_LAP || N.phase === SC_PHASE.RESTART));
};

/**
 * RF-SIM-12 / SIM-5 (era-defaults.json scPitClosed, 2007-08 pending): is the pit lane closed to this car now? Only
 * under a real safety car in an era that closed it, until the train has formed (step mode) or on the lap the SC came
 * out (quick mode); a punctured car may always come in.
 */
export const pitClosedFor = (state, car, rules, lap) => {
  // A dry tank comes in all the same, and is penalised for it (Rosberg and Kubica, Singapore 2008: race.js pitDecision).
  if (car.puncture || (rules.refuelling && car.fuel < 1 - 1e-6)) return false;
  return pitLaneShut(state, rules, lap);
};

/** Is the pit lane closed, whoever asks? */
export const pitLaneShut = (state, rules, lap) => {
  const sc = state.safetyCar;
  if (!sc || sc.virtual || sc.red || !rules.raceControl.sc || !rules.raceControl.sc.pitClosed) return false;
  const N = state._sim && state._sim.neutral;
  if (N && N.ref === sc) return !N.groupedOnce;
  return sc.deployedLap === lap;
};

// ------------------------------------------------------------------ wet start (SIM-C4, GS-12), both modes

const WET = balance.raceControl.wet;

/**
 * RF-SIM-10 / F1M24-CHINA GS-12 (FIA 2024 arts. 49, 51 and 52; era-defaults.json wetStart, race-sim.json
 * raceControl.wet.startBehindSc): does this race start behind the safety car? Null unless the era has the procedure
 * (`rules.raceControl.wetStart`) and the water on the racing line at the start (`weather.water[0]`) reaches
 * interCapacityShare × the year's intermediate capacity (`capacityMm`, engine/weather capacityFor). Otherwise
 * `{ laps, standingAfter, tyre, mandatory, capacityMm }`: the safety car leads `laps` laps - up to the first lap whose
 * forecast water is below endShare × that capacity, within [minLaps, maxLaps]; no draw, so both modes and every
 * replay count the same - and every car starts on `tyre`: the full wet where the era makes it compulsory, otherwise
 * the tyre for the water (`tyreFor`, an inter only where the era allows it). Pure.
 */
export const wetStartOf = ({ rules, weather, laps, capacityMm, tyreFor = () => "wet" }) => {
  const procedure = rules && rules.raceControl && rules.raceControl.wetStart;
  const water = weather && Array.isArray(weather.water) ? weather.water : null;
  if (!procedure || !water || !(capacityMm > 0)) return null;
  const cfg = WET.startBehindSc;
  const h0 = water[0] ?? 0;
  if (!(h0 >= cfg.interCapacityShare * capacityMm)) return null;
  const last = Math.max(1, Math.min(cfg.maxLaps, laps - 1));
  let count = Math.min(cfg.minLaps, last);
  while (count < last && (water[count] ?? 0) >= cfg.endShare * capacityMm) count += 1;
  const own = tyreFor(h0);
  const tyre = procedure.wetTyresMandatory ? "wet" : own === "inter" && !procedure.intersAllowed ? "wet" : own || "wet";
  return { laps: count, standingAfter: procedure.standingAfter, tyre, mandatory: procedure.wetTyresMandatory, capacityMm };
};

/**
 * SIM-C4 (FIA 2024 art. 51 / 52): how the race starts as the wet-start safety car comes in on lap `lap`: "standing"
 * (back to the grid) where the era has it and the water is below rollingAboveShare × the capacity, else "rolling".
 */
export const wetReleaseOf = (state, lap) => {
  const wet = state.wetStart;
  if (!wet) return null;
  const water = state.weather && state.weather.water ? state.weather.water[Math.min(Math.max(0, lap), state.weather.water.length - 1)] ?? 0 : 0;
  return wet.standingAfter && water < WET.startBehindSc.rollingAboveShare * wet.capacityMm ? "standing" : "rolling";
};

/** The control event of the wet start's release (`{type: "control", kind: "standingStart"|"rollingStart", lap}`). */
export const wetReleaseEvent = (release, lap) => ({ type: "control", kind: release === "standing" ? "standingStart" : "rollingStart", lap });

// ------------------------------------------------------------------ step mode

// ------------------------------------------------------------------ the vehicle (PF-3, safety-car-dynamics.json)
//
// PF-3 (docs/manager/PISTA-FLUIDA.md; RF-SIM-10, RF-SIM-01, RNF-07): the safety car moves as ITS car - a road GT - and
// not as a slowed-down F1. Before (11/12/2026) it followed the circuit's F1 trace shape scaled to its lap, with the
// straights capped at the era's road car: up to 41 m/s² of braking and 62 m/s² sideways (Monza), 5 m/s² of
// acceleration whatever the speed and an instant drop to any lower target. Now:
//
//   profile   target speed per DISTANCE bin: √(grip / κ) on the centreline's curvature (smoothed), forward pass with
//             traction and power against drag and rolling resistance, backward pass with the brakes, both inside the
//             friction circle - at a pace share k of the car's limits (the same k for all), found by bisection so
//             that its lap, driven with the dynamics below, lasts lapFactor × the base lap (the quick mode's, SRS 4.2)
//   drive     substeps of dt: the speed error corrected in responseSec, looking lookAheadSec ahead, the jerk bounded,
//             always inside the full physical limits of the car (driveToward)
//   lane      out of the end of the limiter from rest, full throttle to the track; at the end into the pit lane at
//             the entry, braking for the limiter, along it, parked at its end (FIA: the SC's place)
//   lateral   from the pit-side edge at the exit to the centre, and to that edge for the entry (2nd order)
//   train     the cars behind follow it (and each other) with the intelligent driver model (scRateCap)

const DYN = dynamics;
const DRIVE = DYN.drive;
const KMH = 1 / 3.6;
const clampTo = (value, lo, hi) => (value < lo ? lo : value > hi ? hi : value);

/** The safety car's vehicle for the year (safety-car-dynamics.json eras → vehicles), with its id. */
export const scVehicleOf = (year) => {
  const row = DYN.eras.find((r) => year >= r.from && year <= r.to) || DYN.eras[DYN.eras.length - 1];
  return { id: row.vehicle, ...DYN.vehicles[row.vehicle] };
};

/** Its limits in SI units: mass, wheel power, top speed, traction, brakes, lateral grip and drag area. */
export const scLimitsOf = (vehicle) => ({
  m: vehicle.massKg,
  power: vehicle.powerKw * 1000 * vehicle.drivelineEfficiency,
  vTop: vehicle.topKmh * KMH,
  aTrac: vehicle.tractionMps2,
  aBrake: vehicle.brakeMps2,
  aLat: vehicle.lateralMps2,
  dragK: (0.5 * DYN.airDensity * vehicle.cd * vehicle.frontalAreaM2) / vehicle.massKg,
  roll: vehicle.rollingResistance * DYN.g,
  wheelbase: vehicle.wheelbaseM,
});

const resistOf = (lim, v) => lim.dragK * v * v + lim.roll;

/** Most forward acceleration (m/s²) at `v` with a share `k` of traction and power, net of drag; 0 at the top speed. */
export const scAccelMax = (lim, v, k = 1) => (v >= lim.vTop ? 0 : Math.min(k * lim.aTrac, (k * lim.power) / (lim.m * Math.max(v, 1))) - resistOf(lim, v));

/** Most deceleration (m/s², positive) at `v` with a share `k` of the brakes, drag helping. */
export const scBrakeMax = (lim, v, k = 1) => k * lim.aBrake + resistOf(lim, v);

/**
 * Curvature (1/m) of the racing line - where the safety car drives, as every car (trackData.js: the mesh's line or the
 * solved one) - per distance bin of the centreline, averaged over ±curvatureSmoothM. Its sign is the solver's.
 */
const curvatureOf = (track, M, L) => {
  const K = trackDataFor(track).kappa;
  const D = track.dist;
  const n = K.length;
  const raw = new Float64Array(M);
  let p = 0;
  for (let b = 0; b < M; b += 1) {
    const d = ((b + 0.5) / M) * track.length;
    while (p < n - 1 && D[p + 1] <= d) p += 1;
    const q = (p + 1) % n;
    const span = (p + 1 < D.length ? D[p + 1] : track.length) - D[p];
    const t = span > 0 ? clampTo((d - D[p]) / span, 0, 1) : 0;
    raw[b] = K[p] + (K[q] - K[p]) * t;
  }
  const w = Math.max(1, Math.round(DYN.profile.curvatureSmoothM / (L / M)));
  const kappa = new Float64Array(M);
  let sum = 0;
  for (let k = -w; k <= w; k += 1) sum += raw[((k % M) + M) % M];
  for (let b = 0; b < M; b += 1) {
    kappa[b] = sum / (2 * w + 1);
    sum += raw[(b + w + 1) % M] - raw[(((b - w) % M) + M) % M];
  }
  return kappa;
};

/** Target speed per distance bin at pace share `k` (m/s): corners by grip, forward by traction/power, backward by brakes. */
export const scSpeedProfile = (lim, kappa, ds, k) => {
  const M = kappa.length;
  const vc = new Float64Array(M);
  const aLat = k * lim.aLat;
  for (let b = 0; b < M; b += 1) {
    const c = Math.abs(kappa[b]);
    vc[b] = Math.max(DYN.profile.minSpeedMps, Math.min(lim.vTop, c > 1e-9 ? Math.sqrt(aLat / c) : Infinity));
  }
  const room = (v, b) => {
    const u = Math.min(1, (v * v * Math.abs(kappa[b])) / aLat);
    return Math.sqrt(1 - u * u);
  };
  const fwd = Float64Array.from(vc);
  for (let pass = 0; pass < 2; pass += 1) {
    for (let b = 0; b < M; b += 1) {
      const c = (b + 1) % M;
      const a = scAccelMax(lim, fwd[b], k) * room(fwd[b], b);
      const v = Math.sqrt(Math.max(0, fwd[b] * fwd[b] + 2 * Math.max(0, a) * ds));
      if (v < fwd[c]) fwd[c] = v;
    }
  }
  const bwd = Float64Array.from(vc);
  for (let pass = 0; pass < 2; pass += 1) {
    for (let b = M - 1; b >= 0; b -= 1) {
      const c = (b + 1) % M;
      const v = Math.sqrt(bwd[c] * bwd[c] + 2 * scBrakeMax(lim, bwd[c], k) * room(bwd[c], c) * ds);
      if (v < bwd[b]) bwd[b] = v;
    }
  }
  const out = new Float64Array(M);
  for (let b = 0; b < M; b += 1) out[b] = Math.max(DYN.profile.minSpeedMps, Math.min(fwd[b], bwd[b]));
  return out;
};

/** Linear lookup of a per-distance-bin array at distance share P. */
const binAt = (arr, P) => {
  const M = arr.length;
  const x = frac(P) * M - 0.5;
  const i = Math.floor(x);
  const t = x - i;
  const a = arr[((i % M) + M) % M];
  const b = arr[(((i + 1) % M) + M) % M];
  return a + (b - a) * t;
};

/**
 * One step `dt` of the driver: substeps of dt/substeps towards `targetAt(m)` (the target speed m metres ahead), the
 * speed error corrected in responseSec looking lookAheadSec ahead, the jerk bounded at jerkMps3, inside the car's full
 * limits within the friction circle (`kappaAt(m)` the curvature there). `st` = { v, a } is updated; returns the metres
 * travelled. Pure apart from `st`.
 */
export const driveToward = (lim, st, dt, targetAt, kappaAt) => {
  const n = DRIVE.substeps;
  const h = dt / n;
  const jerk = DRIVE.jerkMps3 * h;
  let moved = 0;
  for (let k = 0; k < n; k += 1) {
    const look = st.v * DRIVE.lookAheadSec;
    const vT = Math.min(targetAt(moved), targetAt(moved + look));
    const u = Math.min(0.95, (st.v * st.v * Math.abs(kappaAt(moved))) / lim.aLat);
    const room = Math.sqrt(1 - u * u);
    const hi = Math.max(0, scAccelMax(lim, st.v, 1)) * room;
    const lo = -scBrakeMax(lim, st.v, 1) * room;
    const cmd = clampTo((vT - st.v) / DRIVE.responseSec, lo, hi);
    const a = clampTo(clampTo(cmd, st.a - jerk, st.a + jerk), lo, hi);
    const v1 = Math.max(0, st.v + a * h);
    moved += 0.5 * (st.v + v1) * h;
    st.v = v1;
    st.a = v1 > 0 || a > 0 ? a : 0;
  }
  return moved;
};

/** Seconds of the second of two flying laps driven on `profile` (the dynamics the race uses), from its speed at 0. */
const dynamicLap = (lim, profile, kappa, L, dt) => {
  const st = { v: profile[0], a: 0 };
  let P = 0;
  let t = 0;
  let mark = null;
  for (let guard = 0; guard < 1e6; guard += 1) {
    const P0 = P;
    const moved = driveToward(lim, st, dt, (m) => binAt(profile, P0 + m / L), (m) => binAt(kappa, P0 + m / L));
    P += moved / L;
    t += dt;
    if (mark === null && P >= 1) mark = t - (dt * (P - 1) * L) / Math.max(1e-9, moved);
    if (P >= 2) return t - (dt * (P - 2) * L) / Math.max(1e-9, moved) - mark;
  }
  return Infinity;
};

/**
 * The safety car's profile for this race, cached on the sim: `vD` per distance bin and `kappa` (signed curvature) per
 * distance bin; `v` per time-share bin for the pit stop preview (pitLane.js scBinsOf); the vehicle, its limits, the
 * pace share found and the lap it drives.
 */
const profileOf = (sim, state) => {
  if (sim.scProfile) return sim.scProfile;
  const { tables } = sim;
  const M = tables.M;
  const L = tables.length;
  const lapSec = state.race.baseLap * SC_BALANCE.lapFactor;
  const vehicle = scVehicleOf(sim.rules.year ?? state.year);
  const lim = scLimitsOf(vehicle);
  const kappa = curvatureOf(sim.lane.circuit, M, L);
  const ds = L / M;
  const lapAt = (k) => dynamicLap(lim, scSpeedProfile(lim, kappa, ds, k), kappa, L, sim.dt);
  const P = DYN.pace;
  let share;
  if (lapAt(P.maxShare) >= lapSec) share = P.maxShare;
  else if (lapAt(P.minShare) <= lapSec) share = P.minShare;
  else {
    let lo = P.minShare;
    let hi = P.maxShare;
    for (let it = 0; it < P.iterations; it += 1) {
      const mid = (lo + hi) / 2;
      if (lapAt(mid) > lapSec) lo = mid;
      else hi = mid;
    }
    share = hi;
  }
  const vD = scSpeedProfile(lim, kappa, ds, share);
  const v = new Float64Array(M);
  for (let j = 0; j < M; j += 1) v[j] = binAt(vD, (tables.dOfTau[j] + tables.dOfTau[j + 1]) / 2);
  sim.scProfile = { v, vD, kappa, lim, vehicle, share, lapSec: lapAt(share), targetLapSec: lapSec, top: lim.vTop };
  return sim.scProfile;
};

const speedAt = (sim, profile, P) => binAt(profile.vD, P);

/** Distance share on the track of `s` metres along the pit lane (entry → line → exit), as stepRace's laneTau. */
const laneDistance = (sim, s) => {
  const { geo } = sim.lane;
  const { pitEntryTau, pitExitTau, dOfTau, M } = sim.tables;
  const tau = s < geo.lineS ? Math.min(0.999999, pitEntryTau + (1 - pitEntryTau) * (s / geo.lineS)) : pitExitTau * ((s - geo.lineS) / Math.max(1e-9, geo.total - geo.lineS));
  const x = frac(tau) * M;
  const i = Math.min(M - 1, x | 0);
  return dOfTau[i] + (dOfTau[i + 1] - dOfTau[i]) * (x - i);
};

/** The race leader on the track (the first car in race order that is running and not in the pit lane). */
const leaderOf = (state) => {
  const sim = state._sim;
  for (let k = 0; k < sim.n; k += 1) {
    const i = sim.order[k];
    if (sim.active[i] && sim.inPit[i] === 0 && state.cars[i].status === "running") return i;
  }
  return -1;
};

/** Each driver's VSC margin (s over the delta): vsc.marginSec by his corner-noise sigma against the field's. */
const marginsOf = (state) => {
  const sim = state._sim;
  const sig = state.cars.map((car) => cornerNoiseSigmaOf(car));
  const mean = sig.reduce((sum, v) => sum + v, 0) / Math.max(1, sig.length) || 1;
  const [lo, hi] = VSC_BALANCE.precisionClamp;
  return Float64Array.from(sig, (v) => VSC_BALANCE.marginSec * clamp(mean > 0 ? v / mean : 1, lo, hi)).subarray(0, sim.n);
};

/** A new neutralisation from race.js (`state.safetyCar` the step sim has not taken on yet). */
const spawn = (state) => {
  const sim = state._sim;
  const sc = state.safetyCar;
  const lapSec = state.race.baseLap * SC_BALANCE.lapFactor;
  if (sc.virtual) {
    sim.neutral = {
      ref: sc,
      virtual: true,
      since: sim.clock,
      cleanupUntil: sim.clock + (Number.isFinite(sc.cleanupSec) ? sc.cleanupSec : Math.max(1, sc.laps) * state.race.baseLap * SC_BALANCE.virtualLapFactor),
      ending: false,
      endingAt: null,
      delta: new Float64Array(sim.n),
      margin: marginsOf(state),
    };
    sc.ending = false;
    return;
  }
  const leader = leaderOf(state);
  const profile = profileOf(sim, state);
  // A rolling restart after a red flag: the SC already leads the field, for its laps from race.js.
  // SIM-C4 (GS-12): a wet start - the SC leads the field away from the grid (START_BEHIND_SC) for sc.laps laps.
  const wetStart = Boolean(sc.wetStart);
  const rolling = wetStart || !Number.isFinite(sc.cleanupSec);
  const N = {
    ref: sc,
    virtual: false,
    wetStart,
    wetLaps: wetStart ? Math.max(1, sc.laps || 1) : 0,
    dueAt: null,
    phase: wetStart ? SC_PHASE.START_BEHIND_SC : rolling ? SC_PHASE.TRAIN : SC_PHASE.DEPLOYED,
    since: sim.clock,
    cleanupUntil: sim.clock + (rolling ? Math.max(0, (sc.laps || 1) - 1) * lapSec : sc.cleanupSec),
    P: 0,
    v: 0,
    inLane: !rolling,
    laneS: 0,
    lightsOn: true,
    gone: false,
    offAt: null,
    passedLineAt: null,
    groupedOnce: false,
    forced: false,
    unlap: new Uint8Array(sim.n),
    profile,
    // PF-3: its longitudinal acceleration (m/s²), its sideways offset (m, + right) and rate, and the drive home
    // through the pit lane at the end (`home`, then `parked`).
    a: 0,
    lat: 0,
    latV: 0,
    home: false,
    parked: false,
  };
  // A new safety car: the last one has parked.
  sim.scHome = null;
  const Pl = leader >= 0 ? sim.P[leader] : 0;
  if (rolling) {
    N.P = Pl + SC_BALANCE.trainGapMetres / sim.tables.length;
    // It leaves at the field's speed: still ahead of the pole at a wet start (gridSnapshot draws it there before).
    N.v = Math.min(leader >= 0 ? sim.v[leader] : 0, speedAt(sim, profile, N.P));
  } else {
    // Out of the end of the limiter, where it waits (from rest, safety-car-dynamics.json drive.startFromRest).
    N.laneS = Math.max(0, Math.min(sim.lane.geo.limitToS, sim.lane.geo.total));
    N.v = DRIVE.startFromRest ? 0 : sim.lane.vLimit;
    N.P = Pl + frac(laneDistance(sim, N.laneS) - Pl);
  }
  sim.neutral = N;
  sc.phase = SC_PHASES[N.phase];
  sc.lightsOn = true;
};

/** The neutralisation is over: green flag, DRS waits after it (RF-SIM-08), `sc-in` as the quick mode pushes it. */
const endNeutral = (state, push) => {
  const sim = state._sim;
  const N = sim.neutral;
  const lap = state.lap;
  state.safetyCar = null;
  state.restartLap = lap;
  sim.neutral = null;
  // PF-3: a safety car still driving home through the pit lane goes on there (the view draws it until it parks).
  if (N.home && !N.parked) sim.scHome = N;
  if (sim.unlapSide) sim.unlapSide.fill(0);
  push(state, sim.leaderLap, { type: "sc-in", virtual: N.virtual, t: round(sim.clock) });
  // SIM-C4 (GS-12, FIA 2024 art. 51.1): after a wet start behind the SC with a standing start, the field goes back to
  // its grid slots at this line - lined up as stepRace.js lines up a red flag (formGrid), without its tyres or restart.
  if (N.wetStart && state.wetStart && state.wetStart.release === "standing") {
    sim.red = { reason: "wetStart", wetStart: true, lineUpLap: null };
    state.safetyCar = { laps: 0, virtual: false, red: true, wetGrid: true, since: lap };
  }
};

const setPhase = (state, N, phase, push, extra = {}) => {
  N.phase = phase;
  state.safetyCar.phase = SC_PHASES[phase];
  push(state, state._sim.leaderLap, { type: "sc-phase", phase: SC_PHASES[phase], t: round(state._sim.clock), ...extra });
};

/**
 * Before the cars move: take on a new neutralisation, drop one race.js has ended (a red flag), move the safety car,
 * and run the VSC's clock. `push` is lapModel.pushEvent.
 */
export const neutralStep = (state, push) => {
  const sim = state._sim;
  const sc = state.safetyCar;
  // PF-3: the last safety car, its neutralisation over, still on its way to its place at the end of the limiter.
  if (sim.scHome && sim.scHome !== sim.neutral) {
    homeStep(sim, sim.scHome);
    if (sim.scHome.parked || (sc && sc.red)) sim.scHome = null;
  }
  if (!sc || sc.red) {
    sim.neutral = null;
    return;
  }
  if (!sim.neutral || sim.neutral.ref !== sc) spawn(state);
  const N = sim.neutral;
  const { dt, tables } = sim;
  if (N.virtual) {
    if (!N.ending && sim.clock >= N.cleanupUntil) {
      const warn = sim.rules.raceControl.vscEndingWarn;
      N.ending = true;
      sc.ending = true;
      N.endingAt = sim.clock + (warn ? neutralStream(state).range(warn.minSec, warn.maxSec) : 0);
      push(state, sim.leaderLap, { type: "vsc-ending", t: round(sim.clock), greenAt: round(N.endingAt) });
    }
    if (N.ending && sim.clock >= N.endingAt) endNeutral(state, push);
    return;
  }
  if (N.gone) {
    if (N.home) homeStep(sim, N);
    return;
  }
  N.prevP = N.P;
  const L = tables.length;
  const prof = N.profile;
  const lim = prof.lim;
  if (N.inLane) {
    // PF-3: out of the end of the limiter to the track at full throttle - traction and power - capped by the track's
    // own target at the equivalent point (the lane joins it there).
    const geo = sim.lane.geo;
    const s0 = N.laneS;
    const targetAt = (m) => {
      const s = s0 + m;
      return s >= geo.total ? speedAt(sim, prof, laneDistance(sim, geo.total - 1e-9) + (s - geo.total) / L) : speedAt(sim, prof, laneDistance(sim, s));
    };
    N.laneS += driveToward(lim, N, dt, targetAt, () => 0);
    // The metres driven past the lane's end this step are on the road already (no pop when it joins).
    let past = 0;
    if (N.laneS >= geo.total) {
      N.inLane = false;
      past = N.laneS - geo.total;
      N.laneS = geo.total;
    }
    const d = laneDistance(sim, Math.min(N.laneS, geo.total - 1e-9)) + past / L;
    N.P = N.P + frac(d - N.P + 0.5) - 0.5;
    if (!N.inLane) {
      // On the road at the pit-side edge, where the lane meets it (lateral.js exitLatAt), then over to the centre.
      N.lat = DYN.lateral.edgeShare * roomAt(sim.side, frac(N.P), sim.side.pitSide);
      N.latV = 0;
      N.joinUntil = N.P + DYN.view.laneJoinM / L;
      setPhase(state, N, SC_PHASE.PICKUP, push);
    }
    return;
  }
  const share = N.phase === SC_PHASE.PICKUP ? SC_BALANCE.sc.pickupPaceShare : 1;
  const P0 = N.P;
  N.P += driveToward(lim, N, dt, (m) => speedAt(sim, prof, P0 + m / L) * share, (m) => binAt(prof.kappa, P0 + m / L)) / L;
  // PF-3: over to the pit-side edge for the entry on its last lap, otherwise on the centre.
  const entry = dAtEntry(sim);
  const toEntry = frac(entry - frac(N.P)) * L;
  const homing = N.phase === SC_PHASE.IN_THIS_LAP && N.P - N.offAt >= SC_BALANCE.sc.inThisLapMinShare - pitBalance.pitLane.entryApproach.approachMetres / L && toEntry <= pitBalance.pitLane.entryApproach.approachMetres;
  latStep(N, homing ? DYN.lateral.edgeShare * roomAt(sim.side, frac(N.P), sim.side.pitSide) : 0, dt);
  N.homing = homing;
  // The control line: UNLAPPING ends there once the lapped cars are through (art. 55.13 "the following lap").
  if (Math.floor(N.P) > Math.floor(N.prevP)) N.passedLineAt = sim.clock;
  if (N.phase === SC_PHASE.IN_THIS_LAP) {
    if (crossed(frac(N.prevP), frac(N.P), entry) && N.P - N.offAt >= SC_BALANCE.sc.inThisLapMinShare) {
      // Out of the race (gone) and into the pit lane, where it drives on to its place (PF-3: no longer stopped dead
      // on the track's entry line).
      N.gone = true;
      N.home = true;
      N.inLane = true;
      N.laneS = Math.max(0, frac(frac(N.P) - entry) * L);
      N.lat = 0;
      N.latV = 0;
      const wetGrid = N.wetStart && state.wetStart && state.wetStart.release === "standing";
      if (!wetGrid && sim.rules.raceControl.sc && sim.rules.raceControl.sc.restartLine === "sc1") {
        setPhase(state, N, SC_PHASE.RESTART, push);
        endNeutral(state, push);
      } else setPhase(state, N, SC_PHASE.RESTART, push);
    }
  }
};

/** PF-3: the sideways offset towards `target` (m), critically damped, its rate and acceleration bounded (lateral). */
const latStep = (N, target, dt) => {
  const C = DYN.lateral;
  const w = C.omega;
  const acc = clampTo(w * w * (target - N.lat) - 2 * w * N.latV, -C.maxAccelMps2, C.maxAccelMps2);
  N.latV = clampTo(N.latV + acc * dt, -C.maxRateMps, C.maxRateMps);
  N.lat += N.latV * dt;
};

/**
 * PF-3: the safety car's drive home after the entry line: along the lane at the track's target until it has to brake
 * (safety-car-dynamics.json lane.brakeMps2) for the era's limit at the limiter, at the limit along it, and to rest at
 * its end, where it came out from (FIA: the SC's place at the end of the pit lane); then parked.
 */
const homeStep = (sim, N) => {
  const geo = sim.lane.geo;
  const prof = N.profile;
  const b = DYN.lane.brakeMps2;
  const vLim = sim.lane.vLimit;
  const s0 = N.laneS;
  const targetAt = (m) => {
    const s = s0 + m;
    const v = s < geo.limitFromS ? Math.min(speedAt(sim, prof, laneDistance(sim, s)), Math.sqrt(vLim * vLim + 2 * b * (geo.limitFromS - s))) : vLim;
    return Math.min(v, Math.sqrt(2 * b * Math.max(0, geo.limitToS - s)));
  };
  N.laneS = Math.min(geo.limitToS, N.laneS + driveToward(prof.lim, N, sim.dt, targetAt, () => 0));
  N.P = N.P + frac(laneDistance(sim, Math.min(N.laneS, geo.total - 1e-9)) - N.P + 0.5) - 0.5;
  if (N.v < 0.3 && geo.limitToS - N.laneS < DYN.lane.parkWithinM) {
    N.v = 0;
    N.a = 0;
    N.home = false;
    N.parked = true;
  }
};

const dAtEntry = (sim) => {
  const { pitEntryTau, dOfTau, M } = sim.tables;
  const x = frac(pitEntryTau) * M;
  const i = Math.min(M - 1, x | 0);
  return dOfTau[i] + (dOfTau[i + 1] - dOfTau[i]) * (x - i);
};

/** Car `i`'s VSC speed cap (time share per second): the minimum time's rate, corrected towards its margin. */
export const vscRate = (sim, N, i, baseLap) => {
  const e = N.delta[i] - N.margin[i];
  const { min, max } = VSC_BALANCE.speedShare;
  return clamp(1 + VSC_BALANCE.gain * e, min, max) / (baseLap * SC_BALANCE.virtualLapFactor);
};

/** After car `i` moved from tau0 to tau1 under the VSC: its delta (s over the minimum time). */
export const vscDeltaStep = (sim, N, i, tau0, tau1, baseLap) => {
  N.delta[i] += sim.dt - (tau1 - tau0) * baseLap * SC_BALANCE.virtualLapFactor;
};

/** Gap (m) from car `i` to the safety car ahead of it on the road, or Infinity if the SC is not just ahead. */
export const gapToSc = (sim, N, i, P = sim.P[i]) => {
  if (!N || N.virtual || N.gone) return Infinity;
  const g = frac(N.P - P);
  return g < 0.5 ? g * sim.tables.length : Infinity;
};

/**
 * The lap factor (× the base lap) of a car still closing up on the train under the safety car, by era (race-sim.json
 * safetyCar.sc.catchUp): the delta's minimum time where the era has one, a yellow-flag pace before. Never quicker than
 * the green: before 08/12/2026 it was the SC's pace × catchUp (0,95 of the base lap), so cars raced at 318 km/h until
 * they reached the train.
 */
export const catchUpLapFactorOf = (year) => {
  const rows = SC_BALANCE.sc.catchUp.eras;
  const row = rows.find((r) => year >= r.from && year <= r.to) || rows[rows.length - 1];
  return row.lapFactor;
};

/**
 * Car `i`'s speed cap under the safety car (time share per second), the quick mode's pace for the train: SC pace close
 * up, catch-up pace further back (safetyCar.trainGapMetres, catchUp); a lapped car let through goes at its own pace
 * until it is past the SC; at the restart the leader goes at restartGoMetres from the line and the rest follow.
 */
export const scRateCap = (state, i, rate) => {
  const sim = state._sim;
  const N = sim.neutral;
  const baseLap = state.race.baseLap;
  const scRate = 1 / (baseLap * SC_BALANCE.lapFactor);
  const leader = N.leader;
  if (N.unlap[i] === 1) return rate;
  if (N.phase === SC_PHASE.RESTART) {
    if (i !== leader) return trainFollow(state, i, rate, false);
    const toLine = (1 - frac(sim.P[i])) * sim.tables.length;
    return trainFollow(state, i, toLine <= SC_BALANCE.sc.restartGoMetres ? rate : Math.min(rate, scRate), false);
  }
  const catchUp = Math.min(rate, 1 / (baseLap * catchUpLapFactorOf(sim.rules.year ?? state.year)));
  // PF-3 (safety-car-dynamics.json train): the pace is the catch-up delta's and each car follows the one ahead - the
  // leader the safety car itself - with the intelligent driver model, so the train breathes with the SC's own speed.
  if (DYN.train.enabled) return trainFollow(state, i, catchUp, i === leader, rate);
  const gap = i === leader ? gapToSc(sim, N, i) : sim.ahead[i] >= 0 ? sim.gapM[i] : Infinity;
  if (gap > SC_BALANCE.trainGapMetres) return catchUp;
  return Math.min(rate, scRate);
};

/**
 * RF-SIM-10: under the red flag the field slows down and follows as the train does (trainFollow, no safety car ahead);
 * near its box on the grid the car only brakes for the box (stepRace.js boxLimit).
 */
export const redRateCap = (state, i, rate) => {
  const { red, P, tables, balance: cfg } = state._sim;
  if (red && red.slot && (red.slot[i] - P[i]) * tables.length < cfg.redFlag.closeMetres) return rate;
  return trainFollow(state, i, rate, false);
};

// The F1's traction law (race-pit.json pitLane.accel, as pitLane.js rejoinAccel; not imported: pitLane.js imports this
// module).
const F1_ACCEL = pitBalance.pitLane.accel;
const f1AccelAt = (v) => {
  const r = v / (F1_ACCEL.topKmh * KMH);
  return Math.max(0.5, F1_ACCEL.max * (1 - r * r));
};

/**
 * PF-3 (safety-car-dynamics.json train; RF-SIM-10, RF-SIM-01): car `i`'s rate this step behind the safety car or in
 * the restart - the intelligent driver model (Treiber et al. 2000) on its own speed last step, behind the car ahead on
 * the road (the safety car for the leader, `toSc`): a = aMax·(1 − (s* / s)²), s* = s0 + v·T + v·Δv/(2√(aMax·b)), aMax
 * the F1's traction law, and never above the cap (`rate`, time share per second: the delta's far back, the car's own
 * `nearRate` once in the train) nor braking more than maxDecelMps2. The step simulator's own guards (minGapMetres, the
 * boxes, scLimit) stay behind it.
 */
const trainFollow = (state, i, rate, toSc, nearRate = rate) => {
  const sim = state._sim;
  const F = DYN.train;
  if (!F.enabled) return rate;
  const T = sim.tables;
  const L = T.length;
  const cell = Math.min(T.M - 1, (frac(sim.tau[i]) * T.M) | 0);
  const perRate = (T.dOfTau[cell + 1] - T.dOfTau[cell]) * T.M * L;
  if (!(perRate > 0)) return rate;
  // The model's own speed (`follow.v`), carried from the last step: the step simulator multiplies the rate this returns
  // by the car's state afterwards (a limp, an error's delay), so integrating from the realized speed (sim.v) compounded
  // that factor every step - a limping car under the safety car crawled at ~1.5 m/s through Monza's first chicane
  // (liveStartView, monza 2013 st3). Taken from the realized speed when the model did not run on the last step or a
  // guard held the car (sim.heldStep: no wind-up behind a clamp).
  const real = sim.v[i] > 0 ? sim.v[i] : 0;
  const F2 = followOf(sim);
  const carried = F2.step[i] === sim.steps - 1 && !sim.heldStep[i];
  const v = carried ? F2.v[i] : real;
  const N = sim.neutral;
  let gap = Infinity;
  let vA = 0;
  if (toSc) {
    if (N && !N.virtual && !N.gone) {
      gap = gapToSc(sim, N, i, sim.P0[i]);
      vA = N.v;
    }
  } else {
    const a = sim.ahead[i];
    if (a >= 0 && sim.inPit[a] === 0 && sim.active[a]) {
      const g = frac(sim.P[a] - sim.P0[i]);
      if (g < 0.5) {
        gap = g * L;
        vA = sim.v[a];
      }
    }
  }
  const headway = toSc ? F.leaderHeadwaySec : F.headwaySec;
  const s0 = toSc ? F.leaderStandstillM : F.standstillM;
  const net = Math.max(0.5, gap - sim.side.spec.carLength);
  // The cap: the catch-up delta's (`rate`) far back, the car's own (`nearRate`) once it is in the train - within
  // closeBlendM of its settled gap, blended - so in the train the car ahead sets the pace, not the delta's F1-shaped
  // speeds (with the delta's cap everywhere every car ran at it and the gaps stayed at 2 s, 130-160 m on the straights).
  let v0 = rate * perRate;
  const vNear = nearRate * perRate;
  if (Number.isFinite(gap) && vNear > v0) {
    const x = clampTo((net - (s0 + v * headway)) / F.closeBlendM, 0, 1);
    v0 = vNear + (v0 - vNear) * x;
  }
  const aMax = f1AccelAt(v);
  const b = F.comfortDecelMps2;
  // The free road is the cap itself (the catch-up delta's F1-shaped speeds, or the car's own): towards it at the F1's
  // traction, as the cap was followed before. Behind a car, the interaction term a·(1 − (s*/s)²) - the IDM's with the
  // free term spent - so the gap settles at s* whatever v/v0 (the plain IDM's (v/v0)^δ term settles it at
  // s*/√(1 − (v/v0)^δ): 85 m at 63 of 70 m/s, never within ten lengths, and lags every corner exit when catching up).
  let acc = aMax;
  if (Number.isFinite(gap)) {
    const want = s0 + Math.max(0, v * headway + (v * (v - vA)) / (2 * Math.sqrt(aMax * b)));
    const z = want / net;
    acc = aMax * (1 - z * z);
  }
  if (acc < -F.maxDecelMps2) acc = -F.maxDecelMps2;
  const v1 = Math.min(v0, Math.max(0, v + acc * sim.dt));
  F2.v[i] = v1;
  F2.step[i] = sim.steps;
  return v1 / perRate;
};

/** PF-3: the train model's own speed per car and the step it was last set on (lazily, on the sim). */
const followOf = (sim) => {
  if (!sim.scFollow || sim.scFollow.v.length !== sim.n) sim.scFollow = { v: new Float64Array(sim.n), step: new Float64Array(sim.n).fill(-2) };
  return sim.scFollow;
};

const WEAVING = new Set([SC_PHASE.START_BEHIND_SC, SC_PHASE.TRAIN, SC_PHASE.UNLAPPING, SC_PHASE.IN_THIS_LAP]);

/**
 * SIM-C4 (F1M24-CHINA AUD-C9, race-sim.json safetyCar.weave, OpenF1 9480/9655): car `i`'s weave behind the safety car
 * now - `lat` the offset (m, + right) the view adds to the car's line (stepRace snapshot `weave`) - or null where
 * nobody weaves (no SC, the VSC, the SC still in the pit lane or picking up the leader, the restart, a lapped car
 * going by, the pit lane). A sine of the race clock faded in over one period; each car's phase is drawn once on its
 * own `seed::weave` stream, so no other draw moves (RNF-05, RF-SIM-15). The simulation itself does not move:
 * fed into the line it broke the fuel controller and the boxes' clearance (SRS 4.2).
 */
export const weaveOf = (state, i) => {
  const sim = state._sim;
  const N = sim && sim.neutral;
  const W = WEAVE_BALANCE;
  if (!W || !N || N.virtual || !WEAVING.has(N.phase) || N.unlap[i] === 1 || sim.inPit[i] !== 0) return null;
  if (!sim.weavePhase) {
    const stream = createStream(`${state.seed}::weave`);
    sim.weavePhase = Float64Array.from({ length: sim.n }, () => stream.range(0, 2 * Math.PI));
  }
  const x = (2 * Math.PI * sim.clock) / W.periodSec + sim.weavePhase[i];
  // Faded in over one period from the safety car's deployment, so no car jumps sideways when it starts.
  const env = clamp((sim.clock - N.since) / W.periodSec, 0, 1);
  return { lat: env * W.amplitudeM * Math.sin(x) };
};

/** May car `i` pass car `a` ahead of it under the safety car? Only a lapped car let through, past a car a lap ahead. */
export const unlapExempt = (sim, i) => {
  const N = sim.neutral;
  return Boolean(N && !N.virtual && N.unlap[i] === 1 && sim.lapDiff[i] > 0);
};

/** The furthest car `i` may go this step behind the safety car (only the leader is held by it; the rest are waved by). */
export const scLimit = (sim, i, P1) => {
  const N = sim.neutral;
  if (!N || N.virtual || N.gone || i !== N.leader || N.unlap[i] === 1) return P1;
  const g = frac(N.P - sim.P0[i]);
  if (g >= 0.5) return P1;
  const limit = sim.P0[i] + g - sim.balance.traffic.minGapMetres / sim.tables.length;
  return P1 > limit ? Math.max(sim.P0[i], limit) : P1;
};

/** Is the field in line behind the safety car, every car within trainMaxLengths car lengths of the one ahead? */
export const trainGrouped = (state, waitSec = Infinity) => {
  const sim = state._sim;
  const N = sim.neutral;
  // RF-SIM-10: a car so far back that at the catch-up pace it cannot reach the train in the `waitSec` left (nearly a
  // lap down after a long stop) is not waited for: the whole field used to sit out maxWaitSec for it, in vain.
  const lap = state.race.baseLap;
  const closing = sim.tables.length * (1 / (lap * catchUpLapFactorOf(sim.rules.year ?? state.year)) - 1 / (lap * SC_BALANCE.lapFactor));
  const most = (SC_BALANCE.sc.trainMaxLengths + 1) * sim.side.spec.carLength;
  for (let i = 0; i < sim.n; i += 1) {
    if (!sim.active[i] || sim.inPit[i] !== 0 || state.cars[i].status !== "running" || N.unlap[i] === 1) continue;
    const gap = i === N.leader ? gapToSc(sim, N, i) : sim.ahead[i] >= 0 ? frac(sim.P[sim.ahead[i]] - sim.P[i]) * sim.tables.length : 0;
    if (gap > most && !(i !== N.leader && closing > 0 && gap / closing > waitSec)) return false;
  }
  return true;
};

/** Running cars lapped by the leader (art. 55.13: those to pass the train and the SC). */
const lappedCars = (state, leader) => {
  const sim = state._sim;
  const out = [];
  if (leader < 0) return out;
  for (let i = 0; i < sim.n; i += 1) {
    if (i === leader || !sim.active[i] || sim.inPit[i] !== 0 || state.cars[i].status !== "running") continue;
    if (sim.P[leader] - sim.P[i] >= 1) out.push(i);
  }
  return out;
};

/** The leader this step (set before the cars move, so every car reads the same one). */
export const neutralLeader = (state) => {
  const N = state._sim.neutral;
  if (N && !N.virtual) N.leader = leaderOf(state);
};

/** After the cars moved: the phase changes of the safety car (step mode). */
export const neutralAfter = (state, push) => {
  const sim = state._sim;
  const N = sim.neutral;
  if (!N || N.virtual || !state.safetyCar) return;
  const sc = state.safetyCar;
  const leader = N.leader;
  const most = (SC_BALANCE.sc.trainMaxLengths + 1) * sim.side.spec.carLength;
  if (N.phase === SC_PHASE.PICKUP && leader >= 0 && gapToSc(sim, N, leader) <= most) setPhase(state, N, SC_PHASE.TRAIN, push);
  const lastLap = sim.leaderLap >= state.laps;
  if (N.phase === SC_PHASE.START_BEHIND_SC) {
    // SIM-C4 (GS-12, FIA 2024 arts. 49.2, 51.1, 52.1): the SC leads its laps; on the last of them, with the field in
    // line, its lights go out and the release ("standing" or "rolling") is told - it comes in at the end of the lap.
    const grouped = trainGrouped(state);
    if (grouped) N.groupedOnce = true;
    const due = sim.leaderLap >= N.wetLaps;
    if (due && N.dueAt === null) N.dueAt = sim.clock;
    const forced = due && sim.clock - N.dueAt > SC_BALANCE.sc.maxWaitSec;
    if ((due && grouped) || forced || lastLap) {
      N.groupedOnce = true;
      const release = wetReleaseOf(state, sim.leaderLap);
      if (state.wetStart && !state.wetStart.release) {
        state.wetStart.release = release;
        state.wetStart.greenLap = sim.leaderLap + 1;
        push(state, sim.leaderLap, { ...wetReleaseEvent(release, sim.leaderLap), t: round(sim.clock) });
      }
      lightsOff(state, N, push, { grouped, forced: forced && !grouped, wetStart: true, release });
    }
  } else if (N.phase === SC_PHASE.TRAIN) {
    const grouped = trainGrouped(state, Math.max(0, N.cleanupUntil - sim.clock) + SC_BALANCE.sc.maxWaitSec - Math.max(0, sim.clock - N.cleanupUntil));
    if (grouped) N.groupedOnce = true;
    const due = sim.clock >= N.cleanupUntil;
    const forced = due && sim.clock - N.cleanupUntil > SC_BALANCE.sc.maxWaitSec;
    if ((due && grouped) || forced || lastLap) {
      N.forced = forced && !grouped;
      N.groupedOnce = true;
      const lapped = !lastLap && sim.rules.raceControl.sc && sim.rules.raceControl.sc.unlapping ? lappedCars(state, leader) : [];
      if (lapped.length) {
        if (!sim.unlapSide) sim.unlapSide = new Int8Array(sim.n);
        lapped.forEach((i) => {
          N.unlap[i] = 1;
          sim.unlapSide[i] = -sim.side.pitSide;
        });
        N.unlapFrom = sim.clock;
        setPhase(state, N, SC_PHASE.UNLAPPING, push, { grouped, forced: N.forced, carIds: lapped.map((i) => state.cars[i].id) });
      } else {
        lightsOff(state, N, push, { grouped, forced: N.forced });
      }
    }
  } else if (N.phase === SC_PHASE.UNLAPPING) {
    let waiting = false;
    for (let i = 0; i < sim.n; i += 1) {
      if (N.unlap[i] !== 1) continue;
      // Past the SC (it is behind this car on the road), or out of the race or in the pit lane: done.
      if (!sim.active[i] || sim.inPit[i] !== 0 || gapToSc(sim, N, i) === Infinity) {
        N.unlap[i] = 2;
        sim.unlapSide[i] = 0;
      } else waiting = true;
    }
    const timedOut = sim.clock - N.unlapFrom > SC_BALANCE.sc.maxWaitSec;
    if ((!waiting && N.passedLineAt !== null && N.passedLineAt > N.unlapFrom) || timedOut || lastLap) {
      for (let i = 0; i < sim.n; i += 1) {
        if (N.unlap[i] === 1) sim.unlapSide[i] = 0;
        N.unlap[i] = 0;
      }
      lightsOff(state, N, push, { grouped: trainGrouped(state) });
    }
  }
  sc.lightsOn = N.lightsOn;
};

const lightsOff = (state, N, push, extra) => {
  N.lightsOn = false;
  N.offAt = N.P;
  setPhase(state, N, SC_PHASE.IN_THIS_LAP, push, extra);
};

/** SIM-C4 (GS-12): a wet start about to be released from the grid - the safety car is in, the field on its way to the boxes. */
export const gridDue = (sim, state) => {
  const N = sim.neutral;
  return Boolean(N && N.wetStart && !N.virtual && N.phase === SC_PHASE.RESTART && state.wetStart && state.wetStart.release === "standing");
};

/** Ends that safety car now, so the field forms the grid (endNeutral sets `sim.red`). */
export const releaseToGrid = (state, push) => {
  if (!gridDue(state._sim, state)) return false;
  endNeutral(state, push);
  return Boolean(state._sim.red);
};

/** The leader is at the control line (stepRace endLap): the restart is over there in the "control" eras. */
export const neutralLine = (state, push) => {
  const N = state._sim.neutral;
  if (!N || N.virtual || N.phase !== SC_PHASE.RESTART) return false;
  endNeutral(state, push);
  return true;
};

/** F1M24-GAMEPLAY §1.7 `snapshot.sc`: `{ phase, s, v, lap, lightsOn }` (plus `inPit`), null without a safety car. */
export const scSnapshot = (state) => {
  const sim = state._sim;
  if (sim && !sim.started && state.safetyCar && state.safetyCar.wetStart) return gridSnapshot(state);
  const live = sim && sim.neutral && !sim.neutral.virtual && state.safetyCar ? sim.neutral : null;
  // PF-3: after the green, the safety car still driving home through the pit lane (phase RESTART, in the pit).
  const N = live || (sim && sim.scHome && sim.scHome.home ? sim.scHome : null);
  if (!N) return null;
  const out = { phase: SC_PHASES[live ? N.phase : SC_PHASE.RESTART], s: round(frac(N.P), 7), v: round(N.parked ? 0 : N.v, 2), lap: Math.floor(N.P) + 1, lightsOn: N.lightsOn, inPit: N.inLane || N.gone };
  // PF-3 (three/safetyCarView.js): its acceleration for the body's pitch, its offset from the centre, and in the pit
  // lane its metres along it (the view draws it on the lane's own path); a parked car carries none (not drawn).
  out.a = round(N.parked ? 0 : N.a || 0, 2);
  if (N.inLane && !N.parked) out.laneS = round(N.laneS, 2);
  else if (!out.inPit) {
    out.lat = round(N.lat || 0, 3);
    out.latV = round(N.latV || 0, 3);
    // Just out of the pit lane, or on its way into it: the view joins the lane's own ends there (laneJoinM).
    if (N.joinUntil > N.P) out.join = "exit";
    else if (N.homing) out.join = "entry";
  }
  return out;
};

/**
 * RF-SIM-10 (SIM-C4, GS-12; FIA 2024 art. 49): before the lights of a wet start the safety car is already there, its
 * lights on, trainGapMetres ahead of the first car - still on the grid, leading on the formation lap. The view only.
 */
const gridSnapshot = (state) => {
  const sim = state._sim;
  let first = -1;
  for (let i = 0; i < sim.n; i += 1) if (state.cars[i].status === "running" && (first < 0 || sim.P[i] > sim.P[first])) first = i;
  if (first < 0) return null;
  const P = sim.P[first] + SC_BALANCE.trainGapMetres / sim.tables.length;
  return { phase: SC_PHASES[SC_PHASE.START_BEHIND_SC], s: round(frac(P), 7), v: round(sim.v[first], 2), lap: Math.floor(P) + 1, lightsOn: true, inPit: false, a: 0, lat: 0, latV: 0 };
};

/** F1M24-GAMEPLAY §1.7 `snapshot.vsc`: `{ deltaSec[i], ending }` (s over the minimum time, by car index), null without one. */
export const vscSnapshot = (state) => {
  const N = state._sim && state._sim.neutral;
  if (!N || !N.virtual || !state.safetyCar) return null;
  return { deltaSec: Array.from(N.delta, (v) => round(v, 2)), ending: N.ending };
};

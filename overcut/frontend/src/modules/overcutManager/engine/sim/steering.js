/**
 * Steering from the engine (RF-SIM-01, RF-SIM-02, RF-SIM-15 / RNF-05, RNF-07, RF-3D-04, RF-3D-05; SRS §4: the
 * engine owns the motion, the view only reads poses): the road-wheel angle and the steering-wheel angle of a
 * car at its exact place on the lap, from the path it drives there and the era's steering
 * (data/balance/race-steering.json, schema engine/packs/schema/race-steering.schema.json).
 *
 * CONTRACT (snapshot cars[i], worker trail `sr` / `sw`, components/raceClock.js liveCarAt, replays):
 *   steerRoad   road-wheel (front wheel) angle, rad; + = turned to the RIGHT of travel, the side the engine
 *               calls + for lineOffset / lateral, a right-hand corner gives + (the same sign as the engine's
 *               curvature bins, the heading rate and the view's own `entry.steer` in three/Race3D.js).
 *   steerWheel  steering-wheel angle, rad, same sign (+ = rim turned clockwise as the driver sees it, i.e.
 *               right): steerRoad × the era's overall ratio, inside the era's lock (or the circuit's own,
 *               Monaco's high-lock racks); counter-steer while a spin is being paid has the opposite sign.
 *   Both null where the engine does not place the car on the racing line (pit lane, inactive, retired):
 *   the view then keeps its yaw-rate fallback (race-steering.json view.yawFallback). The quick mode has no
 *   steer fields at all (same fallback). Pure and deterministic: geometry, speed and the engine's own
 *   incident state only, no randomness (RF-SIM-15).
 *
 * Model per point (race-steering.json geometry / eras):
 *   κ      curvature of the path the car drives (1/m, + right): the mean turn of the racing line over
 *          ±`halfWindowM` around the car (engine/trackData.js positionAt, sampled once per circuit every `stepM`),
 *          triangle-weighted, moved to the car's lateral offset (κ/(1 − lat·κ)), wider with speed (`previewSec`), faded to 0 below the straight's curvature
 *          (`straightRadiusM`), so it follows the corner's real shape (hairpin, kink, chicane) and is 0 on a straight;
 *   road   Ackermann atan(L·κ) with the era's wheelbase L (race-powertrain.json chassis via powertrainFor)
 *          plus the understeer gradient × lateral g (v²κ/g) - the extra lock a loaded front tyre's slip asks;
 *          clamped to the road-wheel lock;
 *   wheel  road × ratio; a "wide" error (understeer) adds `incident.wide.extraRoadDeg` of lock, a "spin"
 *          gives counter-steer `incident.spin.counterLockShare` of full lock against the corner.
 */

import data from "../../data/balance/race-steering.json";
import { positionAt } from "../trackData";

export const STEERING = data;
const DEG = Math.PI / 180;
const G = 9.80665;

/** The era row of `year` (race-steering.json eras; the nearest end outside the table). */
export const steeringEraOf = (year) => {
  const eras = data.eras;
  const row = eras.find((era) => era.from <= year && year <= era.to);
  if (row) return row;
  return year < eras[0].from ? eras[0] : eras[eras.length - 1];
};

/** Road-wheel lock (deg) of `year` at circuit `layoutRef`: a circuit's own high-lock rack (Monaco) or the era's. */
export const roadLockDegOf = (year, layoutRef = null) => {
  const own = layoutRef ? data.circuitLock.find((row) => row.layoutRef === layoutRef && row.from <= year && year <= row.to) : null;
  return own ? own.roadLockDeg : steeringEraOf(year).roadLockDeg;
};

/**
 * The steering of a season at a circuit, built once per race: { ratio, roadLock (rad), wheelLock (rad),
 * understeer (rad per g), wheelbase (m), and the geometry block of race-steering.json }.
 */
export const steeringSetup = (year, layoutRef, wheelbaseM) => {
  const era = steeringEraOf(year);
  const roadLock = roadLockDegOf(year, layoutRef) * DEG;
  return {
    ratio: era.ratio,
    roadLock,
    wheelLock: roadLock * era.ratio,
    understeer: era.understeerDegPerG * DEG,
    wheelbase: wheelbaseM,
    halfWindowM: data.geometry.halfWindowM,
    maxHalfWindowM: data.geometry.maxHalfWindowM,
    previewSec: data.geometry.previewSec,
    stepM: data.geometry.stepM,
    straightRadiusM: data.geometry.straightRadiusM,
  };
};

const tables = new WeakMap();
const wrapAngle = (d) => (d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d);

/**
 * The racing line of a circuit sampled every ~`stepM` (engine/trackData.js positionAt at lateral 0): the turn at
 * each sample (rad, + right) and the length of each segment. Built once per circuit object and step (a few ms),
 * so a snapshot reads curvature from arrays instead of re-tracing the line for every car (RNF-01).
 */
export const lineTurnsOf = (track, stepM = data.geometry.stepM) => {
  let byStep = tables.get(track);
  if (!byStep) {
    byStep = new Map();
    tables.set(track, byStep);
  }
  if (byStep.has(stepM)) return byStep.get(stepM);
  const N = Math.max(8, Math.round((track.length || 1) / stepM));
  const x = new Float64Array(N);
  const y = new Float64Array(N);
  for (let k = 0; k < N; k += 1) {
    const p = positionAt(track, k / N, 0);
    x[k] = p.x;
    y[k] = p.y;
  }
  const heading = new Float64Array(N);
  const seg = new Float64Array(N);
  for (let k = 0; k < N; k += 1) {
    const j = (k + 1) % N;
    heading[k] = Math.atan2(y[j] - y[k], x[j] - x[k]);
    seg[k] = Math.hypot(x[j] - x[k], y[j] - y[k]);
  }
  const turn = new Float64Array(N);
  for (let k = 0; k < N; k += 1) turn[k] = wrapAngle(heading[k] - heading[(k - 1 + N) % N]);
  const table = { N, turn, seg };
  byStep.set(stepM, table);
  return table;
};

/** Triangle-weighted mean curvature (1/m) at sample `k` over ±`m` samples. */
const meanCurvature = (table, k, m) => {
  const { N, turn, seg } = table;
  let sum = 0;
  let metres = 0;
  for (let j = -m; j <= m; j += 1) {
    const i = (((k + j) % N) + N) % N;
    const w = m + 1 - Math.abs(j);
    sum += w * turn[i];
    metres += w * 0.5 * (seg[i] + seg[(i - 1 + N) % N]);
  }
  return metres > 1e-9 ? sum / metres : 0;
};

/**
 * Curvature (1/m, + right of travel) of the path through distance share `P` at `lat` metres off the racing
 * line: the turn of the racing line between samples `stepM` apart from `halfWindowM` behind to `halfWindowM`
 * ahead, weighted by a triangle centred on the car (the mean curvature a driver steers for over a car's length
 * or two; one 2 m sample of the mesh alone wobbles by a few metres of radius on a straight), eased between
 * samples, then moved to the car's own line: a path `lat` to the right of a curve of curvature κ has κ/(1 − lat·κ)
 * (tighter on the inside of the corner). 0 on a straight.
 */
export const pathCurvatureAt = (track, P, lat = 0, halfWindowM = data.geometry.halfWindowM, stepM = data.geometry.stepM) => {
  const table = lineTurnsOf(track, stepM);
  const m = Math.max(1, Math.round(halfWindowM / stepM));
  const f = (P - Math.floor(P)) * table.N;
  const k = Math.floor(f) % table.N;
  const t = f - Math.floor(f);
  const kappa = meanCurvature(table, k, m) * (1 - t) + meanCurvature(table, (k + 1) % table.N, m) * t;
  const den = 1 - (Number.isFinite(lat) ? lat : 0) * kappa;
  return kappa / (den > 0.25 ? den : 0.25);
};

const clamp = (value, limit) => (value > limit ? limit : value < -limit ? -limit : value);

/**
 * Steering for curvature `kappa` (1/m, + right) at speed `v` (m/s) with the engine's incident state
 * (`"wide"`, `"spin"`, `"lockup"` or null): { steerRoad, steerWheel } in rad (see the contract above).
 */
export const steerFor = (setup, kappa, v, incident = null) => {
  const latG = (v * v * kappa) / G;
  let road = Math.atan(setup.wheelbase * kappa) + setup.understeer * latG;
  const side = kappa > 0 ? 1 : kappa < 0 ? -1 : 0;
  if (incident === "wide" && side !== 0) road += side * data.incident.wide.extraRoadDeg * DEG;
  road = clamp(road, setup.roadLock);
  let wheel = road * setup.ratio;
  if (incident === "spin" && side !== 0) {
    wheel = -side * data.incident.spin.counterLockShare * setup.wheelLock;
    road = wheel / setup.ratio;
  }
  return { steerRoad: road, steerWheel: clamp(wheel, setup.wheelLock) };
};

const round = (value) => Math.round(value * 1e4) / 1e4;

/**
 * The curvature a driver steers for at speed `v` (RF-SIM-02): the path's mean turn over the larger of the setup's
 * window and `previewSec` of travel (never more than `maxHalfWindowM`), faded to 0 below the straight's curvature
 * (`straightRadiusM`: (|κ|/κ0)² of it, full above) - a 2 m wobble of the mesh on a straight does not turn the
 * wheel at 300 km/h, a corner of a few hundred metres of radius keeps all its lock.
 */
export const steeredCurvatureAt = (setup, track, P, lat, v) => {
  const half = Math.min(setup.maxHalfWindowM, Math.max(setup.halfWindowM, (v > 0 ? v : 0) * setup.previewSec));
  const kappa = pathCurvatureAt(track, P, lat, half, setup.stepM);
  const k0 = 1 / setup.straightRadiusM;
  const r = Math.abs(kappa) / k0;
  return r >= 1 ? kappa : kappa * r * r;
};

/**
 * RF-SIM-07 / RF-3D-05: the extra curvature of a lane change. The solver's signed acceleration
 * excludes the sweep of the racing line and reverses as the car straightens in its new lane.
 * a = v²κ. Below one wheelbase per step, fade the correction to zero at rest instead of
 * dividing by a vanishing speed in a queue. The circuit curvature still applies in full.
 */
export const laneCurvature = (setup, v, acceleration, dt) => {
  if (!acceleration || !(v > 0) || !(dt > 0)) return 0;
  const floor = setup.wheelbase / dt;
  return v >= floor ? acceleration / (v * v) : (acceleration * v) / (floor * floor * floor);
};

/**
 * The snapshot fields of a car on the road at distance share `P`, `lat` metres off the line, speed `v`:
 * { steerRoad, steerWheel } rounded to 1e-4 rad (RNF-05: byte-identical output for the same race).
 */
export const steerSnapshotAt = (setup, track, P, lat, v, incident = null, laneKappa = 0) => {
  const out = steerFor(setup, steeredCurvatureAt(setup, track, P, lat, v) + laneKappa, v, incident);
  return { steerRoad: round(out.steerRoad) || 0, steerWheel: round(out.steerWheel) || 0 };
};

/** No steering from the engine (pit lane, inactive): the view's yaw-rate fallback takes over. */
export const NO_STEER = Object.freeze({ steerRoad: null, steerWheel: null });

/**
 * The view's fallback (quick mode, older trails, pit lane): the road-wheel angle from the view's own curvature
 * (yaw rate / speed, + right) - atan(L·κ) × `view.yawFallback.gain`, inside the era's road-wheel lock - and the
 * smoothing rate to ease towards it. three/Race3D.js reads it; nothing of the race changes.
 */
export const viewSteerFallback = (wheelbaseM, curvature, year) => {
  const lock = (Number.isFinite(year) ? steeringEraOf(year).roadLockDeg : data.view.yawFallback.maxRoadDeg) * DEG;
  return clamp(Math.atan(wheelbaseM * curvature) * data.view.yawFallback.gain, Math.min(lock, data.view.yawFallback.maxRoadDeg * DEG));
};

/** The view's easing rate (1/s) towards the engine's steer (`engine`) or the fallback's (`fallback`). */
export const VIEW_STEER_RATE = data.view.smoothingRate;

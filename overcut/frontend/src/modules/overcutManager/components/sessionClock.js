/**
 * Q-SIM (docs/manager/QUALI-DRIVERS.md §2 Q-SIM a, c; RF-WKD-02, RF-SIM-12, RF-3D-03, RF-3D-04): where the session view
 * draws a car - from the engine's own place (engine/sessionSim sessionPlaceAt), not from the quick replay's lap records.
 *
 * Before, SessionLive drew sessions with raceClock.carAt, the quick replay's reading: the out-lap's whole record spread
 * over the lap's trace from the box, so a car left its garage at the speed of the start straight (≈ 385 km/h down the
 * pit lane in Bahrain 2024) and was on the track 20 s before the engine let it join; every lap that ended between two
 * engine steps showed the car in its garage for up to half a second. Here:
 *   garage    PF-1 b: in its garage as measured on the mesh (three/pitGarages.js: an open garage slot near its box,
 *             nose out, or parked along a closed facade); unmeasured rows keep live-view.json session.garageOffsetM to
 *             the garage side of the lane at its box, nose out, the team-mate session.garageBayM further along;
 *   rollout   pushed out of the garage onto the lane at its box (sessions.json garage.exit.rollOutSec), along a path
 *             straight out of the garage and onto the lane (pitGarages.js rollOutPoseAt);
 *   lane      on the engine's lane metres (garageExitProfile out, the in-lap's profile in), drawn on the lane the race
 *             uses (three/pitLanePose.js pitViewPoseAt, with the fast/working lane offsets of pitLaneSideOffset);
 *   track     at the engine's lap distance (the end of the exit line, then the lap's own shape: steady on a slow lap,
 *             the era's trace on a timed one); PF-1 a: on the pit side of the road along the white exit line and in
 *             the run to the pit entry, as the race's engine (pitSideShareOf).
 * Pure: the view calls it every frame; it never touches the engine (RNF-05).
 */

import { sessionPlaceAt } from "../engine/sessionSim";
import { pitLaneAlong, poseAt } from "../engine/trackGeometry";
import { pitBoxMetresOf, pitLaneSideOffset, pitSideLateralAt, pitViewPoseAt } from "../three/pitLanePose";
import { garagePoseOf, rollOutPoseAt } from "../three/pitGarages";
import { onRacingLine } from "../three/racingLine";
import { pitLinesFor } from "../engine/sim/pitLane";
import { SESSION_BALANCE } from "../engine/sessionSim/formats";
import { bodyOf, coastDecel, pedalsOf, powertrainFor, rpmOf, shiftGear } from "../engine/sim/powertrain";
import { steeredCurvatureAt, steerSnapshotAt, steeringSetup } from "../engine/sim/steering";
import LIVE_VIEW from "../data/balance/live-view.json";
import PIT_BALANCE from "../data/balance/race-pit.json";

const G = 9.80665;
const VIEW = LIVE_VIEW.session;
const APPROACH_M = PIT_BALANCE.pitLane.entryApproach.approachMetres;
const frac = (x) => x - Math.floor(x);
const ease = (u) => {
  const x = Math.max(0, Math.min(1, u));
  return x * x * (3 - 2 * x);
};
const shift = (pose, metres) => ({ ...pose, x: pose.x - Math.sin(pose.heading) * metres, y: pose.y + Math.cos(pose.heading) * metres });

/** The lane's length (the polyline the engine measures its metres on). */
const laneTotalOf = (circuit) => {
  const along = pitLaneAlong(circuit);
  return along[along.length - 1];
};

/**
 * A lap distance share for a car `metres` along the lane (for the order and the progress only): before the line as a
 * negative share of the lap it is about to start, so the progress never runs backwards through the line.
 */
const laneProgressOf = (circuit, metres, leaving = true) => {
  const pit = circuit.pit;
  const d = frac(pit.entry + (metres / Math.max(1, laneTotalOf(circuit))) * frac(pit.exit - pit.entry));
  return leaving && d > 0.5 ? d - 1 : d;
};

/** On the lane `metres` from its entry, on the fast lane or (near its own box, `stopping`) over on the working lane. */
const lanePose = (circuit, metres, boxM, stopping) => {
  const at = pitViewPoseAt(circuit, metres);
  if (!at) return null;
  const off = pitLaneSideOffset({ circuit, metres, total: laneTotalOf(circuit), boxM, stopping });
  return off ? shift(at, off) : at;
};

/**
 * The car in its garage (PF-1 b, three/pitGarages.js garagePoseOf): in a measured open garage of the mesh, nose out;
 * parked along the facade where the garages are closed or full; the old pose (garageOffsetM off the lane at its box,
 * nose out) where the row was not measured.
 */
const garagePose = (circuit, car) => garagePoseOf(circuit, car, pitBoxMetresOf(circuit, car) ?? 0);

/**
 * The pose of `car` ({id, boxSlot, garageBay}, the view's copy) at session time `tau` on `circuit` (the session's
 * built circuit), from `state` (the session engine). Same fields as raceClock.carAt: x, y, heading, progress, laps,
 * inPit, stopped, garage; plus `v` (m/s) where the engine knows it (the continuity guard reads it).
 */
export const sessionCarAt = (state, car, tau, circuit) => {
  const place = sessionPlaceAt(state, car.id, tau);
  const pose = sessionPoseOfPlace(place, car, circuit);
  return place && place.where === "track" && !place.exitLine ? { ...pose, ...sessionDriveAt(state, car, tau, circuit, place) } : pose;
};

const driveCache = new WeakMap();
/** The era's powertrain and steering on this circuit (as the step race builds them), cached per circuit and year. */
const driveSetupOf = (circuit, year) => {
  if (!driveCache.has(circuit)) driveCache.set(circuit, new Map());
  const memo = driveCache.get(circuit);
  if (!memo.has(year)) {
    let top = 0;
    (circuit.speed || []).forEach((v) => {
      top = Math.max(top, v);
    });
    const pt = powertrainFor({ year, layoutRef: circuit.ref || null, circuitTop: circuit.qualifyingTop ?? (top > 0 ? top : null) });
    memo.set(year, { pt, steer: steeringSetup(year, circuit.ref || null, pt.wheelbase) });
  }
  return memo.get(year);
};

// RF-SIM-02/15. Reconstruct shifts on fixed session ticks. A gear lasts through the apex
// until a real shift, even when acceleration changes sign. Cache per lap, never per camera.
const gearsByLap = new WeakMap();
const gearOnPower = (pt, v) => shiftGear(pt, 1, v, 0);

const flyingGearAt = (record, pt, at, tau, v) => {
  const dt = VIEW.drive.speedSec;
  const i = Math.floor((tau - record.start) / dt);
  if (i < 1) return gearOnPower(pt, v);
  let run = gearsByLap.get(record);
  if (!run || run.pt !== pt) {
    run = { pt, metres: at(record.start), gears: [null], speed: null };
    gearsByLap.set(record, run);
  }
  const { minGears, lowGearShares } = SESSION_BALANCE.pace.downshift;
  for (let k = run.gears.length; k <= i; k += 1) {
    const metres = at(record.start + k * dt);
    if (metres === null || run.metres === null) return gearOnPower(pt, v);
    const speed = Math.max(0, (metres - run.metres) / dt);
    const accel = run.speed === null ? 0 : (speed - run.speed) / dt;
    const previous = run.gears[k - 1] ?? gearOnPower(pt, speed);
    // Keep shifting into a corner under trail braking too. A driver merely coasting can hold the gear.
    const braking = accel < 0 && -accel > coastDecel(pt, speed, rpmOf(pt, previous, speed));
    const target = braking && previous > 1 && speed / pt.speedPerRpm[previous - 2] <= pt.downRpm
      ? previous - 1
      : shiftGear(pt, previous, speed, accel);
    let gear = previous + Math.sign(target - previous);
    // Keep a taller traction gear in slow corners when the engine can pull it. A hairpin
    // still gets a downshift below the usable rev range, including first gear if necessary.
    if (gear < previous && pt.gears >= minGears && gear <= lowGearShares.length) {
      const lowerRpm = speed / pt.speedPerRpm[gear - 1];
      if (lowerRpm > pt.downRpm * lowGearShares[gear - 1] && speed / pt.speedPerRpm[previous - 1] >= pt.floorRpm) gear = previous;
    }
    run.gears.push(gear);
    run.metres = metres;
    run.speed = speed;
  }
  return run.gears[i];
};

/** Metres along the session of a track place (laps × length + lap distance), or null. */
const metresOfPlace = (place, length) => (place && place.where === "track" ? (place.laps + place.d) * length : null);

/**
 * PISTA-FLUIDA PF-2 r3 (RF-SIM-01, RF-3D-04, RF-3D-05): what the step race hands the view on every car and the sessions
 * did not - its speed, gear, rpm, pedals, body pitch and roll and steering - so a car on a flying lap is drawn like one
 * in the race (the view had to guess them from the drawn positions: wheels and body twitching with every frame's error,
 * the engine sound on a guessed gear). From the engine's own timeline (sessionPlaceAt) around `tau`: the speed and the
 * longitudinal acceleration by central differences (live-view.json session.drive), the lateral one from the curvature
 * the driver follows at this speed (steering.js steeredCurvatureAt), then the step race's powertrain (gear by the era's shift and
 * downshift rpm, rpmOf, pedalsOf, bodyOf) and steerSnapshotAt. Pure: no state between frames (RNF-05).
 */
export const sessionDriveAt = (state, car, tau, circuit, place) => {
  const D = VIEW.drive;
  const L = circuit.length;
  const at = (t) => metresOfPlace(sessionPlaceAt(state, car.id, t), L);
  const m0 = metresOfPlace(place, L);
  const mA = at(tau - D.speedSec);
  const mB = at(tau + D.speedSec);
  if (m0 === null || mA === null || mB === null) return {};
  const v = Math.max(0, (mB - mA) / (2 * D.speedSec));
  const mC = at(tau - D.accelSec);
  const mE = at(tau + D.accelSec);
  const lonA = mC !== null && mE !== null ? (mE - 2 * m0 + mC) / (D.accelSec * D.accelSec) : 0;
  const { pt, steer } = driveSetupOf(state.qualifyingTrace || circuit, state.year);
  const d = m0 / L - Math.floor(m0 / L);
  const lat = Number.isFinite(place.lat) ? place.lat : 0;
  // Use the same speed-dependent window as the wheel so mesh noise cannot kick the body at high speed.
  const kappa = steeredCurvatureAt(steer, circuit, d, lat, v);
  const record = state.cars.find((entry) => entry.id === car.id)?.history[place.laps];
  const gear = record?.kind === "push" || record?.kind === "timed"
    ? flyingGearAt(record, pt, at, tau, v)
    : shiftGear(pt, 1, v, 0, lonA >= 0 ? pt.shiftRpm : pt.downRpm);
  const rpm = rpmOf(pt, gear, v);
  const pedals = pedalsOf(pt, v, lonA, rpm, 1);
  const lonG = lonA / G;
  const latG = (v * v * kappa) / G;
  const body = bodyOf(pt, lonG, latG);
  return { v, gear, rpm: Math.round(rpm), throttle: pedals.throttle, brake: pedals.brake, lonG, latG, pitch: body.pitch, roll: body.roll, ...steerSnapshotAt(steer, circuit, d, lat, v) };
};

/**
 * PF-1 (PISTA-FLUIDA.md §2; RF-WKD-02, RF-3D-03): the drawn pose of an engine place (sessionPlaceAt's answer) - split
 * out of sessionCarAt so the pit-exit audit (three/pitPathAudit.js) draws the very same poses from the engine's own
 * garage-exit profile without a running session. Pure.
 */
export const sessionPoseOfPlace = (place, car, circuit) => {
  const hasLane = Boolean(circuit.pit?.path && circuit.pit.path.length > 1);
  if (!place || (!hasLane && place.where !== "track")) {
    const at = poseAt(circuit, 0);
    return { ...at, progress: 0, laps: 0, inPit: true, stopped: true, garage: true };
  }
  const laps = place.laps;
  if (place.where === "garage" || place.where === "rollout") {
    const garage = garagePose(circuit, car);
    const boxM = pitBoxMetresOf(circuit, car) ?? 0;
    const rollOut = place.rollOutSec ?? SESSION_BALANCE.garage.exit.fallbackRollOutSec;
    // Rolled out to its box on the lane, or (just back from an in-lap) pushed in from it.
    const u = place.where === "rollout" ? ease(place.u) : place.since !== null && place.since < rollOut ? 1 - ease(place.since / rollOut) : 0;
    if (u <= 0) return { ...garage, progress: laps + laneProgressOf(circuit, boxM), laps, inPit: true, stopped: true, garage: true, v: 0 };
    const box = lanePose(circuit, boxM, boxM, true);
    // PF-1 b: along a path out of the garage and onto the lane (three/pitGarages.js), not straight across the pillars.
    const at = rollOutPoseAt(circuit, car, garage, box, u);
    return {
      x: at.x,
      y: at.y,
      heading: at.heading,
      progress: laps + laneProgressOf(circuit, boxM),
      laps,
      inPit: true,
      stopped: false,
      v: 0,
    };
  }
  if (place.where === "lane") {
    const boxM = pitBoxMetresOf(circuit, car);
    const pose = lanePose(circuit, place.s, boxM, true);
    return { ...pose, progress: laps + laneProgressOf(circuit, place.s, !place.stopping), laps, inPit: true, stopped: place.v === 0 && Boolean(place.stopping), v: place.v };
  }
  const d = frac(place.d);
  // PISTA-FLUIDA PF-2: the engine's own sideways move off the racing line (the traffic GPS, engine/sessionSim/
  // trafficGps.js), as the race's liveCarAt hands its `lateral`: already in x/y, and three/racingLine.js onRacingLine
  // keeps line + lateral on the asphalt. A pose with `lateral` is never pulled out of a wake by the view (viewOverlap.js
  // wakePullOuts is for the quick replay, whose cars have none).
  // PF-1: on the white exit line, the out-lap's merge and the in-lap's approach, eased from that move to the pit-side
  // edge (pitSideShareOf), as the race's engine places a car leaving or entering the pits.
  const gps = Number.isFinite(place.lat) ? place.lat : 0;
  const share = hasLane ? pitSideShareOf(circuit, place, d) : 0;
  const lat = share > 0 ? gps + (pitSideLateralAt(circuit, d) - gps) * share : gps;
  const pose = { ...shift(poseAt(circuit, d), lat), progress: laps + d, laps, lateral: lat, ...(Number.isFinite(place.v) ? { v: place.v } : {}) };
  // PF-2 r3: where the lane ends and the white exit line begins the two drawings disagreed by metres (5,6 m in
  // Melbourne: the car jumped forward/sideways in one frame on every out-lap); the gap is eased out over the first
  // live-view.json session.exitBlendM of the line.
  if (place.exitLine && hasLane) {
    // Measured from where this car left the lane (the engine's `past`): the view's circuit can put the lane's end a
    // few tenths of a metre away from the engine's, and a car joining just short of it was drawn without the blend
    // (2,3 m in one frame in the app, Melbourne 2012).
    const past = Number.isFinite(place.past) ? place.past : null;
    const gap = exitGapOf(circuit, past !== null ? frac(d - past / circuit.length) : null, pitBoxMetresOf(circuit, car));
    const along = past !== null ? past : frac(d - gap.d0) * circuit.length;
    if (along < VIEW.exitBlendM) {
      const w = 1 - ease(along / VIEW.exitBlendM);
      pose.x += gap.dx * w;
      pose.y += gap.dy * w;
    }
  }
  return pose;
};

const exitGapCache = new WeakMap();
/** The lane's last pose against the track pose where the exit line begins, as drawn (racing line, pit-side edge). */
const exitGapOf = (circuit, from = null, boxM = null) => {
  // Per circuit and lane-end share (rounded to a centimetre of lap: one or two per circuit in practice).
  const at = from === null ? frac(circuit.pit.exit) : Math.round(from * circuit.length * 100) / (circuit.length * 100);
  const known = exitGapCache.get(circuit);
  if (known && known.has(`${at}|${boxM}`)) return known.get(`${at}|${boxM}`);
  const total = laneTotalOf(circuit);
  // The lane drawn as the lane place draws it (its fast lane off the pit wall, PF-1 laneRoomOf): 2,5 m off otherwise.
  const end = lanePose(circuit, total - 1e-6, boxM, true) || pitViewPoseAt(circuit, total);
  const d0 = at;
  const lat = pitSideLateralAt(circuit, d0);
  const raw = { ...shift(poseAt(circuit, d0), lat), progress: d0, lateral: lat };
  const drawn = onRacingLine(circuit, raw);
  const gap = { d0, dx: end && drawn ? end.x - drawn.x : 0, dy: end && drawn ? end.y - drawn.y : 0 };
  const map = known || new Map();
  if (map.size > 64) map.clear();
  map.set(`${at}|${boxM}`, gap);
  exitGapCache.set(circuit, map);
  return gap;
};

/**
 * PF-1 (PISTA-FLUIDA.md §2 PF-1 a; RF-SIM-12, RF-3D-03, RF-WKD-02): how much of the way to the pit side of the road a
 * session car is drawn at lap share `d` (0 on the racing line, 1 on the pit-side edge), as the race's engine places a
 * car (lateral.js lanes PIT and PIT_EXIT): on the white exit line (`exitLine`) on the edge; on its out-lap, back onto
 * the line over live-view.json session.exitMergeM after the end of the white line; on its in-lap, out to the edge over
 * the race's approach (race-pit.json pitLane.entryApproach.approachMetres) before the lane's entry. Before PF-1 the
 * session car came out of the lane at the track's edge and was drawn on the racing line at once: the view's lane ↔
 * road hook (three/pitLanePose.js) closed that gap diagonally, across whatever stood between the lane's end and the
 * line (and the same way into the lane from the line on the in-lap: 5 m outside the pit corridor at Shanghai).
 */
const pitSideShareOf = (circuit, place, d) => {
  if (place.exitLine) return 1;
  const L = circuit.length;
  if (place.outLap) {
    const lines = pitLinesFor(circuit);
    const toShare = lines ? lines.exit.toShare : circuit.pit.exit;
    // The engine's exit profile can end well before a long white line does (Atlas lanes: 60 m of 450 m in
    // Melbourne). The car keeps to the edge up to the end of the line.
    const fromShare = lines ? lines.exit.laneEndShare : toShare;
    if (fromShare < toShare && d >= fromShare && d < toShare) return 1;
    const past = frac(d - toShare) * L;
    // Just short of the line's end (the step that ends the profile): still on the edge. Never back across the start
    // line: where the exit line ends within the merge (Monaco, 137 m) the end of the same lap fell in this window.
    if (past > L - Math.min(VIEW.exitMergeM, toShare * L)) return 1;
    return 1 - ease(past / Math.max(1, VIEW.exitMergeM));
  }
  if (place.inLap) {
    const before = frac(circuit.pit.entry - d) * L;
    if (before > L / 2) return 0;
    return ease(1 - before / Math.max(1, APPROACH_M));
  }
  return 0;
};

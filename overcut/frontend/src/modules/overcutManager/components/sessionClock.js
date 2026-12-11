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
import { pitLinesFor } from "../engine/sim/pitLane";
import { SESSION_BALANCE } from "../engine/sessionSim/formats";
import LIVE_VIEW from "../data/balance/live-view.json";
import PIT_BALANCE from "../data/balance/race-pit.json";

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
export const sessionCarAt = (state, car, tau, circuit) => sessionPoseOfPlace(sessionPlaceAt(state, car.id, tau), car, circuit);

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
    const rollOut = SESSION_BALANCE.garage.exit.rollOutSec;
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
  return { ...shift(poseAt(circuit, d), lat), progress: laps + d, laps, lateral: lat, ...(Number.isFinite(place.v) ? { v: place.v } : {}) };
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
    const past = frac(d - toShare) * L;
    // Just short of the line's end (the step that ends the profile): still on the edge.
    if (past > L - VIEW.exitMergeM) return 1;
    return 1 - ease(past / Math.max(1, VIEW.exitMergeM));
  }
  if (place.inLap) {
    const before = frac(circuit.pit.entry - d) * L;
    if (before > L / 2) return 0;
    return ease(1 - before / Math.max(1, APPROACH_M));
  }
  return 0;
};

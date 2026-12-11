/**
 * Q-SIM (docs/manager/QUALI-DRIVERS.md §2 Q-SIM a, c; RF-WKD-02, RF-SIM-12, RF-3D-03, RF-3D-04): where the session view
 * draws a car - from the engine's own place (engine/sessionSim sessionPlaceAt), not from the quick replay's lap records.
 *
 * Before, SessionLive drew sessions with raceClock.carAt, the quick replay's reading: the out-lap's whole record spread
 * over the lap's trace from the box, so a car left its garage at the speed of the start straight (≈ 385 km/h down the
 * pit lane in Bahrain 2024) and was on the track 20 s before the engine let it join; every lap that ended between two
 * engine steps showed the car in its garage for up to half a second. Here:
 *   garage    in front of its box (the engine's box metres, pitLane.laneGeometry), live-view.json session.garageOffsetM
 *             to the garage side of the lane, nose out; the team-mate session.garageBayM further along;
 *   rollout   pushed out of the garage onto the lane at its box (sessions.json garage.exit.rollOutSec);
 *   lane      on the engine's lane metres (garageExitProfile out, the in-lap's profile in), drawn on the lane the race
 *             uses (three/pitLanePose.js pitViewPoseAt, with the fast/working lane offsets of pitLaneSideOffset);
 *   track     at the engine's lap distance (the end of the exit line, then the lap's own shape: steady on a slow lap,
 *             the era's trace on a timed one).
 * Pure: the view calls it every frame; it never touches the engine (RNF-05).
 */

import { sessionPlaceAt } from "../engine/sessionSim";
import { pitLaneAlong, poseAt } from "../engine/trackGeometry";
import { pitBoxMetresOf, pitLaneSideOffset, pitViewPoseAt } from "../three/pitLanePose";
import { SESSION_BALANCE } from "../engine/sessionSim/formats";
import LIVE_VIEW from "../data/balance/live-view.json";

const VIEW = LIVE_VIEW.session;
const frac = (x) => x - Math.floor(x);
const ease = (u) => {
  const x = Math.max(0, Math.min(1, u));
  return x * x * (3 - 2 * x);
};
const shift = (pose, metres) => ({ ...pose, x: pose.x - Math.sin(pose.heading) * metres, y: pose.y + Math.cos(pose.heading) * metres });
const lerpAngle = (a, b, u) => {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * u;
};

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

/** The car in its garage: off the lane on the garage side, in front of its box, nose out (as raceClock.carAt drew it). */
const garagePose = (circuit, car) => {
  const boxM = pitBoxMetresOf(circuit, car) ?? 0;
  const lane = pitViewPoseAt(circuit, boxM + (car.garageBay || 0) * VIEW.garageBayM);
  const side = circuit.pit?.side ?? (circuit.clockwise ? 1 : -1);
  const pose = shift(lane, side * VIEW.garageOffsetM);
  return { ...pose, heading: pose.heading - side * (Math.PI / 2) };
};

/**
 * The pose of `car` ({id, boxSlot, garageBay}, the view's copy) at session time `tau` on `circuit` (the session's
 * built circuit), from `state` (the session engine). Same fields as raceClock.carAt: x, y, heading, progress, laps,
 * inPit, stopped, garage; plus `v` (m/s) where the engine knows it (the continuity guard reads it).
 */
export const sessionCarAt = (state, car, tau, circuit) => {
  const place = sessionPlaceAt(state, car.id, tau);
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
    return {
      x: garage.x + (box.x - garage.x) * u,
      y: garage.y + (box.y - garage.y) * u,
      heading: lerpAngle(garage.heading, box.heading, u),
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
  const lat = Number.isFinite(place.lat) ? place.lat : 0;
  return { ...shift(poseAt(circuit, d), lat), progress: laps + d, laps, lateral: lat, ...(Number.isFinite(place.v) ? { v: place.v } : {}) };
};

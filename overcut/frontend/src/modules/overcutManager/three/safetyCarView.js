/**
 * The safety car as the view draws it, pure (F1M24-GAMEPLAY §2.11 sc-pose-from-sim, CAM-5;
 * RF-SIM-10, RF-3D-04, RNF-05, RNF-07). No three.js, no randomness, nothing written back.
 *
 * Before CAM-5 the 3D view put a safety car 90 m ahead of the leader whenever a neutralisation
 * was on. Now the engine says where it is: `snapshot.sc` (§1.7, SIM-5)
 *   { phase: "DEPLOYED"|"PICKUP"|"TRAIN"|"UNLAPPING"|"IN_THIS_LAP"|"RESTART", s, v, lap, lightsOn }
 * and the view only draws it. Without it nothing is drawn (the view invents nothing).
 *
 * - `s` is where the safety car is on the lap. The engine gives positions on the lap as a share
 *   (0..1, as `yellow.s`); a value above 1 is read as metres along the lap. `progress` (laps) or
 *   `x`/`y`/`heading` in the sim plane win when the snapshot carries them.
 * - Which phases put the car on the road, and the lights when `lightsOn` is missing, are
 *   data/balance/broadcast.json `scView`; the flashing of the light bar is `scLights`.
 * - SRS §6: no safety car before its era (engine/rules.js raceControl.safetyCar, from 1993).
 */

import broadcast from "../data/balance/broadcast.json";
import dynamics from "../data/balance/safety-car-dynamics.json";
import { poseAt } from "../engine/trackGeometry";
import { lineAt } from "../engine/trackData";
import { rulesFor } from "../engine/rules";
import { scVehicleOf } from "../engine/sim/safetyCar";
import { pitLaneSideOffset, pitViewLaneOf, pitViewPoseAt } from "./pitLanePose";

const VIEW = broadcast.scView;
const BODY = dynamics.view;
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const LIGHTS = broadcast.scLights;
const wrap = (value) => ((value % 1) + 1) % 1;

/** Does the season have a safety car at all? (SRS §6.2: from 1993; no year → no.) */
export const scInEra = (year) => Number.isFinite(year) && Boolean(rulesFor(year).raceControl.safetyCar);

/** Is `value` the engine's snapshot.sc (and not a pose handed over by an older view)? */
export const isScSnapshot = (value) => Boolean(value) && typeof value === "object" && typeof value.phase === "string";

/** Is the safety car on the road in this snapshot, in this season? */
export const scDrawn = (sc, year, cfg = VIEW) => isScSnapshot(sc) && scInEra(year) && cfg.drawPhases.includes(sc.phase);

/** Its share of the lap (0..1), or null if the snapshot does not say. */
export const scShareOf = (sc, circuit) => {
  if (!sc) return null;
  if (Number.isFinite(sc.progress)) return wrap(sc.progress);
  if (!Number.isFinite(sc.s)) return null;
  if (sc.s >= 0 && sc.s <= 1) return sc.s;
  return circuit?.length > 0 ? wrap(sc.s / circuit.length) : null;
};

/** Is it in the pit lane with the engine's metres along it (PF-3: drawn on the lane, whatever the phase)? */
export const scInLane = (sc) => isScSnapshot(sc) && Boolean(sc.inPit) && Number.isFinite(sc.laneS);

/**
 * Where to draw it: { x, y, heading, progress, v, a, inPit } in the sim plane, or null.
 *
 * PF-3 (PISTA-FLUIDA; RF-3D-03, RF-3D-04): on the road, on the racing line plus the engine's own offset (`lat`, + right,
 * as the cars: engine/trackData.js lineAt, three/racingLine.js), its heading along the line turned by its sideways speed
 * (`latV`); in the pit lane (`inPit` with `laneS`: coming out at the start, going home at the end) on the lane the view
 * draws (three/pitLanePose.js pitViewPoseAt, on the fast lane), not on the track's centreline.
 */
export const scPoseOf = (sc, circuit, year, cfg = VIEW) => {
  if (!circuit?.length || !isScSnapshot(sc) || !scInEra(year)) return null;
  const share = scShareOf(sc, circuit);
  const v = Number.isFinite(sc.v) ? sc.v : null;
  const a = Number.isFinite(sc.a) ? sc.a : 0;
  if (scInLane(sc) && circuit.pit) {
    const lane = pitViewLaneOf(circuit);
    // Between the lane and the road (raceClock eases `laneS` on past the lane's end or back before its start): on the
    // lane only within it, on the road outside it.
    const within = lane && sc.laneS >= 0 && sc.laneS <= lane.total;
    const at = within ? pitViewPoseAt(circuit, sc.laneS, lane) : null;
    if (at) {
      const off = pitLaneSideOffset({ circuit, metres: sc.laneS, total: lane.total });
      const x = at.x - Math.sin(at.heading) * off;
      const y = at.y + Math.cos(at.heading) * off;
      return { x, y, heading: at.heading, progress: share, v, a, inPit: true };
    }
  }
  if (!scDrawn(sc, year, cfg) && !sc.laneEdge) return null;
  if (Number.isFinite(sc.x) && Number.isFinite(sc.y) && Number.isFinite(sc.heading)) return { x: sc.x, y: sc.y, heading: sc.heading, progress: share, v, a, inPit: false };
  if (share === null) return null;
  // Across the step it leaves or enters the lane: on the road from the lane's own end (or up to its start) by the metres
  // raceClock carried `laneS` past it - the engine's lap share inside the lane is the lane's metres mapped onto the
  // track at another scale, and easing between it and the road's popped the car by a metre.
  let at = share;
  if (sc.laneEdge && Number.isFinite(sc.laneS) && circuit.pit && circuit.length > 0) {
    const lane = pitViewLaneOf(circuit);
    if (lane && sc.laneS > lane.total) at = (((circuit.pit.exit + (sc.laneS - lane.total) / circuit.length) % 1) + 1) % 1;
    else if (lane && sc.laneS < 0) at = (((circuit.pit.entry + sc.laneS / circuit.length) % 1) + 1) % 1;
  }
  return roadPoseOf(sc, circuit, at, v, a);
};

/** On the road at lap share `share`: the racing line plus the engine's offset, joined to the lane's ends (PF-3). */
const roadPoseOf = (sc, circuit, share, v, a) => {
  const base = poseAt(circuit, share);
  const lat = Number.isFinite(sc.lat) ? sc.lat : 0;
  const { offset, angle } = lineAt(circuit, share, lat);
  let side = offset + lat;
  let bend = angle + (Number.isFinite(sc.latV) && v > 1 ? Math.atan2(sc.latV, v) : 0);
  // Where the pit lane meets the road (its first and last metres lie on the road's pit-side edge, pitViewLaneOf), the
  // offset blends onto that edge over laneJoinM, so the car leaves and joins the lane where it is drawn - only on its
  // way out of the lane or into it (the engine's `join`, or raceClock's `laneEdge` across the step it changes).
  const lane = circuit.pit ? pitViewLaneOf(circuit) : null;
  if (lane && BODY.laneJoinM > 0) {
    const L = circuit.length;
    const past = (((share - circuit.pit.exit) % 1) + 1) % 1;
    const before = (((circuit.pit.entry - share) % 1) + 1) % 1;
    const out = sc.join === "exit" || (sc.laneEdge && past * L <= before * L);
    const into = sc.join === "entry" || (sc.laneEdge && !out);
    const join = out ? past * L : into ? before * L : Infinity;
    if (join < BODY.laneJoinM) {
      const w = smooth(join / BODY.laneJoinM);
      const edge = out ? lane.edgeOut : lane.edgeIn;
      side = edge + (side - edge) * w;
      bend *= w;
      // The lane's own end point is a few decimetres off that edge (its metres are whole): that gap fades too.
      const end = pitViewPoseAt(circuit, out ? lane.total : 0, lane);
      const mark = poseAt(circuit, out ? circuit.pit.exit : circuit.pit.entry);
      if (end) {
        const gx = end.x - (mark.x - Math.sin(mark.heading) * edge);
        const gy = end.y - (mark.y + Math.cos(mark.heading) * edge);
        return { x: base.x - Math.sin(base.heading) * side + gx * (1 - w), y: base.y + Math.cos(base.heading) * side + gy * (1 - w), heading: base.heading + bend, progress: share, v, a, inPit: false };
      }
    }
  }
  return { x: base.x - Math.sin(base.heading) * side, y: base.y + Math.cos(base.heading) * side, heading: base.heading + bend, progress: share, v, a, inPit: false };
};

/**
 * PF-3: the body's target attitude and the steering of its front wheels (safety-car-dynamics.json view), pure:
 * the lateral acceleration v²·κ from the drawn path's curvature (its heading `spanM` either side; + = turning right),
 * the longitudinal one from the engine (`a`). Roll (rad, + = the right side down: the body leans out of a left turn),
 * pitch (rad, + = nose up: squat accelerating, dive braking) and steer (rad, + = to the right, atan(wheelbase·κ)).
 */
export const scAttitudeOf = (sc, circuit, year, cfg = BODY, wheelbase = scVehicleOf(Number.isFinite(year) ? year : 2010).wheelbaseM) => {
  const pose = scPoseOf(sc, circuit, year);
  if (!pose) return { roll: 0, pitch: 0, steer: 0, ay: 0, ax: 0 };
  const g = dynamics.g;
  const deg = Math.PI / 180;
  let kappa = 0;
  const L = circuit.length;
  if (!pose.inPit && Number.isFinite(pose.progress) && L > 0) {
    const d = cfg.curvatureSpanM / L;
    const ahead = scPoseOf({ ...sc, s: (pose.progress + d) % 1, progress: undefined }, circuit, year);
    const behind = scPoseOf({ ...sc, s: (pose.progress - d + 1) % 1, progress: undefined }, circuit, year);
    if (ahead && behind) {
      let dh = ahead.heading - behind.heading;
      dh -= Math.round(dh / (2 * Math.PI)) * 2 * Math.PI;
      const ds = Math.hypot(ahead.x - behind.x, ahead.y - behind.y);
      kappa = ds > 0 ? dh / ds : 0;
    }
  }
  const v = pose.v || 0;
  const ay = v * v * kappa;
  const ax = pose.a || 0;
  const steer = Math.max(-cfg.maxSteerDeg * deg, Math.min(cfg.maxSteerDeg * deg, Math.atan(wheelbase * kappa)));
  return {
    roll: (-ay / g) * cfg.rollDegPerG * deg,
    pitch: (ax / g) * (ax >= 0 ? cfg.pitchSquatDegPerG : cfg.pitchDiveDegPerG) * deg,
    steer,
    ay,
    ax,
  };
};

/** One frame of the body's lag behind its target attitude (first order, attitudeSec), over `dtSec` of race time. */
export const easeAttitude = (prev, target, dtSec, cfg = BODY) => {
  if (!prev) return { roll: target.roll, pitch: target.pitch, steer: target.steer };
  if (!(dtSec > 0)) return prev;
  const k = 1 - Math.exp(-Math.min(dtSec, 1) / cfg.attitudeSec);
  return { roll: prev.roll + (target.roll - prev.roll) * k, pitch: prev.pitch + (target.pitch - prev.pitch) * k, steer: prev.steer + (target.steer - prev.steer) * k };
};

/**
 * Are its orange lights on? The engine's `lightsOn` when it sends one; otherwise off in the phases
 * of scView.lightsOffPhases (FIA: the lights go out when "safety car in this lap" is shown).
 */
export const scLightsOn = (sc, cfg = VIEW) => {
  if (!isScSnapshot(sc)) return false;
  if (typeof sc.lightsOn === "boolean") return sc.lightsOn;
  return !cfg.lightsOffPhases.includes(sc.phase);
};

/**
 * How bright each half of the light bar is now, [left, right] in 0..1. With `flashHz` the halves
 * alternate (pattern "alternate") or flash together ("together") with the duty cycle of scLights;
 * with flashHz null they stay lit. `timeSec` is the view's own clock (a flash rate in race time
 * would strobe at 16x; nothing here touches the race, RNF-05).
 */
export const scLightLevels = (timeSec, on, cfg = LIGHTS) => {
  if (!on) return [0, 0];
  if (!Number.isFinite(cfg.flashHz) || cfg.flashHz <= 0) return [1, 1];
  const phase = wrap((Number.isFinite(timeSec) ? timeSec : 0) * cfg.flashHz);
  const duty = cfg.dutyCycle;
  if (cfg.pattern === "together") {
    const lit = phase < duty ? 1 : cfg.offLevel;
    return [lit, lit];
  }
  const half = wrap(phase + 0.5);
  return [phase < duty ? 1 : cfg.offLevel, half < duty ? 1 : cfg.offLevel];
};

export default scPoseOf;

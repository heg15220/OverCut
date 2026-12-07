/**
 * HUD-PIT HP-4 (docs/manager/HUD-PIT.md §5.2 layer 3; RF-SIM-12, RF-3D-03, RF-SIM-15, RNF-02, RNF-05, RNF-07): the
 * hook three/Race3D.js calls once per car and frame for the car's sideways offset from its pose (`entry.lateral`,
 * metres, + = the side `x - sin(h)·m, y + cos(h)·m`) - the one place the view eases a car between the track and the
 * pit lane.
 *
 * The race clock places a car on the track at its engine lateral and, in the lane, on the lane's own path at the
 * engine's metres (raceClock.laneAt with `laneS`). Where one ends and the other begins the two poses are apart: the
 * engine's car is on its racing line when it reaches the lane's entry (the approach to the pit side, layer 2, is off:
 * race-pit.json pitLane.entryApproach.enabled), and a lane extracted before HP-4 starts on the track's axis. Before
 * HP-4 the drawn car jumped that gap and then crossed it diagonally at 1.6/s (§5.1). Now, on the frame the pose
 * switches between the road and the lane, the offset is set so that the drawn car stays exactly where it was (the
 * gap becomes a sideways offset from the new pose), and then it is closed at a physical lateral speed,
 * max(minLatRateMps, latPerSpeed × v) (pitLane.entryApproach.view): the car changes lane like a car, never faster
 * than its own speed allows, so the drawn displacement per frame stays within √(1 + latPerSpeed²) of the physical one.
 * Garage poses (sessions), parked cars and jumps of more than carryMaxM (a seek, a replay) are placed without a
 * transition. Away from a switch the behaviour is HP-0's: towards the racing target on the road, towards 0 parked or
 * in the lane, by `blend` this frame.
 *
 * Pure apart from writing `entry.lateral` and its own two fields (`pitLaneMode`, `pitLaneCarry`); reads
 * `entry.last` (the previous drawn position) and no clock of its own, so the same frames give the same picture
 * (RNF-05). No allocation per frame (RNF-02).
 */

import pitBalance from "../data/balance/race-pit.json";

const VIEW = pitBalance.pitLane.entryApproach.view;

/** The frame's seconds from Race3D's blend `1 − e^(−blendRate·dt)` (null when the blend is total). */
export const frameDtOf = (blend, rate = VIEW.blendRate) => {
  if (!(blend < 1)) return null;
  if (!(blend > 0)) return 0;
  return -Math.log(1 - blend) / rate;
};

/** The lateral speed (m/s) a drawn car closes a road ↔ lane gap at: max(minLatRateMps, latPerSpeed × v). */
export const latRateOf = (speed, view = VIEW) => Math.max(view.minLatRateMps, view.latPerSpeed * Math.max(0, Number.isFinite(speed) ? speed : 0));

/** Where the pose puts the car: the road, the pit lane or (sessions) the garage; null when it is not drawn moving. */
export const poseModeOf = (pose) => {
  if (!pose || pose.parked || pose.gone || pose.onGrid) return null;
  if (pose.garage) return "garage";
  return pose.inPit ? "lane" : "road";
};

/**
 * @param {object} entry  Race3D's per-car record (reads `last` {x, z}, `speed`; writes `lateral`, `pitLaneMode`, `pitLaneCarry`)
 * @param {object} pose   the car's pose this frame (raceClock.liveCarAt / carAt: x, y, heading, `inPit`, `garage`, `parked`, `v`)
 * @param {{target?: number, blend?: number, dt?: number, view?: object}} opts  the racing target (m), this frame's blend
 *        (0..1) and, if the caller knows it, the frame's seconds (else recovered from the blend)
 * @returns {number} the new `entry.lateral`
 */
export const pitLanePose = (entry, pose, { target = 0, blend = 1, dt = undefined, view = VIEW } = {}) => {
  const mode = poseModeOf(pose);
  const was = entry.pitLaneMode;
  entry.pitLaneMode = mode;
  const want = pose.parked || pose.inPit ? 0 : target;
  const switched = (was === "road" && mode === "lane") || (was === "lane" && mode === "road");
  if (switched && entry.last && Number.isFinite(pose.x) && Number.isFinite(pose.y) && Number.isFinite(pose.heading)) {
    // Keep the drawn car where it was: the gap to the new pose, as a sideways offset from it.
    const nx = -Math.sin(pose.heading);
    const ny = Math.cos(pose.heading);
    const dx = entry.last.x - pose.x;
    const dz = entry.last.z - pose.y;
    if (Math.hypot(dx, dz) <= view.carryMaxM) {
      entry.lateral = dx * nx + dz * ny;
      entry.pitLaneCarry = true;
    } else entry.pitLaneCarry = false;
  } else if (mode !== "road" && mode !== "lane") entry.pitLaneCarry = false;

  if (entry.pitLaneCarry) {
    const seconds = Number.isFinite(dt) ? dt : frameDtOf(blend, view.blendRate);
    const speed = Number.isFinite(pose.v) ? pose.v : entry.speed;
    const diff = want - entry.lateral;
    if (seconds === null) entry.lateral = want;
    else {
      const step = latRateOf(speed, view) * seconds;
      entry.lateral += Math.max(-step, Math.min(step, diff));
    }
    if (Math.abs(want - entry.lateral) < 1e-3) {
      entry.lateral = want;
      entry.pitLaneCarry = false;
    }
    return entry.lateral;
  }
  entry.lateral += (want - entry.lateral) * blend;
  return entry.lateral;
};

export default pitLanePose;

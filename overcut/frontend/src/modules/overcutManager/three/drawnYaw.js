/**
 * The yaw the live view draws a car with (docs/manager/validation/circuits/start-procedure.md §1; RF-3D-04,
 * RF-3D-03, RNF-07, criterio 7.2).
 *
 * Race3D turns each car towards its direction of travel, eased, so the joints between engine samples never show. On
 * the road that direction is the road's (the racing line's) plus the slip of a lane change - but the step race moves a
 * car sideways at its own lateral rate whatever its speed (lateral.js), and in the first-corner jam or pulling out of
 * a grid slot a car crawling at 0-5 m/s moved sideways at 3-7 m/s: the drawn car turned 85-104° across the road and
 * its box swept through its neighbours (the capture of Albert Park 2013). On the road the target is kept within
 * broadcast.json viewSafety.yaw.maxSlipDeg of the pose's heading; in the pit lane, the garage or parked the view's
 * own lanes are drawn as before. Pure.
 */

import broadcast from "../data/balance/broadcast.json";

const MAX_SLIP = (broadcast.viewSafety.yaw.maxSlipDeg * Math.PI) / 180;

/**
 * Whether the engine gives this pose its own yaw (INCIDENTS §3.1): `motion` ≠ NORMAL (0) with a finite `yaw` and a
 * heading to add it to. LIMP (5) on the road with yaw 0 is drawn along the road as before.
 */
export const engineYawOf = (pose) =>
  Boolean(pose) && Number.isFinite(pose.motion) && pose.motion !== 0 && Number.isFinite(pose.yaw) && (Number.isFinite(pose.roadHeading) || Number.isFinite(pose.heading)) && !(pose.motion === 5 && pose.yaw === 0);

/** Signed angle from `from` to `to` in (-π, π]. */
export const angleBetween = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * The yaw to ease towards: the direction of travel `motionYaw` (rad, atan2 of the drawn motion), on the road kept
 * within `maxSlip` of the pose's heading (road + racing line); a car in the pit lane, in its garage, stopped or
 * parked keeps the view's own rule (the pose's heading when stopped, else its motion).
 */
export const drawnYawTarget = (pose, motionYaw, maxSlip = MAX_SLIP) => {
  // INCIDENTS INC-5 §5 (§3.1): a car out of control, off the road, stopped across it, crashed, limping or parked is
  // drawn at the engine's own yaw - the road's tangent where it is (`roadHeading`, else the pose's heading) plus `yaw`
  // - with no slip cap: a spin turns it all the way round.
  if (engineYawOf(pose)) return (Number.isFinite(pose.roadHeading) ? pose.roadHeading : pose.heading) + pose.yaw;
  if (pose.garage || pose.stopped) return pose.heading;
  if (pose.inPit || pose.parked || !Number.isFinite(pose.heading)) return motionYaw;
  const slip = angleBetween(pose.heading, motionYaw);
  return pose.heading + Math.max(-maxSlip, Math.min(maxSlip, slip));
};

/**
 * The yaw of a car that has hardly moved since the last frame (its motion says nothing): the one it has, but on the
 * road never further than the slip cap from the road it stands on - a car crawling round a hairpin kept the yaw of
 * its entry and ended up across the road (2026-12-26, Bahrain 2024). Garage, box and pit lane keep theirs.
 */
export const drawnYawAtRest = (pose, yaw) => (pose.garage || pose.stopped ? yaw : drawnYawTarget(pose, yaw));

/** The maximum slip in radians (data). */
// RF-3D-04. At launch and near a stop the direction of a few mm of
// travel is noisy. Fade it in by speed (the old 5 cm/frame at 60 Hz), so
// a slow-motion replay or 144 Hz display doesn't freeze and release the yaw.
const reliableSpeed = 0.05 * 60;
export function stepDrawnYaw(pose, yaw, motion, travelled, dt, align = false) {
  if (!(dt > 0)) return yaw;
  const incident = engineYawOf(pose);
  const gain = incident ? 40 : 14;
  const target = align && !incident ? pose.heading : drawnYawTarget(pose, motion);
  if (!incident && !align && travelled < reliableSpeed * dt) {
    const t = travelled / (reliableSpeed * dt);
    const rest = drawnYawAtRest(pose, yaw);
    const rate = gain * t * t * (3 - 2 * t);
    return yaw + angleBetween(yaw, rest) * -Math.expm1(-gain * dt) + angleBetween(rest, target) * -Math.expm1(-rate * dt);
  }
  return yaw + angleBetween(yaw, target) * -Math.expm1(-gain * dt);
}

export const MAX_DRAWN_SLIP = MAX_SLIP;

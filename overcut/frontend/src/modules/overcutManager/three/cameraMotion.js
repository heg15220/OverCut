/**
 * RF-3D-04/05, RF-WKD-02/03, RF-CMD-04, RNF-02/05. Draw the same shot
 * from the same clock in practice, qualifying, a race or a recorded clip.
 * All memory here belongs to a single view and never feeds the simulation.
 */
import { followTv, framingFor, rigCamOfType } from "./cameras";
import { critDampStep, followRamp } from "./damping";

const axes = ["x", "y", "z"];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function beginCameraFrame(state, tau, dt, clip, epoch) {
  const cut = state.resumed || state.clip !== clip || state.epoch !== epoch ||
    state.lastTau === undefined || (tau !== null && tau < state.lastTau);
  const elapsed = cut ? 0 : tau === null ? dt : Math.max(0, tau - state.lastTau);
  state.lastTau = tau;
  state.resumed = false;
  state.clip = clip;
  state.epoch = epoch;
  if (cut) {
    state.camState = {};
    state.cam.pan = state.cam.motion = null;
    state.pitSeq = state.pitBox = state.laneCam = state.onAir = null;
    state.replayAngle = state.lastReplayKey = state.lastScriptKey = state.lastSeqCam = null;
    state.laneClock = 0;
    state.scLast = state.scAtt = null;
    state.scAttT = undefined;
    state.shakeStep = null;
    state.safetyPass?.reset();
  }
  return { cut, elapsed };
}

// A scripted shot keeps its original anchor. frame() can still replace
// an obstructed tower and keep that substitute while it sees the action.
export function scriptTower(state, rig, id, focus) {
  const prior = state.scriptTower;
  if (prior?.id === id && prior.cam) return prior.cam;
  const cam = rigCamOfType(rig, String(id).slice(4), focus);
  state.scriptTower = { id, cam };
  return cam;
}

// Rotate the whole boom about the car. Smoothing world positions made the
// camera fall another v / lag metres behind on a straight, then dive towards
// the car under braking. Ease only the bearing and the local height.
function followBoom(cam, shot, focus, h, m) {
  const to = m.target + wrap(focus.heading - m.target);
  m.yaw = followRamp(m.yaw, m.target, to, shot.lag, h);
  m.target = to;
  const theta = m.yaw - to;
  const sin = Math.sin(theta);
  const cos = Math.cos(theta);
  const y = focus.y || 0;
  const blend = -Math.expm1(-shot.lag * h);
  for (const key of ["pos", "look"]) {
    const point = shot[key];
    const x = point.x - focus.x;
    const z = point.z - focus.z;
    const up = cam[key].y - m.y;
    cam[key].set(focus.x + x * cos - z * sin, y + up + (point.y - y - up) * blend, focus.z + x * sin + z * cos);
  }
  if (shot.ceiling !== undefined) cam.pos.y = Math.min(cam.pos.y, shot.ceiling);
  m.y = y;
}

/** A cut starts on its own lens. A paused frame holds the shot, including its zoom. */
export function presentShot(cam, shot, focus, key, dt) {
  const h = Math.max(0, dt);
  let m = cam.motion;
  const cut = !m || m.key !== key || shot.snap;
  if (cut) {
    cam.pan = null;
    m = { key, yaw: focus.heading, target: focus.heading, y: focus.y || 0, fov: shot.fov, zoom: 0 };
    cam.motion = m;
  } else if (h === 0) return m.fov;

  if (shot.tracking) {
    m.fov = followTv(cam, shot, focus, h);
  } else if (cut || shot.held) {
    cam.pos.copy(shot.pos);
    cam.look.copy(shot.look);
    cam.lookVel = null;
    m.fov = shot.fov;
  } else if (shot.boom) {
    followBoom(cam, shot, focus, h, m);
    m.fov = shot.fov;
  } else {
    // At a fixed stand a pan follows the moving target exactly. A fixed
    // landmark (box, gantry or finish line) stays in world coordinates.
    const gain = shot.critDamp ?? shot.lookLag ?? framingFor("default").critDamp;
    cam.pos.lerp(shot.pos, -Math.expm1(-(shot.lag ?? gain) * h));
    if (shot.panWithCar) {
      cam.look.x += focus.x - m.x;
      cam.look.z += focus.z - m.z;
    }
    if (!cam.lookVel) cam.lookVel = { x: 0, y: 0, z: 0 };
    for (const axis of axes) {
      const next = critDampStep(cam.look[axis], cam.lookVel[axis], shot.look[axis], gain, h);
      cam.look[axis] = next.x;
      cam.lookVel[axis] = next.v;
    }
    const lens = critDampStep(m.fov, m.zoom, shot.fov, gain, h);
    m.fov = lens.x;
    m.zoom = lens.v;
  }
  m.x = focus.x;
  m.z = focus.z;
  return m.fov;
}

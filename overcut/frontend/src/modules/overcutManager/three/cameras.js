/**
 * The cameras: how a Grand Prix is filmed, and how the game films it.
 *
 * A real broadcast rigs each circuit with two dozen or more trackside cameras
 * - long lenses at the end of the straights looking back at the cars as they
 * brake, scaffold towers on the outside of corners, cameras beside the long
 * straights, a high camera above the start line and a cable camera running
 * along the main straight - plus a helicopter, and up to nine cameras on every
 * car: the T-camera on the airbox facing forward and backward, cameras at the
 * sides of the nose 325-525 mm above the floor, one at the base of the halo,
 * one in the driver's helmet. The director cuts between them to follow the
 * car on screen.
 *
 * `buildRig` places the trackside cameras for a circuit, each covering a stretch
 * of the lap; `frame` says, for the camera mode chosen, where the camera sits,
 * what it looks at and how long its lens is.
 *
 * CAM-2 (F1M24-GAMEPLAY §2.5 camera-zones, tv-lens-behaviour): every figure of the rig
 * comes from data/balance/broadcast.json rigTemplate (RNF-07). `buildZoneRig` films the lap
 * by zones (three/cameraZones.js) with one to three alternative cameras each - long lens,
 * head-on, pass-and-pan, tracking, high and wide - drawn per lap with the race seed; the TV
 * lens keeps the car within its framing share and opens for two when a rival is close.
 *
 * CAM-C1 (F1M24-CHINA §2.3-§2.4: VIEW-02, VIEW-03, VIEW-12): every lens is horizontal and made
 * vertical for the canvas (state.aspect, set by Race3D; cameras.json refAspect otherwise), so a
 * shot frames the same width at 16:9 and 21:9 - the TV framing shares are of the frame's width
 * (broadcast.json framing.shareOf), the onboards carry hfovDeg by era and may aim by the height of
 * the horizon, and the helicopter flies by elevation and framing share on a damped bearing.
 */

import * as THREE from "three";
import { critDampStep } from "./damping";
import { poseAt } from "../engine/trackGeometry";
import { gridOf, gridSlotOf, positionAt, startLineShareOf, trackDataFor } from "../engine/trackData";
import cameraData from "../data/balance/cameras.json";
import atlasGrid from "../data/balance/atlas-grid.json";
import broadcast from "../data/balance/broadcast.json";
import raceSim from "../data/balance/race-sim.json";
import { liveTvCamera, rigType, zoneChoice, zonesFor } from "./cameraZones";

export { buildCameraZones, pickVariant, zoneChoice, zonesFor, zoneIndexAt } from "./cameraZones";
// CAM-3 (F1M24-GAMEPLAY §2.5 pit-sequence): the pit-lane cameras.
export { buildPitRig, laneBoxOf, lanePoseAt, laneShot, pitShot, teamBoxOf } from "./pitCameras";

const TEMPLATE = broadcast.rigTemplate;
const FRAMING = broadcast.framing;
const ZONES = broadcast.zonesPolicy;
const DIRECTOR = broadcast.director;

/**
 * The cameras that ride with the car (F1M24-GAMEPLAY §2.5 onboard-mounts, CAM-1): mounts,
 * lenses, vibration and the years each exists, from data/balance/cameras.json (RNF-07, SRS
 * 6.2). `replayOnly` ones (the close-up) are never offered live.
 */
export const ONBOARDS = cameraData.onboard;
const ONBOARD_BY_ID = new Map(ONBOARDS.map((entry) => [entry.id, entry]));
const FOLLOW = cameraData.follow;
/** The aspect the lenses are drawn for when the view gives none (cameras.json refAspect, 16:9). */
export const REF_ASPECT = cameraData.refAspect;
const RAD = Math.PI / 180;
const AIM_REACH_M = cameraData.horizonReachM;

/**
 * The vertical field of view three.js wants from a horizontal one (CAM-C1, VIEW-03): every lens of
 * cameras.json is horizontal, so the same lens frames the same width at 16:9 and at 21:9.
 */
export const vfovOf = (hfovDeg, aspect = REF_ASPECT) => (2 * Math.atan(Math.tan((hfovDeg * RAD) / 2) / (aspect > 0 ? aspect : REF_ASPECT))) / RAD;
/** The horizontal field of view of a vertical one at an aspect (the inverse of vfovOf). */
export const hfovOf = (vfovDeg, aspect = REF_ASPECT) => (2 * Math.atan(Math.tan((vfovDeg * RAD) / 2) * (aspect > 0 ? aspect : REF_ASPECT))) / RAD;

/** An onboard's horizontal lens in `year`: its number, or the entry of its eras list that holds the year (the last one when the year is unknown or outside them). */
export const onboardHfov = (entry, year = null) => {
  const lens = entry?.hfovDeg;
  if (!Array.isArray(lens)) return lens;
  const hit = Number.isFinite(year) ? lens.find((item) => year >= item.from && year <= item.to) : null;
  return (hit || lens[lens.length - 1]).deg;
};

/**
 * The onboard camera `id` of cameras.json (null if none). With `{ year, aspect }` the entry comes
 * with its lens for that year and canvas: `hfov` and the vertical `vfovDeg` three.js uses.
 */
export const onboardFor = (id, lens = null) => {
  const entry = ONBOARD_BY_ID.get(id) || null;
  if (!entry || !lens) return entry;
  const hfov = onboardHfov(entry, lens.year ?? null);
  return { ...entry, hfov, vfovDeg: vfovOf(hfov, lens.aspect ?? REF_ASPECT) };
};
export const isOnboard = (mode) => ONBOARD_BY_ID.has(mode);
const inEras = (entry, year) => entry.eras.some((era) => year >= era.from && year <= era.to);
/** Onboards the cars of `year` carry (nothing before the first onboard cameras); `{ replay: true }` adds the replay-only ones. */
export const onboardsFor = (year, { replay = false } = {}) => ONBOARDS.filter((entry) => (replay || !entry.replayOnly) && (!Number.isFinite(year) || inEras(entry, year)));
/** The mode actually filmed: an onboard the season does not have becomes the chase camera (SRS 6.2). */
export const modeForYear = (mode, year) => {
  const entry = ONBOARD_BY_ID.get(mode);
  if (!entry || !Number.isFinite(year)) return mode;
  return inEras(entry, year) && !entry.replayOnly ? mode : "chase";
};

export const CAMERA_MODES = ["tv", "chase", "drone", "heli", ...ONBOARDS.filter((entry) => !entry.replayOnly).map((entry) => entry.id)];

/** FNV-1a: a 32-bit seed from a text (car id, camera). */
export const seedOf = (text) => {
  let h = 0x811c9dc5;
  const str = String(text);
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};
const hash01 = (seed, n) => {
  let h = (seed ^ Math.imul(n | 0, 0x27d4eb2d)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};

/**
 * Vibration of an onboard camera, in metres (RF-SIM-15/RNF-05: the view's randomness is
 * seeded too, so a replayed race films the same). Smooth value noise over cells of
 * `shake.perMs` of race time, amplitude growing with speed up to `shake.max`; the same
 * range as the Math.random() it replaces. Zero for a camera without shake, or slow.
 */
// Taper each vibration to zero by Nyquist. A rapid vibration sampled at
// ×4 or on a slow device would otherwise become a slow, visible lurch.
const bandGain = (hz, step) => 1 - THREE.MathUtils.smoothstep(hz * step, 0.25, 0.5);

export const shakeOffset = (shake, speed, tSec, seed, step = 0) => {
  if (!shake || !(speed > shake.minSpeed) || !Number.isFinite(tSec)) return 0;
  const amp = Math.min(shake.max, speed * shake.perSpeed);
  const cell = (tSec * 1000) / shake.perMs;
  const i = Math.floor(cell);
  const f = cell - i;
  const k = f * f * (3 - 2 * f);
  const value = hash01(seed, i) * (1 - k) + hash01(seed, i + 1) * k;
  return (value - 0.5) * amp * bandGain(500 / shake.perMs, step);
};

// ------------------------------------------------- CAM-C2 (VIEW-04): onboards ride the chassis

const SHAKE_MODEL = cameraData.shakeModel;
const AXES = ["pitch", "yaw", "roll"];
const isNum = (value) => typeof value === "number" && Number.isFinite(value);
const wobbleOn = (w) => Boolean(w) && isNum(w.deg) && w.deg > 0 && isNum(w.hz) && w.hz > 0;

/**
 * Does an onboard's shake vibrate by angle (CAM-C2, VIEW-04)? True when one of its `hf`, `bob` or
 * `head` blocks has a level and a frequency; otherwise the view keeps the old vertical jitter of
 * shakeOffset (cameras.json: null = no sourced value).
 */
export const angularShake = (shake) => Boolean(shake) && (wobbleOn(shake.hf) || wobbleOn(shake.bob) || wobbleOn(shake.head));

/**
 * A sum of the shakeModel partials (cameras.json: frequency multiples k and weights w of a base
 * frequency) with phases drawn from the seed, scaled so its rms is `rms` degrees: a tone with a
 * few overtones, never a single sine, never white noise. Same seed and time, same value (RNF-05).
 */
const partialsAt = (rms, hz, tSec, seed, salt, step) => {
  const partials = SHAKE_MODEL.partials;
  const power = partials.reduce((sum, p) => sum + (p.w * p.w) / 2, 0);
  const a = rms / Math.sqrt(power);
  let value = 0;
  partials.forEach((p, k) => {
    const phase = hash01(seed, salt * 31 + k) * 2 * Math.PI;
    value += a * p.w * bandGain(hz * p.k, step) * Math.sin(2 * Math.PI * hz * p.k * tSec + phase);
  });
  return value;
};

/** Smooth seeded value noise in [-1, 1] at `hz` cells per second (the slow drift of the head). */
const driftAt = (hz, tSec, seed, salt) => {
  const cell = tSec * hz;
  const i = Math.floor(cell);
  const f = cell - i;
  const k = f * f * (3 - 2 * f);
  const at = (n) => hash01(seed ^ Math.imul(salt + 1, 0x9e3779b1), n) * 2 - 1;
  return at(i) * (1 - k) + at(i + 1) * k;
};

/**
 * The angles an onboard adds to the chassis this frame (CAM-C2, VIEW-04; F1M24-CHINA §2.4), in
 * degrees: { pitch, yaw, roll } (+ pitch nose up, + yaw to the left, + roll to the right, the car's
 * own senses in three/Race3D.js). From cameras.json onboard[].shake:
 *   hf   the high-frequency vibration of the chassis (rms `deg` at `hz`), on its `axes`
 *   bob  the slow bounce (rms `deg` at `hz`), larger on a kerb (`kerbGain`) and on a rough road
 *        (`roughGain` times the share of shakeModel.roughRefPerM the road's vertical curvature makes)
 *   head the driver's head (visor only): rms `deg` at `hz` plus a slow drift of `driftDeg` at `driftHz`
 * All grow with speed up to shake.fullSpeedMs and are zero at or below shake.minSpeed (the drift
 * too: a car standing still has nothing to shake). `opts`: { speed m/s, tSec race clock, seed
 * (seedOf car|camera), kerb (bool), rough (1/m) }. Pure and seeded: the same race time films the same.
 */
export const onboardWobble = (shake, { speed = 0, tSec = 0, seed = 0, kerb = false, rough = 0, step = 0 } = {}) => {
  const out = { pitch: 0, yaw: 0, roll: 0 };
  if (!angularShake(shake) || !(speed > shake.minSpeed) || !Number.isFinite(tSec)) return out;
  const level = isNum(shake.fullSpeedMs) && shake.fullSpeedMs > 0 ? Math.min(1, speed / shake.fullSpeedMs) : 1;
  const add = (w, salt, rmsScale = 1) => {
    if (!wobbleOn(w)) return;
    (w.axes || ["pitch"]).forEach((axis) => {
      const index = AXES.indexOf(axis);
      out[axis] += partialsAt(w.deg * rmsScale * level, w.hz, tSec, seed, salt * 7 + index, step);
    });
  };
  add(shake.hf, 1);
  if (wobbleOn(shake.bob)) {
    const roughShare = SHAKE_MODEL.roughRefPerM > 0 ? Math.min(1, Math.max(0, rough) / SHAKE_MODEL.roughRefPerM) : 0;
    const gain = (kerb ? shake.bob.kerbGain ?? 1 : 1) * (1 + (shake.bob.roughGain ?? 0) * roughShare);
    add(shake.bob, 2, gain);
  }
  const head = shake.head;
  if (wobbleOn(head)) {
    add(head, 3);
    if (isNum(head.driftDeg) && head.driftDeg > 0 && isNum(head.driftHz) && head.driftHz > 0) {
      out.yaw += head.driftDeg * driftAt(head.driftHz, tSec, seed, 11);
      out.pitch += head.driftDeg * SHAKE_MODEL.headDriftPitchShare * driftAt(head.driftHz, tSec, seed, 12);
    }
  }
  return out;
};

/**
 * The vertical curvature of the road under a car (1/m), from the circuit's height profile
 * (`heightAt(share)`, Race3D state.heightAt on a GLB circuit): what makes the onboard bounce on a
 * bumpy stretch (VIEW-04 «rebote ligado a la rugosidad de la spline»). 0 on a flat circuit.
 */
export const roadRoughness = (heightAt, share, lengthM) => {
  if (typeof heightAt !== "function" || !(lengthM > 0) || !Number.isFinite(share)) return 0;
  const d = SHAKE_MODEL.roughStepM / lengthM;
  const h0 = heightAt(share);
  const value = Math.abs(heightAt(share + d) - 2 * h0 + heightAt(share - d)) / (SHAKE_MODEL.roughStepM * SHAKE_MODEL.roughStepM);
  return Number.isFinite(value) ? value : 0;
};

const UP = new THREE.Vector3(0, 1, 0);

/**
 * An onboard as a child of the car (CAM-C2, VIEW-04): the shot `frame` placed on the car's yaw and
 * the road (pos, look), turned with the chassis about the car's origin by the body's own pitch and
 * roll - the very rotation three/Race3D.js gives the car's group (order YXZ: rotation.y = -yaw,
 * rotation.x = roll, rotation.z = pitch) - so the car does not move in its own camera's frame. Then
 * the camera's own wobble (onboardWobble, degrees about the chassis axes) turns the lens about the
 * camera. Returns { pos, look, up } (THREE.Vector3) for camera.position, camera.up and lookAt.
 */
export const carBodyFrame = (pos, look, origin, { yaw = 0, pitch = 0, roll = 0 } = {}, wobble = null) => {
  const turn = new THREE.Quaternion().setFromAxisAngle(UP, -yaw);
  const body = new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, -yaw, pitch, "YXZ")).multiply(turn.clone().invert());
  const at = pos.clone().sub(origin).applyQuaternion(body).add(origin);
  const dir = look.clone().sub(pos).applyQuaternion(body);
  const up = UP.clone().applyQuaternion(body);
  if (wobble && (wobble.pitch || wobble.yaw || wobble.roll)) {
    const forward = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw)).applyQuaternion(body);
    const side = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw)).applyQuaternion(body);
    // Side is the car's local +Z: a positive turn about it lifts the nose; about up, swings it left
    // (local +X towards -Z); about forward, rolls to the right.
    const q = new THREE.Quaternion()
      .setFromAxisAngle(up, (wobble.yaw * Math.PI) / 180)
      .multiply(new THREE.Quaternion().setFromAxisAngle(side, (wobble.pitch * Math.PI) / 180))
      .multiply(new THREE.Quaternion().setFromAxisAngle(forward, (wobble.roll * Math.PI) / 180));
    dir.applyQuaternion(q);
    up.applyQuaternion(q);
  }
  return { pos: at, look: at.clone().add(dir), up };
};

const wrap = (value) => ((value % 1) + 1) % 1;
const inSpan = (share, from, to) => {
  const s = wrap(share);
  const a = wrap(from);
  const b = wrap(to);
  return a <= b ? s >= a && s <= b : s >= a || s <= b;
};

const outsidePoint = (circuit, share, side, distance, height) => {
  const pose = poseAt(circuit, wrap(share));
  // `at`, `side` and `dist` let fitRig move the camera on a real circuit.
  return { x: pose.x - Math.sin(pose.heading) * side * distance, z: pose.y + Math.cos(pose.heading) * side * distance, y: height, at: wrap(share), side, dist: distance };
};

/**
 * Trackside cameras for a circuit, by priority (the rig OverCut had before CAM-2; every figure
 * from data/balance/broadcast.json rigTemplate, RNF-07). Each is { type, x, y, z, from, to,
 * priority, width } - `width` the metres of track it frames around the car.
 */
export const buildRig = (circuit) => {
  const L = circuit.length;
  const cams = [];
  const braking = rigType("braking");
  const cornerType = rigType("corner");
  const straight = rigType("straight");
  const grandstand = rigType("grandstand");
  const cable = rigType("cable");
  const base = (t) => ({ priority: t.priority, width: t.width });
  // Long lenses at the braking zones, looking back up the straight.
  circuit.brakingZones.forEach((zone) => {
    const corner = circuit.corners.find((item) => item.number === zone.corner) || circuit.corners[0];
    const outside = -(corner?.sign || 1);
    const p = outsidePoint(circuit, zone.at + braking.offsetM / L, outside, braking.dist, braking.height);
    cams.push({ type: "braking", ...p, from: zone.at - Math.min(braking.approach.maxShare, (zone.metres * braking.approach.ofStraight) / L), to: zone.at + braking.spanM.to / L, ...base(braking) });
  });
  // Scaffold towers on the outside of every corner.
  circuit.corners.forEach((corner) => {
    const outside = -(corner.sign || 1);
    const place = cornerType.byKind[corner.kind] || cornerType;
    const p = outsidePoint(circuit, corner.apex, outside, place.dist, place.height);
    cams.push({ type: "corner", ...p, from: corner.from + cornerType.spanM.from / L, to: corner.to + cornerType.spanM.to / L, ...base(cornerType) });
  });
  // Beside the long straights.
  for (let share = 0; share < 1; share += straight.everyM / L) {
    const covered = cams.some((cam) => inSpan(share, cam.from, cam.to));
    if (covered) continue;
    const side = Math.round(share * 97) % 2 ? 1 : -1;
    const p = outsidePoint(circuit, share + straight.offsetM / L, side, straight.dist, straight.height);
    cams.push({ type: "straight", ...p, from: share + straight.spanM.from / L, to: share + straight.spanM.to / L, ...base(straight) });
  }
  // The main straight: a high camera above the line and the cable camera.
  const line = outsidePoint(circuit, 0, circuit.clockwise ? -1 : 1, grandstand.dist, grandstand.height);
  cams.push({ type: "grandstand", ...line, from: grandstand.spanM.from / L, to: grandstand.spanM.to / L, ...base(grandstand) });
  cams.push({ type: "cable", x: 0, y: cable.height, z: 0, from: cable.spanM.from / L, to: cable.spanM.to / L, ...base(cable) });
  // A stable id per camera (the director and the camera bus name the camera on air by it).
  return cams.map((cam, index) => ({ ...cam, id: `${cam.type}-${index}` }));
};

/** Cameras that move with the car (the cable and the tracking camera): placed every frame, never fitted to the mesh. */
const isMoving = (cam) => cam.type === "cable" || Boolean(cam.moving);

// ------------------------------------------------------------------ shot length by camera (RF-3D-04)

/** The shot rule of a camera type (broadcast.json zonesPolicy.shotByType, over its `default`). */
export const shotRuleFor = (type) => ({ ...ZONES.shotByType.default, ...(ZONES.shotByType[type] || {}) });

/**
 * The largest share of the frame's width the car can fill from `distanceM` at the longest lens
 * the TV has (framing.fovDeg.min, made horizontal at the reference aspect): under the type's
 * minScreenShare the car is a dot and the shot has had its day.
 */
export const carScreenShare = (distanceM, aspect = REF_ASPECT) => {
  const hfov = hfovOf(FRAMING.fovDeg.min, aspect) * RAD;
  const d = Math.max(1, distanceM);
  return Math.min(1, broadcast.rigTemplate.carLengthM / (2 * d * Math.tan(hfov / 2)));
};

/**
 * How squarely the car runs away from the camera: the cosine between its heading (dx, dz) and the
 * line camera → car, on the ground. 1 straight away (a tail shot), 0 crossing, -1 coming at it.
 */
export const recedeOf = (cam, car, dx, dz) => {
  const ax = car.x - cam.x;
  const az = car.z - cam.z;
  const len = Math.hypot(ax, az) * Math.hypot(dx, dz);
  return len > 0 ? (ax * dx + az * dz) / len : 0;
};

/**
 * The verdict on the shot on air, pure (RF-3D-04; zonesPolicy.shotByType): `rule` from
 * shotRuleFor, `shotSec` on air, `inZone` whether the car is still in the camera's stretch,
 * `distanceM`, `share` (carScreenShare) and `recede` (recedeOf).
 *   "keep"     stay on this camera;
 *   "release"  in its zone, the shot is spent (the car runs away from a tele or a head-on, it is a
 *              dot, or the shot passed maxSec): cut if another camera covers the car;
 *   "end"      out of its zone and the hold is over: cut to the zone the car is in.
 * No shot is cut by these rules before its type's minSec; a lost car (occlusion) still is.
 */
export const shotVerdict = ({ rule, shotSec, inZone, distanceM, share, recede, moving = false }, pacing = ZONES.pacing) => {
  // TV pacing (2026-12-08, zonesPolicy.pacing; docs/manager/TV-DIRECTOR.md): every shot lasts at least
  // pacing.minShotSec of wall clock (the type's minSec when longer); a fixed tower then holds the car
  // until it has LEFT the shot (hasLeftShot) - past its zone too - and only a ceiling of maxShotSec
  // hands a shot with the car still in it to another camera. A moving camera has its type's maxSec.
  const floor = Math.max(rule.minSec, pacing.minShotSec);
  if (shotSec < floor) return "keep";
  if (moving) {
    if (!inZone) return "end";
    const cap = Math.max(floor, Number.isFinite(rule.maxSec) ? rule.maxSec : pacing.maxShotSec);
    return shotSec >= cap ? "release" : "keep";
  }
  if (hasLeftShot({ rule, distanceM, share, recede }, pacing) || shotSec >= pacing.maxShotSec) return inZone ? "release" : "end";
  return "keep";
};

/**
 * Has the car left a fixed tower's shot? (zonesPolicy.pacing, RF-3D-04.) It runs away from the camera
 * (the cosine of recedeOf at or over the type's recedeCos with recedeCut - teles and head-ons - or
 * pacing.leaveRecedeCos) and is past leaveM (teles) or wideLeaveM (wide shots), or smaller than the
 * type's minScreenShare while running away, or further than holdMaxM. A car coming at the camera has
 * not left it, however small: it is arriving.
 */
export const hasLeftShot = ({ rule, distanceM, share, recede }, pacing = ZONES.pacing) => {
  if (distanceM > ZONES.holdMaxM) return true;
  const away = recede >= (rule.recedeCut ? rule.recedeCos : pacing.leaveRecedeCos);
  if (!away) return false;
  return distanceM > (rule.recedeCut ? pacing.leaveM : pacing.wideLeaveM) || share < rule.minScreenShare;
};

/**
 * The car's road ahead for the director (RF-3D-04, CAM-C2 racing line): `samples` points on the
 * engine's racing line from `share` to `aheadM` metres on, at a car's height over `heightAt`
 * (flat without it); the first is the car itself when `car` ({ x, y, z }) is given.
 */
export const roadAhead = (circuit, share, aheadM, samples, heightAt = null, car = null) => {
  const L = circuit.length;
  const points = [];
  for (let k = 0; k < samples; k += 1) {
    const s = wrap(share + (aheadM * k) / Math.max(1, samples - 1) / L);
    const p = positionAt(circuit, s, 0);
    points.push({ x: p.x, y: (heightAt ? heightAt(s) : 0) + 0.8, z: p.y });
  }
  if (car && points.length) points[0] = { x: car.x, y: car.y, z: car.z };
  return points;
};

/**
 * The trackside tower that will hold the car longest from here (RF-3D-04; broadcast.json
 * zonesPolicy.fastForward): over `points` (roadAhead, the car first) the run of points each
 * within `reachM` of the tower and in its line of sight (`sight(from, to)`, every point clear
 * without it), as a share of the points; plus `typeBias[type]` and `approachBonus` when the car
 * comes towards the tower (recedeOf < 0). Fixed towers only (never the cable or the tracking
 * camera), none of `exclude` nor any `visible(cam)` says is blind there (fitRig mask); a tower that
 * does not see the car now scores nothing. `posOf(cam)`
 * is where the tower stands. Returns { cam, cover, score } or null.
 */
export const towerAhead = ({ rig, posOf, points, reachM, sight = null, heading, typeBias = {}, approachBonus = 0, exclude = null, visible = null, minCover = 0 }) => {
  // 2026-12-08 (fastForward.minCover): a tower that sees the car over at least minCover of the road ahead
  // wins over any that sees less, whatever its type bias (a wide shot that loses the car behind trees
  // half way through was a third of the frames at x4); with none, the best there is.
  let best = null;
  let covered = null;
  const [car] = points;
  rig.forEach((cam) => {
    if (isMoving(cam) || (exclude && exclude.has(cam)) || (visible && !visible(cam))) return;
    const at = posOf(cam);
    if (Math.hypot(at.x - car.x, at.z - car.z) > reachM) return;
    let run = 0;
    for (const p of points) {
      if (Math.hypot(at.x - p.x, at.z - p.z) > reachM || (sight && !sight(at, p))) break;
      run += 1;
    }
    if (!run) return;
    const cover = run / points.length;
    const coming = recedeOf(at, car, heading.x, heading.z) < 0;
    const score = cover + (typeBias[cam.type] || 0) + (coming ? approachBonus : 0);
    if (!best || score > best.score + 1e-9) best = { cam, cover, score };
    if (cover >= minCover && (!covered || score > covered.score + 1e-9)) covered = { cam, cover, score };
  });
  return covered || best;
};

/**
 * The rig by zones (F1M24-GAMEPLAY §2.5 camera-zones, CAM-2): the cameras of every zone of
 * `zones` (three/cameraZones.js zonesFor: the circuit's camera-zones.json or the built ones),
 * placed with the rigTemplate. Each covers exactly its zone and carries `zone` (its index) and
 * `weight`; `frame` then picks one per zone and lap with the race seed. A file made on a spline
 * of another length is scaled to this circuit.
 */
export const buildZoneRig = (circuit, zones = zonesFor(circuit)) => {
  const L = circuit.length;
  const k = L / (zones.lengthM || L);
  const rig = [];
  zones.zones.forEach((zone, zi) => {
    zone.cams.forEach((cam, ci) => {
      const t = rigType(cam.type);
      if (!t) return;
      const common = {
        type: cam.type,
        id: `${cam.type}-z${zi}-${ci}`,
        from: (zone.fromM * k) / L,
        to: (zone.toM * k) / L,
        priority: t.priority,
        width: t.width,
        weight: cam.weight ?? t.weight,
        zone: zi,
        zoneKind: zone.kind ?? null,
        variant: ci,
      };
      if (cam.type === "cable" || cam.type === "lateralTrack") {
        rig.push({ ...common, x: 0, y: t.height, z: 0, side: cam.side, dist: t.dist, lagM: t.lagM ?? 0, moving: true });
        return;
      }
      const place = cam.type === "corner" && t.byKind && cam.cornerKind ? t.byKind[cam.cornerKind] : t;
      rig.push({ ...common, ...outsidePoint(circuit, (cam.atM * k + (t.offsetM || 0)) / L, cam.side, place.dist, place.height) });
    });
  });
  return rig;
};

export { critDampStep };

/** The framing of a camera type (broadcast.json framing.byType, 'default' when it has none). */
export const framingFor = (type) => FRAMING.byType[type] || FRAMING.byType.default;

/**
 * The metres of track a TV camera frames: its rig width kept between the car filling maxShare
 * and minShare of the frame; with a rival close enough, wide enough for both (framing.battle).
 */
export const frameWidth = (cam, pairGapM = null) => {
  const fr = framingFor(cam.type);
  const car = TEMPLATE.carLengthM;
  let width = Math.min(Math.max(cam.width, car / fr.maxShare), car / fr.minShare);
  if (Number.isFinite(pairGapM) && pairGapM <= FRAMING.battle.maxGapM) width = Math.max(width, (pairGapM + car) / FRAMING.battle.pairShare);
  return width;
};

/**
 * The rig fitted to a real circuit (RF-3D-03, RF-3D-04). `buildRig` places the cameras on the flat
 * sim plane; on a GLB circuit the ground climbs and falls and grandstands, walls and trees stand
 * around the road. For each fixed camera, once when the circuit loads, candidates around its template
 * point (zonesPolicy.fit: along the road, the other side, nearer or farther, small rises - larger ones
 * only for the high types) are scored by how much of its stretch they see half a car of, less a
 * penalty for straying from the template; a low camera never stands on a roof (maxPlinthM). The best
 * is kept if it sees at least minSeen of its stretch, with `mask` (visibleOn) so the director never
 * puts it on air where it does not. Moving cameras pass through. `field` is a height field (see
 * assets/assetCircuit.js); `heightAt(share)` the road height along the lap. Returns the cameras with
 * absolute positions (`abs: true`).
 */
export const fitRig = (rig, circuit, field, heightAt, { relief = true } = {}) => {
  const fit = ZONES.fit;
  const L = circuit.length;
  const fitted = [];
  rig.forEach((cam) => {
    if (isMoving(cam)) {
      // 2026-12-08 (fit.rise.moving, minSeenMoving): a moving camera rides beside or over the road with the
      // car; it is tried over its whole stretch from where it will really be, at each extra height, and kept
      // at the lowest that sees the car on minSeenMoving of it - else it is left out of the rig.
      const span = wrap(cam.to - cam.from);
      for (const rise of fit.rise.moving) {
        const seen = movingSeen({ ...cam, y: cam.y + rise }, circuit, field, heightAt, cam.from, span, fit.scoreSamples);
        if (seen >= fit.minSeenMoving) {
          fitted.push({ ...cam, y: cam.y + rise, abs: true, seen });
          return;
        }
      }
      return;
    }
    const span = wrap(cam.to - cam.from);
    const high = fit.highTypes.includes(cam.type);
    const anchor = cam.at ?? wrap(cam.from + span / 2);
    const side = cam.side ?? 1;
    const dist = cam.dist ?? Math.max(4, Math.hypot(cam.x - poseAt(circuit, anchor).x, cam.z - poseAt(circuit, anchor).y));
    const candidates = [];
    fit.alongM.forEach((along) => {
      (fit.otherSide ? [side, -side] : [side]).forEach((sd) => {
        fit.distScale.forEach((scale) => {
          (high ? fit.rise.high : fit.rise.low).forEach((rise) => {
            const cost = (Math.abs(along) / 15) * fit.penalty.alongPer15M + (sd !== side ? fit.penalty.otherSide : 0) + Math.abs(Math.log(scale)) * fit.penalty.distLog + rise * fit.penalty.risePerM;
            candidates.push({ along, sd, scale, rise, cost });
          });
        });
      });
    });
    candidates.sort((a, b) => a.cost - b.cost);
    let best = null;
    candidates.forEach((c) => {
      if (best && best.score >= 1 - c.cost) return; // cannot beat it even seeing everything
      const share = wrap(anchor + c.along / L);
      const p = outsidePoint(circuit, share, c.sd, dist * c.scale, cam.y);
      const road = heightAt(share);
      const below = field.topNear(p.x, p.z, 1);
      if (!high && below !== null && below - road > fit.maxPlinthM) return;
      const ground = Math.max(below ?? road, road);
      const pos = { x: p.x, y: ground + cam.y + c.rise, z: p.z };
      // A lens below the top of a wall, a barrier or a fence right in front of it (fit.lensClear) films that.
      if (lensBlocked(pos, positionAt(circuit, share, 0), field)) return;
      const seen = seenShare(pos, circuit, field, heightAt, cam.from, span, fit.scoreSamples);
      const score = seen - c.cost;
      if (!best || score > best.score) best = { pos, seen, score, side: c.sd };
    });
    if (!best || best.seen < fit.minSeen) return;
    const mask = sightMaskOf(best.pos, circuit, field, heightAt, cam.from, span);
    fitted.push({ ...cam, x: best.pos.x, y: best.pos.y, z: best.pos.z, side: best.side, abs: true, seen: best.seen, mask });
  });
  // zonesPolicy.view: what each camera will see down the road, so the director never has to lose the car to know.
  fitted.forEach((cam) => {
    cam.view = viewOf(cam, circuit, field, heightAt);
    cam.viewFast = bridged(cam.view, L);
  });
  if (!relief) return fitted;
  const work = reliefTowers(fitted, circuit, field, heightAt);
  let step = work.next();
  while (!step.done) step = work.next();
  return [...fitted, ...step.value];
};

/** The same table for fast forward: gaps of up to view.fastBlipM, a blink of the clock, do not end a run. */
const bridged = (view, L) => {
  const n = view.length;
  const step = L / n;
  const most = Math.floor(ZONES.view.fastBlipM / step);
  const seen = Uint8Array.from(view, (m) => (m > 0 ? 1 : 0));
  const out = new Float32Array(n);
  let gap = most + 1;
  let ahead = 0;
  for (let k = 3 * n - 1; k >= 0; k -= 1) {
    const i = k % n;
    if (seen[i]) {
      ahead = gap > most ? step : Math.min(L, ahead + (gap + 1) * step);
      gap = 0;
    } else gap += 1;
    if (k < n) out[i] = seen[i] ? ahead : gap <= most && k > 0 && gap > 0 ? ahead : 0;
  }
  return out;
};

/** A run of the visibility table in metres, capped at `cap`: past a whole shot at race pace, more is no better. */
const worth = (run, cap) => Math.min(run, cap);

/**
 * Relief towers (zonesPolicy.relief, RF-3D-04): where the template cameras lose the car soon - a street between
 * buildings, a road through a wood - the director had only the chase camera left. Points beside the road, on
 * the ground, a terrace or a mast, are tried along the lap and kept one by one, each the one that adds most
 * metres of clear road to the best view there already is, until maxPerKm or minGainM. They stay out of the zone
 * draw (`relief`): the director turns to them when no camera of the zone holds the car. A generator: it
 * pauses after every point of the lap so the view can spread the work over frames (Race3D); returns the towers.
 */
export const reliefTowers = function* reliefTowers(rig, circuit, field, heightAt, cfg = ZONES.relief) {
  if (!cfg || !field?.topNear) return [];
  const L = circuit.length;
  const coarse = { ...ZONES.view, stepM: cfg.stepM };
  const n = Math.max(3, Math.ceil(L / cfg.stepM));
  const best = new Float32Array(n);
  rig.forEach((cam) => {
    if (isMoving(cam)) return;
    for (let k = 0; k < n; k += 1) best[k] = Math.max(best[k], worth(cam.view[Math.floor((k / n) * cam.view.length)], cfg.goodM));
  });
  const candidates = [];
  for (let m = 0; m < L; m += cfg.everyM) {
    const share = m / L;
    // Only where the road is short of a good view.
    if (best[Math.floor(share * n) % n] >= cfg.goodM) continue;
    yield;
    const road = heightAt(share);
    const aim = positionAt(circuit, share, 0);
    [-1, 1].forEach((side) => cfg.distM.forEach((dist) => {
      const p = outsidePoint(circuit, share, side, dist, 0);
      const ground = field.topNear(p.x, p.z, 1);
      if (ground === null || ground - road > cfg.maxMountM) return;
      let last = -Infinity;
      cfg.heightM.forEach((h) => {
        const y = Math.max(road + h, ground + cfg.clearanceM);
        if (y - last < 1) return;
        last = y;
        const cam = { x: p.x, y, z: p.z, from: share, to: share };
        if (lensBlocked(cam, aim, field)) return;
        cam.view = viewOf(cam, circuit, field, heightAt, coarse);
        candidates.push(cam);
      });
    }));
  }
  const type = cfg.type;
  const kept = [];
  const limit = Math.ceil((L / 1000) * cfg.maxPerKm);
  const gainOf = (cam) => {
    let gain = 0;
    for (let k = 0; k < n; k += 1) gain += Math.max(0, worth(cam.view[k], cfg.goodM) - best[k]);
    return gain / n;
  };
  candidates.forEach((cam) => { cam.gain = gainOf(cam); });
  while (kept.length < limit) {
    // Lazy greedy: a gain only falls as towers are added, so the first that keeps its place is the best.
    candidates.sort((a, b) => b.gain - a.gain);
    let pick = null;
    while (candidates.length) {
      const cam = candidates[0];
      const gain = gainOf(cam);
      if (gain < cfg.minGainM) {
        candidates.shift();
        continue;
      }
      if (candidates.length < 2 || gain >= candidates[1].gain) {
        pick = candidates.shift();
        break;
      }
      cam.gain = gain;
      candidates.sort((a, b) => b.gain - a.gain);
    }
    yield;
    if (!pick) break;
    for (let k = 0; k < n; k += 1) best[k] = Math.max(best[k], worth(pick.view[k], cfg.goodM));
    const cam = { type, id: `relief-${kept.length}`, x: pick.x, y: pick.y, z: pick.z, from: pick.from, to: pick.to, priority: 0, weight: 0, width: rigType(type).width, relief: true, abs: true };
    cam.view = viewOf(cam, circuit, field, heightAt);
    cam.viewFast = bridged(cam.view, L);
    kept.push(cam);
  }
  return kept;
};

/**
 * The road a fitted camera sees (zonesPolicy.view, RF-3D-04): for every stepM of the lap, the metres from
 * there on that it goes on seeing the whole car - both view.heightsM, within reachM - before a wall, a tree,
 * a bridge or a rise hides it; 0 where it is hidden. One table read per frame, whatever the speed of the race.
 */
export const viewOf = (cam, circuit, field, heightAt, cfg = ZONES.view) => {
  const L = circuit.length;
  const n = Math.max(3, Math.ceil(L / cfg.stepM));
  const step = L / n;
  const run = new Float32Array(n);
  const moving = isMoving(cam);
  const span = wrap(cam.to - cam.from);
  const fixed = moving ? null : { x: cam.x, y: cam.y, z: cam.z };
  for (let k = 0; k < n; k += 1) {
    const s = k / n;
    // A moving camera rides with its car, over its own zone only.
    if (moving && wrap(s - cam.from) > span) continue;
    const p = positionAt(circuit, s, 0);
    if (fixed && Math.hypot(p.x - fixed.x, p.y - fixed.z) > cfg.reachM) continue;
    const at = fixed || movingCamAt(cam, circuit, s, heightAt);
    const y = heightAt(s);
    if (cfg.heightsM.every((h) => field.sight(at, { x: p.x, y: y + h, z: p.y }, cfg.sight))) run[k] = 1;
  }
  // Twice round, backwards: a run may cross the line.
  let ahead = 0;
  for (let k = 2 * n - 1; k >= 0; k -= 1) {
    const i = k % n;
    ahead = run[i] > 0 ? Math.min(L, ahead + step) : 0;
    if (k < n) run[i] = ahead;
  }
  return run;
};

/** Metres of road from lap share `share` on that a camera sees without a break (viewOf); Infinity without a table. */
export const clearRunM = (cam, share, fast = false) => {
  const view = (fast && cam?.viewFast) || cam?.view;
  if (!view || !view.length) return Infinity;
  const n = view.length;
  const at = wrap(share) * n;
  const k = Math.floor(at) % n;
  const here = view[k];
  const next = view[(k + 1) % n];
  // Between a hidden sample and a clear one the car counts as hidden.
  return here > 0 && next > 0 ? here : 0;
};

/**
 * Does something of the mesh stand in front of a camera's lens (fit.lensClear)? Along the first checkM
 * metres of the line from the camera at `pos` towards the road point `road` ({ x, y }), any surface higher
 * than the lens less marginM: a camera on the grass behind a concrete wall and a catch fence taller than
 * it (field.sight skips its own first metres, so it never saw them).
 */
export const lensBlocked = (pos, road, field, cfg = ZONES.fit.lensClear) => {
  const dx = road.x - pos.x;
  const dz = road.y - pos.z;
  const len = Math.hypot(dx, dz);
  if (!(len > 0) || !field?.topNear) return false;
  const step = Math.max(0.5, (field.size || 2) * 0.5);
  for (let m = step; m <= Math.min(cfg.checkM, len - 1); m += step) {
    const top = field.topNear(pos.x + (dx * m) / len, pos.z + (dz * m) / len, 0);
    if (top !== null && top > pos.y - cfg.marginM) return true;
  }
  return false;
};

/** Where a moving camera (cable, lateralTrack) stands while the car is at lap share `s` (as frame's camPos). */
export const movingCamAt = (cam, circuit, s, heightAt = null) => {
  const L = circuit.length;
  if (cam.type === "cable") {
    const lag = rigType("cable").lagM;
    const along = positionAt(circuit, wrap(s - lag / L), 0);
    return { x: along.x, y: (heightAt ? heightAt(wrap(s - lag / L)) : 0) + cam.y, z: along.y };
  }
  const at = wrap(s - (cam.lagM || 0) / L);
  const along = poseAt(circuit, at);
  return { x: along.x - Math.sin(along.heading) * cam.side * cam.dist, y: (heightAt ? heightAt(at) : 0) + cam.y, z: along.y + Math.cos(along.heading) * cam.side * cam.dist };
};

/** The share of its stretch a moving camera sees half a car of, from where it is at each point. */
const movingSeen = (cam, circuit, field, heightAt, from, span, samples) => {
  const { carHeightM } = ZONES.sightMask;
  let seen = 0;
  for (let k = 0; k < samples; k += 1) {
    const s = wrap(from + (span * k) / (samples - 1));
    const q = positionAt(circuit, s, 0);
    const pos = movingCamAt(cam, circuit, s, heightAt);
    if (field.sight(pos, { x: q.x, y: heightAt(s) + carHeightM, z: q.y }, ZONES.view.sight)) seen += 1;
  }
  return seen / samples;
};

/** The share of a stretch `pos` sees half a car of, over `samples` points from its start to its end. */
const seenShare = (pos, circuit, field, heightAt, from, span, samples) => {
  const { carHeightM } = ZONES.sightMask;
  let seen = 0;
  for (let k = 0; k < samples; k += 1) {
    const s = wrap(from + (span * k) / (samples - 1));
    const q = positionAt(circuit, s, 0);
    if (field.sight(pos, { x: q.x, y: heightAt(s) + carHeightM, z: q.y }, ZONES.view.sight)) seen += 1;
  }
  return seen / samples;
};

/** Where `pos` sees half a car along a stretch (zonesPolicy.sightMask): 1 visible, 0 hidden, per sample. */
const sightMaskOf = (pos, circuit, field, heightAt, from, span) => {
  const { samples, carHeightM } = ZONES.sightMask;
  const mask = new Uint8Array(samples);
  for (let k = 0; k < samples; k += 1) {
    const s = wrap(from + (span * k) / (samples - 1));
    const p = positionAt(circuit, s, 0);
    mask[k] = field.sight(pos, { x: p.x, y: heightAt(s) + carHeightM, z: p.y }, ZONES.view.sight) ? 1 : 0;
  }
  return mask;
};

/**
 * Metres of road from lap share `share` on that a fitted tower does not see (its mask, from the nearest
 * sample forward to the next one it sees or the end of its stretch): 0 where it sees the car or has no
 * mask (zonesPolicy.hideToleranceM: a short blind run is held, a long one cut).
 */
export const hiddenAheadM = (cam, share, L) => {
  const mask = cam?.mask;
  if (!mask || !mask.length) return 0;
  const span = wrap(cam.to - cam.from);
  const into = wrap(share - cam.from);
  if (!(span > 0) || into > span) return 0;
  const n = mask.length;
  let k = Math.round((into / span) * (n - 1));
  let run = 0;
  while (k < n && mask[k] === 0) {
    run += 1;
    k += 1;
  }
  return run === 0 ? 0 : (run * span * L) / (n - 1);
};

/**
 * Does a fitted tower see the car at lap share `share` (fitRig's mask, the nearest sample)? true
 * for a camera without a mask (procedural circuit, moving camera) or a share outside its stretch
 * (a shot held past its zone is left to the live line-of-sight check).
 */
export const visibleOn = (cam, share) => {
  const mask = cam?.mask;
  if (!mask || !mask.length) return true;
  const span = wrap(cam.to - cam.from);
  const into = wrap(share - cam.from);
  if (!(span > 0) || into > span) return true;
  return mask[Math.round((into / span) * (mask.length - 1))] === 1;
};

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** Frames between two line-of-sight checks of the TV camera on a real circuit (RNF-02). */
export const SIGHT_EVERY = 6;

/**
 * Where the helicopter flies (CAM-C1, VIEW-12; cameras.json follow.heli): looking down at the car
 * at `elevationDeg` from the distance at which the car fills `shareTarget` of the frame's width
 * with an `hfovDeg` lens. The height follows (distance · sin elevation), kept within heightM; when
 * it is clamped the distance comes from the height and the lens closes or opens to keep the share.
 * Returns { distance, height, ground (horizontal distance), hfov, vfov } for the canvas aspect.
 */
export const heliGeometry = (aspect = REF_ASPECT) => {
  const heli = FOLLOW.heli;
  const car = TEMPLATE.carLengthM;
  const e = heli.elevationDeg * RAD;
  let distance = car / (2 * heli.shareTarget * Math.tan((heli.hfovDeg * RAD) / 2));
  let height = distance * Math.sin(e);
  let hfov = heli.hfovDeg;
  if (height < heli.heightM.min || height > heli.heightM.max) {
    height = Math.min(heli.heightM.max, Math.max(heli.heightM.min, height));
    distance = height / Math.sin(e);
    hfov = (2 * Math.atan(car / (2 * heli.shareTarget * distance))) / RAD;
  }
  return { distance, height, ground: distance * Math.cos(e), hfov, vfov: vfovOf(hfov, aspect) };
};

const wrapPi = (a) => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));

/**
 * Helicam: high and wide, the car small in the frame, at least clearanceM above what is under it.
 * Its bearing round the car (azimuthDeg from behind) follows the car's heading on a critically
 * damped spring in race time (bearingDamp; state.simDt from Race3D, else dt), so in a hairpin it
 * swings round slowly instead of flying over the car; the shot comes back already smoothed
 * (`held`: Race3D takes it as it is). `key` tells the helicopter of the heli mode from the one the
 * TV falls back on: a new key, or a frame missed, starts it afresh (and cuts).
 */
const heliShot = (car, dir, y0, field, abs, focus, state, dt, key) => {
  const heli = FOLLOW.heli;
  const geo = heliGeometry(state.aspect || REF_ASPECT);
  const target = (focus.heading || 0) + Math.PI - heli.azimuthDeg * RAD;
  const last = state.heli;
  const fresh = !last || last.key !== key || last.tick !== state.frameNo - 1;
  let bearing = target;
  let rate = 0;
  if (!fresh) {
    const step = Math.max(0, state.simDt ?? dt ?? 0);
    const next = critDampStep(last.bearing, last.rate, last.bearing + wrapPi(target - last.bearing), heli.bearingDamp, step);
    bearing = next.x;
    rate = next.v;
  }
  state.heli = { key, tick: state.frameNo, bearing, rate };
  const pos = car.clone().add(v3(Math.cos(bearing), 0, Math.sin(bearing)).multiplyScalar(geo.ground)).setY(y0 + geo.height);
  const below = field ? field.topNear(pos.x, pos.z, 2) : null;
  const floor = below === null ? pos.y : Math.max(pos.y, below + heli.clearanceM);
  const h = Math.max(0, state.simDt ?? dt ?? 0);
  const blend = fresh ? 1 : -Math.expm1(-FOLLOW.chase.lag * h);
  const lead = Math.min(heli.lookAhead.maxM, Math.max(0, focus.speed || 0) * heli.lookAhead.perSpeed);
  const next = state.heli;
  // Retain clearance over an obstruction, easing back down after it.
  next.height = pos.y = fresh ? floor : Math.max(floor, last.height + (floor - last.height) * blend);
  next.leadX = fresh ? dir.x * lead : last.leadX + (dir.x * lead - last.leadX) * blend;
  next.leadZ = fresh ? dir.z * lead : last.leadZ + (dir.z * lead - last.leadZ) * blend;
  return { pos, look: v3(car.x + next.leadX, y0, car.z + next.leadZ), fov: geo.vfov, held: true, snap: fresh, abs };
};

/** The garage shot: a fixed camera in front of the car in its box. */
export const garageShot = (focus) => {
  const g = FOLLOW.garage;
  const dir = v3(Math.cos(focus.heading), 0, Math.sin(focus.heading));
  const car = v3(focus.x, 0, focus.z);
  return { pos: car.clone().add(dir.clone().multiplyScalar(g.ahead)).setY(g.up), look: car.clone().setY(g.lookUp), fov: g.fovDeg, snap: true };
};

/**
 * Where the camera goes this frame. `focus` is { x, y, z, heading, speed,
 * share, spec } for the car followed; `state` keeps what the camera needs
 * between frames (current tower, last cut). Returns { pos, look, fov, snap }.
 *
 * `world` is { heightAt, field } on a real GLB circuit (null on a procedural
 * one, which stays flat and is framed exactly as it always was). With it every
 * shot comes back in absolute heights (`abs: true`): onboard, chase and drone
 * cameras ride the road profile along the lap around the car, the helicopter
 * stays above the tallest thing under it, and the TV director checks every
 * SIGHT_EVERY frames that the tower still sees the car - after two failed
 * checks it cuts to another tower that does (one of the zone that also sees
 * sightAheadM down the road, else the tower near by that holds the car longest,
 * towerAhead), and only with none to the helicopter.
 *
 * TV pacing (2026-12-08, zonesPolicy.pacing, docs/manager/TV-DIRECTOR.md): no shot under pacing.minShotSec
 * of wall clock; a fixed tower holds the car from its arrival until it has left the shot (hasLeftShot), past
 * its zone too, and the next camera is one the car comes at. Before that rework:
 * Shot length (RF-3D-04; broadcast.json zonesPolicy.shotByType): `dt` is wall-clock. Each camera
 * type keeps its shot at least its minSec - past its zone too, while the car is within holdMaxM, big
 * enough in the frame and not running away from a tele or a head-on - and hands it over early once
 * spent (shotVerdict); the helicopter the TV falls back on holds minFallbackSec (`state.shotSec`).
 * With `state.simDt` (race seconds this frame) at fastForward.enterX× or more (until it falls under
 * exitX×) the director stops cutting by zone: it takes the fixed tower that will see the car longest
 * down the road (towerAhead), holds it at least fastForward.minSec and hands over when the car is out
 * of reach, hidden or running away from it; the helicopter flies only from heliX× or when no tower
 * sees the car.
 *
 * TV extras (CAM-2): `state.seed` the race seed for the zone draw, `focus.lap` (else the whole
 * part of `focus.share`), `focus.rival` { x, z } to frame a pair. `state.lockCam` (CAM-3, a
 * replay angle) holds that rig camera whatever the car does. The TV shot also returns
 * `cameraId`, `camType`, `critDamp` (the look's spring, 1/s) and `pair`.
 *
 * Lenses (CAM-C1): `state.aspect` the canvas aspect, `state.year` the season (an onboard's lens by
 * era), `state.simDt` the race-time step the helicopter's bearing moves by. The helicopter's shot
 * comes back `held` (already smoothed: take it as it is).
 */
export const frame = (mode, focus, circuit, rig, state, dt, world = null) => {
  // Frames filmed with this state (the helicopter tells a continuous shot from a new one by it).
  state.frameNo = (state.frameNo || 0) + 1;
  const aspect = state.aspect > 0 ? state.aspect : REF_ASPECT;
  const dir = v3(Math.cos(focus.heading), 0, Math.sin(focus.heading));
  const side = v3(-Math.sin(focus.heading), 0, Math.cos(focus.heading));
  const car = v3(focus.x, 0, focus.z);
  const spec = focus.spec || {};
  const head = spec.head || [0.1, 0.72];
  const real = Boolean(world?.heightAt);
  const y0 = real ? focus.y || 0 : 0;
  const L = circuit.length;
  // Height of the road `m` metres ahead of (behind, if negative) the car, relative to the car itself.
  const road = real ? (m) => y0 + world.heightAt(wrap(focus.share + m / L)) - world.heightAt(wrap(focus.share)) : () => 0;
  const field = real ? world.field : null;
  const abs = real;
  // Under a roof, a canopy or a bridge (something over the car itself, more than 2.5 m up)?
  const overhead = field ? field.topNear(focus.x, focus.z, 0) : null;
  // ...for coverMinSec of wall clock in a row: a sponsor bridge passed in 0.2 s does not count.
  const underRoof = overhead !== null && overhead > y0 + 2.5;
  state.coverSec = underRoof ? (state.coverSec || 0) + Math.max(0, Number.isFinite(dt) ? dt : 0) : 0;
  const covered = underRoof && state.coverSec >= ZONES.coverMinSec;
  const chase = FOLLOW.chase;
  const chaseShot = () => ({ boom: true, pos: car.clone().add(dir.clone().multiplyScalar(-chase.back)).setY(road(-chase.back) + chase.up), look: car.clone().add(dir.clone().multiplyScalar(chase.lookAhead)).setY(road(chase.lookAhead) + chase.lookUp), fov: chase.fovDeg, lag: chase.lag, abs });

  // Onboards: a mount and an aim point in car axes (cameras.json), on the road profile.
  const onboard = ONBOARD_BY_ID.get(mode);
  if (onboard) {
    const point = (p) => {
      const ahead = p.anchor === "head" ? head[0] + p.ahead : p.anchor === "front" ? (spec.front || 1.6) + p.ahead : p.ahead;
      const up = p.anchor === "head" ? head[1] + p.up : p.up;
      const at = car.clone().add(dir.clone().multiplyScalar(ahead));
      if (p.side) at.add(side.clone().multiplyScalar(p.side));
      return at.setY(road(ahead) + up);
    };
    // RF-3D-04, RF-3D-05: a driver-eye camera (eyeMount) of a GLB car with a measured wheel rides on the
    // driver's eye behind that wheel (spec.driverEye, three/assets/steering.js driverEyeOf), not on the
    // procedural era head the model's cockpit may not match; every other camera keeps the head.
    const eye = onboard.eyeMount && Array.isArray(spec.driverEye) ? spec.driverEye : null;
    const pos = eye
      ? point({ anchor: "ground", ahead: eye[0] + onboard.eyeMount.ahead, side: (eye[2] || 0) + (onboard.mount.side || 0), up: eye[1] + onboard.eyeMount.up })
      : point(onboard.mount);
    // CAM-C1 (VIEW-03): a horizontal lens for the season, made vertical for this canvas.
    const fov = vfovOf(onboardHfov(onboard, state.year ?? null), aspect);
    let look;
    if (Number.isFinite(onboard.aim.horizonShare)) {
      // Tilted down until the horizon sits horizonShare of the frame from its top, on the slope of the road ahead.
      const reach = AIM_REACH_M;
      const tilt = Math.atan((0.5 - onboard.aim.horizonShare) * 2 * Math.tan((fov * RAD) / 2));
      look = pos.clone().add(dir.clone().multiplyScalar(reach));
      look.y = pos.y + (road(reach) - road(0)) - Math.tan(tilt) * reach;
    } else look = point(onboard.aim);
    if (onboard.mount.pitchDeg) look.y -= Math.tan((onboard.mount.pitchDeg * Math.PI) / 180) * pos.distanceTo(look);
    return { pos, look, fov, near: onboard.near, snap: true, abs };
  }
  if (mode === "drone") {
    // A drone flying low behind and to one side, swinging round in the corners.
    const d = FOLLOW.drone;
    // swing is the original fraction per 60 Hz frame. Follow sustained
    // cornering without flipping side at every tiny steering correction.
    const delta = Math.max(0, state.simDt ?? dt ?? 0);
    const swing = 1 - (1 - d.swing) ** (60 * delta);
    const target = -Math.tanh((focus.turn || 0) * d.lag);
    state.droneSide = (state.droneSide ?? 1) * (1 - swing) + target * swing;
    const offset = side.clone().multiplyScalar(d.side * state.droneSide);
    const pos = car.clone().add(dir.clone().multiplyScalar(-d.back)).add(offset).setY(road(-d.back) + d.up);
    if (underRoof) {
      // Under cover it flies below the roof.
      pos.y = Math.max(y0 + d.minAboveCar, Math.min(pos.y, overhead - d.underRoofClearance));
    } else if (field) {
      // Over a barrier or a fence beside the road it flies a little higher (not onto a bridge or a roof).
      const below = field.topNear(pos.x, pos.z, 1);
      if (below !== null && below > pos.y - d.fenceClearance && below < road(-d.back) + d.fenceMaxAbove) pos.y = below + d.fenceClearance;
    }
    return { boom: true, ceiling: underRoof ? pos.y : undefined, pos, look: car.clone().add(dir.clone().multiplyScalar(d.lookAhead)).setY(road(d.lookAhead) + d.lookUp), fov: d.fovDeg, lag: d.lag, abs };
  }
  // The helicopter cannot see a car under cover: the chase camera follows it in.
  if (mode === "heli") {
    // Start below a roof when selected there. An isolated gantry on a
    // continuous aerial shot must not cause two cuts in a few frames.
    const low = covered || (underRoof && state.heliCovered !== false);
    const shot = low ? chaseShot() : heliShot(car, dir, y0, field, abs, focus, state, dt, "heli");
    if (state.heliCovered !== undefined && state.heliCovered !== low) shot.snap = true;
    state.heliCovered = low;
    return shot;
  }
  if (mode === "chase") return chaseShot();

  // TV: the director takes the camera covering this stretch, keeps it until the
  // car leaves it, and zooms to keep the car framed.
  // On a zone rig (buildZoneRig) the camera of each zone is drawn per lap with the race seed
  // (state.seed, set by Race3D; RNF-05); on the priority rig the highest priority covers it.
  const share = wrap(focus.share);
  const lap = Number.isFinite(focus.lap) ? focus.lap : Math.max(0, Math.floor(focus.share || 0));
  // RF-3D-04. The overhead cable stays available for an explicit replay
  // angle. Exclude it before the live draw, including the next-zone preview.
  if (!state.lockCam && state.tvCam?.type === "cable") state.tvCam = null;
  const chooseAt = (covering, at, onLap) => {
    const eligible = covering.filter(liveTvCamera);
    const zoned = zoneChoice(eligible, at, onLap, state.seed ?? 0);
    return zoned || eligible.sort((a, b) => b.priority - a.priority);
  };
  const choose = (covering) => chooseAt(covering, share, lap);
  const target = v3(focus.x, y0 + 0.8, focus.z);
  const camPos = (cam) => {
    if (cam.type === "cable") {
      // Runs above the main straight alongside the car.
      // Above the racing line (CAM-C2: the cars' own line, engine/trackData.js positionAt).
      const lag = rigType("cable").lagM;
      const along = positionAt(circuit, wrap(share - lag / L), 0);
      return v3(along.x, real ? road(-lag) + cam.y : cam.y, along.y);
    }
    if (cam.moving) {
      // The tracking camera runs beside the road, a little behind the car.
      const along = poseAt(circuit, wrap(share - cam.lagM / L));
      return v3(along.x - Math.sin(along.heading) * cam.side * cam.dist, real ? road(-cam.lagM) + cam.y : cam.y, along.y + Math.cos(along.heading) * cam.side * cam.dist);
    }
    return v3(cam.x, cam.abs || !real ? cam.y : cam.y + y0, cam.z);
  };
  // No tower sees a car under a roof; otherwise one ray march over the height grid.
  // A fitted tower's mask (fitRig) first: a table read that knows the stretches it cannot see.
  // 2026-12-08: a moving camera is checked too (it rode behind walls and fences unseen); its mask is its fit.
  const clear = (cam) => !field || (!covered && clearRunM(cam, share) > 0 && (isMoving(cam) || cam.view ? true : visibleOn(cam, share)) && field.sight(camPos(cam), target, ZONES.view.sight));
  // zonesPolicy.view: how long the shot will last before something hides the car, at the speed of the clock.
  const wallMps = Math.max(1, (focus.speed || 0) * Math.max(1, Number.isFinite(state.ffRate) ? state.ffRate : 1));
  const clearSec = (cam) => clearRunM(cam, share, Boolean(state.fastForward)) / wallMps;
  const aboutToHide = (cam) => clearSec(cam) < ZONES.view.leadSec;
  // The camera of a list to cut to: the first that holds the car a whole shot, else the one that holds it longest.
  const longest = (cams) => {
    let best = null;
    for (const cam of cams) {
      const sec = clearSec(cam);
      if (sec < ZONES.view.minSec || (best && sec <= best.sec) || !clear(cam)) continue;
      if (sec >= ZONES.view.goodSec) return cam;
      best = { cam, sec };
    }
    return best?.cam ?? null;
  };
  // Shot length by camera (zonesPolicy.shotByType, wall-clock: RF-3D-04): each type has its own
  // minimum, maximum and end - a tele or a head-on is spent once the car runs away from it, a wide
  // shot holds a small car longer, a tracking camera has a ceiling. shotVerdict decides; at ×4-×16
  // the zones go by in fractions of a second and every one used to be a cut.
  state.shotSec = (Number.isFinite(state.shotSec) ? state.shotSec : 0) + Math.max(0, Number.isFinite(dt) ? dt : 0);
  const verdictOf = (cam, inZone) => {
    const at = camPos(cam);
    const distanceM = Math.hypot(at.x - focus.x, at.z - focus.z);
    return shotVerdict({ rule: shotRuleFor(cam.type), shotSec: state.shotSec, inZone, distanceM, share: carScreenShare(distanceM, aspect), recede: recedeOf(at, focus, dir.x, dir.z), moving: isMoving(cam) });
  };
  // TV pacing (zonesPolicy.pacing.hiddenHoldSec): one line-of-sight check of the tower on air (made every
  // SIGHT_EVERY frames). The car counts as lost after two misses in a row - but before the shot has had
  // its minShotSec only once it has stayed hidden hiddenHoldSec of wall clock: a car behind a tree for a
  // moment at x4 was a cut every second.
  const sightLost = (cam, floor) => {
    if (clear(cam)) {
      state.hidden = 0;
      state.hiddenFrom = null;
      return false;
    }
    if (state.hiddenCam !== cam) {
      state.hiddenCam = cam;
      state.hidden = 0;
      state.hiddenFrom = null;
    }
    state.hidden = (state.hidden || 0) + 1;
    if (state.hiddenFrom === null || state.hiddenFrom === undefined || state.hiddenFrom > state.shotSec) state.hiddenFrom = state.shotSec;
    return state.hidden >= 2 && (state.shotSec >= floor || state.shotSec - state.hiddenFrom >= ZONES.pacing.hiddenHoldSec);
  };
  // TV pacing (zonesPolicy.pacing): a tower the car has already left behind is no shot to cut to.
  const leftOf = (cam) => {
    if (isMoving(cam)) return false;
    const at = camPos(cam);
    const distanceM = Math.hypot(at.x - focus.x, at.z - focus.z);
    return hasLeftShot({ rule: shotRuleFor(cam.type), distanceM, share: carScreenShare(distanceM, aspect), recede: recedeOf(at, focus, dir.x, dir.z) });
  };
  // The cameras to cut to, in order: those of the car's zone it has not left behind (the zone's draw
  // order), else those of the next zone, which the car is about to enter (it arrives into their shot).
  const comingCams = (skip = null, exclude = null) => {
    const usable = (cam) => cam !== exclude && !(skip && skip.has(cam));
    const here = choose(rig.filter((cam) => inSpan(share, cam.from, cam.to))).filter(usable);
    if (!here.length) return [];
    const nextShare = wrap(here[0].to + 0.5 / L);
    const nextLap = lap + (nextShare < share ? 1 : 0);
    const next = chooseAt(rig.filter((cam) => inSpan(nextShare, cam.from, cam.to)), nextShare, nextLap).filter((cam) => usable(cam) && !here.includes(cam));
    // The car comes at the camera (or a moving one runs with it): it will arrive into the shot.
    const arriving = (cam) => isMoving(cam) || recedeOf(camPos(cam), focus, dir.x, dir.z) < ZONES.pacing.arriveRecedeCos;
    // 2026-12-08 (pacing.arriveLeadSec): best of all a camera the car reaches no sooner than arriveLeadSec of
    // wall clock from now - a pan the car passes in a second spent the rest of its minimum on the car's back.
    const wallSpeed = Math.max(1, (focus.speed || 0) * Math.max(1, Number.isFinite(state.ffRate) ? state.ffRate : 1));
    const lead = (cam) => {
      if (isMoving(cam)) return true;
      const at = camPos(cam);
      const d = Math.hypot(at.x - focus.x, at.z - focus.z);
      return (-recedeOf(at, focus, dir.x, dir.z) * d) / wallSpeed >= ZONES.pacing.arriveLeadSec;
    };
    const notLeft = (cam) => !leftOf(cam);
    const early = [...here, ...next].filter((cam) => arriving(cam) && lead(cam));
    const rest = [...here.filter(arriving), ...next.filter(arriving), ...here.filter((cam) => notLeft(cam) && !arriving(cam)), ...next.filter((cam) => notLeft(cam) && !arriving(cam))];
    return [...early, ...rest.filter((cam) => !early.includes(cam))];
  };
  // Fast-forward (zonesPolicy.fastForward, RF-3D-04, RF-CMD-04): from enterX race seconds per wall
  // second the zones go by in fractions of a second, so the director stops cutting by zone and takes
  // the tower that will see the car longest down the road (towerAhead); only from heliX, or when no
  // tower sees the car, does the helicopter fly (hysteresis on an eased rate: no swapping at the
  // thresholds).
  const ff = ZONES.fastForward;
  const rate = dt > 0 && Number.isFinite(state.simDt) ? state.simDt / dt : 1;
  state.ffRate = Number.isFinite(state.ffRate) ? state.ffRate + (rate - state.ffRate) * Math.min(1, Math.max(0, dt) / ff.easeSec) : rate;
  const wasFast = Boolean(state.fastForward);
  state.fastForward = !state.lockCam && state.ffRate >= (wasFast ? ff.exitX : ff.enterX);
  const wasHeli = Boolean(state.ffHeli);
  state.ffHeli = state.fastForward && state.ffRate >= (wasHeli ? ff.heliExitX : ff.heliX);
  const fallbackShot = (key) => {
    // No tower sees the car: the helicopter takes the shot until one does (the chase camera under cover).
    // zonesPolicy.autoHeli false: the low chase shot, not the helicopter (only at fast forward's heliX).
    const heli = !covered && (ZONES.autoHeli || key === "tvFast");
    const shot = heli ? heliShot(car, dir, y0, field, abs, focus, state, dt, key) : chaseShot();
    shot.snap = !state.fallback || state.fallbackCovered !== covered || state.fallbackKey !== key;
    if (shot.snap) state.shotSec = 0;
    state.fallbackCovered = covered;
    state.fallbackKey = key;
    state.fallback = true;
    state.tvCam = null;
    return shot;
  };
  if (state.ffHeli) return fallbackShot("tvFast");
  const sightOf = field ? (a, b) => field.sight(a, b, ZONES.view.sight) : null;
  // The road the car will cover in `aheadM`, from the car itself (for towerAhead).
  const aheadOf = (aheadM) => roadAhead(circuit, share, aheadM, ff.samples, real ? world.heightAt : null, target);
  let current = null;
  if (state.fastForward) {
    state.tick = (state.tick || 0) + 1;
    let kept = state.tvCam && !isMoving(state.tvCam) ? state.tvCam : null;
    let spent = false;
    let dropped = null;
    if (kept) {
      const at = camPos(kept);
      const d = Math.hypot(at.x - focus.x, at.z - focus.z);
      // Out of reach counts only once the shot has had its pacing.minShotSec (up to holdReachX x reachM):
      // at x4 the car crosses a tower's reach in 2-3 s of wall clock, and the next tower was a cut too soon.
      const floor = Math.max(ff.minSec, ZONES.pacing.minShotSec);
      if (field && state.tick % SIGHT_EVERY === 0) state.sightGone = sightLost(kept, floor);
      // A blind run of the tower's mask counts as lost only past hideToleranceM scaled by the rate (the
      // same blink in wall-clock time as at 1x).
      const blind = kept.view ? aboutToHide(kept) : hiddenAheadM(kept, share, L) > ZONES.hideToleranceM * Math.max(1, state.ffRate);
      const far = d > ff.reachM * (state.shotSec < floor ? ZONES.pacing.holdReachX : 1);
      const lost = covered || Boolean(state.sightGone) || far || blind;
      spent = state.shotSec >= floor && recedeOf(at, focus, dir.x, dir.z) >= ff.recedeCos && d > ff.releaseM;
      // 2026-12-08 (fastForward.foreseeSec): past its minimum, a tower that will lose the car behind something
      // on the road of the next foreseeSec of wall clock hands over now, before the frame fills with a fence
      // (waiting for the loss left ~0.7 s of every shot on the obstacle at x4).
      if (!spent && sightOf && state.shotSec >= floor && state.tick % SIGHT_EVERY === 0) {
        const soon = roadAhead(circuit, share, Math.max(0, focus.speed || 0) * state.ffRate * ff.foreseeSec, 3, real ? world.heightAt : null, target);
        if (soon.slice(1).some((p) => !sightOf(at, p))) spent = true;
      }
      if (lost) {
        dropped = kept;
        kept = null;
        state.cutWhy = covered ? "ff:covered" : state.sightGone ? "ff:hidden" : far ? "ff:far" : "ff:mask";
      } else if (spent) state.cutWhy = "ff:left";
    }
    // A new tower when the one on air has lost the car or the car runs away from it (looked for a few
    // frames apart while the helicopter holds: every look is a few ray marches per tower in reach).
    // Back from the fallback shot only once it has been on air minFallbackSec (as at 1x).
    if ((!kept || spent) && !covered && (!state.fallback || (state.tick % SIGHT_EVERY === 0 && state.shotSec >= ZONES.minFallbackSec))) {
      const aheadM = Math.max(ff.aheadMinM, Math.max(0, focus.speed || 0) * state.ffRate * ff.aheadSec);
      const exclude = kept || dropped ? new Set([kept || dropped]) : null;
      const look = (minSec) => towerAhead({ rig, posOf: camPos, points: aheadOf(aheadM), reachM: ff.reachM, sight: sightOf, heading: dir, typeBias: ff.typeBias, approachBonus: ff.approachBonus, minCover: ff.minCover, exclude,
        visible: (cam) => (cam.view ? clearSec(cam) >= minSec : visibleOn(cam, share) && hiddenAheadM(cam, share, L) <= ZONES.hideToleranceM * Math.max(1, state.ffRate)) });
      // First a tower that holds the car the whole shot, then one that holds it for minSec, never one about to lose it.
      const best = look(ZONES.view.goodSec) || look(ZONES.view.minSec);
      if (best) {
        state.cut = best.cam !== state.tvCam || Boolean(state.fallback);
        if (state.cut) state.shotSec = 0;
        kept = best.cam;
        state.tvCam = kept;
        state.hidden = 0;
        state.hiddenFrom = null;
        state.sightGone = false;
      }
    }
    if (!kept) return fallbackShot("tv");
    if (state.fallback) state.cut = true;
    current = kept;
    state.fallback = false;
  } else if (state.lockCam) {
    // A replay angle (CAM-3): this tower and no other, wherever the car goes.
    current = state.lockCam;
    // ...unless something hides the car from it (a replay, an incident, the start script): the tower that holds the
    // car longest takes over, and keeps the shot while it sees it (no swapping back and forth).
    const stood = state.lockSub?.cam && state.lockSub.for === current ? state.lockSub.cam : null;
    // A bridge hides every tower. Keep the one already on air while the
    // car crosses it, including the first covered frame. Reverting to the
    // scripted anchor here cut back and forth in 0.1 s at Singapore T1.
    if (covered && stood) current = stood;
    else if (field && current.view && !covered && (stood || clearRunM(current, share) === 0)) {
      const seeing = (cam) => !cam.view || clearRunM(cam, share) > 0;
      const other = stood && seeing(stood) ? stood : towerAhead({ rig, posOf: camPos, points: aheadOf(ff.aheadMinM), reachM: ZONES.nearRadiusM, sight: sightOf, heading: dir, approachBonus: ff.approachBonus, visible: seeing })?.cam;
      // If no tower can see the car yet, a cut cannot improve the view.
      const keep = other || (stood && !seeing(current) ? stood : null);
      state.lockSub = keep && keep !== current ? { for: current, cam: keep } : null;
      current = keep || current;
    }
    state.fallback = false;
    state.cut = state.tvCam !== current;
    if (state.cut) state.shotSec = 0;
    state.tvCam = current;
  } else if (real) {
    state.tick = (state.tick || 0) + 1;
    state.skip = state.skip || new Set();
    // A lost camera stays out until the car has driven past its stretch (2026-12-08: one of the next
    // zone, lost before the car reached its stretch, was dropped from the list at once and cut back to).
    state.skip.forEach((cam) => {
      if (!inSpan(share, cam.from, cam.to) && wrap(share - cam.to) < 0.5) state.skip.delete(cam);
    });
    const kept = state.tvCam;
    if (kept && !state.skip.has(kept)) {
      const inZone = inSpan(share, kept.from, kept.to) || (state.tvLoose && Math.hypot(kept.x - focus.x, kept.z - focus.z) < ZONES.looseRadiusM);
      const verdict = verdictOf(kept, inZone);
      if (verdict === "end") state.cutWhy = "left";
      if (verdict === "keep") current = kept;
      else if (verdict === "release") {
        // A spent shot hands over only to another camera that covers the car and sees it (checked
        // a few frames apart, like the occlusion); with none, it stays on air.
        current = kept;
        if (state.tick % SIGHT_EVERY === 0) {
          const coming = comingCams(state.skip, kept);
          const other = longest(coming) || (kept.view ? null : coming.find(clear));
          if (other) {
            state.cutWhy = "release";
            current = other;
            state.cut = true;
            state.shotSec = 0;
            state.tvCam = other;
            state.tvLoose = false;
            state.hidden = 0;
          }
        }
      }
    }
    // The occlusion check: every frame against the tower's mask (the car entering a stretch it does
    // not see is cut at once), and one ray march over the height grid a few frames apart.
    if (current && field && !covered && (current.view ? aboutToHide(current) : !isMoving(current) && hiddenAheadM(current, share, L) > ZONES.hideToleranceM)) {
      state.cutWhy = "mask";
      state.skip.add(current);
      state.hidden = 0;
      current = null;
    }
    if (current && field && state.tick % SIGHT_EVERY === 0) {
      if (sightLost(current, Math.max(shotRuleFor(current.type).minSec, ZONES.pacing.minShotSec))) {
        state.cutWhy = covered ? "covered" : "sight";
        state.skip.add(current);
        state.hidden = 0;
        current = null;
      }
    }
    // Back from the helicopter only once it has been on air minFallbackSec: a tower seen and lost
    // every few frames swapped tower and helicopter several times a second.
    if (!current && (!state.fallback || (state.tick % SIGHT_EVERY === 0 && state.shotSec >= ZONES.minFallbackSec))) {
      const zoneCams = choose(rig.filter((cam) => inSpan(share, cam.from, cam.to))).filter((cam) => !state.skip.has(cam));
      const coming = comingCams(state.skip);
      const covering = [...coming, ...zoneCams.filter((cam) => !coming.includes(cam))];
      // The zone's cameras in draw order, the first that sees the car now and a little down the road
      // (zonesPolicy.sightAheadM: a tower about to lose the car behind a tree is not cut to); else
      // the first that sees it now.
      const ahead = field ? roadAhead(circuit, share, ZONES.sightAheadM, 2, world.heightAt, target)[1] : null;
      const aheadShare = wrap(share + ZONES.sightAheadM / L);
      current = longest(covering);
      const blindFit = (cam) => !cam.view;
      if (!current) current = covering.find((cam) => blindFit(cam) && clear(cam) && visibleOn(cam, aheadShare) && (!ahead || field.sight(camPos(cam), ahead))) || covering.find((cam) => blindFit(cam) && clear(cam)) || null;
      state.tvLoose = false;
      if (!current && !covered) {
        // No camera of the zone sees it: the tower near by that holds the car longest (towerAhead),
        // before the helicopter.
        const best = towerAhead({ rig, posOf: camPos, points: aheadOf(ff.aheadMinM), reachM: ZONES.nearRadiusM, sight: sightOf, heading: dir, typeBias: ff.typeBias, approachBonus: ff.approachBonus, exclude: state.skip, visible: (cam) => (cam.view ? clearSec(cam) >= ZONES.view.minSec : visibleOn(cam, share)) });
        current = best?.cam || null;
        state.tvLoose = Boolean(current);
      }
      state.cut = current !== state.tvCam || Boolean(state.fallback);
      if (state.cut && current) state.shotSec = 0;
      state.tvCam = current;
      state.hidden = 0;
    }
    if (!current) return fallbackShot("tv");
    state.fallback = false;
  } else {
    current = state.tvCam && verdictOf(state.tvCam, inSpan(share, state.tvCam.from, state.tvCam.to)) !== "end" ? state.tvCam : null;
    if (!current) {
      current = choose(rig.filter((cam) => inSpan(share, cam.from, cam.to)))[0];
      if (!current) {
        let best = null;
        rig.forEach((cam) => {
          if (isMoving(cam)) return;
          const d = Math.hypot(cam.x - focus.x, cam.z - focus.z);
          if (!best || d < best.d) best = { cam, d };
        });
        current = best?.cam;
      }
      state.tvCam = current;
      state.cut = true;
      state.shotSec = 0;
    }
    if (!current) return { pos: car.clone().add(v3(0, 40, 40)), look: car, fov: 50 };
  }
  const pos = camPos(current);
  // tv-lens-behaviour (CAM-2): the car kept between minShare and maxShare of the frame; with a
  // rival close by (focus.rival, from Race3D) the frame opens for both and aims between them.
  const aimY = y0 + FRAMING.aimUpM;
  let subject = car.clone();
  let pairGap = null;
  if (focus.rival && Number.isFinite(focus.rival.x) && Number.isFinite(focus.rival.z)) {
    const gap = Math.hypot(focus.rival.x - focus.x, focus.rival.z - focus.z);
    if (gap <= FRAMING.battle.maxGapM) {
      pairGap = gap;
      subject = v3((focus.x + focus.rival.x) / 2, 0, (focus.z + focus.rival.z) / 2);
    }
  }
  const distance = pos.distanceTo(subject.clone().setY(aimY));
  const width = frameWidth(current, pairGap);
  // CAM-C1 (VIEW-02): with framing.shareOf "width" the metres framed span the frame's width (a
  // horizontal angle, made vertical for this canvas); "height", the vertical field as before.
  const fov = tvFov(width, distance, aspect);
  const snap = state.cut;
  state.cut = false;
  const { critDamp } = framingFor(current.type);
  const lead = Math.min(FRAMING.lookAhead.maxM, (focus.speed || 0) * FRAMING.lookAhead.perSpeed);
  return { pos, look: subject.add(dir.clone().multiplyScalar(lead)).setY(aimY), fov, snap, lookLag: critDamp, critDamp, cameraId: current.id ?? null, camType: current.type, pair: pairGap !== null, abs,
    tracking: { width, aspect, moving: isMoving(current), leadX: dir.x * lead, leadZ: dir.z * lead } };
};

function tvFov(width, distance, aspect) {
  const across = (2 * Math.atan(width / 2 / Math.max(5, distance))) / RAD;
  return THREE.MathUtils.clamp(FRAMING.shareOf === "width" ? vfovOf(across, aspect) : across, FRAMING.fovDeg.min, FRAMING.fovDeg.max);
}

// RF-3D-04, RNF-02/05. Pan in the subject's moving frame. A spring
// chasing absolute positions falls behind by ~2v/omega and then has
// to catch up after every slow frame. Carry actual horizontal motion
// once, damping the composition (lead, battle centre, height and width).
export function followTv(cam, shot, focus, h) {
  const { width, aspect, moving, leadX, leadZ } = shot.tracking;
  const { x, z } = focus;
  const id = focus.item?.car?.id;
  let pan = cam.pan;
  if (!pan || shot.snap || pan.camera !== shot.cameraId || cam.pos.distanceTo(shot.pos) > 120) {
    cam.pos.copy(shot.pos);
    cam.look.copy(shot.look);
    cam.lookVel = null;
    cam.pan = { camera: shot.cameraId, id, x, z, width, zoom: 0, speed: v3(0, 0, 0), leadX, leadZ, vx: 0, vz: 0 };
    return shot.fov;
  }
  if (id === pan.id) {
    cam.look.x += x - pan.x;
    cam.look.z += z - pan.z;
    if (moving) {
      cam.pos.x += x - pan.x;
      cam.pos.z += z - pan.z;
    }
  }
  pan.id = id;
  pan.x = x;
  pan.z = z;
  if (moving) cam.pos.lerp(shot.pos, 1 - Math.exp(-shot.critDamp * h));
  else cam.pos.copy(shot.pos);
  for (const axis of ["x", "y", "z"]) {
    const next = critDampStep(cam.look[axis], pan.speed[axis], shot.look[axis], shot.critDamp, h);
    cam.look[axis] = next.x;
    pan.speed[axis] = next.v;
  }
  const zoom = critDampStep(pan.width, pan.zoom, width, shot.critDamp, h);
  pan.width = zoom.x;
  pan.zoom = zoom.v;
  // Zoom around the *same* centre as the damped pan. Subtracting the
  // instantaneous lead here made speed changes pump the telephoto lens.
  const lx = critDampStep(pan.leadX, pan.vx, leadX, shot.critDamp, h);
  const lz = critDampStep(pan.leadZ, pan.vz, leadZ, shot.critDamp, h);
  pan.leadX = lx.x;
  pan.leadZ = lz.x;
  pan.vx = lx.v;
  pan.vz = lz.v;
  const distance = Math.hypot(cam.pos.x - cam.look.x + lx.x, cam.pos.y - cam.look.y, cam.pos.z - cam.look.z + lz.x);
  return tvFov(pan.width, distance, aspect);
}

/**
 * The rival the focused car is racing, for the TV frame for two (CAM-2 tv-lens-behaviour): the
 * SIM-4 battle state when the cars carry it (F1M24-GAMEPLAY §1.7: ATTACKING frames the car ahead,
 * DEFENDING the one behind), else the nearer of the two neighbours on the road within
 * broadcast.json director.battleGapSec at the chaser's speed. `ordered`: leader first, with metres.
 */
export const tvRival = (ordered, focusId, objects) => {
  const index = ordered.findIndex((item) => item.car.id === focusId);
  if (index < 0) return null;
  const me = ordered[index];
  const usable = (item) => item && !item.pose.inPit && !item.pose.gone && !item.pose.finished && objects.get(item.car.id);
  if (!usable(me)) return null;
  const ahead = ordered[index - 1];
  const behind = ordered[index + 1];
  const { battleGapSec, battleStates } = DIRECTOR;
  const state = me.battle ?? me.pose.battle;
  if (state !== undefined) {
    if (!battleStates.includes(state)) return null;
    const other = state === "ATTACKING" ? ahead : state === "DEFENDING" ? behind : null;
    return usable(other) ? objects.get(other.car.id) : null;
  }
  const gapSec = (front, back) => (front.metres - back.metres) / Math.max(1, objects.get(back.car.id)?.speed || 0);
  const options = [];
  if (usable(ahead)) options.push({ item: ahead, gap: gapSec(ahead, me) });
  if (usable(behind)) options.push({ item: behind, gap: gapSec(me, behind) });
  const best = options.filter((option) => option.gap >= 0 && option.gap < battleGapSec).sort((a, b) => a.gap - b.gap)[0];
  return best ? objects.get(best.item.car.id) : null;
};

// ------------------------------------------------------------- CAM-4 start and finish scripts

const SCRIPT_RIG = broadcast.scriptRig;
const GRID = raceSim.grid;

/**
 * Metres along the lap from the finish line (negative: behind it) of a scriptRig anchor (F1M24-GAMEPLAY
 * §2.5 start-finish-scripts, CAM-4): the grid slots of the step race - with `circuit`, its grid
 * (engine/trackData.js gridOf: the boxes painted on a calibrated mesh, RF-SIM-10, RF-3D-03); without
 * it, or on a circuit with no measured grid, race-sim.json grid (poleBackMetres + k·gapMetres behind
 * the line) -, the safety car scParkedBackM behind the last slot, the start line. null for `subject`.
 */
export const scriptAnchorM = (anchor, gridCount = 20, circuit = null) => {
  const last = Math.max(0, (gridCount || 1) - 1);
  const g = circuit?.length ? gridOf(circuit) : { poleM: -GRID.poleBackMetres, pitchM: GRID.gapMetres, startLineM: 0 };
  switch (anchor) {
    case "pole":
      return g.poleM;
    case "gridMid":
      return g.poleM - (g.pitchM * last) / 2;
    case "gridBack":
      return g.poleM - g.pitchM * last;
    case "scParked":
      return g.poleM - g.pitchM * last - SCRIPT_RIG.scParkedBackM;
    case "line":
      return g.startLineM;
    default:
      return null;
  }
};

/** Where the safety car waits behind the grid before the start ({ x, y, heading, progress } in the sim plane). */
export const scParkedPose = (circuit, gridCount = 20) => {
  const progress = wrap(scriptAnchorM("scParked", gridCount, circuit) / circuit.length);
  return { ...poseAt(circuit, progress), progress };
};

// CAM-C4 (VIEW-10, F1M24-CHINA §2.5): the start gantry, one layout for the scene and the camera.
const GANTRY = SCRIPT_RIG.gantry;
export const START_GANTRY = GANTRY;

/**
 * The gantry's share of the lap on `circuit` (RF-SIM-10, RF-3D-03): over the start line painted on a
 * calibrated mesh (engine/trackData.js startLineShareOf), else scriptRig.gantry.lineShare as before.
 */
export const gantryShareOf = (circuit) => startLineShareOf(circuit, GANTRY.lineShare);

/** Lateral offset (metres across the road) of each light of the gantry, left to right (broadcast.json scriptRig.gantry). */
export const gantryLightOffsets = () => Array.from({ length: GANTRY.count }, (_, i) => (i - (GANTRY.count - 1) / 2) * GANTRY.lightSpacingM);

/**
 * Where the gantry hangs across the road (start-procedure.md §3; RF-SIM-10, RF-3D-03): { centreM (metres right of the
 * centreline of its middle), halfSpanM (from the middle to each post), fromMesh }. Over a grid painted on the mesh the
 * lights hang over the middle of the two front columns (Monza's and Montreal's splines run down one side of their
 * straights: centred on the centreline the lights were 7-10 m off the grid and a post stood on the real road) and
 * the posts clear the measured asphalt by gantry.postClearanceM. Where only the road is measured,
 * use the same clearance and keep the procedural span as a minimum.
 */
export const gantryLayoutOf = (circuit, fallbackHalfM) => {
  const g = gridOf(circuit);
  if (!g.fromCentre) return { centreM: 0, halfSpanM: fallbackHalfM, fromMesh: false };
  const row = [0, 1].map((slot) => gridSlotOf(circuit, slot, slot + 1).axis);
  const centreM = (row[0] + row[1]) / 2;
  const td = trackDataFor(circuit);
  const n = circuit.points.length;
  const i = Math.floor(gantryShareOf(circuit) * n) % n;
  const halfSpanM = Math.max(td.wr[i] - centreM, td.wl[i] + centreM, Math.abs(row[0] - centreM) + 2) + GANTRY.postClearanceM;
  return { centreM, halfSpanM: g.source === "mesh" ? halfSpanM : Math.max(fallbackHalfM, halfSpanM), fromMesh: g.source === "mesh" };
};

const gantryShift = new WeakMap();

/**
 * Metres the gantry stands ahead of the start line along the road (start-procedure.md §3; RF-3D-04): 0, or what the
 * view measured on the circuit's mesh (setGantryShift): where the GLB has its own gantry or bridge over the line
 * (Albert Park), its beam stood between the head-on camera and the procedural lights, hidden inside it; the view
 * moves the procedural gantry towards the camera until its lights clear it (three/Race3D.js, gantryShiftFor).
 */
export const gantryShiftOf = (circuit) => gantryShift.get(circuit)?.ahead ?? 0;
/** Metres the gantry hangs lower than gantry.heightM (setGantryShift `drop`): under a structure further in front. */
export const gantryDropOf = (circuit) => gantryShift.get(circuit)?.drop ?? 0;
export const setGantryShift = (circuit, ahead, drop = 0) => {
  gantryShift.set(circuit, { ahead, drop });
  startEndCache.delete(circuit);
};

/**
 * How much lower the lights must hang for the head-on camera to see them under a structure further in front of them
 * (a bridge or the mesh's own gantry beyond gantry.occluderSearchM; Albert Park: a beam 19 m in front at the lights'
 * height): `clearAt(drop)` says whether every light is in sight `drop` m lower; the first clear drop from 0 in
 * gantry.dropStepM steps, never below gantry.minHeightM over the road; null when none is clear. Pure.
 */
export const gantryDropFor = (clearAt) => {
  for (let drop = 0; GANTRY.heightM - drop >= GANTRY.minHeightM - 1e-9; drop += GANTRY.dropStepM) if (clearAt(drop)) return drop;
  return null;
};

/**
 * How far ahead along the road the gantry must stand for the head-on camera to see every light (start-procedure.md
 * §3): `hits` per light, the distance from the camera to the light and to the nearest piece of the mesh on that ray
 * (null when clear). A piece within gantry.occluderSearchM in front of the light is the mesh's own structure at the
 * line: the gantry moves that much plus occluderClearanceM towards the camera (up to maxShiftM; the cosine of the ray
 * to the road `cosAlong`). Anything further away is not the gantry's business (startEndPlacement chooses the spot). Pure.
 */
export const gantryShiftFor = (hits, cosAlong = 1) => {
  let need = 0;
  hits.forEach(({ light, hit }) => {
    if (hit === null || hit === undefined || hit >= light) return;
    const gap = light - hit;
    if (gap <= GANTRY.occluderSearchM) need = Math.max(need, (gap + GANTRY.occluderClearanceM) / Math.max(0.5, cosAlong));
  });
  return Math.min(GANTRY.maxShiftM, need);
};

/**
 * The start lights in the world ([{ x, y, z, index }], one per light, at their centre between the
 * two faces), where three/trackScene.js hangs them: across the road at scriptRig.gantry.lineShare,
 * heightM above `ground` (the road's height there on a real circuit, 0 on the procedural one).
 */
export const gantryLightPoints = (circuit, ground = 0) => {
  const line = poseAt(circuit, gantryShareOf(circuit));
  const { centreM } = gantryLayoutOf(circuit, 0);
  const ahead = gantryShiftOf(circuit);
  // trackScene's gantry group is turned by -heading: its local z is the road's left-right axis.
  return gantryLightOffsets().map((across, index) => ({
    x: line.x + Math.cos(line.heading) * ahead - Math.sin(line.heading) * (centreM + across),
    y: ground + GANTRY.heightM - gantryDropOf(circuit),
    z: line.y + Math.sin(line.heading) * ahead + Math.cos(line.heading) * (centreM + across),
    index,
  }));
};

// ------------------------------------------------------------- the head-on start (start-procedure.md §3)

const startEndCache = new WeakMap();

/** RF-3D-04. One mesh query when the TV feed reaches the start.
 * Kept independent of the display so offline verification uses exactly
 * the same final light positions as the race camera.
 */
export function gantryCorrection(circuit, eye, scene, heightAt) {
  const ray = new THREE.Raycaster();
  const lightsNow = gantryLightPoints(circuit, (heightAt ? heightAt(gantryShareOf(circuit)) : 0) || 0);
  const line = poseAt(circuit, gantryShareOf(circuit));
  const hits = lightsNow.map((p) => {
    const to = new THREE.Vector3(p.x, p.y, p.z).sub(eye);
    const light = to.length();
    ray.set(eye, to.normalize());
    ray.far = light;
    const hit = ray.intersectObject(scene, true)[0];
    return { light, hit: hit ? hit.distance : null };
  });
  const dir = new THREE.Vector3(lightsNow[0].x, lightsNow[0].y, lightsNow[0].z).sub(eye).normalize();
  // RF-3D-04. The measured Yeongam light rack is beyond the generic
  // occluder search. Its unlit housings leave gaps between centre rays.
  const mount = GANTRY.assetMounts?.[circuit.splineId];
  const shift = mount?.aheadM ?? gantryShiftFor(hits, Math.abs(dir.x * Math.cos(line.heading) + dir.z * Math.sin(line.heading)));
  // Still hidden by something further in front: hang the lights lower, where the camera sees all five under it.
  const seenAt = (drop, ahead) =>
    lightsNow.every((p) => {
      const to = new THREE.Vector3(p.x + Math.cos(line.heading) * ahead, p.y - drop + START_GANTRY.lightClearM, p.z + Math.sin(line.heading) * ahead).sub(eye);
      const far = to.length();
      ray.set(eye, to.normalize());
      ray.far = far - 0.2;
      return ray.intersectObject(scene, true).length === 0;
    });
  const drop = gantryDropFor((d) => d >= (mount?.dropM || 0) && seenAt(d, shift)) ?? 0;
  return { hits, line, shift, drop };
}

/**
 * Where the head-on start camera stands (start-procedure.md §3; RF-3D-04, RF-SIM-10, RNF-07): fixed at the end of
 * the start straight, on the axis of the front row (through the middle of the pole and P2 cars, along the road's
 * heading at the start line), looking back at the grid. `cfg` is the scriptRig camera with `placement:
 * "straightEnd"` (broadcast.json): walking the centreline ahead of the start line, the straight ends where the road
 * turns more than straight.maxDeviationDeg from the line's heading or drifts sideways off the axis by more than
 * straight.maxOffAxisM; the camera stands straight.backoffM short of that, between straight.minM and straight.maxM
 * of the line. On a real circuit (`world.field`) it steps back towards the grid (straight.stepM) until nothing stands
 * over it (straight.overheadM above the lens) and it sees the pole car and the lights over the mesh. Returns { x, z, ground, along (m ahead of the start line), axis { x, z } (unit,
 * forward), row [pole, P2] ({ x, z }), lights ({ x, y, z } centre, y over `ground` 0), straightEndM }, cached per
 * circuit and world.
 */
export const startEndPlacement = (circuit, cfg, { world = null, gridCount = 20 } = {}) => {
  const field = world?.field || null;
  const byWorld = startEndCache.get(circuit) || new Map();
  const key = `${cfg.id}|${field ? "mesh" : "plane"}|${gridCount}|${world?.heightAt ? "road" : "flat"}`;
  if (byWorld.has(key)) return byWorld.get(key);
  const L = circuit.length;
  const st = cfg.straight;
  const lineShare = gantryShareOf(circuit);
  const line = poseAt(circuit, lineShare);
  const ax = { x: Math.cos(line.heading), z: Math.sin(line.heading) };
  // The front row where the view draws it (RF-SIM-10: the engine's own slots).
  const row = [0, 1].map((slot) => {
    const g = gridSlotOf(circuit, slot, slot + 1);
    const at = positionAt(circuit, g.P, g.lat);
    return { x: at.x, z: at.y, share: wrap(g.P), axis: g.axis };
  });
  const mid = { x: (row[0].x + row[1].x) / 2, z: (row[0].z + row[1].z) / 2 };
  // The end of the straight, measured on the centreline from the start line.
  const along = (p) => (p.x - line.x) * ax.x + (p.z - line.y) * ax.z;
  // Sideways drift of the centreline from the axis, against its offset at the start line (a spline down one side of
  // the straight keeps its offset: that is no bend).
  const offAxis = (p) => -(p.x - mid.x) * ax.z + (p.z - mid.z) * ax.x;
  const off0 = offAxis({ x: line.x, z: line.y });
  let end = st.maxM;
  for (let d = st.stepM; d <= st.maxM + 1e-9; d += st.stepM) {
    const q = poseAt(circuit, wrap(lineShare + d / L));
    const turn = Math.abs(Math.atan2(Math.sin(q.heading - line.heading), Math.cos(q.heading - line.heading)));
    if (turn > st.maxDeviationDeg * RAD || Math.abs(offAxis({ x: q.x, z: q.y }) - off0) > st.maxOffAxisM) {
      end = d;
      break;
    }
  }
  const lights = gantryLightPoints(circuit, 0).reduce((acc, p, i, all) => ({ x: acc.x + p.x / all.length, y: acc.y + p.y / all.length, z: acc.z + p.z / all.length }), { x: 0, y: 0, z: 0 });
  const tMid = along(mid);
  const at = (d) => ({ x: mid.x + ax.x * (d - tMid) - ax.z * (cfg.sideM || 0), z: mid.z + ax.z * (d - tMid) + ax.x * (cfg.sideM || 0) });
  const survey = (circuit.atlasId && circuit.atlasWidth > 0) || (field && world.startScene && circuit.splineId)
    ? atlasGrid.camera : null;
  let D = Math.max(survey ? survey.preferredM : st.minM, Math.min(st.maxM, end - st.backoffM));
  let spot = at(D);
  let ground = 0;
  let clear = !field;
  if (survey) {
    // A long F1 lens can land outside a short oval or behind a crest.
    // Back up to the longest clear point inside the actual track ribbon.
    const floor = (s, offset = 0) => world?.heightAt?.(s, offset) ?? 0;
    const lamps = gantryLightPoints(circuit, floor(lineShare));
    // A positive sight slack tolerates a crest above a tyre. Aim slightly
    // below it instead, and test the driver's helmet under each bridge.
    const targets = row.flatMap((p, i) => {
      const { P, lat } = gridSlotOf(circuit, i);
      const wheels = [-survey.shoulderM, 0, survey.shoulderM].map(offset => {
        const atWheel = positionAt(circuit, P, lat + offset);
        return { x: atWheel.x, z: atWheel.y, y: floor(p.share, p.axis + offset) + survey.baseM - survey.clearM };
      });
      return [...wheels, { x: p.x, z: p.z, y: floor(p.share, p.axis) + survey.headM }];
    });
    const options = { skipStart: survey.skipM, skipEnd: survey.skipM, slack: 0 };
    let best;
    // On a surveyed forward mount (Yeongam) the lamp rack hangs beyond
    // the timing line. Keep the lens on the audience side of the rack.
    const mount = GANTRY.assetMounts?.[circuit.splineId];
    const nearest = mount?.aheadM ? mount.aheadM + survey.preferredM : survey.minM;
    for (let d = Math.max(nearest, D); ; d = Math.max(nearest, d - st.stepM)) {
      const p = at(d);
      const s = wrap(lineShare + d / L);
      const local = poseAt(circuit, s);
      const lateral = -(p.x - local.x) * Math.sin(local.heading) + (p.z - local.y) * Math.cos(local.heading);
      const width = circuit.atlasWidth || circuit.widthM || 10;
      const inside = Math.abs(lateral) <= width * 0.5 * survey.maxRoadOffset;
      if (inside || d === nearest) {
        const g = floor(s, lateral);
        const eye = { x: p.x, y: g + cfg.height, z: p.z };
        const seen = test => !field || field.sight(eye, test, options);
        const cars = targets.filter(seen).length;
        const lightsSeen = lamps.filter(seen).length;
        const complete = inside && cars === targets.length && lightsSeen === lamps.length;
        const canopy = field?.topNear(eye.x, eye.z);
        const covered = canopy != null && canopy > eye.y + st.overheadM;
        const score = cars * (lamps.length + 1) + lightsSeen - Number(covered) / 2;
        if (!best || score > best.score) best = { d, p, g, score, complete };
        if (complete && !covered) break;
      }
      if (d === nearest) break;
    }
    D = best.d;
    spot = best.p;
    ground = best.g;
    clear = best.complete;
    // The visibility grid grows coarser over very long courses. A cell
    // touching a barrier can cover the open lane as well. If none of the
    // candidates passed, confirm the best one once against the mesh.
    if (!clear && world?.startScene) {
      const meshes = [];
      world.startScene.traverseVisible(mesh => {
        if (mesh.isMesh && !mesh.userData.cameraCutaway) meshes.push(mesh);
      });
      const ray = new THREE.Raycaster();
      const eye = new THREE.Vector3(spot.x, ground + cfg.height, spot.z);
      clear = [...targets, ...lamps].every(target => {
        const to = new THREE.Vector3(target.x, target.y, target.z).sub(eye);
        ray.far = to.length() - survey.clearM;
        ray.set(eye, to.normalize());
        return ray.intersectObjects(meshes, false).length === 0;
      });
    }
  } else if (field) {
    // The road's height there (world.heightAt, the engine's lap share) picks the mesh's surface: a reference of 0 put
    // the lens under an elevated circuit (Interlagos).
    const roadAt = (share) => (world.heightAt ? world.heightAt(share) : 0);
    const level = (p, share) => field.floorNear(p.x, p.z, roadAt(share)) ?? roadAt(share);
    const lineGround = level({ x: line.x, z: line.y }, lineShare);
    const poleGround = level(row[0], row[0].share);
    // The frame's top edge over the lights (cfg.frame.topAboveLightsM), at the middle and at both ends of the gantry: a
    // bridge between the camera and the grid that the lines to the pole and to the lights pass under still fills the top
    // of a long lens (Albert Park, the Rolex bridge: half the picture, 08/12/2026).
    const lightPoints = gantryLightPoints(circuit, 0);
    const topY = lineGround + lights.y + (cfg.frame?.topAboveLightsM ?? 0);
    const tops = [lights, lightPoints[0], lightPoints[lightPoints.length - 1]].map((q) => ({ x: q.x, y: topY, z: q.z }));
    let best = null;
    for (let d = D; d >= st.minM - 1e-9; d -= st.stepM) {
      const p = at(d);
      const g = level(p, wrap(lineShare + d / L));
      const eye = { x: p.x, y: g + cfg.height, z: p.z };
      const pole = { x: row[0].x, y: poleGround + 1, z: row[0].z };
      const light = { x: lights.x, y: lineGround + lights.y, z: lights.z };
      // Nothing overhead (under a bridge the shot is its dark underside: Interlagos), and the pole car, the lights and
      // the top of the frame in sight over the mesh.
      const top = field.topNear(p.x, p.z, 1);
      const roofed = top !== null && top > g + cfg.height + st.overheadM;
      const seen = (field.sight(eye, pole) ? 2 : 0) + (field.sight(eye, light) ? 2 : 0) + tops.filter((q) => field.sight(eye, q)).length;
      if (!roofed && seen === 4 + tops.length) {
        D = d;
        spot = p;
        ground = g;
        best = null;
        clear = true;
        break;
      }
      // No spot clear of everything: the one that sees most (the pole and the lights first).
      if (!roofed && (!best || seen > best.seen)) best = { seen, d, p, g };
      if (d === D) ground = g;
    }
    if (best) {
      D = best.d;
      spot = best.p;
      ground = best.g;
    }
  }
  const placed = { x: spot.x, z: spot.z, ground, along: D, axis: ax, row, lights, straightEndM: end, clear };
  byWorld.set(key, placed);
  startEndCache.set(circuit, byWorld);
  return placed;
};

/**
 * The head-on start shot (start-procedure.md §3): from startEndPlacement, the lens framed so the centre of the start
 * lights sits at cfg.frame.lightsY and the front row's wheels at cfg.frame.rowY of the picture's height (normalised,
 * -1 bottom .. 1 top), wide enough for the front row and the lights (carHalfWidthM and rowPadM) at the view's aspect: a
 * long lens, the classic picture of the lights in the upper part over the front row.
 */
const startEndShot = (cam, focus, circuit, { gridCount, world, aspect }) => {
  const real = Boolean(world?.field);
  const level = real ? focus.y || 0 : 0;
  const place = startEndPlacement(circuit, cam, { world, gridCount });
  const ground = real ? place.ground : 0;
  const pos = new THREE.Vector3(place.x, ground + cam.height, place.z);
  const roadAt = (share) => (real && world.heightAt ? world.heightAt(share) : level);
  const surveyed = real && (circuit.atlasId || world.startScene) && world.heightAt;
  const lineGround = surveyed ? roadAt(gantryShareOf(circuit))
    : real ? world.field.floorNear(place.lights.x, place.lights.z, roadAt(gantryShareOf(circuit))) ?? roadAt(gantryShareOf(circuit)) : 0;
  const rowGround = (p) => surveyed ? world.heightAt(p.share, p.axis)
    : real ? world.field.floorNear(p.x, p.z, roadAt(p.share)) ?? roadAt(p.share) : 0;
  const f = cam.frame;
  const flat = (p) => Math.hypot(p.x - pos.x, p.z - pos.z);
  // The lights' centre and the front row's wheels, as elevations from the lens.
  const lightsUp = Math.atan2(lineGround + place.lights.y - pos.y, flat(place.lights));
  const rowDown = Math.min(...place.row.map((p) => Math.atan2(rowGround(p) - pos.y, flat(p))));
  // Across: both front-row cars and their pad, seen from the camera.
  const mid = { x: (place.row[0].x + place.row[1].x) / 2, z: (place.row[0].z + place.row[1].z) / 2 };
  const toMid = { x: mid.x - pos.x, z: mid.z - pos.z };
  const dMid = Math.hypot(toMid.x, toMid.z) || 1;
  const across = (p) => Math.abs((-(p.x - pos.x) * toMid.z + (p.z - pos.z) * toMid.x) / dMid);
  const lightsAcross = gantryLightPoints(circuit, 0).map(across);
  const halfAcross = Math.max(Math.max(...place.row.map(across)) + f.carHalfWidthM, Math.max(...lightsAcross)) + f.rowPadM;
  const hSpan = (2 * Math.atan(halfAcross / dMid)) / RAD;
  // start-procedure.md §3: the lights' centre at frame.lightsY of the picture's half-height above its middle and the
  // front row's wheels at frame.rowY (normalised screen height, -1 bottom .. 1 top), so the lights sit in the upper part
  // with sky above them and both cars below; a wider lens when the front row needs it, the lights kept where they are.
  // Before, the frame's top edge was topAboveLightsM over the lights: the gantry stuck to the top of the picture.
  const halfV = Math.max((lightsUp - rowDown) / (f.lightsY - f.rowY), ((vfovOf(hSpan, aspect) / 2) * RAD));
  const fov = THREE.MathUtils.clamp((2 * halfV) / RAD, f.fovMinDeg, SCRIPT_RIG.fovDeg.max);
  const tilt = lightsUp - f.lightsY * ((fov / 2) * RAD);
  const look = new THREE.Vector3(mid.x, pos.y + Math.tan(tilt) * dMid, mid.z);
  return { pos, look, fov, critDamp: SCRIPT_RIG.critDamp, lookLag: SCRIPT_RIG.critDamp, cameraId: cam.id, camType: "script", abs: real, startEnd: { alongM: place.along, straightEndM: place.straightEndM, clear: place.clear, aheadM: Math.round(gantryShiftOf(circuit) * 100) / 100, dropM: gantryDropOf(circuit) } };
};

/**
 * The finish from the end of the straight (RF-3D-04; broadcast.json sequences.finish.line): one fixed camera on the
 * axis of the straight looking back at the line, the flag and the pit wall. The lens closes from zoom.wideM to
 * `width` metres across at the line while the car on air covers zoom.fromM to zoom.toM before it, and stays there: a
 * car past the line changes nothing, so the next ones cross in the same picture. The line sits at zoom.lineY of the
 * picture's half-height.
 */
const flagEndShot = (cam, focus, circuit, { gridCount, world, aspect }) => {
  const real = Boolean(world?.field);
  const place = startEndPlacement(circuit, cam, { world, gridCount });
  const share = gantryShareOf(circuit);
  const line = poseAt(circuit, share);
  const roadY = real && world.heightAt ? world.heightAt(share) : 0;
  const pos = new THREE.Vector3(place.x, (real ? place.ground : 0) + cam.height, place.z);
  const far = Math.max(2, Math.hypot(line.x - pos.x, line.y - pos.z));
  const L = circuit.length;
  const left = wrap(share - (focus.share || 0)) * L;
  const close = left > L / 2 ? 1 : 1 - THREE.MathUtils.smoothstep(left, cam.zoom.toM, cam.zoom.fromM);
  const width = cam.zoom.wideM + (cam.width - cam.zoom.wideM) * close;
  const fov = THREE.MathUtils.clamp(vfovOf((2 * Math.atan(width / 2 / far)) / RAD, aspect), SCRIPT_RIG.fovDeg.min, SCRIPT_RIG.fovDeg.max);
  const tilt = Math.atan2(roadY - pos.y, far) - cam.zoom.lineY * (fov / 2) * RAD;
  const look = new THREE.Vector3(line.x, pos.y + Math.tan(tilt) * far, line.y);
  return { pos, look, fov, critDamp: SCRIPT_RIG.critDamp, lookLag: SCRIPT_RIG.critDamp, cameraId: cam.id, camType: "script", abs: real };
};

/**
 * The shot from a scriptRig camera: { pos, look, fov, critDamp, cameraId, camType: "script", abs }.
 * `focus` is Race3D's { x, y, z, heading } of the car on air; `opts` { gridCount (cars on the grid),
 * world ({ field } on a real circuit), aspect (the view's, for the head-on start's lens) }. A camera with
 * `placement: "straightEnd"` is the head-on start (startEndPlacement, start-procedure.md §3). Positive sideM is towards the pit lane (circuit.pit.side).
 * null for an id scriptRig does not have.
 */
export const scriptShot = (id, focus, circuit, { gridCount = 20, world = null, aspect = REF_ASPECT } = {}) => {
  const cam = SCRIPT_RIG.cams.find((entry) => entry.id === id);
  if (!cam || !circuit?.length) return null;
  if (cam.zoom) return flagEndShot(cam, focus, circuit, { gridCount, world, aspect });
  if (cam.placement === "straightEnd") return startEndShot(cam, focus, circuit, { gridCount, world, aspect });
  const L = circuit.length;
  const sign = circuit.pit?.side || 1;
  const at = (anchor, alongM = 0) => {
    if (anchor === "subject") {
      const x = focus.x + Math.cos(focus.heading) * alongM;
      const y = focus.z + Math.sin(focus.heading) * alongM;
      return { x, y, heading: focus.heading };
    }
    // On the middle of the road ahead of the subject: the road stands still and the car goes from side to side.
    if (anchor === "road") return poseAt(circuit, wrap((focus.share || 0) + alongM / L));
    return poseAt(circuit, wrap((scriptAnchorM(anchor, gridCount, circuit) + alongM) / L));
  };
  const base = at(cam.anchor, cam.alongM);
  const px = base.x - Math.sin(base.heading) * sign * cam.sideM;
  const pz = base.y + Math.cos(base.heading) * sign * cam.sideM;
  const real = Boolean(world?.field);
  const level = real ? focus.y || 0 : 0;
  // A camera by the line stands on the road there, not at the height of a car already far round the lap.
  const stand = real && cam.anchor !== "subject" && cam.anchor !== "road" && world.heightAt ? world.heightAt(gantryShareOf(circuit)) ?? level : level;
  const floor = real ? world.field.floorNear(px, pz, stand) ?? stand : 0;
  const pos = new THREE.Vector3(px, floor + cam.height, pz);
  // aimAnchor/aimAlongM: a look point of its own on the grid (startFront looks back down it from past the line).
  const aimAt = cam.aim === "subject" ? { x: focus.x, y: focus.z } : cam.aim === "road" ? poseAt(circuit, wrap(focus.share || 0)) : cam.aimAnchor ? at(cam.aimAnchor, cam.aimAlongM || 0) : at(cam.aim === "gridMid" ? "gridMid" : cam.anchor);
  const look = new THREE.Vector3(aimAt.x, level + FRAMING.aimUpM, aimAt.y);
  // CAM-C4 (VIEW-10): aim 'gantry' looks gantryShare of the way from the anchor to the lights, so the
  // pole sitter and the gantry share the frame.
  if (cam.aim === "gantry") {
    const lineAt = poseAt(circuit, gantryShareOf(circuit));
    const ground = real ? world.field.floorNear(lineAt.x, lineAt.y, level) ?? level : 0;
    const lights = gantryLightPoints(circuit, ground);
    const centre = new THREE.Vector3();
    lights.forEach((p) => centre.add(new THREE.Vector3(p.x, p.y, p.z)));
    centre.divideScalar(lights.length);
    look.lerp(centre, cam.gantryShare ?? 0.5);
  }
  const distance = pos.distanceTo(look);
  const fov = THREE.MathUtils.clamp((2 * Math.atan(cam.width / 2 / Math.max(2, distance)) * 180) / Math.PI, SCRIPT_RIG.fovDeg.min, SCRIPT_RIG.fovDeg.max);
  // `rigid` (the lap of honour): the camera goes with its car, with no lag behind it.
  return { pos, look, fov, critDamp: SCRIPT_RIG.critDamp, lookLag: SCRIPT_RIG.critDamp, cameraId: id, camType: "script", abs: real, panWithCar: cam.aim === "subject", ...(cam.rigid ? { held: true } : {}) };
};

/** A script's `rig:<type>` shot: the fixed trackside camera of that type nearest the car (null if the rig has none). */
export const rigCamOfType = (rig, type, focus) => {
  // 2026-12-08: the nearest one the car is coming at (recedeOf < 0: it drives into the shot - the field into
  // the first corner after the start), else the nearest; never one that would film its back.
  let best = null;
  let ahead = null;
  const hx = Number.isFinite(focus.heading) ? Math.cos(focus.heading) : 0;
  const hz = Number.isFinite(focus.heading) ? Math.sin(focus.heading) : 0;
  (rig || []).forEach((cam) => {
    if (cam.type !== type || cam.moving || cam.relief || !Number.isFinite(cam.x)) return;
    // One that does not see the car is no shot (a table exists only on a real circuit).
    if (Number.isFinite(focus.share) && clearRunM(cam, focus.share) === 0) return;
    const d = Math.hypot(cam.x - focus.x, cam.z - focus.z);
    if (!best || d < best.d) best = { cam, d };
    if ((hx || hz) && recedeOf(cam, focus, hx, hz) < 0 && (!ahead || d < ahead.d)) ahead = { cam, d };
  });
  return (ahead || best)?.cam ?? null;
};

export const CAMERA_LABELS = {
  tv: ["TV", "TV"],
  chase: ["Persecución", "Chase"],
  drone: ["Dron", "Drone"],
  heli: ["Helicam", "Helicam"],
  ...Object.fromEntries(ONBOARDS.map((entry) => [entry.id, entry.label])),
  ...Object.fromEntries(SCRIPT_RIG.cams.map((entry) => [entry.id, entry.label])),
  map: ["Mapa", "Map"],
};

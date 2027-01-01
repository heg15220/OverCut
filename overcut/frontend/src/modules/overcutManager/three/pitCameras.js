/**
 * The pit-lane cameras (F1M24-GAMEPLAY §2.5 pit-sequence, CAM-3; RF-3D-04, RF-SIM-12, RNF-07).
 *
 * Placed on the pit lane the step race drives (engine/sim/pitLane.js laneGeometry: the mesh's
 * lane from tools/assets/blender/extract_pitlane.py or the procedural one), from
 * data/balance/broadcast.json pitRig: each camera hangs on an anchor of the lane (its entry, the
 * limit lines, where it passes the line, its end), on the track (where the lane leaves it, the
 * end of the white exit line, pitLinesFor) or on the box of the car on air, so the same rig fits
 * every circuit with a lane. `pitShot` frames the car (or its box: the crew waiting) from one of
 * them; the sequence that picks which is components/director/pitSequence.js.
 *
 * Sides: the lane's `circuit.pit.side` points from the track to the lane, so 'garage' is further
 * that way (the team's garage beyond the lane), 'wall' back towards the track (the pit wall) and
 * 'outside' the far side of the track. Heights are above the floor under the camera on a real
 * circuit (the height field's floorNear), above the flat plane on a procedural one.
 */

import * as THREE from "three";
import broadcast from "../data/balance/broadcast.json";
import { laneGeometry, pitLinesFor } from "../engine/sim/pitLane";
import { lensBlocked } from "./cameras";
import { pitPoseAt, poseAt } from "../engine/trackGeometry";

const RIG = broadcast.pitRig;
const FRAMING = broadcast.framing;
const frac = (value) => value - Math.floor(value);

const alongCache = new WeakMap();
/** Cumulative metres along the lane's path points (pitPoseAt takes a share of the points, not of the distance). */
const pathAlong = (circuit) => {
  const known = alongCache.get(circuit);
  if (known) return known;
  const path = circuit.pit.path;
  const along = [0];
  for (let k = 1; k < path.length; k += 1) along.push(along[k - 1] + Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y));
  alongCache.set(circuit, along);
  return along;
};

/** The lane's pose `metres` along it from its entry (clamped to the lane). */
export const lanePoseAt = (circuit, metres) => {
  const along = pathAlong(circuit);
  const total = along[along.length - 1] || 1;
  const m = Math.max(0, Math.min(total, metres));
  let k = 1;
  while (k < along.length - 1 && along[k] < m) k += 1;
  const span = along[k] - along[k - 1] || 1;
  const index = k - 1 + (m - along[k - 1]) / span;
  return pitPoseAt(circuit, index / Math.max(1, along.length - 1));
};

const sideSign = (circuit, side) => (side === "garage" ? 1 : -1) * (circuit.pit.side || 1);
const offset = (pose, sign, metres) => ({ x: pose.x - Math.sin(pose.heading) * sign * metres, y: pose.y + Math.cos(pose.heading) * sign * metres });

/** Metres along the lane of an anchor (null for the track anchors and the box). */
const laneAnchor = (geo, anchor) => ({ entry: 0, limitFrom: geo.limitFromS, line: geo.lineS, limitTo: geo.limitToS, exit: geo.total }[anchor] ?? null);

/**
 * The fixed pit cameras of a circuit (every anchor but the box): [{ id, x, z, y, height, aim,
 * width, at }] in the sim plane (`z` = the plane's y), `at` what it hangs on. The box cameras
 * come back as templates (`box: true`, no position) - `pitShot` places them on the car's box.
 * Empty for a circuit without a lane.
 */
export const buildPitRig = (circuit, rig = RIG) => {
  if (!circuit?.pit?.path || circuit.pit.path.length < 2) return [];
  const geo = laneGeometry(circuit);
  const lines = pitLinesFor(circuit);
  const L = circuit.length;
  return rig.cams.map((cam) => {
    const common = { id: cam.id, height: cam.height, aim: cam.aim, width: cam.width, anchor: cam.anchor, side: cam.side, dist: cam.dist, alongM: cam.alongM };
    if (cam.anchor === "box") return { ...common, box: true };
    let base;
    let sign;
    if (cam.anchor === "trackEntry" || cam.anchor === "trackExit") {
      const from = cam.anchor === "trackEntry" ? frac(circuit.pit.entry) : frac(lines?.exit?.toShare ?? circuit.pit.exit);
      base = poseAt(circuit, frac(from + cam.alongM / L));
      sign = cam.side === "outside" ? -(circuit.pit.side || 1) : sideSign(circuit, cam.side);
    } else {
      base = lanePoseAt(circuit, laneAnchor(geo, cam.anchor) + cam.alongM);
      sign = sideSign(circuit, cam.side);
    }
    const p = offset(base, sign, cam.dist);
    return { ...common, x: p.x, z: p.y, y: cam.height };
  });
};

/** A box camera placed on `box` ({ x, y, heading } in the sim plane). */
const onBox = (circuit, cam, box) => {
  const ahead = { x: box.x + Math.cos(box.heading) * cam.alongM, y: box.y + Math.sin(box.heading) * cam.alongM, heading: box.heading };
  const p = offset(ahead, sideSign(circuit, cam.side), cam.dist);
  return { ...cam, x: p.x, z: p.y, y: cam.height };
};

/** The middle of the lane's garages: the box camera's place when the car's own box is not known yet. */
export const laneBoxOf = (circuit) => {
  const geo = laneGeometry(circuit);
  const pose = lanePoseAt(circuit, (geo.slotFrom + geo.slotTo) / 2);
  return { x: pose.x, y: pose.y, heading: pose.heading };
};

/**
 * INC-6 (INCIDENTS.md §5 «Realización»; RF-3D-04): the garage of a car's team, wherever the car is - its place in the
 * row of garages (race.js `boxSlot`, the share stepRace.js and raceClock.js stop it at), spread over the lane's measured
 * garages (laneGeometry slotFrom..slotTo); the middle of the row without one. null for a circuit without a lane.
 */
export const teamBoxOf = (circuit, car) => {
  if (!circuit?.pit?.path || circuit.pit.path.length < 2) return null;
  const geo = laneGeometry(circuit);
  const share = Number.isFinite(car?.boxSlot) ? Math.min(1, Math.max(0, car.boxSlot)) : 0.5;
  const pose = lanePoseAt(circuit, geo.slotFrom + (geo.slotTo - geo.slotFrom) * share);
  return { x: pose.x, y: pose.y, heading: pose.heading };
};

const SIGHT = broadcast.zonesPolicy.view;
const LANE = RIG.lane;
const BOX_FIT = RIG.boxFit;

/** The vertical fov that frames `width` metres at `distance`, inside the rig's limits. */
const fovFor = (width, distance) => THREE.MathUtils.clamp((2 * Math.atan(width / 2 / Math.max(2, distance)) * 180) / Math.PI, RIG.fovDeg.min, RIG.fovDeg.max);

/** Does `pos` see a car standing on the point `p` ({ x, y, ground })? True without a mesh to hide it. */
const seesCar = (pos, p, field) => !field || SIGHT.heightsM.every((h) => field.sight(pos, { x: p.x, y: p.ground + h, z: p.y }, SIGHT.sight));

/** Where the followed car will be `m` metres on: along the lane, then on the track past its end. */
const roadOn = (pose, circuit) => {
  if (!Number.isFinite(pose?.laneS) || !pose.inPit) return (m) => poseAt(circuit, frac((pose?.progress ?? 0) + m / circuit.length));
  const total = pathAlong(circuit)[pathAlong(circuit).length - 1];
  return (m) => (pose.laneS + m <= total ? lanePoseAt(circuit, pose.laneS + m) : poseAt(circuit, frac(circuit.pit.exit + (pose.laneS + m - total) / circuit.length)));
};

/** The best place beside the lane to see the car come and go (pitRig.lane): { x, y, z, run } or null. */
const laneCamera = (focus, pose, circuit, field) => {
  const road = roadOn(pose, circuit);
  const v = Math.max(8, Number.isFinite(pose?.v) ? pose.v : 0);
  const need = Math.max(LANE.minAheadM, v * LANE.seeSec);
  const base = focus.y || 0;
  const points = [];
  for (let m = 0; m <= need; m += LANE.stepM) {
    const p = road(m);
    points.push({ x: p.x, y: p.y, m, ground: field ? field.floorNear(p.x, p.y, points.length ? points[points.length - 1].ground : base) ?? base : 0 });
  }
  points[0] = { ...points[0], x: focus.x, y: focus.z, ground: field ? base : 0 };
  const garage = circuit.pit.side || 1;
  const spots = [];
  // The car stops at its box: a camera far beyond it would film an empty lane.
  const toBox = Number.isFinite(pose?.stopPlan?.boxS) && Number.isFinite(pose?.laneS) && pose.laneS < pose.stopPlan.boxS ? pose.stopPlan.boxS - pose.laneS + LANE.minAheadM : Infinity;
  LANE.aheadSec.forEach((sec, k) => {
    const along = Math.max(LANE.minAheadM, Math.min(v * sec, toBox));
    LANE.dist.forEach((dist) => [-garage, garage].forEach((sign) => LANE.height.forEach((height) => {
      const cost = dist * LANE.penalty.distPerM + height * LANE.penalty.heightPerM + (sign === garage ? LANE.penalty.garageSide : 0) + k * 1e-3;
      spots.push({ along, dist, sign, height, cost });
    })));
  });
  spots.sort((a, b) => a.cost - b.cost);
  let best = null;
  for (const spot of spots) {
    if (best && best.score >= 1 - spot.cost) break; // cannot beat it even seeing everything
    const at = road(spot.along);
    const p = offset(at, spot.sign, spot.dist);
    const ground = points.reduce((near, q) => (Math.abs(q.m - spot.along) < Math.abs(near.m - spot.along) ? q : near)).ground;
    const floor = field ? field.floorNear(p.x, p.y, ground) ?? ground : 0;
    const top = field ? field.topNear(p.x, p.y, 1) : null;
    if (top !== null && top - floor > LANE.maxPlinthM) continue; // under a roof, or on one
    const pos = { x: p.x, y: floor + spot.height, z: p.y };
    if (field && lensBlocked(pos, at, field)) continue;
    let run = 0;
    for (const q of points) {
      if (!seesCar(pos, q, field)) break;
      run = q.m + LANE.stepM;
    }
    const score = Math.min(1, run / need) - spot.cost;
    if (run > 0 && (!best || score > best.score)) best = { ...pos, run, score };
  }
  // A place that loses the car at once is worse than following it.
  return best && best.run >= Math.min(need, v * LANE.minSeeSec) ? best : null;
};

/**
 * The camera that goes with the car along the pit lane, in and out (pitRig.lane; RF-3D-04): one fixed place ahead of
 * the car that sees it, held while the car comes and passes, then the next. `prev` is its last state ({ cam, since,
 * hidden, n }), `tau` the race clock. Returns { state, shot } - shot null when nothing beside the lane sees the car long enough
 * (minSeeSec): the view then follows it with the chase camera until the next change.
 */
export const laneShot = (prev, { focus, pose, circuit, world = null, tau = 0 }) => {
  if (!circuit?.pit?.path || circuit.pit.path.length < 2) return { state: null, shot: null };
  const field = world?.field || null;
  const car = { x: focus.x, y: focus.z, ground: field ? focus.y || 0 : 0 };
  let state = prev && tau >= prev.since ? { ...prev } : null;
  // A new place, or the car's own camera (`cam` null) for at least minSec where nothing beside the lane sees it.
  const next = () => ({ cam: laneCamera(focus, pose, circuit, field), since: tau, hidden: null, n: (prev?.n ?? 0) + 1 });
  if (!state) state = next();
  else {
    const age = tau - state.since;
    if (!state.cam) {
      if (age >= LANE.minSec) {
        const found = next();
        state = found.cam ? found : { ...state, since: tau };
      }
    } else {
      const dx = car.x - state.cam.x;
      const dz = car.y - state.cam.z;
      const away = dx * Math.cos(focus.heading) + dz * Math.sin(focus.heading) > 0;
      state.hidden = seesCar(state.cam, car, field) ? null : state.hidden ?? tau;
      const lost = state.hidden !== null && tau - state.hidden >= LANE.hiddenSec;
      if (lost) state = next();
      else if (age >= LANE.minSec && ((away && Math.hypot(dx, dz) > LANE.leaveM) || age >= LANE.maxSec)) {
        // Nothing better: a camera that still sees the car is kept.
        const found = next();
        if (found.cam) state = found;
      }
    }
  }
  if (!state.cam) return { state, shot: null };
  const pos = new THREE.Vector3(state.cam.x, state.cam.y, state.cam.z);
  const look = new THREE.Vector3(focus.x, (field ? focus.y || 0 : 0) + FRAMING.aimUpM, focus.z);
  const shot = { pos, look, fov: fovFor(LANE.width, pos.distanceTo(look)), critDamp: RIG.critDamp, lookLag: RIG.critDamp, cameraId: "lane", camType: "pit", panWithCar: true, abs: Boolean(field) };
  if (state.n !== prev?.n) shot.snap = true;
  return { state, shot };
};

const boxFits = new WeakMap();
/** A box camera raised or brought nearer until it sees the whole car (pitRig.boxFit); kept per box. */
const fittedOnBox = (circuit, template, at, field, base) => {
  const plain = onBox(circuit, template, at);
  if (!field) return plain;
  let known = boxFits.get(circuit);
  if (!known) boxFits.set(circuit, (known = new Map()));
  const key = `${template.id}|${Math.round(at.x)}|${Math.round(at.y)}`;
  if (!known.has(key)) {
    const spots = [-1, 0, 1].map((k) => ({ x: at.x + Math.cos(at.heading) * BOX_FIT.carHalfM * k, y: at.y + Math.sin(at.heading) * BOX_FIT.carHalfM * k, ground: base }));
    let best = null;
    BOX_FIT.rise.forEach((rise) => BOX_FIT.distScale.forEach((scale) => {
      if (best && best.seen === spots.length) return;
      const cam = onBox(circuit, { ...template, dist: template.dist * scale, height: template.height + rise }, at);
      const floor = field.floorNear(cam.x, cam.z, base) ?? base;
      const seen = spots.filter((p) => seesCar({ x: cam.x, y: floor + cam.height, z: cam.z }, p, field)).length;
      if (!best || seen > best.seen) best = { seen, scale, rise };
    }));
    known.set(key, best);
  }
  const { scale, rise } = known.get(key);
  return onBox(circuit, { ...template, dist: template.dist * scale, height: template.height + rise }, at);
};

/**
 * The shot from pit camera `id`: { pos, look, fov, critDamp, cameraId, camType: "pit", abs }.
 * `focus` is Race3D's { x, y, z, heading } of the car on air; `box` its box ({ x, y, heading }
 * from pitSequence.boxPointOf) or null (the middle of the garages); `world` { field } on a real
 * circuit. null when the circuit has no such camera.
 */
export const pitShot = (id, focus, circuit, pitRig, box = null, world = null) => {
  const template = pitRig.find((cam) => cam.id === id);
  if (!template) return null;
  const at = box || (template.box || template.aim === "box" ? laneBoxOf(circuit) : null);
  const real = Boolean(world?.field);
  const base = real ? focus.y || 0 : 0;
  const cam = template.box ? fittedOnBox(circuit, template, at, real ? world.field : null, base) : template;
  const floor = real ? world.field.floorNear(cam.x, cam.z, base) ?? base : 0;
  const pos = new THREE.Vector3(cam.x, floor + cam.height, cam.z);
  const aimAt = cam.aim === "box" && at ? new THREE.Vector3(at.x, base + FRAMING.aimUpM, at.y) : new THREE.Vector3(focus.x, base + FRAMING.aimUpM, focus.z);
  const distance = pos.distanceTo(aimAt);
  const fov = fovFor(cam.width, distance);
  return { pos, look: aimAt, fov, critDamp: RIG.critDamp, lookLag: RIG.critDamp, cameraId: id, camType: "pit", panWithCar: cam.aim !== "box", abs: real };
};

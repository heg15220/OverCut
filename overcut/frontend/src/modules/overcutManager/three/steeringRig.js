/**
 * The steering wheel turning with the engine's steering angle, and the driver's hands on it (RF-3D-04, RF-3D-05,
 * RF-SIM-01, RF-SIM-02; SRS §4: the engine owns the motion, the view only reads the pose).
 *
 * Angle: `steerWheel` of engine/sim/steering.js (rad, + = rim turned clockwise as the driver sees it, a right-hand
 * corner), or the view's fallback (quick mode, pit lane): the road-wheel angle × the era's ratio, inside the era's
 * wheel lock (`viewWheelAngle`).
 *
 * Frames (all in the car object's frame: +X ahead, Y up, +Z right, as three/carModel.js and three/assets/assetCar.js
 * build cars): a wheel is { centre, axis, up } with `axis` the column towards the driver and `up` upright in the
 * wheel's plane; right = up × axis. Turning the wheel by `angle` (clockwise from the driver) is a rotation of
 * -angle about `axis` - the same convention as the GLB node `steering_wheel` (data/car-steering.json: its local Z is
 * the column, a positive angle about it turns the wheel anticlockwise as the driver sees it).
 *
 * Hands: a grip (left, right) keeps its place on the rim: it turns with the rim about the column, and each arm
 * reaches it with a two-bone IK (shoulder fixed, elbow tucked inside the cockpit). The era's GLB body
 * (tools/assets/blender/build_driver_human.py; driver-figure.json glbFrame) has a skinned arm chain per side and the
 * empties `grip_l` / `grip_r`, whose frames (X right, Y up, Z column) are the car grip frames' at rest; our own
 * primitive arms use the same IK.
 */

import * as THREE from "three";
import { steeringEraOf } from "../engine/sim/steering";

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/** The road-wheel angle `road` (rad) as a steering-wheel angle in `year`: × the era's ratio, inside its lock. */
export const viewWheelAngle = (road, year) => {
  const era = steeringEraOf(Number.isFinite(year) ? year : 2000);
  const lock = (era.roadLockDeg * Math.PI) / 180 * era.ratio;
  const wheel = road * era.ratio;
  return wheel > lock ? lock : wheel < -lock ? -lock : wheel;
};

/** An orthonormal wheel frame from { centre, axis, up } (arrays): { centre, axis, up, right } as Vector3s. */
export const wheelFrameOf = ({ centre, axis, up }) => {
  const a = v3(axis).normalize();
  const u = v3(up);
  u.addScaledVector(a, -u.dot(a)).normalize();
  const right = new THREE.Vector3().crossVectors(u, a).normalize();
  return { centre: v3(centre), axis: a, up: u, right };
};

/** The rest basis of a wheel frame as a quaternion (local X = right, Y = up, Z = axis). */
export const frameQuaternion = (frame) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(frame.right, frame.up, frame.axis));

/** The turn of the rim by `angle` (clockwise from the driver) as a quaternion in the car's frame. */
export const turnQuaternion = (frame, angle, out = new THREE.Quaternion()) => out.setFromAxisAngle(frame.axis, -angle);

/** The grip points (car frame) after turning the wheel by `angle`: each rest grip rotated about the column. */
export const gripsTurned = (frame, restGrips, angle) => {
  const q = turnQuaternion(frame, angle);
  return restGrips.map((grip) => v3(grip).sub(frame.centre).applyQuaternion(q).add(frame.centre).toArray());
};

/**
 * A pivot under the car on the wheel's centre, its local axes the wheel frame's (X right, Y up, Z column): what
 * turns with the rim but is not part of the GLB node (the screen). `turn(angle)` sets its rotation.
 */
export const createWheelPivot = (frame) => {
  const pivot = new THREE.Group();
  pivot.name = "steering-pivot";
  pivot.position.copy(frame.centre);
  const rest = frameQuaternion(frame);
  pivot.quaternion.copy(rest);
  pivot.userData.restQuaternion = rest;
  const spin = new THREE.Quaternion();
  const z = new THREE.Vector3(0, 0, 1);
  pivot.userData.turn = (angle) => {
    pivot.quaternion.copy(rest).multiply(spin.setFromAxisAngle(z, -angle));
  };
  return pivot;
};

/**
 * Two-bone IK: shoulder S, elbow and wrist at rest E0 / W0 (bone lengths from them), wrist target T; the elbow
 * bends to the side it bends at rest (or `pole`, a direction, when the rest arm is straight). Returns
 * { elbow, wrist } (Vector3), the wrist on T when it is in reach, else as far as the arm goes towards it.
 */
export const solveTwoBone = (S, E0, W0, T, pole = null) => {
  const L1 = E0.distanceTo(S);
  const L2 = W0.distanceTo(E0);
  const reach = new THREE.Vector3().subVectors(T, S);
  const length = reach.length();
  const dir = length > 1e-9 ? reach.clone().divideScalar(length) : new THREE.Vector3().subVectors(W0, S).normalize();
  const d = Math.min(Math.max(length, Math.abs(L1 - L2) + 1e-4), L1 + L2 - 1e-5);
  const restBend = pole ? pole.clone() : new THREE.Vector3().subVectors(E0, S);
  restBend.addScaledVector(dir, -restBend.dot(dir));
  if (restBend.lengthSq() < 1e-10 && pole) {
    restBend.subVectors(E0, S);
    restBend.addScaledVector(dir, -restBend.dot(dir));
  }
  if (restBend.lengthSq() < 1e-10) restBend.set(0, -1, 0).addScaledVector(dir, -dir.y);
  restBend.normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const elbow = S.clone().addScaledVector(dir, a).addScaledVector(restBend, h);
  const wrist = S.clone().addScaledVector(dir, d);
  return { elbow, wrist };
};

// ------------------------------------------------------------------ the era's GLB body

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

const worldPos = (node, out = new THREE.Vector3()) => out.setFromMatrixPosition(node.matrixWorld);
const worldQuat = (node, out = new THREE.Quaternion()) => {
  node.matrixWorld.decompose(_p, out, _s);
  return out;
};
/** Give `bone` the world rotation `q` (its parent's world rotation taken off) and refresh its subtree. */
const setWorldQuat = (bone, q) => {
  worldQuat(bone.parent, _q2).invert();
  bone.quaternion.copy(_q2.multiply(q));
  bone.updateMatrixWorld(true);
};

/**
 * The IK of a body GLB level (cloned with SkeletonUtils.clone so its bones are its own): `arms` is
 * driver-figure.json glbFrame.armBones ({ l: [clavicle, upper arm, forearm, hand], r: [...] }) and `grips` its
 * gripNodes. Null when the level has not got them (an older body). `solve(targets)` takes the world matrices of the
 * two car grip frames (left, right; axes X right, Y up, Z column, like the empties) and poses both arms: each hand
 * keeps its rest place relative to its grip, the arm reaches it by two-bone IK.
 */
export const createBodyIk = (level, arms, grips, inward = null) => {
  const sides = ["l", "r"].map((key, index) => {
    const names = arms?.[key] || [];
    const bones = names.map((name) => level.getObjectByName(name));
    const grip = level.getObjectByName(grips?.[index]);
    if (bones.length < 4 || bones.some((bone) => !bone || !bone.isBone) || !grip) return null;
    return { bones, grip, rest: bones.map((bone) => bone.quaternion.clone()) };
  });
  if (sides.some((side) => !side)) return null;
  const S = new THREE.Vector3();
  const E0 = new THREE.Vector3();
  const W0 = new THREE.Vector3();
  const R1 = new THREE.Quaternion();
  const hand = new THREE.Matrix4();
  const restRoot = level.parent;
  const pole = new THREE.Vector3();
  return {
    sides,
    /** Back to the rest pose (the palms on the body's own rim). */
    reset() {
      sides.forEach((side) => side.bones.forEach((bone, k) => bone.quaternion.copy(side.rest[k])));
    },
    solve(targets) {
      this.reset();
      (restRoot || level).updateMatrixWorld(true);
      sides.forEach((side, index) => {
        const target = targets[index];
        if (!target) return;
        const [, upper, fore, palm] = side.bones;
        worldPos(upper, S);
        worldPos(fore, E0);
        worldPos(palm, W0);
        // The hand where the car's grip wants it: target grip × (rest grip)^-1 × rest hand.
        _m.copy(side.grip.matrixWorld).invert();
        hand.multiplyMatrices(target, _m2.multiplyMatrices(_m, palm.matrixWorld));
        const T = new THREE.Vector3().setFromMatrixPosition(hand);
        const handQ = new THREE.Quaternion();
        hand.decompose(_p, handQ, _s);
        // Bend down and towards the seat in car space. The bind pose
        // splays elbows beyond the narrow sidewalls of older monocoques.
        const bend = restRoot && inward != null
          ? pole.set(0, -1, index ? -inward : inward).transformDirection(restRoot.matrixWorld)
          : null;
        const { elbow, wrist } = solveTwoBone(S, E0, W0, T, bend);
        // Upper arm: the shortest turn of its rest direction onto the new one.
        R1.setFromUnitVectors(_p.subVectors(E0, S).normalize(), _s.subVectors(elbow, S).normalize());
        setWorldQuat(upper, _q.copy(R1).multiply(worldQuat(upper, _q2)));
        // Forearm: carried by the upper arm, then turned onto the wrist.
        worldPos(fore, E0);
        worldPos(palm, W0);
        const turn = new THREE.Quaternion().setFromUnitVectors(_p.subVectors(W0, E0).normalize(), _s.subVectors(wrist, E0).normalize());
        setWorldQuat(fore, turn.multiply(worldQuat(fore, _q2)));
        // Hand: the grip's turn.
        setWorldQuat(palm, handQ);
      });
    },
  };
};

/** The car grip frames' world matrices for a turned wheel: grips (car frame), the wheel frame and `angle`. */
export const gripMatrices = (frame, restGrips, angle, carMatrixWorld) => {
  const turn = turnQuaternion(frame, angle);
  const basis = frameQuaternion(frame).premultiply(turn);
  return gripsTurned(frame, restGrips, angle).map((grip) =>
    new THREE.Matrix4().compose(v3(grip), basis, new THREE.Vector3(1, 1, 1)).premultiply(carMatrixWorld),
  );
};

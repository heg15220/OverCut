/**
 * The body of a pit-crew member at work (docs/manager/HUD-PIT.md §11; RF-SIM-12, RF-STF-07, RF-3D-02, RNF-02, RNF-05,
 * RNF-07): from the two poses three/pitCrew.js blends to a man who stands on his feet and holds what he works with.
 *
 *  - Feet: planted. A change of place is walked in steps of `gait.strideM`, one foot at a time, as a function of the
 *    way done, so a jump in time gives the same step as playing up to it.
 *  - Legs: solved from the hips to the ankles; the heel comes up as the ankle does (a kneeling man is on his toes).
 *  - Trunk: leans, up to `reach.maxLeanDeg`, when a hand is out of reach.
 *  - Arms and hands: solved to the grip on the tool, the wheel or the car, the forearm sharing the turn of the wrist
 *    and the fingers closed on it.
 *
 * Everything is in the member's own frame: X to his right, Y up from the ground, -Z ahead. Pure: writes the 23 local
 * quaternions of the figure and allocates nothing per call.
 */

import * as THREE from "three";
import PIT_CREW from "../data/balance/pit-crew.json";

export const POSE_BONES = ["root", "pelvis", "spine", "chest", "head", "upperArm.L", "upperArm.R", "foreArm.L", "foreArm.R", "hand.L", "hand.R", "thigh.L", "thigh.R", "shin.L", "shin.R"];
export const EXTRA_BONES = ["foot.L", "foot.R", "fingersA.L", "fingersA.R", "fingersB.L", "fingersB.R", "thumb.L", "thumb.R"];
export const FIGURE_BONES = [...POSE_BONES, ...EXTRA_BONES];
const SIDES = ["L", "R"];
const DEG = Math.PI / 180;
const { gait: GAIT, reach: REACH, curl: CURL } = PIT_CREW;

const v3 = () => new THREE.Vector3();
const quat = () => new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

/** The poses as quaternions, once (RNF-02): POSES[kind][pose] = { q: { bone: Quaternion }, rootY }. */
export const POSES = Object.fromEntries(
  Object.entries(PIT_CREW.poses || {}).map(([kind, table]) => [
    kind,
    Object.fromEntries(Object.entries(table).map(([name, pose]) => [name, { rootY: pose.rootY, q: Object.fromEntries(POSE_BONES.map((bone) => [bone, new THREE.Quaternion().fromArray(pose.bones[bone] || [0, 0, 0, 1])])) }])),
  ]),
);

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/**
 * How far foot `side` (0 left, 1 right) has gone when the body has walked `way` metres in steps of `stride`, and how
 * high it is in its swing (0..1). The left foot moves in the first half of a stride, the right one in the second.
 */
export const stepOf = (way, stride, side, out = { way: 0, lift: 0 }) => {
  const x = Math.abs(way) / stride;
  const whole = Math.floor(x);
  const swing = Math.min(1, Math.max(0, (x - whole) * 2 - side));
  out.way = Math.sign(way) * (whole + smooth(swing)) * stride;
  out.lift = swing > 0 && swing < 1 ? Math.sin(Math.PI * swing) : 0;
  return out;
};

const M = new THREE.Matrix4();
const M2 = new THREE.Matrix4();
const [e1, e2, e3, f1, f2, f3] = Array.from({ length: 6 }, v3);
/** The turn that takes direction `d0` with side `s0` to `d1` with side `s1`. */
export const aimQuat = (out, d0, s0, d1, s1) => {
  e1.copy(d0).normalize();
  e2.copy(s0).addScaledVector(e1, -s0.dot(e1)).normalize();
  e3.crossVectors(e1, e2);
  f1.copy(d1).normalize();
  f2.copy(s1).addScaledVector(f1, -s1.dot(f1)).normalize();
  f3.crossVectors(f1, f2);
  M.makeBasis(f1, f2, f3).multiply(M2.makeBasis(e1, e2, e3).transpose());
  return out.setFromRotationMatrix(M);
};

const along = v3();
const across = v3();
/** Middle joint of a chain of lengths l1, l2 from `start` towards `target` (moved in reach), bending towards `pole`. */
const twoBone = (joint, start, target, l1, l2, pole) => {
  along.copy(target).sub(start);
  const d = along.length();
  const reach = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-4), (l1 + l2) * 0.9995);
  along.divideScalar(d || 1);
  target.copy(start).addScaledVector(along, reach);
  const cos = Math.min(1, Math.max(-1, (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach)));
  across.copy(pole).addScaledVector(along, -pole.dot(along)).normalize();
  joint.copy(start).addScaledVector(along, l1 * cos).addScaledVector(across, l1 * Math.sqrt(1 - cos * cos));
};

/** What a hand holds: `on` 0..1, the grip's point, its axis (index to little finger), the palm's way and the fist. */
export const createGrip = () => ({ on: 0, at: v3(), axis: v3(), palm: v3(), curl: 0 });

/**
 * The solver for a figure's skeleton: `rig` = { joints, hands } of data/pit-crew-assets.json. One per rig, used for every
 * member in turn: `solve(job)` fills and returns `q` = { bone: Quaternion } (local, in the figure's rest).
 */
export const createBodySolver = ({ joints, hands }) => {
  const rest = Object.fromEntries(Object.entries(joints).map(([bone, { head }]) => [bone, new THREE.Vector3().fromArray(head)]));
  const tail = Object.fromEntries(Object.entries(joints).filter(([, { tail: end }]) => end).map(([bone, { tail: end }]) => [bone, new THREE.Vector3().fromArray(end)]));
  const span = (a, b) => rest[b].clone().sub(rest[a]);
  const TORSO = [["spine", span("pelvis", "spine")], ["chest", span("spine", "chest")]];
  const limb = (side) => {
    const [thigh, shin, foot, upper, fore, hand] = ["thigh", "shin", "foot", "upperArm", "foreArm", "hand"].map((n) => `${n}.${side}`);
    const h = Object.fromEntries(Object.entries(hands[side]).map(([k, a]) => [k, new THREE.Vector3().fromArray(a)]));
    return {
      side, s: side === "L" ? -1 : 1, thigh, shin, foot, upper, fore, hand,
      hip: span("pelvis", thigh), shoulder: span("chest", upper),
      dThigh: span(thigh, shin), dShin: span(shin, foot), dUpper: span(upper, fore), dFore: span(fore, hand),
      ankleY: rest[foot].y, sole: tail[foot].clone().sub(rest[foot]), h,
      fingerAxis: new THREE.Vector3().crossVectors(h.along, h.palm).normalize(),
      fingers: [`fingersA.${side}`, `fingersB.${side}`, `thumb.${side}`],
    };
  };
  const limbs = SIDES.map(limb);
  const neckToHead = span("chest", "head");
  const LEFT = new THREE.Vector3(-1, 0, 0);
  const q = Object.fromEntries(FIGURE_BONES.map((bone) => [bone, quat()]));

  // The ankles, knees, elbows and wrists of each pose, once.
  const known = new Map();
  const posed = (pose) => {
    if (known.has(pose)) return known.get(pose);
    const pelvis = rest.pelvis.clone();
    pelvis.y += pose.rootY;
    const world = { pelvis: pose.q.pelvis.clone() };
    world.spine = world.pelvis.clone().multiply(pose.q.spine);
    world.chest = world.spine.clone().multiply(pose.q.chest);
    const chest = pelvis.clone().add(TORSO[0][1].clone().applyQuaternion(world.pelvis)).add(TORSO[1][1].clone().applyQuaternion(world.spine));
    const made = limbs.map((l) => {
      const hip = pelvis.clone().add(l.hip.clone().applyQuaternion(world.pelvis));
      const qThigh = world.pelvis.clone().multiply(pose.q[l.thigh]);
      const knee = hip.clone().add(l.dThigh.clone().applyQuaternion(qThigh));
      const ankle = knee.clone().add(l.dShin.clone().applyQuaternion(qThigh.clone().multiply(pose.q[l.shin])));
      return { ankle, knee: knee.sub(hip.add(ankle).multiplyScalar(0.5)) };
    });
    const out = { limbs: made, pelvis, chest };
    known.set(pose, out);
    return out;
  };

  const world = { pelvis: quat(), spine: quat(), chest: quat(), limb: quat(), low: quat(), end: quat() };
  const [pelvis, chest, hip, knee, ankle, pole, hinge, shoulder, elbow, wrist, held, aim, lean, turned, tmp] = Array.from({ length: 15 }, v3);
  const [qa, qb, qc, handQ] = Array.from({ length: 4 }, quat);
  const step = { way: 0, lift: 0 };

  const trunk = () => {
    world.pelvis.copy(q.pelvis);
    world.spine.copy(world.pelvis).multiply(q.spine);
    world.chest.copy(world.spine).multiply(q.chest);
    chest.copy(pelvis).add(tmp.copy(TORSO[0][1]).applyQuaternion(world.pelvis)).add(tmp.copy(TORSO[1][1]).applyQuaternion(world.spine));
  };
  const palmOf = (grip, l) => aimQuat(handQ, l.h.across, l.h.palm, grip.axis, grip.palm);
  /** Where the wrist has to be for the hand to hold the grip. */
  const wristOf = (grip, l) => held.copy(grip.at).sub(tmp.copy(l.h.grip).applyQuaternion(palmOf(grip, l)));

  /**
   * job: { a, b, w } the two poses and their blend; { ax, az, bx, bz } where each stands, from the member (his frame);
   * `walk` metres walked beyond them with `wx`, `wz` its direction; `grips` = [left, right] (createGrip) or null.
   */
  const solve = ({ a, b, w, ax = 0, az = 0, bx = 0, bz = 0, walk = 0, wx = 0, wz = -1, grips = null }) => {
    const A = posed(a);
    const B = posed(b);
    for (let k = 0; k < POSE_BONES.length; k += 1) q[POSE_BONES[k]].copy(a.q[POSE_BONES[k]]).slerp(b.q[POSE_BONES[k]], w);
    pelvis.lerpVectors(A.pelvis, B.pelvis, w);
    trunk();

    // The trunk leans towards what the hands cannot reach.
    if (grips) {
      let left = REACH.maxLeanDeg * DEG;
      for (let pass = 0; pass < 4 && left > 1e-3; pass += 1) {
        let worst = 0;
        for (let k = 0; k < 2; k += 1) {
          const grip = grips[k];
          if (grip.on <= 0) continue;
          const l = limbs[k];
          shoulder.copy(chest).add(tmp.copy(l.shoulder).applyQuaternion(world.chest));
          aim.copy(wristOf(grip, l)).sub(shoulder);
          const short = (aim.length() - (l.dUpper.length() + l.dFore.length()) * REACH.shareOfArm) * grip.on;
          if (short > worst) {
            worst = short;
            lean.copy(aim);
          }
        }
        if (worst < 0.004) break;
        turned.copy(chest).sub(pelvis);
        const arm = turned.length() + l0;
        // The axis that swings the shoulders towards the target.
        hinge.crossVectors(turned, lean);
        if (hinge.lengthSq() < 1e-8) break;
        hinge.normalize();
        const angle = Math.min(left, (worst * 1.25) / arm);
        left -= angle;
        // Shared by the hips and the waist; the head keeps looking where it did.
        qa.setFromAxisAngle(hinge, angle * 0.5);
        q.pelvis.premultiply(qa);
        qb.copy(world.pelvis).premultiply(qa);
        qc.copy(qb).invert().multiply(qa).multiply(qb);
        q.spine.premultiply(qc);
        trunk();
      }
      qa.copy(a.q.pelvis).slerp(b.q.pelvis, w).multiply(qb.copy(a.q.spine).slerp(b.q.spine, w)).multiply(q.chest).multiply(q.head);
      qb.copy(world.chest).invert().multiply(qa);
      q.head.slerp(qb, 0.6);
    }

    // Feet on the ground, one step at a time.
    const far = Math.hypot(bx - ax, bz - az);
    const strides = far > 0.03 ? Math.max(1, Math.ceil(far / GAIT.strideM)) : 0;
    let drop = 0;
    for (let k = 0; k < 2; k += 1) {
      const l = limbs[k];
      const foot = feet[k];
      let way = w;
      foot.lift = 0;
      if (strides) {
        stepOf(w * far, far / strides, k, step);
        way = step.way / far;
        foot.lift = step.lift;
      }
      foot.at.lerpVectors(A.limbs[k].ankle, B.limbs[k].ankle, way);
      foot.at.x += ax + (bx - ax) * way;
      foot.at.z += az + (bz - az) * way;
      if (walk) {
        stepOf(walk, GAIT.strideM, k, step);
        foot.at.x += (step.way - walk) * wx;
        foot.at.z += (step.way - walk) * wz;
        foot.lift = Math.max(foot.lift, step.lift);
      }
      foot.at.y += foot.lift * GAIT.liftM;
      hip.copy(pelvis).add(tmp.copy(l.hip).applyQuaternion(world.pelvis));
      const reach = (l.dThigh.length() + l.dShin.length()) * 0.998;
      const flat = Math.hypot(foot.at.x - hip.x, foot.at.z - hip.z);
      drop = Math.max(drop, hip.y - foot.at.y - Math.sqrt(Math.max(0.01, reach * reach - flat * flat)));
    }
    if (drop > 0) {
      pelvis.y -= drop;
      chest.y -= drop;
    }
    for (let k = 0; k < 2; k += 1) {
      const l = limbs[k];
      const foot = feet[k];
      hip.copy(pelvis).add(tmp.copy(l.hip).applyQuaternion(world.pelvis));
      ankle.copy(foot.at);
      pole.lerpVectors(A.limbs[k].knee, B.limbs[k].knee, w);
      pole.z -= 0.03;
      twoBone(knee, hip, ankle, l.dThigh.length(), l.dShin.length(), pole);
      hinge.crossVectors(tmp.copy(knee).sub(hip), turned.copy(ankle).sub(knee));
      if (hinge.lengthSq() < 1e-8) hinge.copy(LEFT);
      if (hinge.x > 0) hinge.negate();
      aimQuat(world.limb, l.dThigh, LEFT, tmp, hinge);
      aimQuat(world.low, l.dShin, LEFT, turned, hinge);
      q[l.thigh].copy(world.pelvis).invert().multiply(world.limb);
      q[l.shin].copy(world.limb).invert().multiply(world.low);
      // Flat on the ground; the heel up by as much as the ankle is, over the ball of the foot.
      const ball = Math.hypot(l.sole.y, l.sole.z);
      const flatAngle = Math.atan2(-l.sole.z, l.ankleY);
      const raised = Math.min(ball * 0.998, Math.max(l.ankleY, foot.at.y - foot.lift * GAIT.liftM));
      const heel = Math.max(0, flatAngle - Math.acos(Math.min(1, raised / Math.hypot(l.ankleY, l.sole.z)))) + foot.lift * 0.35;
      qa.setFromAxisAngle(Y, -l.s * GAIT.toesOutDeg * DEG).multiply(qb.setFromAxisAngle(X, -heel));
      q[l.foot].copy(world.low).invert().multiply(qa);
    }

    // Arms and hands.
    for (let k = 0; k < 2; k += 1) {
      const l = limbs[k];
      const grip = grips ? grips[k] : null;
      const on = grip ? grip.on : 0;
      if (on > 0) {
        shoulder.copy(chest).add(tmp.copy(l.shoulder).applyQuaternion(world.chest));
        qa.copy(world.chest).multiply(q[l.upper]);
        elbow.copy(shoulder).add(tmp.copy(l.dUpper).applyQuaternion(qa));
        qa.multiply(q[l.fore]);
        wrist.copy(elbow).add(tmp.copy(l.dFore).applyQuaternion(qa));
        qa.multiply(q[l.hand]);
        // Elbow: out and down with the hand on the grip, as the pose has it without.
        pole.copy(elbow).sub(tmp.copy(shoulder).add(wrist).multiplyScalar(0.5)).normalize().multiplyScalar(1 - on);
        pole.x += l.s * REACH.elbowOut * on;
        pole.y -= on;
        pole.z += 0.25 * on;
        wrist.lerp(wristOf(grip, l), on);
        world.end.copy(qa).slerp(handQ, on);
        twoBone(elbow, shoulder, wrist, l.dUpper.length(), l.dFore.length(), pole);
        hinge.crossVectors(tmp.copy(elbow).sub(shoulder), turned.copy(wrist).sub(elbow));
        if (hinge.lengthSq() < 1e-8) hinge.copy(X);
        aimQuat(world.limb, l.dUpper, X, tmp, hinge);
        aimQuat(world.low, l.dFore, X, turned, hinge);
        // The forearm takes part of the hand's roll about it.
        qb.copy(world.low).invert().multiply(world.end);
        tmp.copy(l.dFore).normalize();
        const roll = 2 * Math.atan2(qb.x * tmp.x + qb.y * tmp.y + qb.z * tmp.z, qb.w);
        const near = roll > Math.PI ? roll - 2 * Math.PI : roll < -Math.PI ? roll + 2 * Math.PI : roll;
        world.low.multiply(qc.setFromAxisAngle(tmp, near * REACH.forearmTwist));
        q[l.upper].copy(world.chest).invert().multiply(world.limb);
        q[l.fore].copy(world.limb).invert().multiply(world.low);
        q[l.hand].copy(world.low).invert().multiply(world.end);
      }
      const fist = grip ? grip.curl * on : 0;
      for (let j = 0; j < 3; j += 1) q[l.fingers[j]].setFromAxisAngle(l.fingerAxis, (CURL.relaxedDeg[j] + (CURL.fullDeg[j] - CURL.relaxedDeg[j]) * fist) * DEG);
    }
    return { q, pelvis, limbs };
  };
  const l0 = limbs[0].shoulder.length();
  const feet = [{ at: v3(), lift: 0 }, { at: v3(), lift: 0 }];
  const reachOf = (side) => limbs[SIDES.indexOf(side)].dUpper.length() + limbs[SIDES.indexOf(side)].dFore.length();
  return { solve, q, rest, limbs, neckToHead, reachOf, rootY: () => pelvis.y - rest.pelvis.y };
};

/**
 * What the pit crew works on (docs/manager/HUD-PIT.md §11; RF-SIM-12, RF-3D-02, RF-3D-05, RNF-02, RNF-05): the points of
 * the car they touch, measured once per stop on its own model; the loose wheels and front wings, copies of the car's; and
 * where each tool and each hand goes in each pose. Car frame: +x ahead, +z right, y up, origin under the middle of the
 * wheelbase.
 */

import * as THREE from "three";
import { WHEELS } from "../engine/sim/pitStop";
import { PIT_CREW, wheelSide } from "./pitCrew";

const DEG = Math.PI / 180;
const D = PIT_CREW.defaultGeometry;
const v3 = () => new THREE.Vector3();
const quat = () => new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

const lodOf = (object) => object?.children?.find((child) => child.isLOD) || null;
/** The car's drawn models, near to far: the GLB's levels once they show, else the procedural car. */
export const levelsOf = (object) => {
  const lod = lodOf(object);
  return lod && lod.visible && lod.levels.length ? lod.levels.map((level) => level.object) : [object?.userData?.placeholder || object].filter(Boolean);
};
const damageNodesOf = (level, object) => level.userData?.damageNodes || (level === object ? object.userData.damageNodes : null);
/** The pieces that leave with the front wing in one level: the wing and whatever of it hangs elsewhere. */
export const wingNodesOf = (level, object) => {
  const nodes = damageNodesOf(level, object);
  const wing = nodes?.wing?.node;
  if (!wing) return [];
  const inside = (node) => {
    for (let p = node; p; p = p.parent) if (p === wing) return true;
    return false;
  };
  return [wing, ...[nodes.plates?.l, nodes.plates?.r, ...(nodes.flaps || [])].filter((node) => node && !inside(node))];
};

/**
 * The points of the car the crew touches (metres, car frame, the car on the ground):
 * { nut: { fl.. }, hub: { fl.. }, nose, tail, sill: [l, r], flank: [l, r], flap: [l, r], filler, wing: { edgeX, y, half } }.
 * Rays on the lightest level of the model; what they miss falls back to `geometry`.
 */
export const surveyCar = (object, geometry, garageSide = 1) => {
  const g = geometry;
  const mid = (g.frontX + g.rearX) / 2;
  const hub = Object.fromEntries(WHEELS.map((w) => [w, new THREE.Vector3(w[0] === "f" ? g.frontX : g.rearX, g.wheelRadius, wheelSide(w) * g.trackHalf)]));
  const levels = object ? levelsOf(object) : [];
  const root = levels[levels.length - 1] || null;
  const ray = new THREE.Raycaster();
  const from = v3();
  const way = v3();
  const inverse = new THREE.Matrix4();
  if (root) {
    object.updateWorldMatrix(true, true);
    inverse.copy(object.matrixWorld).invert();
    root.traverse((node) => {
      if (node.isMesh && !node.geometry.boundingSphere) node.geometry.computeBoundingSphere();
    });
  }
  const cast = (x, y, z, dx, dy, dz, far) => {
    if (!root) return null;
    ray.set(from.set(x, y, z).applyMatrix4(object.matrixWorld), way.set(dx, dy, dz).transformDirection(object.matrixWorld));
    ray.far = far;
    const hit = ray.intersectObject(root, true).find((h) => h.object.visible && !h.object.isSkinnedMesh);
    return hit ? hit.point.applyMatrix4(inverse) : null;
  };
  const metrics = object?.userData?.asset?.metrics;
  if (metrics?.wheelHubs && metrics.wheelbaseM) {
    WHEELS.forEach((w) => {
      const at = metrics.wheelHubs[`wheel_${w}`];
      if (at) hub[w].set(-at[2] - metrics.wheelbaseM / 2, at[1], at[0]);
    });
  }
  const nut = Object.fromEntries(WHEELS.map((w) => {
    const s = wheelSide(w);
    const h = hub[w];
    const hit = cast(h.x, h.y, s * (Math.abs(h.z) + 0.6), 0, 0, -s, 0.75);
    return [w, hit || new THREE.Vector3(h.x, h.y, h.z + s * D.tyreHalf * 0.6)];
  }));
  const under = (x, y0) => {
    const hit = cast(x, -0.25, 0, 0, 1, 0, 0.9);
    return new THREE.Vector3(x, hit && hit.y > 0.02 ? hit.y : y0, 0);
  };
  const down = (x, z, y0) => {
    const hit = cast(x, 1.6, z, 0, -1, 0, 1.6);
    return hit && hit.y > 0.05 ? hit : new THREE.Vector3(x, y0, z);
  };
  const sided = (make) => [-1, 1].map(make);
  const flank = sided((s) => {
    // The first shoulder of the bodywork coming in from the side, where a hand rests.
    for (let z = g.trackHalf; z > 0.25; z -= 0.06) {
      const hit = cast(mid, 1.6, s * z, 0, -1, 0, 1.25);
      if (hit && hit.y > 0.42) return hit;
    }
    return new THREE.Vector3(mid, 0.62, s * 0.45);
  });
  const sill = sided((s) => cast(mid + 0.3, 0.13, s * 1.4, 0, 0, -s, 1.3) || new THREE.Vector3(mid + 0.3, 0.13, s * g.trackHalf * 0.8));
  const wingNodes = root ? wingNodesOf(root, object) : [];
  const box = new THREE.Box3();
  wingNodes.forEach((node) => node.traverse((mesh) => {
    if (!mesh.isMesh) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    box.union(new THREE.Box3().copy(mesh.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld)));
  }));
  const wing = box.isEmpty() ? null : { edgeX: box.max.x, backX: box.min.x, y: Math.max(0.12, box.min.y + 0.06), half: Math.min(1, Math.max(box.max.z, -box.min.z)) };
  const flapX = g.noseX - 0.3;
  const flap = sided((s) => down(flapX, s * g.wingHalf * 0.55, 0.26));
  return { hub, nut, nose: under(g.noseX - 0.3, 0.2), tail: under(g.tailX + 0.25, 0.2), flank, sill, flap, filler: down(mid - 0.55, garageSide * 0.24, 0.82), wing };
};

/** A copy of nodes of `level` that stands by itself in the car frame, centred on `centre`. */
const detach = (object, nodes, centre) => {
  const out = new THREE.Group();
  const inverse = new THREE.Matrix4().copy(object.matrixWorld).invert();
  nodes.forEach((node) => {
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    holder.matrix.makeTranslation(-centre.x, -centre.y, -centre.z).multiply(inverse).multiply(node.parent.matrixWorld);
    const copy = node.clone(true);
    holder.add(copy);
    out.add(holder);
  });
  return out;
};

/** Copies of the car's four wheels (six on the P34) as fitted now: [{ wheel, group, hub }], from level `near`. */
export const copyWheels = (object, wheels, near = 0) => {
  object.updateWorldMatrix(true, true);
  const inverse = new THREE.Matrix4().copy(object.matrixWorld).invert();
  const levels = levelsOf(object);
  const level = levels[Math.min(near, levels.length - 1)];
  const inLevel = (node) => {
    for (let p = node; p; p = p.parent) if (p === level) return true;
    return false;
  };
  return wheels.filter((w) => inLevel(w.node)).map((w) => {
    const hub = w.hub ? w.hub.clone() : w.node.getWorldPosition(v3()).applyMatrix4(inverse);
    return { wheel: w.wheel, hub, group: detach(object, [w.node], hub) };
  });
};
/** A copy of the car's front wing as it is now, at its own place in the car frame; null without one. */
export const copyWing = (object, near = 0) => {
  object.updateWorldMatrix(true, true);
  const levels = levelsOf(object);
  const nodes = wingNodesOf(levels[Math.min(near, levels.length - 1)], object);
  return nodes.length ? detach(object, nodes, new THREE.Vector3()) : null;
};

// ------------------------------------------------------------------ tools

/** The tools of a member: [{ id, spec, points }] (pit-crew.json tools, `look.*` and `rig.*` names resolved). */
export const toolsOf = (kind, layout) => (PIT_CREW.tools[kind] || []).map((spec) => {
  const [table, name] = spec.tool.split(".");
  const id = table === "look" ? layout.look[name] : table === "rig" ? layout.refuelTools[name] : spec.tool;
  return { id, spec, points: PIT_CREW.toolPoints[id] };
});

const memberQ = quat();
const euler = new THREE.Euler();
const tip = v3();
const dir = v3();
const q1 = quat();
/** Point the tool's -Z along `dir` (car frame), upright. */
const facing = (out, d) => {
  out.setFromAxisAngle(UP, Math.atan2(-d.x, -d.z));
  const pitch = Math.asin(Math.max(-1, Math.min(1, d.y / (d.length() || 1))));
  return pitch ? out.multiply(q1.setFromAxisAngle(RIGHT, pitch)) : out;
};
const PITCH_IN = Math.sin(-34 * DEG);

/** Where a tool is in one pose: fills `pos` and `rot` (car frame). `car` = { survey, lift }. */
const placeTool = (tool, place, m, car, pos, rot) => {
  memberQ.setFromAxisAngle(UP, -Math.PI / 2 - m.yaw);
  if (place.at === "member") {
    rot.copy(memberQ).multiply(q1.setFromEuler(euler.set(place.rotDeg[0] * DEG, place.rotDeg[1] * DEG, place.rotDeg[2] * DEG)));
    pos.fromArray(place.pos).applyQuaternion(memberQ);
    pos.x += m.x;
    pos.z += m.z;
    return;
  }
  const s = m.side || 1;
  const { survey } = car;
  if (place.at === "nut") {
    facing(rot, dir.set(0, 0, -s));
    pos.copy(survey.nut[m.wheel]);
    pos.y += car.lift;
    pos.z += s * car.out[m.wheel];
  } else if (place.at === "filler") {
    // Pushed down into the car from where he stands.
    dir.set(survey.filler.x - m.x, 0, survey.filler.z - m.z).normalize().multiplyScalar(Math.sqrt(1 - PITCH_IN * PITCH_IN)).setY(PITCH_IN);
    facing(rot, dir);
    pos.copy(survey.filler);
    pos.y += car.lift;
  } else {
    const pad = place.at === "sill" ? survey.sill[s < 0 ? 0 : 1] : survey[place.at];
    if (place.at === "sill") dir.set(0, 0, -s);
    else dir.set(pad.x - m.x, 0, pad.z - m.z);
    facing(rot, dir);
    pos.set(pad.x, 0, pad.z);
    tip.fromArray(tool.points.tip).applyQuaternion(rot);
    pos.x -= tip.x;
    pos.z -= tip.z;
    return;
  }
  pos.sub(tip.fromArray(tool.points.tip).applyQuaternion(rot));
};

const posB = v3();
const rotB = quat();
/** Pose a tool for a member's two poses: writes `tool.pos`, `tool.rot` and `tool.lever` (radians). */
export const poseTool = (tool, m, car) => {
  const { poses } = tool.spec;
  const a = poses[m.poseA];
  const b = poses[m.poseB] || a;
  if (!a) return;
  placeTool(tool, a, m, car, tool.pos, tool.rot);
  if (m.w > 0 && b !== a) {
    placeTool(tool, b, m, car, posB, rotB);
    tool.pos.lerp(posB, m.w);
    tool.rot.slerp(rotB, m.w);
  }
  tool.lever = ((a.leverDeg || 0) * (1 - m.w) + (b.leverDeg || 0) * m.w) * DEG;
};

// ------------------------------------------------------------------ hands

const inverse = quat();
const point = v3();
/** Car frame to the member's own. */
const toMember = (out, m) => {
  out.x -= m.x;
  out.z -= m.z;
  return out.applyQuaternion(inverse);
};
const SIDE_KEYS = ["L", "R"];
const HAND_POSES = PIT_CREW.hands;

const setGrip = (grip, on, x, y, z, axis, palm, curl) => {
  grip.on = on;
  grip.at.set(x, y, z);
  grip.axis.fromArray(axis);
  grip.palm.fromArray(palm);
  grip.curl = curl;
};
const UPWARD = [0, 1, 0];
const DOWNWARD = [0, -1, 0];
const FLAT = [[-1, 0, 0], [1, 0, 0]];
const UNDER = [[1, 0, 0], [-1, 0, 0]];
const INWARD = [[1, 0, 0], [-1, 0, 0]];
const BACK = [0, 0, 1];
const centre = v3();

/**
 * What the two hands of a member hold now: fills `grips` ([left, right], three/pitCrewBody.js createGrip) in the member's
 * frame. `tools` posed already; `held` = { wheelAt(m, pose, out), hose } from the rig.
 */
export const gripsInto = (grips, m, tools, car, held) => {
  inverse.setFromAxisAngle(UP, Math.PI / 2 + m.yaw);
  grips[0].on = 0;
  grips[1].on = 0;
  for (let k = 0; k < tools.length; k += 1) {
    const tool = tools[k];
    const { grips: points } = tool.points;
    if (!points || !tool.object) continue;
    const { poses } = tool.spec;
    for (let h = 0; h < 2; h += 1) {
      const spec = points[SIDE_KEYS[h]];
      if (!spec) continue;
      const has = (pose) => (pose && !(pose.free && pose.free.includes(SIDE_KEYS[h])) ? 1 : 0);
      const on = has(poses[m.poseA]) * (1 - m.w) + has(poses[m.poseB]) * m.w;
      if (on <= 0) continue;
      const grip = grips[h];
      grip.on = on;
      grip.curl = spec.curl;
      grip.at.fromArray(spec.at);
      grip.axis.fromArray(spec.axis);
      grip.palm.fromArray(spec.palm);
      if (tool.lever && tool.points.pivot) {
        point.fromArray(tool.points.pivot);
        grip.at.sub(point).applyAxisAngle(RIGHT, tool.lever).add(point);
        grip.axis.applyAxisAngle(RIGHT, tool.lever);
        grip.palm.applyAxisAngle(RIGHT, tool.lever);
      }
      toMember(grip.at.applyQuaternion(tool.rot).add(tool.pos), m);
      grip.axis.applyQuaternion(tool.rot).applyQuaternion(inverse);
      grip.palm.applyQuaternion(tool.rot).applyQuaternion(inverse);
    }
  }
  const table = HAND_POSES[m.kind];
  if (!table) return grips;
  const a = table[m.poseA];
  const b = table[m.poseB];
  const what = m.w > 0.5 ? b || a : a || b;
  if (!what) return grips;
  const on = (a ? 1 - m.w : 0) + (b ? m.w : 0);
  const { survey } = car;
  const s = m.side < 0 ? 0 : 1;
  for (let h = 0; h < 2; h += 1) {
    const sign = h ? 1 : -1;
    if (what === "wheel") {
      const r = held.wheelAt(m, centre);
      if (!r) return grips;
      point.copy(centre);
      toMember(point, m);
      // On the tread, either side, a little below the middle and on the half nearer to him.
      setGrip(grips[h], on, point.x + sign * r * 0.985, point.y - r * 0.17, point.z + 0.05, DOWNWARD, INWARD[h], 0.3);
    } else if (what === "wing") {
      if (!held.wingAt(m, centre)) return grips;
      point.set(centre.x, centre.y, m.z);
      toMember(point, m);
      setGrip(grips[h], on, sign * PIT_CREW.wingSwap.gripM, point.y, point.z - 0.03, UNDER[h], UPWARD, 0.8);
    } else if (what === "flap") {
      point.copy(survey.flap[s]);
      point.y += car.lift + 0.02;
      toMember(point, m);
      setGrip(grips[h], on, point.x + sign * 0.07, point.y, point.z, FLAT[h], DOWNWARD, 0.7);
    } else if (what === "flank") {
      point.copy(survey.flank[s]);
      point.y += car.lift + 0.015;
      toMember(point, m);
      setGrip(grips[h], on, point.x + sign * 0.2, point.y, point.z, FLAT[h], DOWNWARD, 0.1);
    } else if (what === "hose" && held.hose) {
      point.copy(held.hose[h ? "back" : "front"]);
      toMember(point, m);
      setGrip(grips[h], on, point.x, point.y, point.z, BACK, INWARD[h], 1);
    }
  }
  return grips;
};

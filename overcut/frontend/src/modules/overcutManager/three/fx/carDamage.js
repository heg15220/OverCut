/**
 * Damage drawn on a car (INCIDENTS INC-5 §5; RF-DEV-08, RF-3D-02, RF-3D-05, RNF-02, RNF-07).
 *
 * The engine's per-piece damage (§3.1 `damage`: frontWing 0-3, rearWing 0-3, floor 0-2, susp[fl,fr,rl,rr] 0-2,
 * puncture[fl,fr,rl,rr]; 0 ok, 1 light, 2 heavy, 3 lost - RF-DEV-08's perfect / light / heavy / destroyed) as the view
 * shows it, on the GLB (the pipeline's `front_wing` node and its endplates `front_wing_ep_l/_r`, data/car-frontwing.json;
 * never split on a no-derivatives model, three/assets/carFlaps.js noDerivatives) and on the procedural car (its own
 * front-wing group, three/carModel.js) alike:
 *   front wing 1 (light) - one endplate gone (the side seeded by the car); 2 (heavy) - the wing hangs tilted on its
 *   mounting, one side towards the asphalt; 3 (lost) - hidden (the falling copy is debris, three/fx/debris.js);
 *   suspension 2 (broken) - the wheel leans in camber and drops, the body sags on that corner (bodyRoll / bodyPitch);
 *   1 (bent) - a small camber; puncture - the wheel sinks onto its rim (the tyre flattened into the road) and the rim
 *   strikes sparks (three/fx/sparks.js rim bursts, from Race3D).
 * Angles and drops in view-look.json fx.damage (RNF-07). Pure apart from `applyDamage`, which touches only the nodes
 * it is given and never allocates (RNF-02).
 */

import LOOK from "../../data/balance/view-look.json";
import { hash01, seedFor } from "../rain/seeded";

export const DAMAGE = LOOK.fx.damage;
export const WHEEL_KEYS = ["fl", "fr", "rl", "rr"];
const DEG = Math.PI / 180;

const level = (value, max) => (Number.isFinite(value) ? Math.max(0, Math.min(max, Math.round(value))) : 0);

/** A comparable key of a damage object (the view repaints only when it changes). */
export const damageKeyOf = (damage) => {
  if (!damage) return "";
  const susp = Array.isArray(damage.susp) ? damage.susp.map((v) => level(v, 2)).join("") : "0000";
  const punc = Array.isArray(damage.puncture) ? damage.puncture.map((v) => (v ? 1 : 0)).join("") : "0000";
  return `${level(damage.frontWing, 3)}${level(damage.rearWing, 3)}${level(damage.floor, 2)}${susp}${punc}`;
};

/**
 * The look of `damage` for car `key` (pure): { key, wing: { state, plate: "l"|"r"|null, roll, pitch, drop, hidden },
 * wheels: { fl: { camber, drop, squash } ... }, bodyRoll, bodyPitch, rimSparks: ["fl", ...] }.
 * Signs: camber + leans the wheel's top outwards; bodyRoll + lowers the right side; bodyPitch + lifts the nose.
 */
export const damageLookOf = (damage, key = "", cfg = DAMAGE) => {
  const out = { key: damageKeyOf(damage), wing: { state: 0, plate: null, roll: 0, pitch: 0, drop: 0, hidden: false }, wheels: {}, bodyRoll: 0, bodyPitch: 0, rimSparks: [] };
  WHEEL_KEYS.forEach((w) => {
    out.wheels[w] = { camber: 0, drop: 0, squash: 1 };
  });
  if (!damage) return out;
  const side = hash01(seedFor("damage-side", key), 0) < 0.5 ? -1 : 1;
  const fw = level(damage.frontWing, 3);
  out.wing.state = fw;
  if (fw >= 1) out.wing.plate = side < 0 ? "l" : "r";
  if (fw === 2) {
    out.wing.roll = side * cfg.frontWing.tiltRollDeg * DEG;
    out.wing.pitch = -cfg.frontWing.tiltPitchDeg * DEG;
    out.wing.drop = cfg.frontWing.dropM;
  }
  if (fw >= 3) out.wing.hidden = true;
  const susp = Array.isArray(damage.susp) ? damage.susp : [];
  const punct = Array.isArray(damage.puncture) ? damage.puncture : [];
  WHEEL_KEYS.forEach((w, i) => {
    const s = level(susp[i], 2);
    const wheel = out.wheels[w];
    if (s > 0) {
      wheel.camber = cfg.suspension.camberDeg[s - 1] * DEG;
      wheel.drop = cfg.suspension.dropM[s - 1];
      if (s === 2) {
        const right = w[1] === "r" ? 1 : -1;
        const front = w[0] === "f" ? 1 : -1;
        out.bodyRoll += right * cfg.suspension.bodyRollDeg * DEG;
        out.bodyPitch -= front * cfg.suspension.bodyPitchDeg * DEG;
      }
    }
    if (punct[i]) {
      wheel.drop += cfg.puncture.dropM;
      wheel.squash = cfg.puncture.squash;
      out.rimSparks.push(w);
    }
  });
  return out;
};

/**
 * Apply a look to a car's damage nodes (pure on the nodes, no allocation):
 *   nodes = { wing: { node, rest: { px, py, pz, qx, qy, qz, qw } } | null, plates: { l: Object3D, r: Object3D },
 *             flaps: [Object3D] (front flaps that go with the wing), wheels: { fl: { node, axis, side, applied } },
 *             frame: "glb" | "car" }
 * In the GLB frame the wheel's camber is a turn about the car's forward axis (Z, node order YZX: outside the spin
 * about X); in the procedural car frame about +X (its forward axis) on the wheel pivot.
 */
export const applyDamage = (nodes, look) => {
  if (!nodes || !look) return;
  const wing = nodes.wing;
  if (wing && wing.node) {
    const n = wing.node;
    n.visible = !look.wing.hidden;
    n.position.set(wing.rest.px, wing.rest.py - look.wing.drop, wing.rest.pz);
    n.quaternion.set(wing.rest.qx, wing.rest.qy, wing.rest.qz, wing.rest.qw);
    if (look.wing.roll || look.wing.pitch) {
      // Roll about the car's forward axis, pitch about its lateral axis, in the node's parent frame.
      if (nodes.frame === "glb") {
        n.rotation.z += look.wing.roll;
        n.rotation.x += look.wing.pitch;
      } else {
        n.rotation.x += look.wing.roll;
        n.rotation.z += look.wing.pitch;
      }
    }
  }
  if (nodes.plates) {
    if (nodes.plates.l) nodes.plates.l.visible = look.wing.plate !== "l";
    if (nodes.plates.r) nodes.plates.r.visible = look.wing.plate !== "r";
  }
  if (nodes.flaps) for (let k = 0; k < nodes.flaps.length; k += 1) nodes.flaps[k].visible = !look.wing.hidden;
  if (nodes.wheels) {
    for (let k = 0; k < WHEEL_KEYS.length; k += 1) {
      const w = nodes.wheels[WHEEL_KEYS[k]];
      if (!w || !w.node) continue;
      const shape = look.wheels[WHEEL_KEYS[k]];
      const node = w.node;
      const delta = shape.drop - (w.applied || 0);
      if (delta) {
        node.position.y -= delta;
        if (w.carrier) w.carrier.position.y -= delta;
        w.applied = shape.drop;
      }
      if (nodes.frame === "glb") {
        node.rotation.order = "YZX";
        node.rotation.z = -w.side * shape.camber;
        if (w.carrier) w.carrier.rotation.z = node.rotation.z;
      } else {
        node.rotation.x = w.side * shape.camber;
        node.scale.set(shape.squash, shape.squash, 1);
      }
    }
  }
};

/** The rest transform of a node, for applyDamage. */
export const restOf = (node) => ({ px: node.position.x, py: node.position.y, pz: node.position.z, qx: node.quaternion.x, qy: node.quaternion.y, qz: node.quaternion.z, qw: node.quaternion.w });

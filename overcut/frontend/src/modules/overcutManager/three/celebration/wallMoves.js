/**
 * How the people on the pit wall move for the flag (RF-3D-04, RNF-05, RNF-07; data/balance/celebration.json wall): bent over
 * the rail with their arms down to the car, punching, reaching out, filming, waving the chequered flag. In a person's own
 * frame: X to the right, Y up from the feet, -Z to the track, the rail at `railY` in front of the hips. Pure.
 */
import * as THREE from "three";
import { CELEBRATION } from "../../engine/celebration";
import { POSE_BONES } from "../pitCrewBody";

const CFG = CELEBRATION.wall;
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const X = new THREE.Vector3(1, 0, 0);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;

/** A body bent forward by `total` degrees from hips, waist and chest, its feet where they were. */
const bent = (total) => {
  const [hips, waist, chest] = CFG.bendShare;
  const q = Object.fromEntries(POSE_BONES.map((bone) => [bone, new THREE.Quaternion()]));
  q.pelvis.setFromAxisAngle(X, -total * hips * DEG);
  q.spine.setFromAxisAngle(X, -total * waist * DEG);
  q.chest.setFromAxisAngle(X, -total * chest * DEG);
  ["L", "R"].forEach((side) => q[`thigh.${side}`].copy(q.pelvis).invert());
  return { rootY: 0, q };
};
export const UPRIGHT = bent(CFG.uprightDeg);
export const OVER = bent(CFG.overDeg);

/** 0..1 of a punch: up fast, held, down slowly (never a plain sine: an arm that celebrates has a beat). */
export const punch = (x) => {
  const p = x - Math.floor(x);
  if (p < 0.22) return Math.sin((p / 0.22) * Math.PI * 0.5);
  if (p < 0.38) return 1;
  return 0.5 + 0.5 * Math.cos(((p - 0.38) / 0.62) * Math.PI);
};

const hand = (at, fingers, palm, curl) => ({ on: 1, at, fingers, palm, curl });

/** The pole of the chequered flag at `t`: a wide swing to and fro with a turn of the wrist at each end. */
export const poleAt = (t) => {
  const F = CFG.flag;
  const a = F.swingDeg * DEG * Math.sin(TAU * F.swingHz * t);
  const reach = F.reachOut + 0.22 * Math.sin(2 * TAU * F.swingHz * t);
  const speed = Math.cos(TAU * F.swingHz * t);
  return { dir: new THREE.Vector3(Math.sin(a), Math.cos(a), -reach).normalize(), speed, side: Math.sin(TAU * F.swingHz * t) };
};

/**
 * What somebody of `kind` does `t` seconds into it (`beat` = their own rhythm, `seed` 0..1): { bend (0 upright, 1 over the
 * rail), hands: [left, right], head (degrees up), hop (m), sway (degrees) }.
 */
export const wallMove = (kind, t, { beat = 1, seed = 0, railY = CFG.railY } = {}) => {
  const x = t * beat + seed * 3;
  const rail = (k) => hand([(k ? 1 : -1) * 0.3, railY + 0.02, -CFG.railAheadM - 0.02], [0, -0.2, -1], [0, -1, 0], 0.75);
  const s = (k) => (k ? 1 : -1);
  const bob = Math.sin(TAU * x * 1.1);
  switch (kind) {
    // Folded over the rail, both arms down to the car, the fists going one after the other.
    case "hang": {
      const arm = (k) => {
        const p = punch(x * 2 + (k ? 0.5 : 0));
        return hand([s(k) * (0.24 + 0.06 * p), railY - 0.36 + 0.34 * p, -0.72 - 0.16 * p], [s(k) * 0.1, -1 + 0.75 * p, -0.55 - 0.3 * p], [-s(k), 0, 0], 1);
      };
      return { bend: 0.93 + 0.07 * bob, hands: [arm(0), arm(1)], head: 34, hop: 0, sway: 5 * Math.sin(TAU * x * 0.5) };
    }
    // One arm stretched out as far as it goes, the hand open; the other one holds on.
    case "reach": {
      const k = seed > 0.5 ? 1 : 0;
      const p = punch(x * 1.5);
      const out = hand([s(k) * (0.2 + 0.12 * Math.sin(TAU * x * 0.75)), railY - 0.02 + 0.16 * p, -1.04], [0, -0.15 + 0.4 * p, -1], [0, -1, 0], 0.05);
      const hands = [rail(0), rail(1)];
      hands[k] = out;
      return { bend: 0.84 + 0.05 * bob, hands, head: 26, hop: 0, sway: s(k) * -8 };
    }
    // A fist from over the head down at the track, again and again.
    case "punch": {
      const k = seed > 0.4 ? 1 : 0;
      const p = punch(x * 1.9);
      const hands = [rail(0), rail(1)];
      hands[k] = hand([s(k) * 0.32, mix(railY + 0.22, railY + 0.86, p), mix(-0.78, -0.3, p)], [0, mix(0.2, 1, p), mix(-1, -0.2, p)], [-s(k), 0, 0], 1);
      return { bend: 0.48 - 0.24 * p, hands, head: 14, hop: 0.02 * p, sway: s(k) * -6 * p };
    }
    // Both arms up, shouting, on the toes.
    case "up": {
      const p = punch(x * 1.7);
      const arm = (k) => hand([s(k) * (0.4 + 0.05 * p), railY + 0.72 + 0.16 * p, -0.2], [s(k) * 0.2, 1, -0.1], [-s(k) * 0.5, 0, -1], seed > 0.5 ? 1 : 0.1);
      return { bend: 0.1 + 0.14 * (1 - p), hands: [arm(0), arm(1)], head: 12, hop: 0.07 * p, sway: 4 * Math.sin(TAU * x * 0.4) };
    }
    case "clap": {
      const gap = 0.02 + 0.09 * (1 + Math.sin(TAU * x * 2.6));
      const arm = (k) => hand([s(k) * gap, railY + 0.34, -0.62], [0, 0.55, -0.85], [-s(k), 0, 0], 0.05);
      return { bend: 0.4 + 0.05 * bob, hands: [arm(0), arm(1)], head: 12, hop: 0, sway: 3 * bob };
    }
    // Filming it with a phone or shooting it with a camera held to the eye.
    case "film":
    case "photo": {
      const eye = kind === "photo";
      const y = railY + (eye ? 0.55 : 0.5) + 0.006 * Math.sin(TAU * x * 0.7);
      const z = eye ? -0.36 : -0.56;
      return {
        bend: eye ? 0.14 : 0.32, head: eye ? 4 : 10, hop: 0, sway: 0,
        hands: [hand([-0.05, y - (eye ? 0.07 : 0), z - (eye ? 0.14 : 0)], [0.3, 0.6, -0.8], [1, 0.4, 0], 0.55), hand([0.09, y, z], [-0.2, 0.7, -0.7], [-1, 0, 0], 0.6)],
        camera: { at: [0.02, y + 0.03, z - 0.06], kind },
      };
    }
    // The marshal at the line, out over the rail with the chequered flag.
    case "flag": {
      const { dir, side } = poleAt(t);
      const at = [0.3 + 0.2 * side, railY + 0.62 - 0.08 * Math.abs(side), -0.74];
      return { bend: 0.42 + 0.06 * side, hands: [rail(0), { on: 1, at, axis: dir.clone().negate(), palm: [-1, 0, -0.3], curl: 1 }], head: 10, hop: 0, sway: -5 * side, pole: { at, dir } };
    }
    // Before the car comes: on the rail, looking up the road, unable to keep still.
    default:
      return { bend: 0.36 + 0.05 * Math.sin(TAU * x * 0.35), hands: [seed > 0.7 ? hand([-0.12, railY + 0.52, -0.34], [0.4, 1, 0], [0.5, 0, 1], 0.5) : rail(0), rail(1)], head: 10, hop: 0.012 * Math.max(0, bob), sway: 3 * Math.sin(TAU * x * 0.3) };
  }
};

/**
 * What each one does with their car `ahead` metres short of them (negative: gone by) and the team's car `past` seconds past
 * the line (undefined: not there yet). `order` = place along the rail.
 */
export const wallPlan = ({ role, ahead, order, seed }) => {
  if (role !== "team") return role;
  if (ahead > CFG.wakeM) return "wait";
  if (ahead > -CFG.partyM) return CFG.acts[order % CFG.acts.length];
  return CFG.after[Math.floor(seed * 97 + order) % CFG.after.length];
};

/** Degrees to look and turn towards something at `x`, `z` in the person's own frame: { body, head }. */
export const lookTo = (x, z) => {
  const angle = clamp(Math.atan2(x, -z) / DEG, -100, 100);
  const body = clamp(angle * 0.4, -CFG.turnDeg, CFG.turnDeg);
  return { body, head: clamp(angle - body, -CFG.headTurnDeg, CFG.headTurnDeg) };
};

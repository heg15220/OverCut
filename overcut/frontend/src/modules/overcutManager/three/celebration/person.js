/**
 * Somebody on the pit wall (RF-3D-02, RF-3D-04, RF-CAR-06, RF-FIN-05, RNF-02): the crew's figure in the team's overalls, or
 * in plain clothes, on its solved skeleton (three/pitCrewBody.js). No face or feature of a real person.
 */
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import CREW_ASSETS from "../../data/pit-crew-assets.json";
import { CELEBRATION } from "../../engine/celebration";
import PIT_CREW from "../../data/balance/pit-crew.json";
import { createBodySolver, createGrip, EXTRA_BONES, FIGURE_BONES } from "../pitCrewBody";
import { boneNodeName, crewAssetUrl, crewCacheFamily } from "../pitCrewRig";
import { dressCrew, steady, teamKitOf } from "../crewLook";
import { loadGltfUrl } from "../assets/loader";
import { OVER, UPRIGHT, wallMove } from "./wallMoves";

const CFG = CELEBRATION.wall;
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const DEG = Math.PI / 180;

/** The crew's figure as { near, far } scenes and its solver; null levels when the files are not there. */
export const loadPeople = (renderer, manifest = CREW_ASSETS, load = loadGltfUrl) => {
  const family = crewCacheFamily(manifest);
  const one = (name) => {
    const file = manifest?.figure?.lod?.find((lod) => lod.name === name)?.file;
    return file ? Promise.resolve().then(() => load(crewAssetUrl(file, manifest), renderer, { family, label: file })).then((gltf) => gltf.scene).catch(() => null) : Promise.resolve(null);
  };
  return Promise.all([one("lod1"), one("lod2")]).then(([near, far]) => ({ near: near || far, far: far || near, solver: manifest?.figure?.joints ? createBodySolver(manifest.figure) : null }));
};

const plainClothes = (key) => {
  const list = CFG.plainClothes;
  const color = list[Math.floor(steady(`${key}|coat`) * list.length) % list.length];
  return { color, color2: CFG.plainTrim, teamId: `plain-${color}`, teamName: "" };
};

const goal = { at: new THREE.Vector3(), axis: new THREE.Vector3(), palm: new THREE.Vector3() };

/** `entry` = the team's car ({ color, color2, teamRef, teamId, brand, teamName }) or null for plain clothes; `key` a steady id. */
export const createPerson = ({ key, entry = null, people, year, near = true, cap = false }) => {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const look = entry || plainClothes(key);
  const kit = { brand: look.brand || teamKitOf({ color: look.color, color2: look.color2, teamId: look.teamId, teamRef: look.teamRef, teamName: look.teamName || look.name }), year, short: entry?.short || "", name: entry?.teamName || entry?.name || "" };
  const source = near ? people.near : people.far;
  const owned = [];
  let bones = null;
  if (source) {
    const figure = cloneSkinned(source);
    const { skin: tones } = PIT_CREW.tint;
    const skin = tones[Math.floor(steady(`${key}|skin`) * tones.length) % tones.length];
    const pick = steady(`${key}|head`);
    const gloved = entry && steady(`${key}|gloves`) < CFG.glovedShare;
    dressCrew(figure, kit, { head: cap && pick < CFG.capShare ? "cap" : "bare", ears: entry ? pick > 1 - CFG.earsShare : false }, key, { skin, ...(gloved ? {} : { gloves: skin }) });
    const found = FIGURE_BONES.map((name) => figure.getObjectByName(boneNodeName(name)) || null);
    bones = found.slice(0, FIGURE_BONES.length - EXTRA_BONES.length).every(Boolean) ? found : null;
    body.add(figure);
  } else {
    const material = new THREE.MeshStandardMaterial({ color: kit.brand.colors.primary, roughness: 0.7 });
    const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.05, 4, 10), material);
    trunk.position.y = 0.75;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), material);
    head.position.y = 1.62;
    body.add(trunk, head);
    owned.push(material, trunk.geometry, head.geometry);
  }
  const seed = steady(`${key}|seed`);
  const beat = 0.88 + 0.26 * steady(`${key}|beat`);
  body.scale.setScalar(0.96 + 0.08 * steady(`${key}|tall`));
  const grips = [createGrip(), createGrip()];
  const now = { bend: 0.3, head: 0, hop: 0, sway: 0, body: 0, turn: 0, started: false };
  const turn = new THREE.Quaternion();
  const job = { a: UPRIGHT, b: OVER, w: 0, grips };
  /** Ease a grip to what the move asks for: a hand goes from one thing to the next, it never jumps. */
  const ease = (grip, side, want, k) => {
    goal.at.fromArray(want.at);
    goal.palm.fromArray(want.palm).normalize();
    if (want.axis) goal.axis.copy(want.axis).normalize();
    else goal.axis.fromArray(want.fingers).normalize().cross(goal.palm).multiplyScalar(side === 0 ? 1 : -1).normalize();
    goal.palm.addScaledVector(goal.axis, -goal.palm.dot(goal.axis)).normalize();
    grip.at.lerp(goal.at, k);
    grip.axis.lerp(goal.axis, k);
    if (grip.axis.lengthSq() < 1e-4) grip.axis.copy(goal.axis);
    grip.axis.normalize();
    grip.palm.lerp(goal.palm, k).addScaledVector(grip.axis, -grip.palm.dot(grip.axis));
    if (grip.palm.lengthSq() < 1e-4) grip.palm.copy(goal.palm);
    grip.palm.normalize();
    grip.curl += (want.curl - grip.curl) * k;
    grip.on = 1;
  };
  return {
    root,
    seed,
    /** Pose them doing `kind` at `t` (s), looking `gaze` = { body, head } (degrees, + to their right). Returns the move. */
    update(kind, t, dt, gaze) {
      const move = wallMove(kind, t, { beat: kind === "flag" ? 1 : beat, seed });
      const k = now.started ? 1 - Math.exp(-CFG.easeRate * dt) : 1;
      // The flag's hand stays on its pole.
      move.hands.forEach((want, side) => ease(grips[side], side, want, move.pole && side === 1 ? 1 : k));
      const slow = now.started ? 1 - Math.exp(-CFG.easeRate * 0.6 * dt) : 1;
      now.bend += (move.bend - now.bend) * slow;
      now.head += (move.head - now.head) * slow;
      now.sway += (move.sway - now.sway) * slow;
      now.hop += (move.hop - now.hop) * k;
      now.body += (gaze.body - now.body) * slow;
      now.turn += (gaze.head - now.turn) * slow;
      now.started = true;
      body.rotation.y = -now.body * DEG;
      body.position.y = now.hop;
      if (!bones || !people.solver) return move;
      job.w = Math.min(1, Math.max(0, now.bend));
      const { q } = people.solver.solve(job);
      q.spine.multiply(turn.setFromAxisAngle(Z, -now.sway * DEG));
      q.head.multiply(turn.setFromAxisAngle(Y, -now.turn * DEG)).multiply(turn.setFromAxisAngle(X, now.head * DEG));
      for (let b = 0; b < FIGURE_BONES.length; b += 1) if (bones[b]) bones[b].quaternion.copy(q[FIGURE_BONES[b]]);
      body.position.y += people.solver.rootY() * body.scale.y;
      return move;
    },
    dispose() {
      owned.forEach((item) => item.dispose());
    },
  };
};

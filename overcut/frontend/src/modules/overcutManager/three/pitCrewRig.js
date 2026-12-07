/**
 * HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7 pre-commit 2): the pit crew of the race view behind one hook,
 * `pitCrewRig.update(entry, pose, stopPlan, ctx)`, called by three/Race3D.js once per car and frame. RF-SIM-12,
 * RF-3D-02, RNF-02.
 *
 * HP-0 moves here, unchanged, what Race3D drew inline: a dozen capsule figures in team colours around a car stopped
 * in its box during the race - and, for the car on air, already waiting in the box `crewLeadSec` before it arrives
 * (CAM-3, broadcast.json sequences.pitStop) - and no wheel or jack movement. HP-5 fills this module (roles and poses
 * from data/balance/pit-crew.json on the engine's stop clock `stopT` and plan `stopPlan`, the capsules as the
 * fallback, §6.2) without touching Race3D.js.
 *
 * `stopPlan` is the engine's plan of the stop (raceSession car patch `stopPlan`, HP-0 §7), null outside a stop.
 */

import * as THREE from "three";
import { own } from "./fx/strays";
import { boxPointOf, etaToBox } from "../components/director/pitSequence";
import broadcast from "../data/balance/broadcast.json";

const CREW_LEAD_SEC = broadcast.sequences.pitStop.crewLeadSec;

/** A pit crew: a dozen figures in team colours around a stopped car. */
const buildCrew = (color) => {
  const group = own(new THREE.Group(), "crew");
  const suit = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
  const helmet = new THREE.MeshStandardMaterial({ color: "#f3f1e9", roughness: 0.4 });
  const spots = [[1.9, 1.2], [1.9, -1.2], [-1.6, 1.25], [-1.6, -1.25], [2.4, 1.6], [2.4, -1.6], [-2.1, 1.65], [-2.1, -1.65], [3.4, 0], [-3.1, 0], [0.6, 1.5], [0.6, -1.5]];
  spots.forEach(([x, z]) => {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.62, 4, 8), suit);
    body.position.set(x, 0.52, z);
    body.rotation.z = (x > 0 ? -1 : 1) * 0.35;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), helmet);
    head.position.set(x * 0.94, 1.0, z);
    group.add(body, head);
  });
  return group;
};

/**
 * The race's pit-crew rig on `scene`: one crew per car, built the first time the car needs it.
 *
 *   update(entry, pose, stopPlan, ctx)  ctx = { car, focusId, x, z, ground }: Race3D's per-car record, the pose this
 *                                       frame, the engine's stop plan (or null), and where the car is drawn.
 *   crews                               the Map car id → crew group (for tests and the director).
 */
export const createPitCrewRig = (scene) => {
  const crews = new Map();
  const update = (entry, pose, stopPlan, { car, focusId, x, z, ground }) => {
    let crew = crews.get(car.id);
    const waiting = !pose.stopped && car.id === focusId && etaToBox(pose) <= CREW_LEAD_SEC ? boxPointOf(pose) : null;
    if ((pose.stopped && !pose.garage) || waiting) {
      if (!crew) {
        crew = buildCrew(car.color);
        crews.set(car.id, crew);
        if (scene) scene.add(crew);
      }
      crew.visible = true;
      if (waiting) crew.position.set(waiting.x, ground, waiting.y);
      else crew.position.set(x, ground, z);
      crew.rotation.y = -(waiting ? waiting.heading : pose.heading);
    } else if (crew) crew.visible = false;
    return crew || null;
  };
  return { update, crews };
};

export default createPitCrewRig;

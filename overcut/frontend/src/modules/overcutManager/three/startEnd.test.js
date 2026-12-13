/**
 * The head-on start shot (docs/manager/validation/circuits/start-procedure.md §3; RF-3D-04, RF-SIM-10, RNF-07): from
 * the lights until lights out the camera stands fixed at the end of the start straight, ahead of the grid and looking
 * back at it, with a long lens that puts the start lights at the top of the picture and the two front-row cars below
 * them. Placement and lens from each circuit's grid and gantry geometry (three/cameras.js startEndPlacement,
 * scriptShot "startEnd"), distances and margins from broadcast.json scriptRig.cams startEnd.
 */

import * as THREE from "three";
import broadcast from "../data/balance/broadcast.json";
import { circuitFor } from "../engine/venue";
import { gridSlotOf, positionAt, startLineShareOf } from "../engine/trackData";
import { poseAt } from "../engine/trackGeometry";
import { gantryCorrection, gantryDropFor, gantryLightPoints, gantryShiftFor, gantryShiftOf, scriptShot, setGantryShift, startEndPlacement } from "./cameras";
import { lensZoomOf } from "./assets/assetCar";

const CAM = broadcast.scriptRig.cams.find((cam) => cam.id === "startEnd");
const circuits = [
  ["Melbourne 2013", circuitFor({ circuit: "melbourne" }, 2013)],
  ["Bahrain 2024", circuitFor({ circuit: "bahrain" }, 2024)],
  ["Monaco 2013", circuitFor({ circuit: "monaco" }, 2013)],
  ["Monza 2013", circuitFor({ circuit: "monza" }, 2013)],
  ["Montreal 2013", circuitFor({ circuit: "montreal" }, 2013)],
  ["Imola 2024", circuitFor({ circuit: "imola" }, 2024)],
  ["Shanghai 2013", circuitFor({ circuit: "shanghai" }, 2013)],
  ["Interlagos 1995", circuitFor({ circuit: "interlagos" }, 1995)],
];

const focusOf = (circuit) => {
  const slot = gridSlotOf(circuit, 0, 1);
  const at = positionAt(circuit, slot.P, slot.lat);
  return { x: at.x, y: 0, z: at.y, heading: at.heading, speed: 0, share: slot.P, spec: {} };
};
const cameraFor = (shot, aspect) => {
  const camera = new THREE.PerspectiveCamera(shot.fov, aspect, 0.3, 4000);
  camera.position.copy(shot.pos);
  camera.lookAt(shot.look);
  camera.updateMatrixWorld(true);
  return camera;
};
const frontRow = (circuit) =>
  [0, 1].map((slot) => {
    const g = gridSlotOf(circuit, slot, slot + 1);
    const at = positionAt(circuit, g.P, g.lat);
    return { x: at.x, z: at.y };
  });

describe("start-procedure §3: the head-on start shot from the end of the straight", () => {
  test("the start script opens on it, and it is data with a schema", () => {
    expect(broadcast.sequences.start.shots[0]).toMatchObject({ trigger: "start:lights", cam: "startEnd", until: "start:out" });
    expect(CAM).toMatchObject({ placement: "straightEnd", aim: "gantry" });
    expect(CAM.straight.maxM).toBeGreaterThan(CAM.straight.minM);
  });

  test.each(circuits)("%s: ahead of the grid on the straight, looking back, fixed", (name, circuit) => {
    const place = startEndPlacement(circuit, CAM);
    expect(place.along).toBeGreaterThanOrEqual(CAM.straight.minM - 1e-9);
    expect(place.along).toBeLessThanOrEqual(CAM.straight.maxM + 1e-9);
    // Before the end of the straight (or at the minimum when the straight is shorter).
    expect(place.along).toBeLessThanOrEqual(Math.max(CAM.straight.minM, place.straightEndM - CAM.straight.backoffM) + 1e-9);
    const focus = focusOf(circuit);
    const shot = scriptShot("startEnd", focus, circuit, { gridCount: 20, aspect: 16 / 9 });
    const line = poseAt(circuit, startLineShareOf(circuit, broadcast.scriptRig.gantry.lineShare));
    // Ahead of the start line, looking against the race (back down the grid).
    expect((shot.pos.x - line.x) * Math.cos(line.heading) + (shot.pos.z - line.y) * Math.sin(line.heading)).toBeGreaterThan(CAM.straight.minM - 1);
    const view = shot.look.clone().sub(shot.pos);
    expect(view.x * Math.cos(line.heading) + view.z * Math.sin(line.heading)).toBeLessThan(0);
    // Fixed: the same shot whichever car the director is on.
    const other = scriptShot("startEnd", { ...focus, x: focus.x + 30, z: focus.z - 12 }, circuit, { gridCount: 20, aspect: 16 / 9 });
    expect(other.pos.distanceTo(shot.pos)).toBeLessThan(1e-9);
    expect(other.look.distanceTo(shot.look)).toBeLessThan(1e-9);
  });

  test.each(circuits)("%s: a long lens, the five lights at the top and the front row below them (16:9, 21:9, 4:3)", (name, circuit) => {
    const focus = focusOf(circuit);
    [16 / 9, 21 / 9, 4 / 3].forEach((aspect) => {
      const shot = scriptShot("startEnd", focus, circuit, { gridCount: 20, aspect });
      expect(shot.fov).toBeLessThan(6);
      expect(shot.fov).toBeGreaterThanOrEqual(CAM.frame.fovMinDeg);
      const camera = cameraFor(shot, aspect);
      const lights = gantryLightPoints(circuit).map((p) => new THREE.Vector3(p.x, p.y, p.z).project(camera));
      lights.forEach((v) => {
        expect(Math.abs(v.x)).toBeLessThan(1);
        expect(v.y).toBeLessThan(1);
        // In the top part of the picture.
        expect(v.y).toBeGreaterThan(0.25);
      });
      frontRow(circuit).forEach((car) => {
        const v = new THREE.Vector3(car.x, 0.5, car.z).project(camera);
        expect(Math.abs(v.x)).toBeLessThan(1);
        expect(v.y).toBeGreaterThan(-1);
        // Below the lights.
        lights.forEach((light) => expect(v.y).toBeLessThan(light.y));
      });
    });
  });

  test("the lights sit in the upper part with room above (frame.lightsY) and the front row near the bottom (frame.rowY)", () => {
    circuits.forEach(([, circuit]) => {
      const shot = scriptShot("startEnd", focusOf(circuit), circuit, { gridCount: 20, aspect: 16 / 9 });
      const camera = cameraFor(shot, 16 / 9);
      const ys = gantryLightPoints(circuit).map((p) => new THREE.Vector3(p.x, p.y, p.z).project(camera).y);
      const mean = ys.reduce((a, b) => a + b, 0) / ys.length;
      // As framed (a wider lens for the front row keeps the lights where they are and raises the row).
      expect(mean).toBeGreaterThan(CAM.frame.lightsY - 0.08);
      expect(mean).toBeLessThan(CAM.frame.lightsY + 0.08);
      ys.forEach((y) => expect(y).toBeLessThan(0.9));
    });
  });

  test("RF-3D-04 §7.2 Yeongam places the active lights in front of the static beam", () => {
    const circuit = circuitFor({ layoutId:"yeongam-1" }, 2013);
    const {shift, drop} = gantryCorrection(circuit, new THREE.Vector3(500, 4, 570), new THREE.Group(), () => -1.35);
    // Upper deck rays intersect the native beam at 57–58 m from timing.
    expect(32.4 + shift).toBeGreaterThan(58);
    expect(broadcast.scriptRig.gantry.heightM - drop).toBeGreaterThanOrEqual(broadcast.scriptRig.gantry.minHeightM);
  });

  test("a mesh structure right in front of the lights moves the gantry towards the camera, nothing else does", () => {
    const g = broadcast.scriptRig.gantry;
    expect(gantryShiftFor([{ light: 300, hit: null }])).toBe(0);
    // A bridge half way: not the gantry's business (startEndPlacement picks the spot).
    expect(gantryShiftFor([{ light: 300, hit: 150 }])).toBe(0);
    // The mesh's own beam 1.2 m in front of the lights.
    expect(gantryShiftFor([{ light: 300, hit: 298.8 }, { light: 300, hit: null }])).toBeCloseTo(1.2 + g.occluderClearanceM, 9);
    expect(gantryShiftFor([{ light: 300, hit: 300 - g.occluderSearchM + 0.1 }])).toBeLessThanOrEqual(g.maxShiftM);
    // Applied to a circuit: the lights follow.
    const [, circuit] = circuits[0];
    const before = gantryLightPoints(circuit)[0];
    setGantryShift(circuit, 2);
    const after = gantryLightPoints(circuit)[0];
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeCloseTo(2, 6);
    expect(gantryShiftOf(circuit)).toBe(2);
    // Hidden by something further in front: lower, step by step, never below minHeightM.
    expect(gantryDropFor(() => true)).toBe(0);
    expect(gantryDropFor((drop) => drop >= 1.1)).toBeCloseTo(Math.ceil(1.1 / g.dropStepM) * g.dropStepM, 9);
    expect(gantryDropFor(() => false)).toBeNull();
    setGantryShift(circuit, 0, 1.5);
    expect(gantryLightPoints(circuit)[0].y).toBeCloseTo(g.heightM - 1.5, 9);
    setGantryShift(circuit, 0);
  });

  test("the lens picks the car's detail by how near it looks (cameras.json lodRefVfovDeg), never less than before", () => {
    const wide = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 4000);
    const ref = new THREE.PerspectiveCamera(50, 16 / 9, 0.3, 4000);
    const tele = new THREE.PerspectiveCamera(2, 16 / 9, 0.3, 4000);
    expect(lensZoomOf(wide)).toBe(1);
    expect(lensZoomOf(ref)).toBeCloseTo(1, 9);
    expect(lensZoomOf(tele)).toBeGreaterThan(20);
    expect(lensZoomOf({})).toBe(1);
  });
});

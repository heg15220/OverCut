/**
 * RF-3D-05 (docs/manager/validation/circuits/grid-height.md): the body pitches and rolls over its wheels; the tyres
 * keep their contact patch instead of digging into the asphalt under braking or in a corner.
 */

import * as THREE from "three";
import { applySuspension, suspensionLift } from "./suspension";

const wheelsOf = (object, hubs) =>
  hubs.map(([x, z]) => {
    const node = new THREE.Object3D();
    node.position.set(x, 0.33, z);
    object.add(node);
    return { node, x, z, up: { x: 0, y: 1, z: 0 }, applied: 0 };
  });

const lowestWorldY = (wheels) => wheels.map((w) => w.node.getWorldPosition(new THREE.Vector3()).y - 0.33);

describe("RF-3D-05 · wheels on the road while the body moves", () => {
  const hubs = [[1.8, -0.8], [1.8, 0.8], [-1.8, -0.8], [-1.8, 0.8]];

  it("undoes the body's pitch and roll at each hub", () => {
    expect(suspensionLift(1.8, 0, -0.06, 0)).toBeCloseTo(1.8 * Math.sin(0.06), 9);
    expect(suspensionLift(0, 0.8, 0, 0.09)).toBeCloseTo(0.8 * Math.sin(0.09), 9);
  });

  it("keeps the four contact patches on the ground under braking and cornering", () => {
    const car = new THREE.Group();
    car.rotation.order = "YXZ";
    const wheels = wheelsOf(car, hubs);
    car.rotation.z = -0.06; // nose down
    car.rotation.x = 0.09; // right side down
    car.updateMatrixWorld(true);
    const before = lowestWorldY(wheels);
    expect(Math.min(...before)).toBeLessThan(-0.1);
    applySuspension(wheels, -0.06, 0.09);
    car.updateMatrixWorld(true);
    lowestWorldY(wheels).forEach((y) => expect(Math.abs(y)).toBeLessThan(0.006));
  });

  it("only moves the node by its lift, so other offsets (a wheel off in the pits) stay", () => {
    const car = new THREE.Group();
    const wheels = wheelsOf(car, hubs);
    applySuspension(wheels, -0.05, 0);
    wheels[0].node.position.z += 0.4; // the crew pulls the wheel off
    applySuspension(wheels, 0, 0);
    expect(wheels[0].node.position.y).toBeCloseTo(0.33, 9);
    expect(wheels[0].node.position.z).toBeCloseTo(-0.8 + 0.4, 9);
  });
});

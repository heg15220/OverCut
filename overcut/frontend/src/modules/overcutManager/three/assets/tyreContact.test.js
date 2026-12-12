/** RF-3D-03/05, RNF-02/05, SRS §7.2. Mesh contact in the rendered coordinates. */
import * as THREE from "three";
import { fitTyres, settleRide, tyreSurface } from "./tyreContact";
import { applySuspension } from "../suspension";
import { levelFrom } from "./assetCar";
import { carAssetFor } from "./manifest";
import { tyreShadows } from "../lighting/tyreShadows";

it("isolates chassis heave from a mesh step without losing contact, pause or seek", () => {
  const ride = {}, road = { y: 1 };
  const sample = (x, h, reset) => {
    const offsets = [0, 0, 0, 0];
    const y = settleRide(ride, road, h, x, 0, offsets, reset);
    for (let i = 0; i < 4; i++) {
      expect(y + offsets[i]).toBeCloseTo(h, 8);
      expect(Math.abs(y + ride.lift[i] - h)).toBeLessThanOrEqual(0.030001);
    }
    return y;
  };
  expect(sample(0, 1)).toBe(1);
  const y = sample(0.25, 1.12);
  expect(y).toBeGreaterThan(1);
  expect(y).toBeLessThan(1.005);
  expect(sample(0.25, 1.12)).toBeCloseTo(y, 10);
  expect(sample(3, 1.12)).toBeGreaterThan(y);
  expect(sample(1, 1.12, true)).toBe(1.12);
});

it("reconstructs the rise inside a cell, ignores a bridge and preserves the profile on a miss", () => {
  const mesh = tyreSurface([[0, 0, 0]]);
  mesh.add(-2, 0, -2, 2, 0.1, -2, 2, 0.2, 2);
  mesh.add(-2, 3, -2, 2, 3, -2, 2, 3, 2);
  expect(mesh.height(1, 0, 0)).toBeCloseTo(0.125);
  expect(mesh.height(1, 0, 3)).toBeCloseTo(3);
  expect(mesh.height(1, 0, 1)).toBe(1);
  expect(mesh.height(1, 0, 0.32)).toBeCloseTo(0.125);
  expect(mesh.height(-5, 0, 7)).toBe(7);
});

it("samples four corners after yaw, with separate track widths and no cumulative drift", () => {
  const spec = { front: 1.8, rear: -1.8, frontHalf: 0.8, rearHalf: 0.7 };
  const height = (x, z) => 0.03 * x + 0.02 * z + 0.01 * x * z;
  const offsets = new Float64Array(4);
  const road = { y: 0.06, pitch: 0.01, roll: -0.02 };
  for (let frame = 0; frame < 3; frame++) {
    const y = fitTyres(height, road, 1, 1, Math.PI / 2, spec, offsets);
    expect(offsets.reduce((sum, d) => sum + d, 0)).toBeCloseTo(0, 9);
    [[1.8, -0.8], [1.8, 0.8], [-1.8, -0.7], [-1.8, 0.7]].forEach(([a, b], i) => {
      expect(y + offsets[i] + a * Math.sin(road.pitch) + b * Math.sin(road.roll)).toBeCloseTo(height(1 - b, 1 + a), 8);
    });
  }
});

it("places a single batch of contact shadows at the measured wheel patches", () => {
  const patches = tyreShadows(2);
  const object = new THREE.Group();
  object.position.set(1, 2, 3);
  const entry = {
    object, road: { pitch: 0, roll: 0 }, yaw: Math.PI / 2,
    axles: { front: 1.8, rear: -1.8, frontHalf: 0.8, rearHalf: 0.7 },
    tyreOffsets: [0.02, 0, 0, -0.02],
  };
  patches.update([entry, { ...entry, road: null }]);
  expect(patches.mesh.count).toBe(4);
  const matrix = new THREE.Matrix4();
  patches.mesh.getMatrixAt(3, matrix);
  const p = new THREE.Vector3().setFromMatrixPosition(matrix);
  expect(p.distanceTo(new THREE.Vector3(0.3, 1.98, 1.2))).toBeLessThan(1e-6);
  object.visible = false;
  patches.update([entry]);
  expect(patches.mesh.count).toBe(0);
  patches.dispose();
});

it("corrects the 2014 McLaren hub heights at rest, including the rear right", () => {
  const asset = carAssetFor(2014, "mclaren", { isPublic: false });
  const scene = new THREE.Group();
  const { wheelHubs, wheelRadiusM } = asset.metrics;
  for (const [name, hub] of Object.entries(wheelHubs)) {
    const wheel = new THREE.Group();
    wheel.name = name;
    wheel.position.fromArray(hub);
    scene.add(wheel);
  }
  expect(wheelHubs.wheel_rr[1] - wheelRadiusM.wheel_rr).toBeGreaterThan(0.05);
  const level = levelFrom({ scene }, asset);
  const wheels = level.userData.suspension;
  applySuspension(wheels, 0.03, -0.01, [0.02, 0, 0, -0.02]);
  applySuspension(wheels, 0, 0);
  expect(wheels).toHaveLength(4);
  for (const { node } of wheels) expect(node.position.y).toBeCloseTo(wheelRadiusM[node.name], 6);
});

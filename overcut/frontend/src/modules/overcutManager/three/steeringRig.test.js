/**
 * RF-3D-04, RF-3D-05, RF-SIM-01, RNF-07: the steering wheel turns with the engine's steerWheel and the hands stay on
 * the rim (three/steeringRig.js, carModel.js, assets/assetCar.js, assets/helmets.js).
 *   - sign: + = clockwise from the driver, so the top of the rim goes to the car's right (+Z);
 *   - the procedural wheel and its screen turn on one pivot, nothing else of the car moves;
 *   - the GLB node `steering_wheel` turns about its column from its rest rotation;
 *   - two-bone IK puts the wrist on a reachable target with the bone lengths kept, the elbow on its rest side;
 *   - a skinned arm chain (the era's body contract) brings each hand to its turned grip;
 *   - the fallback angle is the road wheels' × the era's ratio, inside the lock (race-steering.json).
 */

import * as THREE from "three";
import { buildCar } from "./carModel";
import { createAssetCar } from "./assets/assetCar";
import { createBodyIk, createWheelPivot, gripMatrices, gripsTurned, solveTwoBone, viewWheelAngle, wheelFrameOf } from "./steeringRig";
import { steeringEraOf } from "../engine/sim/steering";
import { STEERING } from "./assets/steering";
import manifest from "../data/manager-assets.json";

jest.mock("./assets/loader", () => ({ loadGltf: () => new Promise(() => {}) }));

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
// A 2D context that records nothing (jsdom has no canvas): the livery and screen textures.
const ctx2d = () => new Proxy({}, { get: (target, key) => (key in target ? target[key] : key === "createLinearGradient" || key === "createRadialGradient" ? () => ({ addColorStop() {} }) : key === "measureText" ? () => ({ width: 10 }) : () => {}), set: (target, key, value) => { target[key] = value; return true; } });
beforeEach(() => jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(ctx2d));
afterEach(() => jest.restoreAllMocks());
const frame = wheelFrameOf({ centre: [1, 0.6, 0], axis: [-1, 0, 0], up: [0, 1, 0] });

describe("RF-3D-05 · the wheel turns with steerWheel", () => {
  it("turns clockwise from the driver for a positive angle: the top of the rim goes right (+Z)", () => {
    const [top] = gripsTurned(frame, [[1, 0.75, 0]], Math.PI / 2);
    expect(near(top[2], 0.15)).toBe(true);
    expect(near(top[1], 0.6)).toBe(true);
    const pivot = createWheelPivot(frame);
    pivot.userData.turn(0.3);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(pivot.quaternion);
    expect(up.z).toBeGreaterThan(0.29);
  });

  it("keeps the grips on the rim: same distance to the centre, still in the wheel's plane", () => {
    const rest = [[1, 0.58, -0.13], [1, 0.58, 0.13]];
    [-2, -0.5, 0.4, 3].forEach((angle) => {
      gripsTurned(frame, rest, angle).forEach((grip, k) => {
        const d0 = new THREE.Vector3(...rest[k]).distanceTo(frame.centre);
        expect(near(new THREE.Vector3(...grip).distanceTo(frame.centre), d0)).toBe(true);
        expect(near(grip[0], 1)).toBe(true);
      });
    });
  });

  it("puts the procedural wheel and its screen on one pivot and turns only them", () => {
    const car = buildCar({ year: 2012, color: "#1E41FF" });
    const pivot = car.getObjectByName("steering-pivot");
    expect(pivot).toBeTruthy();
    expect(pivot.getObjectByName("steering-wheel")).toBeTruthy();
    const before = car.children.filter((c) => c !== pivot).map((c) => c.quaternion.clone());
    car.userData.setSteer(0.8);
    const turned = pivot.quaternion.clone();
    car.userData.setSteer(0);
    expect(turned.angleTo(pivot.quaternion)).toBeGreaterThan(0.79);
    car.children.filter((c) => c !== pivot).forEach((c, k) => expect(c.quaternion.equals(before[k])).toBe(true));
  });

  it("gives every GLB car with a split wheel a pivot on the node's frame", () => {
    const asset = manifest.cars.find((car) => STEERING.cars[`${car.season}-${car.teamRef}`]?.node?.status === "split");
    const car = createAssetCar({ asset, placeholder: buildCar({ year: asset.season }), year: asset.season });
    expect(car.userData.steeringFrame).toBeTruthy();
    expect(typeof car.userData.setSteer).toBe("function");
    expect(() => car.userData.setSteer(0.5)).not.toThrow();
  });

  it("falls back to the road wheels' angle × the era's ratio, inside the era's lock", () => {
    const era = steeringEraOf(2012);
    expect(near(viewWheelAngle(0.05, 2012), 0.05 * era.ratio)).toBe(true);
    const lock = ((era.roadLockDeg * Math.PI) / 180) * era.ratio;
    expect(near(viewWheelAngle(5, 2012), lock)).toBe(true);
    expect(near(viewWheelAngle(-5, 2012), -lock)).toBe(true);
  });
});

describe("RF-3D-04 · the hands follow the wheel by IK", () => {
  it("solves a two-bone arm onto a reachable target with its lengths and its elbow side kept", () => {
    const S = new THREE.Vector3(0, 0, 0);
    const E0 = new THREE.Vector3(0.2, -0.15, 0);
    const W0 = new THREE.Vector3(0.45, 0, 0);
    const T = new THREE.Vector3(0.35, 0.1, 0.1);
    const { elbow, wrist } = solveTwoBone(S, E0, W0, T);
    expect(wrist.distanceTo(T)).toBeLessThan(1e-6);
    expect(near(elbow.distanceTo(S), E0.distanceTo(S))).toBe(true);
    expect(near(wrist.distanceTo(elbow), W0.distanceTo(E0))).toBe(true);
    expect(elbow.y).toBeLessThan(0.1);
  });

  it("brings each hand of a skinned arm chain to its turned grip", () => {
    const root = new THREE.Group();
    const mkArm = (side) => {
      const clavicle = new THREE.Bone();
      clavicle.name = `clavicle_${side}`;
      const upper = new THREE.Bone();
      upper.name = `upper_arm_${side}`;
      upper.position.set(side === "l" ? -0.2 : 0.2, 0.4, 0.3);
      const fore = new THREE.Bone();
      fore.name = `forearm_${side}`;
      fore.position.set(0, -0.15, -0.2);
      const hand = new THREE.Bone();
      hand.name = `hand_${side}`;
      hand.position.set(0, 0.12, -0.2);
      clavicle.add(upper);
      upper.add(fore);
      fore.add(hand);
      root.add(clavicle);
      const grip = new THREE.Object3D();
      grip.name = `grip_${side}`;
      grip.position.set(side === "l" ? -0.2 : 0.2, 0.37, -0.1);
      root.add(grip);
    };
    mkArm("l");
    mkArm("r");
    const ik = createBodyIk(root, { l: ["clavicle_l", "upper_arm_l", "forearm_l", "hand_l"], r: ["clavicle_r", "upper_arm_r", "forearm_r", "hand_r"] }, ["grip_l", "grip_r"]);
    expect(ik).toBeTruthy();
    root.updateMatrixWorld(true);
    // A wheel where the body's grips are, turned 40 degrees: hands = grips (they coincide at rest in this rig).
    const wheel = wheelFrameOf({ centre: [0, 0.37, -0.1], axis: [0, 0, 1], up: [0, 1, 0] });
    const rest = [[-0.2, 0.37, -0.1], [0.2, 0.37, -0.1]];
    const angle = (40 * Math.PI) / 180;
    const offset = ["l", "r"].map((side) => {
      const hand = new THREE.Vector3().setFromMatrixPosition(root.getObjectByName(`hand_${side}`).matrixWorld);
      return hand.sub(new THREE.Vector3().setFromMatrixPosition(root.getObjectByName(`grip_${side}`).matrixWorld));
    });
    ik.solve(gripMatrices(wheel, rest, angle, new THREE.Matrix4()));
    root.updateMatrixWorld(true);
    const turned = gripsTurned(wheel, rest, angle);
    ["l", "r"].forEach((side, k) => {
      const hand = new THREE.Vector3().setFromMatrixPosition(root.getObjectByName(`hand_${side}`).matrixWorld);
      const want = new THREE.Vector3(...turned[k]).add(offset[k].applyAxisAngle(wheel.axis, -angle));
      expect(hand.distanceTo(want)).toBeLessThan(1e-3);
    });
  });
});

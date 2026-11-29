/**
 * RF-3D-05, CAM-C4 VIEW-15, RNF-07: the steering-wheel screen of every GLB car goes on the model's own wheel.
 *   - data/car-steering.json (tools/assets/build_assets.py steering) passes its schema;
 *   - every GLB car in the manifest has a measured wheel or an explicit fallback reason, and nothing else;
 *   - the measurements are plausible (in the cockpit, between the axles, facing the driver);
 *   - the GLB -> car frame is levelFrom's, and the screen pose sits on the wheel facing the driver;
 *   - createAssetCar uses the measurement, and the global assetOffset only without one.
 */

import * as THREE from "three";
import Ajv from "ajv";
import schema from "../../engine/packs/schema/car-steering.schema.json";
import cameraSchema from "../../engine/packs/schema/cameras.schema.json";
import cameraData from "../../data/balance/cameras.json";
import manifest from "../../data/manager-assets.json";
import { STEERING, glbDirToCar, glbPointToCar, steeringIdOf, steeringOf, wheelScreenPose } from "./steering";
import { createAssetCar, levelFrom } from "./assetCar";
import { loadGltf } from "./loader";
import { wheelScreenMatrix } from "../carModel";
import { wheelLayoutFor, WHEEL_DISPLAY } from "../wheelDisplay";

jest.mock("./loader", () => ({ loadGltf: jest.fn() }));

// CRA resets mock implementations before each test: a GLB that never arrives (the placeholder stays).
beforeEach(() => loadGltf.mockImplementation(() => new Promise(() => {})));

const ON_RIM = cameraData.wheelDisplay.onRim;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe("RF-3D-05 · VIEW-15: data/car-steering.json", () => {
  it("passes its schema (RNF-07), and cameras.json wheelDisplay.onRim passes the cameras schema", () => {
    const validate = new Ajv({ allErrors: true, strict: true }).compile(schema);
    expect(validate(STEERING) ? [] : validate.errors).toEqual([]);
    const cameras = new Ajv({ allErrors: true, strict: false }).compile(cameraSchema);
    expect(cameras(cameraData) ? [] : cameras.errors).toEqual([]);
    expect(ON_RIM.liftM).toBeGreaterThan(0);
  });

  it("covers every GLB car of the manifest: a measured wheel or a fallback with its reason, no stray ids", () => {
    const ids = manifest.cars.map(steeringIdOf).sort();
    expect(Object.keys(STEERING.cars).sort()).toEqual(ids);
    const unexplained = manifest.cars
      .map((car) => [steeringIdOf(car), STEERING.cars[steeringIdOf(car)]])
      .filter(([, row]) => !(row.status === "measured" || (row.status === "fallback" && row.reason.length > 10)))
      .map(([id]) => id);
    expect(unexplained).toEqual([]);
    // The id is the stem of the car's GLB files.
    manifest.cars.forEach((car) => expect(car.lods[0].file).toContain(`/${steeringIdOf(car)}.lod0.glb`));
  });

  it("measures nearly every car: the four fallbacks are the models reviewed without a usable wheel", () => {
    const fallback = Object.keys(STEERING.cars).filter((id) => STEERING.cars[id].status === "fallback").sort();
    expect(fallback).toEqual(["1986-benetton", "1997-mclaren", "2023-ferrari", "2025-mclaren"]);
  });

  it("keeps every measured wheel in the cockpit, between the axles, facing the driver, with the screen on it", () => {
    manifest.cars.forEach((car) => {
      const row = steeringOf(car);
      if (!row) return;
      const wb = car.metrics.wheelbaseM;
      const id = steeringIdOf(car);
      // Between the axles (rear axle at z = 0, front at -wb), below the car's top, near the centreline.
      expect([id, row.centre[2] < -0.3 && row.centre[2] > -wb]).toEqual([id, true]);
      expect([id, row.centre[1] > 0.25 && row.centre[1] < car.metrics.heightM]).toEqual([id, true]);
      expect([id, Math.abs(row.centre[0]) < 0.15]).toEqual([id, true]);
      // Facing back towards the driver (+Z of the GLB), square to the car (no yaw), up orthogonal to it.
      expect([id, row.normal[2] > 0.7 && Math.abs(row.normal[0]) < 1e-6]).toEqual([id, true]);
      expect(Math.abs(dot(row.normal, row.up))).toBeLessThan(1e-3);
      expect(row.up[1]).toBeGreaterThan(0.7);
      // The screen spot is on the wheel: within its rim, a few centimetres off its plane at most.
      const off = row.screen.map((v, k) => v - row.centre[k]);
      expect([id, Math.abs(dot(off, row.up)) <= row.rimM[1] / 2 + 0.07]).toEqual([id, true]);
      expect([id, Math.abs(off[0]) <= row.rimM[0] / 2 + 0.02]).toEqual([id, true]);
      // (up to 0.15 m: the 1997 Benetton screen sits on the named hub, 13 cm behind the rim found around it)
      expect([id, Math.abs(dot(off, row.normal)) < 0.15]).toEqual([id, true]);
    });
  });
});

describe("RF-3D-05 · VIEW-15: where the screen goes", () => {
  it("maps the GLB frame exactly as levelFrom turns the model (+X forward, origin mid-wheelbase)", () => {
    const wb = 3.438;
    const scene = new THREE.Group();
    const probe = new THREE.Object3D();
    probe.name = "probe";
    probe.position.set(0.12, 0.6, -2.4);
    scene.add(probe);
    const level = levelFrom({ scene }, { metrics: { wheelbaseM: wb } });
    level.updateMatrixWorld(true);
    const world = level.getObjectByName("probe").getWorldPosition(new THREE.Vector3());
    const mapped = glbPointToCar([0.12, 0.6, -2.4], wb);
    expect(world.x).toBeCloseTo(mapped[0], 5);
    expect(world.y).toBeCloseTo(mapped[1], 5);
    expect(world.z).toBeCloseTo(mapped[2], 5);
    // Directions turn the same way, without the shift: the GLB's +Z (backwards) is the car's -X.
    expect(glbDirToCar([0, 0, 1]).map((v) => v + 0)).toEqual([-1, 0, 0]);
    expect(glbDirToCar([1, 0, 0]).map((v) => v + 0)).toEqual([0, 0, 1]);
  });

  it("centres the screen a little in front of the wheel's surface, facing the driver, sized to the rim", () => {
    const steering = { centre: [0, 0.55, -2.4], normal: [0, Math.sin(0.2), Math.cos(0.2)], up: [0, Math.cos(0.2), -Math.sin(0.2)], rimM: [0.2, 0.15], screen: [0, 0.58, -2.39] };
    const pose = wheelScreenPose(steering, 3.4, [0.11, 0.055], { liftM: 0.01, widthShare: 0.4 });
    const at = glbPointToCar(steering.screen, 3.4);
    // In front of the spot along the normal, by liftM, towards the driver (behind the wheel: smaller x).
    expect(pose.position[0]).toBeCloseTo(at[0] - 0.01 * Math.cos(0.2), 9);
    expect(pose.position[1]).toBeCloseTo(at[1] + 0.01 * Math.sin(0.2), 9);
    expect(pose.normal[0]).toBeLessThan(0);
    // Never wider than widthShare of the rim (0.4 * 0.2 = 0.08 < 0.11), the era's aspect kept.
    expect(pose.size[0]).toBeCloseTo(0.08, 9);
    expect(pose.size[1]).toBeCloseTo(0.04, 9);
    // A wide rim keeps the era's screen size.
    expect(wheelScreenPose({ ...steering, rimM: [0.3, 0.18] }, 3.4, [0.11, 0.055], { liftM: 0.01, widthShare: 0.4 }).size).toEqual([0.11, 0.055]);
    expect(wheelScreenPose(null, 3.4, [0.11, 0.055])).toBeNull();
  });

  it("builds the plane on the pose: centre on the spot, face along the normal, top along the wheel's up", () => {
    const pose = { position: [0.7, 0.6, 0.0], normal: [-Math.cos(0.3), Math.sin(0.3), 0], up: [Math.sin(0.3), Math.cos(0.3), 0], size: [0.1, 0.05] };
    const geometry = new THREE.PlaneGeometry(0.1, 0.05).applyMatrix4(wheelScreenMatrix(pose));
    geometry.computeBoundingBox();
    const centre = geometry.boundingBox.getCenter(new THREE.Vector3());
    expect(centre.x).toBeCloseTo(0.7, 5);
    expect(centre.y).toBeCloseTo(0.6, 5);
    expect(centre.z).toBeCloseTo(0, 5);
    const normal = geometry.getAttribute("normal");
    expect(normal.getX(0)).toBeCloseTo(-Math.cos(0.3), 5);
    expect(normal.getY(0)).toBeCloseTo(Math.sin(0.3), 5);
    // The plane's top edge (local +Y) runs along pose.up: vertex 0 is top-left, vertex 2 bottom-left.
    const pos = geometry.getAttribute("position");
    const top = new THREE.Vector3().fromBufferAttribute(pos, 0);
    const bottom = new THREE.Vector3().fromBufferAttribute(pos, 2);
    const along = top.sub(bottom).normalize();
    expect(along.x).toBeCloseTo(Math.sin(0.3), 5);
    expect(along.y).toBeCloseTo(Math.cos(0.3), 5);
    // Left/right across the car (z), the driver's right on +z when he looks along +x.
    const right = new THREE.Vector3().fromBufferAttribute(pos, 1).sub(new THREE.Vector3().fromBufferAttribute(pos, 0)).normalize();
    expect(Math.abs(right.z)).toBeCloseTo(1, 5);
  });

  const placeholder = () => {
    const car = new THREE.Group();
    car.userData = { wheels: [], spec: { era: "narrow", front: 1.6, rear: -1.6 }, setCompound: () => {} };
    return car;
  };

  it("puts a measured GLB car's screen on its wheel, and keeps assetOffset only for a car without measurement", () => {
    const asset = manifest.cars.find((car) => car.season === 2012 && car.teamRef === "mercedes");
    const car = createAssetCar({ asset, placeholder: placeholder(), renderer: null, year: 2012 });
    const expected = wheelScreenPose(steeringOf(asset), asset.metrics.wheelbaseM, wheelLayoutFor(2012).size || WHEEL_DISPLAY.size);
    expect(car.userData.wheelScreen).toEqual(expected);
    // 2012 Mercedes: on its wheel, about 0.56 m ahead of the mid-wheelbase and 0.6 m up (the model's LCD).
    expect(expected.position[0]).toBeGreaterThan(0.6);
    expect(expected.position[0]).toBeLessThan(0.75);
    expect(expected.position[1]).toBeGreaterThan(0.55);
    expect(expected.position[1]).toBeLessThan(0.65);

    const fallback = manifest.cars.find((car) => steeringIdOf(car) === "2023-ferrari");
    const other = createAssetCar({ asset: fallback, placeholder: placeholder(), renderer: null, year: 2023 });
    expect(steeringOf(fallback)).toBeNull();
    expect(other.userData.wheelScreen).toBeNull();
    expect(typeof other.userData.setDisplay).toBe("function");
  });
});

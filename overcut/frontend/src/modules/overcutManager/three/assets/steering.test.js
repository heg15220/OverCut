/**
 * RF-3D-05, CAM-C4 VIEW-15, RNF-07: the steering-wheel screen of every GLB car goes on the model's own wheel.
 *   - data/car-steering.json (tools/assets/build_assets.py steering) passes its schema;
 *   - every GLB car in the manifest has a measured wheel or an explicit fallback reason, and nothing else;
 *   - the measurements are plausible (in the cockpit, between the axles, facing the driver);
 *   - the GLB -> car frame is levelFrom's, and the screen pose sits on the wheel facing the driver;
 *   - createAssetCar uses the measurement, and the global assetOffset only without one;
 *   - the GLB pose is drawn only once the GLB shows (before, the placeholder's own screen);
 *   - a model's own screen (lcdM) is filled, and a screen alone (method lcd) is never taken for the rim;
 *   - the driver-eye onboards (Visor, high cockpit) ride on the eye behind the measured wheel (RF-3D-04).
 */

import * as THREE from "three";
import Ajv from "ajv";
import schema from "../../engine/packs/schema/car-steering.schema.json";
import cameraSchema from "../../engine/packs/schema/cameras.schema.json";
import cameraData from "../../data/balance/cameras.json";
import manifest from "../../data/manager-assets.json";
import { STEERING, driverEyeOf, glbDirToCar, glbPointToCar, steeringIdOf, steeringOf, wheelScreenPose } from "./steering";
import { createAssetCar, levelFrom } from "./assetCar";
import { loadGltf } from "./loader";
import { wheelScreenMatrix } from "../carModel";
import { wheelLayoutFor, WHEEL_DISPLAY } from "../wheelDisplay";
import { frame, ONBOARDS } from "../cameras";
import { circuitFor } from "../../engine/venue";
import { poseAt } from "../../engine/trackGeometry";

jest.mock("./loader", () => ({ loadGltf: jest.fn() }));

// CRA resets mock implementations before each test: a GLB that never arrives (the placeholder stays).
beforeEach(() => loadGltf.mockImplementation(() => new Promise(() => {})));

const ON_RIM = cameraData.wheelDisplay.onRim;
const EYE = cameraData.driverEye.fromWheel;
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

  it("never reports a screen alone as the rim: the 1994 Ferrari has its LCD (method lcd, lcdM) and no rimM", () => {
    const row = STEERING.cars["1994-ferrari"];
    expect(row).toMatchObject({ status: "measured", method: "lcd", confidence: "low" });
    expect(row.rimM).toBeUndefined();
    expect(row.lcdM[0]).toBeGreaterThan(0.1);
    // Every other measured car has a rim, wider than any screen.
    Object.entries(STEERING.cars)
      .filter(([, r]) => r.status === "measured" && r.method !== "lcd")
      .forEach(([id, r]) => expect([id, r.rimM[0] >= 0.15]).toEqual([id, true]));
  });

  it("keeps every wheel's tilt inside the pipeline's range, none pinned at the old -10 deg bound", () => {
    const tilts = Object.entries(STEERING.cars)
      .filter(([, r]) => r.status === "measured")
      .map(([id, r]) => [id, (Math.atan2(r.normal[1], r.normal[2]) * 180) / Math.PI]);
    tilts.forEach(([id, deg]) => expect([id, deg >= -30 && deg <= 45]).toEqual([id, true]));
    // None sits on the old -10 deg bound. The six cars it clamped were tilted by the rim's top and bottom faces,
    // grips and paddles (down to -37 deg); by the faces looking ahead or back only, they stand nearly upright,
    // as the section through each wheel's centre shows (.wheel.png in the review, 2026-11-30).
    tilts.forEach(([id, deg]) => expect([id, Math.abs(deg + 10) > 0.5]).toEqual([id, true]));
    ["1997-benetton", "2005-renault", "2018-renault", "2021-red-bull", "2023-mercedes", "2025-red-bull"].forEach((id) => {
      const deg = tilts.find(([key]) => key === id)[1];
      expect([id, Math.abs(deg) < 5]).toEqual([id, true]);
    });
  });

  it("measures nearly every car: the two fallbacks are the models without a wheel (the reversed 1986 Benetton and 1997 McLaren are turned by noseFlip)", () => {
    const fallback = Object.keys(STEERING.cars).filter((id) => STEERING.cars[id].status === "fallback").sort();
    expect(fallback).toEqual(["2023-ferrari", "2025-mclaren"]);
  });

  it("keeps every measured wheel in the cockpit, between the axles, facing the driver, with the screen on it", () => {
    manifest.cars.forEach((car) => {
      const row = steeringOf(car);
      if (!row || row.method === "lcd") return;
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

  it("fills the model's own screen (lcdM) with the era's aspect, not widthShare of the rim (1994 Ferrari)", () => {
    const ferrari = STEERING.cars["1994-ferrari"];
    const pose = wheelScreenPose(ferrari, 2.9, [0.08, 0.04], ON_RIM);
    // 0.133 x 0.067 LCD, 2:1 screen: as wide as the LCD (0.133 <= 2 * 0.067).
    expect(pose.size[0]).toBeCloseTo(Math.min(ferrari.lcdM[0], ferrari.lcdM[1] * 2), 9);
    expect(pose.size[0]).toBeGreaterThan(0.12);
    expect(pose.size[1]).toBeCloseTo(pose.size[0] / 2, 9);
    // A tall LCD: the screen's height is the LCD's, the aspect kept.
    const tall = wheelScreenPose({ ...ferrari, lcdM: [0.1, 0.03] }, 2.9, [0.08, 0.04], ON_RIM);
    expect(tall.size[0]).toBeCloseTo(0.06, 9);
    expect(tall.size[1]).toBeCloseTo(0.03, 9);
    // A measured rim with an LCD on it: the LCD too (2018 Renault).
    const renault = STEERING.cars["2018-renault"];
    expect(wheelScreenPose(renault, 3.6, [0.11, 0.055], ON_RIM).size[0]).toBeCloseTo(Math.min(renault.lcdM[0], renault.lcdM[1] * 2), 9);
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
    expect(right.z).toBeCloseTo(1, 5);
  });

  const placeholder = () => {
    const car = new THREE.Group();
    car.userData = { wheels: [], spec: { era: "narrow", front: 1.6, rear: -1.6, head: [0.15, 0.7] }, setCompound: () => {}, setDisplay: jest.fn() };
    return car;
  };

  /** A canvas 2D context that draws nothing (jsdom has none). */
  const withCanvas = (run) => {
    const getContext = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() =>
      new Proxy({}, { get: (target, key) => (key in target ? target[key] : () => ({ addColorStop: () => {} })), set: (target, key, value) => { target[key] = value; return true; } }),
    );
    return Promise.resolve()
      .then(run)
      .finally(() => getContext.mockRestore());
  };
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  // The screen is the car's own child, or rides on the steering wheel's pivot (three/steeringRig.js) when the GLB's
  // wheel is split into its node: then its geometry is in the pivot's rest frame.
  const ownDisplay = (car) => car.children.find((child) => child.name === "wheel-display") || car.children.find((child) => child.name === "steering-pivot")?.getObjectByName("wheel-display");
  const inCarFrame = (mesh, car) => {
    const geometry = mesh.geometry.clone();
    if (mesh.parent !== car) {
      mesh.parent.updateMatrix();
      geometry.applyMatrix4(mesh.parent.matrix);
    }
    return geometry;
  };

  it("draws the screen on the pose once the GLB shows: the mesh's box and face are the pose's", () =>
    withCanvas(async () => {
      loadGltf.mockImplementation(() => Promise.resolve({ scene: new THREE.Group() }));
      const asset = manifest.cars.find((car) => car.season === 2012 && car.teamRef === "mercedes");
      const proc = placeholder();
      const car = createAssetCar({ asset, placeholder: proc, renderer: null, year: 2012 });
      const pose = car.userData.wheelScreen;
      await flush();
      expect(proc.visible).toBe(false);
      car.userData.setGear(4);
      const mesh = ownDisplay(car);
      expect(mesh).toBeInstanceOf(THREE.Mesh);
      const geometry = inCarFrame(mesh, car);
      geometry.computeBoundingBox();
      const centre = geometry.boundingBox.getCenter(new THREE.Vector3());
      pose.position.forEach((value, k) => expect(centre.getComponent(k)).toBeCloseTo(value, 6));
      // Its face along the pose's normal (towards the driver: -x), its top along the pose's up, its right
      // edge to the driver's right (+z), its width and height the pose's size.
      const normal = new THREE.Vector3().fromBufferAttribute(geometry.getAttribute("normal"), 0);
      pose.normal.forEach((value, k) => expect(normal.getComponent(k)).toBeCloseTo(value, 6));
      expect(normal.x).toBeLessThan(-0.9);
      const pos = geometry.getAttribute("position");
      const v = (i) => new THREE.Vector3().fromBufferAttribute(pos, i);
      const right = v(1).sub(v(0));
      const up = v(0).sub(v(2));
      expect(right.length()).toBeCloseTo(pose.size[0], 6);
      expect(up.length()).toBeCloseTo(pose.size[1], 6);
      expect(right.normalize().z).toBeCloseTo(1, 6);
      const upDir = up.normalize();
      // (to 1e-5: the matrix squares up the rounded up of the data against the normal)
      pose.up.forEach((value, k) => expect(upDir.getComponent(k)).toBeCloseTo(value, 5));
      // Nothing went to the hidden placeholder.
      expect(proc.userData.setDisplay).not.toHaveBeenCalled();
    }));

  it("keeps the placeholder's own screen until the GLB shows, and if it never arrives (no screen at the GLB pose)", () =>
    withCanvas(async () => {
      const asset = manifest.cars.find((car) => car.season === 2012 && car.teamRef === "mercedes");
      const proc = placeholder();
      const car = createAssetCar({ asset, placeholder: proc, renderer: null, year: 2012 });
      car.userData.setGear(4);
      await flush();
      expect(proc.visible).toBe(true);
      expect(proc.userData.setDisplay).toHaveBeenCalledTimes(1);
      expect(ownDisplay(car)).toBeUndefined();
      // A GLB that fails: still the placeholder's.
      loadGltf.mockImplementation(() => Promise.reject(new Error("404")));
      const proc2 = placeholder();
      const failed = createAssetCar({ asset, placeholder: proc2, renderer: null, year: 2012 });
      await flush();
      failed.userData.setGear(5);
      expect(proc2.visible).toBe(true);
      expect(proc2.userData.setDisplay).toHaveBeenCalledTimes(1);
      expect(ownDisplay(failed)).toBeUndefined();
    }));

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

describe("RF-3D-04 · the driver-eye onboards on the measured wheel (cameras.json driverEye)", () => {
  const circuit = circuitFor({ name: "Italian Grand Prix", circuit: "monza" }, 2005);
  const pose = poseAt(circuit, 0.3);
  const focusWith = (spec) => ({ x: pose.x, y: 0, z: pose.y, heading: pose.heading, speed: 60, share: 0.3, spec });
  const dir = new THREE.Vector3(Math.cos(pose.heading), 0, Math.sin(pose.heading));
  const side = new THREE.Vector3(-Math.sin(pose.heading), 0, Math.cos(pose.heading));
  const local = (p) => [(p.x - pose.x) * dir.x + (p.z - pose.y) * dir.z, p.y, (p.x - pose.x) * side.x + (p.z - pose.y) * side.z];

  it("puts the eye behindM behind and aboveM above the wheel's centre, on its side line; none without a rim", () => {
    const row = STEERING.cars["2012-mercedes"];
    const wb = manifest.cars.find((car) => steeringIdOf(car) === "2012-mercedes").metrics.wheelbaseM;
    const eye = driverEyeOf(row, wb);
    const centre = glbPointToCar(row.centre, wb);
    expect(eye[0]).toBeCloseTo(centre[0] - EYE.behindM, 9);
    expect(eye[1]).toBeCloseTo(centre[1] + EYE.aboveM, 9);
    expect(eye[2]).toBeCloseTo(centre[2], 9);
    expect(driverEyeOf(STEERING.cars["1994-ferrari"], 2.9)).toBeNull();
    expect(driverEyeOf(null, 3)).toBeNull();
  });

  it("keeps the eye out of a short cockpit's seat back: the 2002 Minardi carries its own eyeBehindM", () => {
    // Its seat back starts 0.53 m behind its wheel: at behindM (0.55 m) the eye fell inside it.
    const row = STEERING.cars["2002-minardi"];
    expect(row.eyeBehindM).toBeLessThan(EYE.behindM);
    expect(row.eyeBehindM).toBeLessThanOrEqual(0.52);
    const wb = manifest.cars.find((car) => steeringIdOf(car) === "2002-minardi").metrics.wheelbaseM;
    const centre = glbPointToCar(row.centre, wb);
    expect(driverEyeOf(row, wb)[0]).toBeCloseTo(centre[0] - row.eyeBehindM, 9);
    // Only where it was needed: every other car keeps cameras.json driverEye.fromWheel.
    const own = Object.keys(STEERING.cars).filter((id) => STEERING.cars[id].eyeBehindM !== undefined);
    expect(own).toEqual(["2002-minardi"]);
  });

  it("finds the 1997 McLaren's wheel by its own name (COULTWHL), not the WHEELBACK plate behind the dashboard", () => {
    const row = STEERING.cars["1997-mclaren"];
    expect(row).toMatchObject({ status: "measured", method: "names" });
    // The plate sat 0.2 m further ahead (z = -2.34) with the dashboard between it and the driver.
    expect(row.centre[2]).toBeGreaterThan(-2.2);
    expect(row.rimM[1]).toBeGreaterThan(0.2);
  });

  it("lists the driver-eye cameras: Visor at the eye, the high cockpit above it; the T-cam and the rest keep the head", () => {
    const eyed = ONBOARDS.filter((entry) => entry.eyeMount).map((entry) => entry.id).sort();
    expect(eyed).toEqual(["cockpitHigh", "visor"]);
    expect(ONBOARDS.find((entry) => entry.id === "visor").eyeMount).toEqual({ ahead: 0, up: 0 });
    const head = [0.15, 0.7];
    const eye = [0.05, 0.74, 0.12];
    const visor = frame("visor", focusWith({ head, front: 1.6, driverEye: eye }), circuit, [], {}, 0.016);
    local(visor.pos).forEach((value, k) => expect(value).toBeCloseTo(eye[k], 6));
    const high = frame("cockpitHigh", focusWith({ head, front: 1.6, driverEye: eye }), circuit, [], { year: 2012 }, 0.016);
    const mount = ONBOARDS.find((entry) => entry.id === "cockpitHigh").eyeMount;
    expect(local(high.pos)[0]).toBeCloseTo(eye[0] + mount.ahead, 6);
    expect(local(high.pos)[1]).toBeCloseTo(eye[1] + mount.up, 6);
    // Without an eye (procedural car, GLB not shown yet, no measured wheel): the head as before.
    const plain = frame("visor", focusWith({ head, front: 1.6 }), circuit, [], {}, 0.016);
    expect(local(plain.pos)[0]).toBeCloseTo(head[0] + 0.08, 6);
    // The T-cam ignores the eye.
    const tA = frame("tcam", focusWith({ head, front: 1.6, driverEye: eye }), circuit, [], {}, 0.016);
    const tB = frame("tcam", focusWith({ head, front: 1.6 }), circuit, [], {}, 0.016);
    expect(tA.pos.distanceTo(tB.pos)).toBeLessThan(1e-9);
  });

  it("gives a measured GLB car its eye only once the GLB shows (swapIn)", async () => {
    loadGltf.mockImplementation(() => Promise.resolve({ scene: new THREE.Group() }));
    const asset = manifest.cars.find((car) => steeringIdOf(car) === "2012-mercedes");
    const proc = new THREE.Group();
    proc.userData = { wheels: [], spec: { era: "v8", front: 1.6, rear: -1.6, head: [0.15, 0.7] }, setCompound: () => {} };
    const car = createAssetCar({ asset, placeholder: proc, renderer: null, year: 2012 });
    expect(car.userData.spec.driverEye).toBeUndefined();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(car.userData.spec.driverEye).toEqual(driverEyeOf(steeringOf(asset), asset.metrics.wheelbaseM));
  });
});

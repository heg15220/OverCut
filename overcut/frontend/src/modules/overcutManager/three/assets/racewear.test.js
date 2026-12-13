/** RF-3D-04/05, RNF-02/03/04/07, SRS §7.2. */
import * as THREE from "three";
import manifest from "../../data/manager-helmets.json";
import wear from "../../data/manager-racewear.json";
import cars from "../../data/manager-assets.json";
import shells from "../../data/helmet-shells.json";
import figure from "../../data/balance/driver-figure.json";
import { racewearLevels } from "./racewear";
import { dressDriver, seatFor, setOwnHeadHidden } from "./helmets";
import { solveTwoBone } from "../steeringRig";
import { steeringOf, glbPointToCar } from "./steering";

const body = manifest.bodies[0];
const carFor = (year, team) => cars.cars.find(c => c.season === year && c.teamRef === team);
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

test("each era has two independent, budgeted body levels", () => {
  const hashes = new Set();
  for (const { id, lods } of manifest.bodies) {
    const levels = wear.bodies[id];
    expect(levels.map(v => v.level)).toEqual(lods.map(v => v.level));
    expect(levels[0].triangles).toBeGreaterThan(levels[1].triangles);
    for (const v of levels) {
      expect(v.file).toBe(`driver/${id.replace("driver-", "racewear-")}.${v.level}.glb`);
      expect(v.bytes).toBeLessThanOrEqual(shells.driver.budgetBytes[v.level]);
      expect(v.sha256).toMatch(/^[a-f0-9]{64}$/);
      hashes.add(v.sha256);
    }
  }
  expect(hashes.size).toBe(12);
});

test("a late distance load cannot displace the close body or cause repeated loads", async () => {
  const pending = [];
  const load = jest.fn(() => new Promise(resolve => pending.push(resolve)));
  const show = jest.fn();
  const update = racewearLevels({ body, closeUp: false, load, install: v => v, show });
  update(1);
  pending[1]("near");
  await flush();
  pending[0]("far");
  await flush();
  const mid = (figure.steer.detailDistanceM + figure.steer.detailReleaseM) / 2;
  update(mid);
  expect(show.mock.calls).toEqual([["near", null]]);
  update(40);
  update(mid);
  expect(show).toHaveBeenLastCalledWith("far", "near");
  update(1);
  expect(show).toHaveBeenLastCalledWith("near", "far");
  expect(load).toHaveBeenCalledTimes(2);
  expect(load.mock.calls[0][1].family.hash).toEqual(wear.hash);
});

test("a missing download falls back to the original rig for that era", async () => {
  const show = jest.fn();
  const original = jest.fn(async entry => entry.file);
  const load = jest.fn(async () => { throw new Error("offline"); });
  const update = racewearLevels({ body, closeUp: true, load, original, install: v => v, show });
  update(100);
  await flush();
  expect(show).toHaveBeenCalledWith(body.lods[0].file, null);
  expect(load).toHaveBeenCalledTimes(1);
});

// RF-3D-04/05, RNF-02, SRS §7.2. The visor can be selected before the first body arrives.
test.each([false, true])("visor isolates the face across cars, downloads and LOD changes (fallback %s)", async fallback => {
  const scene = new THREE.Group();
  const material = name => new THREE.MeshStandardMaterial({ name });
  const face = new THREE.Mesh(new THREE.BoxGeometry(), [material("skin.001"), material("eyes"), material("race_gloves")]);
  face.name = "face-and-gloves";
  const hood = new THREE.Mesh(new THREE.BoxGeometry(), material("balaclava"));
  hood.name = "hood";
  scene.add(face, hood);
  const load = async url => {
    if (fallback && url.includes("racewear-")) throw new Error("offline");
    return { scene };
  };
  const makeCar = () => {
    const car = new THREE.Group();
    car.userData = { asset: carFor(2013, "ferrari"), shown: true };
    dressDriver(car, { year: 2013, team: { color: "#cc1111" } }, { load, isPublic: false });
    return car;
  };
  const ctx = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  try {
    const car = makeCar();
    const rival = makeCar();
    const driver = car.userData.driver;
    const check = (target, visible) => {
      const body = target.getObjectByName("driver-body");
      const [skin, eyes, gloves] = body.getObjectByName(face.name).material;
      expect([skin.visible, eyes.visible, body.getObjectByName(hood.name).material.visible]).toEqual([visible, visible, visible]);
      expect(gloves.visible).toBe(true);
      expect(target.getObjectByName("driver-head").visible).toBe(visible);
      return body;
    };
    setOwnHeadHidden(car, true);
    await flush();
    const far = check(car, false);
    driver.setBodyDistance(0);
    await flush();
    expect(check(car, false)).not.toBe(far);
    check(rival, true);
    expect(face.material[0].visible).toBe(true);
    setOwnHeadHidden(car, false);
    setOwnHeadHidden(rival, true);
    check(car, true);
    check(rival, false);
    driver.setBodyDistance(100);
    expect(check(car, true)).toBe(far);
    setOwnHeadHidden(rival, false);
    check(rival, true);
  } finally {
    ctx.mockRestore();
  }
});

test.each([-1, 1])("the elbow bends inside the sidewall with the wrist still on the grip (%i)", side => {
  const shoulder = new THREE.Vector3(0, 0.6, side * 0.2);
  const elbow = new THREE.Vector3(0.18, 0.42, side * 0.29);
  const wrist = new THREE.Vector3(0.4, 0.52, side * 0.19);
  const pole = new THREE.Vector3(0, -1, -side * figure.steer.elbowInward);
  const target = solveTwoBone(shoulder, elbow, wrist, wrist, pole);
  expect(Math.abs(target.elbow.z)).toBeLessThan(0.2);
  expect(target.wrist.distanceTo(wrist)).toBeLessThan(1e-6);
});

test.each([[1988, "mclaren"], [1994, "ferrari"]])("hands use the split rim of the %i %s", (year, team) => {
  const asset = carFor(year, team);
  const node = steeringOf(asset).node;
  const seat = seatFor({ year, asset });
  expect(seat.wheel.centre).toEqual(glbPointToCar(node.pivot, asset.metrics.wheelbaseM));
  const [a, b] = seat.grips.map(p => new THREE.Vector3(...p));
  expect(a.distanceTo(b)).toBeCloseTo((node.extentM.side[1] - node.extentM.side[0]) * figure.seat.gripShare, 5);
});

function rigFor(year, team) {
  const car = new THREE.Group();
  const placeholder = new THREE.Group();
  const pivot = new THREE.Group();
  const rim = new THREE.Mesh();
  rim.name = "steering-wheel";
  pivot.add(rim);
  placeholder.userData.steering = { pivot };
  car.userData = { asset: carFor(year, team), placeholder, shown: true };
  const ctx = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  try {
    const driver = dressDriver(car, { year, team: { color: "#cc1111" } }, { load: () => new Promise(() => {}), isPublic: false });
    driver.steer(0.35);
    return driver.rigs[0];
  } finally {
    ctx.mockRestore();
  }
}

test.each([[2023, "ferrari"], [2025, "mclaren"]])("the empty %i %s cockpit receives a moving wheel", (year, team) => {
  const { reserveWheel } = rigFor(year, team);
  expect(reserveWheel.quaternion.angleTo(reserveWheel.userData.restQuaternion)).toBeCloseTo(0.35);
});

test("the 1998 McLaren keeps its fixed wheel", () => {
  const rig = rigFor(1998, "mclaren");
  expect(rig.reserveWheel).toBeUndefined();
  expect(rig.seat.grips[1]).toEqual(figure.seat.fixedGripsM["1998-mclaren"]);
});

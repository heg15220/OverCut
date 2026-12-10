/**
 * INCIDENTS INC-5 §5 (RF-DEV-08, RF-3D-02, RF-3D-05): three/fx/carDamage.js on the procedural car and on GLB-like
 * nodes - endplate off, wing tilted, wing hidden, broken suspension in camber, puncture on the rim.
 */

import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";
import { buildCar } from "../carModel";
import { damageNodesOf } from "../assets/assetCar";
import { applyDamage, damageKeyOf, damageLookOf } from "./carDamage";

const OK = { frontWing: 0, rearWing: 0, floor: 0, susp: [0, 0, 0, 0], puncture: [false, false, false, false] };

describe("daños en la vista (INC-5)", () => {
  it("el aspecto de cada estado (RF-DEV-08: perfecto, leve, grave, destruido)", () => {
    const none = damageLookOf(null);
    expect(none.wing.state).toBe(0);
    expect(none.rimSparks).toEqual([]);
    const light = damageLookOf({ ...OK, frontWing: 1 }, "car-7");
    expect(["l", "r"]).toContain(light.wing.plate);
    expect(light.wing.hidden).toBe(false);
    const heavy = damageLookOf({ ...OK, frontWing: 2 }, "car-7");
    expect(Math.abs(heavy.wing.roll)).toBeCloseTo((LOOK.fx.damage.frontWing.tiltRollDeg * Math.PI) / 180, 9);
    expect(heavy.wing.plate).toBe(light.wing.plate);
    expect(damageLookOf({ ...OK, frontWing: 3 }).wing.hidden).toBe(true);
    const broken = damageLookOf({ ...OK, susp: [0, 2, 0, 0], puncture: [false, false, false, true] });
    expect(broken.wheels.fr.camber).toBeCloseTo((LOOK.fx.damage.suspension.camberDeg[1] * Math.PI) / 180, 9);
    expect(broken.bodyRoll).toBeGreaterThan(0);
    expect(broken.bodyPitch).toBeLessThan(0);
    expect(broken.wheels.rr.drop).toBeCloseTo(LOOK.fx.damage.puncture.dropM, 9);
    expect(broken.rimSparks).toEqual(["rr"]);
    expect(damageKeyOf(OK)).toBe("00000000000");
    expect(damageKeyOf({ ...OK, frontWing: 3 })).not.toBe(damageKeyOf(OK));
  });

  it("coche procedural: grupo front_wing con sus placas; daño aplicado y deshecho", () => {
    // jsdom has no 2D canvas for the livery texture (as aeroFlaps.test.js).
    const getContext = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() =>
      new Proxy({}, { get: (target, key) => (key in target ? target[key] : () => ({ addColorStop: () => {} })), set: (target, key, value) => { target[key] = value; return true; } }),
    );
    let car;
    try {
      car = buildCar({ year: 2012, color: "#cc0000" });
    } finally {
      getContext.mockRestore();
    }
    const wing = car.getObjectByName("front_wing");
    expect(wing).toBeTruthy();
    expect(car.getObjectByName("front_wing_ep_l")).toBeTruthy();
    expect(car.getObjectByName("front_wing_ep_r")).toBeTruthy();
    const rest = wing.quaternion.clone();
    car.userData.setDamage(damageLookOf({ ...OK, frontWing: 2 }, "x"));
    expect(wing.quaternion.angleTo(rest)).toBeGreaterThan(0.05);
    car.userData.setDamage(damageLookOf({ ...OK, frontWing: 3 }, "x"));
    expect(wing.visible).toBe(false);
    const fr = car.userData.wheels.find((w) => w.pivot.position.x > 0 && w.pivot.position.z > 0).pivot;
    const y0 = fr.position.y;
    car.userData.setDamage(damageLookOf({ ...OK, susp: [0, 2, 0, 0] }, "x"));
    expect(fr.rotation.x).toBeGreaterThan(0.2);
    expect(fr.position.y).toBeLessThan(y0);
    car.userData.setDamage(damageLookOf(null));
    expect(wing.visible).toBe(true);
    expect(wing.quaternion.angleTo(rest)).toBeLessThan(1e-9);
    expect(fr.position.y).toBeCloseTo(y0, 9);
    expect(fr.rotation.x).toBe(0);
  });

  it("GLB: nodos front_wing / placas / ruedas; nunca en un modelo ND", () => {
    const scene = new THREE.Group();
    const wing = new THREE.Group();
    wing.name = "front_wing";
    const epl = new THREE.Group();
    epl.name = "front_wing_ep_l";
    wing.add(epl);
    scene.add(wing);
    const wheel = new THREE.Group();
    wheel.name = "wheel_fl";
    wheel.position.set(-0.7, 0.33, -3.4);
    scene.add(wheel);
    const nodes = damageNodesOf(scene, { wheel_fl: wheel }, { license: "CC-BY-4.0" });
    expect(nodes.wing.node).toBe(wing);
    expect(nodes.plates.l).toBe(epl);
    applyDamage(nodes, damageLookOf({ ...OK, frontWing: 1, susp: [2, 0, 0, 0] }, "seed-left-or-right"));
    expect(wheel.rotation.order).toBe("YZX");
    // Left wheel: its top leans outwards (towards -X in the GLB frame).
    expect(wheel.rotation.z).toBeGreaterThan(0);
    expect(damageNodesOf(scene, { wheel_fl: wheel }, { license: "CC-BY-ND-4.0" })).toBeNull();
    expect(damageNodesOf(scene, { wheel_fl: wheel }, { license: "CC-BY-4.0", allowRecolor: false })).toBeNull();
  });
});

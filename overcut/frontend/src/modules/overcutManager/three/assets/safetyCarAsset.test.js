/**
 * The safety car's GLB (three/assets/safetyCarAsset.js, data/safety-car.json; RF-3D-01, RF-3D-02, RF-3D-05,
 * RF-3D-06, RNF-03, RNF-07, SRS §3.3/§7.3, criterio 7.2).
 */

import * as THREE from "three";
import Ajv from "ajv";
import React from "react";
import { render, screen } from "@testing-library/react";
import DATA from "../../data/safety-car.json";
import schema from "../../engine/packs/schema/safety-car.schema.json";
import broadcast from "../../data/balance/broadcast.json";
import { paintLights, poseLevel, safetyCarAsset, safetyCarLevel, safetyCarUrl, wheelTurnOf, createSafetyCarAsset, primeSafetyCar } from "./safetyCarAsset";
import { easeAttitude, scAttitudeOf } from "../safetyCarView";
import { circuitFor } from "../../engine/venue";
import dynamics from "../../data/balance/safety-car-dynamics.json";
import { SafetyCarCredit } from "../Showroom";
import { buildSafetyCar } from "../safetyCarModel";

jest.mock("./loader", () => ({ loadGltfUrl: jest.fn(), __pending: [] }));

const loader = require("./loader");

// CRA resets mock implementations before each test: set it where it is used.
const holdLoads = () => {
  loader.__pending.length = 0;
  loader.loadGltfUrl.mockImplementation((url) => new Promise((resolve, reject) => loader.__pending.push({ url, resolve, reject })));
};

/** A stand-in glTF scene with the nodes and materials data/safety-car.json promises. */
const fakeGltf = () => {
  const scene = new THREE.Group();
  ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"].forEach((name) => {
    const wheel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial());
    wheel.name = name;
    scene.add(wheel);
  });
  ["sc_light_l", "sc_light_r"].forEach((name) => {
    const material = new THREE.MeshStandardMaterial();
    material.name = name;
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), material));
  });
  return { scene };
};

const placeholder = () => {
  const group = new THREE.Group();
  group.userData.setLights = jest.fn();
  group.userData.roll = jest.fn();
  return group;
};

describe("data/safety-car.json", () => {
  test("passes its schema: convention of the cars, two light halves, every LOD under 8 MB (RNF-03)", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(schema, DATA)).toBe(true);
    DATA.lods.forEach((lod) => expect(lod.bytes).toBeLessThanOrEqual(8 * 1024 * 1024));
  });

  test("credits a CC BY model as modified and keeps it out of public builds (SRS §3.3, §7.3)", () => {
    expect(DATA.license).toBe("CC-BY-4.0");
    expect(DATA.modified).toBe(true);
    expect(DATA.attribution).toContain(DATA.author);
    expect(DATA.riskRipped).toBe(true);
    expect(safetyCarAsset({ isPublic: true })).toBeNull();
    expect(safetyCarAsset({ isPublic: false })).toBe(DATA);
  });

  test("its URLs are versioned by its hash (RNF-04)", () => {
    expect(safetyCarUrl("safety-car.lod0.glb")).toContain(`/manager-assets/safety-car/safety-car.lod0.glb?v=${DATA.hash}`);
  });
});

describe("the safety car's GLB in the view", () => {
  test("a wheel turns backwards about its own X by the distance over its radius", () => {
    expect(wheelTurnOf(0.33 * Math.PI, 0.33)).toBeCloseTo(-Math.PI, 9);
    expect(wheelTurnOf(5, 0)).toBe(0);
  });

  test("a level is turned to +X forward, centred on the wheelbase, with its wheels and its own light materials", () => {
    const gltf = fakeGltf();
    const level = safetyCarLevel(gltf);
    const scene = level.children[0];
    expect(scene.rotation.y).toBeCloseTo(-Math.PI / 2, 9);
    expect(scene.position.x).toBeCloseTo(-DATA.metrics.wheelbaseM / 2, 9);
    expect(level.userData.wheels.map((wheel) => wheel.node.name)).toEqual(["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"]);
    expect(level.userData.lights.map((light) => light.index).sort()).toEqual([0, 1]);
    // Copies: the loaded file's materials are never touched (another race reuses the parsed file).
    const original = [];
    gltf.scene.traverse((node) => node.isMesh && original.push(node.material));
    level.userData.lights.forEach(({ material }) => expect(original).not.toContain(material));
  });

  test("the light bar flashes each half as the procedural one (broadcast.json scView.model)", () => {
    const level = safetyCarLevel(fakeGltf());
    paintLights(level, [1, 0]);
    const byIndex = Object.fromEntries(level.userData.lights.map(({ index, material }) => [index, material]));
    expect(byIndex[0].emissiveIntensity).toBeCloseTo(broadcast.scView.model.emissiveOn, 9);
    expect(byIndex[1].emissiveIntensity).toBe(0);
    expect(byIndex[0].color.getHexString()).toBe(new THREE.Color(broadcast.scView.model.lightBase).getHexString());
    expect(byIndex[1].color.getHexString()).toBe(new THREE.Color(broadcast.scView.model.lightOff).getHexString());
  });

  test("the placeholder shows until a level arrives, and stays if loading fails; lights and wheels drive both (RF-3D-02)", async () => {
    holdLoads();
    const stand = placeholder();
    const car = createSafetyCarAsset({ asset: DATA, placeholder: stand, renderer: null });
    expect(stand.visible).toBe(true);
    expect(loader.__pending.map((p) => p.url)[0]).toContain(DATA.lods[DATA.lods.length - 1].file);
    car.userData.setLights([1, 0]);
    car.userData.roll(2);
    expect(stand.userData.setLights).toHaveBeenCalledWith([1, 0]);
    expect(stand.userData.roll).toHaveBeenCalledWith(2);
    // Every level but one fails: the one that arrives shows, already posed.
    loader.__pending.slice(1).forEach((p) => p.reject(new Error("offline")));
    loader.__pending[0].resolve(fakeGltf());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(stand.visible).toBe(false);
    expect(car.userData.loaded).toBe(1);
    const level = car.children.find((child) => child.isLOD).levels[0].object;
    const lit = level.userData.lights.find((light) => light.index === 0).material;
    expect(lit.emissiveIntensity).toBeCloseTo(broadcast.scView.model.emissiveOn, 9);
    level.userData.wheels.forEach(({ node, radius }) => expect(node.rotation.x).toBeCloseTo(wheelTurnOf(2, radius), 9));

    holdLoads();
    const lonely = placeholder();
    createSafetyCarAsset({ asset: DATA, placeholder: lonely, renderer: null });
    loader.__pending.forEach((p) => p.reject(new Error("offline")));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(lonely.visible).toBe(true);
  });
});

describe("the car of public builds and the opening shot (RF-3D-02, SRS §7.3)", () => {
  test("asks for the lightest level ahead of the grid, and for nothing where the model may not be shown", () => {
    holdLoads();
    primeSafetyCar(null, null);
    expect(loader.__pending).toHaveLength(0);
    primeSafetyCar(null, DATA);
    expect(loader.__pending.map((p) => p.url)).toEqual([safetyCarUrl(DATA.lods[DATA.lods.length - 1].file)]);
    loader.__pending[0].reject(new Error("offline"));
  });
  test("the car in code stands on the ground, the size of a real one, and answers to the same three calls", () => {
    const car = buildSafetyCar();
    const size = new THREE.Box3().setFromObject(car, true);
    expect(size.min.y).toBeGreaterThan(-0.01);
    expect(size.min.y).toBeLessThan(0.02);
    const [length, height, width] = [size.max.x - size.min.x, size.max.y - size.min.y, size.max.z - size.min.z];
    expect(length).toBeGreaterThan(4.3);
    expect(length).toBeLessThan(4.9);
    expect(width).toBeLessThan(2.2);
    expect(height).toBeLessThan(1.5);
    car.userData.setLights([1, 0]);
    const lights = [];
    car.traverse((node) => node.material?.emissive?.getHexString() === new THREE.Color(broadcast.scView.model.lightOn).getHexString() && lights.push(node.material.emissiveIntensity));
    expect(lights.sort()).toEqual([0, broadcast.scView.model.emissiveOn]);
    car.userData.roll(2);
    car.userData.setAttitude({ pitch: 0.05, roll: 0, steer: 0.1 });
    expect(car.children[0].rotation.z).toBeCloseTo(0.05, 9);
  });
});

describe("PF-3: the body pitches and rolls, the front wheels steer (PISTA-FLUIDA; RF-3D-04, RF-3D-05)", () => {
  /** A level with a body (a nose marker at -Z and a right-flank marker at +X) on the GLB's convention. */
  const posed = () => {
    const gltf = fakeGltf();
    const body = new THREE.Group();
    body.name = "body";
    body.position.set(0, 0.8, -1.35);
    const nose = new THREE.Object3D();
    nose.position.set(0, 0, -2.3);
    const flank = new THREE.Object3D();
    flank.position.set(0.95, 0, 0);
    body.add(nose, flank);
    gltf.scene.add(body);
    const level = safetyCarLevel(gltf, DATA);
    const world = (node) => {
      level.updateMatrixWorld(true);
      return node.getWorldPosition(new THREE.Vector3());
    };
    return { level, body: level.userData.chassis.getObjectByName("body"), nose: () => world(level.getObjectByName("body").children[0]), flank: () => world(level.getObjectByName("body").children[1]) };
  };

  test("the body hangs on a chassis pivot; positive pitch raises the nose, positive roll drops the right flank", () => {
    const { level, nose, flank } = posed();
    expect(level.userData.chassis).toBeDefined();
    const nose0 = nose().y;
    const flank0 = flank().y;
    poseLevel(level, { pitch: 0.02 });
    expect(nose().y).toBeGreaterThan(nose0 + 0.02);
    poseLevel(level, { pitch: -0.02 });
    expect(nose().y).toBeLessThan(nose0 - 0.02);
    poseLevel(level, { roll: 0.02 });
    expect(flank().y).toBeLessThan(flank0 - 0.01);
    // The wheels never move with the body.
    level.userData.wheels.forEach(({ node }) => expect(node.parent.name).not.toBe("chassis"));
  });

  test("steering turns the front wheels to the side of the turn and leaves the rear ones straight", () => {
    const { level } = posed();
    poseLevel(level, { steer: 0.2 });
    level.userData.wheels.forEach(({ node, front }) => {
      const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(node.quaternion);
      // In the GLB's frame the right is +X.
      if (front) expect(ahead.x).toBeGreaterThan(0.15);
      else expect(Math.abs(ahead.x)).toBeLessThan(1e-9);
    });
  });

  test("the attitude follows the physics: braking dives, a left turn rolls the body out to the right, eased by the suspension", () => {
    const monza = circuitFor({ name: "Italian Grand Prix", circuit: "monza" }, 2005);
    expect(scAttitudeOf({ phase: "TRAIN", s: 0.5, v: 40, a: -10 }, monza, 2012).pitch).toBeLessThan(0);
    expect(scAttitudeOf({ phase: "TRAIN", s: 0.5, v: 40, a: 6 }, monza, 2012).pitch).toBeGreaterThan(0);
    // Find a left and a right bend along the lap (the sign of the path's own curvature).
    let left = null;
    let right = null;
    for (let k = 0; k < 400 && (!left || !right); k += 1) {
      const at = scAttitudeOf({ phase: "TRAIN", s: k / 400, v: 30, a: 0 }, monza, 2012);
      if (at.ay < -5 && !left) left = at;
      if (at.ay > 5 && !right) right = at;
    }
    expect(left.roll).toBeGreaterThan(0);
    expect(left.steer).toBeLessThan(0);
    expect(right.roll).toBeLessThan(0);
    expect(right.steer).toBeGreaterThan(0);
    // 1 g of cornering rolls the body by the data's gradient.
    expect(Math.abs(left.roll) / (Math.abs(left.ay) / dynamics.g)).toBeCloseTo((dynamics.view.rollDegPerG * Math.PI) / 180, 6);
    const eased = easeAttitude({ roll: 0, pitch: 0, steer: 0 }, { roll: 0.1, pitch: 0, steer: 0 }, 0.05);
    expect(eased.roll).toBeGreaterThan(0);
    expect(eased.roll).toBeLessThan(0.1);
    expect(easeAttitude(eased, { roll: 0.1, pitch: 0, steer: 0 }, 0).roll).toBe(eased.roll);
  });
});

describe("the showroom credits the safety car (RF-3D-06, criterio 7.2)", () => {
  test("from 1993 (SRS §6.2: no safety car before), with author, licence and that it was modified", () => {
    const { unmount } = render(<SafetyCarCredit year={1990} />);
    expect(screen.queryByTestId("safety-car-credit")).toBeNull();
    unmount();
    render(<SafetyCarCredit year={2010} />);
    const credit = screen.getByTestId("safety-car-credit");
    expect(credit.textContent).toContain(DATA.title);
    expect(credit.textContent).toContain(DATA.author);
    expect(credit.textContent).toContain(DATA.license);
  });
});

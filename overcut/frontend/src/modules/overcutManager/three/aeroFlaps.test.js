/**
 * Moving wing flaps in the live view (RF-3D-02, RF-3D-04, RF-3D-05; RF-SIM-05, RF-SIM-08; RNF-02,
 * RNF-07; SRS §6.2): the era rows, the pure easing, the procedural car's pivots, the GLB hook, the
 * race clock's trail and the Race3D wiring.
 */

import fs from "fs";
import path from "path";
import * as THREE from "three";
import Ajv from "ajv";
import cameraData from "../data/balance/cameras.json";
import cameraSchema from "../engine/packs/schema/cameras.schema.json";
import { AERO_FLAPS, aeroFlapsFor, flapEase, flapStep, frontFlapAngle, rearFlapAngle, targetOf } from "./aeroFlaps";
import { bodyGeometry, carSpec } from "./carBody";
import { flapNodesOf, poseFlap } from "./assets/assetCar";
import { wingsAt } from "../components/raceClock";

jest.mock("./assets/loader", () => ({ loadGltf: jest.fn(() => new Promise(() => {})) }));

describe("aeroFlaps data (RNF-07, SRS §6.2)", () => {
  test("validates against cameras.schema.json", () => {
    const validate = new Ajv({ allErrors: true, strict: true }).compile(cameraSchema);
    expect(validate(cameraData)).toBe(true);
  });

  test("no moving flap before 2011; DRS 2011-2025 on the rear only; active aero from 2026 front and rear", () => {
    for (let year = 1950; year <= 2010; year += 1) expect(aeroFlapsFor(year)).toBeNull();
    for (let year = 2011; year <= 2025; year += 1) {
      const row = aeroFlapsFor(year);
      expect(row.kind).toBe("drs");
      expect(row.front).toBeNull();
      expect(row.rear.gapMm).toBeGreaterThan(0);
    }
    const row = aeroFlapsFor(2026);
    expect(row.kind).toBe("activeAero");
    expect(frontFlapAngle(row)).toBeGreaterThan(0);
    expect(aeroFlapsFor(2012).rear.gapMm).toBe(50);
    expect(aeroFlapsFor(2013).rear.gapMm).toBe(50);
    expect(aeroFlapsFor(2014).rear.gapMm).toBe(65);
    expect(aeroFlapsFor(2018).rear.gapMm).toBe(65);
    expect(aeroFlapsFor(2019).rear.gapMm).toBe(85);
  });
});

describe("pure easing (RNF-02)", () => {
  test("the rear flap's angle lifts its leading edge by the slot gap", () => {
    const chord = 0.26;
    const angle = rearFlapAngle(aeroFlapsFor(2019), chord);
    expect(chord * Math.sin(angle)).toBeCloseTo(0.085, 6);
    expect(rearFlapAngle(null, chord)).toBe(0);
    expect(rearFlapAngle(aeroFlapsFor(2019), 0)).toBe(0);
  });

  test("HUD-PIT HP-3: never past maxRearAngleRad (< 25°), however short the model's flap", () => {
    const cap = AERO_FLAPS.maxRearAngleRad;
    expect(cap).toBeLessThan((25 * Math.PI) / 180);
    expect(rearFlapAngle(aeroFlapsFor(2019), 0.1)).toBeCloseTo(cap, 9);
    expect(rearFlapAngle(aeroFlapsFor(2012), 0.08)).toBeCloseTo(cap, 9);
    expect(rearFlapAngle(aeroFlapsFor(2012), 0.3)).toBeCloseTo(Math.asin(0.05 / 0.3), 9);
    expect(rearFlapAngle(aeroFlapsFor(2019), 0.1, { maxRearAngleRad: 0 })).toBeCloseTo(Math.asin(0.85), 9);
  });

  test("opens at openSec and closes at closeSec, clamped, still with dt 0", () => {
    const { openSec, closeSec } = AERO_FLAPS;
    expect(flapStep(0, 1, openSec / 2)).toBeCloseTo(0.5, 6);
    expect(flapStep(0, 1, openSec * 3)).toBe(1);
    expect(flapStep(1, 0, closeSec / 2)).toBeCloseTo(0.5, 6);
    expect(flapStep(1, 0, closeSec * 3)).toBe(0);
    expect(flapStep(0.4, 1, 0)).toBe(0.4);
    expect(flapStep(undefined, 1, openSec)).toBe(1);
    expect(flapStep(0.6, undefined, closeSec)).toBeCloseTo(0, 6);
    expect(flapEase(0)).toBe(0);
    expect(flapEase(1)).toBe(1);
    expect(flapEase(0.5)).toBeCloseTo(0.5, 6);
    expect(targetOf(undefined)).toBe(0);
    expect(targetOf(1.4)).toBe(1);
    expect(targetOf(0.3)).toBe(0.3);
  });
});

describe("procedural car (RF-3D-02, RF-3D-05)", () => {
  test("bodyGeometry splits the moving flaps out only in their years", () => {
    expect(bodyGeometry(carSpec(2010)).flaps).toHaveLength(0);
    expect(bodyGeometry(carSpec(2008)).flaps).toHaveLength(0);
    [2011, 2014, 2018, 2024].forEach((year) => {
      const flaps = bodyGeometry(carSpec(year)).flaps;
      expect(flaps.map((flap) => flap.part)).toEqual(["rear"]);
      expect(flaps[0].maxAngle).toBeGreaterThan(0.1);
      expect(flaps[0].maxAngle).toBeLessThan(0.8);
      expect(flaps[0].geometry.getAttribute("position").count).toBeGreaterThan(0);
    });
    const parts = bodyGeometry(carSpec(2026)).flaps.map((flap) => flap.part);
    expect(parts.filter((part) => part === "rear")).toHaveLength(1);
    expect(parts.filter((part) => part === "front").length).toBeGreaterThanOrEqual(1);
    // A believable turn in every year with a rear flap (no 60° flap on the three-element 2026 wing).
    [2011, 2019, 2022, 2026].forEach((year) => bodyGeometry(carSpec(year)).flaps.forEach((flap) => expect(flap.maxAngle).toBeLessThan(0.55)));
  });

  test("the rear flap pivots on its trailing edge: opening lifts the leading edge", () => {
    const [flap] = bodyGeometry(carSpec(2024)).flaps;
    flap.geometry.computeBoundingBox();
    // The flap lies ahead of (+x) its hinge, the trailing edge.
    expect(flap.geometry.boundingBox.max.x).toBeGreaterThan(0.1);
    const lead = new THREE.Vector3(flap.geometry.boundingBox.max.x, 0, 0);
    const before = lead.y;
    lead.applyAxisAngle(new THREE.Vector3(0, 0, 1), flap.maxAngle);
    expect(lead.y).toBeGreaterThan(before);
  });

  test("buildCar: setAero turns the pivots by the eased opening", () => {
    const getContext = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() =>
      new Proxy({}, { get: (target, key) => (key in target ? target[key] : () => ({ addColorStop: () => {} })), set: (target, key, value) => { target[key] = value; return true; } }),
    );
    try {
      // eslint-disable-next-line global-require
      const { buildCar } = require("./carModel");
      const old = buildCar({ year: 2008, color: "#c8102e" });
      expect(old.userData.flaps).toHaveLength(0);
      expect(() => old.userData.setAero(1, 1)).not.toThrow();
      const car = buildCar({ year: 2024, color: "#c8102e" });
      const [rear] = car.userData.flaps;
      expect(car.getObjectByName("flap-rear")).toBe(rear.pivot);
      car.userData.setAero(0, 0);
      expect(rear.pivot.rotation.z).toBe(0);
      car.userData.setAero(1, 0);
      expect(rear.pivot.rotation.z).toBeCloseTo(rear.maxAngle, 6);
      car.userData.setAero(0.5, 0);
      expect(rear.pivot.rotation.z).toBeCloseTo(rear.maxAngle * 0.5, 6);
      const next = buildCar({ year: 2026, color: "#c8102e" });
      next.userData.setAero(0, 1);
      next.userData.flaps.forEach((flap) => expect(flap.pivot.rotation.z).toBeCloseTo(flap.part === "front" ? flap.maxAngle : 0, 6));
    } finally {
      getContext.mockRestore();
    }
  });
});

describe("GLB hook (RF-3D-05)", () => {
  const sceneWith = (...names) => {
    const scene = new THREE.Group();
    names.forEach((name) => {
      const node = new THREE.Object3D();
      node.name = name;
      node.rotation.x = 0.1;
      scene.add(node);
    });
    return scene;
  };

  test("named flap nodes only in a year with moving flaps; none named, none moved", () => {
    const scene = sceneWith("drs_flap", "fw_flap_l");
    expect(flapNodesOf(scene, { season: 2012 })).toEqual([]);
    expect(flapNodesOf(scene, { season: 2008, flapNodes: { rear: { node: "drs_flap" } } })).toEqual([]);
    const [rear] = flapNodesOf(scene, { season: 2012, flapNodes: { rear: { node: "drs_flap", chordM: 0.2 }, front: [{ node: "fw_flap_l" }] } });
    expect(rear.part).toBe("rear");
    expect(rear.axis).toBe("x");
    expect(rear.rest).toBeCloseTo(0.1, 6);
    const nodes = flapNodesOf(scene, { season: 2026, flapNodes: { rear: { node: "drs_flap" }, front: [{ node: "fw_flap_l", sign: -1 }, { node: "missing" }] } });
    expect(nodes.map((node) => node.part)).toEqual(["rear", "front"]);
    expect(nodes[1].sign).toBe(-1);
  });
});

describe("HUD-PIT HP-3 §4.6 test 1 and 3: car-flaps.json into levelFrom, setAero on the nodes (RF-3D-01, RF-3D-05, RF-SIM-08)", () => {
  const ROW = { status: "split", modified: true, rear: { node: "aero_flap_rear", axis: "x", sign: 1, chordM: 0.21, hingeM: [0, 0.95, 0.4] }, front: [{ node: "aero_flap_front_l", axis: "x", sign: 1, chordM: 0.3, hingeM: [-0.36, 0.23, -4.2] }, { node: "aero_flap_front_r", axis: "x", sign: 1, chordM: 0.3, hingeM: [0.36, 0.23, -4.2] }] };
  const gltfWith = (...names) => {
    const scene = new THREE.Group();
    names.forEach((name) => {
      const node = new THREE.Object3D();
      node.name = name;
      scene.add(node);
    });
    return { scene };
  };
  const nodesOf = (holder) => holder.userData.flapNodes.map((flap) => [flap.part, flap.node.name]);

  test("a measured front hinge keeps both bearings fixed through repeated direction changes", () => {
    const { scene } = gltfWith("left", "right", "aft");
    const rest = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.18);
    scene.getObjectByName("left").quaternion.copy(rest);
    const pair = ["left", "right"].map((node, i) => ({
      node, angleRad: 0.127, hinge: [1, i ? 0.085 : -0.085, i ? 0.127 : -0.127],
    }));
    const [rear, left, right] = flapNodesOf(scene, {
      season: 2026, formulaId: "test", flapNodes: { front: pair, rear: { node: "aft", angleRad: 0.228 } },
    });
    expect(rear.maxAngle).toBeCloseTo(0.228, 6);
    for (const flap of [left, right]) {
      const initial = flap.node.quaternion.clone();
      const point = flap.direction.clone().multiplyScalar(0.217);
      const centre = point.clone().applyQuaternion(initial);
      for (let i = 0; i < 10; i += 1) {
        poseFlap(flap, 1);
        expect(flap.node.quaternion.angleTo(initial)).toBeCloseTo(0.127, 6);
        expect(point.clone().applyQuaternion(flap.node.quaternion).distanceTo(centre)).toBeLessThan(1e-10);
        poseFlap(flap, 0);
        expect(flap.node.quaternion.equals(initial)).toBe(true);
      }
    }
  });

  test("invalid or uncalibrated hinges fall back to the season without NaNs", () => {
    const { scene } = gltfWith("left", "aft");
    const [rear, front] = flapNodesOf(scene, {
      season: 2026, formulaId: "test", flapNodes: {
        front: [{ node: "left", angleRad: NaN, hinge: [0, 0, 0] }], rear: { node: "aft", angleRad: 2 },
      },
    });
    expect(rear.maxAngle).toBe(AERO_FLAPS.maxRearAngleRad);
    expect(front.direction).toBeUndefined();
    poseFlap(front, 1);
    expect(front.node.rotation.x).toBeCloseTo(frontFlapAngle(aeroFlapsFor(2026)), 8);
  });

  test("a split row fills flapNodes in levelFrom (rear with the measured chord); fallback or no row, none", () => {
    // eslint-disable-next-line global-require
    const { levelFrom } = require("./assets/assetCar");
    // eslint-disable-next-line global-require
    const carFlaps = require("./assets/carFlaps");
    const gltf = gltfWith("aero_flap_rear", "aero_flap_front_l", "aero_flap_front_r");
    const spy = jest.spyOn(carFlaps, "carFlapsOf");
    try {
      spy.mockReturnValue(ROW);
      const held = levelFrom(gltf, { season: 2012, teamRef: "red-bull", metrics: { wheelbaseM: 3.4 } });
      expect(nodesOf(held)).toEqual([["rear", "aero_flap_rear"]]);
      expect(held.userData.flapNodes[0].maxAngle).toBeCloseTo(rearFlapAngle(aeroFlapsFor(2012), 0.21), 9);
      const next = levelFrom(gltf, { season: 2026, teamRef: "ferrari", metrics: { wheelbaseM: 3.5 } });
      expect(nodesOf(next)).toEqual([["rear", "aero_flap_rear"], ["front", "aero_flap_front_l"], ["front", "aero_flap_front_r"]]);
      spy.mockReturnValue(null);
      expect(levelFrom(gltf, { season: 2012, teamRef: "hrt", metrics: { wheelbaseM: 3.4 } }).userData.flapNodes).toEqual([]);
    } finally {
      spy.mockRestore();
    }
    // An explicit flapNodes on the entry wins over the file; none before 2011 whatever the entry says.
    expect(nodesOf(levelFrom(gltf, { season: 2008, flapNodes: { rear: { node: "aero_flap_rear" } }, metrics: {} }))).toEqual([]);
  });

  test("every season walks: no GLB node moves before 2011, only the rear in 2011-2025, rear and front from 2026 (criterio 7.2)", () => {
    // eslint-disable-next-line global-require
    const { flapNodesFrom } = require("./assets/carFlaps");
    for (let year = 1976; year <= 2026; year += 1) {
      const nodes = flapNodesFrom(ROW, year);
      if (year < 2011) expect([year, nodes]).toEqual([year, null]);
      else if (year <= 2025) expect([year, nodes.front.length, nodes.rear.node]).toEqual([year, 0, "aero_flap_rear"]);
      else expect([year, nodes.front.length]).toEqual([year, 2]);
    }
  });

  test("setAero turns each node about its local axis from rest by sign·maxAngle·flapEase, without allocating per frame", () => {
    // eslint-disable-next-line global-require
    const { createAssetCar } = require("./assets/assetCar");
    const source = fs.readFileSync(path.join(__dirname, "assets", "assetCar.js"), "utf8");
    const whole = source.slice(source.indexOf("car.userData.setAero ="), source.indexOf("const swapIn"));
    const body = whole.slice(whole.indexOf("{") + 1);
    expect(body).toContain('poseFlap(flap, flap.part === "rear" ? rear : front)');
    const pose = source.slice(source.indexOf("export const poseFlap =")).split("\n};")[0].split("=> {")[1];
    expect(pose).toMatch(/flap\.sign \* flap\.maxAngle \* flapEase/);
    expect(pose).toMatch(/flap\.node\.rotation\[flap\.axis\] = flap\.rest \+ radians/);
    expect(body + pose).not.toMatch(/new THREE|\[\.\.\.|\.map\(|\.filter\(|=> \{|\.clone\(/);
    const flap = { node: new THREE.Object3D(), axis: "x", rest: 0.21, sign: -1, maxAngle: 0.32 };
    for (const fraction of [0, 0.33, 1, 0.75, 0]) {
      poseFlap(flap, fraction);
      expect(flap.node.rotation.x).toBeCloseTo(0.21 - 0.32 * flapEase(fraction), 10);
    }
    expect(typeof createAssetCar).toBe("function");
  });
});

describe("race clock and Race3D wiring (RF-3D-04, RF-SIM-08)", () => {
  test("the trail's wo / fwo arrays ease into wingOpen / frontWingOpen; none, nothing", () => {
    const a = { wo: [0, 100], fwo: [0, 0] };
    const b = { wo: [100, 100], fwo: [50, 0] };
    expect(wingsAt(a, b, 0.5, 0)).toEqual({ wingOpen: 0.5, frontWingOpen: 0.25 });
    expect(wingsAt(a, b, 0.5, 1)).toEqual({ wingOpen: 1, frontWingOpen: 0 });
    expect(wingsAt({}, {}, 0.5, 0)).toEqual({});
  });

  test("Race3D eases each car's flaps from its pose over race time and calls setAero only on a change", () => {
    const source = fs.readFileSync(path.join(__dirname, "Race3D.js"), "utf8");
    expect(source).toMatch(/flapStep\(entry\.wing, targetOf\(pose\.wingOpen\), simDt\)/);
    expect(source).toMatch(/flapStep\(entry\.frontWing, targetOf\(pose\.frontWingOpen\), simDt\)/);
    expect(source).toMatch(/object\.userData\.setAero\(rearWing, frontWing\)/);
    expect(source).toMatch(/wing: 0, frontWing: 0/);
  });
});

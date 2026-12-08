/**
 * @jest-environment node
 */
/**
 * RF-SIM-03, RF-3D-02, RF-3D-05, RF-3D-06, RNF-07: data/car-tyres.json (tools/assets/build_assets.py tyres) passes its
 * schema, every row is a manifest car, a split row measures a plausible sidewall, and a level of a split car carries the
 * compound's marking on the measured profile.
 */

import * as THREE from "three";
import Ajv from "ajv";
import data from "../../data/car-tyres.json";
import schema from "../../engine/packs/schema/car-tyres.schema.json";
import manifest from "../../data/manager-assets.json";
import { carTyresOf, cleanProfile, tyreProfileOf } from "./carTyres";
import { levelFrom } from "./assetCar";

const WHEELS = ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"];

describe("car-tyres.json (RF-SIM-03, RNF-07)", () => {
  it("passes its schema and its summary counts its rows", () => {
    const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
    expect(validate(data) || validate.errors).toBe(true);
    const rows = Object.values(data.cars);
    expect(data.summary.cars).toBe(rows.length);
    expect(data.summary.split).toBe(rows.filter((row) => row.status === "split").length);
  });

  it("every row is a car of the manifest, and a split car is marked modified there (RF-3D-06)", () => {
    const ids = new Map(manifest.cars.map((car) => [`${car.season}-${car.teamRef}`, car]));
    Object.entries(data.cars).forEach(([id, row]) => {
      expect(ids.has(id)).toBe(true);
      if (row.status === "split") expect(ids.get(id).modified).toBe(true);
    });
  });

  it("a split row's sidewall runs from the rim to the tread with a plausible bulge on both faces", () => {
    Object.entries(data.cars)
      .filter(([, row]) => row.status === "split")
      .forEach(([id, row]) => {
        WHEELS.forEach((name) => {
          const wheel = row.wheels[name];
          // As the view uses it: the dips of a sparse radius band filled (cleanProfile).
          const rows = cleanProfile(wheel.profile);
          expect(rows[0][0]).toBeCloseTo(wheel.rimM, 2);
          expect(rows[rows.length - 1][0]).toBeCloseTo(wheel.radiusM, 2);
          expect(wheel.rimM / wheel.radiusM).toBeGreaterThan(0.4);
          rows.forEach(([, minus, plus]) => {
            expect(minus).toBeGreaterThan(0.03);
            expect(plus).toBeGreaterThan(0.03);
            expect(minus).toBeLessThan(0.45);
            expect(plus).toBeLessThan(0.45);
          });
        });
      });
  });

  it("the accessors give only split rows", () => {
    const fake = { cars: { "2012-x": { status: "split", wheels: { wheel_fl: { radiusM: 0.32, rimM: 0.18, centreM: [0, 0, 0], profile: [[0.18, 0.1, 0.1], [0.32, 0.1, 0.1]] } } }, "2012-y": { status: "fallback", reason: "tread" } } };
    expect(carTyresOf({ season: 2012, teamRef: "x" }, fake)).toBeTruthy();
    expect(carTyresOf({ season: 2012, teamRef: "y" }, fake)).toBeNull();
    expect(tyreProfileOf({ season: 2012, teamRef: "x" }, "wheel_fl", fake)).toMatchObject({ radius: 0.32, rim: 0.18 });
    expect(tyreProfileOf({ season: 2012, teamRef: "x" }, "wheel_rr", fake)).toBeNull();
  });

  it("a level of a split car puts the marking on the pipeline's profile of each wheel", () => {
    const split = manifest.cars.find((car) => carTyresOf(car));
    if (!split) return;
    const scene = new THREE.Group();
    WHEELS.forEach((name) => {
      const hub = new THREE.Object3D();
      hub.name = name;
      scene.add(hub);
    });
    const level = levelFrom({ scene }, split);
    const bands = level.userData.compoundBands.filter((band) => !band.userData.groove);
    expect(bands).toHaveLength(8);
    expect(bands.every((band) => band.userData.profileSource === "pipeline")).toBe(true);
  });
});

describe("cleanProfile (08/12/2026)", () => {
  it("fills a dip of one or two samples between higher bulges and leaves the fall-off to the tread alone", () => {
    const rows = [[0.2, 0.2, 0.2], [0.21, 0.2, 0.05], [0.22, 0.007, 0.04], [0.23, 0.19, 0.19], [0.24, 0.15, 0.15], [0.25, 0.1, 0.1]];
    const out = cleanProfile(rows);
    expect(out[2][1]).toBeCloseTo(0.19, 6);
    expect(out[1][2]).toBeCloseTo(0.19, 6);
    expect(out[2][2]).toBeCloseTo(0.19, 6);
    expect(out[4][1]).toBe(0.15);
    expect(out[5][1]).toBe(0.1);
    expect(rows[2][1]).toBe(0.007);
  });
});

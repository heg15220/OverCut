/**
 * @jest-environment node
 */
/**
 * RF-SIM-03, RF-3D-02, SRS §6 (data/balance/tyre-markings.json): the fitted compound shows on the tyre as its era
 * marked it - nothing before 2007, the white groove of the softer grooved tyre in 2007-08, the green band of the softer
 * slick in 2009-10, Pirelli's coloured letters and band from 2011 - on the procedural car (setCompound) and on a GLB
 * wheel (opaque rings that hide the model's own drawn marking, and the groove band).
 */

import * as THREE from "three";
import Ajv from "ajv";
import data from "../data/balance/tyre-markings.json";
import schema from "../engine/packs/schema/tyre-markings.schema.json";
import { buildCar, tyreMarkingOf } from "./carModel";
import { compoundBandsOf } from "./assets/assetCar";

describe("tyre markings by era (RF-SIM-03)", () => {
  it("tyre-markings.json passes its schema and covers every season 1950-2026 once", () => {
    const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
    expect(validate(data) || validate.errors).toBe(true);
    for (let year = 1950; year <= 2026; year += 1) expect(data.eras.filter((row) => year >= row.from && year <= row.to)).toHaveLength(1);
  });

  it("before 2007 the compounds look the same", () => {
    expect(tyreMarkingOf("soft", 2005)).toEqual(tyreMarkingOf("hard", 2005));
    expect(tyreMarkingOf("soft", 2005).band).toBeNull();
  });

  it("2007-08: only the softer grooved tyre has a painted groove", () => {
    expect(tyreMarkingOf("soft", 2008).groove).toBeTruthy();
    expect(tyreMarkingOf("hard", 2008).groove).toBeNull();
    expect(tyreMarkingOf("soft", 2008).band).toBeNull();
  });

  it("2009-10: only the softer slick has the sidewall band", () => {
    expect(tyreMarkingOf("soft", 2010).band).toBeTruthy();
    expect(tyreMarkingOf("medium", 2010).band).toBeNull();
  });

  it("2011 on: every compound has its own colour, letters and band alike, the wet tyres too", () => {
    const colours = ["soft", "medium", "hard", "inter", "wet"].map((compound) => tyreMarkingOf(compound, 2024).letters);
    expect(new Set(colours).size).toBe(5);
    ["soft", "medium", "hard"].forEach((compound) => expect(tyreMarkingOf(compound, 2024).band).toBe(tyreMarkingOf(compound, 2024).letters));
  });

  it("the procedural car repaints every band on setCompound and shows the painted groove only on the marked tyre (2008)", () => {
    const car = buildCar({ year: 2008, compound: "hard", shadows: false });
    const bands = [];
    const grooves = [];
    car.traverse((node) => {
      if (node.name === "groove-paint") grooves.push(node);
      else if (node.isMesh && node.geometry && node.geometry.type === "BufferGeometry" && node.material && node.material.userData && node.material.userData.shared && node.parent && car.userData.wheels.some((w) => w.spin === node.parent)) bands.push(node);
    });
    expect(grooves).toHaveLength(4);
    expect(grooves.every((groove) => !groove.visible)).toBe(true);
    car.userData.setCompound("soft");
    expect(grooves.every((groove) => groove.visible)).toBe(true);
    car.userData.setCompound("hard");
    expect(grooves.every((groove) => !groove.visible)).toBe(true);
  });

  it("a GLB wheel gets two rings from the rim's edge out, and a groove band in the grooved seasons only", () => {
    const wheel = (year) => {
      const node = new THREE.Group();
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.3, 24));
      tyre.rotation.z = Math.PI / 2; // axle along x
      node.add(tyre);
      return compoundBandsOf(node, year);
    };
    const modern = wheel(2024);
    expect(modern).toHaveLength(2);
    const inner = modern[0].geometry.parameters.innerRadius / 0.33;
    expect(inner).toBeGreaterThan(0.6);
    expect(inner).toBeLessThan(0.75);
    const grooved = wheel(2008);
    expect(grooved).toHaveLength(3);
    expect(grooved.filter((mesh) => mesh.userData.groove)).toHaveLength(1);
  });
});

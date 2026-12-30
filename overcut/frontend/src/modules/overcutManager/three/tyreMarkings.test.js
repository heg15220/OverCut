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
import { buildCar, compoundBandMaterial, drawSidewall, sidewallLabelsOf, tyreMarkingOf } from "./carModel";
import { compoundBandsOf } from "./assets/assetCar";
import { canvasRadiusOf, measureProfile, profileSurface, sidewallUvs } from "./tyreSidewall";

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

  it("a GLB wheel without a measured profile gets two sidewall surfaces from the rim's edge out, and a groove band in the grooved seasons only", () => {
    const wheel = (year) => {
      const node = new THREE.Group();
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.3, 24));
      tyre.rotation.z = Math.PI / 2; // axle along x
      node.add(tyre);
      return compoundBandsOf(node, year);
    };
    const modern = wheel(2024);
    expect(modern).toHaveLength(2);
    expect(modern.every((band) => band.userData.profileSource === "measured")).toBe(true);
    const radii = radiiOf(modern[0]);
    expect(radii.min / 0.33).toBeGreaterThan(0.6);
    expect(radii.min / 0.33).toBeLessThan(0.75);
    expect(radii.max).toBeCloseTo(0.33, 2);
    const grooved = wheel(2008);
    expect(grooved).toHaveLength(3);
    expect(grooved.filter((mesh) => mesh.userData.groove)).toHaveLength(1);
  });
});

/** Min and max distance from the axle (x) of a band's vertices, and its axial extremes. */
const radiiOf = (mesh) => {
  const position = mesh.geometry.attributes.position;
  let min = Infinity;
  let max = 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < position.count; i += 1) {
    const r = Math.hypot(position.getY(i), position.getZ(i));
    min = Math.min(min, r);
    max = Math.max(max, r);
    lo = Math.min(lo, position.getX(i));
    hi = Math.max(hi, position.getX(i));
  }
  return { min, max, lo, hi };
};

/** A bulged sidewall (as data/car-tyres.json stores it): [r, minus, plus] from the rim to the tread. */
const PROFILE = [
  [0.18, 0.13, 0.13],
  [0.22, 0.15, 0.152],
  [0.26, 0.158, 0.16],
  [0.3, 0.15, 0.151],
  [0.322, 0.12, 0.121],
];

describe("the marking follows the sidewall (RF-SIM-03, RF-3D-05; three/tyreSidewall.js)", () => {
  it("builds the surface from the measured profile, offsetM out of the rubber on each face, from the rim to the tread", () => {
    const offset = data.sidewall.offsetM;
    [-1, 1].forEach((side) => {
      const geometry = profileSurface(PROFILE, side, { centre: [0.01, 0, 0] });
      const position = geometry.attributes.position;
      for (let i = 0; i < position.count; i += 1) {
        const r = Math.hypot(position.getY(i), position.getZ(i));
        const row = PROFILE.find((entry) => Math.abs(entry[0] - r) < 1e-4);
        expect(row).toBeTruthy();
        expect(position.getX(i)).toBeCloseTo(0.01 + side * (row[side < 0 ? 1 : 2] + offset), 5);
      }
    });
    // Shared by shape (RNF-02): the same profile gives the same geometry.
    expect(profileSurface(PROFILE, 1, { centre: [0.01, 0, 0] })).toBe(profileSurface(PROFILE, 1, { centre: [0.01, 0, 0] }));
  });

  it("maps the sidewall into the drawing: the rim at sidewall.rimShare, the tread at the canvas's edge, each face read from outside", () => {
    const geometry = profileSurface(PROFILE, 1);
    const uv = geometry.attributes.uv;
    const position = geometry.attributes.position;
    for (let i = 0; i < uv.count; i += 1) {
      const rho = Math.hypot(uv.getX(i) - 0.5, uv.getY(i) - 0.5) * 2;
      const r = Math.hypot(position.getY(i), position.getZ(i));
      expect(rho).toBeCloseTo(canvasRadiusOf(r, PROFILE[0][0], PROFILE[PROFILE.length - 1][0]), 5);
    }
    expect(canvasRadiusOf(0.18, 0.18, 0.322)).toBeCloseTo(data.sidewall.rimShare, 6);
    expect(canvasRadiusOf(0.322, 0.18, 0.322)).toBeCloseTo(1, 6);
    // The top of the wheel (+y) is the top of the drawing on both faces; "right" flips with the face (not mirrored).
    const right = (side) => {
      const g = sidewallUvs(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0.25, 0, 0, 0, 0.25], 3)), { axis: "x", side, rimR: 0.18, outerR: 0.32 });
      return { top: g.attributes.uv.getY(0), z: g.attributes.uv.getX(1) };
    };
    expect(right(1).top).toBeGreaterThan(0.5);
    expect(right(-1).top).toBeGreaterThan(0.5);
    expect(right(1).z).toBeLessThan(0.5);
    expect(right(-1).z).toBeGreaterThan(0.5);
  });

  it("a GLB wheel with the pipeline's profile carries it on both faces", () => {
    const node = new THREE.Group();
    const bands = compoundBandsOf(node, 2012, { centre: [0.002, 0, 0], rows: PROFILE, radius: 0.322 });
    expect(bands).toHaveLength(2);
    expect(bands.every((band) => band.userData.profileSource === "pipeline" && band.parent === node && !band.visible)).toBe(true);
    const plus = radiiOf(bands.find((band) => band.userData.side === 1));
    const minus = radiiOf(bands.find((band) => band.userData.side === -1));
    expect(plus.hi).toBeCloseTo(0.002 + 0.16 + data.sidewall.offsetM, 4);
    expect(minus.lo).toBeCloseTo(0.002 - 0.158 - data.sidewall.offsetM, 4);
    expect(plus.min).toBeCloseTo(0.18, 4);
  });

  it("without a profile, the measured faces ignore the upright that stands inboard (capped at the tread's half width + maxBulgeM)", () => {
    const node = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.LatheGeometry(PROFILE.map(([r, , plus]) => new THREE.Vector2(r, plus)).concat(PROFILE.slice().reverse().map(([r, minus]) => new THREE.Vector2(r, -minus))), 32));
    tyre.geometry.rotateZ(-Math.PI / 2); // axle along x
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.1));
    upright.position.x = 0.3; // 30 cm inboard, inside the tyre's radius
    node.add(tyre, upright);
    const measured = measureProfile(node, 0.56);
    expect(measured.axis).toBe("x");
    const treadHalf = 0.121;
    measured.rows.forEach(([, minus, plus]) => {
      expect(plus).toBeLessThanOrEqual(treadHalf + data.sidewall.fallback.maxBulgeM + 0.03);
      expect(minus).toBeLessThanOrEqual(0.2);
    });
  });
});

describe("the whole marking takes the compound's colour (RF-SIM-03)", () => {
  /** A 2D context that records the colour of every text and band it draws. */
  const recorder = () => {
    const drawn = { texts: [], bands: [] };
    const g = {
      fillStyle: null,
      strokeStyle: null,
      lineWidth: 0,
      font: "",
      save() {},
      restore() {},
      translate() {},
      rotate() {},
      fillRect() {},
      beginPath() {},
      arc() {},
      measureText: (text) => ({ width: 20 * text.length }),
      stroke() {
        drawn.bands.push(this.strokeStyle);
      },
      fillText(text) {
        drawn.texts.push({ text, colour: this.fillStyle });
      },
    };
    return { g, drawn };
  };

  it("prints fictional dry and rain ranges in the compound's colour", () => {
    expect(sidewallLabelsOf(2012)).toEqual(["P NOVA", "PIRENZA", "P NOVA", "PIRENZA"]);
    const expected = { soft: "#e10600", medium: "#ffd400", hard: "#f3f1e9", inter: "#43b02a", wet: "#2f8fdd" };
    Object.entries(expected).forEach(([compound, colour]) => {
      const { g, drawn } = recorder();
      drawSidewall(g, 1024, tyreMarkingOf(compound, 2012), sidewallLabelsOf(2012, compound), true);
      const range = ["inter", "wet"].includes(compound) ? "AQUARIA" : "P NOVA";
      expect(drawn.texts.map((t) => t.text).join("")).toBe((range + "PIRENZA").repeat(2));
      expect(new Set(drawn.texts.map((t) => t.colour))).toEqual(new Set([colour]));
      expect(drawn.bands).toEqual([colour]);
    });
  });

  it("before 2011 the supplier's name in white and no band (2005), the green band only on the softer slick (2010)", () => {
    expect(sidewallLabelsOf(2005)).toEqual(["BRIDGECREST", "BRIDGECREST"]);
    const plain = recorder();
    drawSidewall(plain.g, 512, tyreMarkingOf("soft", 2005), sidewallLabelsOf(2005), true);
    expect(new Set(plain.drawn.texts.map((t) => t.colour))).toEqual(new Set([data.plainLetters]));
    expect(plain.drawn.bands).toEqual([]);
    const soft = recorder();
    drawSidewall(soft.g, 512, tyreMarkingOf("soft", 2010), sidewallLabelsOf(2010), true);
    expect(soft.drawn.bands).toEqual(["#3fae49"]);
  });

  it("one shared material per marking: a pit stop swaps it without allocating", () => {
    const soft = compoundBandMaterial("soft", 2012, true);
    expect(compoundBandMaterial("soft", 2012, true)).toBe(soft);
    expect(compoundBandMaterial("medium", 2012, true)).not.toBe(soft);
    expect(soft.userData.shared).toBe(true);
    // Before 2007 every compound looks the same: one material.
    expect(compoundBandMaterial("soft", 2005, true)).toBe(compoundBandMaterial("hard", 2005, true));
  });
});

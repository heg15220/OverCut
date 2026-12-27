/** Boots, balaclava and seams of an own team's crew figure (RF-CAR-06, RF-3D-05, RNF-02). */
import * as THREE from "three";
import KIT from "../../data/balance/own-kit.json";
import { normalizeBrand } from "../../engine/ownTeam/brand";
import { crewMaterialFor } from "./crewKit";
import { hullOf, ringOf, trimGeometry } from "./figureTrim";
import { paintSuit, sleeveAt } from "./suitPaint";

jest.mock("./logo", () => ({ drawBrandLogo: jest.fn(), loadBrandLogo: () => Promise.resolve(false) }));
beforeAll(() => jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null));
afterAll(() => jest.restoreAllMocks());

const brand = normalizeBrand({ colors: { primary: "#ff6600", secondary: "#102030", accent: "#eeeeee" }, suit: { style: "hoops", base: "primary", trim: "secondary" } });

/** A standing figure of plain tubes: two legs, two feet and a neck, each on its bone. */
const tubes = ({ cloth = true } = {}) => {
  const bones = [["chest", 0, 1.15], ["shinL", -0.12, 0.5], ["shinR", 0.12, 0.5]].map(([name, x, y]) => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(x, y, 0);
    return bone;
  });
  const figure = new THREE.Group().add(...bones);
  figure.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const part = (name, pieces) => {
    const position = [];
    const skin = [];
    pieces.forEach(([x, from, to, radius, joint]) => {
      const tube = new THREE.CylinderGeometry(radius, radius, to - from, 12, 6).translate(x, (from + to) / 2, 0).toNonIndexed();
      position.push(...tube.attributes.position.array);
      for (let k = 0; k < tube.attributes.position.count; k += 1) skin.push(joint, 0, 0, 0);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skin, 4));
    geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skin.map((_, k) => (k % 4 ? 0 : 1)), 4));
    const mesh = new THREE.SkinnedMesh(geometry, Object.assign(new THREE.MeshStandardMaterial(), { name }));
    figure.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
    return mesh;
  };
  if (cloth) part("suit_primary", [[0, 1.4, 1.55, 0.06, 0], [-0.12, 0.15, 0.9, 0.05, 1], [0.12, 0.15, 0.9, 0.05, 2]]);
  return { figure, boots: part("boots", [[-0.12, 0, 0.2, 0.05, 1], [0.12, 0, 0.2, 0.05, 2]]) };
};

it("pulls an outline tight and walks round it at equal steps", () => {
  const hull = hullOf([[0, 0], [2, 0], [2, 2], [0, 2], [1, 1], [1, 0.2]]);
  expect(hull).toHaveLength(4);
  expect(ringOf(hull, 8)[0]).toEqual([1, 2]);
  ringOf(hull, 8, 0.1).forEach(([x, z]) => expect(Math.max(Math.abs(x - 1), Math.abs(z - 1))).toBeGreaterThan(1));
  expect(ringOf(hullOf([[0, 0], [1, 1]]), 8)).toBeNull();
});

it("covers the ragged ends of the figure and moves with its bones", () => {
  const { figure, boots } = tubes();
  const geometry = trimGeometry(boots, figure);
  expect(trimGeometry(boots, figure)).toBe(geometry);
  const { position, skinIndex } = geometry.attributes;
  let boot = 0;
  let neck = 0;
  for (let k = 0; k < position.count; k += 1) {
    const y = position.getY(k);
    const left = position.getX(k) < 0;
    expect(skinIndex.getX(k)).toBe(y > 1 ? 0 : left ? 1 : 2);
    if (y > 1) neck = Math.max(neck, y);
    else boot = Math.max(boot, y);
  }
  // Over the end of the original boots, and up into the helmet.
  expect(boot).toBeGreaterThan(0.2);
  expect(neck).toBeGreaterThan(1.6);
});

it("dresses an own team's boots and leaves a figure it cannot cut as it is", () => {
  const { figure, boots } = tubes();
  const source = boots.geometry;
  expect(crewMaterialFor({ mesh: boots, frame: figure, material: boots.material, brand, year: 2020 })?.name).toBe("boots");
  expect(boots.geometry).not.toBe(source);
  const bare = tubes({ cloth: false });
  const before = bare.boots.geometry;
  expect(crewMaterialFor({ mesh: bare.boots, frame: bare.figure, material: bare.boots.material, brand, year: 2020 })).toBeNull();
  expect(bare.boots.geometry).toBe(before);
});

it("carries the hoops of the body on across the armpit at the same height", () => {
  expect(KIT.suit.sleeveM.map(sleeveAt)).toEqual([0, 0.5, 1]);
  const fills = [];
  const g = new Proxy({}, {
    get: (target, key) => (key in target ? target[key] : (...args) => { if (key === "fillRect") fills.push([target.fillStyle, ...args]); }),
    set: (target, key, value) => { target[key] = value; return true; },
  });
  paintSuit(g, 512, brand, 2020, {});
  const low = sleeveAt(KIT.suit.patterns.hoopFromM);
  expect(fills.some(([fill, , y, , h]) => fill === "#102030" && Math.abs((y + h) / 512 - low) < 1e-6)).toBe(true);
});

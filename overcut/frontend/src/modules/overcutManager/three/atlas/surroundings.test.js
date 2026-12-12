/** RF-3D-02/03/04, RNF-02/03/07, SRS §7.2. */
import * as THREE from "three";
import { buildSurroundings } from "./surroundings";
import { layoutFor } from "./surroundingsLayout";

const course = (kind = "road", landscape = "forest") => ({
  id: "test-loop", kind, landscape, lat: 30, lon: -10, width: 11,
  surface: kind === "offroad" ? "dirt" : "asphalt", length: 1005, closed: true,
  points: Array.from({ length: 200 }, (_, i) => {
    const a = i * Math.PI / 100;
    return [160 * Math.cos(a), 0, 160 * Math.sin(a), 0];
  }),
  terrain: { x: -400, z: -400, step: 20, n: 41, heights: new Array(41 * 41).fill(0) },
});

test("road segment interiors and the closing edge exclude whole footprints", () => {
  const site = course();
  site.points = [[0, 0, 0], [200, 0, 0], [200, 0, 200], [0, 0, 200]];
  const layout = layoutFor(site);
  expect(layout.reserve(100, 0, 0, 2, 2)).toBeNull();
  expect(layout.reserve(0, 100, 0, 2, 2)).toBeNull();
  expect(layout.reserve(100, 40, Math.PI / 4, 115, 3)).toBeNull();
  expect(layout.reserve(100, 100, Math.PI / 4, 80, 14)).toBeTruthy();
  expect(layout.reserve(120, 80, 0, 5, 5)).toBeNull();
  expect(layout.reserve(395, 100, 0, 14, 14)).toBeNull();
  expect(layoutFor({ ...site, closed: false }).reserve(0, 100, 0, 2, 2)).toBeTruthy();
});

test.each([
  ["road", "forest", "atlas-conifer"],
  ["street", "urban", "atlas-glazing"],
  ["offroad", "desert", "atlas-tents"],
  ["road", "coast", "atlas-palm"],
  ["oval", "grassland", "atlas-broad"],
])("%s in %s combines instanced scenery and a stepped spectator stand", (kind, landscape, feature) => {
  const group = buildSurroundings(course(kind, landscape));
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(160, 4, 0);
  group.userData.update(camera, 0.02);
  expect(group.getObjectByName("crowd-stands")).toBeTruthy();
  expect(group.getObjectByName("crowd-people")).toBeTruthy();
  expect(group.getObjectByName(feature)?.count).toBeGreaterThan(0);
  const props = group.children.filter(item => item.name.startsWith("atlas-"));
  expect(props.length).toBeLessThanOrEqual(10);
  props.forEach(mesh => {
    expect(mesh.isInstancedMesh).toBe(true);
    expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true);
    expect(mesh.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
    expect(mesh.boundingSphere.radius).toBeGreaterThan(0);
  });
  const freed = jest.fn();
  props[0].addEventListener("dispose", freed);
  group.userData.dispose();
  group.userData.dispose();
  expect(group.children).toHaveLength(0);
  expect(freed).toHaveBeenCalledTimes(1);
});

test("reopening the same site preserves scenery and releases the generated glazing", () => {
  const site = course("street", "urban");
  const a = buildSurroundings(site);
  const b = buildSurroundings(site);
  const facade = a.getObjectByName("atlas-glazing");
  expect(facade.instanceMatrix.array).toEqual(b.getObjectByName("atlas-glazing").instanceMatrix.array);
  const freed = jest.fn();
  facade.material.map.addEventListener("dispose", freed);
  a.userData.dispose();
  b.userData.dispose();
  expect(freed).toHaveBeenCalledTimes(1);
});

test("aerial foliage reuses the same instance buffer and frees both levels of detail", () => {
  const group = buildSurroundings(course());
  const camera = new THREE.PerspectiveCamera();
  const trees = group.getObjectByName("atlas-conifer");
  const original = trees.geometry;
  const matrices = trees.instanceMatrix;
  camera.position.set(0, 1000, 0);
  group.userData.update(camera, 1);
  const aerial = trees.geometry;
  expect(aerial.index.count).toBeLessThan(original.index.count / 4);
  camera.position.set(160, 2, 0);
  group.userData.update(camera, 2);
  expect(trees.geometry).toBe(original);
  expect(trees.instanceMatrix).toBe(matrices);
  const freed = jest.fn();
  original.addEventListener("dispose", freed);
  aerial.addEventListener("dispose", freed);
  group.userData.dispose();
  expect(freed).toHaveBeenCalledTimes(2);
});

test("open uphill courses can stage temporary pits and spectator stands on slopes", () => {
  const hill = course("hill", "forest");
  hill.closed = false;
  hill.length = 600;
  hill.points = Array.from({ length: 121 }, (_, i) => [-300 + 5 * i, i * 0.4, 0, 0]);
  hill.terrain.heights = hill.terrain.heights.map((_, i) => ((i % 41) * 20 - 100) * 0.08);
  const group = buildSurroundings(hill);
  expect(group.getObjectByName("atlas-tents")?.count).toBeGreaterThan(0);
  expect(group.getObjectByName("crowd-stands")).toBeTruthy();
  group.userData.dispose();
});

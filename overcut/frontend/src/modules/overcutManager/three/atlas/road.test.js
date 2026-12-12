/** RF-3D-02/03/04, RNF-02/03/07, SRS §7.2. */
import * as THREE from "three";
import { buildRoad, groundHeight, roadClearance } from "./road";

const venue = {
  id: "banked", width: 10, closed: true, landscape: "forest", kind: "road", surface: "asphalt",
  points: Array.from({ length: 64 }, (_, i) => {
    const t = i * Math.PI / 32;
    return [50 * Math.sin(t), 4 * Math.cos(t), -50 * Math.cos(t), 12 * Math.cos(t)];
  }),
  terrain: { x: -110, z: -110, n: 3, step: 110, heights: [0, 3, 5, 6, 12, 4, 3, 2, 1] },
};
const dispose = group => group.traverse(mesh => {
  if (!mesh.isMesh) return;
  mesh.geometry.dispose();
  mesh.material.map?.dispose();
  mesh.material.dispose();
  mesh.dispose?.();
});

test("closed centreline preserves source altitudes, bank sign, UV continuity and terrain clearance", () => {
  const group = buildRoad(venue);
  const road = group.getObjectByName("atlas-asphalt").geometry;
  const { position, uv, normal } = road.attributes;
  expect(position.count).toBe(3 * (venue.points.length + 1));
  venue.points.forEach(([x, y, z, bank], row) => {
    const i = row * 3;
    expect(position.getX(i + 1)).toBeCloseTo(x);
    expect(position.getY(i + 1)).toBeCloseTo(y);
    expect(position.getZ(i + 1)).toBeCloseTo(z);
    expect(normal.getY(i + 1)).toBeGreaterThan(0.9);
    expect(position.getY(i + 2) - position.getY(i)).toBeCloseTo(10 * Math.tan(bank * Math.PI / 180));
    for (let j = i; j <= i + 2; j++) {
      expect(groundHeight(venue, position.getX(j), position.getZ(j))).toBeLessThan(position.getY(j));
    }
  });
  expect(position.array.slice(-9)).toEqual(position.array.slice(0, 9));
  expect(normal.array.slice(-9)).toEqual(normal.array.slice(0, 9));
  expect(uv.getY(uv.count - 1) % 1).toBe(0);
  expect(roadClearance(venue, 0, -1)).toBeGreaterThan(roadClearance(venue, 0, 1));
  expect(group.getObjectByName("atlas-kerb")).toBeDefined();
  const terrain = group.getObjectByName("atlas-terrain");
  const cast = new THREE.Raycaster(new THREE.Vector3(-93, 50, 86), new THREE.Vector3(0, -1, 0));
  expect(cast.intersectObject(terrain)[0].point.y).toBeCloseTo(groundHeight(venue, -93, 86));
  dispose(group);
});

test("the upper retaining wall leaves room to drive below an overpass", () => {
  const site = {
    ...venue, closed: false,
    points: [
      ...Array.from({ length: 31 }, (_, i) => [-75 + 5 * i, 0, 0, 0]),
      [75, 4, -75, 0],
      ...Array.from({ length: 31 }, (_, i) => [0, 8, -75 + 5 * i, 0]),
    ],
  };
  const group = buildRoad(site);
  const road = group.getObjectByName("atlas-asphalt").geometry;
  expect(road.attributes.position.count).toBe(site.points.length * 3);
  const ray = new THREE.Raycaster(new THREE.Vector3(-40, 1, 0), new THREE.Vector3(1, 0, 0), 0, 80);
  expect(ray.intersectObject(group.getObjectByName("atlas-shoulder"))).toHaveLength(0);
  dispose(group);
});

test.each([
  ["hill", "asphalt", "forest", "steel"],
  ["offroad", "dirt", "desert", "wood"],
  ["street", "asphalt", "urban", "concrete"],
  ["trioval", "asphalt", "grassland", "concrete"],
  ["fictional", "mixed", "coast", "steel"],
])("%s keeps valid indexed geometry and the expected surface and protection", (kind, surface, landscape, wall) => {
  const site = { ...venue, kind, surface, landscape, closed: kind !== "hill" };
  const group = buildRoad(site);
  expect(group.children.length).toBeLessThan(14);
  expect(group.getObjectByName("atlas-" + wall)).toBeDefined();
  expect(group.getObjectByName("atlas-paint")).toBeDefined();
  expect(Boolean(group.getObjectByName("atlas-dirt"))).toBe(surface !== "asphalt");
  expect(Boolean(group.getObjectByName("atlas-asphalt"))).toBe(surface !== "dirt");
  expect(group.getObjectByName("atlas-posts").count).toBe(site.points.length * 2);
  group.children.forEach(mesh => {
    expect(mesh.isMesh).toBe(true);
    const { attributes, index } = mesh.geometry;
    expect(index.array.every(i => i < attributes.position.count)).toBe(true);
    Object.values(attributes).forEach(attribute => expect(attribute.array.every(Number.isFinite)).toBe(true));
  });
  dispose(group);
});

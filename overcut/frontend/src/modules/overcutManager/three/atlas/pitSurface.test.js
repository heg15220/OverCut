/** RF-SIM-12, RF-3D-02/03/04/05, RNF-02/05/07, SRS §7.2. */
import * as THREE from "three";
import { pitSurface } from "./pitSurface";

const circuit = {
  atlasId: 87,
  pit: { path: [{ x: -40, y: 0 }, { x: 40, y: 0 }] },
};
const axles = { front: 1.8, rear: -1.8, frontHalf: .75, rearHalf: .72 };

function patch(name, height, indexed = true, width = 8) {
  const geo = new THREE.BufferGeometry();
  const corners = [[-width, -width], [-width, width], [width, -width], [width, width]];
  const points = corners.flatMap(([x, z]) => [x, height(x, z), z]);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geo.setIndex([0, 1, 2, 1, 3, 2]);
  const mesh = new THREE.Mesh(indexed ? geo : geo.toNonIndexed());
  mesh.name = "atlas-" + name;
  return mesh;
}

test("RF-3D-03 retains the ordinary fallback for a non-Atlas track, missing model or unsupported geometry", () => {
  const scene = new THREE.Group();
  scene.add(patch("terrain", () => 0));
  expect(pitSurface({ pit: circuit.pit }, scene)).toBeNull();
  expect(pitSurface(circuit, null)).toBeNull();
  expect(pitSurface({ atlasId: 87 }, scene)).toBeNull();
  expect(pitSurface(circuit, new THREE.Group().add(patch("wire", () => 7)))).toBeNull();
  const invalid = { ...circuit, pit: { path: [{ x: 1, y: NaN }, { x: 0, y: 0 }] } };
  expect(pitSurface(invalid, scene)).toBeNull();
});

test("RF-3D-03 samples the actual pit deck at a long distance from the racing surface", () => {
  const scene = new THREE.Group();
  const road = patch("pit-lane", (x, z) => -15 + .06 * x + .03 * z);
  scene.add(road, patch("access", () => -15.95, false), patch("terrain", () => -16));
  for (const kind of ["pit-paint", "paint", "wire", "steel", "concrete", "roofing", "water", "trees"]) {
    scene.add(patch(kind, () => -14.3));
  }
  const deck = pitSurface(circuit, scene);
  // No traversal or raycasting while positioning a car.
  scene.traverse = road.raycast = () => { throw new Error("Unexpected per-frame scene query"); };
  for (const [x, z] of [[0, 0], [1, -3], [-1, 3], [4, 4], [-4, -4], [-8, -8], [8, 8]]) {
    expect(deck.height(x, z, 0)).toBeCloseTo(-15 + .06 * x + .03 * z, 5);
  }
  expect(deck.height(8.1, 0, 0)).toBeNull();
  expect(deck.height(200, 200, 0)).toBeNull();
});

test("RF-3D-03 resolves the two decks of a crossing, including a pit lane under a bridge", () => {
  const scene = new THREE.Group().add(patch("terrain", () => -.25),
    patch("access", () => 0), patch("asphalt", () => 6), patch("kerb", () => 6.05));
  const regular = pitSurface(circuit, scene);
  expect(regular.height(1, 1, 0)).toBeCloseTo(0);
  expect(regular.height(1, 1, 5.9)).toBeCloseTo(6.05);
  scene.add(patch("pit-lane", () => .06));
  const lane = pitSurface({ ...circuit, pit: { ...circuit.pit, atlas: true } }, scene);
  expect(lane.height(1, 1, 6)).toBeCloseTo(.06);
});

test.each(["terrain", "shoulder", "asphalt", "dirt", "kerb", "access", "sa-paddock", "lm-hardstand"])(
  "RF-3D-03 accepts %s with transformed coordinates and a sparse lane path",
  kind => {
    const scene = new THREE.Group();
    scene.position.set(-5, 2, 3);
    scene.add(patch(kind, (x, z) => x * .2 + z * .15, false));
    const deck = pitSurface(circuit, scene);
    expect(deck.height(-5, 3, 8)).toBeCloseTo(2);
    expect(deck.height(-4, 4, 0)).toBeCloseTo(2.35);
  });

test("RF-3D-05 fits slope, bank and individual hub residuals in each car's own frame", () => {
  const grade = (x, z) => -3 + .095 * x - .072 * z;
  const deck = pitSurface(circuit, new THREE.Group().add(patch("pit-lane", grade)));
  const offsets = new Float64Array(4);
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 3]) {
    const { y, pitch, roll } = deck.contact(1, -2, 4, yaw, axles, offsets);
    expect(y).toBeCloseTo(grade(1, -2));
    const c = Math.cos(yaw), s = Math.sin(yaw);
    expect(Math.tan(pitch)).toBeCloseTo(.095 * c - .072 * s);
    expect(Math.tan(roll)).toBeCloseTo(-.095 * s - .072 * c);
    for (let i = 0; i < 4; i++) {
      const along = i < 2 ? axles.front : axles.rear;
      const side = (i < 2 ? axles.frontHalf : axles.rearHalf) * (i % 2 ? 1 : -1);
      const target = grade(1 + along * c - side * s, -2 + along * s + side * c);
      expect(y + along * Math.sin(pitch) + side * Math.sin(roll) + offsets[i]).toBeCloseTo(target, 5);
    }
  }
  expect(deck.contact(90, 0, 1, 0, axles, offsets)).toBeNull();
});

test("RF-3D-05 retains a continuous high bank but rejects a disconnected support under one wheel", () => {
  const match = new THREE.Group().add(patch("asphalt", (_, z) => .48 * z));
  const offsets = new Float64Array(4);
  const road = pitSurface(circuit, match).contact(0, 0, 0, 0, axles, offsets);
  expect(Math.tan(road.roll)).toBeCloseTo(.48);
  const rise = patch("access", () => 1.4, true, .3);
  rise.position.set(axles.front, 0, axles.frontHalf);
  const broken = new THREE.Group().add(patch("terrain", () => 0), rise);
  const isolated = pitSurface(circuit, broken).contact(0, 0, 0, 0, axles, offsets);
  expect(Math.abs(isolated.pitch)).toBeLessThan(.14);
  expect(Math.abs(isolated.roll)).toBeLessThan(.32);
  expect(Math.max(...offsets.map(Math.abs))).toBeLessThanOrEqual(.24);
});

test("RF-3D-05 does not tilt a stationary car down a bridge edge or retain stale wheel offsets", () => {
  const scene = new THREE.Group().add(patch("pit-lane", () => 7, false, 1), patch("terrain", () => 0));
  const offsets = new Float64Array(4).fill(.18);
  const road = pitSurface(circuit, scene).contact(0, 0, 7, 0, axles, offsets);
  expect(road).toEqual({ y: 7, pitch: 0, roll: 0 });
  expect(Array.from(offsets)).toEqual([0, 0, 0, 0]);
});

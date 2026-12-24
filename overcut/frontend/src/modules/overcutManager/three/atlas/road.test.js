/** RF-3D-02/03/04, RNF-02/03/07, SRS §7.2. */
import * as THREE from "three";
import { buildRoad, groundHeight, roadClearance, ribbonFrames } from "./road";
import { framesFor, roadProfile } from "./roadTerrain";
import { loadSite } from "../../components/atlas/atlasData";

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

// RF-3D-02/03 RNF-05/07 §7.2. A change of local curvature on the grid
// must never swap the infield and the outer apron. Reverse the survey to
// check that this holds for clockwise and anticlockwise tracks.
test.each([[2, 1.4], [58, 3.3], [69, 2.6], [129, 3.3], [74, 3.6]])(
  "the full outer wall of oval %i stays on one shoulder in both directions",
  async (id, outsideM) => {
    const site = await loadSite(id);
    for (const points of [site.points, [...site.points].reverse()]) {
      const frames = framesFor({ ...site, points });
      const area = points.reduce((sum, [x, , z], i) => {
        const [u, , v] = points[(i + 1) % points.length];
        return sum + (x + u) * (v - z);
      }, 0);
      const innerM = site.surface === "dirt" ? 3.6 : 4;
      const outside = area < 0 ? "right" : "left";
      const inside = area < 0 ? "left" : "right";
      expect(frames).toHaveLength(points.length + 1);
      expect(Math.max(...frames.map(f => Math.abs(f[outside] - site.width / 2 - outsideM)))).toBeLessThan(0.001);
      expect(Math.max(...frames.map(f => Math.abs(f[inside] - site.width / 2 - innerM)))).toBeLessThan(0.001);
    }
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

test("RF-3D-03 §7.2 smooth ribbons retain stations, tyre heights and camber with a bounded offset", () => {
  const { frames } = roadProfile(venue);
  const rows = ribbonFrames(venue);
  expect(rows.length).toBeGreaterThan(frames.length);
  const group = buildRoad(venue, rows);
  const { position } = group.getObjectByName("atlas-asphalt").geometry.attributes;
  expect(position.count).toBe(3 * rows.length);
  let stop = 0;
  rows.forEach((f, index) => {
    expect(position.getY(3 * index + 1)).toBeCloseTo(f.y, 4);
    if (f.distance === frames[stop].distance) {
      expect(f).toEqual(frames[stop++]);
      return;
    }
    const a = frames[stop - 1], b = frames[stop];
    const t = (f.distance - a.distance) / (b.distance - a.distance);
    const at = key => a[key] + (b[key] - a[key]) * t;
    expect(t).toBeGreaterThan(0);
    expect(t).toBeLessThan(1);
    expect(f.y).toBeCloseTo(at("y"), 9);
    expect(f.slope).toBeCloseTo(at("slope"), 9);
    expect(Math.hypot(f.nx, f.nz)).toBeCloseTo(1, 9);
    expect(Math.hypot(f.x - at("x"), f.z - at("z"))).toBeLessThanOrEqual(0.180001);
  });
  expect(stop).toBe(frames.length);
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

test("RF-3D-03 a measured course keeps the width of each station and only its own kerbs", () => {
  const n = 240, radius = 180;
  const points = Array.from({ length: n }, (_, i) => {
    const t = 2 * Math.PI * i / n;
    return [radius * Math.sin(t), 0, -radius * Math.cos(t), 0];
  });
  const halves = points.map((_, i) => 6 + Math.sin(2 * Math.PI * i / n));
  const site = { id: 158, kind: "street", surface: "asphalt", closed: true, width: 10, points, halves,
    terrain: { x: -400, z: -400, n: 101, step: 8, heights: new Array(101 * 101).fill(0) }, kerbs: [[100, 130, 1, 1.2, 0.05]] };
  const road = buildRoad(site, ribbonFrames(site));
  const deck = road.getObjectByName("atlas-asphalt").geometry.attributes.position;
  const widths = [];
  for (let i = 0; i < deck.count; i += 3) widths.push(Math.hypot(deck.getX(i) - deck.getX(i + 2), deck.getZ(i) - deck.getZ(i + 2)) / 2);
  expect(Math.min(...widths)).toBeCloseTo(5, 1);
  expect(Math.max(...widths)).toBeCloseTo(7, 1);
  const kerb = road.getObjectByName("atlas-kerb").geometry.attributes.position;
  for (let i = 0; i < kerb.count; i++) {
    const a = (Math.atan2(kerb.getX(i), -kerb.getZ(i)) + 2 * Math.PI) % (2 * Math.PI);
    expect(a * radius).toBeGreaterThan(92);
    expect(a * radius).toBeLessThan(138);
  }
});

/**
 * RF-3D-03 / RF-3D-05 (docs/manager/validation/circuits/grid-height.md): a car stands on the asphalt where it is
 * drawn - the engine's share of the lap taken onto the spline before reading its height, the measured cross
 * profile across the road, and the pitch and roll that put its four wheels on it.
 */

import { axisOffsetOf, carOnRoad, heightSampler, roadSurfaceSampler, splineMetresOf } from "./roadHeight";
import yeongam from "../../data/circuits/yeongam-1/road-profile.json";

test("RF-3D-03/05 §7.2 | the Yeongam grid stays on the continuous upper road", () => {
  // Mesh 59a4832dbbdd3496, vertical rays at the line and 120 m upstream.
  expect(yeongam.baseCm[0]).toBeCloseTo(-122, 0);
  expect(yeongam.baseCm.at(-20)).toBeCloseTo(-135, 0);
  expect(yeongam.coverage).toBeGreaterThan(0.99);
  const steps = yeongam.baseCm.map((height,i) => Math.abs(height - yeongam.baseCm.at(i-1)));
  expect(Math.max(...steps)).toBeLessThan(60);
});

// A 100 m square loop, [x, height, z] every 2 m, with a hill: height = 5 sin(2π s / 400).
const SIDE = 100;
const corner = (s) => {
  const leg = Math.floor(s / SIDE) % 4;
  const t = s - leg * SIDE;
  return [[t, 0], [SIDE, t], [SIDE - t, SIDE], [0, SIDE - t]][leg];
};
const hill = (s) => 5 * Math.sin((2 * Math.PI * s) / (4 * SIDE));
const spline = { points: Array.from({ length: 200 }, (_, i) => { const [x, z] = corner(i * 2); return [x, hill(i * 2), z]; }) };

// The engine's lap: the same square with its corners cut 10 m each way (shorter, as the engine's smoothed lap is).
const engineCircuit = () => {
  const points = [];
  const cut = 10;
  for (let leg = 0; leg < 4; leg += 1) {
    for (let t = cut; t <= SIDE - cut; t += 5) {
      const [x, z] = corner(leg * SIDE + t);
      points.push({ x, y: z });
    }
  }
  const dist = [0];
  for (let i = 1; i <= points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i % points.length];
    dist.push(dist[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return { points, dist, length: dist[points.length] };
};

describe("RF-3D-03 · the engine's share of the lap onto the spline", () => {
  const circuit = engineCircuit();

  it("projects every engine point onto the spline, increasing along the lap", () => {
    const s = new Float64Array(201);
    for (let i = 1; i <= 200; i += 1) s[i] = s[i - 1] + 2;
    const xz = spline.points.map((p) => [p[0], p[2]]);
    const map = splineMetresOf(circuit, xz, s);
    expect(map).toHaveLength(circuit.points.length + 1);
    for (let i = 1; i < map.length; i += 1) expect(map[i]).toBeGreaterThan(map[i - 1]);
    // The first engine point is 10 m along the first side; the one on the second side at t = 50 lies at 150 m.
    expect(map[0]).toBeCloseTo(10, 6);
    const k = circuit.points.findIndex((p) => p.x === SIDE && p.y === 50);
    expect(map[k]).toBeCloseTo(150, 6);
    expect(map[circuit.points.length]).toBeCloseTo(map[0] + 400, 6);
  });

  it("reads the height where the car is drawn, not at the spline's own share", () => {
    const k = circuit.points.findIndex((p) => p.x === SIDE && p.y === 50);
    const share = circuit.dist[k] / circuit.length;
    const mapped = heightSampler(spline, circuit);
    const naive = heightSampler(spline);
    expect(Math.abs(mapped(share) - hill(150))).toBeLessThan(0.02);
    // The engine's lap is 40 m shorter: the spline's own share of it is ~9 m away, on the hill ~0.7 m off.
    expect(Math.abs(naive(share) - hill(150))).toBeGreaterThan(0.3);
    // And it wraps as before.
    expect(mapped(share + 1)).toBeCloseTo(mapped(share), 9);
    expect(mapped(share - 1)).toBeCloseTo(mapped(share), 9);
  });

  it("keeps the spline's own share without a circuit, and flat without a spline", () => {
    expect(Math.abs(heightSampler(spline)(150 / 400) - hill(150))).toBeLessThan(0.02);
    expect(heightSampler(null, engineCircuit())(0.3)).toBe(0);
  });
});

describe("RF-3D-05 · the road's cross profile", () => {
  // Two engine points 10 m apart on a straight lap of 20 m; across -4..4 m every 4 m.
  const circuit = { points: [{ x: 0, y: 0 }, { x: 10, y: 0 }], dist: [0, 10, 20], length: 20 };
  // Point 0: 1 m high, banked 10 % rising to the right; point 1: 2 m high, crowned (centre 8 cm above the edges).
  const profile = { points: 2, acrossM: [-4, 0, 4], baseCm: [100, 200], deltaCm: [-40, 0, 40, -8, 0, -8] };

  it("reads bilinearly along and across, flat beyond the outermost offset", () => {
    const at = roadSurfaceSampler(profile, circuit);
    expect(at(0, 0)).toBeCloseTo(1, 9);
    expect(at(0, 2)).toBeCloseTo(1.2, 9);
    expect(at(0, -4)).toBeCloseTo(0.6, 9);
    expect(at(0, 9)).toBeCloseTo(1.4, 9);
    expect(at(0.5, 4)).toBeCloseTo(1.92, 9);
    expect(at(0.25, 0)).toBeCloseTo(1.5, 9);
    expect(at(1.25, 0)).toBeCloseTo(at(0.25, 0), 9);
  });

  it("refuses a profile of another circuit", () => {
    expect(roadSurfaceSampler({ ...profile, points: 3 }, circuit)).toBeNull();
    expect(roadSurfaceSampler({ ...profile, deltaCm: [0] }, circuit)).toBeNull();
    expect(roadSurfaceSampler(null, circuit)).toBeNull();
  });

  it("puts the car's four wheels on a banked road", () => {
    const at = roadSurfaceSampler(profile, circuit);
    const road = carOnRoad(at, 0.0001, 2, circuit.length, { alongM: 0.001, acrossM: 0.8 });
    expect(road.y).toBeCloseTo(1.2, 2);
    expect(Math.tan(road.roll)).toBeCloseTo(0.1, 2);
    // The wheel 0.8 m to the right stands 8 cm higher, as the road does there.
    expect(road.y + 0.8 * Math.sin(road.roll)).toBeCloseTo(at(0.0001, 2.8), 2);
  });

  it("measures how far across the road a point is from a centreline pose", () => {
    // Heading 0 runs along +x; the right of travel is +z (three.js), the engine's +y.
    expect(axisOffsetOf({ x: 5, y: 0, heading: 0 }, 5, 3)).toBeCloseTo(3, 9);
    expect(axisOffsetOf({ x: 0, y: 0, heading: Math.PI / 2 }, -2, 0)).toBeCloseTo(2, 9);
  });
});

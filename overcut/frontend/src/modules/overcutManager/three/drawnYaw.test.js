/**
 * The drawn yaw and the road-bound safety pass (docs/manager/validation/circuits/start-procedure.md §1; RF-3D-04,
 * RF-3D-03, RNF-07, criterio 7.2): a car crawling sideways in the first-corner jam is not drawn across the road, and
 * the pass never pushes a car onto the grass.
 */

import broadcast from "../data/balance/broadcast.json";
import { MAX_DRAWN_SLIP, angleBetween, drawnYawTarget, stepDrawnYaw } from "./drawnYaw";
import { boxPenetration, overlapPass } from "./viewOverlap";

const box = { width: 1.8, length: 5, clearance: 0.3, tolerance: 0.05, maxPush: 2.5, passes: 8 };

describe("stepDrawnYaw", () => {
  it("steers equally at low speed at 24 and 144 Hz and in half-speed clips", () => {
    const drive = (hz, rate) => {
      let yaw = 0;
      const dt = rate / hz;
      for (let i = 0; i < hz / rate; i++) yaw = stepDrawnYaw({ heading: 0 }, yaw, 0.09, 2 * dt, dt);
      return yaw;
    };
    expect(drive(24, 1)).toBeGreaterThan(0.08);
    expect(drive(24, 1)).toBeCloseTo(drive(144, 0.5), 4);
  });

  it("keeps the garage alignment, pause and the engine's full spin at zero speed", () => {
    const spin = { heading: 0, motion: 1, yaw: Math.PI / 2 };
    expect(stepDrawnYaw(spin, 0.1, 0, 0, 0)).toBe(0.1);
    expect(stepDrawnYaw(spin, 0, 0, 0, 0.2)).toBeCloseTo(Math.PI / 2, 2);
    expect(stepDrawnYaw({ heading: 0, stopped: true }, 0.4, 2, 0, 0.5, true)).toBeCloseTo(0, 3);
  });
});

describe("drawnYawTarget", () => {
  test("the slip comes from data", () => {
    expect(MAX_DRAWN_SLIP).toBeCloseTo((broadcast.viewSafety.yaw.maxSlipDeg * Math.PI) / 180, 12);
  });

  test("on the road a sideways crawl is kept within maxSlipDeg of the road's heading", () => {
    const pose = { heading: 0.3, progress: 0.1 };
    // Moving straight across the road (the capture: 0-5 m/s forward, 3-7 m/s sideways).
    const target = drawnYawTarget(pose, 0.3 + Math.PI / 2);
    expect(angleBetween(0.3, target)).toBeCloseTo(MAX_DRAWN_SLIP, 9);
    expect(angleBetween(0.3, drawnYawTarget(pose, 0.3 - 2))).toBeCloseTo(-MAX_DRAWN_SLIP, 9);
  });

  test("a small slip is drawn as it is, across the ±π seam too", () => {
    expect(drawnYawTarget({ heading: 1, progress: 0 }, 1.02)).toBeCloseTo(1.02, 12);
    const seam = drawnYawTarget({ heading: Math.PI - 0.01, progress: 0 }, -Math.PI + 0.01);
    expect(angleBetween(Math.PI - 0.01, seam)).toBeCloseTo(0.02, 9);
  });

  test("pit lane and parked follow the motion; garage and stopped the pose", () => {
    expect(drawnYawTarget({ heading: 0, inPit: true }, 1.2)).toBe(1.2);
    expect(drawnYawTarget({ heading: 0, parked: true }, 1.2)).toBe(1.2);
    expect(drawnYawTarget({ heading: 0.5, garage: true }, 1.2)).toBe(0.5);
    expect(drawnYawTarget({ heading: 0.5, inPit: true, stopped: true }, 1.2)).toBe(0.5);
  });
});

describe("overlapPass with the road's room", () => {
  // Straight road along +x; the right of travel is +z (Race3D's frame: x - sin h · m, z + cos h · m).
  const road = (z, lo = -3, hi = 3) => ({ nx: 0, nz: 1, axis: z, lo, hi });

  test("a sideways push stops at the edge and the car drops back instead of going onto the grass", () => {
    const ahead = { id: "a", x: 10, z: 1.0, heading: 0, along: 10, road: road(1.0) };
    // Alongside, overlapping by 0.8 m across, with the edge 0.2 m to its right.
    const behind = { id: "b", x: 9.5, z: 2.0, heading: 0, along: 9.5, road: road(2.0, -3, 2.2) };
    const result = overlapPass([ahead, behind], box);
    const fix = result.fixes.get("b");
    const z = behind.z + fix.dz;
    expect(z).toBeLessThanOrEqual(2.2 + 1e-9);
    const placed = { ...behind, x: behind.x + fix.dx, z };
    expect(boxPenetration(ahead, placed, box.width, box.length).depth).toBeLessThanOrEqual(box.tolerance + 1e-9);
  });

  test("without a road the pass pushes sideways as before", () => {
    const ahead = { id: "a", x: 10, z: 1.0, heading: 0, along: 10 };
    const behind = { id: "b", x: 9.5, z: 2.0, heading: 0, along: 9.5 };
    const fix = overlapPass([ahead, behind], box).fixes.get("b");
    expect(fix.dz).toBeGreaterThan(0.5);
    expect(Math.abs(fix.dx)).toBeLessThan(1e-9);
  });

  test("a car squeezed behind another that dropped back finds a clear place further back", () => {
    // Three abreast against both edges: the middle car cannot go sideways at all.
    const cars = [
      { id: "l", x: 20, z: -2.0, heading: 0, along: 20, road: road(-2.0, -2.0, 2.0) },
      { id: "r", x: 20, z: 2.0, heading: 0, along: 19.9, road: road(2.0, -2.0, 2.0) },
      { id: "m", x: 19.8, z: 0.0, heading: 0, along: 19.8, road: road(0.0, -2.0, 2.0) },
      { id: "t", x: 15.5, z: 0.1, heading: 0, along: 15.5, road: road(0.1, -2.0, 2.0) },
    ];
    const result = overlapPass(cars, box);
    expect(result.after).toBeLessThanOrEqual(box.tolerance + 1e-9);
    cars.forEach((car) => {
      const fix = result.fixes.get(car.id);
      const z = car.z + (fix ? fix.dz : 0);
      expect(z).toBeGreaterThanOrEqual(-2 - 1e-9);
      expect(z).toBeLessThanOrEqual(2 + 1e-9);
    });
  });
});

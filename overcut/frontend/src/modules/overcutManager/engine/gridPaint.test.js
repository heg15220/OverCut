/**
 * Every car of a full grid in its painted box (docs/manager/validation/circuits/start-procedure.md §2; RF-SIM-10,
 * RF-3D-03, criterio 7.2): for each calibrated circuit whose mesh has a painted grid (data/splines.json grid, measured
 * by tools/assets/extract_grid.py and reviewed in assets.config.json review.grid), the box k painted on the measured
 * spline (its unsmoothed points in splines.json, metre poleM − k·slotPitchM less race-sim.json grid.carToFrontLineM,
 * the column across its own normal) against where the view draws the car that starts (k+1)-th (gridSlotOf +
 * positionAt, as components/raceClock.js gridPose): within grid.slotTolerance along and across, inside the engine's
 * room and the pole on the painted side. tools/assets/grid_slots.mjs measures the same on the 2 m spline with the
 * per-circuit table.
 */

import splinesData from "../data/splines.json";
import raceSim from "../data/balance/race-sim.json";
import { circuitFor } from "./venue";
import { gridOf, gridSlotOf, positionAt, roadRoomAt } from "./trackData";
import { carAt } from "../components/raceClock";
import { onRacingLine } from "../three/racingLine";
import { wakePullOuts } from "../three/viewOverlap";

const GRID = raceSim.grid;
const TOL = GRID.slotTolerance;
const SLOTS = GRID.fitSlots;

const circuitOf = (id, spline) => {
  for (let year = Math.min(spline.validTo, 2026); year >= spline.validFrom; year -= 1) {
    const c = circuitFor({ circuit: spline.layoutRef }, year);
    if (c.splineId === id) return c;
  }
  return null;
};

/** Point and heading at metre `m` of the measured spline (its stepM points and the closing segment). */
const paintedAt = (spline, m) => {
  const n = spline.points.length / 2;
  const pt = (i) => ({ x: spline.points[2 * (((i % n) + n) % n)] / 10, z: spline.points[2 * (((i % n) + n) % n) + 1] / 10 });
  const lap = (n - 1) * spline.stepM + Math.hypot(pt(0).x - pt(n - 1).x, pt(0).z - pt(n - 1).z);
  const u = ((m % lap) + lap) % lap;
  const last = (n - 1) * spline.stepM;
  const i = Math.min(n - 1, Math.floor(u / spline.stepM));
  const k = i === n - 1 ? (u - last) / (lap - last) : u / spline.stepM - i;
  const a = pt(i);
  const b = pt(i + 1);
  const h = Math.atan2(pt(i + 2).z - pt(i - 1).z, pt(i + 2).x - pt(i - 1).x);
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, h };
};

const painted = Object.entries(splinesData.splines).filter(([, spline]) => spline.grid);

describe("the painted grid: every car of a full grid in its box", () => {
  test("there are painted grids to check, and the tolerance is data", () => {
    expect(painted.length).toBeGreaterThanOrEqual(15);
    expect(TOL.alongM).toBeGreaterThan(0);
    expect(TOL.acrossM).toBeGreaterThan(0);
  });

  test.each(painted.map(([id]) => id))("%s", (id) => {
    const spline = splinesData.splines[id];
    const circuit = circuitOf(id, spline);
    expect(circuit).not.toBeNull();
    const g = spline.grid;
    expect(gridOf(circuit).source).toBe("mesh");
    const errors = [];
    for (let k = 0; k < SLOTS; k += 1) {
      const box = paintedAt(spline, g.poleM - k * g.slotPitchM - GRID.carToFrontLineM);
      const column = k % 2 === 0 ? g.poleColumnM : g.otherColumnM;
      const nx = -Math.sin(box.h);
      const nz = Math.cos(box.h);
      const slot = gridSlotOf(circuit, k, k + 1);
      const drawn = positionAt(circuit, slot.P, slot.lat);
      const dx = drawn.x - (box.x + nx * column);
      const dz = drawn.y - (box.z + nz * column);
      const along = dx * Math.cos(box.h) + dz * Math.sin(box.h);
      const across = dx * nx + dz * nz;
      if (Math.abs(along) > TOL.alongM || Math.abs(across) > TOL.acrossM) errors.push(`slot ${k + 1}: ${along.toFixed(2)} m along, ${across.toFixed(2)} m across`);
      // The car's centre is inside the engine's room there (no clamp moved it off its column).
      const room = roadRoomAt(circuit, slot.P);
      expect(drawn.axisOffset).toBeGreaterThanOrEqual(room.lo - 1e-6);
      expect(drawn.axisOffset).toBeLessThanOrEqual(room.hi + 1e-6);
    }
    expect(errors).toEqual([]);
    // Pole on the painted side: the pole car is drawn on the side of poleColumnM relative to P2.
    const pole = positionAt(circuit, gridSlotOf(circuit, 0, 1).P, gridSlotOf(circuit, 0, 1).lat);
    const second = positionAt(circuit, gridSlotOf(circuit, 1, 2).P, gridSlotOf(circuit, 1, 2).lat);
    expect(Math.sign(pole.axisOffset - second.axisOffset)).toBe(Math.sign(g.poleColumnM - g.otherColumnM));
  });
});

describe("the painted grid as the view draws it (start-procedure.md §2)", () => {
  // The view's own chain before the lights: raceClock carAt (grid pose) → racingLine onRacingLine → Race3D's sideways
  // target (viewOverlap wakePullOuts, eased into entry.lateral) → x - sin(h)·lateral. The quick replay's wake pull-out
  // moved every car but the pole 2,3 m right of its box (Albert Park 2013, seen from above in the app).
  test.each(painted.map(([id]) => id))("%s", (id) => {
    const spline = splinesData.splines[id];
    const circuit = circuitOf(id, spline);
    const g = spline.grid;
    const cars = Array.from({ length: SLOTS }, (_, k) => ({ id: `c${k}`, grid: k + 1, history: [] }));
    const items = cars.map((car) => {
      const pose = onRacingLine(circuit, carAt(car, -1, circuit, 90));
      return { car, pose, metres: pose.progress * circuit.length };
    });
    const ordered = items.slice().sort((a, b) => b.metres - a.metres);
    const targets = wakePullOuts(ordered);
    const errors = [];
    items.forEach(({ car, pose }, k) => {
      const lateral = targets.get(car.id) ?? 0;
      const x = pose.x - Math.sin(pose.heading) * lateral;
      const z = pose.y + Math.cos(pose.heading) * lateral;
      const box = paintedAt(spline, g.poleM - k * g.slotPitchM - GRID.carToFrontLineM);
      const column = k % 2 === 0 ? g.poleColumnM : g.otherColumnM;
      const nx = -Math.sin(box.h);
      const nz = Math.cos(box.h);
      const dx = x - (box.x + nx * column);
      const dz = z - (box.z + nz * column);
      const along = dx * Math.cos(box.h) + dz * Math.sin(box.h);
      const across = dx * nx + dz * nz;
      if (Math.abs(along) > TOL.alongM || Math.abs(across) > TOL.acrossM) errors.push(`slot ${k + 1}: ${along.toFixed(2)} m along, ${across.toFixed(2)} m across`);
    });
    expect(errors).toEqual([]);
  });
});

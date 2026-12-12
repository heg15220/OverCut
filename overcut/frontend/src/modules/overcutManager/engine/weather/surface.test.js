/** RF-SIM-11 / RF-SIM-03. Deterministic local water, RNF-05 / RNF-07. */
import Ajv from "ajv";
import H from "../../data/balance/hydrology.json";
import W from "../../data/balance/race-weather.json";
import schema from "../packs/schema/hydrology.schema.json";
import { createSurface, stepSurface, surfaceStats, waterAt } from "./surface";

const sum = (surface) => surface.mm.reduce((a, b) => a + b, 0);
const crossing = { from: 0.99, to: 0.01, lateral: 0, speed: 55, compound: "inter" };

describe("RF-SIM-11 / RNF-07 local water", () => {
  it("validates hydrology and rejects nonphysical redistribution", () => {
    const validate = new Ajv().compile(schema);
    expect(validate(H) || validate.errors).toBe(true);
    expect(validate({ ...H, traffic: { ...H.traffic, redeposit: 1.1 } })).toBe(false);
  });

  it("seeds actual sector cuts, wraps the finish line and samples between columns", () => {
    const s = createSurface({ sectors: [0, 1, 2], offSectors: [1, 2, 3], cuts: [0.25, 0.5] });
    expect(surfaceStats(s)).toEqual({ sectors: [0, 1, 2], offSectors: [1, 2, 3], line: 1.25, off: 2.25 });
    expect(waterAt(s, 0.5)).toBe(2);
    expect(waterAt(s, 1 - 0.5 / s.n)).toBeCloseTo(1);
    expect(waterAt(s, -0.5)).toBe(2);
    expect(waterAt(s, 0.25, -2)).toBe(2);
    expect(waterAt(s, 0, 1 / (s.width - 1))).toBeCloseTo((1 - H.traffic.shoulder) / 2);
    expect(surfaceStats(createSurface({ cuts: [0.5, 0.5] })).line).toBe(0);
  });

  it("keeps local rain local, forms puddles and never creates water after a shower", () => {
    const s = createSurface();
    const rainAt = (f) => f < 0.25 ? 12 : 0;
    for (let k = 0; k < 60; k += 1) stepSurface(s, { dt: 2, rainAt });
    expect(s.rain[0]).toBe(12);
    expect(s.rain[s.n / 2]).toBe(0);
    expect(waterAt(s, 0.5)).toBe(0);
    const wet = s.mm.slice(0, s.mm.length / 4);
    expect(Math.max(...wet)).toBeGreaterThan(Math.min(...wet));
    const before = sum(s);
    stepSurface(s, { dt: 0.25, passes: [crossing] });
    expect(sum(s)).toBeLessThan(before);
    expect(s.rain.every((value) => value === 0)).toBe(true);
    stepSurface(s, { dt: 60, rainAt: () => 1e9 });
    expect(s.mm.every((h) => h >= 0 && h <= W.water.maxMm)).toBe(true);
  });

  it("dries only swept cells, redistributes some spray, ignores parked cars and respects speed and tyres", () => {
    const run = (override) => stepSurface(createSurface({ line: 1 }), {
      dt: 0.25, passes: [{ ...crossing, ...override }],
    });
    const still = run({ speed: 0 });
    const inter = run({});
    expect(run({ to: crossing.from })).toEqual(still);
    expect(run({ to: crossing.from - 0.0001 })).toEqual(still);
    expect(waterAt(inter, 0)).toBeLessThan(waterAt(still, 0));
    expect(waterAt(inter, 0.5)).toEqual(waterAt(still, 0.5));
    expect(waterAt(inter, 0, H.traffic.splashM / inter.halfM)).toBeGreaterThan(waterAt(still, 0, H.traffic.splashM / inter.halfM));
    expect(sum(inter)).toBeLessThan(sum(still));
    expect(waterAt(run({ speed: 25 }), 0)).toBeGreaterThan(waterAt(inter, 0));
    expect(waterAt(run({ compound: "wet" }), 0)).toBeLessThan(waterAt(inter, 0));
    expect(waterAt(run({ lateral: -1 }), 0, -1)).toBeLessThan(waterAt(still, 0, -1));
  });

  it("responds to thermal forcing, air humidity, wind and road depressions", () => {
    const run = (args) => sum(stepSurface(createSurface({ line: 0.5 }), { dt: 1, ...args }));
    expect(run({ humidity: 0.1 })).toBeLessThan(run({ humidity: 1 }));
    expect(run({ wind: 6 })).toBeLessThan(run({ wind: 0 }));
    expect(run({ trackC: 45 })).toBeLessThan(run({ trackC: 22 }));
    const flat = createSurface({ line: 0.25 });
    const dip = createSurface({ line: 0.25, elevations: Array.from({ length: flat.n }, (_, i) => i === 0 ? -1 : 0) });
    expect(sum(stepSurface(dip, { dt: 2 }))).toBeGreaterThan(sum(stepSurface(flat, { dt: 2 })));
  });

  it("replays identically from JSON and converges at race and practice cadences", () => {
    const run = (dt, copy) => {
      let s = createSurface({ line: 0.6, seed: "track" });
      for (let t = 0; t < 10; t += dt) {
        if (copy && t === 5) s = JSON.parse(JSON.stringify(s));
        stepSurface(s, { dt, rainAt: (f) => 5 * f, passes: [{
          ...crossing, from: t / 90, to: (t + dt) / 90,
        }] });
      }
      return s;
    };
    const race = run(0.25, false);
    expect(run(0.25, true)).toEqual(race);
    const practice = run(0.5, false);
    expect(Math.max(...race.mm.map((h, i) => Math.abs(h - practice.mm[i])))).toBeLessThan(0.00001);
  });

  // Reference-climate regressions against the equivalent depths inferred in
  // race-weather.json from OpenF1. Batch one car-spacing per step for test cost.
  it.each([
    ["silverstone", 0.63, 35, "inter", 0.105],
    ["montreal", 0.475, 17, "inter", 0.21],
    ["montreal", 0.105, 9.5, "slick", 0.044],
  ])("maintains the %s drying fit over %d mm", (seed, line, minutes, compound, target) => {
    const s = createSurface({ line, seed });
    const lap = W.grip.fallbackBaseLap;
    const spacing = lap / W.water.refCars;
    const passes = Array.from({ length: W.water.refCars }, (_, i) => ({
      from: 0, to: i / W.water.refCars, speed: H.traffic.refSpeed, compound,
    }));
    for (let t = 0; t < 60 * minutes; t += spacing) {
      const dt = Math.min(spacing, 60 * minutes - t);
      passes.forEach((car) => {
        car.from = car.to;
        car.to = (car.from + dt / lap) % 1;
      });
      stepSurface(s, { dt, passes });
    }
    const result = surfaceStats(s);
    expect(result.line).toBeLessThan(result.off);
    expect(Math.abs(result.line / target - 1)).toBeLessThan(0.15);
  });
});

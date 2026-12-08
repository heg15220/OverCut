/**
 * OVERTAKE-AI §5.4.3 / §10.7 (petición del usuario del 08/12/2026: movimientos forzados, paralelos que se entrecortan y
 * zigzag; RF-SIM-07, RF-3D-04, RNF-05, RNF-07): the fights of real step races measured on the engine's own state
 * (fightMetrics.js) stay within race-physics.json lateral.smooth.limits with the shipped flags, and smoothLateral is what
 * gets them there (without it, Bahrain 2024 zigzags several times more).
 */
import physicsData from "../../data/balance/race-physics.json";
import { fromQuickRace, stepOnce } from "./index";
import { packContext, weekend } from "./simTestKit";
import { fightMetricsSetup, fightMetricsStep, fightMetricsSummary } from "./fightMetrics";

const F = physicsData.duel.tactics.features;
const LIMITS = physicsData.lateral.smooth.limits;
const LAPS = 12;
const SEEDS = 2;

/** The fights of SEEDS races of `year` (at `circuit`, or the season's first), up to the leader's lap LAPS, merged. */
const measure = (context, year, circuit, over = {}) => {
  const saved = { ...F };
  Object.assign(F, over);
  try {
    const runs = [];
    for (let s = 1; s <= SEEDS; s += 1) {
      const w = weekend({ year, circuit, seed: `fights-${s}`, context });
      const state = fromQuickRace(w.make(), { race: w.race });
      const M = fightMetricsSetup(state._sim);
      while (!state.finished && state._sim.leaderLap <= LAPS) {
        stepOnce(state);
        fightMetricsStep(state, M);
      }
      runs.push(M);
    }
    const M = runs[0];
    runs.slice(1).forEach((other) => {
      ["fightSec", "zig", "turns", "flips", "alongSec", "alongSteps", "alongHeld", "relRev"].forEach((k) => { M[k] += other[k]; });
      M.jerks = M.jerks.concat(other.jerks);
    });
    return fightMetricsSummary(M);
  } finally {
    Object.assign(F, saved);
  }
};

const withinLimits = (label, out) => {
  // eslint-disable-next-line no-console
  console.log(`${label}: ${JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Math.round(v * 100) / 100])))}`);
  expect(out.fightSec).toBeGreaterThan(600);
  expect(out.zigzagsPerMin).toBeLessThanOrEqual(LIMITS.zigzagsPerMin);
  expect(out.turnsPerMin).toBeLessThanOrEqual(LIMITS.turnsPerMin);
  expect(out.targetFlipsPerMin).toBeLessThanOrEqual(LIMITS.targetFlipsPerMin);
  expect(out.jerkP95).toBeLessThanOrEqual(LIMITS.jerkP95);
  expect(out.alongsideReversalsPerSec).toBeLessThanOrEqual(LIMITS.alongsideReversalsPerSec);
};

describe("Smooth fights (OVERTAKE-AI §5.4.3, lateral.smooth)", () => {
  let context;
  beforeAll(async () => {
    context = await packContext();
  });

  it("ships the flag on with its limits in data (RNF-07)", () => {
    expect(F.smoothLateral).toBe(true);
    ["zigzagsPerMin", "turnsPerMin", "targetFlipsPerMin", "jerkP95", "alongsideReversalsPerSec"].forEach((key) => expect(LIMITS[key]).toBeGreaterThan(0));
  });

  it("Bahrain 2024: within the limits, and zigzagging less than half as much as without smoothLateral", () => {
    const on = measure(context, 2024, "bahrain");
    withinLimits("smooth 2024 bahrain", on);
    const off = measure(context, 2024, "bahrain", { smoothLateral: false });
    // eslint-disable-next-line no-console
    console.log(`smooth 2024 bahrain without smoothLateral: zigzags/min ${off.zigzagsPerMin.toFixed(2)}, turns/min ${off.turnsPerMin.toFixed(2)}`);
    expect(on.zigzagsPerMin).toBeLessThan(off.zigzagsPerMin * 0.5);
    expect(on.turnsPerMin).toBeLessThan(off.turnsPerMin);
  }, 900000);

  it("1988 (the season's first race, a wide field): within the limits", () => {
    withinLimits("smooth 1988", measure(context, 1988, null));
  }, 900000);
});

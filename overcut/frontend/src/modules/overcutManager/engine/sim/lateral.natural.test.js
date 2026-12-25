/**
 * OVERTAKE-AI §5.4.4 (petición del usuario del 25/12/2026: en ataque y defensa los coches se deslizan por la pista y van
 * de un lado a otro; RF-SIM-07, RF-3D-03, RF-SIM-15, RNF-05, RNF-07): the path in the world of the cars in a fight
 * (fightMetrics.js hardPerMin, snapsPerMin) stays within race-physics.json lateral.natural.limits, far below what it is
 * without naturalLines, and the fights are still there: cars pass about as often.
 */
import physicsData from "../../data/balance/race-physics.json";
import { fromQuickRace, stepOnce } from "./index";
import { packContext, weekend } from "./simTestKit";
import { fightMetricsSetup, fightMetricsStep, fightMetricsSummary } from "./fightMetrics";

const F = physicsData.duel.tactics.features;
const LIMITS = physicsData.lateral.natural.limits;
const LAPS = 8;
const SEEDS = 3;

const run = (context, year, circuit, seed, natural) => {
  const was = F.naturalLines;
  F.naturalLines = natural;
  try {
    const w = weekend({ year, circuit, seed, context });
    const state = fromQuickRace(w.make(), { race: w.race });
    const M = fightMetricsSetup(state._sim);
    while (!state.finished && state._sim.leaderLap <= LAPS) {
      stepOnce(state);
      fightMetricsStep(state, M);
    }
    return { M, lat: Array.from(state._sim.lat), P: Array.from(state._sim.P), passes: state.events.filter((e) => e.type === "pass" && !e.switchback).length };
  } finally {
    F.naturalLines = was;
  }
};

const measure = (context, year, circuit, natural) => {
  const runs = Array.from({ length: SEEDS }, (_, k) => run(context, year, circuit, `natural-${k + 1}`, natural));
  const { M } = runs[0];
  runs.slice(1).forEach((other) => ["fightSec", "pathSec", "hard", "snaps"].forEach((key) => { M[key] += other.M[key]; }));
  return { ...fightMetricsSummary(M), passes: runs.reduce((sum, r) => sum + r.passes, 0) };
};

describe("Natural lines in a fight (OVERTAKE-AI §5.4.4, lateral.natural)", () => {
  let context;
  beforeAll(async () => {
    context = await packContext();
  });

  it("ships the flag on with its limits in data (RNF-07)", () => {
    expect(F.naturalLines).toBe(true);
    expect(F.smoothLateral).toBe(true);
  });

  it.each([[2024, "bahrain"], [2012, "shanghai"], [1988, null]])("%s %s: no sliding or weaving, and still racing", (year, circuit) => {
    const on = measure(context, year, circuit, true);
    const off = measure(context, year, circuit, false);
    const text = (r) => `hard/min ${r.hardPerMin.toFixed(1)}, snaps/min ${r.snapsPerMin.toFixed(1)}, passes ${r.passes}`;
    // eslint-disable-next-line no-console
    console.log(`natural ${year} ${circuit || "first"}: ${text(on)}; without: ${text(off)}`);
    expect(on.fightSec).toBeGreaterThan(300);
    expect(on.hardPerMin).toBeLessThanOrEqual(LIMITS.hardPerMin);
    expect(on.snapsPerMin).toBeLessThanOrEqual(LIMITS.snapsPerMin);
    expect(on.hardPerMin).toBeLessThan(off.hardPerMin * 0.5);
    expect(on.snapsPerMin).toBeLessThan(off.snapsPerMin * 0.5);
    expect(on.passes).toBeGreaterThan(off.passes * 0.6);
  }, 900000);

  it("the same seed gives the same places on the road (RF-SIM-15, RNF-05)", () => {
    const a = run(context, 2024, "bahrain", "natural-d", true);
    const b = run(context, 2024, "bahrain", "natural-d", true);
    expect(b.lat).toEqual(a.lat);
    expect(b.P).toEqual(a.P);
  }, 900000);
});

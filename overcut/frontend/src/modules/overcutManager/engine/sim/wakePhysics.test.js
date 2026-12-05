/**
 * The wake as aerodynamics (docs/manager/OVERTAKE-AI.md §5.4.1; RF-SIM-06, RF-SIM-08, RF-SIM-01, RNF-05, RNF-07):
 *
 *   data     the drag and downforce the follower loses by gap and era match their sources (F1's 2017-21 and 2022
 *            figures at 10 and 20 m; ≈ 20 % less drag one car length back, Energies 2020 / wake-impact studies);
 *   tow      the follower's force balance with less drag: the excess speed builds down a straight towards a higher
 *            terminal speed, by more where the car is faster, and fades with the car's own drag out of the wake;
 *   dirty    the corner speed the remaining downforce allows: fast corners lose most, slow ones next to nothing, a
 *            corner taken flat nothing;
 *   race     two equal cars on Monza 2010 (no DRS): the follower close behind tops out higher down the main straight
 *            than 3 s back, by a tow of the order the sport reports (10-15 km/h on a long straight), less the further
 *            back; the seconds-a-lap tow before it gave no top speed at all;
 *   determinism byte for byte with the flag on.
 */

import physicsData from "../../data/balance/race-physics.json";
import { fromQuickRace, runStepToFinish, toRaceState } from "./index";
import { cornerRatioOf, downforceCutOf, dragCutOf, towStep, wakeEraOf } from "./wakePhysics";
import { weekend } from "./simTestKit";
import { runScenario, scenarioContext } from "./scenarioKit";

const F = physicsData.duel.tactics.features;
const withWake = (on, fn) => {
  const saved = F.physicalWake;
  F.physicalWake = on;
  try {
    return fn();
  } finally {
    F.physicalWake = saved;
  }
};

let context = null;
beforeAll(async () => {
  context = await scenarioContext();
}, 120000);

const stepRaceOf = ({ year, circuit = null, seed }) => {
  const w = weekend({ year, circuit, seed, context });
  return fromQuickRace(w.make(), { race: w.race });
};

describe("estela física: datos contra sus fuentes (OVERTAKE-AI §5.4.1; RNF-07)", () => {
  it("2017-21: 47 % of the downforce lost at 10 m and 35 % at 20 m (F1), about 20 % less drag one car length back", () => {
    const row = wakeEraOf(2019);
    expect(downforceCutOf(row, 10)).toBeCloseTo(0.47, 1);
    expect(downforceCutOf(row, 20)).toBeCloseTo(0.35, 1);
    expect(dragCutOf(row, 5.5)).toBeGreaterThan(0.18);
    expect(dragCutOf(row, 5.5)).toBeLessThan(0.25);
  });
  it("2022: 18 % at 10 m and 4 % at 20 m (F1); wider apart or out of the wake, less", () => {
    const row = wakeEraOf(2022);
    expect(downforceCutOf(row, 10)).toBeCloseTo(0.18, 1);
    expect(downforceCutOf(row, 20)).toBeCloseTo(0.04, 1);
    expect(dragCutOf(row, 60)).toBeLessThan(dragCutOf(row, 20));
    expect(dragCutOf(row, 10, 0)).toBe(0);
    expect(downforceCutOf(wakeEraOf(1960), 5)).toBe(0);
  });
  it("every era row carries a source and its status (RNF-07)", () => {
    physicsData.wake.physics.eras.forEach((row) => {
      expect(row.source.length).toBeGreaterThan(10);
      expect(["pending", "measured"]).toContain(row.status);
    });
  });
});

describe("estela física: rebufo y aire sucio como dinámica (RF-SIM-06, RF-SIM-01)", () => {
  let pt = null;
  beforeAll(() => {
    pt = withWake(true, () => stepRaceOf({ year: 2019, circuit: "monza", seed: "wake-pt" }))._sim.pt;
  });
  const run = (u, cut, seconds, from = 0) => {
    const W = { pt, dv: new Float64Array(1) };
    W.dv[0] = from;
    let gain = 0;
    for (let k = 0; k < seconds / 0.25; k += 1) gain = towStep(W, 0, cut, 0.25, u, true);
    return { gain, dv: W.dv[0] };
  };

  it("builds the tow down a straight towards a higher terminal speed, more the faster the car goes", () => {
    const fast = run(85, 0.15, 12);
    const early = run(85, 0.15, 2);
    const slow = run(45, 0.15, 12);
    expect(early.dv).toBeGreaterThan(0);
    expect(fast.dv).toBeGreaterThan(early.dv);
    expect(fast.dv * 3.6).toBeGreaterThan(5);
    expect(fast.dv * 3.6).toBeLessThan(30);
    expect(fast.dv).toBeGreaterThan(slow.dv);
  });
  it("fades with the car's own drag out of the wake (inertia, never a jump), and is spent off the throttle", () => {
    const built = run(85, 0.15, 12).dv;
    const after = run(85, 0, 3, built).dv;
    expect(after).toBeLessThan(built);
    expect(after).toBeGreaterThan(0);
    const W = { pt, dv: new Float64Array([built]) };
    expect(towStep(W, 0, 0.15, 0.25, 85, false)).toBe(0);
    expect(W.dv[0]).toBe(0);
  });
  it("loses corner speed to the dirty air in a fast corner, next to nothing in a slow one, nothing below the grip speed", () => {
    const muq = 0.004; // μ·½ρ·ClA/m of a modern car, 1/m
    const mug = 16; // μ·g, m/s²
    const at = (kappa) => Math.sqrt(mug / (kappa - muq)); // the grip speed of the car alone
    const fast = cornerRatioOf(0.006, muq, mug, at(0.006), 0.3); // a 170 m radius corner at the limit
    const slow = cornerRatioOf(0.05, muq, mug, at(0.05), 0.3); // a 20 m hairpin at the limit
    expect(fast).toBeLessThan(slow);
    expect(fast).toBeGreaterThan(0.75);
    expect(slow).toBeGreaterThan(0.97);
    // Taken well below its grip speed (power- or traction-limited), nothing is lost; with no downforce lost, nothing.
    expect(cornerRatioOf(0.006, muq, mug, at(0.006) * 0.7, 0.3)).toBe(1);
    expect(cornerRatioOf(0.006, muq, mug, at(0.006), 0)).toBe(1);
  });
});

describe("estela física en carrera (OVERTAKE-AI §5.4.1; RF-SIM-06, RF-SIM-15)", () => {
  // Two cars of equal pace on Monza 2010 (no DRS), the follower `gap` s back at the exit of the Parabolica: each one's
  // top speed down the main straight to Turn 1 (the race's other cars withdrawn: nothing else in the way).
  const topsOf = (gap, on) => {
    const r = runScenario({ year: 2010, circuit: "monza", seed: "tow", lap: 3, at: 0.95, laps: 1, snapshots: true, features: { physicalWake: on }, cars: [{}, { gapSec: gap, expectedDelta: 0 }] }, context);
    let lead = 0;
    let follow = 0;
    r.snapshots.slice(0, 100).forEach((shot) => {
      lead = Math.max(lead, shot.cars[0].v);
      follow = Math.max(follow, shot.cars[1].v);
    });
    return (follow - lead) * 3.6;
  };

  it("tows a car close behind to a higher top speed down Monza's straight, less the further back (2010, no DRS)", () => {
    // The two cars' own difference, with the follower out of the wake (3 s back).
    const base = topsOf(3, true);
    const close = topsOf(0.15, true) - base;
    const mid = topsOf(0.3, true) - base;
    const far = topsOf(0.6, true) - base;
    const old = topsOf(0.15, false) - topsOf(3, false);
    // eslint-disable-next-line no-console
    console.log(`physical tow Monza 2010: +${close.toFixed(1)} km/h at 0.15 s, +${mid.toFixed(1)} at 0.3 s, +${far.toFixed(1)} at 0.6 s (old model +${old.toFixed(1)})`);
    // Of the order reported for a long straight (10-15 km/h with the tow right behind; f1-fansite, Monza data), fading.
    // Right behind, the follower soon has to lift for the car ahead (lateral.js: no closer than a length in file), so
    // the best of the close gaps is the tow's top; it fades further back.
    const top = Math.max(close, mid);
    expect(top).toBeGreaterThan(4);
    expect(top).toBeLessThan(20);
    expect(top).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
    // The seconds-a-lap tow before it gave no top speed at all.
    expect(Math.abs(old)).toBeLessThan(close);
  }, 600000);

  it("is deterministic byte for byte with the physical wake on", () => withWake(true, () => {
    const once = () => JSON.stringify(toRaceState(runStepToFinish(stepRaceOf({ year: 2024, seed: "wake-det" }))));
    expect(once()).toBe(once());
  }), 600000);
});

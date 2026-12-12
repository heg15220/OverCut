/**
 * OVERTAKE-AI §3.1 A2 on the road (petición del usuario del 08/12/2026; RF-SIM-07, RF-CMD-01, RF-SIM-15, RNF-05,
 * RNF-07): a follower whose nose reaches the rear wheel of the car ahead with the inside of the next corner throws
 * itself into the corner (flag attackPlanner), or says why not (tac.diveStats, tac.diveLog).
 */
import physicsData from "../../data/balance/race-physics.json";
import { runScenario, scenarioContext } from "./scenarioKit";
import { DIVE_REASONS, diveChanceOf } from "./tactics";

const D = physicsData.duel.tactics.attack.dive;

describe("A2 on the road: the dive (OVERTAKE-AI §3.1, §10.7)", () => {
  it("weighs pace, risk, aggression, tyres, overlap and the defender's cover, within its bounds (data, RNF-07)", () => {
    const base = diveChanceOf({});
    expect(diveChanceOf({ dPace: 0.5 })).toBeGreaterThan(base);
    expect(diveChanceOf({ dPace: -0.5 })).toBeLessThan(base);
    expect(diveChanceOf({ risk: "high" })).toBeGreaterThan(diveChanceOf({ risk: "low" }));
    expect(diveChanceOf({ aggressionZ: 1 })).toBeGreaterThan(base);
    expect(diveChanceOf({ tyreGain: 0.3 })).toBeGreaterThan(base);
    expect(diveChanceOf({ overlap: 0.6 })).toBeGreaterThan(diveChanceOf({ overlap: D.minOverlap }));
    expect(diveChanceOf({ covered: true })).toBeLessThan(base);
    expect(diveChanceOf({ dPace: 10, risk: "high", aggressionZ: 5 })).toBe(D.max);
    expect(diveChanceOf({ dPace: -10, risk: "low", covered: true })).toBe(D.min);
  });

  // Bahrain 2024, the braking for T4 (a right-hander, no DRS): the follower 0,05 s behind with its nose at the leader's
  // rear wheel, a car's width to the right (the inside), 0,3 s a lap faster.
  const setup = (seed, attackPlanner) => ({
    year: 2024,
    seed,
    lap: 6,
    at: 0.175,
    laps: 1,
    features: { attackPlanner },
    cars: [{}, { gapSec: 0.05, lat: 2.6, expectedDelta: -0.3 }],
    // RF-SIM-07. Compare the same fresh attack with and without the planner.
    // The five simulated warm-up laps can otherwise make this a prohibited
    // re-pass in just one arm of the comparison (SIM-C3).
    onStart: ({ _sim: sim }, [leader, attacker]) => {
      sim.rePassUntil[attacker * sim.n + leader] = 0;
    },
  });
  const T4 = 4;
  const SEEDS = 16;

  it("keeps the re-pass guard when the attacker has just lost the place", async () => {
    const context = await scenarioContext();
    const r = runScenario({
      ...setup("dive-15", true),
      onStart: ({ _sim: sim, race }, [leader, attacker]) => {
        sim.rePassUntil[attacker * sim.n + leader] = sim.clock + race.baseLap;
      },
    }, context);
    const sim = r.state._sim;
    const zone = sim.tables.attacks.findIndex(z => z.corner === T4);
    expect(sim.tac.diveLog).toContainEqual(expect.objectContaining({
      car: r.cars[1], other: r.cars[0], zone, why: "rePassHeld",
    }));
  });

  it("with the nose at the rear wheel and the inside it goes for the corner, or the log says why not; the corner is won more often than without the planner", async () => {
    const context = await scenarioContext();
    const runs = { on: { tried: 0, won: 0, explained: 0 }, off: { tried: 0, won: 0 } };
    const unexplained = [];
    for (let k = 1; k <= SEEDS; k += 1) {
      for (const flag of [true, false]) {
        const r = runScenario(setup(`dive-${k}`, flag), context);
        const sim = r.state._sim;
        const att = r.cars[1];
        const id = r.state.cars[att].id;
        const rows = r.duels.filter((d) => d.attacker === id && d.corner === T4 && d.chance !== undefined);
        const won = r.passes.some((p) => p.carId === id && p.corner === T4);
        const out = flag ? runs.on : runs.off;
        if (rows.length) out.tried += 1;
        if (won) out.won += 1;
        if (flag && !rows.length) {
          const z = sim.tables.attacks.findIndex((zone) => zone.corner === T4);
          const decision = sim.tac.diveLog.find((row) => row.car === att && row.zone === z);
          // The scenario plays laps 1-5 before placing the cars: in a seed where the attacker never reaches the rear
          // wheel on the inside at T4 (tac.diveZone never on it) there is no dive to decide (08/12/2026, braking duel).
          if (!decision && sim.tac.diveZone[att] !== z) {
            runs.on.noSituation = (runs.on.noSituation || 0) + 1;
            continue;
          }
          // No attempt at T4: a reason was measured for that braking (never silence).
          if (decision && DIVE_REASONS.includes(decision.why)) runs.on.explained += 1;
          else unexplained.push({ seed: k, decision });
        }
      }
    }
    expect(unexplained).toEqual([]);
    expect(runs.on.noSituation || 0).toBeLessThanOrEqual(2);
    expect(runs.on.tried + runs.on.explained + (runs.on.noSituation || 0)).toBe(SEEDS);
    expect(runs.on.tried).toBeGreaterThanOrEqual(Math.ceil(SEEDS * 0.6));
    // Without the planner the attack point still opens an attempt here in most seeds (all 16 since the tie fix of
    // 08/12/2026): the dive's difference is the corner won, from the nose at the rear wheel.
    // eslint-disable-next-line no-console
    console.log(`dive T4: tried ${runs.on.tried}/${runs.off.tried}, won ${runs.on.won}/${runs.off.won} (planner on/off)`);
    expect(runs.on.tried).toBeGreaterThanOrEqual(runs.off.tried);
    expect(runs.on.won).toBeGreaterThan(runs.off.won);
  });

  it("is deterministic: the same seed gives the same race with the planner on (RF-SIM-15, RNF-05)", async () => {
    const context = await scenarioContext();
    const a = runScenario(setup("dive-det", true), context);
    const b = runScenario(setup("dive-det", true), context);
    expect(a.signature).toBe(b.signature);
    expect(a.state._sim.tac.diveLog).toEqual(b.state._sim.tac.diveLog);
  });
});

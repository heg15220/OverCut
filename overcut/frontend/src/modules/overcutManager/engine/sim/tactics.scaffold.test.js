/**
 * OVT-0 (docs/manager/OVERTAKE-AI.md §8): the scaffolding of the overtaking and defending AI changes no race.
 *
 *   (a) race-physics.json duel.tactics and race-sim.json (without the dead `racecraft` keys) pass their schemas, and
 *       the era rows keep every tactic in its era (SRS 6.2, RNF-07);
 *   (b) S0: the scenario harness (scenarioKit.js) is deterministic, and with the field kept it reproduces the whole
 *       race over the same steps (RF-SIM-15, RNF-05, RNF-11);
 *   (c) with every duel.tactics.features flag off, whole step races are byte-identical to the ones before OVT-0: the
 *       SHA-256 of toRaceState was written from HEAD 44dfb34c before any change (__fixtures__/stepRace.tactics-off.hash.json) - the energy rows (2012, 2024, 2026) re-recorded on 07/12/2026 after 2beedc43 (KERS/energy deployment fix; 1988 unchanged), and every row again after 71ef6f01 (the player's automatic engineer), and every row again after HUD-PIT HP-4 capa 2 (07/12/2026: the pit approach, the reviewed lanes, the boxes by garage and the physical rejoin), and the 2012 row again on 07/12/2026 (wp/pit-working-lane: Albert Park's pit lane along the mesh's access road, splines.json melbourne-1.pit), and every row again on 08/12/2026 (wp/strategy, RF-SIM-13: the strategist's stops at their cheapest laps within the tyre's life - the rivals' plans change), and again the same day after the in-race re-planning (SC/VSC stops by replanFrom, undercut/overcut on the tyre pace model)
 *       and is never regenerated to make a change pass (RF-SIM-15, RNF-05, SRS 4.2);
 *   (d) the telling (sim.duelLive: duel events, battle radio) changes nothing, also with the flags on (OVERTAKE-AI §4.9);
 *   (e) budget: 64 seeds of S0 under 60 s in all (OVERTAKE-AI §7.1). Measured 2026-12-05 on the development machine:
 *       64 scenarios in 7.9 s (124 ms each, most of it the weekend's practice and qualifying); see the log line.
 */

import crypto from "crypto";
import Ajv from "ajv";
import physicsData from "../../data/balance/race-physics.json";
import raceSim from "../../data/balance/race-sim.json";
import physicsSchema from "../packs/schema/race-physics.schema.json";
import raceSimSchema from "../packs/schema/race-sim.schema.json";
import { createStream } from "../../../overcutTrayectoria/engine/rng";
import { fromQuickRace, runStepToFinish, stepOnce, toRaceState } from "./index";
import { weekend } from "./simTestKit";
import { runScenario, scenarioContext } from "./scenarioKit";
import { DEF_STATE, DEF_STATE_NAMES, TACTIC, TACTIC_NAMES, anyFeatureOn, featureOn, latAgo, latRingPush, latRingSlotsOf, tacticAllowed, tacticsEraOf, tacticsSetup } from "./tactics";
import hashes from "./__fixtures__/stepRace.tactics-off.hash.json";
import s0 from "./__scenarios__/s0-harness.json";

const sha = (text) => crypto.createHash("sha256").update(text).digest("hex");
const spec = physicsData.duel.tactics;
// The races whose hashes were written before OVT-0 (key "year:circuit:seed", circuit "first" = the season's first GP).
const RACES = Object.keys(hashes).map((key) => {
  const [year, circuit, seed] = key.split(":");
  return { key, year: Number(year), circuit: circuit === "first" ? null : circuit, seed };
});

let context = null;
beforeAll(async () => {
  context = await scenarioContext();
}, 120000);

const stepRaceOf = ({ year, circuit, seed }) => {
  const w = weekend({ year, circuit, seed, context });
  return fromQuickRace(w.make(), { race: w.race });
};

/** Run `fn` with every duel.tactics.features flag set to `value`, restored after. */
const withFlags = (value, fn) => {
  const saved = { ...spec.features };
  Object.keys(spec.features).forEach((key) => {
    spec.features[key] = value;
  });
  try {
    return fn();
  } finally {
    Object.assign(spec.features, saved);
  }
};

describe("OVT-0 (a) datos duel.tactics con esquema; claves racecraft muertas fuera (RNF-07, SRS 6.2, RF-SIM-07)", () => {
  it("race-physics.json and race-sim.json pass their schemas", () => {
    const physics = new Ajv({ allErrors: true, strict: true }).compile(physicsSchema);
    expect(physics(physicsData) ? [] : physics.errors).toEqual([]);
    const sim = new Ajv({ allErrors: true, strict: false }).compile(raceSimSchema);
    expect(sim(raceSim) ? [] : sim.errors).toEqual([]);
  });

  it("drops duel.racecraft and duel.switchback.racecraft (no reader) from data and schema", () => {
    expect(raceSim.duel).not.toHaveProperty("racecraft");
    expect(raceSim.duel.switchback).not.toHaveProperty("racecraft");
    expect(raceSimSchema.properties.duel.required).not.toContain("racecraft");
    expect(raceSimSchema.properties.duel.properties).not.toHaveProperty("racecraft");
  });

  it("ships OVT-1's, OVT-2's and OVT-3's flags so far on and the rest off (OVERTAKE-AI §4.5: each package turns its own on at the end)", () => {
    expect(Object.keys(spec.features).sort()).toEqual(
      ["attackPlanner", "contactShape", "defender", "energyDefend", "maneuverLateral", "opportunist", "physicalWake", "repass", "riskChoice", "sideBySide", "towPullOut", "twoStage", "wakeBySide", "wakeThermal", "wetLine", "kerbsInFight", "smoothLateral", "sbsBraking", "naturalLines"].sort(),
    );
    const ON = ["wakeBySide", "twoStage", "sideBySide", "maneuverLateral", "contactShape", "defender", "repass", "energyDefend", "physicalWake", "towPullOut", "kerbsInFight", "attackPlanner", "smoothLateral", "sbsBraking", "naturalLines"];
    Object.entries(spec.features).forEach(([key, on]) => expect([key, on]).toEqual([key, ON.includes(key)]));
    expect(anyFeatureOn()).toBe(true);
    // OVT-3 (08/12/2026): the dive on the road (A2) and the smooth lateral movement in a fight (§5.4.3).
    expect(featureOn("attackPlanner")).toBe(true);
    expect(featureOn("wetLine")).toBe(false);
    expect(featureOn("unknown")).toBe(false);
  });

  it("covers 1976-2026 with one era row a year, every tactic in its era (OVERTAKE-AI §2, SRS 6.2)", () => {
    for (let year = 1976; year <= 2026; year += 1) {
      const rows = spec.eras.filter((era) => year >= era.from && year <= era.to);
      expect([year, rows.length]).toEqual([year, 1]);
      const era = tacticsEraOf(year);
      era.allowed.forEach((name) => expect(TACTIC_NAMES).toContain(name));
      // RF-SIM-05: no energy plan without KERS/ERS/overtake mode (none before 2009, none in 2010).
      expect([year, tacticAllowed("ENERGY_PLAN", year)]).toEqual([year, year === 2009 || year >= 2011]);
      // OVERTAKE-AI §2: one move from 1994; team orders (an explicit swap) banned 2002-2010.
      expect([year, era.oneMoveRule]).toEqual([year, year >= 1994]);
      expect([year, era.teamSwapAllowed]).toEqual([year, year < 2002 || year > 2010]);
      expect(era.pullOut.minSec).toBeLessThanOrEqual(era.pullOut.maxSec);
      expect(era.returnWidthFrom).toBe(2012);
      expect(era.brakeMoveFrom).toBe(2017);
    }
    expect(tacticsEraOf(1975)).toBeNull();
  });
});

describe("OVT-0 andamiaje táctico: memoria reservada una vez y flujo ::step::tactics propio (RF-SIM-07, RF-SIM-15, RNF-05, RNF-01)", () => {
  it("names A1..A15 and the defender's states", () => {
    expect(TACTIC_NAMES.slice(1)).toEqual(["TOW", "DIVE", "LUNGE", "OUTSIDE", "CROSSOVER", "DUMMY", "PRESSURE", "POUNCE", "CHAIN", "OPPORTUNIST", "TRAFFIC", "WET_LINE", "CUTBACK", "ABORT", "ENERGY_PLAN"]);
    expect(TACTIC.NONE).toBe(0);
    expect(Object.keys(DEF_STATE)).toEqual(["NONE", "HOLD", "COVERED", "CONCEDE", "SQUEEZE", "PROTECT", "ENERGY"]);
  });

  it("reserves typed arrays per pair and per car, and a lateral ring of K = ceil(reactSecMax/dt)", () => {
    const n = 3;
    const tac = tacticsSetup(n, 0.25);
    expect(tac.K).toBe(Math.ceil(spec.defence.reactSecMax / 0.25));
    expect(latRingSlotsOf(0.25)).toBe(tac.K);
    expect(tac.tactic).toBeInstanceOf(Uint8Array);
    expect(tac.feints).toBeInstanceOf(Uint8Array);
    expect(tac.looks).toBeInstanceOf(Uint16Array);
    expect(tac.tactic.length).toBe(n * n);
    expect(tac.tacSide).toBeInstanceOf(Int8Array);
    expect(Array.from(tac.defMovedAt)).toEqual([-1, -1, -1]);
    expect(Array.from(tac.planZone)).toEqual([-1, -1, -1]);
    expect(tac.latRing.length).toBe(n * tac.K);
    // The ring: the last push is 0 back, older ones further, clamped to what it holds; nothing allocated per push.
    const sim = { tac, lat: new Float64Array(n) };
    expect(Number.isNaN(latAgo(tac, 0, 0))).toBe(true);
    const ring = tac.latRing;
    for (let k = 1; k <= tac.K + 2; k += 1) {
      sim.lat[1] = k;
      latRingPush(sim);
    }
    expect(tac.latRing).toBe(ring);
    expect(latAgo(tac, 1, 0)).toBe(tac.K + 2);
    expect(latAgo(tac, 1, 1)).toBe(tac.K + 1);
    expect(latAgo(tac, 1, 99)).toBe(3);
  });

  it("gives the race a tactics stream of its own, seeded by name, and leaves the duel stream's draws as they were", () => {
    const state = stepRaceOf({ year: 2024, circuit: "bahrain", seed: "ovt0-stream" });
    const sim = state._sim;
    expect(sim.tac.tactic.length).toBe(sim.n * sim.n);
    const { seed } = state;
    const fresh = createStream(`${seed}::step::tactics`);
    expect(sim.streams.tactics.next()).toBe(fresh.next());
    const duels = createStream(`${seed}::step::duels`);
    expect(sim.streams.duel.next()).toBe(duels.next());
    // `::step::start` stays startPlanOf's (holdSec): the tactics stream is another one.
    expect(createStream(`${seed}::step::start`).next()).not.toBe(createStream(`${seed}::step::tactics`).next());
  });
});

describe("OVT-0 (b) S0 arnés de escenarios: determinista y fiel a la carrera completa (RF-SIM-15, RNF-05, RNF-11, OVERTAKE-AI §7.1)", () => {
  it("runs two cars in Bahrain 2024 the same way twice, byte for byte", () => {
    const one = runScenario({ ...s0.setup, snapshots: true }, context);
    const two = runScenario({ ...s0.setup, snapshots: true }, context);
    expect(one.cars.length).toBe(2);
    expect(one.state.cars.filter((car) => car.status === "running").length).toBeLessThanOrEqual(2);
    expect(one.counts.steps).toBeGreaterThan(0);
    expect(one.signature).toBe(two.signature);
    expect(JSON.stringify(one.events)).toBe(JSON.stringify(two.events));
    expect(JSON.stringify(one.duels)).toBe(JSON.stringify(two.duels));
    expect(JSON.stringify(one.snapshots)).toBe(JSON.stringify(two.snapshots));
    expect(JSON.stringify(one.counts)).toBe(JSON.stringify(two.counts));
    // Placed 0.6 s behind on the lead's lap: the follower is behind the lead in the same lap at the first step.
    const [first] = one.snapshots;
    expect(first.cars[1].P).toBeLessThan(first.cars[0].P);
    // No tactic yet (every flag off): the snapshot reads NONE.
    one.snapshots.forEach((shot) => shot.cars.forEach((car) => {
      // OVT-3 so far: the only attack tactic chosen is the dive on the road (A2); OVT-2's defender may be in any state.
      expect(["NONE", "DIVE"]).toContain(car.tactic);
      expect(DEF_STATE_NAMES).toContain(car.defState);
    }));
  });

  it("with the field kept, gives the whole race's events and places over the same steps (the kit changes nothing)", () => {
    const kept = runScenario({ ...s0.setup, cars: [], field: "keep" }, context);
    const state = stepRaceOf(s0.setup);
    const sim = state._sim;
    while (sim.steps < kept.window.fromStep) stepOnce(state);
    const from = state.events.length;
    const fromDuels = state.duels.length;
    const hash = crypto.createHash("sha256");
    while (sim.steps < kept.window.toStep) {
      stepOnce(state);
      let row = `${sim.steps}`;
      for (let i = 0; i < sim.n; i += 1) row += `|${sim.active[i]}:${sim.P[i]}:${sim.lat[i]}`;
      hash.update(row);
    }
    expect(kept.counts.steps).toBeGreaterThan(0);
    expect(hash.digest("hex")).toBe(kept.signature);
    expect(JSON.stringify(state.events.slice(from))).toBe(JSON.stringify(kept.events));
    expect(JSON.stringify(state.duels.slice(fromDuels))).toBe(JSON.stringify(kept.duels));
  });

  it("restores the flags it overrides for a scenario", () => {
    const before = JSON.stringify(spec.features);
    runScenario({ ...s0.setup, features: { defender: true, wakeBySide: false } }, context);
    expect(JSON.stringify(spec.features)).toBe(before);
  });
});

describe("OVT-0 (c) banderas apagadas: carreras por pasos idénticas byte a byte a las de antes del paquete (RF-SIM-15, RNF-05, SRS 4.2)", () => {
  RACES.forEach(({ key, year, circuit, seed }) => {
    // OVT-1 ships its flags on: the races are built with every flag off, as the hashes were written.
    it(`${key}`, () => withFlags(false, () => {
      const state = stepRaceOf({ year, circuit, seed });
      runStepToFinish(state);
      expect(sha(JSON.stringify(toRaceState(state)))).toBe(hashes[key]);
    }));
  });
});

describe("OVT-0 (d) narración on/off idéntica, también con las banderas encendidas (RF-SIM-15, RNF-05, OVERTAKE-AI §4.9)", () => {
  const raceOnly = (state) =>
    JSON.stringify({
      ...toRaceState(state),
      events: state.events.filter((event) => event.type !== "duel"),
      radio: state.radio.filter((message) => !String(message.kind).startsWith("battle-")),
    });
  const both = (seed) => {
    const told = stepRaceOf({ year: 2024, circuit: "bahrain", seed });
    runStepToFinish(told);
    const quiet = stepRaceOf({ year: 2024, circuit: "bahrain", seed });
    quiet._sim.duelLive = null;
    runStepToFinish(quiet);
    expect(told.events.some((event) => event.type === "duel")).toBe(true);
    expect(quiet.events.some((event) => event.type === "duel")).toBe(false);
    expect(raceOnly(quiet)).toBe(raceOnly(told));
  };

  it("flags off", () => withFlags(false, () => both("ovt0-tell")));
  it("flags on (the lateral ring written every step)", () => withFlags(true, () => both("ovt0-tell-on")));
});

describe("OVT-0 (e) presupuesto del arnés: 64 semillas de S0 en menos de 60 s (RNF-01, RNF-11, OVERTAKE-AI §7.1)", () => {
  it("runs 64 seeds of S0 within the budget", async () => {

    const t0 = Date.now();
    const passes = [];
    // A seed whose follower is not on the leader's lap at the window (a lap down after a stop) cannot be placed: the
    // budget is about time, so those seeds are skipped (at most 4 of 64; 08/12/2026, the rivals' new stop laps).
    let skipped = 0;
    for (let k = 0; k < 64; k += 1) {
      try {
        passes.push(runScenario({ ...s0.setup, seed: `s0-${k + 1}` }, context).counts.passes);
      } catch (error) {
        if (!/would cross the line/.test(String(error && error.message))) throw error;
        skipped += 1;
      }
    }
    expect(skipped).toBeLessThanOrEqual(4);
    const ms = Date.now() - t0;
    // eslint-disable-next-line no-console
    console.log(`OVT-0 S0: 64 scenarios in ${ms} ms (${(ms / 64).toFixed(0)} ms each), ${passes.reduce((a, b) => a + b, 0)} passes`);
    expect(ms).toBeLessThan(60000);
  }, 120000);
});

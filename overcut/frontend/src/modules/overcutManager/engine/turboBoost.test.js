/**
 * Turbo boost 1977-1988 (engine/turboBoost.js; RF-CMD-01, RF-SIM-04 fuel, RF-SIM-09 reliability, SRS §6.2 era
 * coherence, RNF-05 determinism, RNF-07 data in race-powertrain.json turboBoost).
 */

import powertrainData from "../data/balance/race-powertrain.json";
import { commandsFor } from "./rules";
import { boostEffectOf, boostEraFor, boostLevelsFor, isTurboFormula } from "./turboBoost";
import { boostOfCar, incidentChanceOf, setBoost } from "./race";
import { setBoost as stepSetBoost, fromQuickRace } from "./sim";
import { packContext, weekend } from "./sim/simTestKit";

let context = null;
beforeAll(async () => {
  context = await packContext();
});

describe("turbo boost (RF-CMD-01, SRS §6.2)", () => {
  it("only in 1977-1988; qualifying boost only while boost was free (to 1986); the valve leaves 1988 nothing above race", () => {
    expect(boostLevelsFor(1976)).toEqual([]);
    expect(boostLevelsFor(1989)).toEqual([]);
    expect(boostLevelsFor(2014)).toEqual([]);
    expect(boostLevelsFor(1986)).toEqual(["low", "race", "high"]);
    expect(boostLevelsFor(1986, { session: "qualifying" })).toEqual(["low", "race", "high", "qualifying"]);
    expect(boostLevelsFor(1987, { session: "qualifying" })).not.toContain("qualifying");
    expect(boostLevelsFor(1988)).toEqual(["low", "race"]);
    expect(boostEraFor(1987).popOffBar).toBe(4);
    expect(boostEraFor(1988).popOffBar).toBe(2.5);
    expect(boostEraFor(1988).fuelLimitL).toBe(150);
    expect(boostEraFor(1985).fuelLimitL).toBe(220);
    expect(boostEraFor(1986).fuelLimitL).toBe(195);
    powertrainData.turboBoost.eras.forEach((row) => expect(row.levels.race).toBe(1));
    expect(commandsFor(1988).boost).toEqual(["low", "race"]);
    expect(commandsFor(2012).boost).toEqual([]);
  });

  it("more boost: faster, thirstier, riskier; less boost the other way; race and no-turbo are neutral", () => {
    const high = boostEffectOf({ year: 1986, level: "high", baseLap: 80 });
    const low = boostEffectOf({ year: 1986, level: "low", baseLap: 80 });
    expect(high.time).toBeLessThan(0);
    expect(high.burn).toBeGreaterThan(1);
    expect(high.risk).toBeGreaterThan(1);
    expect(low.time).toBeGreaterThan(0);
    expect(low.burn).toBeLessThan(1);
    expect(low.risk).toBeLessThan(1);
    expect(boostEffectOf({ year: 1986, level: "race" })).toEqual({ share: 1, time: 0, burn: 1, risk: 1 });
    expect(boostEffectOf({ year: 1986, level: "high", turbo: false })).toEqual({ share: 1, time: 0, burn: 1, risk: 1 });
    expect(boostEffectOf({ year: 2012, level: "high" })).toEqual({ share: 1, time: 0, burn: 1, risk: 1 });
    expect(isTurboFormula("1.5 V6 turbo")).toBe(true);
    expect(isTurboFormula("3.5 V8")).toBe(false);
  });

  it("1988: only the pack's turbo cars carry a boost (the 3.5 l atmospheric cars none); setBoost moves pace, fuel and risk", () => {
    const w = weekend({ year: 1988, teamId: "mclaren", seed: "boost", context });
    const state = w.make();
    const turbo = state.cars.filter((car) => car.turbo);
    const na = state.cars.filter((car) => !car.turbo);
    expect(turbo.length).toBeGreaterThan(0);
    expect(na.length).toBeGreaterThan(0);
    na.forEach((car) => expect(car.boost).toBeNull());
    const car = turbo[0];
    expect(car.boost).toBe("race");
    // Not a level of 1988 (the valve), and never on an atmospheric car.
    setBoost(state, car.id, "high");
    expect(car.boost).toBe("race");
    setBoost(state, na[0].id, "low");
    expect(na[0].boost).toBeNull();
    setBoost(state, car.id, "low");
    expect(car.boost).toBe("low");
    // lapBudget adds this term to the lap (race.js: `+ boost.time`), in both modes.
    expect(boostOfCar(state, car).time).toBeGreaterThan(0);
    expect(boostOfCar(state, car).burn).toBeLessThan(1);
    const risk = incidentChanceOf({ hazard: { mech: 0.01, accident: 0.01, issue: 0 }, boostRisk: boostOfCar(state, car).risk });
    expect(risk.mechanical).toBeLessThan(0.01);
    // Fuel: race.js endLapWear multiplies the lap's burn by this factor (1 on race boost).
    car.boost = "race";
    expect(boostOfCar(state, car).burn).toBe(1);
  });

  it("step mode: setBoost is the quick mode's, felt from now on (RNF-05: same orders, same race)", () => {
    const w = weekend({ year: 1988, teamId: "mclaren", seed: "boost-step", context });
    const a = fromQuickRace(w.make(), { race: w.race });
    const b = fromQuickRace(w.make(), { race: w.race });
    const id = a.cars.find((car) => car.turbo).id;
    stepSetBoost(a, id, "low");
    stepSetBoost(b, id, "low");
    expect(a.cars.find((car) => car.id === id).boost).toBe("low");
    expect(JSON.stringify(a._sim.budget)).toBe(JSON.stringify(b._sim.budget));
  });
});


/**
 * INC-3 (docs/manager/INCIDENTS.md §4.4, §4.5; RF-SIM-14, RF-DEV-02, RF-DEV-08, RNF-05, RNF-07): failures with
 * symptoms and reliability per part.
 *
 *   - each group's hazard reads the parts the car runs (wear, damage, immaturity, heat) and the field's mean per
 *     group stays the era's f1db rate (renormalised);
 *   - a new or upgraded design starts immature, more at the Intense/Emergency paces, and matures with laps;
 *     rivals' development leaves immaturity the same way;
 *   - a failure carries { component, mode, smoke, symptomSec } (contract §3.1) from race-reliability.json
 *     `failures`, on its own stream (same seed, same failure) and never a part the era does not have.
 */

import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { createStream } from "../../overcutTrayectoria/engine/rng";
import { reference } from "../data/reference";
import REL from "../data/balance/race-reliability.json";
import { closeWeekend, createCareer, createContext, entrantsFor, simulateWeekend, weekendRaceArgs, runPractice, runQualifyingSession } from "./career";
import { MECHANICAL_GROUPS, failureDetailOf, groupImmaturityOf, heatFactorOf, maturityFactorOf, measuredFor, calibrationFor, partFactorsOf, raceHazards } from "./incidents";
import { createRace, failureOf } from "./race";
import { addImmaturity, gainPointsOf, immaturityOfUpgrade, matureAfterRace, seatReliabilityOf } from "./development/maturity";
import { loadSeasonPack, seasonPackYears } from "./packs/seasonPacks";

let context = null;
beforeAll(async () => {
  const loaded = await Promise.all(seasonPackYears().map((year) => loadSeasonPack(year)));
  context = createContext(fallbackBootstrap, reference, Object.fromEntries(loaded.map(({ pack }) => [pack.year, pack])));
});

const field = (n, extra = () => ({})) => Array.from({ length: n }, (_, k) => ({ id: `c${k}`, reliability: 0.9, skills: { control: 60, starts: 60 }, pace: { dry: 0 }, ...extra(k) }));
const perRace = (perLap, laps) => 1 - Math.pow(1 - perLap, laps);

describe("INC-3 · group hazards from the parts, renormalised to f1db", () => {
  it("the field's mean factor per group is 1 whatever the parts", () => {
    const cars = field(20, (k) => ({ unitWear: { engine: k / 19 }, immaturity: k % 3 ? { engine: 0.8, aero: 0.4 } : null, cooling: 50 + k, bodyDamage: k === 4 ? { suspension: "heavy" } : null }));
    const factors = partFactorsOf(cars, 52);
    MECHANICAL_GROUPS.forEach((group) => {
      const mean = factors.reduce((s, row) => s + row[group], 0) / factors.length;
      expect(mean).toBeCloseTo(1, 9);
    });
    // The most worn engine fails more than the freshest; the immature aero more than the mature.
    expect(factors[19].engine).toBeGreaterThan(factors[0].engine);
    expect(factors[1].aero).toBeGreaterThan(factors[0].aero);
  });

  it("keeps the era's mechanical rate with any spread of parts (criterio 7.2, incidents.test bands)", () => {
    [1988, 2004, 2012, 2024].forEach((year) => {
      const cars = field(20, (k) => ({ unitWear: { engine: (k % 5) / 4, gearbox: 0.9 }, immaturity: { engine: k / 10, suspension: 0.5 }, cooling: 40 + 2 * k }));
      const hazards = raceHazards({ cars, year, laps: 60, trackTemp: 55 });
      const mean = cars.reduce((sum, car) => sum + perRace(hazards[car.id].mech, 60), 0) / cars.length;
      const target = measuredFor(year).mechanicalPerCarRace * calibrationFor(year).mechanical;
      expect(Math.abs(mean / target - 1)).toBeLessThan(0.08);
    });
  });

  it("immaturity and heat factors (race-reliability.json mechanical.maturity / heat)", () => {
    expect(maturityFactorOf(0)).toBe(1);
    expect(maturityFactorOf(1)).toBeCloseTo(1 + REL.mechanical.maturity.hazardPerUnit, 9);
    expect(maturityFactorOf(100)).toBe(REL.mechanical.maturity.max);
    // Hot track: the worse-cooled car (negative z) fails more in the heat groups only.
    expect(heatFactorOf("engine", -1, 55)).toBeGreaterThan(1);
    expect(heatFactorOf("engine", 1, 55)).toBeLessThan(1);
    expect(heatFactorOf("engine", -1, 20)).toBe(1);
    expect(heatFactorOf("gearbox", -1, 55)).toBe(1);
    expect(groupImmaturityOf({ engine: 0.4, floor: 0.7, frontWing: 0.2 })).toMatchObject({ engine: 0.4, aero: 0.7, suspension: 0.7 });
  });
});

describe("INC-3 · maturity of designs (RF-DEV-02)", () => {
  it("an aggressive pace leaves more immaturity; laps mature the part", () => {
    const points = gainPointsOf("floor", { lowSpeedDownforce: 3, mediumSpeedDownforce: 3, highSpeedDownforce: 3, dirtyAir: 3 });
    expect(points).toBeCloseTo(3, 9);
    const normal = immaturityOfUpgrade(points, "normal");
    expect(immaturityOfUpgrade(points, "intense")).toBeGreaterThan(normal);
    expect(immaturityOfUpgrade(points, "emergency")).toBeGreaterThan(immaturityOfUpgrade(points, "intense"));
    const design = { id: "d", part: "floor", stats: { cooling: 60 } };
    const team = { parts: { list: ["floor"], designs: { d: design }, items: [], loadout: [{ floor: "d" }, { floor: "d" }] } };
    addImmaturity(design, 0.8);
    matureAfterRace(team, REL.mechanical.maturity.halfLifeLaps);
    expect(design.immaturity).toBeCloseTo(0.4, 3);
    expect(seatReliabilityOf(team, 0).immaturity).toEqual({ floor: 0.4 });
  });

  it("every team starts the season immature and rivals' upgrades add more; entrants carry it by group", () => {
    const career = createCareer(context, { year: 2012, teamId: "williams", seed: "mat" });
    const rival = career.world.teams.mclaren || Object.values(career.world.teams).find((team) => team.id !== "williams");
    const designs = () => Object.values(rival.parts.designs);
    expect(designs().every((design) => design.immaturity > 0)).toBe(true);
    const start = designs().reduce((s, d) => s + d.immaturity, 0);
    simulateWeekend(career);
    closeWeekend(career);
    const after = designs().reduce((s, d) => s + d.immaturity, 0);
    // One race of laps matures them (rivals' small upgrades add less than a race takes off).
    expect(after).toBeLessThan(start);
    const entrant = entrantsFor(career).find((row) => row.teamId === rival.id);
    expect(entrant.immaturity.engine).toBeGreaterThan(0);
    expect(Number.isFinite(entrant.cooling)).toBe(true);
  });
});

describe("INC-3 · failures with symptoms (INCIDENTS §3.1, §4.4)", () => {
  it("picks a component of the group with its mode, smoke and symptoms; deterministic per stream", () => {
    const one = failureDetailOf({ group: "engine", car: {}, year: 2005, stream: createStream("f::1") });
    const two = failureDetailOf({ group: "engine", car: {}, year: 2005, stream: createStream("f::1") });
    expect(one).toEqual(two);
    const kinds = new Set();
    for (let k = 0; k < 400; k += 1) {
      const detail = failureDetailOf({ group: "engine", car: {}, year: 2005, stream: createStream(`f::${k}`) });
      kinds.add(detail.component);
      expect(["sudden", "progressive"]).toContain(detail.mode);
      expect([0, 2, 3, 4, 6]).toContain(detail.smoke);
      if (detail.mode === "progressive") expect(detail.symptomSec).toBeGreaterThan(0);
      else expect(detail.symptomSec).toBe(0);
    }
    // SRS §6: no turbo in a 2005 V10, no MGU-H before 2014.
    expect(kinds.has("turbo")).toBe(false);
    expect(kinds.has("mguh")).toBe(false);
    expect(kinds.has("cooling")).toBe(true);
    expect(failureDetailOf({ group: "brakes", car: {}, year: 2005, stream: createStream("b") }).smoke).toBe(6);
    for (let k = 0; k < 200; k += 1) expect(failureDetailOf({ group: "electrics", car: { battery: null }, year: 2005, stream: createStream(`e::${k}`) }).component).toBe("electronics");
  });

  it("failureOf sets car.failure and the retirement says what broke", () => {
    const career = createCareer(context, { year: 2012, teamId: "williams", seed: "fail" });
    runPractice(career, {});
    runQualifyingSession(career, {});
    const state = createRace({ ...weekendRaceArgs(career), seed: "fail-race" });
    const car = state.cars[3];
    car.hazard = { ...car.hazard, mech: 1 };
    const failure = failureOf(state, car, { lap: 5, wetness: 0, sc: false, stream: createStream("x") });
    expect(failure.reason).toBe("mechanical");
    expect(car.failure).toMatchObject({ group: car.failedComponent, lap: 5 });
    expect(Object.keys(car.failure)).toEqual(expect.arrayContaining(["component", "mode", "smoke", "symptomSec"]));
    // The same lap on the same seed gives the same failure (RNF-05).
    const again = createRace({ ...weekendRaceArgs(career), seed: "fail-race" });
    again.cars[3].hazard = { ...again.cars[3].hazard, mech: 1 };
    failureOf(again, again.cars[3], { lap: 5, wetness: 0, sc: false, stream: createStream("x") });
    expect(again.cars[3].failure).toEqual(car.failure);
  });
});

/**
 * RF-CAR-01/02/03/05/06, RF-SIM-04/12/13, RF-WKD-01, RNF-05/06/07. Refuelling as each season had it, or full tanks from
 * the start in every season.
 */
import Ajv from "ajv";
import data from "../data/balance/refuelling.json";
import schema from "./packs/schema/refuelling.schema.json";
import { createCareer, createWeekendRace, currentRace, eraOf, runPractice, runQualifyingSession } from "./career";
import { startNextSeason } from "./offseason";
import { commandsFor, rulesFor } from "./rules";
import { refuellingAhead } from "./refuelling";
import { runToFinish } from "./race";
import { validateCareer } from "./save";
import { sessionFormat } from "./sessionSim/formats";
import { fromQuickRace, runStepToFinish } from "./sim/stepRace";
import { packContext } from "./sim/simTestKit";
import { crewRolesFor, genericStopPlan } from "../three/pitCrew";

jest.setTimeout(240000);
let context;
beforeAll(async () => {
  context = await packContext();
});

const career = (year, options = {}) => createCareer(context, { year, teamId: "ferrari", seed: "tank", refuelling: "fullTank", ...options });
const sunday = (year, options) => {
  const c = career(year, options);
  runPractice(c, {});
  runQualifyingSession(c, {});
  return createWeekendRace(c);
};
const pitsOf = (state) => state.events.filter((event) => event.type === "pit");

it("the balance file follows its schema", () => {
  expect(new Ajv().validate(schema, data)).toBe(true);
});

it("the real rules are the default and leave the career as it was", () => {
  const real = career(2008, { refuelling: "real" });
  const plain = createCareer(context, { year: 2008, teamId: "ferrari", seed: "tank" });
  expect({ ...real, created: 0 }).toEqual({ ...plain, created: 0 });
  expect(real).not.toHaveProperty("refuelling");
  expect(rulesFor(eraOf(real))).toMatchObject({ refuelling: true, qualifying: { raceFuel: true } });
});

it("the choice changes that season's refuelling only, and never the pack", () => {
  const rules = rulesFor(eraOf(career(2008)));
  const real = rulesFor(eraOf(career(2008, { refuelling: "real" })));
  expect(rules).toMatchObject({ refuelling: false, fullTank: true, qualifying: { raceFuel: false }, strategy: { minStops: 0 } });
  expect(rules.tyres).toEqual(real.tyres);
  expect(rules.raceControl).toEqual(real.raceControl);
  expect(commandsFor(eraOf(career(2008)))).toMatchObject({ liftAndCoast: true, pit: { fuel: false } });
  expect(career(2012).world.regulations).toBe(career(2012, { refuelling: "real" }).world.regulations);
});

it.each([1983, 1994, 2005, 2008])("%i: everyone starts with the whole race on board and no stop takes fuel, in both modes", (year) => {
  const step = runStepToFinish(fromQuickRace(sunday(year)));
  const quick = sunday(year);
  quick.cars.forEach((car) => expect(car.fuel).toBeGreaterThanOrEqual(quick.laps));
  runToFinish(quick);
  [quick, step].forEach((state) => {
    pitsOf(state).forEach((event) => expect(event).not.toHaveProperty("refuel"));
    expect(state.cars.filter((car) => car.status === "finished").length).toBeGreaterThan(3);
    expect(state.cars.filter((car) => car.retireReason === "fuel")).toEqual([]);
  });
});

it("2005: without fuel or tyre changes nobody plans a stop", () => {
  sunday(2005).cars.forEach((car) => expect(car.plan.stops).toEqual([]));
});

it("a full car is slower early on than a refuelled one", () => {
  const lap = (refuelling) => {
    const state = sunday(2002, { refuelling });
    runToFinish(state);
    const times = state.cars.map((car) => (car.history[4] ? car.history[4].end - car.history[4].start : NaN)).filter(Number.isFinite).sort((a, b) => a - b);
    return times[times.length >> 1];
  };
  expect(lap("fullTank")).toBeGreaterThan(lap("real"));
});

it("the last part of qualifying is run light (2006-09)", () => {
  const segments = (refuelling) => {
    const c = career(2008, { refuelling });
    return sessionFormat({ kind: "qualifying", era: eraOf(c), race: currentRace(c), field: 20 }).segments;
  };
  expect(segments("real").some((segment) => segment.raceFuel)).toBe(true);
  expect(segments("fullTank").some((segment) => segment.raceFuel || segment.fuelBurn)).toBe(false);
});

it("the choice is saved and goes on into the next season; an unknown one is dropped", () => {
  const c = career(2007);
  expect(validateCareer(JSON.parse(JSON.stringify(c))).refuelling).toBe("fullTank");
  expect(validateCareer({ ...JSON.parse(JSON.stringify(c)), refuelling: "x" })).not.toHaveProperty("refuelling");
  startNextSeason(context, c, {});
  expect(c.year).toBe(2008);
  expect(rulesFor(eraOf(c)).refuelling).toBe(false);
});

it("is offered while there is a season with refuelling ahead", () => {
  const years = Array.from({ length: 51 }, (_, k) => 1976 + k);
  expect([1976, 1990, 2009, 2010, 2026].map((year) => refuellingAhead(year, years))).toEqual([true, true, true, false, false]);
  expect([1976, 1983, 1990, 2009].map((year) => refuellingAhead(year, years, { single: true }))).toEqual([false, true, false, true]);
});

it("the pit crew brings no hose", () => {
  const rules = { ...rulesFor(2008), refuelling: false };
  const plan = genericStopPlan({ year: 2008, rules, stopTotal: 5 });
  expect(plan.stages.some((stage) => stage.stage === "refuel")).toBe(false);
  const ids = (given) => crewRolesFor({ year: 2008, rules: given, plan }).map((post) => post.id ?? post.role);
  expect(ids(rules).length).toBeLessThan(ids(rulesFor(2008)).length);
});

/**
 * Race length (RF-CAR-01/02/03/06, RF-SIM-01/03/04/12/13/15, RNF-05/06/07): five laps, 25 %, 50 % or the full distance,
 * chosen with the career. The full distance is not touched (raceGolden.test.js); the short ones keep the real race's
 * rates and plan their own stops.
 */
import Ajv from "ajv";
import data from "../data/balance/race-length.json";
import schema from "./packs/schema/race-length.schema.json";
import { createCareer, createLiveWeekendRace, createWeekendRace, currentRace, defaultPlan, eraOf, runPractice, runQualifyingSession, sessionOptions, simulateWeekend, closeWeekend, sprintRaceArgs, PHASES } from "./career";
import { startNextSeason } from "./offseason";
import { packContext } from "./sim/simTestKit";
import { runToFinish, tyreLifeUsed } from "./race";
import { runStepToFinish } from "./sim/stepRace";
import { rulesFor } from "./rules";
import { RACE_LENGTHS, applyRaceLength, lapsAt, lengthWearOf, raceLengthOf } from "./raceLength";
import { validateCareer } from "./save";
import { baseCalendar } from "./customSeason";
import { raceHazards } from "./incidents";

jest.setTimeout(240000);
let context;
beforeAll(async () => { context = await packContext(); });
const TEAMS = { 1998: "mclaren", 2005: "renault", 2008: "ferrari", 2024: "ferrari" };
const career = (year, raceLength, extra = {}) => createCareer(context, { year, teamId: TEAMS[year], seed: "len", raceLength, ...extra });
const sunday = (year, raceLength, round = 0) => {
  const c = career(year, raceLength);
  c.round = round;
  runPractice(c, {});
  runQualifyingSession(c, {});
  return c;
};

test("the balance passes its schema and every option is offered", () => {
  const Validator = Ajv.default || Ajv;
  const validate = new Validator({ strict: false }).compile(schema);
  expect(validate(data) || validate.errors).toBe(true);
  expect(RACE_LENGTHS).toEqual(["five", "quarter", "half", "full"]);
});

test("the laps of each length, and calendars laid out twice", () => {
  expect(RACE_LENGTHS.map((id) => lapsAt(57, id))).toEqual([5, 14, 29, 57]);
  // Never under five laps, and an edited race of three laps is run whole.
  expect(RACE_LENGTHS.map((id) => lapsAt(14, id))).toEqual([5, 5, 7, 14]);
  expect(RACE_LENGTHS.map((id) => lapsAt(3, id))).toEqual([3, 3, 3, 3]);
  const world = { races: [{ laps: 57 }, { laps: 3 }] };
  applyRaceLength(world, "half");
  applyRaceLength(world, "quarter");
  expect(world.races).toEqual([{ laps: 14, fullLaps: 57 }, { laps: 3 }]);
  applyRaceLength(world, "full");
  expect(world.races).toEqual([{ laps: 57 }, { laps: 3 }]);
});

test("the choice is saved; a career without it, or with a broken one, runs the full distance", () => {
  const short = career(2024, "quarter");
  expect(raceLengthOf(validateCareer(JSON.parse(JSON.stringify(short))))).toBe("quarter");
  const full = career(2024, undefined);
  expect(full.raceLength).toBeUndefined();
  expect(full.world.races.every((race) => !race.fullLaps)).toBe(true);
  expect(raceLengthOf(validateCareer({ ...full, raceLength: "ten" }))).toBe("full");
  // The calendar editor always works on the real laps.
  expect(baseCalendar(short.world)).toEqual(baseCalendar(full.world));
});

test("an own team races the same length", () => {
  const free = Object.values(career(2024, "full").world.drivers).filter((d) => d.status === "free").slice(0, 2).map((d) => d.id);
  const own = createCareer(context, { year: 2024, seed: "len", raceLength: "five",
    custom: { name: "Prueba", short: "PRU", color: "#123456", color2: "#ffffff", country: "es", backer: "patron", hq: null, driverIds: free, engineId: null } });
  expect(own.world.races.every((race) => race.laps === 5 && race.fullLaps > 5)).toBe(true);
});

test("each era's rules fit the race: compulsory stops only where there is room", () => {
  const rules = (year, length) => rulesFor(eraOf(career(year, length)));
  expect(RACE_LENGTHS.map((id) => rules(2024, id).tyres.mandatoryDryCompounds)).toEqual([0, 2, 2, 2]);
  expect(RACE_LENGTHS.map((id) => rules(1998, id).strategy.minStops)).toEqual([0, 0, 1, 1]);
  expect(RACE_LENGTHS.map((id) => rules(1998, id).refuelling)).toEqual([true, true, true, true]);
  expect(rules(2024, "five").strategy.maxStops).toBe(1);
  // What is not about the distance stays the era's.
  expect(rules(2024, "five").drs).toEqual(rules(2024, "full").drs);
});

test.each([1998, 2005, 2008, 2024])("%i: the plans follow the distance", (year) => {
  const plans = RACE_LENGTHS.map((id) => {
    const c = sunday(year, id);
    const plan = defaultPlan(c);
    const { laps } = currentRace(c);
    plan.stops.forEach((lap, i) => {
      expect(lap).toBeGreaterThan(plan.stops[i - 1] ?? 1);
      expect(laps - lap).toBeGreaterThanOrEqual(2);
    });
    const options = sessionOptions(c, "qualifying");
    Object.values(options.raceFuel || {}).forEach((fuel) => {
      expect(fuel).toBeGreaterThanOrEqual(2);
      expect(fuel).toBeLessThanOrEqual(laps);
    });
    return plan.stops.length;
  });
  expect(plans[0]).toBe(0);
  expect(plans[1]).toBeLessThanOrEqual(plans[3]);
  expect(plans[2]).toBeGreaterThanOrEqual(1);
  expect(plans[2]).toBeLessThanOrEqual(plans[3]);
});

test("failures keep the real race's rate per lap and the start load is the race's own", () => {
  const five = createWeekendRace(sunday(2024, "five"));
  const full = createWeekendRace(sunday(2024, "full"));
  expect(five.fuelStart).toBeLessThan(full.fuelStart / 5);
  expect(five.fuelReference).toBeCloseTo(full.fuelStart, 6);
  const at = (state) => raceHazards({ cars: state.cars, year: 2024, laps: full.laps, attrition: full.race.profile.attrition, trackTemp: null });
  five.cars.forEach((car) => expect(car.hazard.mech / at(five)[car.id].mech).toBeGreaterThan(0.5));
  five.cars.forEach((car) => expect(car.hazard.mech / at(five)[car.id].mech).toBeLessThan(2));
  expect(five.wearScale / full.wearScale).toBeCloseTo(lengthWearOf(five.race), 6);
});

test("a sprint is shortened with its Grand Prix", () => {
  const laps = RACE_LENGTHS.map((id) => {
    const c = career(2024, id);
    c.round = c.world.races.findIndex((race) => race.sprint);
    return sprintRaceArgs(c).race;
  });
  expect(laps[0].laps).toBe(3);
  expect(laps[3].fullLaps).toBeUndefined();
  expect(laps[1].laps).toBeLessThan(laps[2].laps);
  expect(laps[2].laps).toBeLessThan(laps[3].laps);
  expect(laps[1].fullLaps).toBe(laps[3].laps);
});

test.each([["five", 1998], ["five", 2024], ["quarter", 2008], ["quarter", 2024]])("%s in %i runs lap by lap and in steps to the flag, twice the same", (length, year) => {
  const quick = () => { const s = createWeekendRace(sunday(year, length)); runToFinish(s); return s; };
  const a = quick();
  expect(JSON.stringify(a.cars)).toBe(JSON.stringify(quick().cars));
  const step = createLiveWeekendRace(sunday(year, length));
  runStepToFinish(step);
  for (const state of [a, step]) {
    const done = state.cars.filter((car) => car.status === "finished");
    expect(state.finished).toBe(true);
    expect(done.length).toBeGreaterThan(state.cars.length / 2);
    done.forEach((car) => {
      expect(tyreLifeUsed(car, rulesFor(state.era))).toBeLessThan(1.2);
      if (!rulesFor(state.era).refuelling) expect(car.fuel).toBeGreaterThanOrEqual(0);
    });
    const dry = Math.max(...state.weather.wetness) < 0.05;
    if (dry && length === "five") expect(done.filter((car) => car.stops === 0).length).toBeGreaterThan(done.length * 0.7);
    if (dry && length === "quarter") expect(done.filter((car) => car.stops >= 1 && car.stops <= 2).length).toBeGreaterThan(done.length * 0.7);
  }
  // SRS 4.2: both modes at the same pace.
  const pace = (state) => { const laps = state.cars.filter((c) => c.status === "finished").map((c) => c.bestLap).sort((x, y) => x - y); return laps[Math.floor(laps.length / 2)]; };
  expect(Math.abs(pace(step) / pace(a) - 1)).toBeLessThan(0.02);
});

test("a season of short races scores as always and the next one keeps the length", () => {
  const c = career(2024, "five");
  while (c.phase !== PHASES.REVIEW && c.round < c.world.races.length) { simulateWeekend(c); closeWeekend(c); }
  expect(c.season.results.every((race) => race.laps === 5 && race.fullLaps > 5)).toBe(true);
  expect(Math.max(...c.season.results[0].rows.map((row) => row.points))).toBeGreaterThanOrEqual(25);
  startNextSeason(context, c, {});
  expect(c.year).toBe(2025);
  expect(c.world.races.every((race) => race.laps === 5 && race.fullLaps > 5)).toBe(true);
});

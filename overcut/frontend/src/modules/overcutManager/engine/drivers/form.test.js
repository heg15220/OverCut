/**
 * INC-4 (docs/manager/INCIDENTS.md §4.6; RF-STF-05, RF-SIM-09, RNF-05, RNF-06, RNF-07): driver form.
 *
 *   - the streak follows results against the grid with decay, an own crash hurts it, a failure does not;
 *   - pressure from a team-mate on a better run, the contract year, the board and the home race;
 *   - form moves who makes mistakes and touches, never the field's mean (normalised to 1);
 *   - the in-race tilt after an incident fades lap by lap, deterministically;
 *   - morale drifts back to its baseline (RF-STF-05); a v5 save migrates to v6 with neutral form.
 */

import Ajv from "ajv";
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../data/reference";
import BALANCE from "../../data/balance/driver-attributes.json";
import schema from "../packs/schema/driver-attributes.schema.json";
import { MANAGER_VERSION, closeWeekend, createCareer, createContext, entrantsFor, simulateWeekend } from "../career";
import { validateCareer } from "../save";
import { loadSeasonPack } from "../packs/seasonPacks";
import { addTilt, defaultForm, fadeTilt, formAfterRace, formMistakeFactorOf, formRiskOf, moraleDrift, normaliseFormRisk, ownIncidentsOf, pressureOf } from "./form";
import { contactFactorOf, mistakeFactorOf } from "./skills";

const F = BALANCE.effects.form.driverForm;

let context = null;
beforeAll(async () => {
  const { pack } = await loadSeasonPack(2008);
  context = createContext(fallbackBootstrap, reference, { 2008: pack });
});

describe("INC-4 · data", () => {
  it("driver-attributes.json effects.form.driverForm matches its schema", () => {
    const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
    expect(validate(BALANCE) || validate.errors).toBe(true);
  });
});

describe("INC-4 · form through a career", () => {
  it("streak: places gained raise it, an own crash drops it, a failure only decays it", () => {
    const driver = { form: defaultForm() };
    formAfterRace(driver, { row: { status: "finished", grid: 10, position: 4 } });
    expect(driver.form.streak).toBeCloseTo(Math.min(F.streak.deltaMax, 6 * F.streak.perPlace), 6);
    const before = driver.form.streak;
    formAfterRace(driver, { row: { status: "mechanical", grid: 3, position: 20 } });
    expect(driver.form.streak).toBeCloseTo(before * F.streak.decay, 3);
    formAfterRace(driver, { row: { status: "accident", grid: 3, position: 20 }, ownIncidents: 1 });
    expect(driver.form.streak).toBeLessThan(0);
    expect(driver.form.incidents).toBe(1);
  });

  it("pressure: team-mate ahead on form, contract year, board, home race", () => {
    const driver = { nat: "gb", contract: { until: 2008 }, form: { streak: -1, incidents: 0, pressure: 0 } };
    const mate = { form: { streak: 1, incidents: 0, pressure: 0 } };
    const p = pressureOf({ driver, mate, year: 2008, boardConfidence: 20, country: "GB" });
    expect(p).toBeCloseTo(Math.min(F.pressure.max, F.pressure.contractYear + 2 * F.pressure.teamMate + F.pressure.board.value + F.pressure.home), 6);
    expect(pressureOf({ driver: { form: defaultForm() }, year: 2008 })).toBe(0);
  });

  it("a bad run and low morale raise the mistake risk, pressure the contact risk; the field mean stays 1", () => {
    const calm = formRiskOf({ morale: F.morale.baseline, form: defaultForm() }, 0);
    expect(calm).toEqual({ mistake: 1, contact: 1 });
    const shaky = formRiskOf({ morale: 30, form: { streak: -2, incidents: 2, pressure: 0 } }, 1);
    expect(shaky.mistake).toBeGreaterThan(1);
    expect(shaky.contact).toBeGreaterThan(1);
    const confident = formRiskOf({ morale: 95, form: { streak: 2.5, incidents: 0, pressure: 0 } }, 0);
    expect(confident.mistake).toBeGreaterThanOrEqual(F.mistake.range[0]);
    const cars = [{ formRisk: shaky }, { formRisk: calm }, { formRisk: confident }, {}];
    normaliseFormRisk(cars);
    const mean = (key) => cars.reduce((s, car) => s + car[key], 0) / cars.length;
    expect(mean("formMistake")).toBeCloseTo(1, 2);
    expect(mean("formContact")).toBeCloseTo(1, 2);
    expect(mistakeFactorOf({ ...cars[0], skills: {} })).toBeGreaterThan(mistakeFactorOf({ ...cars[2], skills: {} }));
    expect(contactFactorOf(cars[0], cars[1])).toBeGreaterThan(contactFactorOf(cars[2], cars[1]));
  });

  it("the tilt after an incident fades with the laps (RNF-05: no draws)", () => {
    const car = { tilt: 0, formMistake: 1 };
    addTilt(car);
    expect(car.tilt).toBe(F.tilt.gain);
    const rattled = formMistakeFactorOf(car);
    for (let lap = 0; lap < 30; lap += 1) fadeTilt(car);
    expect(car.tilt).toBe(0);
    expect(formMistakeFactorOf(car)).toBeLessThan(rattled);
    // Outside a race (no tilt field) only the form counts.
    expect(formMistakeFactorOf({ formMistake: 1.2 })).toBe(1.2);
    expect(ownIncidentsOf([{ type: "mistake", kind: "spin", carId: "a" }, { type: "mistake", kind: "lockup", carId: "a" }, { type: "contact", carId: "b" }, { type: "dnf", reason: "mechanical", carId: "b" }])).toEqual({ a: 1, b: 1 });
  });

  it("RF-STF-05: morale drifts back to its baseline", () => {
    const driver = { morale: 30 };
    moraleDrift(driver);
    expect(driver.morale).toBeCloseTo(30 + (F.morale.baseline - 30) * F.morale.towardBaseline, 6);
  });

  it("a weekend updates every driver's form and the next entrants carry it", () => {
    const career = createCareer(context, { year: 2008, teamId: "williams", seed: "form" });
    simulateWeekend(career);
    closeWeekend(career);
    const raced = Object.values(career.world.drivers).filter((driver) => driver.form && (driver.form.streak !== 0 || driver.form.incidents !== 0));
    expect(raced.length).toBeGreaterThan(5);
    const entrants = entrantsFor(career);
    expect(entrants.every((entrant) => entrant.formRisk && Number.isFinite(entrant.formRisk.mistake))).toBe(true);
  });
});

describe("RNF-06 · save migration v5 -> v6", () => {
  it("gives every driver of an old save a neutral form", () => {
    const career = createCareer(context, { year: 2008, teamId: "williams", seed: "v5" });
    const saved = JSON.parse(JSON.stringify(career));
    saved.v = 5;
    Object.values(saved.world.drivers).forEach((driver) => delete driver.form);
    const loaded = validateCareer(saved);
    expect(MANAGER_VERSION).toBe(10);
    expect(loaded.v).toBe(MANAGER_VERSION);
    Object.values(loaded.world.drivers).forEach((driver) => expect(driver.form).toEqual(defaultForm()));
  });
});

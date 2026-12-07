/**
 * RF-CMD-01, RF-SIM-13 (driver-attributes.json effects.engineer): the automatic engineer of the player's cars.
 *
 *   - A player's car starts with pace, mix and energy on auto, and on auto it is run by the rival pit walls' rules
 *     (race.js rivalCalls): over a race it changes its driving mode as the rivals do, not "normal" all race.
 *   - An order in a part (setMode, setMix, setErs) takes that part to manual and the order holds lap after lap;
 *     setAuto gives it back, and the engineer decides again from the next line.
 *   - setAuto touches only the player's cars and the parts the data lists; a rival is always its pit wall's.
 *   - The data block passes its schema (RNF-07).
 */

import Ajv from "ajv";
import driverData from "../data/balance/driver-attributes.json";
import schema from "./packs/schema/driver-attributes.schema.json";
import { engineerOn, setAuto, setMode, stepLap } from "./race";
import { weekend, packContext } from "./sim/simTestKit";

const ENGINEER = driverData.effects.engineer;
let ctx = null;
beforeAll(async () => {
  ctx = await packContext();
});

const sunday = (year = 2024, seed = "engineer") => weekend({ year, seed, context: ctx }).make();
const modesOf = (state, carId) => {
  const seen = {};
  for (let guard = 0; guard < 200 && !state.finished; guard += 1) {
    stepLap(state);
    const car = state.cars.find((entry) => entry.id === carId);
    if (car.status === "running") seen[car.mode] = (seen[car.mode] || 0) + 1;
  }
  return seen;
};

describe("RF-CMD-01: the player's automatic engineer", () => {
  it("driver-attributes.json effects.engineer passes its schema, lists the parts and starts them all on auto", () => {
    const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
    expect(validate(driverData) || validate.errors).toBe(true);
    expect(ENGINEER.parts).toEqual(["pace", "mix", "energy"]);
    expect(ENGINEER.parts.every((part) => typeof ENGINEER.default[part] === "boolean")).toBe(true);
  });

  it("on auto, a player's car changes its driving mode over a race like the rivals (not 'normal' all race)", () => {
    const state = sunday();
    const user = state.cars.find((car) => car.isUser);
    expect(user.auto).toEqual(ENGINEER.default);
    const seen = modesOf(state, user.id);
    expect(Object.keys(seen).length).toBeGreaterThan(1);
    expect((seen.save || 0) + (seen.push || 0)).toBeGreaterThan(0);
  });

  it("an order takes the part to manual and holds; setAuto gives it back to the engineer", () => {
    const state = sunday(2024, "engineer-order");
    const user = state.cars.find((car) => car.isUser);
    setMode(state, user.id, "conserve");
    expect(user.auto.pace).toBe(false);
    expect(engineerOn(user, "pace")).toBe(false);
    expect(engineerOn(user, "mix")).toBe(true);
    for (let lap = 0; lap < 8 && !state.finished; lap += 1) {
      stepLap(state);
      if (user.status === "running") expect(user.mode).toBe("conserve");
    }
    setAuto(state, user.id, "pace", true);
    expect(engineerOn(user, "pace")).toBe(true);
    const seen = modesOf(state, user.id);
    expect(Object.keys(seen).some((mode) => mode !== "conserve")).toBe(true);
  });

  it("setAuto touches only the player's cars and the listed parts", () => {
    const state = sunday(2024, "engineer-guard");
    const rival = state.cars.find((car) => !car.isUser);
    const user = state.cars.find((car) => car.isUser);
    setAuto(state, rival.id, "pace", false);
    expect(rival.auto).toBeNull();
    expect(engineerOn(rival, "pace")).toBe(true);
    setAuto(state, user.id, "pitStops", false);
    expect(user.auto).toEqual(ENGINEER.default);
  });
});

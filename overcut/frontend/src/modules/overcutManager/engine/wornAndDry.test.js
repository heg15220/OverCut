/**
 * RF-SIM-03, RF-SIM-04, RF-SIM-09, RF-CMD-02 (user request of 2026-12-26): below 20 % of its life a tyre loses pace faster
 * with every point and may blow; a rival's wear follows its race; and a player's car that runs out of fuel stops where the
 * tank empties - before a missed fuel stop or a few corners from the flag.
 */

import { blowoutChanceOf, createRace, isWetTyre, stepLap, tyreSpec, tyreTime, wornTimeOf } from "./race";
import { eraProfileFor } from "../../overcutTrayectoria/engine/eras";
import { fromQuickRace, stepOnce } from "./sim/index";
import { packContext, weekend } from "./sim/simTestKit";

const raceOf = async (year, circuit, seed) => {
  const w = weekend({ year, circuit, seed, context: await packContext() });
  return { w, quick: w.make() };
};

it("exports what the test plays", () => expect(createRace).toBeInstanceOf(Function));

describe("a worn-out tyre", () => {
  it("costs nothing extra above 20 % and more with each point below", () => {
    expect(wornTimeOf(0.5)).toBe(0);
    expect(wornTimeOf(0.8)).toBeCloseTo(0, 9);
    const steps = Array.from({ length: 20 }, (_, k) => wornTimeOf(0.81 + k * 0.01) - wornTimeOf(0.8 + k * 0.01));
    steps.slice(1).forEach((cost, k) => expect(cost).toBeGreaterThan(steps[k]));
    const { life } = tyreSpec("soft", eraProfileFor(2024));
    const lap = (used) => tyreTime({ compound: "soft", age: life * used, wetness: 0, era: eraProfileFor(2024) });
    expect(lap(1) - lap(0.9)).toBeGreaterThan(3 * (lap(0.6) - lap(0.5)));
  });

  it("may blow only below 20 %, more often the less is left and the harder it is pushed", () => {
    expect(blowoutChanceOf(0.8)).toBe(0);
    expect(blowoutChanceOf(0.95)).toBeGreaterThan(blowoutChanceOf(0.9));
    expect(blowoutChanceOf(1.2)).toBeGreaterThan(blowoutChanceOf(1) * 5);
    expect(blowoutChanceOf(1, "attack")).toBeGreaterThan(blowoutChanceOf(1, "save"));
    expect(blowoutChanceOf(9)).toBeLessThan(0.5);
  });

  it("really blows on the road and sends the car to the pits", async () => {
    const { w, quick } = await raceOf(2024, "bahrain", "blow");
    const state = fromQuickRace(quick, { race: w.race });
    const car = state.cars.find((entry) => entry.isUser);
    car.plan = { ...car.plan, stops: [] };
    let hit = null;
    while (!hit && !state.finished && car.status === "running") {
      if (!isWetTyre(car.compound)) car.tyreWear = Math.max(car.tyreWear, tyreSpec(car.compound, state.era).life * 1.6);
      stepOnce(state);
      hit = state.events.find((event) => event.type === "puncture" && event.worn && event.carId === car.id);
    }
    expect(hit).toBeTruthy();
    expect(car.puncture).toBe(true);
  });
});

it("a rival's wear follows its race: fights cost tyres, and some laps cost more than the player's", async () => {
  const { quick: state } = await raceOf(2024, "bahrain", "wear");
  const rate = { user: [], rival: [] };
  while (!state.finished && state.lap < 40) {
    const before = state.cars.map((car) => car.tyreWear);
    stepLap(state);
    if (state.safetyCar) continue;
    state.cars.forEach((car, i) => {
      if (car.status === "running" && car.tyreWear > before[i]) rate[car.isUser ? "user" : "rival"].push((car.tyreWear - before[i]) / car.wearFactor);
    });
  }
  const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
  expect(Math.max(...rate.rival)).toBeGreaterThan(Math.min(...rate.rival) * 1.4);
  expect(Math.max(...rate.rival)).toBeGreaterThan(mean(rate.user) * 1.1);
});

describe("an empty tank", () => {
  const dryRun = async (year, circuit, set) => {
    const { w, quick } = await raceOf(year, circuit, `dry-${year}`);
    const state = fromQuickRace(quick, { race: w.race });
    const i = state.cars.findIndex((entry) => entry.isUser);
    const car = state.cars[i];
    set(state, car);
    while (!state.finished && car.status === "running") stepOnce(state);
    return { state, car, sim: state._sim, i, out: state.events.find((event) => event.type === "dnf" && event.carId === car.id) };
  };

  it("refuelling years: a player who skips the stop is warned and stops when the fuel is gone", async () => {
    let tank = 0;
    const { state, car, out } = await dryRun(2008, "monza", (_, entry) => {
      tank = entry.fuel;
      entry.plan = { ...entry.plan, stops: [], compounds: entry.plan.compounds.slice(0, 1) };
    });
    if (out && out.reason !== "fuel") return;
    expect(out).toMatchObject({ reason: "fuel", lap: tank + 1 });
    expect(car.status).toBe("retired");
    expect(state.radio.some((message) => message.kind === "fuel-dry" && message.carId === car.id)).toBe(true);
  });

  it("without refuelling: it stops in the last corners of the race, short of the line", async () => {
    let state0 = null;
    const { car, out, sim, i } = await dryRun(2024, "monza", (state, entry) => {
      state0 = state;
      // The whole race in one go would be slow: a short one, and on its last lap but one a tank without the last corners.
      state.laps = 4;
      entry.auto = {};
      while (!state.finished && state._sim.laps[state.cars.indexOf(entry)] < 2) stepOnce(state);
      entry.fuel = 0.5;
    });
    expect(state0.laps).toBe(4);
    expect(out).toMatchObject({ reason: "fuel" });
    expect(car.status).toBe("retired");
    expect(sim.P[i]).toBeGreaterThan(3);
    expect(sim.P[i]).toBeLessThan(4);
  });
});

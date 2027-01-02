/** SRS §7.2 · RF-WKD-02, RF-SIM-13/15, RF-CMD-02 */
import { createRace, isWetTyre, pitDecision, runToFinish, stateRules, strategyOutlook } from "./race";
import { setPlan, weekendRaceArgs } from "./career";
import { packContext, weekend } from "./sim/simTestKit";
import { createRaceSession } from "./worker/raceSession";
import { firstGridChange } from "./gridWeather";

let context;
beforeAll(async () => { context = await packContext(); });
const melbourne = seed => weekend({ year: 2013, seed, context, circuit: "albert_park" });
const ours = state => state.cars.filter(car => car.isUser);
const board = (state, car) => strategyOutlook(state, car, { grid: true, firstCompound: car.compound });

test("Melbourne 2013: the same earlier 2% forecast can mean slicks or mandatory wets on the grid", () => {
  const dry = melbourne("wx0").make();
  const wet = melbourne("wx417").make();
  expect(dry.weather.forecast).toBe(2);
  expect(wet.weather.forecast).toBe(2);
  expect(ours(dry).every(c => !isWetTyre(c.compound))).toBe(true);
  expect(wet.wetStart).toMatchObject({ mandatory: true, tyre: "wet", laps: 10 });
  for (const car of ours(wet)) {
    const view = board(wet, car);
    expect(view.valid).toBe(true);
    expect(view.best.current).toBe(true);
    expect(view.best.atRisk).toBe(0);
    expect(view.best.plan.compounds.slice(0, 2)).toEqual(["wet", "inter"]);
    expect(view.cross[0]).toEqual({ n: 11, target: "inter" });
    expect(view.choices.every(c => c.plan.stops.every(n => n >= firstGridChange(wet)))).toBe(true);
  }
  runToFinish(wet);
  for (const car of ours(wet)) {
    expect(car.history.find(row => row.pit)).toMatchObject({ lap: 11, compound: "inter" });
  }
});

test.each([["wx59", "inter"], ["wx509", "wet"]])("persistent rain respects wear and never adds a dry stint (%s)", (seed, tyre) => {
  const w = melbourne(seed);
  const state = w.make();
  const live = createRaceSession().handle({ type: "create", args: weekendRaceArgs(w.career) }).state;
  for (const car of ours(state)) {
    expect(car.plan.weatherPlan).toBe(true);
    expect(car.plan.stops.length).toBeGreaterThan(0);
    expect(car.plan.compounds.every(c => c === tyre)).toBe(true);
    expect(board(state, car).best.atRisk).toBe(0);
    expect(live.cars.find(c => c.id === car.id)).toMatchObject({ compound: tyre, plan: car.plan });
  }
});

test("wet to dry splits the long dry phase, respects the saved manual first set and does not read future observations", () => {
  const w = melbourne("wx8");
  const state = w.make();
  const car = ours(state)[0];
  const view = board(state, car);
  expect(view.best.atRisk).toBe(0);
  expect(view.best.plan.stops[0]).toBe(14);
  expect(view.best.plan.stops.length).toBeGreaterThan(1);
  expect(view.best.plan.compounds.slice(1).some(isWetTyre)).toBe(false);
  state.weather.wetness.fill(1, 1);
  state.weather.water.fill(5, 1);
  expect(board(state, car)).toEqual(view);
  w.career.weekend.qualifying.startTyres = { [car.id]: "soft" };
  const manual = { stops: [16, 30, 45], compounds: ["inter", "medium", "hard", "hard"] };
  setPlan(w.career, car.id, { ...manual, mode: "save", chosen: true });
  const start = w.make().cars.find(c => c.id === car.id);
  expect(start).toMatchObject({ compound: "inter", plan: { ...manual, weatherPlan: true }, mode: "save" });
  expect(pitDecision(w.make(), start, 0.6, null, { lap: 16 })).toMatchObject({ compound: "medium" });
});

test("only the unedited automatic plan responds to a missed weather transition at its scheduled stop", () => {
  const state = melbourne("wx8").make();
  const car = ours(state)[0];
  const lap = car.plan.stops[0];
  state.weather.outlook.fill(0.5);
  expect(pitDecision(state, car, 0.5, null, { lap })).toMatchObject({ planned: true, compound: "inter" });
  car.pitRequest = { compound: "hard" };
  expect(pitDecision(state, car, 0.5, null, { lap })).toMatchObject({ compound: "hard" });
});

test("a light shower can still leave enough grip to start on dry tyres", () => {
  const state = melbourne("wx27").make();
  expect(state.weather.rain[0]).toBeGreaterThan(0);
  expect(state.weather.water[0]).toBeGreaterThan(0);
  expect(state.cars.every(c => !isWetTyre(c.compound) && c.compound === c.plan.compounds[0])).toBe(true);
});

test("a 2005 fuel stop retains the same set unless it is unsafe or the weather changes", () => {
  const w = weekend({ year: 2005, seed: "wx-check-2005", context });
  const state = createRace({ ...weekendRaceArgs(w.career), weatherStart: 4 });
  expect(stateRules(state).tyres.changesInRace).toBe(false);
  for (const car of ours(state)) {
    const view = board(state, car);
    expect(view.best.atRisk).toBe(0);
    expect(view.best.stints[1].life[0]).toBeLessThan(1);
    expect(view.best.stints.slice(2).some(stint => stint.life[0] === 1)).toBe(true);
  }
});

test("forecast changes cannot shift a closed qualifying fuel load or overrule a wet grid", () => {
  const w = weekend({ year: 2008, seed: "wx-check-2008", context });
  const args = weekendRaceArgs(w.career);
  const id = args.entrants.find(e => e.isUser).id;
  args.plans[id] = { stops: [17, 38], compounds: ["soft", "medium", "hard"] };
  const state = createRace({ ...args, qualifyingFuel: { [id]: 17 }, weatherStart: 4 });
  const car = state.cars.find(c => c.id === id);
  expect(car.fuel).toBe(17);
  expect(car.plan.stops[0]).toBe(17);
  expect(car.plan.compounds[0]).toBe("inter");
  expect(strategyOutlook(state, car, { grid: true, fuelLocked: true }).choices.every(c => c.plan.stops[0] === 17)).toBe(true);
});

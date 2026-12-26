// RF-SIM-03/04/11/13, RF-CMD-02, RNF-05. Same race model on the grid, in the worker and on the pit wall.
import { weekend } from "./sim/simTestKit";
import { setPlan, weekendRaceArgs } from "./career";
import { createRaceSession } from "./worker/raceSession";
import { strategyOutlook, strategyCall, weatherStopGain, setStrategy } from "./race";

function duel() {
  const state = weekend().make();
  const [car, rival, other] = state.cars;
  Object.assign(state, { cars: [rival, car, other], lap: 25, laps: 46 });
  state.weather.outlook = state.weather.outlook.map(() => 0);
  state.weather.rivalOutlook = state.weather.outlook;
  state.weather.wetness.fill(0);
  for (const c of state.cars) Object.assign(c, {
    tyreAge: 22, tyreWear: 22, compound: "medium", compoundsUsed: ["medium"],
    plan: { stops: [27], compounds: ["medium", "hard"] }, expected: 91,
    strategist: 100, fuel: 22, mode: "normal", teamId: c.id,
  });
  Object.assign(car, { time: 3000, gapAhead: 0.3 });
  Object.assign(rival, { time: 2999.7, tyreWear: 28 });
  other.time = 3050;
  return { state, car, rival, other };
}

test("five driving styles trade lap time against remaining life, without advancing the simulation", () => {
  const { state, car } = duel();
  const before = JSON.stringify(state);
  const result = strategyOutlook(state, car);
  expect(JSON.stringify(state)).toEqual(before);
  const { normal, attack, conserve } = Object.fromEntries(result.trends.map(t => [t.mode, t]));
  expect(result.trends).toHaveLength(5);
  expect(normal.delta).toBe(0);
  expect(attack.delta).toBeLessThan(0);
  expect(conserve.delta).toBeGreaterThan(0);
  expect(attack.cliff).toBeLessThan(normal.cliff);
  expect(conserve.cliff).toBeGreaterThan(normal.cliff);
  expect(attack.curve[1]).toBeLessThan(normal.curve[1]);
  expect(attack.fuelDelta).toBeLessThan(0);
  state.weather.wetness.fill(1, 26);
  expect(strategyOutlook(state, car)).toEqual(result);
  state.safetyCar = { virtual: false };
  const neutral = strategyOutlook(state, car);
  expect(neutral.loss).toBeLessThan(result.loss);
  expect(neutral.trends.every(t => t.delta === 0)).toBe(true);
});

test("an undercut clears the worn rival, but traffic or a double stack eats into the gain", () => {
  const { state, car, other } = duel();
  const view = () => strategyOutlook(state, car, { ai: true });
  const clean = view();
  expect(clean.best.reason).toBe("undercut");
  expect(clean.best.margin).toBeGreaterThan(0);
  Object.assign(other, { time: 3000 + clean.loss - 0.2, expected: 93 });
  expect(view().best.trafficTime).toBeGreaterThan(clean.best.trafficTime);
  expect(view().best.gain).toBeLessThan(clean.best.gain);
  Object.assign(other, { time: 2999.6, teamId: car.teamId });
  other.plan.stops = [25];
  expect(view().choices.find(p => p.plan.stops[0] === 25).exit.queue).toBeGreaterThan(0);
  Object.assign(other, { time: 3050, teamId: other.id });
  expect(strategyCall(state, car)).toMatchObject({ planned: true, compound: "hard", call: "undercut" });
  expect(car.plan.stops).toEqual([25]);
});

test("stay out on fresh softs, cover the very same stop on worn mediums", () => {
  const { state, car, rival } = duel();
  state.laps = 50;
  const { loss } = strategyOutlook(state, car, { ai: true });
  Object.assign(car, { compound: "soft", compoundsUsed: ["soft"], tyreWear: 4, tyreAge: 4,
    plan: { stops: [25], compounds: ["soft", "hard"] }, gapAhead: null });
  Object.assign(rival, { lastPitLap: 24, tyreWear: 0, tyreAge: 0, compound: "hard",
    time: 3000 + loss - 0.15, plan: { stops: [], compounds: ["hard"] } });
  expect(strategyOutlook(state, car, { ai: true }).best.reason).toBe("overcut");
  expect(strategyCall(state, car)).toBeNull();
  expect(car.plan.stops[0]).toBeGreaterThan(25);
  Object.assign(car, { compound: "medium", compoundsUsed: ["medium"], tyreWear: 26, tyreAge: 22,
    plan: { stops: [27], compounds: ["medium", "hard"] } });
  Object.assign(rival, { compound: "soft", time: 3000 + loss + 0.15 });
  expect(strategyOutlook(state, car, { ai: true }).best.reason).toBe("cover");
});

test("a brief shower is not worth two stops, sustained water changes the crossover", () => {
  const { state, car } = duel();
  const gain = () => weatherStopGain(state, car, "inter", { wetness: 0.27, lap: 25 });
  expect(gain()).toBeLessThan(0);
  state.weather.outlook.fill(0.27, 27);
  expect(gain()).toBeGreaterThan(0);
  expect(strategyOutlook(state, car).cross[0]).toMatchObject({ target: "inter" });
});

test("only the user may change a legal, uncommitted plan", () => {
  const { state, car } = duel();
  const plan = { stops: [29], compounds: ["medium", "hard"] };
  setStrategy(state, car.id, plan);
  expect(car.plan.stops).toEqual([27]);
  car.isUser = true;
  setStrategy(state, car.id, { stops: [], compounds: ["medium"] });
  setStrategy(state, car.id, { ...plan, stops: [24] });
  expect(car.plan.stops).toEqual([27]);
  setStrategy(state, car.id, plan);
  expect(car.plan).toEqual(plan);
  car.pitRequest = "hard";
  setStrategy(state, car.id, { ...plan, stops: [31] });
  expect(car.plan).toEqual(plan);
});

test("grid pace persists and a live order changes the worker plan", () => {
  const w = weekend();
  const s = w.make();
  const car = s.cars.find(c => c.isUser);
  const grid = strategyOutlook(s, car, { grid: true, mode: "save" });
  expect(grid.best.elapsed).toBeGreaterThan(0);
  setPlan(w.career, car.id, { ...grid.best.plan, mode: "save" });
  const session = createRaceSession();
  const initial = session.handle({ type: "create", args: weekendRaceArgs(w.career) });
  const user = initial.state.cars.find(c => c.id === car.id);
  expect(user.mode).toBe("save");
  expect(user.auto.pace).toBe(false);
  const plan = { stops: [19, 38], compounds: [user.compound, "medium", "hard"] };
  const tick = session.handle({ type: "command", name: "setStrategy", args: [user.id, plan] });
  expect(tick.cars.find(c => c.id === user.id).plan.stops).toEqual(plan.stops);
});

/** RF-SIM-13 (user request of 2026-12-26): at a real three-stop race the recommended plan has tyres to the flag. */
test("2013 Melbourne: no circuit is so hard that the best plan runs on dead tyres", async () => {
  const { packContext, weekend } = await import("./sim/simTestKit");
  const { strategyOutlook } = await import("./race");
  const state = weekend({ year: 2013, circuit: "albert_park", seed: "q1", context: await packContext() }).make();
  const car = state.cars.find((entry) => entry.isUser);
  const view = strategyOutlook(state, car, { grid: true, lap: 0, mode: "normal" });
  expect(view.best.atRisk).toBe(0);
  // The chart's data: one line per set, from its first lap to its stop, starting on a full life.
  expect(view.best.stints.map(({ from }) => from)).toEqual([0, ...view.best.plan.stops]);
  view.best.stints.forEach(({ life }) => expect(life[0]).toBe(1));
  expect(view.best.stints.reduce((sum, { life }) => sum + life.length - 1, 0)).toBe(state.laps);
});

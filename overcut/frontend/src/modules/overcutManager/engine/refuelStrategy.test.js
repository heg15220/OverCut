/**
 * RF-SIM-04/10/12/13, SRS §6.2. The pit wall in the refuelling years (1982-83, 1994-2009): how many stops are left and
 * how much fuel goes in at each are open again during the race - in green, behind the safety car, in 2005 without tyre
 * changes, and with the pit lane closed in 2007-08.
 */
import {
  fuelToAdd, maxRefuelLaps, pitDecision, pitLaneLoss, refuelPlansFrom, runToFinish, scStopGain, stationaryTime, stintWearOf,
  strategyOutlook, tankLapsOf, tyreSpec, wornCostOf, wornTimeOf,
} from "./race";
import { trafficAllowance } from "./strategyWindow";
import { rulesFor } from "./rules";
import { createStream } from "../../overcutTrayectoria/engine/rng";
import { pitClosedFor } from "./sim/safetyCar";
import { fromQuickRace, runStepToFinish } from "./sim/stepRace";
import { packContext, weekend } from "./sim/simTestKit";
import balance from "../data/balance/race-strategy.json";

let context;
beforeAll(async () => {
  context = await packContext();
});

const race = (year, circuit, seed = "fuel") => weekend({ year, circuit, seed, context }).make();
/** A dry Sunday at the end of lap `lap`, one rival set by hand. */
const at = (state, lap, given) => {
  state.lap = lap;
  state.weather.wetness = state.weather.wetness.map(() => 0);
  if (state.weatherNow) state.weatherNow.wetness = 0;
  const car = state.cars.find((entry) => !entry.isUser);
  const [compound] = rulesFor(state.era).tyres.compounds;
  return Object.assign(car, { stint: 0, compound, compoundsUsed: [compound], tyreAge: lap, tyreWear: lap * stintWearOf(state, car), lastPitLap: 0, strategist: 100, ...given });
};
const SC = (lap) => ({ laps: 4, deployedLap: lap, virtual: false });

describe("refuelPlansFrom", () => {
  it("finds what trying every plan finds, with what is left in the tank", () => {
    const state = race(1998, "monza");
    const lap = state.laps - 18;
    const car = at(state, lap, { fuel: 7, compound: "soft", tyreAge: 9, tyreWear: 9 });
    const rules = rulesFor(state.era);
    const scale = 0.6;
    const wear = stintWearOf(state, car);
    const set = (compound, laps, age) => {
      const spec = tyreSpec(compound, rules);
      let sum = 0;
      for (let k = 0; k < laps; k += 1) sum += spec.offset + spec.wear * (age + k * wear) + wornTimeOf((age + k * wear) / spec.life) + wornCostOf(state, (age + k * wear) / spec.life);
      return sum;
    };
    const load = (fuel, laps) => Array.from({ length: laps }, (_, k) => (fuel - k) * state.fuelSpec.secPerLap).reduce((a, b) => a + b, 0);
    const stop = (laps) => scale * (pitLaneLoss(state) + stationaryTime({ era: rules, crew: car.crew, refuel: laps, kgPerLap: state.fuelSpec.kgPerLap })) + trafficAllowance(state.race.profile);
    const sets = rules.tyres.compounds;
    let best = Infinity;
    const rest = (left, stops, cost) => {
      if (!left) best = Math.min(best, cost);
      if (!left || !stops) return;
      for (let laps = 2; laps <= left; laps += 1) sets.forEach((c) => rest(left - laps, stops - 1, cost + stop(laps) + set(c, laps, 0) + load(laps, laps)));
    };
    for (let laps = 1; laps <= 7; laps += 1) rest(18 - laps, 3, set("soft", laps, 9) + load(7, laps));
    expect(refuelPlansFrom(state, car, { lap, stopScale: scale }).stay.cost).toBeCloseTo(best, 6);
  });

  it.each([1983, 1994, 1998, 2005, 2008, 2009])("%i: every stint reaches the next stop on its fuel and fits the tank", (year) => {
    const state = race(year, null);
    const lap = Math.round(state.laps * 0.2);
    const car = at(state, lap, { fuel: 6.4 });
    const plans = refuelPlansFrom(state, car, { lap });
    const tank = tankLapsOf(state);
    expect(plans.stays.length).toBeGreaterThan(0);
    plans.stays.forEach((plan) => expect(plan.stops[0] - lap).toBeLessThanOrEqual(6));
    [...plans.stays, ...plans.nows].forEach((plan) => {
      const marks = [...plan.stops, state.laps];
      marks.slice(1).forEach((mark, i) => expect(mark - marks[i]).toBeLessThanOrEqual(tank));
      expect(plan.compounds).toHaveLength(plan.stops.length + 1);
    });
    plans.nows.forEach((plan) => expect(plan.fuel).toBe((plan.stops[0] ?? state.laps) - lap));
  });

  it("has nothing to say where cars do not refuel", () => {
    const state = race(2012, null);
    expect(refuelPlansFrom(state, state.cars[0], { lap: 10 })).toBeNull();
    expect(tankLapsOf(state)).toBe(Infinity);
  });
});

describe("the fuel rig", () => {
  it("adds what the tank lacks and takes nothing out", () => {
    expect(fuelToAdd(6, 20)).toBe(14);
    expect(fuelToAdd(20, 6)).toBe(0);
    expect(fuelToAdd(-1, 6)).toBe(6);
  });

  it("the player cannot load more than the tank holds", () => {
    const state = race(1998, "monaco");
    const user = state.cars.find((car) => car.isUser);
    state.lap = 5;
    user.plan = { stops: [30, 55], compounds: ["soft", "soft", "soft"] };
    user.pitRequest = { compound: "soft", fuel: 73 };
    expect(maxRefuelLaps(state, user)).toBeLessThan(73);
    expect(pitDecision(state, user, 0, createStream("x")).fuel).toBe(maxRefuelLaps(state, user));
  });
});

describe("behind the safety car", () => {
  const setup = (year, circuit, sc, given = {}) => {
    const state = race(year, circuit);
    const lap = Math.round(state.laps * 0.3);
    const next = lap + 4;
    const car = at(state, lap, { fuel: 4, plan: { stops: [next, Math.round(state.laps * 0.68)], compounds: Array(3).fill(rulesFor(year).tyres.compounds[0]) }, ...given });
    state.safetyCar = sc ? SC(lap - 1) : null;
    return { state, car, lap, next };
  };

  it.each([[2002, "interlagos"], [2005, "interlagos"], [2008, "bahrain"]])("%i: a rival due soon brings its stop forward and loads for the plan it lays there", (year, circuit) => {
    const { state, car, lap, next } = setup(year, circuit, true);
    expect(scStopGain(state, car, { lap }).gain).toBeGreaterThan(balance.scStop.minGainSec);
    const call = pitDecision(state, car, 0, { chance: () => true, next: () => 0 }, { lap });
    expect(call).toMatchObject({ planned: true });
    expect(car.plan.stops).not.toContain(next);
    expect(call.fuel).toBe((car.plan.stops.find((stop) => stop > lap) ?? state.laps) - lap);
  });

  it("the same car stays out in green", () => {
    const { state, car, lap } = setup(1998, "monza", false);
    expect(pitDecision(state, car, 0, { chance: () => false, next: () => 0.99 }, { lap })?.fuel).toBeUndefined();
  });

  it("stays out where stopping now would leave more laps than the tank holds", () => {
    const { state, car, lap } = setup(1998, "monza", true);
    expect(state.laps - lap).toBeGreaterThan(tankLapsOf(state));
    expect(scStopGain(state, car, { lap }).gain).toBeLessThan(0);
  });

  it("saves a stop when the tank can take the rest of the race", () => {
    const state = race(2002, "interlagos");
    const lap = state.laps - 24;
    const car = at(state, lap, { stint: 1, fuel: 5, tyreAge: 12, tyreWear: 12, plan: { stops: [12, lap + 5, state.laps - 8], compounds: ["soft", "soft", "soft", "soft"] } });
    state.safetyCar = SC(lap - 1);
    const call = pitDecision(state, car, 0, { chance: () => true, next: () => 0 }, { lap });
    expect(call.fuel).toBe(24);
    expect(car.plan.stops.filter((stop) => stop > lap)).toEqual([]);
  });
});

describe("2005, one set and fuel stops", () => {
  it("a rival may move its stop", () => {
    const state = race(2005, "hungaroring");
    runToFinish(state);
    expect(state.events.some((event) => event.type === "call" && !state.cars.find((car) => car.id === event.carId).isUser)).toBe(true);
    const dry = state.weather.wetness.every((value) => value < 0.2);
    if (dry) expect(state.events.filter((event) => event.type === "pit" && event.compound !== state.cars.find((car) => car.id === event.carId).compoundsUsed[0])).toEqual([]);
  });
});

describe("the closed pit lane of 2007-08 (RF-SIM-10)", () => {
  const closed = (fuel) => {
    const state = race(2007, "monza");
    const car = at(state, 20, { fuel });
    state.safetyCar = SC(20);
    return { state, car, rules: rulesFor(state.era) };
  };

  it("lets in only a dry tank, and it is penalised", () => {
    const wait = closed(6);
    expect(pitClosedFor(wait.state, wait.car, wait.rules, 20)).toBe(true);
    const dry = closed(0);
    expect(pitClosedFor(dry.state, dry.car, dry.rules, 20)).toBe(false);
    expect(pitDecision(dry.state, dry.car, 0, createStream("x"), { lap: 20 })).toMatchObject({ laneClosed: true });
  });

  it("nobody runs out of fuel and those who came in serve a stop-go, in both modes", () => {
    const seen = [];
    ["c1", "c2", "c3"].forEach((seed) => ["spa", "monaco"].forEach((circuit) => {
      const w = weekend({ year: 2007, circuit, seed, context });
      seen.push(runToFinish(w.make()));
      if (seed === "c1") seen.push(runStepToFinish(fromQuickRace(w.make(), { race: w.race })));
    }));
    seen.forEach((state) => {
      expect(state.cars.filter((car) => car.retireReason === "fuel").map((car) => car.name)).toEqual([]);
      state.events.filter((event) => event.type === "penalty" && event.offence === "pitLaneClosed").forEach((event) => expect(event.penalty).toBe("stopGo"));
    });
  });
});

describe("on a wet track", () => {
  it("a planned fuel stop is kept with fuel saved behind the safety car", () => {
    const state = race(2008, "monza");
    const user = state.cars.find((car) => car.isUser);
    state.lap = 20;
    Object.assign(user, { compound: "inter", fuel: 1.5, plan: { stops: [20, 38], compounds: ["medium", "medium", "hard"] } });
    expect(pitDecision(state, user, 0.4, createStream("x"), { lap: 20 })).toMatchObject({ compound: "inter", fuel: 18 });
  });
});

describe("a start behind the safety car", () => {
  it("a fuel stop planned while rain tyres are compulsory waits instead of being missed", () => {
    const state = race(2007, "spa");
    const user = state.cars.find((car) => car.isUser);
    state.lap = 12;
    state.wetStart = { mandatory: true };
    state.safetyCar = { ...SC(0), wetStart: true };
    Object.assign(user, { compound: "wet", fuel: 5, plan: { stops: [12, 28], compounds: ["medium", "medium", "hard"] } });
    expect(pitDecision(state, user, 0.7, createStream("x"), { lap: 12 })).toBeNull();
    expect(user.plan.stops).toEqual([13, 28]);
    Object.assign(user, { fuel: 0.2 });
    expect(pitDecision(state, user, 0.7, createStream("x"), { lap: 13 })).toMatchObject({ compound: "wet", fuel: 15 });
  });
});

describe("the player's desk (RF-CMD-02)", () => {
  it("offers other numbers of stops during the race, all within the tank", () => {
    const state = race(1998, "monza");
    const user = state.cars.find((car) => car.isUser);
    at(state, 14, {});
    Object.assign(user, { fuel: 6, tyreAge: 14, tyreWear: 14, plan: { stops: [20, 37], compounds: ["soft", "soft", "soft"] } });
    const view = strategyOutlook(state, user, { lap: 14, earliest: 15 });
    expect(new Set(view.choices.map((item) => item.plan.stops.length)).size).toBeGreaterThan(1);
    view.choices.forEach(({ plan }) => {
      expect(plan.stops[0] - 14).toBeLessThanOrEqual(6);
      plan.stops.forEach((stop, i) => expect((plan.stops[i + 1] ?? state.laps) - stop).toBeLessThanOrEqual(tankLapsOf(state)));
    });
  });
});

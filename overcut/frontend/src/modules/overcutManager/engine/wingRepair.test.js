/**
 * RF-SIM-09, RF-SIM-12, RF-CMD-02: a damaged front wing at the pit wall (race.js pitDecision, wingRepairPays).
 *
 *   - a rival with a badly broken wing stops for a new nose on rain tyres too, on the tyre the track asks for;
 *   - any stop made anyway (weather, planned; rivals and the player) changes the nose where it pays for itself;
 *   - the player's called stop says itself whether to change it, and the player never stops only for the wing.
 */

import RELIABILITY from "../data/balance/race-reliability.json";
import { pitDecision, wingRepairPays } from "./race";
import { fromQuickRace, runStepToFinish, stepOnce } from "./sim/stepRace";
import { previewPit } from "./sim/pitLane";
import { weekend } from "./sim/simTestKit";

const never = { chance: () => false, next: () => 0.99 };
const always = { chance: () => true, next: () => 0 };
const { repairAbove, repairLapsLeft } = RELIABILITY.contact;
const w = weekend({ year: 2024, seed: "wing-repair" });

/** The call for a rival (or the player) at the end of `lap` with a planned stop on lap 30. */
const call = ({ user = false, damage, compound = "medium", wetness = 0, lap = 10, stream = never, request = null }) => {
  const state = w.make();
  const car = state.cars.find((entry) => Boolean(entry.isUser) === user);
  Object.assign(car, { damage, compound, tyreWear: 0, pitRequest: request, plan: { ...car.plan, stops: [30], compounds: ["medium", "hard"] } });
  state.lap = lap;
  return { state, car, decision: pitDecision(state, car, wetness, stream, { lap, order: state.cars }) };
};

describe("a broken front wing at the pit wall (RF-SIM-09, RF-SIM-12)", () => {
  it("a rival stops for it in the dry and on rain tyres, and keeps the kind of tyre the track asks for", () => {
    expect(call({ damage: 2.5 }).decision).toMatchObject({ compound: "hard", repair: true });
    expect(call({ damage: 2.5, compound: "inter", wetness: 0.4 }).decision).toMatchObject({ compound: "inter", repair: true });
    expect(call({ damage: 2.5, compound: "wet", wetness: 0.9 }).decision).toMatchObject({ compound: "wet", repair: true });
  });

  it("not for light damage, nor with too few laps left", () => {
    const laps = w.make().laps;
    expect(call({ damage: repairAbove - 0.1, compound: "inter", wetness: 0.4 }).decision).toBeNull();
    expect(call({ damage: 2.5, compound: "inter", wetness: 0.4, lap: laps - repairLapsLeft }).decision).toBeNull();
  });

  it("a stop for the rain changes it too, also when the wall had not reacted to the rain yet", () => {
    expect(call({ damage: 2.5, wetness: 0.5, stream: always }).decision).toMatchObject({ compound: "inter", repair: true });
    expect(call({ damage: 2.5, wetness: 0.5, stream: never }).decision).toMatchObject({ compound: "inter", repair: true });
  });

  it("the player: never a stop only for the wing, changed at the planned one, and the called one obeys", () => {
    expect(call({ user: true, damage: 2.5 }).decision).toBeNull();
    expect(call({ user: true, damage: 2.5, lap: 30 }).decision).toMatchObject({ planned: true, repair: true });
    expect(call({ user: true, damage: 0, lap: 30 }).decision.repair).toBeUndefined();
    expect(call({ user: true, damage: 2.5, request: { compound: "hard", frontWing: false } }).decision.repair).toBe(false);
  });

  it("at a stop made anyway it is changed only where it wins back the extra time in the box", () => {
    const { state, car } = call({ damage: 0.6 });
    expect(wingRepairPays(state, car, {}, { lap: 20 })).toBe(true);
    expect(wingRepairPays(state, car, {}, { lap: state.laps - 2 })).toBe(false);
  });

  it("the stop preview counts the new nose (RF-CMD-02)", () => {
    const { state, car } = call({ user: true, damage: 1.5 });
    const stop = (wing) => previewPit(state, car.id, { lap: 11, wing }).stopMedian;
    expect(stop(true)).toBeGreaterThan(stop(false) + 3);
    car.damage = 0;
    expect(stop(true)).toBe(stop(false));
  });

  it("step race: rivals with light damage and the player leave their planned stop with a new nose", () => {
    const state = fromQuickRace(w.make(), { race: w.race });
    while (state._sim.leaderLap < 5) stepOnce(state);
    const rival = state.cars.find((car) => !car.isUser && car.status === "running" && car.plan.stops.length);
    const player = state.cars.find((car) => car.isUser && car.status === "running");
    rival.damage = 0.6;
    player.damage = 2.5;
    runStepToFinish(state);
    [rival, player].forEach((car) => {
      const stops = state.events.filter((event) => event.type === "pit" && event.carId === car.id && event.lap > 5);
      expect(stops.length).toBeGreaterThan(0);
      expect(stops[0].repair).toBe("wing");
    });
  });
});

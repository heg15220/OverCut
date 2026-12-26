/**
 * RF-SIM-10 / RF-SIM-09 (RF-SIM-15, RNF-05, criterion 7.2): race control answers what happened - where the car lies, how
 * hard it hit, how many are out - with the era's procedures; a worse incident under a neutralisation is not lost; and
 * every race has a temper of its own.
 */

import { callChancesOf, incidentCallOf, placeFrom, raceRiskOf, temperOf } from "./raceControl";
import { answerIncident } from "./race";
import { rulesFor } from "./rules";
import { createStream } from "../../overcutTrayectoria/engine/rng";
import { eraProfileFor } from "../../overcutTrayectoria/engine/eras";
import { safetyCarWindows } from "../components/raceClock";
import { fromQuickRace, stepOnce } from "./sim/index";
import { packContext, weekend } from "./sim/simTestKit";
import BALANCE from "../data/balance/race-eras.json";

const rulesOf = (year) => rulesFor(eraProfileFor(year));
const chances = (year, incident) => callChancesOf({ rules: rulesOf(year), ...incident });

describe("the answer to an incident", () => {
  it("grows with where the car lies, the blow and the cars involved", () => {
    const off = chances(2024, { reason: "accident", place: "off" });
    const road = chances(2024, { reason: "accident", place: "road" });
    const pile = chances(2024, { reason: "collision", place: "road", severity: 0.9, cars: 4 });
    const failure = chances(2024, { reason: "mechanical", place: "off" });
    expect(road.sc).toBeGreaterThan(off.sc);
    expect(pile.sc).toBeGreaterThan(road.sc);
    expect(pile.red).toBeGreaterThan(road.red * 2);
    expect(failure.sc).toBeLessThan(off.sc);
    expect(failure.red).toBe(0);
    [off, road, pile, failure].forEach((row) => expect(row.sc + row.vsc).toBeLessThanOrEqual(1));
    expect(placeFrom(-2)).toBe("road");
    expect(placeFrom(12)).toBe("off");
  });

  it("only uses what its era had: no safety car before 1993, no VSC before 2015", () => {
    const crash = { reason: "collision", place: "road", severity: 0.9, cars: 2 };
    [1976, 1985, 1992].forEach((year) => expect(chances(year, crash)).toMatchObject({ sc: 0, vsc: 0 }));
    [1994, 2008, 2014].forEach((year) => {
      expect(chances(year, crash).sc).toBeGreaterThan(0);
      expect(chances(year, crash).vsc).toBe(0);
    });
    expect(chances(2015, crash).vsc).toBeGreaterThan(0);
    const stream = createStream("calls");
    for (let k = 0; k < 400; k += 1) expect(["red", "yellow"]).toContain(incidentCallOf({ ...crash, rules: rulesOf(1985) }, stream));
  });
});

describe("an incident with the field already neutralised", () => {
  const raceState = (seed) => ({
    seed, year: 2024, laps: 50, lap: 20, race: { baseLap: 90 }, era: eraProfileFor(2024), cars: [{ id: "a", status: "retired" }], events: [], radio: [], redFlags: 1, yellow: null,
    safetyCar: { laps: 1, virtual: true, cleanupSec: 40, deployedLap: 20 },
  });
  const crash = { car: { id: "a" }, reason: "accident", corner: 3, share: 0.3, place: "road", severity: 0.9, cars: 4 };

  it("a VSC becomes a safety car, and the timing shows it", () => {
    const state = Array.from({ length: 20 }, (_, k) => raceState(`up-${k}`)).find((row) => answerIncident(row, crash) === "sc");
    expect(state.safetyCar.virtual).toBe(false);
    expect(state.events).toEqual([expect.objectContaining({ type: "sc", upgraded: true })]);
    const cars = { a: { history: Array.from({ length: 30 }, (_, k) => ({ start: k * 90, end: (k + 1) * 90 })) } };
    const windows = safetyCarWindows([{ type: "vsc", lap: 20 }, { type: "sc", lap: 21, upgraded: true }, { type: "sc-in", lap: 25 }], cars, { corners: [] }, "a");
    expect(windows.map((row) => row.virtual)).toEqual([true, false]);
    expect(windows[0].to).toBe(windows[1].from);
    expect(safetyCarWindows([{ type: "sc", lap: 20 }, { type: "red", lap: 21 }], cars, { corners: [] }, "a")[0].to).toBeLessThan(Infinity);
  });

  it("a safety car stays out longer, never shorter", () => {
    for (let k = 0; k < 20; k += 1) {
      const state = raceState(`longer-${k}`);
      state.safetyCar = { laps: 9, virtual: false, cleanupSec: 400, deployedLap: 20 };
      answerIncident(state, crash);
      expect(state.safetyCar.virtual).toBe(false);
      expect(state.safetyCar.laps).toBeGreaterThanOrEqual(9);
    }
  });
});

describe("the race's temper", () => {
  it("is the same for the same seed, averages 1 and really varies", () => {
    const all = Array.from({ length: 4000 }, (_, k) => temperOf(`race-${k}`));
    const mean = all.reduce((sum, v) => sum + v, 0) / all.length;
    const sd = Math.sqrt(all.reduce((sum, v) => sum + (v - mean) ** 2, 0) / all.length);
    expect(temperOf("race-7")).toBe(all[7]);
    expect(mean).toBeGreaterThan(0.96);
    expect(mean).toBeLessThan(1.04);
    expect(sd).toBeGreaterThan(BALANCE.raceControl.temper.cv * 0.85);
  });

  it("the risk rises while the track changes and after a restart", () => {
    const steady = { temper: 1, lap: 10, restartLap: 0, weather: { wetness: Array(20).fill(0.5) } };
    const drying = { ...steady, weather: { wetness: Array.from({ length: 20 }, (_, k) => Math.max(0, 0.9 - k * 0.08)) } };
    expect(raceRiskOf(steady)).toEqual({ mistake: 1, accident: 1, contact: 1 });
    expect(raceRiskOf(drying).accident).toBeGreaterThan(1.1);
    expect(raceRiskOf({ ...steady, restartLap: 9 }).contact).toBeGreaterThan(1);
  });
});

it("step mode: race control waits for the car to stop, then answers once", async () => {
  const context = await packContext();
  const w = weekend({ year: 2024, circuit: "bahrain", seed: "rest-answer", context });
  const state = fromQuickRace(w.make(), { race: w.race });
  const sim = state._sim;
  for (let k = 0; k < 800 || state.safetyCar; k += 1) stepOnce(state);
  const i = sim.order[10];
  sim.retireAt(i, "accident", 4);
  expect(sim.rests).toHaveLength(1);
  expect(state.events.some((event) => event.type === "yellow" && event.carId === state.cars[i].id)).toBe(true);
  const at = sim.clock;
  while (sim.rests.length && sim.clock < at + 60) stepOnce(state);
  const cfg = BALANCE.raceControl.response;
  expect(sim.clock - at).toBeGreaterThanOrEqual(cfg.minSec - 1);
  expect(sim.clock - at).toBeLessThanOrEqual(cfg.maxSec + 1);
});

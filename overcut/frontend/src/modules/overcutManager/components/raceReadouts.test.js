/** RF-SIM-03, RF-3D-04, RNF-05/09, SRS §7.2. */
import { tyreLifeUsed } from "../engine/race";
import { weekendRaceArgs } from "../engine/career";
import { weekend } from "../engine/sim/simTestKit";
import { circuitFor } from "../engine/venue";
import { applyTick, mirrorOf } from "../engine/worker/raceClient";
import { createRaceSession } from "../engine/worker/raceSession";
import { liveCarAt } from "./raceClock";
import HUD from "../data/balance/hud.json";
import { createTowerTiming, lifePercent, observeTyres, tyresAt } from "./raceReadouts";

const driver = (compound = "soft") => ({ status: "running", compound, tyreAge: 1, tyreWear: 1.2, history: [] });
const read = (car, progress, extra = {}) => tyresAt({ ...car }, { progress, ...extra }, 2014);

describe("live tyre readout", () => {
  it("counts down during the opening lap of an actual worker race (RF-SIM-03, RF-SIM-15)", () => {
    const { career } = weekend({ seed: "hud-wear" });
    const session = createRaceSession();
    const mirror = mirrorOf(session.handle({ type: "create", args: weekendRaceArgs(career) }));
    const circuit = circuitFor(mirror.race, mirror.year);
    const car = mirror.cars.find((entry) => entry.isUser);
    observeTyres(mirror.cars, true);
    const lives = [0, 1, 2].map(() => {
      applyTick(mirror, session.handle({ type: "step", seconds: 8 }));
      observeTyres(mirror.cars, true);
      const pose = liveCarAt(mirror, car, mirror.clock, circuit, mirror.race.baseLap);
      expect(pose.laps).toBe(0);
      return tyresAt(car, pose, mirror.year).life;
    });
    expect(lives[0]).toBeLessThan(1);
    expect(lives[1]).toBeLessThan(lives[0]);
    expect(lives[2]).toBeLessThan(lives[1]);
  });

  it("uses distance within the current lap, holding the same reading while paused without writing to the engine", () => {
    const car = driver();
    const before = JSON.stringify(car);
    observeTyres([car], true);
    expect(read(car, -0.02).life).toBe(1);
    const mid = read(car, 0.5);
    expect(mid.life).toBeCloseTo(1 - tyreLifeUsed(car, 2014) / 2);
    expect(read(car, 0.5)).toEqual(mid);
    expect(read(car, 0.8).life).toBeLessThan(mid.life);
    expect(JSON.stringify(car)).toBe(before);
    expect(lifePercent(0.7771)).toBe("77.7");
    expect(lifePercent(1)).toBe("100");
  });

  it.each([true, false])("preserves the previous lap while the simulation advances (steps=%s)", (steps) => {
    const car = driver();
    if (!steps) car.history.push({ lap: 1 });
    observeTyres([car], steps);
    const first = read(car, 0.95);
    const line = 1 - tyreLifeUsed(car, 2014);
    car.history.push({ lap: car.history.length + 1 });
    car.tyreAge = 2;
    car.tyreWear = 1.7;
    observeTyres([car], steps);
    expect(read(car, 0.95)).toEqual(first);
    expect(read(car, 1).life).toBeCloseTo(line);
    expect(read(car, 1.5).life).toBeCloseTo((line + 1 - tyreLifeUsed(car, 2014)) / 2);
  });

  it.each(["inter", "wet"])("accounts for fractional age on %s and a fresh set of the same compound", (compound) => {
    const car = driver(compound);
    observeTyres([car], true);
    const worn = read(car, 0.8);
    expect(worn.life).toBeCloseTo(1 - tyreLifeUsed(car, 2014) * 0.8);
    Object.assign(car, { tyreAge: 0, tyreWear: 0, lastPitLap: 1 });
    observeTyres([car], true);
    expect(read(car, 0.8)).toEqual(worn);
    expect(read(car, 0.95, { inPit: true }).life).toBe(1);
    car.history.push({ lap: 1, pit: {} });
    Object.assign(car, { tyreAge: 1, tyreWear: 0.85 });
    observeTyres([car], true);
    expect(read(car, 1).life).toBe(1);
    expect(read(car, 1.4).life).toBeLessThan(1);
  });
});

const row = (id, progress, extra = {}) => ({ car: { id }, pose: { progress }, ...extra });
describe("tower intervals", () => {
  it("holds the same pair for 10 race seconds, then times the same point independently for the leader and the car ahead", () => {
    expect(HUD.tower.relativeRefreshSec).toBe(10);
    const timing = createTowerTiming(100);
    const values = (t) => timing([row("A", 0.98 + t / 50), row("B", 0.97 + t / 60), row("C", 0.96 + t / 60)], t);
    const first = values(0);
    for (let t = 1; t < 10; t += 1) expect(values(t)[2]).toEqual(first[2]);
    expect(values(9.99)[2]).toEqual(first[2]);
    const next = values(10);
    expect(next[2].gap).toBeCloseTo(10 - (0.96 + 10 / 60 - 0.98) * 50);
    expect(next[2].interval).toBeCloseTo(0.6);
    expect(values(10)[2]).toEqual(next[2]);
    expect(values(0)[2]).toEqual(first[2]);
  });

  it("retimes after a pass and respects pits, lapped cars, retirements and the flag", () => {
    const timing = createTowerTiming(90);
    timing([row("A", 0.2), row("B", 0.18), row("C", 0.17)], 0);
    const after = timing([row("A", 0.25), row("C", 0.24), row("B", 0.22)], 4);
    expect(after[1].interval).toBeCloseTo(0.8);
    expect(after[2].interval).toBeCloseTo(4 * 0.02 / 0.07);
    const parked = row("B", 0.25, { pose: { inPit: true, progress: 0.25 } });
    const lapped = row("C", 0.1, { lapsDown: 1 });
    const out = row("D", 0, { out: true });
    const finish = { ...row("B", 2), pose: { progress: 2, finished: true }, interval: 1.234 };
    expect(timing([row("A", 1.1), parked, lapped, out], 6).slice(1)).toEqual([parked, lapped, out]);
    expect(timing([row("A", 2.2), finish], 8)[1]).toBe(finish);
  });
});

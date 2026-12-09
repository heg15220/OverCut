/**
 * WP8 of docs/manager/SIM-FISICA.md (§3.6; RF-SIM-09): a driver's error is rolled per lap as in
 * the quick mode (race.js rollMistake, so the rate and the time lost match it - SRS 4.2) and
 * placed at a corner, where its kind decides how the time goes (race-physics.json mistake):
 * a spin stops the car (v = 0) before it gets going again, running wide takes it to the outside
 * edge, and while it pays and recovers it attacks nobody.
 */

import { runToFinish } from "../race";
import { ROLE, fromQuickRace, snapshot, stepOnce } from "./index";
import { weekend } from "./simTestKit";
import physicsData from "../../data/balance/race-physics.json";
import { roomAt } from "./lateral";
import { CAUSE } from "./crash";

// Twenty-four races: errors are rare (~4 a race), and the ratio of two Poisson counts of ~50 has a
// standard error (~20 %) close to the band (RF-SIM-11 moved the draws; 12 seeds: 76/62). With the
// driver attributes (RF-STF-02) the first twelve gave 54/39 (0.72) and seeds 13-36 91/105 (1.15):
// noise, not the model. 24 seeds: 102/84. The band is unchanged.
const SEEDS = Array.from({ length: 24 }, (_, k) => `mk${k + 1}`);

/** A step race watched step by step: what each car did while it paid an error. */
const watch = (seed) => {
  const w = weekend({ seed });
  const state = fromQuickRace(w.make(), { race: w.race });
  const seen = { spinStopped: 0, spins: new Set(), wideMax: 0, wides: new Set(), duelsWhileRecovering: 0, offOutside: 0 };
  const sim = state._sim;
  while (!state.finished) {
    const before = Array.from(sim.duelRole);
    const recovering = Array.from({ length: sim.n }, (_, i) => sim.incident[i] !== null || sim.recoverUntil[i] > sim.clock);
    stepOnce(state);
    snapshot(state).forEach((car, i) => {
      if (car.incident === "spin") {
        seen.spins.add(car.id);
        if (car.v === 0) seen.spinStopped += 1;
      }
      if (car.incident === "wide" || car.incident === "spin") {
        seen.wides.add(car.id);
        // SIM-2: the outside edge is the measured asphalt's (lateral.js roomAt), as a share of the room there.
        const room = sim.wideSign[i] ? Math.abs(roomAt(sim.side, sim.P[i], sim.wideSign[i])) : 0;
        if (room > 0.5) seen.wideMax = Math.max(seen.wideMax, Math.abs(car.lateral) / room);
        // INC-1 (INCIDENTS §4.1): with the crash physics the car leaves the asphalt on the outside of the corner
        // (crash.js `turn` is the corner's sign; the outside is the other side) by geometry.
        const C = sim.crash;
        if (C && C.off[i] && C.turn[i] !== 0) {
          const outside = -C.turn[i];
          const edge = roomAt(sim.side, sim.P[i], outside);
          if (outside * (car.lateral - edge) > 0.5) seen.offOutside += 1;
        }
      }
      // An attack opened by a car that was paying or recovering from an error.
      if (recovering[i] && before[i] === ROLE.NONE && (sim.duelRole[i] === ROLE.PASSING || sim.duelRole[i] === ROLE.LOST) && sim.duelOther[i] >= 0 && sim.duelRole[sim.duelOther[i]] !== ROLE.NONE) {
        const other = sim.duelOther[i];
        // Being passed (YIELDING/HELD) is allowed; starting the attack is not.
        if (sim.duelRole[other] === ROLE.YIELDING || sim.duelRole[other] === ROLE.HELD) seen.duelsWhileRecovering += 1;
      }
    });
  }
  return { state, seen, quick: runToFinish(w.make()) };
};

describe("WP8 · errors placed at a corner, by kind (SIM-FISICA §3.6)", () => {
  const runs = SEEDS.map(watch);
  const count = (key) => runs.reduce((sum, run) => sum + run[key].events.filter((event) => event.type === "mistake").length, 0);

  it("as many errors as the quick mode (same roll per lap)", () => {
    const step = count("state");
    const quick = count("quick");
    expect(quick).toBeGreaterThan(10);
    expect(step / quick).toBeGreaterThan(0.75);
    expect(step / quick).toBeLessThan(1.33);
  });

  it("a spin stops the car; running wide takes it to the outside edge (INC-1: beyond it, by geometry)", () => {
    const spins = runs.reduce((sum, run) => sum + run.seen.spins.size, 0);
    const stopped = runs.reduce((sum, run) => sum + run.seen.spinStopped, 0);
    expect(spins).toBeGreaterThan(0);
    expect(stopped).toBeGreaterThan(0);
    if (physicsData.crash.enabled) expect(runs.reduce((sum, run) => sum + run.seen.offOutside, 0)).toBeGreaterThan(0);
    else expect(Math.max(...runs.map((run) => run.seen.wideMax))).toBeGreaterThan(physicsData.mistake.edgeShare * 0.8);
  });

  /**
   * INC-1 (INCIDENTS §4.1, SRS 4.2): the time a spin or a wide costs in the step race against the quick mode's seconds
   * for it. The motion's own loss is measured against the car's pace on the stretch it covered (crash.js lossStep); the
   * settlement pays what it cost less (a delay) and gives back loss.giveBackShare of what it cost more (the powertrain
   * debt). Net: within ±15 % of the quick mode's mean, per kind. The motion's own mean is printed (INCIDENTS §8).
   */
  it("a spin and a wide cost, net, the quick mode's time within ±15 % (SRS 4.2)", () => {
    if (!physicsData.crash.enabled) return;
    const share = physicsData.crash.loss.giveBackShare;
    const rows = runs.flatMap((run) => run.state._sim.crash.log);
    const quickOf = (kind) => runs.flatMap((run) => run.quick.events.filter((event) => event.type === "mistake" && event.kind === kind).map((event) => event.loss));
    const mean = (values) => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
    [
      [CAUSE.SPIN, "spin"],
      [CAUSE.WIDE, "wide"],
    ].forEach(([cause, kind]) => {
      const mine = rows.filter((row) => row.cause === cause);
      const net = mine.map((row) => (row.loss < row.target ? row.target : row.loss - share * (row.loss - row.target)));
      const quick = quickOf(kind);
      // eslint-disable-next-line no-console
      console.log(`INC-1 ${kind}: ${mine.length} in step, motion ${mean(mine.map((row) => row.loss)).toFixed(2)} s, net ${mean(net).toFixed(2)} s; quick ${quick.length}, ${mean(quick).toFixed(2)} s`);
      expect(mine.length).toBeGreaterThan(3);
      expect(mean(net) / mean(quick)).toBeGreaterThan(0.85);
      expect(mean(net) / mean(quick)).toBeLessThan(1.15);
    });
  });

  it("nobody attacks while paying an error or recovering from it", () => {
    expect(runs.reduce((sum, run) => sum + run.seen.duelsWhileRecovering, 0)).toBe(0);
  });
});

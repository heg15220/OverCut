/**
 * Blue flags in the step race (RF-SIM-01, RF-SIM-10, RNF-05, RNF-07; race-sim.json blueFlags): the flag is shown to the
 * lapped car only, it gives way until the car lapping it is by, on one side of the road, and nobody goes through it.
 */

import { fromQuickRace, stepOnce } from "./index";
import { packContext, weekend } from "./simTestKit";
import raceSim from "../../data/balance/race-sim.json";

const B = raceSim.blueFlags;
const signed = (value) => value - Math.round(value);

/** Every lapping of a race, from 20 m behind to a car's length past: how long, and what the pair did. */
const lappings = (state) => {
  const sim = state._sim;
  const length = sim.tables.length;
  const open = new Map();
  const out = { done: [], shownWrong: 0, sideChanges: 0, overlaps: 0, shown: 0 };
  const busy = (i) => !sim.active[i] || sim.inPit[i] !== 0 || sim.incident[i] || sim.crash?.off[i] || sim.crash?.limp[i];
  let side0 = new Int8Array(sim.n);
  let wrong0 = new Uint8Array(sim.n);
  while (!state.finished) {
    stepOnce(state);
    const neutral = Boolean(state.safetyCar || sim.red);
    for (let a = 0; a < sim.n; a += 1) {
      if (sim.blueShown[a]) {
        out.shown += 1;
      }
      // The flag is decided before the cars move: the step a car enters the lane (or a neutralisation starts) still has it.
      const wrong = sim.blueShown[a] && (neutral || sim.inPit[a]) ? 1 : 0;
      if (wrong && wrong0[a]) out.shownWrong += 1;
      wrong0[a] = wrong;
      if (side0[a] && sim.blueSide[a] && side0[a] !== sim.blueSide[a]) out.sideChanges += 1;
      const i = sim.behind[a];
      if (i >= 0 && !neutral && !busy(i) && !busy(a) && sim.ahead[i] === a && sim.lapDiff[i] < 0 && sim.gapM[i] < 20 && !open.has(`${i}:${a}`)) open.set(`${i}:${a}`, { i, a, t: sim.clock });
    }
    side0 = sim.blueSide.slice();
    open.forEach((entry, key) => {
      const { i, a, t } = entry;
      if (neutral || busy(i) || busy(a)) {
        open.delete(key);
        return;
      }
      const along = signed(sim.P[i] - sim.P[a]) * length;
      if (Math.abs(along) < 4 && Math.abs(sim.lat[i] - sim.lat[a]) < sim.side.spec.carWidth * 0.9) out.overlaps += 1;
      if (along > sim.side.spec.carLength || along < -90) {
        if (along > 0) out.done.push(sim.clock - t);
        open.delete(key);
      }
    });
  }
  return out;
};

describe("blue flags (race-sim.json blueFlags)", () => {
  it("orders its distances: shown before giving way, withdrawn further back than shown", () => {
    expect(B.yieldSec).toBeLessThanOrEqual(B.showSec);
    expect(B.showSec).toBeLessThan(B.releaseSec);
  });

  it("the lapped car lets the leader by without a queue, a change of side or a touch (Melbourne 2005)", async () => {
    const { make } = weekend({ year: 2005, teamId: "renault", circuit: "albert_park", seed: "a", context: await packContext() });
    const seen = lappings(fromQuickRace(make()));
    expect(seen.shown).toBeGreaterThan(0);
    expect(seen.shownWrong).toBe(0);
    expect(seen.sideChanges).toBe(0);
    expect(seen.overlaps).toBe(0);
    expect(seen.done.length).toBeGreaterThan(5);
    // Before the held yield: a median of 8 s and up to 27 s from 20 m behind.
    const sorted = [...seen.done].sort((x, y) => x - y);
    expect(sorted[Math.floor(sorted.length / 2)]).toBeLessThan(5);
    expect(sorted[sorted.length - 1]).toBeLessThan(20);
  });
});

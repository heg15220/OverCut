/**
 * The moving wings as drag (engine/sim/aero.js; RF-SIM-08 DRS 2011-2025, RF-SIM-05 / SRS §6.2 2026 active aero,
 * SRS 4.2 budget, RNF-05 determinism, RNF-07 data in race-sim.json drs / activeAero).
 */

import simBalance from "../../data/balance/race-sim.json";
import { fromQuickRace, snapshot, stepOnce } from "./index";
import { packContext, weekend } from "./simTestKit";

let context = null;
beforeAll(async () => {
  context = await packContext();
});

const raceOf = (year, circuit = null, seed = "aero") => {
  const w = weekend({ year, circuit, seed, context });
  return fromQuickRace(w.make(), { race: w.race });
};

describe("aero.js: DRS and active aero as drag", () => {
  it("SRS §6.2: no flap before 2011 and no DRS table in 2026 (active aero instead)", () => {
    const s2010 = raceOf(2010);
    expect(s2010._sim.aero.drs).toBeNull();
    expect(s2010._sim.aero.active).toBeNull();
    for (let k = 0; k < 400; k += 1) stepOnce(s2010);
    snapshot(s2010).forEach((car) => {
      expect(car.wingOpen).toBe(0);
      expect(car.frontWingOpen).toBe(0);
    });
    const s2026 = raceOf(2026);
    expect(s2026._sim.aero.drs).toBeNull();
    expect(s2026._sim.aero.active).not.toBeNull();
  });

  it("RF-SIM-08: the DRS gain grows down the straight and is zero where the flap is shut", () => {
    const state = raceOf(2024, "bahrain");
    const { tables, aero } = state._sim;
    const { gain, flap } = aero.drs;
    const shut = Array.from(gain).filter((g, j) => !flap[j] && g !== 0);
    expect(shut).toEqual([]);
    expect(Array.from(flap).filter(Boolean).length).toBeGreaterThan(0);
    // Each zone: the gain at its last open bin beats the one at its first (the car keeps pulling to a higher top).
    tables.drsZones.forEach((zone, z) => {
      const first = Math.min(tables.M - 1, (zone.tauFrom * tables.M) | 0);
      let last = first;
      for (let k = 0, j = first; k < tables.M && flap[j]; k += 1, j = (j + 1) % tables.M) last = j;
      expect(gain[last]).toBeGreaterThan(gain[first]);
      expect(aero.drs.zoneGain[z]).toBeGreaterThan(0);
    });
    expect(simBalance.drs.dragCut).toBeGreaterThan(0);
  });

  it("SRS 4.2: 2026 straight mode is budget-neutral and opens both flaps for every car on the straights", () => {
    const state = raceOf(2026);
    const { tables, aero } = state._sim;
    let time = 0;
    for (let j = 0; j < tables.M; j += 1) time += 1 / aero.active.factor[j];
    expect(time / tables.M).toBeCloseTo(1, 9);
    expect(Math.max(...aero.active.gain)).toBeGreaterThan(0);
    const rows = [];
    for (let k = 0; k < 2400 && !state.finished; k += 1) {
      stepOnce(state);
      if (!state.safetyCar) rows.push(...snapshot(state).map((car) => [car.wingOpen, car.frontWingOpen]));
    }
    expect(rows.filter(([rear, front]) => rear !== front)).toEqual([]);
    expect(rows.filter(([rear]) => rear === 1).length).toBeGreaterThan(0);
  });

  it("RNF-05: the same race gives the same flaps", () => {
    const a = raceOf(2024, "bahrain", "aero-det");
    const b = raceOf(2024, "bahrain", "aero-det");
    for (let k = 0; k < 1600; k += 1) {
      stepOnce(a);
      stepOnce(b);
    }
    expect(JSON.stringify(snapshot(a).map((car) => [car.wingOpen, car.frontWingOpen]))).toBe(JSON.stringify(snapshot(b).map((car) => [car.wingOpen, car.frontWingOpen])));
  });
});

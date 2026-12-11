/**
 * PISTA-FLUIDA PF-4 (b) (petición del usuario del 11/12/2026: minifrenadas al final de las rectas yendo a fondo antes del
 * punto de frenada; RF-SIM-01, RF-SIM-06, RF-SIM-07, RNF-05, RNF-07): nobody lifts at full throttle unless it is the
 * braking point or a car is truly in the way. Bahrain 2024, 2 races × 8 laps (engine/sim/liftWatch.js): before PF-4
 * (fc02eaab) 29,7 % of the straights had a lift and 7,7 % a brake, most of them for nothing in the way (a manoeuvre's
 * cost paid as a 0,8 lift, the dirty air of a flat-out bend, the budget's bands, the tow ending); now only the traffic's
 * caps, the dirty air of the car ahead (smoothed by the pace filter) and the yellow flags make a car lift there (docs/manager/validation/pista-fluida/pf4-carrera.md).
 */

import { emptyLifts, trafficCause, watchLifts } from "./liftWatch";
import physicsData from "../../data/balance/race-physics.json";

jest.setTimeout(300000);

describe("PF-4 (b): no lift on a straight without a car in the way (Bahrain 2024)", () => {
  const tally = emptyLifts();
  beforeAll(() => {
    ["lifts-1", "lifts-2"].forEach((seed) => watchLifts({ year: 2024, seed, laps: 8, tally }));
  });

  it("brakes on at most 3 % of the straights and lifts on at most 15 % (before: 7,7 % and 29,7 %)", () => {
    expect(tally.straights).toBeGreaterThan(2000);
    expect(tally.brakedStraights / tally.straights).toBeLessThan(0.03);
    expect(tally.liftedStraights / tally.straights).toBeLessThan(0.15);
  });

  it("brakes there only for a car truly there (its caps, its dirty air) or a yellow flag, never for a manoeuvre's cost", () => {
    const own = Object.entries(tally.whyBrake).filter(([key]) => !trafficCause(key));
    expect(own.reduce((sum, [, count]) => sum + count, 0)).toBeLessThanOrEqual(2);
    // A manoeuvre's cost is paid out of the corner as a softer throttle (trace.pace.costExitFactor): never a brake.
    expect(tally.whyBrake.COST || 0).toBe(0);
  });

  it("keeps its settings in race-physics.json trace.pace (RNF-07)", () => {
    expect(physicsData.trace.pace.filterSec).toBeGreaterThan(0);
    expect(physicsData.trace.pace.costOffThrottle).toBe(true);
  });
});

/** RF-SIM-10/12/15, RF-WKD-02, RF-3D-03, RNF-05/06/07, SRS §7.2. */
import { loadSite } from "../../components/atlas/atlasData";
import { atlasRace } from "../customSeason";
import { circuitFor } from "../venue";
import { PIT_LANE_BALANCE, buildProfile, garageExitAt, garageExitProfile, laneGeometry, sampleProfile, timeAtS } from "./pitLane";

// Force India in the custom 2014 field used the sixth of ten garages.
// Road America reached the queue behind it, Myrtle Beach reached the
// garage itself. Each stop shared its one-metre cell with the line.
// A rounded station used to cross the line on the wrong side of the stop.
test.each([[14, 1, true], [84, -1, false]])(
  "Atlas %i reaches the real box without moving backwards or crossing the line too soon",
  async (id, side, queued) => {
    const site = await loadSite(id);
    const race = atlasRace(site);
    const circuit = circuitFor(race, 2014);
    expect(circuit.pit.atlas).toBe(true);
    const lane = laneGeometry(circuit);
    const boxSlot = 5 / 9;
    const garage = lane.slotFrom + boxSlot * (lane.slotTo - lane.slotFrom);
    const stopAt = garage - (queued ? PIT_LANE_BALANCE.queueOffsetMetres : 0);
    const { lineS, step } = lane;
    const opts = { vLimit: 80 / 3.6, baseLap: race.baseLap, stopAt };
    const profile = buildProfile(circuit, opts);
    expect((stopAt - lineS) * side).toBeGreaterThan(0);
    expect((profile.stopIndex * step - lineS) * side).toBeLessThan(0);
    expect(timeAtS(profile, stopAt)).toBe(profile.tStop);
    expect(sampleProfile(profile, profile.tStop)).toEqual({ s: stopAt, v: 0 });
    const lineTime = timeAtS(profile, lineS);
    expect((profile.tStop - lineTime) * side).toBeGreaterThan(0);
    expect(sampleProfile(profile, lineTime).s).toBeCloseTo(lineS, 9);
    const dwell = 3.2;
    const at = (t) => {
      if (t <= profile.tStop) return sampleProfile(profile, t).s;
      if (t <= profile.tStop + dwell) return stopAt;
      return sampleProfile(profile, t - dwell).s;
    };
    const crossing = lineTime + (side < 0 ? dwell : 0);
    expect(at(crossing - 0.001)).toBeLessThan(lineS);
    expect(at(crossing + 0.001)).toBeGreaterThan(lineS);
    let backwards = 0;
    for (let t = 0; t <= profile.T + dwell; t += 1 / 60) {
      backwards = Math.max(backwards, at(t) - at(t + 1 / 60));
    }
    expect(backwards).toBeLessThan(1e-8);
    // Session release uses local distances measured from the garage.
    const exit = garageExitProfile(circuit, 2014, { metres: stopAt }, { kmh: 80, baseLap: race.baseLap });
    expect(garageExitAt(exit, 0).s).toBe(stopAt);
    expect(garageExitAt(exit, exit.toLimitEnd).s).toBeCloseTo(lane.limitToS, 8);
    expect(garageExitAt(exit, exit.toLaneEnd).s).toBeCloseTo(lane.total, 8);
    expect(garageExitAt(exit, exit.T).s).toBeCloseTo(exit.toS, 8);
    for (const delta of [0.02, 0.2, 0.5, 1, 2, 3]) {
      const session = garageExitAt(exit, delta);
      const car = sampleProfile(profile, profile.tStop + delta);
      expect(session.s).toBeCloseTo(car.s, 8);
      expect(session.v).toBeCloseTo(car.v, 8);
      expect(timeAtS(exit, session.s - stopAt)).toBeCloseTo(delta, 8);
    }
    const through = buildProfile(circuit, { ...opts, stopAt: null });
    expect(through.stations).toBeUndefined();
    const legacy = { ...circuit, pit: { ...circuit.pit, atlas: false } };
    const old = buildProfile(legacy, opts);
    expect(old.stations).toBeUndefined();
    expect(sampleProfile(old, old.tStop).s).toBe(old.stopIndex * step);
    expect(through.tStop).toBe(-1);
    expect(sampleProfile(through, through.T).s).toBeCloseTo(lane.total, 9);
  }
);

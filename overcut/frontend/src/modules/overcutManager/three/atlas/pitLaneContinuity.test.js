/** RF-SIM-12, RF-3D-03/05, RNF-05/06/07, SRS §7.2. */
import { loadSite } from "../../components/atlas/atlasData";
import { atlasRace } from "../../engine/customSeason";
import { circuitFor } from "../../engine/venue";
import { laneAt } from "../../components/raceClock";
import { pitViewLaneOf, pitViewPoseAt } from "../pitLanePose";

test.each([[22, 33], [130, 109]])(
  "Atlas %i keeps the offset car moving forwards across a curved first stall",
  async (id, station) => {
    const site = await loadSite(id);
    const circuit = circuitFor(atlasRace(site), 2014);
    expect(circuit.pit.atlas).toBe(true);
    const lane = pitViewLaneOf(circuit);
    const point = m => laneAt(circuit, 0, m, { stopping: true, car: { boxSlot: 0 } });
    // These are the whole-metre boundaries that reversed the position
    // for a single frame when the cars accelerated from the first stall.
    const before = point(station - .001), after = point(station + .001);
    const dx = after.x - before.x, dy = after.y - before.y;
    expect(dx * Math.cos(before.heading) + dy * Math.sin(before.heading)).toBeGreaterThan(0);
    expect(Math.hypot(dx, dy)).toBeLessThan(.004);
    for (let i = 1; i < lane.N && i + .00001 < lane.total; i++) {
      const a = pitViewPoseAt(circuit, i - .00001);
      const b = pitViewPoseAt(circuit, i + .00001);
      expect(Math.cos(b.heading - a.heading)).toBeGreaterThan(.999999);
    }
    const last = pitViewPoseAt(circuit, lane.total);
    expect(last.x).toBeCloseTo(lane.X[lane.N], 8);
    expect(last.y).toBeCloseTo(lane.Y[lane.N], 8);
  });

test("RF-3D-03 keeps the original lane sampling rule for pre-Atlas race saves", () => {
  const lane = { N: 5, total: 4.5, X: [0, 1, 2, 3, 4, 4.5], Y: [0, 0, 0, 1, 2, 2.5] };
  const old = pitViewPoseAt({ pit: {} }, 4.5, lane);
  expect(old.x).toBe(4.25);
  expect(old.y).toBe(2.25);
  expect(old.heading).toBe(Math.atan2(2.5, 2.5));
  const updated = pitViewPoseAt({ pit: { atlas: true } }, 4.5, lane);
  expect(updated.x).toBe(4.5);
  expect(updated.y).toBe(2.5);
});

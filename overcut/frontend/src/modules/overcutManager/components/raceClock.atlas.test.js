/** RF-SIM-12/15, RF-3D-03/05, RNF-05/06/07, SRS §7.2. */
import { loadSite } from "./atlas/atlasData";
import { atlasRace } from "../engine/customSeason";
import { circuitFor } from "../engine/venue";
import { laneGeometry } from "../engine/sim/pitLane";
import { liveCarAt } from "./raceClock";

let circuit;
beforeAll(async () => {
  circuit = circuitFor(atlasRace(await loadSite(74)), 2014);
  expect(circuit.pit.atlas).toBe(true);
});

const shot = (clock, p, laneS, phase = "BOX_APPROACH") => ({
  clock, p: [p], l: [0], pit: [laneS === null ? 0 : 1], v: [10], duel: [null],
  laneS: [laneS === null ? null : Math.round(10 * laneS)], ph: [phase],
});
const pose = (snapshots, car, t) => liveCarAt({ snapshots, indexOf: { kimi: 0 } }, car, t, circuit);
const base = { id: "kimi", grid: 3, boxSlot: 2 / 3 };

test("an Atlas retirement in pit lane does not traverse the remaining garages in one tick", () => {
  // 4-lap custom race, #74, second visit. At the final engine snapshot
  // the car was still approaching its garage 99 m from the lane end.
  const car = { ...base, status: "retired", history: [{ lap: 2, end: 60.25, retired: true }] };
  const snapshots = [
    shot(59.75, 0.94, 55), shot(60, 0.95, 57.36),
    shot(60.25, 0.95, null, null), shot(60.5, 0.95, null, null),
  ];
  // Retirements in a yellow sector also carry the incident fields.
  snapshots[2].mo = [0];
  for (const t of [60, 60.08, 60.22, 60.249]) {
    expect(pose(snapshots, car, t)).toMatchObject({ inPit: true, laneS: 57.4, gone: false });
  }
  for (const t of [60.25, 60.4, 60.5]) {
    expect(pose(snapshots, car, t)).toMatchObject({ parked: true, gone: true, inPit: false });
  }
});

test("a real exit still interpolates at the lane end and a later DNF on track does not hide it", () => {
  const end = laneGeometry(circuit).total;
  const exit = circuit.pit.exit;
  const car = { ...base, status: "retired", history: [{ lap: 2, end: 61, retired: true }] };
  const snapshots = [
    shot(59.75, exit - 0.03, end - 6, "EXIT_ROAD"), shot(60, exit - 0.01, end - 2, "EXIT_ROAD"),
    shot(60.25, exit + 2 / circuit.length, null, null), shot(60.5, exit + 5 / circuit.length, null, null),
    shot(61, exit + 10 / circuit.length, null, null),
  ];
  const approaching = pose(snapshots, car, 60.08);
  expect(approaching.inPit).toBe(true);
  expect(approaching.laneS).toBeGreaterThan(end - 2);
  expect(approaching.laneS).toBeLessThan(end);
  expect(pose(snapshots, car, 60.22).inPit).toBeFalsy();
  expect(pose(snapshots, car, 61).gone).toBe(false);
});

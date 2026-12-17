// RF-3D-04. Replays must use the picture clock, even if the worker has finished already.
import { weekend } from "../engine/sim/simTestKit";
import { circuitFor } from "../engine/venue";
import { SURFACE } from "../engine/sim/crash";
import { liveCarAt, carAt, MOTION } from "./raceClock";
import LOOK from "../data/balance/view-look.json";

const { blockedSec, hideAfterSec } = LOOK.fx.retired;
const { race } = weekend({ seed: "clear-stranded" });
const circuit = circuitFor(race, 2024);
const car = { id: "dnf", status: "retired", grid: 3, history: [{ lap: 1, start: 0, end: 30, retired: true, share: 0.3 }] };

test.each([
  [MOTION.CRASHED, SURFACE.TRACK, blockedSec],
  [MOTION.STOPPED, SURFACE.KERB, blockedSec],
  [MOTION.PARKED, SURFACE.RUNOFF, hideAfterSec],
  [MOTION.CRASHED, SURFACE.GRAVEL, hideAfterSec],
])("clear a retirement in motion %i on surface %i after %i s", (motion, surface, limit) => {
  const shot = { p: [0.3], v: [0], l: [0], pit: [0], duel: [0], mo: [motion], sf: [surface] };
  const snapshots = [30, 50].map((clock) => ({ ...shot, clock }));
  const mirror = { indexOf: { dnf: 0 }, snapshots };
  const at = (since) => liveCarAt(mirror, car, 30 + since, circuit);
  expect(at(limit - 0.1).gone).toBeFalsy();
  expect(at(limit + 0.1).gone).toBe(true);
  expect(at(1).gone).toBeFalsy();
});

test("in quick mode the car rolls aside, then leaves the scene", () => {
  expect(carAt(car, 31, circuit, 90).gone).toBeFalsy();
  expect(carAt(car, 31 + hideAfterSec, circuit, 90).gone).toBe(true);
});

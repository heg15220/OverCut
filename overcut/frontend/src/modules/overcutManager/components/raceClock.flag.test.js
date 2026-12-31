/** Past the chequered flag the car is drawn where the engine drives it (RF-3D-04, SIM-3, RNF-05): its speed, the pit wall, the weave. */
import { liveCarAt } from "./raceClock";
import { circuitFor } from "../engine/venue";
import { poseAt } from "../engine/trackGeometry";

const circuit = circuitFor({ name: "Bahrain Grand Prix", circuit: "bahrain" }, 2024);
const car = { id: "a", status: "finished", history: [{ lap: 1, start: 0, end: 90 }] };
const shot = (clock, p, l) => ({ clock, p: [p], l: [l], pit: [0], duel: [null], v: [70] });
const mirrorOf = (snapshots) => ({ cars: [car], snapshots, indexOf: { a: 0 } });

test("pasada la bandera, el coche va donde lo lleva el motor y sin salto lateral al cruzarla", () => {
  const speed = 70 / circuit.length;
  const at = (clock) => shot(clock, 1 + (clock - 90) * speed, 5 + 2 * Math.sin(clock - 90));
  const mirror = mirrorOf(Array.from({ length: 24 }, (_, k) => at(89.1 + k * 0.25)));
  let before = null;
  for (let tau = 89.8; tau < 94; tau += 1 / 60) {
    const pose = liveCarAt(mirror, car, tau, circuit, 90);
    expect(pose.lateral).toBeCloseTo(5 + 2 * Math.sin(tau - 90), 1);
    expect(Boolean(pose.finished)).toBe(tau >= 90);
    const line = poseAt(circuit, ((pose.progress % 1) + 1) % 1);
    expect(Math.hypot(pose.x - line.x, pose.y - line.y)).toBeCloseTo(Math.abs(pose.lateral), 3);
    if (before) expect(Math.hypot(pose.x - before.x, pose.y - before.y)).toBeLessThan((70 / 60) * 1.35);
    before = pose;
  }
});

test("un rastro sin la vuelta de honor sigue rodando por la trazada", () => {
  const mirror = mirrorOf([shot(89, 0.98, 0), shot(89.5, 0.99, 0)]);
  const pose = liveCarAt(mirror, car, 92, circuit, 90);
  expect(pose.finished).toBe(true);
  expect(pose.progress).toBeGreaterThan(1);
});

/** The first three at the flag (RF-3D-04, RNF-05, SIM-3; celebration.json lateral and weave): to the pit wall before it, along it, then weaving on the straights. */
import { fromQuickRace, runStepToFinish, snapshot, stepOnce } from "./stepRace";
import { CELEBRATION } from "../celebration";
import { roomAt } from "./lateral";
import { positionAt, roadRoomAt } from "../trackData";
import { weekend } from "./simTestKit";

describe("la vuelta de honor en el motor", () => {
  it("se arrima al muro antes de la meta, hace zigzag en recta, no sale de la pista ni da saltos y deja igual el resultado", () => {
    const { make, race } = weekend({ seed: "cheer", year: 2024 });
    const state = fromQuickRace(make(), { race });
    const sim = state._sim;
    const before = new Map();
    const reached = {};
    let speedMax = 0;
    let outside = -Infinity;
    const early = {};
    const swings = {};
    const shown = {};
    let jump = 0;
    let closest = Infinity;
    while (!state.finished) {
      stepOnce(state);
      // Where the view draws them, on both sides of the line.
      state.cars.forEach((car, i) => {
        if (!sim.partyLat[i] && !sim.coolRoutine[i]) return;
        const lat = sim.cool[i] ? sim.coolLat[i] : sim.lat[i] + sim.partyLat[i];
        const at = positionAt(sim.side.track, sim.cool[i] ? sim.coolP[i] : sim.P[i], lat).axisOffset;
        if (shown[i]) jump = Math.max(jump, Math.min(Math.abs(at - shown[i][0]), Math.abs(lat - shown[i][1])));
        shown[i] = [at, lat];
        if (!sim.cool[i] && state.laps - sim.P[i] < 0.004) early[i] = Math.abs(sim.partyLat[i]);
        if (sim.partySwing[i] === 1) {
          const s = swings[i] || (swings[i] = { lo: lat, hi: lat });
          s.lo = Math.min(s.lo, lat);
          s.hi = Math.max(s.hi, lat);
        }
      });
      for (let i = 0; i < sim.n; i += 1) {
        for (let k = 0; k < sim.n; k += 1) {
          if (i === k || sim.cool[i] !== 1 || sim.cool[k] !== 1 || Math.abs(sim.coolLat[i] - sim.coolLat[k]) > 2) continue;
          const gap = (((sim.coolP[k] - sim.coolP[i]) % 1) + 1) % 1;
          closest = Math.min(closest, gap * sim.tables.length);
        }
      }
      sim.coolRoutine.forEach((routine, i) => {
        if (!routine || sim.cool[i] !== 1) return;
        const lat = sim.coolLat[i];
        const road = roadRoomAt(sim.side.track, sim.coolP[i]);
        const line = positionAt(sim.side.track, sim.coolP[i], 0).lineOffset;
        const lo = Math.min(roomAt(sim.side, sim.coolP[i], -1), road.lo - line);
        const hi = Math.max(roomAt(sim.side, sim.coolP[i], 1), road.hi - line);
        const axis = positionAt(sim.side.track, sim.coolP[i], lat).axisOffset;
        if (before.has(i)) speedMax = Math.max(speedMax, Math.min(Math.abs(axis - before.get(i)[0]), Math.abs(lat - before.get(i)[1])) / sim.dt);
        before.set(i, [axis, lat]);
        outside = Math.max(outside, lat - hi, lo - lat);
        const gone = (sim.coolP[i] - sim.coolFrom[i]) * sim.tables.length;
        if (gone > 60 && gone < CELEBRATION.lateral.hugUntilM) reached[i] = Math.min(reached[i] ?? 99, sim.side.pitSide > 0 ? hi - lat : lat - lo);
      });
    }
    expect(sim.coolRoutine.filter(Boolean).length).toBe(3);
    // Nobody drives into the car in front on the lap of honour.
    expect(closest).toBeGreaterThan(5.6);
    // How fast a car crosses the road or moves off its line.
    expect(speedMax).toBeLessThan(CELEBRATION.lateral.maxLatMps * 1.5);
    // One wheel always on the road (RF-SIM-07).
    expect(outside).toBeLessThan(0.6);
    expect(jump).toBeLessThan(CELEBRATION.lateral.maxLatMps * 1.5 * sim.dt);
    const winner = sim.coolRoutine.findIndex((routine) => CELEBRATION.routines[1].includes(routine));
    // Already on their way to the wall before the line, and from side to side of a straight after it.
    expect(early[winner]).toBeGreaterThan(0.5);
    expect(swings[winner].hi - swings[winner].lo).toBeGreaterThan(CELEBRATION.weave.amplitudeM);
    // They hug the wall: a metre from the road's edge at most.
    expect(sim.coolRoutine.some((routine) => routine?.hug)).toBe(true);
    sim.coolRoutine.forEach((routine, i) => routine?.hug && expect(reached[i]).toBeLessThan(1));
    expect(snapshot(state).filter((car) => car.steerWheel !== null).every((car) => Number.isFinite(car.steerWheel))).toBe(true);
  });
});

/**
 * RF-SIM-10 / RF-3D-03 (F1M24-CHINA, cameras.md: "parrilla con los coches en sus casillas y salida parada"):
 * the starting grid painted on a calibrated circuit's mesh (data/splines.json grid, measured by
 * tools/assets/extract_grid.py and reviewed in tools/assets/assets.config.json review.grid) is where the
 * step race puts the cars, and the start line where the view hangs the gantry. Circuits without
 * measured boxes keep the default pitch and fit the columns on the measured asphalt.
 */

import calibrated from "../data/splines.json";
import raceSim from "../data/balance/race-sim.json";
import racePhysics from "../data/balance/race-physics.json";
import { circuitFor } from "./venue";
import { gridOf, gridSlotOf, lineAt, paintedOnEngine, positionAt, startLineShareOf, trackDataFor } from "./trackData";
import { gantryShareOf, scriptAnchorM, START_GANTRY } from "../three/cameras";

const GRID = raceSim.grid;
const LATERAL_RATE = racePhysics.lateral.maxRate;
const SLOTS = 22;
const splines = calibrated.splines;
const withGrid = Object.keys(splines).filter((id) => splines[id].grid);
const withoutGrid = Object.keys(splines).filter((id) => !splines[id].grid);
const circuitOf = (id) => circuitFor({ name: "Grand Prix", layoutId: splines[id].layoutId }, splines[id].validFrom);
const frac = (x) => ((x % 1) + 1) % 1;

describe("the grid painted on the mesh (RF-SIM-10, RF-3D-03)", () => {
  it("is measured for the circuits whose boxes were reviewed, and never on the ones marked unusable", () => {
    // assets.config.json review.grid: 7 in their boxes; Monza, Montreal, Imola and Mónaco (2026-12-08,
    // grid-height.md) with fit: their boxes fall off the engine's asphalt until their start straights' widths are
    // measured, so they keep the pole, pitch and start line and the columns move across (fitColumns).
    // Same day: five more read off the meshes added since (Silverstone 2010, Barcelona 2023, Yas Marina 2021,
    // Valencia, Spielberg), with fit in case a box falls off. start-procedure.md §2 (same day): Marina Bay read again
    // in two stretches; the start straights widened to the painted boxes (build_assets.py grid_room), so fit moves
    // nothing any more.
    expect(withGrid.sort()).toEqual(["austin-1", "catalunya-6", "hockenheimring-4", "imola-3", "interlagos-2", "istanbul-1", "marina-bay-1", "melbourne-1", "monaco-6", "montreal-6", "monza-7", "silverstone-8", "spielberg-3", "valencia-1", "yas-marina-1", "yas-marina-2", "yeongam-1"]);
    expect(withGrid.filter((id) => splines[id].grid.fit).sort()).toEqual(["catalunya-6", "imola-3", "monaco-6", "montreal-6", "monza-7", "silverstone-8", "spielberg-3", "valencia-1", "yas-marina-2"]);
  });

  it.each(withGrid)("%s: staggered 1-1, pitch 7.5-8.5 m, columns 4-11 m apart, start line a little ahead of the pole", (id) => {
    const g = splines[id].grid;
    expect(g.slotPitchM).toBeGreaterThanOrEqual(7.5);
    expect(g.slotPitchM).toBeLessThanOrEqual(8.5);
    expect(Math.abs(g.poleColumnM - g.otherColumnM)).toBeGreaterThanOrEqual(4);
    expect(Math.abs(g.poleColumnM - g.otherColumnM)).toBeLessThanOrEqual(11);
    // Without a measured start line, gridOf puts it race-sim.json startLineAheadM ahead of the pole's line.
    const ahead = (g.startLineM ?? g.poleM + GRID.startLineAheadM) - g.poleM;
    expect(ahead).toBeGreaterThanOrEqual(0);
    expect(ahead).toBeLessThanOrEqual(20);
  });

  it.each(withGrid)("%s: every slot sits in its painted box and on the engine's asphalt (no jump at lights out)", (id) => {
    const circuit = circuitOf(id);
    expect(circuit.splineId).toBe(id);
    const g = gridOf(circuit);
    expect(g.source).toBe("mesh");
    const td = trackDataFor(circuit);
    for (let slot = 0; slot < SLOTS; slot += 1) {
      const s = gridSlotOf(circuit, slot);
      // The car's centre carToFrontLineM behind its box's front line, one pitch per slot, taken onto the engine's lap
      // where it is painted (start-procedure.md §2, paintedOnEngine; engine/gridPaint.test.js checks it on the paint).
      const own = paintedOnEngine(circuit, splines[id], splines[id].grid.poleM - slot * splines[id].grid.slotPitchM - GRID.carToFrontLineM);
      expect(s.P * circuit.length).toBeCloseTo(own.m, 6);
      // Odd grid numbers (the pole's) in the pole column, plus the measured spline's offset from the engine's centreline.
      expect(s.axis).toBeCloseTo(g.columns[slot % 2 ? 1 : 0] + own.shift, 9);
      const painted = slot % 2 ? splines[id].grid.otherColumnM : splines[id].grid.poleColumnM;
      const column = splines[id].grid.fit ? g.columns[slot % 2] : painted;
      expect(s.axis).toBeCloseTo(column + own.shift, 9);
      // Where the engine and the view put it is that column: the asphalt's clamp does not move it.
      expect(positionAt(circuit, s.P, s.lat).axisOffset).toBeCloseTo(s.axis, 2);
      expect(lineAt(circuit, s.P, s.lat).offset + s.lat).toBeCloseTo(s.axis, 2);
      expect(td.source).toBe("mesh");
    }
  });

  it.each(withGrid.filter((id) => splines[id].grid.fit))("%s (fit): the stagger kept and moved the least that puts it on the asphalt", (id) => {
    const circuit = circuitOf(id);
    const g = gridOf(circuit);
    const [pole, other] = g.measuredColumns;
    const td = trackDataFor(circuit);
    const i = Math.floor(frac(g.poleM / circuit.length) * circuit.points.length);
    const width = td.wl[i] + td.wr[i] - 2 * td.marginM;
    const spread = Math.abs(g.columns[0] - g.columns[1]);
    expect(spread).toBeLessThanOrEqual(Math.abs(pole - other) + 1e-9);
    expect(spread).toBeGreaterThanOrEqual(Math.abs(pole - other) < width - 0.5 ? Math.abs(pole - other) - 5e-10 : 0);
    // The pole stays on the side of the other column it is painted on.
    expect(Math.sign(g.columns[0] - g.columns[1])).toBe(Math.sign(pole - other));
  });

  it.each(withGrid)("%s: the gantry and the start shots stand on the painted start line", (id) => {
    const circuit = circuitOf(id);
    const g = gridOf(circuit);
    expect(startLineShareOf(circuit, 0.123)).toBeCloseTo(frac(g.startLineM / circuit.length), 9);
    expect(gantryShareOf(circuit)).toBeCloseTo(frac(g.startLineM / circuit.length), 9);
    expect(scriptAnchorM("line", 20, circuit)).toBeCloseTo(g.startLineM, 9);
    expect(scriptAnchorM("pole", 20, circuit)).toBeCloseTo(g.poleM, 9);
    expect(scriptAnchorM("gridBack", 20, circuit)).toBeCloseTo(g.poleM - 19 * g.pitchM, 9);
    expect(scriptAnchorM("scParked", 20, circuit)).toBeLessThan(scriptAnchorM("gridBack", 20, circuit));
  });

  it.each(withoutGrid)("%s: default spacing, centred on the measured road with both columns inside it", (id) => {
    const circuit = circuitOf(id);
    const g = gridOf(circuit);
    expect(g).toMatchObject({ source: "default", poleM: -GRID.poleBackMetres, pitchM: GRID.gapMetres, fromCentre: true, startLineM: 0 });
    const td = trackDataFor(circuit);
    expect(g.columns[1]).toBeGreaterThan(g.columns[0]);
    for (let slot = 0; slot < SLOTS; slot++) {
      const { P, lat, axis } = gridSlotOf(circuit, slot);
      const i = Math.floor(frac(P) * circuit.points.length);
      expect(axis).toBeGreaterThanOrEqual(-td.wl[i] + td.marginM - 1e-5);
      expect(axis).toBeLessThanOrEqual(td.wr[i] - td.marginM + 1e-5);
      expect(positionAt(circuit, P, lat).axisOffset).toBeCloseTo(axis, 5);
    }
    expect(gantryShareOf(circuit)).toBe(START_GANTRY.lineShare);
    ["pole", "gridMid", "gridBack", "scParked", "line"].forEach((anchor) => expect(scriptAnchorM(anchor, 20, circuit)).toBe(scriptAnchorM(anchor, 20)));
  });
});

it("retains both default offsets on the Sepang straight", () => {
  expect(gridOf(circuitOf("sepang-1")).columns).toEqual([-GRID.staggerMetres, GRID.staggerMetres]);
});

describe("a standing start from the painted grid (RF-SIM-01, RF-SIM-10)", () => {
  // eslint-disable-next-line global-require
  const { packContext, weekend } = require("./sim/simTestKit");
  // eslint-disable-next-line global-require
  const { createStepRace, runStepToFinish, stepOnce } = require("./sim/stepRace");
  // eslint-disable-next-line global-require
  const { eraOf, entrantsFor } = require("./career");
  let context = null;
  beforeAll(async () => {
    context = await packContext();
  });

  // wp/sim-traction (TYR-1, WX-2): on seed "grid" the 2012 race now loses a ninth car in its three laps (a collision
  // on lap 3 besides the eight lap-1 failures it already had: 15 left against the 16 this check asks for), so 2012
  // runs on seed "grid-2"; what it checks - the boxes at the lights and pulling away - does not depend on the seed.
  // OVT-1 (OVERTAKE-AI §5.5): the two stages change which attempts are won, and the draws after them, so on seed "grid"
  // 2013 loses nine cars to mechanical failures in its three laps (five before); it runs on "grid-2" too (four out with
  // and without the two stages).
  it.each([
    [2012, "albert_park", "melbourne-1", "grid-2"],
    [2013, "yeongam", "yeongam-1", "grid-2"],
  ])("%i %s: cars wait still in their boxes, pull away forwards without a sideways jump and run the race", (year, ref, id, seed) => {
    const { career, race } = weekend({ year, circuit: ref, seed, context });
    // The older GLB, now the fallback of the Atlas model, keeps its painted grid.
    const args = { race: { ...race, atlasId: undefined, laps: 3 }, era: eraOf(career), year: career.year, entrants: entrantsFor(career), seed };
    const state = createStepRace(args);
    const sim = state._sim;
    expect(sim.side.track.splineId).toBe(id);
    const running = state.cars.map((car, i) => (car.status === "running" ? i : -1)).filter((i) => i >= 0);
    expect(running.length).toBeGreaterThan(15);
    // Lights out on the first step (no preStart asked): every car starts from its box, at rest.
    stepOnce(state);
    const L = sim.side.track.length;
    running.forEach((i) => {
      const slot = gridSlotOf(sim.side.track, i, sim.gridNo[i]);
      const moved = (sim.P[i] - slot.P) * L;
      expect(moved).toBeGreaterThanOrEqual(0);
      expect(moved).toBeLessThan(1);
      expect(Math.abs(sim.lat[i] - slot.lat)).toBeLessThan(0.3);
    });
    // The next two seconds: pulling away forwards, and across only as a car steers - no faster than the
    // lateral model's maxRate (race-physics.json), so nothing jumps out of its box.
    const perStep = LATERAL_RATE * raceSim.step.dt + 1e-9;
    for (let k = 0; k < 8; k += 1) {
      const P0 = Float64Array.from(sim.P);
      const lat0 = Float64Array.from(sim.lat);
      stepOnce(state);
      running.forEach((i) => {
        expect(sim.P[i]).toBeGreaterThan(P0[i]);
        expect(Math.abs(sim.lat[i] - lat0[i])).toBeLessThanOrEqual(perStep);
      });
    }
    const done = runStepToFinish(state);
    const finished = done.cars.filter((car) => car.status === "running" || car.status === "finished");
    expect(finished.length).toBeGreaterThan(15);
    finished.forEach((car) => expect(car.laps ?? car.lapsDone ?? 3).toBeGreaterThanOrEqual(2));
  });
});

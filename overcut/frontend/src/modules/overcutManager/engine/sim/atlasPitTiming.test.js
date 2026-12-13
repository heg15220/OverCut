/** RF-SIM-10/12/15, RF-WKD-02, RF-CAR-03, RNF-05/06/07, SRS §7.2. */
import { createCareer, seasonWorld, weekendRaceArgs } from "../career";
import { baseGrid, basePoints, prepareCustomSeason } from "../customSeason";
import { packContext } from "./simTestKit";
import { PHASE, timeAtS } from "./pitLane";
import { createStepRace, requestPit, stepOnce } from "./stepRace";

let context;
beforeAll(async () => { context = await packContext(); });

// 9 teams put one garage exactly on the timing line on these short
// ovals. 2 teams exercise the first and last stalls with no middle box.
test.each([[42, 9], [43, 9], [103, 9], [42, 2], [43, 2]])(
  "Atlas %i with %i teams records the crossing once, including a stop on the line",
  async (id, count) => {
    const year = 2014, seed = "atlas-pit-weekend-7.2";
    const world = seasonWorld(context, year, seed);
    const grid = baseGrid(world).slice(0, count);
    const teamId = grid[0].id;
    const personalized = await prepareCustomSeason(context, {
      world, grid, seed, teamId, name: "Pit timing", points: basePoints(world),
      calendar: [{ id: "atlas-" + id, laps: 4 }],
    });
    const career = createCareer(context, { year, seed, teamId, personalized });
    const state = createStepRace({ ...weekendRaceArgs(career), preStart: { formation: "skip" } });
    const sim = state._sim, { geo, cars, circuit } = sim.lane;
    expect(circuit.pit.atlas).toBe(true);
    expect(state.cars).toHaveLength(2 * count);
    const vehicles = new Map();
    for (const [i, car] of state.cars.entries()) {
      if (!vehicles.has(car.teamId)) vehicles.set(car.teamId, i);
    }
    const selected = [...vehicles.values()].filter(i => count === 2 || state.cars[i].boxSlot === 0.5);
    expect(selected).toHaveLength(count === 2 ? 2 : 1);
    let steps = 0;
    while (!sim.started && steps++ < 500) stepOnce(state);
    for (const i of selected) requestPit(state, state.cars[i].id, null);
    const passes = new Map();
    while (!state.finished && steps++ < 3000) {
      stepOnce(state);
      for (const i of selected) {
        const profile = cars.prof[i];
        let pass = passes.get(i);
        if (pass?.closed) continue;
        if (sim.inPit[i] && profile) {
          if (!pass) {
            pass = { lap: sim.laps[i], entries: 0, stopped: false, box: cars.boxS[i] };
            passes.set(i, pass);
          }
          pass.stopped ||= cars.phase[i] === PHASE.STATIONARY;
          const service = cars.stopFor[i] - cars.queue[i];
          pass.timing = cars.enteredAt[i] + timeAtS(profile, geo.lineS) + profile.flow.lineDelay;
          if (pass.box < geo.lineS) pass.timing += service;
          pass.finish = cars.enteredAt[i] + profile.T + service + profile.flow.delay;
          pass.entries = Math.max(pass.entries, sim.laps[i] - pass.lap);
        } else if (pass) {
          pass.closed = sim.clock;
          pass.at = state.cars[i].history.find(h => h.lap === pass.lap + 1)?.end;
        }
      }
    }
    expect(state.finished).toBe(true);
    expect(passes.size).toBe(selected.length);
    for (const pass of passes.values()) {
      expect(pass.stopped).toBe(true);
      expect(pass.entries).toBe(1);
      expect(pass.at).toBeCloseTo(pass.timing, 8);
      expect(pass.closed).toBeGreaterThanOrEqual(pass.finish - 1e-8);
    }
    const boxes = [...passes.values()].map(p => p.box).sort((a, b) => a - b);
    expect(boxes.filter(box => box === geo.lineS)).toHaveLength(count === 9 ? 1 : 0);
    expect(boxes[0]).toBeCloseTo(count === 9 ? geo.lineS : geo.slotFrom, 8);
    expect(boxes.at(-1)).toBeCloseTo(count === 9 ? geo.lineS : geo.slotTo, 8);
  }
);

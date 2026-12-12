/** RF-SIM-01/07/15, RF-3D-03, RNF-05. Two 2013 manual race regressions. */
import { lineAt, roadRoomAt, trackDataFor } from "../trackData";
import { fromQuickRace, stepOnce } from "./index";
import { runScenario, scenarioContext } from "./scenarioKit";
import { weekend } from "./simTestKit";
import { dAt } from "./trackTables";
import { LANE } from "./lateral";

let context;
beforeAll(async () => { context = await scenarioContext(); }, 120000);

function race(circuit) {
  const w = weekend({ year: 2013, teamId: "ferrari", context, seed: "look13", circuit });
  return fromQuickRace(w.make(), { race: w.race });
}

test("Shanghai T2 to T3 uses the room at the car even between six-metre samples", () => {
  const state = race("shanghai");
  const sim = state._sim;
  const track = sim.side.track;
  const { wl, wr } = trackDataFor(track);
  let samples = 0;
  let excess = 0;
  let solo = 0;
  const half = sim.side.spec.carWidth / 2;
  while (!state.finished && sim.clock < 300 && sim.laps[sim.order[0]] < 2) {
    stepOnce(state);
    for (let i = 0; i < sim.n; i++) {
      if (!sim.active[i] || sim.inPit[i] || sim.crash?.off[i]) continue;
      const d = sim.P[i] - Math.floor(sim.P[i]);
      const m = d * track.length;
      if (m < 650 || m > 850) continue;
      const room = roadRoomAt(track, d);
      const axis = lineAt(track, d).line + sim.lat[i];
      excess = Math.max(excess, axis - room.hi, room.lo - axis);
      if (sim.latState[i] === LANE.RACING && !sim.duelRole[i]) {
        const f = d * wl.length;
        const k = Math.floor(f);
        const edge = w => w[k] + (w[k + 1] - w[k]) * (f - k);
        excess = Math.max(excess, axis + half - edge(wr), half - axis - edge(wl));
        solo++;
      }
      samples++;
    }
  }
  expect(samples).toBeGreaterThan(300);
  expect(solo).toBeGreaterThan(100);
  expect(excess).toBeLessThan(1e-6);
}, 60000);

function brakingAt(circuit, corner) {
  const sim = race(circuit)._sim;
  const hairpin = sim.tables.attacks.find(z => z.corner === corner);
  const at = dAt(sim.tables, hairpin.apexTau) - 55 / sim.tables.length;
  return n => runScenario({
    year: 2013, circuit, seed: `battle-${n}`, lap: 2, at, wetness: 0,
    cars: [{ lat: 0 }, { expectedDelta: -0.8, gapSec: [0.015, 0.035, 0.055, 0.075][n % 4], lat: hairpin.sign * 2.35 }],
  }, context);
}

test("a defended attack that wins the inside at the Shanghai hairpin can finish on the road", () => {
  const corner = 13;
  const result = brakingAt("shanghai", corner)(1);
  const [defender, attacker] = result.cars.map(i => result.state.cars[i].id);
  expect(result.duels).toContainEqual(expect.objectContaining({
    attacker, defender, corner, inside: true, owner: 1, held: true, outcome: "pass",
  }));
  expect(result.passes).toContainEqual(expect.objectContaining({ carId: attacker, otherId: defender, corner }));
});

test("a car already alongside late in the braking can take the inside at Sepang", () => {
  const corner = 14;
  const run = brakingAt("sepang", corner);
  let wins = 0;
  let judged = 0;
  for (let n = 0; n < 8; n++) {
    const result = run(n);
    const [defender, attacker] = result.cars.map(i => result.state.cars[i].id);
    const claim = result.duels.find(row => row.attacker === attacker && row.defender === defender &&
      row.corner === corner && row.inside && row.dive && row.owner === 1);
    const passed = result.passes.some(e => e.carId === attacker && e.otherId === defender && e.corner === corner);
    if (claim) judged++;
    if (claim && passed) wins++;
  }
  expect(judged).toBeGreaterThan(0);
  expect(wins).toBeGreaterThan(0);
  expect(wins).toBeLessThan(8);
}, 90000);

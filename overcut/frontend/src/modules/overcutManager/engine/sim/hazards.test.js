/** RF-SIM-09, RF-3D-03, RNF-05/07 (INCIDENTS §4.1): the cars stopped or spinning on the road are obstacles. */
import physicsData from "../../data/balance/race-physics.json";
import LOOK from "../../data/balance/view-look.json";
import { fromQuickRace, stepOnce } from "./index";
import { CAUSE, MOTION, crashSetup, lineAt, startSpin } from "./crash";
import { packContext, weekend } from "./simTestKit";

const A = physicsData.crash.avoid;

let context;
beforeAll(async () => {
  context = await packContext();
});

const race = (circuit, year, seed, until) => {
  const w = weekend({ seed, circuit, year, context });
  const state = fromQuickRace(w.make(), { race: w.race });
  while (state._sim.clock < until) stepOnce(state);
  return state;
};

/** How far the box of `i`, on the road, sinks into the box of `h`, out of the ring and turned (separating axes). */
const depthOf = (sim, i, h) => {
  const C = sim.crash;
  const { carLength: L, carWidth: W } = sim.side.spec;
  const dx = (((sim.P[i] - C.P[h] + 0.5) % 1 + 1) % 1 - 0.5) * sim.tables.length;
  const dy = sim.lat[i] + lineAt(C, sim.P[i]) - C.y[h];
  const reach = (yaw, x, y) => (L / 2) * Math.abs(Math.cos(yaw) * x + Math.sin(yaw) * y) + (W / 2) * Math.abs(-Math.sin(yaw) * x + Math.cos(yaw) * y);
  return Math.min(...[0, Math.PI / 2, C.yaw[h], C.yaw[h] + Math.PI / 2].map((t) => {
    const x = Math.cos(t);
    const y = Math.sin(t);
    return reach(0, x, y) + reach(C.yaw[h], x, y) - Math.abs(dx * x + dy * y);
  }));
};

it("a wreck stops being an obstacle when the view takes it away", () => {
  expect(A.clearSec).toBe(LOOK.fx.retired.blockedSec);
});

it.each([["bahrain", 2024], ["monaco", 2012], ["detroit", 1988]])("%s %i: the field goes round a car stopped across the road", (circuit, year) => {
  const state = race(circuit, year, "hazard", 60);
  const sim = state._sim;
  const C = sim.crash;
  const order = [...sim.ring.slice(0, sim.ringSize)].sort((a, b) => sim.P[b] - sim.P[a]);
  const h = order[0];
  startSpin(state, h, { target: 5, turn: 1, cause: CAUSE.SPIN });
  // Stopped where it is, across the road, for longer than the field takes to come by.
  C.vs[h] = 0;
  C.vy[h] = 0;
  C.phase[h] = 2;
  C.motion[h] = MOTION.STOPPED;
  C.yaw[h] = 0.6;
  C.until[h] = sim.clock + 25;
  const at = sim.P[h];
  const pack = order.slice(1).filter((i) => (at - sim.P[i]) * sim.tables.length > A.approachM / 2 && (at - sim.P[i]) * sim.tables.length < 700);
  expect(pack.length).toBeGreaterThan(3);
  let worst = -Infinity;
  const end = sim.clock + 24;
  while (sim.clock < end) {
    stepOnce(state);
    for (const i of pack) if (sim.active[i] && !C.off[i] && sim.inPit[i] === 0) worst = Math.max(worst, depthOf(sim, i, h));
  }
  expect(worst).toBeLessThan(0.3);
  // Nobody is left queueing behind it.
  expect(pack.filter((i) => sim.active[i] && sim.P[i] < at)).toEqual([]);
});

it("a car that retires moves once that step, not twice", () => {
  const state = race("monza", 2005, "au-4", 1);
  const sim = state._sim;
  const seen = [];
  const was = new Float64Array(sim.n);
  while (!state.finished && seen.length < 3) {
    was.set(sim.P);
    const cos = Uint8Array.from(sim.crash.cos);
    const v = Float64Array.from(sim.v);
    stepOnce(state);
    for (let i = 0; i < sim.n; i += 1) if (sim.crash.cos[i] && !cos[i]) seen.push((sim.crash.P[i] - was[i]) * sim.tables.length / Math.max(1, v[i] * sim.dt));
  }
  expect(seen.length).toBeGreaterThan(0);
  seen.forEach((share) => expect(share).toBeLessThan(1.4));
});

it("the barriers close in along the road, never in a step across it", () => {
  const state = race("suzuka", 2024, "hazard", 1);
  const { side, tables } = state._sim;
  const C = crashSetup({ track: side.track, tables, side, n: 2, year: 2024, seed: "w" });
  const most = (physicsData.crash.runoffDefault.taper * C.len) / C.m + 1e-9;
  for (const width of [C.widthL, C.widthR]) for (let k = 0; k < C.m; k += 1) expect(Math.abs(width[k] - width[(k + 1) % C.m])).toBeLessThanOrEqual(most);
});

it("a car run wide beyond the edge comes back: it does not wait out the episode's limit on the grass", () => {
  const long = [];
  for (const [circuit, seed] of [["spa", "au-6"], ["suzuka", "au-2"]]) {
    const state = race(circuit, 2024, seed, 1);
    while (!state.finished) stepOnce(state);
    state._sim.crash.log.forEach((entry) => entry.cause === CAUSE.WIDE && long.push(entry.sec));
  }
  expect(long.length).toBeGreaterThan(0);
  expect(Math.max(...long)).toBeLessThan(30);
});

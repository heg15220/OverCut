/** RF-SIM-07/10/15. Physical overlap after the last scheduled attack point. */
import { fromQuickRace, stepOnce } from "./index";
import { packContext, weekend } from "./simTestKit";
import { dAt } from "./trackTables";
import { insideOverlapStep, ROLE } from "./duel";

let context;
beforeAll(async () => { context = await packContext(); }, 60000);

// Reconstruct the late entry in the Shanghai hairpin (13 in this mesh).
// 1.2 m behind in a 4.9 m car, with separate lanes, equal entry speeds
// and no pre-existing duel. Run the normal physics from this point.
const hairpin = (seed = 1) => {
  const w = weekend({ year: 2013, context, circuit: "shanghai", seed: "shanghai-inside-" + seed });
  const state = fromQuickRace(w.make(), { race: w.race });
  const sim = state._sim;
  while (sim.clock < 5 && !state.finished) stepOnce(state);
  const a = state.cars.findIndex(car => car.id === "fernando-alonso");
  const b = state.cars.findIndex(car => car.id === "giedo-van-der-garde");
  const apex = sim.tables.apexes.find(row => row.corner === 13);
  const at = dAt(sim.tables, apex.tau) - 26 / sim.tables.length;
  for (let i = 0; i < sim.n; i += 1) {
    if (i !== a && i !== b) {
      sim.active[i] = 0;
      state.cars[i].status = "retired";
      continue;
    }
    const position = at - (i === a ? 1.2 : 0) / sim.tables.length;
    sim.P[i] = sim.P0[i] = position;
    sim.tau[i] = sim.tau0[i] = sim.tables.tauAt(position);
    sim.lat[i] = sim.side.prev[i] = i === a ? 0 : -2.8;
    sim.side.nV[i] = 0;
    sim.v[i] = 22;
  }
  sim.ahead[a] = b;
  sim.ahead[b] = a;
  sim.lapDiff[a] = 0;
  return { state, sim, a, b };
};

test("a late inside overlap can become one real pass without a contact or premature announcement", () => {
  let won = 0;
  for (let k = 1; k <= 8; k += 1) {
    const { state, sim, a, b } = hairpin(k);
    const start = state.events.length;
    let passed = 0;
    for (let j = 0; j < 48; j += 1) {
      const first = state.events.length;
      stepOnce(state);
      if (j === 0) {
        expect(sim.duelRole[a]).toBe(ROLE.SIDE_BY_SIDE);
        expect(sim.duelOther[b]).toBe(a);
        expect(sim.P[a]).toBeLessThan(sim.P[b]);
      }
      for (const e of state.events.slice(first)) {
        if (e.type !== "pass" || e.carId !== state.cars[a].id) continue;
        expect(e.otherId).toBe(state.cars[b].id);
        expect(sim.P[a]).toBeGreaterThan(sim.P[b]);
        expect(e.corner).toBe(13);
        passed++;
      }
    }
    expect(state.events.slice(start).some(e => e.type === "contact")).toBe(false);
    expect(passed).toBeLessThanOrEqual(1);
    won += passed;
  }
  expect(won).toBeGreaterThan(0);
}, 60000);

test("an unscripted grid can both complete and defend a late inside move", () => {
  let defended = 0;
  let passed = 0;
  // Several opening laps: one grid alone has one to five such moves, and may win or lose them all.
  for (const seed of ["inside-1", "inside-2", "inside-3", "inside-4", "inside-5"]) {
    const w = weekend({ year: 2013, context, circuit: "shanghai", seed });
    const state = fromQuickRace(w.make(), { race: w.race });
    const sim = state._sim;
    const open = new Set();
    while (!state.finished && sim.leaderLap <= 1 && sim.clock < 240) {
      const first = state.events.length;
      const from = state.duels.length;
      stepOnce(state);
      for (const row of state.duels.slice(from)) {
        const key = [row.attacker, row.defender, row.corner].join("/");
        if (row.decided === "turn-in") open.add(key);
        if (row.sbs && row.outcome === "defended" && open.delete(key)) defended++;
      }
      for (const event of state.events.slice(first)) {
        const key = [event.carId, event.otherId, event.corner].join("/");
        if (event.type !== "pass" || !open.delete(key)) continue;
        const a = state.cars.findIndex(car => car.id === event.carId);
        const b = state.cars.findIndex(car => car.id === event.otherId);
        expect(sim.P[a]).toBeGreaterThan(sim.P[b]);
        passed++;
      }
    }
  }
  expect(defended).toBeGreaterThan(0);
  expect(passed).toBeGreaterThan(0);
}, 60000);

test("entry requires space, sustained overlap, permission and an uncommitted pair", () => {
  const { state, sim, a, b } = hairpin();
  const blocked = () => {
    insideOverlapStep(state, () => true);
    expect(sim.duelRole[a]).toBe(ROLE.NONE);
  };
  state.safetyCar = { type: "sc" };
  blocked();
  state.safetyCar = null;
  sim.yellows.push({ corner: 13 });
  blocked();
  sim.yellows.pop();
  sim.lapDiff[a] = 1;
  blocked();
  sim.lapDiff[a] = 0;
  sim.duelRole[b] = ROLE.PASSING;
  blocked();
  sim.duelRole[b] = ROLE.NONE;
  sim.pairCool[a * sim.n + b] = sim.clock + 1;
  blocked();
  sim.pairCool[a * sim.n + b] = 0;
  sim.lat[a] = -2.7;
  blocked();
  sim.lat[a] = -5.6;
  blocked();
  sim.lat[a] = 2.5;
  blocked();
  sim.lat[a] = 0;
  sim.v[a] = 15;
  blocked();
  sim.v[a] = 22;
  sim.P[a] -= 2 / sim.tables.length;
  blocked();
  sim.P[a] = sim.P0[a];
  sim.pitCall[a] = 1;
  insideOverlapStep(state, (s, i) => !s._sim.pitCall[i]);
  expect(sim.duelRole[a]).toBe(ROLE.NONE);
  sim.pitCall[a] = 0;
  state.cars[b].teamId = state.cars[a].teamId;
  state.teamOrders[state.cars[a].teamId] = "hold";
  blocked();
  state.teamOrders[state.cars[a].teamId] = "free";
  insideOverlapStep(state, () => false);
  expect(sim.duelRole[a]).toBe(ROLE.NONE);
  insideOverlapStep(state, () => true);
  expect(sim.duelRole[a]).toBe(ROLE.SIDE_BY_SIDE);
  expect(state.duels.at(-1)).toMatchObject({ decided: "turn-in", owner: 0 });
});

// PISTA-FLUIDA PF-4 (11/12/2026): the order changes of a step race with no cause (as engine/sim/orderWatch.js counts
// them: no duel link, pit, incident, blue flag, start or neutralisation), with both cars' state over the steps before:
// the car ahead, the traffic cap (heldBy), the pace cuts (liftBy), the duel, the claim, the lateral and the speed.
// Usage (from overcut/frontend): node scripts/overtake/orderFlips.js "$(pwd)" <seed> [<seed> …]
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { stepOnce, fromQuickRace } = require(path.join(MANAGER, "engine", "sim"));
const { ROLE } = require(path.join(MANAGER, "engine", "sim", "duel"));
const { weekend } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));

const hurt = (sim, i) => sim.delay[i] > 0 || sim.spinLeft[i] > 0 || (sim.crash && (sim.crash.off[i] || sim.crash.settle[i] || sim.crash.limp[i])) || sim.incident[i] !== null || sim.offM[i] > 0 || sim.recoverUntil[i] > sim.clock || sim.squeezeDelay[i] > 0 || sim.squeezeUntil[i] > sim.clock;
const linked = (sim, i, j) => (sim.duelOther[i] === j && sim.duelRole[i] !== ROLE.NONE) || (sim.duelOther[j] === i && sim.duelRole[j] !== ROLE.NONE) || (sim.spOther && (sim.spOther[i] === j || sim.spOther[j] === i));
const snap = (sim, i) => `P ${sim.P[i].toFixed(5)} lat ${sim.lat[i].toFixed(2)} v ${sim.v[i].toFixed(1)} ahead ${sim.ahead[i]} held ${sim.heldBy[i]} lift ${sim.liftBy[i]} role ${sim.duelRole[i]}/${sim.duelOther[i]} ck ${sim.tac ? `${sim.tac.ckStage[i]}/${sim.tac.ckOther[i]}` : "-"} sp ${sim.spPhase ? sim.spPhase[i] : 0} band ${sim.bandYield ? sim.bandYield[i] : -1} pend ${sim.passPending && sim.passPending[i] ? sim.passPending[i].b : -1} lane ${sim.latState[i]} tc ${sim.tac ? sim.tac.tcDelay[i].toFixed(2) : 0}`;

for (const seed of process.argv.slice(3)) {
  const w = weekend({ seed, year: 2024, teamId: "ferrari" });
  const state = fromQuickRace(w.make(), { race: w.race });
  const sim = state._sim;
  const n = sim.n;
  const ring = [];
  let read = state.events.length;
  let found = 0;
  while (!state.finished && found < 3) {
    const P0 = Float64Array.from(sim.P);
    const pit0 = Uint8Array.from(sim.inPit);
    const hurt0 = Array.from({ length: n }, (_, i) => hurt(sim, i));
    const link0 = (i, j) => linked(sim, i, j);
    const links = [];
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) if (link0(i, j)) links.push(i * n + j);
    const neutral0 = Boolean(state.safetyCar) || Boolean(sim.red);
    const before = Array.from({ length: n }, (_, i) => snap(sim, i));
    stepOnce(state);
    const pairEv = new Set();
    const carEv = new Set();
    for (; read < state.events.length; read += 1) {
      const e = state.events[read];
      const a = state.cars.findIndex((c) => c.id === e.carId);
      const b = state.cars.findIndex((c) => c.id === e.otherId);
      if (a >= 0 && ["mistake", "contact", "dnf", "issue", "puncture", "penalty"].includes(e.type)) carEv.add(a);
      if (a >= 0 && b >= 0 && (e.type === "pass" || e.type === "swap")) pairEv.add(Math.min(a, b) * n + Math.max(a, b));
      if (b >= 0 && e.type === "contact") carEv.add(b);
    }
    ring.push({ t: sim.clock, before });
    if (ring.length > 6) ring.shift();
    for (let i = 0; i < n; i += 1) {
      if (!sim.active[i] || state.cars[i].status !== "running") continue;
      for (let j = i + 1; j < n; j += 1) {
        if (!sim.active[j] || state.cars[j].status !== "running") continue;
        const b0 = P0[i] - P0[j];
        const a1 = sim.P[i] - sim.P[j];
        if (b0 === 0 || a1 === 0 || b0 > 0 === a1 > 0) continue;
        const k = i * n + j;
        if (links.includes(k) || linked(sim, i, j) || pairEv.has(k)) continue;
        if (pit0[i] || pit0[j] || sim.inPit[i] || sim.inPit[j] || hurt0[i] || hurt0[j] || hurt(sim, i) || hurt(sim, j) || carEv.has(i) || carEv.has(j)) continue;
        if (sim.blueDelay[i] > 0 || sim.blueDelay[j] > 0 || !sim.started || sim.leaderLap <= 1 || neutral0 || state.safetyCar || sim.red) continue;
        found += 1;
        console.log(`\n${seed} t=${sim.clock.toFixed(2)} ${i} ${state.cars[i].id} / ${j} ${state.cars[j].id} gap ${(a1 * sim.tables.length).toFixed(2)} m`);
        ring.forEach((row) => console.log(`  t=${row.t.toFixed(2)} [${i}] ${row.before[i]}\n           [${j}] ${row.before[j]}`));
        console.log(`  after   [${i}] ${snap(sim, i)}\n          [${j}] ${snap(sim, j)}`);
      }
    }
  }
}

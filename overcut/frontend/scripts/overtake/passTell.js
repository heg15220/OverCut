// PISTA-FLUIDA PF-4 (11/12/2026): passes told whose attacker is not in front at their confirmedAt (orderWatch VIEW-09),
// with the pair's places, speeds and states from the pass to the confirmation.
// Usage (from overcut/frontend): node scripts/overtake/passTell.js "$(pwd)" <seed> [<seed> …]
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { stepOnce, fromQuickRace } = require(path.join(MANAGER, "engine", "sim"));
const { weekend } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
for (const seed of process.argv.slice(3)) {
  const w = weekend({ seed, year: 2024, teamId: "ferrari" });
  const state = fromQuickRace(w.make(), { race: w.race });
  const sim = state._sim;
  const idx = new Map(state.cars.map((c, i) => [c.id, i]));
  let read = state.events.length;
  const open = [];
  while (!state.finished) {
    stepOnce(state);
    for (; read < state.events.length; read += 1) {
      const e = state.events[read];
      if (e.type === "pass" && !e.switchback && Number.isFinite(e.confirmedAt)) open.push({ a: idx.get(e.carId), b: idx.get(e.otherId), at: e.confirmedAt, e, log: [] });
    }
    for (let k = open.length - 1; k >= 0; k -= 1) {
      const c = open[k];
      const { a, b } = c;
      c.log.push(`t=${sim.clock.toFixed(2)} dP ${((sim.P[a] - sim.P[b]) * sim.tables.length).toFixed(1)} m v ${sim.v[a].toFixed(1)}/${sim.v[b].toFixed(1)} pit ${sim.inPit[a]}/${sim.inPit[b]} role ${sim.duelRole[a]}/${sim.duelRole[b]} delay ${sim.delay[a].toFixed(2)}/${sim.delay[b].toFixed(2)} crash ${sim.crash ? `${sim.crash.off[a]}${sim.crash.settle[a]}${sim.crash.limp[a]}/${sim.crash.off[b]}${sim.crash.settle[b]}${sim.crash.limp[b]}` : "-"} sc ${state.safetyCar ? 1 : 0}`);
      if (sim.clock < c.at) continue;
      open.splice(k, 1);
      if (sim.P[a] <= sim.P[b] && sim.inPit[a] === 0 && sim.inPit[b] === 0 && !state.safetyCar) {
        console.log(`\n${seed} pass ${state.cars[a].id} on ${state.cars[b].id} at ${c.e.at ?? "?"} lap ${c.e.lap} corner ${c.e.corner} confirmedAt ${c.at.toFixed(2)} ${JSON.stringify({ straight: c.e.straight, decided: c.e.decided, undoes: c.e.undoes })}`);
        c.log.filter((_, q) => q % 4 === 0).forEach((l) => console.log("  " + l));
      }
    }
  }
}

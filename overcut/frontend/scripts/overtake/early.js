const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const physics = require(path.join(MANAGER, "data", "balance", "race-physics.json"));
const { fromQuickRace, stepOnce } = require(path.join(MANAGER, "engine", "sim"));
const { weekend, packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const F = physics.duel.tactics.features;
const SHIPPED = Object.keys(F).filter((k) => F[k]);
const variants = { all: SHIPPED, off: [], noPhys: SHIPPED.filter((k) => k !== "physicalWake"), noDef: SHIPPED.filter((k) => !["defender", "repass", "energyDefend"].includes(k)), noTwo: SHIPPED.filter((k) => !["twoStage", "sideBySide", "repass"].includes(k)) };
const [year, circuit, laps] = [Number(process.argv[3]), process.argv[4] === "-" ? null : process.argv[4], Number(process.argv[5] || 6)];
(async () => {
  const context = await packContext();
  for (const [name, on] of Object.entries(variants)) {
    Object.keys(F).forEach((k) => { F[k] = on.includes(k); });
    let att = 0, pass = 0, along = 0, close = 0, steps = 0;
    for (let k = 1; k <= 4; k += 1) {
      const w = weekend({ year, circuit, seed: `early-${k}`, context });
      const state = fromQuickRace(w.make(), { race: w.race });
      const sim = state._sim; const L = sim.side.spec.carLength;
      while (!state.finished && sim.leaderLap <= laps) {
        stepOnce(state);
        for (let i = 0; i < sim.n; i += 1) {
          const a = sim.ahead[i];
          if (!sim.active[i] || a < 0 || sim.inPit[i]) continue;
          steps += 1;
          if (sim.gapS[i] < 0.5) close += 1;
          if (Math.abs(sim.lat[i] - sim.lat[a]) > sim.side.spec.carWidth * 0.9 && sim.gapM[i] < L * 1.2) along += 1;
        }
      }
      att += state.duels.filter((d) => d.chance !== undefined && d.lap <= laps).length;
      pass += state.events.filter((e) => e.type === "pass" && !e.switchback && (e.lap === undefined || e.lap <= laps)).length;
    }
    console.log(`${year} ${circuit || "first"} laps≤${laps} ${name.padEnd(6)} attempts ${att} passes ${pass} alongside-steps ${along} share<0.5s ${(close / steps).toFixed(3)}`);
  }
})();

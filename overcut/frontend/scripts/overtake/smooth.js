// OVERTAKE-AI §10.7 (08/12/2026): the smoothness bench of lateral.smooth.limits (engine/sim/fightMetrics.js) on real
// races, with the shipped flags and with smoothLateral (and the dive planner) off, plus passes and dive decisions.
// Usage (from overcut/frontend): node scripts/overtake/smooth.js "$(pwd)" <year> <circuit|-> <laps> <seeds>
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const physics = require(path.join(MANAGER, "data", "balance", "race-physics.json"));
const { fromQuickRace, stepOnce } = require(path.join(MANAGER, "engine", "sim"));
const { weekend, packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const { fightMetricsSetup, fightMetricsStep, fightMetricsSummary } = require(path.join(MANAGER, "engine", "sim", "fightMetrics"));
const [year, circuit, laps, seeds] = [Number(process.argv[3]), process.argv[4] === "-" ? null : process.argv[4], Number(process.argv[5] || 12), Number(process.argv[6] || 4)];
const F = physics.duel.tactics.features;
const shipped = { ...F };
const variants = { shipped: {}, noDive: { attackPlanner: false }, noSmooth: { smoothLateral: false }, off: { smoothLateral: false, attackPlanner: false } };
const r2 = (x) => Math.round(x * 100) / 100;
(async () => {
  const context = await packContext();
  for (const [name, over] of Object.entries(variants)) {
    Object.assign(F, shipped, over);
    const agg = [];
    let passes = 0;
    const why = {};
    for (let s = 1; s <= seeds; s += 1) {
      const w = weekend({ year, circuit, seed: `fights-${s}`, context });
      const state = fromQuickRace(w.make(), { race: w.race });
      const M = fightMetricsSetup(state._sim);
      while (!state.finished && state._sim.leaderLap <= laps) {
        stepOnce(state);
        fightMetricsStep(state, M);
      }
      agg.push(M);
      passes += state.events.filter((e) => e.type === "pass" && !e.switchback).length;
      (state._sim.tac.diveLog || []).forEach((row) => { why[row.why] = (why[row.why] || 0) + 1; });
    }
    // Merge the collectors (sums and the jerk samples).
    const M = agg[0];
    for (const other of agg.slice(1)) {
      ["fightSec", "zig", "turns", "flips", "alongSec", "alongSteps", "alongHeld", "relRev"].forEach((k) => { M[k] += other[k]; });
      M.jerks = M.jerks.concat(other.jerks);
    }
    const out = fightMetricsSummary(M);
    Object.keys(out).forEach((k) => { out[k] = r2(out[k]); });
    console.log(`${year} ${circuit || "first"} laps≤${laps} seeds ${seeds} ${name.padEnd(8)} passes ${passes}`, JSON.stringify(out), "dive", JSON.stringify(why));
  }
  Object.assign(F, shipped);
})();

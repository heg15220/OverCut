// OVERTAKE-AI §10.7 (08/12/2026): two cars side by side, step by step - each one's speed, whether it was held (a follow
// rule or the box gate), the slow-corner yield, its duel role, lane and lateral, and the gap along. For the "paralelos
// que se entrecortan" of the user's request.
// Usage (from overcut/frontend): node scripts/overtake/alongside.js "$(pwd)" <year> <circuit|-> <seed> [maxPrints]
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { fromQuickRace, stepOnce } = require(path.join(MANAGER, "engine", "sim"));
const { weekend, packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const { LANE_NAMES } = require(path.join(MANAGER, "engine", "sim", "lateral"));
const [year, circuit, seed, maxPrints] = [Number(process.argv[3]), process.argv[4] === "-" ? null : process.argv[4], process.argv[5] || "fights-1", Number(process.argv[6] || 3)];
const frac = (x) => x - Math.floor(x);
(async () => {
  const context = await packContext();
  const w = weekend({ year, circuit, seed, context });
  const state = fromQuickRace(w.make(), { race: w.race });
  const sim = state._sim;
  const L = sim.side.spec.carLength;
  const W = sim.side.spec.carWidth;
  const len = sim.tables.length;
  const runs = new Map();
  let printed = 0;
  while (!state.finished && sim.leaderLap <= 12 && printed < maxPrints) {
    stepOnce(state);
    if (sim.leaderLap < 2 || state.safetyCar) continue;
    for (let i = 0; i < sim.n; i += 1) {
      const a = sim.ahead[i];
      if (a < 0 || !sim.active[i] || sim.inPit[i] || sim.lapDiff[i]) continue;
      const along = frac(sim.P[a] - sim.P[i]) * len;
      const key = `${i}:${a}`;
      const beside = along < L && Math.abs(sim.lat[a] - sim.lat[i]) >= W;
      const run = runs.get(key) || [];
      if (beside) {
        const car = (k) => `v ${sim.v[k].toFixed(1)} held ${sim.heldStep[k]} yield ${sim.bandYield ? sim.bandYield[k] : "-"} role ${sim.duelRole[k]} ${LANE_NAMES[sim.latState[k]]} lat ${sim.lat[k].toFixed(2)}`;
        run.push(`t=${sim.clock.toFixed(2)} along ${along.toFixed(1)} | ${i}: ${car(i)} | ${a}: ${car(a)}`);
        runs.set(key, run);
      } else if (run.length) {
        if (run.length >= 8) {
          console.log(`--- ${state.cars[i].id} beside ${state.cars[a].id}, ${run.length} steps`);
          run.forEach((r) => console.log("  ", r));
          printed += 1;
        }
        runs.delete(key);
      }
    }
  }
})();

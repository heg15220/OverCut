// PISTA-FLUIDA PF-4 (c) (11/12/2026): where two boxes of a step race overlap in the engine's own frame (lateral.test.js
// SIM-2 "distance between boxes ≥ 0"), with what each car was doing: duel role, lane, motion, held by, crash episode.
// Usage (from overcut/frontend): node scripts/overtake/overlaps.js "$(pwd)" <year> <seeds> [prefix]
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { fromQuickRace, stepOnce } = require(path.join(MANAGER, "engine", "sim"));
const { weekend } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const { LANE_NAMES } = require(path.join(MANAGER, "engine", "sim", "lateral"));
const [year, seeds, prefix] = [Number(process.argv[3] || 2024), Number(process.argv[4] || 8), process.argv[5] || "nos24"];
const frac = (x) => x - Math.floor(x);
const kinds = {};
let total = 0;
for (let s = 1; s <= seeds; s += 1) {
  const seed = `${prefix}-${s}`;
  const w = weekend({ seed, year });
  const state = fromQuickRace(w.make(), { race: w.race });
  const sim = state._sim;
  const { carLength: L, carWidth: W } = sim.side.spec;
  const len = sim.tables.length;
  let shown = 0;
  while (!state.finished) {
    stepOnce(state);
    const order = [];
    for (let i = 0; i < sim.n; i += 1) if (sim.active[i] && sim.inPit[i] === 0) order.push(i);
    order.sort((a, b) => frac(sim.P[a]) - frac(sim.P[b]));
    for (let a = 0; a < order.length; a += 1) {
      const i = order[a];
      for (let q = 1; q < order.length; q += 1) {
        const j = order[(a + q) % order.length];
        const along = frac(sim.P[j] - sim.P[i]) * len;
        if (along >= L) break;
        const across = Math.abs(sim.lat[j] - sim.lat[i]) - W;
        const box = Math.max(along - L, across);
        if (box >= -1e-6) continue;
        total += 1;
        const crash = sim.crash ? `${sim.crash.off[i] ? "off" : ""}${sim.crash.off[j] ? "/off" : ""}` : "";
        const key = `${LANE_NAMES[sim.latState[i]]}/${LANE_NAMES[sim.latState[j]]} roles ${sim.duelRole[i]}/${sim.duelRole[j]} held ${sim.heldBy[i]}/${sim.heldBy[j]} sc ${state.safetyCar ? 1 : 0} ${crash}`;
        kinds[key] = (kinds[key] || 0) + 1;
        if (shown < 3) {
          shown += 1;
          console.log(`${seed} t=${sim.clock.toFixed(2)} ${i}->${j} along ${along.toFixed(2)} across ${across.toFixed(2)} lat ${sim.lat[i].toFixed(2)}/${sim.lat[j].toFixed(2)} v ${sim.v[i].toFixed(1)}/${sim.v[j].toFixed(1)} ${key}`);
        }
      }
    }
  }
}
console.log(`overlapping pair-steps ${total}`);
Object.entries(kinds).sort((x, y) => y[1] - x[1]).slice(0, 12).forEach(([k, v]) => console.log(`  ${v}  ${k}`));

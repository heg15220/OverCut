// PISTA-FLUIDA PF-4 round 3 (11/12/2026, «imposible adelantar por dentro en la frenada»): for every braking where a
// follower is on the inside of the corner with 0.3-1 car of overlap, what the dive planner decided (tac.diveStats) and
// what the claims judged at the apex became, plus how often the inside car was held by a traffic cap in the braking.
// Usage (from overcut/frontend): node scripts/overtake/inside.js "$(pwd)" <year> <circuit|-> <races>
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { fromQuickRace, stepOnce } = require(path.join(MANAGER, "engine", "sim"));
const { HELD_BY } = require(path.join(MANAGER, "engine", "sim", "stepRace"));
const { weekend, packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const { DIVE_REASONS } = require(path.join(MANAGER, "engine", "sim", "tactics"));
const [year, circuit, races] = [Number(process.argv[3]), process.argv[4] === "-" ? null : process.argv[4], Number(process.argv[5] || 4)];
const HELD = Object.fromEntries(Object.entries(HELD_BY).map(([k, v]) => [v, k]));
const frac = (x) => x - Math.floor(x);
(async () => {
  const context = await packContext();
  const total = { situations: 0, dived: 0, opened: 0, upgraded: 0, refused: 0, reasons: {}, waits: {} };
  const outcomes = {};
  const held = {};
  let insideSteps = 0;
  const levelWhy = {};
  for (let s = 1; s <= races; s += 1) {
    const w = weekend({ year, circuit, seed: `pc-${s}`, context });
    const state = fromQuickRace(w.make(), { race: w.race });
    const sim = state._sim;
    const L = sim.side.spec.carLength;
    const W = sim.side.spec.carWidth;
    while (!state.finished) {
      stepOnce(state);
      if (state.safetyCar || sim.leaderLap < 2) continue;
      for (let i = 0; i < sim.n; i += 1) {
        const a = sim.ahead[i];
        if (a < 0 || !sim.active[i] || sim.inPit[i] || sim.inPit[a]) continue;
        const cell = Math.min(sim.tables.M - 1, (frac(sim.tau[i]) * sim.tables.M) | 0);
        if (sim.tables.cls[cell] !== 1) continue;
        const ov = 1 - (frac(sim.P[a] - sim.P[i]) * sim.tables.length) / L;
        if (ov < 0.3 || ov > 1) continue;
        const dLat = sim.lat[i] - sim.lat[a];
        if (Math.abs(dLat) < W * 0.5) continue;
        insideSteps += 1;
        const key = HELD[sim.heldBy[i]] || "free";
        held[key] = (held[key] || 0) + 1;
        if (key === "LEVEL") {
          const w = sim.tac.diveWhy[i];
          const zoneOk = sim.tac.diveFor[i] === a;
          const k2 = `${zoneOk ? (w === -1 ? "undecided" : w === -2 ? "dived" : DIVE_REASONS[w] || w) : "noSituation"}|role${sim.duelRole[i]}`;
          levelWhy[k2] = (levelWhy[k2] || 0) + 1;
        }
      }
    }
    const st = sim.tac.diveStats;
    ["situations", "dived", "opened", "upgraded", "refused"].forEach((k) => { total[k] += st[k] || 0; });
    Object.entries(st.reasons).forEach(([k, v]) => { total.reasons[k] = (total.reasons[k] || 0) + v; });
    Object.entries(st.waits).forEach(([k, v]) => { total.waits[k] = (total.waits[k] || 0) + v; });
    (state.duels || []).forEach((d) => {
      if (!Number.isFinite(d.ovApex) || !d.inside) return;
      const k = d.consolidated ? "consolidated" : d.outcome;
      outcomes[k] = (outcomes[k] || 0) + 1;
    });
  }
  console.log(`${year} ${circuit || "first"} ${races} races`);
  console.log("  dive planner", JSON.stringify(total));
  console.log("  inside claims judged at the apex", JSON.stringify(outcomes));
  console.log(`  braking steps alongside on a side (0.3-1 car of overlap): ${insideSteps}, held by`, JSON.stringify(held));
  console.log("  held up to level: the dive planner's state for that car", JSON.stringify(levelWhy));
})();

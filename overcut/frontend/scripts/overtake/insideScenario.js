// PISTA-FLUIDA PF-4 ronda 3 (11/12/2026): the inside late-braking dive at Albert Park 2012 T3 (scenarioKit), seed by seed:
// the duel rows of the attacker at T3 (execution p, p', achieved overlap, overlap at the apex, owner, outcome) and the
// dive planner's decision. Usage (from overcut/frontend): node scripts/overtake/insideScenario.js "$(pwd)" <seeds> [gapSec]
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { runScenario, scenarioContext } = require(path.join(MANAGER, "engine", "sim", "scenarioKit"));
const [seeds, gapSec] = [Number(process.argv[3] || 8), Number(process.argv[4] || 0.05)];
(async () => {
  const context = await scenarioContext();
  for (let k = 1; k <= seeds; k += 1) {
    const r = runScenario({ year: 2012, seed: `in-${k}`, lap: 6, at: 0.165, laps: 1, cars: [{}, { gapSec, lat: 2.4, expectedDelta: -0.3 }] }, context);
    const att = r.cars[1];
    const id = r.state.cars[att].id;
    const rows = r.duels.filter((d) => d.attacker === id && d.corner === 3).map((d) => {
      const keep = ["outcome", "p", "pPrime", "ovAch", "ovApex", "owner", "inside", "lateM", "lock", "covered", "consolidated", "claim"];
      return Object.fromEntries(keep.filter((key) => d[key] !== undefined).map((key) => [key, typeof d[key] === "number" ? Math.round(d[key] * 1000) / 1000 : d[key]]));
    });
    const dive = (r.state._sim.tac.diveLog || []).filter((row) => row.car === att).map((row) => row.why + (row.p ? `(${row.p})` : ""));
    const won = r.passes.some((p) => p.carId === id && p.corner === 3);
    console.log(`in-${k} won ${won} dive ${JSON.stringify(dive)} rows ${JSON.stringify(rows)}`);
  }
})();

// PISTA-FLUIDA PF-4 (11/12/2026): what the claims judged at the apex became (pass, consolidated pass, side by side,
// defended, unfinished) and their overlap at the apex. Usage: node scripts/overtake/apex.js "$(pwd)" <year> <circuit|-> <races>
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { fromQuickRace, runStepToFinish } = require(path.join(MANAGER, "engine", "sim"));
const { weekend, packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const [year, circuit, races] = [Number(process.argv[3]), process.argv[4] === "-" ? null : process.argv[4], Number(process.argv[5] || 4)];
(async () => {
  const context = await packContext();
  const out = {};
  const ov = {};
  const band = {};
  for (let s = 1; s <= races; s += 1) {
    const w = weekend({ year, circuit, seed: `pc-${s}`, context });
    const state = fromQuickRace(w.make(), { race: w.race });
    runStepToFinish(state);
    (state.duels || []).forEach((d) => {
      if (d.ovApex === undefined && d.outcome !== "unfinished") return;
      const key = d.consolidated ? (d.held ? "consolidated-held" : "consolidated") : d.outcome || "?";
      out[key] = (out[key] || 0) + 1;
      if (Number.isFinite(d.ovApex)) (ov[key] = ov[key] || []).push(d.ovApex);
      if (Number.isFinite(d.ovApex) && d.ovApex >= 0.6 && d.ovApex < 1.25) band[key] = (band[key] || 0) + 1;
    });
  }
  console.log(`${year} ${circuit || "first"} ${races} races`, JSON.stringify(out));
  console.log(`  alongside or slightly ahead at the apex (0.6 <= overlap < 1.25): ${JSON.stringify(band)}`);
  Object.entries(ov).forEach(([k, list]) => console.log(`  ${k} mean overlap at apex ${(list.reduce((a, b) => a + b, 0) / list.length).toFixed(2)}`));
})();

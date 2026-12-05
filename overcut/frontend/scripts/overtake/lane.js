const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const physics = require(path.join(MANAGER, "data", "balance", "race-physics.json"));
const { fromQuickRace, runStepToFinish } = require(path.join(MANAGER, "engine", "sim"));
const { weekend, packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const F = physics.duel.tactics.features;
const off = (process.argv[3] || "").split(",").filter(Boolean);
off.forEach((k) => { F[k] = false; });
(async () => {
  const context = await packContext();
  const lanes = [];
  for (let k = 1; k <= 8; k += 1) {
    const w = weekend({ seed: `spc${k}`, circuit: "shanghai", context });
    const s = runStepToFinish(fromQuickRace(w.make(), { race: w.race }));
    s.duels.filter((d) => d.outcome === "pass" && d.drs && d.sp && d.sp.laneSec > 0.25).forEach((d) => lanes.push([d.sp.laneSec, d.defState || "-", d.covered]));
  }
  const inR = lanes.filter(([x]) => x >= 0.8 && x <= 1.8).length;
  const hist = {}; lanes.forEach(([x, st]) => { const b = x < 0.8 ? "<0.8" : x > 1.8 ? ">1.8" : "ok"; hist[`${b}:${st}`] = (hist[`${b}:${st}`] || 0) + 1; });
  console.log(`off=[${off}] n=${lanes.length} in-range ${(inR / lanes.length).toFixed(3)}`, JSON.stringify(hist));
})();

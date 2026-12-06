// p distribution of the corner attempts of one cell (step race, shipped flags) and how often p hits duel.max.
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { fromQuickRace, stepOnce } = require(path.join(MANAGER, "engine", "sim"));
const { packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const { createCareer, createWeekendRace, currentRace, runPractice, runQualifyingSession } = require(path.join(MANAGER, "engine", "career"));
const sim = require(path.join(MANAGER, "data", "balance", "race-sim.json"));
const [year, circuit, n] = [Number(process.argv[3]), process.argv[4], Number(process.argv[5] || 6)];
(async () => {
  const context = await packContext();
  const rows = []; let passes = 0; let straight = 0; let attempts = 0;
  for (let s = 1; s <= n; s += 1) {
    const career = createCareer(context, { year, teamId: "ferrari", seed: `ov${s}` });
    career.round = career.world.races.findIndex((r) => r.circuit === circuit);
    runPractice(career, {}); runQualifyingSession(career, {});
    const st = fromQuickRace(createWeekendRace(career), { race: currentRace(career) });
    while (!st.finished) stepOnce(st);
    passes += st.events.filter((e) => e.type === "pass" && !e.switchback).length;
    st.duels.forEach((d) => { if (d.chance !== undefined) attempts += 1; if (d.decided === "straight") straight += 1; if (Number.isFinite(d.p)) rows.push(d.p); });
  }
  rows.sort((a, b) => a - b);
  const max = sim.duel.max;
  const q = (f) => rows[Math.floor(f * (rows.length - 1))];
  console.log(`${year} ${circuit}: races ${n}, passes/race ${(passes / n).toFixed(1)}, attempts/race ${(attempts / n).toFixed(1)}, corner p rows/race ${(rows.length / n).toFixed(1)}, straight/race ${(straight / n).toFixed(1)}; p q10 ${q(0.1).toFixed(3)} q50 ${q(0.5).toFixed(3)} q90 ${q(0.9).toFixed(3)}; at max(${max}) ${(rows.filter((p) => p >= max - 1e-9).length / rows.length * 100).toFixed(1)} %`);
})();

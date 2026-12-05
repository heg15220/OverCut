const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { runScenario, scenarioContext } = require(path.join(MANAGER, "engine", "sim", "scenarioKit"));
const [year, circuit, at] = [Number(process.argv[3] || 2010), process.argv[4] || "monza", Number(process.argv[5] || 0.95)];
(async () => {
  const context = await scenarioContext();
  for (const on of [false, true]) {
    const row = [];
    for (const gap of [0.15, 0.3, 0.6, 3]) {
      const r = runScenario({ year, circuit, seed: "tow", lap: 3, at, laps: 1, snapshots: true, features: { physicalWake: on }, cars: [{}, { gapSec: gap, expectedDelta: 0 }] }, context);
      const s = r.state._sim; const [a, b] = r.cars;
      // top speed of each car within the first 25 s of the window (the main straight to T1)
      let va = 0, vb = 0, gapAt = 0;
      const shots = r.snapshots || [];
      shots.slice(0, 100).forEach((shot) => { const ca = shot.cars.find((c) => c.i === a) || shot.cars[0]; const cb = shot.cars.find((c) => c.i === b) || shot.cars[1]; if (ca.v > va) va = ca.v; if (cb.v > vb) { vb = cb.v; } });
      row.push(`gap ${gap}s: lead ${(va * 3.6).toFixed(1)} foll ${(vb * 3.6).toFixed(1)} (+${((vb - va) * 3.6).toFixed(1)})`);
    }
    console.log(`${year} ${circuit} physicalWake=${on}: ${row.join(" | ")}`);
  }
})();

const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const physics = require(path.join(MANAGER, "data", "balance", "race-physics.json"));
const { fromQuickRace } = require(path.join(MANAGER, "engine", "sim"));
const { weekend, packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const { inCorner } = require(path.join(MANAGER, "engine", "sim", "trackTables"));
const { cornerRatioOf, downforceCutOf, dragCutOf, towStep } = require(path.join(MANAGER, "engine", "sim", "wakePhysics"));
(async () => {
  const context = await packContext();
  for (const [year, circuit] of [[2024, "bahrain"], [2019, "hungaroring"], [2019, "monza"], [2010, "monza"]]) {
    physics.duel.tactics.features.physicalWake = true;
    const w = weekend({ year, circuit, seed: "ll", context });
    const state = fromQuickRace(w.make(), { race: w.race });
    const sim = state._sim; const T = sim.tables; const W = sim.wakePhys; const M = T.M;
    const lap = (d) => {
      let base = 0, dirty = 0, tow = 0;
      W.dv[0] = 0;
      for (let pass = 0; pass < 2; pass += 1) for (let j = 0; j < M; j += 1) {
        const u = T.vRef[j]; const ds = (T.dOfTau[j + 1] - T.dOfTau[j]) * T.length; if (!(u > 0)) continue;
        const dt = ds / u;
        const g = towStep(W, 0, dragCutOf(W.row, d, 1), dt, u, sim.fullBin[j] === 1);
        const corner = inCorner(T, (T.dOfTau[j] + T.dOfTau[j + 1]) / 2);
        const r = corner ? cornerRatioOf(W.kappa[j], W.muq[j], W.mug[j], u, downforceCutOf(W.row, d, 1)) : 1;
        if (pass === 1) { base += dt; dirty += dt / r - dt; tow += dt / (1 + g) - dt; }
      }
      return [dirty, tow];
    };
    const v = sim.balance; const L = sim.side.spec.carLength;
    const rows = [5, 10, 20, 40].map((d) => { const [dirty, tow] = lap(d); return `${d}m dirty +${dirty.toFixed(2)} tow ${tow.toFixed(2)} net ${(dirty + tow).toFixed(2)}`; });
    const oldDirty = sim.dirtyLoss, oldSlip = sim.slipGain;
    console.log(`${year} ${circuit} (lap ${T.traceLap.toFixed(1)} s) physical per lap: ${rows.join(" | ")} || old at gap 0: dirty +${oldDirty.toFixed(2)} tow -${oldSlip.toFixed(2)} (per lap, linear to 1 s)`);
  }
})();

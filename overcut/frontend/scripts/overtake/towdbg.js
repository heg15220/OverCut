const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { fromQuickRace, stepOnce } = require(path.join(MANAGER, "engine", "sim"));
const SR = require(path.join(MANAGER, "engine", "sim", "stepRace"));
const { inCorner } = require(path.join(MANAGER, "engine", "sim", "trackTables"));
const { weekend, packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const year = Number(process.argv[3]);
(async () => {
  const context = await packContext();
  const hist = {}; let pulled = 0, straightSteps = 0; const close = []; let best = -9; const ends = []; const lats = [];
  for (let k = 1; k <= 4; k += 1) {
    const w = weekend({ year, seed: `pl-${k}`, context });
    const state = fromQuickRace(w.make(), { race: w.race });
    const sim = state._sim; const L = sim.side.spec.carLength;
    const me = state.cars.find((c) => c.position === 10); const i = state.cars.indexOf(me);
    SR.setMode(state, me.id, "attack"); SR.setOvertakeRisk(state, me.id, "high");
    while (!state.finished && sim.leaderLap <= 6) {
      stepOnce(state);
      const a = sim.ahead[i];
      if (a < 0 || sim.inPit[i] || inCorner(sim.tables, sim.P[i] % 1)) continue;
      straightSteps += 1;
      const d = sim.gapM[i] - L; const b = d < 0 ? "<0" : d < 5 ? "0-5" : d < 10 ? "5-10" : d < 20 ? "10-20" : d < 40 ? "20-40" : ">40";
      hist[b] = (hist[b] || 0) + 1;
      if (sim.tac.towSide[i]) { pulled += 1; const ov = 1 + (sim.P[i] - sim.P[a]) * sim.tables.length / L; best = Math.max(best, ov); if (lats.length < 30) lats.push(`dv${(sim.wakePhys.dv[i]*3.6).toFixed(1)} vdiff${((sim.v[i]-sim.v[a])*3.6).toFixed(1)} role${sim.duelRole[i]}/${sim.duelRole[a]} dlat${Math.abs(sim.lat[i] - sim.lat[a]).toFixed(2)} tgt${sim.side.target ? sim.side.target[i].toFixed(2) : "?"} lat${sim.lat[i].toFixed(2)} latA${sim.lat[a].toFixed(2)} st${sim.latState[i]} ov${ov.toFixed(2)}`); } else if (best > -9) { ends.push(best.toFixed(2)); best = -9; }
      if (d < 8 && close.length < 25) { const cell = Math.min(sim.tables.M - 1, ((sim.tau[i] % 1) * sim.tables.M) | 0); close.push(`dv${(sim.wakePhys ? sim.wakePhys.dv[i] * 3.6 : -1).toFixed(1)} full${sim.fullBin[cell]} role${sim.duelRole[i]} sp${sim.spPhase[i]} lap${sim.lapDiff[i]} cool${(sim.cooldownUntil[i] > sim.clock) ? 1 : 0} inc${sim.incident[i] ? 1 : 0} off${sim.offM[i] > 0 ? 1 : 0}`); }
    }
  }
  console.log(lats.join(" | ")); console.log("sep", "pull-outs", ends.length, "best overlap reached (lengths; 0 = nose at gearbox, 1 = level):", ends.join(","));
  console.log(year, "straight steps", straightSteps, "nose-tail gap hist", JSON.stringify(hist), "pulled-out steps", pulled, "closing km/h when <10m (sample)", close.slice(0, 30).join(","));
})();

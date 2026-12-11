// PISTA-FLUIDA PF-4 (11/12/2026): passes per race of the step mode in one cell (year × circuit), to compare a tree
// before and after a change (OVERTAKE-AI §10.6: the cells stay within ±10 %). Full races, seeds `pc-1..N`.
// Usage (from overcut/frontend): node scripts/overtake/passCount.js "$(pwd)" <year> <circuit|-> <races> [laps]
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { fromQuickRace, stepOnce } = require(path.join(MANAGER, "engine", "sim"));
const { weekend, packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const [year, circuit, races, laps] = [Number(process.argv[3]), process.argv[4] === "-" ? null : process.argv[4], Number(process.argv[5] || 8), Number(process.argv[6] || 0)];
(async () => {
  const context = await packContext();
  let passes = 0;
  let switchbacks = 0;
  let contacts = 0;
  let carLaps = 0;
  const per = [];
  for (let s = 1; s <= races; s += 1) {
    const w = weekend({ year, circuit, seed: `pc-${s}`, context });
    const state = fromQuickRace(w.make(), { race: w.race });
    while (!state.finished && (!laps || state._sim.leaderLap <= laps)) stepOnce(state);
    const p = state.events.filter((e) => e.type === "pass" && !e.switchback).length;
    per.push(p);
    passes += p;
    switchbacks += state.events.filter((e) => e.type === "pass" && e.switchback).length;
    contacts += state.events.filter((e) => e.type === "contact").length;
    carLaps += state.cars.reduce((sum, car) => sum + (car.history ? car.history.filter((h) => !h.retired).length : 0), 0);
  }
  const mean = passes / races;
  const sd = Math.sqrt(per.reduce((sum, p) => sum + (p - mean) * (p - mean), 0) / Math.max(1, races - 1));
  console.log(`${year} ${circuit || "first"} races ${races}${laps ? ` laps<=${laps}` : ""}: passes/race ${mean.toFixed(2)} (sd ${sd.toFixed(2)}, se ${(sd / Math.sqrt(races)).toFixed(2)})  per car-lap ${(passes / Math.max(1, carLaps)).toFixed(5)}  switchbacks/race ${(switchbacks / races).toFixed(2)}  contacts/race ${(contacts / races).toFixed(2)}`);
})();

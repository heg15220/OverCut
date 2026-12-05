const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const physics = require(path.join(MANAGER, "data", "balance", "race-physics.json"));
const { runToFinish } = require(path.join(MANAGER, "engine", "race"));
const { fromQuickRace, runStepToFinish } = require(path.join(MANAGER, "engine", "sim"));
const { weekend, packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const [year, circuit, n, prefix, onList] = [Number(process.argv[3]), process.argv[4], Number(process.argv[5]), process.argv[6] || "ovt1-band-", process.argv[7]];
const F = physics.duel.tactics.features;
const ON = onList ? onList.split(",") : Object.keys(F).filter((k) => F[k]);
const set = (on) => Object.keys(F).forEach((k) => { F[k] = on.includes(k); });
const passes = (s) => s.events.filter((e) => e.type === "pass" && !e.switchback).length;
(async () => {
  const context = await packContext();
  let q = 0, on = 0, off = 0;
  for (let k = 1; k <= n; k += 1) {
    const w = weekend({ year, circuit, seed: `${prefix}${k}`, context });
    q += passes(runToFinish(w.make()));
    set(ON); on += passes(runStepToFinish(fromQuickRace(w.make(), { race: w.race })));
    set([]); off += passes(runStepToFinish(fromQuickRace(w.make(), { race: w.race })));
    if (k % 12 === 0) console.log(`${year} ${circuit} n=${k} q ${q} on ${on} off ${off} on/off ${(on / off).toFixed(3)} on/q ${(on / q).toFixed(3)} off/q ${(off / q).toFixed(3)}`);
  }
})();

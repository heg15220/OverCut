// Where the step race's passes come from (duel log outcome "pass"), flags shipped vs all off.
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const physics = require(path.join(MANAGER, "data", "balance", "race-physics.json"));
const { fromQuickRace, stepOnce } = require(path.join(MANAGER, "engine", "sim"));
const { packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const { createCareer, createWeekendRace, currentRace, runPractice, runQualifyingSession } = require(path.join(MANAGER, "engine", "career"));
const [year, circuit, n] = [Number(process.argv[3]), process.argv[4], Number(process.argv[5] || 8)];
const F = physics.duel.tactics.features; const ON = Object.keys(F).filter((k) => F[k]);
const kind = (d) => d.sbs ? "sbs" : d.claim === 3 ? "third" : d.straight || d.decided === "straight" ? "straight" : d.switchback ? "switchback" : d.owner !== undefined ? `corner(owner${d.owner})` : d.chance === undefined ? "noChance" : "corner-old";
(async () => {
  const context = await packContext();
  for (const on of [false, true]) {
    Object.keys(F).forEach((k) => { F[k] = on && ON.includes(k); });
    const tally = {}; let events = 0; let attempts = 0; let won = 0;
    for (let s = 1; s <= n; s += 1) {
      const career = createCareer(context, { year, teamId: "ferrari", seed: `ov${s}` });
      career.round = career.world.races.findIndex((r) => r.circuit === circuit);
      runPractice(career, {}); runQualifyingSession(career, {});
      const st = fromQuickRace(createWeekendRace(career), { race: currentRace(career) });
      while (!st.finished) stepOnce(st);
      events += st.events.filter((e) => e.type === "pass" && !e.switchback).length;
      st.duels.forEach((d) => { if (d.chance !== undefined && !d.sbs && d.claim !== 3) attempts += 1; if (d.success) won += 1; if (d.outcome === "pass") { const k = kind(d); tally[k] = (tally[k] || 0) + 1; } });
    }
    const per = Object.fromEntries(Object.entries(tally).map(([k, v]) => [k, +(v / n).toFixed(1)]));
    console.log(`${year} ${circuit} ${on ? "ON " : "OFF"}: pass events/race ${(events / n).toFixed(1)}; attempts/race ${(attempts / n).toFixed(0)}; logged passes by kind/race ${JSON.stringify(per)}`);
  }
})();

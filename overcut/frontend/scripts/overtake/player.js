const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { fromQuickRace, stepOnce } = require(path.join(MANAGER, "engine", "sim"));
const SR = require(path.join(MANAGER, "engine", "sim", "stepRace"));
const { weekend, packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const [year, laps, gridPos] = [Number(process.argv[3]), Number(process.argv[4] || 6), Number(process.argv[5] || 10)];
(async () => {
  const context = await packContext();
  for (const orders of [false, true]) {
    let passes = 0, along = 0, attempts = 0, won = 0, closeSteps = 0, gained = 0, held = 0;
    const outcomes = {};
    for (let k = 1; k <= 8; k += 1) {
      const w = weekend({ year, seed: `pl-${k}`, context });
      const state = fromQuickRace(w.make(), { race: w.race });
      const sim = state._sim; const L = sim.side.spec.carLength;
      const me = state.cars.find((c) => c.position === gridPos) || state.cars[gridPos - 1];
      const i = state.cars.indexOf(me);
      if (orders) {
        SR.setMode(state, me.id, "attack"); SR.setMix(state, me.id, "rich");
        try { SR.setErs(state, me.id, "deploy"); } catch (e) {}
        SR.setTactics(state, me.id, { ...(me.tactics || {}), battleAssist: true });
        SR.setOvertakeRisk(state, me.id, "high");
      }
      const startPos = me.position;
      while (!state.finished && sim.leaderLap <= laps) {
        stepOnce(state);
        const a = sim.ahead[i];
        if (a >= 0 && sim.active[i] && !sim.inPit[i]) {
          if (sim.gapS[i] < 0.6) closeSteps += 1;
          if (Math.abs(sim.lat[i] - sim.lat[a]) > sim.side.spec.carWidth * 0.9 && sim.gapM[i] < L * 1.2) along += 1;
        }
      }
      const mine = state.duels.filter((d) => d.attacker === me.id && d.chance !== undefined);
      attempts += mine.length;
      mine.forEach((d) => { outcomes[d.outcome] = (outcomes[d.outcome] || 0) + 1; });
      passes += state.events.filter((e) => e.type === "pass" && e.carId === me.id && !e.switchback).length;
      held += state.events.filter((e) => e.type === "pass" && e.otherId === me.id).length;
      gained += startPos - me.position;
    }
    console.log(`${year} P${gridPos} orders=${orders}: attempts ${attempts} passes ${passes} passed-by ${held} along-steps ${along} steps<0.6s ${closeSteps} net places ${gained} outcomes ${JSON.stringify(outcomes)}`);
  }
})();

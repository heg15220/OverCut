// OVERTAKE-AI §5.4.2: how often the cars in a fight use a kerb beyond the painted edge, and that the track-side rear
// wheel is always whole on the track (lateral.trackLimits). node scripts/overtake/kerbs.js "$(pwd)" <year> <circuit> <races>
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const physics = require(path.join(MANAGER, "data", "balance", "race-physics.json"));
const { fromQuickRace, stepOnce } = require(path.join(MANAGER, "engine", "sim"));
const { packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const { trackDataFor } = require(path.join(MANAGER, "engine", "trackData"));
const { kerbReachOf } = require(path.join(MANAGER, "engine", "trackKerbs"));
const { createCareer, createWeekendRace, currentRace, runPractice, runQualifyingSession } = require(path.join(MANAGER, "engine", "career"));
const [year, circuit, n] = [Number(process.argv[3]), process.argv[4], Number(process.argv[5] || 4)];
if (process.argv[6] === "off") physics.lateral.trackLimits.enabled = false;
const tyreOf = (y) => physics.lateral.trackLimits.eras.find((r) => y >= r.from && y <= r.to).rearTyreM;
(async () => {
  const context = await packContext();
  let carSteps = 0; let beyond = 0; let worst = -Infinity; let noKerb = 0; let passes = 0; let outK = 0; let worstK = 0; let wheelOut = 0; let clamps = 0;
  for (let s = 1; s <= n; s += 1) {
    const career = createCareer(context, { year, teamId: "ferrari", seed: `kb${s}` });
    career.round = career.world.races.findIndex((r) => r.circuit === circuit);
    runPractice(career, {}); runQualifyingSession(career, {});
    const st = fromQuickRace(createWeekendRace(career), { race: currentRace(career) });
    const sim = st._sim; const G = sim.side; const td = trackDataFor(G.track);
    const half = G.spec.carWidth / 2; const tyre = tyreOf(year);
    while (!st.finished) {
      stepOnce(st);
      for (let i = 0; i < sim.n; i += 1) {
        if (!sim.active[i] || sim.inPit[i] !== 0) continue;
        carSteps += 1;
        const k = Math.min(G.m - 1, ((sim.P[i] - Math.floor(sim.P[i])) * G.m) | 0);
        const l = sim.lat[i];
        const overK = Math.max(l - G.hiK[k], G.loK[k] - l);
        if (overK > 1e-6) { outK += 1; worstK = Math.max(worstK, overK); }
        const side = l > G.hi[k] + 1e-6 ? 1 : l < G.lo[k] - 1e-6 ? -1 : 0;
        if (!side) continue;
        beyond += 1;
        const fromSpline = side * (td.line[k] + l);
        const edge = side > 0 ? td.wr[k] : td.wl[k];
        const wheelInner = fromSpline - half + tyre; // the track-side wheel's outer face, from the spline
        worst = Math.max(worst, wheelInner - edge);
        if (wheelInner - edge > 1e-6) wheelOut += 1;
        if ((side > 0 ? G.hiK[k] : -G.loK[k]) <= (side > 0 ? G.hi[k] : -G.lo[k]) + 1e-9) noKerb += 1;
      }
    }
    passes += st.events.filter((e) => e.type === "pass").length;
    clamps += G.wheelClamps;
  }
  console.log(`${year} ${circuit}: ${n} races, reach ${kerbReachOf(year)} m; car-steps ${carSteps}, beyond the old room ${beyond} (${(beyond / carSteps * 100).toFixed(3)} %), off a kerb ${noKerb}; worst wheel face vs painted edge ${worst.toFixed(3)} m (≤ 0 = wheel inside), steps with the wheel out ${wheelOut}; steps outside the fight room ${outK} (worst ${worstK.toFixed(3)} m); final wheel clamps ${clamps}; passes/race ${(passes / n).toFixed(1)}`);
})();

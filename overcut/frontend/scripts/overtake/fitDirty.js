const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const physics = require(path.join(MANAGER, "data", "balance", "race-physics.json"));
const { fromQuickRace } = require(path.join(MANAGER, "engine", "sim"));
const { weekend, packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const { inCorner } = require(path.join(MANAGER, "engine", "sim", "trackTables"));
const { cornerRatioOf, downforceCutOf, dragCutOf, towStep } = require(path.join(MANAGER, "engine", "sim", "wakePhysics"));
const year = Number(process.argv[3] || 2024);
const circuits = (process.argv[4] || "bahrain,hungaroring,monza,catalunya,silverstone,suzuka").split(",");
(async () => {
  const context = await packContext();
  physics.duel.tactics.features.physicalWake = true;
  const tracks = [];
  for (const circuit of circuits) {
    try {
      const w = weekend({ year, circuit, seed: "fit", context });
      const sim = fromQuickRace(w.make(), { race: w.race })._sim;
      tracks.push({ circuit, sim });
    } catch (e) { console.log("skip", circuit, e.message); }
  }
  // Net lap cost at a constant time gap (d = gap·u, nose to tail = d − L), with a downforce row.
  const net = (sim, gap, row) => {
    const T = sim.tables; const W = sim.wakePhys; const M = T.M; const L = sim.side.spec.carLength;
    W.dv[0] = 0; let extra = 0;
    for (let pass = 0; pass < 2; pass += 1) for (let j = 0; j < M; j += 1) {
      const u = T.vRef[j]; const ds = (T.dOfTau[j + 1] - T.dOfTau[j]) * T.length; if (!(u > 0)) continue;
      const dt = ds / u; const d = Math.max(0, gap * u - L);
      const g = towStep(W, 0, dragCutOf(row, d, 1), dt, u, sim.fullBin[j] === 1);
      const corner = inCorner(T, (T.dOfTau[j] + T.dOfTau[j + 1]) / 2);
      const r = corner ? cornerRatioOf(W.kappa[j], W.muq[j], W.mug[j], u, downforceCutOf(row, d, 1)) : 1;
      if (pass === 1) extra += dt / (r * (1 + g)) - dt;
    }
    return extra;
  };
  const base = tracks[0].sim.wakePhys.row;
  const show = (row, label) => console.log(label, tracks.map(({ circuit, sim }) => `${circuit} ${net(sim, 0.5, row).toFixed(2)}/${net(sim, 1.0, row).toFixed(2)}`).join(" "));
  show(base, `current ${year} ${JSON.stringify(base.downforce)}:`);
  if (process.argv[5] !== "fit") return;
  let best = null;
  for (const k0 of [0.3, 0.4, 0.5, 0.6, 0.8, 1.0, 1.2]) for (const lambdaM of [5, 8, 12, 16, 20, 25, 30, 40]) for (const max of [0.3, 0.4, 0.5, 0.6]) {
    const row = { ...base, downforce: { k0, lambdaM, max } };
    const r = tracks.map(({ circuit, sim }) => ({ circuit, h: net(sim, 0.5, row), o: net(sim, 1.0, row) }));
    const mean = (k) => r.reduce((s, x) => s + x[k], 0) / r.length;
    const hun = r.find((x) => x.circuit === "hungaroring"); const mon = r.find((x) => x.circuit === "monza");
    const err = (mean("h") - 0.61) ** 2 + (mean("o") - 0.49) ** 2 + (hun ? (Math.max(hun.h, hun.o) - 1.3) ** 2 : 0) + (mon ? (mon.o - 0) ** 2 * 0.5 : 0);
    if (!best || err < best.err) best = { err, row, r, mh: mean("h"), mo: mean("o") };
  }
  console.log(`best ${JSON.stringify(best.row.downforce)} err ${best.err.toFixed(3)} mean 0.5 s ${best.mh.toFixed(2)} / 1 s ${best.mo.toFixed(2)}: ${best.r.map((x) => `${x.circuit} ${x.h.toFixed(2)}/${x.o.toFixed(2)}`).join(" ")}`);
})();

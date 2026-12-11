// Traza de una sesión de clasificación tal como la dibuja la vista (QUALI-DRIVERS Q-SIM; RF-WKD-02, RF-SIM-01).
//
// Uso: node tools/assets/session_trace.mjs [--year 2024] [--round 0] [--car <id>] [--seconds 420] [--fps 60] [--csv f]
//
// Monta la carrera del año con el motor (career.js), abre la Q1 (sessionSim), deja que los rivales salgan solos y
// manda al primer coche del jugador a pista en t = 0 con su plan por defecto. Avanza la sesión al ritmo de la vista
// (advanceTo cada fotograma) y muestrea la pose que dibuja la vista (components/sessionClock.js sessionCarAt, como
// SessionLive.js; con --legacy, components/raceClock.js carAt, la de antes de Q-SIM, // SessionLive.js) del coche elegido: cuota de vuelta, metros de vuelta, velocidad (m/s, diferencia de posiciones),
// si está en la calle de boxes, la fase del motor (carStatus.runPhase) y la velocidad de la traza física del motor
// en ese punto. Resume por fase: oscilación = cambios de signo de la aceleración por km (con la aceleración suavizada
// sobre 0,25 s), y la desviación media frente a la traza (mismo perfil, otra escala). Nada de esto toca el motor.
import "./engine_loader.mjs";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const mod = resolve(here, "../../overcut/frontend/src/modules");
const imp = (p) => import(pathToFileURL(resolve(mod, p)).href);

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const year = Number(flag("year", 2024));
const round = Number(flag("round", 0));
const seconds = Number(flag("seconds", 420));
const fps = Number(flag("fps", 60));

const { fallbackBootstrap } = await imp("overcutTrayectoria/data/fallbackBootstrap.js");
const { reference } = await imp("overcutManager/data/reference.js");
const { createCareer, createContext, runPractice, sessionOptions } = await imp("overcutManager/engine/career.js");
const { loadSeasonPack } = await imp("overcutManager/engine/packs/seasonPacks.js");
const { advanceTo, carStatus, command, createSession } = await imp("overcutManager/engine/sessionSim/index.js");
const { carAt, createContinuity } = await imp("overcutManager/components/raceClock.js");
// --legacy: the view as it drew sessions before Q-SIM (raceClock.carAt); else components/sessionClock.js.
const legacy = args.includes("--legacy");
const sessionCarAt = legacy ? null : (await imp("overcutManager/components/sessionClock.js")).sessionCarAt;
const LIVE_VIEW = (await imp("overcutManager/data/balance/live-view.json")).default;
const { timeShareAtDistance } = await imp("overcutManager/engine/trackGeometry.js");

const { pack } = await loadSeasonPack(year);
const context = createContext(fallbackBootstrap, reference, { [year]: pack });
const career = createCareer(context, { year, teamId: flag("team", "ferrari"), seed: flag("seed", "qsim") });
// --circuit <id>: the round of that circuit in the year (instead of --round).
const circuitFlag = flag("circuit", null);
career.round = circuitFlag ? career.world.races.findIndex((race) => race.circuitId === circuitFlag || race.circuit === circuitFlag) : round;
if (career.round < 0) throw new Error(`no ${circuitFlag} in ${year}`);
runPractice(career, {});
const options = { ...sessionOptions(career, "qualifying"), wetness: 0 };
const state = createSession(options);
const circuit = state.circuit;
const entrants = options.entrants;
const teamOrder = [...new Set(entrants.map((e) => e.teamId))];
const me = flag("car", entrants.find((e) => e.isUser).id);
const entrant = entrants.find((e) => e.id === me);
command(state, "sendOut", me, {});
const viewCar = () => {
  const car = state.cars.find((c) => c.id === me);
  return {
    id: me,
    history: car.history,
    garage: true,
    status: "session",
    boxSlot: teamOrder.indexOf(entrant.teamId) / Math.max(1, teamOrder.length - 1),
    garageBay: entrants.filter((e) => e.teamId === entrant.teamId).findIndex((e) => e.id === me),
    teamCount: teamOrder.length,
    garageBays: 2,
  };
};
const L = circuit.length;
const speedAt = (d) => {
  // The engine's reference trace (trackGeometry speed samples) at lap share d.
  const s = circuit.speed || circuit.samplesSpeed;
  if (!s) return null;
  const i = Math.min(s.length - 1, Math.max(0, Math.round(d * s.length) % s.length));
  return s[i];
};
const guard = args.includes("--guard") ? createContinuity({ circuit, lapRef: state.baseLap, config: LIVE_VIEW.continuity }) : null;
const lookahead = Number(flag("lookahead", 0));
const rows = [];
let prev = null;
for (let f = 0; f <= seconds * fps; f += 1) {
  const tau = f / fps;
  advanceTo(state, tau + lookahead);
  if (guard) guard.frame(tau, "live");
  const raw = legacy ? carAt(viewCar(), tau, circuit, state.baseLap) : sessionCarAt(state, viewCar(), tau, circuit);
  const pose = guard ? guard.pose(viewCar(), tau, raw) : raw;
  const st = carStatus(state, me, tau);
  const row = { t: tau, x: pose.x, y: pose.y, progress: pose.progress, inPit: Boolean(pose.inPit), garage: Boolean(pose.garage), phase: st?.runPhase ?? null };
  row.v = prev ? Math.hypot(pose.x - prev.x, pose.y - prev.y) * fps : 0;
  // The engine's own speed along the lap (lap metres per frame), without the drawing's geometry (poseAt's Catmull-Rom
  // between centreline points, the lateral): tells the engine's steps from the drawing's ripple.
  row.vd = prev && !pose.inPit && !prev.inPit ? Math.abs(pose.progress - prev.progress) * L * fps : row.v;
  row.d = ((pose.progress % 1) + 1) % 1;
  row.vRef = speedAt(row.d);
  rows.push(row);
  prev = row;
}
// By phase: the speed as drawn (position differences, 60 fps), the measure of engine/sessionSim/traceMetrics.js, and
// the ratio to the trace's speed at the same place.
const { speedMetrics } = await imp("overcutManager/engine/sessionSim/traceMetrics.js");
const byPhase = {};
rows.forEach((r, i) => {
  if (i === 0) return;
  const key = r.phase || "-";
  const b = (byPhase[key] ||= { v: [], ref: [], vMax: 0 });
  b.v.push(r.v);
  b.vMax = Math.max(b.vMax, r.v);
  if (r.vRef) b.ref.push(r.v / r.vRef);
});
const line = (label, m, extra = "") => `  ${label.padEnd(12)} ${Math.round(m.metres)} m  swings/km ${m.swingsPerKm.toFixed(1)}  brakings/km ${m.brakesPerKm.toFixed(2)}  steady ${(m.steadyShare * 100).toFixed(0)} %  |a| ${m.meanAbsAccel.toFixed(2)}  jumps ${m.jumps}${extra}`;
console.log(`${year} R${career.round} ${options.race.name} (${circuit.splineId || circuit.ref}), ${me}${legacy ? " [legacy view]" : ""}, L=${Math.round(L)} m, pit ${circuit.pit?.source} entry ${circuit.pit?.entry?.toFixed(3)} exit ${circuit.pit?.exit?.toFixed(3)}`);
const summary = {};
Object.entries(byPhase).forEach(([phase, b]) => {
  const m = speedMetrics(b.v, { dt: 1 / fps });
  const mean = b.ref.length ? b.ref.reduce((s, x) => s + x, 0) / b.ref.length : null;
  summary[phase] = { ...m, vMaxKmh: b.vMax * 3.6, vRefRatio: mean };
  console.log(line(phase, m, `  vmax ${(b.vMax * 3.6).toFixed(0)} km/h  v/vRef ${mean?.toFixed(3)}`));
});
// PISTA-FLUIDA PF-2 (RF-SIM-01, RF-WKD-03): the run into the timed lap. From the last corner (lapShape.pushFromOf: where
// the trace starts braking for the last apex) to the line the car should already be on the flying lap's trace; at the
// line the drawn speed should not step. `prep v/vRef` is the mean ratio over that stretch on the prep lap, `push v/vRef`
// the same stretch one lap later (the flying lap), `line step` the largest change of drawn speed over the 5 frames
// either side of the crossing into the timed lap (m/s), `kick` the largest |a| (m/s², 0,1 s centred) there.
{
  const { pushFromOf } = await imp("overcutManager/engine/sessionSim/lapShape.js");
  const from = pushFromOf ? pushFromOf(circuit) : null;
  if (from !== null) {
    const ratioOver = (phase) => {
      const r = rows.filter((row) => row.phase === phase && row.d >= from && row.vRef);
      return r.length ? r.reduce((s, row) => s + row.v / row.vRef, 0) / r.length : null;
    };
    const around = (key) => {
      let step = 0;
      let kick = 0;
      rows.forEach((row, i) => {
        if (i < 6 || i + 6 >= rows.length || row.phase !== "PUSH" || rows[i - 1].phase === "PUSH") return;
        for (let k = i - 5; k <= i + 5; k += 1) step = Math.max(step, Math.abs(rows[k][key] - rows[k - 1][key]));
        for (let k = i - 5; k <= i + 5; k += 1) kick = Math.max(kick, Math.abs(rows[k + 3][key] - rows[k - 3][key]) / (6 / fps));
      });
      return { step, kick };
    };
    const drawnLine = around("v");
    const engineLine = around("vd");
    summary.LINE = { pushFrom: from, prepRatio: ratioOver("PUSH_PREP"), pushRatio: ratioOver("PUSH"), lineStep: drawnLine.step, kick: drawnLine.kick, engineStep: engineLine.step, engineKick: engineLine.kick };
    console.log(`  LINE         push from d=${from.toFixed(3)}  prep v/vRef ${summary.LINE.prepRatio?.toFixed(3)}  push v/vRef ${summary.LINE.pushRatio?.toFixed(3)}  line step ${drawnLine.step.toFixed(2)} m/s  kick ${drawnLine.kick.toFixed(1)} m/s² (engine: ${engineLine.step.toFixed(2)} m/s, ${engineLine.kick.toFixed(1)} m/s²)`);
  }
}
// The race's step mode on the same weekend (RF-SIM-01): the same car's speed from the sim (sim.v, every step) on its
// laps 3-6, the same measure.
if (args.includes("--race")) {
  const { createWeekendRace, runQualifyingSession, currentRace } = await imp("overcutManager/engine/career.js");
  const { fromQuickRace, stepOnce: raceStep } = await imp("overcutManager/engine/sim/stepRace.js");
  runQualifyingSession(career, {});
  const quick = createWeekendRace(career);
  const race = fromQuickRace(quick, { race: currentRace(career) });
  const sim = race._sim;
  const i = race.cars.findIndex((c) => (c.id ?? c.driverId) === me);
  if (i < 0 || !sim) throw new Error(`step race: no car ${me} (${Object.keys(race).join(",")}; car keys ${Object.keys(race.cars?.[0] || {}).join(",")})`);
  const speeds = [];
  const dt = sim.dt ?? sim.balance?.step?.dt ?? 0.25;
  for (let k = 0; k < 20000 && !race.finished; k += 1) {
    raceStep(race);
    const lap = sim.laps[i];
    if (lap >= 2 && lap < 5 && !sim.inPit[i]) speeds.push(sim.v[i]);
    if (k % 400 === 0 && args.includes("--debug")) console.log("step", k, "lap", lap, "P", sim.P[i], "v", sim.v[i], "t", race.time ?? sim.t);
    if (lap >= 5) break;
  }
  const m = speedMetrics(speeds, { dt });
  summary.RACE = m;
  console.log(line("RACE (step)", m, `  vmax ${(Math.max(...speeds) * 3.6).toFixed(0)} km/h, dt ${dt}`));
}
const json = flag("json", null);
if (json) writeFileSync(json, JSON.stringify({ year, round: career.round, race: options.race.name, circuit: circuit.splineId || circuit.ref, legacy, summary }, null, 1));
const csv = flag("csv", null);
if (csv) writeFileSync(csv, ["t,phase,inPit,garage,d,v,vd,vRef", ...rows.map((r) => [r.t.toFixed(3), r.phase, r.inPit ? 1 : 0, r.garage ? 1 : 0, r.d.toFixed(5), r.v.toFixed(2), r.vd.toFixed(2), r.vRef?.toFixed?.(2) ?? ""].join(","))].join("\n"));

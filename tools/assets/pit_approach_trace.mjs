// Aproximación a la entrada de boxes en carrera tal como la conduce el motor por pasos (PISTA-FLUIDA PF-1, queja del
// usuario del 11/12/2026 23:42: «los coches que van a entrar en boxes hacen una trazada rara y forzada en las últimas
// curvas»). RF-SIM-12, RF-SIM-01, RF-3D-03.
//
// Uso: node tools/assets/pit_approach_trace.mjs [--year 2012] [--rounds 0,2,3] [--metres 800] [--csv carpeta]
//
// Monta la carrera del año (career.js), la pasa al motor por pasos (stepRace.fromQuickRace) y, en la vuelta 2, llama a
// boxes a un coche que va lejos de la entrada. Registra cada paso (0,25 s) de los últimos `metres` antes de la entrada:
// lateral respecto a la trazada (lat) y al eje (lat + línea), velocidad lateral, y la curvatura del camino dibujado
// (positionAt, la pose de la vista) frente a la de la trazada en el mismo sitio. Resume por circuito: metros en que el
// coche está a más de 1 m de la trazada dentro de las curvas (|curvatura de la trazada| > kappaCorner), la mayor
// velocidad lateral, el mayor exceso de curvatura del camino sobre la trazada y el salto lateral al entrar en la calle.
import "./engine_loader.mjs";
import { writeFileSync, mkdirSync } from "node:fs";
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
const year = Number(flag("year", 2012));
const rounds = flag("rounds", "0,2,3,6,8,12").split(",").map(Number);
const metres = Number(flag("metres", 800));
const csvDir = flag("csv", null);
const KAPPA_CORNER = 1 / 250; // m⁻¹: a corner (the racing line turning tighter than a 250 m radius)

const { fallbackBootstrap } = await imp("overcutTrayectoria/data/fallbackBootstrap.js");
const { reference } = await imp("overcutManager/data/reference.js");
const { createCareer, createContext, runPractice, runQualifyingSession, createWeekendRace, currentRace } = await imp("overcutManager/engine/career.js");
const { loadSeasonPack } = await imp("overcutManager/engine/packs/seasonPacks.js");
const { fromQuickRace, stepOnce, requestPit } = await imp("overcutManager/engine/sim/stepRace.js");
const { positionAt, lineAt } = await imp("overcutManager/engine/trackData.js");

const { pack } = await loadSeasonPack(year);
const context = createContext(fallbackBootstrap, reference, { [year]: pack });
const frac = (x) => x - Math.floor(x);
const out = [];
for (const round of rounds) {
  const career = createCareer(context, { year, teamId: flag("team", "ferrari"), seed: `pf1-approach-${round}` });
  career.round = round;
  runPractice(career, {});
  runQualifyingSession(career, {});
  const quick = createWeekendRace(career);
  const state = fromQuickRace(quick, { race: currentRace(career) });
  const sim = state._sim;
  const circuit = sim.side.track;
  const len = sim.tables.length;
  const entry = sim.lane.geo.entry;
  const toEntry = (k) => frac(entry - frac(sim.P[k])) * len;
  const lapSec = state.race.baseLap;
  while (!state.finished && sim.clock < lapSec * 1.3) stepOnce(state);
  const free = state.cars.map((c, k) => k).filter((k) => state.cars[k].status === "running" && sim.inPit[k] === 0 && toEntry(k) > (sim.lane.approach?.metres || 450) + 300);
  const i = free.find((k) => !(state.cars[k].plan.stops || []).some((s) => s <= sim.laps[k] + 2)) ?? free[0];
  requestPit(state, state.cars[i].id, null);
  const rows = [];
  let enteredGap = null;
  let last = null;
  while (!state.finished && sim.clock < lapSec * 4) {
    const wasIn = sim.inPit[i];
    stepOnce(state);
    if (wasIn === 0 && sim.inPit[i] !== 0) {
      enteredGap = last ? last.gapToEdge : null;
      break;
    }
    if (sim.inPit[i] !== 0) continue;
    const x = toEntry(i);
    if (x > metres) continue;
    const P = sim.P[i];
    const pose = positionAt(circuit, P, sim.lat[i]);
    const line = lineAt(circuit, P, 0);
    const edge = sim.side.pitSide > 0 ? sim.side.hi[Math.min(sim.side.m - 1, (frac(P) * sim.side.m) | 0)] : sim.side.lo[Math.min(sim.side.m - 1, (frac(P) * sim.side.m) | 0)];
    const row = { x, P, lat: sim.lat[i], axis: pose.axisOffset, x2: pose.x, y2: pose.y, h: pose.heading, lineOffset: line.offset, v: sim.v[i], gapToEdge: Math.abs(sim.lat[i] - edge), state: sim.latState[i], pitCall: sim.pitCall[i] };
    rows.push(row);
    last = row;
  }
  // Path curvature (heading change per metre along the drawn path) vs the racing line's at the same place.
  let inCornerOffM = 0;
  let maxLatRate = 0;
  let maxKappaExcess = 0;
  let maxLatInCorner = 0;
  let maxAxisRate = 0;
  for (let k = 1; k < rows.length - 1; k += 1) {
    const a = rows[k - 1];
    const b = rows[k];
    const c = rows[k + 1];
    const ds = Math.hypot(c.x2 - a.x2, c.y2 - a.y2) / 2 || 1;
    let dh = c.h - a.h;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    const kPath = dh / (2 * ds);
    const lineA = positionAt(circuit, a.P, 0);
    const lineC = positionAt(circuit, c.P, 0);
    let dl = lineC.heading - lineA.heading;
    while (dl > Math.PI) dl -= 2 * Math.PI;
    while (dl < -Math.PI) dl += 2 * Math.PI;
    const dsl = Math.hypot(lineC.x - lineA.x, lineC.y - lineA.y) || 1;
    const kLine = dl / dsl;
    maxKappaExcess = Math.max(maxKappaExcess, Math.abs(kPath - kLine));
    const dt = 0.25;
    maxLatRate = Math.max(maxLatRate, Math.abs(c.lat - a.lat) / (2 * dt));
    maxAxisRate = Math.max(maxAxisRate, Math.abs(c.axis - a.axis) / (2 * dt));
    if (Math.abs(kLine) > KAPPA_CORNER) {
      maxLatInCorner = Math.max(maxLatInCorner, Math.abs(b.lat));
      if (Math.abs(b.lat) > 1) inCornerOffM += Math.abs(a.x - b.x);
    }
  }
  const name = currentRace(career).name;
  const res = { year, round, race: name, circuit: circuit.splineId || circuit.ref, steps: rows.length, inCornerOffM: Math.round(inCornerOffM), maxLatInCornerM: +maxLatInCorner.toFixed(2), maxLatRateMps: +maxLatRate.toFixed(2), maxRoadLatRateMps: +maxAxisRate.toFixed(2), maxKappaExcess: +maxKappaExcess.toFixed(4), gapAtEntryM: enteredGap === null ? null : +enteredGap.toFixed(2) };
  out.push(res);
  console.log(JSON.stringify(res));
  if (csvDir) {
    mkdirSync(csvDir, { recursive: true });
    writeFileSync(resolve(csvDir, `approach-${year}-${round}.csv`), ["toEntry,lat,axis,lineOffset,v,gapToEdge,state", ...rows.map((r) => [r.x.toFixed(1), r.lat.toFixed(3), r.axis.toFixed(3), r.lineOffset.toFixed(3), r.v.toFixed(2), r.gapToEdge.toFixed(2), r.state].join(","))].join("\n"));
  }
}
const json = flag("json", null);
if (json) writeFileSync(json, JSON.stringify(out, null, 1));

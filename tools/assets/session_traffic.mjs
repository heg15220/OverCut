// Tráfico de una sesión tal como la dibuja la vista (PISTA-FLUIDA PF-2; RF-WKD-02, RF-SIM-07, RNF-05).
//
// Uso: node tools/assets/session_traffic.mjs [--year 2024] [--circuit bahrain] [--kind qualifying] [--seed s]
//        [--fps 10] [--modules <dir de src/modules>] [--json f]
//
// Monta el fin de semana (career.js), abre la sesión (sessionSim), pone en piloto automático los coches del jugador y
// avanza toda la sesión (todos los segmentos) al ritmo de la vista (advanceTo cada fotograma). En cada fotograma coloca
// a todos los coches en pista como Race3D: components/sessionClock.js sessionCarAt → three/racingLine.js onRacingLine →
// three/viewOverlap.js wakePullOuts (el apartarse falso de la repetición rápida, solo para poses sin `lateral`) - antes
// de la pasada de seguridad de la vista, que es lo que se quiere medir. Cuenta:
//   overlapFrames  pares de coches cuyas cajas de la era se meten una en otra (> toleranceMetres) por fotograma
//   overlaps       episodios distintos de eso (un par que se atraviesa)
//   passes         adelantamientos en pista (cambio de orden de un par a < 30 m) y, de ellos, `through`: los que pasan
//                  a menos del ancho del coche de centro a centro (uno atraviesa al otro)
//   impeding       estorbos del motor (state.events type impeding) por segmento; lifts y moves (PF-2)
//   badMoves       movimientos laterales del motor que empiezan en una zona de frenada o en una curva (deben ser 0)
// --modules: el mismo cálculo sobre otra copia del módulo (p. ej. la de antes, `git archive <commit>`).
import "./engine_loader.mjs";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const mod = resolve(flag("modules", resolve(here, "../../overcut/frontend/src/modules")));
const imp = (p) => import(pathToFileURL(resolve(mod, p)).href);
const year = Number(flag("year", 2024));
const kind = flag("kind", "qualifying");
const fps = Number(flag("fps", 10));
const circuitId = flag("circuit", "bahrain");

const { fallbackBootstrap } = await imp("overcutTrayectoria/data/fallbackBootstrap.js");
const { reference } = await imp("overcutManager/data/reference.js");
const { createCareer, createContext, runPractice, sessionOptions } = await imp("overcutManager/engine/career.js");
const { loadSeasonPack } = await imp("overcutManager/engine/packs/seasonPacks.js");
const { advanceTo, command, createSession, nextSegment } = await imp("overcutManager/engine/sessionSim/index.js");
const { sessionCarAt } = await imp("overcutManager/components/sessionClock.js");
const { onRacingLine } = await imp("overcutManager/three/racingLine.js");
const { boxPenetration, boxSpecFor, wakePullOuts } = await imp("overcutManager/three/viewOverlap.js");
const gps = await imp("overcutManager/engine/sessionSim/trafficGps.js").catch(() => null);

const { pack } = await loadSeasonPack(year);
const context = createContext(fallbackBootstrap, reference, { [year]: pack });
const career = createCareer(context, { year, teamId: flag("team", "ferrari"), seed: flag("seed", "pf2") });
career.round = career.world.races.findIndex((race) => race.circuitId === circuitId || race.circuit === circuitId);
if (career.round < 0) throw new Error(`no ${circuitId} in ${year}`);
runPractice(career, {});
const options = { ...sessionOptions(career, kind), wetness: 0 };
const state = createSession(options);
const circuit = state.circuit;
const L = circuit.length;
const entrants = options.entrants;
const teams = [...new Set(entrants.map((e) => e.teamId))];
const view = entrants.map((e) => ({ id: e.id, boxSlot: teams.indexOf(e.teamId) / Math.max(1, teams.length - 1), garageBay: entrants.filter((x) => x.teamId === e.teamId).findIndex((x) => x.id === e.id), garage: true }));
const box = boxSpecFor(year);
const frac = (x) => x - Math.floor(x);

const out = { year, circuitId, kind, segments: [] };
for (let segment = 0; segment < state.segments.length; segment += 1) {
  if (segment > 0) nextSegment(state);
  state.cars.forEach((car) => {
    if (car.isUser && !car.eliminated) command(state, "autopilot", car.id);
  });
  const seg = { name: state.segments[state.segment].name, frames: 0, overlapFrames: 0, overlaps: 0, passes: 0, through: 0, minAcross: Infinity };
  const touching = new Set();
  const order = new Map();
  let tau = 0;
  for (let guard = 0; guard < 4e5 && !state.over; guard += 1) {
    tau += 1 / fps;
    advanceTo(state, tau);
    if (state.over) break;
    const items = view
      .filter((car) => !state.cars.find((c) => c.id === car.id).eliminated)
      .map((car) => ({ car, pose: onRacingLine(circuit, sessionCarAt(state, car, tau, circuit)) }))
      .filter((item) => !item.pose.inPit && !item.pose.garage && !item.pose.stopped);
    const ordered = items.map((item) => ({ ...item, metres: item.pose.progress * L })).sort((a, b) => b.metres - a.metres);
    const pull = wakePullOuts(ordered);
    const drawn = ordered.map((item) => {
      const lat = pull.get(item.car.id) ?? 0;
      return { id: item.car.id, x: item.pose.x - Math.sin(item.pose.heading) * lat, z: item.pose.y + Math.cos(item.pose.heading) * lat, heading: item.pose.heading, along: frac(item.pose.progress) * L, axis: (item.pose.lineOffset ?? 0) + (item.pose.lateral ?? 0) + lat };
    });
    seg.frames += 1;
    for (let i = 0; i < drawn.length; i += 1) {
      for (let j = i + 1; j < drawn.length; j += 1) {
        const a = drawn[i];
        const b = drawn[j];
        let gap = a.along - b.along;
        if (gap > L / 2) gap -= L;
        if (gap < -L / 2) gap += L;
        const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
        const sign = Math.sign(a.id < b.id ? gap : -gap);
        if (Math.abs(gap) < 30) {
          const was = order.get(key);
          if (was !== undefined && was !== sign && sign !== 0) {
            seg.passes += 1;
            const across = Math.abs(a.axis - b.axis);
            seg.minAcross = Math.min(seg.minAcross, across);
            if (across < box.width) {
              seg.through += 1;
              if (args.includes("--debug")) {
                const { carStatus } = await import(pathToFileURL(resolve(mod, "overcutManager/engine/sessionSim/index.js")).href);
                const sa = carStatus(state, a.id, tau);
                const sb = carStatus(state, b.id, tau);
                console.log(`  through t=${tau.toFixed(1)} d=${(a.along / L).toFixed(3)} ${a.id.split("-").pop()} ${sa.runPhase}/${sa.record?.kind} lat ${a.axis.toFixed(2)} vs ${b.id.split("-").pop()} ${sb.runPhase}/${sb.record?.kind} lat ${b.axis.toFixed(2)}`);
              }
            }
          }
        }
        order.set(key, sign);
        if (Math.abs(gap) > box.length * 1.5) {
          touching.delete(key);
          continue;
        }
        const { depth } = boxPenetration({ x: a.x, z: a.z, heading: a.heading }, { x: b.x, z: b.z, heading: b.heading }, box.width, box.length);
        if (depth > box.tolerance) {
          seg.overlapFrames += 1;
          if (!touching.has(key)) seg.overlaps += 1;
          touching.add(key);
        } else touching.delete(key);
      }
    }
  }
  const events = state.events.filter((e) => e.segment === state.segment);
  seg.impeding = events.filter((e) => e.type === "impeding").length;
  seg.impedingAbandon = events.filter((e) => e.type === "impeding" && e.outcome === "abandon").length;
  seg.noted = events.filter((e) => e.type === "impeding" && e.noted).length;
  seg.noRoom = events.filter((e) => e.type === "impeding" && e.cause === "noRoom").length;
  if (args.includes("--debug")) events.filter((e) => e.type === "impeding").forEach((e) => console.log(`  impeding t=${e.t} ${e.carId} → ${e.victimId} ${e.cause} ${e.outcome} ${e.lossSec}`));
  seg.lifts = state.cars.reduce((sum, car) => sum + car.history.reduce((s, r) => s + (r.lifts?.length || 0), 0), 0);
  seg.moves = state.cars.reduce((sum, car) => sum + (car.lat || []).filter((m) => Math.abs(m.to - m.from) > 0.05).length, 0);
  if (gps) {
    // Moves of the engine that start inside a braking zone or a corner (the GPS never starts one there).
    const zones = gps.moveZonesOf(circuit);
    const { sessionPlaceAt } = await imp("overcutManager/engine/sessionSim/index.js");
    seg.badMoves = 0;
    state.cars.forEach((car) => {
      (car.lat || []).forEach((m) => {
        if (Math.abs(m.to - m.from) <= 0.05) return;
        const place = sessionPlaceAt(state, car.id, m.at + 1e-6);
        if (place?.where === "track" && !gps.mayMoveAt(zones, frac(place.d))) seg.badMoves += 1;
      });
    });
  }
  seg.minAcross = Number.isFinite(seg.minAcross) ? Math.round(seg.minAcross * 100) / 100 : null;
  out.segments.push(seg);
  console.log(`${year} ${circuitId} ${kind} ${seg.name}: frames ${seg.frames}, overlap frames ${seg.overlapFrames} (${seg.overlaps} episodes), passes ${seg.passes} (through ${seg.through}, min across ${seg.minAcross} m), impeding ${seg.impeding} (no room ${seg.noRoom}, abandon ${seg.impedingAbandon}, noted ${seg.noted}), lifts ${seg.lifts}, moves ${seg.moves}${seg.badMoves !== undefined ? `, moves in braking/corner ${seg.badMoves}` : ""}`);
}
const json = flag("json", null);
if (json) writeFileSync(json, JSON.stringify(out, null, 1));

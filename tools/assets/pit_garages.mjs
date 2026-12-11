// Garajes de boxes medidos en la malla (PISTA-FLUIDA PF-1 b; RF-3D-03, RF-3D-05, RF-WKD-02, RNF-07).
//
// Uso:
//   node tools/assets/pit_garages.mjs --dump <calles.json> [--only <regex>]
//   node tools/assets/pit_garages.mjs --build <garajes-medidos.json> [--out <data/pit-garages.json>]
//
// --dump escribe, por cada circuito GLB con calle de boxes, la calle que dibuja la vista (three/pitLanePose.js
// pitViewLaneOf, metros del motor) a lo largo de los boxes con margen, para tools/assets/blender/measure_garages.py.
// --build convierte la medida de Blender en data/pit-garages.json (generado, versionado; lo lee
// three/pitGarages.js): por circuito la fachada de los garajes (metros desde la línea de la calle hacia los garajes) y
// cada garaje abierto con su tramo libre para un coche (metros del motor a lo largo de la calle) y su fondo libre.
// La huella (`laneTotal`) dice con qué calle se midió: si la calle cambia, three/pitGarages.js no usa la medida.
import "./engine_loader.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const engine = resolve(here, "../../overcut/frontend/src/modules/overcutManager");
const imp = (p) => import(pathToFileURL(resolve(engine, p)).href);
const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : null;
};
const cache = process.env.OVERCUT_ASSETS_CACHE || resolve(here, ".cache");
const LIVE_VIEW = (await imp("data/balance/live-view.json")).default;
const G = LIVE_VIEW.garage;

if (flag("dump")) {
  const { circuitFor } = await imp("engine/venue.js");
  const { laneGeometry } = await imp("engine/sim/pitLane.js");
  const { pitViewLaneOf, pitViewPoseAt } = await imp("three/pitLanePose.js");
  const splines = (await imp("data/splines.json")).default.splines;
  const only = flag("only") ? new RegExp(flag("only")) : null;
  const out = {};
  for (const [id, spline] of Object.entries(splines)) {
    if (only && !only.test(id)) continue;
    const circuit = circuitFor({ layoutId: spline.layoutId }, spline.validFrom);
    // The drawn lane without its shift off the walls (the walls are what is being measured).
    const lane = pitViewLaneOf(circuit, undefined, { room: false });
    if (!lane) continue;
    const geo = laneGeometry(circuit);
    const garageFrom = Math.max(0, Math.floor(geo.slotFrom - G.measureMarginM));
    const garageTo = Math.min(Math.floor(lane.total), Math.ceil(geo.slotTo + G.measureMarginM));
    const pts = [];
    for (let s = 0; s <= Math.floor(lane.total); s += 1) {
      const p = pitViewPoseAt(circuit, s, lane);
      pts.push([s, Math.round(p.x * 1000) / 1000, Math.round(p.y * 1000) / 1000, Math.round(p.heading * 1e5) / 1e5]);
    }
    out[id] = { glb: resolve(cache, "out/circuits", `${id}.glb`), side: lane.side, lane: pts, garageFrom, garageTo, print: Math.round(lane.total * 100) / 100, source: circuit.pit.source };
  }
  writeFileSync(flag("dump"), JSON.stringify(out));
  console.log(`calles: ${Object.keys(out).length}`);
}

if (flag("build")) {
  const measured = JSON.parse(readFileSync(flag("build"), "utf8"));
  const circuits = {};
  let reach = null;
  for (const [id, m] of Object.entries(measured)) {
    reach = m.roomReachM ?? reach;
    const room = (arr) => arr.map((v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null));
    const rooms = { roomFromS: m.fromS, roomTrack: room(m.roomTrack || []), roomGarage: room(m.roomGarage || []) };
    if (!Number.isFinite(m.facadeM)) {
      circuits[id] = { side: m.side, facadeM: null, laneTotal: m.print, openings: [], ...rooms };
      continue;
    }
    const openings = [];
    m.openings.forEach((o) => {
      // The car-clear stretch of the opening: the metres whose clear depth takes a car (nose out) and its margins.
      const need = G.frontInsetM + G.carLengthM + G.backMarginM;
      let best = null;
      let run = null;
      o.clear.forEach((c, k) => {
        if (c >= need) {
          if (!run) run = { a: k, b: k, depth: c };
          else {
            run.b = k;
            run.depth = Math.min(run.depth, c);
          }
          if (!best || run.b - run.a > best.b - best.a) best = { ...run };
        } else run = null;
      });
      if (!best) return;
      openings.push({ fromS: o.fromS + best.a, toS: o.fromS + best.b, depthM: Math.round(best.depth * 100) / 100, wallFromS: o.fromS, wallToS: o.toS });
    });
    circuits[id] = { side: m.side, facadeM: m.facadeM, laneTotal: m.print, openings, ...rooms };
  }
  const out = {
    $comment: "GENERADO por tools/assets/pit_garages.mjs --build (PISTA-FLUIDA PF-1 b; RF-3D-03, RF-3D-05, RF-WKD-02, RNF-07) desde la medida de la malla de cada circuito (tools/assets/blender/measure_garages.py: rayos horizontales desde la línea de la calle que dibuja la vista hacia los garajes). No se edita a mano. facadeM: distancia de la línea de la calle a la fachada de los garajes (percentil 25 del primer obstáculo); openings: garajes abiertos, en metros del motor a lo largo de la calle (fromS..toS: el tramo con fondo libre para un coche de morro a la calle; wallFromS..wallToS: la abertura entera) y depthM, el fondo libre mínimo desde la fachada en ese tramo. roomTrack / roomGarage: el sitio libre (m, hasta roomReachM) a la altura de un coche desde la línea de la calle hacia la pista y hacia los garajes, un valor por metro desde roomFromS (lo lee three/pitLanePose.js laneRoomOf para apartar la calle dibujada y sus carriles de los muros). laneTotal: longitud de la calle medida (si la calle cambia, three/pitGarages.js no usa la medida). Lo lee three/pitGarages.js.",
    version: 1,
    laneTolM: G.laneTolM,
    roomReachM: reach,
    circuits,
  };
  const target = flag("out") || resolve(engine, "data/pit-garages.json");
  writeFileSync(target, `${JSON.stringify(out, null, 1)}\n`);
  console.log(Object.entries(circuits).map(([id, c]) => `${id}: fachada ${c.facadeM} m, ${c.openings.length} garajes`).join("\n"));
}

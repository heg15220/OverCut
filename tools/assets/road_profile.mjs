// Perfil transversal de la calzada de cada circuito calibrado, medido en su malla GLB (RF-3D-03, RF-3D-05,
// criterio 7.2; docs/manager/validation/circuits/grid-height.md).
//
//   node tools/assets/road_profile.mjs [--only <splineId>] [--check]
//
// La vista ponía cada coche a la altura de la spline en el EJE de la pista, pero la trazada va hasta 7 m a un lado
// y la calzada tiene peralte y bombeo (Shanghái T1-T2: 12 %; 0,3-0,7 m de rueda metida en el asfalto). Para cada
// punto i del circuito del motor (engine/venue.js circuitFor: el mismo índice que wl/wr/line de data/splines.json)
// se lanzan rayos verticales contra la malla (tools/assets/road_surface.mjs) en el eje y a `acrossM` metros a cada
// lado (+ = derecha del sentido de carrera, el de engine/trackData.js), siguiendo la superficie desde el eje hacia
// fuera: cada paso toma el impacto más cercano a la altura extrapolada del anterior (±`stepWindowM`), así un muro,
// un pórtico o un puente no cuentan, y solo dentro de la calzada que el motor conoce (wl/wr más el alcance del
// piano, engine/trackData.js lineAt; el primer desplazamiento pasado el borde aún se mide): más allá el perfil se
// queda plano (el muro de boxes junto a la recta de Monza no levanta coches). Lo que no se encuentra se rellena con el vecino; una mediana de
// `smoothPoints` puntos a lo largo quita los picos sueltos (calcomanías, objetos sobre el asfalto).
//
// Escribe data/circuits/<splineId>/road-profile.json (esquema engine/packs/schema/road-profile.schema.json):
// baseCm (altura del asfalto en el eje, cm) y deltaCm (altura en cada acrossM menos la del eje, cm, fila por
// punto), y el índice de carga diferida data/circuits/roadProfiles.js que lee three/Race3D.js. Parámetros en
// assets.config.json roadProfile (nada de números aquí). Solo vista: el motor no lo lee. --check no escribe.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import "./engine_loader.mjs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { indexMesh, surfaceNear } from "./road_surface.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const manager = resolve(root, "overcut/frontend/src/modules/overcutManager");
const publicDir = process.env.OVERCUT_PUBLIC_ASSETS ? resolve(process.env.OVERCUT_PUBLIC_ASSETS) : resolve(root, "overcut/frontend/public/manager-assets");
const load = (path) => import(pathToFileURL(resolve(manager, path)).href);
const { circuitFor } = await load("engine/venue.js");
const { heightSampler } = await load("three/assets/roadHeight.js");
const { trackDataFor } = await load("engine/trackData.js");
const { maxKerbReach } = await load("engine/trackKerbs.js");

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const check = args.includes("--check");

const config = JSON.parse(readFileSync(join(here, "assets.config.json"), "utf8"));
const P = config.roadProfile;
if (!P || !Array.isArray(P.acrossM) || !P.acrossM.includes(0)) throw new Error("assets.config.json roadProfile.acrossM (con 0) falta");
const splines = JSON.parse(readFileSync(join(manager, "data", "splines.json"), "utf8")).splines;
const outDir = join(manager, "data", "circuits");
const NOTE = "GENERADO por tools/assets/road_profile.mjs desde la malla GLB del circuito (RF-3D-03, RF-3D-05): no editar a mano. Esquema engine/packs/schema/road-profile.schema.json. Solo vista (three/assets/roadHeight.js roadSurfaceSampler).";

/** The engine's circuit for a spline (its last valid year that builds it). */
export const circuitOfSpline = (id, spline) => {
  for (let year = Math.min(spline.validTo, 2026); year >= spline.validFrom; year -= 1) {
    const c = circuitFor({ circuit: spline.layoutRef }, year);
    if (c.splineId === id) return c;
  }
  return null;
};

const median = (values) => {
  const s = values.filter((v) => v !== null).sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : null;
};

const across = P.acrossM;
const zero = across.indexOf(0);
let differs = 0;
for (const [id, spline] of Object.entries(splines)) {
  if (only && id !== only) continue;
  const glb = join(publicDir, "circuits", `${id}.glb`);
  const full = join(publicDir, "splines", `${id}.json`);
  if (!existsSync(glb) || !existsSync(full)) {
    console.warn(`${id}: sin GLB o spline completa en ${publicDir}; se salta`);
    continue;
  }
  const circuit = circuitOfSpline(id, spline);
  if (!circuit) {
    console.warn(`${id}: ningún año lo construye; se salta`);
    continue;
  }
  const fullSpline = JSON.parse(readFileSync(full, "utf8"));
  // RF-3D-03/05 §7.2. Yeongam contains two overlapping decks. The
  // spline switches to the lower layer near the grid. Follow the continuous
  // upper asphalt in this batch alone, excluding gantries and buildings.
  const upper = id === "yeongam-1";
  const mesh = await indexMesh(glb, fullSpline.points, Math.max(...across.map(Math.abs)) + 10);
  const deck = upper ? await indexMesh(glb, fullSpline.points, 5, null, "Object_13") : null;
  const heightAt = heightSampler(fullSpline, circuit);
  const n = circuit.points.length;
  const k = across.length;
  const raw = Array.from({ length: n }, () => new Array(k).fill(null));
  // Only the road a car can be drawn on (engine/trackData.js lineAt: the measured half widths plus the widest kerb
  // reach): beyond it the profile is held flat, so a pit wall's top or a grass bank never lifts a car.
  const { wl, wr } = trackDataFor(circuit);
  const reach = maxKerbReach(undefined, true) ?? 0;
  let found = 0;
  let measured = 0;
  for (let i = 0; i < n; i += 1) {
    const { x, y } = circuit.points[i];
    const h = circuit.heading[i];
    const sx = -Math.sin(h);
    const sz = Math.cos(h);
    const ref = heightAt(circuit.dist[i] / circuit.length);
    const at = (o, guess, window) => surfaceNear(mesh, x + sx * o, y + sz * o, guess, window);
    const centre = deck ? Math.max(...deck.hits(x,y)) : at(0, ref, P.centreWindowM);
    if (upper && (!Number.isFinite(centre) || Math.abs(centre-ref)>2.6 ||
        (i && Math.abs(centre-raw[i-1][zero])>0.6))) throw Error("Review Yeongam road layer at "+i);
    raw[i][zero] = centre;
    for (const dir of [1, -1]) {
      let last = centre ?? ref;
      let slope = 0;
      for (let j = zero + dir; j >= 0 && j < k; j += dir) {
        // The first offset past the edge is still measured (the car's outer wheel can stand there); none beyond.
        if (dir > 0 ? across[j - dir] > wr[i] + reach : -across[j - dir] > wl[i] + reach) break;
        measured += 1;
        const step = across[j] - across[j - dir];
        const guess = last + slope * step;
        const hit = at(across[j], guess, P.stepWindowM);
        raw[i][j] = hit;
        if (hit !== null) {
          slope = (hit - last) / step;
          last = hit;
        } else last = guess;
      }
    }
    measured += 1;
    found += raw[i].filter((v) => v !== null).length;
  }
  // Holes: the centre from the spline; across, the nearest value inwards (flat beyond the last asphalt found).
  for (let i = 0; i < n; i += 1) {
    if (raw[i][zero] === null) raw[i][zero] = heightAt(circuit.dist[i] / circuit.length);
    for (const dir of [1, -1]) for (let j = zero + dir; j >= 0 && j < k; j += dir) if (raw[i][j] === null) raw[i][j] = raw[i][j - dir];
  }
  // Along: a running median per offset, of the height relative to the centre.
  const half = Math.floor(P.smoothPoints / 2);
  const baseCm = [];
  const deltaCm = [];
  const centreSmooth = raw.map((_, i) => median(Array.from({ length: 2 * half + 1 }, (__, q) => raw[(i + q - half + n) % n][zero])));
  for (let i = 0; i < n; i += 1) {
    baseCm.push(Math.round(centreSmooth[i] * 100));
    for (let j = 0; j < k; j += 1) {
      if (j === zero) {
        deltaCm.push(0);
        continue;
      }
      const d = median(Array.from({ length: 2 * half + 1 }, (__, q) => {
        const row = raw[(i + q - half + n) % n];
        return row[j] - row[zero];
      }));
      deltaCm.push(Math.round(d * 100));
    }
  }
  const body = { $comment: NOTE, generator: "road_profile.mjs v1", splineId: id, points: n, lengthM: Number(circuit.length.toFixed(1)), acrossM: across, coverage: Number((found / measured).toFixed(3)), baseCm, deltaCm };
  const text = `${JSON.stringify(body)}\n`;
  const file = join(outDir, id, "road-profile.json");
  const old = existsSync(file) ? readFileSync(file, "utf8") : null;
  if (check) {
    if (old !== text) {
      differs += 1;
      console.error(`${id}: difiere de lo generado`);
    }
    continue;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  console.log(`${id}: ${n} puntos × ${k}, cobertura ${(body.coverage * 100).toFixed(0)} %, ${(text.length / 1024).toFixed(0)} KB`);
}

if (!check) {
  const ids = readdirSync(outDir, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(outDir, e.name, "road-profile.json"))).map((e) => e.name).sort();
  const index = [
    "// Generado por tools/assets/road_profile.mjs: no editar a mano. Carga diferida (un trozo por circuito) del perfil",
    "// transversal de la calzada medido en la malla GLB (RF-3D-03, RF-3D-05): three/Race3D.js lo pide al cargar el circuito.",
    "const loaders = {",
    ...ids.map((sid) => `  "${sid}": () => import(/* webpackChunkName: "road-${sid}" */ "./${sid}/road-profile.json"),`),
    "};",
    "",
    "/** The loader of a circuit's road profile (a promise of the JSON module), or null when it has none. */",
    "export const roadProfileLoader = (splineId) => loaders[splineId] || null;",
    "",
    "export const roadProfileIds = Object.keys(loaders);",
    "",
  ];
  writeFileSync(join(outDir, "roadProfiles.js"), index.join("\n"));
}
if (check && differs) process.exit(1);

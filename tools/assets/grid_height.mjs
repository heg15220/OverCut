// Coches sobre el asfalto y parrilla en su sitio, medidos contra la malla GLB de cada circuito
// (RF-3D-03, RF-3D-05, criterio 7.2; docs/manager/validation/circuits/grid-height.md).
//
//   node tools/assets/grid_height.mjs [--only <splineId>] [--mode before|remap|after|contact] [--md <salida.md>] [--json <salida.json>]
//
// Para cada spline de data/splines.json con GLB en public/manager-assets/circuits:
//   1. Construye el circuito del motor (engine/venue.js circuitFor) y la altura de la vista con la misma función
//      que Race3D.js (three/assets/roadHeight.js: heightSampler sobre public/manager-assets/splines/<id>.json, y el
//      perfil transversal data/circuits/<id>/road-profile.json con roadSurfaceSampler y carOnRoad).
//   2. Coloca un coche donde lo dibuja la vista (engine/trackData.js positionAt sobre la trazada; gridSlotOf en la
//      parrilla), con su cabeceo por la pendiente, y lanza rayos verticales contra la malla en las cuatro ruedas
//      (origen del coche en el centro de la batalla, three/assets/assetCar.js levelFrom: ejes a ±wheelbaseM/2,
//      ruedas a ±halfTrackM; un coche moderno).
//   3. Hundimiento = altura del asfalto bajo la rueda − altura de su apoyo en la vista (> 0: la rueda se mete en
//      la pista). Asfalto = el impacto más cercano a la altura de la vista en ±`windowM` (un puente o un pórtico
//      encima no cuenta).
//   4. Parrilla: dónde pone el motor la pole y la línea de salida frente a lo medido en la malla
//      (assets.config.json review.grid), y de dónde sale la parrilla (malla, o por defecto tras la meta).
// Los GLB se leen con gltf-transform (Meshopt). Ningún número de balance: solo medida.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import "./engine_loader.mjs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { indexMesh, surfaceNear as surfaceAt } from "./road_surface.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const manager = resolve(root, "overcut/frontend/src/modules/overcutManager");
const publicDir = process.env.OVERCUT_PUBLIC_ASSETS ? resolve(process.env.OVERCUT_PUBLIC_ASSETS) : resolve(root, "overcut/frontend/public/manager-assets");
const load = (path) => import(pathToFileURL(resolve(manager, path)).href);
const { circuitFor } = await load("engine/venue.js");
const { positionAt, gridOf, gridSlotOf } = await load("engine/trackData.js");
const { poseAt } = await load("engine/trackGeometry.js");
const roadHeight = await load("three/assets/roadHeight.js");
const { axisOffsetOf, carOnRoad } = roadHeight;
const { tyreSurface, fitTyres } = await load("three/assets/tyreContact.js");

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const only = opt("--only");
const mdOut = opt("--md");
const jsonOut = opt("--json");
const mode = opt("--mode") || "contact";

const CAR = { wheelbaseM: 3.6, halfTrackM: 0.8 };
const spec = { front: CAR.wheelbaseM / 2, rear: -CAR.wheelbaseM / 2, frontHalf: CAR.halfTrackM, rearHalf: CAR.halfTrackM };
const WINDOW_M = 3;
const SLOTS = 24;
const SIDE_M = 2.5;

const splines = JSON.parse(readFileSync(join(manager, "data", "splines.json"), "utf8")).splines;
const config = JSON.parse(readFileSync(join(here, "assets.config.json"), "utf8"));
const reviewOf = (id) => config.circuits.find((c) => c.splineId === id)?.review || {};

const surfaceNear = (mesh, x, z, ref) => surfaceAt(mesh, x, z, ref, WINDOW_M);

const quantile = (values, q) => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1) + 0.5))];
};

/**
 * Sink of the four wheels of a car the view puts at distance share `P`, (x, z) heading `heading` (engine sense:
 * forward (cos h, sin h) in the plane, three.js z = engine y): its centre (middle of the wheelbase, assetCar.js
 * levelFrom) on the road as three/assets/roadHeight.js carOnRoad says (height, pitch, roll), the wheels
 * ±wheelbaseM/2 along and ±halfTrackM across.
 */
const view = (ctx, P, x, z, heading) => {
  const axis = axisOffsetOf(poseAt(ctx.circuit, P), x, z);
  const road = carOnRoad(ctx.surfaceAt, P, axis, ctx.length, { acrossM: CAR.halfTrackM });
  const offsets = [0, 0, 0, 0];
  const ground = ctx.support ? fitTyres(ctx.support.height, road, x, z, heading, spec, offsets) : road.y;
  const fx = Math.cos(heading);
  const fz = Math.sin(heading);
  const rx = -Math.sin(heading);
  const rz = Math.cos(heading);
  const out = [];
  for (const along of [-CAR.wheelbaseM / 2, CAR.wheelbaseM / 2])
    for (const side of [-CAR.halfTrackM, CAR.halfTrackM]) {
      const wx = x + fx * along + rx * side;
      const wz = z + fz * along + rz * side;
      const contact = ground + offsets[(along < 0 ? 2 : 0) + (side < 0 ? 0 : 1)] + along * Math.sin(road.pitch) + side * Math.sin(road.roll);
      const surface = surfaceNear(ctx.mesh, wx, wz, contact);
      if (surface !== null) out.push(surface - contact);
    }
  return out;
};

const stats = (values) => {
  const sinks = values.filter((v) => v !== null);
  const pos = sinks.map((v) => Math.max(0, v));
  return {
    samples: sinks.length,
    p95: quantile(pos, 0.95),
    max: pos.length ? Math.max(...pos) : null,
    float95: quantile(sinks.map((v) => Math.max(0, -v)), 0.95),
    over5cm: sinks.length ? sinks.filter((v) => v > 0.05).length / sinks.length : null,
  };
};

const rows = [];
for (const [id, spline] of Object.entries(splines)) {
  if (only && id !== only) continue;
  const file = join(publicDir, "circuits", `${id}.glb`);
  const full = join(publicDir, "splines", `${id}.json`);
  if (!existsSync(file) || !existsSync(full)) {
    console.warn(`${id}: sin GLB o spline completa en ${publicDir}`);
    continue;
  }
  let circuit = null;
  for (let year = Math.min(spline.validTo, 2026); year >= spline.validFrom && !circuit; year -= 1) {
    const c = circuitFor({ circuit: spline.layoutRef }, year);
    if (c.splineId === id) circuit = c;
  }
  if (!circuit) {
    console.warn(`${id}: ningún año lo construye`);
    continue;
  }
  const fullSpline = JSON.parse(readFileSync(full, "utf8"));
  const support = mode === "contact" ? tyreSurface(fullSpline.points) : null;
  const mesh = await indexMesh(file, fullSpline.points, 30, support);
  // --mode before: the view before this work (spline's own share, centreline height); remap: the engine's share
  // taken onto the spline; after (default): remap + the measured cross profile when the circuit has one.
  const heightAt = roadHeight.heightSampler(fullSpline, mode === "before" ? null : circuit);
  const profileFile = join(manager, "data", "circuits", id, "road-profile.json");
  const profile = ["after", "contact"].includes(mode) && existsSync(profileFile) ? JSON.parse(readFileSync(profileFile, "utf8")) : null;
  const sampler = profile ? roadHeight.roadSurfaceSampler(profile, circuit) : null;
  const surfaceAt = sampler || ((share) => heightAt(share));
  const ctx = { surfaceAt, length: circuit.length, mesh, circuit, support };
  const n = Math.round(circuit.length / 2);
  const line = [];
  const wheelErrors = [];
  const centre = [];
  const sides = [];
  const worst = [];
  for (let s = 0; s < n; s += 1) {
    const P = s / n;
    const at = positionAt(circuit, P, 0);
    const wheels = view(ctx, P, at.x, at.y, at.heading);
    wheelErrors.push(...wheels);
    const w = wheels.length ? Math.max(...wheels) : null;
    line.push(w);
    if (w !== null) worst.push({ P, m: (P * circuit.length).toFixed(0), sink: w });
    // The centreline itself: how far the view's height is from the asphalt under the spline.
    const c = poseAt(circuit, P);
    const cx = c.x;
    const cz = c.y;
    const surface = surfaceNear(mesh, cx, cz, surfaceAt(P, 0));
    centre.push(surface === null ? null : surface - surfaceAt(P, 0));
    for (const lat of [-SIDE_M, SIDE_M]) {
      const q = positionAt(circuit, P, lat);
      const ws = view(ctx, P, q.x, q.y, q.heading);
      sides.push(ws.length ? Math.max(...ws) : null);
    }
  }
  const grid = gridOf(circuit);
  const gridSinks = [];
  for (let k = 0; k < SLOTS; k += 1) {
    const slot = gridSlotOf(circuit, k, k + 1);
    const at = positionAt(circuit, slot.P, slot.lat);
    const ws = view(ctx, slot.P, at.x, at.y, at.heading);
    gridSinks.push(ws.length ? Math.max(...ws) : null);
  }
  const review = reviewOf(id).grid || {};
  const meshGrid = Number.isFinite(review.poleM) ? review : null;
  const poleCar = grid.poleM;
  const row = {
    id,
    lengthM: circuit.length,
    triangles: mesh.triangles,
    line: stats(line),
    // Keep both signs per tyre. The worst sink of four hides a floating opposite wheel.
    tyres: {
      samples: wheelErrors.length,
      floatOver5cm: wheelErrors.filter((e) => e < -0.05).length,
      sinkOver5cm: wheelErrors.filter((e) => e > 0.05).length,
      absP95: quantile(wheelErrors.map(Math.abs), 0.95),
    },
    sides: stats(sides),
    centre: stats(centre),
    grid: stats(gridSinks),
    gridSource: grid.source,
    gridStatus: meshGrid ? (review.use === false ? "medida, no usada" : "medida") : review.status || "sin revisar",
    poleCarM: Number(poleCar.toFixed(1)),
    poleCarMeshM: meshGrid ? Number((meshGrid.poleM - 2.9).toFixed(1)) : null,
    startLineM: Number(grid.startLineM.toFixed(1)),
    worst: worst.sort((a, b) => b.sink - a.sink).slice(0, 3).map((w) => `${w.m} m: ${w.sink.toFixed(2)}`),
  };
  rows.push(row);
  const f = (v) => (v === null || v === undefined ? "-" : v.toFixed(2));
  console.log(`${id}: línea p95 ${f(row.line.p95)} máx ${f(row.line.max)} | ±${SIDE_M} m p95 ${f(row.sides.p95)} máx ${f(row.sides.max)} | eje p95 ${f(row.centre.p95)} | parrilla máx ${f(row.grid.max)} (${row.gridSource}, ${row.gridStatus}) | peores ${row.worst.join("; ")}`);
}

if (jsonOut) writeFileSync(jsonOut, `${JSON.stringify(rows, null, 1)}\n`);
if (mdOut) {
  const f = (v) => (v === null || v === undefined ? "-" : v.toFixed(2));
  const pct = (v) => (v === null || v === undefined ? "-" : `${Math.round(v * 100)} %`);
  const lines = [
    `| Circuito | Línea p95 / máx (m) | > 5 cm | ±${SIDE_M} m p95 / máx | Eje p95 | Parrilla máx | Parrilla | Pole (m) | Salida (m) |`,
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map((r) => `| ${r.id} | ${f(r.line.p95)} / ${f(r.line.max)} | ${pct(r.line.over5cm)} | ${f(r.sides.p95)} / ${f(r.sides.max)} | ${f(r.centre.p95)} | ${f(r.grid.max)} | ${r.gridSource} (${r.gridStatus}) | ${r.poleCarM} | ${r.startLineM} |`),
  ];
  writeFileSync(mdOut, `${lines.join("\n")}\n`);
}

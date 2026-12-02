// Borde de la cabina junto a la cabeza del piloto de cada coche GLB (RF-3D-05, RF-3D-06, RNF-07; ADR-001).
//
// El piloto se sienta con la cabeza a una altura fija sobre este borde, según la época (data/balance/
// driver-figure.json seat.headAboveRimM; three/assets/helmets.js seatFor). Sin esta medida la cabeza salía del
// volante medido (ojo = centro del aro + cameras.json driverEye.fromWheel, más seat.headFromEye) y quedaba
// entre 3 y 22 cm demasiado alta: se veían la barbilla, el cuello y los hombros por encima del borde.
//
// Método (parámetros en assets.config.json cockpit): para cada coche del manifiesto (manager-assets.json) lee un
// LOD procesado (public/manager-assets, Meshopt) y, a la x de la cabeza del piloto (la de seatFor: el ojo del
// volante medido, o la cabeza procedural de la era si no hay medida) y a sampleDxM delante y detrás, lanza
// rectas horizontales de lado a lado cada stepM de altura. Una altura está "tapada" a un lado si la recta corta
// la carrocería entre sideM[0] y sideM[1] del eje. Las tapadas se agrupan en tramos (huecos de hasta
// bridgeSteps pasos se puentean: agujeros del modelo); el borde es la cima del tramo más alto de al menos
// minRunM (el halo o un retrovisor son tramos cortos por encima y no cuentan). Valor del coche: mediana de las
// seis muestras (3 x, 2 lados). Se excluyen los materiales del piloto propio del modelo (driver-figure.json
// glbDriverMeshes con hide) y los cristales (excludeMaterials, o BLEND con opacidad < minOpacity).
// assets.config.json cockpit.review: por id, rimM (corrige a mano, con note), headDxM (adelanta la cabeza
// sentada, en metros, y mide allí) o reject (sin medida).
//
// Escribe data/car-cockpit.json (esquema engine/packs/schema/car-cockpit.schema.json). Uso:
//   node tools/assets/cockpit_rims.mjs [--only <regex de id>]
// (o python tools/assets/build_assets.py cockpit). Repetir si cambian los GLB, car-steering.json,
// cameras.json driverEye o driver-figure.json seat.headFromEye (cambian la x medida).
import "./engine_loader.mjs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const MODULE = join(ROOT, "overcut/frontend/src/modules/overcutManager");
const CONFIG = JSON.parse(readFileSync(join(HERE, "assets.config.json"), "utf8"));
const CFG = CONFIG.cockpit;
const manifest = JSON.parse(readFileSync(join(ROOT, CONFIG.manifest), "utf8"));
const figure = JSON.parse(readFileSync(join(MODULE, "data/balance/driver-figure.json"), "utf8"));
const { steeringOf, driverEyeOf } = await import(new URL("../../overcut/frontend/src/modules/overcutManager/three/assets/steering.js", import.meta.url));
const { carSpec } = await import(new URL("../../overcut/frontend/src/modules/overcutManager/three/carBody.js", import.meta.url));

const args = process.argv.slice(2);
const only = args.includes("--only") ? new RegExp(args[args.indexOf("--only") + 1]) : null;
const excluded = new RegExp(CFG.excludeMaterials, "i");

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });

const round = (v) => Math.round(v * 1000) / 1000;
const baseName = (name) => (name || "").replace(/\.\d{3}$/, "");
const apply = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];

/** The car's triangles in the GLB frame (metres, Y up, nose to -Z, origin at the rear axle on the ground). */
async function trianglesOf(file, hidden) {
  const doc = await io.read(file);
  const tris = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const matrix = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const material = prim.getMaterial();
      const name = baseName(material?.getName());
      if (hidden.has(name) || excluded.test(name)) continue;
      if (material && material.getAlphaMode() === "BLEND" && material.getBaseColorFactor()[3] < CFG.minOpacity) continue;
      const position = prim.getAttribute("POSITION");
      const indices = prim.getIndices();
      const count = indices ? indices.getCount() : position.getCount();
      const at = (i) => apply(matrix, position.getElement(indices ? indices.getScalar(i) : i, []));
      for (let i = 0; i + 2 < count; i += 3) tris.push([at(i), at(i + 1), at(i + 2)]);
    }
  }
  return tris;
}

/** x of every crossing of the line {z = z0, y = y0} (GLB frame) with the triangles. */
function crossings(tris, z0, y0) {
  const xs = [];
  for (const [a, b, c] of tris) {
    const d = (b[2] - a[2]) * (c[1] - a[1]) - (c[2] - a[2]) * (b[1] - a[1]);
    if (Math.abs(d) < 1e-12) continue;
    const u = ((z0 - a[2]) * (c[1] - a[1]) - (c[2] - a[2]) * (y0 - a[1])) / d;
    const v = ((b[2] - a[2]) * (y0 - a[1]) - (z0 - a[2]) * (b[1] - a[1])) / d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    xs.push(a[0] + u * (b[0] - a[0]) + v * (c[0] - a[0]));
  }
  return xs;
}

/** Top of the highest solid run of bodywork on one side of the head at GLB z, or null. */
function rimAt(tris, z, side, headY) {
  const slice = tris.filter((t) => Math.min(t[0][2], t[1][2], t[2][2]) <= z && Math.max(t[0][2], t[1][2], t[2][2]) >= z);
  const runs = [];
  let run = null;
  let gap = 0;
  for (let y = CFG.fromM; y < headY + CFG.aboveHeadM; y += CFG.stepM) {
    const blocked = crossings(slice, z, y).some((x) => side * x >= CFG.sideM[0] && side * x <= CFG.sideM[1]);
    if (!blocked) {
      gap += 1;
      continue;
    }
    if (run && gap <= CFG.bridgeSteps) run[1] = y;
    else runs.push((run = [y, y]));
    gap = 0;
  }
  const solid = runs.filter(([from, to]) => to - from >= CFG.minRunM);
  return solid.length ? solid[solid.length - 1][1] : null;
}

/** Where seatFor puts the head before this measurement: [ahead, up] in the car frame (+X ahead, mid-wheelbase). */
function headOf(car) {
  const steering = steeringOf(car);
  const eye = steering ? driverEyeOf(steering, car.metrics.wheelbaseM) : null;
  if (!eye) return carSpec(car.season).head;
  return [eye[0] + figure.seat.headFromEye[0], eye[1] + figure.seat.headFromEye[1]];
}

const outPath = join(MODULE, "data/car-cockpit.json");
const previous = only && existsSync(outPath) ? JSON.parse(readFileSync(outPath, "utf8")).cars : {};
const cars = { ...previous };
const review = CFG.review || {};
for (const car of manifest.cars) {
  const id = `${car.season}-${car.teamRef}`;
  if (only && !only.test(id)) continue;
  const note = review[id] || {};
  if (note.reject) {
    cars[id] = { status: "fallback", reason: note.reject };
    continue;
  }
  // review headDxM: moves the seated head along the car (a measured wheel that leaves the head over the engine
  // cover or the dashboard); the rim is measured at the moved head.
  const seat = headOf(car);
  const head = [seat[0] + (note.headDxM || 0), seat[1]];
  const lod = car.lods[Math.min(CFG.lod, car.lods.length - 1)];
  const hidden = new Set((figure.glbDriverMeshes.cars[id]?.hide && figure.glbDriverMeshes.cars[id].materials) || []);
  const tris = await trianglesOf(join(ROOT, CONFIG.publicDir, lod.file), hidden);
  // Car frame x (ahead of mid-wheelbase) to GLB z (nose to -Z, origin at the rear axle).
  const zOf = (x) => -(x + car.metrics.wheelbaseM / 2);
  const samples = [];
  CFG.sampleDxM.forEach((dx) => [1, -1].forEach((side) => samples.push(rimAt(tris, zOf(head[0] + dx), side, head[1]))));
  const found = samples.filter((v) => v !== null).sort((a, b) => a - b);
  if (!found.length && note.rimM === undefined) {
    cars[id] = { status: "fallback", reason: "sin borde de cabina junto a la cabeza" };
    console.log(id, "sin medida");
    continue;
  }
  const measured = found.length ? found[Math.floor(found.length / 2)] : null;
  const entry = { status: "measured", rimM: round(note.rimM ?? measured), atXM: round(head[0]), samplesM: samples.map((v) => (v === null ? null : round(v))) };
  if (note.headDxM) entry.headDxM = note.headDxM;
  if (note.rimM !== undefined || note.headDxM) Object.assign(entry, { reviewed: true, measuredM: measured === null ? null : round(measured), note: note.note || "" });
  cars[id] = entry;
  console.log(id, JSON.stringify(entry));
}

const sorted = Object.fromEntries(Object.keys(cars).sort().map((id) => [id, cars[id]]));
const out = {
  $comment:
    "GENERADO por tools/assets/cockpit_rims.mjs (python tools/assets/build_assets.py cockpit): no editar a mano; las correcciones van en tools/assets/assets.config.json cockpit.review. RF-3D-05, RF-3D-06, RNF-07. rimM: altura (metros sobre el suelo, la Y del GLB normalizado y del coche de three/assets/assetCar.js) del borde de la cabina junto a la cabeza del piloto, medido a la x atXM del coche (+X adelante desde la mitad de la batalla; la x de la cabeza en three/assets/helmets.js seatFor) y a sampleDxM delante y detrás, a ambos lados (samplesM; mediana). three/assets/helmets.js seatFor pone el centro de la cabeza a driver-figure.json seat.headAboveRimM de la época por encima. status fallback: sin medida (reason); la cabeza sigue al volante medido o a la cabeza procedural de la era. Esquema: engine/packs/schema/car-cockpit.schema.json.",
  version: 1,
  method: { lod: CFG.lod, stepM: CFG.stepM, sideM: CFG.sideM, minRunM: CFG.minRunM, bridgeSteps: CFG.bridgeSteps, sampleDxM: CFG.sampleDxM },
  cars: sorted,
};
writeFileSync(outPath, `${JSON.stringify(out, null, 1)}\n`, "utf8");
console.log(`data/car-cockpit.json: ${Object.keys(sorted).length} coches`);

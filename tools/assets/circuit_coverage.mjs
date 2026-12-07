// Cobertura de circuitos reales por GP (RF-3D-01, RF-3D-02, RF-3D-03, criterio 7.2, SRS §6).
//
// Recorre todos los GP de todos los packs de temporada y dice, para cada uno, qué circuito y versión del trazado
// (layoutId de f1db) pide, qué spline le da el motor (venue.splineFor, la misma función que usa el juego), si hay
// GLB (manifiesto, public/manager-assets, caché procesada o descarga sin procesar) y, si no se usa, por qué.
//
//   node tools/assets/circuit_coverage.mjs [--json <salida>] [--gp]
//
// Sin --gp imprime la tabla resumida por versión del trazado; con --gp, una fila por GP. La caché se lee de
// OVERCUT_ASSETS_CACHE si está definida (desde un worktree, la del checkout principal).
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import "./engine_loader.mjs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const moduleDir = resolve(root, "overcut/frontend/src/modules/overcutManager");
const cache = process.env.OVERCUT_ASSETS_CACHE ? resolve(process.env.OVERCUT_ASSETS_CACHE) : resolve(here, ".cache");
const out = process.env.OVERCUT_ASSETS_OUT ? resolve(process.env.OVERCUT_ASSETS_OUT) : join(cache, "out");
const publicDir = resolve(root, "overcut/frontend/public/manager-assets");

const { splineFor } = await import(pathToFileURL(resolve(moduleDir, "engine/venue.js")).href);
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const manifest = read(resolve(moduleDir, "data/manager-assets.json"));
const config = read(resolve(here, "assets.config.json"));
const rawDirs = existsSync(join(cache, "raw")) ? readdirSync(join(cache, "raw")) : [];

const args = process.argv.slice(2);
const perGp = args.includes("--gp");
const jsonOut = args.includes("--json") ? args[args.indexOf("--json") + 1] : null;

const seasonsDir = resolve(moduleDir, "data/seasons");
const packs = readdirSync(seasonsDir).filter((f) => /^\d{4}\.json$/.test(f)).map((f) => read(join(seasonsDir, f)));

const configFor = (layoutId) => config.circuits.find((c) => c.layoutId === layoutId) || null;
const assetFor = (layoutId) => (manifest.circuits || []).find((c) => c.layoutId === layoutId) || null;

/** Por qué un GP no lleva GLB real (o "ok"). */
const reasonFor = (event, year, spline, asset, item) => {
  if (spline && asset) return asset.validFrom <= year && year <= asset.validTo ? "ok" : "ok (fuera de validFrom/validTo del manifiesto)";
  if (!item) return "sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md)";
  const sid = item.splineId;
  const review = item.review || {};
  const processed = existsSync(join(publicDir, "circuits", `${sid}.glb`));
  const aligned = existsSync(join(cache, "splines", `${sid}.json`));
  const downloaded = rawDirs.includes(item.release);
  if (!downloaded && !processed) return "GLB sin descargar";
  if (!aligned || !processed) return `sin procesar: ${review.note ? review.note.slice(0, 120) : "no hay spline extraída"}`;
  const data = read(join(cache, "splines", `${sid}.json`));
  const meets = data.deviation.maxM <= 2.0 && data.deviation.measuredShare >= 0.6;
  if (!meets && !review.approved) return `puerta 7.2: máx ${data.deviation.maxM} m en el ${Math.round(data.deviation.measuredShare * 100)} % y sin review.approved`;
  if (!asset) return "procesado y utilizable, pero falta regenerar manifiesto/splines";
  return "spline sin entrada en splines.json";
};

const rows = [];
for (const pack of packs) {
  const year = pack.year || pack.season;
  for (const event of pack.calendar || []) {
    const race = { layoutId: event.layoutId, name: event.name, circuit: event.circuitId };
    const spline = splineFor(race, year);
    const asset = spline ? (manifest.circuits || []).find((c) => c.splineId === spline.id) || null : null;
    const item = configFor(event.layoutId);
    rows.push({
      year, round: event.round, gp: event.name, circuitId: event.circuitId, layoutId: event.layoutId,
      spline: spline?.id || null, asset: asset?.file || null, riskRipped: asset ? asset.riskRipped : item ? null : undefined,
      configured: Boolean(item), reason: reasonFor(event, year, spline, asset || assetFor(event.layoutId), item),
    });
  }
}

const byLayout = new Map();
rows.forEach((row) => {
  const key = row.layoutId;
  if (!byLayout.has(key)) byLayout.set(key, { layoutId: key, circuitId: row.circuitId, years: [], reasons: new Set() });
  const entry = byLayout.get(key);
  entry.years.push(row.year);
  entry.reasons.add(row.reason);
});

const span = (years) => {
  const list = [...new Set(years)].sort((a, b) => a - b);
  const parts = [];
  let from = list[0];
  let prev = list[0];
  for (const y of list.slice(1).concat([null])) {
    if (y !== null && y === prev + 1) {
      prev = y;
      continue;
    }
    parts.push(from === prev ? `${from}` : `${from}-${prev}`);
    from = y;
    prev = y;
  }
  return parts.join(",");
};

if (perGp) {
  rows.forEach((r) => console.log(`${r.year}\t${r.round}\t${r.gp}\t${r.layoutId}\t${r.spline || "-"}\t${r.reason}`));
} else {
  const sorted = [...byLayout.values()].sort((a, b) => a.layoutId.localeCompare(b.layoutId, "en", { numeric: true }));
  console.log("| Trazado | GP | Años | Estado |");
  console.log("| --- | --- | --- | --- |");
  sorted.forEach((e) => console.log(`| ${e.layoutId} | ${e.years.length} | ${span(e.years)} | ${[...e.reasons].join("; ")} |`));
  const ok = rows.filter((r) => r.reason.startsWith("ok")).length;
  console.log(`\n${ok} de ${rows.length} GP con GLB real; ${sorted.filter((e) => [...e.reasons].some((x) => x.startsWith("ok"))).length} trazados.`);
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(rows, null, 1) + "\n");

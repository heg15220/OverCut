// Cada coche de la parrilla en su casilla pintada, medido en el mundo (start-procedure.md §2; RF-SIM-10, RF-3D-03,
// criterio 7.2).
//
//   node tools/assets/grid_slots.mjs [--slots 26] [--md <salida.md>] [--json <salida.json>]
//
// Para cada spline de data/splines.json con parrilla pintada (grid, medida con extract_grid.py y revisada en
// assets.config.json review.grid):
//   1. La casilla k pintada, en el mundo: su raya delantera a poleM − k·slotPitchM metros de la spline de 2 m
//      (public/manager-assets/splines/<id>.json, la misma en la que se midió), el centro del coche
//      race-sim.json grid.carToFrontLineM detrás, y a lo ancho la columna (poleColumnM las impares desde la pole,
//      otherColumnM las otras) sobre la normal de esa spline.
//   2. Dónde pone la vista el coche que sale k+1-ésimo: engine/trackData.js gridSlotOf + positionAt sobre el circuito
//      del motor (engine/venue.js circuitFor), como raceClock.js gridPose.
//   3. Error a lo largo y a lo ancho (sobre el rumbo de la casilla pintada) y el lado de la pole.
// Para la tabla de antes/después se ejecuta con el data/splines.json de antes en su sitio (el motor lo importa).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import "./engine_loader.mjs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const manager = resolve(root, "overcut/frontend/src/modules/overcutManager");
const publicDir = process.env.OVERCUT_PUBLIC_ASSETS ? resolve(process.env.OVERCUT_PUBLIC_ASSETS) : resolve(root, "overcut/frontend/public/manager-assets");
const load = (path) => import(pathToFileURL(resolve(manager, path)).href);
const { circuitFor } = await load("engine/venue.js");
const trackData = await load("engine/trackData.js");
const raceSim = JSON.parse(readFileSync(join(manager, "data", "balance", "race-sim.json"), "utf8"));

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const SLOTS = Number(opt("--slots") || raceSim.grid.fitSlots);
const splines = JSON.parse(readFileSync(join(manager, "data", "splines.json"), "utf8")).splines;
const tol = raceSim.grid.slotTolerance;

/** Point and right-hand normal at metre `m` of a 2 m spline (closed loop), in the engine plane (x, z). */
const along2m = (points) => {
  const p = points.map(([x, , z]) => ({ x, z }));
  const cum = [0];
  for (let i = 1; i <= p.length; i += 1) cum.push(cum[i - 1] + Math.hypot(p[i % p.length].x - p[i - 1].x, p[i % p.length].z - p[i - 1].z));
  const total = cum[p.length];
  return (m) => {
    const u = ((m % total) + total) % total;
    let lo = 0;
    let hi = p.length;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= u) lo = mid;
      else hi = mid;
    }
    const a = p[lo];
    const b = p[(lo + 1) % p.length];
    const f = (u - cum[lo]) / Math.max(1e-9, cum[lo + 1] - cum[lo]);
    // Heading over ±10 m (the points are every 2 m).
    const back = p[(lo - 5 + p.length) % p.length];
    const ahead = p[(lo + 6) % p.length];
    const h = Math.atan2(ahead.z - back.z, ahead.x - back.x);
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, h };
  };
};

const rows = [];
for (const [id, spline] of Object.entries(splines)) {
  const g = spline.grid;
  if (!g) continue;
  const full = join(publicDir, "splines", `${id}.json`);
  if (!existsSync(full)) {
    console.warn(`${id}: sin spline de 2 m en ${publicDir}`);
    continue;
  }
  let circuit = null;
  for (let year = Math.min(spline.validTo, 2026); year >= spline.validFrom && !circuit; year -= 1) {
    const c = circuitFor({ circuit: spline.layoutRef }, year);
    if (c.splineId === id) circuit = c;
  }
  if (!circuit) continue;
  const at = along2m(JSON.parse(readFileSync(full, "utf8")).points);
  const engineGrid = trackData.gridOf(circuit);
  let maxAlong = 0;
  let maxAcross = 0;
  let worst = null;
  const slots = [];
  for (let k = 0; k < SLOTS; k += 1) {
    const painted = at(g.poleM - k * g.slotPitchM - raceSim.grid.carToFrontLineM);
    const column = k % 2 === 0 ? g.poleColumnM : g.otherColumnM;
    const nx = -Math.sin(painted.h);
    const nz = Math.cos(painted.h);
    const px = painted.x + nx * column;
    const pz = painted.z + nz * column;
    const slot = trackData.gridSlotOf(circuit, k, k + 1);
    const drawn = trackData.positionAt(circuit, slot.P, slot.lat);
    const dx = drawn.x - px;
    const dz = drawn.y - pz;
    const alongErr = dx * Math.cos(painted.h) + dz * Math.sin(painted.h);
    const acrossErr = dx * nx + dz * nz;
    slots.push({ k, alongErr, acrossErr });
    if (Math.abs(alongErr) > maxAlong) maxAlong = Math.abs(alongErr);
    if (Math.abs(acrossErr) > Math.abs(maxAcross)) {
      maxAcross = acrossErr;
      worst = k;
    }
  }
  // Pole side: the pole's box is on the side of poleColumnM relative to the other column.
  const poleSidePainted = Math.sign(g.poleColumnM - g.otherColumnM);
  const d0 = slots[0];
  const d1 = slots[1];
  const sideDrawn = Math.sign((d0.acrossErr + g.poleColumnM) - (d1.acrossErr + g.otherColumnM));
  rows.push({ id, source: engineGrid.source, fit: Boolean(g.fit), maxAlong, maxAcross, worst, poleSide: poleSidePainted > 0 ? "derecha" : "izquierda", poleSideOk: sideDrawn === poleSidePainted, inside: slots.every((s) => Math.abs(s.alongErr) <= tol.alongM && Math.abs(s.acrossErr) <= tol.acrossM), slots });
}

const fmt = (v) => (v >= 0 ? "+" : "") + v.toFixed(2);
const md = [
  `| Spline | Parrilla | fit | Máx. a lo largo (m) | Máx. a lo ancho (m) | Casilla peor | Pole | Lado bien | ${SLOTS} casillas dentro (±${tol.alongM} / ±${tol.acrossM} m) |`,
  "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ...rows.map((r) => `| ${r.id} | ${r.source} | ${r.fit ? "sí" : "no"} | ${r.maxAlong.toFixed(2)} | ${fmt(r.maxAcross)} | ${r.worst + 1} | ${r.poleSide} | ${r.poleSideOk ? "sí" : "NO"} | ${r.inside ? "sí" : "NO"} |`),
].join("\n");
console.log(md);
if (opt("--md")) writeFileSync(opt("--md"), `${md}\n`);
if (opt("--json")) writeFileSync(opt("--json"), JSON.stringify(rows, null, 1));

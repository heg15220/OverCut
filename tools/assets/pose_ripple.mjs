// PISTA-FLUIDA PF-2 (RF-3D-03, RF-SIM-01): ripple of the drawn position along the lap. Samples
// engine/trackGeometry.js poseAt (and, with --line, three/racingLine.js onRacingLine) every `--step` metres and
// reports how far each step really moves the car against the step asked for: a pose read at an even rate of metres
// should move evenly, else a car at constant speed shakes on screen. Uso:
//   node tools/assets/pose_ripple.mjs --year 2024 --circuit shanghai [--step 1.4] [--line]
import "./engine_loader.mjs";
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
const step = Number(flag("step", 1.4));
const { fallbackBootstrap } = await imp("overcutTrayectoria/data/fallbackBootstrap.js");
const { reference } = await imp("overcutManager/data/reference.js");
const { createCareer, createContext, sessionOptions } = await imp("overcutManager/engine/career.js");
const { loadSeasonPack } = await imp("overcutManager/engine/packs/seasonPacks.js");
const { createSession } = await imp("overcutManager/engine/sessionSim/index.js");
const { poseAt } = await imp("overcutManager/engine/trackGeometry.js");
const { onRacingLine } = await imp("overcutManager/three/racingLine.js");
const { pack } = await loadSeasonPack(year);
const context = createContext(fallbackBootstrap, reference, { [year]: pack });
const career = createCareer(context, { year, teamId: "ferrari", seed: "ripple" });
const id = flag("circuit", "bahrain");
career.round = career.world.races.findIndex((race) => race.circuitId === id || race.circuit === id);
const circuit = createSession({ ...sessionOptions(career, "qualifying"), wetness: 0 }).circuit;
const L = circuit.length;
const line = args.includes("--line");
const at = (m) => {
  const share = (m / L) % 1;
  const pose = poseAt(circuit, share);
  return line ? onRacingLine(circuit, { ...pose, progress: share }) : pose;
};
const rows = [];
let prev = at(0);
for (let m = step; m <= L; m += step) {
  const p = at(m);
  rows.push({ m, ratio: Math.hypot(p.x - prev.x, p.y - prev.y) / step });
  prev = p;
}
// Ripple: each step against the mean of its ±10 neighbours (the line's own shortening in a corner is slow).
const dev = rows.map((r, i) => {
  const win = rows.slice(Math.max(0, i - 10), i + 11);
  return { m: r.m, d: r.ratio - win.reduce((s, x) => s + x.ratio, 0) / win.length };
});
const worst = [...dev].sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 5);
const rms = Math.sqrt(dev.reduce((s, x) => s + x.d * x.d, 0) / dev.length);
const nearLine = dev.filter((x) => x.m < 150 || x.m > L - 150);
console.log(`  near the line (±150 m): rms ${(Math.sqrt(nearLine.reduce((s, x) => s + x.d * x.d, 0) / Math.max(1, nearLine.length)) * 100).toFixed(2)} %, max ${(Math.max(...nearLine.map((x) => Math.abs(x.d))) * 100).toFixed(1)} %`);
console.log(`${year} ${id} (${circuit.splineId || circuit.ref}) L=${Math.round(L)} m, ${circuit.points.length} points${line ? ", racing line" : ""}: ripple rms ${(rms * 100).toFixed(2)} %, worst ${worst.map((w) => `${Math.round(w.m)} m ${(w.d * 100).toFixed(1)} %`).join(", ")}`);

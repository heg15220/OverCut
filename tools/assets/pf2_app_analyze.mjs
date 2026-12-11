// PISTA-FLUIDA PF-2 r3: what the app DREW, read back. Uso:
//   node tools/assets/pf2_app_analyze.mjs <draw.json> --year 2012 --circuit albert_park [--car <id>] [--csv f]
// <draw.json> is the `draw` (or the whole object with `draw`) saved from window.__ocDrawAll by
// overcut/frontend/scripts/playwright/hudPit.mjs (steps docs/manager/validation/pista-fluida/r3/steps-r3-*.json): per car,
// frames [tau, x, z, yaw, progress, lineOffset, lateral, inPit]. For each car on the road it reports, per lap seen whole
// (between two crossings of the line on the road):
//   lap         the drawn lap time (session seconds between the crossings)
//   v/vRef      the drawn speed (position differences) against the era's trace (circuit.speed) at the same place:
//               mean, and its spread on straights and in corners (a car that follows the trace keeps one ratio)
//   steps       frames whose drawn speed changes by more than 3 m/s from the last (a jump on screen)
//   |a|>40      frames with a drawn acceleration over 40 m/s² (0,1 s centred): lurches
//   yawErr      the drawn yaw against the direction the car moves (deg, p95) and the jumps of the yaw (deg per frame)
//   lat         the drawn distance from the racing line (lateral) and its per-frame changes
import "./engine_loader.mjs";
import { readFileSync, writeFileSync } from "node:fs";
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
const raw = JSON.parse(readFileSync(args[0], "utf8"));
const draw = raw.draw || raw;
const year = Number(flag("year", 2024));
const circuitId = flag("circuit", "bahrain");
const { fallbackBootstrap } = await imp("overcutTrayectoria/data/fallbackBootstrap.js");
const { reference } = await imp("overcutManager/data/reference.js");
const { createCareer, createContext, runPractice, sessionOptions } = await imp("overcutManager/engine/career.js");
const { loadSeasonPack } = await imp("overcutManager/engine/packs/seasonPacks.js");
const { createSession } = await imp("overcutManager/engine/sessionSim/index.js");
const { pack } = await loadSeasonPack(year);
const career = createCareer(createContext(fallbackBootstrap, reference, { [year]: pack }), { year, teamId: "ferrari", seed: "r3" });
career.round = career.world.races.findIndex((race) => race.circuitId === circuitId || race.circuit === circuitId);
if (career.round < 0) throw new Error(`no ${circuitId} in ${year}`);
runPractice(career, {});
const state = createSession({ ...sessionOptions(career, "qualifying"), wetness: 0 });
const circuit = state.circuit;
const L = circuit.length;
const V = circuit.speed;
const traceLap = (() => {
  let t = 0;
  for (let i = 1; i < circuit.dist.length; i += 1) t += (circuit.dist[i] - circuit.dist[i - 1]) / ((V[i - 1] + V[i % V.length]) / 2);
  return t;
})();
const vRefAt = (d) => V[Math.min(V.length - 1, Math.floor((((d % 1) + 1) % 1) * V.length))];
const cornerAt = (d) => (circuit.corners || []).some((c) => d >= c.from && d <= c.to);
const wrap = (a) => {
  let x = a;
  while (x > Math.PI) x -= 2 * Math.PI;
  while (x < -Math.PI) x += 2 * Math.PI;
  return x;
};
const pct = (xs, q) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sd = (xs) => {
  const m = mean(xs);
  return xs.length ? Math.sqrt(mean(xs.map((x) => (x - m) ** 2))) : null;
};
console.log(`${year} ${circuitId} (${circuit.splineId || circuit.ref}) L=${Math.round(L)} m, trace lap ${traceLap.toFixed(2)} s, base lap ${state.baseLap}`);
const only = flag("car", null);
const report = {};
const csvRows = [];
Object.entries(draw).forEach(([id, rows]) => {
  if (only && !id.includes(only)) return;
  if (!rows || rows.length < 200) return;
  // Speed per frame from the drawn positions (session time between frames).
  const f = rows.map(([tau, x, z, yaw, progress, lineOffset, lat, inPit, pitch, roll, steer, poseV]) => ({ tau, x, z, yaw, progress, lineOffset, lat, inPit, pitch: pitch ?? 0, roll: roll ?? 0, steer: steer ?? 0, poseV }));
  for (let k = 1; k < f.length; k += 1) {
    const a = f[k - 1];
    const b = f[k];
    const dt = b.tau - a.tau;
    b.dt = dt;
    b.v = dt > 1e-6 && !a.inPit && !b.inPit ? Math.hypot(b.x - a.x, b.z - a.z) / dt : null;
    b.dir = Math.atan2(b.z - a.z, b.x - a.x);
  }
  // Laps on the road: crossings of the line in the drawn progress.
  // Pieces on the road between crossings of the line (and the ends of the recording or of a pit stop): a whole lap
  // when it runs line to line (`whole`), else a part of one.
  const laps = [];
  for (let k = 1; k < f.length; k += 1) {
    const enter = !f[k].inPit && (f[k - 1].inPit || k === 1);
    const leave = f[k].inPit && !f[k - 1].inPit;
    if (enter || leave || (!f[k].inPit && Math.floor(f[k].progress) > Math.floor(f[k - 1].progress))) laps.push(k);
  }
  if (!f[f.length - 1].inPit) laps.push(f.length - 1);
  const out = { frames: f.length, laps: [] };
  for (let n = 1; n < laps.length; n += 1) {
    const a = laps[n - 1];
    const b = laps[n];
    const seg = f.slice(a, b + 1).filter((r) => r.v !== null && r.dt > 1e-6);
    if (seg.length < 100 || f.slice(a + 1, b).some((r) => r.inPit)) continue;
    const lapTime = f[b].tau - f[a].tau;
    const whole = Math.floor(f[b].progress) - Math.floor(f[a].progress) === 1 && Math.abs(((f[a].progress % 1) + 1) % 1) < 0.01;
    const ratio = seg.map((r) => ({ r: r.v / vRefAt(r.progress), corner: cornerAt(((r.progress % 1) + 1) % 1) }));
    const straight = ratio.filter((r) => !r.corner).map((r) => r.r);
    const corner = ratio.filter((r) => r.corner).map((r) => r.r);
    let steps = 0;
    let lurch = 0;
    const yawErr = [];
    const yawJump = [];
    const latJump = [];
    const bodyJump = { pitch: [], roll: [], steer: [] };
    const worst = [];
    for (let k = 1; k < seg.length; k += 1) {
      const dv = Math.abs(seg[k].v - seg[k - 1].v);
      if (dv > 3) {
        steps += 1;
        worst.push({ tau: +seg[k].tau.toFixed(2), d: +(((seg[k].progress % 1) + 1) % 1).toFixed(4), dv: +dv.toFixed(1), v: +seg[k].v.toFixed(1) });
      }
      if (k >= 3 && k + 3 < seg.length) {
        const acc = Math.abs(seg[k + 3].v - seg[k - 3].v) / Math.max(1e-6, seg[k + 3].tau - seg[k - 3].tau);
        if (acc > 40) lurch += 1;
      }
      if (seg[k].v > 5) yawErr.push(Math.abs(wrap(seg[k].yaw - seg[k].dir)) * (180 / Math.PI));
      yawJump.push(Math.abs(wrap(seg[k].yaw - seg[k - 1].yaw)) * (180 / Math.PI));
      latJump.push(Math.abs((seg[k].lat ?? 0) - (seg[k - 1].lat ?? 0)));
      ["pitch", "roll", "steer"].forEach((key) => bodyJump[key].push((Math.abs(seg[k][key] - seg[k - 1][key]) * 180) / Math.PI));
      if (args.includes("--csv")) csvRows.push([id, n, seg[k].tau.toFixed(3), (((seg[k].progress % 1) + 1) % 1).toFixed(5), seg[k].v.toFixed(2), vRefAt(seg[k].progress).toFixed(2), (seg[k].lineOffset ?? 0).toFixed(2), (seg[k].lat ?? 0).toFixed(2), (yawErr[yawErr.length - 1] ?? 0).toFixed(2)].join(","));
    }
    out.laps.push({
      whole,
      from: +f[a].tau.toFixed(1),
      d0: +(((f[a].progress % 1) + 1) % 1).toFixed(3),
      d1: +(((f[b].progress % 1) + 1) % 1).toFixed(3),
      lap: +lapTime.toFixed(3),
      vRatio: +mean(ratio.map((r) => r.r)).toFixed(3),
      sdStraight: +(sd(straight) ?? 0).toFixed(3),
      sdCorner: +(sd(corner) ?? 0).toFixed(3),
      minRatio: +pct(ratio.map((r) => r.r), 0.02).toFixed(3),
      steps,
      lurch,
      yawErrP95: +(pct(yawErr, 0.95) ?? 0).toFixed(2),
      yawJumpMax: +(Math.max(0, ...yawJump)).toFixed(2),
      latMax: +Math.max(0, ...seg.map((r) => Math.abs(r.lat ?? 0))).toFixed(2),
      latJumpMax: +Math.max(0, ...latJump).toFixed(3),
      vmaxKmh: Math.round(Math.max(...seg.map((r) => r.v)) * 3.6),
      engineV: seg.some((r) => Number.isFinite(r.poseV)),
      pitchJumpP99: +(pct(bodyJump.pitch, 0.99) ?? 0).toFixed(3),
      rollJumpP99: +(pct(bodyJump.roll, 0.99) ?? 0).toFixed(3),
      steerJumpP99: +(pct(bodyJump.steer, 0.99) ?? 0).toFixed(3),
      rollMax: +((Math.max(0, ...seg.map((r) => Math.abs(r.roll))) * 180) / Math.PI).toFixed(2),
      steerMax: +((Math.max(0, ...seg.map((r) => Math.abs(r.steer))) * 180) / Math.PI).toFixed(2),
      worst: worst.sort((x, y) => y.dv - x.dv).slice(0, 4),
    });
  }
  report[id] = out;
  out.laps.forEach((lap) => console.log(`${id.padEnd(20)} ${lap.whole ? "LAP " : "part"} t${lap.from} d${lap.d0}-${lap.d1} ${lap.lap.toFixed(2)}s  v/vRef ${lap.vRatio} (sd straight ${lap.sdStraight}, corner ${lap.sdCorner}, p2 ${lap.minRatio})  steps>3 ${lap.steps}  lurch ${lap.lurch}  yawErr p95 ${lap.yawErrP95}°  yaw jump ${lap.yawJumpMax}°  lat max ${lap.latMax} jump ${lap.latJumpMax}  vmax ${lap.vmaxKmh}  engineV ${lap.engineV}  body p99/frame pitch ${lap.pitchJumpP99}° roll ${lap.rollJumpP99}° steer ${lap.steerJumpP99}° (roll max ${lap.rollMax}°, steer max ${lap.steerMax}°)  worst ${JSON.stringify(lap.worst)}`));
});
const json = flag("json", null);
if (json) writeFileSync(json, JSON.stringify({ year, circuitId, traceLap, baseLap: state.baseLap, report }, null, 1));
const csv = flag("csv", null);
if (csv) writeFileSync(csv, ["id,lap,tau,d,v,vRef,lineOffset,lat,yawErr", ...csvRows].join("\n"));

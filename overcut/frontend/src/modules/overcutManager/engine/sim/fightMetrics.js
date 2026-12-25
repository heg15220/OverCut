/**
 * OVERTAKE-AI §5.4.3 / §10.7 (petición del usuario del 08/12/2026: movimientos forzados, paralelos que se entrecortan y
 * zigzag; RF-SIM-07, RF-3D-04, RNF-07): how smooth the fights of a step race look, measured on the engine's own state
 * after each step - the bench of lateral.smooth.limits (lateral.smooth.test.js) and of scripts/overtake/fights.js.
 *
 *   jerkP95        p95 of the lateral jerk (m/s³) of the cars in a fight (lateral.js inFight), on the lateral offset;
 *   zigzagsPerMin  zig-zags per minute of fight: two turning points of the car's place across the road (racing line +
 *                  lateral, 0.25 m hysteresis) less than zigSec apart - the road's frame, so a car holding its lane while
 *                  the racing line sweeps under it does not count, and one following the line's own swing does;
 *   turnsPerMin    those turning points per minute (any spacing);
 *   targetFlipsPerMin  the target's place across the road turning back by more than flipMetres within flipSec;
 *   alongside      two cars side by side (within a length along, a width apart): seconds, share of steps one of them
 *                  was held, and reversals per second of their relative speed (beyond relMps each way) - one surging,
 *                  then the other, the "tirones" of a parallel.
 *   hardPerMin     steps whose path in the world bends more than hardMps2 beyond the racing line's own at that place, and
 *   snapsPerMin    those bends changing sign by more than snapMps2 (§5.4.4): what the eye sees as sliding and weaving.
 *                  Free of any lane reference: only the drawn path and the racing line's; above pathMinMps.
 * Steps under a safety car or a red flag, and before the leader's lap `fromLap`, are left out. Reads only; no draw.
 */

import { lineStation, positionAt } from "../trackData";
import { inFight, smoothedLine } from "./lateral";

const frac = (x) => x - Math.floor(x);

const DEFAULTS = { fromLap: 2, zigSec: 1.5, hysteresis: 0.25, flipMetres: 0.5, flipSec: 1, relMps: 0.5, hardMps2: 8, snapMps2: 10, pathMinMps: 25 };

export const fightMetricsSetup = (sim, options = {}) => {
  const n = sim.n;
  const o = { ...DEFAULTS, ...options };
  // §5.4.4: against the smoothed line: the measured centreline wobbles, and a car driving straight on counted as weaving.
  const line = smoothedLine(sim.side.track);
  return {
    o,
    line,
    track: sim.side.track,
    fightSec: 0,
    jerks: [],
    zig: 0,
    turns: 0,
    flips: 0,
    alongSec: 0,
    alongSteps: 0,
    alongHeld: 0,
    relRev: 0,
    prevLat: new Float64Array(n).fill(NaN),
    vLat: new Float64Array(n).fill(NaN),
    aLat: new Float64Array(n).fill(NaN),
    ext: new Float64Array(n).fill(NaN),
    extDir: new Int8Array(n),
    extAt: new Float64Array(n).fill(-1e9),
    tExt: new Float64Array(n).fill(NaN),
    tDir: new Int8Array(n),
    tAt: new Float64Array(n).fill(-1e9),
    relSign: new Int8Array(n * n),
    pathSec: 0,
    hard: 0,
    snaps: 0,
    path: Array.from({ length: n }, () => []),
    bend: new Float64Array(n).fill(NaN),
  };
};

/** The racing line's offset from the centreline at distance share d (engine/trackData.js line, interpolated). */
const lineAt = (M, d) => {
  const line = M.line;
  if (!line) return 0;
  const m = line.length;
  const x = lineStation(M.track, d, m);
  const k = Math.floor(x) % m;
  return line[k] + (line[(k + 1) % m] - line[k]) * (x - Math.floor(x));
};

/** A turning point tracker with hysteresis `h` on value `r` of car i (dir/ext/at arrays); returns the gap to the last turn or -1. */
const turn = (r, i, ext, dir, at, clock, h) => {
  if (!Number.isFinite(ext[i])) {
    ext[i] = r;
    dir[i] = 0;
    return -1;
  }
  if (dir[i] === 0) {
    if (Math.abs(r - ext[i]) > h) {
      dir[i] = r > ext[i] ? 1 : -1;
      ext[i] = r;
    }
    return -1;
  }
  if (dir[i] > 0 ? r > ext[i] : r < ext[i]) {
    ext[i] = r;
    return -1;
  }
  if (dir[i] > 0 ? r < ext[i] - h : r > ext[i] + h) {
    const gap = clock - at[i];
    at[i] = clock;
    dir[i] = -dir[i];
    ext[i] = r;
    return gap;
  }
  return -1;
};

/** Sideways acceleration (m/s²) of a path through the points a, b, c at speed v. */
const bendOf = (a, b, c, v, dt) => {
  const d = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
  return (Math.atan2(Math.sin(d), Math.cos(d)) * v) / dt;
};

/** The world path of car i this step against the racing line's (hardPerMin, snapsPerMin). */
const pathStep = (sim, M, i, fight) => {
  const { o } = M;
  const q = M.path[i];
  q.push([positionAt(M.track, sim.P[i], sim.lat[i]), positionAt(M.track, sim.P[i], 0)]);
  if (q.length > 3) q.shift();
  if (q.length < 3 || !fight || sim.v[i] <= o.pathMinMps) {
    M.bend[i] = NaN;
    return;
  }
  const side = (k) => bendOf(q[0][k], q[1][k], q[2][k], sim.v[i], sim.dt);
  const bend = side(0) - side(1);
  M.pathSec += sim.dt;
  if (Math.abs(bend) > o.hardMps2) M.hard += 1;
  if (M.bend[i] * bend < 0 && Math.abs(bend - M.bend[i]) > o.snapMps2) M.snaps += 1;
  M.bend[i] = bend;
};

export const fightMetricsStep = (state, M) => {
  const sim = state._sim;
  const { o } = M;
  const dt = sim.dt;
  if (state.safetyCar || sim.red || sim.leaderLap < o.fromLap) {
    M.prevLat.fill(NaN);
    M.path.forEach((q) => { q.length = 0; });
    return;
  }
  const L = sim.side.spec.carLength;
  const W = sim.side.spec.carWidth;
  const len = sim.tables.length;
  for (let i = 0; i < sim.n; i += 1) {
    if (!sim.active[i] || sim.inPit[i]) {
      M.prevLat[i] = NaN;
      M.ext[i] = NaN;
      M.tExt[i] = NaN;
      M.path[i].length = 0;
      continue;
    }
    const lat = sim.lat[i];
    const fight = inFight(sim, i);
    pathStep(sim, M, i, fight);
    if (fight && Number.isFinite(M.prevLat[i])) {
      M.fightSec += dt;
      const v = (lat - M.prevLat[i]) / dt;
      if (Number.isFinite(M.vLat[i])) {
        const a = (v - M.vLat[i]) / dt;
        if (Number.isFinite(M.aLat[i])) M.jerks.push(Math.abs(a - M.aLat[i]) / dt);
        M.aLat[i] = a;
      }
      M.vLat[i] = v;
      const line = lineAt(M, sim.P[i]);
      const gap = turn(line + lat, i, M.ext, M.extDir, M.extAt, sim.clock, o.hysteresis);
      if (gap >= 0) {
        M.turns += 1;
        if (gap < o.zigSec) M.zig += 1;
      }
      const tg = turn(line + sim.side.target[i], i, M.tExt, M.tDir, M.tAt, sim.clock, o.flipMetres);
      if (tg >= 0 && tg < o.flipSec) M.flips += 1;
    } else if (!fight) {
      M.vLat[i] = NaN;
      M.aLat[i] = NaN;
      M.ext[i] = NaN;
      M.tExt[i] = NaN;
    } else M.vLat[i] = NaN;
    M.prevLat[i] = lat;
    const a = sim.ahead[i];
    if (a < 0 || sim.lapDiff[i] !== 0 || !sim.active[a] || sim.inPit[a]) continue;
    const along = frac(sim.P[a] - sim.P[i]) * len;
    const key = i * sim.n + a;
    if (along < L && Math.abs(sim.lat[a] - sim.lat[i]) >= W) {
      M.alongSec += dt;
      M.alongSteps += 1;
      if (sim.heldStep[i] || sim.heldStep[a]) M.alongHeld += 1;
      const rel = sim.v[i] - sim.v[a];
      const s = rel > o.relMps ? 1 : rel < -o.relMps ? -1 : 0;
      if (s !== 0 && M.relSign[key] !== 0 && s !== M.relSign[key]) M.relRev += 1;
      if (s !== 0) M.relSign[key] = s;
    } else M.relSign[key] = 0;
  }
};

export const fightMetricsSummary = (M) => {
  const j = M.jerks.slice().sort((x, y) => x - y);
  const perMin = (k) => (M.fightSec > 0 ? (k / M.fightSec) * 60 : 0);
  return {
    fightSec: M.fightSec,
    jerkP95: j.length ? j[Math.floor(j.length * 0.95)] : 0,
    zigzagsPerMin: perMin(M.zig),
    turnsPerMin: perMin(M.turns),
    targetFlipsPerMin: perMin(M.flips),
    hardPerMin: M.pathSec > 0 ? (M.hard / M.pathSec) * 60 : 0,
    snapsPerMin: M.pathSec > 0 ? (M.snaps / M.pathSec) * 60 : 0,
    alongsideSec: M.alongSec,
    alongsideHeldShare: M.alongSteps ? M.alongHeld / M.alongSteps : 0,
    alongsideReversalsPerSec: M.alongSec > 0 ? M.relRev / M.alongSec : 0,
  };
};

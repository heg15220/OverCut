/**
 * The moving wings of the step simulation, as drag (RF-SIM-01, RF-SIM-08, RF-SIM-05; SRS §6.2;
 * tunables in data/balance/race-sim.json `drs` and `activeAero`, RNF-07).
 *
 *   DRS (2011-2025)       the rear flap opens on its zones for a car within the detection gap
 *                         (rules.drsOpen decides when); with it open the car's CdA drops by
 *                         `drs.dragCut`, so it keeps accelerating down the straight to a higher
 *                         terminal speed. The flap shuts where the reference trace starts to brake
 *                         (or at the end of the zone), so the gain shows as top speed at the end of
 *                         the straight and not as a uniform pace bonus.
 *   Active aero (2026)    every car, whatever the gap, runs straight mode (front and rear flaps
 *                         open, CdA down by `activeAero.straightDragCut`) on the full-throttle
 *                         straights of at least `activeAero.minStraightM`, corner mode (the era's
 *                         normal downforce, physics.js era block) elsewhere. Lap times already have
 *                         straight mode in them (the budget is the real lap), so the shape is
 *                         budget-neutral: faster on the straights, the same lap (SRS 4.2).
 *
 * The open car's speed along a run, step by step over the trace's time bins (the closed car is the
 * reference trace itself, vRef):
 *
 *   a_open = a_ref + P/m·(1/w − 1/u) + k·(u² − (1 − cut)·w²),   k = ½ρ·CdA/m (powertrain pt.drag)
 *
 * u the reference speed, w the open one: the power term is the same engine at a higher speed, the
 * drag term the flap. Only + − × ÷ and Math.sqrt (RNF-05: the same bits in every JS engine).
 *
 * Built once per race (aeroSetup); the hot loop reads one typed array per car and bin.
 */

import balanceData from "../../data/balance/race-sim.json";

/** The open car's speed ratio along one run of time bins [from, ...), as `gain` (w/u − 1) and `flap` (1 while open). */
const integrateRun = (tables, pt, cut, from, until, gain, flap, closeDrop) => {
  const { M, vRef, dOfTau, length } = tables;
  let j = from;
  let w = vRef[j];
  for (let k = 0; k < M; k += 1) {
    const u = vRef[j];
    if (!(u > 0)) break;
    const n = (j + 1) % M;
    const u1 = vRef[n];
    // The flap shuts where the reference trace brakes: the braking bin is already closed.
    if (u1 < u * (1 - closeDrop)) break;
    flap[j] = 1;
    const g = w / u - 1;
    gain[j] = g > 0 ? g : 0;
    if (n === until) break;
    const ds = (dOfTau[j + 1] - dOfTau[j]) * length;
    if (ds > 0) {
      const aRef = (u1 * u1 - u * u) / (2 * ds);
      const aOpen = aRef + (pt.power / pt.mass) * (1 / w - 1 / u) + pt.drag * (u * u - (1 - cut) * w * w);
      const reach = w * w + 2 * aOpen * ds;
      w = reach > u1 * u1 ? Math.sqrt(reach) : u1;
    }
    j = n;
  }
};

/** The bin of time share `tau` (0..1). */
const binOf = (tables, tau) => {
  const x = tau - Math.floor(tau);
  return Math.min(tables.M - 1, (x * tables.M) | 0);
};

/** Mean of `gain` over the open bins of `flap` between [from, to) going round (0 when none). */
const meanOver = (tables, gain, flap, from, to) => {
  let sum = 0;
  let count = 0;
  for (let j = from, k = 0; k < tables.M && j !== to; k += 1, j = (j + 1) % tables.M) {
    if (!flap[j]) continue;
    sum += gain[j];
    count += 1;
  }
  return count ? sum / count : 0;
};

/**
 * RF-SIM-08: the DRS flap per time bin of the circuit for the era's car - `gain` (speed over the
 * reference, ≥ 0), `flap` (1 where it is open) and each zone's mean gain over its open bins
 * (`zoneGain`, for duel.js straightGapOf). Null when the season has no DRS (SRS §6.2).
 */
export const drsTableOf = (tables, pt, rules, cfg = balanceData.drs) => {
  if (!rules?.drs?.enabled || rules.activeAero || !tables.drsZones.length || !tables.traceLap || !pt) return null;
  const gain = new Float64Array(tables.M);
  const flap = new Uint8Array(tables.M);
  const zoneGain = tables.drsZones.map((zone) => {
    const from = binOf(tables, zone.tauFrom);
    const to = binOf(tables, zone.tauTo);
    integrateRun(tables, pt, cfg.dragCut, from, to, gain, flap, cfg.closeDrop);
    return meanOver(tables, gain, flap, from, to);
  });
  return { gain, flap, zoneGain };
};

/**
 * RF-SIM-05 / SRS §6.2 (2026): straight mode on every full-throttle straight of at least
 * `minStraightM`, for every car. `gain` is already budget-neutral (`scale` applied: the lap lasts
 * the same with straight mode on all its straights), `flap` 1 where it is open. Null outside 2026's
 * rules (rules.activeAero).
 */
export const activeAeroTableOf = (tables, pt, rules, fullBin, cfg = balanceData.activeAero) => {
  if (!rules?.activeAero || !tables.traceLap || !pt || !fullBin) return null;
  const { M, dOfTau, length, corner } = tables;
  const gain = new Float64Array(M);
  const flap = new Uint8Array(M);
  const straight = (j) => fullBin[j] === 1 && !corner[Math.min(M - 1, Math.floor(((dOfTau[j] + dOfTau[j + 1]) / 2) * M))];
  // Start from a bin that is not on a straight, so a run is never split by the line.
  let start = -1;
  for (let j = 0; j < M; j += 1) if (!straight(j)) { start = j; break; }
  if (start < 0) return null;
  for (let k = 0; k < M; ) {
    const j = (start + k) % M;
    if (!straight(j)) { k += 1; continue; }
    let len = 0;
    let e = k;
    while (e < M && straight((start + e) % M)) {
      const b = (start + e) % M;
      len += (dOfTau[b + 1] - dOfTau[b]) * length;
      e += 1;
    }
    if (len >= cfg.minStraightM) integrateRun(tables, pt, cfg.straightDragCut, j, (start + e) % M, gain, flap, balanceData.drs.closeDrop);
    k = e;
  }
  // Budget-neutral (SRS 4.2): time per bin ∝ 1 / (1 + gain); scale so the lap keeps its length.
  let inv = 0;
  for (let j = 0; j < M; j += 1) inv += 1 / (1 + gain[j]);
  const scale = inv / M;
  const factor = new Float64Array(M);
  for (let j = 0; j < M; j += 1) factor[j] = (1 + gain[j]) * scale;
  return { gain, flap, factor, scale };
};

/** Everything the step race keeps about the wings (aeroSetup), built once per race. */
export const aeroSetup = (tables, pt, rules, fullBin) => ({
  drs: drsTableOf(tables, pt, rules),
  active: activeAeroTableOf(tables, pt, rules, fullBin),
});

/**
 * The flaps of car `i` now, for the snapshot (contract with three/: `wingOpen` rear flap 0..1, 1 with
 * DRS open or 2026 straight mode; `frontWingOpen` 0..1, only 2026 straight mode). Plain 0 or 1:
 * the view eases the movement. Always 0 before 2011 and in seasons without either (SRS §6.2).
 */
export const wingsOf = (sim, i, cell, neutral) => {
  const aero = sim.aero;
  if (!aero) return { wingOpen: 0, frontWingOpen: 0 };
  if (aero.active) {
    const closed = (neutral && balanceData.activeAero.neutralisedClosed) || sim.inPit[i] !== 0;
    const open = !closed && aero.active.flap[cell] === 1 ? 1 : 0;
    return { wingOpen: open, frontWingOpen: open };
  }
  if (aero.drs) return { wingOpen: sim.drsOpen[i] > 0 && aero.drs.flap[cell] === 1 ? 1 : 0, frontWingOpen: 0 };
  return { wingOpen: 0, frontWingOpen: 0 };
};

export const AERO = { drs: balanceData.drs, activeAero: balanceData.activeAero };

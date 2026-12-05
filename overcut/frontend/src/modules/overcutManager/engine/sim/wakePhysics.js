/**
 * The wake of the car ahead as aerodynamics (docs/manager/OVERTAKE-AI.md §5.4.1; RF-SIM-06, RF-SIM-08, RF-SIM-01;
 * SRS §6.2; values in race-physics.json wake.physics with their sources, RNF-07).
 *
 * The follower sits in a wake that has less dynamic pressure: its drag (CdA) and its downforce (ClA) both drop, by
 * shares that fall off with the gap behind the car ahead and with the sideways offset to it:
 *
 *   dragCut(d)      = drag.k0 · exp(−d / drag.lambdaM)                     (the tow)
 *   downforceCut(d) = min(downforce.max, downforce.k0 · exp(−d / downforce.lambdaM))   (the dirty air)
 *
 * d the nose-to-tail gap in metres, each times the share of the wake the car is in sideways (stepRace.js
 * wakeSideShare: 1 within wake.halfWidth, 0 past halfWidth + fade).
 *
 *   Tow: the follower's speed w against the reference trace u (the car alone, vRef) obeys the same force balance as
 *        the DRS flap (aero.js): a = a_ref + P/m·(1/w − 1/u) + k·(u² − (1 − cut)·w²), k = ½ρ·CdA/m (sim.pt.drag),
 *        integrated step by step with the cut of this step's gap, so the gain builds down the straight towards a
 *        higher terminal speed, is biggest where the car is fast and power-limited (Monza) and next to nothing in a
 *        slow section, and fades with the car's own inertia when it pulls out of the wake (the cut goes, the drag
 *        brings w back to u). Where the reference brakes the extra speed is spent (w = u).
 *   Dirty air: the grip speed of a bin is v_g² = μg/(κ − μq) (μ·(g + q·v²) = v²·κ, q = ½ρ·ClA/m); with `cut` of the
 *        downforce lost it is v_c² = μg/(κ − μq·(1 − cut)). The follower only loses where v_c falls below the speed it
 *        carries there, u (the reference, itself never above v_g): v'/u = min(1, v_c / min(u, v_g)). Fast corners near
 *        the limit lose most, slow ones next to nothing, a corner taken below its grip speed (or flat) nothing.
 *
 * Only + − × ÷, Math.exp and Math.sqrt (RNF-05). Built once per race (wakePhysicsSetup); per step one car's tow is
 * O(1).
 */

import physicsData from "../../data/balance/race-physics.json";
import { carFor, muAt } from "./physics";

/** The wake.physics era row of `year` (the nearest end outside the rows). */
export const wakeEraOf = (year, data = physicsData.wake.physics) => {
  const rows = data.eras;
  const found = rows.find((row) => year >= row.from && year <= row.to);
  if (found) return found;
  return year < rows[0].from ? rows[0] : rows[rows.length - 1];
};

/** The share of drag the follower loses `d` m behind (nose to tail), `side` the share of the wake it is in. Pure. */
export const dragCutOf = (row, d, side = 1) => (side > 0 ? row.drag.k0 * Math.exp(-(d > 0 ? d : 0) / row.drag.lambdaM) * side : 0);

/** The share of downforce the follower loses `d` m behind, `side` the share of the wake it is in. Pure. */
export const downforceCutOf = (row, d, side = 1) => {
  if (!(side > 0) || !row.downforce) return 0;
  const cut = row.downforce.k0 * Math.exp(-(d > 0 ? d : 0) / row.downforce.lambdaM);
  return (cut < row.downforce.max ? cut : row.downforce.max) * side;
};

/**
 * The corner speed ratio v'/u of a car that has lost `cut` of its downforce in a bin of curvature `kappa` (1/m), with
 * μ·q = `muq` (1/m) and μ·g = `mug` (m/s²) there and the reference speed `u` (m/s): 1 wherever the speed the remaining
 * grip allows is still above what the car carries. Pure.
 */
export const cornerRatioOf = (kappa, muq, mug, u, cut) => {
  if (!(cut > 0) || !(u > 0)) return 1;
  const den = kappa - muq * (1 - cut);
  if (!(den > 0)) return 1;
  const vc = Math.sqrt(mug / den);
  const den0 = kappa - muq;
  const carried = den0 > 0 ? Math.min(u, Math.sqrt(mug / den0)) : u;
  return vc >= carried ? 1 : vc / carried;
};

/**
 * Everything the race keeps for the wake (built once): the era row, per time bin μ·q and κ for the dirty air, and per
 * car the follower's speed excess over the reference at its place (dv, m/s; 0 on the reference).
 */
export const wakePhysicsSetup = (tables, pt, year, layoutRef, n, data = physicsData.wake.physics) => {
  const row = wakeEraOf(year, data);
  const { M, vRef } = tables;
  const muq = new Float64Array(M);
  const mug = new Float64Array(M);
  const kappa = new Float64Array(M);
  const car = carFor({ year, layoutRef });
  const q = (0.5 * car.rho * car.ClA) / car.mass;
  for (let j = 0; j < M; j += 1) {
    const u = vRef ? vRef[j] : 0;
    const mu = u > 0 ? muAt(car, u) : 0;
    muq[j] = mu * q;
    mug[j] = mu * car.g;
    kappa[j] = tables.kappaBin ? tables.kappaBin[j] : 0;
  }
  return { row, muq, mug, kappa, vRef, dv: new Float64Array(n), pt };
};

/**
 * One step (dt s) of car `i`'s tow at reference speed `u` (m/s) with drag cut `cut`, `full` whether the car is at full
 * throttle there (sim.fullBin): the excess Δ = w − u over the reference obeys
 *   dΔ/dt = P/m·(1/w − 1/u) + k·(u² − (1 − cut)·w²)
 * (aero.js's balance less the reference's own acceleration). Off full throttle (braking, a corner at the grip limit)
 * the excess is spent. Returns the speed gain w/u − 1 (≥ 0); keeps Δ in W.dv[i].
 */
export const towStep = (W, i, cut, dt, u, full) => {
  if (!full || !(u > 0)) {
    W.dv[i] = 0;
    return 0;
  }
  const pt = W.pt;
  let dv = W.dv[i];
  if (!(cut > 0) && !(dv > 0)) return 0;
  const w = u + dv;
  dv += ((pt.power / pt.mass) * (1 / w - 1 / u) + pt.drag * (u * u - (1 - cut) * w * w)) * dt;
  if (!(dv > 0)) {
    W.dv[i] = 0;
    return 0;
  }
  W.dv[i] = dv;
  return dv / u;
};

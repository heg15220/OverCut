/**
 * Mutual detection and no overlap (RF-SIM-07, RF-SIM-01, RF-3D-03; SIM-2 / `no-solape` of
 * docs/manager/F1M24-GAMEPLAY.md §2.9, SIM-FISICA §3.1).
 *
 * Every car on the road is a box `carWidth × carLength` of its era (FIA technical regulations,
 * data/balance/race-physics.json `lateral.eras`) centred on its place: `P` along the circuit and
 * `lat` across it, measured from the racing line (+ to the right of travel, the sense of
 * engine/trackData.js `line`). Three rules keep the boxes apart without moving anybody by hand:
 *
 *   1. along   a car may only close to less than a car's length of a neighbour ahead if the two
 *              are already a car's width apart sideways (`gateBoxes`); otherwise it lifts to the
 *              speed that keeps it nose to tail. Nobody jumps forward (ΔP ≤ v·dt).
 *   2. across  each car heads for its target (racing line, attack, defence, yield, run wide, pit
 *              exit) with a limited lateral speed and acceleration (`maxRate`, `maxAccel`), inside
 *              the measured asphalt of splines.json (half widths less half the car and
 *              `edgeClearanceMetres`). Neighbours within a car's length keep
 *              `carWidth + clearanceMetres` between centres, pushed apart within the same speed
 *              limit and never swapping sides (`stepLateral`).
 *   3. never   if the asphalt or the speed limit leave no room, the pair keeps last step's places,
 *              which by rule 1 were a car's width apart: boxes never overlap.
 *
 * GS-07 / VIEW-08 (F1M24-CHINA §1.5, §3.3 SIM-C1; RF-3D-03, criterio 7.2): the boxes are also kept apart
 * where the cars are drawn - on the racing line (engine/trackData.js positionAt, the same placement as
 * the live view). Along the centreline two cars a box apart can be closer than a box on the line (the
 * inside of a tight corner, the line's own angle), so rule 1 also caps the advance at the last place
 * whose oriented box (separating axes, the era's width and length) is clear of the boxes ahead, rule 2
 * also pushes apart sideways a pair whose drawn boxes touch (side by side in a hairpin), and rule 3 also
 * undoes a sideways move that would sink two drawn boxes deeper into each other. Both frames
 * hold at once: the Frenet one the tests of SIM-2 measure and the drawn one the view shows (CAM-3).
 *
 * A car called into the pits (HUD-PIT HP-4 capa 2) heads for the pit side of the road over the approach (lane PIT) and
 * enters the lane from its edge.
 * A car leaving the pit lane rejoins on the pit side of the road and stays there for
 * `pitExit.holdMetres` (PIT_EXIT); it waits at the end of the lane while that spot is taken
 * (`exitBlocked`). Deterministic (RF-SIM-15): no draws, fixed processing order, typed arrays
 * allocated once (RNF-01). Every number comes from race-physics.json `lateral` (RNF-07).
 */

import physicsData from "../../data/balance/race-physics.json";
import { lineAt, lineStation, positionAt, roadRoomAt, trackDataFor } from "../trackData";
import { kerbReachOf, kerbSidesFor } from "../trackKerbs";
import { carFor, muAt } from "./physics";
import { hazardTarget } from "./hazards";

export const LATERAL = physicsData.lateral;

/**
 * PISTA-FLUIDA PF-1 (queja del usuario del 11/12/2026 23:42; RF-SIM-12, RF-SIM-01, RNF-07): how far a car called into
 * the pits has gone from the racing line to the pit side of the road, per room cell (0 on the line, 1 on the edge).
 * Before, a car called at the approach point (race-pit.json pitLane approach, approachMetres, 450 m) made for the edge at
 * once, through the last corners and against the racing line - a forced line across the apexes. Now it follows the
 * line through them and drifts over after the last corner's apex before the entry (corners within the approach), on a
 * smoothstep over the distance to drift.endM before the entry; never over less than drift.minM (where the last apex is
 * that close, the drift starts before it and the car takes that corner on the pit side). Without corners in the
 * approach, over the whole approach. Pure geometry of the track (RF-SIM-15). `approach` = race-pit.json
 * pitLane approach block (approachMetres, drift), handed over by stepRace.js (its only reader); without it, the old straight-to-the-edge target.
 */
const pitDriftOf = (track, m, approach) => {
  const w = new Float64Array(m).fill(1);
  const DRIFT = approach && approach.drift;
  const len = track && track.length;
  if (!DRIFT || !track || !track.pit || !(len > 0) || !Number.isFinite(track.pit.entry)) return w;
  const fr = (x) => x - Math.floor(x);
  const entry = track.pit.entry;
  const A = approach.approachMetres;
  let lastApex = A;
  (track.corners || []).forEach((corner) => {
    if (!Number.isFinite(corner.apex)) return;
    const x = fr(entry - corner.apex) * len;
    if (x > DRIFT.endM && x < lastApex) lastApex = x;
  });
  const from = Math.min(A, Math.max(lastApex, DRIFT.endM + DRIFT.minM));
  const to = DRIFT.endM;
  for (let k = 0; k < m; k += 1) {
    const x = fr(entry - (track.distShare?.[k] ?? k / m)) * len;
    if (x <= to) w[k] = 1;
    else if (x >= from) w[k] = x > len / 2 ? 1 : 0;
    else {
      const u = (from - x) / (from - to);
      w[k] = u * u * (3 - 2 * u);
    }
  }
  return w;
};

/** WP4 (SIM-FISICA §3.1): what each car is doing sideways, for the view (snapshot.lane). */
/**
 * OVT-1 (OVERTAKE-AI §5.4, §5.6): the manoeuvre lanes FEINT, COVER and CUTBACK (filled by OVT-2/3) and SIDE_BY_SIDE (a fight
 * from corner to corner), appended so the older codes keep their numbers (snapshot.lane, the view).
 */
export const LANE = { RACING: 0, ATTACK_IN: 1, ATTACK_OUT: 2, DEFEND: 3, ALONGSIDE: 4, YIELD: 5, WIDE: 6, PIT: 7, PIT_EXIT: 8, FEINT: 9, COVER: 10, CUTBACK: 11, SIDE_BY_SIDE: 12 };
export const LANE_NAMES = ["racing", "attack-inside", "attack-outside", "defend", "alongside", "yield", "wide", "pit", "pit-exit", "feint", "cover", "cutback", "side-by-side"];

const frac = (value) => value - Math.floor(value);

/** SRS §6: the era's car box (FIA technical regulations), the gap kept between centres and the edge margin. */
export const lateralSpecFor = (year, data = LATERAL) => {
  const eras = data.eras;
  let era = eras.find((entry) => year >= entry.from && year <= entry.to);
  if (!era) era = year < eras[0].from ? eras[0] : eras[eras.length - 1];
  return {
    year,
    carWidth: era.carWidth,
    carLength: era.carLength,
    clearance: data.clearanceMetres,
    separation: era.carWidth + data.clearanceMetres,
    edge: era.carWidth / 2 + data.edgeClearanceMetres,
  };
};

/**
 * The room across the road for the sim of `track` in `year`: per centreline sample, how far left
 * (`lo`, negative) and right (`hi`) of the racing line a car's centre may go, from the measured half
 * widths (trackData wl/wr, procedural default otherwise), and the per-car lateral state.
 */
export const lateralSetup = (track, year, n, data = LATERAL, approach = null) => {
  const spec = lateralSpecFor(year, data);
  const td = trackDataFor(track);
  const m = td.line.length;
  const lo = new Float64Array(m);
  const hi = new Float64Array(m);
  // Never closer to the edge than the view's own clamp (three/racingLine.js marginM).
  const edge = Math.max(spec.edge, td.marginM ?? 0);
  for (let k = 0; k < m; k += 1) {
    let a = -(td.wl[k] - edge) - td.line[k];
    let b = td.wr[k] - edge - td.line[k];
    if (a > b) {
      const mid = (a + b) / 2;
      a = mid;
      b = mid;
    }
    lo[k] = a;
    hi[k] = b;
  }
  // OVERTAKE-AI §5.4.2 (petición del usuario del 06/12/2026): the room of a car in a fight (inFight). Where a kerb runs
  // on a side (engine/trackKerbs.js), it may go beyond the painted edge as far as its track-side wheel stays whole on
  // the track: centre ≤ edge + carWidth/2 − rearTyreM (kerbReachOf). Elsewhere, and with trackLimits off, the room
  // of everybody.
  const loK = Float64Array.from(lo);
  const hiK = Float64Array.from(hi);
  const kerbReach = kerbReachOf(year, data);
  // The track limit itself (every cell, kerb or not): the furthest a car's centre may ever be with its track-side
  // wheel whole on the track. The last word of each lateral step (stepLateral), over rule 3's held places too.
  const wheelLo = new Float64Array(m).fill(-Infinity);
  const wheelHi = new Float64Array(m).fill(Infinity);
  if (kerbReach !== null) {
    const kerbs = kerbSidesFor(track, m);
    // trackLimits.lookaheadMetres: a sample's kerb counts only if the kerb runs on that far ahead (about a step's
    // travel), so no car is left on a kerb that ends before its next step - where the solver's rule 3 would hold it.
    const ahead = Math.max(0, Math.ceil((data.trackLimits.lookaheadMetres || 0) / Math.max(1e-6, (track.length || 0) / m)));
    const runs = (mark, k) => {
      for (let s = 0; s <= ahead; s += 1) if (!mark[(k + s) % m]) return false;
      return true;
    };
    for (let k = 0; k < m; k += 1) {
      wheelHi[k] = Math.max(hi[k], td.wr[k] + kerbReach - td.line[k]);
      wheelLo[k] = Math.min(lo[k], -(td.wl[k] + kerbReach) - td.line[k]);
      // The lateral is measured from the racing line, which moves: the bound of sample k is the narrowest of the
      // samples ahead (each never below everybody's room there), so a car on the kerb is still inside it a step on.
      if (runs(kerbs.right, k)) {
        let b = Infinity;
        for (let s = 0; s <= ahead; s += 1) {
          const q = (k + s) % m;
          b = Math.min(b, Math.max(hi[q], td.wr[q] + kerbReach - td.line[q]));
        }
        hiK[k] = Math.max(hi[k], b);
      }
      if (runs(kerbs.left, k)) {
        let b = -Infinity;
        for (let s = 0; s <= ahead; s += 1) {
          const q = (k + s) % m;
          b = Math.max(b, Math.min(lo[q], -(td.wl[q] + kerbReach) - td.line[q]));
        }
        loK[k] = Math.min(lo[k], b);
      }
    }
  }
  return {
    spec,
    data,
    // PF-1: how far to the pit side a car called in is, per cell (pitDriftOf).
    pitDrift: pitDriftOf(track, m, approach),
    lo,
    hi,
    loK,
    hiK,
    wheelLo,
    wheelHi,
    // How many times the track limit had the last word (diagnostics, scripts/overtake/kerbs.js; nothing reads it).
    wheelClamps: 0,
    wheelMoved: new Uint8Array(n),
    stepLo: new Float64Array(n),
    stepHi: new Float64Array(n),
    wheelGave: 0,
    kerbReach,
    m,
    source: td.source,
    // Same sense as the lateral offset (components/raceClock.js garages, engine/trackGeometry.js).
    pitSide: track.pit && (track.pit.side === 1 || track.pit.side === -1) ? track.pit.side : track.clockwise === false ? -1 : 1,
    nV: new Float64Array(n),
    prev: new Float64Array(n),
    beforeClearance: new Float64Array(n),
    target: new Float64Array(n),
    exitAt: new Float64Array(n).fill(-1),
    // HUD-PIT HP-4 capa 2: last step's target of a car on its way to the pit side (lane PIT), NaN otherwise (steer).
    pitTarget: new Float64Array(n).fill(NaN),
    // Moving reference frame for both pit entries and duels, independent of steering smoothing.
    carryUsed: new Float64Array(n),
    exitWait: new Float64Array(n),
    shift: new Float64Array(n),
    order: new Int32Array(n),
    // GS-07: the drawn frame - the circuit, the centreline reach beyond which two drawn boxes cannot
    // touch (their diagonal over the least stretch of an offset line), and each car's drawn pose,
    // remembered for the (P, lat) it was computed at.
    track,
    reach: drawnReachOf(track, td, loK, hiK, spec),
    ...roughFrameOf(track, spec, loK, hiK),
    memoP: new Float64Array(n).fill(NaN),
    memoLat: new Float64Array(n).fill(NaN),
    memoX: new Float64Array(n),
    memoY: new Float64Array(n),
    memoH: new Float64Array(n),
    near: [],
    nearBase: [],
  };
};

/**
 * GS-07: how far along the centreline (metres) two cars can be and still have their drawn boxes touch:
 * the box's diagonal over the least ratio, over the lap and the room across it, between the length of
 * an offset line (racing line plus a lateral the room allows) and the centreline's, plus a car's length
 * for the samples' spacing. A tight corner with the line on the inside has a ratio well below 1
 * (Bahrain T1: about 0.5).
 */
const drawnReachOf = (track, td, lo, hi, spec) => {
  const pts = track.points;
  const head = track.heading;
  const n = pts.length;
  const diag = Math.sqrt(spec.carLength * spec.carLength + spec.carWidth * spec.carWidth);
  if (!head || head.length < n || td.line.length !== n) return 2 * diag + spec.carLength;
  let least = Infinity;
  for (let k = 0; k < n; k += 1) {
    const j = (k + 1) % n;
    const cx = pts[j].x - pts[k].x;
    const cy = pts[j].y - pts[k].y;
    const ds = Math.sqrt(cx * cx + cy * cy);
    if (!(ds > 0)) continue;
    for (let e = 0; e < 3; e += 1) {
      const ok = td.line[k] + (e === 0 ? lo[k] : e === 1 ? 0 : hi[k]);
      const oj = td.line[j] + (e === 0 ? lo[j] : e === 1 ? 0 : hi[j]);
      const dx = cx - Math.sin(head[j]) * oj + Math.sin(head[k]) * ok;
      const dy = cy + Math.cos(head[j]) * oj - Math.cos(head[k]) * ok;
      const ratio = Math.sqrt(dx * dx + dy * dy) / ds;
      if (ratio < least) least = ratio;
    }
  }
  // A fold of the offset line (ratio ~0) would make every car a neighbour: the whole lap is the bound then.
  return least > 0 ? diag / least + spec.carLength : track.length;
};

/**
 * GS-07: a rough drawn frame for the prefilter - the racing line's exact point and the centreline's normal at
 * the shares k / n the engine's P runs on, interpolated linearly in between - and, per sample, how far the rough
 * place can be from positionAt's anywhere in that cell for a lateral the room allows (measured here, at a
 * quarter, half and three quarters of the cell and at both edges of the room and on the line, plus 10 cm for
 * what lies between). Two cars whose rough centres are further apart than the box's diagonal plus both
 * cells' error cannot touch; every other pair is tested on positionAt.
 */
const roughFrameOf = (track, spec, lo, hi) => {
  const n = track.points.length;
  const roughX = new Float64Array(n);
  const roughY = new Float64Array(n);
  const roughNx = new Float64Array(n);
  const roughNy = new Float64Array(n);
  const roughErr = new Float64Array(n);
  for (let k = 0; k < n; k += 1) {
    const at = positionAt(track, k / n, 0);
    const h = at.heading - lineAt(track, k / n, 0).angle;
    roughNx[k] = -Math.sin(h);
    roughNy[k] = Math.cos(h);
    roughX[k] = at.x;
    roughY[k] = at.y;
  }
  const m = lo.length;
  for (let k = 0; k < n; k += 1) {
    const j = (k + 1) % n;
    const cell = Math.min(m - 1, Math.floor(lineStation(track, k/n, m)));
    let worst = 0;
    for (let q = 1; q <= 3; q += 1) {
      const t = q / 4;
      for (let e = 0; e < 3; e += 1) {
        const lat = e === 0 ? lo[cell] : e === 1 ? 0 : hi[cell];
        const exact = positionAt(track, (k + t) / n, lat);
        const x = roughX[k] + (roughX[j] - roughX[k]) * t + (roughNx[k] + (roughNx[j] - roughNx[k]) * t) * lat;
        const y = roughY[k] + (roughY[j] - roughY[k]) * t + (roughNy[k] + (roughNy[j] - roughNy[k]) * t) * lat;
        const dx = x - exact.x;
        const dy = y - exact.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > worst) worst = d;
      }
    }
    roughErr[k] = worst + 0.1;
  }
  const diag = Math.sqrt(spec.carLength * spec.carLength + spec.carWidth * spec.carWidth);
  return { roughX, roughY, roughNx, roughNy, roughErr, roughDiag: diag };
};

/** A lateral `l` outside the room at distance share `d` (by more than rounding) - the widest room, a fight's (§5.4.2). */
const outsideRoom = (G, d, l) => {
  const k = cellOf(G, d);
  return l > G.hiK[k] + 1e-9 || l < G.loK[k] - 1e-9;
};

/** GS-07: are cars at (Pa, la) and (Pb, lb) certainly too far apart for their drawn boxes to touch? */
const roughApart = (G, Pa, la, Pb, lb) => {
  // The rough error was measured for laterals inside the room only (roughFrameOf): a car held outside it (rule 3
  // keeps last step's lateral while the room narrows under it) is drawn clamped onto the edge (trackData.js
  // lineAt), off the rough place by more than the bound - such a pair is always tested where drawn (GS-07, nos88-1).
  if (outsideRoom(G, Pa, la) || outsideRoom(G, Pb, lb)) return false;
  const n = G.roughX.length;
  const fa = frac(Pa) * n;
  const fb = frac(Pb) * n;
  const ia = Math.floor(fa) % n;
  const ib = Math.floor(fb) % n;
  const ta = fa - Math.floor(fa);
  const tb = fb - Math.floor(fb);
  const ja = (ia + 1) % n;
  const jb = (ib + 1) % n;
  const ax = G.roughX[ia] + (G.roughX[ja] - G.roughX[ia]) * ta + (G.roughNx[ia] + (G.roughNx[ja] - G.roughNx[ia]) * ta) * la;
  const ay = G.roughY[ia] + (G.roughY[ja] - G.roughY[ia]) * ta + (G.roughNy[ia] + (G.roughNy[ja] - G.roughNy[ia]) * ta) * la;
  const bx = G.roughX[ib] + (G.roughX[jb] - G.roughX[ib]) * tb + (G.roughNx[ib] + (G.roughNx[jb] - G.roughNx[ib]) * tb) * lb;
  const by = G.roughY[ib] + (G.roughY[jb] - G.roughY[ib]) * tb + (G.roughNy[ib] + (G.roughNy[jb] - G.roughNy[ib]) * tb) * lb;
  const dx = bx - ax;
  const dy = by - ay;
  const far = G.roughDiag + G.roughErr[ia] + G.roughErr[ib];
  return dx * dx + dy * dy > far * far;
};

/** GS-07: car `k`'s drawn pose at its current (P, lat), memoised per car (positionAt is the view's placement). */
const drawnOf = (G, sim, k) => {
  if (G.memoP[k] !== sim.P[k] || G.memoLat[k] !== sim.lat[k]) {
    const pose = positionAt(G.track, sim.P[k], sim.lat[k]);
    G.memoP[k] = sim.P[k];
    G.memoLat[k] = sim.lat[k];
    G.memoX[k] = pose.x;
    G.memoY[k] = pose.y;
    G.memoH[k] = pose.heading;
  }
};

/**
 * GS-07: how far two oriented boxes `width x length` sink into each other (separating axes over their
 * four axes; <= 0 when apart) - the same test as the view's safety pass (three/viewOverlap.js).
 */
export const drawnDepth = (ax, ay, ah, bx, by, bh, width, length) => {
  const hl = length / 2;
  const hw = width / 2;
  const ac = Math.cos(ah);
  const as = Math.sin(ah);
  const bc = Math.cos(bh);
  const bs = Math.sin(bh);
  const dx = bx - ax;
  const dy = by - ay;
  let depth = Infinity;
  for (let e = 0; e < 4; e += 1) {
    const ux = e === 0 ? ac : e === 1 ? -as : e === 2 ? bc : -bs;
    const uy = e === 0 ? as : e === 1 ? ac : e === 2 ? bs : bc;
    const ra = hl * Math.abs(ac * ux + as * uy) + hw * Math.abs(-as * ux + ac * uy);
    const rb = hl * Math.abs(bc * ux + bs * uy) + hw * Math.abs(-bs * ux + bc * uy);
    const overlap = ra + rb - Math.abs(dx * ux + dy * uy);
    if (overlap < depth) depth = overlap;
  }
  return depth;
};

/** A millimetre between two drawn boxes counts as a touch (the view's tolerance is broadcast.json's, larger). */
const TOUCH = -1e-3;

/** GS-07: how far the drawn boxes of cars `i` and `k` (at their current P and lat) sink into each other (<= 0 apart). */
export const drawnPairDepth = (G, sim, i, k) => {
  if (roughApart(G, sim.P[i], sim.lat[i], sim.P[k], sim.lat[k])) return -1;
  drawnOf(G, sim, i);
  drawnOf(G, sim, k);
  return drawnDepth(G.memoX[i], G.memoY[i], G.memoH[i], G.memoX[k], G.memoY[k], G.memoH[k], G.spec.carWidth, G.spec.carLength);
};

/** GS-07: the same with car `i` at lateral `li` and car `k` at `lk` (their P as they are), without the memo. */
const drawnDepthAt = (G, sim, i, li, k, lk) => {
  const a = positionAt(G.track, sim.P[i], li);
  const b = positionAt(G.track, sim.P[k], lk);
  return drawnDepth(a.x, a.y, a.heading, b.x, b.y, b.heading, G.spec.carWidth, G.spec.carLength);
};

const cellOf = (G, d) => Math.min(G.m - 1, lineStation(G.track, d, G.m) | 0);

/** How far a car's centre may go to the right (`sign` > 0) or left of the line at distance share `d` (metres, signed). */
export const roomAt = (G, d, sign) => {
  const k = cellOf(G, d);
  return sign > 0 ? G.hi[k] : G.lo[k];
};

/**
 * PF-1: the lateral a car called into the pits makes for at distance share `d`: the pit-side edge of the room times the
 * drift (pitDriftOf), both interpolated between the cells' centres - a cell-by-cell target moved the car ±0.5 m from one
 * step to the next where the racing line sweeps across the road (Silverstone's last corners), a zigzag on screen.
 */
const pitTargetAt = (G, d) => {
  const x = lineStation(G.track, d, G.m);
  const k0 = ((Math.floor(x) % G.m) + G.m) % G.m;
  const k1 = (k0 + 1) % G.m;
  const t = x - Math.floor(x);
  const edge = (k) => (G.pitSide > 0 ? G.hi[k] : G.lo[k]) * G.pitDrift[k];
  return edge(k0) + (edge(k1) - edge(k0)) * t;
};

/**
 * SIM-8 (SIM-FISICA §3.5 claim): do `cars` boxes of the era fit side by side across the measured asphalt at
 * distance share `d` - their centres `carWidth + clearanceMetres` apart, inside the room of each edge?
 */
export const fitsAbreast = (G, d, cars) => {
  const k = cellOf(G, d);
  return G.hi[k] - G.lo[k] + 1e-9 >= (cars - 1) * G.spec.separation;
};

const clampAt = (G, d, value) => {
  const k = cellOf(G, d);
  return value < G.lo[k] ? G.lo[k] : value > G.hi[k] ? G.hi[k] : value;
};

/** OVERTAKE-AI §5.4.2: the lanes of a fight - attacking, defending, covering, alongside, a feint or a cut-back. */
const FIGHT_LANE = new Uint8Array(LANE_NAMES.length);
[LANE.ATTACK_IN, LANE.ATTACK_OUT, LANE.DEFEND, LANE.ALONGSIDE, LANE.FEINT, LANE.COVER, LANE.CUTBACK, LANE.SIDE_BY_SIDE].forEach((lane) => { FIGHT_LANE[lane] = 1; });

/**
 * OVERTAKE-AI §5.4.2 (RF-SIM-07): is car `i` overtaking, defending or keeping a car alongside - in a duel (duel.js
 * ROLE other than NONE, 0) or in a fight's lane? Such a car may use a kerb (fightRoomAt).
 */
export const inFight = (sim, i) => sim.duelRole[i] !== 0 || FIGHT_LANE[sim.latState[i]] === 1;

/** OVERTAKE-AI §5.4.2: roomAt for a car in a fight - beyond the painted edge onto a kerb, one wheel on the track. */
export const fightRoomAt = (G, d, sign) => {
  const k = cellOf(G, d);
  return sign > 0 ? G.hiK[k] : G.loK[k];
};

/** clampAt with the room of car `i`: a fight's (onto the kerbs) or everybody's. */
const clampFor = (G, sim, i, d, value) => {
  if (!inFight(sim, i)) return clampAt(G, d, value);
  const k = cellOf(G, d);
  return value < G.loK[k] ? G.loK[k] : value > G.hiK[k] ? G.hiK[k] : value;
};

/**
 * Rule 1: the furthest `P1` car `i` may reach this step without its box running into one ahead
 * that is not a car's width away sideways. Cars ahead are read where they already are (they move
 * first, front to back); their lateral is last step's, the same the lateral step starts from.
 */
export const gateBoxes = (sim, i, P1) => {
  const G = sim.side;
  const len = sim.tables.length;
  // A millimetre more than the box, so that rounding never leaves two noses a hair inside each other.
  const L = (G.spec.carLength + 1e-3) / len;
  const W = G.spec.carWidth;
  const P0 = sim.P0[i];
  const reach = P1 - P0 + L;
  let limit = P1;
  let abreast = 0;
  let first = Infinity;
  let k = sim.ahead[i];
  for (let guard = 0; k >= 0 && k !== i && guard < sim.ringSize; guard += 1) {
    // Start-of-step order is sorted, so the walk stops at the first car out of reach.
    if (frac(sim.P0[k] - P0) > reach) break;
    if (sim.active[k] && sim.inPit[k] === 0) {
      // The duel planner reserves at most maxCars lanes. A train catching
      // several cars at once must also respect that limit at the gate.
      const ahead = P0 + frac(sim.P[k] - P0);
      if (Math.abs(ahead - P1) < L) {
        first = Math.min(first, ahead);
        abreast += 1;
        if (abreast >= physicsData.duel.geometry.claim.maxCars) limit = Math.min(limit, first - L);
      }
      const dl = sim.lat[i] - sim.lat[k];
      if (dl < W && dl > -W) {
        const cap = P0 + frac(sim.P[k] - P0) - L;
        if (cap < limit) limit = cap;
      }
    }
    k = sim.ahead[k];
  }
  if (!(limit > P0)) return P0;
  return gateDrawn(sim, i, P0, limit);
};

/**
 * GS-07, rule 1 where the cars are drawn: the furthest place in [P0, P1] at which car `i`'s drawn box (its
 * lateral of last step) does not sink into the drawn box of any car ahead of it within the drawn reach
 * (they have already moved this step). A pair that already touched at P0 may move on as long as the touch
 * gets no deeper. If P1 is clear it is P1; otherwise the clear end of a bisection from P0. The car behind
 * is the one that gives way: a car in front never waits for it (a tail turning into a car alongside in a
 * hairpin is opened sideways by the lateral step, rule 2).
 */
const BISECT = 30;
const gateDrawn = (sim, i, P0, P1) => {
  const G = sim.side;
  const len = sim.tables.length;
  const reach = P1 - P0 + G.reach / len;
  const near = G.near;
  const base = G.nearBase;
  near.length = 0;
  let k = sim.ahead[i];
  for (let guard = 0; k >= 0 && k !== i && guard < sim.ringSize; guard += 1) {
    if (frac(sim.P0[k] - P0) > reach) break;
    if (sim.active[k] && sim.inPit[k] === 0 && !roughApart(G, P1, sim.lat[i], sim.P[k], sim.lat[k])) near.push(k);
    k = sim.ahead[k];
  }
  if (!near.length) return P1;
  const saved = sim.P[i];
  sim.P[i] = P0;
  base.length = 0;
  for (let q = 0; q < near.length; q += 1) base.push(Math.max(TOUCH, drawnPairDepth(G, sim, i, near[q]) + 1e-9));
  const clearAt = (P) => {
    sim.P[i] = P;
    for (let q = 0; q < near.length; q += 1) if (drawnPairDepth(G, sim, i, near[q]) > base[q]) return false;
    return true;
  };
  let result = P1;
  if (!clearAt(P1)) {
    let lo = P0;
    let hi = P1;
    for (let step = 0; step < BISECT; step += 1) {
      const mid = (lo + hi) / 2;
      if (clearAt(mid)) lo = mid;
      else hi = mid;
    }
    result = lo;
  }
  sim.P[i] = saved;
  return result;
};

// ------------------------------------------------------------ SIM-C2 (GS-06): side by side by corner band

/** race-physics.json `bands`: a corner's band by the trace's speed at its apex (the same split as the budget's). */
export const bandOfKmh = (kmh, bands = physicsData.bands) => (kmh < bands.slowMaxKmh ? "slow" : kmh > bands.fastMinKmh ? "fast" : "medium");

const BAND_CODE = { slow: 1, medium: 2, fast: 3 };

/**
 * SIM-C2 (F1M24-CHINA §2.1 GS-06; RF-SIM-07, RF-3D-03): the band of each corner of `track` per distance bin of the
 * step tables (0 on a straight), by the trace's speed at its apex (tables.vRef; the circuit's own kmh without a
 * trace), and what lateral.alongsideByBand says for it. Per-car state: whom a car gives way to this step (-1 none).
 */
export const alongsideSetup = (track, tables, n, data = LATERAL) => {
  const M = tables.M;
  const bandBin = new Uint8Array(M);
  const signBin = new Int8Array(M);
  (track.corners || []).forEach((corner) => {
    const apexTau = tables.apexTau.get(corner.number);
    const cell = apexTau === undefined ? -1 : Math.min(M - 1, (frac(apexTau) * M) | 0);
    const kmh = tables.traceLap && cell >= 0 && tables.vRef[cell] > 0 ? tables.vRef[cell] * 3.6 : corner.kmh;
    if (!(kmh > 0)) return;
    const code = BAND_CODE[bandOfKmh(kmh)];
    const from = Math.floor(frac(corner.from) * M);
    let to = Math.ceil(frac(corner.to) * M);
    if (to < from) to += M;
    for (let k = from; k <= to; k += 1) {
      bandBin[k % M] = code;
      signBin[k % M] = corner.sign || 1;
    }
  });
  const cfg = data.alongsideByBand || null;
  return { bandBin, signBin, bandYield: new Int32Array(n).fill(-1), bandLift: cfg ? cfg.slow.liftFactor : 1, bandCfg: cfg };
};

const bandAt = (sim, d) => sim.bandBin[Math.min(sim.tables.M - 1, (frac(d) * sim.tables.M) | 0)];

/**
 * SIM-C2 (GS-06), every step before the cars move: two cars side by side (less than a car's length apart along the
 * road, a car's width across) at the turn-in of a corner whose band does not keep them there (slow:
 * alongsideByBand.slow.yield, from `turnInMetres` before it to its apex) go through it in file - the one losing the
 * corner lifts (`liftFactor`, stepRace advance) until it is a car's length behind: the defender being passed, the
 * attacker whose move was held, otherwise the car behind (out of a duel it cannot take the place). Who wins the corner is never changed (the duel
 * decided it); fast and medium corners keep the pair alongside. No draw (RNF-05).
 */
export const alongsideStep = (sim, ROLE) => {
  if (!sim.bandYield) return;
  sim.bandYield.fill(-1);
  const cfg = sim.bandCfg;
  if (!cfg || !cfg.slow.yield) return;
  const len = sim.tables.length;
  const L = sim.side.spec.carLength;
  const W = sim.side.spec.carWidth;
  const reach = cfg.slow.turnInMetres / len;
  // Medium corners may be put in file too by their own flag (by default only the slow ones are).
  const yields = (band) => band === BAND_CODE.slow || (band === BAND_CODE.medium && cfg.medium.yield);
  for (let i = 0; i < sim.n; i += 1) {
    const j = sim.ahead[i];
    if (j < 0 || !sim.active[i] || !sim.active[j] || sim.inPit[i] !== 0 || sim.inPit[j] !== 0) continue;
    const along = frac(sim.P[j] - sim.P[i]) * len;
    if (along >= L || Math.abs(sim.lat[j] - sim.lat[i]) < W - 1e-6) continue;
    // The corner ahead of the leading car's nose, or the one it is in (up to the apex the line is still to be decided).
    let at = sim.P[j] + reach;
    let band = bandAt(sim, at);
    if (!yields(band)) {
      at = sim.P[j];
      band = bandAt(sim, at);
    }
    if (!yields(band)) continue;
    const roleI = sim.duelRole[i];
    const roleJ = sim.duelRole[j];
    let loser;
    // OVT-1 (OVERTAKE-AI §5.5, §5.6; FIA Driving Standards Guidelines): side by side with nobody owning the corner yet (a
    // claim before its apex, SIDE_BY_SIDE), the car on the inside has the priority at the apex: the outside one gives way.
    const open = sim.duelOther[i] === j && (roleI === ROLE.SIDE_BY_SIDE || (sim.tac && sim.tac.ckStage && ((sim.tac.ckStage[i] === 1 && sim.tac.ckOther[i] === j) || (sim.tac.ckStage[j] === 1 && sim.tac.ckOther[j] === i))));
    if (open && ROLE.SIDE_BY_SIDE !== undefined) loser = Math.sign(sim.lat[i] - sim.lat[j]) === (sim.signBin[Math.min(sim.tables.M - 1, (frac(at) * sim.tables.M) | 0)] || 1) ? j : i;
    else if (roleI === ROLE.YIELDING || roleI === ROLE.LOST) loser = i;
    else if (roleJ === ROLE.YIELDING || roleJ === ROLE.LOST || (roleI === ROLE.PASSING && sim.duelOther[i] === j)) loser = j;
    // Out of a duel nobody can take the place (a pass is only ever a duel's): the car behind falls in behind,
    // whichever side it is on - if it is on the outside this is the outside car giving way at the turn-in.
    else loser = i;
    sim.bandYield[loser] = loser === i ? j : i;
  }
};

/**
 * SIM-C2 (GS-06): in a fast corner a pass side by side keeps the two alongside for at least
 * alongsideByBand.fast.minAlongsideSec - the attacker's duel edge (a share of its speed) is capped so it crosses the
 * overlap of two car lengths no faster. Elsewhere, or with the pair apart, the edge as it is.
 */
export const bandEdgeCap = (sim, i, d, edge) => {
  const cfg = sim.bandCfg;
  if (!cfg || !(edge > 0) || !sim.bandBin || bandAt(sim, d) !== BAND_CODE.fast) return edge;
  const o = sim.duelOther[i];
  if (o < 0) return edge;
  const L = sim.side.spec.carLength;
  const along = Math.abs((sim.P0[i] - sim.P[o]) - Math.round(sim.P0[i] - sim.P[o])) * sim.tables.length;
  if (along >= L) return edge;
  const cap = (2 * L) / (cfg.fast.minAlongsideSec * Math.max(1, sim.v[i]));
  return edge < cap ? edge : cap;
};

/** Where on the road the pit exit puts a car: the edge on the lane's side. */
const exitLatAt = (G, d) => roomAt(G, d, G.pitSide);

/** Is the spot where car `i` would rejoin at `P` taken by a car on the road (a box within the gap kept)? */
export const exitBlocked = (sim, i, P) => {
  const G = sim.side;
  const len = sim.tables.length;
  const lat = exitLatAt(G, P);
  const L = G.spec.carLength;
  // Every car on the road, also one that came out of the lane earlier in this same step.
  for (let j = 0; j < sim.n; j += 1) {
    if (j === i || !sim.active[j] || sim.inPit[j] !== 0) continue;
    const ahead = frac(sim.P[j] - P) * len;
    if (ahead >= L && ahead <= len - L) continue;
    if (Math.abs(sim.lat[j] - lat) < G.spec.separation) return true;
  }
  return false;
};

/** Car `i` is back on the road from the pit lane at `P`: on the pit side, PIT_EXIT until `pitExit.holdMetres` further on. */
export const rejoin = (sim, i) => {
  const G = sim.side;
  const lat = exitLatAt(G, sim.P[i]);
  sim.lat[i] = lat;
  G.prev[i] = lat;
  G.nV[i] = 0;
  G.exitAt[i] = sim.P[i];
  G.exitWait[i] = 0;
  sim.latState[i] = LANE.PIT_EXIT;
};

/** The direction of the next braking zone's corner after time share `tau` (+1 right-hander, -1 left). */
const nextTurnSign = (sim, tau) => {
  const t = tau - Math.floor(tau);
  let best = null;
  for (let z = 0; z < sim.tables.attacks.length; z += 1) {
    const attack = sim.tables.attacks[z];
    const ahead = attack.tau >= t ? attack.tau - t : attack.tau + 1 - t;
    if (best === null || ahead < best.ahead) best = { ahead, sign: attack.sign || 1 };
  }
  return best ? best.sign : 1;
};

/**
 * OVERTAKE-AI §3.1 A1 (RF-SIM-06, RF-SIM-07): the lateral a car pulling out of the tow to side `side` (±1) aims at -
 * the attack lane (attackMetres from the centre line), or further out when the car ahead is itself off the centre line
 * on that side, so it ends a separation (centre to centre: a width and the clearance) clear of that car's line. In a
 * train where the car ahead has pulled out too, the attack lane would leave the follower in its wake. The road edge
 * clamps it later (clampAt). Pure.
 */
export const towTargetOf = (side, latAhead, attackMetres, separation) => side * Math.max(attackMetres, side * latAhead + separation);

/** Car `i` starts afresh on the road: no lane, line or manoeuvre kept from before (the pit lane, a trip off the road). */
export const forgetLane = (G, i) => {
  if (!G.smooth) return;
  G.smooth.carry[i] = G.smooth.release[i] = 0;
  G.smooth.tOut[i] = G.smooth.tRaw[i] = G.smooth.tRoad[i] = NaN;
  if (G.smooth.natural) {
    G.smooth.lineOut[i] = G.smooth.natural.raw[i] = G.smooth.natural.want[i] = NaN;
    G.smooth.natural.keeping[i] = 0;
    G.smooth.natural.frame[i] = 1;
  }
};

/** Each car's target across the road and its lateral state (`roles` are duel.js ROLE.NONE). */
const targets = (sim, roleNone, mistake, yieldShare) => {
  const G = sim.side;
  const len = sim.tables.length;
  for (let k = 0; k < sim.ringSize; k += 1) {
    const i = sim.ring[k];
    if (!sim.active[i] || sim.inPit[i] !== 0) continue;
    const d = sim.P[i];
    const pull = sim.crash?.pullSide;
    const bypass = sim.crash?.bypassSide?.[i];
    const avoid = sim.crash?.avoid && sim.crash.avoid.of[i] >= 0 ? sim.crash.avoid : null;
    let target;
    if (G.exitAt[i] >= 0 && (sim.P[i] - G.exitAt[i]) * len > G.data.pitExit.holdMetres) G.exitAt[i] = -1;
    if (sim.incident[i] && sim.wideSign[i]) {
      // WP8: a car running wide heads for the outside edge until it has paid its error.
      target = roomAt(G, d, sim.wideSign[i]) * mistake.edgeShare;
      sim.latState[i] = LANE.WIDE;
    } else if (sim.squeezeUntil && sim.squeezeUntil[i] > sim.clock) {
      // SIM-8: squeezed on the exit (duel.js) - pushed out towards the outside edge (WIDE), or backing out:
      // it holds its line on the outside and lifts until it is behind (YIELD).
      if (sim.squeezeWide[i]) {
        target = roomAt(G, d, sim.squeezeSide[i]) * sim.squeezeShare;
        sim.latState[i] = LANE.WIDE;
      } else {
        target = sim.lat[i];
        sim.latState[i] = LANE.YIELD;
      }
    } else if (sim.pitCall && sim.pitCall[i] === 1) {
      // HUD-PIT HP-4 capa 2 (RF-SIM-12, RF-SIM-01): called in at the approach point (stepRace.js callPit), the car heads
      // for the pit side of the road - the edge of the room, its flank `edgeClearanceMetres` inside the painted line,
      // never across it - at the solver's lateral speed, and enters the lane from there (the lane starts on that edge).
      // PF-1: following the racing line through the last corners and drifting over after the last apex (pitDriftOf).
      target = pitTargetAt(G, d);
      sim.latState[i] = LANE.PIT;
    } else if (avoid && !(pull && pull[i])) {
      // RF-SIM-09: round a car stopped or spinning on the road (hazards.js), whatever it was doing.
      target = hazardTarget(avoid, i);
      sim.latState[i] = LANE.YIELD;
    } else if (pull && pull[i]) {
      target = roomAt(G, d, pull[i]);
      sim.latState[i] = LANE.YIELD;
    } else if (bypass) {
      // Stay on the racing line when it is already clear. Otherwise leave a
      // whole lane at the edge for the stricken car, even through the apex.
      target = bypass * Math.min(0, bypass * roomAt(G, d, bypass) - G.spec.separation - G.spec.clearance);
      sim.latState[i] = LANE.YIELD;
    } else if (sim.red && sim.red.lat && Number.isFinite(sim.red.lat[i]) && (sim.red.slot[i] - sim.P[i]) * sim.tables.length < sim.balance.redFlag.columnMetres) {
      // RF-SIM-10: on the way into its box on the grid after a red flag, over to the box's column.
      target = sim.red.lat[i];
      sim.latState[i] = LANE.YIELD;
    } else if (sim.blueFor[i] >= 0) {
      // WP4 (SIM-FISICA §3.1): a car being lapped moves over to the outside of the next corner, and stays on that side
      // until the other car is by - changing sides at every corner took it across the car lapping it.
      if (!sim.blueSide[i]) sim.blueSide[i] = -nextTurnSign(sim, sim.tau[i]) || 1;
      target = roomAt(G, d, sim.blueSide[i]) * yieldShare;
      sim.latState[i] = LANE.YIELD;
    } else if (sim.unlapSide && sim.unlapSide[i] !== 0) {
      // SIM-5 (FIA art. 55.13): a lapped car let through behind the safety car goes by off the line; the cars on the
      // lead lap stay on it (safetyCar.js, race-sim.json safetyCar.sc.unlapLateralShare).
      target = roomAt(G, d, sim.unlapSide[i]) * sim.unlapShare;
      sim.latState[i] = LANE.ATTACK_OUT;
    } else if (sim.tac && sim.tac.sbsSqTarget && Number.isFinite(sim.tac.sbsSqTarget[i])) {
      // OVERTAKE-AI §5.6 (08/12/2026, duel.js sbsBrakingStep): side by side into a braking - the inside car squeezes the
      // other one towards the edge, a car's width (+ clearance) left; both hold those places to the apex.
      target = sim.tac.sbsSqTarget[i];
      sim.latState[i] = LANE.SIDE_BY_SIDE;
    } else if (sim.duelRole[i] !== roleNone) {
      target = sim.latTarget[i];
    } else if (sim.tac && sim.tac.towSide && sim.tac.towSide[i] !== 0) {
      // OVERTAKE-AI §3.1 A1: out of the tow on a straight, to the side it chose (pullOut limits, maneuverOf), clear of
      // the car ahead's own line (towTargetOf).
      target = towTargetOf(sim.tac.towSide[i], sim.ahead[i] >= 0 ? sim.lat[sim.ahead[i]] : 0, G.data.attackMetres, G.spec.separation);
      sim.latState[i] = sim.tac.towSide[i] === nextTurnSign(sim, sim.tau[i]) ? LANE.ATTACK_IN : LANE.ATTACK_OUT;
    } else if (sim.tac && sim.tac.coverSide && sim.tac.coverSide[i] !== 0) {
      // OVT-2 (OVERTAKE-AI §3.2 D2/D3, §5.3): the defender's one move - to the side it covers, until the zone's exit.
      target = sim.tac.coverSide[i] * G.data.blockMetres;
      sim.latState[i] = LANE.COVER;
    } else if (G.exitAt[i] >= 0) {
      // SIM-FISICA §3.1 lane PIT_EXIT: on the pit side until the exit is behind.
      target = exitLatAt(G, d);
      sim.latState[i] = LANE.PIT_EXIT;
    } else {
      target = 0;
      sim.latState[i] = LANE.RACING;
    }
    // §5.4.3: the decision itself (unclamped) is what is committed to; the room clamps what comes out of it.
    const pit = sim.latState[i] === LANE.PIT || sim.latState[i] === LANE.PIT_EXIT;
    if (G.smooth && pit) {
      // The service lane has its own frame. Never carry a pre-stop manoeuvre into the merge.
      forgetLane(G, i);
    }
    G.target[i] = G.smooth && !pit ? (G.smooth.natural ? naturalTarget : smoothTarget)(G, sim, i, target) : clampFor(G, sim, i, d, target);
  }
};

/**
 * OVT-1 (OVERTAKE-AI §5.4; RF-SIM-07, RF-3D-04): the sideways limits of the manoeuvres (race-physics.json lateral.tactics)
 * for a race of `year` at `layoutRef` on `tables`: per time-share bin, the lateral acceleration the era's car has left in
 * a corner, aGrip·√(1 − (aCorner/aGrip)²) with aGrip = μ(v)·(g + ½ρ·ClA·v²/m) (physics.js, the era's car) and
 * aCorner = v²·κ on the trace (tables.vRef, tables.kappaBin); Infinity without a trace. Per car, the rate it may move at
 * this step (`rate`, for the solver's room). Built once per race (RNF-01).
 */
export const maneuverSetup = (G, tables, year, layoutRef, n, data = LATERAL) => {
  const car = carFor({ year, layoutRef });
  const q = (0.5 * car.rho * car.ClA) / car.mass;
  const M = tables.M;
  const gripBin = new Float64Array(M);
  for (let j = 0; j < M; j += 1) {
    const v = tables.vRef ? tables.vRef[j] : 0;
    if (!(v > 0)) {
      gripBin[j] = Infinity;
      continue;
    }
    const aGrip = muAt(car, v) * (car.g + q * v * v);
    const used = (v * v * (tables.kappaBin ? tables.kappaBin[j] : 0)) / aGrip;
    gripBin[j] = used >= 1 ? 0 : aGrip * Math.sqrt(1 - used * used);
  }
  return { ...data.tactics, gripBin, M, rate: new Float64Array(n).fill(data.maxRate) };
};

/**
 * OVERTAKE-AI §5.4.3 (petición del usuario del 08/12/2026; RF-SIM-07, RF-3D-04, RNF-07): what makes the movement of a car
 * in a fight smooth (race-physics.json lateral.smooth). Per sample, the room of a fight (loK/hiK) narrowed to its
 * narrowest over the next lookaheadMetres - a fight's target is clamped by it, so a car anticipates the road narrowing
 * and does not open out again until the road stays wide - and per car the lateral acceleration it had (jerk limit) and
 * the target it is committed to (hysteresis). Built once per race (RNF-01).
 */
export const smoothSetup = (G, track, n, data = LATERAL) => {
  const cfg = data.smooth;
  const m = G.m;
  const ahead = Math.max(0, Math.ceil((cfg.lookaheadMetres || 0) / Math.max(1e-6, (track.length || 0) / m)));
  const loA = new Float64Array(m);
  const hiA = new Float64Array(m);
  // In the road's frame (the lateral is measured from the racing line, which moves across the road: the rooms of two
  // samples only compare once the line's offset is added back).
  const line = trackDataFor(track).line;
  for (let k = 0; k < m; k += 1) {
    let lo = G.loK[k];
    let hi = G.hiK[k];
    for (let s = 1; s <= ahead; s += 1) {
      const q = (k + s) % m;
      const shift = line[q] - line[k];
      if (G.loK[q] + shift > lo) lo = G.loK[q] + shift;
      if (G.hiK[q] + shift < hi) hi = G.hiK[q] + shift;
    }
    // Never narrower than where the car is (a fold of the room ahead would leave no target at all).
    if (lo > hi) {
      lo = G.loK[k];
      hi = G.hiK[k];
    }
    loA[k] = lo;
    hiA[k] = hi;
  }
  return {
    ...cfg,
    loA,
    hiA,
    track,
    line: trackDataFor(track).line,
    aL: new Float64Array(n),
    vOld: new Float64Array(n),
    tRaw: new Float64Array(n).fill(NaN),
    tRoad: new Float64Array(n).fill(NaN),
    tOut: new Float64Array(n).fill(NaN),
    lineOut: new Float64Array(n).fill(NaN),
    release: new Float64Array(n),
    carry: new Float64Array(n),
    tHoldAt: new Float64Array(n).fill(-Infinity),
    tLane: new Int8Array(n).fill(-1),
    natural: null,
  };
};

/** §5.4.4: the racing line's offset from the centreline without its fast changes (circular Gaussian of `sigma` metres). */
export const smoothedLine = (track, sigma = LATERAL.natural.laneSmoothM) => {
  const { line } = trackDataFor(track);
  const m = line.length;
  const spacing = track.length / m;
  const out = new Float64Array(m);
  const half = Math.min((m - 1) >> 1, Math.ceil((3 * sigma) / spacing));
  for (let k = 0; k < m; k += 1) {
    let sum = 0;
    let weight = 0;
    for (let q = -half; q <= half; q += 1) {
      const w = Math.exp(-0.5 * ((q * spacing) / sigma) ** 2);
      sum += w * line[(k + q + m) % m];
      weight += w;
    }
    out[k] = sum / weight;
  }
  return out;
};

/**
 * OVERTAKE-AI §5.4.4 (petición del usuario del 25/12/2026; RF-SIM-07, RF-3D-03, RNF-07; flag naturalLines): the drawing of
 * a move as a driver makes it (race-physics.json lateral.natural). Per sample, `merge` is how far a car with nobody
 * beside it has come back to the racing line because of the corner there: 0 on a straight, rising from
 * merge.beforeTurnM before the turn-in to 1 at the apex - every line through a corner meets there - and 1 to its
 * exit. Corners taken above merge.flatShare of the top speed are no corners for this. Built once per race (RNF-01).
 */
export const naturalSetup = (G, track, tables, n, data = LATERAL) => {
  const cfg = data.natural;
  const { m } = G;
  const len = track.length;
  const merge = new Float64Array(m);
  let top = 0;
  for (let j = 0; tables.vRef && j < tables.M; j += 1) top = Math.max(top, tables.vRef[j]);
  (track.corners || []).forEach((corner) => {
    if (!Number.isFinite(corner.apex)) return;
    const tau = tables.apexTau.get(corner.number);
    const v = top > 0 && tau !== undefined ? tables.vRef[Math.min(tables.M - 1, (frac(tau) * tables.M) | 0)] : 0;
    if (v > top * cfg.merge.flatShare) return;
    const rise = Math.max(cfg.merge.minMetres, frac(corner.apex - corner.from) * len + cfg.merge.beforeTurnM);
    const out = frac(corner.to - corner.apex) * len;
    for (let k = 0; k < m; k += 1) {
      const d = track.distShare?.[k] ?? k / m;
      const past = frac(d - corner.apex) * len;
      const before = frac(corner.apex - d) * len;
      const u = past <= out ? 1 : before < rise ? 1 - before / rise : 0;
      merge[k] = Math.max(merge[k], u * u * (3 - 2 * u));
    }
  });
  // The lanes are held against the racing line without its sweeps (a circular Gaussian of `laneSmoothM`), not against
  // the measured centreline: that one wobbles by a metre in places (Monza, Spa, Suzuka) and a car holding its lane from
  // it weaved. What the racing line keeps of that wobble, taken out, is left out of the lane too.
  const lane = smoothedLine(track, cfg.laneSmoothM);
  const spacing = len / m;
  // The room for a lane held from here on: the narrowest of a fight's over the next lookaheadMetres, in the lane's frame.
  const laneLo = new Float64Array(m);
  const laneHi = new Float64Array(m);
  const ahead = Math.max(1, Math.ceil(data.smooth.lookaheadMetres / spacing));
  for (let k = 0; k < m; k += 1) {
    let lo = -Infinity;
    let hi = Infinity;
    for (let q = 0; q <= ahead; q += 1) {
      const at = (k + q) % m;
      lo = Math.max(lo, G.loK[at] + lane[at]);
      hi = Math.min(hi, G.hiK[at] + lane[at]);
    }
    laneLo[k] = lo > hi ? (lo + hi) / 2 : lo;
    laneHi[k] = lo > hi ? (lo + hi) / 2 : hi;
  }
  const none = () => new Float64Array(n).fill(NaN);
  return {
    ...cfg,
    mergeAt: merge,
    laneLo,
    laneHi,
    cap: new Float64Array(n).fill(data.maxRate),
    base: { track, line: lane },
    // The place across the road (from the centreline) the car holds, how far it has merged from it to the racing line
    // (`u`, linear) and the share of the line's own sweep it is carried by (`frame`).
    hold: none(),
    u: new Float64Array(n).fill(1),
    frame: new Float64Array(n).fill(1),
    want: none(),
    raw: none(),
    lane: new Int8Array(n).fill(-1),
    keeping: new Uint8Array(n).fill(1),
    movedAt: new Float64Array(n).fill(-Infinity),
    side: new Int8Array(n),
    share: new Float64Array(n).fill(1),
    freshAt: none(),
    vWas: none(),
  };
};

/** §5.4.4: the kinds of lane - attacking, defending, side by side. Within one, a fight is one move. */
const LANE_KIND = new Uint8Array(LANE_NAMES.length);
[LANE.ATTACK_IN, LANE.ATTACK_OUT, LANE.FEINT].forEach((lane) => { LANE_KIND[lane] = 1; });
[LANE.DEFEND, LANE.COVER].forEach((lane) => { LANE_KIND[lane] = 2; });
[LANE.ALONGSIDE, LANE.SIDE_BY_SIDE].forEach((lane) => { LANE_KIND[lane] = 3; });
LANE_KIND[LANE.CUTBACK] = 4;

/** §5.4.4: an attacker still too far behind its rival to need a lane of its own (duel.js ROLE 1 passing, 3 held). */
const outOfReach = (sim, i) => {
  const N = sim.side.smooth.natural;
  const o = sim.duelOther[i];
  const role = sim.duelRole[i];
  if (o < 0 || (role !== 1 && role !== 3)) return false;
  const behind = (sim.P[o] - sim.P[i] - Math.round(sim.P[o] - sim.P[i])) * sim.tables.length;
  return behind > (role === 1 ? N.reachLengths : N.lookLengths) * sim.side.spec.carLength;
};

/** §5.4.4: is a car beside `i`, or its rival close enough in a corner still being fought for? It then keeps its lane. */
const besideOf = (sim, i) => {
  const G = sim.side;
  const reach = G.smooth.natural.besideLengths * G.spec.carLength;
  for (const j of [sim.ahead[i], sim.behind[i]]) {
    if (j >= 0 && j !== i && sim.active[j] && sim.inPit[j] === 0 && Math.abs(sim.P[i] - sim.P[j] - Math.round(sim.P[i] - sim.P[j])) * sim.tables.length < reach && Math.abs(sim.lat[i] - sim.lat[j]) >= G.spec.carWidth * 0.5) return true;
  }
  return false;
};

const engaged = (sim, i) => {
  const G = sim.side;
  const N = G.smooth.natural;
  const len = sim.tables.length;
  const L = G.spec.carLength;
  const along = (j) => Math.abs(sim.P[i] - sim.P[j] - Math.round(sim.P[i] - sim.P[j])) * len;
  const { tac } = sim;
  if (tac && tac.sbsSqTarget && Number.isFinite(tac.sbsSqTarget[i])) return true;
  const o = sim.duelOther[i];
  if (o >= 0 && along(o) < (sim.duelRole[i] === 1 ? N.passLengths : N.engageLengths) * L) {
    // duel.js ROLE: 1 passing, 2 yielding, 5 side by side; or a claim whose apex has not been judged yet.
    const role = sim.duelRole[i];
    if (role === 1 || role === 2 || role === 5) return true;
    if (tac && tac.ckStage && ((tac.ckStage[i] === 1 && tac.ckOther[i] === o) || (tac.ckStage[o] === 1 && tac.ckOther[o] === i))) return true;
  }
  return besideOf(sim, i);
};

/**
 * OVERTAKE-AI §5.4.4: the target of car `i` as a driver would drive it. One move at a time: a decision puts the car on a
 * lane of the road and it stays there along the straight; a change of mind back the other way waits `holdSec`. With
 * nobody beside it, it never follows a corner on that lane: from the turn-in its line closes on the racing line and
 * meets it at the apex (`mergeAt`), and no new lane is taken until the corner is behind. When the fight is over it
 * glides back over `mergeSec`. The racing line's own sweep is carried by the same share, eased over `frameSec`, so
 * leaving or joining the line never kinks the path.
 */
const naturalTarget = (G, sim, i, target) => {
  const S = G.smooth;
  const N = S.natural;
  const lane = sim.latState[i];
  const line = lineOffsetAt(N.base, sim.P[i]);
  const was = Number.isFinite(S.lineOut[i]) ? S.lineOut[i] : line;
  S.lineOut[i] = line;
  // A stricken car, or one going round it, moves over whatever fight it was in: holding its lane left two abreast stuck.
  const stricken = Boolean(sim.crash && (sim.crash.pullSide[i] || sim.crash.bypassSide[i] || sim.crash.avoid?.of[i] >= 0));
  if (stricken || (lane !== LANE.RACING && !inFight(sim, i))) {
    // Out of its hands (an error, a blue flag, a stricken car): as decided; it merges back from there afterwards.
    S.carry[i] = 0;
    N.keeping[i] = 0;
    N.frame[i] = 1;
    N.lane[i] = lane;
    N.raw[i] = NaN;
    N.want[i] = NaN;
    return clampFor(G, sim, i, sim.P[i], target);
  }
  const here = was + sim.lat[i];
  const x = lineStation(S.track, sim.P[i], G.m);
  const k = Math.floor(x) % G.m;
  const corner = N.mergeAt[k] + (N.mergeAt[(k + 1) % G.m] - N.mergeAt[k]) * (x - Math.floor(x));
  const close = engaged(sim, i);
  const beside = besideOf(sim, i);
  const keep = lane === LANE.RACING || Math.abs(target) < S.deadbandMetres || (!beside && (outOfReach(sim, i) ||
    // Held off, and already on the brakes: too late to show its nose.
    (sim.duelRole[i] === 3 && N.keeping[i] && (N.vWas[i] - sim.v[i]) / sim.dt > N.brakingMps2)));
  if (keep) {
    if (!N.keeping[i]) {
      N.hold[i] = here;
      N.u[i] = Math.abs(sim.lat[i]) < S.deadbandMetres ? 1 : 0;
    }
    N.keeping[i] = 1;
    N.raw[i] = NaN;
    if (!beside) N.u[i] = Math.min(1, N.u[i] + sim.dt / N.mergeSec);
  } else {
    // Already off the line for this fight: the same kind of move, or a car now beside it, asks for no new lane.
    const kind = LANE_KIND[lane];
    const squeeze = Boolean(sim.tac && sim.tac.sbsSqTarget && Number.isFinite(sim.tac.sbsSqTarget[i]));
    const settled = !squeeze && Math.abs(target - N.raw[i]) < N.sameMoveMetres && (kind === LANE_KIND[N.lane[i]] || kind === 3);
    const fresh = N.keeping[i] ? !(beside && !squeeze && kind === 3) : squeeze ? !(Math.abs(target - N.raw[i]) < S.deadbandMetres) : !settled;
    if (N.keeping[i] && !fresh) {
      N.hold[i] = here;
      N.u[i] = 0;
      N.raw[i] = target;
      N.keeping[i] = 0;
      N.lane[i] = lane;
    }
    const road = line + target;
    const side = Math.sign(road - here);
    const back = side !== 0 && side === -N.side[i] && sim.clock - N.movedAt[i] < N.holdSec;
    // Nobody beside and in a corner: the lane waits for the next straight. A swerve back waits too, unless it is a pass.
    if (fresh && !(!close && corner > 0) && !(back && !close)) {
      const same = !N.keeping[i] && Math.abs(road - N.hold[i]) < S.deadbandMetres;
      N.hold[i] = same ? N.hold[i] : road;
      N.u[i] = 0;
      N.freshAt[i] = sim.clock;
      N.raw[i] = target;
      N.keeping[i] = 0;
      N.lane[i] = lane;
      if (side !== 0 && Math.abs(road - here) > S.deadbandMetres) {
        N.movedAt[i] = sim.clock;
        N.side[i] = side;
      }
    }
  }
  let share = Math.max(N.u[i] * N.u[i] * (3 - 2 * N.u[i]), close ? 0 : corner);
  // A rival coming beside half way back to the line: it holds the place it has reached, not the lane it had left.
  if (N.u[i] > 0 || !(share < N.share[i])) N.share[i] = share;
  else {
    if (N.freshAt[i] !== sim.clock) N.hold[i] = here;
    share = 0;
    N.share[i] = 0;
  }
  if (share > 0.999) N.u[i] = 1;
  const ease = sim.dt / Math.max(sim.dt, N.frameSec);
  N.frame[i] += Math.max(-ease, Math.min(ease, share - N.frame[i]));
  S.carry[i] = (1 - N.frame[i]) * (was - line);
  // The lane held is inside the narrowest road ahead.
  const next = (k + 1) % G.m;
  const lo = N.laneLo[k] + (N.laneLo[next] - N.laneLo[k]) * (x - Math.floor(x));
  const hi = N.laneHi[k] + (N.laneHi[next] - N.laneHi[k]) * (x - Math.floor(x));
  let hold = Number.isFinite(N.hold[i]) ? N.hold[i] : line;
  hold = hold < lo ? lo : hold > hi ? hi : hold;
  const out = clampFor(G, sim, i, sim.P[i], (hold - line) * (1 - share));
  N.want[i] = out;
  return out;
};

/**
 * OVERTAKE-AI §5.4.3: the target of car `i` (as decided, before its room clamps it) smoothed - in a fight, clamped by the narrowest
 * room ahead, a change under deadbandMetres not followed, and, in the same lane, a move back the other way held until
 * holdSec after the last change of target (histéresis: no zigzag from a target that comes and goes).
 */
const smoothTarget = (G, sim, i, target) => {
  const S = G.smooth;
  const lane = sim.latState[i];
  if (!inFight(sim, i)) {
    target = clampFor(G, sim, i, sim.P[i], target);
    // Let the car merge back over the same horizon used to commit a
    // lane change. Immediately releasing the frame gives it the whole
    // sideways sweep of the racing line on the first free step.
    const line = lineOffsetAt(S, sim.P[i]);
    if (lane !== LANE.RACING) S.release[i] = 0;
    const t = S.release[i];
    S.carry[i] = t > 0 ? (S.lineOut[i] - line) * t*t*(3-2*t) : 0;
    S.release[i] = Math.max(0, t - sim.dt / Math.max(sim.dt,S.holdSec));
    S.lineOut[i] = line;
    S.tRaw[i] = NaN;
    S.tOut[i] = NaN;
    S.tRoad[i] = NaN;
    S.tLane[i] = lane;
    return target;
  }
  const line = lineOffsetAt(S, sim.P[i]);
  S.release[i] = 1;
  // A new decision (another lane, or the target moved by more than the dead band): the place across the road it asks
  // for is committed to - held in the road's frame, so a car fighting keeps its lane across the road while the racing
  // line sweeps from edge to edge under it (a constant offset from that line zigzagged with every corner).
  const fresh = S.tLane[i] !== lane || !(Math.abs(target - S.tRaw[i]) < S.deadbandMetres);
  if (fresh) {
    const road = line + target;
    // Histéresis: a fresh target back the other way within holdSec of the last one waits (no zigzag from a target that
    // comes and goes), unless the lane itself changed to one that must be obeyed now.
    const back = Number.isFinite(S.tRoad[i]) && sim.clock - S.tHoldAt[i] < S.holdSec && Math.sign(road - (line + sim.lat[i])) !== Math.sign(S.tRoad[i] - (line + sim.lat[i])) && Math.abs(S.tRoad[i] - (line + sim.lat[i])) > S.deadbandMetres;
    if (!back) {
      S.tRoad[i] = road;
      S.tHoldAt[i] = sim.clock;
    }
    S.tRaw[i] = target;
    S.tLane[i] = lane;
  }
  let t = S.tRoad[i] - line;
  const k = cellOf(G, sim.P[i]);
  t = t < S.loA[k] ? S.loA[k] : t > S.hiA[k] ? S.hiA[k] : t;
  // What the room ahead does to the committed place (kerbs that come and go, the road widening and narrowing) moves the
  // target at most targetRate a second; a fresh decision moves it at once.
  let road = t + line;
  if (!fresh && Number.isFinite(S.tOut[i])) {
    const most = S.targetRate * sim.dt;
    road = road > S.tOut[i] + most ? S.tOut[i] + most : road < S.tOut[i] - most ? S.tOut[i] - most : road;
  }
  // The racing line sweeping across the road under a car that holds its place there is the frame moving, not the car
  // steering: like the pit side (HUD-PIT HP-4), that part of the target's change is carried, outside the lateral speed
  // limit - before, the car chased a target running away at the line's speed and overshot it on the far side (zigzag).
  // A new intention does not teleport the chassis to the new reference
  // frame. Keep the last road position even on a feint, cover or cutback.
  S.carry[i] = Number.isFinite(S.tOut[i]) ? S.lineOut[i] - line : 0;
  S.tOut[i] = road;
  S.lineOut[i] = line;
  t = road - line;
  // The room where the car is has the last word.
  return clampFor(G, sim, i, sim.P[i], t);
};

/** §5.4.3: the racing line's offset from the centreline at distance share `d` (trackData line, interpolated). */
const lineOffsetAt = (S, d) => {
  const line = S.line;
  const m = line.length;
  const x = lineStation(S.track, d, m);
  const k = Math.floor(x) % m;
  const k1 = (k + 1) % m;
  return line[k] + (line[k1] - line[k]) * (x - Math.floor(x));
};

/**
 * RF-SIM-07 / OVERTAKE-AI §5.4.3. Give neighbours a common boundary between their intended lanes.
 * Two independent limits against last step's positions let both cars claim the same gap and
 * bounce off the separation solver. Preserve side order and account for the line moving under
 * each car. Only targets change here. Asphalt, grip and the box solver still constrain the move.
 */
export const laneBoundary = (left, right, wantLeft, wantRight, separation) => {
  if (right - left < separation) return (left + right) / 2;
  const half = separation / 2;
  return Math.max(left + half, Math.min(right - half, (wantLeft + wantRight) / 2));
};

const neighbourTargets = (sim, size) => {
  const G = sim.side;
  const order = G.order;
  const len = sim.tables.length;
  const reach = G.smooth.neighbourAlongLengths * G.spec.carLength;
  const S = G.spec.separation;
  const lat = sim.lat;
  for (let a = 0; a < size; a += 1) {
    const i = order[a];
    for (let s = 1; s < size; s += 1) {
      const j = order[(a + s) % size];
      const gap = frac(sim.P[j] - sim.P[i]) * len;
      if (gap >= reach) break;
      // Cars still nose-to-tail must be free to choose opposite lanes around
      // a breakdown. A millimetre of lateral offset is not a lane reservation.
      if (gap >= G.spec.carLength && sim.crash?.pullSide &&
        (sim.crash.pullSide[i] || sim.crash.pullSide[j] || sim.crash.bypassSide[i] || sim.crash.bypassSide[j])) continue;
      const d = lat[j] - lat[i];
      if (Math.abs(d) < 1e-6 || sim.latState[i] === LANE.PIT || sim.latState[j] === LANE.PIT) continue;
      const left = d > 0 ? i : j;
      const right = d > 0 ? j : i;
      // Share free space only once both rivals have established separate lanes.
      // Keep the full clearance to a non-participant or a car still being squeezed.
      let leftLimit = lat[right] - S;
      let rightLimit = lat[left] + S;
      if (Math.abs(d) >= S && inFight(sim, left) && inFight(sim, right)) {
        const mid = laneBoundary(lat[left] + G.smooth.carry[left], lat[right] + G.smooth.carry[right],
          G.target[left], G.target[right], S);
        leftLimit = mid - S / 2;
        rightLimit = mid + S / 2;
      }
      if (G.target[left] > leftLimit) G.target[left] = clampFor(G, sim, left, sim.P[left], leftLimit);
      if (G.target[right] < rightLimit) G.target[right] = clampFor(G, sim, right, sim.P[right], rightLimit);
    }
  }
};

/** OVT-1 (§5.4): the manoeuvre limits of car `i`'s lane (lateral.tactics), or null for the ordinary movement. */
const maneuverOf = (sim, i) => {
  const lim = sim.side.maneuver;
  switch (sim.latState[i]) {
    case LANE.ATTACK_IN:
    case LANE.ATTACK_OUT:
    case LANE.ALONGSIDE:
      return lim.pullOut;
    case LANE.DEFEND:
    case LANE.COVER:
    case LANE.SIDE_BY_SIDE:
      return lim.cover;
    case LANE.FEINT:
      return lim.feint;
    case LANE.CUTBACK:
      return lim.cutback;
    default:
      return null;
  }
};

const lost = (diff, v) => v !== 0 && (Math.abs(diff) < 1e-6 || Math.sign(v) !== Math.sign(diff));

/** Rate- and acceleration-limited move toward the target (SIM-FISICA §3.1 `nV`). */
const steer = (sim, i, dt) => {
  const G = sim.side;
  let { maxRate, maxAccel } = G.data;
  // OVT-1 (§5.4): a car in a manoeuvre lane moves at its manoeuvre's limits, in a corner within the grip left (never
  // slower than the ordinary movement).
  if (G.maneuver) {
    // A pass driven on a DRS straight keeps SIM-C2's lane change (VIEW-09: a car's width in 0.8-1.8 s) until OVT-3's A1.
    // Both cars of it: the defender's room is part of that lane change too.
    const other = sim.duelOther ? sim.duelOther[i] : -1;
    const straight = sim.spPhase && (sim.spPhase[i] !== 0 || (other >= 0 && sim.spPhase[other] !== 0));
    const lim = straight ? null : maneuverOf(sim, i);
    if (lim) {
      const grip = G.maneuver.gripBin[Math.min(G.maneuver.M - 1, (frac(sim.tau[i]) * G.maneuver.M) | 0)];
      maxAccel = Math.max(maxAccel, Math.min(lim.maxAccel, grip));
      maxRate = Math.max(maxRate, lim.maxRate);
    }
    G.maneuver.rate[i] = maxRate;
  }
  // §5.4.4: a driver's lane change, not a side step - within the slip a car shows at its speed, gentler while braking.
  const N = G.smooth && G.smooth.natural;
  if (N) {
    const v = sim.v[i];
    const lane = sim.latState[i];
    const straight = sim.spPhase && sim.spPhase[i] !== 0;
    const lim = straight ? null : lane === LANE.RACING ? (N.u[i] < 1 ? N.back : null) : lane === LANE.CUTBACK ? N.cutback : maneuverOf(sim, i) === (G.maneuver && G.maneuver.cover) ? N.cover : inFight(sim, i) ? N.pullOut : null;
    if (sim.crash?.avoid.of[i] >= 0) maxRate = Math.max(maxRate, N.cover.maxRate);
    if (lim) {
      const grip = G.maneuver ? G.maneuver.gripBin[Math.min(G.maneuver.M - 1, (frac(sim.tau[i]) * G.maneuver.M) | 0)] : Infinity;
      const braking = Number.isFinite(N.vWas[i]) && (N.vWas[i] - v) / dt > N.brakingMps2;
      maxAccel = Math.max(N.minAccel, Math.min(lim.maxAccel, grip)) * (braking ? N.brakingShare : 1);
      maxRate = Math.min(lim.maxRate, Math.max(N.minRate, N.maxSlip * v));
    }
    N.cap[i] = maxRate;
    N.vWas[i] = v;
  }
  // HUD-PIT HP-4 capa 2: a car making for the pit side measures its lateral from the racing line, which moves under it
  // (into the last corner it sweeps across the road): the room's edge moving with it is the line's movement, not the
  // car's - the car is carried by it and steers the rest at its own lateral speed.
  const boxing = sim.latState[i] === LANE.PIT;
  const carried = boxing && Number.isFinite(G.pitTarget[i]) ? G.target[i] - G.pitTarget[i] :
    G.smooth && (inFight(sim, i) || sim.latState[i] === LANE.RACING) ? G.smooth.carry[i] : 0;
  G.pitTarget[i] = boxing ? G.target[i] : NaN;
  const diff = G.target[i] - sim.lat[i] - carried;
  const dist = Math.abs(diff);
  // OVERTAKE-AI §5.4.3: with the smooth movement the acceleration changes at most maxJerk a second (an S-curve), and
  // the move is braked with brakeShare of the acceleration so that it still arrives without overshooting.
  const S = G.smooth && !boxing ? G.smooth : null;
  // Start the next rate-limited step at the target actually available after all neighbours.
  // Otherwise the old, blocked target springs back the instant a rival moves out of range.
  if (S && inFight(sim, i)) {
    S.tOut[i] = G.target[i] + S.lineOut[i];
    if (N && N.u[i] === 0 && Math.abs(G.target[i] - N.want[i]) > 1e-6) N.hold[i] = S.tOut[i];
  }
  const brakeA = S ? maxAccel * S.brakeShare : maxAccel;
  // Reserve the distance consumed while braking over this finite step.
  // The continuous sqrt(2as) alone overshoots near the target and the
  // final clamp then drops all steering speed in one tick.
  const reserve = S ? brakeA * dt * 0.5 : 0;
  const stopSpeed = Math.sqrt(2 * brakeA * dist + reserve * reserve) - reserve;
  // Ease the last few centimetres into a lane. The decay time depends
  // on the available grip, with a full tick of steering anticipation.
  const settling = S ? dist / (dt + maxRate / (2 * maxAccel)) : Infinity;
  const want = dist < 1e-9 ? 0 : Math.sign(diff) * Math.min(maxRate, stopSpeed, settling);
  const dv = want - G.nV[i];
  const step = maxAccel * dt;
  let dvStep = dv > step ? step : dv < -step ? -step : dv;
  // §5.4.4: drifting away from where it wants to be (pushed by the edge or a rival), it is caught at once.
  const caught = N && lost(diff, G.nV[i]);
  if (caught) {
    const grab = G.data.tactics.cover.maxAccel * dt;
    dvStep = dv > grab ? grab : dv < -grab ? -grab : dv;
    if (S) S.aL[i] = dvStep / dt;
  } else if (S) {
    const aPrev = S.aL[i];
    const jStep = (N ? N.maxJerk : S.maxJerk) * dt;
    const a = dvStep / dt;
    const aj = a > aPrev + jStep ? aPrev + jStep : a < aPrev - jStep ? aPrev - jStep : a;
    // Never past the speed wanted (the jerk limit only softens how it is reached).
    dvStep = aj * dt;
    if ((dv >= 0 && dvStep > dv) || (dv <= 0 && dvStep < dv)) dvStep = dv;
    S.aL[i] = dvStep / dt;
  }
  let v = G.nV[i] + dvStep;
  let move = v * dt;
  if ((diff >= 0 && move > diff) || (diff <= 0 && move < diff)) {
    move = diff;
    v = 0;
    if (S) S.aL[i] = 0;
  }
  G.nV[i] = v;
  // §5.4.3: the frame's share of this move is not the car's steering speed (stepLateral leaves it out of nV; before,
  // the speed kept it and the next step carried the line's sweep a second time: the car overshot its place on the road
  // by metres and swung back, a zigzag in every quick swing of the racing line).
  G.carryUsed[i] = carried;
  return sim.lat[i] + carried + move;
};

/** Neighbours in road order (insertion sort on the distance share, nearly sorted already). */
const roadOrder = (sim) => {
  const order = sim.side.order;
  const P = sim.P;
  let size = 0;
  for (let k = 0; k < sim.ringSize; k += 1) {
    const i = sim.ring[k];
    if (sim.active[i] && sim.inPit[i] === 0) order[size++] = i;
  }
  for (let a = 1; a < size; a += 1) {
    const value = order[a];
    const key = frac(P[value]);
    let b = a - 1;
    while (b >= 0 && frac(P[order[b]]) > key) {
      order[b + 1] = order[b];
      b -= 1;
    }
    order[b + 1] = value;
  }
  return size;
};

/** Visit every pair of cars whose boxes overlap along the road (within a car's length), as (behind, ahead). */
const forOverlapping = (sim, size, visit) => {
  const order = sim.side.order;
  const len = sim.tables.length;
  const L = sim.side.spec.carLength;
  for (let a = 0; a < size; a += 1) {
    const i = order[a];
    for (let s = 1; s < size; s += 1) {
      const j = order[(a + s) % size];
      if (frac(sim.P[j] - sim.P[i]) * len >= L) break;
      if (visit(i, j) === false) return false;
    }
  }
  return true;
};

/** GS-07: visit every pair of cars on the road within `reachM` metres along the centreline, as (behind, ahead). */
const forNear = (sim, size, reachM, visit) => {
  const order = sim.side.order;
  const len = sim.tables.length;
  for (let a = 0; a < size; a += 1) {
    const i = order[a];
    for (let s = 1; s < size; s += 1) {
      const j = order[(a + s) % size];
      if (frac(sim.P[j] - sim.P[i]) * len >= reachM) break;
      if (visit(i, j) === false) return false;
    }
  }
  return true;
};

/**
 * Rules 2 and 3: one lateral step for the cars on the road. `roleNone` is duel.js ROLE.NONE;
 * the duel targets (sim.latTarget) and states are duel.js's.
 */
export const stepLateral = (sim, roleNone, mistake, yieldShare) => {
  const G = sim.side;
  const { dt } = sim;
  const W = G.spec.carWidth;
  const S = G.spec.separation;
  const budget = G.data.maxRate * dt;
  const lat = sim.lat;
  const prev = G.prev;
  targets(sim, roleNone, mistake, yieldShare);
  const smooth = G.smooth;
  if (smooth) {
    // §5.4.3: the targets that would run into a car beside are pulled back to it.
    neighbourTargets(sim, roadOrder(sim));
    smooth.vOld.set(G.nV);
  }
  for (let k = 0; k < sim.ringSize; k += 1) {
    const i = sim.ring[k];
    if (!sim.active[i] || sim.inPit[i] !== 0) continue;
    prev[i] = lat[i];
    const free = steer(sim, i, dt);
    // RF-3D-03 / RF-SIM-07. The line can cross a car width between two
    // samples (Shanghai T2-T3). Measure room at the car, not at the start
    // of the cell. Keep those bounds for separation and pair rollbacks.
    const d = sim.P[i];
    const c = cellOf(G, d);
    let lo = G.wheelLo[c];
    let hi = G.wheelHi[c];
    if (G.kerbReach !== null && G.source === "mesh") {
      const room = roadRoomAt(G.track, d);
      const line = lineAt(G.track, d).line;
      lo = Math.max(lo, room.lo - line);
      hi = Math.min(hi, room.hi - line);
      // A cover or feint alone must not steer a car onto the kerb.
      // Keep that space for actual fights and collision avoidance.
      if (!inFight(sim, i) || (!sim.duelRole[i] && (sim.latState[i] === LANE.COVER || sim.latState[i] === LANE.FEINT))) {
        const f = lineStation(G.track, d, G.m) - c;
        const j = (c + 1) % G.m;
        lo = Math.max(lo, G.lo[c] + f * (G.lo[j] - G.lo[c]));
        hi = Math.min(hi, G.hi[c] + f * (G.hi[j] - G.hi[c]));
      }
    }
    G.stepLo[i] = lo;
    G.stepHi[i] = hi;
    lat[i] = Math.max(lo, Math.min(hi, clampFor(G, sim, i, d, free)));
    // How far the edge of the road moved this car (the line running close to the edge).
    G.shift[i] = Math.abs(lat[i] - free);
  }
  const size = roadOrder(sim);
  if (size < 2) return;
  // Push overlapping neighbours apart to the gap kept, each within its lateral speed and the asphalt.
  // Where the edge squeezes the pair, the other car may also move as far as the edge moved its
  // neighbour: the two keep their places relative to each other, the road narrows under them.
  let extra = 0;
  const room = (i, delta) => {
    const k = cellOf(G, sim.P[i]);
    // OVT-1 (§5.4): a car in a manoeuvre moves apart at its own rate.
    const own = G.maneuver ? G.maneuver.rate[i] * dt : budget;
    const most = prev[i] + (delta > 0 ? own + extra : -own - extra);
    const fight = inFight(sim, i);
    const bound = delta > 0 ? Math.min(fight ? G.hiK[k] : G.hi[k], most, G.stepHi[i]) : Math.max(fight ? G.loK[k] : G.lo[k], most, G.stepLo[i]);
    return delta > 0 ? Math.max(0, bound - lat[i]) : Math.min(0, bound - lat[i]);
  };
  // `need` (GS-07): how much further apart the pair must go where drawn; by default the Frenet gap's deficit.
  const push = (i, j, need) => {
    const before = prev[j] - prev[i];
    const sign = before > 0 ? 1 : before < 0 ? -1 : G.target[j] - G.target[i] >= 0 ? 1 : -1;
    // A contact candidate may use the safety margin, never the space
    // occupied by the other car. This does not pull the cars together.
    const spacing = sim.contactRisk?.(i, j) ? W - TOUCH : S;
    const deficit = need === undefined ? spacing - sign * (lat[j] - lat[i]) : need;
    if (deficit <= 1e-9) return true;
    // A car let alongside at a car's width (rule 1) may open the clearance at once; a squeeze from the
    // edge passes on to the neighbour (and on through a group three wide).
    extra = Math.max(G.shift[i], G.shift[j]) + G.spec.clearance;
    G.shift[i] = extra;
    G.shift[j] = extra;
    // Half each way, the rest to whoever still has room.
    let mj = room(j, sign);
    let mi = room(i, -sign);
    const half = deficit / 2;
    let dj = sign > 0 ? Math.min(mj, half) : Math.max(mj, -half);
    let di = sign > 0 ? Math.max(mi, -half) : Math.min(mi, half);
    let left = deficit - Math.abs(dj) - Math.abs(di);
    if (left > 1e-9) {
      mj -= dj;
      mi -= di;
      const more = sign > 0 ? Math.min(mj, left) : Math.max(mj, -left);
      dj += more;
      left -= Math.abs(more);
      di += sign > 0 ? Math.max(mi, -left) : Math.min(mi, left);
    }
    lat[j] += dj;
    lat[i] += di;
    return true;
  };
  // GS-07: two boxes the Frenet gap keeps apart can still touch where they are drawn (side by side in a hairpin
  // each is turned by its own place on the line): such a pair is pushed apart by the depth and the clearance, in
  // the same passes, within the same lateral speed and asphalt, before the Frenet gap is put right again.
  const drawnPush = (i, j) => {
    const depth = drawnPairDepth(G, sim, i, j);
    if (depth > TOUCH) push(i, j, depth + (sim.contactRisk?.(i, j) ? -TOUCH : G.spec.clearance));
    return true;
  };
  for (let pass = 0; pass < G.data.solverPasses; pass += 1) {
    forNear(sim, size, G.reach, drawnPush);
    forOverlapping(sim, size, push);
  }
  // Rule 3: a pair still closer than a car's width keeps last step's places - in the Frenet frame
  // (within a car's length along the centreline) and, GS-07, where the two are drawn.
  const revert = (i, j) => {
    if (lat[i] === prev[i] && lat[j] === prev[j]) return false;
    lat[i] = prev[i];
    lat[j] = prev[j];
    G.nV[i] = 0;
    G.nV[j] = 0;
    return true;
  };
  for (let guard = 0; guard <= 2 * size; guard += 1) {
    let reverted = false;
    forOverlapping(sim, size, (i, j) => {
      if (Math.abs(lat[j] - lat[i]) >= W - 1e-9) return true;
      if (revert(i, j)) reverted = true;
      return true;
    });
    forNear(sim, size, G.reach, (i, j) => {
      if (lat[i] === prev[i] && lat[j] === prev[j]) return true;
      // A move that leaves the pair touching where drawn is kept only if the touch got shallower.
      const depth = drawnPairDepth(G, sim, i, j);
      if (depth > TOUCH && depth > drawnDepthAt(G, sim, i, prev[i], j, prev[j]) + 1e-9 && revert(i, j)) reverted = true;
      return true;
    });
    if (!reverted) break;
  }
  // OVERTAKE-AI §5.4.2 (petición del usuario: «siempre que haya al menos una rueda dentro de la pista»): no place kept
  // by rule 3 (last step's, in a cell where the kerb has ended) leaves a car with no wheel on the track. A car brought
  // back in moves a car beside it on the inside over by as much (within that car's own track limit), and so on
  // through a group abreast, so the boxes still never overlap.
  if (G.kerbReach !== null) {
    const moved = G.wheelMoved;
    let any = false;
    for (let k = 0; k < size; k += 1) {
      const i = G.order[k];
      moved[i] = 0;
      if (lat[i] > G.stepHi[i]) {
        lat[i] = G.stepHi[i];
        moved[i] = 1;
      } else if (lat[i] < G.stepLo[i]) {
        lat[i] = G.stepLo[i];
        moved[i] = 1;
      }
      if (moved[i]) {
        G.wheelClamps += 1;
        any = true;
      }
    }
    const giveWay = (i, j) => {
      if (Math.abs(lat[j] - lat[i]) >= W - 1e-9 || (!moved[i] && !moved[j])) return true;
      // The one not brought in gives way, away from the other, to the gap kept side by side.
      const [stay, go] = moved[i] && !moved[j] ? [i, j] : moved[j] && !moved[i] ? [j, i] : Math.abs(lat[i]) > Math.abs(lat[j]) ? [i, j] : [j, i];
      const away = lat[go] >= lat[stay] ? 1 : -1;
      const want = lat[stay] + away * S;
      lat[go] = away > 0 ? Math.min(G.stepHi[go], Math.max(lat[go], want)) : Math.max(G.stepLo[go], Math.min(lat[go], want));
      moved[go] = 1;
      G.wheelGave += 1;
      return true;
    };
    for (let guard = 0; any && guard < size; guard += 1) {
      const before = G.wheelGave;
      forOverlapping(sim, size, giveWay);
      any = G.wheelGave !== before;
    }
  }
  // A rollback or a wheel clamp can leave the oriented boxes touching.
  // Resolve the remaining constraints inside each car's current road limits.
  // Allow a correction to propagate through a queue. When the full clearance
  // cannot fit across the road, keep at least the physical width of each car.
  const maxPasses = size * G.data.solverPasses;
  for (let pass = 0; pass < 2 * maxPasses; pass += 1) {
    // RF-SIM-07: in a three-wide queue, trying to open the optional clearance can
    // oscillate between two rows (nos88-21). Only if the normal budget ends with
    // a physical overlap, retry once from this step's road-clamped positions,
    // solving both frames without the extra margin.
    if (pass === maxPasses) {
      if (forOverlapping(sim, size, (i, j) => Math.abs(lat[j] - lat[i]) >= W - 1e-9)) break;
      lat.set(G.beforeClearance);
    }
    const clearance = pass < Math.max(size, G.data.solverPasses) ? G.spec.clearance : 0;
    let corrected = false;
    forNear(sim, size, G.reach, (i, j) => {
      const depth = drawnPairDepth(G, sim, i, j);
      const along = frac(sim.P[j] - sim.P[i]) * sim.tables.length;
      const gap = sim.contactRisk?.(i, j) ? 0 : clearance;
      const deficit = along < G.spec.carLength ? W + gap - Math.abs(lat[j] - lat[i]) : 0;
      if (depth <= 0 && deficit <= 1e-9) return true;
      if (pass === 0 && !corrected) G.beforeClearance.set(lat);
      const [left, right] = lat[i] < lat[j] ? [i, j] : [j, i];
      const need = Math.max(deficit, depth + (depth > 0 ? gap : 0));
      const roomLeft = lat[left] - G.stepLo[left];
      const roomRight = G.stepHi[right] - lat[right];
      const dl = Math.min(roomLeft, Math.max(need / 2, need - roomRight));
      const dr = Math.min(roomRight, need - dl);
      lat[left] -= dl;
      lat[right] += dr;
      corrected = true;
      return true;
    });
    if (!corrected) break;
  }
  for (let k = 0; k < size; k += 1) {
    const i = G.order[k];
    G.nV[i] = (lat[i] - prev[i] - G.carryUsed[i]) / dt;
    // §5.4.4: what the edge of the road or a rival moved it by is no steering speed of its own to carry on with.
    if (smooth && smooth.natural && sim.latState[i] !== LANE.PIT) {
      const cap = smooth.natural.cap[i];
      G.nV[i] = G.nV[i] > cap ? cap : G.nV[i] < -cap ? -cap : G.nV[i];
    }
    // §5.4.3: the acceleration the car really had this step (pushed, held or clamped), within the manoeuvres' limit.
    if (smooth) {
      const a = (G.nV[i] - smooth.vOld[i]) / dt;
      const most = G.maneuver ? G.maneuver.pullOut.maxAccel : G.data.maxAccel;
      smooth.aL[i] = a > most ? most : a < -most ? -most : a;
    }
  }
};

/**
 * Attack and defence tactics of the step race (docs/manager/OVERTAKE-AI.md §3, §5; RF-SIM-07, RF-SIM-15, RNF-05,
 * RNF-07). OVT-0 is the scaffolding only: the names of the tactics and of the defender's states, the per-pair and
 * per-car memory the planner of OVT-1..3 will fill (typed arrays reserved once, nothing allocated per step), the fixed
 * ring of past lateral offsets the defender will read with a delay (§5.3, `latRing[n × K]`) and the feature flags of
 * race-physics.json duel.tactics.features. No decision is taken here yet, and with every flag off nothing of this is
 * read by the race: a step race is byte-identical to the one before OVT-0 (tactics.scaffold.test.js).
 *
 * Determinism (OVERTAKE-AI §4.2): every draw a tactic will make goes to its own stream, `${seed}::step::tactics`
 * (stepRace.js sim.streams.tactics); none is added to `::step::duels`, and `::step::start` (startPlanOf's holdSec) is
 * another stream. Balance values only in race-physics.json duel.tactics with its schema (RNF-07).
 */

import physicsData from "../../data/balance/race-physics.json";
import { teamFightBlocked } from "../teamOrders";

/** OVERTAKE-AI §3.1: the attacks A1..A15 (0 = none). Stored per pair in `tac.tactic[i·n + j]` (Uint8). */
export const TACTIC = Object.freeze({
  NONE: 0,
  TOW: 1,
  DIVE: 2,
  LUNGE: 3,
  OUTSIDE: 4,
  CROSSOVER: 5,
  DUMMY: 6,
  PRESSURE: 7,
  POUNCE: 8,
  CHAIN: 9,
  OPPORTUNIST: 10,
  TRAFFIC: 11,
  WET_LINE: 12,
  CUTBACK: 13,
  ABORT: 14,
  ENERGY_PLAN: 15,
});
export const TACTIC_NAMES = Object.freeze(Object.keys(TACTIC).sort((a, b) => TACTIC[a] - TACTIC[b]));

/** OVERTAKE-AI §5.3: the defender's state, per car in `tac.defState[i]` (Uint8). */
export const DEF_STATE = Object.freeze({
  NONE: 0,
  HOLD: 1,
  COVERED: 2,
  CONCEDE: 3,
  SQUEEZE: 4,
  PROTECT: 5,
  ENERGY: 6,
});
export const DEF_STATE_NAMES = Object.freeze(Object.keys(DEF_STATE).sort((a, b) => DEF_STATE[a] - DEF_STATE[b]));

/** The tactics block of race-physics.json (read live: scenarioKit overrides the flags in memory for a scenario). */
export const tacticsSpec = () => physicsData.duel.tactics;

/** OVERTAKE-AI §4.5: whether the function `name` of duel.tactics.features is on (unknown names are off). */
export const featureOn = (name, spec = tacticsSpec()) => Boolean(spec && spec.features && spec.features[name] === true);

/** True if any flag of duel.tactics.features is on: with none, the scaffolding is not even written (RNF-01). */
export const anyFeatureOn = (spec = tacticsSpec()) => {
  const features = spec && spec.features;
  if (!features) return false;
  for (const key in features) if (features[key] === true) return true;
  return false;
};

/** OVERTAKE-AI §2 / SRS 6.2: the duel.tactics.eras row of `year`, or null outside every row. */
export const tacticsEraOf = (year, spec = tacticsSpec()) => {
  const eras = spec && spec.eras;
  if (!Array.isArray(eras) || !Number.isFinite(year)) return null;
  return eras.find((era) => year >= era.from && year <= era.to) || null;
};

/** Whether the tactic `name` (a TACTIC key) is allowed in `year` by its era row (SRS 6.2: nothing out of its era). */
export const tacticAllowed = (name, year, spec = tacticsSpec()) => {
  const era = tacticsEraOf(year, spec);
  return Boolean(era && era.allowed.includes(name));
};

/** Slots of the lateral ring: K = ceil(defence.reactSecMax / dt) (OVERTAKE-AI §5.3), at least one. */
export const latRingSlotsOf = (dt, spec = tacticsSpec()) => Math.max(1, Math.ceil(spec.defence.reactSecMax / dt - 1e-9));

/**
 * The tactics memory of a race of `n` cars on steps of `dt` s (OVERTAKE-AI §5.2, §5.3), reserved once:
 *   per pair (i·n + j, attacker i on j): `tactic` (TACTIC), `feints` (dummies shown), `looks` (attempts looked at);
 *   per car: `planZone` (attack zone of the plan, -1 none), `planLap` (its lap, -1), `tacSide` (side the tactic
 *   chose, −1 left / 0 none / +1 right), `defState` (DEF_STATE), `defSide`, `defMovedAt` (race time of the
 *   defender's one move, -1 none);
 *   `latRing[i·K + k]`: car i's lateral offset k pushes ago (ring with head `latHead`, `latCount` pushes so far).
 * `calls` counts tactic calls (the deterministic RNF-01 counter of OVERTAKE-AI §6).
 */
export const tacticsSetup = (n, dt, spec = tacticsSpec()) => {
  const K = latRingSlotsOf(dt, spec);
  return {
    n,
    K,
    tactic: new Uint8Array(n * n),
    feints: new Uint8Array(n * n),
    looks: new Uint16Array(n * n),
    planZone: new Int16Array(n).fill(-1),
    planLap: new Int32Array(n).fill(-1),
    tacSide: new Int8Array(n),
    defState: new Uint8Array(n),
    defSide: new Int8Array(n),
    defMovedAt: new Float64Array(n).fill(-1),
    latRing: new Float64Array(n * K),
    latHead: 0,
    latCount: 0,
    calls: 0,
    // OVT-1 (§5.5): the claim of each attacker between its attack point and the corner's apex (and exit): the car
    // claimed (-1 none), the stage (1 to the apex, 2 to the exit), the apex and exit time shares, the corner's sign and
    // number, the attacker's side, the overlap it achieves (ovAch), whether it locked, its contact shape and the row of
    // the duel log kept back until the road settles it.
    ckOther: new Int32Array(n).fill(-1),
    ckStage: new Uint8Array(n),
    ckApexTau: new Float64Array(n),
    ckExitTau: new Float64Array(n),
    ckSign: new Int8Array(n),
    ckSide: new Int8Array(n),
    ckCorner: new Int32Array(n),
    ckZone: new Int32Array(n),
    ckAch: new Float64Array(n),
    ckLock: new Uint8Array(n),
    // PISTA-FLUIDA PF-4: 1 once claim `a` owned its corner at the apex (duel.js apexCheck), for the exit (exitCheck).
    ckOwned: new Uint8Array(n),
    // A held attempt with overlap driven to it until the apex (a "look", OVERTAKE-AI §5.5).
    ckLook: new Uint8Array(n),
    ckLateM: new Float64Array(n),
    // The attempt's base chance (lineChance), for a dive that executes a held attempt again (diveStep).
    ckChance: new Float64Array(n),
    // Its execution quantile u (the duel stream's draw), for the same dive (diveStep → duel.js upgradeDive).
    ckU: new Float64Array(n),
    ckEntry: new Array(n).fill(null),
    contactH: new Float64Array(n).fill(1),
    // OVT-1 (§5.6): SIDE_BY_SIDE, on the attacker's index: the other car, apexes so far, the last corner, the exit to
    // settle at (-1 none) and the straight after it.
    sbsOther: new Int32Array(n).fill(-1),
    sbsCorners: new Uint8Array(n),
    sbsCorner: new Int32Array(n),
    sbsLast: new Int32Array(n),
    sbsExitTau: new Float64Array(n).fill(-1),
    sbsStraight: new Float64Array(n),
    sbsSince: new Float64Array(n),
    // OVT-1 (§5.7): the time a manoeuvre costs each car, paid as a lift (costs.liftFactor) in stepRace advance.
    tcDelay: new Float64Array(n),
    // OVT-2 (§5.3): the defender's decision for one braking zone - the zone (-1 none), the attacker's lap it is for, the
    // attacker it reads, the probability it had of covering (p of openDuel's renormalisation), whether the early window
    // has been looked at, the moves made in this braking (direction changes, "una maniobra"), the side it covered to and
    // the zone's exit (its lane until then), the time share where its braking starts, and a move begun in the braking.
    defZone: new Int16Array(n).fill(-1),
    defLap: new Int32Array(n).fill(-1),
    defFor: new Int16Array(n).fill(-1),
    defP: new Float64Array(n),
    defEarly: new Uint8Array(n),
    defMoves: new Uint8Array(n),
    coverSide: new Int8Array(n),
    coverExitTau: new Float64Array(n).fill(-1),
    // Where each car was at the last defenceStep (it runs before the cars move, when tau0 is still tau).
    coverSeenTau: new Float64Array(n).fill(-1),
    // A1 (§3.1): the side a follower has pulled out of the tow to on a straight (0 in line).
    towAgainAt: new Float64Array(n),
    towSide: new Int8Array(n),
    brakeMove: new Uint8Array(n),
    weave: new Uint8Array(n),
    // D9 / D8b (§5.8): until when the winner of a corner protects its exit, and per pair (b·n + a) until when `b` may
    // re-pass `a` on the straight after a dive whatever rePassHeld says.
    protectUntil: new Float64Array(n),
    repassUntil: new Float64Array(n * n),
    // "Una maniobra" (§7.2): brakings with a decision, of them with two direction changes, weaves, and decisions by state.
    moveStats: { brakings: 0, double: 0, weaves: 0, brakeMoves: 0, states: new Uint32Array(DEF_STATE_NAMES.length) },
    // A2 on the road (08/12/2026): the braking a car decided its dive for (zone, lap, car ahead) and what came of it.
    diveZone: new Int16Array(n).fill(-1),
    diveLap: new Int32Array(n).fill(-1),
    diveFor: new Int16Array(n).fill(-1),
    diveDone: new Uint8Array(n),
    diveWhy: new Int8Array(n).fill(-1),
    // Every decision (a few a lap): { car, other, zone, lap, why: "dive" | a reason, p } - for the tests and scripts.
    diveLog: [],
    diveStats: { situations: 0, dived: 0, refused: 0, opened: 0, straight: 0, upgraded: 0, upgradedPass: 0, reasons: {}, waits: {} },
    // The guard of duel.js openDuel that refused the last dive (one of DIVE_REASONS), or null.
    lateRefusal: null,
  };
};

/** Write every car's lateral offset (`sim.lat`) into the ring: O(n), nothing allocated (OVERTAKE-AI §5.3). */
export const latRingPush = (sim) => {
  const tac = sim.tac;
  const { K, n, latRing } = tac;
  const head = tac.latHead;
  const lat = sim.lat;
  for (let i = 0; i < n; i += 1) latRing[i * K + head] = lat[i];
  tac.latHead = (head + 1) % K;
  if (tac.latCount < K) tac.latCount += 1;
};

/**
 * Car i's lateral offset `back` pushes ago (0 = the last push), clamped to what the ring holds; NaN before the first
 * push. The defender's delayed reading of OVT-2 (`lat_att(t − reactSec)`) reads it.
 */
export const latAgo = (tac, i, back) => {
  if (tac.latCount === 0) return NaN;
  const k = Math.min(Math.max(0, Math.floor(back)), tac.latCount - 1);
  const slot = (tac.latHead - 1 - k + tac.K * 2) % tac.K;
  return tac.latRing[i * tac.K + slot];
};

// ------------------------------------------------------------ OVT-1: geometry that decides (OVERTAKE-AI §4.3, §5.5-5.7, §5.12)

const fracOf = (value) => value - Math.floor(value);
const wrapHalfOf = (value) => value - Math.round(value);

/** OVT-1: the era block of `year` (duel.tactics.blocks; the nearest end outside them), for σ, overlapOffset and norms. */
export const tacticsBlockOf = (year, spec = tacticsSpec()) => {
  const blocks = spec.blocks;
  const found = blocks.find((block) => year >= block.from && year <= block.to);
  if (found) return found;
  return year < blocks[0].from ? blocks[0] : blocks[blocks.length - 1];
};

/**
 * OVT-1 (§5.5, §4.4): the circuit class of the overlap offset - "street" (duel.tactics.classes.streetRefs), "power"
 * (the circuit profile's power ≥ classes.powerMin) or "balanced".
 */
export const circuitClassOf = (street, profile, spec = tacticsSpec()) => {
  if (street) return "street";
  return profile && Number(profile.power) >= spec.classes.powerMin ? "power" : "balanced";
};

const EPS = 1e-9;
export const logit = (p) => {
  const q = p < EPS ? EPS : p > 1 - EPS ? 1 - EPS : p;
  return Math.log(q / (1 - q));
};
export const sigmoid = (x) => 1 / (1 + Math.exp(-x));

/**
 * OVT-1 (OVERTAKE-AI §5.5 step 2; RF-SIM-07, RF-SIM-15): the execution of an attempt. The duel stream's `success` draw is
 * read as the attacker's execution quantile `u` (how much later it manages to brake); with the base chance `p`, the
 * overlap predicted at the attack point `ovPred` (duel.js, lateBrakeMetresOf) and the era's spread `sigma` (car
 * lengths):
 *   p'    = σ(logit p + (ovPred − claimOverlap)/sigma + offset)
 *   ovAch = claimOverlap + sigma·(logit p' − logit u)
 * so that ovAch ≥ claimOverlap exactly when u < p'. `offset` is overlapOffset[class][block] (scripts/measureOverlap.js:
 * the mean of p' over the attempts of a circuit class and era equals the mean of p). Pure.
 */
export const executionOverlap = ({ p, u, ovPred, claimOverlap, sigma, offset = 0 }) => {
  const pPrime = sigmoid(logit(p) + (ovPred - claimOverlap) / sigma + offset);
  const ovAch = claimOverlap + sigma * (logit(pPrime) - logit(u));
  return { pPrime, ovAch };
};

/**
 * OVT-1 (§5.5): the late braking (metres beyond the defender's braking point) that brings an attacker `gapM` behind
 * (centre to centre) to an overlap `ov` of a car at the turn-in - the inverse of duel.js's overlap
 * (late − max(0, gapM − L))/L - with `ov` capped at claim.maxOverlap (past that it is simply ahead).
 */
export const lateMetresFor = (ov, gapM, L, spec = tacticsSpec()) => Math.min(ov, spec.claim.maxOverlap) * L + Math.max(0, gapM - L);

/**
 * OVT-1 (§5.5): the most an attacker can out-brake the defender before it locks - claim.lockMetres: a share of the
 * zone's braking metres (trackTables brakeM; base without them) plus the attacker's braking z, by era block, at least min;
 * none in a zone that sheds less than minDropKmh.
 */
export const lockMetresOf = (brakingZ, block, brakeM = 0, brakeDrop = Infinity, spec = tacticsSpec()) => {
  const lock = spec.claim.lockMetres;
  // A corner taken without braking (a kink) has no braking to overdo: no lock there (the tow decides, §5.2.1).
  if (brakeDrop < lock.minDropKmh) return Infinity;
  const era = lock.eraFactor[block.key] ?? 1;
  const room = brakeM > 0 ? lock.share * brakeM : lock.base;
  return Math.max(lock.min, (room + lock.braking * (Number.isFinite(brakingZ) ? brakingZ : 0)) * era);
};

/**
 * OVT-1 (OVERTAKE-AI §2, §5.5 step 3; FIA F1 Driving Standards Guidelines v4.1): who owns the corner whose sign is
 * `sign` (+ right-hander) between attacker `a` and defender `b`, read on the real boxes of lateral.js now. `ov` is the
 * attacker's overlap in car lengths (1 − centre gap / L: 0 nose on the defender's gearbox, 1 level, > 1 ahead).
 *   inside  (the attacker's side of the defender is the corner's): the attacker owns it once its nose reaches the
 *           defender's mirror, claim.mirrorShare of a length behind the defender's nose (ov ≥ 1 − mirrorShare);
 *   outside the attacker owns it only ahead at the apex (ov ≥ 1 + claim.outsideAhead);
 *   the defender owns it while the attacker is short of `claimOverlap` (or in file behind it); a whole length ahead the
 *   attacker owns it on any side; in between nobody does (SIDE_BY_SIDE).
 * Returns { owner: +1 attacker, −1 defender, 0 nobody, ov, inside }. Pure.
 */
export const claimOwner = (sim, a, b, sign, claimOverlap, spec = tacticsSpec()) => {
  const L = sim.side.spec.carLength;
  const W = sim.side.spec.carWidth;
  const ov = 1 + (wrapHalfOf(sim.P[a] - sim.P[b]) * sim.tables.length) / L;
  const dLat = sim.lat[a] - sim.lat[b];
  // In file (less than half a car's width apart sideways) the attacker is behind whatever the distance says.
  const abreast = Math.abs(dLat) >= W * spec.claim.abreastShare;
  const inside = abreast && Math.sign(dLat) === Math.sign(sign || 1);
  let owner = 0;
  // A whole length ahead (no overlap left) the corner is the attacker's whatever the side; otherwise the rules above.
  if (ov >= 2) owner = 1;
  else if (!abreast || ov < claimOverlap) owner = -1;
  else if (inside ? ov >= 1 - spec.claim.mirrorShare : ov >= 1 + spec.claim.outsideAhead) owner = 1;
  return { owner, ov, inside };
};

/**
 * OVT-1 (OVERTAKE-AI §5.12; RF-SIM-09): the shape of a touch, `h` (mean 1 over an era's attempts after
 * contact.norm): where touches happen and which end the race. High with 10-30 % overlap on the inside, on the exit of a
 * long corner, in a lane narrower than shape.narrowWidths; low with a clear owner, between team-mates, or more than
 * half alongside with a car's width to spare. `phase` "entry" | "exit". Pure; stepCollision is not touched (§4.6).
 */
export const contactShape = ({ phase = "entry", overlap = 0, inside = true, laneWidths = 2, kind = "medium", owner = 0, teammates = false, conceded = false }, spec = tacticsSpec()) => {
  const s = spec.contact.shape;
  let h = 1;
  if (inside && overlap >= s.lowOverlap && overlap < s.highOverlap) h *= s.partOverlap;
  if (phase === "exit" && kind === "long") h *= s.longExit;
  if (laneWidths < s.narrowWidths) h *= s.narrow;
  if (owner !== 0) h *= s.clearOwner;
  if (teammates) h *= s.teammates;
  if (overlap > s.wideOverlap && laneWidths >= s.roomWidths) h *= s.wideRoom;
  // OVT-2 (D5): a defender that concedes leaves the room.
  if (conceded) h *= s.conceded;
  return h;
};

/** OVT-1 (§5.12): the era's normalisation of contactShape (duel.tactics.contact.norm[block]): { chance, severity }. */
export const contactNormOf = (block, spec = tacticsSpec()) => spec.contact.norm[block.key] || { chance: 1, severity: 1 };

/**
 * OVT-1 (OVERTAKE-AI §5.6, §5.7; RF-SIM-07): SIDE_BY_SIDE, every step after the duels are settled (duel.js
 * defenceExitStep). A pair enters it at a claimed corner's apex with ≥ claimOverlap and no owner (duel.js), and fights
 * from corner to corner: at each apex the car on the inside has the priority (in a slow corner the outside one gives
 * way, lateral.js alongsideStep) and the outside one runs longer (costs.sideBySide, paid as lifts, no draw), the
 * inside one gaining sbs.apexGainLengths; each keeps the side it had, so in alternating corners they swap inside and
 * outside by themselves. It is settled at a corner's exit with one sbs.resolveLengths ahead and sbs.minStraightM of
 * straight after it, or after sbs.maxCorners apexes by whoever is ahead then (the last corner's claim), or at once if
 * they drift two lengths apart. `ops` are duel.js's state changes (resolve to a pass or a hold, end without one): this
 * module never imports duel.js. Draws nothing (RNF-05).
 */
export const sideBySideStep = (state, ops, spec = tacticsSpec()) => {
  const sim = state._sim;
  const tac = sim.tac;
  if (!tac || !tac.sbsOther) return;
  const S = spec.sbs;
  const C = spec.costs.sideBySide;
  const len = sim.tables.length;
  const L = sim.side.spec.carLength;
  const apexes = sim.tables.apexes || [];
  for (let a = 0; a < sim.n; a += 1) {
    const b = tac.sbsOther[a];
    if (b < 0) continue;
    tac.calls += 1;
    const live = sim.active[a] && sim.active[b] && sim.inPit[a] === 0 && sim.inPit[b] === 0 && !state.safetyCar && !sim.red && sim.duelOther[a] === b && sim.duelOther[b] === a && sim.duelRole[a] === ops.ROLE_SBS && sim.duelRole[b] === ops.ROLE_SBS;
    if (!live) {
      ops.endSbs(state, a, b, "broken");
      continue;
    }
    const d = wrapHalfOf(sim.P[a] - sim.P[b]) * len;
    const front = d >= 0 ? a : b;
    const back = front === a ? b : a;
    const from = fracOf(sim.tau0[front]);
    const to = fracOf(sim.tau[front]);
    for (let k = 0; k < apexes.length; k += 1) {
      const apex = apexes[k];
      if (!(to >= from ? apex.tau > from && apex.tau <= to : apex.tau > from || apex.tau <= to)) continue;
      tac.sbsCorners[a] += 1;
      tac.sbsLast[a] = apex.corner;
      tac.sbsExitTau[a] = apex.exitTau;
      tac.sbsStraight[a] = apex.straightAfterM;
      // Who is inside of this corner: the car whose side of the other is the corner's.
      const sideA = Math.sign(sim.lat[a] - sim.lat[b]) || 1;
      const inner = sideA === apex.sign ? a : b;
      const outer = inner === a ? b : a;
      const vApex = Math.max(10, sim.v[inner] || 0);
      const outerBehind = outer === back && Math.abs(d) > S.pushedBehindLengths * L;
      tac.tcDelay[inner] += C.insideSec;
      tac.tcDelay[outer] += (outerBehind ? C.pushedSec : C.outsideSec) + (S.apexGainLengths * L) / vApex;
    }
    const exitAt = tac.sbsExitTau[a];
    let resolve = Math.abs(d) >= S.driftLengths * L;
    if (!resolve && exitAt >= 0 && (to >= from ? exitAt > from && exitAt <= to : exitAt > from || exitAt <= to)) {
      tac.sbsExitTau[a] = -1;
      resolve = (Math.abs(d) >= S.resolveLengths * L && tac.sbsStraight[a] >= S.minStraightM) || tac.sbsCorners[a] >= S.maxCorners;
    }
    if (resolve) ops.resolveSbs(state, a, b, front);
  }
};

// ------------------------------------------------------------ OVT-2: the defender (OVERTAKE-AI §3.2, §5.3, §5.8, §5.10-5.11)

/**
 * OVT-2 (§5.3; RF-STF-02): the share of a defender's cover decided early (COVER_EARLY) - by the style it runs
 * (car.defence, set by race.js aiDefenceStyleOf or the pit wall: read, never written) and less with more defending (a
 * good defender waits to see the side). Pure.
 */
export const earlyShareOf = (style, defendingZ, spec = tacticsSpec()) => {
  const e = spec.defence.earlyShare;
  const base = style === "block" ? e.block : style === "holdRacingLine" ? e.holdRacingLine : e.holdCarBehind;
  return Math.min(1, Math.max(0, base - (Number.isFinite(defendingZ) ? defendingZ : 0) * e.defending));
};

/**
 * OVT-2 (§5.3 step 1, §5.10): the defender's reaction time - defence.reactSec base less its defending z, with `noise`
 * (a draw of the tactics stream, standard uniform), at least min, never past reactSecMax (the ring holds no more), and
 * lengthened by the spray it throws when the attacker sits in its plume (half of it out of the plume). Pure.
 */
export const reactSecOf = ({ defendingZ = 0, noise = 0.5, spray = 0, dLat = 0 }, spec = tacticsSpec()) => {
  const D = spec.defence;
  const r = D.reactSec;
  const plume = Math.abs(dLat) < D.mirror.inPlumeWidth ? 1 : 0.5;
  const base = Math.max(r.min, r.base - defendingZ * r.defending + (noise - 0.5) * 2 * r.noise);
  return Math.min(D.reactSecMax, base * (1 + D.mirror.spray * spray * plume));
};

/**
 * OVT-2 (§5.3 step 1): the side the attacker shows - sign(lat_att(t − reactSec) − lat_def) when that is more than
 * showMetres - read from the ring (latAgo); 0 when it shows none. Pure.
 */
export const shownSideOf = (sim, att, def, reactSec, spec = tacticsSpec()) => {
  const back = Math.round(reactSec / sim.dt);
  const past = latAgo(sim.tac, att, back);
  if (!Number.isFinite(past)) return 0;
  const d = past - sim.lat[def];
  return Math.abs(d) > spec.defence.showMetres ? Math.sign(d) : 0;
};

const setDef = (tac, a, state) => {
  tac.defState[a] = state;
  tac.moveStats.states[state] += 1;
};

/** OVT-2 (§5.3 step 4): the defender `a` moves to `side` (one move; a second only as a 1976-93 weave). */
const coverTo = (sim, a, side, zone, early, spec) => {
  const tac = sim.tac;
  if (tac.coverSide[a] !== 0 && tac.coverSide[a] !== side) tac.defMoves[a] += 1;
  else if (tac.coverSide[a] === 0) tac.defMoves[a] += 1;
  tac.coverSide[a] = side;
  tac.coverExitTau[a] = zone.exitTau;
  tac.defSide[a] = side;
  tac.defMovedAt[a] = sim.clock;
  setDef(tac, a, DEF_STATE.COVERED);
  // D2/D3 (§5.7): what covering costs on the way into the corner (a tighter entry, the throttle later), as a lift.
  tac.tcDelay[a] += early ? spec.costs.coverEarly.sec : spec.costs.coverLate.sec;
};

/**
 * OVT-2 (OVERTAKE-AI §5.3; RF-SIM-07, RF-STF-02, RF-SIM-05, RF-SIM-15): the defenders' decisions this step, between
 * alongsideStep and advance (stepRace.js stepOnce), only for the pairs where the car behind is within its attack gap
 * (× defence.gateFactor). For each pair, once per braking zone of the attacker:
 *   early window (the defender earlyCoverM from its braking point): COVER_EARLY with the early share of
 *     coverChanceOf, to the inside;
 *   late window (the attacker lateLeadSec from its attack point): CONCEDE (an attacker concedePace s a lap faster, with
 *     concedeShare), COVER_LATE with the rest of coverChanceOf to the side read from the ring with the defender's
 *     reaction (the inside if none shows), ENERGY (D11) with the battery for it, or HOLD.
 * The probability of covering stays coverChanceOf's, so openDuel's renormalisation keeps the passes per attempt. The
 * draws are the tactics stream's, one per window looked at (RNF-05). A covering defender keeps its lane (LANE.COVER)
 * to the zone's exit. `ops` (stepRace.js): coverChanceOf, triggerOf, dAt, sprayOf, energyDefend. Nothing of the
 * narration is read.
 */
export const defenceStep = (state, ops, spec = tacticsSpec()) => {
  const sim = state._sim;
  const tac = sim.tac;
  const D = spec.defence;
  const attacks = sim.tables.attacks;
  const len = sim.tables.length;
  const stream = sim.streams.tactics;
  const year = sim.rules.year ?? state.year;
  const era = tacticsEraOf(year, spec);
  // The cover lanes end at their zone's exit, crossed between the last step and this one (defenceStep runs before the
  // cars move, so the crossing is read against where the car was last time).
  for (let a = 0; a < sim.n; a += 1) {
    const to = fracOf(sim.tau[a]);
    const from = tac.coverSeenTau[a] >= 0 ? tac.coverSeenTau[a] : to;
    tac.coverSeenTau[a] = to;
    if (tac.coverSide[a] === 0) continue;
    const at = tac.coverExitTau[a];
    if (!sim.active[a] || sim.inPit[a] !== 0 || (to >= from ? at > from && at <= to : at > from || at <= to)) tac.coverSide[a] = 0;
  }
  if (state.safetyCar || sim.red) return;
  for (let i = 0; i < sim.n; i += 1) {
    const a = sim.ahead[i];
    if (a < 0 || !sim.active[i] || !sim.active[a] || sim.inPit[i] !== 0 || sim.inPit[a] !== 0 || sim.lapDiff[i] !== 0) continue;
    if (!(sim.gapS[i] <= ops.triggerOf(i) * D.gateFactor)) continue;
    const team = state.cars[i].teamId;
    if (state.cars[i].isUser && state.cars[a].teamId === team && teamFightBlocked(state, team)) continue;
    // A cover is made at speed into a braking zone (never off the grid or pulling away: defence.minKmh).
    if (!(sim.v[a] * 3.6 >= D.minKmh)) continue;
    // Already fighting (a claim, a pass, side by side, or the attacker pulling out on a DRS straight): no new move.
    if (sim.duelRole[a] !== 0 || sim.duelRole[i] !== 0 || (sim.spPhase && sim.spPhase[i] !== 0)) continue;
    const ti = fracOf(sim.tau[i]);
    let z = -1;
    let best = 2;
    for (let k = 0; k < attacks.length; k += 1) {
      const f = fracOf(attacks[k].tau - ti);
      if (f < best) {
        best = f;
        z = k;
      }
    }
    if (z < 0) continue;
    const zone = attacks[z];
    const lapKey = sim.laps[i] + (zone.tau < ti ? 1 : 0);
    if (tac.defZone[a] !== z || tac.defLap[a] !== lapKey || tac.defFor[a] !== i) {
      // A new braking for this defender: its last one is counted for "una maniobra" and forgotten.
      if (tac.defZone[a] >= 0 && tac.defMoves[a] > 0) {
        tac.moveStats.brakings += 1;
        if (tac.defMoves[a] >= 2) tac.moveStats.double += 1;
      }
      tac.defZone[a] = z;
      tac.defLap[a] = lapKey;
      tac.defFor[a] = i;
      tac.defEarly[a] = 0;
      tac.defMoves[a] = 0;
      tac.defP[a] = 0;
      tac.brakeMove[a] = 0;
      tac.weave[a] = 0;
      tac.defState[a] = DEF_STATE.NONE;
    }
    const st = tac.defState[a];
    if (st === DEF_STATE.CONCEDE || st === DEF_STATE.ENERGY || st === DEF_STATE.HOLD) continue;
    tac.calls += 1;
    const defender = state.cars[a];
    const attacker = state.cars[i];
    const defZ = ops.skillZ(defender, "defending");
    const style = defender.defence;
    const pCover = ops.coverChanceOf(defender, style);
    const pEarly = pCover * earlyShareOf(style, defZ, spec);
    const pace = (defender.expected ?? 0) - (attacker.expected ?? 0);
    const concedeP = pace >= D.concedePace ? D.concedeShare : 0;
    // The probability of covering this attempt under the whole policy (early cover, else a late one unless it concedes):
    // openDuel's p, so p·coveredFactor + (1 − p)·open = 1 holds attempt by attempt.
    const pTotalOf = (early) => {
      const e = early ? pEarly : 0;
      const late = early ? (pEarly < 1 ? (pCover - pEarly) / (1 - pEarly) : 0) : pCover;
      return e + (1 - e) * (1 - concedeP) * late;
    };
    // Metres from the defender to its braking point (the attack point is approachMetres before it).
    const toAttackM = fracOf(ops.dAt(zone.tau) - sim.P[a]) * len;
    const toBrakeM = toAttackM > len / 2 ? toAttackM - len + ops.approachMetres : toAttackM + ops.approachMetres;
    if (st === DEF_STATE.COVERED) {
      // 1976-1993 (§2, eras[].preRuleWeave): a second move after the attacker switches side, with its own touch.
      if (era && era.preRuleWeave > 0 && !tac.weave[a] && best * sim.budget[i] <= D.lateLeadSec) {
        tac.weave[a] = 1;
        const shown = shownSideOf(sim, i, a, D.reactSec.base, spec);
        if (shown !== 0 && shown !== tac.coverSide[a] && stream.next() < era.preRuleWeave) {
          coverTo(sim, a, shown, zone, false, spec);
          tac.moveStats.weaves += 1;
        }
      }
      continue;
    }
    if (!tac.defEarly[a] && toBrakeM <= D.earlyCoverM && best * sim.budget[i] > D.lateLeadSec) {
      tac.defEarly[a] = 1;
      tac.defP[a] = pTotalOf(true);
      if (stream.next() < pEarly) coverTo(sim, a, zone.sign || 1, zone, true, spec);
      continue;
    }
    if (best * sim.budget[i] > D.lateLeadSec) continue;
    // The late window: the defender reads the attacker and makes its one decision.
    const pLate = tac.defEarly[a] ? (pEarly < 1 ? (pCover - pEarly) / (1 - pEarly) : 0) : pCover;
    tac.defP[a] = pTotalOf(tac.defEarly[a] === 1);
    if (concedeP > 0 && stream.next() < concedeP) {
      setDef(tac, a, DEF_STATE.CONCEDE);
      continue;
    }
    const dLat = sim.lat[i] - sim.lat[a];
    const react = reactSecOf({ defendingZ: defZ, noise: stream.next(), spray: ops.sprayOf(a), dLat }, spec);
    const shown = shownSideOf(sim, i, a, react, spec);
    if (stream.next() < pLate) {
      // §5.3 step 5: a move begun with the defender already in its braking - from brakeMoveFrom only an aggressive one.
      const inBraking = toBrakeM <= 0;
      if (inBraking && era && year >= era.brakeMoveFrom && ops.skillZ(defender, "aggression") < D.brakeMove.aggressionMin) {
        setDef(tac, a, DEF_STATE.HOLD);
        continue;
      }
      if (inBraking) {
        tac.brakeMove[a] = 1;
        tac.moveStats.brakeMoves += 1;
      }
      coverTo(sim, a, shown || zone.sign || 1, zone, false, spec);
      continue;
    }
    // D11 (§5.11): no cover - with the era's energy and the battery for it, the threatened straight on extra deployment.
    if (ops.energyDefend && ops.energyDefend(state, a, i, zone, best * sim.budget[i])) {
      setDef(tac, a, DEF_STATE.ENERGY);
      continue;
    }
    setDef(tac, a, DEF_STATE.HOLD);
  }
};

/**
 * OVT-2 (§5.3 step 3): the cover of defender `ahead` against attacker `i` at zone `z`, if its decision was for this
 * attempt: { covered, p, side, state } (side: the side it covered to, 0 none); null if it decided nothing for it (the
 * duel stream's `covered` draw stands then, as before OVT-2).
 */
export const coverFor = (sim, i, ahead, z) => {
  const tac = sim.tac;
  if (tac.defFor[ahead] !== i || tac.defZone[ahead] !== z || tac.defState[ahead] === DEF_STATE.NONE) return null;
  const state = tac.defState[ahead];
  return { covered: state === DEF_STATE.COVERED, p: tac.defP[ahead], side: state === DEF_STATE.COVERED ? tac.defSide[ahead] : 0, state };
};

/**
 * OVT-2 (§3.2 D8, §5.8): the switchback's chance factor from the corner after the one lost - towardFactor when N+1
 * turns towards the passed car's side (it was on the outside of N: N+1 of the other sign) within nearMetres, else
 * awayFactor - and cut by the winner's PROTECT_EXIT. Pure.
 */
export const switchbackFactorOf = ({ zoneSign = 1, next = null, protect = false }, spec = tacticsSpec()) => {
  const S = spec.defence.switchback;
  const toward = next && next.sign === -zoneSign && next.metres <= S.nearMetres;
  return (toward ? S.towardFactor : S.awayFactor) * (protect ? 1 - spec.defence.protect.switchbackCut : 1);
};

// ------------------------------------------------------------ A1: out of the tow on a straight (OVERTAKE-AI §3.1, §5.2.1)

/**
 * OVERTAKE-AI §3.1 A1 (RF-SIM-06, RF-SIM-07; flag towPullOut): every step before the cars move, the followers on a
 * full-throttle straight decide whether to pull out of the tow. In the wake ≤ attack.tow.pullOutLengths (nose to tail),
 * closing - or with the tow giving it - ≥ minCloseKmh and with ≥ minSec to its attack point, a follower moves to the inside of the next attack
 * zone's corner (the other side if there is no room there); it comes back in line if it drops > dropLengths back,
 * reaches a corner, or a duel takes over. Only the side is decided here: whether it gets alongside before braking is
 * the physical wake's (the extra speed fades with inertia out of the wake, wakePhysics.js) and the boxes' (lateral.js).
 * On a DRS straight SIM-C2's pass is the one that pulls out. `ops` (stepRace.js): mayAttack, fullAt, cornerAt, roomAt,
 * dAt, approachMetres. Draws nothing.
 */
export const towPullOutStep = (state, ops, spec = tacticsSpec()) => {
  const sim = state._sim;
  const tac = sim.tac;
  const C = spec.attack.tow;
  const L = sim.side.spec.carLength;
  const len = sim.tables.length;
  const attacks = sim.tables.attacks;
  const neutral = Boolean(state.safetyCar) || Boolean(sim.red);
  for (let i = 0; i < sim.n; i += 1) {
    const a = sim.ahead[i];
    const straight = ops.fullAt(i) && !ops.cornerAt(i);
    const fighting = sim.duelRole[i] !== 0 || (sim.spPhase && sim.spPhase[i] !== 0);
    const ok = !neutral && a >= 0 && sim.active[i] && sim.active[a] && sim.inPit[i] === 0 && sim.inPit[a] === 0 && sim.lapDiff[i] === 0 && straight && !fighting && ops.mayAttack(i);
    const d = a >= 0 ? sim.gapM[i] - L : Infinity;
    if (tac.towSide[i] !== 0) {
      if (!ok || d > C.dropLengths * L) {
        tac.towSide[i] = 0;
        if (tac.tacSide[i] !== 0 && sim.duelRole[i] === 0) tac.tacSide[i] = 0;
        // §5.4.4: tucked in again, it does not pull out once more within C.againSec (no weaving behind the same car).
        tac.towAgainAt[i] = sim.clock + (C.againSec || 0);
      }
      continue;
    }
    // The closing it would have: right behind, the boxes make it lift to the car ahead's speed (lateral.js), so the
    // speed the tow is giving it (the physical wake's excess, wakePhysics.js) counts as well as what it really closes.
    const towExcess = sim.wakePhys ? sim.wakePhys.dv[i] : 0;
    const closing = Math.max(sim.v[i] - sim.v[a], towExcess) * 3.6;
    if (!ok || !(d <= C.pullOutLengths * L) || !(closing >= C.minCloseKmh)) continue;
    // Not off the grid (08/12/2026): launching, or under tow.minKmh, the whole field fanned out car after car - each one a
    // separation off the one ahead - and folded back in at the first braking (the start is OVT-4's, §5.13).
    if (!(sim.v[i] * 3.6 >= (C.minKmh || 0)) || (sim.drive && sim.drive.launching && sim.drive.launching[i])) continue;
    tac.calls += 1;
    // The next attack zone and the time to its attack point at the car's speed.
    const at = sim.P[i] - Math.floor(sim.P[i]);
    let z = -1;
    let best = 2;
    for (let k = 0; k < attacks.length; k += 1) {
      const f = ops.dAt(attacks[k].tau) - at;
      const ahead = f - Math.floor(f);
      if (ahead < best) {
        best = ahead;
        z = k;
      }
    }
    // With the flap open for this zone SIM-C2's pass pulls out; without it (laps 1-2, no 1 s at detection, no DRS era)
    // the tow is the follower's only way alongside.
    if (z < 0 || (attacks[z].drs >= 0 && sim.drsOpen[i] - 1 === attacks[z].drs)) continue;
    if ((best * len) / Math.max(10, sim.v[i]) < C.minSec) continue;
    if (ops.natural && sim.clock < tac.towAgainAt[i]) continue;
    const inside = attacks[z].sign || 1;
    const room = (s) => s * ops.roomAt(sim.P[i], s) - (s * sim.lat[a] + sim.side.spec.separation);
    const side = room(inside) >= 0 ? inside : room(-inside) >= 0 ? -inside : 0;
    if (side === 0) continue;
    tac.towSide[i] = side;
    tac.tacSide[i] = side;
  }
};

// ------------------------------------------------------------ A2 on the road: the dive (OVERTAKE-AI §3.1, §5.2; 08/12/2026)

/** The reasons a follower in a dive situation does not go for it (tac.diveStats.reasons). */
export const DIVE_REASONS = Object.freeze(["noBraking", "room", "risk", "covered", "busyDefending", "busyClaim", "busySideBySide", "busySettled", "rePassHeld", "pairRest", "cooldown", "yellow",
  // Gone for, but the attempt refused by duel.js openDuel (its guard, tac.lateRefusal): out of trigger range, already in
  // a duel, the car ahead busy passing or being passed, a claim pending, covering its own inside, held behind the car
  // that just passed it, a deferred third car, a team hold order.
  "trigger", "busyDuel", "aheadBusy", "claimPending", "covering", "deferred", "teamHold"]);

/**
 * OVERTAKE-AI §3.1 A2 (petición del usuario del 08/12/2026; RF-SIM-07, RF-CMD-01, RF-STF-02, RF-SIM-15): the probability
 * that attacker throws its car up the inside of the defender - attack.dive: base, the pace it has on it (s a lap,
 * + faster), its aggression and overtaking (z), its fresher tyres (tyre life used, 0-1), the risk ordered (RF-CMD-01),
 * how far its nose is past the minimum overlap, and the defender having covered that side. Pure.
 */
export const diveChanceOf = ({ dPace = 0, aggressionZ = 0, overtakingZ = 0, tyreGain = 0, risk = "normal", overlap = 0, covered = false }, spec = tacticsSpec()) => {
  const D = spec.attack.dive;
  const r = D.risk[risk] ?? D.risk.normal;
  const p = D.base + D.pace * dPace + D.aggression * aggressionZ + D.overtaking * overtakingZ + D.tyre * tyreGain + r + D.overlap * Math.max(0, overlap - D.minOverlap) + (covered ? D.covered : 0);
  return Math.min(D.max, Math.max(D.min, p));
};

const countDive = (tac, key, i) => {
  tac.diveStats.reasons[key] = (tac.diveStats.reasons[key] || 0) + 1;
  tac.diveWhy[i] = DIVE_REASONS.indexOf(key);
  tac.diveLog.push({ car: i, other: tac.diveFor[i], zone: tac.diveZone[i], lap: tac.diveLap[i], why: key });
};

/** tac.diveWhy of a car that went for it (the reasons are DIVE_REASONS indices; -1 nothing decided yet). */
export const DIVE_WENT = 127;

/**
 * OVERTAKE-AI §3.1 A2 on the road (flag attackPlanner): every step before the cars move. From its attack point to
 * attack.dive.windowAfterBrakeM past its braking point (the attack point is `approachMetres` before it), a follower whose
 * nose reaches the car ahead's rear wheel (overlap ≥ dive.minOverlap) on the inside of that braking's corner decides once
 * per braking whether it dives (diveChanceOf, one draw of the tactics stream). Gone for, the attempt is opened there if
 * none was made at this braking (ops.openLate), or the one held at its attack point is executed again with the geometry
 * it has now (ops.upgrade); the apex decides who owns the corner (claimOwner). Not gone for, the reason is counted
 * (tac.diveStats: noBraking, yellow, room, risk, covered, rePassHeld, pairRest, cooldown; busy* in `waits`). `ops`: ROLE, yellowAt,
 * mayAttack, dAt, approachMetres, skillZ, tyreLife, fitsAbreastAt, rePassHeld, pairRest, openLate, upgrade. Reads nothing
 * of the narration.
 */
export const diveStep = (state, ops, spec = tacticsSpec()) => {
  const sim = state._sim;
  const tac = sim.tac;
  // The start and lap 1 are OVT-4's (§5.13): the field packed at T1-T4 opened dives over the crowd's third-car claims
  // and SIM-8's cool-down rows came out of order (duelGeometry.test.js, 08/12/2026).
  if (state.safetyCar || sim.red || !(sim.leaderLap >= 2)) return;
  const D = spec.attack.dive;
  const L = sim.side.spec.carLength;
  const W = sim.side.spec.carWidth;
  const len = sim.tables.length;
  const attacks = sim.tables.attacks;
  const windowM = ops.approachMetres + D.windowAfterBrakeM;
  for (let i = 0; i < sim.n; i += 1) {
    const a = sim.ahead[i];
    if (a < 0 || !sim.active[i] || !sim.active[a] || sim.inPit[i] !== 0 || sim.inPit[a] !== 0 || sim.lapDiff[i] !== 0) continue;
    const ov = 1 - (fracOf(sim.P[a] - sim.P[i]) * len) / L;
    if (!(ov >= D.minOverlap) || ov >= 2) continue;
    // A pass with DRS (or the 2026 overtake mode) on the straight is SIM-C2's, with its own phases (pull out,
    // alongside, ahead before the board): the dive does not take it over at the braking (08/12/2026: with it, 12 % of
    // the DRS passes in Shanghai were made before the board, the rule asks ≥ 50 %).
    if (sim.spPhase && sim.spPhase[i] !== 0) continue;
    // The braking whose window the car is in: past its attack point, at most windowM on.
    const at = fracOf(sim.P[i]);
    let z = -1;
    let into = 0;
    // A1 completed (08/12/2026): alongside on the straight before the attack point (alongsideOverlap or more, either
    // side), the attempt for the braking ahead is made there - before, the boxes held the car level with the other one
    // for seconds, glued at the same speed, until the attack point said anything.
    let straight = false;
    for (let k = 0; k < attacks.length; k += 1) {
      const zone = attacks[k];
      const marker = ops.dAt(zone.tau);
      const m = fracOf(at - marker) * len;
      // RF-SIM-07. In a long braking zone the normal dive window can end
      // well before turn-in. An attacker already beside the defender on
      // the inside can still claim the apex. No new lunge after turn-in
      // from behind, or after either car has passed the apex.
      const sideGap = (sim.lat[i] - sim.lat[a]) * zone.sign;
      const insideRun = m > windowM && ov >= D.alongsideOverlap && sideGap >= W &&
        Number.isFinite(zone.apexTau) && m + (1 - ov) * L < fracOf(ops.dAt(zone.apexTau) - marker) * len;
      if (m <= windowM || insideRun) {
        z = k;
        into = m;
        break;
      }
      if (len - m <= D.straightWindowM && ov >= D.alongsideOverlap && !(sim.drsOpen[i] > 0)) {
        z = k;
        into = m - len;
        straight = true;
        break;
      }
    }
    if (z < 0) continue;
    const zone = attacks[z];
    const dLat = sim.lat[i] - sim.lat[a];
    const sign = straight ? Math.sign(dLat) || 1 : zone.sign || 1;
    if (!(Math.abs(dLat) >= W * spec.claim.abreastShare) || Math.sign(dLat) !== sign) continue;
    // The lap of the attack point (the window may cross the line).
    const lapKey = sim.laps[i] - (into > at * len ? 1 : 0) + (into < 0 && at * len - into >= len ? 1 : 0);
    const same = tac.diveZone[i] === z && tac.diveLap[i] === lapKey && tac.diveFor[i] === a;
    // Decided for this braking already (it went for it, or gave a reason that holds for the whole braking).
    if (same && tac.diveDone[i]) continue;
    // Already passing it, or side by side with it: nothing to decide.
    const role = sim.duelRole[i];
    if ((role === ops.ROLE.PASSING || role === ops.ROLE.SIDE_BY_SIDE) && sim.duelOther[i] === a) continue;
    if (!same) {
      tac.diveZone[i] = z;
      tac.diveLap[i] = lapKey;
      tac.diveFor[i] = a;
      tac.diveDone[i] = 0;
      tac.diveWhy[i] = -1;
      tac.diveStats.situations += 1;
    }
    tac.calls += 1;
    const held = role === ops.ROLE.LOST && sim.duelOther[i] === a && tac.ckStage[i] === 1 && tac.ckOther[i] === a && tac.ckZone[i] === z && Boolean(tac.ckEntry[i]) && tac.ckEntry[i].outcome === "defended";
    // The lift after a corner already lost to this same car (LOST, its claim judged) is no reason to stay behind at the
    // next braking: that old duel ends when the new one is opened (ops.openLate).
    const lingering = role === ops.ROLE.LOST && sim.duelOther[i] === a && tac.ckStage[i] === 0;
    // Nor a claim of the corner before whose duel is already over (no role) and only waits for an apex that lies past
    // this braking's attack point (two corners close together): the new attempt supersedes it (ops.openLate).
    const stale = role === ops.ROLE.NONE && tac.ckStage[i] === 1 && tac.ckZone[i] !== z;
    const fresh = (role === ops.ROLE.NONE || lingering) && (tac.ckStage[i] === 0 || stale) && tac.sbsOther[i] < 0 && !(sim.claimTau && sim.claimTau[i] >= 0);
    if (!held && !fresh) {
      // Busy for now (looked at again while the window lasts; counted once in `waits`): defending against the car behind
      // (HELD / YIELDING), a claim of its own still waiting for its apex (the corner before), side by side with another,
      // or the attempt of this braking already settled otherwise.
      const why = role === ops.ROLE.HELD || role === ops.ROLE.YIELDING ? "busyDefending" : tac.ckStage[i] === 1 && tac.ckZone[i] !== z ? "busyClaim" : tac.sbsOther[i] >= 0 ? "busySideBySide" : "busySettled";
      if (!same) tac.diveStats.waits[why] = (tac.diveStats.waits[why] || 0) + 1;
      continue;
    }
    // From here the decision holds for the whole braking.
    tac.diveDone[i] = 1;
    if (!(zone.brakeDrop >= D.minDropKmh) || zone.passable === false) {
      countDive(tac, "noBraking", i);
      continue;
    }
    // RF-SIM-10: no passing under a local yellow at that corner.
    if (ops.yellowAt(zone)) {
      countDive(tac, "yellow", i);
      continue;
    }
    if (!ops.mayAttack(i) || sim.cooldownUntil[i] > sim.clock) {
      countDive(tac, "cooldown", i);
      continue;
    }
    if (fresh && ops.rePassHeld(i, a)) {
      countDive(tac, "rePassHeld", i);
      continue;
    }
    if (fresh && ops.pairRest(i, a)) {
      countDive(tac, "pairRest", i);
      continue;
    }
    // Two cars must fit abreast where the corner is taken (its apex), or there is no inside to dive into.
    if (!ops.fitsAbreastAt(zone)) {
      countDive(tac, "room", i);
      continue;
    }
    const att = state.cars[i];
    const def = state.cars[a];
    const covered = tac.coverSide[a] === sign;
    const p = diveChanceOf({
      dPace: (def.expected ?? 0) - (att.expected ?? 0),
      aggressionZ: ops.skillZ(att, "aggression"),
      overtakingZ: ops.skillZ(att, "overtaking"),
      tyreGain: ops.tyreLife(def) - ops.tyreLife(att),
      risk: att.overtakeRisk,
      overlap: ov,
      covered,
    }, spec);
    if (!(sim.streams.tactics.next() < p)) {
      countDive(tac, covered ? "covered" : "risk", i);
      continue;
    }
    tac.diveStats.dived += 1;
    tac.diveWhy[i] = DIVE_WENT;
    tac.diveLog.push({ car: i, other: a, zone: z, lap: lapKey, why: "dive", p: Math.round(p * 1000) / 1000 });
    tac.tactic[i * sim.n + a] = TACTIC.DIVE;
    if (fresh) {
      tac.lateRefusal = null;
      if (ops.openLate(state, i, z, a, ov, sign)) {
        tac.diveStats.opened += 1;
        if (straight) tac.diveStats.straight += 1;
      } else {
        // Refused by a guard of the duel: the log says which, in place of a dive that was never made.
        tac.diveLog.pop();
        tac.diveStats.dived -= 1;
        tac.diveStats.refused = (tac.diveStats.refused || 0) + 1;
        tac.tactic[i * sim.n + a] = TACTIC.NONE;
        countDive(tac, DIVE_REASONS.includes(tac.lateRefusal) ? tac.lateRefusal : "busySettled", i);
      }
    } else if (ops.upgrade(state, i, a, z, ov)) tac.diveStats.upgraded += 1;
  }
};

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
export const contactShape = ({ phase = "entry", overlap = 0, inside = true, laneWidths = 2, kind = "medium", owner = 0, teammates = false }, spec = tacticsSpec()) => {
  const s = spec.contact.shape;
  let h = 1;
  if (inside && overlap >= s.lowOverlap && overlap < s.highOverlap) h *= s.partOverlap;
  if (phase === "exit" && kind === "long") h *= s.longExit;
  if (laneWidths < s.narrowWidths) h *= s.narrow;
  if (owner !== 0) h *= s.clearOwner;
  if (teammates) h *= s.teammates;
  if (overlap > s.wideOverlap && laneWidths >= s.roomWidths) h *= s.wideRoom;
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

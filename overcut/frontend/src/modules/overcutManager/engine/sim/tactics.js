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

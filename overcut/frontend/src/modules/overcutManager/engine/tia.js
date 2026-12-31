/** TIA • RF-SIM-09/10, RNF-05/07. Frozen incident evidence, never driver identity,
 * team, user status, race position, damage recipient or a draw of guilt. */
import model from "../data/tia.model.json";
import policy from "../data/balance/tia.json";

const { simulation: P, approach: A, standards } = policy;
const clamp = (x, lo = -1, hi = 1) => Math.min(hi, Math.max(lo, x));
const round = n => Math.round(n * 1000) / 1000;
const bit = value => value ? 1 : 0;

/** RF-SIM-10: a ring with the state of every car at the start of each step of the last `windowSeconds`. No draw. */
export const approachTrail = (n, dt) => {
  const size = Math.ceil(A.windowSeconds / dt);
  return { n, size, dt, count: 0, P: new Float64Array(n * size), v: new Float64Array(n * size), lat: new Float64Array(n * size) };
};

export const trailPush = (sim) => {
  const trail = sim.trail;
  if (!trail) return;
  const at = (trail.count % trail.size) * trail.n;
  trail.P.set(sim.P, at);
  trail.v.set(sim.v, at);
  trail.lat.set(sim.lat, at);
  trail.count += 1;
};

/**
 * How the car behind reached the touch. At the touch itself a late braker has already slowed to the speed of
 * the car in front, or below it, so that instant alone hides the lunge. `from`: the furthest it was behind (car lengths),
 * `peak`: the highest closing speed (m/s), `overlap`: the most it ever had, `leadMove`: how far the car in front
 * moved towards it in the last moment (m).
 */
function approachOf(s, a, b, atContact, lengths) {
  const trail = s.trail;
  if (!trail?.count || !atContact) return null;
  const behind = atContact > 0 ? a : b;
  const lead = behind === a ? b : a;
  let from = 0;
  let peak = 0;
  let nearest = Math.abs(atContact);
  const kept = Math.min(trail.count, trail.size);
  const row = (back) => ((trail.count - 1 - back) % trail.size) * trail.n;
  for (let back = 0; back < kept; back += 1) {
    const at = row(back);
    const gap = lengths(trail.P[at + behind], trail.P[at + lead]);
    from = Math.max(from, gap);
    nearest = Math.min(nearest, gap);
    peak = Math.max(peak, trail.v[at + behind] - trail.v[at + lead]);
  }
  const then = row(Math.min(kept, Math.max(1, Math.round(A.leadMoveSeconds / trail.dt))) - 1);
  const lateral = s.side.prev ?? s.lat;
  const towards = Math.sign(lateral[behind] - lateral[lead]);
  return { behind: behind === a ? "a" : "b", from: round(from), peak: round(peak),
    overlap: round(clamp(1 - nearest, 0, 1)), leadMove: round(towards * (lateral[lead] - trail.lat[then + lead])) + 0 };
}

// Snapshot before crash physics, retirement or the lateral solver reset either car.
export function contactEvidence(state, a, b, corner, entry, outcome, opening = false, pack = false) {
  const s = state._sim;
  const apart = (from, to) => (to - from - Math.round(to - from)) * s.tables.length / s.side.spec.carLength;
  const lengths = positions => round(apart(positions[a], positions[b]));
  const atContact = lengths(s.P);
  const gap = lengths(s.P0 ?? s.P);
  const lateral = s.side.prev ?? s.lat;
  const direction = Math.sign(lateral[b] - lateral[a]);
  const speeds = s.approachV ?? s.v;
  const transverse = s.approachLatV ?? s.side.nV;
  const lap = s.leaderLap;
  return {
    contact: true, corner, opening, crowd: Boolean(pack || entry?.claim > 2 || entry?.crowd > 2),
    gap, atContact, closure: round(speeds[a] - speeds[b]),
    approach: approachOf(s, a, b, atContact, apart),
    inwardA: round(direction * transverse[a]), inwardB: round(-direction * transverse[b]),
    // Measure actual overlap both on approach and at contact. ovAch is a
    // projected execution, sometimes several car lengths beyond the rival.
    overlap: entry?.line ? round(Math.max(0, 1 - Math.max(gap, atContact))) : null,
    line: entry?.line ?? null,
    late: Boolean(entry?.dive), locked: Boolean(entry?.lock), block: Boolean(entry?.brakeMove),
    wet: (state.weather?.wetness?.[lap - 1] ?? 0) >= P.wetFrom,
    consequence: outcome?.kind, lost: outcome?.loss ?? null,
  };
}

export function faultScores(e, year) {
  const gap = clamp(e.gap);
  const closure = clamp(e.closure / P.closureScaleMs);
  const a = clamp(e.inwardA / P.lateralScaleMs);
  const b = clamp(e.inwardB / P.lateralScaleMs);
  const inside = e.line === "inside";
  const known = Number.isFinite(e.overlap) && (inside || e.line === "outside");
  const overlap = known ? clamp(e.overlap, 0, 1.25) : 0;
  let x = [gap, closure, a, b, overlap, bit(inside), bit(e.late), bit(e.locked), bit(e.block),
    bit(e.crowd), bit(e.wet), bit(e.opening), bit(year >= standards.modernFrom), bit(known),
    Math.abs(gap), Math.abs(closure), a-b, Math.abs(a-b),
    Math.abs(overlap - (inside ? P.insideOverlap : P.outsideOverlap))];
  for (const layer of model.layers) {
    const z = layer.b.slice();
    for (let i = 0; i < x.length; i++) {
      const row = layer.w[i];
      for (let j = 0; j < z.length; j++) z[j] += x[i] * row[j];
    }
    x = layer === model.layers[model.layers.length - 1] ? z : z.map(v => Math.max(0, v));
  }
  const max = Math.max(...x);
  const exp = x.map(v => Math.exp(v - max));
  const sum = exp.reduce((a, b) => a+b, 0);
  return exp.map(v => v / sum);
}

const dismiss = reason => ({ reason, type: null });
const baseline = (offence, year, fallback) => {
  // Only like-for-like decisions in the same year, never a later year's tariffs.
  const row = model.historical.counts[offence + year];
  if (!row || (row[5] || 0) === (row[10] || 0)) return fallback;
  return (row[10] || 0) > (row[5] || 0) ? "time10" : "time5";
};

/**
 * RF-SIM-10: the car behind came from clear of the other, closed on it and hit it without the overlap that earns room.
 * That is its fault, whatever the speeds were at the touch. Not when the car in front moved under braking, nor
 * when the car behind had earned its room and the one in front came across it.
 */
function lunge(e) {
  const p = e.approach;
  if (!p || e.block || !(p.from >= A.fromLengths) || !(p.peak > P.minClosingMs)) return null;
  const attacker = p.behind === "a";
  const claimed = attacker && Boolean(e.line);
  const room = e.line === "outside" ? P.outsideOverlap : P.insideOverlap;
  const apart = Math.abs(e.atContact);
  if (apart < (claimed ? 1 - room : P.rearGapLengths)) return null;
  const earned = p.overlap >= room;
  if (earned && apart < P.rearGapLengths) return null;
  // Well alongside, on either line, and the car in front came across: no clear fault here, the network decides.
  if (p.overlap >= P.insideOverlap && p.leadMove > A.leadMoveMetres) return null;
  return { reason: claimed && !earned ? "lunge" : "rear", defender: !attacker, closing: p.peak };
}

function collision(e, year) {
  if (!e?.contact || ![e.gap, e.closure, e.inwardA, e.inwardB].every(Number.isFinite)) return dismiss("insufficient");
  if (e.consequence === "loss" && Number.isFinite(e.lost) && e.lost <= P.minorLossSeconds) return dismiss("minor");
  const usual = year >= standards.baselineFrom ? "time10" : "time5";
  const ruled = (reason, defender, closing) => {
    const mitigated = Boolean(e.wet || e.opening || e.crowd) && closing < P.strongClosingMs;
    return { reason, defender, mitigated, type: mitigated ? "time5" : baseline("collision", year, usual) };
  };
  const direct = lunge(e);
  if (direct) return ruled(direct.reason, direct.defender, direct.closing);
  const scores = faultScores(e, year);
  const defender = scores[2] > scores[1];
  const confidence = scores[defender ? 2 : 1];
  const margin = confidence - Math.max(scores[0], scores[defender ? 1 : 2]);
  const neutral = () => ({ ...dismiss("shared"), scores: scores.map(round) });
  if (confidence < P.minConfidence || margin < P.minMargin) return neutral();
  // Require independently observable support for the leading hypothesis. A lock
  // or a forecast of overlap on its own is never evidence of a breach.
  const rear = Math.abs(e.gap) >= P.rearGapLengths;
  const move = defender ? e.inwardB : e.inwardA;
  const other = defender ? e.inwardA : e.inwardB;
  const closing = defender ? -e.closure : e.closure;
  let reason;
  if (rear) {
    if (Number.isFinite(e.atContact) && Math.abs(e.atContact) > Math.abs(e.gap)) return neutral();
    if ((defender ? -e.gap : e.gap) <= 0 || closing <= P.minClosingMs || e.block) return neutral();
    reason = "rear";
  } else if (defender && e.block && move > P.minLateralMs && move > other && move + other > 0) {
    reason = "braking";
  } else if (!defender && e.late && closing > P.minClosingMs && (e.locked || closing > P.strongClosingMs)) {
    reason = "dive";
  } else {
    if (move <= P.minLateralMs || move - other <= P.minDominanceMs || move + other <= 0) return neutral();
    if (defender && year >= standards.modernFrom && e.gap > 0 &&
      (!Number.isFinite(e.overlap) || e.overlap < (e.line === "inside" ? P.insideOverlap : P.outsideOverlap))) return neutral();
    reason = "squeeze";
  }
  return { ...ruled(reason, defender, closing), scores: scores.map(round) };
}

export const reviewDelay = (offence, evidence) => {
  const delays = P.reviewLaps;
  if (offence !== "collision") return delays.technical;
  return evidence?.crowd || evidence?.opening || evidence?.wet ? delays.complex : delays.contact;
};

/** A rule must explicitly exist and allow the sanction in the current season. */
export function reviewCase(item, rules, spec) {
  const { offence, cause: e } = item;
  const { year, raceControl } = rules;
  if (!spec || !Number.isFinite(spec.from) || year < spec.from) return dismiss("notApplicable");
  let result;
  if (offence === "collision") {
    result = collision(e, year);
  } else if (offence === "yellowPass") {
    if (!e?.crossed || !e?.yellow || !e?.competitive) return dismiss("insufficient");
    result = { reason: e.double ? "doubleYellow" : "yellow", type: e.double ? "stopGo" : "time10" };
  } else if (offence === "pitSpeeding" && e?.source !== "simulation") {
    if (!Number.isFinite(e?.kmh) || !Number.isFinite(e?.limit) || e.limit <= 0) return dismiss("insufficient");
    const excess = round(e.kmh - e.limit);
    if (excess <= 0) return dismiss("withinLimit");
    const modern = year >= standards.measuredPitFrom;
    const type = modern && excess > standards.stopGoAboveKmh ? "stopGo" :
      modern && excess >= standards.driveThroughKmh ? "driveThrough" : baseline(offence, year, "time5");
    result = { reason: "speed", type };
  } else if (offence === "unsafeRelease" && e?.source !== "simulation") {
    if (!e?.traffic || !(e.metres > 0) || !Number.isFinite(e.distance)) return dismiss("insufficient");
    if (e.distance <= 0 || e.distance >= e.metres) return dismiss("clear");
    result = { reason: "release", type: baseline(offence, year, "time5") };
  } else if (e?.source === "simulation" && ["jumpStart", "unsafeRelease", "pitSpeeding", "pitLaneClosed"].includes(offence)) {
    result = { reason: "detected", type: baseline(offence, year, spec.penalties[0]) };
  } else return dismiss("insufficient");
  if (!result.type) return result;
  const allowed = spec.penalties.filter(type => raceControl.penaltyTypes.includes(type));
  if (!allowed.length) return dismiss("notApplicable");
  return { ...result, type: allowed.includes(result.type) ? result.type : allowed[0] };
}

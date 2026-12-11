/**
 * The circuit as the step simulation reads it (RF-SIM-01): uniform lookup tables so the
 * hot loop never searches.
 *
 * A car's place on the lap is kept as `tau`, the share of the speed trace's lap time
 * reached (0 at the line, 1 at the next crossing). Because the trace is the same for
 * every car, `tau` maps to the same distance for all of them; a car whose lap-time budget
 * is B seconds advances dtau = dt / B per step, so with nothing in the way it covers the
 * lap in exactly B seconds while slowing for corners and accelerating out of them the way
 * the trace does. Distance share d(tau) and its inverse come from trackGeometry's own
 * Hermite interpolation, sampled once per circuit.
 *
 * Everything here is plain numbers and typed arrays; built once per circuit and cached.
 */

import physicsData from "../../data/balance/race-physics.json";
import driverBalance from "../../data/balance/driver-attributes.json";
import { distanceAtTimeShare, timeShareAtDistance } from "../trackGeometry";

const cache = new WeakMap();

const frac = (value) => value - Math.floor(value);

/** Circular "x is in (a, b]" on the unit loop. */
export const crossed = (from, to, x) => (to >= from ? x > from && x <= to : x > from || x <= to);

/** OVT-1 (OVERTAKE-AI §5.1): the circuit's reference as the tactics data name it (`ref`, else the spline id's stem). */
export const circuitRefOf = (circuit) => String(circuit.ref || circuit.id || "").replace(/^spline:/, "").replace(/-\d+$/, "");

/** OVT-1 (§5.1, §5.5): is `circuit` a street circuit (race-physics.json duel.tactics.classes.streetRefs)? */
export const isStreetCircuit = (circuit, spec = physicsData.duel.tactics) => (spec.classes.streetRefs || []).includes(circuitRefOf(circuit));

/** OVT-1 (§5.6): metres of straight from the exit of corner k to the turn-in of the next one (wrapping the lap). */
const straightAfterOf = (corners, k, length) => {
  if (!corners || corners.length < 2) return length;
  const here = corners[k];
  const next = corners[(k + 1) % corners.length];
  return frac(next.from - here.to) * length;
};

/**
 * OVT-1 (docs/manager/OVERTAKE-AI.md §5.1; RF-SIM-07): the geometry of one attack zone, at build time.
 *   kind          hairpin / slow / medium / fast / long, by the trace's speed at the apex and the corner's length
 *                 (race-physics.json duel.tactics.kinds; `long` for a corner that is not slow and lasts longer than
 *                 longMinM or longMinSec);
 *   apexKmh       the trace's speed at the corner's apex (the circuit's own kmh without a trace);
 *   brakeDrop     km/h shed from the fastest point between the attack point and the apex to the apex, and `brakeM` the
 *                 metres from that point to the apex;
 *   passable      on a street circuit only braking zones with brakeDrop ≥ streetMinDrop are places to pass;
 *   straightAfterM metres of straight after the corner's exit (D8b of OVT-2);
 *   next          the corner after it: sign, metres from this apex to its turn-in, band of its apex, its length (m and s)
 *                 and `pair` (opposite sign and closer than duel.tactics.pairMetres: fuera en N, dentro en N+1).
 */
const zoneGeometryOf = (circuit, zone, attack, { tauAt, vRef, M, traceLap, length, dOfTauAt }) => {
  const T = physicsData.duel.tactics;
  const { slowMaxKmh, fastMinKmh } = physicsData.bands;
  const corners = circuit.corners || [];
  const k = corners.findIndex((c) => c.number === zone.corner);
  const turn = k >= 0 ? corners[k] : null;
  const binOf = (tau) => Math.min(M - 1, (frac(tau) * M) | 0);
  const kmhAt = (c) => {
    if (traceLap) {
      const v = vRef[binOf(tauAt(c.apex))];
      if (v > 0) return v * 3.6;
    }
    return c.kmh || 0;
  };
  const secOf = (c) => (traceLap ? frac(tauAt(c.to) - tauAt(c.from)) * traceLap : 0);
  const bandOf = (kmh) => (kmh < T.kinds.hairpinMaxKmh ? "hairpin" : kmh < slowMaxKmh ? "slow" : kmh > fastMinKmh ? "fast" : "medium");
  if (!turn) {
    return { kind: "medium", apexKmh: 0, brakeDrop: 0, passable: true, straightAfterM: 0, next: null };
  }
  const apexKmh = kmhAt(turn);
  const lengthM = frac(turn.to - turn.from) * length;
  const lengthSec = secOf(turn);
  const band = bandOf(apexKmh);
  const long = band !== "hairpin" && band !== "slow" && (lengthM > T.kinds.longMinM || lengthSec > T.kinds.longMinSec);
  // The fastest the trace runs between the attack point and the apex, against the apex.
  let top = apexKmh;
  // ...and how many metres the trace takes from that point to the apex (the braking and the turn-in: the room there is
  // to brake later than the car ahead, duel.tactics.claim.lockMetres).
  let brakeM = 0;
  if (traceLap) {
    const from = binOf(attack.tau);
    const to = binOf(tauAt(turn.apex));
    const span = (to - from + M) % M;
    let topAt = span;
    for (let s = 0; s <= span; s += 1) {
      const v = vRef[(from + s) % M] * 3.6;
      if (v > top) {
        top = v;
        topAt = s;
      }
    }
    // From the fastest bin to the apex bin, never wrapping the lap (a flat corner has none).
    const topTau = (from + topAt) / M;
    brakeM = topAt < span ? Math.max(0, dOfTauAt(tauAt(turn.apex)) - dOfTauAt(topTau) + (dOfTauAt(tauAt(turn.apex)) < dOfTauAt(topTau) ? 1 : 0)) * length : 0;
  }
  const brakeDrop = Math.max(0, top - apexKmh);
  const nextTurn = corners.length > 1 ? corners[(k + 1) % corners.length] : null;
  let next = null;
  if (nextTurn) {
    const metres = frac(nextTurn.from - turn.apex) * length;
    const nextKmh = kmhAt(nextTurn);
    next = {
      corner: nextTurn.number,
      sign: nextTurn.sign || 1,
      metres,
      apexBand: bandOf(nextKmh),
      lengthM: frac(nextTurn.to - nextTurn.from) * length,
      lengthSec: secOf(nextTurn),
      pair: (nextTurn.sign || 1) === -(turn.sign || 1) && metres < T.pairMetres,
    };
  }
  return {
    kind: long ? "long" : band,
    apexKmh,
    apexTau: tauAt(turn.apex),
    entryTau: tauAt(turn.from),
    lengthM,
    lengthSec,
    brakeDrop,
    brakeM,
    passable: !isStreetCircuit(circuit, T) || brakeDrop >= T.streetMinDrop,
    straightAfterM: straightAfterOf(corners, k, length),
    next,
  };
};

const FULL_TOP_SHARE = physicsData.trace.fullThrottleTopShare;

/**
 * Where the reference trace is on the power, per time-share bin (1): where it accelerates, and on the top-speed
 * plateau of each straight - within trace.fullThrottleTopShare of the peak that straight's run reaches before the
 * braking zone (the run of bins that does not slow). Holding the top speed down a straight is flat out, on every
 * straight and not only on the lap's fastest one (Monza 2024: OpenF1 76 % of the lap at full throttle).
 * (Moved here from stepRace.js by PISTA-FLUIDA PF-4: the budget's bands read it too.)
 */
export const fullBinsOf = (vRef) => {
  const M = vRef.length;
  const peak = new Float64Array(M);
  // Walking back from the start of a braking zone: the peak a non-slowing run reaches.
  let start = 0;
  for (let j = 0; j < M; j += 1) if (vRef[(j + 1) % M] < vRef[j]) { start = (j + 1) % M; break; }
  let run = 0;
  for (let k = 0; k < M; k += 1) {
    const j = (start - 1 - k + 2 * M) % M;
    const next = vRef[(j + 1) % M];
    run = next < vRef[j] ? vRef[j] : Math.max(run, vRef[j]);
    peak[j] = run;
  }
  return Uint8Array.from(vRef, (v, j) => {
    const next = vRef[(j + 1) % M];
    return next > v * 1.0005 || (next >= v && v >= peak[j] * FULL_TOP_SHARE) ? 1 : 0;
  });
};

export const buildTrackTables = (circuit, { size = 2048, approachMetres = 160 } = {}) => {
  const key = `${size}:${approachMetres}`;
  const known = cache.get(circuit);
  if (known && known.key === key) return known;
  const M = size;
  const dOfTau = new Float64Array(M + 1);
  const tauOfD = new Float64Array(M + 1);
  for (let i = 0; i <= M; i += 1) {
    dOfTau[i] = i === M ? 1 : distanceAtTimeShare(circuit, i / M);
    tauOfD[i] = i === M ? 1 : timeShareAtDistance(circuit, i / M);
  }
  // Keep both tables monotone (the Hermite pieces are monotone; this guards rounding).
  for (let i = 1; i <= M; i += 1) {
    if (dOfTau[i] < dOfTau[i - 1]) dOfTau[i] = dOfTau[i - 1];
    if (tauOfD[i] < tauOfD[i - 1]) tauOfD[i] = tauOfD[i - 1];
  }

  // Corner mask by distance bin: dirty air bites in corners, the tow works on straights.
  const corner = new Uint8Array(M);
  (circuit.corners || []).forEach((c) => {
    const from = Math.floor(c.from * M);
    const to = Math.ceil(c.to * M);
    for (let i = from; i <= to; i += 1) corner[((i % M) + M) % M] = 1;
  });
  // Share of the lap's *time* spent in corners and on straights.
  let cornerTime = 0;
  for (let i = 0; i < M; i += 1) if (corner[i]) cornerTime += tauOfD[i + 1] - tauOfD[i];
  cornerTime = Math.min(0.95, Math.max(0.05, cornerTime));

  // WP3 (SIM-FISICA §3.0, RF-SIM-01): where a car slower than the physical trace spends the
  // extra time. Per time-share bin: the trace's speed there (m/s, `vRef`) and the weight of its
  // band (race-physics.json `budget.sensitivity`: corners by speed band, straights), normalised so
  // its mean over the lap is 1 (`sens`) - a lap still lasts exactly its budget.
  const traceLap = circuit.simulatedLap > 0 ? circuit.simulatedLap : null;
  const vRef = new Float64Array(M);
  const sens = new Float64Array(M);
  const { slowMaxKmh, fastMinKmh } = physicsData.bands;
  const weight = physicsData.budget.sensitivity;
  let sensSum = 0;
  for (let j = 0; j < M; j += 1) {
    const dd = (dOfTau[j + 1] - dOfTau[j]) * M;
    vRef[j] = traceLap ? (dd * circuit.length) / traceLap : 0;
  }
  // PISTA-FLUIDA PF-4 (b) (RF-SIM-01, RF-SIM-02): a bend taken flat out (Bahrain's T3, a kink) is a straight for the
  // budget - the time a slower car loses there is the power's, not the grip's. Weighted as a corner, every car slowed
  // down by a few per cent there in one step at full throttle (a "minifrenada" mid-straight, scripts/overtake/lifts.js).
  // `sens` itself stays the band weights: the fuel of a lap (energy.js) and the quick mode's pit loss read it (raceGolden);
  // the step race's pace reads `sensStep` (shapeAt).
  const flat = traceLap ? fullBinsOf(vRef) : new Uint8Array(M);
  const sensStep = new Float64Array(M);
  let stepSum = 0;
  for (let j = 0; j < M; j += 1) {
    const bin = Math.min(M - 1, Math.floor(((dOfTau[j] + dOfTau[j + 1]) / 2) * M));
    const kmh = vRef[j] * 3.6;
    const w = !corner[bin] ? weight.straight : kmh < slowMaxKmh ? weight.slow : kmh > fastMinKmh ? weight.fast : weight.medium;
    sens[j] = w;
    sensSum += w;
    sensStep[j] = flat[j] ? weight.straight : w;
    stepSum += sensStep[j];
  }
  for (let j = 0; j < M; j += 1) {
    sens[j] = traceLap ? (sens[j] * M) / sensSum : 1;
    sensStep[j] = traceLap ? (sensStep[j] * M) / stepSum : 1;
  }
  // TYR-1 / TYR-2 (RF-SIM-03, RF-SIM-01): where the tyre's time goes. Per time-share bin, how much slower the
  // trace on tyres with budget.tyre.probeGrip of the grip is there (circuit.tyreSpeed, trackGeometry), as
  // v_ref / v_tyre − 1, normalised to mean 1 over the lap: the corners and the traction-limited exits carry
  // it, the straight after a slow exit a share that fades as the car nears its drag-limited top speed, and
  // the end of a long straight next to nothing - a worn tyre loses traction, not power. Without the probe
  // (an old circuit object) the tyre's time goes where the rest of the budget goes (`sens`).
  const tyreSens = Float64Array.from(sens);
  const VS = circuit.speed;
  const VT = circuit.tyreSpeed;
  const DS = circuit.distShare;
  if (traceLap && VS && VT && DS && VT.length === VS.length && DS.length >= VS.length) {
    const n = VS.length;
    const slow = new Float64Array(M);
    let total = 0;
    let p = 0;
    for (let j = 0; j < M; j += 1) {
      const d = (dOfTau[j] + dOfTau[j + 1]) / 2;
      while (p < n - 1 && DS[p + 1] <= d) p += 1;
      const q = (p + 1) % n;
      const span = (p + 1 < DS.length ? DS[p + 1] : 1) - DS[p];
      const w = span > 0 ? Math.min(1, Math.max(0, (d - DS[p]) / span)) : 0;
      const vr = VS[p] + (VS[q] - VS[p]) * w;
      const vt = VT[p] + (VT[q] - VT[p]) * w;
      const r = vt > 0 ? vr / vt - 1 : 0;
      slow[j] = r > 0 ? r : 0;
      total += slow[j];
    }
    if (total > 0) for (let j = 0; j < M; j += 1) tyreSens[j] = (slow[j] * M) / total;
  }
  // WP5 (SIM-FISICA §3.4, RF-SIM-06): dirty air takes downforce, so it bites in fast corners and
  // hardly in slow ones. Weight per bin (race-physics.json wake.dirtyBand by the trace's speed band;
  // 0 on straights), normalised so its mean over the corners' time is 1: the lap loses the same.
  const dirtyW = new Float64Array(M);
  const band = physicsData.wake.dirtyBand;
  let dirtySum = 0;
  let cornerBins = 0;
  for (let j = 0; j < M; j += 1) {
    const bin = Math.min(M - 1, Math.floor(((dOfTau[j] + dOfTau[j + 1]) / 2) * M));
    if (!corner[bin]) continue;
    const kmh = vRef[j] * 3.6;
    dirtyW[j] = !traceLap ? 1 : kmh < slowMaxKmh ? band.slow : kmh > fastMinKmh ? band.fast : band.medium;
    dirtySum += dirtyW[j];
    cornerBins += 1;
  }
  for (let j = 0; j < M; j += 1) dirtyW[j] = dirtySum > 0 ? (dirtyW[j] * cornerBins) / dirtySum : 1;
  // The corners' share of the weighted time (∫ sens over corner time shares): with a share `dev`
  // spent by band, a car spends (1 − dev)·cornerTime + dev·cornerSens of its lap in corners.
  let cornerSens = 0;
  let cornerTyre = 0;
  for (let j = 0; j < M; j += 1) {
    if (!corner[Math.min(M - 1, Math.floor(((dOfTau[j] + dOfTau[j + 1]) / 2) * M))]) continue;
    cornerSens += sens[j] / M;
    cornerTyre += tyreSens[j] / M;
  }

  // Attack points: approachMetres before each braking zone, with the corner that follows
  // it, how much the zone is worth (its straight against the longest) and whether a DRS
  // zone feeds it.
  const length = circuit.length;
  const zones = circuit.brakingZones || [];
  // A zone's share of the lap's passing chances: its straight against all of them, so the
  // per-lap chance matches the quick mode's however many braking zones a circuit has.
  const totalMetres = zones.reduce((sum, zone) => sum + (zone.metres || 0), 0) || 1;
  const drsZones = (circuit.drsZones || []).map((zone) => ({ from: frac(zone.from), to: frac(zone.to), tauFrom: 0, tauTo: 0 }));
  const tauAt = (d) => {
    const x = frac(d) * M;
    const i = Math.min(M - 1, Math.floor(x));
    return tauOfD[i] + (tauOfD[i + 1] - tauOfD[i]) * (x - i);
  };
  drsZones.forEach((zone) => {
    zone.tauFrom = tauAt(zone.from);
    zone.tauTo = tauAt(zone.to);
  });
  const attacks = zones.map((zone) => {
    const turn = (circuit.corners || []).find((c) => c.number === zone.corner) || null;
    const point = frac(zone.at - approachMetres / length);
    const exit = turn ? frac(turn.to) : frac(zone.at + 0.02);
    const drs = drsZones.findIndex((d) => Math.abs(frac(d.to - zone.at + 0.5) - 0.5) < 0.03);
    return {
      corner: zone.corner,
      tau: tauAt(point),
      exitTau: tauAt(exit),
      weight: Math.max(0.05, (zone.metres || 0) / totalMetres),
      sign: turn?.sign ?? 1,
      drs,
    };
  });
  // Corners for mistakes and accidents, by apex time share.
  const apexTau = new Map();
  (circuit.corners || []).forEach((c) => apexTau.set(c.number, tauAt(c.apex)));
  // OVT-1 (docs/manager/OVERTAKE-AI.md §5.1; RF-SIM-07): what each attack zone's corner is and what follows it - pure,
  // at build time, nothing per step; `weight` above is untouched.
  const dOfTauAt = (tau) => {
    const x = frac(tau) * M;
    const i = Math.min(M - 1, Math.floor(x));
    return dOfTau[i] + (dOfTau[i + 1] - dOfTau[i]) * (x - i);
  };
  attacks.forEach((attack, z) => Object.assign(attack, zoneGeometryOf(circuit, zones[z], attack, { tauAt, vRef, M, traceLap, length, dOfTauAt })));
  // OVT-1 (§5.6): every corner's apex in lap order, with its sign and the straight after its exit (SIDE_BY_SIDE).
  const apexes = (circuit.corners || [])
    .map((c, k) => ({ corner: c.number, tau: tauAt(c.apex), exitTau: tauAt(c.to), sign: c.sign || 1, straightAfterM: straightAfterOf(circuit.corners, k, length) }))
    .sort((a, b) => a.tau - b.tau);

  // RF-SIM-11: the circuit's three sectors (distance shares where each starts) per time-share bin,
  // with each sector's time share and ∫ sens, so a wet sector can take more of the lap's budget
  // and the lap still lasts exactly its budget (stepRace beginLap).
  const sectorStarts = Array.isArray(circuit.sectors) && circuit.sectors.length === 3 ? circuit.sectors : [0, 1 / 3, 2 / 3];
  const sectorOf = new Uint8Array(M);
  const sectorTime = [0, 0, 0];
  const sectorSens = [0, 0, 0];
  const sectorTyre = [0, 0, 0];
  for (let j = 0; j < M; j += 1) {
    const d = (dOfTau[j] + dOfTau[j + 1]) / 2;
    const k = d >= sectorStarts[2] ? 2 : d >= sectorStarts[1] ? 1 : 0;
    sectorOf[j] = k;
    sectorTime[k] += 1 / M;
    sectorSens[k] += sens[j] / M;
    sectorTyre[k] += tyreSens[j] / M;
  }

  // RF-STF-02 (WP8, SIM-FISICA §3.3/§3.6): per time-share bin, what the driver is doing - braking
  // (the trace slowing by more than driver-attributes.json effects.step.brakeDropShare a bin), in a
  // corner, or on a straight (`cls` 1, 2, 0) - and which corner it is (`cornerIx`, -1 on a
  // straight), with each corner's time share, for the drivers' braking/cornering profile and the
  // per-corner noise of accuracy.
  const drop = driverBalance.effects.step.brakeDropShare;
  const cornerList = circuit.corners || [];
  const cls = new Uint8Array(M);
  const cornerIx = new Int16Array(M).fill(-1);
  const cornerTimeK = new Float64Array(Math.max(1, cornerList.length));
  for (let j = 0; j < M; j += 1) {
    const d = (dOfTau[j] + dOfTau[j + 1]) / 2;
    const bin = Math.min(M - 1, Math.floor(d * M));
    const next = vRef[(j + 1) % M];
    if (traceLap && next < vRef[j] * (1 - drop)) cls[j] = 1;
    else if (corner[bin] && !flat[j]) cls[j] = 2;
    // PF-4 (b): flat out, the driver's cornering and its per-corner noise do not apply (a straight, as for the budget).
    if (corner[bin] && !flat[j]) {
      const k = cornerList.findIndex((c) => {
        const f = frac(c.from);
        const t = frac(c.to);
        return f <= t ? d >= f && d <= t : d >= f || d <= t;
      });
      if (k >= 0) {
        cornerIx[j] = k;
        cornerTimeK[k] += 1 / M;
      }
    }
  }

  // OVT-1 (OVERTAKE-AI §5.4; RF-SIM-07): the curvature of the line per time-share bin (|dheading/ds|, 1/m, smoothed over
  // ±3 samples), for the grip a sideways manoeuvre has left in a corner (lateral.js maneuverGripOf). 0 without headings.
  const kappaBin = new Float64Array(M);
  const H = circuit.heading;
  const DIST = circuit.dist;
  if (Array.isArray(H) && Array.isArray(DIST) && H.length > 3 && DIST.length >= H.length) {
    const n = H.length;
    const raw = new Float64Array(n);
    for (let p = 0; p < n; p += 1) {
      const q = (p + 1) % n;
      let dh = H[q] - H[p];
      dh -= Math.round(dh / (2 * Math.PI)) * 2 * Math.PI;
      const ds = q > p ? DIST[q] - DIST[p] : DIST[1] - DIST[0];
      raw[p] = ds > 1e-6 ? Math.abs(dh) / ds : 0;
    }
    const smooth = new Float64Array(n);
    for (let p = 0; p < n; p += 1) {
      let sum = 0;
      for (let s = -3; s <= 3; s += 1) sum += raw[(p + s + n) % n];
      smooth[p] = sum / 7;
    }
    let p = 0;
    for (let j = 0; j < M; j += 1) {
      const d = ((dOfTau[j] + dOfTau[j + 1]) / 2) * length;
      while (p < n - 1 && DIST[p + 1] <= d) p += 1;
      kappaBin[j] = smooth[p];
    }
  }
  // OVERTAKE-AI §5.5 (outside line): how far each attack zone's corner turns (rad), the curvature summed over its bins
  // from turn-in to exit - the outside car of a pair covers turnRad × the lateral gap more metres than the inside one.
  attacks.forEach((attack) => {
    if (!Number.isFinite(attack.entryTau)) {
      attack.turnRad = 0;
      return;
    }
    const from = Math.min(M - 1, Math.floor(frac(attack.entryTau) * M));
    const to = Math.min(M - 1, Math.floor(frac(attack.exitTau) * M));
    let sum = 0;
    for (let j = from, k = 0; k < M && j !== to; k += 1, j = (j + 1) % M) sum += kappaBin[j] * (dOfTau[j + 1] - dOfTau[j]) * length;
    attack.turnRad = sum;
  });

  const pit = circuit.pit || { entry: 0.96, exit: 0.04 };
  const tables = {
    kappaBin,
    sectorOf,
    sectorTime,
    sectorSens,
    sectorTyre,
    key,
    M,
    length,
    dOfTau,
    tauOfD,
    corner,
    cornerTime,
    straightTime: 1 - cornerTime,
    traceLap,
    vRef,
    sens,
    sensStep,
    cornerSens,
    tyreSens,
    cornerTyre,
    dirtyW,
    attacks,
    drsZones,
    apexTau,
    apexes,
    cls,
    cornerIx,
    cornerTimeK,
    nCorners: cornerList.length,
    pitEntryTau: tauAt(pit.entry),
    pitExitTau: tauAt(pit.exit),
    tauAt,
  };
  cache.set(circuit, tables);
  return tables;
};

/** Distance share at time share `tau` (any real number; whole laps carry through). */
export const dAt = (tables, tau) => {
  const lap = Math.floor(tau);
  const x = (tau - lap) * tables.M;
  const i = Math.min(tables.M - 1, x | 0);
  const t = tables.dOfTau;
  return lap + t[i] + (t[i + 1] - t[i]) * (x - i);
};

/** Time share at distance share `d` (any real number). */
export const tauAtD = (tables, d) => {
  const lap = Math.floor(d);
  const x = (d - lap) * tables.M;
  const i = Math.min(tables.M - 1, x | 0);
  const t = tables.tauOfD;
  return lap + t[i] + (t[i + 1] - t[i]) * (x - i);
};

/**
 * WP3 + TYR-1 (RF-SIM-01, RF-SIM-03): the time density of a car's lap in bin `j` (mean 1 over the lap):
 * the share `q` of the budget that is the tyre's goes by `tyreSens`, the rest by band (`sens`, with the
 * share `dev` over the physical trace). q = 0 is the WP3 density bit for bit.
 */
export const shapeAt = (tables, dev, q, j) => {
  // PISTA-FLUIDA PF-4 (b): the step race's own band weights (flat-out bends as straights), the shared ones without them.
  const sens = tables.sensStep || tables.sens;
  return q === 0 ? 1 - dev + dev * sens[j] : (1 - q) * (1 - dev + dev * sens[j]) + q * tables.tyreSens[j];
};

/** shapeAt at time share `tau`. */
export const shapeAtTau = (tables, dev, q, tau) => shapeAt(tables, dev, q, Math.min(tables.M - 1, (frac(tau) * tables.M) | 0));

/** WP3: the band weight at time share `tau` (mean 1 over the lap). */
export const sensAt = (tables, tau) => tables.sens[Math.min(tables.M - 1, (frac(tau) * tables.M) | 0)];

/** WP5: the dirty-air weight at time share `tau` (mean 1 over the corners' time; 0 elsewhere). */
export const dirtyAt = (tables, tau) => tables.dirtyW[Math.min(tables.M - 1, (frac(tau) * tables.M) | 0)];

/** Is distance share `d` inside a corner? */
export const inCorner = (tables, d) => tables.corner[Math.min(tables.M - 1, (frac(d) * tables.M) | 0)] === 1;

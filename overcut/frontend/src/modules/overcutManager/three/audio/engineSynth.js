/**
 * Engine sound, synthesised (RF-3D-04 live view; RNF-02 cost): no recordings, our own
 * Web Audio graph per car.
 *
 * The car's engine comes from f1db through the season pack (`teams[].engines[]`:
 * "3.0 V10", "1.5 V6 turbo", "1.6 V6 turbo hybrid", "3.0 F12"...), so a 1990 grid mixes
 * V8s, V10s and V12s as it really did, and the 2006 Toro Rosso runs its restricted V10.
 * Rev limits, gearboxes and the hybrid parts per era are data (data/balance/audio.json,
 * RNF-07; every figure with its source or marked NV). Coherence per era (SRS 6.2):
 * turbo whine only on turbo engines, KERS/MGU-K only in the years that had them, the
 * MGU-H only in 2014-2025.
 *
 * The maths, pure and tested (audio.test.js):
 *   firing frequency  f = rpm / 60 × cylinders / 2  (a four-stroke fires every cylinder once per two turns)
 *   cycle frequency   rpm / 120, the base of the wave: harmonic `cylinders` is the firing note
 *   gear and rpm      from speed through the era's gearbox when the snapshot has no
 *                     rpm/gear yet (`pose.rpm` / `pose.gear` win when present)
 *   maker's timbre    voicing.byManufacturer[] (AUD-C6): dB trims on the cylinder profile's
 *                     overtones and half order for the pack's f1db manufacturer in its years;
 *                     only the harmonic balance, never a turbo or an MGU-H (eras[] decide those)
 *   shift shape       per era and maker (audio.json shiftProfiles[]): the pitch glides to the
 *                     new gear over `glideMs` with a cut or a pop on the gain stage, and with
 *                     `transient.rebound` (AUD-C12) a small overshoot after the cut; every
 *                     downshift adds a throttle blip (voicing.downshift), spaced no closer than
 *                     real downshifts (OpenF1 car_data)
 *   pit limiter       a flat tone: the fixed pit gear (pose.gear, or race-powertrain.json
 *                     eras[].pitLimiter once the engine publishes it) at the era's pit-lane
 *                     speed limit (rules.js pitLaneSpeedFor); no limiter tone before a limit existed
 *   safety car        the season's road car (audio.json safetyCar.cars[], AUD-5) in the same
 *                     spec shape, from 1993 only (rules.js raceControl.safetyCar, SRS 6.2)
 *
 * The voice (Web Audio, only in the browser after a click):
 *   oscillator(PeriodicWave per cylinder count) ► saturation (grit.drive), gain shaken by jitter noise ─┐
 *   noise ► band-pass at the exhaust order ──────┼─► low-pass (load) ► cut (shift, limiter) ► out
 *   noise ► band-pass at the intake order ───────┤
 *   turbo / MGU-K / MGU-H tones (their era) ─────┘
 */

import audioData from "../../data/balance/audio.json";
import powertrainData from "../../data/balance/race-powertrain.json";
import { pitLaneSpeedFor, rulesFor } from "../../engine/rules";

const VOICING = audioData.voicing;
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const KMH = 3.6;

/** The era record for a season (audio.json eras[]): the one whose years hold it, else the nearest. */
export const eraFor = (year, eras = audioData.eras) => {
  const hit = eras.find((era) => year >= era.from && year <= era.to);
  if (hit) return hit;
  return year < eras[0].from ? eras[0] : eras[eras.length - 1];
};

/**
 * "3.0 V10", "1.5 L4 turbo", "1.6 V6 turbo hybrid", "3.5 W12" (f1db engine formula, as
 * the season pack carries it) to { litres, layout, cylinders, aspiration }.
 */
export const parseFormula = (formula = "") => {
  const match = /(\d+(?:\.\d+)?)\s*([VFWL])(\d+)/i.exec(String(formula));
  if (!match) return null;
  const text = String(formula).toLowerCase();
  const aspiration = text.includes("hybrid") ? "hybrid" : text.includes("turbo") ? "turbo" : "na";
  return { litres: Number(match[1]), layout: match[2].toUpperCase(), cylinders: Number(match[3]), aspiration };
};

/** What the era's engines usually were, when the car has no pack engine (fallback). */
const ERA_DEFAULT_FORMULA = (era) => {
  if (era.electric && era.turbo) return "1.6 V6 turbo hybrid";
  if (era.turbo) return "1.5 V6 turbo";
  if (era.from >= 2006) return "2.4 V8";
  if (era.from >= 1995) return "3.0 V10";
  if (era.from >= 1989) return "3.5 V10";
  return "3.0 V8";
};

// `match` keys: cylinders, layout, aspiration, engineId (f1db engine id) and manufacturer (f1db
// engine manufacturer id, as the season pack carries it).
const matches = (rule, engine) =>
  Object.entries(rule.match || {}).every(([key, value]) => {
    if (key === "aspiration") return value === "turbo" ? engine.aspiration !== "na" : engine.aspiration === value;
    return engine[key] === value;
  });

/** Linear interpolation over { year: rpm } anchors, held flat outside them. */
export const rpmByYear = (anchors, year) => {
  const points = Object.entries(anchors)
    .map(([key, value]) => [Number(key), value])
    .sort((a, b) => a[0] - b[0]);
  if (year <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i += 1) {
    if (year <= points[i][0]) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      return Math.round(y0 + ((y1 - y0) * (year - x0)) / (x1 - x0));
    }
  }
  return points[points.length - 1][1];
};

/**
 * The shift shape for a season and engine (audio.json shiftProfiles[]): the first row whose
 * years hold `year` and whose `match` fits the engine, so maker- or engine-specific rows go
 * before the era's catch-all. The transient length defaults to the era's `shiftCutMs`.
 * Null when no row holds the year (the data test forbids that).
 */
export const shiftProfileFor = (year, facts = {}, eraShiftCutMs = 0, profiles = audioData.shiftProfiles) => {
  const hit = profiles.find((row) => year >= row.from && year <= row.to && matches(row, facts));
  if (!hit) return null;
  const transient = { kind: hit.transient.kind, db: hit.transient.db, ms: hit.transient.ms ?? eraShiftCutMs };
  // AUD-C12: the overshoot after the cut, only where the row has one.
  if (hit.transient.rebound) transient.rebound = { db: hit.transient.rebound.db, ms: hit.transient.rebound.ms };
  return { id: hit.id, glideMs: hit.glideMs, transient };
};

/**
 * The maker's timbre for a season and engine (AUD-C6, audio.json voicing.byManufacturer[]): the
 * first row whose years hold `year` and whose `match` fits the engine (the pack's f1db
 * manufacturer, engine id, cylinders, layout). Null without one: the cylinder profile as it is.
 */
export const manufacturerVoicingFor = (year, facts = {}, rows = VOICING.byManufacturer || []) => rows.find((row) => year >= row.from && year <= row.to && matches(row, facts)) || null;

const trimGain = (db) => 10 ** ((Number.isFinite(db) ? db : 0) / 20);

/**
 * The cylinder profile with a maker's trims on it: each overtone times its `overtoneTrim` (dB;
 * missing entries 0 dB) and the half order times `halfOrderTrim`. Without a row, the profile.
 * Returns { voice, halfOrder } (halfOrder already with the layout's factor).
 */
export const voiceWithTrims = (voice, halfOrder, row = null) => {
  if (!row) return { voice, halfOrder };
  const trims = row.overtoneTrim || [];
  return { voice: { ...voice, overtones: voice.overtones.map((amp, k) => amp * trimGain(trims[k])) }, halfOrder: halfOrder * trimGain(row.halfOrderTrim) };
};

/**
 * The pit limiter of a season: the limit in km/h (rules.js: pack or era-defaults; null before
 * pit lanes had one, SRS 6.2) and the fixed gear the powertrain holds there
 * (race-powertrain.json eras[].pitLimiter, §1.7 contract of PT-1; null while absent).
 */
export const pitLimiterFor = (year, { circuitId = null, date = null } = {}, powertrain = powertrainData) => {
  let kmh = null;
  try {
    kmh = pitLaneSpeedFor(year, { circuitId, date });
  } catch (error) {
    kmh = null;
  }
  const fixed = powertrain?.eras?.length ? eraFor(year, powertrain.eras).pitLimiter : null;
  const gear = Number.isInteger(fixed?.gear) ? fixed.gear : null;
  return { kmh: Number.isFinite(kmh) && kmh > 0 ? kmh : null, gear };
};

/**
 * Everything the synth needs for one car: era, engine (from the pack's f1db formula, id and
 * manufacturer), rev limit and shift point for that year, gearbox, shift shape, pit limiter,
 * voicing, hybrid parts. `where` { circuitId, date } picks the pit-lane limit of that race.
 */
export const engineSpecFor = (year, engine = null, where = {}) => {
  const era = eraFor(year);
  const parsed = parseFormula(engine?.formula) || parseFormula(ERA_DEFAULT_FORMULA(era));
  const facts = { ...parsed, engineId: engine?.id || null, manufacturer: engine?.manufacturer || null };
  const rule = era.engines.find((candidate) => matches(candidate, facts)) || era.engines[era.engines.length - 1];
  const revLimit = rule.revLimitByYear ? rpmByYear(rule.revLimitByYear, year) : rule.revLimit;
  const shiftRpm = rule.revLimitByYear ? Math.round(revLimit * rule.shiftShare) : rule.shiftRpm;
  const base = VOICING.byCylinders[String(facts.cylinders)] || VOICING.byCylinders["10"];
  const maker = manufacturerVoicingFor(year, facts);
  const { voice, halfOrder } = voiceWithTrims(base, base.halfOrder * (VOICING.layoutHalfOrder[facts.layout] ?? 1), maker);
  const charged = facts.aspiration !== "na";
  return {
    year,
    era: era.id,
    engine: facts,
    revLimit,
    shiftRpm,
    idleRpm: era.idleRpm,
    launchRpm: Math.min(era.launchRpm, shiftRpm),
    gears: era.gears,
    gearShares: era.gearShares,
    gearingPerTrack: era.gearingPerTrack,
    refTopKmh: era.refTopKmh,
    shiftCutMs: era.shiftCutMs,
    shift: shiftProfileFor(year, facts, era.shiftCutMs),
    pitLimiter: pitLimiterFor(year, where),
    // A turbo only on a charged engine (1988 had atmospheric DFZs beside the turbos).
    turbo: charged ? era.turbo : null,
    electric: era.electric,
    crackle: era.crackle,
    voice,
    halfOrder,
    // AUD-C6: the maker's row (its id keys the shared wave), null on the cylinder profile.
    voicing: maker ? maker.id : null,
    source: rule.source,
  };
};

/**
 * Does the season have a safety car / a virtual safety car at all (rules.js: pack or
 * era-defaults; SC from 1993, VSC from 2015, SRS 6.2)? False when the rules cannot be read.
 */
export const neutralisationsOf = (year) => {
  try {
    const control = rulesFor(year).raceControl || {};
    return { safetyCar: Boolean(control.safetyCar), vsc: Boolean(control.vsc) };
  } catch (error) {
    return { safetyCar: false, vsc: false };
  }
};

/** The safety car's row for a season (audio.json safetyCar.cars[]), or null. */
export const safetyCarRowFor = (year, cars = audioData.safetyCar.cars) => cars.find((row) => year >= row.from && year <= row.to) || null;

/**
 * The voice of the safety car (sc-vsc-sound, AUD-5; RF-SIM-10): the road car of the season
 * (audio.json safetyCar.cars[], its formula parsed as the F1 engines are), with its own
 * gearbox, idle, rev limit and turbo, in the same spec shape as engineSpecFor so the pooled
 * voices play it. Null in a season without a safety car (before 1993, SRS 6.2) or without
 * a row: no voice is invented.
 */
export const safetyCarSpecFor = (year, cars = audioData.safetyCar.cars) => {
  if (!neutralisationsOf(year).safetyCar) return null;
  const row = safetyCarRowFor(year, cars);
  const parsed = row && parseFormula(row.formula);
  if (!parsed) return null;
  const voice = VOICING.byCylinders[String(parsed.cylinders)] || VOICING.byCylinders["8"];
  const charged = parsed.aspiration !== "na";
  return {
    year,
    era: `safety-car:${row.id}`,
    engine: { ...parsed, engineId: null, manufacturer: null },
    revLimit: row.revLimit,
    shiftRpm: row.shiftRpm,
    idleRpm: row.idleRpm,
    launchRpm: Math.min(row.launchRpm, row.shiftRpm),
    gears: row.gearShares.length,
    gearShares: row.gearShares,
    gearingPerTrack: false,
    refTopKmh: row.refTopKmh,
    shiftCutMs: row.shift.transient.ms,
    shift: { id: `safety-car:${row.id}`, glideMs: row.shift.glideMs, transient: { ...row.shift.transient } },
    pitLimiter: { kmh: null, gear: null },
    turbo: charged && row.turbo ? row.turbo : null,
    electric: null,
    crackle: row.crackle,
    voice,
    halfOrder: voice.halfOrder * (VOICING.layoutHalfOrder[parsed.layout] ?? 1),
    voicing: null,
    source: row.source,
    safetyCar: true,
  };
};

/** Firing frequency in Hz: rpm / 60 × cylinders / 2 (four-stroke). */
export const firingFrequency = (rpm, cylinders) => (rpm / 60) * (cylinders / 2);

/** Base of the periodic wave (one four-stroke cycle, two turns): rpm / 120. */
export const cycleFrequency = (rpm) => rpm / 120;

/**
 * Harmonic amplitudes over the cycle frequency (index 0 is DC). Harmonic `c` (the
 * cylinder count) is the firing note, its multiples the overtones, harmonic c/2 the
 * half order, and a small seeded "roughness" on the rest (cylinder-to-cylinder spread).
 */
export const harmonicWeights = (cylinders, voice, halfOrder, maxHarmonics = VOICING.maxHarmonics, random = null) => {
  const size = Math.min(maxHarmonics, cylinders * voice.overtones.length) + 1;
  const weights = new Float32Array(size);
  voice.overtones.forEach((amp, k) => {
    const index = cylinders * (k + 1);
    if (index < size) weights[index] = amp;
  });
  const half = Math.round(cylinders / 2);
  if (half > 0 && half < size) weights[half] += halfOrder;
  for (let n = 1; n < size; n += 1) {
    if (weights[n] === 0) weights[n] = voice.roughness * (random ? 0.4 + 0.6 * random() : 0.7) / Math.sqrt(n);
  }
  return weights;
};

/** Top speed (km/h) of each gear at the shift point. `topKmh` is where the last gear meets it. */
export const gearSpeeds = (spec, topKmh = spec.refTopKmh) => spec.gearShares.map((share) => share * topKmh);

/** rpm in `gear` (1-based) at `kmh`, before the limiter: shift rpm at that gear's top. */
export const rpmInGear = (spec, gear, kmh, topKmh) => (spec.shiftRpm * kmh) / gearSpeeds(spec, topKmh)[gear - 1];

/**
 * The gearbox: gear and rpm from speed, with the gear held between calls (so it shifts up
 * at the shift rpm and down when the rpm falls under `downshiftShare` of it in the lower
 * gear). Clutch slip at a launch, the limiter in top gear past its speed.
 * Returns { gear, rpm, limiter, shifted }.
 */
export const nextGear = (spec, previousGear, kmh, topKmh = spec.refTopKmh, accelerating = true) => {
  const speeds = gearSpeeds(spec, topKmh);
  let gear = clamp(previousGear || 1, 1, spec.gears);
  // Up while past the shift point of this gear.
  while (gear < spec.gears && kmh >= speeds[gear - 1]) gear += 1;
  // Down while the lower gear would still be under its downshift point.
  while (gear > 1 && kmh < speeds[gear - 2] * VOICING.downshiftShare) gear -= 1;
  let rpm = (spec.shiftRpm * kmh) / speeds[gear - 1];
  // Pulling away: the clutch holds the engine near the launch rpm.
  if (gear === 1 && kmh < speeds[0] * VOICING.launchShare && accelerating) rpm = Math.max(rpm, spec.launchRpm);
  rpm = Math.max(rpm, spec.idleRpm);
  const limiter = rpm >= spec.revLimit;
  rpm = Math.min(rpm, spec.revLimit);
  return { gear, rpm, limiter, shifted: gear !== previousGear && Boolean(previousGear) };
};

/** Throttle load 0..1 from the longitudinal acceleration (m/s²): coasting/braking is overrun. */
export const loadFromAccel = (accel) => {
  const { offAccel, onAccel } = VOICING.load;
  return clamp((accel - offAccel) / (onAccel - offAccel), 0, 1);
};

/**
 * Load 0..1 the voice plays: the engine's own pedals when the snapshot has them (pose.throttle,
 * 0..1, and pose.brake: braking is overrun), else from the acceleration. Either way eased over
 * voicing.load.easeSec of race time: the acceleration of poses eased between 0,25 s snapshots
 * jumps at every snapshot and flipped the voice between its accel and overrun loops.
 */
export const loadOf = (s, pose, v, accel, dtau, cfg = VOICING.load) => {
  let target;
  if (Number.isFinite(pose.throttle)) target = clamp(pose.throttle, 0, 1) * (Number.isFinite(pose.brake) && pose.brake > 0.05 ? 0 : 1);
  else target = s.v === 0 && v === 0 ? 0 : loadFromAccel(accel);
  if (!Number.isFinite(s.load) || !(dtau > 0) || dtau > 2) return target;
  const k = Math.min(1, dtau / Math.max(1e-3, cfg.easeSec));
  return s.load + (target - s.load) * k;
};

/**
 * The gear the voice is in: a new gear from the engine counts once it has been held for
 * voicing.gearHoldSec of race time; one that flicks back before that (two snapshots bracketing
 * a shift, read a few ms apart) never sounds as a shift.
 */
export const heldGear = (s, pose, dtau, holdSec = VOICING.gearHoldSec) => {
  if (!Number.isFinite(s.gear) || !(dtau >= 0) || dtau > 2) {
    s.pendingGear = null;
    return pose.gear;
  }
  if (pose.gear === s.gear) {
    s.pendingGear = null;
    return s.gear;
  }
  if (s.pendingGear !== pose.gear) {
    s.pendingGear = pose.gear;
    s.pendingFor = 0;
  }
  s.pendingFor += dtau;
  if (s.pendingFor >= holdSec) {
    s.pendingGear = null;
    return pose.gear;
  }
  return s.gear;
};

/** Turbo shaft speed share 0..1 (lags the throttle; spools with rpm and load). */
export const turboTarget = (rpmShare, load) => clamp(rpmShare ** 1.5 * (0.35 + 0.65 * load), 0, 1);

/** Hz of the hybrid tones: MGU-K geared to the crank, turbo/MGU-H at the shaft speed. */
export const hybridTones = (spec, rpm, turboShare) => ({
  turboHz: spec.turbo ? (spec.turbo.maxShaftRpm * turboShare) / 60 : 0,
  electricHz: spec.electric ? (rpm * spec.electric.crankRatio) / 60 : 0,
});

/**
 * Pure per-car drive state, advanced once per view update: speed from the snapshot
 * (`pose.v`, m/s) or from position over race time, then gear, rpm, load, limiter, a shift
 * event, the turbo spool. `pose.rpm` / `pose.gear` (a powertrain in the engine) win.
 * `state` is mutated and returned; `dtau` race seconds, `dt` real seconds.
 */
export const driveStep = (spec, state, pose, dtau, dt) => {
  const s = state || { gear: Number.isFinite(pose.gear) ? pose.gear : 1, rpm: Number.isFinite(pose.rpm) ? pose.rpm : spec.idleRpm, v: 0, load: 0, turbo: 0, topKmh: spec.refTopKmh, x: null, y: null, shiftAt: -1 };
  let v = Number.isFinite(pose.v) ? pose.v : null;
  if (v === null && s.x !== null && dtau > 0 && dtau < 2) v = Math.hypot(pose.x - s.x, pose.y - s.y) / dtau;
  if (v === null) v = s.v;
  const accel = dtau > 0 && dtau < 2 ? (v - s.v) / dtau : 0;
  s.x = pose.x;
  s.y = pose.y;
  const kmh = v * KMH;
  // Before 2014 the ratios were chosen per circuit: the top gear meets the shift point at the track's top speed.
  // Only upwards: lowering it as the car slowed past 92 % kept it in top gear down to a hairpin.
  if (spec.gearingPerTrack && kmh > s.topKmh * 0.92) s.topKmh = Math.max(s.topKmh, kmh / 0.97);
  const load = loadOf(s, pose, v, accel, dtau);
  let drive;
  if (Number.isFinite(pose.rpm) && Number.isFinite(pose.gear)) {
    const pit = pose.pitPhase === "LIMITER" && Boolean(spec.pitLimiter?.kmh);
    const gear = heldGear(s, pose, dtau);
    // While a new gear is not yet held, the revs stay with the gear the voice is in.
    const rpm = gear === pose.gear ? pose.rpm : Number.isFinite(s.rpm) ? s.rpm : pose.rpm;
    drive = { gear, rpm: Math.min(rpm, spec.revLimit), limiter: !pit && rpm >= spec.revLimit, pitLimiter: pit, shifted: gear !== s.gear };
  } else if (pose.pitPhase === "LIMITER" && spec.pitLimiter?.kmh) {
    // The pit limiter holds the car at the limit in one gear: a flat tone, the same on the way
    // in and out (no bounce, voicing.pitLimiter). The gear is the powertrain's fixed pit gear
    // (pose, then race-powertrain.json eras[].pitLimiter); without either, the lowest gear
    // that holds the limit. The speed is the limit, or the speed the car entered at when it
    // runs a circuit exception the view was not told about.
    if (!Number.isFinite(s.pitKmh)) s.pitKmh = pitHoldKmh(spec.pitLimiter.kmh, kmh);
    const fixed = Number.isInteger(pose.gear) ? pose.gear : spec.pitLimiter.gear;
    const gear = clamp(fixed ?? nextGear(spec, 1, s.pitKmh, s.topKmh).gear, 1, spec.gears);
    const rpm = clamp(rpmInGear(spec, gear, s.pitKmh, s.topKmh), spec.idleRpm, spec.revLimit);
    drive = { gear, rpm, limiter: false, pitLimiter: true, shifted: gear !== s.gear };
  } else if (v < 0.3 && (pose.pitPhase === "STATIONARY" || pose.pitPhase === "QUEUE" || pose.parked)) {
    drive = { gear: 1, rpm: spec.idleRpm, limiter: false, shifted: false };
  } else {
    drive = nextGear(spec, s.gear, kmh, s.topKmh, accel >= 0);
  }
  if (pose.pitPhase !== "LIMITER") s.pitKmh = null;
  if (drive.shifted) s.shiftAt = 0;
  else if (s.shiftAt >= 0) s.shiftAt += dt;
  // Direction of the change from the gear between two poses; a throttle blip on each downshift
  // unless the last one was closer than real downshifts come (voicing.downshift.minSpacingSec).
  const shiftDir = drive.shifted ? Math.sign(drive.gear - s.gear) : 0;
  s.sinceBlip = (Number.isFinite(s.sinceBlip) ? s.sinceBlip : Infinity) + dt;
  const blip = shiftDir < 0 && !drive.pitLimiter && s.sinceBlip >= VOICING.downshift.minSpacingSec;
  if (blip) s.sinceBlip = 0;
  s.gear = drive.gear;
  s.rpm = drive.rpm;
  s.limiter = drive.limiter;
  s.pitLimiter = Boolean(drive.pitLimiter);
  s.shifted = drive.shifted;
  s.shiftDir = shiftDir;
  s.blip = blip;
  s.v = v;
  s.load = load;
  if (spec.turbo) {
    const k = 1 - Math.exp(-dt / spec.turbo.lagSec);
    s.turbo += (turboTarget(drive.rpm / spec.revLimit, load) - s.turbo) * k;
  }
  return s;
};

/**
 * Speed the pit limiter holds (km/h): the limit when the car runs near it, else the speed it
 * entered the limiter at (voicing.pitLimiter.holdTolerance).
 */
export const pitHoldKmh = (limitKmh, kmh) => {
  if (!Number.isFinite(kmh) || kmh <= 0) return limitKmh;
  return Math.abs(kmh - limitKmh) <= limitKmh * VOICING.pitLimiter.holdTolerance ? limitKmh : kmh;
};

const dbToGain = (db) => 10 ** (db / 20);
// Without a profile (none holds the year: the data test forbids it) the change has no transient.
const transientOf = (spec) => spec.shift?.transient || { kind: "cut", db: 0, ms: 0 };

/** The rebound after the cut (AUD-C12, transient.rebound) in seconds and as a peak gain, or null. */
const reboundOf = (spec) => {
  const rebound = transientOf(spec).rebound;
  if (!rebound || !(rebound.ms > 0) || !Number.isFinite(rebound.db)) return null;
  return { length: rebound.ms / 1000, peak: dbToGain(rebound.db) };
};

/**
 * Gain of the shift transient, `since` seconds after the shift: a "cut" dips to its dB and
 * recovers, a "pop" jumps to its dB and settles, `ms` long (shiftProfiles[].transient). With a
 * `rebound` (AUD-C12) the gain then rises to its dB over 1 and back, over its own ms (a half sine).
 */
export const shiftCutGain = (spec, since) => {
  if (since < 0) return 1;
  const transient = transientOf(spec);
  const length = transient.ms / 1000;
  if (length <= 0) return 1;
  if (since >= length) {
    const rebound = reboundOf(spec);
    if (!rebound || since >= length + rebound.length) return 1;
    return 1 + (rebound.peak - 1) * Math.sin((Math.PI * (since - length)) / rebound.length);
  }
  const start = dbToGain(transient.db);
  const share = since / length;
  if (transient.kind === "pop") return start + (1 - start) * share;
  return start + (1 - start) * share ** 2;
};

/**
 * The automation of one gear change, pure so it is tested without Web Audio: pitch points for
 * the oscillator and gain points for the cut stage, [time, value] pairs from `at`. The pitch
 * ramps linearly from `fromHz` to `toHz` over the profile's `glideMs` (no jump in one frame);
 * a downshift `blip` overshoots the new pitch by `blipPct` and the gain by `blipGainDb`,
 * peaking at half of `blipMs` (an "^"). `until` is when the change is over.
 */
export const shiftEnvelope = (spec, { fromHz, toHz, blip = false }, at) => {
  const glide = Math.max(0.001, (spec.shift?.glideMs ?? spec.shiftCutMs) / 1000);
  const cutLength = Math.max(0.005, transientOf(spec).ms / 1000);
  const start = Number.isFinite(fromHz) && fromHz > 0 ? fromHz : toHz;
  const frequency = [[at, start]];
  const gain = [[at, shiftCutGain(spec, 0)]];
  let until = at + Math.max(glide, cutLength);
  if (blip) {
    const { blipPct, blipMs, blipGainDb } = VOICING.downshift;
    const length = blipMs / 1000;
    const peak = at + length / 2;
    frequency.push([peak, toHz * (1 + blipPct)], [at + Math.max(glide, length), toHz]);
    gain.push([peak, dbToGain(blipGainDb)], [at + Math.max(cutLength, length), 1]);
    until = at + Math.max(glide, cutLength, length);
  } else {
    frequency.push([at + glide, toHz]);
    gain.push([at + cutLength, 1]);
    // AUD-C12: an upshift's overshoot after the cut (a downshift has its blip instead).
    const rebound = reboundOf(spec);
    if (rebound) {
      gain.push([at + cutLength + rebound.length / 2, rebound.peak], [at + cutLength + rebound.length, 1]);
      until = Math.max(until, at + cutLength + rebound.length);
    }
  }
  return { frequency, gain, until };
};

/** Depth (0..1) of the limiter modulation for a drive state: pit limiter, rev limiter or none. */
export const limiterDepthOf = (drive) => {
  if (drive.pitLimiter) return VOICING.pitLimiter.flutterDepth;
  return drive.limiter ? VOICING.limiterDepth : 0;
};

/**
 * The saturation curve of the engine wave (voicing.grit): tanh(drive·x) / tanh(drive) over
 * x in [-1, 1], `size` points, so ±1 stays ±1 and the overtones it adds fill the gaps
 * between the firing orders (without it the wave was close to a sine and sounded like a beep).
 */
export const saturationCurve = (drive = VOICING.grit.drive, size = VOICING.grit.curveSize) => {
  const curve = new Float32Array(size);
  const norm = Math.tanh(drive);
  for (let i = 0; i < size; i += 1) {
    const x = (i * 2) / (size - 1) - 1;
    curve[i] = Math.tanh(drive * x) / norm;
  }
  return curve;
};

// ------------------------------------------------------------------ Web Audio voice

const waveCache = new WeakMap();
const curveCache = new WeakMap();
const curveFor = (ctx) => {
  if (!curveCache.has(ctx)) curveCache.set(ctx, saturationCurve());
  return curveCache.get(ctx);
};

/** One PeriodicWave per (context, cylinders, voicing), shared by every car with that engine. */
const waveFor = (ctx, spec, random) => {
  if (!waveCache.has(ctx)) waveCache.set(ctx, new Map());
  const cache = waveCache.get(ctx);
  const key = `${spec.engine.cylinders}:${spec.engine.layout}:${spec.voicing || ""}`;
  if (!cache.has(key)) {
    const weights = harmonicWeights(spec.engine.cylinders, spec.voice, spec.halfOrder, VOICING.maxHarmonics, random);
    const imag = new Float32Array(weights.length);
    // Cosine terms only, zero phases: a pulse train rather than a buzz.
    cache.set(key, ctx.createPeriodicWave(weights, imag, { disableNormalization: false }));
  }
  return cache.get(key);
};

/**
 * A pooled engine voice: built once, re-pointed at another car with `assign(spec)`, fed
 * every update with `drive` (driveStep output) and mix values. `out` goes into a panner
 * (mixer.js); the caller owns position and Doppler.
 */
export const createEngineVoice = (ctx, noiseBuffer, random) => {
  const out = ctx.createGain();
  out.gain.value = 0;
  const cut = ctx.createGain();
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.Q.value = VOICING.filter.q;
  tone.connect(cut).connect(out);

  // The wave, saturated (voicing.grit.drive) and shaken by combustion jitter: low-passed noise
  // added to the wave's gain, so no two cycles are quite alike (voicing.grit.jitter*).
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  const shaper = ctx.createWaveShaper();
  shaper.curve = curveFor(ctx);
  shaper.oversample = "2x";
  osc.connect(oscGain).connect(shaper).connect(tone);
  const jitterSrc = ctx.createBufferSource();
  jitterSrc.buffer = noiseBuffer;
  jitterSrc.loop = true;
  const jitterFilter = ctx.createBiquadFilter();
  jitterFilter.type = "lowpass";
  jitterFilter.frequency.value = VOICING.grit.jitterHz;
  const jitterGain = ctx.createGain();
  jitterGain.gain.value = VOICING.grit.jitterGain;
  jitterSrc.connect(jitterFilter).connect(jitterGain).connect(oscGain.gain);

  const band = (gainValue) => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = VOICING.noise.bandQ;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    src.connect(filter).connect(gain).connect(tone);
    return { src, filter, gain };
  };
  const exhaust = band(VOICING.noise.exhaustGain);
  const intake = band(VOICING.noise.intakeGain);

  const whine = ctx.createOscillator();
  whine.type = "sine";
  const whineGain = ctx.createGain();
  whineGain.gain.value = 0;
  whine.connect(whineGain).connect(cut);
  const electric = ctx.createOscillator();
  electric.type = "triangle";
  const electricGain = ctx.createGain();
  electricGain.gain.value = 0;
  electric.connect(electricGain).connect(cut);

  const limiterLfo = ctx.createOscillator();
  limiterLfo.type = "square";
  limiterLfo.frequency.value = VOICING.limiterHz;
  const limiterDepth = ctx.createGain();
  limiterDepth.gain.value = 0;
  limiterLfo.connect(limiterDepth).connect(cut.gain);

  const sources = [osc, exhaust.src, intake.src, whine, electric, limiterLfo];
  sources.forEach((node) => node.start());
  // Each pooled voice reads the shared noise from its own point (seeded), so the cars' jitter
  // is not in step.
  const noiseSeconds = noiseBuffer?.duration > 0 ? noiseBuffer.duration : 0;
  jitterSrc.start(0, noiseSeconds && random ? random() * noiseSeconds : 0);
  sources.push(jitterSrc);
  let cutUntil = 0;
  let pitchUntil = 0;
  let lastBase = null;
  const schedule = (param, points) => {
    param.cancelScheduledValues(points[0][0]);
    param.setValueAtTime(points[0][1], points[0][0]);
    points.slice(1).forEach(([time, value]) => param.linearRampToValueAtTime(value, time));
  };

  let spec = null;
  const smooth = VOICING.smoothingSec;
  const set = (param, value, at) => param.setTargetAtTime(value, at, smooth);

  return {
    out,
    get spec() {
      return spec;
    },
    assign(next) {
      // Another car on this voice: its first change does not glide from the last car's pitch.
      if (spec !== next) lastBase = null;
      if (spec && spec.engine.cylinders === next.engine.cylinders && spec.engine.layout === next.engine.layout && (spec.voicing || null) === (next.voicing || null)) {
        spec = next;
        return;
      }
      spec = next;
      osc.setPeriodicWave(waveFor(ctx, next, random));
    },
    /**
     * `drive` from driveStep; `mix` { gain, doppler, interior, lowpassHz, time, crackle }.
     * `time` is the context time; `crackle` a 0..1 burst this update (seeded by the caller).
     */
    update(drive, mix) {
      if (!spec) return;
      const at = mix.time;
      const doppler = mix.doppler || 1;
      const base = cycleFrequency(drive.rpm) * doppler;
      // A gear change glides the pitch and shapes the gain (shiftEnvelope); between changes
      // the pitch follows the rpm with the usual smoothing.
      const change = drive.shifted ? shiftEnvelope(spec, { fromHz: lastBase, toHz: base, blip: Boolean(drive.blip) }, at) : null;
      if (change) {
        schedule(osc.frequency, change.frequency);
        pitchUntil = change.until;
      } else if (at >= pitchUntil) set(osc.frequency, base, at);
      lastBase = base;
      const firing = firingFrequency(drive.rpm, spec.engine.cylinders) * doppler;
      set(exhaust.filter.frequency, firing * VOICING.noise.exhaustOrder, at);
      set(intake.filter.frequency, firing * VOICING.noise.intakeOrder, at);
      const load = drive.load ?? 1;
      const overrun = VOICING.load.overrunGain;
      const muffle = spec.turbo ? VOICING.turboMuffle : 1;
      set(oscGain.gain, (overrun + (1 - overrun) * load) * muffle, at);
      set(exhaust.gain.gain, VOICING.noise.exhaustGain * (0.4 + 0.6 * load) * (1 - 0.5 * mix.interior) + VOICING.crackleGain * spec.crackle * (mix.crackle || 0), at);
      set(intake.gain.gain, VOICING.noise.intakeGain * (0.3 + 0.7 * load) * (0.5 + mix.interior), at);
      const { minHz, maxHz } = VOICING.filter;
      const open = minHz + (maxHz - minHz) * spec.voice.brightness * (0.35 + 0.65 * load) * (drive.rpm / spec.revLimit);
      set(tone.frequency, Math.min(open, mix.lowpassHz), at);
      // Shift transient (scheduled on the change, the profile's shape) and the limiters: a
      // square LFO on the same gain stage, so it runs at its rate whatever the update rate.
      // The rev limiter bounces (limiterHz, limiterDepth); the pit limiter is a flat tone
      // (voicing.pitLimiter, flutterDepth ≈ 0).
      const depth = limiterDepthOf(drive);
      set(limiterLfo.frequency, drive.pitLimiter ? VOICING.pitLimiter.flutterHz : VOICING.limiterHz, at);
      if (change) {
        schedule(cut.gain, change.gain);
        cutUntil = change.until;
      } else if (at >= cutUntil) {
        set(cut.gain, 1 - depth / 2, at);
      }
      set(limiterDepth.gain, depth / 2, at);
      const tones = hybridTones(spec, drive.rpm, drive.turbo || 0);
      if (spec.turbo) {
        set(whine.frequency, Math.max(20, tones.turboHz * doppler), at);
        set(whineGain.gain, spec.turbo.gain * (drive.turbo || 0) * (0.6 + 0.4 * mix.interior), at);
      } else set(whineGain.gain, 0, at);
      if (spec.electric) {
        // MGU-K (or KERS) sings loudest harvesting off the throttle; MGU-H rides the turbo.
        set(electric.frequency, Math.max(20, tones.electricHz * doppler), at);
        const mguh = (spec.electric.mguh || 0) * (drive.turbo || 0);
        set(electricGain.gain, spec.electric.gain * (0.3 + 0.7 * (1 - load)) + mguh, at);
      } else set(electricGain.gain, 0, at);
      set(out.gain, mix.gain, at);
    },
    silence(time) {
      set(out.gain, 0, time);
    },
    stop() {
      sources.forEach((node) => {
        try {
          node.stop();
        } catch (error) {
          /* already stopped */
        }
      });
      out.disconnect();
    },
  };
};

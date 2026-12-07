/**
 * Moving wing flaps in the live view (RF-3D-02, RF-3D-04, RF-3D-05; RF-SIM-05, RF-SIM-08; SRS §6.2).
 * Pure: no three.js, no allocation per frame (RNF-02). Figures in data/balance/cameras.json aeroFlaps
 * (RNF-07).
 *
 *   aeroFlapsFor(year)                → the era row ({ kind, rear, front }) or null (no moving flap that year)
 *   rearFlapAngle(row, flapChord)     → radians the top rear flap turns when fully open (from the slot gap
 *                                       and the model's flap chord, capped at maxRearAngleRad)
 *   frontFlapAngle(row)               → radians the 2026 front flaps turn when fully open, 0 without
 *   flapStep(current, target, dt)     → the opening share after `dt` real seconds (linear at the era's
 *                                       open / close rate, so a flap never jumps)
 *   flapEase(share)                   → smoothstep of the share, what the angle follows
 *   targetOf(value)                   → a snapshot's 0..1 (wingOpen / frontWingOpen), 0 when absent
 *
 * Coherence (SRS §6.2): a flap moves only in a year with a row (DRS 2011-2025: the rear flap; active
 * aero from 2026: rear and front). Before 2011 there is no row and the wing stays one piece.
 */

import cameraData from "../data/balance/cameras.json";

export const AERO_FLAPS = cameraData.aeroFlaps;

const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);

/** The era row for a season, or null. */
export const aeroFlapsFor = (year, data = AERO_FLAPS) => {
  if (!data || !Number.isFinite(year)) return null;
  return data.byEra.find((row) => year >= row.from && year <= row.to) || null;
};

/**
 * Turn of the top rear flap, fully open: it pivots on its trailing edge (where it is held to the
 * endplates) and its leading edge rises by the regulation slot gap, so sin(angle) = gap / chord, with
 * `flapChord` the chord of the model's own moving flap (HUD-PIT HP-3: data/car-flaps.json chordM for a
 * GLB, the top element for the procedural car). Never past aeroFlaps.maxRearAngleRad (HUD-PIT §4.6:
 * < 25°): a short model flap would otherwise turn up to 67°.
 */
export const rearFlapAngle = (row, flapChord, data = AERO_FLAPS) => {
  if (!row || !row.rear || !(flapChord > 0)) return 0;
  const gap = row.rear.gapMm / 1000;
  const angle = Math.asin(Math.min(0.95, gap / flapChord));
  const cap = data && data.maxRearAngleRad > 0 ? data.maxRearAngleRad : angle;
  return Math.min(angle, cap);
};

/** Turn of the front flaps fully open (2026 active aero), 0 in a year without them. */
export const frontFlapAngle = (row) => (row && row.front && Number.isFinite(row.front.angleRad) ? row.front.angleRad : 0);

/** The opening share after `dt` real seconds, towards `target` at the era's open or close rate. */
export const flapStep = (current, target, dt, data = AERO_FLAPS) => {
  const from = clamp01(Number.isFinite(current) ? current : 0);
  const to = clamp01(Number.isFinite(target) ? target : 0);
  if (!(dt > 0) || from === to) return from;
  const sec = to > from ? data.openSec : data.closeSec;
  const move = dt / (sec > 0 ? sec : 1e-3);
  return to > from ? Math.min(to, from + move) : Math.max(to, from - move);
};

/** Smoothstep of the share: the flap starts and ends its travel gently. */
export const flapEase = (share) => {
  const s = clamp01(share);
  return s * s * (3 - 2 * s);
};

/** A snapshot's opening (wingOpen / frontWingOpen, 0..1); closed when the engine sends none. */
export const targetOf = (value) => (Number.isFinite(value) ? clamp01(value) : 0);

/**
 * The cut governor of the TV (RF-3D-04, RF-CMD-04, RNF-05, RNF-07; docs/manager/TV-DIRECTOR.md).
 * Pure: no three.js, no React, no randomness, and it never reads or writes the race.
 *
 * The trackside director (three/cameras.js frame) holds a camera until the followed car has
 * left it; above it, the view switches between sources - the trackside TV, the pit sequence,
 * the start / finish / safety-car scripts. Those sources run on the race clock (RNF-05: a replayed
 * race is filmed the same), so at ×4 a 1.5 s pit shot lasted 0.4 s on screen. This governor paces
 * the switches in REAL (wall-clock) seconds, the viewer's time:
 *
 *   paceCut(prev, { key, kind, now, top?, age?, holdable? }, cfg?) → { key, kind, since, lastTopAt, held }
 *
 * - `key` the source the view wants on air now ("tv", "pit:garage", "script:startFront"...), `kind`
 *   its class ("tv", "pit", "script", "sc", "garage"), `now` wall seconds.
 * - A switch happens once the shot on air has been up `minShotSec` (its `age`: the governor's own
 *   since, or the age the caller gives - the trackside TV's own shot clock), or at once when the
 *   shot on air cannot be drawn any more (`prev.holdable` false).
 * - `top`: a top-priority event (the start lights, the chequered flag, the safety car sent out):
 *   it may cut before minShotSec, but only one such cut per `cooldownSec` - event cuts cannot chain.
 * - `punctual`: a shot with an appointment (the crew before the car stops, the car leaving its box): it may
 *   cut once the shot on air has had `punctualMinSec`.
 * - Otherwise the source on air is kept (`held`: the caller draws it again).
 */

import broadcast from "../data/balance/broadcast.json";

export const PACING = broadcast.zonesPolicy.pacing;

export const paceCut = (prev, { key, kind = null, now = 0, top = false, age = null, holdable = true, punctual = false } = {}, cfg = PACING.events) => {
  const t = Number.isFinite(now) ? now : 0;
  if (!prev || prev.key === null || prev.key === undefined) return { key, kind, since: t, lastTopAt: top ? t : -Infinity, held: false, holdable };
  if (prev.key === key) return { ...prev, kind, held: false, holdable };
  const onAir = Number.isFinite(age) ? age : t - prev.since;
  const cooled = t - (Number.isFinite(prev.lastTopAt) ? prev.lastTopAt : -Infinity) >= cfg.cooldownSec;
  const may = onAir >= cfg.minShotSec || prev.holdable === false || (top && cooled) || (punctual && onAir >= cfg.punctualMinSec);
  if (!may) return { ...prev, held: true };
  return { key, kind, since: t, lastTopAt: top ? t : prev.lastTopAt, held: false, holdable };
};

/** Is a source class a top-priority event cut (pacing.events.top)? */
export const isTopCut = (kind, cfg = PACING.events) => cfg.top.includes(kind);

export default paceCut;

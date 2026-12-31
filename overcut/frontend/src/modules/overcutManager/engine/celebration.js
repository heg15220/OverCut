/**
 * What the first three do past the chequered flag (RF-3D-04, RF-WKD-07, RF-HIS-00, RNF-05, RNF-07; data/balance/celebration.json):
 * the same routine for the simulation (the car hugs the pit wall and weaves, sim/stepRace.js coolStep) and for the view (the
 * driver's hands, three/assets/helmets.js; the people on the pit wall, three/celebration). Pure: nothing rolled.
 */
import CELEBRATION from "../data/balance/celebration.json";
import { seasonEvents } from "./history";

export { CELEBRATION };

const steady = (text) => {
  let h = 2166136261;
  for (let k = 0; k < text.length; k += 1) h = Math.imul(h ^ text.charCodeAt(k), 16777619) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

/** RF-HIS-00: a real death within sober.withinDays of the date: nobody celebrates. */
export const isSober = (date, events = [], cfg = CELEBRATION) => {
  const day = Date.parse(date);
  return Number.isFinite(day) && events.some((event) => event.sensitive && Math.abs(day - Date.parse(event.date)) <= cfg.sober.withinDays * 86400000);
};
export const soberRace = (race, year) => Boolean(race?.date) && isSober(race.date, seasonEvents(year));

/** The routine of the car that crossed the line in place `pos` (1-3), always the same for the same car; null for the rest. */
export const routineOf = ({ pos, carId, sober = false }, cfg = CELEBRATION) => {
  const list = sober ? null : cfg.routines[pos];
  return list ? list[Math.floor(steady(`${carId}|flag`) * list.length) % list.length] : null;
};

/** The gesture `sec` seconds past the line (negative: before it): { id, at (s into it), k (0-1, hands leaving and going back) } or null. */
export const gestureAt = (routine, sec, cfg = CELEBRATION) => {
  if (!routine || !Number.isFinite(sec)) return null;
  const blend = (id, from, to) => ({ id, at: sec - from, k: Math.min(1, (sec - from) / cfg.cockpit.easeSec, (to - sec) / cfg.cockpit.easeSec) });
  // One gesture runs into the next when they are close: the arm stays up between them.
  const runs = (k) => (routine.gestures[k + 1]?.[1] ?? Infinity) - routine.gestures[k][2] < cfg.cockpit.chainSec;
  const k = routine.gestures.findIndex(([, from, to], i) => sec > from && (sec < to || (runs(i) && sec < routine.gestures[i + 1][1])));
  if (k >= 0) {
    const [id, from, to] = routine.gestures[k];
    return { ...blend(id, from, to), k: Math.min(1, k && runs(k - 1) ? 1 : (sec - from) / cfg.cockpit.easeSec, runs(k) ? 1 : (to - sec) / cfg.cockpit.easeSec) };
  }
  const last = routine.gestures[routine.gestures.length - 1][2];
  const { gesture, everySec, forSec } = cfg.after;
  const turn = Math.floor((sec - last) / everySec);
  if (turn < 1) return null;
  const from = last + turn * everySec;
  return sec > from && sec < from + forSec ? blend(gesture, from, from + forSec) : null;
};

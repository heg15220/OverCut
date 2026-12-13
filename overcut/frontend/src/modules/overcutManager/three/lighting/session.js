/**
 * The session's place and hour for the sun of practice, qualifying and the shootout (VIEW-19 proposed,
 * gap 10 of the lighting plan; RF-3D-04, RF-SIM-11, RF-WKD-01, RNF-05).
 *
 * Race3D lights a session through three/sky.js lookContextFor({session}). Before, SessionLive passed no
 * session and the sun of a Friday practice was the race's on Sunday. This turns the session engine's own
 * local clock (engine/sessionSim localClockOf: the pack's schedule from f1db, or the era template; day
 * relative to race day) into `{circuitId, date, startLocal, tzHours}`: the date is the race's plus the
 * clock's day, the start the local time at the start of the segment (the view adds its clock, tau), and
 * the zone that of the race weekend in data/circuits/sites.json. Pure: no wall clock.
 */

import LOOK from "../../data/balance/view-look.json";
import { depthOfWetness } from "../../engine/weather";
import { siteFor } from "../sky";

const pad = (v) => String(v).padStart(2, "0");

/**
 * The weather a practice or qualifying session hands the live view (VIEW-19 review, mixed conditions): the
 * session engine has one wetness index for the session (engine/weather sessionWetness, the mean over it;
 * no per-lap timeline, so there is no `weatherAhead` to blend into), and the view used to read it only as a
 * wet/dry flag. Here it becomes the §1.5 snapshot shape with the engine's own water for that wetness
 * (engine/weather depthOfWetness) on the line and rain.hookup.flagFallback's off-line factor and rain rate
 * from its fromWetness - so a damp session (between dry and wet) gets damp paint, a wet track and its
 * rain light by the engine's tyre rule, instead of either dry or a full wet look. Null when dry.
 */
export const sessionWeatherOf = (wetness, cfg = LOOK.rain.hookup.flagFallback) => {
  const w = Number.isFinite(wetness) ? Math.min(1, Math.max(0, wetness)) : 0;
  if (!(w > 0)) return null;
  const line = depthOfWetness(w);
  return { state: null, rainRate: w >= cfg.fromWetness ? cfg.rainMmH : 0, waterMm: { line, off: line * cfg.offOverLine, sectors: [] } };
};

/** "YYYY-MM-DD" plus `days` (whole days, Gregorian, in UTC so no zone moves it). */
export const addDays = (date, days) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || ""));
  if (!match) return null;
  const t = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) + Math.round(days || 0) * 86400000;
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/**
 * The session for lookContextFor from the session engine's clock at the start of its segment
 * (`clock` = localClockOf(state, 0): {day, seconds}), the race's date and circuit, and the season.
 * Null without a clock or a date (the view then lights by the race of sites.json, as before).
 */
export const sessionLookOf = ({ clock, raceDate, circuitId, year } = {}) => {
  if (!clock || !Number.isFinite(clock.seconds) || !raceDate) return null;
  const date = addDays(raceDate, clock.day || 0);
  if (!date) return null;
  // A custom weekend can straddle the local change to summer time.
  const site = circuitId ? siteFor({ circuitId, year, date: circuitId.startsWith?.("atlas-") ? date : raceDate }) : null;
  const seconds = ((Math.floor(clock.seconds) % 86400) + 86400) % 86400;
  return {
    circuitId: circuitId || null,
    date,
    startLocal: `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}`,
    tzHours: site && Number.isFinite(site.tzHours) ? site.tzHours : null,
  };
};

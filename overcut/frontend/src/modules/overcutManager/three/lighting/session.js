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

import { siteFor } from "../sky";

const pad = (v) => String(v).padStart(2, "0");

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
  const site = circuitId ? siteFor({ circuitId, year, date: raceDate }) : null;
  const seconds = ((Math.floor(clock.seconds) % 86400) + 86400) % 86400;
  return {
    circuitId: circuitId || null,
    date,
    startLocal: `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}`,
    tzHours: site && Number.isFinite(site.tzHours) ? site.tzHours : null,
  };
};

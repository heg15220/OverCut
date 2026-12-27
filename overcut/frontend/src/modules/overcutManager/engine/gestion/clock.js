/**
 * The one clock of the management layer (GESTION-VIVA §1.1, §5.3; RF-CAR-03, RNF-05). A step is a Grand Prix, a third of
 * the winter or a half of the preseason, and every deadline counts steps. A key names the step, so running it twice - the
 * diary once, the direct path again - does nothing the second time.
 */

import balance from "../../data/balance/gestion.json";
import { historyClock } from "../history";

export const WINTER_TICKS = balance.clock.winterTicks;
export const PRESEASON_TICKS = balance.clock.preseasonTicks;

const KEY = /^(\d{4}):([prw])(\d{1,2})$/;
const PLACE = { p: 0, r: 100, w: 500 };
export const isTickKey = (key) => typeof key === "string" && KEY.test(key);

/** Steps in the order they happen: round zero (the signature), preseason, the races, winter. */
export const tickRank = (key) => {
  const match = KEY.exec(key || "");
  if (!match) return -1;
  const [, year, phase, step] = match;
  const place = phase === "r" && Number(step) === 0 ? 0 : PLACE[phase] + Number(step);
  return Number(year) * 1000 + place;
};

export const raceKey = (year, round) => `${year}:r${round}`;
export const winterKey = (year, step) => `${year}:w${step}`;
export const preseasonKey = (year, step) => `${year}:p${step}`;

export const nowTick = (career) => career.gestion?.clock.tick ?? 0;

/** Run `fn` once for the step `key`. False when that step, or a later one, has already run. */
export const tickOnce = (career, key, fn) => {
  const clock = career.gestion?.clock;
  if (!clock || clock.last === key || tickRank(key) <= tickRank(clock.last)) return false;
  clock.tick += 1;
  clock.last = key;
  fn?.(clock.tick);
  return true;
};

/** The day in play, "YYYY-MM-DD": the diary's, or the next weekend's. */
export const dateOf = (career) => historyClock(career);

/**
 * Grands Prix run so far this season. While a race is being closed the clock has moved and `career.round` has not yet, and
 * a promise that ends in this race has to be judged with it run.
 */
export const roundsRun = (career) => {
  const match = KEY.exec(career.gestion?.clock.last || "");
  return match && Number(match[1]) === career.year && match[2] === "r" ? Math.max(career.round, Number(match[3])) : career.round;
};

/** Steps of the winter already gone: they move the clock and no race is run in them. */
export const winterTicks = (career) => {
  const match = KEY.exec(career.gestion?.clock.last || "");
  return match && Number(match[1]) === career.year && match[2] === "w" ? Number(match[3]) : 0;
};

/** The last step this career can have taken: a later one in a save is not true, and would stop the clock for good. */
export const lastPossibleKey = (career) => {
  if (career.phase === "offseason") return winterKey(career.year, WINTER_TICKS);
  return career.round > 0 ? raceKey(career.year, career.round) : preseasonKey(career.year, PRESEASON_TICKS);
};

/** Races left in the season, the unit the player sees for a deadline while the cars are running. */
export const racesLeft = (career) => Math.max(0, (career.world?.races?.length || 0) - roundsRun(career));

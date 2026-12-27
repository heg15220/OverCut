/**
 * RF-CAR-03, RF-INB-01/02, RF-HIS-00. A saved cursor over the quiet days: between two Grands Prix, from the last flag to New
 * Year's Eve and from New Year to the first weekend. All dates belong to the game, in UTC. Factory, finance, scouting and
 * the market still tick exactly once per GP; the winter has three steps of its own and the preseason two (GESTION-VIVA §5.3).
 */
import { substream } from "../../overcutTrayectoria/engine/rng";
import balance from "../data/balance/gestion.json";
import { gestionBeat, gestionPreseasonTick, gestionWinterTick } from "./gestion";
import { PRESEASON_TICKS, WINTER_TICKS } from "./gestion/clock";
import { deliverHistoryEvents, weekendDate } from "./history";
import { isPendingDecision } from "./inbox";

const DAY = 86400000;
export const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / DAY;
export const shiftDay = (date, offset) => new Date(Date.parse(date) + offset * DAY).toISOString().slice(0, 10);

export function beginInterval(career) {
  const { world, round, year } = career;
  const from = world.races[round - 1]?.date;
  const next = world.races[round]?.date;
  if (career.ended || career.spectator || !(daysBetween(from, next) > 3)) return false;
  const until = weekendDate(career);
  const days = daysBetween(from, until);
  // One opportunity per round, independent of how often the player advances.
  const check = substream(career.seed, "diary", year, round).int(1, Math.max(1, days - 1));
  career.interval = { year, round, from, today: from, until, checkDate: shiftDay(from, check) };
  deliverHistoryEvents(career, { through: from });
  return true;
}

// ------------------------------------------------------ winter and preseason

const STEP = { winter: gestionWinterTick, preseason: gestionPreseasonTick };

/** The steps of this cursor that fall on its current day. */
const runSteps = (career, cursor) => {
  (cursor.ticks || []).forEach((date, index) => {
    if (date !== cursor.today) return;
    const id = STEP[cursor.kind](career, index + 1);
    if (id) cursor.decision = id;
  });
};

const spread = (from, days, count) => Array.from({ length: count }, (_, index) => shiftDay(from, Math.max(1, Math.round((days * (index + 1)) / (count + 1)))));

/** The winter diary: three steps from the last flag to 31 December. Never for a spectator or a custom championship. */
export function beginWinter(career) {
  const from = career.world.races[career.round - 1]?.date;
  const until = `${career.year}-12-31`;
  const days = daysBetween(from, until);
  if (career.ended || career.spectator || career.customSeason || !career.gestion || career.phase !== "offseason" || !(days > WINTER_TICKS)) return false;
  career.interval = { kind: "winter", year: career.year, round: career.round, from, today: from, until, ticks: spread(from, days, WINTER_TICKS) };
  return true;
}

/** What is left of the winter, at once. A step already taken is not taken again. */
export function finishWinter(career) {
  if (!career.spectator && !career.customSeason) for (let step = 1; step <= WINTER_TICKS; step += 1) gestionWinterTick(career, step);
  delete career.interval;
}

/**
 * The preseason: two steps from 1 January to the first weekend. With less than ten days (Argentina 1977 was on 9 January)
 * both fall on the first one; outside the diary they run at once.
 */
export function beginPreseason(career, { interactive = false } = {}) {
  if (career.spectator || career.round !== 0) return false;
  const from = `${career.year}-01-01`;
  const until = career.world.races[0] ? weekendDate(career) : from;
  const days = daysBetween(from, until);
  if (!interactive || career.customSeason || career.ended || !(days > 0)) {
    for (let step = 1; step <= PRESEASON_TICKS; step += 1) gestionPreseasonTick(career, step);
    return false;
  }
  const short = daysBetween(from, career.world.races[0].date) < balance.clock.shortPreseasonDays;
  career.interval = { kind: "preseason", year: career.year, round: 0, from, today: from, until, ticks: short ? Array(PRESEASON_TICKS).fill(from) : spread(from, days, PRESEASON_TICKS) };
  runSteps(career, career.interval);
  return true;
}

const opensOn = (career, cursor) => (cursor.kind === "preseason" ? `${career.year}-01-01` : career.world.races[career.round - 1]?.date);

export function currentInterval(career) {
  const cursor = career.interval;
  if (!cursor || career.ended || career.weekend || cursor.year !== career.year || cursor.round !== career.round) return null;
  if (cursor.kind === "winter" && career.phase !== "offseason") return null;
  if (cursor.from !== opensOn(career, cursor) || cursor.until !== weekendDate(career)
    || !(daysBetween(cursor.from, cursor.today) >= 0 && daysBetween(cursor.today, cursor.until) >= 0)) return null;
  return cursor;
}

export function pendingDecision(career) {
  const id = currentInterval(career)?.decision;
  return id && career.inbox.find(item => item.id === id && isPendingDecision(item));
}

export function needsAdvance(career) {
  const cursor = currentInterval(career);
  return Boolean(cursor && (cursor.today < cursor.until || pendingDecision(career)));
}

export function advanceInterval(career, target) {
  const cursor = currentInterval(career);
  if (!cursor) return [];
  const waiting = pendingDecision(career);
  if (waiting) return [{ kind: waiting.kind, id: waiting.id }];
  if (!needsAdvance(career)) return [];
  career.flags.stops = [];
  const end = typeof target === "string" && target > cursor.today && target < cursor.until ? target : cursor.until;
  while (cursor.today < end) {
    cursor.today = shiftDay(cursor.today, 1);
    if (cursor.kind) runSteps(career, cursor);
    else if (cursor.today === cursor.checkDate) cursor.decision = gestionBeat(career, cursor.today);
    const news = deliverHistoryEvents(career, { through: cursor.today });
    for (const id of news) {
      const item = career.inbox.find(message => message.eventId === id);
      if (item && !item.sensitive) career.flags.stops.push({ kind: item.kind, id: item.id });
    }
    if (news.length || career.flags.stops.length || pendingDecision(career)) break;
  }
  return career.flags.stops;
}

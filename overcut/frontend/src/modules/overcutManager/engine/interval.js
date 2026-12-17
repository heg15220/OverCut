/**
 * RF-CAR-03, RF-INB-01/02, RF-HIS-00. A saved cursor between the previous
 * chequered flag and the next weekend. All dates belong to the game, in UTC.
 * Factory, finance, scouting and the market still tick exactly once per GP.
 */
import { substream } from "../../overcutTrayectoria/engine/rng";
import { maybeEvent } from "./events";
import { deliverHistoryEvents, weekendDate } from "./history";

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

export function currentInterval(career) {
  const cursor = career.interval;
  if (!cursor || career.ended || career.weekend || cursor.year !== career.year || cursor.round !== career.round) return null;
  if (cursor.from !== career.world.races[career.round - 1]?.date || cursor.until !== weekendDate(career)
    || !(daysBetween(cursor.from, cursor.today) >= 0 && daysBetween(cursor.today, cursor.until) >= 0)) return null;
  return cursor;
}

export function pendingDecision(career) {
  const id = currentInterval(career)?.decision;
  return id && career.inbox.find(item => item.id === id && item.kind === "event" && !item.event.resolved);
}

export function needsAdvance(career) {
  const cursor = currentInterval(career);
  return Boolean(cursor && (cursor.today < cursor.until || pendingDecision(career)));
}

export function advanceInterval(career, target) {
  const cursor = currentInterval(career);
  if (!cursor) return [];
  const waiting = pendingDecision(career);
  if (waiting) return [{ kind: "event", id: waiting.id }];
  if (!needsAdvance(career)) return [];
  career.flags.stops = [];
  const end = typeof target === "string" && target > cursor.today && target < cursor.until ? target : cursor.until;
  while (cursor.today < end) {
    cursor.today = shiftDay(cursor.today, 1);
    if (cursor.today === cursor.checkDate) {
      cursor.decision = maybeEvent(career, cursor.today);
    }
    const news = deliverHistoryEvents(career, { through: cursor.today });
    for (const id of news) {
      const item = career.inbox.find(message => message.eventId === id);
      if (item && !item.sensitive) career.flags.stops.push({ kind: item.kind, id: item.id });
    }
    if (news.length || career.flags.stops.length) break;
  }
  return career.flags.stops;
}

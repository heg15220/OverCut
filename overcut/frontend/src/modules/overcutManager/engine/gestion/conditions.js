/**
 * One form for every goal, clause, bonus, promise and mandate (GESTION-VIVA §6, 05 §5.4): what is measured, against what,
 * and over which window. `null` always means "not yet": nobody is rewarded or blamed for something nobody can know.
 */

import balance from "../../data/balance/gestion.json";
import { MEASURES, WINDOWS, isRef } from "./dialogue/contract";
import { roundsRun } from "./clock";
import { readMeasure } from "./registry";

const OPS = {
  "<=": (a, b) => a <= b,
  ">=": (a, b) => a >= b,
  "=": (a, b) => a === b,
  "!=": (a, b) => a !== b,
};

/** Which values each measure is compared with. */
const KIND = {
  constructorsPosition: "position", driverPosition: "position", points: "count", wins: "count", podiums: "count", beatsTeammate: "boolean", beatsTeam: "boolean",
  topTenGrid: "count", bothFinish: "boolean", mechanicalDnfs: "count", upgradeFitted: "boolean", roleHeld: ["first", "equal", "second", "none"], seatHeld: ["next", "now", "none"],
  nextUpgradeTo: "boolean", activationDays: "count", paidOnTime: "boolean", cashAbove: "number", notSoldTo: "boolean", staffInPost: "boolean", freeToTalk: "boolean",
};

/** Broken the first time they fail: they say something has to stay as it is. */
const INVARIANT = new Set(["notSoldTo", "staffInPost", "cashAbove", "paidOnTime", "freeToTalk"]);
/** They only grow: reaching them once is enough. */
const GROWS = new Set(["points", "wins", "podiums", "topTenGrid", "activationDays", "upgradeFitted", "nextUpgradeTo"]);

const okValue = (kind, value) => {
  if (Array.isArray(kind)) return kind.includes(value);
  if (kind === "boolean") return typeof value === "boolean";
  if (!Number.isFinite(value)) return false;
  if (kind === "position") return Number.isInteger(value) && value >= 1 && value <= 40;
  return kind === "number" || value >= 0;
};

/** Is it a condition, and one that exists in this year's rules? */
export const validCondition = (cond, year = null) => {
  if (!cond || typeof cond !== "object" || !MEASURES.includes(cond.measure) || !Object.hasOwn(OPS, cond.op)) return false;
  if (Object.keys(cond).some((key) => !["measure", "op", "value", "subject", "window", "then"].includes(key))) return false;
  if (!okValue(KIND[cond.measure], cond.value)) return false;
  if (typeof cond.value !== "number" && !["=", "!="].includes(cond.op)) return false;
  if (cond.subject !== undefined && cond.subject !== null && (typeof cond.subject !== "string" || cond.subject.length > 96)) return false;
  if (["driverPosition", "beatsTeammate", "roleHeld", "seatHeld", "nextUpgradeTo", "notSoldTo", "freeToTalk"].includes(cond.measure) && !isRef(cond.subject)) return false;
  const window = cond.window;
  if (!window || !WINDOWS.includes(window.kind)) return false;
  if (window.ticks !== undefined && !(Number.isInteger(window.ticks) && window.ticks >= 1)) return false;
  if (window.round !== undefined && !(Number.isInteger(window.round) && window.round >= 1)) return false;
  if (window.share !== undefined && !(window.share >= 0 && window.share <= 1)) return false;
  if (window.kind === "until" && window.ticks === undefined && window.round === undefined) return false;
  if (cond.then !== undefined && !Array.isArray(cond.then)) return false;
  // Podiums, grids and points existed in 1976; a commercial day did not.
  const from = balance.measureYears[cond.measure];
  return year === null || !from || year >= from;
};

/** Does it hold at this moment? null when the measure cannot be read. */
export const holdsNow = (career, cond, args = {}) => {
  const value = readMeasure(career, cond.measure, { ...args, subject: cond.subject ?? null, value: cond.value, window: cond.window.kind });
  return { value, holds: value === null ? null : OPS[cond.op](value, cond.value) };
};

const left = (value, cond) => (typeof value === "number" && typeof cond.value === "number" ? Math.round((cond.value - value) * 100) / 100 : null);

/**
 * Where a condition stands. `args`: { held, seen, over, tick, until } - what has been counted of a share, and whether its
 * time is up. `met` is null while it can still go either way.
 */
export const checkCondition = (career, cond, args = {}) => {
  if (!validCondition(cond)) return { met: null, value: null, left: null };
  const { value, holds } = holdsNow(career, cond, args);
  const races = career.world?.races?.length || 0;
  const window = cond.window;
  const seasonOver = Boolean(args.seasonEnd) || (races > 0 && roundsRun(career) >= races);
  if (window.kind === "share") {
    const { held = 0, seen = 0 } = args;
    const ratio = seen ? held / seen : null;
    const over = args.over ?? seasonOver;
    return { met: over ? (ratio === null ? holds : ratio >= (window.share ?? 1)) : null, value: ratio, left: ratio === null ? null : Math.round(((window.share ?? 1) - ratio) * 100) / 100 };
  }
  if (value === null) return { met: null, value: null, left: null };
  if (window.kind === "race") return { met: holds, value, left: left(value, cond) };
  let over = args.over;
  if (over === undefined) {
    if (window.kind === "season-end") over = seasonOver;
    else if (window.round !== undefined) over = roundsRun(career) >= window.round || seasonOver;
    else over = Number.isFinite(args.until) && Number.isFinite(args.tick) ? args.tick >= args.until : false;
  }
  if (!over) {
    if (INVARIANT.has(cond.measure) && !holds) return { met: false, value, left: left(value, cond) };
    if (GROWS.has(cond.measure) && cond.op !== "<=" && cond.op !== "!=" && holds) return { met: true, value, left: 0 };
    return { met: null, value, left: left(value, cond) };
  }
  return { met: holds, value, left: left(value, cond) };
};

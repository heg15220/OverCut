/**
 * Promises as conditions with an owner and a date (GESTION-VIVA §5.1, §6, 05 §7.2; RF-STF-04/05, DF-8). They are judged on
 * what happened Grand Prix by Grand Prix, not on the last day.
 */

import { clamp } from "../../../overcutTrayectoria/engine/rng";
import balance from "../../data/balance/gestion.json";
import { logPaddock } from "../paddockLog";
import { hasPromise, roleDelivered } from "../paddockDialogue";
import { checkCondition, holdsNow, validCondition } from "./conditions";
import { nowTick, racesLeft, roundsRun } from "./clock";
import { OBLIGATION_KINDS, isRef, refId, refKind } from "./dialogue/contract";
import { relationEvent, relationOf } from "./relations";
import { talksMark } from "./measures";
import { LIMITS, roleObligation, trimGestion } from "./state";

const B = balance.obligations;

export const activeObligations = (career, ref = null) => (career.gestion?.obligations || []).filter((entry) => entry.state === "active" && (!ref || entry.to === ref));
/** "Before race 15" ends with that race, or with the season; everything else, with a step of the clock. */
const lastRound = (cond) => (cond.window.kind === "until" && cond.window.round) || null;
const endOf = (career, cond, length) => nowTick(career) + (lastRound(cond) ? Math.max(1, lastRound(cond) - roundsRun(career)) : length);
export const ticksLeft = (career, entry) => Math.max(0, lastRound(entry.cond) ? lastRound(entry.cond) - roundsRun(career) : entry.until - nowTick(career));
const isPast = (career, cond) => lastRound(cond) !== null && lastRound(cond) <= roundsRun(career);
/** What was already so on the day of the promise, where it matters. */
const startOf = (career, cond) => (cond.measure === "freeToTalk" ? { base: talksMark(career, cond.subject) } : {});

/** Two promises that cannot both be kept: the number one seat, or the next upgrade, to two people. */
const conflicts = (career, { kind, to, cond }) => activeObligations(career).some((entry) => {
  if (entry.to === to && entry.kind === kind) return kind !== "notSoldTo" || entry.cond.subject === cond?.subject;
  if (entry.to === to || refKind(to) !== "driver") return false;
  if (B.exclusive.includes(kind) && entry.kind === kind) return true;
  return (kind === "roleFirst" && entry.kind === "roleEqual") || (kind === "roleEqual" && entry.kind === "roleFirst");
});

/** The condition a promise carries when nobody wrote one. */
export const conditionFor = (kind, to, { value, ticks = B.ticks[kind], round } = {}) => {
  const until = round ? { kind: "until", round } : { kind: "until", ticks };
  switch (kind) {
    case "roleEqual": return { measure: "roleHeld", op: "!=", value: "second", subject: to, window: { kind: "share", share: B.share } };
    case "roleFirst": return { measure: "roleHeld", op: "=", value: "first", subject: to, window: { kind: "share", share: B.share } };
    case "seatNext": return { measure: "seatHeld", op: "=", value: "next", subject: to, window: { kind: "season-end" } };
    case "nextUpgrade": return { measure: "nextUpgradeTo", op: "=", value: true, subject: to, window: until };
    case "upgradeBy": return { measure: "upgradeFitted", op: "=", value: true, subject: refKind(to) === "driver" ? to : null, window: until };
    case "freeToTalk": return { measure: "freeToTalk", op: "=", value: true, subject: to, window: until };
    case "autonomy": return { measure: "staffInPost", op: "=", value: true, subject: to, window: until };
    case "notSoldTo": return { measure: "notSoldTo", op: "=", value: true, subject: value || to, window: until };
    case "activationDays": return { measure: "activationDays", op: ">=", value: value ?? 1, subject: to, window: until };
    case "payOnTime": return { measure: "paidOnTime", op: "=", value: true, subject: to, window: until };
    case "reserveMin": return { measure: "cashAbove", op: ">=", value: value ?? B.reserve, subject: null, window: until };
    // An engineer's resources: the money for his work stays in the bank, not at zero.
    case "staffResources": return { measure: "cashAbove", op: ">=", value: value ?? B.resources, subject: to, window: until };
    default: return null;
  }
};

/** Could it be promised now? null, or the error it would give. */
export const promiseError = (career, { kind, to, cond }) => {
  if (!career.gestion || !OBLIGATION_KINDS.includes(kind) || !isRef(to)) return "invalid";
  if (cond && (!validCondition(cond, career.year) || isPast(career, cond))) return "invalid";
  if (activeObligations(career).length >= LIMITS.obligations || activeObligations(career, to).length >= LIMITS.obligationsPerPerson) return "limit";
  return conflicts(career, { kind, to, cond }) ? "conflict" : null;
};

export const promise = (career, { kind, to, cond = null, ticks = null, weight = 1, src = "talk" }) => {
  const error = promiseError(career, { kind, to, cond });
  if (error) return { error };
  const g = career.gestion;
  const from = nowTick(career);
  const length = ticks || cond?.window.ticks || B.ticks[kind];
  const condition = cond || conditionFor(kind, to, { ticks: length });
  if (!validCondition(condition, career.year)) return { error: "invalid" };
  // Who, what and when: two promises of one step to one person never share the kind.
  const used = new Set(g.obligations.map((entry) => entry.id));
  let id = `${kind}-${to}-${from}`;
  for (let copy = 2; used.has(id); copy += 1) id = `${kind}-${to}-${from}-${copy}`;
  g.obligations.push({ id, kind, to, cond: condition, from, until: endOf(career, condition, length), held: 0, seen: 0, weight: clamp(weight, 0, 1), state: "active", src, ...startOf(career, condition) });
  trimGestion(career);
  return { ok: true, id };
};

/** What a promise of the player is worth, 0.3..1 (05 §7.2): a word is worth little until it has been kept a few times. */
export const credibility = (career) => {
  const closed = (career.gestion?.obligations || []).filter((entry) => entry.state === "kept" || entry.state === "broken");
  const kept = closed.filter((entry) => entry.state === "kept").length;
  const broken = closed.length - kept;
  return B.credibility.base + (B.credibility.span * kept) / (kept + broken + 1);
};

/** Own up before breaking it: the promise changes and costs less than breaking it. */
export const renegotiate = (career, id, cond) => {
  const entry = activeObligations(career).find((item) => item.id === id);
  if (!entry || !validCondition(cond, career.year) || isPast(career, cond)) return { error: "invalid" };
  entry.cond = cond;
  entry.held = 0;
  entry.seen = 0;
  if (cond.window.ticks || lastRound(cond)) entry.until = endOf(career, cond, cond.window.ticks);
  delete entry.base;
  Object.assign(entry, startOf(career, cond));
  relationEvent(career, entry.to, "renegotiated");
  return { ok: true, id };
};

/**
 * The old promise of an equal role (events.js, paddockLog.js) lives on in `career.promises`, which the paddock dialogue
 * reads. Whatever appears there gets its obligation.
 */
export const syncRolePromises = (career) => {
  const g = career.gestion;
  (Array.isArray(career.promises) ? career.promises : []).filter((entry) => entry?.kind === "role" && entry.year === career.year).forEach((entry) => {
    if (g.obligations.some((item) => item.id === `role-${entry.driverId}-${entry.year}`) || activeObligations(career).length >= LIMITS.obligations) return;
    g.obligations.push(roleObligation(entry.driverId, entry.year, nowTick(career)));
  });
};

/** Talks that lapse take their count with them: the next offer is a new one, and has to be seen as such. */
export const trackOffers = (career) => activeObligations(career).forEach((entry) => {
  if (entry.base) entry.base.offers = Math.min(entry.base.offers, talksMark(career, entry.to).offers);
});

/** One Grand Prix of evidence for the promises that are kept over time. */
export const observeObligations = (career) => {
  syncRolePromises(career);
  activeObligations(career).filter((entry) => entry.cond.window.kind === "share").forEach((entry) => {
    const { holds } = holdsNow(career, entry.cond, { since: entry.from });
    if (holds === null) return;
    entry.seen += 1;
    if (holds) entry.held += 1;
  });
};

const settle = (career, entry, kept) => {
  entry.state = kept ? "kept" : "broken";
  const driver = refKind(entry.to) === "driver" ? career.world.drivers[refId(entry.to)] : null;
  if (driver && !kept) driver.morale = clamp((driver.morale ?? 70) + B.driverMorale * entry.weight, 0, 100);
  // The Paddock keeps its line of history when what it can check agrees with what happened over the year.
  if (driver && entry.src === "role" && hasPromise(career, driver.id) && roleDelivered(career, driver) === kept) {
    const before = relationOf(career, entry.to).t;
    logPaddock(career, { topic: kept ? "kept" : "broken", teamId: career.teamId, driverId: driver.id });
    if (career.paddock?.memory?.[driver.id]) career.paddock.memory[driver.id].trust = before / balance.relations.projection;
  }
  relationEvent(career, entry.to, kept ? "kept" : "broken");
  return { id: entry.id, kind: entry.kind, to: entry.to, kept };
};

/**
 * Close what can be closed. `seasonEnd` also closes everything that ends with the year. A promise whose measure cannot be
 * read when its time comes is void: nobody is blamed for it. Returns [{ id, kind, to, kept }].
 */
export const settleObligations = (career, { seasonEnd = false } = {}) => {
  if (!career.gestion) return [];
  syncRolePromises(career);
  const tick = nowTick(career);
  const settled = [];
  activeObligations(career).forEach((entry) => {
    const person = refKind(entry.to) === "driver" ? career.world.drivers[refId(entry.to)] : true;
    const yearly = ["share", "season-end"].includes(entry.cond.window.kind);
    const round = lastRound(entry.cond);
    const over = round ? seasonEnd || roundsRun(career) >= round : tick >= entry.until || (seasonEnd && yearly);
    const { met } = checkCondition(career, entry.cond, { held: entry.held, seen: entry.seen, since: entry.from, tick, until: entry.until, over, seasonEnd, base: entry.base });
    if (!person) entry.state = "void";
    else if (met !== null) settled.push(settle(career, entry, met));
    else if (over) entry.state = "void";
  });
  if (seasonEnd) career.promises = (career.promises || []).filter((entry) => entry.year !== career.year);
  trimGestion(career);
  return settled;
};

/** The ones about to fall due, two steps before. */
export const dueObligations = (career) => activeObligations(career).filter((entry) => {
  if (entry.cond.window.kind === "until") return ticksLeft(career, entry) <= B.warnTicks;
  return racesLeft(career) <= B.warnTicks || (entry.seen >= B.warnSeen && entry.held / entry.seen < (entry.cond.window.share ?? 1));
});

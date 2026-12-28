/**
 * The common table (GESTION-VIVA §5.1, §6, §7.1; 05 §4.1). Both sides value every issue between 0 and 1; the other side
 * accepts at its aspiration, which falls with the rounds according to its character, and never below its limit.
 *
 * What is hidden belongs to the person, not to the attempt: weights, limit and character come from
 * `substream(seed, "deal-person", ref)` and the season's mood from `("deal-season", ref, year)`. Breaking off and coming
 * back draws nothing again, and costs a scar.
 *
 * A driver has his truth in `career.market.talks`; here he only has the clauses and what has been found out about him.
 */

import { clamp, substream } from "../../../overcutTrayectoria/engine/rng";
import balance from "../../data/balance/gestion.json";
import { roundMoney } from "../economy";
import { CLAUSES, CONVERSATIONS, REACTION_REASONS, TERM_KEYS, isRef, refId } from "./dialogue/contract";
import { nowTick } from "./clock";
import { credibility } from "./obligations";
import { partyOf } from "./registry";
import { castable, personOf, relationEvent, relationOf } from "./relations";
import { LIMITS, cleanTerms, isStamped, trimGestion } from "./state";

const D = balance.deal;
const round3 = (value) => Math.round(value * 1000) / 1000;

export const dealsOf = (career) => Object.values(career.gestion?.deals || {});
export const findDeal = (career, type, actor) => dealsOf(career).find((deal) => deal.type === type && deal.actor === actor) || null;

/** The character of a person at any table, always the same one. `issues` gives the base weights: { id: weight }. */
export const personAtTable = (career, ref, weights = {}) => {
  const stream = substream(career.seed, "deal-person", ref);
  const R = clamp(stream.normal(D.base, D.baseSd), D.floor, D.ceiling);
  const beta = stream.range(...D.beta);
  const boldness = stream.next();
  const patience = stream.int(...D.patience);
  const network = stream.next();
  // One draw per issue, by name: an issue more in an adapter does not change the rest.
  const raw = Object.fromEntries(Object.keys(weights).sort().map((id) => [id, weights[id] * substream(career.seed, "deal-person", ref, id).range(...D.weightSpread)]));
  const total = Object.values(raw).reduce((sum, value) => sum + value, 0) || 1;
  const eps = clamp(substream(career.seed, "deal-season", ref, career.year).normal(0, D.seasonSd), -3 * D.seasonSd, 3 * D.seasonSd);
  return { w: Object.fromEntries(Object.entries(raw).map(([id, value]) => [id, round3(value / total)])), R: round3(R), beta: round3(beta), eps: round3(eps), boldness: round3(boldness), patience, network: round3(network) };
};

/** How much one issue is worth to them, 0..1. */
export const valueOf = (rule, value) => {
  if (!rule || value === undefined || value === null) return 0;
  if (rule.values) return clamp(rule.values[value] ?? 0, 0, 1);
  const span = rule.max - rule.min;
  if (!Number.isFinite(value) || !(span > 0)) return Number.isFinite(value) ? 1 : 0;
  if (rule.ideal !== undefined) return clamp(1 - Math.abs(value - rule.ideal) / span, 0, 1);
  const share = clamp((value - rule.min) / span, 0, 1);
  return rule.better === "low" ? 1 - share : share;
};

/** The price of a clause for them. A promise is worth what the player's word is worth. */
const clauseValue = (deal, terms) => {
  const worth = deal.hidden.issues.clauses?.worth || {};
  const total = (terms?.clauses || []).reduce((sum, clause) => sum + (worth[clause.id] || 0), 0);
  return clamp(total, -D.clauseCap, D.clauseCap);
};

/** What the terms are worth to them, 0..1. */
export const scoreTerms = (deal, terms) => {
  const { w, issues } = deal.hidden;
  const base = Object.entries(w).reduce((sum, [id, weight]) => sum + weight * valueOf(issues[id], terms?.[id]), 0);
  return clamp(base + clauseValue(deal, terms), 0, 1);
};

/** Below this they would rather have nothing. */
export const limitOf = (career, deal) => {
  const { R, eps, alt = 0.5, need = 0 } = deal.hidden;
  const trust = relationOf(career, deal.actor).t / 100;
  return clamp(R + eps + D.alternative * (2 * alt - 1) - D.trust * trust - D.need * need, D.floor, D.ceiling);
};

/** What they hold out for in this round. It never falls below the limit. */
export const aspirationOf = (career, deal) => {
  const limit = limitOf(career, deal);
  const time = clamp(deal.round / Math.max(1, deal.round + deal.patience), 0, 1);
  const top = Math.max(limit, deal.hidden.A0);
  const now = limit + (top - limit) * (1 - time ** (1 / deal.hidden.beta));
  return Math.max(limit, now - (deal.tally.pressure || 0));
};

const reasonFor = (deal, terms, against) => {
  const { w, issues } = deal.hidden;
  const worst = Object.entries(w)
    .map(([id, weight]) => ({ id, short: weight * (valueOf(issues[id], against?.[id]) - valueOf(issues[id], terms?.[id])) }))
    .sort((a, b) => b.short - a.short || (a.id < b.id ? -1 : 1))[0];
  if (!worst || worst.short <= 0) return "money";
  if (REACTION_REASONS.includes(worst.id)) return worst.id;
  return { amount: "money", bonus: "money", share: "equity", position: "target", start: "timing", replace: "seat" }[worst.id] || "money";
};

/** The default verdict of a table; an adapter may add what an offer is expected to cost and its worst case. */
export const judgeTerms = (career, deal, terms) => {
  const score = scoreTerms(deal, terms);
  const accept = score + 1e-9 >= aspirationOf(career, deal);
  return { accept, score, reason: accept ? "satisfied" : reasonFor(deal, terms, deal.theirs), expected: null, worst: null };
};

const evaluate = (career, deal, terms) => partyOf(deal.type)?.evaluate?.(career, deal, terms) || judgeTerms(career, deal, terms);

/** The value of an issue that is worth `target` to them, in the units of the issue. */
const termWorth = (rule, target, current) => {
  if (rule.values) {
    const options = Object.entries(rule.values).sort((a, b) => a[1] - b[1]);
    return (options.find(([, value]) => value + 1e-9 >= target) || options[options.length - 1])[0];
  }
  const span = rule.max - rule.min;
  let value;
  if (rule.ideal !== undefined) value = current < rule.ideal ? rule.ideal - (1 - target) * span : rule.ideal + (1 - target) * span;
  else value = rule.better === "low" ? rule.max - target * span : rule.min + target * span;
  if (rule.kind === "money") {
    const up = rule.better !== "low";
    const rounded = roundMoney(value);
    // Rounded towards them, so what they ask for is what they would accept.
    const step = Math.max(1, Math.abs(roundMoney(value * 1.01) - rounded), 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, value))) - 1));
    return clamp(up ? (rounded < value ? rounded + step : rounded) : (rounded > value ? rounded - step : rounded), rule.min, rule.max);
  }
  return clamp(rule.better === "low" ? Math.floor(value + 1e-9) : rule.ideal !== undefined ? Math.round(value) : Math.ceil(value - 1e-9), rule.min, rule.max);
};

/**
 * Their counter-offer: the player's last offer, raised to their aspiration through the issues where they gain most. So it
 * shows what matters to them, and never asks for something out of nowhere.
 */
export const counterFor = (career, deal, terms) => {
  const { w, issues } = deal.hidden;
  const out = cleanTerms(terms) || {};
  const goal = aspirationOf(career, deal);
  const room = Object.keys(w).filter((id) => issues[id] && w[id] > 0).map((id) => ({ id, gain: w[id] * (1 - valueOf(issues[id], out[id])) })).filter((entry) => entry.gain > 1e-6).sort((a, b) => b.gain - a.gain || (a.id < b.id ? -1 : 1));
  let moved = 0;
  room.forEach(({ id }) => {
    const missing = goal - scoreTerms(deal, out);
    if (missing <= 1e-9) return;
    const share = moved < D.counterIssues - 1 && room.length > 1 && w[id] * (1 - valueOf(issues[id], out[id])) > missing ? D.counterShare : 1;
    const target = clamp(valueOf(issues[id], out[id]) + (missing * share) / w[id], 0, 1);
    out[id] = termWorth(issues[id], target, out[id] ?? issues[id].min);
    moved += 1;
  });
  return out;
};

const counter = (career, deal, terms) => partyOf(deal.type)?.counter?.(career, deal, terms) || counterFor(career, deal, terms);

/** What moved between two sets of terms: [{ issue, from, to }]. */
export const movedBetween = (from, to) => Object.keys(to || {}).filter((id) => id !== "clauses" && JSON.stringify(from?.[id]) !== JSON.stringify(to[id])).map((id) => ({ issue: id, from: from?.[id] ?? null, to: to[id] }));

// ------------------------------------------------------------ opening and closing

/**
 * Why a table cannot be opened now, or null. After a break-up, a lapse or an agreement the same person does not sit down to
 * the same business for some steps, whatever the lane: what has just been signed is not signed again for the trust it gives.
 * How long a driver stays away after a break-up is the market's business (`talks.walked`, the party's `window`).
 */
export const dealError = (career, { type, actor }) => {
  const party = partyOf(type);
  if (!career.gestion || !party || !CONVERSATIONS[type]?.deal || !isRef(actor) || career.ended || !castable(career, actor)) return "closed";
  if (party.from && career.year < party.from) return "era";
  if (findDeal(career, type, actor)) return "busy";
  if (dealsOf(career).length >= LIMITS.deals) return "busy";
  const now = nowTick(career);
  if (career.gestion.dealLog.some((entry) => entry.type === type && entry.actor === actor && (type !== "driver_deal" || entry.outcome === "agreed") && now - entry.tick < (entry.outcome === "agreed" ? D.agreedTicks : D.cooldownTicks))) return "cooldown";
  if (party.window && !party.window(career, actor)) return "window";
  return null;
};

export const dealIdOf = (career, type, actor) => `${type}:${actor}:${nowTick(career)}`;

/** The ranges the player sees until he finds out more: around their opening, never the limit. */
const estimateOf = (rule, value, width) => {
  if (!rule || rule.values || !Number.isFinite(value)) return null;
  return [Math.max(rule.min, value * (1 - width)), Math.min(rule.max, value * (1 + width))].map((edge) => (rule.kind === "money" ? roundMoney(edge) : Math.round(edge)));
};

export const openDeal = (career, { type, actor, subject = null }) => {
  const error = dealError(career, { type, actor });
  if (error) return { error };
  const party = partyOf(type);
  const id = dealIdOf(career, type, actor);
  const opened = nowTick(career);
  const known = { ranges: {}, w: [], deadline: false, rivals: null };
  const common = { id, type, actor, subject, teamId: career.teamId, opened };
  if (type === "driver_deal") {
    const answer = party.open?.(career, { actor, cast: [], subject, stream: substream(career.seed, "deal-person", actor) }) || {};
    if (answer.error) return { error: answer.error };
    career.gestion.deals[id] = { ...common, subject: refId(actor), convId: null, clauses: [], known: { ...known, ...answer.known }, tally: {} };
    return { ok: true, deal: career.gestion.deals[id] };
  }
  const weights = party.weights?.(career, { actor, subject }) || Object.fromEntries(Object.keys(party.issues || {}).filter((key) => key !== "clauses").map((key) => [key, 1]));
  const person = personAtTable(career, actor, weights);
  const answer = party.open(career, { actor, cast: [], subject, stream: substream(career.seed, "deal-person", actor, "open"), person });
  if (answer.error) return { error: answer.error };
  const scar = career.gestion.scars[actor]?.y === career.year ? career.gestion.scars[actor] : { patience: 0, A0: 0 };
  const { alt = 0.5, need = 0, issues = party.issues } = answer.hidden || {};
  const hidden = { w: person.w, R: person.R, A0: 0, beta: person.beta, eps: person.eps, alt, need, issues };
  const deal = {
    ...common, until: answer.until ?? opened + D.validTicks, round: 0, patience: Math.max(D.patienceMin, (answer.patience ?? person.patience) - scar.patience), status: "open",
    hidden, mine: answer.mine ?? null, theirs: null, known, tally: {},
  };
  const limit = limitOf(career, deal);
  hidden.A0 = round3(clamp(limit + D.gap + D.bold * person.boldness + scar.A0, limit, D.ceiling));
  deal.theirs = cleanTerms(answer.theirs) || counterFor(career, deal, deal.mine || {});
  Object.entries(hidden.issues).forEach(([issue, rule]) => {
    const range = estimateOf(rule, deal.theirs[issue], D.estimate);
    if (range) known.ranges[issue] = range;
  });
  career.gestion.deals[id] = deal;
  return { ok: true, deal };
};

/** Something was found out: the range narrows, or the two things they care about most come to light. */
export const learn = (career, deal, topic) => {
  const known = deal.known;
  if (topic === "terms") {
    Object.keys(known.ranges).forEach((issue) => {
      known.ranges[issue] = estimateOf(deal.hidden.issues[issue], deal.theirs?.[issue], D.known) || known.ranges[issue];
    });
  } else if (topic === "priorities" || topic === "goals") known.w = Object.entries(deal.hidden.w).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 2).map(([issue]) => issue);
  else if (topic === "deadline") known.deadline = true;
  else if (topic === "rivals") known.rivals = Math.max(0, partyOf(deal.type)?.rivals?.(career, deal) ?? 0);
};

/**
 * Close a table. A break-up or a lapse closes the door for two steps and leaves a scar for the season: less patience and
 * a higher opening, never a new draw. `reason` "walked" is the player getting up.
 */
export const closeDeal = (career, id, outcome, reason = null) => {
  const g = career.gestion;
  const deal = g?.deals[id];
  if (!deal) return { error: "closed" };
  delete g.deals[id];
  const terms = deal.type === "driver_deal" ? { clauses: deal.clauses } : deal.mine || {};
  g.dealLog.push({ id, type: deal.type, actor: deal.actor, outcome, reason: reason || "", tick: nowTick(career), terms: cleanTerms(terms) || {} });
  Object.values(g.convs).forEach((conv) => {
    if (conv.dealId === id && conv.closed === null) conv.closed = nowTick(career);
  });
  if (["broken", "expired"].includes(outcome) && deal.type !== "driver_deal") {
    const old = g.scars[deal.actor]?.y === career.year ? g.scars[deal.actor] : { n: 0 };
    const n = old.n + 1;
    const step = Math.min(n, D.scar.max);
    g.scars[deal.actor] = { y: career.year, n, patience: D.scar.patience * step, A0: Math.round(D.scar.aspiration * step * 100) / 100 };
    if (reason === "walked") relationEvent(career, deal.actor, n > 1 ? "walked_again" : "walked");
    if (reason === "insult") relationEvent(career, deal.actor, "insult");
  }
  if (outcome === "agreed") relationEvent(career, deal.actor, "agreed");
  trimGestion(career);
  return { ok: true };
};

/** Tables nobody finished in time. A driver's lapse is the market's business (advanceNegotiations). */
export const expireDeals = (career) => {
  const now = nowTick(career);
  return dealsOf(career).filter((deal) => {
    if (deal.type === "driver_deal") {
      const talks = career.market.talks[deal.subject];
      if (talks || now - deal.opened < D.validTicks) return false;
      return Boolean(closeDeal(career, deal.id, "expired", "deadline").ok);
    }
    return deal.until <= now && Boolean(closeDeal(career, deal.id, "expired", "deadline").ok);
  }).map((deal) => deal.id);
};

// ------------------------------------------------------------ the moves

/**
 * One offer of the player. `final`: it is the last one, and refusing it ends the table. The counter is what they hold out
 * for now, so whoever takes the first one pays for not having asked; the round passes afterwards.
 */
export const offerTerms = (career, deal, terms, options = {}) => {
  const step = weigh(career, deal, terms, options);
  deal.round += 1;
  return step;
};
const weigh = (career, deal, terms, { final = false }) => {
  const before = deal.mine;
  const limit = limitOf(career, deal);
  const verdict = evaluate(career, deal, terms);
  const goal = aspirationOf(career, deal);
  const enough = verdict.accept || (final && verdict.score + 1e-9 >= limit + (goal - limit) * D.ultimatum);
  const repeated = before && JSON.stringify(cleanTerms(before)) === JSON.stringify(cleanTerms(terms));
  deal.mine = cleanTerms(terms);
  if (enough) return { kind: "accept", terms: deal.mine, verdict };
  if (final) return { kind: "leave", reason: "deadline", verdict };
  const insult = verdict.score < limit - D.insult;
  deal.patience -= 1 + (insult ? D.insultPatience : 0) + (repeated ? D.repeatPatience : 0);
  if (insult) relationEvent(career, deal.actor, "insult_offer");
  if (deal.patience <= 0) {
    deal.patience = 0;
    return { kind: "leave", reason: insult ? "insult" : "patience", verdict };
  }
  const old = deal.theirs;
  deal.theirs = cleanTerms(counter(career, deal, deal.mine));
  return { kind: insult ? "warn" : "counter", reason: insult ? "insult" : verdict.reason, moved: movedBetween(old, deal.theirs), verdict };
};

/** Naming a rival who does not exist: it presses, and may come out. Drawn once per person and season. */
export const citeRival = (career, deal, target) => {
  const party = partyOf(deal.type);
  const real = Boolean(party?.backs?.(career, deal, target));
  deal.tally.cited = 1;
  if (!real) {
    const { network } = personAtTable(career, deal.actor);
    const found = substream(career.seed, "deal-season", deal.actor, career.year, "bluff").next() < D.bluff.base + D.bluff.network * network;
    if (found) {
      relationEvent(career, deal.actor, "bluff");
      return { real, found };
    }
  }
  deal.tally.pressure = D.bluff.aspiration;
  return { real, found: false };
};

/** What the player's promises count for at a table: never more than the cap. */
export const promiseWorth = (career, weight) => Math.min(D.promiseCap, weight * credibility(career));

// ------------------------------------------------------------ for the interface

const gapOf = (rule, mine, theirs) => {
  if (mine === undefined || theirs === undefined || mine === null || theirs === null) return "open";
  const gap = Math.abs(valueOf(rule, mine) - valueOf(rule, theirs));
  if (gap <= D.gapWords[0]) return "none";
  return gap <= D.gapWords[1] ? "narrow" : "wide";
};

/** Issues of a type for whoever is on the other side: { id: rule }. Hidden worth is never here. */
const publicRule = ({ values, worth, ideal, ...rule }) => ({ ...rule, ...(values ? { options: Object.keys(values) } : {}) });

/**
 * Steps a driver's offer has left. During the races the round and the step move together and market.js keeps `untilRound`;
 * in the winter only the step moves (`untilTick`). An offer made since the last step has all its time in `untilRound`.
 */
export const talkTicksLeft = (career, talks) => {
  const byRound = talks.untilRound === undefined ? null : Math.max(0, talks.untilRound - career.round);
  const byTick = isStamped(talks) ? Math.max(0, talks.untilTick - nowTick(career)) : null;
  return ["review", "offseason"].includes(career.phase) || byRound === null ? byTick ?? byRound ?? 0 : byRound;
};

/**
 * One view for the interface, drivers included, without anything hidden: { id, type, actor, person, subject, status, round,
 * patience, ticksLeft, mine, theirs, issues: [{ id, kind, mine, theirs, gap, range, matters }], clauses, known }.
 */
export const viewDeal = (career, id) => {
  const deal = career.gestion?.deals[id];
  if (!deal) return null;
  const now = nowTick(career);
  const party = partyOf(deal.type);
  const base = { id, type: deal.type, actor: deal.actor, person: personOf(career, deal.actor), subject: deal.subject, teamId: deal.teamId, opened: deal.opened, known: JSON.parse(JSON.stringify(deal.known)) };
  if (deal.type === "driver_deal") {
    const talks = career.market.talks[deal.subject] || null;
    const shown = (offer) => cleanTerms(Object.fromEntries(TERM_KEYS.filter((key) => offer[key] !== undefined && offer[key] !== null).map((key) => [key, offer[key]])));
    const mine = talks?.last ? shown(talks.last) : null;
    // What he wants shows once he has said it: his answer to an offer, or to the question.
    const ask = talks?.agreed || talks?.counter || (deal.known.ranges.salary ? talks?.ask || party?.asks?.(career, deal) : null);
    const theirs = ask ? cleanTerms({ salary: ask.salary, years: ask.years, role: ask.role, ...(ask.seat ? { seat: ask.seat } : {}), ...(ask.start ? { start: ask.start } : {}), ...(ask.bonus ? { bonus: ask.bonus } : {}), ...(ask.replace ? { replace: ask.replace } : {}), ...(ask.clauses?.length ? { clauses: ask.clauses } : {}) }) : null;
    const status = talks?.agreed ? "agreed" : talks?.walked ? "walked" : talks?.counter ? "counter" : "open";
    const rounds = talks?.rounds || 0;
    const rules = party?.issues || {};
    return {
      ...base, status, round: rounds, patience: talks?.ask ? Math.max(0, talks.ask.patience - rounds) : null, ticksLeft: talks ? talkTicksLeft(career, talks) : null, mine, theirs, clauses: deal.clauses,
      issues: ["salary", "bonus", "years", "role", "seat"].filter((issue) => mine?.[issue] !== undefined || theirs?.[issue] !== undefined).map((issue) => ({
        id: issue, kind: rules[issue]?.kind || (["salary", "bonus"].includes(issue) ? "money" : issue === "years" ? "years" : "word"), mine: mine?.[issue] ?? null, theirs: theirs?.[issue] ?? null,
        gap: mine?.[issue] === undefined || theirs?.[issue] === undefined ? "open" : mine[issue] === theirs[issue] ? "none" : typeof mine[issue] === "number" && Math.abs(mine[issue] - theirs[issue]) <= Math.max(mine[issue], theirs[issue]) * D.gapWords[1] ? "narrow" : "wide",
        range: deal.known.ranges[issue] || null, matters: deal.known.w.includes(issue),
      })),
    };
  }
  return {
    ...base, status: deal.status, round: deal.round, patience: deal.patience, ticksLeft: Math.max(0, deal.until - now), mine: deal.mine, theirs: deal.theirs, clauses: deal.mine?.clauses || [],
    issues: Object.entries(deal.hidden.issues).filter(([issue]) => issue !== "clauses").map(([issue, rule]) => ({
      id: issue, ...publicRule(rule), mine: deal.mine?.[issue] ?? null, theirs: deal.theirs?.[issue] ?? null, gap: gapOf(rule, deal.mine?.[issue], deal.theirs?.[issue]), range: known(deal, issue), matters: deal.known.w.includes(issue),
    })),
  };
};
const known = (deal, issue) => deal.known.ranges[issue] || null;

/** The clauses a table offers this year. */
export const clausesOf = (career, type) => {
  const party = partyOf(type);
  return CONVERSATIONS[type].clauses.filter((id) => CLAUSES.includes(id) && career.year >= (balance.clauses[id]?.from || 0) && (!party?.clauses || party.clauses(career).includes(id)));
};

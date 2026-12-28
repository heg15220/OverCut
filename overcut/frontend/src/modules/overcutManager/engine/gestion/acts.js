/**
 * The one door through which a conversation changes the game (GESTION-VIVA §3.1, §6, §8.2; RF-INB-04). A button and a
 * confirmed text arrive here as the same normalised act, and nothing here knows which it was, in what tone it was said, or
 * whether a model took part.
 *
 * Contract with an adapter (registry.js `registerParty`):
 *
 *   open(career, { actor, cast, subject, stream, person }) → { hidden: { issues, alt, need }, mine, theirs, until, patience } | { error }
 *   legal(career, conv, tools) → LegalAct[]    `tools.table()` gives the common table's acts to add to or filter
 *   facts(career, conv) → Fact[]
 *   evaluate / counter                         optional; the common table by default (deals.js)
 *   commit(career, deal, terms) → { ok, txs, obligations } | { error }
 *                                              check first, then write what is its own. `txs` (postTransaction entries) and
 *                                              `obligations` (promise arguments) are lists to do: this file does them
 *   react(career, conv, act, result) → Reaction[]   `result` is what the table did; an empty list keeps the common reaction
 *   settle(career, conv, terms) → { terms } | { error }   optional: the whole offer with what goes with it written down, or why
 *                                              it cannot be made. The card shows what comes back, so what is signed is what was read
 *   draft(career, conv) → terms                optional: the offer the sheet starts from
 *   clauseFields(career, terms)                optional: { clause: { param: { value, min, max, step } } } for the interface
 *   closed(career, { actor, subject }) → error | null   optional: he cannot be spoken to at all (he drives for somebody else).
 *                                              Asked on opening AND at every act: a conversation left open ends with it. What
 *                                              only stops a new table from opening goes in `window` or in `open`
 *   weights, rivals, backs, window, clauses, from   optional
 *
 * The common table does not sit down again with somebody who agreed, broke off or let it lapse `cooldownTicks` /
 * `agreedTicks` steps ago (deals.js `dealError` → "cooldown"), so no lane has to guard against signing twice.
 *
 * A type without a common table (driver_deal, talks, media) does its own writing inside `react`.
 */

import balance from "../../data/balance/gestion.json";
import paddock from "../../data/balance/paddock.json";
import { substream } from "../../../overcutTrayectoria/engine/rng";
import { postTransaction } from "../finance/ledger";
import {
  ACTS, ACT_KEYS, CLAUSE_PARAMS, CLICK_ACTS, CONVERSATIONS, IDLE_ACTS, OPTION, REACTION_ACTS, REACTION_REASONS, TERM_KEYS, TERM_KINDS, isRef, refKind,
} from "./dialogue/contract";
import { chatFacts, fact } from "./dialogue/chatFacts";
import { marksOfFacts, marksOfReaction } from "./dialogue/marks";
import { nowTick, roundsRun } from "./clock";
import { citeRival, clausesOf, closeDeal, dealIdOf, findDeal, learn, offerTerms, openDeal } from "./deals";
import { activeObligations, promise } from "./obligations";
import { applyEffect, partyOf, storyDesk } from "./registry";
import { castable, relationEvent, relationOf } from "./relations";
import { LIMITS, trimGestion } from "./state";

const T = balance.turn;
const R = balance.relations;

export const conversationOf = (career, convId) => career.gestion?.convs[convId] || null;
const dealOf = (career, conv) => (conv?.dealId ? career.gestion.deals[conv.dealId] || null : null);
export const openConversations = (career) => Object.entries(career.gestion?.convs || {}).filter(([, conv]) => conv.closed === null).map(([id, conv]) => ({ id, ...conv }));

/** Why this person can no longer be spoken to, or null. People leave, and die, while a conversation is open (RF-HIS-00). */
const goneError = (career, { type, actor, subject = null }) => (castable(career, actor) ? partyOf(type)?.closed?.(career, { actor, subject }) || null : "closed");

/** Close, without a word, what was left open with whoever has gone. */
export const closeGone = (career) => {
  const g = career.gestion;
  if (!g) return;
  Object.values(g.convs).forEach((conv) => {
    if (conv.closed === null && goneError(career, conv)) conv.closed = nowTick(career);
  });
  Object.values(g.deals).forEach((deal) => {
    // Somebody else has got there first, or what was being sold is no longer there.
    if (castable(career, deal.actor) && (deal.type === "driver_deal" || !partyOf(deal.type)?.closed?.(career, deal))) return;
    Object.values(g.convs).forEach((conv) => {
      if (conv.dealId === deal.id && conv.closed === null) conv.closed = nowTick(career);
    });
    delete g.deals[deal.id];
  });
};

/** Contacts left in this step (paddock.json `market.contacts`), shared with the Paddock and the Market. */
export const contactsLeft = (career) => Math.max(0, paddock.market.contacts - (career.paddock?.contacts?.length || 0));
export const spendContact = (career, key) => {
  if (!career.paddock) return false;
  if (career.paddock.contacts.includes(key)) return true;
  if (!contactsLeft(career)) return false;
  career.paddock.contacts.push(key);
  return true;
};

/**
 * Open a conversation, or go back to the one already open with that person. Its id says what, who and when: no counter,
 * no inbox number (GESTION-VIVA §3.1).
 */
export const startConversation = (career, { type, actor, cast = [], subject = null }) => {
  const g = career.gestion;
  const spec = CONVERSATIONS[type];
  if (!g || !spec || !partyOf(type)) return { error: "closed" };
  const ref = type === "driver_deal" && refKind(actor) === "agent" ? `driver:${actor.slice(6)}` : actor;
  if (!isRef(ref) || !spec.actors.includes(refKind(ref)) || cast.some((other) => !isRef(other)) || cast.length > T.castMax) return { error: "invalid" };
  if (career.ended || cast.some((other) => !castable(career, other))) return { error: "closed" };
  const live = spec.deal ? findDeal(career, type, ref) : null;
  // One business at a time with the same person: a second one waits for the first.
  if (live && live.type !== "driver_deal" && subject && live.subject && JSON.stringify(live.subject) !== JSON.stringify(subject)) return { error: "busy" };
  const about = subject ?? (type === "driver_deal" ? null : live?.subject ?? null);
  const blocked = goneError(career, { type, actor: ref, subject: about });
  if (blocked) return { error: blocked };
  const open = Object.entries(g.convs).find(([, conv]) => conv.type === type && conv.actor === ref && conv.closed === null);
  if (open) return { ok: true, convId: open[0] };
  if (openConversations(career).length >= LIMITS.convsOpen) return { error: "limit" };
  let dealId = null;
  if (spec.deal) {
    if (live) dealId = live.id;
    else {
      const answer = openDeal(career, { type, actor: ref, subject });
      if (answer.error) return answer;
      dealId = answer.deal.id;
    }
  }
  const base = dealIdOf(career, type, ref);
  let id = base;
  for (let copy = 2; g.convs[id]; copy += 1) id = `${base}:${copy}`;
  g.convs[id] = { type, actor: ref, cast: [...cast], subject: about, dealId, opened: nowTick(career), closed: null, turns: 0, once: [] };
  if (type === "driver_deal") g.deals[dealId].convId = id;
  trimGestion(career);
  return { ok: true, convId: id };
};

export const endConversation = (career, convId) => {
  const conv = conversationOf(career, convId);
  if (!conv) return { error: "closed" };
  if (conv.closed === null) conv.closed = nowTick(career);
  trimGestion(career);
  return { ok: true };
};

// ------------------------------------------------------------ what can be said

const label = (act, entry = {}) => ({ key: `me.${act}${entry.topic ? `.${entry.topic}` : entry.option ? `.${entry.option}` : ""}`, slots: {} });

/** An act the player may choose, with everything the interface needs to draw it. */
export const legal = (act, entry = {}) => {
  const { label: given, ...rest } = entry;
  const needsClick = CLICK_ACTS.includes(act) || Boolean(rest.cost?.contacts);
  return { act, ...rest, needsClick, label: given || label(act, rest), ...(needsClick && act !== "ask" ? { moves: true } : {}) };
};

const askedKey = (topic) => `ask:${topic}`;
const alreadyKnown = (deal, topic, conv) => {
  if (conv.once.includes(askedKey(topic)) || topic === "reason") return true;
  if (!deal) return false;
  if (topic === "deadline") return deal.known.deadline;
  if (topic === "rivals") return deal.known.rivals !== null;
  return (topic === "priorities" || topic === "goals") && deal.known.w.length > 0;
};

/** The questions of a type. Asking for something new spends a contact; repeating it is free (GESTION-VIVA §7.1). */
export const askActs = (career, conv, { free = false, topics = CONVERSATIONS[conv.type].topics } = {}) => topics.map((topic) => {
  const known = free || alreadyKnown(dealOf(career, conv), topic, conv);
  if (known) return legal("ask", { topic });
  return contactsLeft(career) ? legal("ask", { topic, cost: { contacts: 1 } }) : null;
}).filter(Boolean);

/** The common table's acts: offer, question, take what is there, press, get up. */
export const tableActs = (career, conv) => {
  const deal = dealOf(career, conv);
  if (!deal || deal.type === "driver_deal") return askActs(career, conv);
  const fields = Object.fromEntries(Object.entries(deal.hidden.issues).filter(([id]) => TERM_KEYS.includes(id) && id !== "clauses").map(([id, rule]) => [id, rule.values ? { kind: "word", options: Object.keys(rule.values) } : { kind: rule.kind, min: rule.min, max: rule.max }]));
  const clauses = clausesOf(career, conv.type);
  const terms = { ...fields, ...(clauses.length ? { clauses } : {}) };
  return [
    legal("propose", { terms }),
    ...(deal.theirs ? [legal("accept", { terms: deal.theirs })] : []),
    ...(deal.theirs ? [legal("reject")] : []),
    ...(deal.round >= 1 ? [legal("ultimatum", { terms })] : []),
    ...(deal.round >= 1 && !deal.tally.cited ? [legal("cite_rival", { target: "any" })] : []),
    ...askActs(career, conv),
    legal("walk"),
  ];
};

const recently = (career, ref, kind, steps) => relationOf(career, ref).m.some((memory) => memory.k === kind && nowTick(career) - memory.tick < steps);
const BAD = ["broken", "insult", "insult_offer", "bluff", "walked", "walked_again", "paid_late", "renegotiated"];
const GOOD = ["kept", "renewed", "defended", "agreed"];

/** Saying sorry needs something to be sorry for; reminding, something that was kept or is being kept. Once per talk. */
const bondActs = (career, conv) => {
  const memories = relationOf(career, conv.actor).m;
  const out = [];
  if (!conv.once.includes("apologise") && memories.some((memory) => BAD.includes(memory.k)) && !recently(career, conv.actor, "apology", R.apologyEvery)) out.push(legal("apologise"));
  if (!conv.once.includes("remind") && !recently(career, conv.actor, "reminded", R.remindEvery) && (activeObligations(career, conv.actor).length || memories.some((memory) => GOOD.includes(memory.k)))) out.push(legal("remind", { topic: "promise" }));
  return out;
};

const actKey = (entry) => `${entry.act}|${entry.topic || ""}|${entry.option || ""}|${entry.target && entry.target !== "any" ? entry.target : ""}`;

/** Everything the player can do right now in this conversation. Nothing he cannot pay for, nothing out of its time. */
export const legalActs = (career, convId) => {
  const conv = conversationOf(career, convId);
  const party = partyOf(conv?.type);
  if (!conv || conv.closed !== null || !party || career.ended || goneError(career, conv)) return [];
  const table = () => tableActs(career, conv);
  const own = party.legal ? party.legal(career, conv, { table, askActs: (options) => askActs(career, conv, options) }) : table();
  const seen = new Set();
  const story = (storyDesk()?.options(career, conv.actor) || []).map(({ option, ...entry }) => legal("choose", { ...entry, option }));
  return [...own, ...story, ...bondActs(career, conv), ...IDLE_ACTS.map((act) => legal(act))].filter((entry) => {
    const key = actKey(entry);
    if (seen.has(key) || !ACTS.includes(entry.act) || (entry.cost?.contacts || 0) > contactsLeft(career) || (entry.cost?.money || 0) > Math.max(0, career.finances.balance)) return false;
    seen.add(key);
    return true;
  });
};

/** What both sides may talk about. A private fact never leaves the engine. */
export const factsFor = (career, convId) => {
  const conv = conversationOf(career, convId);
  if (!conv || goneError(career, conv)) return [];
  return (partyOf(conv.type)?.facts?.(career, conv) || []).filter((entry) => entry && !entry.private);
};

// ------------------------------------------------------------ the normalised act

const okParam = (rule, value) => {
  if (Array.isArray(rule)) return rule.includes(value);
  if (rule === "text") return typeof value === "string" && value.length > 0 && value.length <= 96;
  if (rule === "ratio") return Number.isFinite(value) && value >= 0 && value <= 1;
  return Number.isFinite(value) && value >= 0;
};

/** A clause with its parameters in order; null when a parameter is unknown or wrong. Missing ones are left to the adapter. */
const cleanClause = (career, clause) => {
  const rules = CLAUSE_PARAMS[clause?.id];
  if (!rules) return null;
  const given = clause.params || {};
  if (Object.keys(given).some((key) => given[key] !== undefined && given[key] !== null && !okParam(rules[key] || [], given[key]))) return null;
  // An upgrade is promised for a race still to be run this season.
  if (clause.id === "upgrade_by" && Number.isFinite(given.round) && !(Math.round(given.round) > roundsRun(career) && Math.round(given.round) <= career.world.races.length)) return null;
  return { id: clause.id, params: Object.fromEntries(Object.keys(rules).filter((key) => given[key] !== undefined && given[key] !== null).map((key) => [key, typeof given[key] === "number" && rules[key] !== "ratio" ? Math.round(given[key]) : given[key]])) };
};

const cleanValue = (key, value, field) => {
  const kind = TERM_KINDS[key];
  if (Array.isArray(kind) || field?.options) return (field?.options || kind).includes(value) ? value : null;
  if (kind === "text") return typeof value === "string" && value ? value.slice(0, 96) : null;
  if (!Number.isFinite(value) || value < 0) return null;
  const whole = Math.round(value);
  return (field?.min !== undefined && whole < field.min) || (field?.max !== undefined && whole > field.max) ? null : whole;
};

const cleanTermsOf = (career, conv, entry, raw) => {
  const deal = dealOf(career, conv);
  const party = partyOf(conv.type);
  const fields = entry.terms || {};
  const allowed = Object.keys(fields);
  if (Object.keys(raw || {}).some((key) => raw[key] !== undefined && raw[key] !== null && !allowed.includes(key))) return { error: "invalid" };
  // An offer is whole: what the player leaves out stays as it was on the table.
  const base = party.complete ? party.complete(career, conv, raw || {}) : { ...(deal?.theirs || {}), ...(deal?.mine || {}) };
  const out = {};
  for (const key of TERM_KEYS) {
    if (!allowed.includes(key) || key === "clauses") continue;
    const given = raw?.[key] ?? null;
    const value = given ?? base[key] ?? null;
    if (value === null) continue;
    const clean = cleanValue(key, value, fields[key]);
    if (clean === null) return { error: "invalid" };
    out[key] = clean;
  }
  const wanted = raw?.clauses ?? base.clauses;
  if (wanted !== undefined && wanted !== null && !Array.isArray(wanted)) return { error: "invalid" };
  if (wanted?.length) {
    const list = wanted.map((clause) => cleanClause(career, clause));
    const ids = list.map((clause) => clause?.id);
    if (list.includes(null) || ids.some((id) => !fields.clauses?.includes(id)) || new Set(ids).size !== ids.length) return { error: "invalid" };
    if (list.length > LIMITS.clauses) return { error: "limit" };
    out.clauses = list.sort((a, b) => (a.id < b.id ? -1 : 1));
  }
  if (!Object.keys(out).length) return { error: "invalid" };
  return party.settle ? party.settle(career, conv, out) : { terms: out };
};

/**
 * The act as it is recorded: keys in one order, whole numbers, sorted clauses, nothing empty. It fails if it is not legal
 * right now, so whoever holds a normalised act holds one that can be done.
 */
export const normalizeAct = (career, convId, raw) => {
  const conv = conversationOf(career, convId);
  if (!conv || conv.closed !== null || goneError(career, conv)) return { error: "closed" };
  if (!raw || !ACTS.includes(raw.act)) return { error: "unknown" };
  if (raw.option && !OPTION.test(raw.option)) return { error: "invalid" };
  const all = legalActs(career, convId).filter((entry) => entry.act === raw.act);
  const entry = all.find((item) => (item.topic || null) === (raw.topic || item.topic || null) && (item.option || null) === (raw.option || null)
    && (item.target === undefined || item.target === "any" || item.target === raw.target));
  if (!entry) return { error: ONCE.has(raw.act) && conv.once.includes(raw.act) ? "once" : "illegal" };
  const act = { act: raw.act };
  if (entry.topic) act.topic = entry.topic;
  if (entry.option) act.option = entry.option;
  if (["propose", "ultimatum", "promise"].includes(raw.act) && entry.terms) {
    const answer = cleanTermsOf(career, conv, entry, raw.terms);
    if (answer.error) return answer;
    act.terms = answer.terms;
  }
  if (entry.target === "any") {
    if (!isRef(raw.target)) return { error: "invalid" };
    act.target = raw.target;
  } else if (entry.target) act.target = entry.target;
  return Object.fromEntries(ACT_KEYS.filter((key) => act[key] !== undefined).map((key) => [key, act[key]]));
};
const ONCE = new Set(["apologise", "remind"]);

// ------------------------------------------------------------ reactions

/** A reaction with every field in place. */
export const reaction = (act, reason, speaker, extra = {}) => ({ act, reason, speaker, stance: 0, facts: [], required: [], moved: [], ...extra });

const okReaction = (entry) => REACTION_ACTS.includes(entry?.act) && REACTION_REASONS.includes(entry.reason) && isRef(entry.speaker);

const STANCE = { broken: -2, tense: -1, neutral: 0, cordial: 1, trusted: 2 };
const stanceOf = (career, ref) => {
  const { t } = relationOf(career, ref);
  const w = R.words;
  return STANCE[t <= w.broken ? "broken" : t <= w.tense ? "tense" : t >= w.trusted ? "trusted" : t >= w.cordial ? "cordial" : "neutral"];
};

/** Facts that answer a question on a topic; an adapter may give its own with `answersTo(career, conv, topic)`. */
const TOPIC_FACTS = {
  terms: ["asked_terms", "current_terms"], priorities: ["asked_terms", "current_terms"], rivals: ["rivals_interested", "rival_bid"], deadline: ["deadline_near"], reason: ["promise_broken", "promise_kept", "car_rank", "team_form", "asked_terms"],
  goals: ["sponsor_goal"], renewal: ["sponsor_quality", "contract_end"], notice: ["notice_period"], spec: ["project_status", "upgrade_due"], delivery: ["project_status", "upgrade_due"], target: ["mandate_target"], money: ["forecast", "budget_left", "reserve"], patience: ["mandate_target", "standings"], vote: ["equity_share"], buyback: ["equity_share"], price: ["asked_terms", "budget_left"], staff: ["notice_period", "contract_end"], driver: ["contract_end"],
};

const reveal = (career, conv, act) => {
  const deal = dealOf(career, conv);
  const party = partyOf(conv.type);
  const facts = factsFor(career, convIdOf(career, conv));
  const wanted = party.answersTo?.(career, conv, act.topic) || facts.filter((entry) => (TOPIC_FACTS[act.topic] || []).includes(entry.kind));
  if (deal && act.topic === "rivals" && !wanted.some((entry) => entry.kind === "rivals_interested")) wanted.unshift(fact("rivals_interested", { count: party.rivals?.(career, deal) ?? 0 }, (party.rivals?.(career, deal) ?? 0) > 0 ? 1 : 0));
  if (deal && act.topic === "deadline" && deal.until !== undefined && !wanted.some((entry) => entry.kind === "deadline_near")) wanted.unshift(fact("deadline_near", { races_left: Math.max(0, deal.until - nowTick(career)) }, 0));
  return wanted.slice(0, 2);
};
const convIdOf = (career, conv) => Object.keys(career.gestion.convs).find((id) => career.gestion.convs[id] === conv);

const REASON_OF_TOPIC = {
  terms: "money", priorities: "satisfied", rivals: "rivals", deadline: "deadline", reason: "trust", goals: "performance", renewal: "satisfied", notice: "notice", spec: "delivery", delivery: "delivery", target: "target", money: "money", patience: "patience", vote: "vote", buyback: "equity", price: "price", staff: "notice", driver: "seat",
  mood: "satisfied", car: "car", teammate: "role", promise: "trust", future: "years", part: "delivery", risk: "car", factory: "resources", rival_car: "car", rumour: "news", result: "performance", plans: "target",
};
const inform = (facts, topic, speaker) => reaction(facts.length ? "inform" : "evade", REASON_OF_TOPIC[topic] || "chat", speaker, { facts, required: requiredOf(facts), answers: facts.map((entry) => entry.id) });

/** Marks a line has to show for its facts. */
export const requiredOf = (facts) => marksOfReaction({ facts }).map((entry) => entry.mark);

const moveMarks = (moved) => moved.filter((entry) => TERM_KEYS.includes(entry.issue)).slice(0, 2);
const answerWith = (kind, reason, speaker, moved = []) => {
  const shown = moveMarks(moved);
  return reaction(kind, reason, speaker, { moved, required: shown.map((entry) => entry.issue) });
};

const obey = (career, deal, answer) => {
  (answer.txs || []).forEach((entry) => postTransaction(career, entry));
  (answer.obligations || []).forEach((entry) => promise(career, { src: `deal:${deal.type}`, ...entry }));
  (answer.effects || []).forEach((effect) => applyEffect(career, effect, {}));
};

/** What the common table does with an act. Returns { reactions, result }. */
const playTable = (career, conv, deal, act) => {
  const party = partyOf(conv.type);
  const settle = (terms) => {
    // The adapter checks before it writes, and what it wants posted is posted here.
    const answer = party.commit(career, deal, terms);
    if (answer.error) return { kind: "refuse", reason: answer.error === "money" ? "money" : "window", error: answer.error };
    obey(career, deal, answer);
    deal.mine = terms;
    closeDeal(career, deal.id, "agreed", "satisfied");
    return { kind: "accept", reason: "satisfied", terms };
  };
  switch (act.act) {
    case "propose": case "ultimatum": {
      let step = offerTerms(career, deal, act.terms, { final: act.act === "ultimatum" });
      if (step.kind === "accept") step = settle(act.terms);
      if (step.kind === "leave") closeDeal(career, deal.id, "broken", step.reason);
      return step;
    }
    case "accept": return settle(deal.theirs);
    case "reject": {
      deal.patience -= 1;
      if (deal.patience > 0) return { kind: "wait", reason: "patience" };
      closeDeal(career, deal.id, "broken", "patience");
      return { kind: "leave", reason: "patience" };
    }
    case "cite_rival": {
      const { found } = citeRival(career, deal, act.target);
      return found ? { kind: "warn", reason: "bluff" } : { kind: "counter", reason: "rivals", moved: [] };
    }
    case "walk":
      closeDeal(career, deal.id, "broken", "walked");
      return { kind: "leave", reason: "patience", walked: true };
    default: return null;
  }
};

const tableReaction = (conv, step) => {
  const outcome = step.kind === "accept" ? "agreed" : step.kind === "leave" ? "broken" : "open";
  return { ...answerWith(step.kind, step.reason, conv.actor, step.moved || []), outcome, ...(outcome === "agreed" ? { stance: 2 } : outcome === "broken" ? { stance: -2 } : {}) };
};

const idleReaction = (career, conv, act) => {
  switch (act.act) {
    case "thank": return reaction("thank", "satisfied", conv.actor);
    case "pause": return reaction("wait", "patience", conv.actor);
    case "small_talk": return reaction("inform", "chat", conv.actor, { facts: chatFacts(career, conv.actor) });
    case "off_topic": return reaction("redirect", "off_topic", conv.actor);
    default: return reaction("clarify", "unclear", conv.actor);
  }
};

const bondReaction = (career, conv, act) => {
  if (act.act === "apologise") {
    relationEvent(career, conv.actor, "apology");
    return reaction("thank", "trust", conv.actor);
  }
  relationEvent(career, conv.actor, "reminded");
  const facts = factsFor(career, convIdOf(career, conv)).filter((entry) => ["promise_active", "promise_kept"].includes(entry.kind)).slice(0, 1);
  return reaction("inform", "trust", conv.actor, { facts, required: requiredOf(facts), answers: facts.map((entry) => entry.id) });
};

/** Does he say it straight? Certain when he trusts the player; the same answer all year, so asking again finds out nothing new. */
export const answersStraight = (career, conv, topic) => {
  if (["reason", "goals", "notice"].includes(topic)) return true;
  const { base, trust } = balance.deal.truth;
  return substream(career.seed, "deal-season", conv.actor, career.year, "ask", topic).next() < base + trust * Math.max(0, relationOf(career, conv.actor).t / 100) || topic === "terms";
};

/** One act already normalised. Changes the career only if it is one of those that need a click. */
const perform = (career, convId, act, entry) => {
  const conv = conversationOf(career, convId);
  const party = partyOf(conv.type);
  if (IDLE_ACTS.includes(act.act)) return [idleReaction(career, conv, act)];
  if (ONCE.has(act.act) && !party.handles?.includes(act.act)) return [bondReaction(career, conv, act)];
  if (act.option?.startsWith("story:")) {
    const told = storyDesk()?.choose(career, conv.actor, act.option);
    return (Array.isArray(told) ? told : []).filter(okReaction).slice(0, 2);
  }
  const deal = dealOf(career, conv);
  const common = deal && deal.type !== "driver_deal";
  let result = null;
  let standard = null;
  if (common && act.act === "ask") {
    if (!entry.cost || answersStraight(career, conv, act.topic)) {
      if (entry.cost) learn(career, deal, act.topic);
      standard = inform(reveal(career, conv, act), act.topic, conv.actor);
    } else standard = reaction("evade", REASON_OF_TOPIC[act.topic] || "chat", conv.actor);
    result = { kind: standard.act };
  } else if (common) {
    result = playTable(career, conv, deal, act);
    if (result) standard = tableReaction(conv, result);
  }
  const own = (party.react?.(career, conv, act, result) || []).filter(okReaction).slice(0, 2);
  if (own.length) return own;
  if (standard) return [standard];
  return [act.act === "ask" ? inform(reveal(career, conv, act), act.topic, conv.actor) : reaction("clarify", "unclear", conv.actor)];
};

const logAct = (career, convId, conv, act, reactions) => {
  const outcome = reactions.find((entry) => entry.outcome)?.outcome || reactions[0]?.act || "";
  const moved = reactions.flatMap((entry) => entry.moved || []).map(({ issue, to }) => ({ issue, to }));
  career.gestion.log.push({ tick: nowTick(career), conv: convId, type: conv.type, act, outcome, ...(moved.length ? { moved: moved.slice(0, 8) } : {}) });
};

/**
 * THE door. `act` is a normalised act (it is normalised again: that costs nothing and forgives nobody). Returns the
 * reactions, or { error } with nothing changed.
 */
export const submitAct = (career, convId, act) => {
  const conv = conversationOf(career, convId);
  const clean = normalizeAct(career, convId, act);
  if (clean.error) return clean;
  const entry = legalActs(career, convId).find((item) => item.act === clean.act && (item.topic || null) === (clean.topic || null) && (item.option || null) === (clean.option || null) && (!item.target || item.target === "any" || item.target === clean.target));
  if (entry.cost?.contacts) {
    for (let index = 0; index < entry.cost.contacts; index += 1) {
      if (!spendContact(career, `${convId}|${clean.act}|${clean.topic || clean.option || ""}|${index}`)) return { error: "contacts" };
    }
  }
  const reactions = perform(career, convId, clean, entry).map((item) => ({ ...item, stance: item.stance || stanceOf(career, item.speaker) }));
  if (entry.needsClick) {
    conv.turns += 1;
    const mark = ONCE.has(clean.act) ? clean.act : clean.act === "ask" ? askedKey(clean.topic) : null;
    if (mark && !conv.once.includes(mark)) conv.once.push(mark);
  }
  if (conv.closed === null && reactions.some((item) => ["agreed", "broken", "expired"].includes(item.outcome))) conv.closed = nowTick(career);
  logAct(career, convId, conv, clean, reactions);
  trimGestion(career);
  return reactions;
};

/** The first line of the other side, or null when nobody is there. It changes nothing; an adapter with something on his mind says it. */
export const openingOf = (career, convId) => {
  const conv = conversationOf(career, convId);
  if (!conv || goneError(career, conv)) return null;
  const own = partyOf(conv.type)?.opening?.(career, conv);
  const first = okReaction(own) ? own : reaction("open", "greeting", conv.actor);
  return { ...first, stance: first.stance || stanceOf(career, first.speaker) };
};

/** An answer to a question joins the reply before it, when the same person gives both. */
const join = (reactions, act, next) => {
  const last = reactions[reactions.length - 1];
  const only = next.length === 1 ? next[0] : null;
  if (act.act !== "ask" || !last || !only || only.speaker !== last.speaker || !only.facts.length || only.outcome) return [...reactions, ...next];
  const facts = [...last.facts, ...only.facts.filter((entry) => !last.facts.some((other) => other.id === entry.id))];
  const answers = [...new Set([...(last.answers || []), ...only.facts.map((entry) => entry.id)])];
  const merged = { ...last, facts, answers };
  return [...reactions.slice(0, -1), { ...merged, required: [...new Set([...last.required, ...marksOfFacts(merged, answers)])] }];
};

/**
 * One to three acts of one message, in order. It stops at the first one that closes the conversation or cannot be done;
 * `stoppedAt` says which, so the interface can tell the player what was left unsaid.
 */
export const submitActs = (career, convId, acts) => {
  let reactions = [];
  const list = (acts || []).slice(0, T.actsPerMessage);
  for (let index = 0; index < list.length; index += 1) {
    const answer = submitAct(career, convId, list[index]);
    if (answer.error) return index === 0 ? { reactions, stoppedAt: 0, error: answer.error } : { reactions, stoppedAt: index, error: answer.error };
    reactions = join(reactions, list[index], answer);
    if (conversationOf(career, convId)?.closed !== null && index < list.length - 1) return { reactions, stoppedAt: index + 1 };
  }
  return { reactions };
};

export { stanceOf };

/**
 * What the management layer keeps in a career, `career.gestion` (GESTION-VIVA §5; RNF-05, RNF-06). Plain JSON.
 *
 * Everything the simulation reads is limited by how many things there are, never by how long a text is: a longer sentence
 * cannot change what the game remembers. `talk` (what was said) and `log` (what was done) are for the player; no rule of the
 * game reads them, and they have their own budget.
 */

import balance from "../../data/balance/gestion.json";
import { ACTS, CLAUSES, CONVERSATIONS, CONVERSATION_TYPES, OBLIGATION_KINDS, OBLIGATION_STATES, OUTCOMES, REACTION_REASONS, TOPICS, isMark, isRef } from "./dialogue/contract";
import { validCondition } from "./conditions";
import { isTickKey, lastPossibleKey, raceKey, tickRank } from "./clock";

export const LIMITS = balance.limits;
export const GESTION_VERSION = 1;
export const STAFF_POSTS = ["technical", "aero", "engineering", "operations", "commercial"];

const round1 = (value) => Math.round(value * 10) / 10;
export const round2 = (value) => Math.round(value * 100) / 100;

const emptyGestion = (career) => ({
  v: GESTION_VERSION,
  clock: { tick: 0, last: raceKey(career.year, career.round) },
  prefs: { realNames: true },
  relations: {},
  obligations: [],
  convs: {},
  deals: {},
  dealLog: [],
  scars: {},
  clauses: {},
  staff: { window: "", pools: {}, moves: [], offers: {}, shortlist: [], away: {}, second: null, byDriver: {}, rivals: {} },
  sponsors: {},
  intents: {},
  rumours: [],
  sources: {},
  budget: { year: career.year, plan: {}, spent: {}, moved: 0, line: null },
  mandate: null,
  founder: { used: "" },
  press: { last: 0, stance: {} },
  parts: [],
  arcs: { open: [], done: [], cooldown: {}, tension: 0, quiet: 0 },
  log: [],
  talk: {},
});

/** Records the lanes need next to what the game already had. Adds what is missing; never touches what is there. */
export const ensureRecords = (career) => {
  const g = career.gestion;
  Object.values(career.staff || {}).forEach((person) => {
    if (!person) return;
    if (person.real === undefined) person.real = false;
    if (!person.contract) person.contract = { from: career.year, until: career.year + 1, clauses: [] };
  });
  if (career.hq?.buildings && !career.hq.base) career.hq.base = Object.fromEntries(Object.entries(career.hq.buildings).map(([id, building]) => [id, building.level]));
  if (career.ownTeam) {
    if (!career.ownTeam.equity) career.ownTeam.equity = [];
    if (!career.ownTeam.rented) career.ownTeam.rented = [];
  }
  const deals = (career.finances?.sponsors || []).slice(0, LIMITS.sponsors * 4);
  const live = new Set(deals.map((deal) => deal.id));
  Object.keys(g.sponsors).forEach((id) => {
    if (!live.has(id)) delete g.sponsors[id];
  });
  deals.forEach((deal) => {
    // A deal without a tier comes from an old event: it pays until it ends, takes no slot and is not renewed.
    if (!g.sponsors[deal.id]) g.sponsors[deal.id] = { q: balance.sponsors.quality, solvency: balance.sponsors.solvency, days: { due: 0, done: 0 }, breach: 0, space: null, ...(deal.tier ? {} : { legacy: true }) };
  });
  return career;
};

/**
 * The state, created when the career has none (RNF-06, v9 -> v10 with `from: 9`). It draws nothing, moves no money and no
 * confidence, and a second call changes nothing. A spectator has no principal and no state.
 */
export const ensureGestion = (career, { from = null } = {}) => {
  if (!career || career.spectator) return null;
  if (!career.gestion || typeof career.gestion !== "object" || Array.isArray(career.gestion)) {
    const g = (career.gestion = emptyGestion(career));
    Object.entries(career.paddock?.memory || {}).forEach(([id, memory]) => {
      if (memory?.trust) g.relations[`driver:${id}`] = { t: Math.max(-100, Math.min(100, memory.trust * balance.relations.projection)), r: balance.relations.respectNeutral, m: [] };
    });
    (career.promises || []).filter((promise) => promise.kind === "role").forEach((promise) => {
      if (g.obligations.length < LIMITS.obligations) g.obligations.push(roleObligation(promise.driverId, promise.year, 0));
    });
    if (from) {
      Object.values(career.market?.talks || {}).forEach((talks) => {
        if (talks.untilTick === undefined) stampTalks(career, talks, 0);
      });
      if (career.staff && career.staff.aero === undefined) career.staff.aero = null;
    }
  }
  ensureRecords(career);
  return career.gestion;
};

/** Which offer a deadline in steps was worked out from. market.js renews `untilRound` with every offer and knows no steps. */
const offerOf = (talks) => `${talks.untilRound ?? ""}:${talks.rounds ?? 0}`;
export const isStamped = (talks) => talks.untilTick !== undefined && talks.tickOf === offerOf(talks);
/** Write the deadline of the offer on the table as a step, counted from `tick`. */
export const stampTalks = (career, talks, tick) => {
  talks.untilTick = tick + Math.max(0, (talks.untilRound ?? career.round) - career.round);
  talks.tickOf = offerOf(talks);
};

/** The promise of an equal role as an obligation: held in four Grands Prix out of five, judged when the season ends (DF-8). */
export const roleObligation = (driverId, year, tick) => ({
  id: `role-${driverId}-${year}`,
  kind: "roleEqual",
  to: `driver:${driverId}`,
  cond: { measure: "roleHeld", op: "!=", value: "second", subject: `driver:${driverId}`, window: { kind: "share", share: balance.obligations.share } },
  from: tick,
  until: tick + balance.obligations.ticks.roleEqual,
  held: 0,
  seen: 0,
  weight: 1,
  state: "active",
  src: "role",
});

// ------------------------------------------------------------ what a save may bring

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const BANNED = new Set(["__proto__", "constructor", "prototype"]);
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|<\|[^|>]{0,40}\|>/g;

export const cleanText = (value, max = 96) => (typeof value === "string" ? value.replace(CONTROL, "").slice(0, max) : "");
const number = (value, min, max, fallback = 0) => (Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback);
const whole = (value, min, max, fallback = 0) => Math.round(number(value, min, max, fallback));

/** Any small record, without functions, prototypes, endless texts or endless lists. */
export const plain = (value, depth = 6, list = 40) => {
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") return cleanText(value, 240);
  if (depth <= 0 || typeof value !== "object") return null;
  if (Array.isArray(value)) return value.slice(0, list).map((item) => plain(item, depth - 1, list));
  return Object.fromEntries(Object.entries(value).filter(([key, item]) => !BANNED.has(key) && key.length <= 96 && item !== undefined).slice(0, list).map(([key, item]) => [key, plain(item, depth - 1, list)]));
};

/** A map with checked keys, cut at `max`. The function returns the clean value, or null to drop it. */
const map = (value, max, okKey, clean) => {
  const out = {};
  if (!isObject(value)) return out;
  Object.entries(value).forEach(([key, item]) => {
    if (Object.keys(out).length >= max || BANNED.has(key) || !okKey(key)) return;
    const result = clean(item, key);
    if (result !== null && result !== undefined) out[key] = result;
  });
  return out;
};
const listOf = (value, max, clean) => (Array.isArray(value) ? value.map(clean).filter((item) => item !== null && item !== undefined).slice(0, max) : []);
const ID = /^[\p{L}\p{N}][\p{L}\p{N} _.:'&-]{0,95}$/u;
const isId = (value) => typeof value === "string" && ID.test(value);
const keep = (extra, item) => (item === undefined ? {} : extra);

const cleanMemory = (memory) => (isObject(memory) && isId(memory.k) ? { k: memory.k, tick: whole(memory.tick, 0, 1e6), y: whole(memory.y, 1900, 2200), d: round1(number(memory.d, -100, 100)), ...(memory.grave === true ? { grave: true } : {}) } : null);
const cleanRelation = (relation) => (isObject(relation) ? { t: number(relation.t, -100, 100), r: number(relation.r, 0, 100, balance.relations.respectNeutral), m: listOf(relation.m, LIMITS.memories, cleanMemory) } : null);

const cleanObligation = (entry) => {
  if (!isObject(entry) || !isId(entry.id) || !OBLIGATION_KINDS.includes(entry.kind) || !isRef(entry.to) || !validCondition(entry.cond)) return null;
  return {
    id: entry.id, kind: entry.kind, to: entry.to, cond: plain(entry.cond), from: whole(entry.from, 0, 1e6), until: whole(entry.until, 0, 1e6),
    held: whole(entry.held, 0, 1e4), seen: whole(entry.seen, 0, 1e4), weight: number(entry.weight, 0, 1, 1), state: OBLIGATION_STATES.includes(entry.state) ? entry.state : "void", src: cleanText(entry.src),
    ...(isObject(entry.base) ? { base: { offers: whole(entry.base.offers, 0, 99), until: whole(entry.base.until, 0, 2200) } } : {}),
  };
};

const ONCE = /^(?:[a-z_]{2,16})(?::[a-z_]{2,32})?$/;
const cleanConv = (conv) => {
  if (!isObject(conv) || !CONVERSATIONS[conv.type] || !isRef(conv.actor)) return null;
  return {
    type: conv.type, actor: conv.actor, cast: listOf(conv.cast, balance.turn.castMax, (ref) => (isRef(ref) ? ref : null)), subject: conv.subject === null || conv.subject === undefined ? null : plain(conv.subject, 3, 12),
    dealId: isId(conv.dealId) ? conv.dealId : null, opened: whole(conv.opened, 0, 1e6), closed: conv.closed === null || conv.closed === undefined ? null : whole(conv.closed, 0, 1e6),
    turns: whole(conv.turns, 0, 1e4), once: listOf(conv.once, 24, (act) => (typeof act === "string" && ONCE.test(act) ? act : null)),
  };
};

/** Terms of a table: numbers inside sane limits, known clauses. */
export const cleanTerms = (terms) => {
  if (!isObject(terms)) return null;
  const { clauses, ...rest } = plain(terms, 3, 20);
  const out = {};
  Object.entries(rest).forEach(([key, value]) => {
    if (typeof value === "number") out[key] = number(value, 0, 1e10);
    else if (value !== null) out[key] = value;
  });
  const list = listOf(terms.clauses, LIMITS.clauses, (clause) => (isObject(clause) && CLAUSES.includes(clause.id) ? { id: clause.id, params: isObject(clause.params) ? plain(clause.params, 2, 6) : {} } : null));
  if (Array.isArray(clauses) && list.length) out.clauses = list;
  return out;
};

const cleanHidden = (hidden) => {
  const issues = map(hidden.issues, 12, isId, (rule) => (isObject(rule) && typeof rule.kind === "string" ? plain(rule, 3, 12) : null));
  return {
    w: map(hidden.w, 12, (key) => Boolean(issues[key]), (value) => number(value, 0, 1)), R: number(hidden.R, 0, 1, 0.5), A0: number(hidden.A0, 0, 1, 0.8),
    beta: number(hidden.beta, 0.1, 4, 1), eps: number(hidden.eps, -0.5, 0.5), ...keep({ alt: number(hidden.alt, 0, 1, 0.5) }, hidden.alt), ...keep({ need: number(hidden.need, 0, 1) }, hidden.need), issues,
  };
};
const cleanKnown = (known) => ({
  ranges: map(known?.ranges, 12, isId, (range) => (Array.isArray(range) && range.length === 2 && range.every(Number.isFinite) ? [range[0], range[1]] : null)),
  w: listOf(known?.w, 12, (id) => (isId(id) ? id : null)), deadline: known?.deadline === true, rivals: Number.isFinite(known?.rivals) ? whole(known.rivals, 0, 30) : null,
});
const cleanDeal = (deal, id) => {
  if (!isObject(deal) || deal.id !== id || !CONVERSATIONS[deal.type]?.deal || !isRef(deal.actor)) return null;
  const common = { id, type: deal.type, actor: deal.actor, subject: deal.subject === null || deal.subject === undefined ? null : plain(deal.subject, 3, 12), teamId: cleanText(deal.teamId), opened: whole(deal.opened, 0, 1e6) };
  if (deal.type === "driver_deal") {
    if (typeof common.subject !== "string") return null;
    return { ...common, convId: isId(deal.convId) ? deal.convId : null, clauses: cleanTerms({ clauses: deal.clauses })?.clauses || [], known: cleanKnown(deal.known), tally: map(deal.tally, 12, isId, (value) => number(value, -1e6, 1e6)) };
  }
  if (!isObject(deal.hidden)) return null;
  return {
    ...common, until: whole(deal.until, 0, 1e6), round: whole(deal.round, 0, 20), patience: whole(deal.patience, 1, 12, 3), status: cleanText(deal.status, 16) || "open",
    hidden: cleanHidden(deal.hidden), mine: cleanTerms(deal.mine), theirs: cleanTerms(deal.theirs), known: cleanKnown(deal.known), tally: map(deal.tally, 12, isId, (value) => number(value, -1e6, 1e6)),
  };
};
const cleanDealLog = (entry) => (isObject(entry) && CONVERSATIONS[entry.type] && isRef(entry.actor) && OUTCOMES.includes(entry.outcome)
  ? { id: cleanText(entry.id), type: entry.type, actor: entry.actor, outcome: entry.outcome, reason: cleanText(entry.reason, 32), tick: whole(entry.tick, 0, 1e6), terms: cleanTerms(entry.terms) } : null);

const cleanClause = (clause) => (isObject(clause) && CLAUSES.includes(clause.id) && validCondition(clause.cond) ? { id: clause.id, cond: plain(clause.cond), paid: number(clause.paid, 0, 1e10), state: cleanText(clause.state, 16) || "active",
  ...keep({ amount: number(clause.amount, 0, 1e10) }, clause.amount), ...keep({ params: isObject(clause.params) ? plain(clause.params, 2, 6) : {} }, clause.params) } : null);
const cleanRumour = (rumour) => {
  if (!isObject(rumour) || !isId(rumour.id) || !isObject(rumour.claim) || typeof rumour.claim.predicate !== "string") return null;
  return { ...plain(rumour, 4, 14), roots: listOf(rumour.roots, LIMITS.rumourCopies, (root) => (isObject(root) && isId(root.source) ? { source: root.source, tick: whole(root.tick, 0, 1e6) } : null)), reach: number(rumour.reach, 0, 1), born: whole(rumour.born, 0, 1e6), copies: whole(rumour.copies, 0, LIMITS.rumourCopies) };
};

/** Values a mark may hold: a number, a word, a person ({ ref, name }) or a title in both languages. */
const cleanSlot = (value) => {
  if (Number.isFinite(value) || typeof value === "boolean") return value;
  if (typeof value === "string") return cleanText(value, 120);
  if (isObject(value) && isRef(value.ref)) return { ref: value.ref, name: cleanText(value.name, 80) };
  if (isObject(value) && typeof value.es === "string" && typeof value.en === "string") return { es: cleanText(value.es, 160), en: cleanText(value.en, 160) };
  return null;
};
export const cleanSlots = (slots) => map(slots, 24, isMark, cleanSlot);

const ACT_OF_LINE = /^[a-z_]{2,16}$/;
/** One line of what was said. Text is plain text, always, and no longer than the limit. */
export const cleanLine = (line) => {
  if (!isObject(line) || !(line.who === "me" || isRef(line.who)) || !["button", "text", "template", "model"].includes(line.by)) return null;
  const text = cleanText(line.text, LIMITS.lineChars);
  const key = cleanText(line.key, 240);
  if (!text && !key) return null;
  return {
    n: whole(line.n, 0, 1e5), who: line.who, by: line.by, ...(key ? { key } : {}), ...(text ? { text } : {}), ...(typeof line.quote === "string" && line.quote ? { quote: cleanText(line.quote, 120) } : {}),
    slots: cleanSlots(line.slots), act: ACT_OF_LINE.test(line.act || "") ? line.act : "unclear", ...(REACTION_REASONS.includes(line.reason) || TOPICS.includes(line.reason) ? { reason: line.reason } : {}),
    lang: line.lang === "en" ? "en" : "es", ...(typeof line.model === "string" && line.model ? { model: cleanText(line.model, 64) } : {}),
  };
};
const cleanLog = (entry) => (isObject(entry) && CONVERSATION_TYPES.includes(entry.type) && ACTS.includes(entry.act?.act)
  ? { tick: whole(entry.tick, 0, 1e6), conv: cleanText(entry.conv), type: entry.type, act: plain(entry.act, 4, 14), outcome: cleanText(entry.outcome, 32), ...(Array.isArray(entry.moved) && entry.moved.length ? { moved: listOf(entry.moved, 8, (move) => (isObject(move) ? plain(move, 2, 4) : null)) } : {}) } : null);

/**
 * RNF-06: a save can come from anywhere. Every list is cut, every unknown type, person, act and mark dropped, every number
 * put back inside its limits. A state the game wrote itself comes out exactly as it went in.
 */
export const sanitizeGestion = (career) => {
  if (career.spectator) {
    delete career.gestion;
    return null;
  }
  const raw = isObject(career.gestion) ? career.gestion : null;
  if (!raw) return ensureGestion(career);
  const base = emptyGestion(career);
  const staff = isObject(raw.staff) ? raw.staff : base.staff;
  const arcs = isObject(raw.arcs) ? raw.arcs : base.arcs;
  const budget = isObject(raw.budget) ? raw.budget : base.budget;
  const amounts = (value) => map(value, 12, isId, (amount) => number(amount, -1e10, 1e10));
  const g = {
    v: GESTION_VERSION,
    clock: { tick: whole(raw.clock?.tick, 0, 1e6), last: isTickKey(raw.clock?.last) && tickRank(raw.clock.last) <= tickRank(lastPossibleKey(career)) ? raw.clock.last : base.clock.last },
    prefs: { realNames: raw.prefs?.realNames !== false },
    relations: map(raw.relations, LIMITS.relations, isRef, cleanRelation),
    obligations: [
      ...listOf(raw.obligations, 400, cleanObligation).filter((entry, index, all) => all.findIndex((other) => other.id === entry.id) === index),
    ],
    convs: map(raw.convs, LIMITS.convsClosed + LIMITS.convsOpen, isId, cleanConv),
    deals: map(raw.deals, LIMITS.deals, isId, cleanDeal),
    dealLog: listOf(raw.dealLog, LIMITS.dealLog, cleanDealLog),
    scars: map(raw.scars, LIMITS.scars, isRef, (scar) => (isObject(scar) ? { y: whole(scar.y, 1900, 2200), n: whole(scar.n, 0, 99), patience: whole(scar.patience, 0, 5), A0: number(scar.A0, 0, 0.5) } : null)),
    clauses: map(raw.clauses, LIMITS.clauseHolders, isRef, (list) => listOf(list, LIMITS.clauses, cleanClause)),
    staff: {
      window: cleanText(staff.window, 16),
      pools: map(staff.pools, STAFF_POSTS.length, (post) => STAFF_POSTS.includes(post), (pool) => listOf(pool, LIMITS.candidates, (person) => (isObject(person) ? plain(person, 4, 24) : null))),
      moves: listOf(staff.moves, LIMITS.staffMoves, (move) => (isObject(move) && STAFF_POSTS.includes(move.post) ? plain(move, 4, 24) : null)),
      // Real people: how many offers each has turned down this year, and the ones being compared.
      offers: map(staff.offers, LIMITS.staffAway, isId, (entry) => (isObject(entry) && Number.isInteger(entry.year) && Number.isInteger(entry.n) ? { year: entry.year, n: entry.n } : null)),
      shortlist: listOf(staff.shortlist, 12, (entry) => (isObject(entry) && isId(entry.id) && STAFF_POSTS.includes(entry.post) ? { id: entry.id, post: entry.post } : null)),
      away: map(staff.away, LIMITS.staffAway, isId, (entry) => (isObject(entry) ? plain(entry, 2, 6) : null)),
      second: isObject(staff.second) ? plain(staff.second, 4, 24) : null,
      byDriver: map(staff.byDriver, 6, isId, (who) => (["lead", "second"].includes(who) ? who : null)),
      rivals: map(staff.rivals, LIMITS.rivalPosts, isId, (posts) => map(posts, STAFF_POSTS.length, (post) => STAFF_POSTS.includes(post), (id) => (isId(id) ? id : null))),
    },
    sponsors: map(raw.sponsors, LIMITS.sponsors * 4, isId, (entry) => (isObject(entry) ? { ...plain(entry, 3, 12), q: number(entry.q, 0, 100, balance.sponsors.quality), days: { due: whole(entry.days?.due, 0, 400), done: whole(entry.days?.done, 0, 400) } } : null)),
    intents: map(raw.intents, 30, isId, (list) => listOf(list, LIMITS.intentsPerTeam, (intent) => (isObject(intent) && isId(intent.id) ? plain(intent, 3, 10) : null))),
    rumours: listOf(raw.rumours, LIMITS.rumours, cleanRumour),
    sources: map(raw.sources, LIMITS.sources, isId, (source) => (isObject(source) ? { hits: whole(source.hits, 0, 1e4), cases: whole(source.cases, 0, 1e4), ...keep({ shut: whole(source.shut, 0, 1e6) }, source.shut) } : null)),
    budget: { ...plain(budget, 3, 16), year: whole(budget.year, 1900, 2200, career.year), plan: amounts(budget.plan), spent: amounts(budget.spent), moved: number(budget.moved, 0, 1e10), line: isObject(budget.line) ? plain(budget.line, 3, 12) : null },
    mandate: isObject(raw.mandate) ? plain(raw.mandate, 4, 16) : null,
    founder: { used: cleanText(raw.founder?.used, 16) },
    press: { last: whole(raw.press?.last, 0, 1e6), stance: map(raw.press?.stance, LIMITS.pressTopics, isId, (stance) => (isObject(stance) ? plain(stance, 2, 6) : null)), ...(isObject(raw.press?.due) && isRef(raw.press.due.actor) && Array.isArray(raw.press.due.q) ? { due: plain(raw.press.due, 2, 8) } : {}) },
    parts: listOf(raw.parts, LIMITS.parts, (part) => (isObject(part) && isId(part.id) ? plain(part, 3, 10) : null)),
    arcs: {
      open: listOf(arcs.open, LIMITS.arcsOpen, (arc) => (isObject(arc) && isId(arc.id) && isId(arc.arc) ? plain(arc, 4, 16) : null)),
      done: listOf(arcs.done, LIMITS.arcsDone, (arc) => (isObject(arc) && isId(arc.arc) ? plain(arc, 3, 8) : null)),
      cooldown: map(arcs.cooldown, LIMITS.arcCooldowns, isId, (tick) => whole(tick, 0, 1e6)),
      tension: number(arcs.tension, 0, 20), quiet: whole(arcs.quiet, 0, 99),
    },
    log: listOf(raw.log, LIMITS.log, cleanLog),
    talk: map(raw.talk, 400, isId, (lines) => listOf(lines, LIMITS.talkLines, cleanLine)),
  };
  let clauses = 0;
  Object.values(g.clauses).forEach((list) => {
    list.splice(Math.max(0, LIMITS.clausesTotal - clauses));
    clauses += list.length;
  });
  // A conversation whose table is gone cannot go on.
  Object.values(g.convs).forEach((conv) => {
    if (conv.dealId && !g.deals[conv.dealId] && conv.closed === null) conv.closed = g.clock.tick;
  });
  career.gestion = g;
  trimGestion(career);
  ensureRecords(career);
  return g;
};

// ------------------------------------------------------------ limits

const dropOldest = (object, max, victimOf) => {
  while (Object.keys(object).length > max) delete object[victimOf(Object.entries(object))];
};

/** Who can never be forgotten: a live promise, table, clause or a contract with the player. */
const boundTo = (career) => {
  const g = career.gestion;
  const bound = new Set(["board", "investors"]);
  g.obligations.forEach((entry) => entry.state === "active" && bound.add(entry.to));
  Object.values(g.deals).forEach((deal) => bound.add(deal.actor));
  Object.keys(g.clauses).forEach((ref) => bound.add(ref));
  const team = career.world?.teams?.[career.teamId];
  [...(team?.drivers || []), team?.reserve].filter(Boolean).forEach((id) => bound.add(`driver:${id}`));
  return bound;
};

/** All the memories together have a limit too: the lightest and oldest ones leave first, the grave ones last. */
const trimMemories = (g) => {
  const all = Object.values(g.relations).flatMap((relation) => relation.m.map((memory) => ({ relation, memory })));
  if (all.length <= LIMITS.memoriesTotal) return;
  all.sort((a, b) => Number(Boolean(a.memory.grave)) - Number(Boolean(b.memory.grave)) || a.memory.tick - b.memory.tick || Math.abs(a.memory.d) - Math.abs(b.memory.d));
  all.slice(0, all.length - LIMITS.memoriesTotal).forEach(({ relation, memory }) => relation.m.splice(relation.m.indexOf(memory), 1));
};

/** §5.4: the lists the engine reads, by number of things; then what was said and done, by its own budget. */
export const trimGestion = (career) => {
  const g = career.gestion;
  if (!g) return null;
  if (Object.keys(g.relations).length > LIMITS.relations) {
    const bound = boundTo(career);
    const weight = ([ref, relation]) => (bound.has(ref) ? 1000 : 0) + Math.abs(relation.t);
    dropOldest(g.relations, LIMITS.relations, (entries) => entries.sort((a, b) => weight(a) - weight(b) || (a[0] < b[0] ? -1 : 1))[0][0]);
  }
  Object.values(g.relations).forEach((relation) => {
    if (relation.m.length > LIMITS.memories) relation.m.splice(0, relation.m.length - LIMITS.memories);
  });
  trimMemories(g);
  const active = g.obligations.filter((entry) => entry.state === "active").slice(0, LIMITS.obligations);
  const closed = g.obligations.filter((entry) => entry.state !== "active").slice(-LIMITS.obligationsClosed);
  if (active.length + closed.length !== g.obligations.length) g.obligations = g.obligations.filter((entry) => active.includes(entry) || closed.includes(entry));
  const shut = Object.entries(g.convs).filter(([, conv]) => conv.closed !== null).sort((a, b) => a[1].closed - b[1].closed || a[1].opened - b[1].opened);
  shut.slice(0, Math.max(0, shut.length - LIMITS.convsClosed)).forEach(([id]) => delete g.convs[id]);
  if (g.dealLog.length > LIMITS.dealLog) g.dealLog.splice(0, g.dealLog.length - LIMITS.dealLog);
  dropOldest(g.scars, LIMITS.scars, (entries) => entries.sort((a, b) => a[1].y - b[1].y || a[1].n - b[1].n || (a[0] < b[0] ? -1 : 1))[0][0]);
  if (g.rumours.length > LIMITS.rumours) {
    const old = [...g.rumours].sort((a, b) => Number(["true", "false", "dead", "closed"].includes(b.state)) - Number(["true", "false", "dead", "closed"].includes(a.state)) || a.born - b.born).slice(0, g.rumours.length - LIMITS.rumours);
    g.rumours = g.rumours.filter((rumour) => !old.includes(rumour));
  }
  g.rumours.forEach((rumour) => {
    if (rumour.roots?.length > LIMITS.rumourCopies) rumour.roots.length = LIMITS.rumourCopies;
    if (rumour.copies > LIMITS.rumourCopies) rumour.copies = LIMITS.rumourCopies;
  });
  if (g.arcs.done.length > LIMITS.arcsDone) g.arcs.done.splice(0, g.arcs.done.length - LIMITS.arcsDone);
  Object.values(g.staff.pools).forEach((pool) => {
    if (pool.length > LIMITS.candidates) pool.length = LIMITS.candidates;
  });
  if (g.log.length > LIMITS.log) g.log.splice(0, g.log.length - LIMITS.log);
  trimTalk(g);
  return g;
};

/** What was said: whole conversations leave, the oldest first, and nothing outside `talk` moves. */
export const trimTalk = (g) => {
  Object.values(g.talk).forEach((lines) => {
    if (lines.length > LIMITS.talkLines) lines.splice(0, lines.length - LIMITS.talkLines);
  });
  const ids = Object.keys(g.talk);
  let size = ids.reduce((sum, id) => sum + sizeOf(id) + sizeOf(g.talk[id]) + 2, 2);
  while (size > LIMITS.talkBytes && ids.length > 1) {
    const id = ids.shift();
    size -= sizeOf(id) + sizeOf(g.talk[id]) + 2;
    delete g.talk[id];
  }
};

/** Bytes of a value written as JSON, as the server counts them. */
export const sizeOf = (value) => {
  const text = JSON.stringify(value) || "";
  let bytes = text.length;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code > 0x7ff) bytes += code >= 0xd800 && code <= 0xdfff ? 1 : 2;
    else if (code > 0x7f) bytes += 1;
  }
  return bytes;
};

/** Bytes of what the engine reads. */
export const engineSize = (career) => {
  const { talk, log, ...engine } = career.gestion;
  return sizeOf(engine);
};

/** The player asks to empty what was said; the game goes on exactly the same. */
export const clearTalk = (career) => {
  if (career.gestion) career.gestion.talk = {};
  return career;
};

// ------------------------------------------------------------ comparing two careers

/**
 * §5.3: what must be equal when the same career is played by the diary or in one go, with a model or without one. A field
 * nobody has thought of is compared; only what is delivered, shown or said is left out.
 */
export const gestionProjection = (career) => {
  const { interval, inbox, news, serial, flags, ...rest } = JSON.parse(JSON.stringify(career));
  if (rest.paddock) delete rest.paddock.history;
  if (rest.gestion) {
    delete rest.gestion.talk;
    delete rest.gestion.log;
  }
  if (rest.historical?.delivered) rest.historical.delivered = [...rest.historical.delivered].sort();
  return rest;
};

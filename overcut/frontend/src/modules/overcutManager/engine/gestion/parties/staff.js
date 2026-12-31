/**
 * The table of an engineer (GESTION-VIVA §7.1, §8.2 `staff_deal`; RF-STF-01, RF-STF-04, RF-INB-04): somebody on the market,
 * who may owe his team some weeks, or one of yours who renews. A team that is about to lose him bids once.
 */

import { substream } from "../../../../overcutTrayectoria/engine/rng";
import tables from "../../../data/balance/tables.json";
import balance from "../../../data/balance/gestion.json";
import { roundMoney } from "../../economy";
import { reaction, requiredOf } from "../acts";
import { fact } from "../dialogue/chatFacts";
import { TERM_KEYS, refId } from "../dialogue/contract";
import { judgeTerms, promiseWorth } from "../deals";
import { nowTick } from "../clock";
import { conditionFor, promiseError } from "../obligations";
import { askOf, canRenew, marketSalary, outsideOption, pendingFor, poolTicks, renewStaff, severanceFor, signStaff, staffPerson } from "../staffMarket";

const S = tables.staff;
const personFor = (career, ref) => staffPerson(career, refId(ref));
const dealOf = (career, conv) => career.gestion.deals[conv.dealId];

const issuesFor = (career, person) => {
  const pay = marketSalary(career, person);
  const [low, high] = S.salary;
  const [min, max] = S.years;
  return {
    salary: { kind: "money", min: roundMoney(pay * low), max: roundMoney(pay * high) },
    years: { kind: "years", min, max },
    // He wants to leave properly: the sooner he has to come, the less he likes it.
    ...(person.weeks ? { notice: { kind: "count", min: 0, max: person.weeks, ideal: person.weeks } } : {}),
    clauses: { kind: "clauses", worth: Object.fromEntries(Object.entries(S.worth).map(([id, worth]) => [id, promiseWorth(career, worth)])) },
  };
};
const weightsFor = (person) => Object.fromEntries(Object.entries(S.weights).filter(([id]) => id !== "notice" || person.weeks));

// ------------------------------------------------------------ facts

const teamSlot = (career, id) => ({ ref: `team:${id}`, name: career.world.teams[id].name });
/** What he asks for, in the words of a table. */
const askedFor = (career, conv) => {
  const { salary, years } = dealOf(career, conv).theirs;
  return reaction("inform", "money", conv.actor, { moved: [{ issue: "salary", from: null, to: salary }, { issue: "years", from: null, to: years }], required: ["salary", "years"] });
};
const suitorsOf = (career, person) => substream(career.seed, "staff-suitors", person.id, career.year).int(0, S.suitors) + (person.from ? 1 : 0);
const rivalsFact = (career, person) => fact("rivals_interested", { count: suitorsOf(career, person) }, suitorsOf(career, person) ? 1 : 0);
const bidFact = (career, person) => fact("rival_bid", { team: teamSlot(career, person.from) }, 1);
const noticeFact = (person) => (person.weeks ? fact("notice_period", { weeks: person.weeks }) : null);
const placeFact = (person) => (person.own ? fact("contract_end", { year: person.contract.until }) : fact("alternative", { kind: person.from ? "contract" : "none" }));

const facts = (career, conv) => {
  const person = personFor(career, conv.actor);
  if (!person) return [];
  const deal = dealOf(career, conv);
  return [noticeFact(person), placeFact(person), deal?.tally.counterbid && person.from ? bidFact(career, person) : null, deal && deal.known.rivals !== null ? rivalsFact(career, person) : null].filter(Boolean);
};
const answersTo = (career, conv, topic) => {
  const person = personFor(career, conv.actor);
  return { notice: [noticeFact(person)], rivals: [rivalsFact(career, person)], reason: [placeFact(person)] }[topic]?.filter(Boolean) || [];
};

const say = (act, reason, conv, list = [], extra = {}) => reaction(act, reason, conv.actor, { facts: list, required: requiredOf(list), answers: list.map((entry) => entry.id), ...extra });

// ------------------------------------------------------------ the deal

const PROMISE = { autonomy: "autonomy", resources: "staffResources" };
const incomeOf = (career) => Math.max(1, career.finances.seasonIncome || 1);
const resourcesField = (career) => {
  const value = roundMoney(incomeOf(career) * balance.obligations.resources);
  return { value, min: roundMoney(value / 2), max: value * 4, step: Math.max(1, roundMoney(value / 4)) };
};
const promiseOf = (career, clause) => ({ kind: PROMISE[clause.id], value: clause.id === "resources" ? Math.round((clause.params.amount / incomeOf(career)) * 1000) / 1000 : null });
const obligationOf = (career, to, clause) => {
  const { kind, value } = promiseOf(career, clause);
  return { kind, to, cond: conditionFor(kind, to, value === null ? {} : { value }) };
};

const settle = (career, conv, terms) => {
  if (!terms.clauses?.length) return { terms };
  const clauses = terms.clauses.map(({ id, params }) => ({ id, params: id === "resources" ? { amount: resourcesField(career).value, ...params } : params }));
  for (const clause of clauses) {
    // Money that is not there cannot be set aside.
    if (clause.id === "resources" && !(clause.params.amount > 0)) return { error: "invalid" };
    if (clause.id === "resources" && clause.params.amount > career.finances.balance) return { error: "money" };
    const error = promiseError(career, obligationOf(career, conv.actor, clause));
    if (error) return { error };
  }
  return { terms: { ...terms, clauses } };
};

const commit = (career, deal, terms) => {
  const person = personFor(career, deal.actor);
  if (!person || person.pending) return { error: "closed" };
  if (person.own) {
    renewStaff(career, person, terms);
    return { ok: true, txs: [], obligations: (terms.clauses || []).map((clause) => obligationOf(career, deal.actor, clause)) };
  }
  if (pendingFor(career, person.post)) return { error: "window" };
  const severance = severanceFor(career, person.post);
  if (severance > 0 && career.finances.balance < severance) return { error: "money" };
  // What he was promised starts to count the day he arrives.
  signStaff(career, person, terms, (terms.clauses || []).map((clause) => promiseOf(career, clause)));
  return { ok: true, txs: severance ? [{ amount: -severance, category: "salaries", kind: "severance", countsForCap: false }] : [] };
};

const PRIORITY = { salary: "salary", years: "years", notice: "notice" };

const sheet = (career, deal, terms) => {
  const person = personFor(career, deal.actor);
  if (!person || !terms.salary) return [];
  const upfront = person.own ? 0 : severanceFor(career, person.post);
  const row = (id, es, en, value, tone = null) => ({ id, label: { es, en }, value, ...(tone ? { tone } : {}) });
  const cash = career.finances.balance - upfront;
  return [
    person.own ? row("now", "Cobra ahora al año", "Earns now, a year", person.salary) : row("upfront", "Indemnización al técnico actual", "Severance for the present engineer", upfront),
    row("total", "Sueldos de todo el contrato", "Salaries over the contract", terms.salary * (terms.years || 1)),
    row("cash", "Caja tras firmar", "Cash after signing", cash, cash < 0 ? "neg" : null),
  ];
};

export const staffDeal = {
  type: "staff_deal",
  family: "staff",
  issues: { salary: { kind: "money" }, years: { kind: "years" }, notice: { kind: "count" } },
  /** Nobody to talk to, already signed, a contract that is still long, or a post somebody is already coming to. */
  closed: (career, { actor }) => {
    const person = personFor(career, actor);
    if (!person || career.customSeason || person.pending) return "closed";
    // A real person who would not answer an offer does not sit down either.
    if (person.real && askOf(career, person).blocked) return "closed";
    return (person.own ? canRenew(career, person) : !pendingFor(career, person.post)) ? null : "closed";
  },
  weights: (career, { actor }) => weightsFor(personFor(career, actor)),
  open: (career, { actor }) => {
    const person = personFor(career, actor);
    const alt = person.own ? S.alt.own : person.from ? outsideOption(career, person.from) : S.alt.free;
    const last = Math.min(balance.deal.validTicks, person.own ? Infinity : poolTicks(career));
    return { hidden: { alt: Math.min(1, Math.max(0, alt)), need: person.own || person.from ? S.need.employed : S.need.free, issues: issuesFor(career, person) }, mine: null, until: nowTick(career) + Math.max(1, last) };
  },
  legal: (career, conv, { table, askActs }) => {
    const person = personFor(career, conv.actor);
    // Nobody is outbid here by naming a team: that is for drivers and for other teams.
    return [...table().filter((entry) => !["ask", "cite_rival"].includes(entry.act)), ...askActs({ free: true, topics: ["terms", "reason", ...(person.weeks ? ["notice"] : [])] }), ...askActs({ topics: ["priorities", "rivals"] })];
  },
  facts,
  answersTo,
  settle,
  clauseFields: (career) => ({ resources: { amount: resourcesField(career) } }),
  evaluate: (career, deal, terms) => {
    const verdict = judgeTerms(career, deal, terms);
    const person = personFor(career, deal.actor);
    if (!verdict.accept || !person?.from || deal.tally.counterbid) return verdict;
    // His team finds out and bids once; an offer good enough for that too is taken all the same.
    deal.tally.counterbid = 1;
    deal.hidden.alt = Math.min(1, deal.hidden.alt + S.counterBid);
    const again = judgeTerms(career, deal, terms);
    return again.accept ? again : { ...again, reason: "news" };
  },
  rivals: (career, deal) => suitorsOf(career, personFor(career, deal.actor)),
  commit,
  sheet,
  opening: (career, conv) => {
    const person = personFor(career, conv.actor);
    return person.own ? say("open", "years", conv, [placeFact(person)]) : person.weeks ? say("open", "notice", conv, [noticeFact(person)]) : say("open", "greeting", conv);
  },
  react: (career, conv, act, result) => {
    const deal = dealOf(career, conv);
    if (result?.kind === "counter" && result.reason === "news" && deal) {
      const person = personFor(career, conv.actor);
      const bid = bidFact(career, person);
      const moved = (result.moved || []).filter((entry) => TERM_KEYS.includes(entry.issue)).slice(0, 2);
      return [reaction("counter", "news", conv.actor, { facts: [bid], answers: [bid.id], moved, required: [...moved.map((entry) => entry.issue), ...requiredOf([bid])], outcome: "open" })];
    }
    if (act.act === "ask" && act.topic === "terms") return [askedFor(career, conv)];
    if (act.act === "ask" && act.topic === "priorities" && result?.kind === "inform" && deal?.known.w.length) return [say("inform", PRIORITY[deal.known.w[0]] || "salary", conv)];
    return [];
  },
};

/**
 * The table of a driver, or of his agent (GESTION-VIVA §7.1, §8.2 `driver_deal`; RF-STF-04, RF-INB-04, RF-HIS-00). There is
 * no second truth: offer, counter-offer and patience are `market.talks`, judged by market.js like the form of the Market.
 * Here is only what can be said, what he answers and the clauses that go with the offer.
 *
 * He says yes first and signs afterwards: an accepted offer waits for `accept`, which is the signature.
 */

import { eligibleYear } from "../../academy";
import { driverSalary, roundMoney } from "../../economy";
import { MARKET, contractYearsFor } from "../../marketAI";
import { contenders } from "../../marketIntelligence";
import { assessOffer, breakTalks, buyoutFee, carRankOf, currentAsk, declineCounter, makeOffer, marketStatusOf, releaseCompensation, signDriver, userTeam } from "../../market";
import { ambitionOf } from "../../paddockDialogue";
import { driversOf } from "../../world";
import { answersStraight, legal, reaction, requiredOf } from "../acts";
import { clauseFields, clauseWorth, optionError, settleClauses, startClauses, takeTeamOption, variableCost } from "../clauses";
import { racesLeft } from "../clock";
import { clausesOf, closeDeal, movedBetween, talkTicksLeft } from "../deals";
import { fact, pastTalkFact } from "../dialogue/chatFacts";
import { TERM_KEYS, refId } from "../dialogue/contract";
import { relationEvent, relationOf } from "../relations";
import { promiseFacts } from "./driverTalk";

const T = MARKET.table;
const EXTEND = "contract:extend";

const driverOf = (career, conv) => career.world.drivers[refId(conv.actor)];
const dealOf = (career, conv) => career.gestion.deals[conv.dealId];
const talksOf = (career, driver) => career.market.talks[driver.id] || null;
const askOf = (career, driver) => talksOf(career, driver)?.ask || currentAsk(career, driver);
const isOwn = (career, driver) => driver.contract?.teamId === career.teamId;
const isWinter = (career) => ["review", "offseason"].includes(career.phase);
const canStartNow = (career, driver) => !isWinter(career) && ["free", "junior", "reserve"].includes(marketStatusOf(career, driver)) && eligibleYear(career, driver) <= career.year;
const termsOnly = (offer) => (offer ? Object.fromEntries(TERM_KEYS.filter((key) => offer[key] !== undefined && offer[key] !== null).map((key) => [key, offer[key]])) : null);
const liveBid = (career, driver) => (talksOf(career, driver)?.bid?.state === "live" ? talksOf(career, driver).bid : null);

/** What the paddock would pay him: public, and the start of an offer. His own figure has to be asked for. */
const marketPay = (career, driver) => roundMoney(driverSalary(driver.rating, userTeam(career).prestige, career.year));

/** The offer the sheet starts from: the last one on the table, or a plain one at the market's price. */
const draftOf = (career, driver) => {
  const talks = talksOf(career, driver);
  const last = termsOnly(talks?.agreed || talks?.counter || talks?.last);
  if (last) return last;
  const own = isOwn(career, driver);
  return { salary: marketPay(career, driver), bonus: 0, years: contractYearsFor(driver.age), role: (own && driver.contract.role) || "equal", ...(own ? {} : { seat: "race", start: "next" }) };
};

const roundFigure = (value) => {
  const size = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, value))));
  return Math.floor(value / size) * size;
};
const fieldsOf = (career, driver) => {
  const pay = marketPay(career, driver);
  const [low, high] = T.salary;
  const step = Math.max(1, roundMoney(pay * T.step));
  const talks = talksOf(career, driver);
  const fields = {
    salary: { kind: "money", min: roundMoney(pay * low), max: Math.max(roundMoney(pay * high), 2 * (talks?.bid?.salary || 0), 2 * (talks?.counter?.salary || 0)), step },
    bonus: { kind: "money", min: 0, max: Math.max(roundFigure(askOf(career, driver).salary * MARKET.negotiation.bonusLimit), talks?.last?.bonus || 0), step },
    years: { kind: "years", min: 1, max: 3 },
    role: { kind: "word", options: ["first", "equal", "second"] },
  };
  if (isOwn(career, driver)) return fields;
  const now = canStartNow(career, driver);
  const current = driversOf(career.world, career.teamId);
  return {
    ...fields, seat: { kind: "word", options: ["race", "reserve"] }, start: { kind: "word", options: now ? ["now", "next"] : ["next"] },
    ...(now && current.length >= 2 ? { replace: { kind: "word", options: current.map((entry) => entry.id) } } : {}),
  };
};

/** Terms that go together: nobody is replaced by someone who comes next year. */
const settleTerms = (career, conv, terms) => {
  const driver = driverOf(career, conv);
  const { replace, ...rest } = terms;
  const current = driversOf(career.world, career.teamId);
  const takes = rest.start === "now" && rest.seat !== "reserve" && current.length >= 2;
  return settleClauses(career, driver, { ...rest, ...(takes ? { replace: replace || current[current.length - 1].id } : {}) });
};

// ------------------------------------------------------------ facts

const askedFact = (career, driver) => {
  const { salary, years, role } = talksOf(career, driver)?.counter || askOf(career, driver);
  return fact("asked_terms", { salary, years, role });
};
const suitorsOf = (career, driver) => {
  const bid = liveBid(career, driver)?.teamId;
  return new Set([...contenders(career, driver.id).filter((lead) => lead.stage !== "rumour").map((lead) => lead.teamId), ...(bid ? [bid] : [])]).size;
};
const bidFact = (career, driver) => {
  const bid = liveBid(career, driver);
  return bid ? fact("rival_bid", { team: { ref: `team:${bid.teamId}`, name: career.world.teams[bid.teamId].name }, salary: bid.salary }, 1) : null;
};
const deadlineFact = (career, driver) => {
  const talks = talksOf(career, driver);
  const opening = Math.ceil(career.world.races.length * MARKET.openShare) - career.round;
  return fact("deadline_near", { races_left: Math.max(1, talks ? talkTicksLeft(career, talks) : opening > 0 ? opening : racesLeft(career)) });
};
const carFact = (career, driver) => {
  const rank = carRankOf(career, career.teamId);
  return fact("car_rank", { position: rank }, askOf(career, driver).desirability >= 0.5 ? 1 : -1);
};

const facts = (career, conv) => {
  const driver = driverOf(career, conv);
  const known = dealOf(career, conv)?.known;
  if (!driver) return [];
  return [
    bidFact(career, driver), ...promiseFacts(career, conv.actor),
    known?.ranges.salary ? askedFact(career, driver) : null,
    known && known.rivals !== null && known.rivals !== undefined ? fact("rivals_interested", { count: suitorsOf(career, driver) }, suitorsOf(career, driver) ? 1 : 0) : null,
    known?.deadline || talksOf(career, driver)?.last ? deadlineFact(career, driver) : null,
    driver.contract ? fact("contract_end", { year: driver.contract.until }) : null,
    driver.contract?.salary ? fact("current_terms", { salary: driver.contract.salary, role: driver.contract.role || "equal" }) : null,
    carFact(career, driver), pastTalkFact(career, conv.actor),
  ].filter(Boolean);
};

const say = (act, reason, conv, list = [], extra = {}) => reaction(act, reason, conv.actor, { facts: list, required: requiredOf(list), answers: list.map((entry) => entry.id), ...extra });

// ------------------------------------------------------------ what can be done

const refuses = (career, driver) => !askOf(career, driver).willing || eligibleYear(career, driver) > career.year + 1;

const legalOf = (career, conv, { askActs }) => {
  const driver = driverOf(career, conv);
  const talks = talksOf(career, driver);
  if (refuses(career, driver)) return askActs({ topics: ["reason"] });
  const option = optionError(career, driver.id) ? [] : [legal("choose", { option: EXTEND })];
  if (talks?.agreed) return [legal("accept", { terms: termsOnly(talks.agreed) }), ...option, ...askActs(), legal("walk")];
  const clauses = clausesOf(career, conv.type);
  const terms = { ...fieldsOf(career, driver), ...(clauses.length ? { clauses } : {}) };
  return [
    legal("propose", { terms }),
    ...(talks?.counter ? [legal("accept", { terms: termsOnly(talks.counter) }), legal("reject")] : []),
    ...(talks?.last ? [legal("ultimatum", { terms })] : []),
    ...option, ...askActs(), legal("walk"),
  ];
};

// ------------------------------------------------------------ what he answers

/** Reason of market.js → the word of the conversation. */
const REASON = { salary: "salary", years: "years", role: "role", reserve: "seat", competition: "rivals" };

const leave = (career, conv, reason, why) => {
  closeDeal(career, conv.dealId, "broken", why);
  return [say("leave", reason, conv, [], { outcome: "broken", stance: -2 })];
};

const propose = (career, conv, terms, final) => {
  const driver = driverOf(career, conv);
  const deal = dealOf(career, conv);
  const before = termsOnly(talksOf(career, driver)?.counter) || {};
  const { clauses, ...rest } = terms;
  const offer = { ...rest, ...(isOwn(career, driver) ? { start: "next" } : {}), ...(clauses?.length ? { clauses, ...clauseWorth(career, driver, terms) } : {}) };
  const result = makeOffer(career, driver.id, offer, { final });
  if (["error", "precontract", "not-interested", "protected"].includes(result.status)) return [say("refuse", "window", conv)];
  deal.clauses = clauses || [];
  const reason = REASON[result.reason] || "salary";
  if (result.status === "accepted") return [say("accept", "timing", conv, [], { outcome: "open", stance: 1 })];
  if (result.status === "walked") return leave(career, conv, final ? "deadline" : "patience", final ? "deadline" : "patience");
  if (result.status === "rejected") {
    if (reason === "salary" || reason === "rivals") {
      relationEvent(career, conv.actor, "insult_offer");
      return [say("warn", "insult", conv, [], { outcome: "open" })];
    }
    return [say("refuse", reason, conv, [], { outcome: "open" })];
  }
  // What he changes of the offer, the money and the reason first.
  const counter = termsOnly(result.counter);
  const moved = movedBetween(rest, counter).filter((entry) => ["salary", "years", "role", "seat"].includes(entry.issue))
    .map((entry) => ({ ...entry, from: before[entry.issue] ?? entry.from }))
    .sort((a, b) => Number(b.issue === reason) - Number(a.issue === reason)).slice(0, 2);
  const bid = reason === "rivals" ? [bidFact(career, driver)].filter(Boolean) : [];
  return [reaction("counter", reason, conv.actor, { facts: bid, answers: bid.map((entry) => entry.id), moved, required: [...moved.map((entry) => entry.issue), ...requiredOf(bid)], outcome: "open" })];
};

const SIGN_REASON = { money: "money", full: "seat" };
/** The signature. What was agreed by word of mouth stays agreed if there is no money or no seat for it. */
const sign = (career, conv) => {
  const driver = driverOf(career, conv);
  const talks = talksOf(career, driver);
  const counter = talks.agreed ? null : talks.counter;
  if (counter && makeOffer(career, driver.id, counter).status !== "accepted") return [say("refuse", "salary", conv)];
  const { start = "next", seat = "race", replace = null, clauses = [] } = talks.agreed;
  const blocked = settleClauses(career, driver, { ...termsOnly(talks.agreed), clauses }).error;
  if (blocked) return [say("refuse", "clause", conv, [], { outcome: "open" })];
  const own = isOwn(career, driver);
  const result = signDriver(career, driver.id, { start: own ? "next" : start, seat, replace });
  if (!result.ok) return [say("refuse", SIGN_REASON[result.error] || "window", conv, [], { outcome: "open" })];
  if (own || start === "now") startClauses(career, driver.id);
  const deal = dealOf(career, conv);
  if (deal) deal.clauses = clauses;
  closeDeal(career, conv.dealId, "agreed", "satisfied");
  return [say("accept", "satisfied", conv, [], { outcome: "agreed", stance: 2 })];
};

/** What moves him, in a word, from the character he already has in the paddock. */
const PRIORITY = { status: { reason: "role", w: ["role", "salary"] }, stability: { reason: "years", w: ["years", "salary"] }, sport: { reason: "car", w: ["car"] } };

const answer = (career, conv, topic) => {
  const driver = driverOf(career, conv);
  const { known } = dealOf(career, conv);
  const fresh = !conv.once.includes(`ask:${topic}`);
  const evade = (reason) => [say("evade", reason, conv)];
  switch (topic) {
    case "terms": {
      const asked = askedFact(career, driver);
      known.ranges = { ...known.ranges, salary: [asked.slots.salary, asked.slots.salary] };
      return [say("inform", "money", conv, [asked])];
    }
    case "priorities": {
      const { reason, w } = PRIORITY[ambitionOf(career, driver.id)] || PRIORITY.sport;
      if (!known.w.length && fresh && !answersStraight(career, conv, topic)) return evade("money");
      known.w = w;
      return [say("inform", reason, conv, reason === "car" ? [carFact(career, driver)] : [])];
    }
    case "rivals": {
      const bid = bidFact(career, driver);
      if (bid) known.rivals = suitorsOf(career, driver);
      if (bid) return [say("inform", "rivals", conv, [bid])];
      if (known.rivals === null && !answersStraight(career, conv, topic)) return evade("rivals");
      known.rivals = suitorsOf(career, driver);
      return [say("inform", "rivals", conv, [fact("rivals_interested", { count: known.rivals }, known.rivals ? 1 : 0)])];
    }
    case "deadline":
      if (!known.deadline && !answersStraight(career, conv, topic)) return evade("deadline");
      known.deadline = true;
      return [say("inform", "deadline", conv, [deadlineFact(career, driver)])];
    default: {
      const talks = talksOf(career, driver);
      if (refuses(career, driver)) return [refusal(career, conv)];
      if (!talks?.last) return [say("inform", "car", conv, [carFact(career, driver)])];
      const reason = REASON[assessOffer(career, driver, talks.ask, talks.last, talks.rounds).reason] || "salary";
      return [say("inform", reason, conv, reason === "rivals" ? [bidFact(career, driver) || fact("rivals_interested", { count: suitorsOf(career, driver) }, suitorsOf(career, driver) ? 1 : 0)] : [])];
    }
  }
};

/** He will not sit down: the car when it is the car; nothing else is explained (RF-HIS-00). */
const refusal = (career, conv) => {
  const driver = driverOf(career, conv);
  const ask = askOf(career, driver);
  const car = ask.reason === "interest" && ask.desirability < 0.5;
  return say("refuse", car ? "car" : "window", conv, car ? [carFact(career, driver)] : []);
};

const opening = (career, conv) => {
  const driver = driverOf(career, conv);
  const talks = talksOf(career, driver);
  if (refuses(career, driver)) return refusal(career, conv);
  const bid = bidFact(career, driver);
  if (talks?.agreed) return say("open", "timing", conv);
  if (bid) return say("open", "rivals", conv, [bid]);
  if (talks?.counter) return say("open", "money", conv);
  if (relationOf(career, conv.actor).m.some((memory) => memory.k === "broken")) return say("open", "trust", conv);
  return isOwn(career, driver) ? say("open", "years", conv, driver.contract.until <= career.year ? [fact("contract_end", { year: driver.contract.until })] : []) : say("open", "greeting", conv);
};

/** What it costs, for the sheet: today, a year, the whole contract and the worst case with every bonus paid. */
const sheet = (career, deal, terms) => {
  const driver = career.world.drivers[deal.subject];
  if (!driver || !terms.salary) return [];
  const years = terms.years || 1;
  const { expected, worst } = variableCost(career, terms);
  const out = terms.start === "now" && terms.seat !== "reserve" ? career.world.drivers[terms.replace || driversOf(career.world, career.teamId).slice(-1)[0]?.id] : null;
  const fee = marketStatusOf(career, driver) === "contracted" ? buyoutFee(career, driver) : 0;
  const upfront = (terms.bonus || 0) + fee + (out && driversOf(career.world, career.teamId).length >= 2 ? releaseCompensation(career, out) : 0);
  const cash = career.finances.balance - upfront;
  const row = (id, es, en, value, tone = null) => ({ id, label: { es, en }, value, ...(tone ? { tone } : {}) });
  return [
    row("upfront", "Al firmar", "On signing", upfront),
    fee ? row("fee", "De ello, para su equipo", "Of which, to his team", fee) : null,
    row("total", "Sueldos de todo el contrato", "Salaries over the contract", terms.salary * years),
    worst ? row("expected", "Primas esperadas al año", "Expected bonuses a year", expected) : null,
    worst ? row("worst", "Peor caso, con todas las primas", "Worst case, every bonus paid", upfront + (terms.salary + worst) * years) : null,
    row("cash", "Caja tras firmar", "Cash after signing", cash, cash < 0 ? "neg" : null),
  ].filter(Boolean);
};

export const driverDeal = {
  type: "driver_deal",
  family: "driver",
  issues: { salary: { kind: "money" }, bonus: { kind: "money" }, years: { kind: "years" }, role: { kind: "word" }, seat: { kind: "word" } },
  /** Signed, with you or with another, he has nothing to negotiate. */
  closed: (career, { actor }) => {
    const driver = career.world.drivers[refId(actor)];
    return !driver || career.customSeason || driver.status === "retired" || career.market.precontracts?.[driver.id] || career.market.signed[driver.id] ? "closed" : null;
  },
  window: (career, actor) => !career.market.talks[refId(actor)]?.walked,
  open: () => ({}),
  draft: (career, conv) => draftOf(career, driverOf(career, conv)),
  complete: (career, conv) => draftOf(career, driverOf(career, conv)),
  settle: settleTerms,
  clauseFields: (career, terms) => clauseFields(career, terms),
  legal: legalOf,
  facts,
  asks: (career, deal) => askOf(career, career.world.drivers[deal.subject]),
  rivals: (career, deal) => suitorsOf(career, career.world.drivers[deal.subject]),
  opening,
  sheet,
  react: (career, conv, act) => {
    const driver = driverOf(career, conv);
    switch (act.act) {
      case "ask": return answer(career, conv, act.topic);
      case "propose": return propose(career, conv, act.terms, false);
      case "ultimatum": return propose(career, conv, act.terms, true);
      case "accept": return sign(career, conv);
      case "reject": return declineCounter(career, driver.id).walked ? leave(career, conv, "patience", "patience") : [say("wait", "patience", conv, [], { outcome: "open" })];
      case "choose": return takeTeamOption(career, driver.id).ok ? [say("thank", "years", conv, [fact("contract_end", { year: driver.contract.until })])] : [say("refuse", "window", conv)];
      case "walk": {
        // Getting up twice in a year hurts more than once; the offer he hears next time is not better for it.
        const again = relationOf(career, conv.actor).m.some((memory) => memory.k.startsWith("walked") && memory.y === career.year);
        breakTalks(career, driver.id);
        relationEvent(career, conv.actor, again ? "walked_again" : "walked");
        return leave(career, conv, "patience", "walked");
      }
      default: return [];
    }
  },
};

/**
 * Rumours (GESTION-VIVA §7.5, 05 §6; RF-INB-05, RF-HIS-00, RNF-05, RNF-07). A rumour is a closed claim about this game: who
 * signs whom, who stays, who leaves, what your team is up to. The engine knows whether it is true; six sources tell it or keep
 * quiet, each with its own odds (data/balance/rumours.json), and what the player sees is worked out from the sources that
 * speak and the ones that do not, never from how many papers repeat it.
 *
 *   claim   { subject, predicate, object }   signs | renews | leaves | talks | upgrade | cuts
 *   truth   "true" | "error" | "interested" (an agent made it up) | "expired" (it was true)
 *   state   "live" | "true" | "false" | "dead" (nobody talks about it) | "closed" (you confirmed it)
 *
 * Its effects follow what people believe, not what is true. Everything is drawn from the claim and the year.
 */

import { clamp, substream } from "../../../overcutTrayectoria/engine/rng";
import balance from "../../data/balance/rumours.json";
import { adjustConfidence } from "../board";
import { seasonEvents } from "../history";
import { addNews } from "../inbox";
import { currentAsk, userTeam } from "../market";
import { inventPerson } from "../names";
import { contactsLeft, spendContact } from "./acts";
import { dateOf, nowTick } from "./clock";
import { refId, refKind } from "./dialogue/contract";
import { fact } from "./dialogue/chatFacts";
import { textOf } from "./dialogue/templates";
import { upgradesSince } from "./measures";
import { applyEffect } from "./registry";
import { adjustRelation, castable, racingNow, relationEvent, relationOf } from "./relations";
import { LIMITS } from "./state";

const B = balance;
const ENDED = ["true", "false", "dead", "closed"];
/** What the principal knows better than anybody: it is about his own team. */
const KNOWN = ["talks", "upgrade", "cuts"];
const TOPIC = { signs: "market", renews: "market", leaves: "market", talks: "market", upgrade: "parts", cuts: "money" };
const round3 = (value) => Math.round(value * 1000) / 1000;

const idOf = (career, { subject, predicate, object }) => [career.year, predicate, refId(subject), refId(object)].filter(Boolean).join("-").replace(/[^\p{L}\p{N}_.-]/gu, "").slice(0, 96);
const draw = (career, id, ...label) => substream(career.seed, "rumour-spread", id, ...label).next();

export const isTrue = (rumour) => rumour.truth === "true";
export const isKnown = (rumour) => KNOWN.includes(rumour.claim.predicate);
/** Is it about the player's own house? */
export const isOwn = (career, rumour) => {
  const { subject, object } = rumour.claim;
  const mine = `team:${career.teamId}`;
  return subject === mine || object === mine || (refKind(subject) === "driver" && career.world.drivers[refId(subject)]?.contract?.teamId === career.teamId);
};
export const rumourOf = (career, id) => (career.gestion?.rumours || []).find((rumour) => rumour.id === id) || null;
/** What can be heard: a story of the market is already in the air; the rest, when somebody tells it. */
export const heard = (rumour) => rumour.claim.predicate === "signs" || rumour.roots.length > 0;
export const liveRumours = (career) => (career.gestion?.rumours || []).filter((rumour) => rumour.state === "live" && heard(rumour)).sort((a, b) => b.reach - a.reach || (a.id < b.id ? -1 : 1));
export const endedRumours = (career) => (career.gestion?.rumours || []).filter((rumour) => ["true", "false", "closed"].includes(rumour.state)).reverse();

// ------------------------------------------------------------ who tells it

const leadOf = (career, { claim }) => {
  const lead = claim.predicate === "signs" ? career.paddock?.teams[refId(claim.object)]?.lead : null;
  return lead?.driverId === refId(claim.subject) ? lead : null;
};

/** Can this source know of it, and has it had the time? */
const reaches = (career, rumour, id) => {
  const source = B.sources[id];
  const topics = [TOPIC[rumour.claim.predicate], ...(rumour.claim.predicate === "leaves" && isOwn(career, rumour) ? ["mood"] : [])];
  if (career.year < source.from || !source.about.some((topic) => topics.includes(topic))) return false;
  // A rival director only talks to somebody he trusts.
  return !source.trust || (refKind(rumour.claim.object) === "team" && relationOf(career, rumour.claim.object).t >= source.trust);
};
const inTime = (career, rumour, id) => nowTick(career) >= rumour.born + B.sources[id].lag;
const tells = (career, rumour, id) => draw(career, rumour.id, id) < (isTrue(rumour) ? B.sources[id].a : B.sources[id].b);
const isShut = (career, id) => (career.gestion.sources[id]?.shut || 0) > nowTick(career);

const addRoot = (career, rumour, source) => {
  if (rumour.roots.length >= LIMITS.rumourCopies || rumour.roots.some((root) => root.source === source)) return;
  rumour.roots.push({ source, tick: nowTick(career) });
  // An agent who tells what is not so has his reasons.
  if (source === "agent" && rumour.truth === "error") rumour.truth = "interested";
};
const listen = (career, rumour) => Object.keys(B.sources).forEach((id) => {
  if (reaches(career, rumour, id) && inTime(career, rumour, id) && !(isOwn(career, rumour) && isShut(career, id)) && tells(career, rumour, id)) addRoot(career, rumour, id);
});

// ------------------------------------------------------------ how likely it is

const logit = (p) => Math.log(p / (1 - p));
const priorOf = (career, rumour) => {
  if (isKnown(rumour)) return B.known.prior;
  if (rumour.claim.predicate !== "signs") return B.statements.prior;
  return B.leads.truth[leadOf(career, rumour)?.stage || "rumour"];
};

/**
 * 05 §6.2: the odds of its kind, moved by every source that tells it and by every one that would have. Copies count for
 * nothing: ten papers with the same source are one source.
 */
export const credence = (career, rumour) => {
  let sum = logit(priorOf(career, rumour));
  Object.entries(B.sources).forEach(([id, { a, b }]) => {
    if (rumour.roots.some((root) => root.source === id)) sum += Math.log(a / b);
    else if (rumour.roots.length < LIMITS.rumourCopies && reaches(career, rumour, id) && inTime(career, rumour, id) && !isShut(career, id)) sum += Math.log((1 - a) / (1 - b));
  });
  const { a, b } = B.answers.check;
  if (rumour.check) sum += rumour.check === "yes" ? Math.log(a / b) : Math.log((1 - a) / (1 - b));
  return 1 / (1 + Math.exp(-sum));
};
export const wordFor = (p) => (p >= B.words.very_probable ? "very_probable" : p >= B.words.probable ? "probable" : "unconfirmed");

/** How often a source has been right in this career, from what the player has seen end: (1 + hits) / (2 + cases). */
export const reliabilityOf = (career, id) => {
  const { hits = 0, cases = 0 } = career.gestion.sources[id] || {};
  return { share: (1 + hits) / (2 + cases), hits, cases };
};

// ------------------------------------------------------------ how it is said

/** The player may hide real names: what is written down carries the same invented one the screens use. */
const aliasOf = (career) => (ref, name) => {
  const id = refId(ref);
  if (career.gestion?.prefs?.realNames !== false || refKind(ref) !== "driver" || career.world.drivers[id]?.real === false) return name;
  return inventPerson(substream(career.seed, "alias", ref)).name;
};
/** The marks of a claim. */
export const claimSlots = (career, { subject, object }) => ({
  ...(refKind(subject) === "driver" ? { driver: { ref: subject, name: career.world.drivers[refId(subject)]?.name || refId(subject) } } : { team: { ref: subject, name: career.world.teams[refId(subject)]?.name || "" } }),
  ...(object ? { team: { ref: object, name: career.world.teams[refId(object)]?.name || "" } } : {}), year: career.year + 1,
});
/** What it is about, as somebody would name it: { es, en }. */
export const claimName = (career, claim) => Object.fromEntries(["es", "en"].map((lang) => [lang, textOf(`claim.${claim.predicate}`, claimSlots(career, claim), { lang, career, nameOf: aliasOf(career) }) || ""]));

/** The same as a headline, in one language. */
export const claimHeadline = (career, claim, lang) => textOf(`headline.${claim.predicate}`, claimSlots(career, claim), { lang, career, nameOf: aliasOf(career) }) || "";

export const rumourFacts = (career, rumour, source = null) => {
  const p = credence(career, rumour);
  const from = source || rumour.roots[0]?.source;
  return [fact("rumour_seen", { subject: claimName(career, rumour.claim), word: wordFor(p) }), ...(from ? [fact("rumour_source", { source: from })] : [])];
};

// ------------------------------------------------------------ being born

/** RF-HIS-00: in the days of something that hurt, the paddock makes up no stories. */
export const isQuiet = (career) => {
  if (career.customSeason) return false;
  const today = Date.parse(dateOf(career));
  return seasonEvents(career.year, { world: career.world }).some((event) => event.sensitive && Math.abs(today - Date.parse(event.date)) <= B.sensitiveDays * 86400000);
};

const create = (career, claim, truth, intentId = "") => {
  const g = career.gestion;
  const id = idOf(career, claim);
  if (g.rumours.some((rumour) => rumour.id === id)) return null;
  const rumour = { id, claim, truth, intentId, roots: [], copies: 0, reach: round3(B.reach.born[0] + (B.reach.born[1] - B.reach.born[0]) * draw(career, id, "born")), born: nowTick(career), state: "live" };
  g.rumours.push(rumour);
  return rumour;
};

/** The stories about signings are the ones the paddock tells (paddock.js); here they get their sources. */
const fromLeads = (career) => Object.entries(career.paddock?.teams || {}).forEach(([teamId, { lead }]) => {
  if (!lead || !castable(career, `driver:${lead.driverId}`)) return;
  const intent = (career.gestion.intents[teamId] || []).find((entry) => entry.driverId === lead.driverId);
  if (!Object.keys(career.gestion.intents).length) return;
  create(career, { subject: `driver:${lead.driverId}`, predicate: "signs", object: `team:${teamId}` }, intent ? "true" : "error", intent?.id);
});

const aboutDriver = (career, id) => career.gestion.rumours.some((rumour) => rumour.state === "live" && rumour.claim.subject === `driver:${id}`);

/** Does this driver of ours want to stay? His mood says it, not his contract. */
const wantsToStay = (career, driver) => (driver.morale ?? 70) >= B.statements.stays.morale && relationOf(career, `driver:${driver.id}`).t > B.statements.stays.trust;

/**
 * Who stays and who goes at the end of the year. What is said is true half of the times, whatever the answer is, so saying
 * it without a source tells nothing. Nobody is said to leave when he has no seat next year: nothing explains why (RF-HIS-00).
 */
const fromContracts = (career, plan) => {
  const S = B.statements;
  const live = career.gestion.rumours.filter((rumour) => rumour.state === "live" && ["renews", "leaves"].includes(rumour.claim.predicate)).length;
  const stream = substream(career.seed, "rumour", "contracts", career.year, nowTick(career));
  if (live >= S.max || !stream.chance(S.chance)) return;
  const known = (driver) => {
    if (driver.contract.teamId === career.teamId) return career.market.signed[driver.id] || career.market.leaving.includes(driver.id) ? null : wantsToStay(career, driver);
    if (plan.renewals[driver.id]) return true;
    return plan.precontracts[driver.id] ? false : null;
  };
  const pool = Object.values(career.world.drivers).filter((driver) => racingNow(career, `driver:${driver.id}`) && driver.contract && driver.contract.until <= career.year && known(driver) !== null && !aboutDriver(career, driver.id)
    && !career.gestion.rumours.some((rumour) => rumour.claim.subject === `driver:${driver.id}` && rumour.claim.predicate !== "signs"));
  if (!pool.length) return;
  const driver = stream.pick(pool.sort((a, b) => (a.id < b.id ? -1 : 1)));
  const honest = stream.chance(S.prior);
  create(career, { subject: `driver:${driver.id}`, predicate: known(driver) === honest ? "renews" : "leaves", object: `team:${driver.contract.teamId}` }, honest ? "true" : "error");
};

const talksWith = (career, id) => {
  const talks = career.market.talks[id];
  return Boolean(talks && !talks.walked && (talks.last || talks.agreed)) && !career.market.signed[id];
};
const comingUpgrade = (career) => [...(career.rd?.built || []), ...(career.rd?.designs || []).filter((entry) => entry.target === "now")].some((entry) => entry.roundsLeft <= B.known.upgrade.left);
const isShort = (career) => career.finances.balance < career.finances.seasonIncome * B.known.cuts.share;

/** What is said of your own house: you know if it is so, and what you answer is remembered. */
const fromHome = (career) => {
  const K = B.known;
  const home = `team:${career.teamId}`;
  const stream = substream(career.seed, "rumour", "home", career.year, nowTick(career));
  const tell = (claim, truth) => {
    const id = idOf(career, claim);
    if (career.gestion.rumours.some((rumour) => rumour.id === id)) return;
    const rumour = create(career, claim, truth);
    listen(career, rumour);
    // Nobody had it: nothing was said.
    if (!rumour.roots.length) career.gestion.rumours.pop();
  };
  const live = (predicate) => career.gestion.rumours.some((rumour) => rumour.state === "live" && rumour.claim.predicate === predicate);
  const [talks, wrongTalks, upgrade, cuts, pick] = Array.from({ length: 5 }, () => stream.next());
  if (!live("talks")) {
    const real = Object.keys(career.market.talks).filter((id) => talksWith(career, id) && career.world.drivers[id]?.contract?.teamId !== career.teamId && castable(career, `driver:${id}`)).sort();
    if (real.length && talks < K.talks.chance) tell({ subject: `driver:${real[Math.floor(pick * real.length)]}`, predicate: "talks", object: home }, "true");
    else if (!real.length && !career.market.ai && wrongTalks < K.talks.wrong) {
      const pool = Object.values(career.world.drivers).filter((driver) => racingNow(career, `driver:${driver.id}`) && driver.teamId !== career.teamId && driver.rating >= K.talks.rating && driver.contract?.until <= career.year && !career.market.signed[driver.id]).map((driver) => driver.id).sort();
      if (pool.length) tell({ subject: `driver:${pool[Math.floor(pick * pool.length)]}`, predicate: "talks", object: home }, "error");
    }
  }
  if (career.round < career.world.races.length) {
    if (!live("upgrade") && upgrade < (comingUpgrade(career) ? K.upgrade.chance : K.upgrade.wrong)) tell({ subject: home, predicate: "upgrade", object: null }, comingUpgrade(career) ? "true" : "error");
    if (!live("cuts") && cuts < (isShort(career) ? K.cuts.chance : K.cuts.wrong)) tell({ subject: home, predicate: "cuts", object: null }, isShort(career) ? "true" : "error");
  }
};

// ------------------------------------------------------------ ending

/** It is known at last. Who told it is remembered, and so is a denial. */
const finish = (career, rumour, outcome) => {
  const g = career.gestion;
  const seen = heard(rumour);
  rumour.state = seen ? outcome : "dead";
  if (!seen || !["true", "false"].includes(outcome)) return;
  rumour.roots.forEach(({ source }) => {
    const old = g.sources[source] || { hits: 0, cases: 0 };
    g.sources[source] = { ...old, hits: old.hits + Number(outcome === "true"), cases: old.cases + 1 };
  });
  if (rumour.answer === "deny" && outcome === "true") {
    const D = B.answers.deny;
    career.reputation = clamp(career.reputation + D.reputation, 0, 100);
    // Whoever printed your denial believed you.
    B.outlets.forEach(({ id }) => {
      if (g.relations[`media:${id}`]) adjustRelation(career, `media:${id}`, { trust: D.trust, kind: "bluff" });
    });
    addNews(career, { kind: "rumour-denied", claim: { ...rumour.claim } });
  } else if (isOwn(career, rumour) || rumour.answer || rumour.check) addNews(career, { kind: outcome === "true" ? "rumour-true" : "rumour-false", claim: { ...rumour.claim } });
};

/** "true", "false", "dead" or null while it is still open. */
const outcomeOf = (career, rumour) => {
  const { claim, born } = rumour;
  const id = refId(claim.subject);
  const market = career.market;
  const old = nowTick(career) - born >= B.known.life;
  if (refKind(claim.subject) === "driver" && !castable(career, claim.subject)) return "dead";
  switch (claim.predicate) {
    case "signs":
      if (market.ai || market.precontracts?.[id]) return market.precontracts?.[id]?.teamId === refId(claim.object) ? "true" : "false";
      return leadOf(career, rumour) ? null : "false";
    case "renews": case "leaves": {
      const teamId = refId(claim.object);
      const until = career.world.drivers[id].contract?.until ?? 0;
      const stays = market.signed[id] ? teamId === career.teamId : career.world.drivers[id].contract?.teamId === teamId && until > career.year ? true : market.precontracts?.[id] ? market.precontracts[id].teamId === teamId : teamId === career.teamId && market.leaving.includes(id) ? false : null;
      if (stays !== null) return stays === (claim.predicate === "renews") ? "true" : "false";
      return market.ai ? (teamId === career.teamId ? "dead" : "false") : null;
    }
    case "talks":
      if (market.signed[id] || career.world.drivers[id].contract?.teamId === career.teamId) return "true";
      if (talksWith(career, id)) return null;
      return old ? (isTrue(rumour) ? "true" : "false") : null;
    case "upgrade":
      if (upgradesSince(career, born).length) return "true";
      return old ? "false" : null;
    default: return old ? (isTrue(rumour) ? "true" : "false") : null;
  }
};

// ------------------------------------------------------------ going round

const interestOf = (career, rumour) => (isOwn(career, rumour) ? B.reach.own : career.world.drivers[refId(rumour.claim.subject)]?.rating >= B.reach.starRating ? B.reach.star : B.reach.other);

/** It is on everybody's lips: the people it touches believe it as much as it deserves. */
const shout = (career, rumour) => {
  if (!isOwn(career, rumour)) return;
  const weight = rumour.reach * credence(career, rumour);
  const { predicate, subject } = rumour.claim;
  if (predicate === "leaves") {
    const driver = career.world.drivers[refId(subject)];
    driver.morale = clamp((driver.morale ?? 70) + B.effects.driverMorale * weight, 0, 100);
  }
  if (["leaves", "cuts"].includes(predicate)) adjustConfidence(career, B.effects.confidence * weight, "decision");
  if (predicate === "talks") press(career, refId(subject), B.effects.alternative * weight);
  addNews(career, { kind: "rumour-loud", claim: { ...rumour.claim } });
};

/** What he holds out for at your table goes up or down a little. */
const press = (career, id, share) => {
  const talks = career.market.talks[id];
  if (!talks || talks.walked || talks.agreed || !talks.ask?.willing) return false;
  talks.edge = round3((talks.edge || 0) + share);
  talks.ask = currentAsk(career, career.world.drivers[id], talks);
  return true;
};

const spread = (career, rumour) => {
  if (!heard(rumour)) return;
  const before = rumour.reach;
  const { growth, fade, loud, dead } = B.reach;
  rumour.reach = round3(clamp(before + growth * interestOf(career, rumour) * before * (1 - before) - fade * before, 0, 1));
  rumour.copies = Math.round(rumour.reach * LIMITS.rumourCopies);
  if (before < loud && rumour.reach >= loud) shout(career, rumour);
  if (rumour.reach < dead) finish(career, rumour, "dead");
};

/** One step of the paddock. `plan` is what the rivals mean to do (intents.js), or null when nobody knows. */
export const rumoursStep = (career, plan = null) => {
  const g = career.gestion;
  const live = () => g.rumours.filter((rumour) => rumour.state === "live");
  live().forEach((rumour) => {
    if (rumour.claim.predicate === "signs" && isTrue(rumour) && !(g.intents[refId(rumour.claim.object)] || []).some((entry) => `driver:${entry.driverId}` === rumour.claim.subject)) rumour.truth = "expired";
    const outcome = outcomeOf(career, rumour);
    if (outcome) finish(career, rumour, outcome);
  });
  if (!isQuiet(career)) {
    if (plan) {
      fromLeads(career);
      fromContracts(career, plan);
    }
    fromHome(career);
    live().forEach((rumour) => listen(career, rumour));
    live().forEach((rumour) => spread(career, rumour));
  }
  const over = g.rumours.filter((rumour) => ENDED.includes(rumour.state));
  const kept = over.filter((rumour) => rumour.state !== "dead").slice(-B.keepEnded);
  g.rumours = g.rumours.filter((rumour) => !over.includes(rumour) || kept.includes(rumour));
};

// ------------------------------------------------------------ the six answers

const tableFor = (career, rumour) => {
  // Somebody else is on the market: that is worth saying to whoever is sitting at your table.
  if (rumour.claim.predicate !== "leaves" || isOwn(career, rumour)) return null;
  return Object.keys(career.market.talks).filter((id) => id !== refId(rumour.claim.subject) && career.world.drivers[id] && career.world.drivers[id].contract?.teamId !== career.teamId
    && !career.market.talks[id].walked && !career.market.talks[id].agreed && career.market.talks[id].last && career.market.talks[id].ask?.willing && !career.market.signed[id]).sort()[0] || null;
};

/** What can be done about it now: [{ option, contacts }]. In public it is answered once; checking and tracing, once each. */
export const answersTo = (career, rumour) => {
  if (!rumour || rumour.state !== "live" || career.ended) return [];
  const own = isOwn(career, rumour);
  const { check, trace } = B.answers;
  return [
    ...(own && !rumour.answer ? [{ option: "rumour:deny" }, ...(isKnown(rumour) && isTrue(rumour) ? [{ option: "rumour:confirm" }] : []), { option: "rumour:silent" }] : []),
    ...(!isKnown(rumour) && !rumour.check ? [{ option: "rumour:check", contacts: check.contacts }] : []),
    ...(own && rumour.roots.length && !rumour.trace ? [{ option: "rumour:trace", contacts: trace.contacts }] : []),
    ...(!own && !rumour.answer && tableFor(career, rumour) ? [{ option: "rumour:leverage", table: tableFor(career, rumour) }] : []),
  ];
};

/** RF-INB-05: one answer, with the same effect from the market, the press or a conversation. { ok, result } or { error }. */
export const answerRumour = (career, id, option) => {
  const rumour = rumourOf(career, id);
  const entry = answersTo(career, rumour).find((item) => item.option === option);
  if (!entry) return { error: "illegal" };
  if ((entry.contacts || 0) > contactsLeft(career)) return { error: "contacts" };
  for (let index = 0; index < (entry.contacts || 0); index += 1) spendContact(career, `${id}|${option}|${index}`);
  const A = B.answers;
  switch (option) {
    case "rumour:silent": rumour.answer = "silent"; break;
    case "rumour:deny":
      rumour.answer = "deny";
      rumour.reach = round3(rumour.reach * (1 - A.deny.reach));
      break;
    case "rumour:confirm":
      rumour.answer = "confirm";
      rumour.state = "closed";
      if (refKind(rumour.claim.subject) === "driver") {
        adjustRelation(career, rumour.claim.subject, { respect: A.confirm.respect });
        press(career, refId(rumour.claim.subject), A.confirm.ask);
      }
      break;
    case "rumour:check":
      rumour.check = draw(career, id, "check") < (isTrue(rumour) ? A.check.a : A.check.b) ? "yes" : "no";
      return { ok: true, result: rumour.check };
    case "rumour:trace": {
      const roll = draw(career, id, "trace");
      rumour.trace = roll < A.trace.found ? "found" : roll < A.trace.found + A.trace.wrong ? "wrong" : "none";
      if (rumour.trace === "found") {
        const { source } = rumour.roots[0];
        career.gestion.sources[source] = { hits: 0, cases: 0, ...career.gestion.sources[source], shut: nowTick(career) + A.trace.shut };
      }
      // The wrong people were pointed at: the drawing office works worse on what it has in hand.
      if (rumour.trace === "wrong") (career.rd?.designs || []).slice(0, 1).forEach((design) => applyEffect(career, { type: "design", designId: design.id, param: "quality", delta: A.trace.design }));
      return { ok: true, result: rumour.trace };
    }
    default: {
      rumour.answer = "leverage";
      if (isTrue(rumour)) press(career, entry.table, A.leverage.ask);
      else relationEvent(career, `driver:${entry.table}`, "bluff");
      return { ok: true, result: isTrue(rumour) ? "works" : "bluff", table: entry.table };
    }
  }
  return { ok: true, result: rumour.answer };
};

/** The rumour behind a story of the market, if anybody tells it. */
export const rumourOfLead = (career, teamId) => {
  const lead = career.paddock?.teams[teamId]?.lead;
  return (lead && liveRumours(career).find((rumour) => rumour.claim.predicate === "signs" && rumour.claim.object === `team:${teamId}` && rumour.claim.subject === `driver:${lead.driverId}`)) || null;
};

/**
 * What a journalist has: the rumour his own source told and matters most, or one it is about to print. Nothing else: with
 * nothing in his notebook he says so.
 */
export const storyOf = (career, source) => {
  const live = (career.gestion?.rumours || []).filter((rumour) => rumour.state === "live").sort((a, b) => Number(isOwn(career, b)) - Number(isOwn(career, a)) || b.reach - a.reach || (a.id < b.id ? -1 : 1));
  const told = (rumour) => rumour.roots.some((root) => root.source === source);
  return live.find((rumour) => told(rumour) && !isKnown(rumour)) || live.find((rumour) => !told(rumour) && !isKnown(rumour) && rumour.roots.length < LIMITS.rumourCopies && reaches(career, rumour, source) && !isShut(career, source) && tells(career, rumour, source)) || null;
};
/** He tells it before it is printed. */
export const tellNow = (career, rumour, source) => addRoot(career, rumour, source);

/** What waits on the desk: the loudest story about the house nobody has answered. */
export const rumourMatters = (career) => {
  const [rumour] = liveRumours(career).filter((entry) => isOwn(career, entry) && !entry.answer && entry.reach >= B.reach.desk);
  if (!rumour) return [];
  const mine = refKind(rumour.claim.subject) === "driver" && userTeam(career).drivers.includes(refId(rumour.claim.subject)) ? rumour.claim.subject : null;
  return [{ id: `rumour:${rumour.id}`, kind: "rumour", from: mine, title: { key: "desk.rumour", slots: { subject: claimName(career, rumour.claim) } }, why: { key: "matter.rumour.why", slots: {} }, due: { ticks: null, date: null }, stake: [], open: { section: "market", params: { tab: "rumours" } } }];
};

/** A year begins: what was said of the last one is over. */
export const rumoursNewSeason = (career) => {
  career.gestion.rumours = [];
  career.gestion.intents = {};
};

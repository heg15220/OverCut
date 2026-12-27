/**
 * Talking with your own driver (GESTION-VIVA §7.7, §8.2 `driver_talk`; RF-INB-04, RF-STF-05): how he is, the car, his team
 * mate, what was promised and what comes next. There is no table: what changes the game here is a promise, an apology or a
 * reminder. His race engineer can sit in, and then the car has two voices.
 */

import balance from "../../../data/balance/gestion.json";
import { carRankOf, userTeam } from "../../market";
import { nowTick } from "../clock";
import { fact, driverRowOf, lastResultFact, mateOf, pastTalkFact, teammateGapFact } from "../dialogue/chatFacts";
import { refId } from "../dialogue/contract";
import { activeObligations, credibility, promise, promiseError, ticksLeft } from "../obligations";
import { upgradesSince } from "../measures";
import { castable, relationEvent, relationOf } from "../relations";
import { legal, reaction, requiredOf, stanceOf } from "../acts";

const { talk: T } = balance;

/** Clause of the conversation → promise it makes. */
const PROMISE_OF = { equal_role: "roleEqual", next_upgrade: "nextUpgrade", upgrade_by: "upgradeBy", free_to_talk: "freeToTalk" };

const driverOf = (career, conv) => career.world.drivers[refId(conv.actor)];
const isMine = (career, id) => {
  const team = userTeam(career);
  return Boolean(team) && (team.drivers.includes(id) || team.reserve === id) && career.world.drivers[id]?.contract?.teamId === career.teamId;
};
const races = (career) => career.world.races.length;

/** Designs and builds on their way to this season's car, the nearest first: [{ part, left }]. */
const upgradesComing = (career) => [
  ...(career.rd.built || []).map((entry) => ({ part: entry.part, left: entry.roundsLeft })),
  ...(career.rd.designs || []).filter((entry) => entry.target === "now").map((entry) => ({ part: entry.part, left: entry.roundsLeft })),
].filter((entry) => career.round + entry.left <= races(career)).sort((a, b) => a.left - b.left || (a.part < b.part ? -1 : 1));

const endsThisYear = (career, driver) => Boolean(driver.contract) && driver.contract.until <= career.year && !career.market.signed[driver.id];

const formFact = (career, id) => {
  const row = driverRowOf(career, id);
  if (!row) return null;
  const expected = (career.board.expected || T.expectedPosition) * T.carsPerTeam;
  return fact("season_form", { points: Math.round(row.total), position: row.position }, row.position <= expected ? 1 : -1);
};
const contractFacts = (career, driver) => (driver.contract ? [
  fact("contract_end", { year: driver.contract.until }, endsThisYear(career, driver) ? -1 : 0),
  fact("current_terms", { salary: driver.contract.salary, role: driver.contract.role || "equal" }, 0),
] : []);

const carFacts = (career) => {
  const rank = carRankOf(career, career.teamId);
  const failures = (career.season.results || []).flatMap((race) => race.rows).filter((row) => row.teamId === career.teamId && row.status === "mechanical").length;
  const [next] = upgradesComing(career);
  const [fresh] = upgradesSince(career, null).filter((entry) => entry.round >= career.round - 1);
  return [
    fact("car_rank", { position: rank }, rank <= T.carTop ? 1 : -1),
    failures >= T.reliabilityBad ? fact("reliability", { count: failures }, -1) : null,
    next ? fact("upgrade_due", { part: next.part, races_left: Math.max(1, next.left) }, 1) : null,
    fresh ? fact("upgrade_fitted", { part: fresh.part }, 1) : null,
  ].filter(Boolean);
};

const racesLeftOf = (career, entry) => Math.max(0, Math.min(ticksLeft(career, entry), races(career) - career.round));
export const promiseFacts = (career, ref) => {
  const active = activeObligations(career, ref).map((entry) => fact("promise_active", { promise: entry.kind, races_left: racesLeftOf(career, entry) }, 0, { key: entry.kind }));
  const closed = (career.gestion.obligations || []).filter((entry) => entry.to === ref && ["kept", "broken"].includes(entry.state)).slice(-2).reverse();
  const memory = relationOf(career, ref).m;
  return [...active, ...closed.map((entry) => {
    const year = [...memory].reverse().find((item) => item.k === entry.state)?.y ?? career.year;
    return entry.state === "kept" ? fact("promise_kept", { promise: entry.kind }, 1) : fact("promise_broken", { promise: entry.kind, year }, -1);
  })].filter((entry, index, all) => all.findIndex((other) => other.id === entry.id) === index);
};

const facts = (career, conv) => {
  const driver = driverOf(career, conv);
  if (!driver) return [];
  return [...promiseFacts(career, conv.actor), lastResultFact(career, driver.id), formFact(career, driver.id), teammateGapFact(career, driver.id), ...carFacts(career), ...contractFacts(career, driver), pastTalkFact(career, conv.actor)].filter(Boolean);
};

/** What weighs on him most, as a reason, or null when he is fine. */
const grievanceOf = (career, conv) => {
  const driver = driverOf(career, conv);
  const list = facts(career, conv);
  if (list.some((entry) => entry.kind === "promise_broken")) return "trust";
  const gap = list.find((entry) => entry.kind === "teammate_gap");
  if (driver.contract?.role === "second" && gap?.polarity === 1) return "role";
  if (carRankOf(career, career.teamId) > (career.board.expected || T.expectedPosition) + T.carMargin || list.some((entry) => entry.kind === "reliability")) return "car";
  return (driver.morale ?? 70) <= T.moodBad ? "performance" : null;
};

/** The promises that mean something today: nobody promises a part nobody is making. */
const promisable = (career, conv) => {
  const driver = driverOf(career, conv);
  const racing = !career.ended && career.round < races(career) && !["review", "offseason"].includes(career.phase);
  const makes = {
    equal_role: racing && driver.contract?.role === "second",
    next_upgrade: racing && upgradesComing(career).length > 0 && Boolean(mateOf(career, driver.id)) && userTeam(career).drivers.includes(driver.id),
    upgrade_by: racing && upgradesComing(career).length > 0,
    free_to_talk: racing && endsThisYear(career, driver),
  };
  return Object.keys(makes).filter((id) => makes[id] && !promiseError(career, { kind: PROMISE_OF[id], to: conv.actor }));
};
const canPromiseSeat = (career, conv) => endsThisYear(career, driverOf(career, conv)) && career.round < races(career) && !promiseError(career, { kind: "seatNext", to: conv.actor });

const legalOf = (career, conv, { askActs }) => {
  const clauses = promisable(career, conv);
  const seat = canPromiseSeat(career, conv);
  const terms = { ...(seat ? { years: { kind: "years", min: 1, max: 3 } } : {}), ...(clauses.length ? { clauses } : {}) };
  return [...askActs({ free: true }), ...(Object.keys(terms).length ? [legal("promise", { terms })] : [])];
};

const engineerOf = (career, conv) => conv.cast.find((ref) => ref.startsWith("staff:") && castable(career, ref)) || null;

const say = (act, reason, conv, list, extra = {}) => reaction(act, reason, conv.actor, { facts: list, required: requiredOf(list), answers: list.map((entry) => entry.id), ...extra });
const pick = (list, kinds, max = 2) => kinds.map((kind) => list.find((entry) => entry.kind === kind)).filter(Boolean).slice(0, max);

const answer = (career, conv, topic) => {
  const driver = driverOf(career, conv);
  const list = facts(career, conv);
  switch (topic) {
    case "mood": {
      const morale = driver.morale ?? 70;
      const grievance = grievanceOf(career, conv);
      if (morale >= T.moodGood && !grievance) return [say("inform", "satisfied", conv, pick(list, ["season_form", "last_result"], 1))];
      const why = { trust: ["promise_broken"], role: ["teammate_gap"], car: ["reliability", "car_rank"], performance: ["season_form", "last_result"] }[grievance || "performance"];
      return [say(morale <= T.moodBad ? "warn" : "inform", grievance || "performance", conv, pick(list, why, 1))];
    }
    case "car": {
      const own = say("inform", "car", conv, pick(list, ["reliability", "car_rank"], 1));
      const engineer = engineerOf(career, conv);
      if (!engineer) return [say("inform", "car", conv, pick(list, ["reliability", "car_rank", "upgrade_due", "upgrade_fitted"]))];
      const work = pick(list, ["upgrade_due", "upgrade_fitted"], 1);
      return [own, reaction("inform", "delivery", engineer, { facts: work, required: requiredOf(work), answers: work.map((entry) => entry.id), stance: stanceOf(career, engineer) })];
    }
    case "teammate": {
      const gap = pick(list, ["teammate_gap"]);
      return [say(driver.contract?.role === "second" && gap[0]?.polarity === 1 ? "ask_back" : "inform", "role", conv, gap)];
    }
    case "promise": {
      const promises = pick(list, ["promise_active", "promise_broken", "promise_kept"], 1);
      return [say(promises.length ? (promises[0].polarity < 0 ? "warn" : "inform") : "evade", "trust", conv, promises)];
    }
    case "future": return [say(endsThisYear(career, driver) ? "ask_back" : "inform", "years", conv, pick(list, ["contract_end"]))];
    default: return [];
  }
};

/** Make every promise of the act. The first one that cannot be made stops the rest, and he says so. */
const makePromises = (career, conv, terms) => {
  const doubted = relationOf(career, conv.actor).m.some((memory) => memory.k === "broken") && credibility(career) < balance.obligations.believed;
  const wanted = [
    ...(terms.years ? [{ kind: "seatNext" }] : []),
    ...(terms.clauses || []).map((clause) => ({ kind: PROMISE_OF[clause.id], ...(clause.id === "upgrade_by" ? { round: clause.params.round } : {}) })),
  ];
  // His trust is not paid by the promise: several in a few races are worth what one is (gestion.json `talk.promiseEvery`).
  const lately = career.gestion.obligations.some((entry) => entry.to === conv.actor && entry.src === "talk" && nowTick(career) - entry.from < T.promiseEvery);
  const made = [];
  wanted.forEach(({ kind, round }) => {
    const [coming] = upgradesComing(career);
    // A date the factory cannot meet is still the player's word: he chose it.
    const cond = kind === "upgradeBy" ? { measure: "upgradeFitted", op: "=", value: true, subject: conv.actor, window: { kind: "until", round: Math.min(races(career), Math.max(career.round + 1, round || career.round + (coming?.left || 1) + 1)) } } : null;
    const result = promise(career, { kind, to: conv.actor, cond, src: "talk" });
    if (result.ok) made.push(kind);
  });
  if (!made.length) return [reaction("refuse", "trust", conv.actor)];
  // Someone who has seen the player's word broken is not moved by another one: he waits to see it kept.
  if (!doubted && !lately) relationEvent(career, conv.actor, "promised");
  const list = promiseFacts(career, conv.actor).filter((entry) => entry.kind === "promise_active" && made.includes(entry.slots.promise)).slice(0, 2);
  return [say(doubted ? "warn" : "thank", "trust", conv, list)];
};

export const driverTalk = {
  type: "driver_talk",
  family: "driver-talk",
  issues: {},
  closed: (career, { actor }) => (isMine(career, refId(actor)) ? null : "closed"),
  complete: () => ({}),
  legal: legalOf,
  facts,
  opening: (career, conv) => {
    const grievance = grievanceOf(career, conv);
    const kinds = { trust: ["promise_broken"], role: ["teammate_gap"], car: ["reliability", "car_rank"], performance: ["season_form", "last_result"] }[grievance] || ["last_result", "season_form"];
    return say("open", grievance || "greeting", conv, pick(facts(career, conv), kinds, 1));
  },
  react: (career, conv, act) => {
    if (act.act === "ask") return answer(career, conv, act.topic);
    if (act.act === "promise") return makePromises(career, conv, act.terms);
    return [];
  },
};

/**
 * The market: drivers and the people who run the team.
 *
 * A driver is not a price tag. What they ask depends on how good they are and
 * how good your car is - a champion will drive a slow car only for a lot of money
 * and the number one seat - and whether they talk to you at all depends on the
 * same. A negotiation is a few rounds of offer and counter-offer against their
 * patience; push too low too often and they stop answering.
 *
 * Who can be signed, and when:
 *
 *   free agents, juniors, reserves   now or for next season
 *   another team's race driver       next season only; if their contract runs
 *                                    past this year, their team wants a fee
 *   your own drivers                 a renewal, any time
 *   a protected driver (top of grid) never bought out of his contract
 *   a rival's pre-contract           nobody: he has signed elsewhere
 *
 * Whether a driver talks to you, and what he asks, depends on your team's
 * desirability (marketAI.js: car, standing, budget, factory) and on the money
 * you put on the table (RF-STF-04). Every number is in data/balance/market.json
 * (RNF-07).
 */

import { clamp, substream } from "../../overcutTrayectoria/engine/rng";
import { availableNextSeason, closeUnavailable } from "./availability";
import { carRatingOf } from "./car";
import { driverSalary, moneyScale, roundMoney, staffSalary } from "./economy";
import { legacyLedger } from "./finance/ledger";
import { inventPerson } from "./names";
import { STAFF_POSTS, incumbentOf, postsFor } from "./staffCatalog";
import { driversOf, releaseDriver, signForTeam, teamsByPace } from "./world";
import { MARKET, careerDesirability, isProtected } from "./marketAI";
import { eligibleYear } from "./academy";
import { logPaddock, recordSigning } from "./paddockLog";
import { ambitionOf, hasPromise } from "./paddockDialogue";
import { leverage } from "./marketIntelligence";
import { addInbox } from "./inbox";
import { refusesNewTeam } from "./ownTeam";
import paddock from "../data/balance/paddock.json";

export const ROLES = ["first", "equal", "second"];

const carRankScore = (career, teamId) => {
  const ranked = teamsByPace(career.world);
  const index = ranked.findIndex((team) => team.id === teamId);
  return ranked.length > 1 ? 1 - Math.max(0, index) / (ranked.length - 1) : 0.5;
};

export const userTeam = (career) => career.world.teams[career.teamId];

/** Where a driver is in the market, from the player's side of the table. */
export const marketStatusOf = (career, driver) => {
  // RF-STF-04: a rival has already signed him for next season (marketAI.js openAiMarket).
  if (career.market.precontracts?.[driver.id]) return "precontract";
  if (driver.contract?.teamId === career.teamId) return "own";
  if (driver.status === "grid") return driver.contract && driver.contract.until > career.year ? "contracted" : "expiring";
  if (driver.status === "reserve") return "reserve";
  if (driver.status === "retired") return "retired";
  return driver.status === "junior" ? "junior" : "free";
};

/** What his contract says it costs to take a contracted driver from their team for next season. */
export const listFee = (career, driver) => {
  if (!driver.contract || driver.contract.teamId === career.teamId) return 0;
  const yearsLeft = Math.max(0, driver.contract.until - career.year);
  return roundMoney(driver.contract.salary * yearsLeft * MARKET.offer.buyoutShare);
};
/** A price agreed with his team (gestion/parties/rival.js) counts while it stands; without one, the contract's. */
export const buyoutDeal = (career, driver) => {
  const deal = career.market.buyouts?.[driver.id];
  return deal && deal.teamId === driver.contract?.teamId && deal.until >= (career.gestion?.clock.tick ?? 0) ? deal : null;
};
export const buyoutFee = (career, driver) => {
  const list = listFee(career, driver);
  return list ? Math.min(list, buyoutDeal(career, driver)?.fee ?? list) : 0;
};

/** The desirability of the player's team, 0..1 (marketAI.js; SRS 6.5, RF-STF-04). */
export const userDesirability = (career) => careerDesirability(career)[career.teamId] ?? 0.5;

/**
 * What a driver wants from you, and whether they will talk at all (RF-STF-04).
 * `reason` says why not: "protected" (his team will not sell a top driver under
 * contract, or your team is not worth his time), "precontract" (signed elsewhere),
 * "unproven" (a star without a seat, and your own team has yet to finish a season)
 * or "interest".
 */
export const askingTerms = (career, driver) => {
  const A = MARKET.asking;
  const team = userTeam(career);
  const desirability = userDesirability(career);
  const own = driver.contract?.teamId === team.id;
  const elite = driver.rating >= A.eliteRating;
  const status = marketStatusOf(career, driver);
  const top = !own && isProtected(career.world, driver.id);
  const { premium, loyalty } = leverage(career, driver);

  let interest = A.base + A.desirabilityWeight * desirability;
  if (status === "free" || status === "junior" || status === "reserve") interest += A.availableBonus;
  if (elite) interest -= A.elitePenalty * (1 - desirability);
  if (own) interest += ((driver.morale ?? 70) - A.moraleNeutral) / A.moraleDivisor;
  if (driver.age >= A.veteranAge) interest += A.veteranBonus;
  if (career.paddock?.rapport[driver.id]) interest += paddock.market.rapport;
  const history = career.paddock?.memory?.[driver.id];
  if (history?.trust || career.paddock?.rapport[driver.id]) {
    interest += (history?.trust || 0) * paddock.dialogue.interest;
    const goal = ambitionOf(career, driver.id);
    if ((goal === "stability" && own) || (goal === "status" && driver.contract?.role === "first"))
      interest += paddock.dialogue.ambition;
    if (goal === "sport") interest += (2 * desirability - 1) * paddock.dialogue.ambition;
  }
  if (career.paddock?.academy.members[driver.id]) interest += paddock.market.academy;
  interest += (own ? loyalty : -loyalty) - premium;
  interest = clamp(interest, 0, 1);

  const mates = driversOf(career.world, team.id).filter((mate) => mate.id !== driver.id);
  const bestMate = Math.max(0, ...mates.map((mate) => mate.rating));
  // A protected driver only comes as the no. 1 (RF-STF-04).
  const promised = own && hasPromise(career, driver.id);
  const role = elite || top || driver.rating >= bestMate + A.firstGap ? "first"
    : !promised && driver.rating <= bestMate - A.secondGap ? "second" : "equal";

  const base = driverSalary(driver.rating, team.prestige, career.year);
  const salary = roundMoney(base * (A.salaryHigh - A.salarySlope * interest) * (1 + premium) * (status === "junior" ? A.juniorShare : 1));
  const years = contractYearsForAge(driver.age);
  const patience = A.patienceBase + Math.round(interest * A.patienceSpan);

  let reason = null;
  if (status === "precontract") reason = "precontract";
  else if (top && (status === "contracted" || desirability < MARKET.protected.minDesirability)) reason = "protected";
  else if (refusesNewTeam(career, driver)) reason = "unproven";
  // RF-HIS-00: nobody opens talks for a season he will not race.
  else if ((!own && interest < A.minInterest) || !availableNextSeason(career, driver)) reason = "interest";
  return { salary, role, years, interest, desirability, patience, willing: !reason, reason, protected: top, premium };
};

const contractYearsForAge = (age) => (MARKET.signing.contractYears.find((row) => age <= row.maxAge) || { years: 1 }).years;

// How well an offered role meets the asked one (market.json offer.roleScore).
const ROLE_SCORE = MARKET.offer.roleScore;
const N = MARKET.negotiation;

/** Who holds the optional year of a contract that ends this season: "team", "driver" or null (GESTION-VIVA §7.1). */
export const optionSide = (career, driver) => (driver?.contract?.until === career.year
  ? driver.contract.clauses?.find((clause) => clause.id === "option")?.params.side || null : null);

/** A rival's bid on the table (gestion/bids.js): he asks at least that much, and says so. */
const withBid = (ask, bid) => (bid?.state === "live" ? { ...ask, salary: Math.max(ask.salary, bid.salary), premium: Math.max(ask.premium, N.talksPremium) } : ask);
/** What was said in public or at the table about a rumour moves what he holds out for (gestion/rumours.js, `talks.edge`). */
const withEdge = (ask, edge) => (edge ? { ...ask, salary: roundMoney(ask.salary * (1 + edge)) } : ask);
export const currentAsk = (career, driver, talks = career.market.talks[driver.id]) => withBid(withEdge(askingTerms(career, driver), talks?.edge), talks?.bid);

// Same utility calculation for a real bid, a role enquiry and a counter.
export function assessOffer(c, d, ask, offer, rounds = 0) {
  const O = MARKET.offer;
  const priority = ambitionOf(c, d.id);
  const grid = d.status === "grid";
  const demotion = grid && offer.seat === "reserve";
  const role = ROLE_SCORE[ask.role][offer.role] ?? 0;
  const mismatch = Math.abs(offer.years - ask.years);
  const years = clamp(1 - O.yearPenalty * mismatch, 0.5, 1);
  const priorityCost = priority === "status" ? (1 - role) : priority === "stability"
    ? Math.max(0, ask.years - offer.years) : 1 - ask.desirability;
  const extras = grid ? N.priority * priorityCost + (demotion ? N.reserveCost : 0) : 0;
  const base = role * O.roleWeight + years * O.yearsWeight + ask.interest * O.interestWeight - O.offset - extras
    + (offer.clauseValue || 0);
  // Money he expects from results counts as pay, at his own discount (gestion/clauses.js).
  const annualBonus = (offer.bonus || 0) / offer.years + (offer.variable || 0);
  const ratio = (offer.salary + annualBonus) / Math.max(1, ask.salary);
  const floor = grid ? N.floor + extras - rounds * N.concession : 0;
  const minimum = Math.max(floor, (O.accept - base) / O.moneyWeight);
  const locked = (ask.protected && (offer.role !== "first" || demotion)) ||
    (hasPromise(c, d.id) && offer.role === "second");
  const reason = demotion ? "reserve" : locked || role < 1 ? "role" : mismatch ? "years"
    : ask.premium ? "competition" : "salary";
  return { reason, score: base + Math.min(ratio, O.moneyCap) * O.moneyWeight,
    accept: !locked && minimum <= O.moneyCap && ratio >= minimum,
    salary: locked || minimum > O.moneyCap ? null : Math.ceil(minimum * ask.salary - annualBonus) };
}

export function advanceNegotiations(c) {
  for (const [id, talks] of Object.entries(c.market.talks)) {
    const rival = c.market.precontracts?.[id];
    const renewed = c.market.ai?.renewals?.includes(id) && talks.askUntil !== c.world.drivers[id]?.contract?.until;
    const expired = talks.untilRound != null && c.round >= talks.untilRound;
    if (rival || renewed || expired) {
      if (!talks.walked) addInbox(c, { kind: "talks-closed", driverId: id,
        rival: c.world.teams[rival?.teamId || (renewed && c.world.drivers[id].teamId)]?.name });
      delete c.market.talks[id];
    } else if (!talks.walked && !talks.agreed && c.world.drivers[id]) {
      talks.ask = currentAsk(c, c.world.drivers[id], talks);
      if (talks.counter && !assessOffer(c,c.world.drivers[id],talks.ask,talks.counter,talks.rounds).accept) {
        delete talks.counter;
        talks.revised = true;
      }
    }
  }
}

/**
 * One round of a negotiation. `offer` is { salary, years, role, start } where
 * start is "now" or "next". Returns the driver's answer and keeps the state of
 * the talks on the career. `clauses`, with what they are worth to him (`clauseValue`,
 * `variable`), come already checked from gestion/clauses.js. `final`: refusing it ends the talks.
 */
export const makeOffer = (career, driverId, offer, { final = false } = {}) => {
  if (career.market.precontracts?.[driverId]) return { status: "precontract" };
  if (career.market.signed[driverId]) return { status: "error" };
  const driver = career.world.drivers[driverId];
  if (!driver || driver.status === "retired" || !ROLES.includes(offer?.role) ||
      ![1, 2, 3].includes(offer.years) || !Number.isFinite(offer.salary) || offer.salary <= 0 ||
      ![undefined,"now","next"].includes(offer.start) || ![undefined,"race","reserve"].includes(offer.seat) ||
      !Number.isFinite(offer.bonus ?? 0) || (offer.bonus ?? 0) < 0 ||
      ![offer.clauseValue ?? 0, offer.variable ?? 0].every(Number.isFinite) || !Array.isArray(offer.clauses ?? []) ||
      (offer.bonus || 0) > Math.round((career.market.talks[driverId]?.ask || askingTerms(career, driver)).salary * N.bonusLimit))
    return { status: "error" };
  const previous = career.market.talks[driverId];
  if (previous?.agreed) return { status: "accepted", ask: previous.ask };
  if (previous?.walked) return { status: "walked", ask: previous.ask };
  const result = respondToOffer(career, driverId, offer, final);
  const terms = career.market.talks[driverId]?.agreed || result.counter || offer;
  if (result.ask) logPaddock(career, { topic: "offer", driverId, teamId: career.teamId, status: result.status,
    salary: terms.salary, years: terms.years, role: terms.role, seat: terms.seat, bonus: terms.bonus,
    bid: { salary: offer.salary, years: offer.years, role: offer.role, bonus: offer.bonus, seat: offer.seat, start: offer.start },
    reason: result.reason });
  return result;
};

const respondToOffer = (career, driverId, offer, final) => {
  const driver = career.world.drivers[driverId];
  if (!driver) return { status: "error" };
  const talks = career.market.talks[driverId] || { rounds: 0, walked: false, ask: askingTerms(career, driver) };
  career.market.talks[driverId] = talks;
  talks.askUntil = driver.contract?.until;
  talks.untilRound = career.round + N.validRounds;
  const ask = talks.ask;
  delete talks.revised;
  delete talks.counter;
  if (!ask.willing) {
    talks.walked = true;
    talks.untilRound = career.round + N.cooldown;
    return { status: ask.reason === "protected" ? "protected" : ask.reason === "precontract" ? "precontract" : "not-interested", ask };
  }

  const O = MARKET.offer;
  const { score, accept, reason } = assessOffer(career, driver, ask, offer, talks.rounds + Number(final));
  talks.rounds += 1;
  talks.last = { ...offer, score };

  if (accept) {
    talks.agreed = { ...offer };
    return { status: "accepted", ask, score };
  }
  if (final || talks.rounds >= ask.patience || score < O.reject) {
    talks.walked = final || talks.rounds >= ask.patience;
    if (talks.walked) talks.untilRound = career.round + N.cooldown;
    return { status: talks.walked ? "walked" : "rejected", ask, score, reason };
  }
  // Meet in the middle, a little on their side.
  const counter = {
    ...offer,
    salary: roundMoney(Math.max(offer.salary, ask.salary * (O.counterBase + Math.max(0, O.accept - score) * O.counterSlope) - (offer.bonus || 0) / ask.years - (offer.variable || 0))),
    role: ROLE_SCORE[ask.role][offer.role] >= 1 ? offer.role : ask.role,
    years: ask.years,
    ...(offer.seat === "reserve" && driver.status === "grid" && { seat: "race" }),
  };
  const minimum = assessOffer(career, driver, ask, counter, talks.rounds).salary;
  counter.salary = Math.max(minimum || 0, counter.salary);
  talks.counter = counter;
  return { status: "counter", ask, counter, score, reason };
};

/** Turning his counter-offer down without another one costs a round, like a bid does. */
export const declineCounter = (career, driverId) => {
  const talks = career.market.talks[driverId];
  if (!talks || talks.walked || talks.agreed) return { error: "closed" };
  talks.rounds += 1;
  if (talks.rounds < talks.ask.patience) return { ok: true };
  breakTalks(career, driverId);
  return { walked: true };
};

/** The talks end here, whoever got up. He listens again after the same wait as always. */
export const breakTalks = (career, driverId) => {
  const talks = career.market.talks[driverId] || { rounds: 0, ask: askingTerms(career, career.world.drivers[driverId]) };
  delete talks.agreed;
  delete talks.counter;
  delete talks.bid;
  Object.assign(talks, { walked: true, untilRound: career.round + N.cooldown });
  career.market.talks[driverId] = talks;
};

/** Seats the player's team has for a given season. */
export const seatsFor = (career, season) => {
  const team = userTeam(career);
  const current = driversOf(career.world, team.id);
  if (season === "now") return { race: current.length, reserve: team.reserve ? 1 : 0 };
  // Whoever may extend his own contract keeps his seat until he decides.
  const staying = current.filter((driver) => driver.contract && (driver.contract.until > career.year || optionSide(career, driver) === "driver") && !career.market.leaving.includes(driver.id));
  const incoming = Object.values(career.market.signed).filter((deal) => deal.seat === "race").length;
  const reserve = career.world.drivers[team.reserve];
  const retained = reserve?.contract?.until > career.year && !career.market.leaving.includes(reserve.id);
  return { race: staying.length + incoming, reserve: Number(!!retained) + Object.values(career.market.signed).filter((deal) => deal.seat === "reserve").length };
};

/**
 * Close the deal. A "now" signing joins the team at once (replacing the driver
 * the player named, who is released); a "next" signing is held until the turn of
 * the season.
 */
export const signDriver = (career, driverId, { start = "next", seat = "race", replace = null } = {}) => {
  const driver = career.world.drivers[driverId];
  const talks = career.market.talks[driverId];
  if (!driver || !talks?.agreed) return { error: "no-deal" };
  const terms = talks.agreed;
  const team = userTeam(career);
  const status = marketStatusOf(career, driver);
  const fee = status === "contracted" ? buyoutFee(career, driver) : 0;
  if (status === "precontract") return { error: "precontract" };
  if (career.market.signed[driverId]) return { error: "signed" };
  if ((terms.start && terms.start !== start) || (terms.seat && terms.seat !== seat) ||
      !["now","next"].includes(start) || !["race","reserve"].includes(seat) ||
      (terms.replace && start === "now" && seat === "race" && terms.replace !== replace))
    return { error: "terms" };
  if (status === "retired" || (status === "contracted" && isProtected(career.world, driverId))) return { error: "no-deal" };
  if (start === "now" && (["contracted", "expiring", "own"].includes(status) || ["offseason", "review"].includes(career.phase))) return { error: "not-now" };
  if (status !== "own" && eligibleYear(career, driver) > career.year + Number(start === "next")) return { error: "early" };
  const futureSeat = status === "own" ? (driver.status === "reserve" ? "reserve" : "race") : seat;
  const outgoing = status === "own" ? driverId : start === "now" ? (seat === "reserve" ? team.reserve : replace || team.drivers[1]) : null;
  const holder = career.world.drivers[outgoing];
  const held = (holder?.contract?.until > career.year || optionSide(career, holder) === "driver") && !career.market.leaving.includes(outgoing);
  const extendsIntoNextSeason = start === "next" || terms.years > 1 || status === "own";
  if (extendsIntoNextSeason && !held && seatsFor(career, "next")[futureSeat] >= (futureSeat === "race" ? 2 : 1)) return { error: "full" };
  const bonus = terms.bonus ?? 0;
  const clauses = terms.clauses?.length ? { clauses: terms.clauses } : {};
  const compensation = start === "now" && seat === "race" && team.drivers.length >= 2
    ? releaseCompensation(career, career.world.drivers[team.drivers.includes(replace) ? replace : team.drivers[team.drivers.length - 1]]) : 0;
  const upfront = fee + compensation + bonus;
  if (!Number.isFinite(upfront) || bonus < 0 || (upfront > 0 && career.finances.balance < upfront)) return { error: "money" };
  if (bonus > 0) {
    career.finances.balance -= bonus;
    ledger(career, -bonus, "signing-bonus", { driverId });
  }

  if (status === "own") {
    // A renewal runs from next season: `years` more seasons after this one.
    const { clauses: ended, ...kept } = driver.contract;
    driver.contract = { ...kept, until: career.year + terms.years, salary: terms.salary, role: terms.role, ...clauses };
    driver.morale = clamp(driver.morale + 8, 0, 100);
    career.market.leaving = career.market.leaving.filter((id) => id !== driverId);
    delete career.market.talks[driverId];
    recordSigning(career, driverId, driver.status === "reserve" ? "reserve" : "race", driver.contract.until, true);
    return { ok: true, renewed: true };
  }

  if (start === "now") {
    if (seat === "race") {
      const current = driversOf(career.world, team.id);
      if (current.length >= 2) {
        const out = current.find(d => d.id === replace) || current[current.length - 1];
        career.finances.balance -= compensation;
        ledger(career, -compensation, "release");
        releaseDriver(career.world, out);
      }
      signForTeam(career.world, driver, team, { year: career.year, until: career.year + terms.years - 1, salary: terms.salary, role: terms.role });
    } else {
      if (team.reserve) releaseDriver(career.world, career.world.drivers[team.reserve]);
      Object.values(career.world.teams).forEach((other) => {
        if (other.reserve === driver.id) other.reserve = null;
      });
      driver.status = "reserve";
      driver.teamId = team.id;
      driver.contract = { teamId: team.id, until: career.year + terms.years - 1, salary: terms.salary, role: "second" };
      team.reserve = driver.id;
    }
    Object.assign(driver.contract, clauses);
    closeUnavailable(career); // the one who left is on the market now
    driver.morale = 75;
    delete career.market.talks[driverId];
    recordSigning(career, driverId, seat, driver.contract.until);
    return { ok: true };
  }

  if (fee > 0) {
    career.finances.balance -= fee;
    ledger(career, -fee, "buyout");
  }
  career.market.signed[driverId] = { driverId, salary: terms.salary, years: terms.years, role: terms.role, seat, fee, ...clauses };
  if (bonus) career.market.signed[driverId].bonus = bonus;
  recordSigning(career, driverId, seat, career.year + terms.years);
  delete career.market.talks[driverId];
  return { ok: true, fee };
};

/** What it costs to let a driver go before their contract ends. */
export const releaseCompensation = (career, driver) => {
  if (!driver?.contract) return 0;
  const remainingRaces = Math.max(0, career.world.races.length - career.round);
  const thisYear = (driver.contract.salary * remainingRaces) / Math.max(1, career.world.races.length);
  const later = Math.max(0, driver.contract.until - career.year) * driver.contract.salary;
  return roundMoney(thisYear * 0.5 + later * 0.3);
};

/** Let one of your drivers go at the end of the season (or now, paying for it). */
export const releaseOwnDriver = (career, driverId, { now = false } = {}) => {
  const driver = career.world.drivers[driverId];
  if (!driver || driver.contract?.teamId !== career.teamId) return { error: "not-own" };
  if (!now) {
    if (!career.market.leaving.includes(driverId)) career.market.leaving.push(driverId);
    return { ok: true };
  }
  const team = userTeam(career);
  if (team.drivers.includes(driverId) && !team.reserve && !replacementsFor(career, driverId).length) {
    return { error: "no-replacement" };
  }
  const compensation = releaseCompensation(career, driver);
  career.finances.balance -= compensation;
  ledger(career, -compensation, "release");
  const wasRacing = team.drivers.includes(driverId);
  releaseDriver(career.world, driver);
  closeUnavailable(career);
  if (wasRacing) promoteReserve(career, driverId);
  return { ok: true, compensation };
};

/** Who could take an empty race seat today, best first. Never the one who has just been let go (DF-1). */
const replacementsFor = (career, except = null) => Object.values(career.world.drivers)
  .filter((driver) => driver.id !== except && (driver.status === "free" || driver.status === "junior") && eligibleYear(career, driver) <= career.year
    && !career.market.precontracts?.[driver.id] && !career.market.signed[driver.id])
  .sort((a, b) => b.rating - a.rating);

/** An empty race seat goes to the reserve, or to the best driver nobody has signed. */
export const promoteReserve = (career, except = null) => {
  const team = userTeam(career);
  while (team.drivers.length < 2) {
    const reserve = team.reserve ? career.world.drivers[team.reserve] : null;
    const pick = reserve || replacementsFor(career, except)[0];
    if (!pick) break;
    team.reserve = reserve ? null : team.reserve;
    signForTeam(career.world, pick, team, {
      year: career.year,
      until: pick.contract?.until ?? career.year,
      salary: pick.contract?.salary ?? driverSalary(pick.rating, team.prestige, career.year) * 0.6,
      role: "second",
    });
  }
};

/** Swap the reserve into a race seat for the rest of the season. */
export const swapWithReserve = (career, driverId) => {
  const team = userTeam(career);
  const reserve = team.reserve ? career.world.drivers[team.reserve] : null;
  const out = career.world.drivers[driverId];
  if (!reserve || !out || !team.drivers.includes(driverId)) return { error: "no-reserve" };
  team.drivers = team.drivers.map((id) => (id === driverId ? reserve.id : id));
  team.reserve = out.id;
  reserve.status = "grid";
  out.status = "reserve";
  out.morale = clamp(out.morale - 12, 0, 100);
  return { ok: true };
};

export const setRole = (career, driverId, role) => {
  const driver = career.world.drivers[driverId];
  if (!driver || driver.contract?.teamId !== career.teamId || !ROLES.includes(role)) return career;
  const previous = driver.contract.role;
  driver.contract.role = role;
  const mates = driversOf(career.world, career.teamId).filter((mate) => mate.id !== driverId);
  if (role === "first") mates.forEach((mate) => {
    if (mate.contract.role === "first") mate.contract.role = "second";
    mate.morale = clamp(mate.morale - 6, 0, 100);
  });
  if (role === "second" && previous !== "second") driver.morale = clamp(driver.morale - 10, 0, 100);
  if (role !== "second" && previous === "second") driver.morale = clamp(driver.morale + 8, 0, 100);
  return career;
};

// ------------------------------------------------------------------ staff

export const STAFF_ROLES = STAFF_POSTS;

/** The middle rating of the people a team of this prestige starts with. */
export const startingStaffRating = ({ prestige, headquarters = 0 }) => 48 + prestige * 34 + headquarters;

/**
 * The people the team starts with: whoever really held each post that season (RF-STF-01) and, where no source says, an
 * invented person as good as the team's money could buy. A team of your own has no history: everybody is invented.
 */
export const startingStaff = ({ prestige, year, seed, headquarters = 0, teamId = null }) => {
  const stream = substream(seed, "staff", year);
  const staff = {};
  // The aerodynamicist is drawn last, so the others are the same people they were before the post existed.
  [...STAFF_ROLES.filter((role) => role !== "aero"), "aero"].filter((role) => postsFor(year).includes(role)).forEach((role) => {
    const person = inventPerson(stream);
    const rating = clamp(Math.round(startingStaffRating({ prestige, headquarters }) + stream.normal(0, 5)), 35, 92);
    const age = stream.int(34, 58);
    const known = teamId && incumbentOf(teamId, year, role);
    staff[role] = known
      ? { id: known.id, role, name: known.name, nat: known.nat, rating: known.rating, doubt: known.doubt, age: known.age, salary: staffSalary(known.rating, year), real: true }
      : { id: `${role}-${year}-0`, role, ...person, rating, age, salary: staffSalary(rating, year), real: false };
  });
  return staff;
};

/** Candidates for a role this season. Better people go to better teams. */
export const staffCandidates = (career, role, count = 5) => {
  const team = userTeam(career);
  const stream = substream(career.seed, "candidates", career.year, role, career.market.staffRefresh || 0);
  const ceiling = 70 + team.prestige * 24 + (career.reputation - 40) * 0.15;
  return Array.from({ length: count }, (_, index) => {
    const person = inventPerson(stream);
    const rating = clamp(Math.round(stream.normal(60, 11)), 38, Math.round(clamp(ceiling, 70, 96)));
    return { id: `${role}-${career.year}-${career.market.staffRefresh || 0}-${index}`, role, ...person, rating, age: stream.int(31, 62), salary: roundMoney(staffSalary(rating, career.year) * 1.1) };
  }).sort((a, b) => b.rating - a.rating);
};

export const hireStaff = (career, candidate) => {
  const current = career.staff[candidate.role];
  const severance = current ? roundMoney(current.salary * 0.5) : 0;
  if (career.finances.balance < severance) return { error: "money" };
  career.finances.balance -= severance;
  if (severance) ledger(career, -severance, "severance");
  career.staff[candidate.role] = { ...candidate };
  career.market.staffRefresh = (career.market.staffRefresh || 0) + 1;
  return { ok: true, severance };
};

// ---------------------------------------------------------------- ledger

/**
 * Record a movement the caller has already applied to the balance. Thin
 * wrapper over engine/finance/ledger (RF-FIN-01): the old kind is mapped to a
 * budget category (data/balance/finance.json `legacyKinds`) and the row becomes
 * an auditable transaction; `extra` goes to `meta`.
 */
export const ledger = (career, amount, kind, extra = {}) => legacyLedger(career, amount, kind, extra);

/** How fast the car is, against the field, as a share: 1 = the best car. */
export const competitiveness = (career, teamId) => carRankScore(career, teamId);

export const carRankOf = (career, teamId) => teamsByPace(career.world).findIndex((team) => team.id === teamId) + 1;

export const userCarRating = (career) => carRatingOf(userTeam(career).car);

export const scaledMoney = (amount, year) => roundMoney(amount * moneyScale(year));

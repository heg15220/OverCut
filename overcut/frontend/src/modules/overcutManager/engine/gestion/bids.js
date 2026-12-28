/**
 * The rival who bids for the driver you are talking to (GESTION-VIVA §7.1; RF-STF-04, RF-CAR-05). It lives in
 * `market.talks[id].bid`, next to the offer it answers. The agent says it and waits one step: match it, change the argument
 * with the role or the clauses, or let him go. In strict mode only the team that really took him the next year bids.
 */

import { clamp, substream } from "../../../overcutTrayectoria/engine/rng";
import paddock from "../../data/balance/paddock.json";
import { driverSalary, roundMoney } from "../economy";
import { addInbox } from "../inbox";
import { advanceNegotiations, currentAsk, marketStatusOf } from "../market";
import { MARKET, careerDesirability } from "../marketAI";
import { contenders } from "../marketIntelligence";
import { realWorldFor } from "../seasonMarket";
import { nowTick } from "./clock";
import { closeDeal, dealsOf } from "./deals";

const B = MARKET.bid;

/** Its seats for next year that are not given yet. */
const vacanciesOf = (career, team) => 2 - team.drivers.filter((id) => (career.world.drivers[id]?.contract?.until ?? 0) > career.year).length
  - Object.values(career.market.precontracts || {}).filter((deal) => deal.teamId === team.id).length;

const bidderFor = (career, context, driver) => {
  let id = null;
  const real = career.mode !== "free" && context ? realWorldFor(context, career.year + 1, career.seed) : null;
  if (real) {
    if (career.round / Math.ceil(career.world.races.length * MARKET.openShare) < paddock.market.late) return null;
    id = Object.values(real.teams).find((team) => team.drivers.includes(driver.id))?.id ?? null;
  } else id = contenders(career, driver.id).find((lead) => lead.stage === "talks")?.teamId ?? null;
  const team = career.world.teams[id];
  return team && id !== career.teamId && !team.partial && (id === driver.teamId || vacanciesOf(career, team) > 0) ? team : null;
};

const openBid = (career, context, driver, talks) => {
  if (!["free", "junior", "reserve", "expiring", "own"].includes(marketStatusOf(career, driver)) || driver.contract?.until > career.year) return;
  const team = bidderFor(career, context, driver);
  if (!team) return;
  const stream = substream(career.seed, "rival-bid", career.year, driver.id);
  const purse = driverSalary(driver.rating, team.prestige, career.year) * B.purse;
  const salary = roundMoney(Math.min(purse, talks.ask.salary * stream.range(...B.raise)));
  if (salary <= talks.ask.salary) return;
  talks.bid = { teamId: team.id, salary, until: nowTick(career) + B.wait, state: "live" };
  // His offer still stands while he waits, but at the new price.
  talks.untilRound = Math.max(talks.untilRound, career.round + B.wait);
  addInbox(career, { kind: "rival-bid", driverId: driver.id, teamId: team.id, salary });
};

/** The step is over and nobody signed: the rival gets him, or thinks better of it. */
const resolveBid = (career, driver, talks) => {
  const { teamId } = talks.bid;
  const appeal = careerDesirability(career);
  const { base, pull, min, max } = B.win;
  const wins = career.mode !== "free" || substream(career.seed, "rival-bid", career.year, driver.id, "end").chance(clamp(base + pull * ((appeal[teamId] ?? 0) - (appeal[career.teamId] ?? 0)), min, max));
  if (!wins || (teamId !== driver.teamId && vacanciesOf(career, career.world.teams[teamId]) <= 0)) {
    talks.bid.state = "withdrawn";
    return;
  }
  if (teamId === driver.teamId && driver.contract) {
    driver.contract = { ...driver.contract, until: career.year + 1 };
    addInbox(career, { kind: "talks-closed", driverId: driver.id, rival: career.world.teams[teamId].name });
    delete career.market.talks[driver.id];
    return;
  }
  career.market.precontracts = { ...career.market.precontracts, [driver.id]: { teamId, until: career.year + 1 } };
  career.market.poached = { ...career.market.poached, [driver.id]: teamId };
};

/** After each race, until the rivals' market opens: from then on their seats are already decided. */
export const rivalBids = (career, context = null) => {
  if (career.spectator || career.market.ai) return;
  Object.entries(career.market.talks).forEach(([id, talks]) => {
    const driver = career.world.drivers[id];
    if (!driver || talks.walked || talks.agreed || !talks.last || !talks.ask?.willing) return;
    if (!talks.bid) openBid(career, context, driver, talks);
    else if (talks.bid.state === "live" && talks.bid.until <= nowTick(career)) resolveBid(career, driver, talks);
    if (career.market.talks[id]) talks.ask = currentAsk(career, driver, talks);
  });
  // What no longer stands is taken off the table, and whoever has signed elsewhere is gone from it.
  advanceNegotiations(career);
  dealsOf(career).filter((deal) => deal.type === "driver_deal" && (career.market.precontracts?.[deal.subject] || (career.world.drivers[deal.subject]?.contract?.until > career.year && !career.market.talks[deal.subject] && deal.tally.bid)))
    .forEach((deal) => closeDeal(career, deal.id, "broken", "rivals"));
  dealsOf(career).filter((deal) => deal.type === "driver_deal").forEach((deal) => {
    if (career.market.talks[deal.subject]?.bid) deal.tally.bid = 1;
  });
};

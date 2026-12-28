/**
 * The table of another team (GESTION-VIVA §7.1, §8.2 `rival_deal`; RF-STF-04, RF-FIN-01, RF-HIS-00): the price of a driver
 * under contract, or of letting an engineer who has already signed with you leave now. `subject` is { kind, id }.
 *
 * The price of a driver binds nobody: it is kept in `market.buyouts` and paid when he signs (market.js `buyoutFee`).
 */

import tables from "../../../data/balance/tables.json";
import { roundMoney } from "../../economy";
import { listFee, marketStatusOf } from "../../market";
import { isProtected } from "../../marketAI";
import { reaction, requiredOf } from "../acts";
import { nowTick } from "../clock";
import { fact } from "../dialogue/chatFacts";
import { refId } from "../dialogue/contract";
import { castable } from "../relations";
import { findDeal } from "../deals";
import { staffArrivals, ticksToWeeks } from "../staffMarket";

const R = tables.rival;

/** What is on sale, or null when there is nothing to talk about any more. */
export const businessOf = (career, actor, subject) => {
  const teamId = refId(actor);
  if (!career.world.teams[teamId] || teamId === career.teamId || career.customSeason) return null;
  if (subject?.kind === "driver") {
    const driver = career.world.drivers[subject.id];
    if (!driver || driver.contract?.teamId !== teamId || marketStatusOf(career, driver) !== "contracted" || career.market.signed[driver.id] || isProtected(career.world, driver.id) || !castable(career, `driver:${driver.id}`)) return null;
    const list = listFee(career, driver);
    return list > 0 ? { kind: "driver", id: driver.id, ref: `driver:${driver.id}`, list, limits: R.driver, driver } : null;
  }
  if (subject?.kind === "staff") {
    const move = career.gestion.staff.moves.find((entry) => entry.person.id === subject.id && entry.from === teamId && entry.due > nowTick(career));
    return move ? { kind: "staff", id: subject.id, ref: `staff:${subject.id}`, list: move.person.salary, limits: R.staff, move } : null;
  }
  return null;
};
const ofConv = (career, conv) => businessOf(career, conv.actor, conv.subject);
const dealOf = (career, conv) => career.gestion.deals[conv.dealId];

const aboutFact = (career, business) => (business.kind === "driver" ? fact("contract_end", { year: business.driver.contract.until }) : fact("notice_period", { weeks: ticksToWeeks(career, business.move) }));
const facts = (career, conv) => {
  const business = ofConv(career, conv);
  return business ? [aboutFact(career, business)] : [];
};
const say = (act, reason, conv, list = []) => reaction(act, reason, conv.actor, { facts: list, required: requiredOf(list), answers: list.map((entry) => entry.id) });

export const rivalDeal = {
  type: "rival_deal",
  family: "rival",
  issues: { amount: { kind: "money" } },
  closed: (career, { actor, subject }) => (businessOf(career, actor, subject) ? null : "closed"),
  clauses: () => [],
  weights: () => ({ amount: 1 }),
  open: (career, { actor, subject }) => {
    const { list, limits } = businessOf(career, actor, subject);
    const prestige = career.world.teams[refId(actor)].prestige ?? 0.4;
    return { hidden: { need: R.need * Math.max(0, 1 - prestige), issues: { amount: { kind: "money", min: roundMoney(list * limits[0]), max: roundMoney(list * limits[1]) } } }, mine: null };
  },
  legal: (career, conv, { table, askActs }) => [...table().filter((entry) => entry.act !== "ask"), ...askActs({ free: true, topics: ["price", conv.subject.kind === "driver" ? "driver" : "staff"] })],
  facts,
  answersTo: (career, conv) => [aboutFact(career, ofConv(career, conv))],
  /** Saying that you are talking to another team is true when you are. */
  backs: (career, deal, target) => Boolean(findDeal(career, "rival_deal", target)),
  commit: (career, deal, { amount }) => {
    const business = businessOf(career, deal.actor, deal.subject);
    if (!business) return { error: "closed" };
    if (business.kind === "driver") {
      career.market.buyouts = { ...career.market.buyouts, [business.id]: { teamId: refId(deal.actor), fee: amount, until: nowTick(career) + R.validTicks } };
      return { ok: true };
    }
    if (career.finances.balance < amount) return { error: "money" };
    business.move.due = nowTick(career);
    staffArrivals(career);
    return { ok: true, txs: [{ amount: -amount, category: "salaries", kind: "buyout", countsForCap: false, meta: { person: business.id } }] };
  },
  sheet: (career, deal, { amount = 0 }) => {
    const business = businessOf(career, deal.actor, deal.subject);
    if (!business) return [];
    const row = (id, es, en, value, tone = null) => ({ id, label: { es, en }, value, ...(tone ? { tone } : {}) });
    const cash = career.finances.balance - amount;
    return [
      business.kind === "driver" ? row("list", "Sin negociar, su cláusula", "Without a deal, his release fee", business.list) : null,
      business.kind === "driver" ? row("saved", "Te ahorras", "You save", Math.max(0, business.list - amount)) : null,
      row("cash", business.kind === "driver" ? "Caja cuando el piloto firme" : "Caja tras pagar", business.kind === "driver" ? "Cash once the driver signs" : "Cash after paying", cash, cash < 0 ? "neg" : null),
    ].filter(Boolean);
  },
  opening: (career, conv) => {
    const business = ofConv(career, conv);
    return say("open", business.kind === "driver" ? "seat" : "notice", conv, [aboutFact(career, business)]);
  },
  react: (career, conv, act) => (act.act === "ask" && act.topic === "price"
    ? [reaction("inform", "price", conv.actor, { moved: [{ issue: "amount", from: null, to: dealOf(career, conv).theirs.amount }], required: ["amount"] })] : []),
};

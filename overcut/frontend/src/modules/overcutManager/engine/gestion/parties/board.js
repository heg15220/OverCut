/**
 * The table of the board (GESTION-VIVA §7.3, §8.2 `board_mandate`; RF-FIN-04, RF-INB-04, RF-CAR-06). Two fictional voices:
 * one wants results and the other wants the money looked after. Each one answers for his half, so what convinces one may
 * cost with the other; the decision is one, by the weights of the table.
 */

import tables from "../../../data/balance/tables.json";
import { carRankOf } from "../../market";
import { reaction, requiredOf } from "../acts";
import { racesLeft, roundsRun } from "../clock";
import { promiseWorth } from "../deals";
import { fact } from "../dialogue/chatFacts";
import { boardRef, canSitDown, mandateIssues, mandateWindow, signMandate, targetNow, voicesOf } from "../mandate";
import { promiseError } from "../obligations";

const B = tables.board;
const dealOf = (career, conv) => career.gestion.deals[conv.dealId];
const cashShare = (career) => career.finances.balance / Math.max(1, career.finances.seasonIncome || 1);

const targetFact = (career, conv) => fact("mandate_target", { position: dealOf(career, conv)?.theirs?.position ?? targetNow(career) });
const timeFact = (career) => fact("deadline_near", { races_left: racesLeft(career) });
const carFact = (career) => fact("car_rank", { position: carRankOf(career, career.teamId) });
const facts = (career, conv) => [targetFact(career, conv), timeFact(career), carFact(career)];

const say = (act, reason, speaker, list = [], extra = {}) => reaction(act, reason, speaker, { facts: list, required: requiredOf(list), answers: list.map((entry) => entry.id), ...extra });
const move = (act, reason, speaker, entry, extra = {}) => reaction(act, reason, speaker, { moved: [entry], required: [entry.issue], ...extra });

const reserveBond = (career, actor, share) => ({ kind: "reserveMin", to: actor, cond: { measure: "cashAbove", op: ">=", value: share, subject: null, window: { kind: "until", round: career.world.races.length } } });

const settle = (career, conv, terms) => {
  if (!terms.clauses?.length) return { terms };
  const last = career.world.races.length;
  const defaults = { reserve: { share: B.reserveShare }, review: { round: Math.min(last, Math.max(roundsRun(career) + 1, Math.ceil(last * B.midShare))) } };
  const clauses = terms.clauses.map(({ id, params }) => ({ id, params: { ...defaults[id], ...params } }));
  for (const { id, params } of clauses) {
    if (id === "review" && !(params.round > roundsRun(career) && params.round <= last)) return { error: "invalid" };
    if (id === "reserve") {
      if (!(params.share > 0)) return { error: "invalid" };
      if (cashShare(career) < params.share) return { error: "money" };
      const error = promiseError(career, reserveBond(career, conv.actor, params.share));
      if (error) return { error };
    }
  }
  return { terms: { ...terms, clauses } };
};

/** Each voice on his own half of the offer. */
const voices = (career, result) => {
  const [sport, money] = voicesOf(career);
  const moved = Object.fromEntries((result.moved || []).map((entry) => [entry.issue, entry]));
  switch (result.kind) {
    case "accept": return [say("accept", "satisfied", sport, [], { outcome: "agreed", stance: 2 }), say("thank", "reserve", money)];
    case "counter": return [
      moved.position ? move("counter", "target", sport, moved.position, { outcome: "open" }) : say("inform", "satisfied", sport, [], { outcome: "open" }),
      moved.amount ? move("counter", "money", money, moved.amount) : say("inform", "reserve", money),
    ];
    case "warn": return [say("warn", "insult", sport, [], { outcome: "open" })];
    case "leave": return [say("leave", result.reason === "insult" ? "insult" : "patience", sport, [], { outcome: "broken", stance: -2 })];
    case "wait": return [say("wait", "patience", sport, [], { outcome: "open" })];
    default: return [say("refuse", result.reason === "money" ? "money" : "window", money, [], { outcome: "open" })];
  }
};

export const boardMandate = {
  type: "board_mandate",
  family: "board",
  issues: { position: { kind: "position" }, amount: { kind: "money" } },
  closed: (career, { actor }) => (career.customSeason || actor !== boardRef(career) ? "closed" : null),
  window: (career) => canSitDown(career),
  weights: () => B.weights,
  open: (career) => {
    const issues = mandateIssues(career);
    const { min, max } = issues.amount;
    return {
      hidden: { issues: { ...issues, clauses: { kind: "clauses", worth: Object.fromEntries(Object.entries(B.worth).map(([id, worth]) => [id, promiseWorth(career, worth)])) } } },
      mine: null, theirs: { position: Math.max(issues.position.min, targetNow(career) - B.ask.places), amount: Math.round(min + (max - min) * B.ask.money) },
      until: career.gestion.clock.tick + mandateWindow(career).left,
    };
  },
  legal: (career, conv, { table, askActs }) => [...table().filter((entry) => !["ask", "cite_rival"].includes(entry.act)), ...askActs({ free: true })],
  facts,
  settle,
  commit: (career, deal, terms) => {
    signMandate(career, terms);
    const share = terms.clauses?.find((clause) => clause.id === "reserve")?.params.share;
    return { ok: true, txs: terms.amount ? [{ amount: terms.amount, category: "other", kind: "investment" }] : [], obligations: share ? [reserveBond(career, deal.actor, share)] : [] };
  },
  sheet: (career, deal, { amount = 0, position }) => {
    const row = (id, es, en, value) => ({ id, label: { es, en }, value });
    return position ? [row("now", "Dinero extra al firmar", "Extra money on signing", amount), row("cash", "Caja tras firmar", "Cash after signing", career.finances.balance + amount)] : [];
  },
  opening: (career, conv) => say("open", "target", voicesOf(career)[0], [targetFact(career, conv)]),
  react: (career, conv, act, result) => {
    const [sport, money] = voicesOf(career);
    if (act.act !== "ask") return result ? voices(career, result) : [];
    switch (act.topic) {
      case "target": return [say("inform", "target", sport, [targetFact(career, conv)])];
      case "money": return [move("inform", "money", money, { issue: "amount", from: null, to: dealOf(career, conv).theirs.amount ?? 0 })];
      case "patience": return [say("inform", "patience", sport, [timeFact(career)])];
      default: return [say("inform", "car", sport, [carFact(career)])];
    }
  },
};

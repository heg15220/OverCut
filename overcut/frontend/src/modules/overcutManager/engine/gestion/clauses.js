/**
 * The clauses of a driver's contract (GESTION-VIVA §7.1, 05 §4.3; RF-STF-04, RF-FIN-01): what each one is worth to him before
 * signing and what it does afterwards. The contract is the truth (`contract.clauses`); `gestion.clauses[ref]` holds this
 * season's conditions, built from it. Equal treatment and the next upgrade are promises, so they become obligations and
 * leave the contract. Every value is in data/balance/market.json (RNF-07).
 */

import { clamp } from "../../../overcutTrayectoria/engine/rng";
import { eraProfileFor } from "../../../overcutTrayectoria/engine/eras";
import { sponsorIncome } from "../economy";
import { postTransaction } from "../finance/ledger";
import { addInbox } from "../inbox";
import { carRankOf, currentAsk, optionSide, seatsFor, userTeam } from "../market";
import { MARKET, careerDesirability } from "../marketAI";
import balance from "../../data/balance/gestion.json";
import { roundsRun } from "./clock";
import { checkCondition } from "./conditions";
import { personAtTable, promiseWorth } from "./deals";
import { promise, promiseError } from "./obligations";
import { teamRowOf } from "./dialogue/chatFacts";

const C = MARKET.clauses;
const PROMISES = { equal_role: "roleEqual", next_upgrade: "nextUpgrade" };
const racesOf = (career) => career.world.races.length;
const refOf = (driverId) => `driver:${driverId}`;
const logistic = (value) => 1 / (1 + Math.exp(-value));

// ------------------------------------------------------------ what it is worth

/** Where the team is: the table if there is one, its pace if not. */
const rankOf = (career) => teamRowOf(career)?.position ?? carRankOf(career, career.teamId);

/** How likely he thinks the exit is to open: the team finishing behind the agreed position. */
const exitChance = (career, position) => logistic((rankOf(career) - position - 0.5) / C.exit.spread);

/** The chance of a point or a podium in one race. `optimism` in places: he trusts himself more than the team does. */
const resultChance = (career, result, optimism = 0) => {
  const era = eraProfileFor(career.year);
  const places = result === "podium" ? 3 : era.points.length;
  const expected = 2 * carRankOf(career, career.teamId) - 0.5 - optimism;
  return logistic((places + 0.5 - expected) / C.perResult.spread) * (era.finishRate ?? 1);
};

const perResultOf = (terms) => terms.clauses?.find((clause) => clause.id === "per_result")?.params || null;

/** A bonus per result over a season: what the team expects to pay, and the most it can cost. */
export const variableCost = (career, terms) => {
  const params = perResultOf(terms);
  if (!params?.amount) return { expected: 0, worst: 0 };
  return { expected: Math.round(racesOf(career) * params.amount * resultChance(career, params.result)), worst: racesOf(career) * params.amount };
};

const yearIncome = (career) => Math.max(career.finances.seasonIncome || 0, sponsorIncome(userTeam(career).prestige, career.year));
/** The biggest bonus per result allowed with this salary. */
export const maxPerResult = (career, salary) => Math.floor(Math.min(C.perResult.maxShare * salary, C.perResult.maxIncome * yearIncome(career)) / racesOf(career));

/**
 * What the clauses add for him: { clauseValue } goes to the score of assessOffer and { variable } to the pay of a year.
 * Nothing at all without clauses, so an offer without them is judged as it always was.
 */
export const clauseWorth = (career, driver, terms) => {
  if (!terms.clauses?.length) return {};
  const appeal = careerDesirability(career);
  const best = Math.max(0, ...Object.entries(appeal).filter(([id]) => id !== career.teamId).map(([, value]) => value));
  const value = terms.clauses.reduce((sum, { id, params }) => {
    switch (id) {
      // Leaving early is worth nothing in a contract of one season.
      case "performance_exit": return sum + (terms.years > 1 ? Math.min(C.exit.cap, (C.exit.weight * exitChance(career, params.position) * Math.max(0, best - (appeal[career.teamId] ?? 0))) / C.exit.gap) : 0);
      case "option": return sum + (params.side === "driver" ? C.option.weight : -C.option.weight);
      case "equal_role": return sum + (terms.role === "equal" ? promiseWorth(career, C.equalRole) : 0);
      case "next_upgrade": return sum + promiseWorth(career, C.nextUpgrade);
      default: return sum;
    }
  }, 0);
  const params = perResultOf(terms);
  const [bold, shy] = C.perResult.risk;
  const discount = params ? shy - (shy - bold) * personAtTable(career, refOf(driver.id)).boldness : 0;
  const pay = params ? racesOf(career) * params.amount * resultChance(career, params.result, C.perResult.optimism) * (1 - discount) : 0;
  return {
    clauseValue: Math.round(clamp(value, -balance.deal.clauseCap, balance.deal.clauseCap) * 1e4) / 1e4,
    ...(pay ? { variable: Math.round(Math.min(pay, C.perResult.maxShare * terms.salary)) } : {}),
  };
};

// ------------------------------------------------------------ writing one down

const roundDown = (value) => {
  const size = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, value))) - 1);
  return Math.floor(value / size) * size;
};

/** What the interface needs to draw a clause: the value it proposes and its limits with this salary. */
export const clauseFields = (career, terms = {}) => {
  const max = roundDown(maxPerResult(career, terms.salary || 0));
  return {
    performance_exit: { position: { value: clamp(career.board?.expected || rankOf(career), 1, Object.keys(career.world.teams).length) }, round: { value: Math.max(1, Math.ceil(racesOf(career) * C.exit.roundShare)), all: true } },
    option: { side: { value: "driver" } },
    per_result: { result: { value: "point" }, amount: { value: roundDown(max * C.perResult.share), min: Math.min(max, 1000), max, step: Math.max(1, roundDown(max / 20)) } },
  };
};

/** The clauses with every parameter written down, so what is shown is what is signed; or why they cannot be. */
export const settleClauses = (career, driver, terms) => {
  if (!terms.clauses?.length) return { terms };
  const fields = clauseFields(career, terms);
  const clauses = terms.clauses.map(({ id, params }) => ({ id, params: { ...Object.fromEntries(Object.entries(fields[id] || {}).map(([key, field]) => [key, field.value])), ...params } }));
  for (const { id, params } of clauses) {
    if (id === "performance_exit" && !(params.position >= 1 && params.position <= Object.keys(career.world.teams).length && params.round >= 1 && params.round <= racesOf(career))) return { error: "invalid" };
    if (id === "per_result" && !(params.amount > 0)) return { error: "invalid" };
    if (id === "per_result" && params.amount > maxPerResult(career, terms.salary)) return { error: "variable" };
    if (id === "equal_role" && terms.role === "second") return { error: "conflict" };
    if (terms.seat === "reserve" && ["equal_role", "next_upgrade", "per_result"].includes(id)) return { error: "invalid" };
    if (PROMISES[id]) {
      const error = promiseError(career, { kind: PROMISES[id], to: refOf(driver.id) });
      if (error) return { error };
    }
  }
  return { terms: { ...terms, clauses } };
};

// ------------------------------------------------------------ alive

const RESULT = { point: { measure: "points", op: "!=", value: 0 }, podium: { measure: "podiums", op: ">=", value: 1 } };
const conditionOf = (driverId, { id, params }) => {
  const subject = refOf(driverId);
  switch (id) {
    case "performance_exit": return { measure: "constructorsPosition", op: "<=", value: params.position, subject: null, window: { kind: "until", round: params.round } };
    case "per_result": return { ...RESULT[params.result], subject, window: { kind: "race" } };
    // Whoever has the option may use it while nothing else has been signed for next year.
    case "option": return { measure: "seatHeld", op: "=", value: "next", subject, window: { kind: "season-end" } };
    default: return null;
  }
};

const isMine = (career, driver) => driver?.contract?.teamId === career.teamId;
const drop = (career, driver, id) => {
  const left = (driver.contract.clauses || []).filter((clause) => clause.id !== id);
  if (left.length) driver.contract.clauses = left;
  else delete driver.contract.clauses;
};

/** The promises of the contract are given now, and this season's conditions start from zero. */
export const startClauses = (career, driverId) => {
  const g = career.gestion;
  const driver = career.world.drivers[driverId];
  if (!g) return;
  delete g.clauses[refOf(driverId)];
  if (!isMine(career, driver) || !driver.contract.clauses?.length) return;
  driver.contract.clauses.filter((clause) => PROMISES[clause.id]).forEach((clause) => {
    promise(career, { kind: PROMISES[clause.id], to: refOf(driverId), src: "contract", ...(clause.id === "next_upgrade" ? { ticks: C.upgradeTicks } : {}) });
    drop(career, driver, clause.id);
  });
  if (!driver.contract.clauses?.length) return;
  g.clauses[refOf(driverId)] = driver.contract.clauses.map((clause) => ({ id: clause.id, cond: conditionOf(driverId, clause), paid: 0,
    // A round already gone this year counts from the next season on.
    state: clause.params.round <= roundsRun(career) ? "kept" : "active", ...(clause.params.amount ? { amount: clause.params.amount } : {}), params: { ...clause.params } }));
};

/** A new season: what was signed for it begins, and nobody who has left keeps anything. */
export const renewClauses = (career) => {
  Object.keys(career.gestion.clauses).filter((ref) => ref.startsWith("driver:")).forEach((ref) => delete career.gestion.clauses[ref]);
  Object.values(career.world.drivers).filter((driver) => isMine(career, driver) && driver.contract.clauses?.length).forEach((driver) => startClauses(career, driver.id));
};

const extend = (career, driver) => {
  driver.contract.until += 1;
  drop(career, driver, "option");
  const list = career.gestion?.clauses[refOf(driver.id)]?.filter((clause) => clause.id !== "option");
  if (list?.length) career.gestion.clauses[refOf(driver.id)] = list;
  else if (list) delete career.gestion.clauses[refOf(driver.id)];
};

/** Can the team use its optional year now? null, or why not. */
export const optionError = (career, driverId) => {
  const driver = career.world.drivers[driverId];
  if (!isMine(career, driver) || optionSide(career, driver) !== "team" || career.market.signed[driverId]) return "closed";
  if (career.ended || ["review", "offseason"].includes(career.phase)) return "window";
  return seatsFor(career, "next").race >= 2 && driver.status !== "reserve" ? "full" : null;
};
/** The team takes the optional year, on the same terms. */
export const takeTeamOption = (career, driverId) => {
  const error = optionError(career, driverId);
  if (error) return { error };
  extend(career, career.world.drivers[driverId]);
  career.market.leaving = career.market.leaving.filter((id) => id !== driverId);
  return { ok: true };
};

/** Before the rivals start signing, a driver with the option says whether he stays: only if he would not ask for more. */
const decideOption = (career, driver) => {
  const deciding = career.round + 1 >= Math.ceil(racesOf(career) * MARKET.openShare);
  if (!deciding || optionSide(career, driver) !== "driver" || career.market.signed[driver.id]) return;
  const ask = currentAsk(career, driver);
  const stays = ask.willing && !career.market.leaving.includes(driver.id) && driver.contract.salary >= ask.salary * C.option.keep;
  if (stays) extend(career, driver);
  else {
    drop(career, driver, "option");
    career.gestion.clauses[refOf(driver.id)] = (career.gestion.clauses[refOf(driver.id)] || []).filter((clause) => clause.id !== "option");
  }
  addInbox(career, { kind: "clause-option", driverId: driver.id, used: stays, year: career.year + 1 });
};

/** The team missed the agreed position: he goes if he no longer sees himself here. */
const decideExit = (career, driver, clause) => {
  clause.state = "open";
  if (driver.contract.until <= career.year) return;
  const leaves = currentAsk(career, driver).interest < C.exit.stay;
  if (leaves) {
    driver.contract.until = career.year;
    drop(career, driver, "performance_exit");
  }
  addInbox(career, { kind: "clause-exit", driverId: driver.id, used: leaves, position: clause.params.position, year: career.year });
};

/** After each Grand Prix: bonuses are paid, exits open and options are decided. */
export const clausesAfterRace = (career) => {
  let costs = 0;
  Object.entries(career.gestion.clauses).filter(([ref]) => ref.startsWith("driver:")).forEach(([ref, list]) => {
    const driver = career.world.drivers[ref.slice(7)];
    if (!isMine(career, driver)) {
      delete career.gestion.clauses[ref];
      return;
    }
    list.filter((clause) => clause.state === "active").forEach((clause) => {
      const { met } = clause.id === "option" ? { met: null } : checkCondition(career, clause.cond);
      if (clause.id === "per_result" && met) {
        clause.paid += clause.amount;
        costs += clause.amount;
        postTransaction(career, { amount: -clause.amount, category: "salaries", kind: "result-bonus", countsForCap: false, meta: { driverId: driver.id } });
      }
      if (clause.id === "performance_exit" && met === true) clause.state = "kept";
      if (clause.id === "performance_exit" && met === false) decideExit(career, driver, clause);
    });
    decideOption(career, driver);
    if (!career.gestion.clauses[ref]?.length) delete career.gestion.clauses[ref];
  });
  return { income: 0, costs };
};

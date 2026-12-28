/**
 * RF-STF-02/04, RF-INB-04, RF-HIS-00, RF-CAR-05, RNF-05/06/07/08, DF-1, DF-16 (GESTION-VIVA §7.1, §13 "personas"): a driver
 * is negotiated with from the first question to the signature, with clauses and a rival bid, and what was signed happens.
 */
import Ajv from "ajv";
import { fallbackBootstrap } from "../../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../../data/reference";
import driverLines from "../../../data/dialogue/driver.json";
import market from "../../../data/balance/market.json";
import pack2018 from "../../../data/seasons/2018.json";
import pack2019 from "../../../data/seasons/2019.json";
import linesSchema from "../../packs/schema/dialogue-lines.schema.json";
import marketSchema from "../../packs/schema/market.schema.json";
import { PHASES, closeWeekend, createCareer, createContext, openOffseason, simulateWeekend, startWeekend, unresolvedEvents } from "../../career";
import { resolveEvent } from "../../events";
import { startNextSeason } from "../../offseason";
import { auditFinances } from "../../finance";
import { transactions } from "../../finance/ledger";
import { advanceNegotiations, askingTerms, assessOffer, makeOffer, promoteReserve, releaseOwnDriver, seatsFor, userTeam } from "../../market";
import { userLocked } from "../../marketAI";
import { validateCareer } from "../../save";
import { actLine, rawText } from "../dialogue/templates";
import { legalActs, normalizeAct, openingOf, startConversation, submitAct } from "../acts";
import { rivalBids } from "../bids";
import { clauseWorth, clausesAfterRace, maxPerResult, optionError, renewClauses, settleClauses, startClauses, takeTeamOption, variableCost } from "../clauses";
import { tickOnce, raceKey } from "../clock";
import { viewDeal } from "../deals";
import { activeObligations } from "../obligations";
import { mattersOf } from "../matters";
import { checkLines, checkReactions, clone, eachLegalAct, isolate } from "../testkit";
import "../index";

const context = createContext(fallbackBootstrap, reference, { 2018: pack2018, 2019: pack2019 });
const base = createCareer(context, { year: 2018, teamId: "renault", mode: "strict", seed: "melbourne-renault" });
const free = createCareer(context, { year: 2018, teamId: "renault", mode: "free", seed: "melbourne-renault" });
const ALONSO = "fernando-alonso";
const ref = `driver:${ALONSO}`;
const fresh = (from = base) => clone(from);
const talk = (career, actor = ref) => startConversation(career, { type: "driver_deal", actor }).convId;
const askOf = (career, id = ALONSO) => askingTerms(career, career.world.drivers[id]);
const fair = (career, over = {}) => ({ salary: askOf(career).salary, years: askOf(career).years, role: "first", seat: "race", start: "next", bonus: 0, ...over });
const step = (career) => {
  career.round += 1;
  career.paddock.contacts = [];
  tickOnce(career, raceKey(career.year, career.round), () => {});
};
const ownId = (career, index = 0) => userTeam(career).drivers[index];

let restore = null;
beforeEach(() => { restore = isolate(); });
afterEach(() => restore());

describe("data", () => {
  it("balance and lines follow their schemas, in both languages (RNF-07, RNF-08)", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(marketSchema, market) || ajv.errors).toBe(true);
    expect(ajv.validate(linesSchema, driverLines) || ajv.errors).toBe(true);
  });
});

describe("an offer, a counter-offer and the signature", () => {
  it("goes from the question to the signed seat, and says every line", () => {
    const career = fresh();
    const convId = talk(career);
    const said = [];
    const play = (act) => {
      const answer = submitAct(career, convId, act);
      expect([act, answer.error]).toEqual([act, undefined]);
      expect(checkReactions(answer)).toEqual([]);
      expect(checkLines(career, convId, answer)).toEqual([]);
      said.push(`${answer[0].act}.${answer[0].reason}`);
      return answer[0];
    };
    expect(checkLines(career, convId, [openingOf(career, convId)])).toEqual([]);
    expect(viewDeal(career, Object.keys(career.gestion.deals)[0]).theirs).toBeNull();
    const asked = play({ act: "ask", topic: "terms" });
    expect(asked.facts[0].slots.salary).toBe(askOf(career).salary);
    const cash = career.finances.balance;
    expect(play({ act: "propose", terms: fair(career, { salary: Math.round(askOf(career).salary * 0.9) }) })).toMatchObject({ act: "counter", outcome: "open" });
    expect(mattersOf(career).some((entry) => entry.kind === "deal" && entry.from === ref)).toBe(true);
    // He says yes to his own figures and, only then, signs.
    const signed = play({ act: "accept" });
    expect(signed).toMatchObject({ act: "accept", reason: "satisfied", outcome: "agreed" });
    expect(career.market.signed[ALONSO]).toMatchObject({ seat: "race", role: "first" });
    expect(career.finances.balance).toBe(cash);
    expect(career.gestion.convs[convId].closed).not.toBeNull();
    expect(startConversation(career, { type: "driver_deal", actor: ref }).error).toBe("closed");
    expect(said[0]).toBe("inform.money");
  });

  it("an accepted offer waits for the signature, survives a save and fails without money", () => {
    const career = fresh();
    const convId = talk(career);
    const bonus = 100000;
    expect(submitAct(career, convId, { act: "propose", terms: fair(career, { salary: Math.round(askOf(career).salary * 1.2), bonus }) })[0]).toMatchObject({ act: "accept", reason: "timing", outcome: "open" });
    expect(career.market.signed[ALONSO]).toBeUndefined();
    expect(legalActs(career, convId).some((entry) => entry.act === "propose")).toBe(false);
    const loaded = validateCareer(JSON.parse(JSON.stringify(career)));
    const broke = clone(loaded);
    broke.finances.balance = 10;
    expect(submitAct(broke, convId, { act: "accept" })[0]).toMatchObject({ act: "refuse", reason: "money", outcome: "open" });
    expect(broke.market.talks[ALONSO].agreed).toBeTruthy();
    const cash = loaded.finances.balance;
    expect(submitAct(loaded, convId, { act: "accept" })[0].outcome).toBe("agreed");
    expect(loaded.finances.balance).toBe(cash - bonus);
    expect(auditFinances(loaded).ok).toBe(true);
  });

  it("every legal act answers with a line that fits, at every stage", () => {
    const stages = [
      (career) => talk(career),
      (career) => { const id = talk(career); submitAct(career, id, { act: "propose", terms: fair(career, { salary: Math.round(askOf(career).salary * 0.9) }) }); return id; },
      (career) => { const id = talk(career); submitAct(career, id, { act: "propose", terms: fair(career, { salary: Math.round(askOf(career).salary * 1.3) }) }); return id; },
      (career) => talk(career, `driver:${ownId(career)}`),
      (career) => { userTeam(career).car = Object.fromEntries(Object.entries(userTeam(career).car).map(([key, value]) => [key, typeof value === "number" ? value - 25 : value])); return talk(career, "driver:lewis-hamilton"); },
    ];
    const seen = new Set();
    stages.forEach((stage) => {
      const career = fresh();
      const convId = stage(career);
      expect(convId).toBeTruthy();
      expect(checkLines(career, convId, [openingOf(career, convId)])).toEqual([]);
      eachLegalAct(career, convId, { legalActs, submitAct }).forEach(({ act, answer, career: after, idle }) => {
        expect([act, answer.error]).toEqual([act, undefined]);
        expect([act, checkReactions(answer)]).toEqual([act, []]);
        if (!idle) expect([act, checkLines(after, convId, answer)]).toEqual([act, []]);
        seen.add(act.act);
      });
    });
    expect([...seen]).toEqual(expect.arrayContaining(["propose", "accept", "reject", "ultimatum", "walk", "ask"]));
  });

  it("does not show his figure before he says it, and a final offer ends it", () => {
    const career = fresh();
    const convId = talk(career);
    const propose = legalActs(career, convId).find((entry) => entry.act === "propose");
    expect(JSON.stringify(propose)).not.toContain(String(askOf(career).salary));
    expect(submitAct(career, convId, { act: "propose", terms: fair(career, { salary: Math.round(askOf(career).salary * 0.9) }) })[0].act).toBe("counter");
    expect(submitAct(career, convId, { act: "ultimatum", terms: fair(career, { salary: Math.round(askOf(career).salary * 0.7) }) })[0]).toMatchObject({ act: "leave", outcome: "broken" });
    expect(startConversation(career, { type: "driver_deal", actor: ref }).error).toBe("window");
  });

  it("breaking off ten times neither changes him nor improves the table", () => {
    const career = fresh();
    const first = askOf(career);
    for (let n = 0; n < 10; n += 1) {
      const convId = talk(career);
      expect(submitAct(career, convId, { act: "walk" })[0].outcome).toBe("broken");
      expect(career.market.talks[ALONSO].walked).toBe(true);
      // The wait passes without racing: only the talks move.
      career.market.talks[ALONSO].untilRound = career.round;
      advanceNegotiations(career);
      expect(career.market.talks[ALONSO]).toBeUndefined();
    }
    const last = askOf(career);
    expect(last.salary).toBeGreaterThanOrEqual(first.salary);
    expect(last.interest).toBeLessThanOrEqual(first.interest);
    expect(last.patience).toBeLessThanOrEqual(first.patience);
    expect(last.role).toBe(first.role);
  });
});

describe("clauses", () => {
  it("without them an offer is judged exactly as before, and each one moves it its own way", () => {
    const career = fresh();
    const driver = career.world.drivers[ALONSO];
    const ask = askOf(career);
    const offer = fair(career, { salary: Math.round(ask.salary * 0.9), years: 2 });
    expect(clauseWorth(career, driver, offer)).toEqual({});
    const score = (clauses, over = {}) => {
      const { terms, error } = settleClauses(career, driver, { ...offer, ...over, clauses });
      expect(error).toBeUndefined();
      return assessOffer(career, driver, ask, { ...terms, ...clauseWorth(career, driver, terms) }).score;
    };
    const plain = assessOffer(career, driver, ask, offer).score;
    expect(score([{ id: "option", params: { side: "driver" } }])).toBeCloseTo(plain + 0.05, 5);
    expect(score([{ id: "option", params: { side: "team" } }])).toBeCloseTo(plain - 0.05, 5);
    expect(score([{ id: "performance_exit", params: { position: 1, round: 12 } }])).toBeGreaterThan(plain);
    expect(score([{ id: "performance_exit", params: { position: 1, round: 12 } }])).toBeGreaterThan(score([{ id: "performance_exit", params: { position: 9, round: 12 } }]));
    expect(score([{ id: "per_result", params: {} }])).toBeGreaterThan(plain);
  });

  it("keeps the worst case under half the salary and refuses what contradicts itself", () => {
    const career = fresh();
    const driver = career.world.drivers[ALONSO];
    const offer = fair(career);
    const max = maxPerResult(career, offer.salary);
    expect(max * career.world.races.length).toBeLessThanOrEqual(offer.salary / 2);
    expect(settleClauses(career, driver, { ...offer, clauses: [{ id: "per_result", params: { result: "podium", amount: max + 1 } }] })).toEqual({ error: "variable" });
    expect(settleClauses(career, driver, { ...offer, role: "second", clauses: [{ id: "equal_role", params: {} }] }).error).toBe("conflict");
    const { expected, worst } = variableCost(career, settleClauses(career, driver, { ...offer, clauses: [{ id: "per_result", params: {} }] }).terms);
    expect(expected).toBeGreaterThan(0);
    expect(expected).toBeLessThan(worst);
  });

  it("the act carries every parameter, so what is read is what is signed; and nothing is out of its era", () => {
    const career = fresh();
    const convId = talk(career);
    const act = normalizeAct(career, convId, { act: "propose", terms: { ...fair(career), clauses: [{ id: "performance_exit", params: {} }, { id: "per_result", params: {} }] } });
    expect(act.terms.clauses.map((clause) => Object.keys(clause.params))).toEqual([["result", "amount"], ["position", "round"]].sort((a, b) => (a.includes("round") ? 1 : 0) - (b.includes("round") ? 1 : 0)));
    career.year = 1985;
    const { clauses } = legalActs(career, convId).find((entry) => entry.act === "propose")?.terms || { clauses: [] };
    expect(clauses).not.toContain("performance_exit");
  });

  const withClauses = (career, clauses, contract = {}) => {
    const driver = career.world.drivers[ownId(career)];
    driver.contract = { ...driver.contract, until: career.year, ...contract, clauses };
    startClauses(career, driver.id);
    return driver;
  };
  const race = (career, position) => {
    const id = ownId(career);
    career.season.results.push({ name: "Test", rows: [{ driverId: id, teamId: career.teamId, status: "finished", position, points: position <= 10 ? 1 : 0 }] });
  };

  it("pays a bonus when he scores, through the books, and not when he does not", () => {
    const career = fresh();
    withClauses(career, [{ id: "per_result", params: { result: "point", amount: 50000 } }]);
    const cash = career.finances.balance;
    race(career, 14);
    expect(clausesAfterRace(career)).toEqual({ income: 0, costs: 0 });
    race(career, 8);
    expect(clausesAfterRace(career)).toEqual({ income: 0, costs: 50000 });
    expect(career.finances.balance).toBe(cash - 50000);
    expect(transactions(career).filter((row) => row.kind === "result-bonus")).toHaveLength(1);
    expect(auditFinances(career).ok).toBe(true);
    // The clause survives a save as it was.
    const saved = JSON.stringify(career.gestion.clauses);
    expect(JSON.stringify(validateCareer(JSON.parse(JSON.stringify(career))).gestion.clauses)).toBe(saved);
  });

  it("the team's optional year is its own to take, and keeps him off the market", () => {
    const career = fresh();
    const driver = withClauses(career, [{ id: "option", params: { side: "team" } }]);
    expect(userLocked(career).has(driver.id)).toBe(true);
    expect(optionError(career, driver.id)).toBeNull();
    const convId = talk(career, `driver:${driver.id}`);
    expect(submitAct(career, convId, { act: "choose", option: "contract:extend" })[0]).toMatchObject({ act: "thank" });
    const line = actLine({ act: "choose", option: "contract:extend" });
    expect(rawText(line)).toContain("año opcional");
    expect(driver.contract.until).toBe(career.year + 1);
    expect(driver.contract.clauses).toBeUndefined();
    expect(takeTeamOption(career, driver.id)).toEqual({ error: "closed" });
  });

  it("the driver's optional year keeps his seat until he decides, once", () => {
    [[1e9, true], [1, false]].forEach(([salary, stays]) => {
      const career = fresh();
      const before = seatsFor(career, "next").race;
      const driver = withClauses(career, [{ id: "option", params: { side: "driver" } }], { salary });
      expect(seatsFor(career, "next").race).toBeGreaterThanOrEqual(before);
      clausesAfterRace(career);
      expect(driver.contract.until).toBe(career.year);
      career.round = Math.ceil(career.world.races.length * market.openShare) - 1;
      clausesAfterRace(career);
      expect([driver.contract.until, driver.contract.clauses]).toEqual([career.year + Number(stays), undefined]);
      expect(career.inbox[0]).toMatchObject({ kind: "clause-option", used: stays });
      clausesAfterRace(career);
      expect(career.inbox.filter((item) => item.kind === "clause-option")).toHaveLength(1);
    });
  });

  it("the exit opens only if the team misses the position, and only an unhappy driver takes it", () => {
    [[95, false], [0, true]].forEach(([morale, leaves]) => {
      const career = fresh();
      const driver = withClauses(career, [{ id: "performance_exit", params: { position: 1, round: 2 } }], { until: career.year + 2 });
      driver.morale = morale;
      Object.values(career.world.teams).filter((team) => team.id !== career.teamId).slice(0, 1).forEach((team) => {
        career.season.teams[team.id] = { teamId: team.id, points: 50, wins: 1, podiums: 1, best: 1 };
      });
      career.season.teams[career.teamId] = { teamId: career.teamId, points: 1, wins: 0, podiums: 0, best: 8 };
      race(career, 9);
      career.round = 0;
      clausesAfterRace(career);
      expect(career.inbox.some((item) => item.kind === "clause-exit")).toBe(false);
      race(career, 9);
      career.round = 2;
      clausesAfterRace(career);
      expect(career.inbox[0]).toMatchObject({ kind: "clause-exit", used: leaves });
      expect(driver.contract.until).toBe(leaves ? career.year : career.year + 2);
    });
  });

  it("promises in the contract become obligations when it starts", () => {
    const career = fresh();
    const driver = withClauses(career, [{ id: "equal_role", params: {} }, { id: "option", params: { side: "team" } }], { role: "equal", until: career.year + 1 });
    expect(activeObligations(career, `driver:${driver.id}`).map((entry) => entry.kind)).toEqual(["roleEqual"]);
    expect(driver.contract.clauses.map((clause) => clause.id)).toEqual(["option"]);
    renewClauses(career);
    expect(activeObligations(career, `driver:${driver.id}`)).toHaveLength(1);
  });
});

describe("a rival bids", () => {
  const late = (career) => { career.round = Math.ceil(career.world.races.length * market.openShare) - 2; };
  /** Next year's real team of somebody out of contract, from the pack. */
  const mover = (career) => Object.values(career.world.drivers).find((driver) => driver.status === "grid" && driver.teamId !== career.teamId && driver.contract?.until <= career.year && askOf(career, driver.id).willing);
  const opened = (career, driver) => {
    const convId = talk(career, `driver:${driver.id}`);
    const answer = submitAct(career, convId, { act: "propose", terms: { salary: Math.round(askOf(career, driver.id).salary * 0.85), years: 1, role: "first" } });
    expect(answer.error).toBeUndefined();
    return convId;
  };

  it("in free mode the team in talks with him raises the price, and he signs or it withdraws", () => {
    const career = fresh(free);
    late(career);
    const driver = mover(career);
    const rival = Object.values(career.world.teams).find((team) => team.id !== career.teamId && team.id !== driver.teamId && team.drivers.some((id) => career.world.drivers[id].contract.until <= career.year));
    career.paddock.teams[rival.id].lead = { driverId: driver.id, stage: "talks", since: 0 };
    const convId = opened(career, driver);
    const asked = career.market.talks[driver.id].ask.salary;
    rivalBids(career, context);
    const { bid, ask } = career.market.talks[driver.id];
    expect(bid).toMatchObject({ teamId: rival.id, state: "live" });
    expect(ask.salary).toBeGreaterThan(asked);
    expect(career.inbox.some((item) => item.kind === "rival-bid" && item.driverId === driver.id)).toBe(true);
    expect(openingOf(career, convId)).toMatchObject({ act: "open", reason: "rivals" });
    expect(checkLines(career, convId, [openingOf(career, convId)])).toEqual([]);
    // Matching it keeps him.
    const matched = clone(career);
    expect(submitAct(matched, convId, { act: "propose", terms: { salary: bid.salary * 2, years: ask.years, role: "first" } })[0]).toMatchObject({ act: "accept" });
    rivalBids(matched, context);
    expect(matched.market.talks[driver.id].agreed).toBeTruthy();
    // Doing nothing decides it one step later, and the same way every time.
    const outcomes = [1, 2].map(() => {
      const waited = clone(career);
      step(waited);
      rivalBids(waited, context);
      return waited.market.precontracts?.[driver.id]?.teamId || waited.market.talks[driver.id]?.bid?.state || "closed";
    });
    expect(outcomes[0]).toBe(outcomes[1]);
    expect([rival.id, "withdrawn", "closed"]).toContain(outcomes[0]);
  });

  it("in strict mode only the team that really had him bids, and it gets him", () => {
    const career = fresh();
    late(career);
      // Who really drove where when the next season began: some of them moved again during the year.
    const next = Object.fromEntries(pack2019.entries.filter((entry) => entry.round === 1).map((entry) => [entry.driverId, entry.teamId]));
    const seen = [];
    Object.values(career.world.drivers).filter((driver) => driver.status === "grid" && driver.teamId !== career.teamId && askOf(career, driver.id).willing).forEach((driver) => {
      const trial = clone(career);
      const target = trial.world.drivers[driver.id];
      target.contract.until = trial.year;
      opened(trial, target);
      rivalBids(trial, context);
      const bid = trial.market.talks[driver.id]?.bid;
      if (!bid) return;
      seen.push([driver.id, bid.teamId]);
      if (next[driver.id]) expect(bid.teamId).toBe(next[driver.id]);
      step(trial);
      rivalBids(trial, context);
      expect(trial.market.talks[driver.id]).toBeUndefined();
      expect(trial.market.precontracts?.[driver.id]?.teamId || target.contract.teamId).toBe(bid.teamId);
      expect(Object.values(trial.gestion.deals)).toHaveLength(0);
    });
    expect(seen.length).toBeGreaterThan(0);
  });
});

describe("the market", () => {
  it("letting a driver go does not sign him again (DF-1)", () => {
    const career = fresh();
    const id = ownId(career);
    userTeam(career).reserve = null;
    career.world.drivers[id].rating = 99;
    expect(releaseOwnDriver(career, id, { now: true }).ok).toBe(true);
    expect(userTeam(career).drivers).toHaveLength(2);
    expect(userTeam(career).drivers).not.toContain(id);
    promoteReserve(career);
    expect(career.world.drivers[id].teamId).toBeNull();
  });

  it("the form of the Market and the conversation share one table", () => {
    const career = fresh();
    makeOffer(career, ALONSO, { salary: Math.round(askOf(career).salary * 0.9), years: 1, role: "first", seat: "race", start: "next" });
    const convId = talk(career);
    const view = viewDeal(career, career.gestion.convs[convId].dealId);
    expect(view.theirs.salary).toBe(career.market.talks[ALONSO].counter.salary);
    expect(view.mine).not.toHaveProperty("score");
  });
});

describe("a whole season", () => {
  it("what is signed in spring is raced, paid and carried into the next year", () => {
    const career = fresh(free);
    career.world.races = career.world.races.slice(0, 6);
    const own = ownId(career);
    // The seat is renewed with a bonus and an exit; a free driver comes next year with an option of his.
    const sign = (id, terms) => {
      const convId = talk(career, `driver:${id}`);
      const offer = { ...askOf(career, id), clauses: terms.clauses };
      expect(submitAct(career, convId, { act: "propose", terms: { salary: Math.round(offer.salary * 1.25), years: 3, role: "equal", clauses: offer.clauses, ...terms } })[0].act).toBe("accept");
      expect(submitAct(career, convId, { act: "accept" })[0].outcome).toBe("agreed");
    };
    sign(own, { years: 3, clauses: [{ id: "per_result", params: { result: "point" } }, { id: "performance_exit", params: { position: 10, round: 5 } }] });
    sign("jenson-button", { seat: "race", start: "next", years: 1, clauses: [{ id: "option", params: { side: "driver" } }, { id: "equal_role", params: {} }] });
    const amount = career.gestion.clauses[`driver:${own}`].find((clause) => clause.id === "per_result").amount;
    while (career.phase !== PHASES.REVIEW && !career.ended) {
      startWeekend(career);
      simulateWeekend(career);
      closeWeekend(career, context);
      unresolvedEvents(career).forEach((item) => item.kind === "event" && resolveEvent(career, item.id, item.event.options[0]));
    }
    expect(career.ended).toBeFalsy();
    const scored = career.season.drivers[own].points.filter((points) => points > 0).length;
    expect(scored).toBeGreaterThan(0);
    expect(career.gestion.clauses[`driver:${own}`].find((clause) => clause.id === "per_result").paid).toBe(scored * amount);
    expect(auditFinances(career).ok).toBe(true);
    openOffseason(career);
    startNextSeason(context, career);
    const button = career.world.drivers["jenson-button"];
    expect(button.contract).toMatchObject({ teamId: career.teamId, until: career.year, clauses: [{ id: "option", params: { side: "driver" } }] });
    expect(activeObligations(career, "driver:jenson-button").map((entry) => entry.kind)).toEqual(["roleEqual"]);
    expect(career.gestion.clauses["driver:jenson-button"].map((clause) => clause.id)).toEqual(["option"]);
    expect(career.gestion.clauses[`driver:${own}`].every((clause) => clause.paid === 0)).toBe(true);
    expect(() => validateCareer(JSON.parse(JSON.stringify(career)))).not.toThrow();
  });
});

/**
 * RF-INB-05, RF-INB-06, RF-CAR-05, RF-HIS-00, RNF-05/06/07/08, DF-12 (GESTION-VIVA §7.5, §13 "mundo"): rumours come from what
 * the rivals really mean to do, they are as true as they look, and the press only tells what its source has.
 */
import Ajv from "ajv";
import { fallbackBootstrap } from "../../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../../data/reference";
import balance from "../../../data/balance/rumours.json";
import mediaLines from "../../../data/dialogue/media.json";
import pack2012 from "../../../data/seasons/2012.json";
import pack2013 from "../../../data/seasons/2013.json";
import pack2018 from "../../../data/seasons/2018.json";
import pack2019 from "../../../data/seasons/2019.json";
import linesSchema from "../../packs/schema/dialogue-lines.schema.json";
import rumoursSchema from "../../packs/schema/rumours.schema.json";
import { closeWeekend, createCareer, createContext, simulateWeekend, startWeekend } from "../../career";
import { MARKET, marketOpen } from "../../marketAI";
import { askingTerms, makeOffer } from "../../market";
import { validateCareer } from "../../save";
import { openSeasonMarket } from "../../seasonMarket";
import { renderLine, templateLine } from "../dialogue/templates";
import { legalActs, openingOf, startConversation, submitAct } from "../acts";
import { mattersOf } from "../matters";
import { ORDER } from "../dialogue/contract";
import { planOf, refreshIntents } from "../intents";
import { OUTLETS, appointmentOf, positionsFor, pressNewSeason, pressStep, skipPress, takePosition } from "../press";
import { hooksOf } from "../registry";
import { answerRumour, answersTo, claimHeadline, credence, isKnown, isOwn, isQuiet, liveRumours, rumourOf, rumoursStep, storyOf } from "../rumours";
import { sanitizeGestion } from "../state";
import { checkLines, checkReactions, clone, eachLegalAct } from "../testkit";
import "../index";

const context = createContext(fallbackBootstrap, reference, { 2012: pack2012, 2013: pack2013, 2018: pack2018, 2019: pack2019 });
const make = (seed, options = {}) => createCareer(context, { year: 2018, teamId: "renault", mode: "strict", seed, ...options });
const base = make("world");
const step = (career) => {
  const plan = planOf(career, context);
  refreshIntents(career, plan);
  rumoursStep(career, plan);
  return plan;
};
/** The calendar and the clock move together, one step for each race. */
const at = (career, round) => {
  career.round = round;
  career.gestion.clock.tick = round;
};
const opening = (career) => Math.ceil(career.world.races.length * MARKET.openShare);
/** A rumour about the house, told by the tabloids, as loud as asked. */
const plant = (career, claim, truth = "true", over = {}) => {
  const rumour = { id: `test-${claim.predicate}`, claim, truth, intentId: "", roots: [{ source: "tabloid", tick: 0 }], copies: 1, reach: 0.4, born: 0, state: "live", ...over };
  career.gestion.rumours.push(rumour);
  return rumour;
};
const HOME = "team:renault";
const mine = base.world.teams.renault.drivers;
const upgrade = { subject: HOME, predicate: "upgrade", object: null };

describe("the data (RNF-07, RNF-08)", () => {
  it("follow their schemas", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(rumoursSchema, balance) || ajv.errors).toBe(true);
    expect(ajv.validate(linesSchema, mediaLines) || ajv.errors).toBe(true);
  });
  it("every claim has its name and its headline in both languages", () => {
    ["signs", "renews", "leaves", "talks", "upgrade", "cuts"].forEach((predicate) => {
      const claim = ["upgrade", "cuts"].includes(predicate) ? { ...upgrade, predicate } : { subject: `driver:${mine[0]}`, predicate, object: HOME };
      ["es", "en"].forEach((lang) => expect(claimHeadline(base, claim, lang)).toMatch(/^[^{}]{12,}$/));
    });
  });
});

describe("rumours are as true as they look (RF-INB-05)", () => {
  const STAGES = ["rumour", "approach", "talks"];
  const sample = (mode) => {
    const stages = Object.fromEntries(STAGES.map((stage) => [stage, { n: 0, hits: 0 }]));
    const forecasts = [];
    [[2018, "renault"], [2018, "mclaren"], [2012, "sauber"], [2012, "ferrari"]].forEach(([year, teamId]) => {
      for (let seed = 0; seed < 45; seed += 1) {
        const career = make(`odds-${seed}`, { year, teamId, mode });
        const shown = [];
        for (let round = 0; round < opening(career); round += 1) {
          at(career, round);
          step(career);
          Object.entries(career.paddock.teams).forEach(([team, { lead }]) => lead && shown.push({ team, ...lead }));
          liveRumours(career).filter((rumour) => !isKnown(rumour) && !isOwn(career, rumour)).forEach((rumour) => forecasts.push({ claim: rumour.claim, p: credence(career, rumour) }));
        }
        at(career, opening(career));
        expect(marketOpen(career)).toBe(true);
        openSeasonMarket(context, career);
        const { precontracts } = career.market;
        const won = (team, id) => Number(precontracts[id]?.teamId === team);
        const seen = new Set();
        shown.forEach(({ team, driverId, stage }) => {
          const key = `${team}|${driverId}|${stage}`;
          if (seen.has(key)) return;
          seen.add(key);
          stages[stage].n += 1;
          stages[stage].hits += won(team, driverId);
        });
        forecasts.filter((entry) => entry.y === undefined).forEach((entry) => {
          const id = entry.claim.subject.slice(7);
          const team = entry.claim.object.slice(5);
          const stays = career.market.ai.renewals.includes(id) || (career.world.drivers[id].contract?.teamId === team && career.world.drivers[id].contract.until > career.year && !precontracts[id]);
          entry.y = entry.claim.predicate === "signs" ? won(team, id) : Number(stays === (entry.claim.predicate === "renews"));
        });
      }
    });
    const brier = forecasts.reduce((sum, { p, y }) => sum + (p - y) ** 2, 0) / forecasts.length;
    return { rates: Object.fromEntries(STAGES.map((stage) => [stage, stages[stage].hits / stages[stage].n])), counts: stages, brier, bins: [[0, 0.45], [0.45, 0.72], [0.72, 1.01]].map(([low, high]) => {
      const list = forecasts.filter(({ p }) => p >= low && p < high);
      return { n: list.length, said: list.reduce((sum, { p }) => sum + p, 0) / list.length, was: list.reduce((sum, { y }) => sum + y, 0) / list.length };
    }) };
  };
  it.each(["strict", "free"])("in %s mode, by phase and by word", (mode) => {
    const result = sample(mode);
    if (process.env.SHOW) process.stdout.write(`${mode} ${JSON.stringify(result, null, 1)}\n`);
    expect(result.rates.rumour).toBeGreaterThanOrEqual(0.25);
    expect(result.rates.rumour).toBeLessThanOrEqual(0.35);
    expect(result.rates.approach).toBeGreaterThanOrEqual(0.45);
    expect(result.rates.approach).toBeLessThanOrEqual(0.6);
    expect(result.rates.talks).toBeGreaterThanOrEqual(0.7);
    expect(result.rates.talks).toBeLessThanOrEqual(0.85);
    result.bins.forEach(({ said, was }) => expect(Math.abs(said - was)).toBeLessThanOrEqual(0.05));
    expect(result.brier).toBeLessThanOrEqual(0.18);
  });

  it("nobody tells the paddock who the wrong ones are: the claim, not its truth, is what the screens read", () => {
    const career = clone(base);
    const rumour = plant(career, { subject: `driver:${mine[0]}`, predicate: "leaves", object: HOME }, "true");
    const before = credence(career, rumour);
    rumour.truth = "error";
    expect(credence(career, rumour)).toBe(before);
  });
  it("copies add nothing, another source does, and a source that keeps quiet counts against it", () => {
    const career = clone(base);
    const rumour = plant(career, { subject: `driver:${mine[0]}`, predicate: "leaves", object: HOME });
    const before = credence(career, rumour);
    rumour.copies = 4;
    expect(credence(career, rumour)).toBe(before);
    const more = clone(rumour);
    more.roots.push({ source: "specialist", tick: 0 });
    expect(credence(career, more)).toBeGreaterThan(before);
  });
});

describe("nothing of the game moves with it (RF-CAR-05, RNF-05, RNF-06)", () => {
  it("strict mode: the same grid next year with the layer's stories or without them", () => {
    const quiet = make("same");
    quiet.gestion.rumours = [];
    const loud = make("same");
    for (let round = 0; round < opening(loud); round += 1) {
      at(loud, round);
      step(loud);
    }
    [quiet, loud].forEach((career) => {
      at(career, opening(career));
      openSeasonMarket(context, career);
    });
    expect(loud.market.precontracts).toEqual(quiet.market.precontracts);
    expect(loud.market.ai).toEqual(quiet.market.ai);
  });
  it("drawing up the plan changes nothing", () => {
    const career = make("pure");
    const before = JSON.stringify(career);
    planOf(career, context);
    expect(JSON.stringify(career)).toBe(before);
  });
  it("saving at every step gives the same bytes", () => {
    const one = make("bytes");
    let two = clone(one);
    for (let round = 1; round < 6; round += 1) {
      [one, two].forEach((career) => {
        at(career, round);
        hooksOf("afterMarket").forEach(({ fn }) => fn(career, context));
      });
      two = validateCareer(clone(two));
      sanitizeGestion(two);
      expect(JSON.stringify(two.gestion)).toBe(JSON.stringify(one.gestion));
    }
  });
  it("a real race step keeps the stories and offers what waits on the desk", () => {
    const career = make("race");
    startWeekend(career);
    simulateWeekend(career);
    closeWeekend(career, context);
    expect(Object.keys(career.gestion.intents).length).toBeGreaterThan(5);
    expect(mattersOf(career).every((entry) => entry.title.key && entry.open.section)).toBe(true);
  });
});

describe("RF-HIS-00", () => {
  it("in the days of a sensitive event nothing is born and nobody is called to the press", () => {
    const career = clone(base);
    career.gestion.rumours = [];
    delete career.gestion.press.due;
    career.gestion.press.last = 0;
    const today = career.world.races[0].date;
    career.world.events = [{ id: "x", kind: "note", date: today, sensitive: true }];
    const year = career.year;
    expect(isQuiet({ ...career, world: { ...career.world, year } })).toBe(true);
    step(career);
    pressStep(career);
    expect(career.gestion.rumours).toEqual([]);
    expect(career.gestion.press.due).toBeUndefined();
  });
  it("nobody is said to leave when next year has no seat for him", () => {
    for (let seed = 0; seed < 30; seed += 1) {
      const career = make(`seat-${seed}`);
      for (let round = 0; round < 10; round += 1) {
        at(career, round);
        const plan = step(career);
        career.gestion.rumours.filter((rumour) => ["leaves", "renews"].includes(rumour.claim.predicate) && !isOwn(career, rumour) && rumour.born === rumour.roots[0]?.tick).forEach((rumour) => {
          const id = rumour.claim.subject.slice(7);
          if (rumour.state === "live") expect(Boolean(plan.renewals[id] || plan.precontracts[id])).toBe(true);
        });
      }
    }
  });
});

describe("the answers (GESTION-VIVA §7.5)", () => {
  it("a denial quietens it, and being caught costs reputation", () => {
    const career = clone(base);
    const rumour = plant(career, upgrade);
    expect(answersTo(career, rumour).map((entry) => entry.option)).toEqual(["rumour:deny", "rumour:confirm", "rumour:silent", "rumour:trace"]);
    expect(answerRumour(career, rumour.id, "rumour:deny").ok).toBe(true);
    expect(rumour.reach).toBeCloseTo(0.24);
    expect(answerRumour(career, rumour.id, "rumour:confirm").error).toBe("illegal");
    const before = career.reputation;
    at(career, balance.known.life + 1);
    career.gestion.sources = {};
    const kept = rumourOf(career, rumour.id);
    kept.claim = { ...kept.claim, predicate: "cuts" };
    rumoursStep(career, null);
    expect(career.reputation).toBe(before + balance.answers.deny.reputation);
    expect(career.gestion.sources.tabloid).toMatchObject({ hits: 1, cases: 1 });
  });
  it("checking and tracing cost contacts and are done once", () => {
    const career = clone(base);
    const rumour = plant(career, { subject: `driver:${mine[0]}`, predicate: "leaves", object: HOME });
    const before = career.paddock.contacts.length;
    expect(answerRumour(career, rumour.id, "rumour:check").ok).toBe(true);
    expect(career.paddock.contacts.length).toBe(before + 1);
    expect(answerRumour(career, rumour.id, "rumour:check").error).toBe("illegal");
    expect(answerRumour(career, rumour.id, "rumour:trace").error).toBe("contacts");
  });
  it("a rumour about somebody else is worth something at your table, if it is true", () => {
    [["true", -1], ["error", 0]].forEach(([truth, sign]) => {
      const career = make("table", { mode: "free" });
      const driver = Object.values(career.world.drivers).filter((entry) => entry.contract?.teamId !== career.teamId && askingTerms(career, entry).willing && entry.contract?.until === career.year)[0];
      const ask = askingTerms(career, driver);
      makeOffer(career, driver.id, { salary: Math.round(ask.salary * 0.85), years: ask.years, role: ask.role, seat: "race", bonus: 0, start: "next" });
      const other = Object.values(career.world.drivers).find((entry) => entry.status === "grid" && entry.id !== driver.id && entry.teamId !== career.teamId);
      const rumour = plant(career, { subject: `driver:${other.id}`, predicate: "leaves", object: `team:${other.teamId}` }, truth);
      const salary = career.market.talks[driver.id].ask.salary;
      expect(answerRumour(career, rumour.id, "rumour:leverage").result).toBe(truth === "true" ? "works" : "bluff");
      expect(Math.sign(career.market.talks[driver.id].ask.salary - salary)).toBe(sign);
      if (truth !== "true") expect(career.gestion.relations[`driver:${driver.id}`].t).toBeLessThan(0);
    });
  });
});

describe("the press (RF-INB-06)", () => {
  it("opens the season with an appointment that waits on the desk", () => {
    const due = appointmentOf(base);
    expect(due.why).toBe("season");
    expect(due.q.length).toBeGreaterThan(1);
    expect(mattersOf(base).some((entry) => entry.kind === "press")).toBe(true);
  });
  it("every question offers three or four positions, all of them legal", () => {
    const career = clone(base);
    startWeekend(career);
    simulateWeekend(career);
    closeWeekend(career, context);
    delete career.gestion.press.due;
    pressNewSeason(career);
    plant(career, upgrade);
    const due = appointmentOf(career);
    [["rumour:test-upgrade"], ["result"], [`driver:${mine[0]}`], ["plans"], ["next"]].forEach((q) => {
      due.q = q;
      due.step = 0;
      const list = positionsFor(career, due);
      expect([q[0], list.length >= 3 && list.length <= 4]).toEqual([q[0], true]);
      list.forEach((option) => expect(takePosition(clone(career), option).ok).toBe(true));
    });
  });
  it("what is said is remembered: backing a driver and then asking him for more is noticed", () => {
    const career = clone(base);
    const driver = mine[0];
    career.gestion.press.due = { ...appointmentOf(career), q: ["next", `driver:${driver}`], step: 0, used: [] };
    expect(takePosition(career, "press:back_driver").ok).toBe(true);
    const backed = career.gestion.press.stance.back_driver.driver;
    career.gestion.press.due.q = ["next", `driver:${backed}`];
    const trust = career.gestion.relations[`driver:${backed}`].t;
    expect(takePosition(career, "press:demand").ok).toBe(true);
    expect(career.gestion.relations[`driver:${backed}`].t).toBeLessThan(trust);
    expect(career.gestion.press.due).toBeUndefined();
  });
  it("whoever is stood up for and then sacked costs reputation; a missed target is a broken word", () => {
    const career = clone(base);
    career.gestion.press.stance = { back_driver: { tick: 0, driver: mine[0] }, target: { tick: 0, to: "media:muro", position: 1, until: 2 } };
    career.world.teams.renault.drivers = [mine[1]];
    at(career, 3);
    const before = career.reputation;
    pressStep(career);
    expect(career.reputation).toBe(before + balance.press.back_driver.reputation);
    expect(career.gestion.relations["media:muro"].t).toBeLessThan(0);
    expect(career.gestion.press.stance).toEqual({});
  });
  it("sending somebody else costs a little support, and appointments keep their distance", () => {
    const career = clone(base);
    skipPress(career);
    expect(appointmentOf(career)).toBe(null);
    career.gestion.press.last = 1;
    at(career, 1);
    pressStep(career);
    expect(appointmentOf(career)).toBe(null);
  });
  it("a journalist tells a rumour only when his source has it", () => {
    const career = clone(base);
    career.gestion.rumours = [];
    delete career.gestion.press.due;
    const actor = `media:${OUTLETS.find((entry) => entry.source === "tabloid").id}`;
    const ask = () => {
      const talk = clone(career);
      const { convId } = startConversation(talk, { type: "media", actor });
      const reactions = submitAct(talk, convId, { act: "ask", topic: "rumour" });
      return { talk, convId, reactions };
    };
    expect(storyOf(career, "tabloid")).toBe(null);
    expect(ask().reactions[0].act).toBe("evade");
    plant(career, { subject: `driver:${mine[0]}`, predicate: "leaves", object: HOME });
    const { talk, convId, reactions } = ask();
    expect(reactions[0]).toMatchObject({ act: "inform", reason: "news" });
    ["es", "en"].forEach((lang) => {
      const { text } = renderLine(templateLine(talk, convId, reactions[0], { lang }), { career: talk, lang });
      expect(text).toContain(talk.world.drivers[mine[0]].name);
      expect(text).not.toMatch(/[{}]/);
    });
  });
  it("every act on the table has its answer, and every answer its words, question by question", () => {
    const career = clone(base);
    startWeekend(career);
    simulateWeekend(career);
    closeWeekend(career, context);
    plant(career, upgrade);
    const actor = "media:rebufo";
    [["rumour:test-upgrade", "plans"], ["result", "next"], [`driver:${mine[0]}`, "plans"], ["plans"], null].forEach((q) => {
      const talk = clone(career);
      if (q) talk.gestion.press.due = { tick: talk.round, why: "season", actor, q, step: 0, used: [] };
      else delete talk.gestion.press.due;
      const { convId } = startConversation(talk, { type: "media", actor });
      const reactions = [openingOf(talk, convId)].flat().filter(Boolean);
      expect(legalActs(talk, convId).length).toBeGreaterThan(2);
      expect(checkReactions(reactions)).toEqual([]);
      expect(checkLines(talk, convId, reactions)).toEqual([]);
      eachLegalAct(talk, convId, { legalActs, submitAct }).forEach(({ act, answer, career: after }) => {
        expect([act, checkReactions(answer)]).toEqual([act, []]);
        expect([act, checkLines(after, convId, answer)]).toEqual([act, []]);
      });
    });
  });
});

it("the hooks go where §5.3 says", () => {
  expect(ORDER.afterMarket.rumours).toBeGreaterThan(ORDER.afterMarket.intents);
});

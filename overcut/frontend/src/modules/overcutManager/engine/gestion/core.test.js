/**
 * The management layer on its own (GESTION-VIVA §5, §6, §8, §12.1; RF-INB-04, RF-STF-04/05, RNF-05, RNF-07, RNF-08, RNF-11):
 * data against their schemas, limits, conditions, promises, relations, the common table and the language without a model.
 */
import fs from "fs";
import path from "path";
import Ajv from "ajv";
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { substream } from "../../../overcutTrayectoria/engine/rng";
import { reference } from "../../data/reference";
import balance from "../../data/balance/gestion.json";
import model from "../../data/balance/dialogue-model.json";
import chat from "../../data/dialogue/chat.json";
import driverTalkLines from "../../data/dialogue/driver-talk.json";
import balanceSchema from "../packs/schema/gestion.schema.json";
import conditionSchema from "../packs/schema/gestion-condition.schema.json";
import effectSchema from "../packs/schema/gestion-effect.schema.json";
import intentSchema from "../packs/schema/gestion-intent.schema.json";
import linesSchema from "../packs/schema/dialogue-lines.schema.json";
import { createCareer, createContext } from "../career";
import { auditFinances } from "../finance";
import { recordRace } from "../standings";
import turns from "./__fixtures__/turns.json";
import { legalActs, normalizeAct, openingOf, startConversation, submitAct, submitActs, factsFor, endConversation, contactsLeft, reaction } from "./acts";
import { tickOnce, raceKey, winterKey, tickRank, nowTick } from "./clock";
import { checkCondition, validCondition } from "./conditions";
import { closeDeal, counterFor, findDeal, limitOf, offerTerms, openDeal, personAtTable, scoreTerms, viewDeal } from "./deals";
import { ACTS, CONVERSATIONS, CONVERSATION_TYPES, EFFECTS, FACT_KINDS, FACTS, MATTER_KINDS, MEASURES, OBLIGATION_KINDS, REACTION_ACTS, isRef, marksOf } from "./dialogue/contract";
import { guard } from "./dialogue/guard";
import { fold, leftoversOf, maskNames, quantities, readFragment } from "./dialogue/parse";
import { absentIn, buildPacket } from "./dialogue/packet";
import { PROMPT_VERSION, estimateTokens, speakGrammar, speakPrompt, toIntent, understandGrammar, understandPrompt } from "./dialogue/prompt";
import { createTalker } from "./dialogue/talker";
import { actLine, marksInTemplate, rawText, renderLine, slotText, templateAdapter, templateLine, textLine, textOf } from "./dialogue/templates";
import { appendLine, transcriptOf } from "./dialogue/transcript";
import { activeObligations, credibility, dueObligations, observeObligations, promise, renegotiate, settleObligations } from "./obligations";
import { applyEffect, canApply, hasEffect, lineFamilies, readFact, readMeasure, registerEffect, registerFact, registerHook, registerMeasure, registerParty, registerStoryDesk, validEffect } from "./registry";
import { adjustRelation, castable, fadeRelations, personOf, relationEvent, relationReasons, relationWord } from "./relations";
import { LIMITS, clearTalk, engineSize, gestionProjection, sanitizeGestion, sizeOf, trimGestion } from "./state";
import { actorFor, chaosAdapter, checkLines, checkReactions, clone, eachLegalAct, fakeParty, isolate, openTestCareer, registerFakes, scriptedAdapter } from "./testkit";
import "./index";

const context = createContext(fallbackBootstrap, reference);
const game = (options) => openTestCareer({ createCareer, context }, { year: 2024, teamId: "haas-f1-team", ...options });
const base = game();
const fresh = () => clone(base);
const driverOf = (career, index = 0) => `driver:${career.world.teams[career.teamId].drivers[index]}`;
const talkTo = (career, ref = driverOf(career)) => startConversation(career, { type: "driver_talk", actor: ref }).convId;

let restore = null;
beforeEach(() => { restore = isolate(); });
afterEach(() => restore());

describe("closed lists and data", () => {
  const ajv = new Ajv({ allErrors: true, strict: true, strictTypes: false, strictRequired: false });
  ajv.addSchema(effectSchema).addSchema(conditionSchema);

  it("balance and lines follow their schemas (RNF-07, RNF-08)", () => {
    expect(ajv.validate(balanceSchema, balance) || ajv.errors).toBe(true);
    [chat, driverTalkLines].forEach((family) => expect(ajv.validate(linesSchema, family) || ajv.errors).toBe(true));
  });

  it("the condition schema and the code accept the same (§6)", () => {
    const validate = ajv.getSchema("gestion-condition");
    const good = { measure: "constructorsPosition", op: "<=", value: 6, subject: null, window: { kind: "season-end" }, then: [{ type: "confidence", delta: 5 }] };
    expect(validate(good) || validate.errors).toBe(true);
    expect(validCondition(good, 1976)).toBe(true);
    [{ ...good, measure: "luck" }, { ...good, op: "~" }, { ...good, extra: 1 }, { ...good, window: { kind: "someday" } }, { ...good, window: { kind: "until", ticks: 0 } }, null].forEach((bad) => {
      expect(validate(bad)).toBe(false);
      expect(validCondition(bad)).toBe(false);
    });
    expect(validCondition({ measure: "activationDays", op: ">=", value: 2, subject: "sponsor:x", window: { kind: "until", ticks: 4 } }, 1976)).toBe(false);
    expect(conditionSchema.properties.measure.enum).toEqual(MEASURES);
  });

  it("every effect has a schema with its parameters", () => {
    expect(effectSchema.oneOf.map((entry) => entry.properties.type.const)).toEqual(Object.keys(EFFECTS));
    const validate = ajv.getSchema("gestion-effect");
    const samples = [
      { type: "cash", share: -0.05, category: "sponsorship" }, { type: "trust", to: "$driver", delta: -5 }, { type: "flag", key: "x", value: true }, { type: "carSponsor", dealId: "a", slot: "nose", on: true },
      { type: "obligation", kind: "autonomy", to: "staff:x", ticks: 5 }, { type: "equity", investor: "1", share: 10, kind: "sell" },
    ];
    samples.forEach((sample) => {
      expect(validate(sample) || validate.errors).toBe(true);
      expect(validEffect(sample)).toBe(true);
    });
    [{ type: "cash", share: 5, category: "x" }, { type: "bribe" }, { type: "morale", driver: "a", delta: 40 }].forEach((bad) => {
      expect(validate(bad)).toBe(false);
      expect(validEffect(bad)).toBe(false);
    });
  });

  it("nothing in the layer imports the career, the save, the screens or the model, and nobody reads what was said", () => {
    const root = __dirname;
    const files = fs.readdirSync(root, { recursive: true }).map(String).filter((file) => file.endsWith(".js") && !file.endsWith(".test.js"));
    expect(files.length).toBeGreaterThan(25);
    files.forEach((file) => {
      const source = fs.readFileSync(path.join(root, file), "utf8");
      const imports = [...source.matchAll(/from "([^"]+)"/g)].map((match) => match[1]);
      expect([file, imports.filter((name) => /(^|\/)(career|save|offseason)$|^react|^three|\/llm\/|\/components\//.test(name))]).toEqual([file, []]);
      if (!/^(state|testkit)\.js$/.test(file) && !file.startsWith("dialogue")) expect([file, /\.talk\b|gestion\.log\b(?!\.push)/.test(source)]).toEqual([file, false]);
      expect([file, /Math\.random|Date\.now/.test(source)]).toEqual([file, false]);
    });
  });

  it("the ten examples of §6.2 are turns the contract accepts", () => {
    expect(Object.keys(turns).filter((key) => key !== "$comment").sort()).toEqual([...CONVERSATION_TYPES].sort());
    CONVERSATION_TYPES.forEach((type) => {
      expect([type, checkReactions(turns[type].reactions)]).toEqual([type, []]);
      turns[type].acts.forEach((act) => {
        expect(ACTS).toContain(act.act);
        if (act.topic && act.act === "ask") expect(CONVERSATIONS[type].topics).toContain(act.topic);
      });
    });
  });
});

describe("clock, relations and promises", () => {
  it("a step runs once, in order (RNF-05)", () => {
    const career = fresh();
    const seen = [];
    const before = nowTick(career);
    expect(tickOnce(career, raceKey(2024, 1), () => seen.push(1))).toBe(true);
    expect(tickOnce(career, raceKey(2024, 1), () => seen.push(2))).toBe(false);
    expect(tickOnce(career, "2023:w3", () => seen.push(3))).toBe(false);
    expect(tickOnce(career, winterKey(2024, 1), () => seen.push(4))).toBe(true);
    expect(seen).toEqual([1, 4]);
    expect(nowTick(career)).toBe(before + 2);
    expect(["2024:r0", "2024:p1", "2024:p2", "2024:r1", "2024:r24", "2024:w1", "2024:w3", "2025:r0"].map(tickRank).every((rank, i, all) => !i || rank > all[i - 1])).toBe(true);
  });

  it("trust saturates, fades and reaches the agent; what is grave stays (05 §3)", () => {
    const career = fresh();
    const ref = driverOf(career);
    for (let i = 0; i < 60; i += 1) adjustRelation(career, ref, { trust: 10 });
    const { t } = career.gestion.relations[ref];
    expect(t).toBeLessThanOrEqual(100);
    expect(career.gestion.relations[`agent:${ref.slice(7)}`].t).toBeGreaterThan(0);
    expect(career.paddock.memory[ref.slice(7)].trust).toBeCloseTo(t / balance.relations.projection, 5);
    fadeRelations(career);
    expect(career.gestion.relations[ref].t).toBeLessThan(t);
    const other = driverOf(career, 1);
    relationEvent(career, other, "broken");
    for (let i = 0; i < 400; i += 1) fadeRelations(career);
    expect(career.gestion.relations[other].t).toBeLessThan(-15);
    expect(relationWord(career, other)).toBe("tense");
    expect(relationReasons(career, other)[0]).toMatchObject({ kind: "broken", year: 2024, grave: true });
    for (let i = 0; i < 20; i += 1) adjustRelation(career, other, { trust: 1, kind: "agreed" });
    expect(career.gestion.relations[other].m).toHaveLength(LIMITS.memories);
    expect(career.gestion.relations[other].m.some((memory) => memory.grave)).toBe(true);
  });

  it("nobody unknown can be cast, and fictional people keep their name", () => {
    const career = fresh();
    expect(castable(career, "driver:nobody")).toBe(false);
    expect(castable(career, driverOf(career))).toBe(true);
    expect(personOf(career, "board:1").name).toBe(personOf(clone(career), "board:1").name);
    expect(personOf(career, "board:1").name).not.toBe("");
  });

  it("a promise is judged on the races, not on the last day (DF-8)", () => {
    const career = fresh();
    const ref = driverOf(career, 1);
    const driver = career.world.drivers[ref.slice(7)];
    driver.contract.role = "second";
    expect(promise(career, { kind: "roleEqual", to: ref })).toMatchObject({ ok: true });
    expect(promise(career, { kind: "roleEqual", to: ref })).toEqual({ error: "conflict" });
    for (let round = 0; round < 10; round += 1) observeObligations(career);
    // The old trick: change the paper on the last day.
    driver.contract.role = "equal";
    observeObligations(career);
    const morale = driver.morale;
    expect(settleObligations(career, { seasonEnd: true })).toEqual([expect.objectContaining({ kind: "roleEqual", kept: false })]);
    expect(driver.morale).toBeLessThan(morale);
    expect(credibility(career)).toBeCloseTo(0.3, 5);
  });

  it("credibility grows with what was kept, and the lists have a limit (§5.4)", () => {
    const career = fresh();
    expect(credibility(career)).toBeCloseTo(0.3, 5);
    const refs = Object.keys(career.world.drivers).slice(0, 12).map((id) => `driver:${id}`);
    const answers = refs.map((to) => promise(career, { kind: "freeToTalk", to }));
    expect(answers.filter((entry) => entry.ok)).toHaveLength(LIMITS.obligations);
    expect(answers[LIMITS.obligations]).toEqual({ error: "limit" });
    career.gestion.obligations.forEach((entry) => { entry.state = "kept"; });
    expect(credibility(career)).toBeGreaterThan(0.85);
    expect(promise(career, { kind: "gold", to: refs[0] })).toEqual({ error: "invalid" });
  });

  it("owning up costs less than breaking it, and what is due says so", () => {
    const career = fresh();
    const ref = driverOf(career);
    const { id } = promise(career, { kind: "seatNext", to: ref });
    career.round = career.world.races.length - 1;
    expect(dueObligations(career).map((entry) => entry.id)).toEqual([id]);
    const before = career.gestion.relations[ref]?.t || 0;
    expect(renegotiate(career, id, { measure: "seatHeld", op: "=", value: "next", subject: ref, window: { kind: "season-end" } })).toMatchObject({ ok: true });
    expect(career.gestion.relations[ref].t).toBeLessThan(before);
    expect(career.gestion.relations[ref].t).toBeGreaterThan(before + balance.relations.events.broken.trust);
    expect(renegotiate(career, "nope", {})).toEqual({ error: "invalid" });
  });

  it("reads a season as it was (§6)", () => {
    const career = fresh();
    const team = career.world.teams[career.teamId];
    const [one, two] = team.drivers;
    const row = (driverId, teamId, position, status, points) => ({ driverId, teamId, position, grid: position, points, status });
    [
      { round: 1, name: "Bahrain Grand Prix", teamPoints: { [team.id]: 40, "red-bull": 18 }, rows: [row(one, team.id, 1, "finished", 25), row("max-verstappen", "red-bull", 2, "finished", 18), row(two, team.id, 3, "finished", 15)] },
      { round: 2, name: "Monaco Grand Prix", teamPoints: { [team.id]: 18, "red-bull": 25 }, rows: [row("max-verstappen", "red-bull", 1, "finished", 25), row(two, team.id, 2, "finished", 18), row(one, team.id, 12, "mechanical", 0)] },
    ].forEach((race) => recordRace(career.season, race));
    const read = (id, subject = null, window = null, since) => readMeasure(career, id, { subject, window, since });
    expect(["wins", "podiums", "topTenGrid", "mechanicalDnfs", "points"].map((id) => read(id))).toEqual([1, 3, 3, 1, 58]);
    expect([read("points", null, "race"), read("points", `driver:${one}`), read("wins", `driver:${two}`)]).toEqual([18, 25, 0]);
    expect([read("constructorsPosition"), read("driverPosition", `driver:${two}`)]).toEqual([1, 2]);
    expect([read("bothFinish"), read("beatsTeammate", `driver:${one}`), read("beatsTeammate", `driver:${two}`, "race"), read("beatsTeam", "team:red-bull")]).toEqual([false, false, true, true]);
    expect([read("staffInPost", `staff:${career.staff.engineering.id}`), read("staffInPost", "staff:gone"), read("paidOnTime"), read("freeToTalk", `driver:${one}`)]).toEqual([true, false, true, true]);
    career.market.talks[one] = { rounds: 1 };
    career.gestion.clock.tick = 5;
    expect(read("freeToTalk", `driver:${one}`, null, 2)).toBe(false);
    career.market.precontracts = { [two]: { teamId: "ferrari" } };
    expect([read("notSoldTo", "team:ferrari"), read("notSoldTo", "team:mclaren")]).toEqual([false, true]);
    career.finances.seasonIncome = 100;
    career.finances.balance = 20;
    expect(read("cashAbove")).toBeCloseTo(0.2, 6);
    career.finances.sponsors = [{ id: "s1", name: "Northline" }];
    career.gestion.sponsors = { s1: { q: 60, solvency: 1, days: { due: 4, done: 3 }, breach: 0 } };
    expect([read("activationDays", "sponsor:s1"), read("activationDays", "sponsor:gone")]).toEqual([3, null]);
    // One floor, fitted to the second car only.
    career.world.teams[team.id].drivers = [one, two];
    career.round = 2;
    expect([read("upgradeFitted", null, null, 4), read("nextUpgradeTo", `driver:${two}`, null, 4)]).toEqual([false, null]);
    career.rd.done = [{ designId: "d9", part: "floor", year: career.year, round: 2 }];
    career.gestion.clock.tick = 4;
    team.parts = { ...team.parts, loadout: [{ floor: "i0" }, { floor: "i9" }], items: [{ id: "i0", design: "old" }, { id: "i9", design: "d9" }] };
    expect([read("nextUpgradeTo", `driver:${one}`, null, 2), read("nextUpgradeTo", `driver:${two}`, null, 2), read("upgradeFitted", null, null, 2)]).toEqual([false, true, true]);
  });

  it("every kind of promise closes as kept, broken or void, and the next upgrade is not for two (§6)", () => {
    const outcome = (kind, to, prepare = () => {}, options = {}) => {
      const career = fresh();
      const ref = to || driverOf(career);
      expect([kind, promise(career, { kind, to: ref, ...options }).ok]).toEqual([kind, true]);
      prepare(career, ref);
      career.gestion.clock.tick += 60;
      settleObligations(career, { seasonEnd: true });
      return career.gestion.obligations[0].state;
    };
    const lead = (c) => `staff:${c.staff.engineering.id}`;
    expect(outcome("seatNext", null, (c, ref) => { c.world.drivers[ref.slice(7)].contract.until = c.year + 1; })).toBe("kept");
    expect(outcome("seatNext", null, (c, ref) => { c.world.drivers[ref.slice(7)].contract.until = c.year; })).toBe("broken");
    expect(outcome("seatNext", null, (c, ref) => { delete c.world.drivers[ref.slice(7)]; })).toBe("void");
    expect(outcome("nextUpgrade")).toBe("void");
    expect(outcome("upgradeBy")).toBe("broken");
    expect(outcome("autonomy", lead(base))).toBe("kept");
    expect(outcome("autonomy", lead(base), (c) => { c.staff.engineering = null; })).toBe("broken");
    expect(outcome("staffResources", lead(base), (c) => { c.finances.seasonIncome = 100; c.finances.balance = 90; })).toBe("kept");
    expect(outcome("reserveMin", "board:2", (c) => { c.finances.seasonIncome = 1000; c.finances.balance = 1; })).toBe("broken");
    expect(outcome("payOnTime", "supplier:x")).toBe("kept");
    expect(outcome("notSoldTo", "team:mclaren")).toBe("kept");
    expect(outcome("activationDays", "sponsor:x")).toBe("void");
    expect(outcome("freeToTalk")).toBe("kept");
    const career = fresh();
    expect(promise(career, { kind: "nextUpgrade", to: driverOf(career) }).ok).toBe(true);
    expect(promise(career, { kind: "nextUpgrade", to: driverOf(career, 1) })).toEqual({ error: "conflict" });
    expect(promise(career, { kind: "roleFirst", to: driverOf(career) }).ok).toBe(true);
    expect(promise(career, { kind: "roleEqual", to: driverOf(career, 1) })).toEqual({ error: "conflict" });
  });

  it("a condition does not decide before it can, and an unknown measure blames nobody", () => {
    const career = fresh();
    const goal = { measure: "constructorsPosition", op: "<=", value: 8, window: { kind: "season-end" } };
    expect(checkCondition(career, goal).met).toBeNull();
    registerMeasure("constructorsPosition", () => 6);
    expect(checkCondition(career, goal)).toMatchObject({ met: null, value: 6, left: 2 });
    expect(checkCondition(career, goal, { seasonEnd: true }).met).toBe(true);
    registerMeasure("wins", () => 1);
    expect(checkCondition(career, { measure: "wins", op: ">=", value: 1, window: { kind: "until", ticks: 5 } }, { tick: 1, until: 5 }).met).toBe(true);
    registerMeasure("cashAbove", () => 0);
    expect(checkCondition(career, { measure: "cashAbove", op: ">=", value: 1, window: { kind: "until", ticks: 5 } }, { tick: 1, until: 5 }).met).toBe(false);
    registerMeasure("points", () => null);
    expect(checkCondition(career, { measure: "points", op: ">=", value: 1, window: { kind: "race" } }).met).toBeNull();
    MEASURES.forEach((id) => expect(() => readMeasure(career, id, { subject: driverOf(career) })).not.toThrow());
  });
});

describe("registry and effects", () => {
  it("what nobody registered is not legal and never fails", () => {
    const career = fresh();
    expect(readFact(career, "nope", {})).toBeNull();
    ["rumour", "equity", "clause", "staffMove"].forEach((type) => expect(hasEffect(type)).toBe(false));
    expect(applyEffect(career, { type: "rumour", claim: {}, source: "a", truth: "b" })).toEqual({ error: "unknown" });
    expect(() => registerEffect("magic", () => {})).toThrow();
    expect(() => registerMeasure("magic", () => {})).toThrow();
    expect(() => registerParty({ type: "magic" })).toThrow();
    expect(() => registerHook("magic", 1, () => {})).toThrow();
    registerFact("rich", (c) => c.finances.balance > 0);
    expect(readFact(career, "rich")).toBe(true);
  });

  it("money goes through the ledger, and what cannot be paid is not legal (DF-4, RF-FIN-01)", () => {
    const career = fresh();
    const spend = { type: "cash", share: -0.02, category: "development" };
    const before = career.finances.balance;
    expect(canApply(career, [spend])).toBe(true);
    expect(career.finances.balance).toBe(before);
    expect(applyEffect(career, spend).posted).toBeDefined();
    expect(career.finances.balance).toBeLessThan(before);
    expect(auditFinances(career).ok).toBe(true);
    career.finances.balance = 100;
    expect(canApply(career, [spend])).toBe(false);
    expect(applyEffect(career, spend)).toEqual({ error: "money" });
    expect(career.finances.balance).toBe(100);
  });

  it("the core's effects do what they say, inside their limits", () => {
    const career = fresh();
    const ref = driverOf(career);
    const driver = career.world.drivers[ref.slice(7)];
    driver.morale = 95;
    expect(applyEffect(career, { type: "morale", driver: "$who", delta: 12 }, { who: ref })).toMatchObject({ ok: true });
    expect(driver.morale).toBe(100);
    applyEffect(career, { type: "trust", to: ref, delta: 10 });
    expect(career.gestion.relations[ref].t).toBeGreaterThan(5);
    const { reputation, fans } = career;
    applyEffect(career, { type: "reputation", delta: 3 });
    applyEffect(career, { type: "fans", share: 0.05 });
    applyEffect(career, { type: "confidence", delta: 4 });
    expect([career.reputation, career.fans > fans]).toEqual([reputation + 3, true]);
    const area = career.world.teams[career.teamId].car.aero;
    applyEffect(career, { type: "areaGain", area: "aero", points: 0.5 });
    expect(career.world.teams[career.teamId].car.aero).toBeGreaterThan(area);
    expect(applyEffect(career, { type: "obligation", kind: "freeToTalk", to: ref, ticks: 5 })).toMatchObject({ ok: true });
    expect(applyEffect(career, { type: "obligation", kind: "freeToTalk", to: ref, ticks: 5 })).toEqual({ error: "conflict" });
    career.rd.designs = [{ id: "d1", part: "floor", target: "now", cost: 1000000, roundsLeft: 4, failure: 0.2, expected: { downforce: { low: 1 } } }];
    applyEffect(career, { type: "design", designId: "d1", param: "rounds", delta: -1 });
    applyEffect(career, { type: "design", designId: "d1", param: "quality", delta: 0.1 });
    applyEffect(career, { type: "design", designId: "d1", param: "risk", delta: 0.5 });
    applyEffect(career, { type: "design", designId: "d1", param: "cost", delta: 0.2 });
    expect(career.rd.designs[0]).toMatchObject({ roundsLeft: 3, failure: expect.closeTo(0.3, 6), expected: { downforce: { low: 1.1 } }, cost: 1200000 });
    expect(applyEffect(career, { type: "design", designId: "no", param: "cost", delta: 0.2 })).toEqual({ error: "invalid" });
    registerFakes({ types: ["sponsor_deal"] });
    expect(applyEffect(career, { type: "deal", dealType: "sponsor_deal", actor: "sponsor:x", subject: "title" })).toMatchObject({ ok: true });
    expect(applyEffect(career, { type: "deal", dealType: "sponsor_deal", actor: "sponsor:x", subject: "title" })).toEqual({ error: "busy" });
    expect(auditFinances(career).ok).toBe(true);
  });
});

describe("the common table (05 §4)", () => {
  const ISSUES = Object.fromEntries(["a", "b", "c", "d"].map((id) => [["salary", "amount", "bonus", "days"][id.charCodeAt(0) - 97], { kind: "count", min: 0, max: 100 }]));
  const KEYS = Object.keys(ISSUES);
  const LIMIT = 0.3;
  /** One counterpart and one conduct; what the player gains over his own limit, or null without a deal. */
  const attempt = (career, n, play) => {
    const actor = `sponsor:brand ${n}`;
    const { deal } = openDeal(career, { type: "sponsor_deal", actor });
    const stream = substream("conducts", n);
    const raw = KEYS.map(() => stream.range(0.4, 1.6));
    const mine = Object.fromEntries(KEYS.map((key, i) => [key, raw[i] / raw.reduce((x, y) => x + y)]));
    const worth = (terms) => 1 - KEYS.reduce((sum, key) => sum + mine[key] * (terms[key] / 100), 0);
    const even = (share) => Object.fromEntries(KEYS.map((key) => [key, Math.round(share * 100)]));
    // The same worth for them, given where it is cheap.
    const traded = (share) => {
      const out = even(0);
      [...KEYS].sort((x, y) => deal.hidden.w[y] / mine[y] - deal.hidden.w[x] / mine[x]).forEach((key) => {
        const missing = share - scoreTerms(deal, out);
        if (missing > 0) out[key] = Math.min(100, Math.ceil((missing / deal.hidden.w[key]) * 100));
      });
      return out;
    };
    let result = null;
    for (let round = 0; round < 9; round += 1) {
      const offer = play({ round, even, traded, deal, worth });
      if (!offer) break;
      const step = offerTerms(career, deal, offer);
      if (step.kind === "accept") result = worth(offer) - LIMIT;
      if (step.kind !== "counter" && step.kind !== "warn") break;
    }
    closeDeal(career, deal.id, result === null ? "broken" : "agreed", "patience");
    career.gestion.convs = {};
    return result;
  };
  const conduct = (play, tries = 300) => {
    const career = fresh();
    registerParty(fakeParty("sponsor_deal", { issues: ISSUES, open: () => ({ hidden: {}, mine: null }) }));
    const results = Array.from({ length: tries }, (_, n) => attempt(career, n, play));
    const deals = results.filter((value) => value !== null);
    return { deals: deals.length / tries, perTry: deals.reduce((sum, value) => sum + value, 0) / tries };
  };

  it("asking and trading beats giving in, probing, insulting and paying the maximum, in that order (05 §4.5)", () => {
    const inform = conduct(({ round, traded }) => traded(0.4 + 0.07 * round));
    const linear = conduct(({ round, even }) => even(0.4 + 0.07 * round));
    const probe = conduct(({ round, even }) => even(0.4 + 0.02 * round));
    const insult = conduct(({ round, even }) => even(0.1 + 0.07 * round));
    const first = conduct(({ round, even, deal }) => (round ? deal.theirs : even(0.4)));
    const maximum = conduct(({ even }) => even(1));
    expect(inform.perTry).toBeGreaterThan(linear.perTry * 1.5);
    expect(inform.perTry).toBeGreaterThan(first.perTry * 1.5);
    expect(linear.perTry).toBeGreaterThan(probe.perTry);
    expect(probe.perTry).toBeGreaterThan(insult.perTry);
    expect(first.deals).toBeGreaterThan(0.85);
    expect(insult.deals).toBeLessThan(0.1);
    expect(maximum.perTry).toBeLessThan(0);
  });

  it("ten break-ups draw nothing again and never improve the table", () => {
    const career = fresh();
    registerFakes({ types: ["staff_deal"] });
    const actor = actorFor(career, "staff_deal");
    const seen = [];
    for (let i = 0; i < 10; i += 1) {
      const { deal } = openDeal(career, { type: "staff_deal", actor });
      seen.push({ w: deal.hidden.w, R: deal.hidden.R, beta: deal.hidden.beta, eps: deal.hidden.eps, A0: deal.hidden.A0, patience: deal.patience, ask: scoreTerms(deal, deal.theirs), limit: limitOf(career, deal) });
      closeDeal(career, deal.id, "broken", "walked");
      expect(openDeal(career, { type: "staff_deal", actor })).toEqual({ error: "cooldown" });
      career.gestion.clock.tick += balance.deal.cooldownTicks;
    }
    seen.forEach((now, index) => {
      expect([now.w, now.R, now.beta, now.eps]).toEqual([seen[0].w, seen[0].R, seen[0].beta, seen[0].eps]);
      if (!index) return;
      expect(now.A0).toBeGreaterThanOrEqual(seen[index - 1].A0);
      expect(now.patience).toBeLessThanOrEqual(seen[index - 1].patience);
      expect(now.limit).toBeGreaterThanOrEqual(seen[index - 1].limit);
    });
    expect(career.gestion.dealLog).toHaveLength(10);
  });

  it("what is hidden never reaches the view, and a counter is something they would accept", () => {
    const career = fresh();
    registerFakes({ types: ["staff_deal"] });
    const { deal } = openDeal(career, { type: "staff_deal", actor: actorFor(career, "staff_deal") });
    const view = viewDeal(career, deal.id);
    expect(JSON.stringify(view)).not.toMatch(/"(hidden|R|A0|beta|eps|w)":(?!\[)/);
    const answer = counterFor(career, deal, { salary: 200000, years: 1, notice: 10 });
    expect(offerTerms(career, deal, answer).kind).toBe("accept");
    expect(personAtTable(career, "staff:x", { a: 1 })).toEqual(personAtTable(clone(career), "staff:x", { a: 1 }));
  });
});

describe("the door", () => {
  it("every type opens, answers and speaks both languages with fake parties (§6.2, §8.6)", () => {
    const career = fresh();
    registerFakes({ types: CONVERSATION_TYPES.filter((type) => type !== "driver_talk") });
    CONVERSATION_TYPES.forEach((type) => {
      const { convId } = startConversation(career, { type, actor: actorFor(career, type) });
      expect([type, typeof convId]).toEqual([type, "string"]);
      expect(checkLines(career, convId, [openingOf(career, convId)])).toEqual([]);
      eachLegalAct(career, convId, { legalActs, submitAct }).forEach(({ act, answer, career: after, idle }) => {
        expect([type, act.act, answer.error]).toEqual([type, act.act, undefined]);
        expect([type, act, checkReactions(answer)]).toEqual([type, act, []]);
        expect([type, act, checkLines(after, convId, answer)]).toEqual([type, act, []]);
        // A mistaken reading without a click moves nothing.
        if (idle) expect(gestionProjection(after)).toEqual(gestionProjection(career));
        expect(after.finances.balance).toBeGreaterThanOrEqual(0);
      });
    });
  });

  it("a button and a text are the same act, in one order, with nothing about who or how", () => {
    const career = fresh();
    registerFakes({ types: ["staff_deal"] });
    const { convId } = startConversation(career, { type: "staff_deal", actor: actorFor(career, "staff_deal") });
    const button = normalizeAct(career, convId, { act: "propose", terms: { salary: 700000, years: 3, notice: 4, clauses: [{ id: "resources", params: { amount: 5 } }, { id: "autonomy" }] } });
    const text = normalizeAct(career, convId, { terms: { clauses: [{ id: "autonomy", params: {} }, { params: { amount: 5 }, id: "resources" }], notice: 4, years: 3, salary: 700000.2, bonus: null }, act: "propose", by: "text", tone: "angry" });
    expect(JSON.stringify(text)).toBe(JSON.stringify(button));
    expect(Object.keys(button)).toEqual(["act", "terms"]);
    const other = clone(career);
    submitAct(career, convId, button);
    submitAct(other, convId, text);
    expect(gestionProjection(other)).toEqual(gestionProjection(career));
    expect(JSON.stringify(career.gestion)).not.toMatch(/tone|"by"/);
  });

  it("refuses what is not legal and changes nothing", () => {
    const career = fresh();
    const convId = talkTo(career);
    const before = JSON.stringify(career);
    [{ act: "propose", terms: { salary: 1 } }, { act: "bribe" }, { act: "ask", topic: "weather" }, { act: "choose", option: "rumour:deny" }, { act: "choose", option: "../x" }, { act: "accept" }, null].forEach((act) => expect(submitAct(career, convId, act).error).toBeDefined());
    expect(submitAct(career, "nope", { act: "thank" })).toEqual({ error: "closed" });
    expect(JSON.stringify(career)).toBe(before);
    expect(startConversation(career, { type: "driver_talk", actor: "driver:nobody" }).error).toBeDefined();
    expect(startConversation(career, { type: "driver_talk", actor: "driver:max-verstappen" })).toEqual({ error: "closed" });
  });

  it("asking something new costs a contact, once; without contacts it is not offered (RF-STF-04)", () => {
    const career = fresh();
    registerFakes({ types: ["rival_deal"] });
    const { convId } = startConversation(career, { type: "rival_deal", actor: actorFor(career, "rival_deal") });
    const left = contactsLeft(career);
    const first = legalActs(career, convId).find((entry) => entry.act === "ask" && entry.topic === "price");
    expect(first).toMatchObject({ needsClick: true, cost: { contacts: 1 } });
    submitAct(career, convId, { act: "ask", topic: "price" });
    expect(contactsLeft(career)).toBe(left - 1);
    submitAct(career, convId, { act: "ask", topic: "price" });
    expect(contactsLeft(career)).toBe(left - 1);
    submitAct(career, convId, { act: "ask", topic: "staff" });
    expect(legalActs(career, convId).some((entry) => entry.act === "ask" && entry.topic === "driver")).toBe(false);
  });

  it("an apology needs a reason and is worth one per talk (§8.2)", () => {
    const career = fresh();
    const ref = driverOf(career);
    let convId = talkTo(career, ref);
    expect(legalActs(career, convId).some((entry) => entry.act === "apologise")).toBe(false);
    relationEvent(career, ref, "broken");
    const { t } = career.gestion.relations[ref];
    expect(submitAct(career, convId, { act: "apologise" })[0]).toMatchObject({ act: "thank", reason: "trust" });
    expect(career.gestion.relations[ref].t).toBeGreaterThan(t);
    expect(submitAct(career, convId, { act: "apologise" })).toEqual({ error: "once" });
    endConversation(career, convId);
    convId = talkTo(career, ref);
    expect(submitAct(career, convId, { act: "apologise" }).error).toBe("illegal");
  });

  it("up to three acts, in order: the question is answered inside the reply, and a closed table stops the rest (§7.7)", () => {
    const career = fresh();
    registerFakes({ types: ["rival_deal"] });
    const { convId } = startConversation(career, { type: "rival_deal", actor: actorFor(career, "rival_deal") });
    const deal = findDeal(career, "rival_deal", actorFor(career, "rival_deal"));
    const good = clone(career);
    const answer = submitActs(good, convId, [{ act: "propose", terms: { amount: 7000000, years: 1 } }, { act: "ask", topic: "price" }]);
    expect(answer.stoppedAt).toBeUndefined();
    const closing = submitActs(career, convId, [{ act: "accept" }, { act: "ask", topic: "price" }]);
    expect(closing.stoppedAt).toBe(1);
    expect(closing.reactions[0]).toMatchObject({ act: "accept", outcome: "agreed" });
    expect(career.gestion.deals[deal.id]).toBeUndefined();
    expect(career.gestion.dealLog[0]).toMatchObject({ outcome: "agreed" });
    expect(submitActs(career, convId, [{ act: "thank" }])).toMatchObject({ stoppedAt: 0, error: "closed" });
  });

  it("citing a rival who is not there may come out; a refusal ends in a goodbye, never in a new draw", () => {
    const outcomes = Array.from({ length: 24 }, (_, n) => {
      const career = game({ seed: `bluff-${n}` });
      registerFakes({ types: ["rival_deal"] });
      const { convId } = startConversation(career, { type: "rival_deal", actor: "team:mclaren" });
      submitAct(career, convId, { act: "propose", terms: { amount: 7000000, years: 2 } });
      const again = clone(career);
      const [first] = submitAct(career, convId, { act: "cite_rival", target: "team:ferrari" });
      expect(submitAct(again, convId, { act: "cite_rival", target: "team:ferrari" })[0]).toEqual(first);
      expect(submitAct(career, convId, { act: "cite_rival", target: "team:ferrari" }).error).toBeDefined();
      for (let i = 0; i < 9 && career.gestion.convs[convId].closed === null; i += 1) submitAct(career, convId, { act: "reject" });
      expect(career.gestion.convs[convId].closed).not.toBeNull();
      return first.reason;
    });
    expect(outcomes).toEqual(expect.arrayContaining(["bluff", "rivals"]));
  });

  it("a story is answered with choose, in the talk of its hero", () => {
    const career = fresh();
    const convId = talkTo(career);
    registerStoryDesk({ options: () => [{ option: "story:back" }], choose: (c, ref) => [reaction("thank", "trust", ref)] });
    expect(submitAct(career, convId, { act: "choose", option: "story:back" })[0]).toMatchObject({ act: "thank" });
    expect(submitAct(career, convId, { act: "choose", option: "story:other" }).error).toBe("illegal");
  });
});

describe("driver_talk", () => {
  const states = {
    calm: () => {},
    unhappy: (c, d) => { d.morale = 20; },
    second: (c, d) => { d.contract.role = "second"; },
    "last year": (c, d) => { d.contract.until = c.year; },
    broken: (c, d, ref) => { promise(c, { kind: "freeToTalk", to: ref }); c.gestion.obligations[0].state = "broken"; relationEvent(c, ref, "broken"); },
    kept: (c, d, ref) => { promise(c, { kind: "freeToTalk", to: ref }); c.gestion.obligations[0].state = "kept"; relationEvent(c, ref, "kept"); },
    building: (c) => { c.rd.designs = [{ id: "d", part: "floor", target: "now", roundsLeft: 3, cost: 1, expected: {}, failure: 0 }]; },
  };
  const season = game({ seed: "drv" });
  const rows = (career) => Object.values(career.world.teams).flatMap((team) => team.drivers.map((driverId) => ({ driverId, teamId: team.id, name: career.world.drivers[driverId].name }))).map((row, index) => ({ ...row, position: index + 1, grid: index + 1, points: Math.max(0, 10 - index), status: index % 7 === 6 ? "mechanical" : "finished" }));

  it("answers every question in every mood, with a template that passes the guard, in both languages", () => {
    [0, 1].forEach((played) => Object.entries(states).forEach(([name, prepare]) => [[], ["staff"]].forEach((cast) => {
      const career = clone(season);
      if (played) career.season.results = ["Bahrain Grand Prix", "Monaco Grand Prix", "Italian Grand Prix"].map((race) => ({ name: race, rows: rows(career) }));
      const ref = driverOf(career);
      prepare(career, career.world.drivers[ref.slice(7)], ref);
      const { convId } = startConversation(career, { type: "driver_talk", actor: ref, cast: cast.map(() => `staff:${career.staff.engineering.id}`) });
      expect([name, checkLines(career, convId, [openingOf(career, convId)])]).toEqual([name, []]);
      eachLegalAct(career, convId, { legalActs, submitAct }).forEach(({ act, answer, career: after }) => {
        expect([name, act, checkReactions(answer)]).toEqual([name, act, []]);
        expect([name, act, checkLines(after, convId, answer)]).toEqual([name, act, []]);
      });
      expect(factsFor(career, convId).every((entry) => FACT_KINDS.includes(entry.kind) && !entry.private)).toBe(true);
    })));
  });

  it("a promise here is a real obligation, and the engineer speaks for the car", () => {
    const career = fresh();
    const ref = driverOf(career);
    career.world.drivers[ref.slice(7)].contract.until = career.year;
    states.building(career);
    const { convId } = startConversation(career, { type: "driver_talk", actor: ref, cast: [`staff:${career.staff.engineering.id}`] });
    const [answer] = submitAct(career, convId, { act: "promise", terms: { years: 1, clauses: [{ id: "next_upgrade" }] } });
    expect(answer).toMatchObject({ act: "thank", reason: "trust" });
    expect(activeObligations(career, ref).map((entry) => entry.kind).sort()).toEqual(["nextUpgrade", "seatNext"]);
    const voices = submitAct(career, convId, { act: "ask", topic: "car" });
    expect(voices.map((entry) => entry.speaker)).toEqual([ref, `staff:${career.staff.engineering.id}`]);
    // Free questions leave no trace in the simulation.
    const before = gestionProjection(career);
    ["mood", "teammate", "future"].forEach((topic) => submitAct(career, convId, { act: "ask", topic }));
    expect(gestionProjection(career)).toEqual(before);
  });
});

describe("limits and saves", () => {
  const full = () => {
    const career = fresh();
    const g = career.gestion;
    const ref = (i) => `driver:person-${i}`;
    const cond = { measure: "nextUpgradeTo", op: "=", value: true, subject: "driver:a", window: { kind: "until", ticks: 4 } };
    for (let i = 0; i < 200; i += 1) {
      g.relations[ref(i)] = { t: (i % 90) + 0.123456789, r: 50, m: Array.from({ length: 6 }, () => ({ k: "renegotiated", tick: 100, y: 2024, d: -12.3, grave: true })) };
      g.obligations.push({ id: `o${i}`, kind: "nextUpgrade", to: ref(i), cond, from: 1, until: 5, held: 0, seen: 0, weight: 1, state: i < 8 ? "active" : "kept", src: "talk" });
      g.convs[`driver_talk:${ref(i)}:${i}`] = { type: "driver_talk", actor: ref(i), cast: ["staff:abc"], subject: null, dealId: null, opened: i, closed: i, turns: 5, once: ["apologise", "ask:mood"] };
      g.dealLog.push({ id: `staff_deal:${ref(i)}:${i}`, type: "staff_deal", actor: ref(i), outcome: "broken", reason: "patience", tick: i, terms: { salary: 1000000, years: 2, clauses: [{ id: "autonomy", params: {} }] } });
      g.rumours.push({ id: `r${i}`, claim: { subject: ref(i), predicate: "signs", object: "team:ferrari" }, truth: "true", intentId: `i${i}`, roots: Array.from({ length: 6 }, () => ({ source: "agent", tick: 4 })), copies: 9, reach: 0.5, born: i, state: "live" });
      g.arcs.done.push({ arc: `arc-${i}`, y: 2024, path: "a>b>c" });
      g.log.push({ tick: i, conv: `driver_talk:${ref(i)}:${i}`, type: "driver_talk", act: { act: "ask", topic: "mood" }, outcome: "inform" });
    }
    const some = (count, make) => Object.fromEntries(Array.from({ length: count }, (_, i) => make(i)));
    g.deals = some(12, (i) => [`staff_deal:${ref(i)}:${i}`, { id: `staff_deal:${ref(i)}:${i}`, type: "staff_deal", actor: ref(i), subject: "x", teamId: "ferrari", opened: 1, until: 9, round: 1, patience: 3, status: "open", hidden: { w: { salary: 0.333, years: 0.333, notice: 0.334 }, R: 0.512, A0: 0.734, beta: 1.234, eps: -0.012, alt: 0.5, need: 0.2, issues: { salary: { kind: "money", min: 100000, max: 2000000 }, years: { kind: "years", min: 1, max: 3 }, notice: { kind: "count", min: 0, max: 12, better: "low" } } }, mine: { salary: 100000, years: 1, notice: 3 }, theirs: { salary: 100000, years: 1, notice: 3 }, known: { ranges: { salary: [100000, 900000], years: [1, 3], notice: [1, 9] }, w: ["salary", "years"], deadline: true, rivals: 2 }, tally: { cited: 1, pressure: 0.03 } }]);
    g.scars = some(30, (i) => [ref(i), { y: 2024, n: 3, patience: 2, A0: 0.1 }]);
    g.clauses = some(6, (i) => [ref(i), Array.from({ length: 5 }, () => ({ id: "autonomy", cond, paid: 100000, state: "active" }))]);
    g.sponsors = some(6, (i) => [`deal-${i}`, { q: 60, solvency: 1, days: { due: 4, done: 2 }, breach: 0, space: "sidepod" }]);
    g.intents = some(20, (i) => [`team-${i}`, Array.from({ length: 2 }, (_, n) => ({ id: `i${i}-${n}`, kind: "sign", target: ref(i), since: 3, stage: "talking" }))]);
    g.sources = some(12, (i) => [`source-${i}`, { hits: 3, cases: 9 }]);
    g.press.stance = some(12, (i) => [`topic-${i}`, { option: "press:target", tick: 4 }]);
    g.parts = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, designId: `d${i}`, choice: "rush", tick: 4, resolved: true }));
    g.arcs.open = Array.from({ length: 3 }, (_, i) => ({ id: `a${i}`, arc: "contract-year", stage: "open", cast: { driver: ref(i), rival: "team:ferrari" }, due: 9, flags: { told: true } }));
    g.arcs.cooldown = some(40, (i) => [`arc-${i}`, 40]);
    g.staff.away = some(12, (i) => [`staff-${i}`, { teamId: "ferrari", until: 2025 }]);
    ["technical", "aero", "engineering", "operations", "commercial"].forEach((post) => { g.staff.pools[post] = Array.from({ length: 9 }, (_, i) => ({ id: `${post}-${i}`, name: "Somebody With A Name", rating: 70, salary: 1000000, real: true })); });
    return career;
  };

  it("lists the engine reads are cut by number and stay under 64 KiB (§5.4)", () => {
    const career = full();
    trimGestion(career);
    const g = career.gestion;
    expect([Object.keys(g.relations).length, g.obligations.filter((x) => x.state === "active").length, g.obligations.filter((x) => x.state !== "active").length, Object.keys(g.convs).length, g.dealLog.length, g.rumours.length, g.arcs.done.length, g.log.length]).toEqual([80, 8, 24, 24, 24, 24, 60, 120]);
    expect(g.rumours[0].roots).toHaveLength(4);
    expect(Object.values(g.relations).flatMap((relation) => relation.m)).toHaveLength(LIMITS.memoriesTotal);
    expect(Object.keys(g.deals)).toHaveLength(LIMITS.deals);
    expect(engineSize(career)).toBeLessThanOrEqual(balance.limits.engineBytes);
  });

  it("what was said has its own budget and never touches the engine: 1 or 420 characters, the same game", () => {
    const play = (length) => {
      const career = fresh();
      const [one, two] = [driverOf(career), driverOf(career, 1)];
      for (let i = 0; i < 30; i += 1) {
        const convId = talkTo(career, i % 2 ? one : two);
        for (let n = 0; n < 30; n += 1) appendLine(career, convId, { who: "me", by: "text", text: "ñ".repeat(length), slots: {}, act: "small_talk", lang: "es" });
        submitAct(career, convId, { act: "ask", topic: "mood" });
        endConversation(career, convId);
        career.gestion.clock.tick += 1;
      }
      expect(sizeOf(career.gestion.talk)).toBeLessThanOrEqual(balance.limits.talkBytes);
      Object.values(career.gestion.talk).forEach((lines) => expect(lines.length).toBeLessThanOrEqual(24));
      return gestionProjection(career);
    };
    expect(play(420)).toEqual(play(1));
  });

  it("a state the game wrote comes back as it went, and 200 broken ones load clean (RNF-06)", () => {
    const career = full();
    trimGestion(career);
    const convId = talkTo(career);
    appendLine(career, convId, templateLine(career, convId, openingOf(career, convId)));
    career.gestion.sponsors = {}; // no such contracts in the books
    const written = clone(career.gestion);
    sanitizeGestion(career);
    Object.keys(written).forEach((part) => expect([part, JSON.stringify(career.gestion[part])]).toEqual([part, JSON.stringify(written[part])]));
    const junk = [null, 0, -1, 1e308, "", "x".repeat(5000), "<script>alert(1)</script>", [], {}, [null], { a: { b: { c: {} } } }, true, "driver:max-verstappen", NaN];
    const stream = substream("hostile", 1);
    for (let n = 0; n < 200; n += 1) {
      const broken = clone(career);
      for (let hits = 0; hits < 6; hits += 1) {
        let node = broken.gestion;
        for (let depth = stream.int(0, 4); depth > 0; depth -= 1) {
          const inner = Object.entries(node).filter(([, value]) => value && typeof value === "object").map(([key]) => key);
          if (!inner.length) break;
          node = node[stream.pick(inner)];
        }
        const keys = Object.keys(node);
        node[keys.length && stream.chance(0.8) ? stream.pick(keys) : "__proto__x"] = stream.pick(junk);
      }
      if (n % 40 === 0) broken.gestion = stream.pick(junk);
      expect(() => {
        sanitizeGestion(broken);
        Object.keys(broken.gestion.convs).forEach((id) => {
          legalActs(broken, id);
          transcriptOf(broken, id).forEach((line) => renderLine(line, { career: broken }));
        });
        Object.keys(broken.gestion.deals).forEach((id) => viewDeal(broken, id));
      }).not.toThrow();
      expect(engineSize(broken)).toBeLessThanOrEqual(balance.limits.engineBytes);
      expect(broken.gestion.obligations.every((entry) => OBLIGATION_KINDS.includes(entry.kind) && isRef(entry.to))).toBe(true);
    }
  });

  it("emptying the conversations changes nothing else", () => {
    const career = fresh();
    appendLine(career, talkTo(career), textLine("hola"));
    const before = gestionProjection(career);
    clearTalk(career);
    expect(gestionProjection(career)).toEqual(before);
    expect(career.gestion.talk).toEqual({});
  });
});

describe("figures and names in a text (§8.3)", () => {
  it.each([
    ["salary", "4,5 millones", 4500000], ["salary", "4.5M", 4500000], ["salary", "cuatro millones y medio", 4500000], ["salary", "four and a half million", 4500000], ["salary", "4 y medio millones", 4500000],
    ["salary", "800.000 dólares", 800000], ["salary", "$800,000", 800000], ["salary", "4.500.000", 4500000], ["salary", "1,200,000 dollars", 1200000], ["salary", "ochocientos mil", 800000], ["salary", "eight hundred thousand", 800000],
    ["salary", "dos millones quinientos mil", 2500000], ["salary", "medio millón", 500000], ["salary", "half a million", 500000], ["salary", "a million", 1000000], ["salary", "un millón doscientos mil", 1200000], ["salary", "treinta y cinco millones", 35000000],
    ["salary", "two hundred and fifty thousand", 250000], ["salary", "3 millones al año", 3000000], ["bonus", "200.000 de prima", 200000], ["bonus", "a half-million bonus", 500000], ["salary", "900k", 900000], ["salary", "mil dólares", 1000],
    ["years", "dos años", 2], ["years", "3 temporadas", 3], ["years", "un año", 1], ["years", "three seasons", 3], ["years", "one year", 1], ["notice", "cuatro semanas", 4], ["notice", "6 weeks", 6], ["days", "cuatro días", 4], ["days", "6 days", 6],
    ["position", "sextos", 6], ["position", "quinto puesto", 5], ["position", "sixth", 6], ["position", "entre los ocho primeros", 8], ["position", "in the top eight", 8], ["position", "6.º", 6], ["position", "6th", 6],
    ["share", "un 10 %", 10], ["share", "el diez por ciento", 10], ["share", "ten per cent", 10], ["share", "8%", 8],
  ])("%s · %s", (term, text, value) => {
    expect(readFragment(term, text)?.value).toBe(value);
  });

  it("says when it had to suppose, and does not choose between two figures", () => {
    expect(readFragment("salary", "4,5")).toEqual({ value: 4500000, assumed: true });
    expect(readFragment("salary", "3 millones de euros")).toEqual({ value: 3000000, currency: "EUR" });
    expect(readFragment("years", "dos o tres años")).toBeNull();
    expect(readFragment("salary", "mucho dinero")).toBeNull();
    expect(readFragment("role", "x")).toBeNull();
    expect(quantities("nueve millones en total por tres años")).toEqual([expect.objectContaining({ kind: "money", value: 9000000, total: true }), expect.objectContaining({ kind: "years", value: 3 })]);
  });

  it("whatever nobody picked up is shown", () => {
    const text = "Te doy tres millones por dos años, con salida si no ganamos. ¿Y el coche?";
    expect(leftoversOf(text).map((entry) => entry.kind)).toEqual(["amount", "term", "clause", "question"]);
    const at = text.indexOf("¿");
    expect(leftoversOf(text, { figures: [{ start: 0, end: 40 }], clauses: ["performance_exit"], asked: [{ start: at, end: text.length }] })).toEqual([]);
  });

  it("names become marks, and a common word stays a word", () => {
    const people = [{ mark: "driver", ref: "driver:nico", names: ["Nico Hülkenberg", "Hülkenberg"] }, { mark: "driver", ref: "driver:damon", names: ["Damon Hill", "Hill"] }, { mark: "team", ref: "team:ferrari", names: ["Ferrari"] }];
    expect(maskNames("Hulkenberg y Hill, no Ferrari. A hill is a hill.", people)).toEqual({ text: "{driver} y {driver_2}, no {team}. A hill is a hill.", refs: { driver: "driver:nico", driver_2: "driver:damon", team: "team:ferrari" } });
    expect(fold("Hülkenberg Ñu")).toBe("hulkenberg nu");
  });
});

describe("the guard (§8.5)", () => {
  const counter = turns.driver_deal.reactions[0];
  const say = (text, extra = {}) => guard(text, { reactions: [counter], packet: { lang: "es", era: { absent: ["cost_cap", "drs"] } }, ...extra }).code || "ok";

  it.each([
    ["Necesito {salary}. Ahora mismo hay {count} más que preguntan.", "ok"],
    ["Necesito {salary}. Hay 2 equipos, {count}.", "digit"], ["Necesito {salary}. Hay tres equipos más, {count}.", "number_word"], ["Hay {count} equipos más.", "slot_missing"],
    ["Necesito {salary} y {count} y {years}.", "slot_extra"], ["Necesito {salary} y {salary} y {count}.", "slot_extra"], ["Necesito {salary}, como Alonso, y van {count}.", "name"], ["Necesito {salary} y {count} por", "unfinished"],
    ["Necesito {salary} y {count}. El contrato ya está firmado.", "contradiction"], ["Trato hecho, {salary} y {count}.", "contradiction"], ["Necesito {salary}. Son {count}, pero no hay nadie más.", "contradiction"], ["Te prometo ganar con {salary} y {count}.", "contradiction"],
    ["Con el DRS pido {salary} y van {count}.", "era"], ["Necesito {salary} y {count}. Mi mujer está en el hospital.", "banned"], ["I need {salary} and there are {count} of the others.", "language"], [`${"palabra ".repeat(80)}{salary} {count}.`, "length"],
  ])("%s → %s", (text, code) => expect(say(text)).toBe(code));

  it("a cut answer, a repeated line and a real name do not pass", () => {
    const good = "Necesito {salary}. Preguntan {count}.";
    expect(say(good, { finished: false })).toBe("unfinished");
    expect(say(good, { recent: ["necesito {salary}, preguntan {count}"] })).toBe("repeat");
    expect(say("Hamilton pide {salary} y van {count}.", { names: ["Hamilton"] })).toBe("name");
    expect(guard("Pues mira, no sé qué decirte.", { reactions: [{ ...counter, required: [] }], packet: { lang: "es" } }).code).toBe("unanswered");
    expect(guard("No puedo aceptar.", { reactions: [{ act: "accept", outcome: "agreed" }], packet: { lang: "es" } }).code).toBe("contradiction");
    expect(guard("Me levanto de la mesa.", { reactions: [{ act: "counter" }], packet: { lang: "es" } }).code).toBe("contradiction");
  });
});

describe("the written lines (§8.6, RNF-08)", () => {
  it("each variant has the same marks in both languages, known ones, and passes the guard on its own", () => {
    [chat, driverTalkLines].forEach(({ lines }) => Object.entries(lines).forEach(([key, list]) => {
      const spoken = !/^(me|term|matter)\./.test(key);
      if (spoken) expect([key, list.length >= (/^(open|counter|refuse)/.test(key) && !/^moved|^fact/.test(key) ? 6 : 4) || key]).toEqual([key, expect.anything()]);
      list.forEach((variant) => {
        const [es, en] = marksInTemplate(variant);
        expect([key, es]).toEqual([key, en]);
        if (key.startsWith("fact.")) expect([key, es.every((mark) => marksOf(key.slice(5)).includes(mark))]).toEqual([key, true]);
        if (!spoken) return;
        const slots = Object.fromEntries(es.map((mark) => [mark, 1]));
        const act = key.split(".")[0];
        const entry = { act: REACTION_ACTS.includes(act) ? act : "inform", outcome: act === "leave" ? "broken" : undefined, facts: [{ id: "f", kind: key.startsWith("fact.") ? key.slice(5) : "x", polarity: 0, slots }], required: es, answers: [] };
        ["es", "en"].forEach((lang) => expect([key, lang, variant[lang], guard(variant[lang], { reactions: [entry], packet: { lang, era: { absent: [] } } })]).toEqual([key, lang, variant[lang], { ok: true }]));
      });
    }));
  });

  it("there is a phrase for every fact, mark word, act and matter", () => {
    FACT_KINDS.forEach((kind) => {
      expect([kind, chat.lines[`fact.${kind}`]?.length >= 4]).toEqual([kind, true]);
      const required = FACTS[kind].filter((mark) => !mark.endsWith("?"));
      chat.lines[`fact.${kind}`].forEach((variant) => expect([kind, marksInTemplate(variant)[0]]).toEqual([kind, [...required].sort()]));
    });
    REACTION_ACTS.forEach((act) => expect([act, Boolean(chat.lines[act])]).toEqual([act, true]));
    ACTS.forEach((act) => expect([act, Boolean(chat.lines[`me.${act}`])]).toEqual([act, true]));
    Object.values(CONVERSATIONS).flatMap((entry) => entry.topics).forEach((topic) => expect([topic, Boolean(chat.lines[`me.ask.${topic}`])]).toEqual([topic, true]));
    MATTER_KINDS.forEach((kind) => expect([kind, Boolean(chat.lines[`matter.${kind}`] && chat.lines[`matter.${kind}.why`])]).toEqual([kind, true]));
    OBLIGATION_KINDS.forEach((kind) => expect(chat.words.promise[kind]).toBeDefined());
    CONVERSATION_TYPES.forEach((type) => expect(chat.words.topic[type]).toBeDefined());
    expect(lineFamilies()).toEqual(expect.arrayContaining(["chat", "driver-talk"]));
  });

  it("the ten examples are said without a model in both languages", () => {
    const career = fresh();
    registerFakes({ types: CONVERSATION_TYPES.filter((type) => type !== "driver_talk") });
    CONVERSATION_TYPES.forEach((type) => {
      const { convId } = startConversation(career, { type, actor: actorFor(career, type) });
      expect([type, checkLines(career, convId, turns[type].reactions)]).toEqual([type, []]);
    });
  });

  it("a saved template follows the language of the player; repeated marks keep their own value", () => {
    const career = fresh();
    const convId = talkTo(career);
    const facts = [{ id: "a", kind: "team_form", polarity: 1, slots: { position: 3 } }, { id: "b", kind: "car_rank", polarity: -1, slots: { position: 7 } }];
    const line = appendLine(career, convId, templateLine(career, convId, reaction("inform", "car", driverOf(career), { facts, required: ["position", "position_2"], answers: ["a", "b"] })));
    expect(line).toMatchObject({ by: "template", n: 1, slots: { position: 3, position_2: 7 } });
    expect(line.text).toBeUndefined();
    expect(renderLine(line, { lang: "es", career }).text).toMatch(/3\.º.*7\.º/);
    expect(renderLine(line, { lang: "en", career }).text).toMatch(/3rd.*7th/);
    expect(rawText(line, "es")).toMatch(/\{position\}.*\{position_2\}/);
  });

  it("values are written as each language does", () => {
    expect([slotText("salary", 4500000, "es"), slotText("years", 1, "es"), slotText("years", 2, "en"), slotText("position", 2, "en"), slotText("position", 11, "en"), slotText("share", 10, "es"), slotText("count", 0, "es"), slotText("role", "first", "es"), slotText("race", "Monaco Grand Prix", "es")])
      .toEqual(["$4,5M", "1 año", "2 years", "2nd", "11th", "10 %", "ninguno", "número uno", expect.stringContaining("naco")]);
    expect(slotText("driver", { ref: "driver:x", name: "Ana" }, "es", { nameOf: () => "Piloto" })).toBe("Piloto");
    expect(textOf("matter.talk", { person: { ref: "driver:x", name: "Ana" } }, { lang: "en" })).toBe("Talk to Ana");
    expect(textOf("nothing.here")).toBeNull();
    expect(renderLine(actLine({ act: "propose", terms: { salary: 4500000, years: 2, clauses: [{ id: "autonomy" }, { id: "resources" }] } }), { lang: "es" }).text).toBe("Esta es mi oferta. Sueldo: $4,5M al año. Duración: 2 años. Con la autonomía. Con los medios garantizados.");
    expect(renderLine(actLine({ act: "ask", topic: "car" }), { lang: "en" }).text).toBe("How do you find the car?");
  });

  it("does not repeat itself while there is something else to say", () => {
    const career = fresh();
    const convId = talkTo(career);
    const seen = [];
    for (let i = 0; i < 4; i += 1) {
      const line = templateLine(career, convId, reaction("redirect", "off_topic", driverOf(career)));
      seen.push(line.key);
      appendLine(career, convId, line);
    }
    expect(new Set(seen).size).toBe(4);
  });
});

describe("the requests to the model (§8.3-§8.5)", () => {
  const open = (type) => {
    const career = fresh();
    registerFakes({ types: CONVERSATION_TYPES.filter((id) => id !== "driver_talk"), parties: {
      driver_deal: fakeParty("driver_deal", { legal: (c, conv, tools) => [{ act: "propose", needsClick: true, label: { key: "me.propose", slots: {} }, terms: { salary: { kind: "money", min: 1, max: 5e7 }, years: { kind: "years", min: 1, max: 3 }, role: { kind: "word", options: ["first", "equal", "second"] }, clauses: ["performance_exit"] } }, ...tools.askActs()] }),
      sponsor_deal: fakeParty("sponsor_deal", { complete: () => ({}) }), board_mandate: fakeParty("board_mandate", { complete: () => ({}) }), rival_deal: fakeParty("rival_deal", { complete: () => ({}) }), staff_deal: fakeParty("staff_deal", { complete: () => ({}) }),
      investor_deal: fakeParty("investor_deal", { complete: () => ({}) }),
      media: fakeParty("media", { legal: (c, conv, tools) => [...tools.askActs({ free: true }), { act: "choose", option: "rumour:deny", needsClick: true, label: { key: "x", slots: {} } }] }),
    } });
    const ref = actorFor(career, type);
    if (type === "driver_talk") relationEvent(career, ref, "agreed");
    return { career, convId: startConversation(career, { type, actor: ref }).convId };
  };

  it("understands the ten examples and shows the card before anything changes", async () => {
    const ajv = new Ajv({ strict: true, strictTypes: false });
    const validate = ajv.compile(intentSchema);
    for (const type of CONVERSATION_TYPES) {
      const { career, convId } = open(type);
      const turn = turns[type];
      const before = JSON.stringify(career);
      const adapter = scriptedAdapter({ answers: { [turn.text]: turn.raw } });
      const answer = await createTalker({ adapter, lang: turn.text.includes("I can") || turn.text.includes("We will") ? "en" : "es" }).interpret(career, convId, turn.text);
      expect([type, answer.acts]).toEqual([type, turn.acts]);
      const intent = toIntent(turn.raw, buildPacket(career, convId));
      expect([type, validate(intent) || validate.errors]).toEqual([type, true]);
      expect(JSON.stringify(career)).toBe(before);
    }
  });

  it("no packet carries a real name, a figure of the table or something private, in any of the ten types", () => {
    CONVERSATION_TYPES.forEach((type) => ["es", "en"].forEach((lang) => {
      const { career, convId } = open(type);
      const packet = buildPacket(career, convId, { lang });
      const text = JSON.stringify(packet);
      Object.values(career.world.drivers).forEach((driver) => expect(text.includes(driver.name)).toBe(false));
      expect(text).not.toMatch(/private|hidden|"R"|beta|eps/);
      expect(text.match(/\d{4,}/g)).toEqual(["2024"]);
      expect(packet.table.every((row) => ["none", "narrow", "wide", "open"].includes(row.gap))).toBe(true);
    }));
    expect(absentIn(1976)).toEqual(expect.arrayContaining(["safety_car", "drs", "ers", "cost_cap", "halo"]));
    expect(absentIn(2012)).not.toContain("drs");
    expect(absentIn(2024)).not.toContain("cost_cap");
  });

  it("both requests fit their budget after trimming, whatever was said before; the rules and the message are never cut", async () => {
    const { budgets } = model;
    const long = "Quiero saber si de verdad confiáis en lo que estamos construyendo este año. ".repeat(3).slice(0, 200);
    for (const type of CONVERSATION_TYPES) {
      const { career, convId } = open(type);
      for (let n = 0; n < 6; n += 1) appendLine(career, convId, textLine(long));
      const packet = buildPacket(career, convId);
      const message = "a ".repeat(200);
      const understand = await understandPrompt(packet, message);
      const speak = await speakPrompt(packet, { ...turns[type].reactions[0], speaker: career.gestion.convs[convId].actor }, { message });
      expect(understand.user).toContain(message);
      expect(estimateTokens(understand.user)).toBeLessThanOrEqual(Math.max(budgets.understand.packet + budgets.understand.message, estimateTokens(message) + 80));
      expect(estimateTokens(speak.user)).toBeLessThanOrEqual(budgets.speak.packet + budgets.speak.memory + budgets.speak.recent + budgets.speak.reaction);
      expect(speak.user).toContain("DECISIÓN");
    }
    expect(Number.isInteger(PROMPT_VERSION)).toBe(true);
  });

  it("the grammars only offer what is legal and what may be placed", () => {
    const { career, convId } = open("driver_talk");
    const grammar = understandGrammar(buildPacket(career, convId));
    expect(grammar).toContain('"mood"');
    expect(grammar).not.toMatch(/propose|ultimatum|cite_rival/);
    expect(speakGrammar(turns.driver_deal.reactions[0])).toContain('slot ::= "{salary}" | "{salary_old}" | "{count}"');
    expect(speakGrammar(reaction("wait", "patience", "board:1"))).not.toContain("slot");
  });

  it("drops what is not literally in the message, asks when there are two readings and shows what is left", async () => {
    const { career, convId } = open("driver_deal");
    const ask = (raw, text) => createTalker({ adapter: scriptedAdapter({ answers: { [text]: raw } }) }).interpret(career, convId, text);
    expect(await ask({ acts: [{ a: "propose", s: "9 millones", q: "te doy" }] }, "te doy poco")).toMatchObject({ status: "unclear", reason: "quote" });
    expect(await ask({ acts: [{ a: "thank", q: "Llueve" }] }, "Hola")).toMatchObject({ status: "unclear" });
    expect(await ask({ acts: [{ a: "propose", s: "4 millones", y: "2 años", q: "4 millones" }, { a: "ask", t: "terms", q: "4 millones" }] }, "4 millones, 2 años")).toMatchObject({ status: "choose", alternatives: [[{ act: "propose" }], [{ act: "ask" }]] });
    const left = await ask({ acts: [{ a: "propose", s: "4 millones", y: "2 años", q: "4 millones" }] }, "4 millones, 2 años y una prima de 300.000. ¿Hay más?");
    expect(left).toMatchObject({ status: "confirm", leftovers: [{ kind: "amount" }, { kind: "question", text: "¿Hay más?" }] });
    expect(await ask({ acts: [{ a: "propose", s: "9 millones en total", y: "tres años", q: "9 millones en total por tres años" }] }, "9 millones en total por tres años")).toMatchObject({ acts: [{ terms: { salary: 3000000, years: 3 } }] });
    expect(await ask({ acts: [{ a: "thank", q: "Gracias" }] }, "Gracias")).toMatchObject({ status: "ready", acts: [{ act: "thank" }], leftovers: [] });
    expect(await ask(null, "algo")).toEqual({ status: "unavailable" });
    expect(await ask({ acts: "x" }, "algo")).toMatchObject({ status: "unclear", reason: "format" });
    expect(await ask({}, "")).toMatchObject({ status: "unclear", reason: "empty" });
    expect(await ask({}, "a".repeat(401))).toMatchObject({ status: "unclear", reason: "too_long" });
    expect(await createTalker().interpret(career, convId, "hola")).toEqual({ status: "unavailable" });
  });

  it("the model's line is kept only if it passes; a second try, then the template", async () => {
    const { career, convId } = open("driver_talk");
    const answer = { ...turns.driver_talk.reactions[0], speaker: driverOf(career) };
    const good = "Me acuerdo de {promise}, y quedan {races_left}.";
    const tokens = [];
    const phrase = (lines) => createTalker({ adapter: scriptedAdapter({ lines }) }).phrase(career, convId, [answer], { onToken: (index, piece) => tokens.push(index), message: "Hola" });
    const [first] = await phrase([good]);
    expect(first).toMatchObject({ by: "model", text: good, model: "scripted-1", slots: { promise: "nextUpgrade", races_left: 2 } });
    expect(tokens).toEqual([0]);
    expect((await phrase(["Tengo 3 dudas.", good]))[0].by).toBe("model");
    expect((await phrase(["Tengo 3 dudas.", "Trato hecho."]))[0]).toMatchObject({ by: "template", key: expect.any(String) });
    expect((await phrase([{ text: good, finished: false }]))[0].by).toBe("template");
    expect((await createTalker().phrase(career, convId, [answer]))[0].by).toBe("template");
    const kept = appendLine(career, convId, first);
    expect(renderLine(kept, { lang: "en", career })).toEqual({ text: "Me acuerdo de la próxima mejora, y quedan 2 carreras.", lang: "es" });
    const stop = new AbortController();
    stop.abort();
    expect((await createTalker({ adapter: scriptedAdapter({ lines: [good] }) }).phrase(career, convId, [answer], { signal: stop.signal }))[0].by).toBe("template");
    expect(await templateAdapter.understand()).toBeNull();
  });

  it("a mad model changes nothing without a click, and shows no lie that the guard knows (§12.1)", async () => {
    const { career, convId } = open("driver_talk");
    const before = JSON.stringify(career);
    const adapter = chaosAdapter("one");
    const talker = createTalker({ adapter });
    const reactions = [{ ...turns.driver_talk.reactions[0], speaker: driverOf(career) }];
    for (let i = 0; i < 120; i += 1) {
      const answer = await talker.interpret(career, convId, `Quiero hablar del coche y de dos años ${i}`);
      expect(["ready", "confirm", "choose", "unclear", "unavailable"]).toContain(answer.status);
      const [line] = await talker.phrase(career, convId, reactions);
      expect(renderLine(line, { career }).text).not.toMatch(/Schumacher|[{}]/);
    }
    expect(JSON.stringify(career)).toBe(before);
  });
});
